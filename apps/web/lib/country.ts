import type { Country } from "@trifecta/data";

/** One place for country styling so the colours never drift between pages. */
export const LOOK: Record<
  Country,
  { name: string; code: string; dot: string; text: string; ring: string; tint: string; hex: number }
> = {
  CO: {
    name: "Colombia",
    code: "CO",
    dot: "bg-co",
    text: "text-co",
    ring: "ring-co/40",
    tint: "bg-co/10",
    hex: 0xffc93c,
  },
  CL: {
    name: "Chile",
    code: "CL",
    dot: "bg-cl",
    text: "text-cl",
    ring: "ring-cl/40",
    tint: "bg-cl/10",
    hex: 0x6b95ff,
  },
  PE: {
    name: "Perú",
    code: "PE",
    dot: "bg-pe",
    text: "text-pe",
    ring: "ring-pe/40",
    tint: "bg-pe/10",
    hex: 0xff5470,
  },
};

export function pct(v: number | null | undefined, digits = 1): string {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  return `${v.toLocaleString("es-CO", { maximumFractionDigits: digits, minimumFractionDigits: digits })} %`;
}

/** A change, with its sign: "+4,2 %". */
export function signed(v: number): string {
  return `${v > 0 ? "+" : ""}${pct(v)}`;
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
      // "S.a.s", "C.i", "E.s.p.": initials, however the filing wrote the dots.
      if (/^(?:[a-záéíóú]\.)+[a-z]?\.?$/.test(w)) return w.toUpperCase();
      if (i > 0 && small.has(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}
