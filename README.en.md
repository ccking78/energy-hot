<p align="center">
  <img src="docs/overview/cover.svg" width="100%" alt="Energy Hot: Renewable Energy Price, Bidding, and Policy Intelligence Platform">
</p>

<p align="center">
  <strong>Energy Hot · Renewable Energy Intelligence &amp; Quote Comparison Platform</strong><br>
  A TypeScript monorepo customized from <a href="https://github.com/KKKKhazix/AIHOT">AIHOT</a> (MIT) that collects, verifies, and structures <strong>energy quotes, bidding announcements, and policy updates</strong> with strict source provenance.
</p>

<p align="center">
  <a href="#anti-hallucination-design">Design</a> &ensp;·&ensp;
  <a href="#pipeline">Pipeline</a> &ensp;·&ensp;
  <a href="#quick-start">Quick Start</a> &ensp;·&ensp;
  <a href="README.md">简体中文</a>
</p>

---

## Anti-Hallucination Design

- **Multi-Quote Extraction with Honest Comparisons**: Extracts multiple structured quotes per document (item, price, unit, tax, spec, region, bidder) and refuses to compute misleading price deltas when comparison conditions are incomplete.
- **Two-Stage Model Review & Candidate Quarantine**: Uses `qwen3.7-flash` for routine parsing and escalates conflicting/unverified fields to `qwen3.7-plus`. Unresolved items are routed into an isolated candidate queue so unverified entries never pollute official feeds, briefings, or CSV exports.
- **Zero-LLM Read Path & Shared Budget**: Reader pages and filtered CSV exports (UTF-8 BOM with spreadsheet-formula sanitization) trigger zero LLM calls; background workers share a pre-reserved `20 CNY/month` budget cap.
- **Modular `industry/` Package**: Feeds, taxonomies, prompts, and thresholds live inside `industry/`, backed by 440 backend tests, 31 web checks, and 17 multi-quote tests.

## Pipeline

<p align="center">
  <img src="docs/overview/flow.svg" width="100%" alt="Energy Hot pipeline: official feeds, Flash/Plus review, candidate quarantine, and mobile-first read/export">
</p>

## Quick Start

Requires Node.js `>= 24.11`:

```bash
npm install
cp .env.example .env
npm run db:migrate
npm run dev:api
npm run dev:worker
npm run dev:web
```

Open `http://localhost:3000/`. See [README.energy-hot.md](README.energy-hot.md) for detailed batch verification records.

> [!IMPORTANT]
> Customized from [AIHOT](https://github.com/KKKKhazix/AIHOT) (`8d5a39bb`) under the [MIT License](LICENSE). Per [NOTICE](NOTICE), this project uses its own brand (**Energy Hot**) and preserves all upstream and third-party license notices.

---

[Implementation Notes (zh-CN)](README.energy-hot.md) · [Industry Package](industry/README.md) · [Notice](NOTICE) · [简体中文](README.md) · [MIT](LICENSE)
