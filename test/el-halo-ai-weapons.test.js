// EL HALO AI navigation, under-fort pursuit, melee continuity, and ground weapon drop/pickup/swap tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../server/elhalo/rules.js';
import { Match } from '../server/elhalo/match.js';
import { groundAt, terrain, fortAt, onFortStair, buildingAt, rng as seeded } from '../server/elhalo/map.js';

const run = (m, secs, dt = 0.05) => {
  for (let t = 0; t < secs - 1e-9; t += dt) m.tick(dt);
};

function setupWave(seed = 101, wave = 4) {
  const m = new Match({ rnd: seeded(seed) });
  m.join('p1', { name: 'Tyler', nowMs: 0 });
  m.begin('p1');
  m.wave = wave;
  m.phase = 'wave';
  m.emptyWave = true;
  m.queue = [];
  const p = m.players.get('p1');
  p.state = 'alive';
  p.P.shield = 100;
  p.P.health = 100;
  return { m, p };
}

test('fighters and bosses climb north and south fort staircases to reach a deck defender', () => {
  for (const [fid, px, pz] of [['norte', 0, -53], ['sur', 0, 53]]) {
    const { m, p } = setupWave(fid === 'norte' ? 11 : 22, 4);
    p.x = px;
    p.z = pz;
    p.y = groundAt(px, pz, 50);

    const types = ['luchador', 'volador', 'chupacabra', 'nahual', 'gordo'];
    const spawned = types.map((ty, idx) => {
      const e = m.spawn(ty);
      const sz = fid === 'norte' ? -36 - idx * 1.2 : 36 + idx * 1.2;
      const sx = fid === 'norte' ? 6.5 : -6.5;
      e.x = sx;
      e.z = sz;
      e.y = terrain(sx, sz);
      e.dmgDealt = 0;
      return e;
    });

    for (let i = 0; i < 300; i++) {
      p.P.shield = 100;
      p.P.health = 100;
      m.tick(0.05);
    }

    for (const e of spawned) {
      const reachedDeck = e.y >= p.y - 0.6 && !fortAt(e.x, e.z, e.y);
      const climbedHigh = e.y >= terrain(px, pz) + 1.8;
      assert.ok(reachedDeck || climbedHigh, `${e.type} climbed ${fid} staircase (y=${e.y.toFixed(2)}, deck=${p.y.toFixed(2)}, z=${e.z.toFixed(2)})`);
    }
  }
});

test('a six-fighter pack climbs the north stairs together without getting wedged on the steps', () => {
  const { m, p } = setupWave(33, 5);
  p.x = 0;
  p.z = -53;
  p.y = groundAt(0, -53, 50);

  const pack = [];
  for (let i = 0; i < 6; i++) {
    const ty = i % 2 === 0 ? 'luchador' : 'chupacabra';
    const e = m.spawn(ty);
    e.x = 6.2 + (i % 3) * 0.7;
    e.z = -43 - Math.floor(i / 3) * 1.5;
    e.y = terrain(e.x, e.z);
    pack.push(e);
  }

  for (let i = 0; i < 320; i++) {
    p.P.shield = 100;
    p.P.health = 100;
    m.tick(0.05);
  }

  const onDeck = pack.filter((e) => e.y >= p.y - 0.5 && !onFortStair(e.x, e.z, e.y));
  assert.ok(onDeck.length >= 4, `expected at least 4 of 6 fighters on deck, got ${onDeck.length}`);
});

test('under-fort enemies exit through doorways and climb to attack instead of idling underneath', () => {
  const { m, p } = setupWave(44, 4);
  p.x = 0;
  p.z = -53;
  p.y = groundAt(0, -53, 50);

  const floorY = terrain(0, -53);
  const trapped = ['luchador', 'mariachi', 'padre'].map((ty, i) => {
    const e = m.spawn(ty);
    e.x = -2 + i * 2;
    e.z = -53;
    e.y = floorY;
    assert.equal(fortAt(e.x, e.z, e.y)?.id, 'norte');
    return e;
  });

  for (let i = 0; i < 320; i++) {
    p.P.shield = 100;
    p.P.health = 100;
    m.tick(0.05);
  }

  for (const e of trapped) {
    assert.equal(fortAt(e.x, e.z, e.y), null, `${e.type} left the under-fort space`);
    assert.ok(e.y >= floorY + 1.2 || Math.hypot(e.x - p.x, e.z - p.z) < 8, `${e.type} pursued deck player (y=${e.y.toFixed(2)})`);
  }
});

test('held ranged enemies keep stalking and meleeing up close, gordo slaps between grabs, and lechuza swoops doorways for indoor targets', () => {
  const { m, p } = setupWave(55, 6);
  p.x = 0;
  p.z = -10;
  p.y = terrain(0, -10);

  // Spawn 3 actively aiming mariachis so the normal shooter cap (3) puts close & mid-range extras on hold
  const activeShooters = [0, 1, 2].map((i) => {
    const s = m.spawn('mariachi');
    s.x = -6 + i * 6;
    s.z = -28;
    s.y = terrain(s.x, s.z);
    s.aiming = true;
    s.aimT = 5;
    s.los = true;
    s.losT = 5;
    return s;
  });

  // Close held mariachi melees instead of idling; mid-range held mariachi stalks in walk instead of idling
  const mar = m.spawn('mariachi');
  mar.x = 0;
  mar.z = -11.1;
  mar.y = terrain(0, -11.1);
  mar.ncool = 99;
  const stalker = m.spawn('mariachi');
  stalker.x = 6;
  stalker.z = -19;
  stalker.y = terrain(6, -19);
  stalker.ncool = 99;
  const dmgBefore = p.P.shield;
  run(m, 1.8);
  assert.equal(mar.hold, true, 'director held extra close shooter');
  assert.equal(stalker.hold, true, 'director held extra mid-range shooter');
  assert.notEqual(mar.state, 'idle', 'held close shooter must not stand idle');
  assert.equal(stalker.state, 'walk', 'held mid-range shooter keeps stalking/flanking');
  assert.ok(p.P.shield < dmgBefore, 'held shooter melees when within reach');
  for (const s of [...activeShooters, mar, stalker]) s.dead = true;

  // La Doña with grab on cooldown still swings melee slaps instead of standing harmlessly
  p.P.shield = 100;
  p.P.health = 100;
  const gordo = m.spawn('gordo');
  gordo.x = 0;
  gordo.z = -11.4;
  gordo.y = terrain(0, -11.4);
  gordo.gcool = 6;
  const shBefore = p.P.shield;
  run(m, 2.0);
  assert.ok(p.P.shield < shBefore, 'gordo lands melee slaps while hug is on cooldown');
  gordo.dead = true;

  // Lechuza lowers toward indoor player doorway level
  p.x = -15;
  p.z = -24;
  p.y = groundAt(-15, -24, 50);
  assert.equal(buildingAt(p.x, p.z)?.id, 'mision');
  const owl = m.spawn('lechuza');
  owl.x = -4;
  owl.z = -24;
  owl.y = p.y + 6;
  run(m, 2.5);
  assert.ok(owl.y < p.y + 4.5, `lechuza descended toward indoor doorway height (y=${owl.y.toFixed(2)}, player=${p.y.toFixed(2)})`);
});

test('truck swap, manual drop, and ground ACTION swap preserve exact weapon ammo without duplication', () => {
  const { m, p } = setupWave(66, 2);
  p.x = 0;
  p.z = -10;
  p.y = terrain(0, -10);

  // Customize starting weapon ammo to distinguish dropped guns
  p.P.weapons.rifle.mag = 17;
  p.P.weapons.rifle.reserve = 73;
  p.w = 'rifle';
  p.P.current = 'rifle';

  // 1. Supply truck swaps out held rifle -> old rifle stays on ground with 17 / 73
  m.phase = 'truck';
  m.truck = { n: 2, at: m.t, t: 10, weapon: 'escopeta' };
  m.gift(p);
  assert.deepEqual(p.slots, ['escopeta', 'pistol']);
  assert.equal(p.w, 'escopeta');
  const droppedFromTruck = m.pickups.find((k) => k.kind === 'weapon' && k.w === 'rifle');
  assert.ok(droppedFromTruck, 'replaced rifle dropped onto the ground');
  assert.equal(droppedFromTruck.mag, 17);
  assert.equal(droppedFromTruck.reserve, 73);

  // 2. Carrying two guns and firing some shotgun shells, walking over dropped rifle does not auto-replace
  p.P.weapons.escopeta.mag = 5;
  p.P.weapons.escopeta.reserve = 19;
  p.x = droppedFromTruck.x;
  p.z = droppedFromTruck.z;
  p.y = droppedFromTruck.y;
  m.tick(0.1);
  assert.equal(p.w, 'escopeta', 'full 2-gun inventory does not auto-swap on walk-over');
  assert.ok(m.pickups.includes(droppedFromTruck), 'ground rifle still waits for ACTION');

  // 3. Pressing ACTION swaps held escopeta (5 / 19) for ground rifle (17 / 73)
  m.input('p1', { p: [p.x, p.y, p.z], yaw: p.yaw, pitch: p.pitch, w: 'escopeta', wv: p.wv, act: true }, m.t * 1000);
  m.tick(0.05);
  m.input('p1', { p: [p.x, p.y, p.z], yaw: p.yaw, pitch: p.pitch, w: p.w, wv: p.wv, act: false }, m.t * 1000);
  assert.equal(p.w, 'rifle');
  assert.equal(p.P.weapons.rifle.mag, 17);
  assert.equal(p.P.weapons.rifle.reserve, 73);
  const droppedShotgun = m.pickups.find((k) => k.kind === 'weapon' && k.w === 'escopeta');
  assert.ok(droppedShotgun, 'old escopeta was left on the ground on swap');
  assert.equal(droppedShotgun.mag, 5);
  assert.equal(droppedShotgun.reserve, 19);

  // 4. Manual drop ['d'] drops held rifle (17 / 73), leaving 1 slot, and refuses dropping the last gun
  const wvBefore = p.wv;
  m.input('p1', { p: [p.x, p.y, p.z], yaw: p.yaw, pitch: p.pitch, w: 'rifle', wv: p.wv, am: [14, 60], ev: [['d']] }, m.t * 1000);
  assert.ok(p.wv > wvBefore);
  assert.deepEqual(p.slots, ['pistol']);
  assert.equal(p.w, 'pistol');
  const manuallyDropped = m.pickups.filter((k) => k.kind === 'weapon' && k.w === 'rifle').at(-1);
  assert.ok(manuallyDropped);
  assert.equal(manuallyDropped.mag, 14);
  assert.equal(manuallyDropped.reserve, 60);

  // Refuses to drop last gun
  const wvLast = p.wv;
  m.input('p1', { p: [p.x, p.y, p.z], yaw: p.yaw, pitch: p.pitch, w: 'pistol', wv: p.wv, ev: [['d']] }, m.t * 1000);
  assert.equal(p.wv, wvLast);
  assert.deepEqual(p.slots, ['pistol']);

  // 5. After self-drop grace period (1.2s), walking over dropped rifle picks it back up into open slot with exact ammo
  run(m, 1.3);
  p.x = manuallyDropped.x;
  p.z = manuallyDropped.z;
  p.y = manuallyDropped.y;
  m.tick(0.05);
  assert.deepEqual(p.slots, ['pistol', 'rifle']);
  assert.equal(p.w, 'rifle');
  assert.equal(p.P.weapons.rifle.mag, 14);
  assert.equal(p.P.weapons.rifle.reserve, 60);
});
