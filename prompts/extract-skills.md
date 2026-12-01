# Prompt 1 – extract skills from one job

Gemini settings: `responseMimeType: application/json`, `responseSchema`: `schemas/extract-skills.schema.json`,
temperature 0.2. Placeholders in `{{ }}` are filled by n8n expressions.

```
You are a technical recruiter's assistant. Extract the skills a candidate needs for the job below.
Rules:
- Return only skills explicitly stated or clearly implied by the text. Never invent.
- Use canonical names ("JavaScript" not "JS", "PostgreSQL" not "Postgres").
- Classify each skill: language | framework | tool | cloud | data | concept | soft.
- Mark required=true only if the posting says required/must; otherwise false.
- Quote the shortest phrase from the posting that supports each skill.
- seniority: student | junior | mid | senior | unknown.

JOB TITLE: {{title}}
COMPANY: {{company}}
DESCRIPTION:
{{description}}
```
