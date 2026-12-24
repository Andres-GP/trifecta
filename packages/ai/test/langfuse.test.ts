import { describe, expect, it } from "vitest";
import { exportTrace, langfuseConfig, toOtlp, Tracer, type Span } from "../src/index.js";
import { ScriptedLlm } from "./fake.js";

const span = (over: Partial<Span> = {}): Span => ({
  name: "ask",
  provider: "gemini",
  model: "gemini-flash",
  inputTokens: 100,
  outputTokens: 20,
  latencyMs: 400,
  costUsd: 0,
  ok: true,
  startedAt: 1_000,
  ...over,
});

const config = {
  baseUrl: "https://lf.example",
  publicKey: "pk-lf-1",
  secretKey: "sk-lf-1",
  projectId: "portfolio",
  environment: "production",
};

type Body = {
  resourceSpans: {
    resource: { attributes: { key: string }[] };
    scopeSpans: {
      spans: {
        name: string;
        spanId: string;
        parentSpanId?: string;
        startTimeUnixNano: string;
        status: { code: number };
        attributes: { key: string; value: Record<string, unknown> }[];
      }[];
    }[];
  }[];
};

const spansOf = (b: unknown) => (b as Body).resourceSpans[0]?.scopeSpans[0]?.spans ?? [];
const value = (s: ReturnType<typeof spansOf>[number] | undefined, key: string) =>
  s?.attributes.find((a) => a.key === key)?.value;

describe("langfuseConfig", () => {
  it("needs all four variables", () => {
    expect(langfuseConfig({ LANGFUSE_BASE_URL: "https://x" })).toBeNull();
    expect(
      langfuseConfig({
        LANGFUSE_BASE_URL: "https://x/",
        LANGFUSE_PUBLIC_KEY: "pk",
        LANGFUSE_SECRET_KEY: "sk",
        LANGFUSE_PROJECT_ID: "p",
        VERCEL_ENV: "preview",
        VERCEL_GIT_COMMIT_SHA: "abcdef123456",
      }),
    ).toEqual({
      baseUrl: "https://x",
      publicKey: "pk",
      secretKey: "sk",
      projectId: "p",
      environment: "preview",
      release: "abcdef1",
    });
  });
});

describe("toOtlp", () => {
  it("nests generations and tools under one agent span", () => {
    let n = 0;
    const body = toOtlp(
      config,
      {
        name: "app.ask",
        service: "app",
        spans: [span(), span({ startedAt: 2_000, ok: false, error: "quota" })],
        steps: [{ tool: "rank", args: { by: "revenue" } }],
        metadata: { grounded: true },
        tags: ["app"],
      },
      { traceId: "t".repeat(32), next: () => String(++n).padStart(16, "0") },
      5_000,
    );
    const spans = spansOf(body);
    expect(spans.map((s) => s.name)).toEqual(["app.ask", "ask #1", "ask #2", "rank"]);
    const [root, gen, failed, tool] = spans;
    expect(spans.slice(1).every((s) => s.parentSpanId === root?.spanId)).toBe(true);
    expect(root?.startTimeUnixNano).toBe("1000000000");
    expect(value(root, "langfuse.trace.metadata.grounded")).toEqual({ boolValue: true });
    expect(value(gen, "gen_ai.usage.input_tokens")).toEqual({ intValue: "100" });
    expect(value(failed, "langfuse.observation.level")).toEqual({ stringValue: "ERROR" });
    expect(failed?.status.code).toBe(2);
    expect(tool?.startTimeUnixNano).toBe("1400000000");
    expect(value(tool, "langfuse.observation.type")).toEqual({ stringValue: "tool" });
  });

  it("sends no content unless it is given", () => {
    const body = toOtlp(
      config,
      { name: "a", service: "a", spans: [span()] },
      { traceId: "t", next: () => "s" },
      0,
    );
    const keys = spansOf(body).flatMap((s) => s.attributes.map((a) => a.key));
    expect(keys.some((k) => k.endsWith(".input") || k.endsWith(".output"))).toBe(false);
  });
});

describe("Tracer capture", () => {
  it("records prompt and reply only when asked", async () => {
    const quiet = new Tracer();
    await quiet.wrap(new ScriptedLlm(["hola"]), "a").generate({ messages: [] });
    expect(quiet.spans[0]?.input).toBeUndefined();

    const loud = new Tracer(undefined, undefined, { capture: true, clock: () => 42 });
    await loud
      .wrap(new ScriptedLlm(["hola"]), "a")
      .generate({ messages: [{ role: "user", text: "¿qué?" }] });
    expect(loud.spans[0]).toMatchObject({ startedAt: 42 });
    expect(loud.spans[0]?.input).toContain("¿qué?");
    expect(loud.spans[0]?.output).toContain("hola");
  });
});

describe("exportTrace", () => {
  it("posts OTLP with project headers, then scores with basic auth", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fake = (url: string | URL | Request, init?: RequestInit) => {
      calls.push({ url: url instanceof Request ? url.url : url.toString(), init: init ?? {} });
      return Promise.resolve(new Response(null, { status: 202 }));
    };
    const r = await exportTrace(
      config,
      { name: "a", service: "a", spans: [span()], scores: [{ name: "grounded", value: 1 }] },
      { fetch: fake, ids: () => "0".repeat(16) },
    );
    expect(r.ok).toBe(true);
    expect(calls.map((c) => c.url)).toEqual([
      "https://lf.example/api/public/otel/v1/traces",
      "https://lf.example/api/public/scores",
    ]);
    const h = calls[0]?.init.headers as Record<string, string>;
    expect(h.Authorization).toBe("Bearer sk-lf-1");
    expect(h["langfuse-project-id"]).toBe("portfolio");
    const scores = JSON.parse(calls[1]?.init.body as string) as unknown[];
    expect(scores).toEqual([
      {
        traceId: "0".repeat(16),
        name: "grounded",
        value: 1,
        dataType: "NUMERIC",
        environment: "production",
      },
    ]);
    expect((calls[1]?.init.headers as Record<string, string>).Authorization).toBe(
      `Basic ${btoa("pk-lf-1:sk-lf-1")}`,
    );
  });

  it("never throws when the server is down or slow", async () => {
    const down = () => Promise.reject(new Error("ECONNREFUSED"));
    const r = await exportTrace(config, { name: "a", service: "a", spans: [] }, { fetch: down });
    expect(r).toMatchObject({ ok: false, error: "ECONNREFUSED" });

    const hang = (_: unknown, init?: RequestInit) =>
      new Promise<Response>((_, reject) =>
        init?.signal?.addEventListener("abort", () => {
          reject(new Error("timeout"));
        }),
      );
    const slow = await exportTrace(
      config,
      { name: "a", service: "a", spans: [] },
      { fetch: hang, timeoutMs: 20 },
    );
    expect(slow.ok).toBe(false);
  });

  it("reports a rejected batch", async () => {
    const r = await exportTrace(
      config,
      { name: "a", service: "a", spans: [] },
      { fetch: () => Promise.resolve(new Response(null, { status: 401 })) },
    );
    expect(r).toMatchObject({ ok: false, error: "otel 401" });
  });
});
