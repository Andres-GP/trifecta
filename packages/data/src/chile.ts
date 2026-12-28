import type { Currency, Figures } from "./types.js";

/**
 * Chile's CMF publishes each company's IFRS statements as XBRL. This reads the
 * handful of facts we compare, from the contexts that describe the whole company
 * (no segment or dimension) at the end of the reporting year.
 */

const TAGS: Record<keyof Figures, { tag: string; kind: "instant" | "duration" }> = {
  totalAssets: { tag: "Assets", kind: "instant" },
  totalLiabilities: { tag: "Liabilities", kind: "instant" },
  equity: { tag: "Equity", kind: "instant" },
  currentAssets: { tag: "CurrentAssets", kind: "instant" },
  currentLiabilities: { tag: "CurrentLiabilities", kind: "instant" },
  cash: { tag: "CashAndCashEquivalents", kind: "instant" },
  revenue: { tag: "Revenue", kind: "duration" },
  netIncome: { tag: "ProfitLoss", kind: "duration" },
};

interface Context {
  readonly instant?: string;
  readonly start?: string;
  readonly end?: string;
  readonly dimensional: boolean;
}

export interface ChileFiling {
  readonly rut: string;
  readonly currency: Currency;
  readonly figures: Figures;
}

function contexts(xml: string): Map<string, Context> {
  const out = new Map<string, Context>();
  const re = /<(?:\w+:)?context\s+id=["']([^"']+)["']\s*>([\s\S]*?)<\/(?:\w+:)?context>/g;
  for (const m of xml.matchAll(re)) {
    const [, id, body = ""] = m;
    if (!id) continue;
    const pick = (tag: string) => new RegExp(`<(?:\\w+:)?${tag}>([^<]+)<`).exec(body)?.[1]?.trim();
    const instant = pick("instant");
    const start = pick("startDate");
    const end = pick("endDate");
    out.set(id, {
      ...(instant ? { instant } : {}),
      ...(start ? { start } : {}),
      ...(end ? { end } : {}),
      dimensional: /<(?:\w+:)?(?:segment|scenario)\b|explicitMember|typedMember/.test(body),
    });
  }
  return out;
}

/**
 * @param xml The XBRL instance document.
 * @param periodEnd Year-end date, YYYY-MM-DD.
 */
export function parseChileXbrl(xml: string, periodEnd: string): ChileFiling {
  // The scheme ends in "rut" in most files and in the RUT itself in some, so read only the value.
  const rut = /identifier\s+scheme=["'][^"']*["']\s*>\s*(\d[\d.]*(?:-[\dKk])?)\s*</i
    .exec(xml)?.[1]
    ?.replace(/\./g, "");
  if (!rut) throw new Error("XBRL without a RUT");
  const ctx = contexts(xml);
  const yearStart = `${periodEnd.slice(0, 4)}-01-01`;
  const figures: Figures = {};
  let currency: Currency | null = null;

  for (const [name, { tag, kind }] of Object.entries(TAGS) as [
    keyof Figures,
    (typeof TAGS)[keyof Figures],
  ][]) {
    const re = new RegExp(`<ifrs-full:${tag}\\b([^>]*)>([^<]+)</ifrs-full:${tag}>`, "g");
    for (const m of xml.matchAll(re)) {
      const attrs = m[1] ?? "";
      const id = /contextRef=["']([^"']+)["']/.exec(attrs)?.[1];
      const c = id ? ctx.get(id) : undefined;
      if (!c || c.dimensional) continue;
      const fits =
        kind === "instant" ? c.instant === periodEnd : c.start === yearStart && c.end === periodEnd;
      if (!fits) continue;
      const unit = /unitRef=["']([^"']+)["']/.exec(attrs)?.[1]?.toUpperCase();
      if (unit === "CLP" || unit === "USD") currency ??= unit;
      const value = Number(m[2]);
      if (Number.isFinite(value)) figures[name] = value;
      break;
    }
  }
  if (!currency) throw new Error(`XBRL for ${rut}: no CLP or USD facts at ${periodEnd}`);
  return { rut: (rut.split("-")[0] ?? rut).replace(/^0+/, ""), currency, figures };
}
