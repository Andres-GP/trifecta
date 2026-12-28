# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.5.0] - 2026-12-27

### Added

- Seven years of history (2019 to 2025) on every company page, with sales in constant prices, margin, ROE and debt per year.
- Growth in dollars split into real growth, inflation and exchange rate. New page at `/crecimiento` that ranks the companies by real growth.
- Six yes-or-no questions per company, back-tested on every past year since 2021. The page shows how often companies with the same score lost money the following year.
- Real growth in the screener, and real growth and questions in the comparison.
- The analyst can read a company's history and rank by real growth, with two new eval cases.

### Fixed

- Chilean filings that name the company in another way, or carry another company's RUT inside, are read instead of skipped.

## [0.4.5] - 2026-12-25

### Fixed

- On phones the home page and some company pages were laid out up to 1,500 px wide and looked tiny. They now fit the screen.
- The number check accepts figures from the question.
- Follow-up questions work after a very long answer.
- A company repeated in a comparison link shows up once.
- "Urabá" is spelled correctly, and the dataset build uses the latest name and filing of each Colombian company.
- Headings in the analyst's answers are rendered instead of showing the marks.

## [0.4.4] - 2026-12-25

### Added

- Author credit in the footer and the page metadata.

### Fixed

- "Abrir el screener" and the header section links work again after the first click; they did nothing when the URL already had the section's hash.

## [0.4.3] - 2026-12-24

### Fixed

- Inputs inside a ringed box no longer show a second focus outline.

## [0.4.2] - 2026-12-24

### Fixed

- The AI features showed as off on statically rendered pages: Turborepo's strict env mode hid `GEMINI_API_KEY` from the build. The build task now declares the env vars it reads.
- The Gemini API key is trimmed before use, so a stray newline from pasting it no longer breaks the request header.

## [0.4.1] - 2026-12-24

### Changed

- README: first real agent eval run on the Gemini free tier, 14 of 14 on tool, company, figure and grounded.

## [0.4.0] - 2026-12-24

### Added

- Traces to a self-hosted Langfuse ([faro](https://github.com/Andres-GP/faro)) as OpenTelemetry spans, sent after the response, fail-open with a 3 second timeout.
- Agent eval sends one public trace per case with `eval_tool`, `eval_entity`, `eval_figure` and `eval_grounded` scores.
- Guardrail result sent as a `grounded` score. Off unless `LANGFUSE_*` is set.

## [0.3.0] - 2026-12-24

### Added

- Agent eval: 14 questions with ground truth computed from the dataset, scored on tool, company, figure and grounding, with gates in CI.

## [0.2.1] - 2026-12-24

### Fixed

- The analyst renders bold text and bullets instead of raw markdown.

## [0.2.0] - 2026-12-24

### Changed

- Dark terminal redesign: ink-blue surfaces, mono figures, FX ticker, a screener with side filters and sortable columns.

## [0.1.0] - 2026-12-23

### Added

- Dataset of 244 companies from Colombia (Supersociedades), Chile (CMF) and Peru (SMV) for FY2025, in US dollars.
- Ranking table with country, sector and metric filters, and a compare tray.
- Company pages with sector medians and cross-country peers.
- Side-by-side comparison of up to four companies.
- Analyst chat: Gemini tool-calling agent with a number-grounding guardrail.
- Monthly data refresh workflow.
