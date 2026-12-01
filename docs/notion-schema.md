# Notion schema

Four databases shared with one Notion Integration, plus a page holding the CV as plain text.
Field names are English to keep the code simple.

## Companies – which job boards to track (config, not code)

Import `config/companies.csv` (Notion: ••• → Merge with CSV, or create the database by importing the file).

| Field | Type | Notes |
| --- | --- | --- |
| Company | Title | |
| ATS | Select | greenhouse / lever / ashby / smartrecruiters / workable / recruitee |
| Board | Text | Board token from the job-board URL |
| Region | Select | us / eu (only matters for Lever) |
| API URL | URL | Ready-made request URL |
| Found In | Text | Which source lists include it |
| List Count | Number | Confidence: number of lists that include it |
| Enabled | Checkbox | Only enabled companies are queried |
| Last Israel Jobs | Number | Written by code each run (0 or 404 → candidate to disable) |

## Jobs – every collected job

| Field | Type | Notes |
| --- | --- | --- |
| Title | Title | Job title |
| Company | Text | |
| URL | URL | |
| Source | Select | greenhouse / lever / ashby / smartrecruiters / telegram |
| Hash | Text | Dedup key: normalized URL, or company + title |
| Skills | Multi-select | Extracted skills |
| Collected | Date | |
| Match | Number | Match score for this single job |

## Skills – the learning board (Kanban by Status)

| Field | Type | Notes |
| --- | --- | --- |
| Skill | Title | Canonical name |
| Frequency (Last Run) | Number | Jobs in the latest run that asked for it |
| Total Count | Number | Cumulative: jobs that asked for it since the first run |
| Total Share | Number | Total Count / total jobs analyzed across all runs, in %. Written by code (a Notion formula cannot read another database) |
| Required Count | Number | Cumulative: jobs that marked it as required |
| First Seen | Date | |
| Last Seen | Date | |
| Evidence | Select | proven / claimed / missing (shown in Hebrew: מוכח בקוד / מוצהר בלבד / חסר) |
| Evidence URL | URL | Repo that proves it |
| Status | Status | למידה / בתהליך / הושלם |
| Syllabus | Text | From Gemini |
| Project Idea | Text | Mini project that closes the gap |
| Resources | Text | Official docs links |

Upsert rule: find by Skill. If it exists, add this run's counts to Total Count and Required Count,
update Frequency (Last Run), Last Seen, Evidence. Never overwrite a Status I set manually.
Counts include only new jobs after dedup, so a job seen twice does not inflate them.

## Runs – one row per run (history and trends)

| Field | Type | Notes |
| --- | --- | --- |
| Run | Title | Run date |
| Jobs Analyzed | Number | |
| Match Score | Number | Weighted score of the run |
| Skill Counts | Text | JSON `{ skill: count }` for comparison with the previous run |
| Top 3 | Text | |

The report shows both views: what is hot this week (Frequency, Last Run) and what is stable over
time (Total Share). A skill high on both is a lasting market requirement.
