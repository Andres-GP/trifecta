import {
  COUNTRIES,
  CHECKS,
  RATIOS,
  SECTORS,
  formatMoney,
  formatUsd,
  checks,
  comparable,
  fold,
  growth,
  reorganized,
  ratio,
  ratios,
  type Company,
  type Country,
  type Dataset,
  type Growth,
  type HistoryFile,
  type RatioName,
  type Sector,
} from "@trifecta/data";
import { z } from "zod";
import { numbersIn, ungroundedNumbers } from "./grounding.js";
import type { Llm, Message, ToolCall, ToolResult, ToolSpec } from "./llm.js";

/**
 * A cross-market analyst. It finds, ranks and compares companies from
 * Colombia, Chile and Peru through deterministic tools over one dataset, and
 * a guardrail checks that every number in its answer came from a tool.
 */

const COUNTRY = z.enum(["CO", "CL", "PE"]);
const SECTOR = z.enum(Object.keys(SECTORS) as [Sector, ...Sector[]]);
const METRIC = z.enum(["revenue", "netIncome", "totalAssets", ...Object.keys(RATIOS)] as [
  string,
  ...string[],
]);

const FindArgs = z.object({
  query: z.string().optional().describe("Part of the company name, in any case"),
  country: COUNTRY.optional(),
  sector: SECTOR.optional(),
  limit: z.number().int().min(1).max(15).optional(),
});
const RankArgs = z.object({
  metric: METRIC.describe(
    "revenue, netIncome, totalAssets (in US dollars) or a ratio: netMargin, roe, roa, debtRatio, currentRatio",
  ),
  country: COUNTRY.optional(),
  sector: SECTOR.optional(),
  order: z.enum(["desc", "asc"]).optional(),
  limit: z.number().int().min(1).max(15).optional(),
});
const CompareArgs = z.object({ ids: z.array(z.string()).min(2).max(6) });

const HistoryArgs = z.object({ id: z.string() });
const GrowthArgs = z.object({
  country: COUNTRY.optional(),
  sector: SECTOR.optional(),
  order: z.enum(["desc", "asc"]).optional(),
  limit: z.number().int().min(1).max(15).optional(),
});

/** Below this many dollars of sales, yearly growth in % is mostly noise. */
const MIN_REVENUE = 100_000_000;

export const HISTORY_TOOLS: readonly ToolSpec[] = [
  {
    name: "company_history",
    description:
      "Up to seven years of one company: margin, ROE and debt per year, sales growth per year split into real growth, inflation and exchange rate, and six yes-or-no health questions.",
    parameters: z.toJSONSchema(HistoryArgs),
  },
  {
    name: "rank_growth",
    description:
      "Rank companies by real sales growth per year (inflation removed) over their comparable years. Leaves out banks, companies whose sales jumped or sank in a single year, and companies under US$ 100 million in sales. order asc gives the ones that shrank most.",
    parameters: z.toJSONSchema(GrowthArgs),
  },
];

export const TOOLS: readonly ToolSpec[] = [
  {
    name: "find_companies",
    description: `Find companies by name, country (CO, CL, PE) or sector (${Object.keys(SECTORS).join(", ")}). Returns ids for the other tools.`,
    parameters: z.toJSONSchema(FindArgs),
  },
  {
    name: "rank_companies",
    description:
      "Rank companies by a metric, optionally within one country or sector. Amounts are in US dollars; ratios need no conversion.",
    parameters: z.toJSONSchema(RankArgs),
  },
  {
    name: "compare_companies",
    description:
      "Side by side: figures in US dollars and in the currency each company reports in, ratios with formulas, source and exchange rates used.",
    parameters: z.toJSONSchema(CompareArgs),
  },
];

const SYSTEM = `You are Trifecta, an analyst comparing companies from Colombia, Chile and Peru, the three markets merging into nuam.
Answer in the user's language, in short paragraphs or a short list, for a regular investor.
- Use tools for every fact. Never compute, convert or estimate numbers: copy figures exactly as the tools return them, including the display strings for amounts.
- Amounts are compared in US dollars. Mention once that flows use the year's average rate and balances the year-end rate.
- Ratios (margins, ROE, debt) compare across countries without conversion: prefer them for "who is better" questions.
- Say which year the data is from and which regulator published it (Supersociedades, CMF or SMV).
- For growth or trends use company_history or rank_growth when available. Lead with real growth, and name the years it covers.
- Banks and insurers do not compare well with other companies: say so if they show up.
- This is public filing data, not investment advice. Say so briefly at the end.`;

function row(c: Company) {
  return {
    id: c.id,
    name: c.name,
    country: COUNTRIES[c.country].name,
    sector: SECTORS[c.sector],
    revenue_usd: formatUsd(c.usd.revenue),
  };
}

function metricValue(c: Company, metric: string): number | null {
  if (metric === "revenue" || metric === "netIncome" || metric === "totalAssets")
    return c.usd[metric] ?? null;
  return ratios(c.figures)[metric as RatioName];
}

function display(metric: string, v: number): string {
  if (metric in RATIOS) {
    const r = RATIOS[metric as RatioName];
    return r.unit === "%" ? `${v.toLocaleString("es-CO")} %` : `${v.toLocaleString("es-CO")}x`;
  }
  return formatUsd(v);
}

const signed = (v: number) => `${v > 0 ? "+" : ""}${v.toLocaleString("es-CO")} %`;

function split(g: Growth) {
  return {
    years: `${String(g.from)}-${String(g.to)}`,
    real_growth_per_year: signed(g.real),
    inflation_per_year: signed(g.prices),
    exchange_rate_effect_per_year: signed(g.currency),
    growth_in_dollars_per_year: signed(g.dollars),
  };
}

export function execute(data: Dataset, call: ToolCall, past?: HistoryFile): unknown {
  const trend = (id: string) => {
    const run = comparable(past?.companies[id] ?? []);
    return { run, g: past && run.length >= 3 ? growth(run, past) : null };
  };
  const pool = (country?: Country, sector?: Sector) =>
    data.companies.filter(
      (c) => (!country || c.country === country) && (!sector || c.sector === sector),
    );
  switch (call.name) {
    case "find_companies": {
      const a = FindArgs.parse(call.args);
      const q = a.query ? fold(a.query) : "";
      const hits = pool(a.country, a.sector).filter((c) => !q || fold(c.name).includes(q));
      return { year: data.year, total: hits.length, results: hits.slice(0, a.limit ?? 8).map(row) };
    }
    case "rank_companies": {
      const a = RankArgs.parse(call.args);
      const scored = pool(a.country, a.sector)
        .map((c) => ({ c, v: metricValue(c, a.metric) }))
        .filter((x): x is { c: Company; v: number } => x.v !== null);
      scored.sort((x, y) => (a.order === "asc" ? x.v - y.v : y.v - x.v));
      return {
        year: data.year,
        metric: a.metric,
        formula: a.metric in RATIOS ? RATIOS[a.metric as RatioName].formula : "in US dollars",
        ranking: scored.slice(0, a.limit ?? 10).map(({ c, v }, i) => ({
          rank: i + 1,
          ...row(c),
          value: display(a.metric, v),
        })),
      };
    }
    case "compare_companies": {
      const { ids } = CompareArgs.parse(call.args);
      const found = ids.map((id) => data.companies.find((c) => c.id === id));
      return {
        year: data.year,
        exchange_rates: data.fx.map((r) => ({
          currency: r.currency,
          average: r.average,
          year_end: r.yearEnd,
        })),
        companies: found.map((c, i) =>
          c
            ? {
                ...row(c),
                regulator: c.source.regulator,
                reports_in: c.currency,
                revenue: {
                  usd: formatUsd(c.usd.revenue),
                  local: formatMoney(c.figures.revenue, c.currency),
                },
                net_income: {
                  usd: formatUsd(c.usd.netIncome),
                  local: formatMoney(c.figures.netIncome, c.currency),
                },
                total_assets: { usd: formatUsd(c.usd.totalAssets) },
                ratios: Object.fromEntries(
                  (Object.keys(RATIOS) as RatioName[]).flatMap((k) => {
                    const v = ratios(c.figures)[k];
                    return v === null ? [] : [[RATIOS[k].label, display(k, v)]];
                  }),
                ),
              }
            : { id: ids[i], error: "unknown id, use find_companies first" },
        ),
      };
    }
    case "company_history": {
      const { id } = HistoryArgs.parse(call.args);
      const c = data.companies.find((x) => x.id === id);
      if (!c || !past) return { error: "unknown id, use find_companies first" };
      const { run, g } = trend(id);
      const questions = checks(run, past);
      return {
        ...row(c),
        regulator: c.source.regulator,
        reports_in: c.currency,
        years: run.map((p) => ({
          year: p.year,
          ...Object.fromEntries(
            (["netMargin", "roe", "debtRatio"] as const).flatMap((k) => {
              const v = ratio(p.figures, k);
              return v === null ? [] : [[RATIOS[k].label, display(k, v)]];
            }),
          ),
        })),
        growth: g ? split(g) : "fewer than three comparable years",
        questions: questions?.map((q) => ({
          question: CHECKS[q.id].question,
          answer: q.pass ? "Sí" : "No",
        })),
        questions_passed: questions
          ? `${String(questions.filter((q) => q.pass).length)} de ${String(questions.length)}`
          : undefined,
      };
    }
    case "rank_growth": {
      const a = GrowthArgs.parse(call.args);
      const list = pool(a.country, a.sector)
        .filter((c) => c.sector !== "financial" && (c.usd.revenue ?? 0) >= MIN_REVENUE)
        .flatMap((c) => {
          const { run, g } = trend(c.id);
          return g && !reorganized(run) ? [{ c, g }] : [];
        })
        .sort((x, y) => (a.order === "asc" ? x.g.real - y.g.real : y.g.real - x.g.real));
      return {
        compared: list.length,
        ranking: list
          .slice(0, a.limit ?? 10)
          .map(({ c, g }, i) => ({ rank: i + 1, ...row(c), ...split(g) })),
      };
    }
    default:
      return { error: `Unknown tool ${call.name}` };
  }
}

export interface AgentStep {
  readonly tool: string;
  readonly args: Record<string, unknown>;
  readonly output: unknown;
}

export interface AgentResult {
  readonly answer: string;
  readonly steps: readonly AgentStep[];
  /** False when the answer kept numbers no tool produced. The UI must flag it. */
  readonly grounded: boolean;
  readonly ungrounded: readonly string[];
  /** Company ids the tools returned, so the UI can link to them. */
  readonly companies: readonly string[];
}

export interface AgentOptions {
  readonly maxSteps?: number;
  /** Earlier years. Without them the agent has no history tools. */
  readonly past?: HistoryFile;
  readonly history?: readonly { readonly role: "user" | "model"; readonly text: string }[];
}

export async function runAgent(
  llm: Llm,
  data: Dataset,
  question: string,
  options: AgentOptions = {},
): Promise<AgentResult> {
  const maxSteps = options.maxSteps ?? 8;
  const tools = options.past ? [...TOOLS, ...HISTORY_TOOLS] : TOOLS;
  const messages: Message[] = [
    ...(options.history ?? []).map((h): Message =>
      h.role === "user"
        ? { role: "user", text: h.text }
        : { role: "model", text: h.text, toolCalls: [] },
    ),
    { role: "user", text: question },
  ];
  const steps: AgentStep[] = [];
  // Numbers the person wrote ("90 días") may be repeated back to them.
  const numbers = numbersIn([
    question,
    ...(options.history ?? []).flatMap((h) => (h.role === "user" ? [h.text] : [])),
  ]);
  const seen = new Set<string>();
  let retried = false;

  for (let step = 0; step < maxSteps; step++) {
    // On the last step there are no tools left to call: it has to answer with what it has.
    const result = await llm.generate({
      system: SYSTEM,
      messages,
      tools: step > 0 && step === maxSteps - 1 ? [] : tools,
      temperature: 0.2,
    });
    messages.push({
      role: "model",
      text: result.text,
      toolCalls: result.toolCalls,
      raw: result.raw,
    });

    if (result.toolCalls.length > 0) {
      const results: ToolResult[] = result.toolCalls.map((call) => {
        try {
          return { call, output: execute(data, call, options.past) };
        } catch (error) {
          return {
            call,
            output: { error: error instanceof Error ? error.message : String(error) },
          };
        }
      });
      for (const { call, output } of results) {
        numbersIn(output, numbers);
        for (const m of JSON.stringify(output).matchAll(/"id":"((?:co|cl|pe)-\d+)"/g))
          if (m[1]) seen.add(m[1]);
        steps.push({ tool: call.name, args: call.args, output });
      }
      messages.push({ role: "tool", results });
      continue;
    }

    const ungrounded = ungroundedNumbers(result.text, numbers);
    if (ungrounded.length > 0 && !retried) {
      retried = true;
      messages.push({
        role: "user",
        text: `Your answer has numbers no tool returned: ${ungrounded.join(", ")}. Rewrite it using only figures exactly as the tools returned them.`,
      });
      continue;
    }
    return {
      answer: result.text,
      steps,
      grounded: ungrounded.length === 0,
      ungrounded,
      companies: [...seen],
    };
  }
  throw new Error(`agent did not finish in ${String(maxSteps)} steps`);
}
