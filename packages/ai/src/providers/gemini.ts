import {
  GoogleGenAI,
  type Content,
  type GenerateContentParameters,
  type Part,
} from "@google/genai";
import type { GenerateRequest, GenerateResult, Llm, Message } from "../llm.js";

/**
 * Pinned on purpose: an alias like "latest" can change under you and make
 * evaluation runs incomparable. Bump it deliberately and re-run the evals.
 * Flash-Lite has the most room on the free tier.
 */
export const GEMINI_DEFAULT_MODEL = "gemini-3.5-flash-lite";

export interface GeminiModels {
  generateContent(params: GenerateContentParameters): Promise<{
    readonly text?: string | undefined;
    readonly functionCalls?:
      readonly { id?: string; name?: string; args?: Record<string, unknown> }[] | undefined;
    readonly candidates?: readonly { content?: Content }[] | undefined;
    readonly usageMetadata?:
      { promptTokenCount?: number; candidatesTokenCount?: number } | undefined;
  }>;
}

export interface GeminiOptions {
  /** Server-side key, never sent to the browser. */
  readonly apiKey: string;
  readonly model?: string;
  /** Injected in tests. */
  readonly models?: GeminiModels;
}

function toContent(message: Message): Content {
  switch (message.role) {
    case "user":
      return { role: "user", parts: [{ text: message.text }] };
    case "model": {
      if (message.raw) return message.raw;
      const parts: Part[] = [];
      if (message.text) parts.push({ text: message.text });
      for (const call of message.toolCalls) {
        parts.push({
          functionCall: { ...(call.id ? { id: call.id } : {}), name: call.name, args: call.args },
        });
      }
      return { role: "model", parts };
    }
    case "tool":
      return {
        role: "user",
        parts: message.results.map((r) => ({
          functionResponse: {
            ...(r.call.id ? { id: r.call.id } : {}),
            name: r.call.name,
            response: { output: r.output },
          },
        })),
      };
  }
}

export class GeminiLlm implements Llm {
  readonly provider = "gemini";
  readonly model: string;
  readonly #models: GeminiModels;

  constructor(options: GeminiOptions) {
    this.model = options.model ?? GEMINI_DEFAULT_MODEL;
    this.#models = options.models ?? new GoogleGenAI({ apiKey: options.apiKey.trim() }).models;
  }

  async generate(request: GenerateRequest): Promise<GenerateResult> {
    const response = await this.#models.generateContent({
      model: this.model,
      contents: request.messages.map(toContent),
      config: {
        ...(request.system ? { systemInstruction: request.system } : {}),
        ...(request.temperature === undefined ? {} : { temperature: request.temperature }),
        ...(request.tools?.length
          ? {
              tools: [
                {
                  functionDeclarations: request.tools.map((t) => ({
                    name: t.name,
                    description: t.description,
                    parametersJsonSchema: t.parameters,
                  })),
                },
              ],
            }
          : {}),
        ...(request.jsonSchema
          ? { responseMimeType: "application/json", responseJsonSchema: request.jsonSchema }
          : {}),
      },
    });
    return {
      text: response.text ?? "",
      toolCalls: (response.functionCalls ?? []).map((c) => ({
        ...(c.id ? { id: c.id } : {}),
        name: c.name ?? "",
        args: c.args ?? {},
      })),
      usage: {
        inputTokens: response.usageMetadata?.promptTokenCount ?? 0,
        outputTokens: response.usageMetadata?.candidatesTokenCount ?? 0,
      },
      raw: response.candidates?.[0]?.content,
    };
  }
}
