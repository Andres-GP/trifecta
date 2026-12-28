import { round } from "./fx.js";
import { ratio } from "./ratios.js";
import type { Currency, Figures, FxRate, Scope } from "./types.js";

/** Average yearly inflation of the economy a currency belongs to, in %. */
export interface Inflation {
  readonly currency: Currency;
  readonly year: number;
  readonly rate: number;
}

export interface YearPoint {
  readonly year: number;
  readonly currency: Currency;
  readonly scope: Scope;
  readonly figures: Figures;
}

export interface HistoryFile {
  readonly built: string;
  readonly years: readonly number[];
  readonly fx: readonly FxRate[];
  readonly inflation: readonly Inflation[];
  readonly companies: Readonly<Record<string, readonly YearPoint[]>>;
}

/** Assets equal liabilities plus equity, within 1%. Statements that fail are left out. */
export function balances(f: Figures): boolean {
  const { totalAssets: a, totalLiabilities: l, equity: e } = f;
  if (a === undefined || l === undefined || e === undefined || a <= 0) return false;
  return Math.abs(a - l - e) / a < 0.01;
}

/** More than 20 times up or down in one year is a unit mistake in the filing, not a business. */
const JUMP = 20;
const plausible = (a: YearPoint, b: YearPoint) => {
  const x = a.figures.totalAssets ?? 0;
  const y = b.figures.totalAssets ?? 0;
  return x > 0 && y > 0 && x / y < JUMP && y / x < JUMP;
};

/**
 * The latest run of consecutive years that can be compared: same currency, same scope
 * and no missing year. A company that went from separate to consolidated statements did
 * not grow, it started counting its subsidiaries.
 */
export function comparable(points: readonly YearPoint[]): YearPoint[] {
  const sorted = [...points].sort((a, b) => a.year - b.year);
  const run: YearPoint[] = [];
  for (const p of sorted.reverse()) {
    const next = run[0];
    if (
      next &&
      (p.year !== next.year - 1 ||
        p.currency !== next.currency ||
        p.scope !== next.scope ||
        !plausible(p, next))
    )
      break;
    run.unshift(p);
  }
  return run;
}

/**
 * Sales that more than doubled and a half, or fell below 40%, in a single year: almost always
 * a merger, a spin-off or a jump in a world price, like lithium in 2022. The numbers are right, but calling it
 * growth would mislead.
 */
export function reorganized(run: readonly YearPoint[]): boolean {
  return run.some((p, i) => {
    const before = run[i - 1]?.figures.revenue ?? 0;
    const now = p.figures.revenue ?? 0;
    return before > 0 && (now / before > 2.5 || now / before < 0.4);
  });
}

export interface Growth {
  readonly from: number;
  readonly to: number;
  /** All four are % per year, and (1+real)(1+prices)(1+currency) = 1+dollars. */
  readonly dollars: number;
  readonly real: number;
  readonly prices: number;
  readonly currency: number;
}

/**
 * Splits the growth of sales in dollars into what the company did (real), what inflation
 * did (prices) and what the exchange rate did (currency).
 */
export function growth(
  run: readonly YearPoint[],
  macro: Pick<HistoryFile, "fx" | "inflation">,
): Growth | null {
  const a = run[0];
  const b = run.at(-1);
  if (!a || !b || a === b) return null;
  const x = a.figures.revenue ?? 0;
  const y = b.figures.revenue ?? 0;
  if (x <= 0 || y <= 0) return null;
  const n = b.year - a.year;
  const yearly = (total: number) => total ** (1 / n);

  let prices = 1;
  for (let year = a.year + 1; year <= b.year; year++) {
    const i = macro.inflation.find((p) => p.currency === b.currency && p.year === year);
    if (!i) return null;
    prices *= 1 + i.rate / 100;
  }
  let currency = 1;
  if (b.currency !== "USD") {
    const rate = (year: number) =>
      macro.fx.find((r) => r.currency === b.currency && r.year === year)?.average;
    const before = rate(a.year);
    const after = rate(b.year);
    if (!before || !after) return null;
    currency = before / after;
  }
  const local = y / x;
  const pct = (v: number) => round((yearly(v) - 1) * 100, 1);
  return {
    from: a.year,
    to: b.year,
    dollars: pct(local * currency),
    real: pct(local / prices),
    prices: pct(prices),
    currency: pct(currency),
  };
}

export type CheckId = "profitable" | "realGrowth" | "marginUp" | "returnUp" | "debtDown" | "faster";

export const CHECKS: Record<CheckId, { question: string; detail: string }> = {
  profitable: {
    question: "¿Ganó plata todos los años?",
    detail: "Utilidad neta positiva en cada año comparable",
  },
  realGrowth: {
    question: "¿Vende más que antes, sin contar la inflación?",
    detail: "Ventas del último año contra las del primero, a precios constantes",
  },
  marginUp: {
    question: "¿Le queda más de cada venta que lo normal en ella?",
    detail: "Margen neto del último año contra su propia mediana",
  },
  returnUp: {
    question: "¿Le saca más a lo que tiene que el año pasado?",
    detail: "Utilidad sobre activos, último año contra el anterior",
  },
  debtDown: {
    question: "¿Debe menos que el año pasado?",
    detail: "Pasivos sobre activos, último año contra el anterior",
  },
  faster: {
    question: "¿Mueve más rápido sus activos?",
    detail: "Ventas sobre activos, último año contra el anterior",
  },
};

export interface Check {
  readonly id: CheckId;
  readonly pass: boolean;
}

const middle = (values: readonly number[]) => {
  const v = [...values].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? (v[m] ?? 0) : ((v[m - 1] ?? 0) + (v[m] ?? 0)) / 2;
};

/** Six yes-or-no questions over a run of at least three comparable years. */
export function checks(
  run: readonly YearPoint[],
  macro: Pick<HistoryFile, "fx" | "inflation">,
): Check[] | null {
  const last = run.at(-1);
  const prev = run.at(-2);
  if (!last || !prev || run.length < 3) return null;
  const g = growth(run, macro);
  const margins = run.map((p) => ratio(p.figures, "netMargin"));
  const roa = [ratio(prev.figures, "roa"), ratio(last.figures, "roa")] as const;
  const debt = [ratio(prev.figures, "debtRatio"), ratio(last.figures, "debtRatio")] as const;
  const turn = (p: YearPoint) => (p.figures.revenue ?? 0) / (p.figures.totalAssets ?? Infinity);
  const known = margins.filter((m) => m !== null);
  const now = margins.at(-1);
  if (!g || known.length < 3 || now === null || now === undefined) return null;
  if (roa[0] === null || roa[1] === null || debt[0] === null || debt[1] === null) return null;
  return [
    { id: "profitable", pass: run.every((p) => (p.figures.netIncome ?? -1) > 0) },
    { id: "realGrowth", pass: g.real > 0 },
    { id: "marginUp", pass: now > 0 && now >= middle(known) },
    { id: "returnUp", pass: roa[1] > roa[0] },
    { id: "debtDown", pass: debt[1] < debt[0] },
    { id: "faster", pass: turn(last) > turn(prev) },
  ];
}

export interface BacktestRow {
  /** How many of the six questions the company passed. */
  readonly passed: number;
  readonly cases: number;
  /** Share that lost money the following year, in %. */
  readonly lostNext: number;
}

/**
 * Do the questions say anything about the future? Every past year is asked with only the
 * data up to that year, and compared with the profit or loss of the next one.
 */
export function backtest(history: HistoryFile): BacktestRow[] {
  const tally = Array.from({ length: Object.keys(CHECKS).length + 1 }, () => ({ n: 0, lost: 0 }));
  for (const points of Object.values(history.companies)) {
    for (const next of points) {
      const run = comparable(points.filter((p) => p.year < next.year));
      const result = run.at(-1)?.year === next.year - 1 ? checks(run, history) : null;
      const slot = result && tally[result.filter((c) => c.pass).length];
      if (!slot || next.figures.netIncome === undefined) continue;
      slot.n++;
      if (next.figures.netIncome < 0) slot.lost++;
    }
  }
  return tally.map((t, passed) => ({
    passed,
    cases: t.n,
    lostNext: t.n ? Math.round((t.lost / t.n) * 100) : 0,
  }));
}
