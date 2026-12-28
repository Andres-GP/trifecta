/**
 * Builds data/trifecta.json (one fiscal year, the table) and data/history.json
 * (earlier years, exchange rates and inflation) for the largest companies of
 * Colombia, Chile and Peru.
 *
 *   pnpm --filter @trifecta/data dataset            # latest complete year
 *   YEAR=2024 pnpm --filter @trifecta/data dataset
 *   FULL=1 pnpm --filter @trifecta/data dataset     # download every past year again
 *
 * Every source is free and public. Raw downloads are cached in .cache/.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  COUNTRIES,
  balances,
  toUsd,
  type Company,
  type Currency,
  type Dataset,
  type Figures,
  type FxRate,
  type HistoryFile,
  type YearPoint,
} from "../src/index.js";
import { ROOT, chile, colombia, colombiaTop, fx, inflation, peru, type Raw } from "./sources.js";

const YEAR = Number(process.env.YEAR ?? new Date().getFullYear() - 1);
/** The CMF changed its XBRL files in 2018, and SMV's service starts to be complete in 2019. */
const FIRST = 2019;
const PAST = Array.from({ length: YEAR - FIRST }, (_, i) => FIRST + i);

function usable(f: Figures): boolean {
  return f.totalAssets !== undefined && f.totalAssets > 0 && f.revenue !== undefined;
}

const point = (c: Raw): YearPoint => ({
  year: c.year,
  currency: c.currency,
  scope: c.source.scope,
  figures: c.figures,
});

async function previous(): Promise<HistoryFile | null> {
  if (process.env.FULL) return null;
  try {
    return JSON.parse(await readFile(join(ROOT, "data", "history.json"), "utf8")) as HistoryFile;
  } catch {
    return null;
  }
}

async function main() {
  console.log(`Building ${String(YEAR)}…`);
  const old = await previous();
  const rates = await fx(YEAR);
  for (const r of rates)
    console.log(`  ${r.currency}: avg ${String(r.average)}, year-end ${String(r.yearEnd)}`);
  const rate = (c: Currency) => rates.find((r) => r.currency === c);

  // Everyone who was ever in a yearly top, so past winners that later sank are in the history too.
  const tops = await Promise.all([...PAST, YEAR].map((y) => colombiaTop(y)));
  const nits = [...new Set(tops.flat())];
  const latestTop = tops.at(-1) ?? [];
  const [co, cl, pe] = await Promise.all([colombia(YEAR, nits), chile(YEAR), peru(YEAR)]);
  const all = [...co, ...cl, ...pe].filter((c) => usable(c.figures));
  const companies: Company[] = all
    .filter((c) => c.country !== "CO" || latestTop.includes(c.taxId))
    .map((c) => ({ ...c, usd: toUsd(c.figures, c.currency, rate(c.currency)) }))
    .sort((a, b) => (b.usd.revenue ?? 0) - (a.usd.revenue ?? 0));

  for (const k of Object.keys(COUNTRIES))
    console.log(`  ${k}: ${String(companies.filter((c) => c.country === k).length)} companies`);

  const points = new Map<string, YearPoint[]>();
  const add = (id: string, p: YearPoint) => points.set(id, [...(points.get(id) ?? []), p]);
  const pastFx: FxRate[] = [];
  let dropped = 0;
  for (const y of PAST) {
    const kept = old?.fx.some((r) => r.year === y) ? old : null;
    if (kept) {
      pastFx.push(...kept.fx.filter((r) => r.year === y));
      for (const [id, list] of Object.entries(kept.companies))
        for (const p of list) if (p.year === y) add(id, p);
      continue;
    }
    const [r, ...parts] = await Promise.all([fx(y), colombia(y, nits), chile(y), peru(y)]);
    pastFx.push(...r);
    const list = parts.flat().filter((c) => usable(c.figures));
    const ok = list.filter((c) => balances(c.figures));
    dropped += list.length - ok.length;
    for (const c of ok) add(c.id, point(c));
    console.log(`  ${String(y)}: ${String(ok.length)} statements`);
  }
  for (const c of all) add(c.id, point(c));

  const history: HistoryFile = {
    built: new Date().toISOString(),
    years: [...PAST, YEAR],
    fx: [...pastFx, ...rates],
    inflation: await inflation([...PAST, YEAR]),
    companies: Object.fromEntries([...points].sort(([a], [b]) => a.localeCompare(b))),
  };
  const dataset: Dataset = { built: history.built, year: YEAR, fx: rates, companies };
  await mkdir(join(ROOT, "data"), { recursive: true });
  await writeFile(join(ROOT, "data", "trifecta.json"), `${JSON.stringify(dataset, null, 2)}\n`);
  // One company per line: small, and the monthly diff stays readable.
  const lines = Object.entries(history.companies).map(
    ([id, p]) => `${JSON.stringify(id)}:${JSON.stringify(p)}`,
  );
  await writeFile(
    join(ROOT, "data", "history.json"),
    `${JSON.stringify({ ...history, companies: undefined }).slice(0, -1)},"companies":{\n${lines.join(",\n")}\n}}\n`,
  );
  console.log(
    `Wrote ${String(companies.length)} companies and ${String(points.size)} histories (${String(dropped)} statements dropped because they do not balance).`,
  );
}

await main();
