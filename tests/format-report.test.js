const test = require('node:test');
const assert = require('node:assert');
const { formatReport } = require('../nodes/format-report.js');

const gap = { skill: 'Docker', why: 'a < b & c', gap_type: 'proof_gap', syllabus: ['x'], effort_hours: 5, project_idea: 'p', resources: [{ name: 'Docs', url: 'https://docs.docker.com' }, { name: 'Bad', url: 'javascript:1' }] };

test('report has score, escaped text, only http links', () => {
  const [m] = formatReport({ matchScore: 40, scoreDelta: 5, jobCount: 3, skills: [{ name: 'Docker', count: 4, level: 'claimed', trend: 'new' }], gaps: { top_skills: [gap], weekly_task: 'go' } });
  assert.match(m.text, /40%.*\+5/);
  assert.match(m.text, /a &lt; b &amp; c/);
  assert.match(m.text, /href="https:\/\/docs\.docker\.com"/);
  assert.doesNotMatch(m.text, /javascript:/);
});

test('lists student jobs with public links', () => {
  const [m] = formatReport({ studentJobs: [{ title: 'Dev <Student>', company: 'A', url: 'https://api.smartrecruiters.com/v1/companies/Wix2/postings/42' }] });
  assert.match(m.text, /🎓/);
  assert.match(m.text, /href="https:\/\/jobs\.smartrecruiters\.com\/Wix2\/42">Dev &lt;Student&gt;</);
});

test('long reports split under 4096 chars', () => {
  const gaps = { top_skills: Array.from({ length: 30 }, () => ({ ...gap, why: 'ש'.repeat(500) })), weekly_task: 't' };
  const msgs = formatReport({ matchScore: 1, skills: [], gaps });
  assert.ok(msgs.length > 1 && msgs.every((m) => m.text.length <= 4096));
});
