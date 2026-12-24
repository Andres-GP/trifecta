import type { GenerateRequest, GenerateResult, Llm, ToolCall } from "../src/index.js";

export type Turn = string | { calls: ToolCall[] } | Error;

/** A model that plays back a script and records what it was asked. */
export class ScriptedLlm implements Llm {
  readonly provider = "scripted";
  readonly model = "script-1";
  readonly requests: GenerateRequest[] = [];
  readonly #turns: Turn[];

  constructor(turns: Turn[]) {
    this.#turns = [...turns];
  }

  generate(request: GenerateRequest): Promise<GenerateResult> {
    this.requests.push({ ...request, messages: [...request.messages] });
    const turn = this.#turns.shift();
    if (turn === undefined) return Promise.reject(new Error("script exhausted"));
    if (turn instanceof Error) return Promise.reject(turn);
    if (typeof turn === "string")
      return Promise.resolve({
        text: turn,
        toolCalls: [],
        usage: { inputTokens: 100, outputTokens: 20 },
      });
    return Promise.resolve({
      text: "",
      toolCalls: turn.calls,
      usage: { inputTokens: 100, outputTokens: 10 },
    });
  }
}
