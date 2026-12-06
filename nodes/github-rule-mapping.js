// n8n Code node, "Run Once for All Items". Paste skill-aliases.js above this file.
// Rule table: docs/github-evidence.md. File contents must arrive as decoded text, not base64.

const toCanonical = typeof canonicalSkill === 'function'
  ? canonicalSkill
  : require('./skill-aliases.js').canonicalSkill;

const NPM_RULES = {
  next: ['Next.js', 'React'],
  react: ['React'],
  tailwindcss: ['Tailwind CSS'],
  express: ['Express', 'Node.js'],
  zustand: ['Zustand'],
};
const PYTHON_RULES = { pandas: 'pandas', numpy: 'NumPy', 'scikit-learn': 'scikit-learn' };
// GitHub "languages" that are not skills by themselves (Docker comes from the file rule).
const IGNORED_LANGUAGES = ['Dockerfile', 'Makefile', 'Procfile', 'Batchfile'];

// A missing file (404 with Continue On Fail) or broken JSON counts as "no dependencies".
function npmDependencies(packageJson) {
  try {
    const pkg = typeof packageJson === 'string' ? JSON.parse(packageJson) : packageJson;
    return Object.keys({ ...pkg?.dependencies, ...pkg?.devDependencies });
  } catch {
    return [];
  }
}

const text = (value) => (typeof value === 'string' ? value : '');

function repoSkills(repo) {
  const skills = ['Git']; // any repo on GitHub is Git evidence
  const files = repo.files ?? [];
  const names = files.map((file) => file.split('/').pop());

  const deps = npmDependencies(repo.packageJson);
  for (const dep of deps) skills.push(...(Object.hasOwn(NPM_RULES, dep) ? NPM_RULES[dep] : []));
  if (deps.includes('next') && deps.includes('typescript')) skills.push('TypeScript');

  for (const line of text(repo.requirementsTxt).split('\n')) {
    const pkg = line.trim().match(/^[A-Za-z0-9._-]+/)?.[0].toLowerCase();
    if (pkg && Object.hasOwn(PYTHON_RULES, pkg)) skills.push(PYTHON_RULES[pkg]);
  }

  if ((text(repo.pomXml) + text(repo.buildGradle)).includes('spring-boot')) {
    skills.push('Spring Boot', 'Java');
  }
  if (text(repo.buildGradle) || names.some((n) => /^build\.gradle(\.kts)?$/.test(n))) skills.push('Gradle');
  if (names.some((n) => /^(Dockerfile|(docker-)?compose\.ya?ml)$/.test(n))) skills.push('Docker');
  if (files.some((f) => f.startsWith('.github/workflows/'))) skills.push('CI/CD', 'GitHub Actions');

  const languages = Object.entries(repo.languages ?? {}).filter(([, bytes]) => typeof bytes === 'number');
  const total = languages.reduce((sum, [, bytes]) => sum + bytes, 0);
  for (const [language, bytes] of languages) {
    if (bytes / total <= 0.1 || IGNORED_LANGUAGES.includes(language)) continue;
    skills.push(language === 'Jupyter Notebook' ? 'Python' : language);
  }

  return skills.map(toCanonical);
}

// repos: [{ name, url, languages, files, packageJson, requirementsTxt, pomXml, buildGradle }]
function mapRepos(repos) {
  const proven = new Map(); // skill -> evidence; the first repo that proves it gives the link
  const needsReadme = []; // no manifest file: goes to the Gemini README fallback

  for (const repo of repos) {
    for (const skill of repoSkills(repo)) {
      if (!proven.has(skill)) {
        proven.set(skill, { skill, level: 'proven', evidenceUrl: repo.url, source: 'rules' });
      }
    }
    const hasManifest = [repo.packageJson, repo.requirementsTxt, repo.pomXml, repo.buildGradle]
      .some((file) => typeof file === 'string' ? file.trim() : file?.dependencies);
    if (!hasManifest) needsReadme.push({ name: repo.name, url: repo.url });
  }

  return { skills: [...proven.values()], needsReadme };
}

// --- n8n wrapper ---
if (typeof $input !== 'undefined') {
  return [{ json: mapRepos($input.all().map((item) => item.json)) }];
}
if (typeof module !== 'undefined') module.exports = { mapRepos };
