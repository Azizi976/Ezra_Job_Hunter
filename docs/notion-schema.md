# Notion schema

Three databases shared with one Notion Integration, plus a page holding the CV as plain text.
Field names are English to keep the code simple.

## Jobs – every collected job

| Field | Type | Notes |
| --- | --- | --- |
| Title | Title | Job title |
| Company | Text | |
| URL | URL | |
| Source | Select | serpapi / smartrecruiters / telegram |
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
| Total Share | Formula | Total Count / total jobs analyzed (from Runs), in % |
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
