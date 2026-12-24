import type { Span } from "./trace.js";

/**
 * Ships a finished request to Langfuse as OpenTelemetry spans (OTLP/HTTP JSON),
 * plus optional scores through the public API.
 *
 * Fail-open by design: a short timeout, every error swallowed, and a boolean
 * back. Call it after the response is sent (Next's `after()`), so a slow or
 * missing observability server never touches a user's request.
 *
 * No SDK on purpose: one fetch, nothing to bundle, nothing to keep alive
 * between serverless invocations.
 */

export interface LangfuseConfig {
  readonly baseUrl: string;
  readonly publicKey: string;
  readonly secretKey: string;
  readonly projectId: string;
  readonly environment?: string;
  readonly release?: string;
}

export interface TraceStep {
  readonly tool: string;
  readonly args?: unknown;
  readonly output?: unknown;
}

export interface TraceScore {
  readonly name: string;
  readonly value: number;
  readonly comment?: string;
}

export interface TraceExport {
  /** Trace name, e.g. "trifecta.ask". */
  readonly name: string;
  /** OpenTelemetry service.name, one per app. */
  readonly service: string;
  /** Model calls, as recorded by the Tracer. */
  readonly spans: readonly Span[];
  /** Tool calls the agent made, shown as tool observations between model calls. */
  readonly steps?: readonly TraceStep[];
  /** Root input and output. Leave out to send only counts and timings. */
  readonly input?: unknown;
  readonly output?: unknown;
  readonly tags?: readonly string[];
  readonly metadata?: Readonly<Record<string, string | number | boolean>>;
  readonly scores?: readonly TraceScore[];
  /** Make the trace viewable by anyone with its URL. */
  readonly public?: boolean;
  readonly sessionId?: string;
  /** Request start, epoch ms. Defaults to the first model call. */
  readonly startedAt?: number;
  /** Request end, epoch ms. Defaults to now. */
  readonly endedAt?: number;
}

export interface ExportOptions {
  readonly fetch?: typeof fetch;
  readonly timeoutMs?: number;
  /** For tests: fixed ids instead of random ones. */
  readonly ids?: () => string;
  readonly now?: () => number;
}

export interface ExportResult {
  readonly ok: boolean;
  readonly traceId: string;
  readonly error?: string;
}

type Env = Readonly<Record<string, string | undefined>>;

/** Reads LANGFUSE_* variables. Returns null unless all four required ones are set. */
export function langfuseConfig(env: Env): LangfuseConfig | null {
  const baseUrl = env.LANGFUSE_BASE_URL?.trim();
  const publicKey = env.LANGFUSE_PUBLIC_KEY?.trim();
  const secretKey = env.LANGFUSE_SECRET_KEY?.trim();
  const projectId = env.LANGFUSE_PROJECT_ID?.trim();
  if (!baseUrl || !publicKey || !secretKey || !projectId) return null;
  const environment = env.LANGFUSE_ENVIRONMENT?.trim() || env.VERCEL_ENV?.trim();
  const release = env.VERCEL_GIT_COMMIT_SHA?.trim().slice(0, 7);
  return {
    baseUrl: baseUrl.replace(/\/+$/, ""),
    publicKey,
    secretKey,
    projectId,
    ...(environment ? { environment } : {}),
    ...(release ? { release } : {}),
  };
}

const hex = (bytes: number) => {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
};

type AttrValue = string | number | boolean | readonly string[];
interface OtlpAttr {
  key: string;
  value: Record<string, unknown>;
}

function attr(key: string, v: AttrValue): OtlpAttr {
  if (typeof v === "string") return { key, value: { stringValue: v } };
  if (typeof v === "boolean") return { key, value: { boolValue: v } };
  if (typeof v === "number")
    return Number.isInteger(v)
      ? { key, value: { intValue: String(v) } }
      : { key, value: { doubleValue: v } };
  return { key, value: { arrayValue: { values: v.map((s) => ({ stringValue: s })) } } };
}

const attrs = (o: Record<string, AttrValue | undefined>): OtlpAttr[] =>
  Object.entries(o).flatMap(([k, v]) => (v === undefined ? [] : [attr(k, v)]));

const nanos = (ms: number) => `${String(Math.round(ms))}000000`;
const json = (v: unknown) => (v === undefined ? undefined : JSON.stringify(v));

/** Builds the OTLP/JSON body. Pure, so it is tested without a server. */
export function toOtlp(
  config: Pick<LangfuseConfig, "environment" | "release">,
  trace: TraceExport,
  ids: { traceId: string; next: () => string },
  now: number,
): unknown {
  const first = trace.spans.reduce((m, s) => Math.min(m, s.startedAt), Infinity);
  const start = trace.startedAt ?? (Number.isFinite(first) ? first : now);
  const end = Math.max(trace.endedAt ?? now, start);
  const rootId = ids.next();
  const common = {
    "langfuse.environment": config.environment,
    "langfuse.release": config.release,
  };

  const root = {
    traceId: ids.traceId,
    spanId: rootId,
    name: trace.name,
    kind: 2,
    startTimeUnixNano: nanos(start),
    endTimeUnixNano: nanos(end),
    attributes: attrs({
      ...common,
      "langfuse.trace.name": trace.name,
      "langfuse.observation.type": "agent",
      "langfuse.observation.input": json(trace.input),
      "langfuse.observation.output": json(trace.output),
      "langfuse.trace.tags": trace.tags,
      "langfuse.trace.public": trace.public,
      "langfuse.session.id": trace.sessionId,
      ...Object.fromEntries(
        Object.entries(trace.metadata ?? {}).map(([k, v]) => [`langfuse.trace.metadata.${k}`, v]),
      ),
    }),
    status: { code: 1 },
  };

  const generations = trace.spans.map((s, i) => ({
    traceId: ids.traceId,
    spanId: ids.next(),
    parentSpanId: rootId,
    name: `${s.name} #${String(i + 1)}`,
    kind: 3,
    startTimeUnixNano: nanos(s.startedAt),
    endTimeUnixNano: nanos(s.startedAt + s.latencyMs),
    attributes: attrs({
      ...common,
      "langfuse.observation.type": "generation",
      "gen_ai.system": s.provider,
      "gen_ai.request.model": s.model,
      "gen_ai.usage.input_tokens": s.inputTokens,
      "gen_ai.usage.output_tokens": s.outputTokens,
      "gen_ai.usage.cost": s.costUsd,
      "langfuse.observation.input": s.input,
      "langfuse.observation.output": s.output,
      "langfuse.observation.level": s.ok ? undefined : "ERROR",
      "langfuse.observation.status_message": s.error,
    }),
    status: s.ok ? { code: 1 } : { code: 2, message: s.error ?? "error" },
  }));

  // Tools carry no timing of their own; place each right after the model call
  // that asked for it, which is where it ran in the agent loop.
  const tools = (trace.steps ?? []).map((step, i) => {
    const after = trace.spans[Math.min(i, trace.spans.length - 1)];
    const at = after ? after.startedAt + after.latencyMs : start;
    return {
      traceId: ids.traceId,
      spanId: ids.next(),
      parentSpanId: rootId,
      name: step.tool,
      kind: 1,
      startTimeUnixNano: nanos(at),
      endTimeUnixNano: nanos(at),
      attributes: attrs({
        ...common,
        "langfuse.observation.type": "tool",
        "langfuse.observation.input": json(step.args),
        "langfuse.observation.output": json(step.output),
      }),
      status: { code: 1 },
    };
  });

  return {
    resourceSpans: [
      {
        resource: { attributes: attrs({ "service.name": trace.service }) },
        scopeSpans: [
          { scope: { name: "portfolio-tracer" }, spans: [root, ...generations, ...tools] },
        ],
      },
    ],
  };
}

/** Sends the trace and its scores. Never throws. */
export async function exportTrace(
  config: LangfuseConfig,
  trace: TraceExport,
  options: ExportOptions = {},
): Promise<ExportResult> {
  const doFetch = options.fetch ?? fetch;
  const next = options.ids ?? (() => hex(8));
  const traceId = options.ids ? options.ids() : hex(16);
  const signal = AbortSignal.timeout(options.timeoutMs ?? 3000);
  try {
    const body = toOtlp(config, trace, { traceId, next }, (options.now ?? Date.now)());
    const res = await doFetch(`${config.baseUrl}/api/public/otel/v1/traces`, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.secretKey}`,
        "langfuse-project-id": config.projectId,
        "x-langfuse-ingestion-version": "4",
      },
      body: JSON.stringify(body),
    });
    if (!res.ok) return { ok: false, traceId, error: `otel ${String(res.status)}` };

    if (trace.scores?.length) {
      const scores = await doFetch(`${config.baseUrl}/api/public/scores`, {
        method: "POST",
        signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Basic ${btoa(`${config.publicKey}:${config.secretKey}`)}`,
        },
        body: JSON.stringify(
          trace.scores.map((s) => ({
            traceId,
            name: s.name,
            value: s.value,
            dataType: "NUMERIC",
            ...(s.comment ? { comment: s.comment } : {}),
            ...(config.environment ? { environment: config.environment } : {}),
          })),
        ),
      });
      if (!scores.ok) return { ok: false, traceId, error: `scores ${String(scores.status)}` };
    }
    return { ok: true, traceId };
  } catch (error) {
    return { ok: false, traceId, error: error instanceof Error ? error.message : String(error) };
  }
}
