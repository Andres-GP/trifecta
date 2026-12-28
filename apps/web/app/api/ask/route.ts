import { runAgent, Tracer } from "@trifecta/ai";
import { NextResponse } from "next/server";
import { HISTORY } from "@/lib/history";
import { DATA, byId } from "@/lib/data";
import { getLlm, traceInfo } from "@/lib/server/llm";
import { observe, observing } from "@/lib/server/observe";
import { RateLimiter, clientKey } from "@/lib/server/rate-limit";
import { AskRequest, type AskResponse } from "@/lib/types";

export const maxDuration = 60;

const limiter = new RateLimiter(20, 60 * 60 * 1000);

function fail(status: number, error: string, headers?: HeadersInit) {
  return NextResponse.json({ error }, { status, ...(headers ? { headers } : {}) });
}

/** The analyst: a tool-using agent over the dataset, with a number guardrail on its answer. */
export async function POST(request: Request) {
  const llm = getLlm();
  if (!llm) return fail(503, "El analista no está configurado en este servidor.");
  const wait = limiter.hit(clientKey(request.headers));
  if (wait > 0)
    return fail(429, `Demasiadas preguntas. Intenta en ${String(wait)} s.`, {
      "Retry-After": String(wait),
    });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "El cuerpo no es JSON válido.");
  }
  const parsed = AskRequest.safeParse(body);
  if (!parsed.success) return fail(400, "Pregunta inválida.");

  const tracer = new Tracer(undefined, undefined, { capture: observing });
  const startedAt = Date.now();
  try {
    const r = await runAgent(tracer.wrap(llm, "ask"), DATA, parsed.data.question, {
      history: parsed.data.history,
      past: HISTORY,
    });
    observe({
      name: "trifecta.ask",
      spans: tracer.spans,
      steps: r.steps,
      startedAt,
      input: { question: parsed.data.question, turns: parsed.data.history.length },
      output: r.answer,
      metadata: {
        grounded: r.grounded,
        ungrounded: [...r.ungrounded].length,
        steps: r.steps.length,
      },
      scores: [{ name: "grounded", value: r.grounded ? 1 : 0 }],
    });
    return NextResponse.json<AskResponse>({
      answer: r.answer,
      steps: r.steps.map((s) => ({ tool: s.tool })),
      grounded: r.grounded,
      ungrounded: r.ungrounded,
      companies: r.companies.slice(0, 6).flatMap((id) => {
        const c = byId(id);
        return c ? [{ id, name: c.name }] : [];
      }),
      trace: traceInfo(llm, tracer),
    });
  } catch (error) {
    observe({
      name: "trifecta.ask",
      spans: tracer.spans,
      startedAt,
      input: { question: parsed.data.question },
      tags: ["error"],
    });
    console.error("ask failed", error instanceof Error ? error.message : error);
    return fail(502, "El modelo no respondió. Intenta de nuevo en un minuto.");
  }
}
