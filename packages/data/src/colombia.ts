import type { Figures, Scope } from "./types.js";

/**
 * Supersociedades rows (one per company, filing and concept), in thousands of pesos.
 * Accented letters arrive as U+FFFD, so concepts are matched on their ASCII skeleton.
 */
export interface SuperRow {
  readonly nit: string;
  readonly numero_radicado: string;
  readonly punto_entrada: string;
  readonly concepto: string;
  readonly valor: string;
}

export const CONCEPTS: Record<keyof Figures, string> = {
  totalAssets: "Total de activos",
  totalLiabilities: "Total pasivos",
  equity: "Patrimonio total",
  currentAssets: "Activos corrientes totales",
  currentLiabilities: "Pasivos corrientes totales",
  cash: "Efectivo y equivalentes al efectivo",
  revenue: "Ingresos de actividades ordinarias",
  netIncome: "Ganancia (pérdida)",
};

export function conceptKey(s: string): string {
  return s
    .normalize("NFC")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const BY_KEY = new Map(
  (Object.entries(CONCEPTS) as [keyof Figures, string][]).map(([k, v]) => [conceptKey(v), k]),
);

export function scopeOf(entryPoint: string): Scope {
  if (/consolidad/i.test(entryPoint)) return "consolidated";
  if (/separad/i.test(entryPoint)) return "separate";
  return "individual";
}

const RANK: Record<Scope, number> = { consolidated: 0, separate: 1, individual: 2 };

export interface ColombiaFiling {
  readonly nit: string;
  readonly filing: string;
  readonly scope: Scope;
  readonly figures: Figures;
}

/** Groups rows per company and keeps one filing: consolidated first, then separate, then the newest. */
export function pickColombia(rows: readonly SuperRow[]): ColombiaFiling[] {
  const filings = new Map<string, ColombiaFiling & { figures: Figures }>();
  for (const r of rows) {
    const key = BY_KEY.get(conceptKey(r.concepto));
    if (!key) continue;
    const id = `${r.nit}|${r.numero_radicado}|${r.punto_entrada}`;
    let f = filings.get(id);
    if (!f) {
      f = { nit: r.nit, filing: r.numero_radicado, scope: scopeOf(r.punto_entrada), figures: {} };
      filings.set(id, f);
    }
    const value = Number(r.valor);
    if (Number.isFinite(value)) f.figures[key] ??= value * 1000;
  }
  const best = new Map<string, ColombiaFiling>();
  for (const f of filings.values()) {
    const prev = best.get(f.nit);
    const order = prev ? RANK[f.scope] - RANK[prev.scope] : -1;
    if (!prev || order < 0 || (order === 0 && f.filing > prev.filing)) best.set(f.nit, f);
  }
  return [...best.values()];
}
