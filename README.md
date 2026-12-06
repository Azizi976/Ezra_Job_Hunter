# Ezra Job Hunter

<!-- Inline player: in the GitHub editor, drag docs/media/ezra-job-hunter-walkthrough.mp4 onto the next line,
     then delete the poster block below. -->

<p align="center">
  <a href="docs/media/ezra-job-hunter-walkthrough.mp4">
    <img src="docs/media/walkthrough-poster.jpg" alt="Ezra Job Hunter — 84-second walkthrough" width="720">
  </a>
  <br>
  <sub>▶ 84-second walkthrough (Hebrew): the n8n flow, job collection, skill extraction with Gemini, GitHub evidence and the weekly report. Scores shown are illustrative.</sub>
</p>

An n8n automation that reads the job market for me every week, checks what it asks for against
what I can actually prove on GitHub, and sends me a focused learning plan.

Built for Place-IL AI Quest 1 (December 2026).

## What it does
- Collects 5–10 new job postings a week from the public job boards of 237 Israeli tech companies
  (Greenhouse, Lever, Ashby, SmartRecruiters), or any posting I forward to a Telegram bot.
- Extracts the required skills with Gemini (structured JSON output).
- Scans my GitHub repos and labels every skill as **proven in code**, **claimed only** or **missing**.
- Computes a weighted match score and its trend over time.
- Stores jobs, skills and run history in Notion (learning board: לימוד / בתהליך / הושלם).
- Sends a weekly report: top 3 skills to work on, a mini syllabus, a portfolio project idea and one task.

## Stack
n8n (self-hosted, Docker) · Gemini API · Notion API · Telegram Bot API · GitHub REST API · Greenhouse / Lever / Ashby / SmartRecruiters job-board APIs

## Design choices
- The LLM extracts and writes; counting, normalization and scoring are deterministic code.
- Evidence beats claims: a skill backed by a repo weighs more than a skill listed only in the CV.
- Official APIs only, no scraping.

<!-- TODO: screenshot of the flow, setup steps -->
