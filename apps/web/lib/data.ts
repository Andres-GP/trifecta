import raw from "@trifecta/data/data/trifecta.json";
import {
  COUNTRIES,
  SECTORS,
  ratios,
  type Company,
  type Country,
  type Dataset,
  type RatioName,
} from "@trifecta/data";
import type { Row } from "./types";

/** The dataset is ~200 KB and ships with the build: no database, nothing to keep running. */
export const DATA = raw as unknown as Dataset;

export function byId(id: string): Company | undefined {
  return DATA.companies.find((c) => c.id === id);
}

export function toRow(c: Company, realGrowth: number | null = null): Row {
  const r = ratios(c.figures);
  return {
    id: c.id,
    name: c.name,
    country: c.country,
    sector: c.sector,
    sectorLabel: SECTORS[c.sector],
    revenue: c.usd.revenue ?? null,
    netIncome: c.usd.netIncome ?? null,
    totalAssets: c.usd.totalAssets ?? null,
    netMargin: r.netMargin,
    roe: r.roe,
    debtRatio: r.debtRatio,
    realGrowth,
  };
}

export function median(values: readonly (number | null)[]): number | null {
  const v = values.filter((x): x is number => x !== null).sort((a, b) => a - b);
  if (v.length === 0) return null;
  const mid = Math.floor(v.length / 2);
  return v.length % 2 ? (v[mid] ?? null) : ((v[mid - 1] ?? 0) + (v[mid] ?? 0)) / 2;
}

/** Medians skip banks and insurers: their balance sheets would drown everyone else's ratios. */
export function countryStats(country: Country) {
  const all = DATA.companies.filter((c) => c.country === country);
  const real = all.filter((c) => c.sector !== "financial");
  const of = (name: RatioName) => median(real.map((c) => ratios(c.figures)[name]));
  const top = [...real].sort((a, b) => (b.usd.revenue ?? 0) - (a.usd.revenue ?? 0))[0];
  return {
    country,
    name: COUNTRIES[country].name,
    regulator: COUNTRIES[country].regulator,
    count: all.length,
    netMargin: of("netMargin"),
    roe: of("roe"),
    debtRatio: of("debtRatio"),
    top,
  };
}

export function sectorMedian(sector: Company["sector"], name: RatioName, country?: Country) {
  return median(
    DATA.companies
      .filter((c) => c.sector === sector && (!country || c.country === country))
      .map((c) => ratios(c.figures)[name]),
  );
}
