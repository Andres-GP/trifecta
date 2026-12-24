import type { GenerateRequest, GenerateResult, Llm } from "./llm.js";

/**
 * Retry transient provider errors (rate limits, overload) with exponential
 * backoff and jitter. Free tiers answer 429 and 503 often; a short wait fixes
 * most of them, and anything else fails fast.
 */

export interface RetryOptions {
  readonly retries?: number;
  readonly baseDelayMs?: number;
  readonly sleep?: (ms: number) => Promise<void>;
  readonly random?: () => number;
}

const TRANSIENT =
  /\b(429|500|502|503|504)\b|RESOURCE_EXHAUSTED|UNAVAILABLE|overloaded|rate limit|fetch failed|ECONNRESET|ETIMEDOUT/i;

/** True for errors worth retrying: rate limits, server errors and dropped connections. */
export function isTransient(error: unknown): boolean {
  if (error && typeof error === "object" && "status" in error) {
    const { status } = error;
    if (typeof status === "number") return status === 429 || status >= 500;
  }
  return TRANSIENT.test(error instanceof Error ? error.message : String(error));
}

export function withRetry(llm: Llm, options: RetryOptions = {}): Llm {
  const retries = options.retries ?? 3;
  const base = options.baseDelayMs ?? 2000;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const random = options.random ?? Math.random;
  return {
    provider: llm.provider,
    model: llm.model,
    generate: async (request: GenerateRequest): Promise<GenerateResult> => {
      for (let attempt = 0; ; attempt++) {
        try {
          return await llm.generate(request);
        } catch (error) {
          if (attempt >= retries || !isTransient(error)) throw error;
          await sleep(base * 2 ** attempt * (0.5 + random()));
        }
      }
    },
  };
}
