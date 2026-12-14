// Botched bugs, direction A (client/src/barn/botchedParts.js, botchedSprites.js): a species with a base sprite of its own
// is drawn as a cute monster gone wrong, its quirk's parts placed by the base's anchors; every other species keeps the
// botchedArt.js drawing, untouched, until it gets a base.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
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

// What each species without a base looked like botched on PR #322 (8ae036c): sha256 of its six quirks on two grids and beats.
const FALLBACK = {
  ceroplophana: '7f10b0235acb51f3',
  bocydium: '08e8dc7d5e2b93a8',
  phrictus: '9ca041c717aeed33',
  pyrops: '10fa521d1956eb26',
  graphocephala: '1059b2c2e5be4a45',
  umbonia: 'b614fe6f2c354286',
  trachelophorus: '277bf90b22f2f274',
  eupholus: '7afdace09d1594dc',
  pachyrhynchus: '2ae2d202ad1e1350',
  platymeris: '7a32864a67912be3',
  acanthaspis: 'f53462560bef0d5d',
  helicopsyche: '4d173a6a2fbdde7e',
  chrysochroa: '4818a633a8f68bbf',
  lamprima: 'dd8414eca2880653',
  onymacris: 'edc20750a7fea394',
  brachinus: '5065dcb04e12cfa1',
  phrixothrix: '49690a98bf5d829c',
  macrodontia: 'f85bd3db763372f5',
  sagra: 'ce6fc7c0084b2fa7',
  manticora: 'af637b4ea41a9bf0',
  heteropteryx: 'cca8b8fe46d15fb5',
  mantispa: '805955d035ace57d',
  nemoptera: 'c4e79684b8376024',
  pseudocreobotra: 'b6798067369a81ad',
  deroplatys: '0731bf5f97ac951f',
  empusa: '8aa9d440daacc28c',
  polyphylla: '67ac4981f12640ec',
  phanaeus: '681c55dda1b099ea',
  lethocerus: '98230a10cf170b4b',
  sphaerocoris: 'ad9d27984cd67cec',
  pheropsophus: '249759c68decb591',
  melanophila: 'ace997417f8a176f',
  solenopsis: '5f3d6202b0a896b1',
  pyrrhocoris: '815c59c4753e316e',
  brevisana: '9f1da5e69cc6f798',
  micronecta: 'a132f99f21baf92b',
  bertholdia: '84d7bd832fab7621',
  gromphadorhina: 'c3693c507069a0d8',
  gryllotalpa: '39ca007c2cfe7e33',
  dytiscus: 'b3372e42bbee566e',
  notonecta: '120e4c3a672c6cde',
  gyrinus: 'f5d120c98169421e',
  halobates: '5e064afb3985cc70',
  phloeodes: '854602515f6d7bab',
  photuris: 'f23d19be08bd4259',
  arachnocampa: '7e125059e9e77b09',
  myrmeleon: '5c35a447e27814d3',
  odontomachus: '5277456e98b5934f',
  dasymutilla: '08695554d553aed4',
  peruphasma: '909ec4db86843a2c',
  ampulex: 'aff1a4e710bea6a7',
  colobopsis: '431b1301b56cdd62',
  dryococelus: '523d4584ed817e29',
  megachile: '8b4319eb270fec5c',
  meganeura: 'dffa1186840e182c',
  menacanthus: 'e8a9cf7f93447f6f',
  arthropleura: 'a16884b1df5720a0',
  isotelus: '0686935f80c75c12',
  titanomyrma: '7ca28cecf31fcde7',
  pseudopulex: '3edfd5b315b623ff',
  jaekelopterus: '66e08cd14d962aac',
  pulmonoscorpius: '3502143c7b78a8ba',
  hallucigenia: 'd4767200de1732c8',
  chimerarachne: 'e731da7a298fcb91',
  anomalocaris: '62a127cdb0103957',
  hallucinochrysa: 'a174fc23215b8ed1',
  darwinylus: 'b1b3f8ace3a22a5e',
  ceratomyrmex: '0110c4798763b825',
  kalligramma: 'd84fdfb22d39ce94',
  opabinia: 'a9d1d36551a79895',
  callichimaera: '115a2f604afc1728',
  secondhand: '0eb6e23d128cbfbd',
  uniontick: 'fdc6e8f3b51b968e',
  euphoberia: 'ae84c97232239210',
  mazothairos: '1d809bdda8a8d4e7',
  eophyllium: 'acbf96a0e56975ad',
  archaboilus: '83d590f430edb825',
  cascoplecia: '2578fe75530413a3',
  aethiocarenus: '14436e9e90d00b0a',
  mesophyletis: '5aca5e8cdf78e424',
  jeholopsyche: '7d138822c662e707',
  marrella: 'a1ad41a099d9a761',
  wiwaxia: 'f0b518fad68ae021',
  aegirocassis: 'e75109a04a3a499a',
  tokummia: 'e0b13f7f60861ceb',
  mongolarachne: '203dd7c69ef6eb5b',
  gigatitan: 'e21041fbf5bb5abd',
  mazoscolopendra: '5da4a9dc6c4fcc40',
  rhyniella: '0d70fec2357bde05',
};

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

test('species without a base yet are drawn exactly as on PR #322', () => {
  assert.deepEqual(Object.keys(FALLBACK).sort(), ROSTER.filter((b) => b.id !== 'steeze').map((b) => b.id).sort());
  for (const b of ROSTER) {
    if (b.id === 'steeze' || hasBotchedBase(b.id)) continue;
    const h = crypto.createHash('sha256');
    for (const q of ['lazy', 'berserk', 'haywire', 'polite', 'salaried', 'squeamish']) { const evo = evoOf(q); for (const [fine, beat] of [[1, 0], [2, 3]]) h.update(JSON.stringify(spriteGrid(b, undefined, fine, evo, q, evo === 1 ? varietyFor(7, b.id) : null, beat << 1))); }
    assert.equal(h.digest('hex').slice(0, 16), FALLBACK[b.id], b.id);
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
