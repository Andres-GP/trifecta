import { describe, expect, it } from "vitest";
import {
  backtest,
  balances,
  checks,
  comparable,
  growth,
  reorganized,
  type HistoryFile,
  type YearPoint,
} from "../src/index.js";

const point = (
  year: number,
  revenue: number,
  netIncome = 10,
  over: Partial<YearPoint> = {},
): YearPoint => ({
  year,
  currency: "COP",
  scope: "consolidated",
  figures: { revenue, netIncome, totalAssets: 200, totalLiabilities: 100, equity: 100 },
  ...over,
});

const macro: Pick<HistoryFile, "fx" | "inflation"> = {
  fx: [2020, 2021, 2022, 2023].map((year, i) => ({
    currency: "COP",
    year,
    average: 4000 * 1.1 ** i,
    yearEnd: 4000,
    source: "x",
  })),
  inflation: [2020, 2021, 2022, 2023].flatMap((year) => [
    { currency: "COP", year, rate: 10 },
    { currency: "USD", year, rate: 2 },
  ]),
};

describe("comparable years", () => {
  it("stops at a gap, a new currency, another scope or a unit mistake", () => {
    const [first, middle, last] = [point(2020, 100), point(2021, 100), point(2022, 100)] as const;
    expect(comparable([last, middle, first]).map((p) => p.year)).toEqual([2020, 2021, 2022]);
    expect(comparable([first, last]).map((p) => p.year)).toEqual([2022]);
    expect(comparable([point(2021, 1, 1, { currency: "USD" }), last])).toHaveLength(1);
    expect(comparable([point(2021, 1, 1, { scope: "separate" }), last])).toHaveLength(1);
    const thousand = point(2021, 1, 1, { figures: { revenue: 1, totalAssets: 200_000 } });
    expect(comparable([thousand, last])).toHaveLength(1);
    expect(comparable([])).toEqual([]);
  });

  it("only accepts statements that balance", () => {
    expect(balances({ totalAssets: 100, totalLiabilities: 60, equity: 40 })).toBe(true);
    expect(balances({ totalAssets: 100, totalLiabilities: 60, equity: 30 })).toBe(false);
    expect(balances({ totalAssets: 100 })).toBe(false);
  });
});

describe("growth", () => {
  it("knows a merger or a spin-off from growth", () => {
    expect(reorganized([point(2020, 100), point(2021, 200), point(2022, 100)])).toBe(false);
    expect(reorganized([point(2020, 100), point(2021, 300)])).toBe(true);
    expect(reorganized([point(2020, 100), point(2021, 20)])).toBe(true);
  });

  it("splits dollars into real growth, prices and currency", () => {
    // Sales +21% a year, inflation 10%, the peso loses 10% a year.
    const g = growth([point(2020, 100), point(2021, 121), point(2022, 146.41)], macro);
    expect(g).toEqual({ from: 2020, to: 2022, dollars: 10, real: 10, prices: 10, currency: -9.1 });
  });

  it("uses US inflation and no exchange rate for companies that report in dollars", () => {
    const usd = { currency: "USD" as const };
    const g = growth([point(2020, 100, 1, usd), point(2021, 102, 1, usd)], macro);
    expect(g).toMatchObject({ real: 0, prices: 2, currency: 0, dollars: 2 });
  });

  it("has no answer without two years, sales, inflation or a rate", () => {
    expect(growth([point(2020, 100)], macro)).toBeNull();
    expect(growth([point(2020, 0), point(2021, 5)], macro)).toBeNull();
    expect(growth([point(2020, 1), point(2021, 5)], { ...macro, inflation: [] })).toBeNull();
    expect(growth([point(2020, 1), point(2021, 5)], { ...macro, fx: [] })).toBeNull();
  });
});

describe("six questions", () => {
  const good = [point(2020, 100, 10), point(2021, 130, 13), point(2022, 170, 25)] as const;

  it("answers yes and no", () => {
    const pass = (run: readonly YearPoint[]) =>
      Object.fromEntries((checks(run, macro) ?? []).map((c) => [c.id, c.pass]));
    expect(pass(good)).toEqual({
      profitable: true,
      realGrowth: true,
      marginUp: true,
      returnUp: true,
      debtDown: false,
      faster: true,
    });
    const bad = [point(2020, 100, 10), point(2021, 90, 5), point(2022, 80, -5)];
    expect(Object.values(pass(bad)).some(Boolean)).toBe(false);
  });

  it("needs three years and known figures", () => {
    expect(checks(good.slice(1), macro)).toBeNull();
    const blank = { ...point(2022, 170), figures: { revenue: 170, totalAssets: 200 } };
    expect(checks([good[0], good[1], blank], macro)).toBeNull();
  });

  it("back-tests with only what was known at the time", () => {
    const rows = backtest({
      built: "x",
      years: [2020, 2021, 2022, 2023],
      ...macro,
      companies: {
        "co-1": [...good, point(2023, 100, -1)],
        "co-2": [...good, point(2023, 100, 1)],
      },
    });
    expect(rows).toHaveLength(7);
    expect(rows[5]).toEqual({ passed: 5, cases: 2, lostNext: 50 });
    expect(rows.reduce((s, r) => s + r.cases, 0)).toBe(2);
  });
});
