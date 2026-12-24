import {
  LlmError,
  type GenerateRequest,
  type GenerateResult,
  type Llm,
  type Message,
} from "../llm.js";

/**
 * Any server that speaks the OpenAI Chat Completions format. The point is local,
 * fully private models: Ollama (`http://localhost:11434/v1`) and LM Studio
 * (`http://localhost:1234/v1`) both expose it.
 */
export interface OpenAICompatibleOptions {
  readonly baseUrl: string;
  readonly model: string;
  readonly apiKey?: string;
  readonly fetch?: typeof fetch;
}

interface ChatToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

interface ChatResponse {
  choices?: { message?: { content?: string | null; tool_calls?: ChatToolCall[] } }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

function toChat(message: Message): Record<string, unknown>[] {
  switch (message.role) {
    case "user":
      return [{ role: "user", content: message.text }];
    case "model":
      return [
        {
          role: "assistant",
          content: message.text || null,
          ...(message.toolCalls.length
            ? {
                tool_calls: message.toolCalls.map((c, i) => ({
                  id: c.id ?? `call_${String(i)}`,
                  type: "function",
                  function: { name: c.name, arguments: JSON.stringify(c.args) },
                })),
              }
            : {}),
        },
      ];
    case "tool":
      return message.results.map((r, i) => ({
        role: "tool",
        tool_call_id: r.call.id ?? `call_${String(i)}`,
        content: JSON.stringify(r.output),
      }));
  }
}

function parseArgs(raw: string): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(raw);
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export class OpenAICompatibleLlm implements Llm {
  readonly provider = "openai-compatible";
  readonly model: string;
  readonly #options: OpenAICompatibleOptions;

  constructor(options: OpenAICompatibleOptions) {
    this.model = options.model;
    this.#options = options;
  }

  async generate(request: GenerateRequest): Promise<GenerateResult> {
    const doFetch = this.#options.fetch ?? fetch;
    const body = {
      model: this.model,
      messages: [
        ...(request.system ? [{ role: "system", content: request.system }] : []),
        ...request.messages.flatMap(toChat),
      ],
      ...(request.temperature === undefined ? {} : { temperature: request.temperature }),
      ...(request.tools?.length
        ? {
            tools: request.tools.map((t) => ({
              type: "function",
              function: { name: t.name, description: t.description, parameters: t.parameters },
            })),
          }
        : {}),
      ...(request.jsonSchema
        ? {
            response_format: {
              type: "json_schema",
              json_schema: { name: "output", schema: request.jsonSchema },
            },
          }
        : {}),
    };
    const response = await doFetch(`${this.#options.baseUrl.replace(/\/$/, "")}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(this.#options.apiKey ? { Authorization: `Bearer ${this.#options.apiKey}` } : {}),
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      throw new LlmError(
        `${this.provider} answered ${String(response.status)}: ${(await response.text()).slice(0, 200)}`,
      );
    }
    const data = (await response.json()) as ChatResponse;
    const message = data.choices?.[0]?.message;
    return {
      text: message?.content ?? "",
      toolCalls: (message?.tool_calls ?? []).map((c) => ({
        id: c.id,
        name: c.function.name,
        args: parseArgs(c.function.arguments),
      })),
      usage: {
        inputTokens: data.usage?.prompt_tokens ?? 0,
        outputTokens: data.usage?.completion_tokens ?? 0,
      },
    };
  }
}
