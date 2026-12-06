const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { mapRepos } = require('../nodes/github-rule-mapping.js');

const web = {
  name: 'web',
  url: 'u/web',
  languages: { TypeScript: 900, CSS: 80, Dockerfile: 200 },
  files: ['Dockerfile', '.github/workflows/ci.yml'],
  packageJson: JSON.stringify({ dependencies: { next: '15', zustand: '5' }, devDependencies: { typescript: '5', tailwindcss: '3' } }),
};
const game = { name: 'game', url: 'u/game', languages: { Java: 100 }, files: ['build.gradle'], buildGradle: "plugins { id 'java' }" };
const data = { name: 'data', url: 'u/data', languages: { 'Jupyter Notebook': 100 }, files: [], requirementsTxt: 'pandas>=2\n# comment\nNumPy==1.26\n' };
const bare = { name: 'bare', url: 'u/bare', languages: { 'C++': 100 }, files: [], packageJson: { error: '404' } };

const byName = (repos) => Object.fromEntries(mapRepos(repos).skills.map((s) => [s.skill, s.evidenceUrl]));

test('rules map manifests, files and language share to skills', () => {
  assert.deepEqual(Object.keys(byName([web])).sort(),
    ['CI/CD', 'Docker', 'Git', 'GitHub Actions', 'Next.js', 'React', 'Tailwind CSS', 'TypeScript', 'Zustand']);
  assert.deepEqual(byName([game]), { Git: 'u/game', Gradle: 'u/game', Java: 'u/game' });
  assert.deepEqual(Object.keys(byName([data])).sort(), ['Git', 'NumPy', 'Python', 'pandas']);
});

test('first repo gives the link; repos without a manifest need the README', () => {
  assert.equal(byName([game, { ...game, url: 'u/other' }]).Java, 'u/game');
  assert.deepEqual(mapRepos([web, game, bare]).needsReadme, [{ name: 'bare', url: 'u/bare' }]);
  assert.deepEqual(byName([bare]), { Git: 'u/bare', 'C++': 'u/bare' });
});

test('works when pasted into an n8n Code node (no require)', () => {
  const code = ['skill-aliases.js', 'github-rule-mapping.js']
    .map((file) => fs.readFileSync(path.join(__dirname, '../nodes', file), 'utf8'))
    .join('\n');
  const $input = { all: () => [{ json: game }] };
  assert.equal(new Function('$input', code)($input)[0].json.skills.length, 3);
});
