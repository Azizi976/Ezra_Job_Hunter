const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { normalizeAndCount } = require('../nodes/normalize-and-count.js');

const skill = (name, required = false, category = 'tool') => ({ name, required, category });

const jobs = [
  { title: 'A', skills: [skill('JS'), skill('JavaScript', true), skill('Snowflake'), skill('Teamwork', true, 'soft')] },
  { title: 'B', skills: [skill('javascript'), skill('snowflake', true)] },
];

test('counts each skill once per job and merges aliases and casing', () => {
  const out = normalizeAndCount(jobs);
  assert.equal(out.totalJobs, 2);
  assert.deepEqual(out.skills, [
    { name: 'JavaScript', category: 'tool', count: 2, requiredCount: 1 },
    { name: 'Snowflake', category: 'tool', count: 2, requiredCount: 1 },
  ]);
  assert.deepEqual(out.jobs[1], { title: 'B', skills: ['JavaScript', 'Snowflake'] });
});

test('a failed extraction is not counted', () => {
  assert.equal(normalizeAndCount([{ title: 'broken' }, { title: 'empty', skills: [] }]).totalJobs, 1);
});

test('works when pasted into an n8n Code node (no require)', () => {
  const code = ['skill-aliases.js', 'normalize-and-count.js']
    .map((file) => fs.readFileSync(path.join(__dirname, '../nodes', file), 'utf8'))
    .join('\n');
  const $input = { all: () => jobs.map((json) => ({ json })) };
  const result = new Function('$input', code)($input);
  assert.equal(result.length, 1);
  assert.equal(result[0].json.skills[0].name, 'JavaScript');
});
