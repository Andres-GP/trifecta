import type { GenerateContentParameters } from "@google/genai";
import { describe, expect, it } from "vitest";
import {
  GEMINI_DEFAULT_MODEL,
  GeminiLlm,
  LlmError,
  OpenAICompatibleLlm,
  type GeminiModels,
  type Message,
} from "../src/index.js";

const conversation: Message[] = [
  { role: "user", text: "hola" },
  {
    role: "model",
    text: "voy",
    toolCalls: [{ id: "c1", name: "analyze_history", args: { a: 1 } }],
  },
  {
    role: "tool",
    results: [{ call: { id: "c1", name: "analyze_history", args: {} }, output: { ok: true } }],
  },
  { role: "model", text: "", toolCalls: [{ name: "evidence_checklist", args: {} }] },
  { role: "tool", results: [{ call: { name: "evidence_checklist", args: {} }, output: [] }] },
];
const tool = { name: "t", description: "d", parameters: { type: "object" } };

describe("GeminiLlm", () => {
  function fake(response: Awaited<ReturnType<GeminiModels["generateContent"]>>) {
    const calls: GenerateContentParameters[] = [];
    const models: GeminiModels = {
      generateContent: (params) => {
        calls.push(params);
        return Promise.resolve(response);
      },
    };
    return { calls, models };
  }

  it("maps messages, tools and structured output to the Gemini format", async () => {
    const { calls, models } = fake({
      text: "listo",
      functionCalls: [{ id: "x", name: "t", args: { q: 1 } }, {}],
      candidates: [
        { content: { role: "model", parts: [{ text: "listo", thoughtSignature: "sig" }] } },
      ],
      usageMetadata: { promptTokenCount: 11, candidatesTokenCount: 7 },
    });
    const llm = new GeminiLlm({ apiKey: "k", models });
    expect(llm.model).toBe(GEMINI_DEFAULT_MODEL);
    const result = await llm.generate({
      system: "sys",
      messages: conversation,
      tools: [tool],
      jsonSchema: { type: "object" },
      temperature: 0,
    });
    const params = calls[0];
    expect(params?.model).toBe(GEMINI_DEFAULT_MODEL);
    expect(params?.config).toMatchObject({
      systemInstruction: "sys",
      temperature: 0,
      responseMimeType: "application/json",
      responseJsonSchema: { type: "object" },
      tools: [
        {
          functionDeclarations: [
            { name: "t", description: "d", parametersJsonSchema: { type: "object" } },
          ],
        },
      ],
    });
    expect(params?.contents).toEqual([
      { role: "user", parts: [{ text: "hola" }] },
      {
        role: "model",
        parts: [
          { text: "voy" },
          { functionCall: { id: "c1", name: "analyze_history", args: { a: 1 } } },
        ],
      },
      {
        role: "user",
        parts: [
          {
            functionResponse: {
              id: "c1",
              name: "analyze_history",
              response: { output: { ok: true } },
            },
          },
        ],
      },
      { role: "model", parts: [{ functionCall: { name: "evidence_checklist", args: {} } }] },
      {
        role: "user",
        parts: [{ functionResponse: { name: "evidence_checklist", response: { output: [] } } }],
      },
    ]);
    expect(result).toMatchObject({
      text: "listo",
      toolCalls: [
        { id: "x", name: "t", args: { q: 1 } },
        { name: "", args: {} },
      ],
      usage: { inputTokens: 11, outputTokens: 7 },
    });
  });

  it("replays raw model turns so thought signatures survive", async () => {
    const raw = {
      role: "model",
      parts: [{ functionCall: { name: "t", args: {} }, thoughtSignature: "sig" }],
    };
    const { calls, models } = fake({});
    const result = await new GeminiLlm({ apiKey: "k", model: "m", models }).generate({
      messages: [{ role: "model", text: "", toolCalls: [], raw }],
    });
    expect(calls[0]?.contents).toEqual([raw]);
    expect(calls[0]?.config).toEqual({});
    expect(result).toEqual({
      text: "",
      toolCalls: [],
      usage: { inputTokens: 0, outputTokens: 0 },
      raw: undefined,
    });
  });

  it("builds a real client when none is injected", () => {
    expect(new GeminiLlm({ apiKey: "k" }).provider).toBe("gemini");
  });
});

describe("OpenAICompatibleLlm", () => {
  function fakeFetch(status: number, body: unknown) {
    const requests: { url: string; init: RequestInit }[] = [];
    const doFetch = ((url: string, init: RequestInit) => {
      requests.push({ url, init });
      return Promise.resolve(
        new Response(typeof body === "string" ? body : JSON.stringify(body), { status }),
      );
    }) as typeof fetch;
    return { requests, doFetch };
  }

  it("speaks the Chat Completions format for local models", async () => {
    const { requests, doFetch } = fakeFetch(200, {
      choices: [
        {
          message: {
            content: null,
            tool_calls: [
              { id: "a", type: "function", function: { name: "t", arguments: '{"q":1}' } },
              { id: "b", type: "function", function: { name: "t", arguments: "not json" } },
              { id: "c", type: "function", function: { name: "t", arguments: "[1]" } },
            ],
          },
        },
      ],
      usage: { prompt_tokens: 5, completion_tokens: 2 },
    });
    const llm = new OpenAICompatibleLlm({
      baseUrl: "http://localhost:11434/v1/",
      model: "qwen",
      apiKey: "k",
      fetch: doFetch,
    });
    const result = await llm.generate({
      system: "sys",
      messages: conversation,
      tools: [tool],
      jsonSchema: { type: "object" },
      temperature: 0,
    });
    const sent = JSON.parse(requests[0]?.init.body as string) as Record<string, unknown>;
    expect(requests[0]?.url).toBe("http://localhost:11434/v1/chat/completions");
    expect(requests[0]?.init.headers).toMatchObject({ Authorization: "Bearer k" });
    expect(sent).toMatchObject({
      model: "qwen",
      temperature: 0,
      response_format: {
        type: "json_schema",
        json_schema: { name: "output", schema: { type: "object" } },
      },
      tools: [
        {
          type: "function",
          function: { name: "t", description: "d", parameters: { type: "object" } },
        },
      ],
      messages: [
        { role: "system", content: "sys" },
        { role: "user", content: "hola" },
        {
          role: "assistant",
          content: "voy",
          tool_calls: [
            {
              id: "c1",
              type: "function",
              function: { name: "analyze_history", arguments: '{"a":1}' },
            },
          ],
        },
        { role: "tool", tool_call_id: "c1", content: '{"ok":true}' },
        {
          role: "assistant",
          content: null,
          tool_calls: [
            {
              id: "call_0",
              type: "function",
              function: { name: "evidence_checklist", arguments: "{}" },
            },
          ],
        },
        { role: "tool", tool_call_id: "call_0", content: "[]" },
      ],
    });
    expect(result.toolCalls).toEqual([
      { id: "a", name: "t", args: { q: 1 } },
      { id: "b", name: "t", args: {} },
      { id: "c", name: "t", args: {} },
    ]);
    expect(result.usage).toEqual({ inputTokens: 5, outputTokens: 2 });
  });

  it("handles minimal requests and responses", async () => {
    const { requests, doFetch } = fakeFetch(200, {});
    const result = await new OpenAICompatibleLlm({
      baseUrl: "http://x/v1",
      model: "m",
      fetch: doFetch,
    }).generate({
      messages: [{ role: "model", text: "hola", toolCalls: [] }],
    });
    expect(JSON.parse(requests[0]?.init.body as string)).toEqual({
      model: "m",
      messages: [{ role: "assistant", content: "hola" }],
    });
    expect(result).toEqual({ text: "", toolCalls: [], usage: { inputTokens: 0, outputTokens: 0 } });
  });

  it("raises a clear error on HTTP failures", async () => {
    const { doFetch } = fakeFetch(503, "model is loading");
    const llm = new OpenAICompatibleLlm({ baseUrl: "http://x", model: "m", fetch: doFetch });
    await expect(llm.generate({ messages: [] })).rejects.toThrow(LlmError);
    await expect(llm.generate({ messages: [] })).rejects.toThrow(/503: model is loading/);
  });

  it("uses the global fetch by default", () => {
    expect(new OpenAICompatibleLlm({ baseUrl: "http://x", model: "m" }).provider).toBe(
      "openai-compatible",
    );
  });
});
