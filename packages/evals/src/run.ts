import { runAgent, type Llm, type TraceExport, type TraceSummary, Tracer } from "@trifecta/ai";
import type { Dataset, HistoryFile } from "@trifecta/data";
import type { Case } from "./cases.js";
import { failed, score, summarize, type Score, type Summary } from "./score.js";

export interface EvalRun {
  readonly model: string;
  readonly scores: readonly Score[];
  readonly summary: Summary;
  readonly trace: TraceSummary;
  readonly answers: Readonly<Record<string, string>>;
}

/** Runs every case through the real agent, one at a time to respect free-tier limits. */
export async function runEval(
  llm: Llm,
  data: Dataset,
  cases: readonly Case[],
  options: {
    pauseMs?: number;
    past?: HistoryFile;
    onCase?: (s: Score) => void;
    /** One trace per case, with the four checks as scores, ready to export. */
    onTrace?: (t: Omit<TraceExport, "service">) => void;
  } = {},
): Promise<EvalRun> {
  const tracer = new Tracer();
  const model = tracer.wrap(llm, "eval");
  const scores: Score[] = [];
  const answers: Record<string, string> = {};
  for (const [i, c] of cases.entries()) {
    if (i > 0 && options.pauseMs) await new Promise((r) => setTimeout(r, options.pauseMs));
    const own = new Tracer(undefined, undefined, { capture: true });
    const startedAt = Date.now();
    let s: Score;
    let steps: TraceExport["steps"] = [];
    try {
      const r = await runAgent(own.wrap(model, "eval"), data, c.question, {
        ...(options.past ? { past: options.past } : {}),
      });
      answers[c.id] = r.answer;
      steps = r.steps;
      s = score(c, r);
    } catch (error) {
      s = failed(c, error);
    }
    scores.push(s);
    options.onCase?.(s);
    options.onTrace?.({
      name: "trifecta.eval",
      spans: own.spans,
      steps,
      startedAt,
      input: { case: c.id, question: c.question, expected: c.expectedDisplay },
      output: answers[c.id] ?? s.error ?? null,
      tags: ["eval", c.kind, ...(s.error ? ["error"] : [])],
      metadata: { case: c.id, kind: c.kind },
      scores: (["tool", "entity", "figure", "grounded"] as const).map((k) => ({
        name: `eval_${k}`,
        value: s[k] ? 1 : 0,
      })),
    });
  }
  return {
    model: `${llm.provider}/${llm.model}`,
    scores,
    summary: summarize(scores),
    trace: tracer.summary(),
    answers,
  };
}
