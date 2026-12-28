import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { exportTrace, GeminiLlm, langfuseConfig, withRetry } from "@trifecta/ai";
import type { Dataset, HistoryFile } from "@trifecta/data";
import { buildCases } from "./cases.js";
import { report } from "./report.js";
import { runEval } from "./run.js";
import { gateFailures } from "./score.js";

const apiKey = process.env.GEMINI_API_KEY;
if (!apiKey) {
  console.log("GEMINI_API_KEY is not set: skipping the agent eval.");
  process.exit(0);
}

const data = JSON.parse(
  readFileSync(new URL("../../data/data/trifecta.json", import.meta.url), "utf8"),
) as Dataset;
const past = JSON.parse(
  readFileSync(new URL("../../data/data/history.json", import.meta.url), "utf8"),
) as HistoryFile;
const limit = Number(process.env.CASES ?? "0");
const all = buildCases(data, past);
const cases = limit > 0 ? all.slice(0, limit) : all;
const model = process.env.GEMINI_MODEL;
const llm = withRetry(new GeminiLlm({ apiKey, ...(model ? { model } : {}) }), { retries: 4 });

// With LANGFUSE_* set, every case also lands in Langfuse as a public trace with
// its scores, grouped in one session per run. Export failures never fail the eval.
const langfuse = langfuseConfig({ LANGFUSE_ENVIRONMENT: "eval", ...process.env });
const session = `eval-${new Date().toISOString().slice(0, 16)}`;
const exports: Promise<{ ok: boolean }>[] = [];

const run = await runEval(llm, data, cases, {
  past,
  ...(langfuse
    ? {
        onTrace: (t) => {
          exports.push(
            exportTrace(langfuse, {
              ...t,
              service: "trifecta",
              sessionId: session,
              public: true,
              tags: ["trifecta", ...(t.tags ?? [])],
            }),
          );
        },
      }
    : {}),
  pauseMs: Number(process.env.PAUSE_MS ?? "12000"),
  onCase: (s) => {
    console.log(
      `${s.id.padEnd(40)} tool=${String(s.tool)} company=${String(s.entity)} figure=${String(s.figure)} grounded=${String(s.grounded)}${s.error ? ` error=${s.error}` : ""}`,
    );
  },
});

if (exports.length) {
  const sent = (await Promise.all(exports)).filter((r) => r.ok).length;
  console.log(
    `Langfuse: ${String(sent)}/${String(exports.length)} traces sent, session ${session}`,
  );
}

const md = report(run, cases);
mkdirSync(new URL("../reports/", import.meta.url), { recursive: true });
writeFileSync(new URL("../reports/agent.md", import.meta.url), md);
writeFileSync(
  new URL("../reports/agent.json", import.meta.url),
  JSON.stringify({ ...run, cases }, null, 2),
);
console.log(`\n${md}`);

const failures = gateFailures(run.summary);
if (failures.length && process.env.STRICT !== "0") {
  console.error(`Gate failed: ${failures.join(", ")}`);
  process.exit(1);
}
