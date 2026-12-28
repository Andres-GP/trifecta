import { readFileSync } from "node:fs";
import type { GenerateResult, Llm, ToolCall } from "@trifecta/ai";
import { ratios, type Dataset, type HistoryFile } from "@trifecta/data";
import { describe, expect, it } from "vitest";
import { buildCases, keyword } from "../src/cases.js";
import { report } from "../src/report.js";
import { runEval } from "../src/run.js";
import { figureOf, gateFailures, score, summarize } from "../src/score.js";

const data = JSON.parse(
  readFileSync(new URL("../../data/data/trifecta.json", import.meta.url), "utf8"),
) as Dataset;

type Turn = string | { calls: ToolCall[] } | Error;

class ScriptedLlm implements Llm {
  readonly provider = "scripted";
  readonly model = "script-1";
  readonly #turns: Turn[];
  constructor(turns: Turn[]) {
    this.#turns = [...turns];
  }
  generate(): Promise<GenerateResult> {
    const turn = this.#turns.shift();
    if (turn === undefined) return Promise.reject(new Error("script exhausted"));
    if (turn instanceof Error) return Promise.reject(turn);
    const usage = { inputTokens: 100, outputTokens: 20 };
    return Promise.resolve(
      typeof turn === "string"
        ? { text: turn, toolCalls: [], usage }
        : { text: "", toolCalls: turn.calls, usage },
    );
  }
}

describe("cases", () => {
  const past = JSON.parse(
    readFileSync(new URL("../../data/data/history.json", import.meta.url), "utf8"),
  ) as HistoryFile;
  const cases = buildCases(data, past);

  it("builds every case with a company that exists", () => {
    expect(cases).toHaveLength(16);
    expect(new Set(cases.map((c) => c.id)).size).toBe(cases.length);
    for (const c of cases) {
      expect(data.companies.some((x) => x.id === c.expectedId)).toBe(true);
      expect(c.tools.length).toBeGreaterThan(0);
      expect(Number.isFinite(figureOf(c.expectedDisplay))).toBe(true);
    }
  });

  it("computes the ground truth from the data", () => {
    const top = [...data.companies].sort((a, b) => (b.usd.revenue ?? 0) - (a.usd.revenue ?? 0))[0];
    expect(cases.find((c) => c.id === "rank-revenue-all")?.expectedId).toBe(top?.id);
    const cmp = cases.find((c) => c.id === "compare-cl-93834000-cl-90749000");
    const a = data.companies.find((c) => c.id === "cl-93834000");
    const b = data.companies.find((c) => c.id === "cl-90749000");
    const winner =
      (ratios(a?.figures ?? {}).netMargin ?? 0) > (ratios(b?.figures ?? {}).netMargin ?? 0) ? a : b;
    expect(cmp?.expectedId).toBe(winner?.id);
  });

  it("picks a word people would type", () => {
    expect(keyword("SOUTHERN PERU COPPER CORPORATION, SUCURSAL DEL PERU")).toBe("southern");
    expect(keyword("Empresas Copec")).toBe("copec");
    expect(keyword("SQM")).toBe("sqm");
  });
});

describe("scoring", () => {
  const c = buildCases(data)[0];
  if (!c) throw new Error("no cases");

  it("reads figures in Spanish display format", () => {
    expect(figureOf("US$ 29,6 mil M")).toBe(29.6);
    expect(figureOf("17,5 %")).toBe(17.5);
    expect(() => figureOf("—")).toThrow();
  });

  it("scores a right and a wrong answer", () => {
    const right = score(c, {
      answer: `La que más vendió fue ${c.mustMention.toUpperCase()}, con ${c.expectedDisplay}.`,
      steps: [{ tool: "rank_companies", args: {}, output: {} }],
      grounded: true,
      ungrounded: [],
      companies: [c.expectedId],
    });
    expect(right).toMatchObject({ tool: true, entity: true, figure: true, grounded: true });
    const wrong = score(c, {
      answer: "No sé, quizá 12,3.",
      steps: [{ tool: "find_companies", args: {}, output: {} }],
      grounded: false,
      ungrounded: ["12,3"],
      companies: [],
    });
    expect(wrong).toMatchObject({ tool: false, entity: false, figure: false, grounded: false });
    expect(gateFailures(summarize([right]))).toEqual([]);
    expect(gateFailures(summarize([wrong]))).toHaveLength(4);
  });
});

describe("runEval", () => {
  it("runs the real agent and reports, counting errors as failures", async () => {
    const [c] = buildCases(data);
    if (!c) throw new Error("no cases");
    const llm = new ScriptedLlm([
      { calls: [{ name: "rank_companies", args: { metric: "revenue", limit: 3 } }] },
      `${c.mustMention} vendió ${c.expectedDisplay}.`,
      new Error("quota"),
    ]);
    const second = { ...c, id: "broken" };
    const run = await runEval(llm, data, [c, second]);
    expect(run.scores[0]).toMatchObject({ tool: true, entity: true, figure: true, grounded: true });
    expect(run.scores[1]?.error).toBe("quota");
    expect(run.summary).toMatchObject({ cases: 2, errors: 1, tool: 0.5 });
    expect(run.trace.calls).toBe(3);
    const md = report(run, [c, second]);
    expect(md).toContain("Right tool | 50%");
    expect(md).toContain("Gate failed");
  });
});
