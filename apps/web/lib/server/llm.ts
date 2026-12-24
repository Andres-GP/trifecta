import "server-only";
import { GeminiLlm, withRetry, type Llm, type Tracer } from "@trifecta/ai";
import type { TraceInfo } from "@/lib/types";

export function getLlm(): Llm | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  const model = process.env.GEMINI_MODEL;
  return withRetry(new GeminiLlm({ apiKey, ...(model ? { model } : {}) }), { retries: 2 });
}

export function traceInfo(llm: Llm, tracer: Tracer): TraceInfo {
  const s = tracer.summary();
  return {
    model: `${llm.provider}/${llm.model}`,
    calls: s.calls,
    inputTokens: s.inputTokens,
    outputTokens: s.outputTokens,
    latencyMs: Math.round(s.latencyMs),
    costUsd: s.costUsd,
  };
}
