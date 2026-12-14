// Botched bugs, direction A (client/src/barn/botchedParts.js, botchedSprites.js): a species with a base sprite of its own
// is drawn as a cute monster gone wrong, its quirk's parts placed by the base's anchors; every other species keeps the
// botchedArt.js drawing, untouched, until it gets a base.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROSTER } from '../server/engine/creatures.js';
import { QUIRKS, MAN_QUIRKS } from '../server/engine/bout.js';
import { varietyFor } from '../server/engine/variety.js';
import { spriteGrid, spriteCanvas } from '../client/src/barn/sprite.js';
import { BEATS, QUIRK_ART } from '../client/src/barn/botchedArt.js';
import { BOTCHED_BASE } from '../client/src/barn/botchedSprites.js';
import { QUIRK_PAL, TELL_BEATS, baseGrid, botchedEyeSpot, botchedGrid, hasBotchedBase } from '../client/src/barn/botchedParts.js';

const BASED = Object.keys(BOTCHED_BASE);
const evoOf = (q) => (MAN_QUIRKS.includes(q) ? 2 : 1);
const differ = (a, b) => { let n = 0; for (let y = 0; y < a.length; y++) for (let x = 0; x < a[y].length; x++) if (a[y][x] !== b[y][x]) n++; return n; };
const colours = (g) => new Set(g.flat().filter(Boolean));
const ids = new Set(ROSTER.map((b) => b.id));

test('the first batch has bases: Brevisana, Empusa, and every species with a botched bug in the barn', () => {
  for (const id of ['brevisana', 'empusa']) assert.ok(hasBotchedBase(id), id);
  for (const id of BASED) assert.ok(ids.has(id), `${id} is a species`);
  assert.ok(!hasBotchedBase('steeze') && !hasBotchedBase('toString') && !hasBotchedBase('nope'));
});

test('each base is a clean GBA sprite: 64x64, at most 16 colours, no pure black, anchors on the body', () => {
  for (const id of BASED) {
    const b = BOTCHED_BASE[id], g = baseGrid(id), a = b.anchors;
    assert.equal(b.rows.length, 64); assert.ok(b.rows.every((r) => r.length === 64 && /^[.0-9a-f]+$/.test(r)), id);
    assert.ok(b.pal.length <= 16 && colours(g).size <= 16, `${id}: ${b.pal.length} colours`);
    assert.ok(!b.pal.includes('#000000'), id);
    for (const k of ['skin', 'skinDark', 'ink']) assert.ok(b.pal.includes(a[k]), `${id} ${k}`);
    const on = ([x, y]) => !!g[Math.round(y)]?.[Math.round(x)];
    for (const k of ['mouth', 'brow', 'neck', 'elbow']) assert.ok(on(a[k]), `${id}: ${k} is on the body`);
    for (const [x, y, w, h] of a.eyes) assert.ok(on([x + w / 2, y + h / 2]) && x >= 0 && y >= 0 && x + w <= 64 && y + h <= 64, `${id}: an eye`);
    for (const [x, y] of a.extra) assert.ok(on([x, y]), `${id}: an extra eye`);
    assert.ok(a.waist > 20 && a.waist < 60, id);
  }
});

test('one small shared quirk palette: every quirk paints from the base and QUIRK_PAL only', () => {
  assert.ok(Object.keys(QUIRK_PAL).length <= 16);
  for (const id of BASED) {
    const ok = new Set([...BOTCHED_BASE[id].pal, ...Object.values(QUIRK_PAL)]);
    for (const q of QUIRK_ART) for (let beat = 0; beat < BEATS; beat++) for (const c of colours(botchedGrid(id, q, beat))) assert.ok(ok.has(c), `${id} ${q} beat ${beat}: ${c}`);
  }
});

test('every quirk keeps the tell: a forearm on backwards ending in a pale human hand', () => {
  for (const id of BASED) for (const q of QUIRK_ART) for (const beat of [0, 6]) {
    const n = botchedGrid(id, q, beat).flat().filter((c) => c === QUIRK_PAL.hand).length;
    assert.ok(n >= 12, `${id} ${q}: ${n} pixels of hand`);
  }
  assert.equal(baseGrid('brevisana').flat().filter((c) => c === QUIRK_PAL.hand).length, 0, 'the clean base has no hand');
});

test('each quirk reads as itself: its own parts, different from the base and from the other five', () => {
  const has = (g, c) => g.flat().includes(c);
  for (const id of BASED) {
    const base = baseGrid(id), rest = QUIRK_ART.map((q) => botchedGrid(id, q, 0));
    rest.forEach((g, i) => assert.ok(differ(g, base) > 40, `${id} ${QUIRK_ART[i]}`));
    for (let i = 0; i < rest.length; i++) for (let j = i + 1; j < rest.length; j++) assert.ok(differ(rest[i], rest[j]) > 30, `${id}: ${QUIRK_ART[i]} vs ${QUIRK_ART[j]}`);
    const g = Object.fromEntries(QUIRK_ART.map((q, i) => [q, rest[i]]));
    assert.ok(has(g.berserk, QUIRK_PAL.red) && has(g.berserk, QUIRK_PAL.vein), `${id}: red eyes and veins`);
    assert.ok(has(g.polite, QUIRK_PAL.gold) && has(g.polite, QUIRK_PAL.bow), `${id}: glasses and a bow tie`);
    assert.ok(has(g.salaried, QUIRK_PAL.tie) && has(g.salaried, QUIRK_PAL.hair), `${id}: a tie and a comb-over`);
    assert.ok(has(g.squeamish, QUIRK_PAL.sweat), `${id}: sweat`);
    assert.ok(has(g.lazy, QUIRK_PAL.drool), `${id}: drool`);
    for (const q of MAN_QUIRKS) assert.ok(has(g[q], QUIRK_PAL.hair), `${id} ${q}: a man has hair`);
  }
});

test('the idle is a GBA one: odd beats breathe whole rows above the waist, the tell beats swap in a frame, it loops', () => {
  for (const id of BASED) for (const q of QUIRK_ART) {
    const w = BOTCHED_BASE[id].anchors.waist, at = (b) => botchedGrid(id, q, b);
    assert.deepEqual(at(1).slice(w + 1), at(0).slice(w + 1), `${id} ${q}: the feet stay put`);
    if (q !== 'lazy' && q !== 'haywire' && q !== 'squeamish') assert.deepEqual(at(1).slice(1, w + 1), at(0).slice(0, w), `${id} ${q}: the body settles one pixel`);
    assert.ok(differ(at(TELL_BEATS[0]), at(0)) > 4, `${id} ${q}: a tell frame`);
    assert.deepEqual(at(BEATS), at(0)); assert.deepEqual(at(-1), at(BEATS - 1));
  }
});

test('the sprite every screen draws is the base with its parts, scaled up crisp, for both stages', () => {
  for (const id of BASED) {
    const b = ROSTER.find((r) => r.id === id);
    for (const q of QUIRK_ART) for (const [fine, beat] of [[1, 0], [2, 6], [3, 1]]) {
      const g = spriteGrid(b, undefined, fine, evoOf(q), q, evoOf(q) === 1 ? varietyFor(7, id) : null, beat << 1), s = botchedGrid(id, q, beat);
      assert.equal(g.length, 64 * fine);
      for (let y = 0; y < 64 * fine; y++) for (let x = 0; x < 64 * fine; x++) if (g[y][x] !== s[Math.floor(y / fine)][Math.floor(x / fine)]) assert.fail(`${id} ${q} x${fine} at ${x},${y}`);
    }
    // a Stage III quirk on a Stage II bug (and the other way round) is still drawn: the quirk word picks the parts
    assert.deepEqual(spriteGrid(b, undefined, 1, 1, 'polite'), botchedGrid(id, 'polite', 0));
    // the old `botched: true` shape and a clean bug never use the base
    assert.notDeepEqual(spriteGrid(b, undefined, 1, 1, true), botchedGrid(id, 'lazy', 0));
  }
});

test('steeze is never quirked, and never given a base', () => {
  const s = ROSTER.find((b) => b.id === 'steeze');
  assert.ok(!hasBotchedBase('steeze'));
  for (const q of QUIRK_ART) assert.deepEqual(spriteGrid(s, undefined, 1, evoOf(q), q), spriteGrid(s, undefined, 1, evoOf(q), true), q);
});

test('a worn accessory finds the base\'s eyes, and the canvas cache keeps quirks and beats apart', () => {
  for (const id of BASED) { const e = botchedEyeSpot(id), [[x0, y0, , h0], [x1, , w1]] = BOTCHED_BASE[id].anchors.eyes; assert.ok(e.x > x0 && e.x < x1 + w1 && e.right > x1 && e.right < x1 + w1 && e.y > y0 && e.y < y0 + h0, id); }
  const old = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = class { constructor(w, h) { this.width = w; this.height = h; this.px = []; } getContext() { const px = this.px; let fill = null; return { set fillStyle(v) { fill = v; }, fillRect: (x, y, w, h) => px.push([fill, x, y, w, h]), pixels: px }; } };
  try {
    const b = ROSTER.find((r) => r.id === 'empusa');
    const px = (style, fine = 2, frame = 0) => JSON.stringify(spriteCanvas(b, style, 20, fine, frame).getContext().pixels);
    assert.equal(new Set([px({ evo: 1 }), ...QUIRKS.map((q) => px({ evo: 1, botched: q }))]).size, 4);
    assert.notEqual(px({ evo: 1, botched: 'lazy' }, 2, 0), px({ evo: 1, botched: 'lazy' }, 2, 6 << 1));
    assert.notEqual(px({ evo: 2, botched: 'polite' }, 1), px({ evo: 2, botched: 'polite', bugacc: { shape: 'monocle' } }, 1));
  } finally { if (old === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = old; }
});
