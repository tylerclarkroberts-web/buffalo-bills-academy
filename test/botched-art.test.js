// Botched rebuilds (client/src/barn/botchedArt.js): a bug whose `botched` is one of the six quirk words gets a 32-bit,
// uncanny look with a tell of its own and an idle loop; every other bug, and the old `botched: true` shape, is untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { ROSTER } from '../server/engine/creatures.js';
import { QUIRKS, MAN_QUIRKS } from '../server/engine/bout.js';
import { varietyFor } from '../server/engine/variety.js';
import { spriteGrid, spriteCanvas } from '../client/src/barn/sprite.js';
import { BEATS, BEAT_MS, QUIRK_ART, armOf, beatOf, poseOf, uncannyOf } from '../client/src/barn/botchedArt.js';
import { hasBotchedBase } from '../client/src/barn/botchedParts.js';

const bugs = ROSTER.filter((b) => b.id !== 'steeze');
const evoOf = (q) => (MAN_QUIRKS.includes(q) ? 2 : 1); // a man is a Stage III rebuild
const differ = (a, b) => { let n = 0; for (let y = 0; y < a.length; y++) for (let x = 0; x < a[y].length; x++) if (a[y][x] !== b[y][x]) n++; return n; };
const pick = (...ids) => ids.map((id) => ROSTER.find((b) => b.id === id));

test('the art knows every quirk the server can roll, and only those', () => {
  assert.deepEqual([...QUIRK_ART].sort(), [...QUIRKS, ...MAN_QUIRKS].sort());
  for (const q of QUIRK_ART) assert.equal(uncannyOf(q), q);
  for (const bad of [true, false, null, undefined, '', 'sleepy', 'BERSERK', 1]) assert.equal(uncannyOf(bad), null);
});

test('clean bugs and the old botched shape are drawn exactly as before', () => {
  const h = crypto.createHash('sha256');
  for (const b of ROSTER) for (const fine of [1, 2]) {
    for (const lvl of [1, 10]) h.update(JSON.stringify(spriteGrid(b, lvl, fine, 0)));
    for (const evo of [1, 2]) { const v = varietyFor(5, b.id); h.update(JSON.stringify(spriteGrid(b, undefined, fine, evo))); h.update(JSON.stringify(spriteGrid(b, undefined, fine, evo, false, v))); h.update(JSON.stringify(spriteGrid(b, undefined, fine, evo, true, v))); }
  }
  // Stage I is the original pre-retro art; Stage II, the old botched shape, and Stage III match main before #314. If any of that is ever changed on purpose, this is the line to update
  assert.equal(h.digest('hex'), '48c73d8d58b54e450adeb1628c326a985c023f7751e96cdbf7b8e942b88c0201');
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

test('a quirk changes the art: far from the old botched shape, and each quirk from the other five', () => {
  for (const b of pick('brevisana', 'empusa', 'meganeura', 'dytiscus', 'gromphadorhina')) {
    // a species with a base of its own wears every quirk on one body, so its quirks differ by their parts (botched-parts.test.js)
    const apart = hasBotchedBase(b.id) ? 4 * 40 : 500;
    for (const evo of [1, 2]) {
      const old = spriteGrid(b, undefined, 2, evo, true);
      const qs = QUIRK_ART.filter((q) => evoOf(q) === evo || true), grids = qs.map((q) => spriteGrid(b, undefined, 2, evo, q));
      grids.forEach((g, i) => assert.ok(differ(g, old) > 1200, `${b.id} ${qs[i]} (evo ${evo}) vs the old art: ${differ(g, old)}`));
      for (let i = 0; i < grids.length; i++) for (let j = i + 1; j < grids.length; j++) assert.ok(differ(grids[i], grids[j]) > apart, `${b.id} evo ${evo}: ${qs[i]} vs ${qs[j]} look alike`);
    }
  }
});

test('the same quirk on the same bug is drawn the same way twice', () => {
  const [b] = pick('brevisana');
  for (const q of QUIRK_ART) assert.deepEqual(spriteGrid(b, undefined, 2, evoOf(q), q, null, 4), spriteGrid(b, undefined, 2, evoOf(q), q, null, 4));
});

test('each quirk has an idle loop: the rest pose is beat 0, and the later beats move', () => {
  const [b] = pick('brevisana');
  for (const q of QUIRK_ART) {
    const at = (beat) => spriteGrid(b, undefined, 2, evoOf(q), q, null, beat << 1);
    const frames = Array.from({ length: BEATS }, (_, i) => JSON.stringify(at(i)));
    assert.ok(new Set(frames).size >= 3, `${q} idles through ${new Set(frames).size} poses`);
    assert.equal(frames[0], JSON.stringify(spriteGrid(b, undefined, 2, evoOf(q), q)), `${q}: a still picture shows the rest pose`);
    assert.equal(frames[0], JSON.stringify(at(BEATS)), `${q}: the loop wraps`);
    assert.ok(BEAT_MS[q] > 0 && beatOf(q, 0) === 0 && beatOf(q, BEAT_MS[q] * 3.5) === 3 && beatOf(q, BEAT_MS[q] * BEATS) === 0);
  }
  assert.equal(beatOf(false, 5000), 0); assert.equal(beatOf(true, 5000), 0); assert.equal(beatOf(null, 5000), 0);
});

test('only a haywire bug has an arm of its own: it swings; the others hold still or barely shift', () => {
  const swing = (q) => { const a = Array.from({ length: BEATS }, (_, i) => armOf(q, i)); return Math.max(...a) - Math.min(...a); };
  assert.ok(swing('haywire') > 1);
  for (const q of ['lazy', 'berserk']) assert.ok(swing(q) < 0.2, q);
  for (const q of MAN_QUIRKS) assert.equal(swing(q), 0, q);
  assert.equal(armOf(true, 3), 0); assert.equal(poseOf('nope', 2).arm, 0);
});

test('the canvas a stall, ring, bout or mine uses wears the quirk, its beat and nothing else', () => {
  const old = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; this.px = []; } getContext() { const px = this.px; let fill = null; return { set fillStyle(v) { fill = v; }, fillRect: (x, y, w, h) => px.push([fill, x, y, w, h]), pixels: px }; } };
  try {
    const [b] = pick('brevisana');
    const px = (style, fine = 2, frame = 0) => JSON.stringify(spriteCanvas(b, style, 20, fine, frame).getContext().pixels);
    const clean = px({ evo: 1 });
    const quirky = QUIRKS.map((q) => px({ evo: 1, botched: q }));
    assert.equal(new Set([clean, ...quirky]).size, 4, 'a clean bug and each of the three Stage II quirks all differ');
    assert.notEqual(px({ evo: 1, botched: 'berserk' }, 2, 0), px({ evo: 1, botched: 'berserk' }, 2, 2 * 3), 'the beat is part of the cache key');
    assert.equal(px({ evo: 1 }, 2, 0), px({ evo: 1 }, 2, 6), 'a clean bug ignores the beat');
    assert.equal(px({ evo: 1, botched: true }, 2, 0), px({ evo: 1, botched: true }, 2, 6));
    assert.notEqual(px({ evo: 2, botched: 'polite' }), px({ evo: 2, botched: 'squeamish' }));
    assert.notEqual(px({ evo: 2 }), px({ evo: 2, botched: 'salaried' }));
    assert.equal(px({ evo: 2 }, 1, 0), px({ evo: 2 }, 1, 8), 'clean Stage III never idles');
    // a hat bought for it goes on over the new face
    assert.notEqual(px({ evo: 1, botched: 'lazy' }, 1), px({ evo: 1, botched: 'lazy', bughat: { shape: 'tophat' } }, 1));
  } finally { if (old === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = old; }
});

test('the photo bug is never drawn with a quirk', () => {
  const s = ROSTER.find((b) => b.id === 'steeze');
  for (const q of QUIRK_ART) assert.deepEqual(spriteGrid(s, undefined, 2, 1, q), spriteGrid(s, undefined, 2, 1, true), q);
});

test('it reads as a GBA sprite: a small palette, no dither noise, no pure black', () => {
  for (const b of pick('brevisana', 'empusa', 'meganeura', 'dytiscus', 'arachnocampa')) for (const q of QUIRK_ART) for (const beat of [0, 3, 5]) {
    const g = spriteGrid(b, undefined, 2, evoOf(q), q, evoOf(q) === 1 ? varietyFor(7, b.id) : null, beat << 1);
    const colours = new Set(); let n = 0, lone = 0;
    g.forEach((row, y) => row.forEach((c, x) => {
      if (!c) return; colours.add(c); n++;
      const l = g[y][x - 1], r = g[y][x + 1], u = g[y - 1]?.[x], d = g[y + 1]?.[x];
      if (l && l === r && l === u && l === d && l !== c) lone++; // a pixel its four neighbours all disagree with: what a dither is made of
    }));
    assert.ok(colours.size <= 64, `${b.id} ${q}: ${colours.size} colours`);
    assert.ok(lone / n < 0.015, `${b.id} ${q}: ${lone} lone pixels of ${n}`);
    assert.ok(!colours.has('#000000'), `${b.id} ${q}: pure black outline`);
  }
});

test('the breathe moves whole rows: two beats of one quirk differ only by a one-cell shift of the head, never a resample', () => {
  const [b] = pick('meganeura'); // a species still drawn by botchedArt.js; one with a base breathes in botched-parts.test.js
  assert.ok(!hasBotchedBase(b.id));
  const a = spriteGrid(b, undefined, 2, 2, 'polite', null, 0), c = spriteGrid(b, undefined, 2, 2, 'polite', null, 3 << 1); // beat 3 is the nod
  assert.notDeepEqual(a, c);
  assert.deepEqual(a.slice(2 * 40), c.slice(2 * 40), 'below the waist nothing moves');
});
