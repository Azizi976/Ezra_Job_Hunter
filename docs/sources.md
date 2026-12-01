# Job sources

| Source | Request | Gives | Verify while building |
| --- | --- | --- | --- |
| SerpApi (Google Jobs) | `GET https://serpapi.com/search?engine=google_jobs&q=<query>&location=Israel&api_key=<key>` | Jobs across the market, including companies posting through Comeet (Upwind, monday.com) | Israel queries return good results (SerpApi Playground) |
| SmartRecruiters (Wix) | `GET https://api.smartrecruiters.com/v1/companies/Wix2/postings` | Wix jobs directly from the source | Endpoint reachable; company id is `Wix2` (as in jobs.smartrecruiters.com/Wix2) |
| Telegram bot | I forward a link or paste a job's text | Jobs I found myself (LinkedIn, AllJobs) | Webhook via Cloudflare Tunnel |

Example SerpApi queries: `Data Science student`, `Software Engineer student`, `Junior Data Analyst`.
Three queries per weekly run ≈ 12 searches/month, far below the free 250.

## Ruled out
- **Comeet Careers API** – needs a token issued to the company itself, for its own careers site.
  Pulling a token from another company's page is not authorized use. Comeet companies arrive via SerpApi.
- **AllJobs, Drushim, JobMaster** – no public API. Only paid third-party scrapers on an unofficial internal API.
- **LinkedIn** – no public jobs API; scraping breaks the terms of use. Manual only, via the bot.

## Possible extension
More target companies on Greenhouse (`https://boards-api.greenhouse.io/v1/boards/<company>/jobs`) or
Lever (`https://api.lever.co/v0/postings/<company>`) plug in the same way as Wix.
