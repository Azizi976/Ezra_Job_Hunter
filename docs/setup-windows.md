# Local setup on Windows

n8n runs in Docker and starts with the computer. Cloudflare Tunnel gives it a public URL for Telegram.
When the computer is off nothing runs, and a missed scheduled run is not caught up later.
For the submission this does not matter: runs are triggered manually.

1. **WSL2** (needed by Docker Desktop): in PowerShell as administrator run `wsl --install`, then restart.
2. **Docker Desktop**: install from docker.com. Settings → General → "Start Docker Desktop when you sign in".
3. **Project folder**: e.g. `C:\dev\skill-analyzer`, with `docker-compose.yml` and `.env` (copy `.env.example`).
4. **Tunnel**: `winget install --id Cloudflare.cloudflared`, then
   `cloudflared tunnel --url http://localhost:5678`. Copy the `https://....trycloudflare.com` URL into `.env`.
   Keep that window open.
5. **Start n8n**: in the folder run `docker compose up -d`, open http://localhost:5678, create the owner
   account. Optionally register the Community Edition (free) to unlock folders and Debug in editor.
6. **When the tunnel URL changes** (every cloudflared restart): update `.env`, run `docker compose up -d`
   again, then deactivate and reactivate the Telegram workflow so the webhook re-registers.

## Credentials to create in n8n (never in files)
- Google Gemini API – key from Google AI Studio
- Notion API – Internal Integration Secret; share the three databases and the CV page with the integration
- Telegram API – token from BotFather
- GitHub API – fine-grained token, read-only
- SerpApi – API key via Query Auth on HTTP Request

## Optional, after submission
To run 24/7, move the same `docker-compose.yml` to a small cloud server (e.g. Oracle Cloud Free Tier)
with a permanent tunnel instead of a quick tunnel.
