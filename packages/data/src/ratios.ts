import type { Figures } from "./types.js";

export type RatioName = "netMargin" | "roe" | "roa" | "debtRatio" | "currentRatio";

export const RATIOS: Record<
  RatioName,
  { label: string; formula: string; unit: "%" | "x"; better: "higher" | "lower" }
> = {
  netMargin: {
    label: "Margen neto",
    formula: "Utilidad neta ÷ Ingresos",
    unit: "%",
    better: "higher",
  },
  roe: { label: "ROE", formula: "Utilidad neta ÷ Patrimonio", unit: "%", better: "higher" },
  roa: { label: "ROA", formula: "Utilidad neta ÷ Activos", unit: "%", better: "higher" },
  debtRatio: {
    label: "Endeudamiento",
    formula: "Pasivos ÷ Activos",
    unit: "%",
    better: "lower",
  },
  currentRatio: {
    label: "Liquidez",
    formula: "Activo corriente ÷ Pasivo corriente",
    unit: "x",
    better: "higher",
  },
};

function div(a: number | undefined, b: number | undefined, positive = false): number | null {
  if (a === undefined || b === undefined || b === 0) return null;
  if (positive && b < 0) return null;
  return a / b;
}

/** Ratios are unit-free, so they compare across currencies without any conversion. */
export function ratio(f: Figures, name: RatioName): number | null {
  const pct = (v: number | null) => (v === null ? null : Math.round(v * 1000) / 10);
  switch (name) {
    case "netMargin":
      return pct(div(f.netIncome, f.revenue, true));
    case "roe":
      return pct(div(f.netIncome, f.equity, true));
    case "roa":
      return pct(div(f.netIncome, f.totalAssets, true));
    case "debtRatio":
      return pct(div(f.totalLiabilities, f.totalAssets, true));
    case "currentRatio": {
      const v = div(f.currentAssets, f.currentLiabilities, true);
      return v === null ? null : Math.round(v * 100) / 100;
    }
  }
}

export function ratios(f: Figures): Record<RatioName, number | null> {
  return {
    netMargin: ratio(f, "netMargin"),
    roe: ratio(f, "roe"),
    roa: ratio(f, "roa"),
    debtRatio: ratio(f, "debtRatio"),
    currentRatio: ratio(f, "currentRatio"),
  };
}
