import raw from "@trifecta/data/data/history.json";
import {
  backtest,
  checks,
  comparable,
  growth,
  reorganized,
  type Check,
  type Company,
  type Growth,
  type HistoryFile,
  type YearPoint,
} from "@trifecta/data";
import { DATA } from "./data";

/** Seven years for ~330 companies, ~450 KB. Only server components import it. */
export const HISTORY = raw as unknown as HistoryFile;

export interface Track {
  readonly run: readonly YearPoint[];
  readonly growth: Growth | null;
  readonly checks: readonly Check[] | null;
  readonly passed: number | null;
}

export function track(id: string): Track {
  const run = comparable(HISTORY.companies[id] ?? []);
  const c = checks(run, HISTORY);
  return {
    run,
    // Two years are a jump, not a trend.
    growth: run.length >= 3 ? growth(run, HISTORY) : null,
    checks: c,
    passed: c ? c.filter((x) => x.pass).length : null,
  };
}

export const BACKTEST = backtest(HISTORY);

/** Companies below this size grow or shrink wildly in %, and would fill both ends of the list. */
export const MIN_REVENUE = 100_000_000;

export type Grower = Company & { readonly track: Track & { readonly growth: Growth } };

/** Everyone with a trend worth ranking: not a bank, big enough, three comparable years or more, no merger or spin-off. */
export const GROWERS: readonly Grower[] = DATA.companies
  .filter((c) => c.sector !== "financial" && (c.usd.revenue ?? 0) >= MIN_REVENUE)
  .flatMap((c) => {
    const t = track(c.id);
    return t.growth && !reorganized(t.run) ? [{ ...c, track: { ...t, growth: t.growth } }] : [];
  })
  .sort((a, b) => b.track.growth.real - a.track.growth.real);

/** Sales of each year in the money of the last one, so the bars compare. */
export function constantSales(run: readonly YearPoint[]): { year: number; value: number }[] {
  let factor = 1;
  const out: { year: number; value: number }[] = [];
  for (const p of [...run].reverse()) {
    out.unshift({ year: p.year, value: (p.figures.revenue ?? 0) * factor });
    const i = HISTORY.inflation.find((x) => x.currency === p.currency && x.year === p.year);
    factor *= 1 + (i?.rate ?? 0) / 100;
  }
  return out;
}
