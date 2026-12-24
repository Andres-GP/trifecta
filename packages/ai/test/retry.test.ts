import { describe, expect, it } from "vitest";
import type { GenerateResult, Llm } from "../src/llm.js";
import { isTransient, withRetry } from "../src/retry.js";

const ok: GenerateResult = {
  text: "ok",
  toolCalls: [],
  usage: { inputTokens: 1, outputTokens: 1 },
};

function flaky(errors: unknown[]): Llm & { calls: number } {
  const llm = {
    provider: "fake",
    model: "m",
    calls: 0,
    generate() {
      llm.calls++;
      const next = errors.shift();
      return next === undefined ? Promise.resolve(ok) : Promise.reject(next as Error);
    },
  };
  return llm;
}

const noWait = { sleep: () => Promise.resolve(), random: () => 0.5 };

describe("withRetry", () => {
  it("retries rate limits and server errors, then succeeds", async () => {
    const llm = flaky([new Error("got status: 429 RESOURCE_EXHAUSTED"), { status: 503 }]);
    const delays: number[] = [];
    const wrapped = withRetry(llm, {
      ...noWait,
      sleep: (ms) => {
        delays.push(ms);
        return Promise.resolve();
      },
    });
    await expect(wrapped.generate({ messages: [] })).resolves.toEqual(ok);
    expect(llm.calls).toBe(3);
    expect(delays).toEqual([2000, 4000]);
    expect(wrapped.model).toBe("m");
  });

  it("fails fast on errors that will not go away", async () => {
    const llm = flaky([{ status: 400 }]);
    await expect(withRetry(llm, noWait).generate({ messages: [] })).rejects.toEqual({
      status: 400,
    });
    expect(llm.calls).toBe(1);
  });

  it("gives up after the configured retries", async () => {
    const llm = flaky(Array.from({ length: 5 }, () => new Error("503 UNAVAILABLE")));
    await expect(
      withRetry(llm, { ...noWait, retries: 2 }).generate({ messages: [] }),
    ).rejects.toThrow("503");
    expect(llm.calls).toBe(3);
  });

  it("uses real timers by default", async () => {
    const llm = flaky([new Error("fetch failed")]);
    await expect(withRetry(llm, { baseDelayMs: 1 }).generate({ messages: [] })).resolves.toEqual(
      ok,
    );
  });
});

describe("isTransient", () => {
  it("classifies errors", () => {
    expect(isTransient("model overloaded")).toBe(true);
    expect(isTransient(new Error("invalid argument"))).toBe(false);
    expect(isTransient({ status: "x" })).toBe(false);
    expect(isTransient(null)).toBe(false);
  });
});
