# Skill Analyzer

Place-IL AI Quest 1 submission (window: 01.12–10.12.2026).
A self-hosted n8n automation that collects job postings, extracts the skills they ask for with Gemini,
checks each skill against evidence in my GitHub (user `Azizi976`) and my CV, stores everything in
Notion, and sends me a weekly learning plan on Telegram.

Owner: Tal Azizi, CS student (Data Science track, BGU), looking for a student position (2–3 days/week).

## How to work with me
- Before creating or editing any file, show the planned change and wait for my approval.
- Work in small steps: one file or one node at a time, with a test, then stop for review.
- Explain decisions briefly; I am new to n8n.
- Never put secrets in files. Credentials live only inside n8n (and `.env`, which is git-ignored).

## Stack
- n8n Community Edition, self-hosted in Docker Desktop on Windows (WSL2). UI: http://localhost:5678
- Cloudflare Quick Tunnel (`cloudflared`) gives n8n a public HTTPS URL for the Telegram webhook.
- LLM: Gemini API (Google AI Studio, free tier, current Flash model) with structured output (JSON Schema).
- Data: Notion API (databases: Companies, Jobs, Skills, Runs; CV stored as a Notion page).
- Notifications: Telegram Bot (also the manual trigger). Optional: Slack Incoming Webhook.
- Job sources: public job-board APIs of Israeli tech companies (Greenhouse, Lever, Ashby, SmartRecruiters;
  237 companies in `config/companies.csv`, tracked via the Notion Companies database), plus the Telegram bot.
  SerpApi was dropped: Google Jobs does not support Israel. Details in docs/sources.md.
- Evidence: GitHub REST API with a fine-grained read-only token.

## Architecture (details in docs/architecture.md)
Four workflows:
1. `weekly-skill-analyzer` – Schedule → Companies (Notion) → fetch each board → normalize + Israel filter + dedup → Gemini extract (per job) →
   normalize + count (code) → GitHub scanner (sub-workflow) → evidence match + score (code) →
   Gemini gap analysis → Notion upserts → Telegram report.
2. `github-scanner` – sub-workflow: repos → languages, manifests, README → rule mapping (code) →
   README fallback (Gemini) → evidence profile, cached by `pushed_at`.
3. `instant-job-check` – Telegram Trigger → one job → same extraction + evidence → reply with score.
4. `error-handler` – Error Trigger → Telegram alert. Set as Error Workflow on the other three.

## Core rules
- The LLM only extracts and writes text. Counting, normalization, scoring and trends are deterministic code.
- Skill names are canonical (`JavaScript` not `JS`, `PostgreSQL` not `Postgres`) via `nodes/skill-aliases.js`.
- Evidence levels and weights: proven = 1.0 (a repo uses it), claimed = 0.5 (CV only), missing = 0.
  Skills I marked "הושלם" in Notion count as at least claimed.
- Match score = Σ(weight × frequency) / Σ(frequency) × 100, over the skills in the current run.
- Track both weekly frequency (last run) and cumulative frequency (all runs, new jobs only after dedup).
- No scraping. Only official/public APIs. LinkedIn and Israeli boards come in manually via the bot.
- Learning resources: official documentation only; drop a URL rather than invent one.
- Report text: Hebrew, masculine form; technology names stay in English. Telegram limit: 4,096 chars per message.

## Code conventions
- `nodes/*.js` = the code of n8n Code nodes (JavaScript, mode "Run Once for All Items").
  Input `$input.all()`, output an array of `{ json: {...} }`. No npm imports inside n8n.
- Each file exports a pure function (for tests) and ends with an n8n wrapper block that I paste into the node.
- Tests in `tests/` run with plain Node (`node --test`). No external dependencies unless I approve.
- Workflow exports live in `workflows/`. Before committing, check them for tokens, keys and chat IDs.

## Docs
- docs/architecture.md – every node of every workflow
- docs/notion-schema.md – database fields
- docs/sources.md – job sources, endpoints, what was ruled out and why
- docs/github-evidence.md – the GitHub evidence feature: rules, mapping table, scoring
- docs/setup-windows.md – local install
- docs/tasks.md – the work plan and checklist
- prompts/ – prompt text; schemas/ – JSON Schemas for Gemini structured output
