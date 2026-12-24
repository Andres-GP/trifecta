import { describe, expect, it } from "vitest";
import { Tracer } from "../src/index.js";
import { ScriptedLlm } from "./fake.js";

describe("Tracer", () => {
  it("records tokens, latency, cost and failures", async () => {
    let t = 0;
    const tracer = new Tracer({ inputPerMillion: 1, outputPerMillion: 4 }, () => (t += 50));
    const llm = tracer.wrap(new ScriptedLlm(["hola", new Error("quota")]), "agent");
    expect(llm.model).toBe("script-1");
    await llm.generate({ messages: [] });
    await expect(llm.generate({ messages: [] })).rejects.toThrow("quota");
    expect(tracer.spans).toHaveLength(2);
    expect(tracer.spans[0]).toMatchObject({
      name: "agent",
      ok: true,
      inputTokens: 100,
      outputTokens: 20,
      latencyMs: 50,
    });
    expect(tracer.spans[1]).toMatchObject({ ok: false, error: "quota" });
    expect(tracer.summary()).toEqual({
      calls: 2,
      failures: 1,
      inputTokens: 100,
      outputTokens: 20,
      latencyMs: 100,
      costUsd: (100 * 1 + 20 * 4) / 1e6,
    });
  });

  it("defaults to free pricing", async () => {
    const tracer = new Tracer();
    await tracer.wrap(new ScriptedLlm(["x"]), "x").generate({ messages: [] });
    expect(tracer.summary().costUsd).toBe(0);
  });

  it("records non-Error rejections", async () => {
    const tracer = new Tracer();
    const llm = tracer.wrap(
      { provider: "p", model: "m", generate: () => Promise.reject(new Error("x")) },
      "n",
    );
    // Third-party code can reject with anything; the tracer must still record it.
    const odd = tracer.wrap(
      // eslint-disable-next-line @typescript-eslint/prefer-promise-reject-errors
      { provider: "p", model: "m", generate: () => Promise.reject("boom") },
      "n",
    );
    await expect(llm.generate({ messages: [] })).rejects.toThrow();
    await expect(odd.generate({ messages: [] })).rejects.toBe("boom");
    expect(tracer.spans[1]?.error).toBe("boom");
  });
});
