# Work plan

Submission by 10.12.2026 (one day of buffer). 4–5.12 are the heaviest days: the core and the GitHub scanner.

## Phase 0 – setup (1–2.12)
- [ ] WSL2 + Docker Desktop, n8n running via docker compose
- [ ] cloudflared installed, tunnel comes up
- [ ] GitHub repo created, structure in place (these files)
- [ ] Gemini key from Google AI Studio
- [ ] Telegram bot via BotFather; save token and chat ID
- [ ] SerpApi account; check in the Playground that an Israel search returns results
- [ ] GitHub fine-grained token, read-only
- [ ] Notion: integration, databases Jobs / Skills / Runs, CV page
- [ ] Relevant repos are public and have a reasonable README
- [ ] Decide target track and search queries

## Phase 1 – trigger and collection (3.12)
- [ ] Schedule Trigger + Set Config
- [ ] HTTP Requests to SerpApi and SmartRecruiters
- [ ] normalize-jobs.js + dedup.js against Notion
- [ ] Telegram Trigger through the tunnel, filtered by chat ID

## Phase 2 – core (4–5.12)
- [ ] Prompt 1 with schema, looping over jobs
- [ ] normalize-and-count.js, including cumulative frequency
- [ ] github-scanner sub-workflow: repos, languages, manifests, README fallback, cache
- [ ] evidence-score.js
- [ ] Prompt 2 with schema
- [ ] Tune on 10 real jobs

## Phase 3 – action (6–7.12)
- [ ] Upsert Skills; create Jobs and Runs rows
- [ ] format-report.js + Telegram (Slack if time allows)
- [ ] instant-job-check workflow
- [ ] error-handler workflow
- [ ] End-to-end test, including the Dockerfile scenario (claimed → proven)

## Phase 4 – submission (8–9.12)
- [ ] Arrange nodes, add Sticky Notes, screenshot
- [ ] Export JSON and check it has no secrets
- [ ] Explanation document for the submission
- [ ] Demo video, 2–3 minutes
- [ ] README on GitHub + LinkedIn post
- [ ] Submit the form (buffer: 10.12)

## Order of requests for Claude Code
1. Repo structure, docker-compose.yml, .gitignore, .env.example (done in this starter).
2. `nodes/skill-aliases.js` and `nodes/normalize-and-count.js` with tests.
3. `nodes/github-rule-mapping.js`: input languages, package.json, requirements.txt, pom.xml and file list;
   output skills with evidence.
4. `nodes/evidence-score.js`: evidence levels, weighted score, trends vs the previous run.
5. `nodes/format-report.js`: Telegram HTML, split above 4,096 characters.
6. Importable workflow skeletons (Import from File) with nodes and connections; I attach credentials manually.
7. After every change in n8n: re-export to `workflows/` and commit.

## Open questions
- [ ] More target companies beyond Wix, Upwind and monday.com?
- [ ] Target track for the first version: Data, SWE or PM?
- [ ] Report to Slack too, or Telegram only?
