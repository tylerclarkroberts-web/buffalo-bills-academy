// Stage I keeps the original procedural pixel poses, with the same glossy
// eyes on Barn portraits and on each resolution of the mine billboard.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { ROSTER } from '../server/engine/creatures.js';
import { spriteGrid, youngForm } from '../client/src/barn/sprite.js';

const bugs = ROSTER.filter((b) => b.id !== 'steeze');

test('Stage I procedural sprites at Lv 1, 3 and 10 keep their poses and eye highlights', () => {
  const h = crypto.createHash('sha1');
  for (const b of bugs) {
    // Keep the old roster's golden image even as new cards are appended.
    if (b.id === 'archaea') assert.equal(h.copy().digest('hex'), '522c7e9a5683d56234a80a6345f7ed27040f8b69');
    if (b.id === 'chrysomallon') assert.equal(h.copy().digest('hex'), '3d086b0363bf2f82ee41fc587ab44c7cbbcb9256');
    for (const lv of [1, 3, 10]) for (const fine of [1, 2]) h.update(JSON.stringify(spriteGrid(b, lv, fine, 0)));
  }
  assert.equal(h.digest('hex'), 'aca979d57f9e54ee0722e08acf895c084a6ff47d');
});

test('the guide keeps a tiny highlight and lower reflection in each eye, even at the smallest texture level', () => {
  const sagra = bugs.find(b => b.id === 'sagra');
  const eye = new Set(['#000000', '#141414', '#ffffff', '#698a9e']);
  for (const fine of [1, 2, 4, 6]) {
    const grid = spriteGrid(sagra, 10, fine);
    for (const x of [28, 35]) {
      const area = grid.slice(11 * fine, 18 * fine).map(row => row.slice((x - 3) * fine, (x + 4) * fine));
      const rows = area.filter(row => row.some(color => eye.has(color)));
      assert.ok(rows.length >= 3 * fine && rows.length <= 4 * fine, 'less than one grid pixel of growth per eye');
      assert.ok(rows.slice(0, Math.ceil(rows.length / 2)).flat().includes('#ffffff'));
      assert.ok(rows.slice(Math.ceil(rows.length / 2)).flat().includes('#698a9e'));
      assert.ok(rows.flat().filter(color => color === '#141414').length > fine * fine * 4, 'the dark pupil still reads');
    }
  }
});

test('holometabolous species still switch from a larva at Lv 1 to an adult pose by Lv 3', () => {
  const holos = bugs.filter((b) => youngForm(b, 1));
  assert.ok(holos.length >= 20);
  for (const b of holos) {
    const larva = spriteGrid(b, 1, 1, 0);
    const adult = spriteGrid(b, 3, 1, 0);
    assert.notDeepEqual(larva, adult, `${b.id} switches from larva to adult at Lv 3`);
  }
});

test('Stage II, botched Stage II and Stage III stay distinct from Stage I', () => {
  for (const b of bugs.slice(0, 12)) {
    const s1 = spriteGrid(b, 10, 1, 0);
    const s2 = spriteGrid(b, undefined, 1, 1);
    const botched = spriteGrid(b, undefined, 1, 1, true);
    const s3 = spriteGrid(b, undefined, 1, 2);
    assert.notDeepEqual(s1, s2, `${b.id} Stage II differs from Stage I`);
    assert.notDeepEqual(s2, botched, `${b.id} botched Stage II differs from a clean Stage II`);
    assert.notDeepEqual(s2, s3, `${b.id} Stage III differs from Stage II`);
  }
});
