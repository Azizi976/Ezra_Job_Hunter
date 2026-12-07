// n8n Code node, "Run Once for All Items". Telegram HTML report in Hebrew (masculine); tech names stay in English.
// Input: one item { matchScore, scoreDelta, jobCount, studentJobs [{ title, company, url }], skills (evidence-score output), gaps (Gemini analyze-gaps output) }.
// Output: one item per Telegram message, each { text } <= 4096 chars. Feed "Send Message" with parse mode HTML.

const LIMIT = 4096;
const ICON = { proven: '✅', claimed: '🟡', missing: '❌' };

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
// Only http(s) links; anything else is dropped rather than invented or injected.
const link = (name, url) => (/^https?:\/\//.test(url ?? '') ? `<a href="${esc(url).replace(/"/g, '&quot;')}">${esc(name)}</a>` : esc(name));

function skillLine(s) {
  const trend = s.trend ? ` ${s.trend === 'new' ? '🆕' : s.trend}` : '';
  return `${ICON[s.level] ?? '❌'} ${link(s.name, s.evidenceUrl)} – ${s.count}${trend}`;
}

function gapBlock(gap, i) {
  const kind = gap.gap_type === 'proof_gap' ? 'יש לך ידע, חסרה הוכחה בפרויקט' : 'חסר ידע';
  const lines = [`<b>${i + 1}. ${esc(gap.skill)}</b> (${kind}, ~${gap.effort_hours} שעות)`, esc(gap.why)];
  if (gap.syllabus?.length) lines.push(...gap.syllabus.map((x) => `• ${esc(x)}`));
  if (gap.project_idea) lines.push(`🛠 ${esc(gap.project_idea)}`);
  for (const r of gap.resources ?? []) lines.push(`📚 ${link(r.name, r.url)}`);
  return lines.join('\n');
}

// SmartRecruiters jobs carry the API address; link to the public posting instead.
const jobUrl = (url) => String(url ?? '').replace(/^https:\/\/api\.smartrecruiters\.com\/v1\/companies\/([^/]+)\/postings\//, 'https://jobs.smartrecruiters.com/$1/');

// Pack blocks into messages without cutting a block, unless one block alone exceeds the limit.
function pack(blocks) {
  const messages = [];
  let current = '';
  for (const block of blocks) {
    if (current && current.length + block.length + 2 > LIMIT) {
      messages.push(current);
      current = '';
    }
    // Known limit: a single block over the limit is cut mid-text; may split an HTML tag, shorten the block upstream if seen.
    current = current ? `${current}\n\n${block}` : block.slice(0, LIMIT);
  }
  if (current) messages.push(current);
  return messages;
}

function formatReport({ matchScore, scoreDelta, jobCount, studentJobs = [], skills = [], gaps = {} } = {}) {
  const delta = typeof scoreDelta === 'number' && scoreDelta !== 0 ? ` (${scoreDelta > 0 ? '+' : ''}${scoreDelta} מהשבוע שעבר)` : '';
  const head = [
    '<b>📊 דוח שבועי – Skill Analyzer</b>',
    `ציון התאמה: <b>${matchScore ?? '–'}%</b>${delta}`,
    jobCount != null ? `נותחו ${jobCount} משרות חדשות` : '',
  ].filter(Boolean).join('\n');

  const students = studentJobs.length
    ? [`<b>🎓 משרות סטודנט חדשות</b>\n${studentJobs.map((j) => `• ${link(j.title, jobUrl(j.url))} – ${esc(j.company)}`).join('\n')}`]
    : [];

  const top = [...skills].sort((a, b) => b.count - a.count).slice(0, 15);
  const skillsBlock = top.length
    ? `<b>המיומנויות המבוקשות ביותר</b>\n✅ הוכחת · 🟡 מופיע רק בקו"ח · ❌ חסר\n${top.map(skillLine).join('\n')}`
    : 'לא נמצאו מיומנויות השבוע.';

  const gapBlocks = (gaps.top_skills ?? []).map(gapBlock);
  const task = gaps.weekly_task ? [`<b>🎯 משימה לשבוע</b>\n${esc(gaps.weekly_task)}`] : [];

  return pack([head, ...students, skillsBlock, ...gapBlocks, ...task]).map((text) => ({ text }));
}

// --- n8n wrapper ---
if (typeof $input !== 'undefined') {
  return formatReport($input.all()[0]?.json).map((text) => ({ json: text }));
}
if (typeof module !== 'undefined') module.exports = { formatReport };
