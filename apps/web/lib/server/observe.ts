import "server-only";
import { after } from "next/server";
import { exportTrace, langfuseConfig, type TraceExport } from "@trifecta/ai";

const config = langfuseConfig(process.env);

const MAX = 4_000;
const clip = (v: unknown) => {
  const s = v === undefined ? "" : JSON.stringify(v);
  return s.length > MAX ? `${s.slice(0, MAX)}…` : v;
};

/** Whether traces leave this server. Routes turn on prompt capture only then. */
export const observing = config !== null;

/**
 * Sends the request's trace to the self-hosted Langfuse once the response is out.
 * Does nothing without LANGFUSE_* variables, and never fails the request.
 * Questions here are about public companies, so input and output are kept;
 * tool outputs are clipped so one big report does not bloat the trace.
 */
export function observe(trace: Omit<TraceExport, "service">): void {
  if (!config) return;
  const steps = trace.steps?.map((s) => ({ tool: s.tool, args: s.args, output: clip(s.output) }));
  after(async () => {
    const r = await exportTrace(config, {
      ...trace,
      ...(steps ? { steps } : {}),
      service: "trifecta",
      tags: ["trifecta", ...(trace.tags ?? [])],
    });
    if (!r.ok) console.warn("trace export skipped:", r.error);
  });
}
