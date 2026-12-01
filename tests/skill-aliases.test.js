const test = require('node:test');
const assert = require('node:assert');
const { canonicalSkill } = require('../nodes/skill-aliases.js');

test('aliases map to canonical names, ignoring case and spaces', () => {
  assert.equal(canonicalSkill('JS'), 'JavaScript');
  assert.equal(canonicalSkill(' Postgres '), 'PostgreSQL');
  assert.equal(canonicalSkill('K8s'), 'Kubernetes');
  assert.equal(canonicalSkill('amazon   web services'), 'AWS');
  assert.equal(canonicalSkill('python'), 'Python');
});

test('similar names stay separate', () => {
  assert.equal(canonicalSkill('Java'), 'Java');
  assert.equal(canonicalSkill('React Native'), 'React Native');
});

test('unknown and empty input', () => {
  assert.equal(canonicalSkill('  Snowflake '), 'Snowflake');
  assert.equal(canonicalSkill(undefined), '');
});
