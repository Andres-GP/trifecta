import { FLOWS, type Currency, type Figures, type FxRate } from "./types.js";

/** Average and last value of a daily series. */
export function summarize(values: readonly number[]): { average: number; yearEnd: number } {
  const clean = values.filter((v) => Number.isFinite(v) && v > 0);
  const last = clean.at(-1);
  if (last === undefined) throw new Error("no exchange-rate values");
  const average = clean.reduce((s, v) => s + v, 0) / clean.length;
  return { average: round(average, 4), yearEnd: last };
}

export function round(n: number, digits = 2): number {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
}

/** Converts local figures to dollars: balance items at the year-end rate, flows at the average. */
export function toUsd(figures: Figures, currency: Currency, rate: FxRate | undefined): Figures {
  if (currency === "USD") return { ...figures };
  if (!rate || rate.currency !== currency) throw new Error(`no ${currency} rate`);
  const out: Figures = {};
  for (const [key, value] of Object.entries(figures) as [keyof Figures, number][]) {
    const divisor = FLOWS.includes(key) ? rate.average : rate.yearEnd;
    out[key] = Math.round(value / divisor);
  }
  return out;
}
