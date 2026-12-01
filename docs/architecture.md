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
                                      Notion: Jobs/Skills/Runs   Telegram / Slack report
```

## A. Workflow: weekly-skill-analyzer

1. **Schedule Trigger** – weekly, Sunday 08:00 (Asia/Jerusalem). For tests and the demo: Execute workflow.
2. **Set: Config** – target track, title keywords, GitHub username. One place, no hardcoding.
3. **Notion: Get Companies (Enabled)** → **HTTP Request** per company using its `API URL`
   (batching + Continue On Fail; a 404 is logged, not fatal).
4. **Code: normalize-jobs.js** – per-ATS mapping to one format
   `{ title, company, url, description, location, isIsrael, source }`, Israel + track filter, `hash`.
   Writes `Last Israel Jobs` back to Companies.
5. **Notion: Get Jobs** + **Code: dedup.js** – drop jobs already analyzed. Keep 5–10 new jobs.
6. **Loop: Gemini Extract** – prompt `prompts/extract-skills.md`, schema `schemas/extract-skills.schema.json`.
   Short Wait between calls to respect free-tier rate limits; Retry On Fail.
7. **Code: normalize-and-count.js** – alias map, weekly frequency per skill, required count. No LLM.
8. **Execute Workflow: github-scanner** – returns the evidence profile.
9. **Notion: Read CV page** – CV text.
10. **Notion: Get Skills where Status = הושלם** – completed skills count as at least "claimed".
11. **Code: evidence-score.js** – evidence level per skill, weighted match score.
12. **Notion: Get last Run** – previous counts and score → trends (↑/↓) and score delta.
13. **Gemini Analyze** – prompt `prompts/analyze-gaps.md`, schema `schemas/analyze-gaps.schema.json`.
14. **Notion: Upsert Skills** (add to cumulative counts, never overwrite a manual Status),
    **Create Jobs**, **Create Run**.
15. **Code: format-report.js** → **Telegram: Send Message** (parse mode HTML). Optional **Slack Webhook**.

## B. Sub-workflow: github-scanner

1. **Execute Workflow Trigger** – input: `username`.
2. **GitHub: List Repos** – skip forks.
3. **Code: cache check** – compare `pushed_at` with the cache; continue only with changed repos.
4. **HTTP: languages, manifest files, README** per repo. Missing files return 404 → Continue On Fail.
5. **Code: github-rule-mapping.js** – mapping table (docs/github-evidence.md).
6. **Gemini: README fallback** – only for repos with no manifest file. Prompt `prompts/readme-fallback.md`.
7. **Code: build evidence profile** – `[{ skill, level, evidenceUrl, source }]`, save cache.

## C. Workflow: instant-job-check (Telegram)

1. **Telegram Trigger** – filter by my chat ID so only I can use the bot.
2. **IF: link or text** – a link goes to HTTP Request for the page (on failure the bot asks me to paste text).
3. Same extraction and evidence logic as workflow A, for one job.
4. **Telegram: Reply** – match score, top 3 gaps, proven vs claimed. The job is saved to Jobs.

## D. error-handler

**Error Trigger** → **Telegram: Send** with workflow name, failed node and error message.
Set it as the Error Workflow in the settings of workflows A, B and C.
