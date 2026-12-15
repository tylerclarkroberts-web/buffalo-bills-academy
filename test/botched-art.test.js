// Botched rebuilds (client/src/barn/botchedArt.js): a bug whose `botched` is one of the six quirk words gets a 32-bit,
// uncanny look with a tell of its own and an idle loop; every other bug, and the old `botched: true` shape, is untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { ROSTER } from '../server/engine/creatures.js';
import { QUIRKS, MAN_QUIRKS } from '../server/engine/bout.js';
import { varietyFor } from '../server/engine/variety.js';
import { spriteGrid } from '../client/src/barn/sprite.js';
import { QUIRK_ART, uncannyOf } from '../client/src/barn/botchedArt.js';

const bugs = ROSTER.filter((b) => b.id !== 'steeze');
const evoOf = (q) => (MAN_QUIRKS.includes(q) ? 2 : 1); // a man is a Stage III rebuild

test('the art knows every quirk the server can roll, and only those', () => {
  assert.deepEqual([...QUIRK_ART].sort(), [...QUIRKS, ...MAN_QUIRKS].sort());
  for (const q of QUIRK_ART) assert.equal(uncannyOf(q), q);
  for (const bad of [true, false, null, undefined, '', 'sleepy', 'BERSERK', 1]) assert.equal(uncannyOf(bad), null);
});

test('clean bugs and the old botched shape are drawn exactly as before', () => {
  const h = crypto.createHash('sha256');
  for (const b of ROSTER) for (const fine of [1, 2]) {
    // Verify the complete pre-Undergrowth roster before hashing the seven additions.
    if (b.id === 'archaea' && fine === 1)
      assert.equal(h.copy().digest('hex'), '8d98fce4bf87dc4d1281256e30acb85ae9cfa253bccee22079c9e988f6d0b3f0');
    for (const lvl of [1, 10]) h.update(JSON.stringify(spriteGrid(b, lvl, fine, 0)));
    for (const evo of [1, 2]) { const v = varietyFor(5, b.id); h.update(JSON.stringify(spriteGrid(b, undefined, fine, evo))); h.update(JSON.stringify(spriteGrid(b, undefined, fine, evo, false, v))); h.update(JSON.stringify(spriteGrid(b, undefined, fine, evo, true, v))); }
  }
  // Stage I is the original pre-retro art; Stage II, the old botched shape, and Stage III match main before #314. If any of that is ever changed on purpose, this is the line to update
  assert.equal(h.digest('hex'), 'adfb411dd4a4ff29059816ff57102033cfe2ba55b529b1ad2d9573fa018781af');
});

test('every species draws every quirk on every grid, on every beat, inside the frame', () => {
  for (const b of bugs) for (const q of QUIRK_ART) for (const [fine, beat] of [[1, 0], [1, 3], [1, 6], [2, 5]]) {
    const g = spriteGrid(b, undefined, fine, evoOf(q), q, evoOf(q) === 1 ? varietyFor(7, b.id) : null, beat << 1);
    assert.equal(g.length, 64 * fine);
    assert.ok(g.every((row) => row.length === 64 * fine && row.every((px) => px === null || /^#[0-9a-f]{6}$/.test(px))), `${b.id} ${q} x${fine}`);
    const count = (grid) => { let n = 0, edge = 0; grid.forEach((row, y) => row.forEach((px, x) => { if (px) { n++; if (y === 0 || x === 0 || x === grid.length - 1) edge++; } })); return { n, edge }; };
    const now = count(g), was = count(spriteGrid(b, undefined, fine, evoOf(q), true, evoOf(q) === 1 ? varietyFor(7, b.id) : null));
    assert.ok(now.n > 600 * fine * fine, `${b.id} ${q}: ${now.n} pixels`);
    assert.ok(now.edge <= was.edge + 14 * fine, `${b.id} ${q}: ${now.edge} pixels on the border, it was ${was.edge}`); // the wobble and the big head do not push it out of the frame
  }
});

test('the photo bug is never drawn with a quirk', () => {
  const s = ROSTER.find((b) => b.id === 'steeze');
  for (const q of QUIRK_ART) assert.deepEqual(spriteGrid(s, undefined, 2, 1, q), spriteGrid(s, undefined, 2, 1, true), q);
});
