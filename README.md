<div align="center">

# Trifecta

**Compare listed companies across Colombia, Chile and Peru, ahead of the nuam market integration.**

[![License: MIT](https://img.shields.io/badge/license-MIT-black)](LICENSE)

</div>

> 🗺️ **Planned.** Built on [sancocho](https://github.com/Andres-GP/sancocho).

## The problem

The stock exchanges of Colombia, Chile and Peru are merging into one market, **nuam**, with full integration expected during 2027. Colombian investors will be able to buy Chilean and Peruvian shares through their local broker, but most know nothing about those companies. Their filings sit with three different regulators, in different formats and currencies, and free company-level data for these markets is hard to find.

## What it will do

- One schema for the financial statements of listed companies in the three countries, all reported under IFRS.
- Cross-market comparisons: *"Which bank pays the better dividend, a Colombian or a Chilean one?"*, *"Which companies trade cheap against their regional peers?"*
- Answers with every figure cited to its filing, and currency handled explicitly.

## How it will be measured

LLM extraction from PDF filings is scored against the structured data regulators already publish, which gives an exact ground truth. Accuracy, cost and latency are tracked per model and per country, and run in CI.

## Roadmap

- [ ] Verify data access for Chile (CMF) and Peru (SMV)
- [ ] Unified schema and extraction pipeline
- [ ] Extraction benchmark against structured filings
- [ ] Comparison app

## License

[MIT](LICENSE)
