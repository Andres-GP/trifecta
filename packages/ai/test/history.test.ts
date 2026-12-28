import type { Company, Dataset, HistoryFile, YearPoint } from "@trifecta/data";
import { describe, expect, it } from "vitest";
import { execute, runAgent } from "../src/index.js";
import { ScriptedLlm } from "./fake.js";

const figures = (revenue: number) => ({
  revenue,
  netIncome: revenue / 10,
  totalAssets: 1e9,
  totalLiabilities: 5e8,
  equity: 5e8,
});
const company = (id: string, name: string, revenue: number): Company => ({
  id,
  country: "CL",
  taxId: id.slice(3),
  name,
  sector: "retail",
  activity: "x",
  year: 2025,
  currency: "USD",
  figures: figures(revenue),
  usd: figures(revenue),
  source: { regulator: "CMF", filing: "f", url: "u", scope: "consolidated" },
});
const run = (...sales: number[]): YearPoint[] =>
  sales.map((s, i) => ({
    year: 2026 - sales.length + i,
    currency: "USD",
    scope: "consolidated",
    figures: figures(s),
  }));

const DATA: Dataset = {
  built: "x",
  year: 2025,
  fx: [],
  companies: [
    company("cl-1", "Sube", 4e8),
    company("cl-2", "Baja", 2e8),
    company("cl-3", "Chica", 1e6),
    company("cl-4", "Nueva", 3e8),
  ],
};
const PAST: HistoryFile = {
  built: "x",
  years: [2023, 2024, 2025],
  fx: [],
  inflation: [2023, 2024, 2025].map((year) => ({ currency: "USD", year, rate: 0 })),
  companies: {
    "cl-1": run(1e8, 2e8, 4e8),
    "cl-2": run(8e8, 4e8, 2e8),
    "cl-3": run(1e5, 1e6, 1e6),
    "cl-4": run(3e8),
  },
};

describe("history tools", () => {
  it("ranks by real growth, both ways, without tiny or new companies", () => {
    const names = (args: Record<string, unknown>) =>
      (
        execute(DATA, { name: "rank_growth", args }, PAST) as {
          ranking: { name: string; real_growth_per_year: string }[];
        }
      ).ranking.map((r) => `${r.name} ${r.real_growth_per_year}`);
    expect(names({})).toEqual(["Sube +100 %", "Baja -50 %"]);
    expect(names({ order: "asc", limit: 1 })).toEqual(["Baja -50 %"]);
    expect(names({ country: "PE" })).toEqual([]);
  });

  it("tells one company's story", () => {
    const h = execute(DATA, { name: "company_history", args: { id: "cl-1" } }, PAST) as {
      years: unknown[];
      questions_passed: string;
    };
    expect(h.years).toHaveLength(3);
    expect(h.questions_passed).toMatch(/de 6$/);
    expect(execute(DATA, { name: "company_history", args: { id: "cl-4" } }, PAST)).toMatchObject({
      growth: "fewer than three comparable years",
    });
    expect(execute(DATA, { name: "company_history", args: { id: "no" } }, PAST)).toHaveProperty(
      "error",
    );
    expect(execute(DATA, { name: "company_history", args: { id: "cl-1" } })).toHaveProperty(
      "error",
    );
  });

  it("takes the tools away on the last step, so it has to answer", async () => {
    const again = { calls: [{ name: "rank_growth", args: {} }] };
    const llm = new ScriptedLlm([again, again, "Sube creció más."]);
    const r = await runAgent(llm, DATA, "¿Quién creció más?", { past: PAST, maxSteps: 3 });
    expect(r.answer).toBe("Sube creció más.");
    expect(llm.requests.map((q) => q.tools?.length ?? 0)).toEqual([5, 5, 0]);
  });

  it("only offers them when there is a past to read", async () => {
    const llm = new ScriptedLlm([
      { calls: [{ name: "rank_growth", args: {} }] },
      "Sube creció +100 % por año.",
    ]);
    const r = await runAgent(llm, DATA, "¿Quién creció más?", { past: PAST });
    expect(r.grounded).toBe(true);
    expect(r.steps[0]?.tool).toBe("rank_growth");
  });
});
