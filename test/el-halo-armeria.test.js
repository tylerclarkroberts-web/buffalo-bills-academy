import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../server/elhalo/match.js';
import { LOCKER, stepBody, groundAt, rng, floorAt } from '../server/elhalo/map.js';

const put = (m, id, x, z) => { const p = m.players.get(id); p.x = x; p.z = z; p.y = floorAt(x, z); p.groundY = p.y; p.airT = 0; p.hist = []; return p; };
const racked = (m) => m.pickups.filter((k) => k.rack);

test('the barracks doorway opens onto an unobstructed aisle along all twelve hooks', () => {
  const p = { x:63, z:29 };
  const walk = (x,z) => {
    stepBody(p,x-p.x,z-p.z,.35,LOCKER.y,1.8);
    assert.ok(Math.hypot(p.x-x,p.z-z)<.01);
  };
  walk(70,29);
  walk(70,LOCKER.z+1);
  for (const x of LOCKER.slots) walk(x,LOCKER.z+1);
});

test('La Armería: loose weapons stay through the round + truck break (16 FIFO), then up to 12 rack on next wave start', () => {
  assert.equal(LOCKER.slots.length, 12);
  for (const x of LOCKER.slots) assert.equal(floorAt(x, LOCKER.z), LOCKER.y);
  const m = new Match({ rnd: rng(3) });
  for (const n of ['t', 'j']) assert.ok(m.join(n, { name: n, nowMs: 0 }).ok);
  assert.ok(m.begin('t').ok);
  m.emptyWave = true; m.calm = true;
  for (let i = 0; i < 60; i++) m.tick(0.1);

  const t = put(m, 't', 0, -10);
  t.slots = ['rifle', 'escopeta']; t.P.weapons.escopeta = { mag: 3, reserve: 9 }; t.w = 'escopeta';
  assert.ok(m.dropWeapon(t));
  const gun = m.pickups.find((k) => k.w === 'escopeta');
  assert.ok(gun && !gun.rack, 'it lies where it fell during the round');

  // Enemy weapon drop also persists without timing out mid-round
  const gordo = m.spawn('gordo');
  gordo.x = 6; gordo.z = -12; gordo.y = groundAt(6, -12, 50); gordo.hp = 1; gordo.hist = [];
  m.hurtEnemy(gordo, 50, 'gun', t, t);
  const bossDrop = m.pickups.find((k) => k.kind === 'weapon' && k.w === 'martillo');
  assert.ok(bossDrop, 'enemy drop spawns on ground');

  put(m, 't', 12, -10);
  for (let i = 0; i < 200; i++) m.tick(1);
  assert.ok(m.pickups.includes(gun) && m.pickups.includes(bossDrop), 'neither player nor enemy gun drops vanish mid-wave (>200s)');

  // Supply truck intermission keeps dropped guns on the ground so players can grab them between waves
  m.startTruck();
  assert.equal(racked(m).length, 0, 'not yet swept onto rack during truck break');
  assert.ok(m.pickups.includes(gun) && m.pickups.includes(bossDrop), 'loose guns stay accessible through truck break');

  // Next wave starts -> loose weapons (up to 12 newest, including the truck's staple sniper) move onto the bunker rack
  m.phase = 'break'; m.phaseUntil = m.t; m.tick(0.1);
  assert.equal(racked(m).length, 3);
  assert.ok(racked(m).some((k) => k.w === 'francotirador'), 'staple sniper from truck hangs on the rack');
  assert.equal(gun.z, LOCKER.z);
  assert.deepEqual(m.snapshot().pk.find((k) => k[0] === gun.id).slice(5), ['escopeta', 1]);
  assert.equal(m.pickups.filter((k) => k.kind === 'weapon' && !k.rack).length, 0, 'floor is clear at start of next wave');

  // 16-gun FIFO ground cap & max 12 racked overflow check
  for (let i = 0; i < 18; i++) {
    t.slots = ['rifle', 'pistol']; t.P.weapons.pistol = { mag: i + 1, reserve: 0 }; t.w = 'pistol'; m.t += 0.2;
    assert.ok(m.dropWeapon(t));
  }
  const groundP = m.pickups.filter((k) => k.kind === 'weapon' && !k.rack);
  assert.equal(groundP.length, 16, 'at most 16 loose weapons remain on the canyon floor');
  assert.equal(groundP[0].mag, 3, 'oldest loose drops evicted FIFO past 16');
  m.phase = 'break'; m.phaseUntil = m.t; m.tick(0.1);
  assert.equal(racked(m).length, LOCKER.slots.length, 'only the newest 12 hang in La Armería');
  assert.equal(m.pickups.filter((k) => k.kind === 'weapon' && !k.rack).length, 0, 'excess ground drops cleared on wave start');
  // Put back our single racked 'escopeta' for rack swap check
  m.pickups = m.pickups.filter((k) => k.kind !== 'weapon');
  gun.rack = false; gun.mag = 3; gun.reserve = 9;
  m.pickups.push(gun);
  m.phase = 'break'; m.phaseUntil = m.t; m.tick(0.1);

  // a teammate walking past with a free slot does not vacuum it up; ACTION swaps theirs onto the hook
  const j = put(m, 'j', gun.x, LOCKER.z + 0.8);
  j.slots = ['pistol']; j.w = 'pistol';
  for (let i = 0; i < 5; i++) m.tick(0.1);
  assert.ok(racked(m).includes(gun));
  j.slots = ['pistol', 'rifle']; j.P.weapons.rifle = { mag: 10, reserve: 0 }; j.w = 'rifle';
  assert.ok(m.pickupOrSwapGround(j, gun));
  assert.ok(j.slots.includes('escopeta'));
  assert.equal(j.P.weapons.escopeta.mag, 3, 'the ammo it was left with');
  const left = racked(m);
  assert.deepEqual(left.map((k) => [k.w, k.x, k.mag]), [['rifle', gun.x, 10]]);

  // dropping a gun at the rack hangs it straight up; a full rack lets go of its oldest
  put(m, 'j', LOCKER.slots[2], LOCKER.z + 1);
  for (let i = 0; i < LOCKER.slots.length; i++) {
    j.slots = ['pistol', 'laser']; j.P.weapons.laser = { mag: 5, reserve: 0 }; j.w = 'laser'; m.t += 1;
    assert.ok(m.dropWeapon(j));
  }
  assert.equal(racked(m).length, LOCKER.slots.length);
  assert.ok(!racked(m).some((k) => k.w === 'rifle'), 'the oldest gun was let go');
  assert.equal(new Set(racked(m).map((k) => k.slot)).size, LOCKER.slots.length);
});
