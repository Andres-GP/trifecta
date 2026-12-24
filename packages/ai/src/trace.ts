import type { GenerateRequest, GenerateResult, Llm, Usage } from "./llm.js";

const ZERO: Usage = { inputTokens: 0, outputTokens: 0 };

/** USD per million tokens. Leave at zero for the free tier. */
export interface Prices {
  readonly inputPerMillion: number;
  readonly outputPerMillion: number;
}

export interface Span {
  readonly name: string;
  readonly provider: string;
  readonly model: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly latencyMs: number;
  readonly costUsd: number;
  readonly ok: boolean;
  readonly error?: string;
  /** Wall-clock start, epoch milliseconds. Lets an exporter place the call on a timeline. */
  readonly startedAt: number;
  /** Prompt and reply, only recorded when the tracer is created with `capture: true`. */
  readonly input?: string;
  readonly output?: string;
}

export interface TracerOptions {
  /** Record each call's messages and reply (truncated). Off by default. */
  readonly capture?: boolean;
  /** Wall clock for `startedAt`. */
  readonly clock?: () => number;
}

const MAX_CAPTURE = 8_000;
const clip = (s: string) => (s.length > MAX_CAPTURE ? `${s.slice(0, MAX_CAPTURE)}…` : s);

export interface TraceSummary {
  readonly calls: number;
  readonly failures: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly latencyMs: number;
  readonly costUsd: number;
}

/**
 * Records every model call: tokens, latency, cost and failures.
 *
 * Spans live in memory and the UI shows them to the user. With `capture` on,
 * they also keep each prompt and reply, so an exporter (langfuse.ts) can ship
 * the full call to a self-hosted Langfuse. The data here is public filings.
 */
export class Tracer {
  readonly #spans: Span[] = [];
  readonly #prices: Prices;
  readonly #now: () => number;
  readonly #clock: () => number;
  readonly #capture: boolean;

  constructor(
    prices: Prices = { inputPerMillion: 0, outputPerMillion: 0 },
    now: () => number = () => performance.now(),
    options: TracerOptions = {},
  ) {
    this.#prices = prices;
    this.#now = now;
    this.#clock = options.clock ?? Date.now;
    this.#capture = options.capture ?? false;
  }

  get spans(): readonly Span[] {
    return this.#spans;
  }

  /** Wrap a model so every call through it is recorded under `name`. */
  wrap(llm: Llm, name: string): Llm {
    return {
      provider: llm.provider,
      model: llm.model,
      generate: async (request: GenerateRequest): Promise<GenerateResult> => {
        const start = this.#now();
        const startedAt = this.#clock();
        const input = this.#capture ? clip(JSON.stringify(request.messages)) : undefined;
        try {
          const result = await llm.generate(request);
          this.#record(name, llm, start, startedAt, result.usage, {
            input,
            output: this.#capture
              ? clip(
                  JSON.stringify({
                    text: result.text,
                    toolCalls: result.toolCalls.map((c) => ({ name: c.name, args: c.args })),
                  }),
                )
              : undefined,
          });
          return result;
        } catch (error) {
          this.#record(name, llm, start, startedAt, ZERO, {
            input,
            error: error instanceof Error ? error.message : String(error),
          });
          throw error;
        }
      },
    };
  }

  summary(): TraceSummary {
    return this.#spans.reduce<TraceSummary>(
      (acc, s) => ({
        calls: acc.calls + 1,
        failures: acc.failures + (s.ok ? 0 : 1),
        inputTokens: acc.inputTokens + s.inputTokens,
        outputTokens: acc.outputTokens + s.outputTokens,
        latencyMs: acc.latencyMs + s.latencyMs,
        costUsd: acc.costUsd + s.costUsd,
      }),
      { calls: 0, failures: 0, inputTokens: 0, outputTokens: 0, latencyMs: 0, costUsd: 0 },
    );
  }

  #record(
    name: string,
    llm: Llm,
    start: number,
    startedAt: number,
    usage: Usage,
    extra: { input?: string | undefined; output?: string | undefined; error?: string },
  ): void {
    const { inputTokens, outputTokens } = usage;
    this.#spans.push({
      name,
      provider: llm.provider,
      model: llm.model,
      inputTokens,
      outputTokens,
      latencyMs: this.#now() - start,
      costUsd:
        (inputTokens * this.#prices.inputPerMillion +
          outputTokens * this.#prices.outputPerMillion) /
        1e6,
      ok: extra.error === undefined,
      startedAt,
      ...(extra.error === undefined ? {} : { error: extra.error }),
      ...(extra.input === undefined ? {} : { input: extra.input }),
      ...(extra.output === undefined ? {} : { output: extra.output }),
    });
  }
}
