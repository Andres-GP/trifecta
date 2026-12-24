import { ratios, type Company, type RatioName } from "@trifecta/data";

export const RATIO_ROWS: readonly {
  key: RatioName;
  label: string;
  hint: string;
  better: "high" | "low";
}[] = [
  {
    key: "netMargin",
    label: "Margen neto",
    hint: "De cada 100 que vende, cuánto le queda",
    better: "high",
  },
  { key: "roe", label: "ROE", hint: "Lo que rinde la plata de los dueños", better: "high" },
  { key: "roa", label: "ROA", hint: "Lo que rinde todo lo que tiene", better: "high" },
  {
    key: "debtRatio",
    label: "Deuda / activos",
    hint: "Qué parte se financia con deuda",
    better: "low",
  },
  {
    key: "currentRatio",
    label: "Liquidez corriente",
    hint: "Activo corriente sobre pasivo corriente",
    better: "high",
  },
];

export function ratioOf(c: Company, k: RatioName) {
  return ratios(c.figures)[k];
}
