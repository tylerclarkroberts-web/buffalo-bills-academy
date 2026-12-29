import test from 'node:test';
import assert from 'node:assert/strict';
import { World, newWorld } from '../server/valley/world.js';
import { rollGeyser } from '../server/valley/acid.js';
import {
  firstAcidValue,
  firstAcidSeconds,
  shipmentValue,
  medic,
  CRAWL_SPEED,
  ACID_HAUL_SPEED_MULT,
  NURSE_REACH,
  NURSE_HEAL_SECONDS,
  SEEP_COOLDOWN_S,
} from '../server/valley/catalog.js';
import { seepGuardPack, guardChance } from '../server/valley/dinosaurField.js';
import { distance, randomStream } from '../server/valley/land.js';

function makeWorld(startNow = 1_740_390_000_000) {
  let now = startNow;
  const game = new World(
    newWorld(now),
    () => now,
    () => 'One to Barn'
  );
  const join = (id) => game.connect(id, id, { name: 'Custard', species: 'lamprima', bornAt: 1, level: 8 });
  const tick = (n = 1, miner) => {
    for (let i = 0; i < n; i++) {
      now += 50;
      game.clock();
      if (miner) game.stepMiner(miner);
      else game.step();
    }
  };
  const completeCut = (miner, site) => {
    for (let i = 0; i <= firstAcidSeconds() * 5 && !miner.acid && !miner.burned; i++) {
      game.action(miner, { act: 'mine', id: site.id });
      tick(5, miner);
    }
  };
  return { game, join, tick, completeCut, getNow: () => now, setNow: (v) => (now = v) };
}

test('seeded geyser roll triggers at ~20% over 1,000 cuts', () => {
  const rng = randomStream(20261229);
  let eruptions = 0;
  const trials = 1000;
  for (let i = 0; i < trials; i++) {
    if (rollGeyser(rng)) eruptions++;
  }
  const rate = eruptions / trials;
  assert.ok(rate >= 0.17 && rate <= 0.23, `Expected ~20% geyser rate, got ${(rate * 100).toFixed(1)}%`);
});

test('seeps are pushed far from camp and spawn multi-guard predator packs', () => {
  const { game } = makeWorld();
  const seeps = game.doc.nodes.filter((n) => n.kind === 'acid');
  assert.equal(seeps.length, 8);
  for (const n of seeps) {
    const dist = Math.hypot(n.x, n.z);
    const minExpected = n.area < 4 ? 320 : 480;
    assert.ok(dist >= minExpected, `Seep ${n.id} (area ${n.area}) at ${Math.round(dist)}m < ${minExpected}m`);
    const pack = seepGuardPack(n);
    if (pack.length > 0) {
      if (dist >= 520) assert.equal(pack.length, 3, `Guarded outer seep ${n.id} should have 3 guards`);
      else if (dist >= 320) assert.equal(pack.length, 2, `Guarded inner seep ${n.id} should have 2 guards`);
    }
  }
  assert.ok(seeps.filter((n) => seepGuardPack(n).length >= 2).length >= 6, 'most seeps have multi-guard packs');
  assert.ok(guardChance(500) >= 0.95);
  assert.equal(guardChance(700), 1);
});

test('geyser burns miner, drops cargo, enforces crawl speed, blocks mining, and persists across exit/evacuate/reload', () => {
  const { game, join, tick, completeCut, getNow } = makeWorld();
  game.geyserRng = () => 0.05; // force geyser eruption (< 0.20)
  const p = join('Kyle');
  const h = game.profile(p);
  const site = game.doc.nodes.find((n) => n.kind === 'acid');
  const origSite = { x: site.x, z: site.z };
  Object.assign(p, { x: site.x, z: site.z, safe: false });

  completeCut(p, site);

  assert.ok(p.burned, 'player is burned after geyser');
  assert.ok(h.burned, 'burned state saved to profile');
  assert.equal(p.acid, null, 'cargo lost on geyser eruption');
  assert.ok(p.hp <= 25, 'geyser inflicts burn HP loss');
  assert.ok(Math.abs(site.until - game.t - SEEP_COOLDOWN_S) < 0.5, 'seep still goes on cooldown');
  assert.ok(distance(site, origSite) >= 75, 'seep relocates after eruption');

  const snap = game.snapshot(p);
  assert.equal(snap.burned, true);
  assert.equal(snap.guide.kind, 'medic');
  assert.equal(snap.guide.label, 'Nurse Hikari');
  assert.ok(snap.geysers.length >= 1, 'active geyser burst is sent in snapshot');

  // Cannot cut or search for acid while burned
  const other = game.doc.nodes.find((n) => n.kind === 'acid' && n.id !== site.id);
  const savedPos = { x: p.x, z: p.z };
  game.action(p, { act: 'findAcid' });
  assert.equal(game.snapshot(p).findingAcid, false);
  game.action(p, { act: 'mine', id: other.id });
  assert.equal(game.snapshot(p).players[0].mining, undefined);

  // Crawl speed anti-cheat: sprint, sneak, dodge all blocked; speed <= CRAWL_SPEED
  game.action(p, { act: 'dodge' });
  assert.equal(p.dodge, 0, 'cannot dodge while burned');
  for (let i = 0; i < 20; i++) {
    game.action(p, { act: 'move', x: 100, z: 0, yaw: 0, run: true, sneak: true });
    tick(1, p);
    assert.equal(p.running, false, 'cannot sprint while burned');
    assert.equal(p.sneaking, false, 'cannot sneak while burned');
    assert.ok(p.speed <= CRAWL_SPEED * 1.05, `Crawl speed ${p.speed} exceeded cap ${CRAWL_SPEED}`);
  }
  const crawledPos = { x: p.x, z: p.z };
  assert.ok(distance(crawledPos, savedPos) > 0.5, 'player can crawl');

  // Persist across evacuate + re-enter
  game.action(p, { act: 'evacuate' });
  assert.equal(game.players[p.id], undefined);
  const p2 = join('Kyle');
  assert.ok(p2.burned, 'still burned after evacuate and re-entry');
  assert.ok(distance(p2, crawledPos) < 0.05, 'restored to exact burned position');

  // Persist across disconnect + server reload (JSON round-trip)
  game.disconnect('Kyle');
  const serialized = JSON.parse(JSON.stringify(game.doc));
  const reloaded = new World(serialized, () => getNow(), () => 'One to Barn');
  const p3 = reloaded.connect('Kyle', 'Kyle', { name: 'Custard', species: 'lamprima', bornAt: 1, level: 8 });
  assert.ok(p3.burned, 'still burned after server reload');
  assert.ok(distance(p3, crawledPos) < 0.05, 'restored to exact burned position after reload');

  // Persist across death/rescue (cannot suicide to skip crawl)
  reloaded.leave(p3, true, 'lava');
  const p4 = reloaded.connect('Kyle', 'Kyle', { name: 'Custard', species: 'lamprima', bornAt: 1, level: 8 });
  assert.ok(p4.burned, 'still burned even after death/rescue');
});

test('healing happens ONLY at Nurse Hikari after crawl timer, and cannot be triggered remotely', () => {
  const { game, join, tick } = makeWorld();
  const p = join('Kyle');
  const h = game.profile(p);
  p.burned = { at: game.t, x: 20, z: 20 };
  h.burned = { at: game.t, x: 20, z: 20 };
  p.x = 20;
  p.z = 20;
  p.safe = true;
  p.hp = 25;

  // In camp, but far from Nurse Hikari (-7, -3)
  assert.ok(distance(p, medic) > NURSE_REACH);
  game.action(p, { act: 'medic' });
  assert.ok(p.burned, 'cannot heal remotely from elsewhere in camp');
  assert.equal(p.healing, undefined);

  // Move within NURSE_REACH of Nurse Hikari
  p.x = medic.x + 1.5;
  p.z = medic.z + 1.5;
  tick(1, p);
  assert.ok(p.healing, 'healing timer starts upon reaching Nurse Hikari');
  assert.ok(p.burned, 'not instantly healed before timer finishes');
  assert.ok(game.snapshot(p).healing, 'healing progress exposed in snapshot');

  // Advance through NURSE_HEAL_SECONDS
  tick(Math.ceil(NURSE_HEAL_SECONDS * 20) + 2, p);
  assert.equal(p.burned, undefined, 'burned cleared after Nurse Hikari timer');
  assert.equal(h.burned, undefined, 'profile burned cleared');
  assert.equal(p.hp, 100, 'HP restored to 100');
  assert.equal(p.partner.hp, p.partner.maxHp, 'partner HP restored');
});

test('pre-existing player save without burned field loads as healthy', () => {
  const now = 1_740_390_000_000;
  const legacyDoc = newWorld(now);
  legacyDoc.profiles['LegacyMiner'] = {
    tier: 1,
    book: [],
    tagged: [],
    trails: {},
    samples: [],
    reports: [],
    areas: [],
    cards: [],
    layout: [],
    stock: { wood: 0, stone: 0, resin: 0, fiber: 0 },
  };
  const game = new World(legacyDoc, () => now, () => 'One to Barn');
  const p = game.connect('LegacyMiner', 'LegacyMiner', { name: 'Custard', species: 'lamprima', bornAt: 1, level: 8 });
  assert.equal(p.burned, undefined);
  assert.equal(game.profile(p).burned, undefined);
  assert.equal(game.snapshot(p).burned, undefined);
});

test('successful First Acid shipment keeps payouts unchanged and slows haul speed', () => {
  const { game, join, tick, completeCut } = makeWorld();
  game.geyserRng = () => 0.99; // no geyser
  const p = join('Hauler');
  const site = game.doc.nodes.find((n) => n.kind === 'acid');
  const expectedPayout = firstAcidValue(p.partner, site);
  Object.assign(p, { x: site.x, z: site.z, safe: false });

  // Measure unencumbered sprint speed
  for (let i = 0; i < 15; i++) {
    game.action(p, { act: 'move', x: 1, z: 0, yaw: 0, run: true });
    tick(1, p);
  }
  const freeSpeed = p.speed;

  // Return to site and mine canister
  Object.assign(p, { x: site.x, z: site.z, vx: 0, vz: 0, speed: 0 });
  completeCut(p, site);
  assert.ok(p.acid, 'canister mined');
  assert.equal(p.acid.value, expectedPayout, 'payout formula unchanged');
  assert.equal(shipmentValue(p.acid), expectedPayout, 'shipmentValue unchanged');

  // Measure encumbered haul sprint speed
  for (let i = 0; i < 15; i++) {
    game.action(p, { act: 'move', x: 1, z: 0, yaw: 0, run: true });
    tick(1, p);
  }
  const haulSpeed = p.speed;
  assert.ok(
    haulSpeed < freeSpeed * (ACID_HAUL_SPEED_MULT + 0.12),
    `Haul speed ${haulSpeed.toFixed(2)} should be slowed vs free speed ${freeSpeed.toFixed(2)}`
  );
});
