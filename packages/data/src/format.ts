import type { Currency } from "./types.js";

/** "US$ 1,2 mil M" style, short and in Spanish. */
export function formatUsd(value: number | undefined): string {
  return formatMoney(value, "USD");
}

const SYMBOL: Record<Currency, string> = { USD: "US$", COP: "$", CLP: "CLP$", PEN: "S/" };

export function formatMoney(value: number | undefined, currency: Currency): string {
  if (value === undefined || !Number.isFinite(value)) return "—";
  const abs = Math.abs(value);
  const sign = value < 0 ? "−" : "";
  const fmt = (n: number, unit: string) =>
    `${sign}${SYMBOL[currency]} ${n.toLocaleString("es-CO", { maximumFractionDigits: n < 100 ? 1 : 0 })} ${unit}`.trim();
  if (abs >= 1e12) return fmt(abs / 1e12, "billones");
  if (abs >= 1e9) return fmt(abs / 1e9, "mil M");
  if (abs >= 1e6) return fmt(abs / 1e6, "M");
  return fmt(abs, "");
}
