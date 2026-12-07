// n8n Code node, "Run Once for All Items". Paste skill-aliases.js above this file.
// Input: one item { skills, proven, cvText, completed, previousRun }.

const aliasTools = typeof skillTerms === 'function'
  ? { canon: canonicalSkill, terms: skillTerms }
  : (({ canonicalSkill: canon, skillTerms: terms }) => ({ canon, terms }))(require('./skill-aliases.js'));

const WEIGHTS = { proven: 1, claimed: 0.5, missing: 0 };
// Everyday English words: matched only as the exactly-cased canonical name, never through an alias.
// Known limit: a sentence starting with "Go" or "Excel" still matches; tighten if a real CV trips it.
const AMBIGUOUS = ['go', 'rest', 'node', 'spark', 'excel', 'express'];

const keyOf = (name) => aliasTools.canon(name).toLowerCase();

function mentions(text, name) {
  return aliasTools.terms(name).some((term, index) => {
    const ambiguous = AMBIGUOUS.includes(term.toLowerCase());
    if (!term || (ambiguous && index > 0)) return false;
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    // Own boundaries, because \b fails on "C++", "C#" and ".NET".
    return new RegExp(`(?<![A-Za-z0-9+#.])${escaped}(?![A-Za-z0-9+#])`, ambiguous ? '' : 'i').test(text);
  });
}

// Runs "Skill Counts" is JSON text in Notion; no previous run or broken JSON means no trends.
function previousCounts(skillCounts) {
  try {
    const counts = typeof skillCounts === 'string' ? JSON.parse(skillCounts) : skillCounts;
    return counts ? new Map(Object.entries(counts).map(([name, n]) => [keyOf(name), n])) : null;
  } catch {
    return null;
  }
}

function trendOf(previous, key, count) {
  if (!previous) return null;
  if (!previous.has(key)) return 'new';
  const diff = count - previous.get(key);
  return diff > 0 ? '↑' : diff < 0 ? '↓' : '=';
}

// skills: normalize-and-count output. proven: github evidence profile. completed: names marked הושלם.
function scoreEvidence({ skills = [], proven = [], cvText = '', completed = [], previousRun } = {}) {
  const repos = new Map(proven.map((p) => [keyOf(p.skill), p]));
  const done = new Set(completed.map(keyOf));
  const previous = previousCounts(previousRun?.skillCounts);

  const scored = skills.map((skill) => {
    const key = keyOf(skill.name);
    const repo = repos.get(key);
    const level = repo ? 'proven' : done.has(key) || mentions(cvText, skill.name) ? 'claimed' : 'missing';
    return { ...skill, level, evidenceUrl: repo?.evidenceUrl ?? null, trend: trendOf(previous, key, skill.count) };
  });

  const total = scored.reduce((sum, s) => sum + s.count, 0);
  const matchScore = total
    ? Math.round(scored.reduce((sum, s) => sum + WEIGHTS[s.level] * s.count, 0) / total * 100)
    : null;
  const last = previousRun?.matchScore;

  return {
    matchScore,
    scoreDelta: matchScore !== null && typeof last === 'number' ? matchScore - last : null,
    skills: scored,
    skillCounts: JSON.stringify(Object.fromEntries(scored.map((s) => [s.name, s.count]))),
  };
}

// --- n8n wrapper ---
if (typeof $input !== 'undefined') {
  return [{ json: scoreEvidence($input.all()[0]?.json) }];
}
if (typeof module !== 'undefined') module.exports = { scoreEvidence, mentions };
