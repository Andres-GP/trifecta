import { sectorForPeru } from "./sectors.js";
import type { Currency, Figures, Scope, Sector } from "./types.js";

/** One row of SMV's obtener_InfoFinanciera: key totals per company, in thousands. */
export interface SmvRecord {
  readonly RPJ: string;
  readonly TipoEmpresa: string;
  readonly TipoSector: string;
  readonly NombreEmpresa: string;
  readonly RUC: string;
  readonly CIIU: string;
  readonly Ejercicio: string;
  readonly TipoInformacion: string;
  readonly Moneda: string;
  readonly ActivoTotal: number | null;
  readonly PasivoTotal: number | null;
  readonly PatrimonioTotal: number | null;
  readonly TotalIngreso: number | null;
  readonly UtilidadNeta: number | null;
}

export interface PeruFiling {
  readonly ruc: string;
  readonly name: string;
  readonly sector: Sector;
  readonly activity: string;
  readonly currency: Currency;
  readonly scope: Scope;
  readonly figures: Figures;
  readonly rpj: string;
}

const thousands = (v: number | null | undefined) =>
  typeof v === "number" && Number.isFinite(v) ? v * 1000 : undefined;

/** "Dólares" arrives with a broken accent ("D lares"), so match the start and the end. */
function currencyOf(moneda: string): Currency {
  const m = moneda.trim().toLowerCase();
  if (m.startsWith("sol")) return "PEN";
  if (m.startsWith("d") && m.endsWith("lares")) return "USD";
  throw new Error(`unknown SMV currency ${moneda}`);
}

export function parsePeru(r: SmvRecord): PeruFiling {
  const figures: Figures = {};
  const set = (k: keyof Figures, v: number | null) => {
    const x = thousands(v);
    if (x !== undefined) figures[k] = x;
  };
  set("totalAssets", r.ActivoTotal);
  set("totalLiabilities", r.PasivoTotal);
  set("equity", r.PatrimonioTotal);
  set("revenue", r.TotalIngreso);
  set("netIncome", r.UtilidadNeta);
  return {
    ruc: r.RUC.trim(),
    name: r.NombreEmpresa.trim(),
    sector: sectorForPeru(r.TipoSector, r.CIIU),
    activity: r.TipoSector.trim(),
    currency: currencyOf(r.Moneda),
    scope: /consolidad/i.test(r.TipoInformacion) ? "consolidated" : "individual",
    figures,
    rpj: r.RPJ,
  };
}

/** Issuers only (no brokers, funds or rating agencies), consolidated when both exist. */
export function pickPeru(records: readonly SmvRecord[]): PeruFiling[] {
  const byRuc = new Map<string, PeruFiling>();
  for (const r of records) {
    if (r.TipoEmpresa.trim().toUpperCase() !== "EMPRESAS EMISORAS") continue;
    const f = parsePeru(r);
    if (f.figures.totalAssets === undefined) continue;
    const prev = byRuc.get(f.ruc);
    if (!prev || (prev.scope !== "consolidated" && f.scope === "consolidated")) byRuc.set(f.ruc, f);
  }
  return [...byRuc.values()];
}
