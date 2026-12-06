const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const dir = path.join(__dirname, '../workflows');
const files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));

test('there are four workflows', () => assert.equal(files.length, 4));

for (const file of files) {
  test(`${file}: valid connections, compilable code, no secrets`, () => {
    const raw = fs.readFileSync(path.join(dir, file), 'utf8');
    const wf = JSON.parse(raw);
    const names = new Set(wf.nodes.map((n) => n.name));
    assert.equal(names.size, wf.nodes.length, 'duplicate node names');
    for (const [from, { main }] of Object.entries(wf.connections)) {
      assert.ok(names.has(from), `unknown source ${from}`);
      for (const target of main.flat()) assert.ok(names.has(target.node), `unknown target ${target.node}`);
    }
    for (const n of wf.nodes.filter((x) => x.type === 'n8n-nodes-base.code')) {
      assert.doesNotThrow(() => new Function('$input', '$', n.parameters.jsCode), `${n.name} does not compile`);
    }
    assert.doesNotMatch(raw, /AIza|ghp_|github_pat_|secret_|\d{8,}:[A-Za-z0-9_-]{30,}/, 'looks like a secret');
  });
}
