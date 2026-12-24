# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses
[Semantic Versioning](https://semver.org/).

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
