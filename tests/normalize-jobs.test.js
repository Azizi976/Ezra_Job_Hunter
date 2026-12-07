const test = require('node:test');
const assert = require('node:assert');
const { normalizeJobs } = require('../nodes/normalize-jobs.js');

const gh = { jobs: [
  { title: 'Backend Engineer', absolute_url: 'u1', location: { name: 'Tel Aviv, Israel' }, content: '&lt;p&gt;Python &amp;amp; SQL&lt;/p&gt;' },
  { title: 'Senior Software Engineer', absolute_url: 'u2', location: { name: 'Tel Aviv' }, content: '' },
  { title: 'Software Engineer', absolute_url: 'u3', location: { name: 'London, UK' }, content: '' },
  { title: 'Product Designer', absolute_url: 'u4', location: { name: 'Tel Aviv' }, content: '' },
] };
const lever = [{ text: 'Student Developer', hostedUrl: 'u5', categories: { location: 'Remote' }, country: 'IL', descriptionPlain: 'JS' }];
const sr = { content: [{ name: 'Full Stack Developer', ref: 'u6', location: { city: 'Herzliya', country: 'il' } }] };

test('keeps Israel SWE jobs, drops senior/non-SWE/abroad, per ATS', () => {
  const jobs = normalizeJobs([
    { company: 'A', ats: 'greenhouse', response: gh },
    { company: 'B', ats: 'lever', response: lever },
    { company: 'C', ats: 'smartrecruiters', response: sr },
    { company: 'D', ats: 'ashby', response: { error: '404' } },
  ]);
  assert.deepEqual(jobs.map((j) => j.url), ['u1', 'u5', 'u6']);
  assert.match(jobs[0].description, /Python/);
  assert.equal(jobs[2].needsDescription, true);
});

test('drops chip-design, quant and cyber-defense roles', () => {
  const titles = ['Physical Design Engineer', 'SoC Verification Engineer', 'Quantitative Developer', 'Cyber Defense Engineer', 'RTL Engineer', 'VLSI Student', 'SoC Engineer', 'Chip Design Intern', 'DFT Engineer', 'Data Team Leader', 'Expert Backend Engineer', 'Experienced Developer', 'R&D Process Management', 'Software Engineer'];
  const response = { jobs: titles.map((title) => ({ title, absolute_url: title, location: { name: 'Haifa' } })) };
  assert.deepEqual(normalizeJobs([{ company: 'A', ats: 'greenhouse', response }]).map((j) => j.title), ['Software Engineer']);
});

test('flags student positions; a non-software student role is not SWE', () => {
  const titles = ['Algorithm Developer Student', 'Software Engineering Intern', 'Operations Analyst Student', 'Internal Tools Developer'];
  const response = { jobs: titles.map((title) => ({ title, absolute_url: title, location: { name: 'Haifa' } })) };
  assert.deepEqual(normalizeJobs([{ company: 'A', ats: 'greenhouse', response }]).map((j) => [j.title, j.isStudent]),
    [['Algorithm Developer Student', true], ['Software Engineering Intern', true], ['Internal Tools Developer', false]]);
});

test('dedups against existing URLs and within the run', () => {
  const board = { company: 'A', ats: 'greenhouse', response: gh };
  assert.equal(normalizeJobs([board, board], ['u1']).length, 0);
  assert.equal(normalizeJobs([board, board]).length, 1);
});
