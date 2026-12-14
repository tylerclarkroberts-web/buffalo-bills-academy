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
import { SHINY_ODDS, isShinySeed } from '../server/engine/shiny.js';
import { simulateBout } from '../server/engine/bout.js';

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
