# Job sources

The automatic source is the public job-board APIs of Israeli tech companies (and global companies
with an Israeli office). No API key, no quota. One request per company returns all its open jobs;
code then keeps only jobs located in Israel (or remote from Israel) that match the target track.

The company list lives in the Notion database **Companies** (imported from `config/companies.csv`).
Adding a company to tracking = adding a row. No code change.

## Endpoints by ATS

| ATS | Request | Notes |
| --- | --- | --- |
| Greenhouse | `GET https://boards-api.greenhouse.io/v1/boards/{board}/jobs?content=true` | Same host also serves boards shown on job-boards.eu.greenhouse.io |
| Lever | `GET https://api.lever.co/v0/postings/{board}?mode=json` | EU boards (Region = eu, e.g. Mobileye): `api.eu.lever.co` |
| Ashby | `GET https://api.ashbyhq.com/posting-api/job-board/{board}` | |
| SmartRecruiters | `GET https://api.smartrecruiters.com/v1/companies/{board}/postings` | Wix = `Wix2`, Check Point = `CheckPointSoftwareTechnologies2` |
| Workable | `GET https://apply.workable.com/api/v1/widget/accounts/{board}` | Few companies |
| Recruitee | `GET https://{board}.recruitee.com/api/offers/` | Few companies |

Location fields differ per ATS (Greenhouse `location.name`, Lever `categories.location` / `country`,
Ashby `location` / `address`, SmartRecruiters `location.country`). The normalizer maps them all to
`{ title, company, url, description, location, isIsrael, source }`.

## How the list was built (config/companies.csv, 237 companies)
Merged from three open-source projects that keep curated lists of Israeli companies on public ATS boards,
plus boards found by search on 2026-12-01:
- github.com/guyhazut2000/job-hunt – each board verified live by its author
- github.com/ogadassi/JobScout – boards checked live on 2026-11-18
- github.com/Elichaiza/job-radar – broad list (Comeet and Workday entries excluded, see below)

`List Count` = how many of these sources list the company. Higher = more confidence the board token is right.
Some tokens may be stale: the first run should log boards that return 404 or zero Israel jobs and
mark them `Enabled = no`.

Per run: query only enabled companies, keep 5–10 new jobs after location + track filtering and dedup.

## Manual source: Telegram bot
Any job I find (LinkedIn, AllJobs, WhatsApp groups via Share → Telegram) is forwarded to the bot
and analyzed instantly.

## Ruled out
- **SerpApi Google Jobs** – Google Jobs does not support Israel (`Unsupported 'il' country - gl parameter`).
  Indeed via SerpApi returned poor results.
- **Comeet** – used by many Israeli startups (Upwind, monday.com, Cyera…), but its Careers API needs a
  token issued to the company for its own site. Pulling it from another company's page is not authorized use.
  Comeet jobs come in manually via the bot.
- **Workday** – no documented public API; the internal endpoint is not meant for third parties.
- **AllJobs, Drushim, JobMaster, LinkedIn** – no public API; scraping breaks their terms.
- **WhatsApp groups** – the official Groups API only works with groups created through the API (max 8
  participants); unofficial libraries break WhatsApp's terms and risk banning the number.
