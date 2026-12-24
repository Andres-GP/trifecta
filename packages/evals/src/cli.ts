import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { GeminiLlm, withRetry } from "@trifecta/ai";
import type { Dataset } from "@trifecta/data";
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
const limit = Number(process.env.CASES ?? "0");
const all = buildCases(data);
const cases = limit > 0 ? all.slice(0, limit) : all;
const model = process.env.GEMINI_MODEL;
const llm = withRetry(new GeminiLlm({ apiKey, ...(model ? { model } : {}) }), { retries: 4 });

const run = await runEval(llm, data, cases, {
  pauseMs: Number(process.env.PAUSE_MS ?? "4000"),
  onCase: (s) => {
    console.log(
      `${s.id.padEnd(40)} tool=${String(s.tool)} company=${String(s.entity)} figure=${String(s.figure)} grounded=${String(s.grounded)}${s.error ? ` error=${s.error}` : ""}`,
    );
  },
});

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
