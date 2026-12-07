// Generates workflows/*.json from nodes/*.js, prompts/ and schemas/ so the exported workflows never drift
// from the tested code. Run: node tools/build-workflows.js. No credentials or IDs are written;
// placeholders are marked REPLACE_ and filled by hand in n8n (Config node).
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.join(__dirname, '..');
const read = (...p) => fs.readFileSync(path.join(root, ...p), 'utf8');
const aliases = read('nodes', 'skill-aliases.js');
const withAliases = (file) => `${aliases}\n${read('nodes', file)}`;
const schema = (name) => JSON.parse(read('schemas', `${name}.schema.json`));
const prompt = (name) => read('prompts', `${name}.md`).match(/```\n([\s\S]*?)```/)[1].trim();
const uuid = (s) => crypto.createHash('md5').update(s).digest('hex').replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');

// ---------- node factories ----------
function Flow(name) {
  const nodes = [];
  const connections = {};
  const add = (n, x, y) => {
    nodes.push({ id: uuid(`${name}/${n.name}`), position: [x, y], ...n });
    return n.name;
  };
  // link('A','B'), or link('A','B', outputIndex, inputIndex)
  const link = (from, to, out = 0, inp = 0) => {
    const main = (connections[from] ??= { main: [] }).main;
    while (main.length <= out) main.push([]);
    main[out].push({ node: to, type: 'main', index: inp });
  };
  const chain = (...names) => names.slice(1).forEach((n, i) => link(names[i], n));
  return { name, nodes, add, link, chain, build: () => ({ name, nodes, connections, settings: { executionOrder: 'v1' }, active: false }) };
}

const code = (name, jsCode) => ({ name, type: 'n8n-nodes-base.code', typeVersion: 2, parameters: { jsCode } });
const set = (name, values, includeOtherFields = false) => ({
  name, type: 'n8n-nodes-base.set', typeVersion: 3.4,
  parameters: {
    assignments: { assignments: Object.entries(values).map(([k, v]) => ({ id: uuid(name + k), name: k, value: v, type: typeof v === 'number' ? 'number' : 'string' })) },
    includeOtherFields, options: {},
  },
});
const ifBool = (name, expr) => ({
  name, type: 'n8n-nodes-base.if', typeVersion: 2.2,
  parameters: { conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict' }, combinator: 'and', conditions: [{ id: uuid(name), leftValue: `={{ ${expr} }}`, rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }] }, options: {} },
});
const http = (name, p, extra = {}) => ({
  name, type: 'n8n-nodes-base.httpRequest', typeVersion: 4.2,
  parameters: { method: 'GET', ...p }, ...extra,
});
const telegram = (name, chatId, text) => ({
  name, type: 'n8n-nodes-base.telegram', typeVersion: 1.2,
  parameters: { chatId, text, additionalFields: { parse_mode: 'HTML', appendAttribution: false } },
});

// Notion via HTTP Request + the predefined Notion credential (full control of filters and properties).
const NOTION = { authentication: 'predefinedCredentialType', nodeCredentialType: 'notionApi', sendHeaders: true, headerParameters: { parameters: [{ name: 'Notion-Version', value: '2022-06-28' }] } };
const notionQuery = (name, dbKey, body) => http(name, {
  method: 'POST', url: `={{ 'https://api.notion.com/v1/databases/' + $('Config').first().json.${dbKey} + '/query' }}`, ...NOTION,
  sendBody: true, specifyBody: 'json', jsonBody: `={{ JSON.stringify(${JSON.stringify(body).replace(/}(?=})/g, '} ')}) }}`, // '} }' so n8n does not read '}}' as the end of the expression
  options: { pagination: { pagination: { paginationMode: 'updateAParameterInEachRequest', parameters: { parameters: [{ type: 'body', name: 'start_cursor', value: '={{ $response.body.next_cursor }}' }] }, paginationCompleteWhen: 'other', completeExpression: '={{ !$response.body.has_more }}', limitPagesFetched: true, maxRequests: 20 } } },
}, { executeOnce: true });

const GEMINI = {
  method: 'POST', authentication: 'predefinedCredentialType', nodeCredentialType: 'googlePalmApi',
  url: "={{ 'https://generativelanguage.googleapis.com/v1beta/models/' + $('Config').first().json.geminiModel + ':generateContent' }}",
  sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json.body) }}',
  options: { batching: { batch: { batchSize: 1, batchInterval: 6000 } }, timeout: 90000 },
};
const geminiNode = (name) => http(name, GEMINI, { retryOnFail: true, maxTries: 3, waitBetweenTries: 8000, onError: 'continueRegularOutput' });

const CONFIG = {
  companiesDb: 'REPLACE_COMPANIES_DB_ID', jobsDb: 'REPLACE_JOBS_DB_ID', skillsDb: 'REPLACE_SKILLS_DB_ID', runsDb: 'REPLACE_RUNS_DB_ID',
  cvPageId: 'REPLACE_CV_PAGE_ID', chatId: 'REPLACE_TELEGRAM_CHAT_ID', githubUser: 'Azizi976', geminiModel: 'gemini-flash-lite-latest', maxJobs: 10,
};

// ---------- shared code bodies ----------
const GEMINI_TEXT = "JSON.parse(it.json.candidates[0].content.parts[0].text)";
const buildBody = (schemaObj) => `{ contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseJsonSchema: ${JSON.stringify(schemaObj)} } }`;

const PREPARE_EXTRACTION = `// Builds one Gemini request per job (prompts/extract-skills.md + schemas/extract-skills.schema.json).
const T = ${JSON.stringify(prompt('extract-skills'))};
return $input.all().filter((i) => (i.json.description || '').length >= 50).map((i) => {
  const j = i.json;
  const prompt = T.replace('{{title}}', () => j.title).replace('{{company}}', () => j.company).replace('{{description}}', () => j.description.slice(0, 6000));
  return { json: { ...j, body: ${buildBody(schema('extract-skills'))} } };
});`;

const PARSE_EXTRACTION = `const prep = $('Prepare Extraction').all();
return $input.all().map((it, i) => {
  const { body, ...job } = prep[it.pairedItem?.item ?? i].json;
  let ex = {};
  try { ex = ${GEMINI_TEXT}; } catch {} // failed extraction: no skills array, so the job is neither counted nor saved
  return { json: { ...job, seniority: ex.seniority, skills: ex.skills } };
});`;

const stripHtmlFn = `const strip = (h) => String(h ?? '').replace(/<(script|style)[\\s\\S]*?<\\/\\1>/gi, ' ').replace(/<(br|\\/p|\\/li|\\/h\\d)\\s*\\/?>/gi, '\\n').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/[ \\t]+/g, ' ').replace(/\\n\\s*\\n+/g, '\\n').trim();`;

const CV_TEXT = `const parts = [];
for (const it of $input.all()) for (const b of it.json.results ?? []) {
  const rt = b[b.type]?.rich_text;
  if (rt) parts.push(rt.map((x) => x.plain_text).join(''));
}
return [{ json: { cvText: parts.join('\\n') } }];`;

const FLATTEN_SKILLS = `const rows = $input.all().flatMap((i) => i.json.results ?? []);
const skills = rows.map((r) => { const p = r.properties; return {
  pageId: r.id, name: (p.Skill?.title ?? []).map((t) => t.plain_text).join(''), status: p.Status?.status?.name ?? null,
  total: p['Total Count']?.number ?? 0, required: p['Required Count']?.number ?? 0,
}; });
return [{ json: { skills } }];`;

const FLATTEN_RUNS = `const rows = $input.all().flatMap((i) => i.json.results ?? []); // newest first
const txt = (p) => (p?.rich_text ?? []).map((t) => t.plain_text).join('');
const prev = rows[0] ? { matchScore: rows[0].properties['Match Score']?.number ?? null, skillCounts: txt(rows[0].properties['Skill Counts']) } : null;
const totalJobsBefore = rows.reduce((s, r) => s + (r.properties['Jobs Analyzed']?.number ?? 0), 0);
return [{ json: { previousRun: prev, totalJobsBefore } }];`;

const buildScoreInput = (withRuns) => `const counts = $('Normalize and Count').first().json;
const profile = $('Run GitHub Scanner').first().json.skills ?? [];
const completed = $('Flatten Skills').first().json.skills.filter((s) => s.status === 'הושלם').map((s) => s.name);
return [{ json: {
  skills: counts.skills, proven: profile.filter((p) => p.level === 'proven'),
  cvText: $('CV Text').first().json.cvText, completed,
  previousRun: ${withRuns ? "$('Flatten Runs').first().json.previousRun" : 'null'},
} }];`;

// CV + completed skills (+ previous runs): Notion reads shared by workflow A and C.
function addNotionContext(f, x0, withRuns) {
  const names = [];
  const step = (n, i) => { f.add(n, x0 + i * 220, 300); names.push(n.name); };
  step(http('Get CV', { url: "={{ 'https://api.notion.com/v1/blocks/' + $('Config').first().json.cvPageId + '/children?page_size=100' }}", ...NOTION }, { executeOnce: true }), 0);
  step(code('CV Text', CV_TEXT), 1);
  step(notionQuery('Get Skills', 'skillsDb', { page_size: 100 }), 2);
  step(code('Flatten Skills', FLATTEN_SKILLS), 3);
  let i = 4;
  if (withRuns) {
    step(notionQuery('Get Runs', 'runsDb', { page_size: 100, sorts: [{ timestamp: 'created_time', direction: 'descending' }] }), i++);
    step(code('Flatten Runs', FLATTEN_RUNS), i++);
  }
  step(code('Build Score Input', buildScoreInput(withRuns)), i++);
  step(code('Evidence Score', withAliases('evidence-score.js')), i++);
  f.chain(...names);
  return { first: names[0], last: names[names.length - 1], next: x0 + i * 220 };
}

// ======================= A. weekly-skill-analyzer =======================
function weekly() {
  const f = Flow('weekly-skill-analyzer');
  const { add, chain, link } = f;
  add({ name: 'Weekly Schedule', type: 'n8n-nodes-base.scheduleTrigger', typeVersion: 1.2, parameters: { rule: { interval: [{ field: 'weeks', weeksInterval: 1, triggerAtDay: [0], triggerAtHour: 8 }] } } }, 0, 0);
  add({ name: 'Manual Run', type: 'n8n-nodes-base.manualTrigger', typeVersion: 1, parameters: {} }, 0, 160);
  add(set('Config', CONFIG), 220, 80);
  add(notionQuery('Get Existing Jobs', 'jobsDb', { page_size: 100 }), 440, 80);
  add(code('Existing Job URLs', "const rows = $input.all().flatMap((i) => i.json.results ?? []);\nreturn [{ json: { urls: rows.map((r) => r.properties.URL?.url).filter(Boolean) } }];"), 660, 80);
  add(notionQuery('Get Companies', 'companiesDb', { page_size: 100, filter: { property: 'Enabled', checkbox: { equals: true } } }), 880, 80);
  add(code('Flatten Companies', "const rows = $input.all().flatMap((i) => i.json.results ?? []);\nconst ok = ['greenhouse', 'lever', 'ashby', 'smartrecruiters'];\nreturn rows.map((r) => ({ json: { company: (r.properties.Company?.title ?? []).map((t) => t.plain_text).join(''), ats: r.properties.ATS?.select?.name ?? '', apiUrl: r.properties['API URL']?.url } })).filter((i) => ok.includes(i.json.ats) && i.json.apiUrl);"), 1100, 80);
  add(http('Fetch Board', { url: '={{ $json.apiUrl }}', options: { response: { response: { responseFormat: 'text' } }, batching: { batch: { batchSize: 5, batchInterval: 1000 } }, timeout: 30000 } }, { onError: 'continueRegularOutput' }), 1320, 80);
  add(code('Attach Company', `// Fetch Board returns the body as text (one item per board; a Lever array would otherwise be split and lose its pairing).
const companies = $('Flatten Companies').all();
const out = $input.all().map((it, i) => {
  const c = companies[it.pairedItem?.item ?? i].json;
  let response = null; // failed board (404, timeout...): skipped, not fatal
  try { if (typeof it.json.data === 'string') response = JSON.parse(it.json.data); } catch (e) { /* not JSON */ }
  return { json: { company: c.company, ats: c.ats, response, existingUrls: [] } };
});
if (out.length) out[0].json.existingUrls = $('Existing Job URLs').first().json.urls;
return out;`), 1540, 80);
  add(code('Normalize Jobs', read('nodes', 'normalize-jobs.js')), 1760, 80);
  add(code('Limit New Jobs', "// Student positions first; the other places are a random sample, so the same big companies do not win every week.\nconst a = $input.all();\nfor (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }\na.sort((x, y) => Number(y.json.isStudent) - Number(x.json.isStudent));\nreturn a.slice(0, $('Config').first().json.maxJobs);"), 1980, 80);
  add(ifBool('Needs Description?', '$json.needsDescription'), 2200, 80);
  add(http('Fetch Description', { url: '={{ $json.url }}' }, { onError: 'continueRegularOutput' }), 2420, 0);
  add(code('Add Description', `${stripHtmlFn}\nconst src = $('Needs Description?').all();\nreturn $input.all().map((it, i) => {\n  const j = src[it.pairedItem?.item ?? i].json;\n  const s = it.json.jobAd?.sections ?? {};\n  const d = [s.jobDescription, s.qualifications, s.additionalInformation].map((x) => strip(x?.text)).join('\\n');\n  return { json: { ...j, description: d, needsDescription: false } };\n});`), 2640, 0);
  add({ name: 'Merge Jobs', type: 'n8n-nodes-base.merge', typeVersion: 3, parameters: {} }, 2860, 80);
  add(code('Prepare Extraction', PREPARE_EXTRACTION), 3080, 80);
  add(geminiNode('Gemini Extract'), 3300, 80);
  add(code('Parse Extraction', PARSE_EXTRACTION), 3520, 80);
  add(code('Normalize and Count', withAliases('normalize-and-count.js')), 3740, 80);
  add(set('Scanner Input', { username: "={{ $('Config').first().json.githubUser }}" }), 3960, 80);
  add({ name: 'Run GitHub Scanner', type: 'n8n-nodes-base.executeWorkflow', typeVersion: 1.2, parameters: { workflowId: { __rl: true, value: 'REPLACE_SCANNER_WORKFLOW_ID', mode: 'id' }, options: {} } }, 4180, 80);

  chain('Weekly Schedule', 'Config');
  link('Manual Run', 'Config');
  chain('Config', 'Get Existing Jobs', 'Existing Job URLs', 'Get Companies', 'Flatten Companies', 'Fetch Board', 'Attach Company', 'Normalize Jobs', 'Limit New Jobs', 'Needs Description?');
  link('Needs Description?', 'Fetch Description', 0);
  link('Needs Description?', 'Merge Jobs', 1, 0);
  chain('Fetch Description', 'Add Description');
  link('Add Description', 'Merge Jobs', 0, 1);
  chain('Merge Jobs', 'Prepare Extraction', 'Gemini Extract', 'Parse Extraction', 'Normalize and Count', 'Scanner Input', 'Run GitHub Scanner');

  const ctx = addNotionContext(f, 4400, true);
  link('Run GitHub Scanner', ctx.first);
  const x = ctx.next;

  add(code('Build Gap Prompt', `// prompts/analyze-gaps.md + schemas/analyze-gaps.schema.json. All numbers are computed here, Gemini only writes text.
const T = ${JSON.stringify(prompt('analyze-gaps'))};
const ev = $('Evidence Score').first().json;
const counts = $('Normalize and Count').first().json;
const known = new Map($('Flatten Skills').first().json.skills.map((s) => [s.name.toLowerCase(), s.total]));
const runs = $('Flatten Runs').first().json;
const allJobs = runs.totalJobsBefore + counts.totalJobs;
const stats = ev.skills.slice(0, 25).map((s) => ({ skill: s.name, frequency: s.count, total_jobs: counts.totalJobs,
  total_share: Math.round(((known.get(s.name.toLowerCase()) ?? 0) + s.count) / allJobs * 100), evidence: s.level, evidence_url: s.evidenceUrl, trend: s.trend }));
const completed = $('Flatten Skills').first().json.skills.filter((s) => s.status === 'הושלם').map((s) => s.name);
const prompt = T.replace(/- skill_stats:.*/, () => '- skill_stats: ' + JSON.stringify(stats))
  .replace('{{score}}', () => String(ev.matchScore)).replace('{{prev_score}}', () => String(runs.previousRun?.matchScore ?? 'none'))
  .replace('{{completed}}', () => JSON.stringify(completed)).replace('{{cv}}', () => $('CV Text').first().json.cvText.slice(0, 6000));
return [{ json: { body: { contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseJsonSchema: ${JSON.stringify(schema('analyze-gaps'))} } } } }];`), x, 300);
  add(geminiNode('Gemini Analyze'), x + 220, 300);
  add(code('Parse Gaps', `const it = $input.first();\nlet gaps = { top_skills: [], weekly_task: '' };\ntry { gaps = ${GEMINI_TEXT}; } catch {}\nreturn [{ json: { gaps } }];`), x + 440, 300);
  add(code('Plan Notion Writes', PLAN_WRITES), x + 660, 300);
  add(http('Write to Notion', { method: '={{ $json.method }}', url: '={{ $json.url }}', ...NOTION, sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json.body) }}', options: { batching: { batch: { batchSize: 3, batchInterval: 1000 } } } }, { onError: 'continueRegularOutput' }), x + 880, 300);
  add(code('Report Input', `const ev = $('Evidence Score').first().json;\nreturn [{ json: { matchScore: ev.matchScore, scoreDelta: ev.scoreDelta, jobCount: $('Normalize and Count').first().json.totalJobs, studentJobs: $('Limit New Jobs').all().map((i) => i.json).filter((j) => j.isStudent).map(({ title, company, url }) => ({ title, company, url })), skills: ev.skills, gaps: $('Parse Gaps').first().json.gaps } }];`), x + 1100, 300);
  add(code('Format Report', read('nodes', 'format-report.js')), x + 1320, 300);
  add(telegram('Send Telegram', "={{ $('Config').first().json.chatId }}", '={{ $json.text }}'), x + 1540, 300);
  chain(ctx.last, 'Build Gap Prompt', 'Gemini Analyze', 'Parse Gaps', 'Plan Notion Writes', 'Write to Notion', 'Report Input', 'Format Report', 'Send Telegram');
  return f.build();
}

const PLAN_WRITES = `// Builds every Notion write as { method, url, body }; the next node sends them. Never touches a manual Status.
const cfg = $('Config').first().json;
const ev = $('Evidence Score').first().json;
const gaps = new Map(($('Parse Gaps').first().json.gaps.top_skills ?? []).map((g) => [String(g.skill).toLowerCase(), g]));
const counts = $('Normalize and Count').first().json;
const existing = new Map($('Flatten Skills').first().json.skills.map((s) => [s.name.toLowerCase(), s]));
const allJobs = $('Flatten Runs').first().json.totalJobsBefore + counts.totalJobs;
const today = new Date().toISOString().slice(0, 10);
const rt = (s) => { const t = String(s ?? ''); const o = []; for (let i = 0; i < t.length && o.length < 100; i += 2000) o.push({ text: { content: t.slice(i, i + 2000) } }); return o; };
const create = (db, properties) => ({ method: 'POST', url: 'https://api.notion.com/v1/pages', body: { parent: { database_id: db }, properties } });
const level = new Map(ev.skills.map((s) => [s.name.toLowerCase(), s.level]));
const W = { proven: 1, claimed: 0.5, missing: 0 };
const writes = [];

for (const s of ev.skills) {
  const ex = existing.get(s.name.toLowerCase());
  const g = gaps.get(s.name.toLowerCase());
  const props = {
    'Frequency (Last Run)': { number: s.count },
    'Total Count': { number: (ex?.total ?? 0) + s.count },
    'Total Share': { number: Math.round(((ex?.total ?? 0) + s.count) / allJobs * 100) },
    'Required Count': { number: (ex?.required ?? 0) + s.requiredCount },
    'Last Seen': { date: { start: today } },
    Evidence: { select: { name: s.level } },
    'Evidence URL': { url: s.evidenceUrl },
  };
  if (g) {
    props.Syllabus = { rich_text: rt((g.syllabus ?? []).join('\\n')) };
    props['Project Idea'] = { rich_text: rt(g.project_idea) };
    props.Resources = { rich_text: rt((g.resources ?? []).map((r) => r.name + (r.url ? ' ' + r.url : '')).join('\\n')) };
  }
  if (ex) writes.push({ method: 'PATCH', url: 'https://api.notion.com/v1/pages/' + ex.pageId, body: { properties: props } });
  else writes.push(create(cfg.skillsDb, { Skill: { title: rt(s.name) }, 'First Seen': { date: { start: today } }, ...props }));
}

for (const j of counts.jobs) {
  const w = j.skills.map((n) => W[level.get(n.toLowerCase())] ?? 0);
  writes.push(create(cfg.jobsDb, {
    Title: { title: rt(j.title) }, Company: { rich_text: rt(j.company) }, URL: { url: j.url }, Source: { select: { name: j.source } },
    Hash: { rich_text: rt(j.url) }, Skills: { multi_select: j.skills.map((n) => ({ name: n.replace(/,/g, ' ') })).slice(0, 100) },
    Collected: { date: { start: today } }, Match: { number: w.length ? Math.round(w.reduce((a, b) => a + b, 0) / w.length * 100) : 0 },
  }));
}

writes.push(create(cfg.runsDb, {
  Run: { title: rt(today) }, 'Jobs Analyzed': { number: counts.totalJobs }, 'Match Score': { number: ev.matchScore },
  'Skill Counts': { rich_text: rt(ev.skillCounts) }, 'Top 3': { rich_text: rt(ev.skills.slice(0, 3).map((s) => s.name).join(', ')) },
}));
return writes.map((json) => ({ json }));`;

// ======================= B. github-scanner =======================
function scanner() {
  const f = Flow('github-scanner');
  const { add, chain, link } = f;
  const query = 'query($login:String!){user(login:$login){repositories(first:50,ownerAffiliations:OWNER,isFork:false,privacy:PUBLIC,orderBy:{field:PUSHED_AT,direction:DESC}){nodes{name url pushedAt languages(first:10,orderBy:{field:SIZE,direction:DESC}){edges{size node{name}}} pkg:object(expression:"HEAD:package.json"){...on Blob{text}} req:object(expression:"HEAD:requirements.txt"){...on Blob{text}} pom:object(expression:"HEAD:pom.xml"){...on Blob{text}} gradle:object(expression:"HEAD:build.gradle"){...on Blob{text}} root:object(expression:"HEAD:"){...on Tree{entries{name}}} wf:object(expression:".github/workflows"){...on Tree{entries{name}}} readme:object(expression:"HEAD:README.md"){...on Blob{text}}}}}}'
    .replace('expression:".github/workflows"', 'expression:"HEAD:.github/workflows"');
  add({ name: 'Execute Workflow Trigger', type: 'n8n-nodes-base.executeWorkflowTrigger', typeVersion: 1.1, parameters: { inputSource: 'passthrough' } }, 0, 0);
  add(http('GitHub GraphQL', { method: 'POST', url: 'https://api.github.com/graphql', authentication: 'predefinedCredentialType', nodeCredentialType: 'githubApi', sendBody: true, specifyBody: 'json', jsonBody: `={{ JSON.stringify({ query: ${JSON.stringify(query.replace(/}(?=})/g, '} '))}, variables: { login: $json.username } }) }}` }), 220, 0);
  add(code('To Repo Items', `// One GraphQL call returns languages, manifests, file list and README of every public non-fork repo.
const nodes = $input.first().json.data?.user?.repositories?.nodes ?? [];
return nodes.map((r) => ({ json: {
  name: r.name, url: r.url,
  languages: Object.fromEntries(r.languages.edges.map((e) => [e.node.name, e.size])),
  files: [...(r.root?.entries ?? []).map((e) => e.name), ...(r.wf?.entries ?? []).map((e) => '.github/workflows/' + e.name)],
  packageJson: r.pkg?.text ?? null, requirementsTxt: r.req?.text ?? null, pomXml: r.pom?.text ?? null, buildGradle: r.gradle?.text ?? null,
  readme: r.readme?.text ?? '',
} }));`), 440, 0);
  add(code('Rule Mapping', withAliases('github-rule-mapping.js')), 660, 0);
  add(ifBool('Has README Repos?', "$json.needsReadme.some((r) => ($('To Repo Items').all().find((x) => x.json.name === r.name)?.json.readme || '').length > 20)"), 880, 0);
  add(code('Split READMEs', `const T = ${JSON.stringify(prompt('readme-fallback'))};
const repos = $('To Repo Items').all().map((i) => i.json);
return $('Rule Mapping').first().json.needsReadme.map((r) => repos.find((x) => x.name === r.name)).filter((r) => r?.readme?.length > 20).map((r) => {
  const prompt = T.replace('{{readme}}', () => r.readme.slice(0, 8000));
  return { json: { name: r.name, url: r.url, body: { contents: [{ parts: [{ text: prompt }] }], generationConfig: { temperature: 0.2, responseMimeType: 'application/json', responseJsonSchema: ${JSON.stringify(schema('readme-fallback'))} } } } };
});`), 1100, -80);
  // The scanner has no Config node: model name is fixed here.
  add(http('Gemini README', { ...GEMINI, url: `https://generativelanguage.googleapis.com/v1beta/models/${CONFIG.geminiModel}:generateContent` }, { retryOnFail: true, maxTries: 3, waitBetweenTries: 8000, onError: 'continueRegularOutput' }), 1320, -80);
  add(code('Build Profile', `${aliases}
const base = $('Rule Mapping').first().json.skills;
const seen = new Set(base.map((s) => s.skill.toLowerCase()));
const profile = [...base];
let sent = [];
try { sent = $('Split READMEs').all(); } catch {} // not executed when no repo needed the README
$input.all().forEach((it, i) => {
  const repo = sent[it.pairedItem?.item ?? i]?.json;
  let techs = [];
  try { techs = ${GEMINI_TEXT}.technologies; } catch {}
  for (const t of techs) {
    const skill = canonicalSkill(t.name);
    if (!repo || !t.quote || !skill || seen.has(skill.toLowerCase())) continue; // no quote, no proof
    seen.add(skill.toLowerCase());
    profile.push({ skill, level: 'proven', evidenceUrl: repo.url, source: 'readme' });
  }
});
return [{ json: { skills: profile } }];`), 1540, 0);
  chain('Execute Workflow Trigger', 'GitHub GraphQL', 'To Repo Items', 'Rule Mapping', 'Has README Repos?');
  link('Has README Repos?', 'Split READMEs', 0);
  link('Has README Repos?', 'Build Profile', 1);
  chain('Split READMEs', 'Gemini README', 'Build Profile');
  return f.build();
}

// ======================= C. instant-job-check =======================
function instant() {
  const f = Flow('instant-job-check');
  const { add, chain, link } = f;
  add({ name: 'Telegram Trigger', type: 'n8n-nodes-base.telegramTrigger', typeVersion: 1.1, webhookId: uuid('instant/webhook'), parameters: { updates: ['message'] } }, 0, 0);
  add(set('Config', CONFIG, true), 220, 0);
  add(ifBool('Allowed Chat?', "String($json.message.chat.id) === $json.chatId"), 440, 0);
  add(code('Parse Message', "const m = $('Telegram Trigger').first().json.message;\nconst text = m.text || m.caption || '';\nreturn [{ json: { text, url: (text.match(/https?:\\/\\/\\S+/) || [])[0] || null } }];"), 660, 0);
  add(ifBool('Has Link?', '!!$json.url'), 880, 0);
  add(http('Fetch Page', { url: '={{ $json.url }}', options: { timeout: 30000, response: { response: { responseFormat: 'text' } } } }, { onError: 'continueRegularOutput' }), 1100, -80);
  add(code('Page to Job', `${stripHtmlFn}\nconst html = String($input.first().json.data ?? '');\nconst title = (html.match(/<title[^>]*>([\\s\\S]*?)<\\/title>/i) || [])[1] || 'Job';\nreturn [{ json: { title: strip(title).slice(0, 120), company: '(telegram)', url: $('Parse Message').first().json.url, description: strip(html), location: '', isIsrael: true, source: 'telegram' } }];`), 1320, -80);
  add(code('Text to Job', "const t = $input.first().json.text;\nreturn [{ json: { title: t.split('\\n')[0].slice(0, 120), company: '(telegram)', url: null, description: t, location: '', isIsrael: true, source: 'telegram' } }];"), 1100, 100);
  add({ name: 'Merge Inputs', type: 'n8n-nodes-base.merge', typeVersion: 3, parameters: {} }, 1540, 0);
  add(ifBool('Enough Text?', "($json.description || '').length >= 50"), 1760, 0);
  add(telegram('Ask For Text', "={{ $('Telegram Trigger').first().json.message.chat.id }}", 'לא הצלחתי לקרוא את המשרה (קישורי LinkedIn חסומים לקריאה). הדבק כאן את הטקסט שלה.'), 1980, 120);
  add(code('Prepare Extraction', PREPARE_EXTRACTION), 1980, -40);
  add(geminiNode('Gemini Extract'), 2200, -40);
  add(code('Parse Extraction', PARSE_EXTRACTION), 2420, -40);
  add(code('Normalize and Count', withAliases('normalize-and-count.js')), 2640, -40);
  add(set('Scanner Input', { username: "={{ $('Config').first().json.githubUser }}" }), 2860, -40);
  add({ name: 'Run GitHub Scanner', type: 'n8n-nodes-base.executeWorkflow', typeVersion: 1.2, parameters: { workflowId: { __rl: true, value: 'REPLACE_SCANNER_WORKFLOW_ID', mode: 'id' }, options: {} } }, 3080, -40);
  const ctx = addNotionContext(f, 3300, false);
  const x = ctx.next;
  add(code('Instant Reply', `const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const ev = $('Evidence Score').first().json;
const c = $('Normalize and Count').first().json;
const job = $('Parse Extraction').first().json;
let text;
if (!c.totalJobs) text = 'לא הצלחתי לנתח את המשרה. נסה שוב או הדבק את הטקסט שלה.';
else {
  const none = { proven: 'אין כרגע מיומנות שמוכחת בקוד', claimed: 'אין', missing: 'אין – הכול מכוסה 👏' };
  const by = (l) => ev.skills.filter((s) => s.level === l).map((s) => esc(s.name)).join(', ') || none[l];
  const gaps = ev.skills.filter((s) => s.level !== 'proven').slice(0, 3).map((s) => esc(s.name)).join(', ') || 'אין – אין פערים';
  text = '<b>' + esc(job.title) + '</b>\\nציון התאמה: <b>' + ev.matchScore + '%</b>\\n\\n✅ מוכח בקוד: ' + by('proven') + '\\n🟡 מופיע רק בקו"ח: ' + by('claimed') + '\\n❌ חסר: ' + by('missing') + '\\n\\n🎯 הכי כדאי לסגור: ' + gaps;
}
return [{ json: { text } }];`), x, -40);
  add(telegram('Send Reply', "={{ $('Telegram Trigger').first().json.message.chat.id }}", '={{ $json.text }}'), x + 220, -40);
  add(code('Job Page', `const c = $('Normalize and Count').first().json;
if (!c.totalJobs) return [];
const j = c.jobs[0], ev = $('Evidence Score').first().json, cfg = $('Config').first().json;
const W = { proven: 1, claimed: 0.5, missing: 0 };
const level = new Map(ev.skills.map((s) => [s.name.toLowerCase(), s.level]));
const w = j.skills.map((n) => W[level.get(n.toLowerCase())] ?? 0);
const rt = (s) => [{ text: { content: String(s ?? '').slice(0, 2000) } }];
return [{ json: { parent: { database_id: cfg.jobsDb }, properties: {
  Title: { title: rt(j.title) }, Company: { rich_text: rt(j.company) }, URL: { url: j.url }, Source: { select: { name: 'telegram' } },
  Hash: { rich_text: rt(j.url ?? j.title) }, Skills: { multi_select: j.skills.map((n) => ({ name: n.replace(/,/g, ' ') })).slice(0, 100) },
  Collected: { date: { start: new Date().toISOString().slice(0, 10) } }, Match: { number: w.length ? Math.round(w.reduce((a, b) => a + b, 0) / w.length * 100) : 0 },
} } }];`), x + 440, -40);
  add(http('Save Job', { method: 'POST', url: 'https://api.notion.com/v1/pages', ...NOTION, sendBody: true, specifyBody: 'json', jsonBody: '={{ JSON.stringify($json) }}' }, { onError: 'continueRegularOutput' }), x + 660, -40);

  chain('Telegram Trigger', 'Config', 'Allowed Chat?', 'Parse Message', 'Has Link?');
  link('Has Link?', 'Fetch Page', 0);
  link('Has Link?', 'Text to Job', 1);
  chain('Fetch Page', 'Page to Job');
  link('Page to Job', 'Merge Inputs', 0, 0);
  link('Text to Job', 'Merge Inputs', 0, 1);
  link('Merge Inputs', 'Enough Text?');
  link('Enough Text?', 'Prepare Extraction', 0);
  link('Enough Text?', 'Ask For Text', 1);
  chain('Prepare Extraction', 'Gemini Extract', 'Parse Extraction', 'Normalize and Count', 'Scanner Input', 'Run GitHub Scanner');
  link('Run GitHub Scanner', ctx.first);
  chain(ctx.last, 'Instant Reply', 'Send Reply', 'Job Page', 'Save Job');
  return f.build();
}

// ======================= D. error-handler =======================
function errorHandler() {
  const f = Flow('error-handler');
  f.add({ name: 'Error Trigger', type: 'n8n-nodes-base.errorTrigger', typeVersion: 1, parameters: {} }, 0, 0);
  f.add(telegram('Alert Telegram', 'REPLACE_TELEGRAM_CHAT_ID', "={{ '⚠️ Workflow failed: ' + $json.workflow.name + '\\nNode: ' + ($json.execution.lastNodeExecuted ?? '?') + '\\nError: ' + ($json.execution.error?.message ?? '?') }}"), 220, 0);
  f.chain('Error Trigger', 'Alert Telegram');
  const wf = f.build();
  wf.nodes[1].parameters.additionalFields = { appendAttribution: false }; // plain text: error messages may contain < >
  return wf;
}

const out = { 'weekly-skill-analyzer': weekly(), 'github-scanner': scanner(), 'instant-job-check': instant(), 'error-handler': errorHandler() };
// Section headers on the canvas: [title and text, x, y, width, color].
const NOTES = {
  'weekly-skill-analyzer': [
    ['## 1. Collect\nCompany job boards from Notion, Israel + SWE filter, dedup (code)', -40, -240, 3000, 4],
    ['## 2. Extract\nGemini extracts skills, code normalizes and counts', 3040, -240, 860, 5],
    ['## 3. Evidence\nGitHub scan, CV and completed skills, weighted score (code)', 3920, -240, 2200, 6],
    ['## 4. Plan and report\nGemini writes the learning plan, Notion upserts, Telegram', 6140, -240, 1760, 3],
  ],
  'github-scanner': [['## GitHub evidence\nRules over languages and manifests; Gemini reads the README only when rules find nothing', -40, -300, 1760, 6]],
  'instant-job-check': [['## Instant job check\nSend the bot a job link or its text, get a match score. Only my chat ID is allowed', -40, -300, 2000, 4]],
  'error-handler': [['## Error handler\nTelegram alert when another workflow fails', -40, -220, 520, 3]],
};
for (const [name, notes] of Object.entries(NOTES)) notes.forEach(([content, x, y, width, color], i) => out[name].nodes.push({
  id: uuid(name + '/note' + i), name: 'Note ' + (i + 1), type: 'n8n-nodes-base.stickyNote', typeVersion: 1, position: [x, y], parameters: { content, width, height: 160, color },
}));
for (const [name, wf] of Object.entries(out)) fs.writeFileSync(path.join(root, 'workflows', `${name}.json`), JSON.stringify(wf, null, 2) + '\n');
console.log('wrote', Object.keys(out).join(', '));
