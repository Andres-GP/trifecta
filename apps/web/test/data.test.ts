import { describe, expect, it } from "vitest";
import { DATA, byId, countryStats, median, sectorMedian, toRow } from "@/lib/data";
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
});
