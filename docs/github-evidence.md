# Feature: skill evidence from GitHub

Every skill the market asks for gets an evidence level based on what exists in my repos
(GitHub user `Azizi976`), not only on what my CV says.

| Level | Meaning | Weight |
| --- | --- | --- |
| proven | A repo uses the technology | 1.0 |
| claimed | In the CV (or marked הושלם in Notion), no repo backs it | 0.5 |
| missing | Neither | 0 |

Match score = Σ(weight_s × frequency_s) / Σ(frequency_s) × 100.

## Scanner steps
1. Fetch with the GitHub REST API (fine-grained read-only token; without a token the limit is 60 requests/hour):
   - `GET /users/Azizi976/repos` (skip forks)
   - `GET /repos/{owner}/{repo}/languages`
   - `GET /repos/{owner}/{repo}/contents/{path}` for manifest and infra files
   - `GET /repos/{owner}/{repo}/readme`
2. Rule mapping in code (`nodes/github-rule-mapping.js`), first pass:

| Signal | Skills |
| --- | --- |
| `next` in package.json | Next.js, React, TypeScript (if `typescript` present) |
| `react` in package.json | React |
| `tailwindcss` in package.json | Tailwind CSS |
| `express` in package.json | Express, Node.js |
| `spring-boot` in pom.xml / build.gradle | Spring Boot, Java |
| `pandas` / `numpy` / `scikit-learn` in requirements.txt | Pandas / NumPy / scikit-learn |
| `Dockerfile` or `docker-compose.yml` | Docker |
| `.github/workflows/` | CI/CD, GitHub Actions |
| Languages API (share > 10%) | the language itself |

3. LLM only where rules miss: repos with no manifest file → Gemini reads the README and returns
   `{ name, quote }`; a skill counts as proven only with a supporting quote.
4. Cache: store results; rescan only repos whose `pushed_at` changed since the last run.
5. Output: evidence profile `[{ skill, level, evidenceUrl, source: "rules" | "readme" }]`.

## The key insight: "proof gap"
A skill that is only claimed and is asked for by many jobs → the system recommends building a project
that proves it, instead of learning from zero (`gap_type: proof_gap` in the analysis output).

## The closed loop (demo moment)
Push a repo with a `Dockerfile`, run the flow again → Docker moves from claimed to proven and the
match score rises, without any manual marking.
