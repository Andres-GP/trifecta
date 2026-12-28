import { z } from "zod";

export const LIMITS = { question: 1000, history: 8, answer: 4000 } as const;

export const AskRequest = z.object({
  question: z.string().trim().min(2).max(LIMITS.question),
  history: z
    .array(z.object({ role: z.enum(["user", "model"]), text: z.string().max(LIMITS.answer) }))
    .max(LIMITS.history)
    .default([]),
});

export interface TraceInfo {
  readonly model: string;
  readonly calls: number;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly latencyMs: number;
  readonly costUsd: number;
}

export interface AskResponse {
  readonly answer: string;
  readonly steps: readonly { readonly tool: string }[];
  readonly grounded: boolean;
  readonly ungrounded: readonly string[];
  readonly companies: readonly { readonly id: string; readonly name: string }[];
  readonly trace: TraceInfo;
}

/** What the browser needs per company for the ranking table: small on purpose. */
export interface Row {
  readonly id: string;
  readonly name: string;
  readonly country: "CO" | "CL" | "PE";
  readonly sector: string;
  readonly sectorLabel: string;
  readonly revenue: number | null;
  readonly netIncome: number | null;
  readonly totalAssets: number | null;
  readonly netMargin: number | null;
  readonly roe: number | null;
  readonly debtRatio: number | null;
  /** Sales growth per year without inflation, over the comparable years. */
  readonly realGrowth: number | null;
}
