// The browser imports rule modules straight from server/engine (the equity bar, the bug fights). None of what it
// reaches may import a node: built-in: a build quietly stubs it out, but the dev server then serves a blank page.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rel = (file) => path.relative(root, file).replaceAll('\\', '/');
const SOURCE = /\.(jsx?|mjs)$/;
const IMPORT = /(?:^|[\s;])(?:import|export)\s[^'";]*?from\s*['"]([^'"]+)['"]|(?:^|[\s;])import\s*['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]/g;

test('nothing the browser imports reaches a node: module', () => {
  const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
  const queue = walk(path.join(root, 'client', 'src')).filter((file) => SOURCE.test(file)).map((file) => [file, null]);
  const seen = new Set(), bad = [];
  while (queue.length) {
    const [file, from] = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    for (const m of fs.readFileSync(file, 'utf8').matchAll(IMPORT)) {
      const spec = m[1] || m[2] || m[3];
      if (spec.startsWith('node:')) bad.push(`${rel(file)} imports ${spec}${from ? `, and ${rel(from)} imports it` : ''}`);
      else if (spec.startsWith('.')) { const next = path.resolve(path.dirname(file), spec.split('?')[0]); if (SOURCE.test(next) && fs.existsSync(next)) queue.push([next, file]); }
    }
  }
  assert.ok([...seen].some((file) => rel(file) === 'server/engine/cards.js'), 'the walk follows imports out of client/ (the equity bar reads the cards module)');
  assert.deepEqual(bad, []);
});
