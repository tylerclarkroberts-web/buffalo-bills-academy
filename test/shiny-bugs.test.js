// Shiny bugs (1 in 64): deterministic seed rolls, curated + procedural high-contrast palettes across all stages,
// pixel-star sparkles in drawBug, Barn egg/adoption/evolution/view persistence, and strict combat invariance.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn } from '../server/barn.js';
import { SHINY_ODDS, SHINY_PALS, isShinySeed, shinyPal } from '../server/engine/shiny.js';
import { ROSTER, BY_ID } from '../server/engine/creatures.js';
import { STAGE_ONE_PAL } from '../client/src/barn/stageOneArt.js';
import { STAGE_TWO_PAL } from '../client/src/barn/stageTwoArt.js';
import { drawBug } from '../client/src/barn/sprite.js';
import { simulateBout } from '../server/engine/bout.js';

function mockCtx() {
  const fills = new Map();
  let style = '';
  return {
    fills,
    imageSmoothingEnabled: true,
    get fillStyle() { return style; },
    set fillStyle(v) { style = String(v); },
    fillRect(x, y, w, h) { fills.set(style, (fills.get(style) || 0) + 1); },
    drawImage() {},
    beginPath() {},
    ellipse() {},
    fill() {},
    save() {},
    restore() {},
    translate() {},
    scale() {},
    rotate() {},
  };
}

test('isShinySeed matches SHINY_ODDS = 64 deterministically', () => {
  assert.equal(SHINY_ODDS, 64);
  assert.equal(isShinySeed(''), false);
  assert.equal(isShinySeed(null), false);
  assert.equal(isShinySeed('wild:2026-12-01:lamprima:0'), isShinySeed('wild:2026-12-01:lamprima:0'));
  let hits = 0;
  const N = 12800;
  for (let i = 0; i < N; i++) if (isShinySeed(`probe:${i}`)) hits++;
  // Expected = 200 at 1/64
  assert.ok(hits > 140 && hits < 260, `shiny rate across ${N} seeds was ${hits}/${N}`);
});

test('shinyPal shifts palettes across species and leaves steeze alone', () => {
  for (const b of ROSTER) {
    if (b.id === 'steeze') {
      assert.deepEqual(shinyPal(['#111111', '#222222', '#333333', '#444444', '#555555'], 'steeze'), ['#111111', '#222222', '#333333', '#444444', '#555555']);
      continue;
    }
    const pal1 = STAGE_ONE_PAL[b.id];
    const pal2 = STAGE_TWO_PAL[b.id];
    const s1 = shinyPal(pal1, b.id);
    const s2 = shinyPal(pal2, b.id);
    assert.equal(s1.length, 5);
    assert.equal(s2.length, 5);
    for (const c of [...s1, ...s2]) assert.match(c, /^#[0-9a-f]{6}$/i);
    assert.notDeepEqual(s1, pal1, `${b.id} Stage I shiny differs from normal palette`);
    assert.notDeepEqual(s2, pal2, `${b.id} Stage II shiny differs from normal palette`);
  }
  assert.ok(Object.keys(SHINY_PALS).length >= 20);
});

test('drawBug adds pixel star sparkles only when style.shiny is set', (t) => {
  const old = globalThis.OffscreenCanvas;
  globalThis.OffscreenCanvas = class {
    constructor(w, h) { this.width = w; this.height = h; }
    getContext() { return { set fillStyle(_) {}, fillRect() {}, drawImage() {} }; }
  };
  t.after(() => { if (old === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = old; });
  const bug = BY_ID.pheropsophus;
  const plain = mockCtx();
  const shiny = mockCtx();
  drawBug(plain, bug, { w: 128, h: 128, still: true, level: 10 });
  drawBug(shiny, bug, { w: 128, h: 128, still: true, level: 10, style: { shiny: true } });
  const shinySparkPx = (shiny.fills.get('#ffffff') || 0) + (shiny.fills.get('#fff6a0') || 0) + (shiny.fills.get('#7af6ff') || 0);
  const plainSparkPx = (plain.fills.get('#ffffff') || 0) + (plain.fills.get('#fff6a0') || 0) + (plain.fills.get('#7af6ff') || 0);
  assert.ok(shinySparkPx > plainSparkPx + 4, `shiny drew sparkle pixels (${shinySparkPx} vs ${plainSparkPx})`);
});

test('Barn persists shiny from egg hatch through evolution and exposes style.shiny cleanly without extra keys on non-shiny pens', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-shiny-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let nowMs = Date.parse('2026-12-01T12:00:00Z');
  const store = new Store(dir);
  const accounts = new Accounts({ store, now: () => nowMs });
  store.players.alice = { id: 'alice', name: 'ALICE', kind: 'password', login: { username: 'alice' }, createdAt: nowMs - 86400e3 };
  accounts.ensure(store.players.alice);
  store.players.bob = { id: 'bob', name: 'BOB', kind: 'password', login: { username: 'bob' }, createdAt: nowMs - 86400e3 };
  accounts.ensure(store.players.bob);
  store.savePlayers();

  // Barn with shinyInt forcing shiny on Alice, and non-shiny on Bob
  let forceShiny = true;
  const barn = new Barn({
    store,
    accounts,
    now: () => nowMs,
    incubateMs: 1000,
    eggInt: () => 0,
    evoInt: () => 1, // never botched
    shinyInt: () => (forceShiny ? 0 : 1),
  });

  barn.layEgg('alice');
  forceShiny = false;
  barn.layEgg('bob');
  nowMs += 2000;

  const aliceView = barn.view('alice');
  const bobView = barn.view('bob');
  const alicePen = barn.doc.pens.alice;
  const bobPen = barn.doc.pens.bob;

  assert.equal(alicePen.shiny, true);
  assert.equal('shiny' in bobPen, false, 'non-shiny pen does not add shiny key');
  assert.equal(aliceView.pen.shiny, true);
  assert.equal(aliceView.pen.style.shiny, true);
  assert.equal(bobView.pen.style.shiny, undefined);

  // Adopting a shiny wild bug sets shiny: true; non-shiny adoption does not
  const adopted = barn.adopt('bob', { wildId: 'w1', battleId: 'b1', species: 'dytiscus', level: 4, shiny: true });
  assert.equal(adopted.shiny, true);
  assert.equal(barn.looksOf('bob', adopted).shiny, true);

  // Stage I -> Stage II evolution preserves shiny
  alicePen.xp = 40 * (10 - 1) ** 2;
  barn.fallSick('alice');
  barn.evolve('alice', alicePen);
  const evolvedAlice = barn.doc.pens.alice;
  assert.equal(evolvedAlice.evo, 1);
  assert.equal(evolvedAlice.shiny, true, 'Stage II evolution preserves shiny');
  assert.equal(barn.looksOf('alice', evolvedAlice).shiny, true);
  assert.equal(barn.fighter('alice', evolvedAlice).style.shiny, true);

  // Ring roster surfaces shiny without polluting non-shiny roster entries
  const ring = barn.ring('bob');
  const aliceEntry = ring.roster.find((r) => r.ownerId === 'alice');
  const bobPartner = ring.roster.find((r) => r.ownerId === 'bob' && r.species !== 'dytiscus');
  assert.equal(aliceEntry.style.shiny, true);
  assert.equal(bobPartner.style?.shiny, undefined);
  assert.equal('shiny' in bobPartner, false);
});

test('shiny styling never alters bout outcome, damage, or HP', () => {
  const a = { species: 'lamprima', name: 'A', level: 6, mood: 75 };
  const b = { species: 'pheropsophus', name: 'B', level: 6, mood: 75 };
  for (const s of ['inv:1', 'inv:2', 'inv:3', 'inv:4']) {
    const r1 = simulateBout(a, b, s);
    const r2 = simulateBout({ ...a, style: { shiny: true } }, { ...b, style: { shiny: true } }, s);
    assert.deepEqual(r2, r1, `seed ${s} combat outcome unaffected by shiny`);
  }
});
