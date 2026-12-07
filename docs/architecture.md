# Architecture

Three job sources merge into one format. The LLM is used for extraction and writing only;
all counting, normalization and scoring happen in code so results are consistent and testable.

```
Company job boards ────┐  (Greenhouse / Lever / Ashby / SmartRecruiters, list in Notion Companies)
                       ├─► Normalize + Israel filter + Dedup (code) ─► Extract Skills (Gemini #1)
Telegram Bot ──────────┘                                      │
                                                              ▼
                                              Normalize + Count (code)
                                                              │
     GitHub Scanner (sub-workflow) ──►  Evidence Match + Score (code)  ◄── CV + completed skills (Notion)
                                                              │
                                                              ▼
                                               Gap Analysis (Gemini #2)
                                                    │              │
                                                    ▼              ▼
                                      Notion: Jobs/Skills/Runs   Telegram report
```

## A. Workflow: weekly-skill-analyzer

1. **Schedule Trigger** – weekly, Sunday 08:00 (Asia/Jerusalem). For tests and the demo: Execute workflow.
2. **Set: Config** – Notion IDs, Telegram chat ID, GitHub username, Gemini model, max jobs per run.
3. **Notion: Get Jobs** (URLs already analyzed), **Get Companies (Enabled)** → **HTTP Request** per company
   using its `API URL` (batching + Continue On Fail; a failed board is skipped, not fatal).
4. **Code: normalize-jobs.js** – per-ATS mapping to one format
   `{ title, company, url, description, location, isIsrael, source }`, Israel + track filter, dedup by URL.
5. **Code: Limit New Jobs** – up to 10: student positions first (listed in the report), the rest a random sample. SmartRecruiters jobs get one more request for the description.
6. **Loop: Gemini Extract** – prompt `prompts/extract-skills.md`, schema `schemas/extract-skills.schema.json`.
   One request every 6 seconds to respect free-tier rate limits; Retry On Fail. A failed extraction is not counted or saved.
7. **Code: normalize-and-count.js** – alias map, weekly frequency per skill, required count. No LLM.
8. **Execute Workflow: github-scanner** – returns the evidence profile.
9. **Notion: Read CV page** – CV text.
10. **Notion: Get Skills where Status = הושלם** – completed skills count as at least "claimed".
11. **Code: evidence-score.js** – evidence level per skill, weighted match score.
12. **Notion: Get last Run** – previous counts and score → trends (↑/↓) and score delta.
13. **Gemini Analyze** – prompt `prompts/analyze-gaps.md`, schema `schemas/analyze-gaps.schema.json`.
14. **Notion: Upsert Skills** (add to cumulative counts, never overwrite a manual Status),
    **Create Jobs**, **Create Run**.
15. **Code: format-report.js** → **Telegram: Send Message** (parse mode HTML).

## B. Sub-workflow: github-scanner

1. **Execute Workflow Trigger** – input: `username`.
2. **GitHub GraphQL** – one query for the public non-fork repos: languages, manifests, file list, README.
3. **Code: To Repo Items**.
4. **Code: github-rule-mapping.js** – mapping table (docs/github-evidence.md).
5. **Gemini: README fallback** – only for repos with no manifest file. Prompt `prompts/readme-fallback.md`.
6. **Code: build evidence profile** – `[{ skill, level, evidenceUrl, source }]`.

## C. Workflow: instant-job-check (Telegram)

1. **Telegram Trigger** – filter by my chat ID so only I can use the bot.
2. **IF: link or text** – a link goes to HTTP Request for the page (on failure the bot asks me to paste text).
3. Same extraction and evidence logic as workflow A, for one job.
4. **Telegram: Reply** – match score, top 3 gaps, proven vs claimed. The job is saved to Jobs.

## D. error-handler

**Error Trigger** → **Telegram: Send** with workflow name, failed node and error message.
Set it as the Error Workflow in the settings of workflows A, B and C.
