import type { Company, Dataset } from "@trifecta/data";
import { describe, expect, it } from "vitest";
import { execute, numbersIn, parseNumber, runAgent, ungroundedNumbers } from "../src/index.js";
import { ScriptedLlm } from "./fake.js";

function company(
  id: string,
  name: string,
  country: Company["country"],
  sector: Company["sector"],
  revenue: number,
  netIncome: number,
): Company {
  const figures = {
    revenue,
    netIncome,
    totalAssets: revenue * 2,
    totalLiabilities: revenue,
    equity: revenue,
    currentAssets: 30,
    currentLiabilities: 20,
  };
  return {
    id,
    country,
    taxId: id.slice(3),
    name,
    sector,
    activity: "x",
    year: 2025,
    currency: "USD",
    figures,
    usd: figures,
    source: { regulator: "CMF", filing: "f", url: "u", scope: "consolidated" },
  };
}

const DATA: Dataset = {
  built: "x",
  year: 2025,
  fx: [{ currency: "COP", year: 2025, average: 4000, yearEnd: 3800, source: "TRM" }],
  companies: [
    company("cl-1", "Falabella", "CL", "retail", 12_000_000_000, 2_000_000_000),
    company("co-2", "Éxito Colombiano", "CO", "retail", 4_000_000_000, -100_000_000),
    company("pe-3", "Alicorp", "PE", "consumer", 3_000_000_000, 150_000_000),
  ],
};

describe("tools", () => {
  it("finds by name without accents, by country and by sector", () => {
    const out = execute(DATA, { name: "find_companies", args: { query: "exito" } }) as {
      results: { id: string }[];
    };
    expect(out.results.map((r) => r.id)).toEqual(["co-2"]);
    const all = execute(DATA, { name: "find_companies", args: { sector: "retail" } }) as {
      total: number;
    };
    expect(all.total).toBe(2);
  });

  it("ranks by dollars and by ratios, both ways", () => {
    const byRevenue = execute(DATA, {
      name: "rank_companies",
      args: { metric: "revenue", limit: 2 },
    }) as { ranking: { id: string; value: string }[] };
    expect(byRevenue.ranking.map((r) => r.id)).toEqual(["cl-1", "co-2"]);
    expect(byRevenue.ranking[0]?.value).toBe("US$ 12 mil M");
    const byMargin = execute(DATA, {
      name: "rank_companies",
      args: { metric: "netMargin", order: "asc", country: "CO" },
    }) as { ranking: { value: string }[]; formula: string };
    expect(byMargin.ranking[0]?.value).toBe("-2,5 %");
    expect(byMargin.formula).toMatch(/Ingresos/);
    const byLiquidity = execute(DATA, {
      name: "rank_companies",
      args: { metric: "currentRatio" },
    }) as { ranking: { value: string }[] };
    expect(byLiquidity.ranking[0]?.value).toBe("1,5x");
  });

  it("compares in dollars and local currency, and flags unknown ids", () => {
    const out = execute(DATA, {
      name: "compare_companies",
      args: { ids: ["cl-1", "nope"] },
    }) as { companies: Record<string, unknown>[]; exchange_rates: unknown[] };
    expect(out.companies[0]).toMatchObject({ regulator: "CMF", reports_in: "USD" });
    expect(out.companies[1]).toMatchObject({ error: expect.stringMatching(/unknown/) as string });
    expect(out.exchange_rates).toHaveLength(1);
  });

  it("rejects bad arguments and unknown tools", () => {
    expect(() => execute(DATA, { name: "rank_companies", args: { metric: "vibes" } })).toThrow();
    expect(execute(DATA, { name: "nope", args: {} })).toEqual({ error: "Unknown tool nope" });
  });
});

describe("agent", () => {
  it("answers from tool output and collects company ids", async () => {
    const llm = new ScriptedLlm([
      { calls: [{ name: "rank_companies", args: { metric: "revenue", limit: 1 } }] },
      "Falabella lidera con US$ 12 mil M en 2025.",
    ]);
    const r = await runAgent(llm, DATA, "¿Quién vende más?");
    expect(r.grounded).toBe(true);
    expect(r.companies).toEqual(["cl-1"]);
    expect(r.steps).toHaveLength(1);
  });

  it("retries once when a number was invented, then flags it", async () => {
    const llm = new ScriptedLlm([
      { calls: [{ name: "find_companies", args: { query: "alicorp" } }] },
      "Alicorp vende US$ 99 mil M.",
      "Alicorp vende US$ 98 mil M.",
    ]);
    const r = await runAgent(llm, DATA, "¿Cuánto vende Alicorp?", {
      history: [
        { role: "user", text: "hola" },
        { role: "model", text: "hola" },
      ],
    });
    expect(r.grounded).toBe(false);
    expect(r.ungrounded).toEqual(["98"]);
    expect(llm.requests[2]?.messages.at(-1)).toMatchObject({ role: "user" });
  });

  it("turns tool errors into data for the model and gives up after max steps", async () => {
    const llm = new ScriptedLlm([
      { calls: [{ name: "rank_companies", args: { metric: "vibes" } }] },
      "No pude.",
    ]);
    const r = await runAgent(llm, DATA, "?");
    expect(r.steps[0]?.output).toMatchObject({ error: expect.any(String) as string });
    const loop = new ScriptedLlm([{ calls: [{ name: "find_companies", args: {} }] }]);
    await expect(runAgent(loop, DATA, "?", { maxSteps: 1 })).rejects.toThrow(/did not finish/);
  });
});

describe("grounding", () => {
  it("parses Spanish and English numbers and ignores years", () => {
    expect(parseNumber("13.553.691.762")).toBe(13553691762);
    expect(parseNumber("1,234.5")).toBe(1234.5);
    expect(parseNumber("12,5")).toBe(12.5);
    const known = numbersIn({ a: "US$ 12 mil M", b: [7.25], c: { d: 3 } });
    expect(ungroundedNumbers("En 2025 fueron 12 y 7,3 pero no 44", known)).toEqual(["44"]);
  });
});
