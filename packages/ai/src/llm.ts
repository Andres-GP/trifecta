/**
 * Provider-neutral contract for language models.
 *
 * Everything in Trifecta talks to this interface, never to a vendor SDK, so the
 * same agent runs on Gemini's free tier, on a local model through Ollama, or on
 * any other provider an adapter is written for.
 */

export interface ToolCall {
  readonly id?: string;
  readonly name: string;
  readonly args: Record<string, unknown>;
}

export interface ToolResult {
  readonly call: ToolCall;
  readonly output: unknown;
}

export type Message =
  | { readonly role: "user"; readonly text: string }
  | {
      readonly role: "model";
      readonly text: string;
      readonly toolCalls: readonly ToolCall[];
      /** Provider-specific payload to send back verbatim (e.g. Gemini thought signatures). */
      readonly raw?: unknown;
    }
  | { readonly role: "tool"; readonly results: readonly ToolResult[] };

export interface ToolSpec {
  readonly name: string;
  readonly description: string;
  /** JSON Schema of an object whose properties are the arguments. */
  readonly parameters: Record<string, unknown>;
}

export interface GenerateRequest {
  readonly system?: string;
  readonly messages: readonly Message[];
  readonly tools?: readonly ToolSpec[];
  /** Constrain the answer to JSON matching this schema (structured output). */
  readonly jsonSchema?: Record<string, unknown>;
  readonly temperature?: number;
}

export interface Usage {
  readonly inputTokens: number;
  readonly outputTokens: number;
}

export interface GenerateResult {
  readonly text: string;
  readonly toolCalls: readonly ToolCall[];
  readonly usage: Usage;
  readonly raw?: unknown;
}

export interface Llm {
  readonly provider: string;
  readonly model: string;
  generate(request: GenerateRequest): Promise<GenerateResult>;
}

export class LlmError extends Error {
  override readonly name = "LlmError";
}
