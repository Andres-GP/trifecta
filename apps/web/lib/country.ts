import type { Country } from "@trifecta/data";

/** One place for country styling so the colours never drift between pages. */
export const LOOK: Record<
  Country,
  { name: string; dot: string; soft: string; text: string; flag: string; hex: string }
> = {
  CO: {
    name: "Colombia",
    dot: "bg-co",
    soft: "bg-co-soft",
    text: "text-co-ink",
    flag: "CO",
    hex: "#f4b400",
  },
  CL: {
    name: "Chile",
    dot: "bg-cl",
    soft: "bg-cl-soft",
    text: "text-cl",
    flag: "CL",
    hex: "#2b59c3",
  },
  PE: {
    name: "Perú",
    dot: "bg-pe",
    soft: "bg-pe-soft",
    text: "text-pe",
    flag: "PE",
    hex: "#d7263d",
  },
};

/** Ratios from @trifecta/data already come in percent (17.5 means 17.5 %). */
export function pct(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return `${v.toLocaleString("es-CO", { maximumFractionDigits: digits, minimumFractionDigits: digits })} %`;
}

/** Company names arrive in capitals from two of the three regulators. */
export function niceName(name: string): string {
  if (name !== name.toUpperCase()) return name;
  const keep = new Set(["S.A.", "S.A.A.", "S.A.C.", "SAS", "S.A.S.", "E.S.P.", "BIC", "II"]);
  const small = new Set(["de", "del", "la", "las", "los", "y", "e"]);
  return name
    .toLowerCase()
    .split(/\s+/)
    .map((w, i) => {
      if (keep.has(w.toUpperCase())) return w.toUpperCase();
      // Acronyms like SQM or YPF stay in capitals.
      if (w.length <= 4 && !/[aeiouáéíóú]/.test(w)) return w.toUpperCase();
      if (i > 0 && small.has(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}
