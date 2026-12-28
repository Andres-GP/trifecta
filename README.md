<div align="center">

# Trifecta

**The biggest companies of Colombia, Chile and Peru in one table, converted to dollars with one rule.**

[![CI](https://github.com/Andres-GP/trifecta/actions/workflows/ci.yml/badge.svg)](https://github.com/Andres-GP/trifecta/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-black)](LICENSE)

[**Live app →**](https://trifecta-latam.vercel.app)

</div>

## The problem

The stock exchanges of Colombia, Chile and Peru are merging into one market, **nuam**. A Colombian investor will soon be able to buy a Chilean or Peruvian share from a local broker, but the companies behind those shares report to three different regulators, in three formats (open data, XBRL zips and a SOAP service) and three currencies. There is no free place to put them side by side.

## What it does

- **One table** of 244 companies (Colombia 45, Chile 30, Peru 169) for fiscal year 2025: revenue, net income, assets, margin, ROE and leverage, all in US dollars.
- **Company pages** with the original figures in local currency, ratios against the sector median in the three countries and at home, and the largest peers in the other two countries.
- **Seven years of history** (2019 to 2025) with growth split into what the company did, what inflation did and what the exchange rate did. [`/crecimiento`](https://trifecta-latam.vercel.app/crecimiento) ranks everyone by real growth.
- **Six yes-or-no questions** per company, back-tested: of the companies that passed none, about two in three lost money the following year; of those that passed all six, about one in fifty.
- **Side-by-side comparison** of up to four companies.
- **An analyst** you can ask in Spanish. A Gemini model calls five tools over the dataset (`find_companies`, `rank_companies`, `compare_companies`, `company_history`, `rank_growth`), and a guardrail checks every number in its answer against what the tools returned. If one does not match it retries once, then flags it in the UI.

## Where the numbers come from

| Country  | Regulator       | Source                          | Format                    |
| -------- | --------------- | ------------------------------- | ------------------------- |
| Colombia | Supersociedades | datos.gov.co (Socrata)          | JSON, thousands of COP    |
| Chile    | CMF             | Annual IFRS filings             | XBRL in zip, full units   |
| Peru     | SMV             | `WebServiceInfoFinanciera.asmx` | SOAP with JSON, thousands |

FX: Colombian TRM (datos.gov.co), Chilean _dólar observado_ (mindicador.cl) and the SBS rate from BCRP. **Flows convert at the year average, balance items at the year-end rate**, the same rule IFRS uses to consolidate a foreign subsidiary.

> **Known gap.** Colombian issuers listed on the exchange (Ecopetrol, ISA, Grupo Argos…) report to the Superintendencia Financiera, which does not publish open data. The Colombian side therefore lists the largest companies reporting to Supersociedades. The app says so on the page.

### Comparing years honestly

- Two years are compared only when the currency and the kind of statements are the same. Moving from separate to consolidated statements adds the subsidiaries: it is not growth.
- Real growth removes the average inflation of the country (World Bank; FRED for the United States). Companies that report in dollars use US inflation.
- `(1 + real) × (1 + inflation) × (1 + currency) = 1 + growth in dollars`, so nothing is left unexplained.
- The back-test answers the questions for each past year using only the data known then. The same company appears once per year, and only companies that kept filing are in the sample, so real losses are likely a bit higher.

## Architecture

```
packages/data   @trifecta/data  Pure TypeScript: one schema, parsers for each regulator,
                                FX conversion, ratios. history and back-test. `pnpm dataset` rebuilds data/*.json.
packages/evals  @trifecta/evals 16 questions with ground truth computed from the dataset; scores the
                                real agent on tool choice, company, figure and grounding, with gates.
packages/ai     @trifecta/ai    Provider-agnostic LLM interface (Gemini, any OpenAI-compatible),
                                retries, in-memory tracing, number grounding, the tool-calling agent.
apps/web        @trifecta/web   Next.js 16. 250 pages prerendered; only /api/ask runs on demand.
```

The dataset is ~200 KB of JSON shipped with the build. No database, no server to keep running, so it costs nothing to host.

## Run it

```bash
nvm use            # Node 22
corepack enable
pnpm install
pnpm dev           # http://localhost:3000
pnpm --filter @trifecta/data dataset   # optional: rebuild the dataset from the regulators
```

Set `GEMINI_API_KEY` in `apps/web/.env.local` to turn on the analyst (free tier is enough).

## Evaluation

Two layers, because they catch different things:

1. **Data.** Every filing has to balance (assets = liabilities + equity, within 1%) before it enters the table. All 244 pass. This check found a unit bug in the Colombian ranking and two dead Chilean RUTs.
2. **Agent.** `packages/evals` builds 16 questions from the dataset itself (rankings by country and sector, lookups, head-to-head comparisons), so the expected company and figure are exact and move with the data. The real agent answers each one and is scored on:

| Metric        | What it checks                                           | Gate |
| ------------- | -------------------------------------------------------- | ---- |
| Right tool    | It called one of the tools that can answer               | 90%  |
| Right company | It landed on the expected company and named it           | 80%  |
| Right figure  | It quoted the expected figure at the displayed precision | 70%  |
| Grounded      | Every number in the answer came from a tool              | 90%  |

**Latest run** (Gemini free tier, 2026-12-24): 14 of 14 on all four checks,
1 to 5 tool steps per question.

It runs in GitHub Actions on pull requests that touch the agent, the eval or the data, and on demand (`Agent eval` workflow). The report lands in the job summary. Locally: `GEMINI_API_KEY=... pnpm --filter @trifecta/evals eval`.

## Observability

Each analyst question becomes one trace in a self-hosted
[Langfuse](https://langfuse.com) on Oracle Cloud's free tier
([faro](https://github.com/Andres-GP/faro)): the agent span, every model call
with tokens and latency, each tool call, and a `grounded` score from the
guardrail. Spans are sent over OpenTelemetry after the response, with a 3 second
timeout, so if Langfuse is down nothing changes for the user.

The agent eval sends its runs there too: one public trace per case, grouped in a
session per run, with `eval_tool`, `eval_entity`, `eval_figure` and
`eval_grounded` as scores.

Set `LANGFUSE_BASE_URL`, `LANGFUSE_PUBLIC_KEY`, `LANGFUSE_SECRET_KEY` and
`LANGFUSE_PROJECT_ID` to turn it on. Without them nothing is sent.

## Quality

`pnpm lint`, `pnpm typecheck`, `pnpm test` and `pnpm build` run in CI on every pull request. The data package sits at ~97% line coverage; the agent's tool layer at 100%.

## License

MIT. Not investment advice. Not affiliated with any regulator or with nuam.
