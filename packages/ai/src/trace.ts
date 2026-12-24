import type { GenerateRequest, GenerateResult, Llm } from "./llm.js";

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
}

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
 * Lives in memory on purpose. Nothing about a user's questions is sent to
 * an observability vendor; the UI shows the trace to the user instead.
 */
export class Tracer {
  readonly #spans: Span[] = [];
  readonly #prices: Prices;
  readonly #now: () => number;

  constructor(
    prices: Prices = { inputPerMillion: 0, outputPerMillion: 0 },
    now: () => number = () => performance.now(),
  ) {
    this.#prices = prices;
    this.#now = now;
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
        try {
          const result = await llm.generate(request);
          this.#record(name, llm, start, result.usage.inputTokens, result.usage.outputTokens);
          return result;
        } catch (error) {
          this.#record(
            name,
            llm,
            start,
            0,
            0,
            error instanceof Error ? error.message : String(error),
          );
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
    inputTokens: number,
    outputTokens: number,
    error?: string,
  ): void {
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
      ok: error === undefined,
      ...(error === undefined ? {} : { error }),
    });
  }
}
