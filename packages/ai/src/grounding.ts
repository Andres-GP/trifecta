/**
 * Number guardrail: every figure in an answer must come from a tool result.
 * Handles Colombian formatting ("13.553.691.762", "13,55") as well as plain
 * numbers, and matches at the precision the answer used.
 */

/** Parse a number as written in Spanish or English text. */
export function parseNumber(raw: string): number {
  if (/^\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(raw))
    return Number(raw.replace(/\./g, "").replace(",", "."));
  if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(raw)) return Number(raw.replace(/,/g, ""));
  return Number(raw.replace(",", "."));
}

const NUMBER = /\d+(?:[.,]\d+)*/g;

/** Every number in a tool output, walking objects and strings. Signs are ignored: text says "−3,2" or "cayó 3,2". */
export function numbersIn(value: unknown, out: Set<number> = new Set<number>()): Set<number> {
  if (typeof value === "number") out.add(Math.abs(value));
  else if (typeof value === "string")
    for (const m of value.matchAll(NUMBER)) out.add(parseNumber(m[0]));
  else if (Array.isArray(value)) for (const v of value) numbersIn(v, out);
  else if (value && typeof value === "object")
    for (const v of Object.values(value)) numbersIn(v, out);
  return out;
}

function decimals(raw: string, n: number): number {
  if (Number.isInteger(n)) return 0;
  return /[.,](\d+)$/.exec(raw)?.[1]?.length ?? 0;
}

/**
 * Numbers in `text` that no tool produced. Years and small counts (up to 12)
 * are let through; values match at the precision written.
 */
export function ungroundedNumbers(text: string, grounded: ReadonlySet<number>): string[] {
  const out: string[] = [];
  for (const m of text.matchAll(NUMBER)) {
    const raw = m[0];
    const n = parseNumber(raw);
    if (Number.isInteger(n) && (n <= 12 || (n >= 1990 && n <= 2100))) continue;
    const factor = 10 ** decimals(raw, n);
    const ok = [...grounded].some((g) => Math.round(g * factor) === Math.round(n * factor));
    if (!ok) out.push(raw);
  }
  return out;
}
