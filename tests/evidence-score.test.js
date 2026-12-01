const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { scoreEvidence, mentions } = require('../nodes/evidence-score.js');

const input = {
  skills: [
    { name: 'Java', count: 4 },
    { name: 'Python', count: 3 },
    { name: 'Docker', count: 2 },
    { name: 'AWS', count: 1 },
  ],
  proven: [{ skill: 'Java', evidenceUrl: 'u/game' }],
  cvText: 'Programming Languages: Java, C++, Python.',
  completed: ['docker'],
  previousRun: { skillCounts: '{"Java":2,"Python":3,"Docker":5}', matchScore: 60 },
};

test('levels, weighted score and trends', () => {
  const out = scoreEvidence(input);
  assert.deepEqual(out.skills.map((s) => [s.level, s.trend]),
    [['proven', '↑'], ['claimed', '='], ['claimed', '↓'], ['missing', 'new']]);
  assert.equal(out.matchScore, 65); // (4*1 + 3*0.5 + 2*0.5) / 10
  assert.equal(out.scoreDelta, 5);
  assert.equal(out.skills[0].evidenceUrl, 'u/game');
});

test('first run has no trends, and an empty run has no score', () => {
  const first = scoreEvidence({ ...input, previousRun: undefined });
  assert.equal(first.skills[0].trend, null);
  assert.equal(first.scoreDelta, null);
  assert.equal(scoreEvidence({}).matchScore, null);
});

test('CV matching respects word boundaries and aliases', () => {
  assert.ok(mentions('Java, C++ and Next.js.', 'C++'));
  assert.ok(mentions('Built with Postgres', 'PostgreSQL'));
  assert.ok(!mentions('JavaScript and PostgreSQL', 'Java'));
  assert.ok(!mentions('JavaScript and PostgreSQL', 'SQL'));
  assert.ok(!mentions('Next.js app', 'JavaScript'));
  assert.ok(!mentions('go to the rest of the node', 'Go'));
  assert.ok(!mentions('go to the rest of the node', 'REST APIs'));
});

test('works when pasted into an n8n Code node (no require)', () => {
  const code = ['skill-aliases.js', 'evidence-score.js']
    .map((file) => fs.readFileSync(path.join(__dirname, '../nodes', file), 'utf8'))
    .join('\n');
  const $input = { all: () => [{ json: input }] };
  assert.equal(new Function('$input', code)($input)[0].json.matchScore, 65);
});
