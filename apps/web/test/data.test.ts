import { describe, expect, it } from "vitest";
import { DATA, byId, countryStats, median, sectorMedian, toRow } from "@/lib/data";
import { BACKTEST, GROWERS, constantSales, track } from "@/lib/history";
import { AskRequest } from "@/lib/types";

describe("dataset helpers", () => {
  it("has companies from the three countries", () => {
    for (const c of ["CO", "CL", "PE"] as const)
      expect(DATA.companies.some((x) => x.country === c)).toBe(true);
  });

  it("finds by id and builds slim rows", () => {
    const first = DATA.companies[0];
    expect(first).toBeDefined();
    if (!first) return;
    expect(byId(first.id)?.name).toBe(first.name);
    expect(toRow(first)).toMatchObject({ id: first.id, country: first.country });
  });

  it("computes medians and country stats without banks", () => {
    expect(median([3, null, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
    const co = countryStats("CO");
    expect(co.count).toBeGreaterThan(10);
    expect(co.top?.sector).not.toBe("financial");
    expect(sectorMedian("retail", "netMargin")).not.toBeNull();
  });

  it("validates questions", () => {
    expect(AskRequest.safeParse({ question: "¿Quién vende más?" }).success).toBe(true);
    expect(AskRequest.safeParse({ question: "x" }).success).toBe(false);
  });

  it("has a history for the companies in the table", () => {
    const long = DATA.companies.filter((c) => track(c.id).run.length >= 3);
    expect(long.length).toBeGreaterThan(DATA.companies.length * 0.8);
    // The last bar is the real figure: only earlier years are restated.
    const c = long[0];
    if (!c) return;
    expect(constantSales(track(c.id).run).at(-1)?.value).toBe(c.figures.revenue);
    expect(track("nobody")).toMatchObject({ growth: null, passed: null });
  });

  it("orders growers and keeps the promise of the back-test", () => {
    const real = GROWERS.map((g) => g.track.growth.real);
    expect(real).toEqual([...real].sort((a, b) => b - a));
    expect(GROWERS.some((g) => g.sector === "financial")).toBe(false);
    // More good answers, fewer losses next year. If this breaks, the page must stop saying it.
    const lost = BACKTEST.map((r) => r.lostNext);
    expect(lost).toEqual([...lost].sort((a, b) => b - a));
  });
});
