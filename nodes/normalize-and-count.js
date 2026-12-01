// n8n Code node, "Run Once for All Items". Paste skill-aliases.js above this file.
// Counts the current run only; the Notion upsert adds these counts to the cumulative ones.

const canon = typeof canonicalSkill === 'function'
  ? canonicalSkill
  : require('./skill-aliases.js').canonicalSkill;

// jobs: [{ title, company, url, ..., seniority, skills: [{ name, category, required }] }]
function normalizeAndCount(jobs) {
  const totals = new Map(); // lower-case name -> { name, category, count, requiredCount }
  // A job without a skills array is a failed extraction: not counted, not saved.
  const analyzed = jobs.filter((job) => Array.isArray(job.skills));

  const outJobs = analyzed.map((job) => {
    const perJob = new Map(); // one entry per skill, however often the posting names it
    for (const skill of job.skills) {
      const name = canon(skill.name);
      if (!name || skill.category === 'soft') continue;
      const key = name.toLowerCase();
      const seen = perJob.get(key);
      perJob.set(key, {
        name,
        category: skill.category,
        required: Boolean(skill.required || seen?.required),
      });
    }

    const names = [];
    for (const [key, { name, category, required }] of perJob) {
      const total = totals.get(key) ?? { name, category, count: 0, requiredCount: 0 };
      total.count += 1;
      if (required) total.requiredCount += 1;
      totals.set(key, total);
      names.push(total.name); // same spelling across all jobs
    }
    return { ...job, skills: names };
  });

  const skills = [...totals.values()].sort((a, b) =>
    b.count - a.count || b.requiredCount - a.requiredCount || a.name.localeCompare(b.name));

  return { totalJobs: outJobs.length, skills, jobs: outJobs };
}

// --- n8n wrapper ---
if (typeof $input !== 'undefined') {
  return [{ json: normalizeAndCount($input.all().map((item) => item.json)) }];
}
if (typeof module !== 'undefined') module.exports = { normalizeAndCount };
