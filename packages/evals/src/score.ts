import { fold } from "@trifecta/data";
import { numbersIn, parseNumber, type AgentResult } from "@trifecta/ai";
import type { Case } from "./cases.js";

export interface Score {
  readonly id: string;
  readonly kind: Case["kind"];
  /** The agent picked one of the right tools. */
  readonly tool: boolean;
  /** It landed on the right company and named it. */
  readonly entity: boolean;
  /** It quoted the right figure, at the precision the tools show. */
  readonly figure: boolean;
  /** Every number in the answer came from a tool. */
  readonly grounded: boolean;
  readonly steps: number;
  readonly error?: string;
}

/** The number in a display string like "US$ 29,6 mil M" or "17,5 %". */
export function figureOf(display: string): number {
  const m = /\d+(?:[.,]\d+)*/.exec(display);
  if (!m) throw new Error(`no number in ${display}`);
  return parseNumber(m[0]);
}

export function score(c: Case, r: AgentResult): Score {
  const answer = fold(r.answer);
  const want = figureOf(c.expectedDisplay);
  const quoted = [...numbersIn(r.answer)];
  return {
    id: c.id,
    kind: c.kind,
    tool: r.steps.some((s) => c.tools.includes(s.tool)),
    entity: r.companies.includes(c.expectedId) && answer.includes(fold(c.mustMention)),
    figure: quoted.some((n) => Math.abs(n - want) <= Math.max(Math.abs(want) * 0.005, 0.05)),
    grounded: r.grounded,
    steps: r.steps.length,
  };
}

export function failed(c: Case, error: unknown): Score {
  return {
    id: c.id,
    kind: c.kind,
    tool: false,
    entity: false,
    figure: false,
    grounded: false,
    steps: 0,
    error: error instanceof Error ? error.message : String(error),
  };
}

export interface Summary {
  readonly cases: number;
  readonly errors: number;
  readonly tool: number;
  readonly entity: number;
  readonly figure: number;
  readonly grounded: number;
}

export function summarize(scores: readonly Score[]): Summary {
  const rate = (f: (s: Score) => boolean) =>
    scores.length ? scores.filter(f).length / scores.length : 0;
  return {
    cases: scores.length,
    errors: scores.filter((s) => s.error).length,
    tool: rate((s) => s.tool),
    entity: rate((s) => s.entity),
    figure: rate((s) => s.figure),
    grounded: rate((s) => s.grounded),
  };
}

/** Minimums a change has to keep. Errors count as failures, on purpose. */
export const GATES: Readonly<Record<"tool" | "entity" | "figure" | "grounded", number>> = {
  tool: 0.9,
  entity: 0.8,
  figure: 0.7,
  grounded: 0.9,
};

export function gateFailures(s: Summary): string[] {
  return (Object.keys(GATES) as (keyof typeof GATES)[]).flatMap((k) =>
    s[k] < GATES[k] ? [`${k} ${pct(s[k])} < ${pct(GATES[k])}`] : [],
  );
}

export const pct = (v: number) => `${String(Math.round(v * 1000) / 10)}%`;
