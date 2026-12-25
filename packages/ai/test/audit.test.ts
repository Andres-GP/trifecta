import { describe, expect, it } from "vitest";
import { numbersIn, runAgent, ungroundedNumbers } from "../src/index.js";
import { ScriptedLlm } from "./fake.js";

const data = { built: "x", year: 2025, fx: [], companies: [] };

describe("number guardrail", () => {
  it("matches a negative figure written with or without its sign", () => {
    const grounded = numbersIn({ growth: -12.4 });
    expect(ungroundedNumbers("Cayó 12,4 %, es decir -12,4 %", grounded)).toEqual([]);
  });

  it("lets the answer repeat a number from the question", async () => {
    const llm = new ScriptedLlm(["Con 5.000 dólares, esto no es asesoría."]);
    const r = await runAgent(llm, data, "Tengo 5000 dólares, ¿qué miro?");
    expect(r.grounded).toBe(true);
    expect(llm.requests).toHaveLength(1);
  });
});
