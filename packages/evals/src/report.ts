import type { Case } from "./cases.js";
import { GATES, gateFailures, pct } from "./score.js";
import type { EvalRun } from "./run.js";

const mark = (b: boolean) => (b ? "✅" : "❌");

/** A markdown report for the job summary and the repo. */
export function report(run: EvalRun, cases: readonly Case[]): string {
  const s = run.summary;
  const gates = gateFailures(s);
  const lines = [
    "# Trifecta agent eval",
    "",
    `Model \`${run.model}\` · ${String(s.cases)} questions · ${String(s.errors)} errors · ${String(run.trace.calls)} model calls · ${String(Math.round(run.trace.latencyMs / 100) / 10)} s total · US$ ${run.trace.costUsd.toFixed(4)}`,
    "",
    "| Metric | Score | Gate |",
    "| --- | --- | --- |",
    `| Right tool | ${pct(s.tool)} | ${pct(GATES.tool)} |`,
    `| Right company | ${pct(s.entity)} | ${pct(GATES.entity)} |`,
    `| Right figure | ${pct(s.figure)} | ${pct(GATES.figure)} |`,
    `| Grounded | ${pct(s.grounded)} | ${pct(GATES.grounded)} |`,
    "",
    gates.length ? `**Gate failed:** ${gates.join(", ")}` : "**All gates passed.**",
    "",
    "| Case | Tool | Company | Figure | Grounded | Steps | Expected |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    ...run.scores.map((x) => {
      const c = cases.find((k) => k.id === x.id);
      return `| ${x.id} | ${mark(x.tool)} | ${mark(x.entity)} | ${mark(x.figure)} | ${mark(x.grounded)} | ${String(x.steps)} | ${c ? `${c.mustMention}, ${c.expectedDisplay}` : ""}${x.error ? ` · error: ${x.error.slice(0, 80)}` : ""} |`;
    }),
    "",
  ];
  return lines.join("\n");
}
