import { runAgent, type Llm, type TraceSummary, Tracer } from "@trifecta/ai";
import type { Dataset } from "@trifecta/data";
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
  options: { pauseMs?: number; onCase?: (s: Score) => void } = {},
): Promise<EvalRun> {
  const tracer = new Tracer();
  const model = tracer.wrap(llm, "eval");
  const scores: Score[] = [];
  const answers: Record<string, string> = {};
  for (const [i, c] of cases.entries()) {
    if (i > 0 && options.pauseMs) await new Promise((r) => setTimeout(r, options.pauseMs));
    let s: Score;
    try {
      const r = await runAgent(model, data, c.question);
      answers[c.id] = r.answer;
      s = score(c, r);
    } catch (error) {
      s = failed(c, error);
    }
    scores.push(s);
    options.onCase?.(s);
  }
  return {
    model: `${llm.provider}/${llm.model}`,
    scores,
    summary: summarize(scores),
    trace: tracer.summary(),
    answers,
  };
}
