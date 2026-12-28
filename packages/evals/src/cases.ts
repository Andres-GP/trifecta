import {
  RATIOS,
  comparable,
  formatUsd,
  growth,
  reorganized,
  ratios,
  type Company,
  type Country,
  type Dataset,
  type HistoryFile,
  type RatioName,
  type Sector,
} from "@trifecta/data";

/**
 * Eval cases with ground truth computed from the dataset itself, so the
 * expected answer is exact and moves with the data. The agent never sees it.
 */
export interface Case {
  readonly id: string;
  readonly kind: "rank" | "lookup" | "compare";
  readonly question: string;
  /** Any of these tools counts as the right choice. */
  readonly tools: readonly string[];
  /** The company the answer has to land on. */
  readonly expectedId: string;
  /** A word from its name the answer must contain (accent and case folded). */
  readonly mustMention: string;
  /** The figure the answer should quote, as the tools display it. */
  readonly expectedDisplay: string;
}

type Metric = "revenue" | RatioName;

const COUNTRY_NAME: Record<Country, string> = { CO: "Colombia", CL: "Chile", PE: "Perú" };

function value(c: Company, m: Metric): number | null {
  return m === "revenue" ? (c.usd.revenue ?? null) : ratios(c.figures)[m];
}

function display(m: Metric, v: number): string {
  if (m === "revenue") return formatUsd(v);
  return RATIOS[m].unit === "%"
    ? `${v.toLocaleString("es-CO")} %`
    : `${v.toLocaleString("es-CO")}x`;
}

function best(
  pool: readonly Company[],
  m: Metric,
  order: "desc" | "asc" = "desc",
): { c: Company; v: number } {
  const scored = pool
    .map((c) => ({ c, v: value(c, m) }))
    .filter((x): x is { c: Company; v: number } => x.v !== null)
    .sort((a, b) => (order === "asc" ? a.v - b.v : b.v - a.v));
  const top = scored[0];
  if (!top) throw new Error(`no company has ${m}`);
  return top;
}

/** The most distinctive word of a name: what a person would type. */
export function keyword(name: string): string {
  const stop = new Set([
    "empresas",
    "sociedad",
    "compania",
    "compañia",
    "corporacion",
    "grupo",
    "banco",
    "de",
    "del",
    "la",
    "el",
    "y",
    "s.a.",
    "s.a.a.",
    "sas",
  ]);
  const words = name
    .toLowerCase()
    .split(/[\s,.-]+/)
    .filter((w) => w.length > 2 && !stop.has(w));
  return words[0] ?? name.toLowerCase();
}

function byId(data: Dataset, id: string): Company {
  const c = data.companies.find((x) => x.id === id);
  if (!c) throw new Error(`company ${id} is not in the dataset`);
  return c;
}

/** Hand-picked pairs and lookups; the ground truth still comes from the data. */
const LOOKUPS: readonly [string, string][] = [
  ["cl-90749000", "Falabella en Chile"],
  ["pe-20100147514", "Southern Peru Copper"],
  ["co-860005224", "Bavaria"],
];
const PAIRS: readonly [string, string, string, string, Metric, string][] = [
  ["cl-93834000", "Cencosud", "cl-90749000", "Falabella", "netMargin", "mejor margen neto"],
  ["cl-93007000", "SQM", "pe-20100147514", "Southern Peru Copper", "revenue", "más ingresos"],
  [
    "co-900017447",
    "Falabella de Colombia",
    "pe-20100128056",
    "Saga Falabella en Perú",
    "debtRatio",
    "menos deuda sobre activos",
  ],
];
const SECTORS_TO_RANK: readonly [Sector, string][] = [
  ["mining", "minera"],
  ["retail", "empresa de comercio"],
  ["consumer", "empresa de alimentos y bebidas"],
];

/** The company whose sales grew most without inflation, recomputed here instead of asking the tool. */
function growthCases(data: Dataset, past: HistoryFile): Case[] {
  return (["CL", "CO"] as const).flatMap((country): Case[] => {
    const top = data.companies
      .filter((c) => c.country === country && c.sector !== "financial")
      .filter((c) => (c.usd.revenue ?? 0) >= 100_000_000)
      .flatMap((c) => {
        const run = comparable(past.companies[c.id] ?? []);
        const g = run.length >= 3 && !reorganized(run) ? growth(run, past) : null;
        return g ? [{ c, real: g.real }] : [];
      })
      .sort((a, b) => b.real - a.real)[0];
    if (!top) return [];
    return [
      {
        id: `growth-${country}`,
        kind: "rank",
        question: `Sin contar la inflación, ¿qué empresa de ${COUNTRY_NAME[country]} creció más en ventas por año, y cuánto?`,
        tools: ["rank_growth"],
        expectedId: top.c.id,
        mustMention: keyword(top.c.name),
        expectedDisplay: `${top.real.toLocaleString("es-CO")} %`,
      },
    ];
  });
}

export function buildCases(data: Dataset, past?: HistoryFile): Case[] {
  const cases: Case[] = past ? growthCases(data, past) : [];
  const all = data.companies;
  const make = (
    c: Omit<Case, "mustMention" | "expectedDisplay">,
    co: Company,
    m: Metric,
    v: number,
  ) => cases.push({ ...c, mustMention: keyword(co.name), expectedDisplay: display(m, v) });

  {
    const { c, v } = best(all, "revenue");
    make(
      {
        id: "rank-revenue-all",
        kind: "rank",
        question: "¿Cuál es la empresa que más vendió entre Colombia, Chile y Perú?",
        tools: ["rank_companies"],
        expectedId: c.id,
      },
      c,
      "revenue",
      v,
    );
  }
  for (const country of ["CO", "CL", "PE"] as const) {
    const { c, v } = best(
      all.filter((x) => x.country === country),
      "revenue",
    );
    make(
      {
        id: `rank-revenue-${country}`,
        kind: "rank",
        question: `¿Cuál es la empresa con más ingresos en ${COUNTRY_NAME[country]}?`,
        tools: ["rank_companies"],
        expectedId: c.id,
      },
      c,
      "revenue",
      v,
    );
  }
  for (const [sector, label] of SECTORS_TO_RANK) {
    const { c, v } = best(
      all.filter((x) => x.sector === sector),
      "netMargin",
    );
    make(
      {
        id: `rank-margin-${sector}`,
        kind: "rank",
        question: `¿Qué ${label} tiene el mejor margen neto en los tres países?`,
        tools: ["rank_companies"],
        expectedId: c.id,
      },
      c,
      "netMargin",
      v,
    );
  }
  {
    const pool = all.filter((x) => x.country === "CL" && x.sector !== "financial");
    const { c, v } = best(pool, "debtRatio", "asc");
    make(
      {
        id: "rank-debt-CL",
        kind: "rank",
        question: "Sin contar bancos, ¿qué empresa chilena tiene menos deuda sobre activos?",
        tools: ["rank_companies"],
        expectedId: c.id,
      },
      c,
      "debtRatio",
      v,
    );
  }
  for (const [id, label] of LOOKUPS) {
    const c = byId(data, id);
    const v = c.usd.revenue;
    if (v === undefined) continue;
    make(
      {
        id: `lookup-${id}`,
        kind: "lookup",
        question: `¿Cuánto vendió ${label} en ${String(data.year)}, en dólares?`,
        tools: ["find_companies", "compare_companies"],
        expectedId: c.id,
      },
      c,
      "revenue",
      v,
    );
  }
  for (const [a, la, b, lb, m, phrase] of PAIRS) {
    const ca = byId(data, a);
    const cb = byId(data, b);
    const { c, v } = best([ca, cb], m, m === "debtRatio" ? "asc" : "desc");
    make(
      {
        id: `compare-${a}-${b}`,
        kind: "compare",
        question: `¿Quién tiene ${phrase}, ${la} o ${lb}?`,
        tools: ["compare_companies", "rank_companies"],
        expectedId: c.id,
      },
      c,
      m,
      v,
    );
  }
  return cases;
}
