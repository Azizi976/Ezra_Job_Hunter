# Ezra Job Hunter


https://github.com/user-attachments/assets/5ca7bdec-b92c-49d6-aca5-bb20e2b183d3


**Website:** https://ezra-job-hunter.vercel.app

An n8n automation that reads the job market for me every week, checks what it asks for against
what I can actually prove on GitHub, and sends me a focused learning plan.

Built for Place-IL AI Quest 1 (December 2026).

## What it does
- Collects up to 10 new software job postings a week, student positions first, from the public job boards of Israeli tech companies
  (235 listed; Greenhouse, Lever, Ashby, SmartRecruiters), or any posting I send to a Telegram bot.
- Extracts the required skills with Gemini (structured JSON output).
- Scans my GitHub repos and labels every skill as **proven in code**, **claimed only** or **missing**.
- Computes a weighted match score and its trend over time.
- Stores jobs, skills and run history in Notion (learning board: למידה / בתהליך / הושלם).
- Sends a weekly report in Hebrew: top 3 skills to work on, a mini syllabus, a portfolio project idea and one task.

## How it works
```mermaid
flowchart LR
    A[Company job boards] --> B[Israel + role filter<br>dedup]
    T[Telegram: one job] --> C
    B --> C[Gemini<br>extract skills]
    C --> D[Normalize<br>and count]
    G[GitHub repos] --> E
    V[CV + completed skills] --> E
    D --> E[Evidence match<br>and score]
    E --> F[Gemini<br>learning plan]
    F --> N[(Notion)]
    F --> R[Telegram report]
    E --> I[Telegram<br>instant reply]
```

| Workflow | Role |
| --- | --- |
| `weekly-skill-analyzer` | Sundays 08:00: the full pipeline |
| `instant-job-check` | Send the bot one job, get a match score |
| `github-scanner` | Sub-workflow: evidence profile from my repos |
| `error-handler` | Telegram alert when a workflow fails |

## Stack
n8n (self-hosted, Docker) · Gemini API · Notion API · Telegram Bot API · GitHub GraphQL API · public job-board APIs

## Design choices
- The LLM extracts and writes; counting, normalization and scoring are deterministic, tested code.
- Evidence beats claims: a skill backed by a repo weighs more than a skill listed only in the CV.
- Official APIs only, no scraping. LinkedIn postings are pasted into the bot as text.

## Use it yourself

You need: Docker Desktop, `cloudflared`, Git, and free accounts for Google AI Studio (Gemini), Notion,
Telegram and GitHub. Node.js is needed only if you change the code.

### 1. Get your own copy
Click **Fork** on GitHub (or just download), then:
```
git clone https://github.com/<your-user>/Ezra_Job_Hunter.git
cd Ezra_Job_Hunter
cp .env.example .env
```
About git:
- The `.git` folder is only the project history. n8n does not use it and you never edit it by hand.
- Cloned this repo directly instead of forking? Point it at your own empty repo before pushing:
  `git remote set-url origin https://github.com/<your-user>/<your-repo>.git`
- Want to start without my history? Delete the `.git` folder, then `git init`.
- `.env` is git-ignored. Keep it that way: never commit keys, tokens or chat IDs. Credentials go into n8n.
- Exporting a workflow from your n8n back into `workflows/` includes your IDs. Check it before committing.

### 2. Set it up
Follow [docs/setup-windows.md](docs/setup-windows.md): tunnel, n8n, Notion databases, credentials, import.
The only value in `.env` is `WEBHOOK_URL`; every key goes into n8n credentials.

### 3. Make it yours
| What | Where |
| --- | --- |
| Your GitHub user (**change it**, otherwise it scans mine) | `githubUser` in the **Config** node of both main workflows |
| Your CV | the Notion CV page, as plain text |
| Companies to track | the `Enabled` checkbox in the Notion Companies database |
| Jobs per run, Gemini model | `maxJobs`, `geminiModel` in **Config** |
| Target roles (default: software in Israel, no senior titles, student positions first) | `nodes/normalize-jobs.js` |
| Who the learning plan is written for (default: a CS student, in Hebrew) | `prompts/analyze-gaps.md` |

After editing a file in `nodes/` or `prompts/`:
```
node tools/build-workflows.js
node --test tests/*.test.js
```
Then import the updated workflows into n8n again.

### 4. Try it
Open `weekly-skill-analyzer` in n8n and click **Execute workflow**, or send your bot the text of a job posting.
The scanner sees only public repositories.

More: [architecture](docs/architecture.md) · [GitHub evidence](docs/github-evidence.md) ·
[job sources](docs/sources.md) · [Notion schema](docs/notion-schema.md) · [הסבר בעברית](docs/explanation.md)
Tests: `node --test tests/*.test.js`.
