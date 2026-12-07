# Local setup on Windows

n8n runs in Docker and starts with the computer. Cloudflare Tunnel gives it a public URL for Telegram.
When the computer is off nothing runs, and a missed scheduled run is not caught up later.

## Install
1. **WSL2** (needed by Docker Desktop): in PowerShell as administrator run `wsl --install`, then restart.
2. **Docker Desktop**: install from docker.com. Settings → General → "Start Docker Desktop when you sign in".
3. Clone the repo and copy `.env.example` to `.env`.
4. **Tunnel**: `winget install --id Cloudflare.cloudflared`, then
   `cloudflared tunnel --url http://localhost:5678`. Copy the `https://....trycloudflare.com` URL into `.env`.
   Keep that window open.
5. **Start n8n**: `docker compose up -d`, open http://localhost:5678, create the owner account.

## Notion
Create the four databases in [notion-schema.md](notion-schema.md) (Companies is imported from
`config/companies.csv`) and a page with the CV as plain text. Share all of them with your integration.

## Credentials to create in n8n (never in files)
- Google Gemini API – key from Google AI Studio
- Notion API – Internal Integration Secret
- Telegram API – token from BotFather
- GitHub API – fine-grained token, read-only

## Import the workflows
1. Import `workflows/github-scanner.json` first, activate it and copy its workflow ID (from its URL).
2. Import `weekly-skill-analyzer` and `instant-job-check`: paste the scanner ID in **Run GitHub Scanner**,
   and replace every `REPLACE_...` value in **Config** (Notion IDs, CV page ID, Telegram chat ID).
3. Import `error-handler`, replace the chat ID in **Alert Telegram**, then set it as the Error Workflow in the
   settings of the other three.
4. Attach credentials in each HTTP and Telegram node.
5. Activate all four.

## After a restart
Every `cloudflared` restart gives a new URL: update `.env`, run `docker compose up -d` again, then deactivate
and reactivate `instant-job-check` so the Telegram webhook re-registers.

Bot not answering? The quick tunnel can expire even while `cloudflared` is still running. Restart it as above.

## Changing code
`workflows/*.json` are generated from `nodes/`, `prompts/` and `schemas/`. After a change run
`node tools/build-workflows.js` and `node --test tests/*.test.js`, then import again.

## Not implemented
GitHub scan cache (every run rescans), Workable / Recruitee boards, writing `Last Israel Jobs`.
To run 24/7, move the same `docker-compose.yml` to a small cloud server with a permanent tunnel.
