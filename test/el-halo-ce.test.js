// EL HALO: the classic-shooter pass. The lobby knobs (difficulty, friendly fire), the backstab, the armour
// vests and dropped guns, and a horde that shoots back, keeps its distance and does not walk into your face.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../server/elhalo/rules.js';
import { Match } from '../server/elhalo/match.js';
import { BUILDINGS, groundAt, rng as seeded } from '../server/elhalo/map.js';


function setup(names = ['t', 'j'], seed = 7, { lobby = false } = {}) {
  const m = new Match({ rnd: seeded(seed) });
  for (const n of names) assert.ok(m.join(n, { name: n.toUpperCase(), nowMs: 0 }).ok);
  if (!lobby) { assert.equal(m.phase, 'lobby'); assert.ok(m.begin(names[0]).ok); }
  return m;
}
const put = (m, id, x, z) => { const p = m.players.get(id); p.x = x; p.z = z; p.y = groundAt(x, z, 50); p.hist = []; return p; };
const run = (m, secs, dt = 0.1) => { for (let t = 0; t < secs - 1e-9; t += dt) m.tick(dt); };
const toWave = (m, n) => { m.wave = n - 1; m.phase = 'break'; m.phaseUntil = m.t; m.tick(0.1); assert.equal(m.wave, n); };
// tick in small steps and stop as soon as something shows up in the air
const untilShot = (m, kind, secs = 8) => {
  for (let i = 0; i < secs * 20; i++) { m.tick(0.05); const s = m.notes.find((n) => n.kind === kind); if (s) return s; }
  return null;
};

test('difficulty: two tiers (normal and heroico), the host picks one in the lobby, and it scales the horde', () => {
  assert.deepEqual(L.DIFF_IDS, ['normal', 'heroico']);
  assert.equal(L.DIFFICULTIES.normal.name, 'NORMAL');
  assert.equal(L.DIFFICULTIES.heroico.name, 'HEROICO');
  assert.equal(L.diffOf('facil').id, 'normal', 'removed tiers fall back cleanly to normal');
  const m = setup(['t', 'j'], 7, { lobby: true });
  assert.equal(m.diff, 'normal');
  const before = m.snapshot();
  assert.equal(before.df, 'normal');
  assert.equal(m.setDifficulty('j', 'heroico').status, 403, 'not the host');
  assert.ok(m.setDifficulty('t', 'heroico').ok);
  assert.equal(m.diff, 'heroico');
  const after = m.snapshot();
  assert.equal(after.df, 'heroico');
  assert.ok(after.ev.some((e) => e[0] === 'df' && e[1] === 'heroico'), 'and everyone is told');
  m.begin('t');
  assert.equal(m.setDifficulty('t', 'normal').status, 409, 'not once the match is on');
  // the horde is tougher, hits harder and comes faster on heroico
  const h = L.waveScale(5, 'heroico'), n = L.waveScale(5, 'normal');
  assert.ok(h.hp > n.hp, 'tougher');
  assert.ok(h.damage > n.damage, 'hits harder');
  assert.ok(h.gap < n.gap, 'comes faster');
  assert.deepEqual(L.waveScale(5), L.waveScale(5, 'normal'), 'the default is the old numbers');
  // and the horde that comes out is scaled with it
  const m2 = setup(['t'], 3);
  m2.diff = 'heroico';
  const e = m2.spawn('luchador');
  assert.ok(e.maxHp > Math.round(L.ENEMIES.luchador.hp * 1.5), 'a heroico luchador is tougher');
});

test('friendly fire is off until the host turns it on', () => {
  const m = setup(['t', 'j']);
  const t = put(m, 't', 3, -6), j = put(m, 'j', 3, 0);
  m.hurtPlayer(t, 40, { x: j.x, z: j.z }, j, 'gun');
  assert.equal(t.P.shield, 100, 'a friend cannot hurt you by default');
  assert.equal(m.snapshot().ff, 0);
  const m2 = setup(['t', 'j'], 7, { lobby: true });
  assert.equal(m2.setFriendlyFire('j', true).status, 403, 'not the host');
  assert.ok(m2.setFriendlyFire('t', true).ok);
  assert.equal(m2.ff, true);
  const s = m2.snapshot();
  assert.equal(s.ff, 1);
  assert.ok(s.ev.some((e) => e[0] === 'ff' && e[1] === 1));
  m2.begin('t');
  assert.equal(m2.setFriendlyFire('t', false).status, 409);
  // with it on, the shot lands
  m2.ff = true;
  const a = put(m2, 't', 3, -6), b = put(m2, 'j', 3, 0);
  m2.hurtPlayer(a, 40, { x: b.x, z: b.z }, b, 'gun');
  assert.ok(a.P.shield < 100);
});

test('front bashes take two hits on basic enemies and a blade finishes a normal luchador in one', () => {
  for (const diff of L.DIFF_IDS) for (const type of ['luchador', 'mariachi', 'chupacabra']) {
    const m = setup(['t']);
    m.diff = diff;
    const p = put(m, 't', 0, 0);
    p.yaw = Math.PI;
    const e = m.spawn(type);
    Object.assign(e, { x: 0, z: 2, y: groundAt(0, 2, 50), yaw: 0 });
    m.melee(p);
    assert.ok(e.hp > 0 && e.hp < e.maxHp);
    m.t += L.MELEE.cooldown;
    m.melee(p);
    assert.ok(e.dead, diff + ' ' + type);
  }
  for (const id of ['revolver', 'chata', 'clavadora', 'trabuco', 'machete']) {
    assert.ok(L.WEAPONS[id].meleeBonus >= L.ENEMIES.luchador.hp);
  }
});

test('a hit from behind does three times the damage', () => {
  const m = setup(['t']);
  const p = put(m, 't', 0, 0);
  p.yaw = Math.PI;   // facing +z, at the enemy
  const e = m.spawn('luchador'); e.x = 0; e.z = 2; e.y = groundAt(0, 2, 50); e.yaw = Math.PI; e.hp = 9999; e.maxHp = 9999; e.spd = 0; e.hist = [];
  // the luchador faces +z as well, so the player is behind it
  m.melee(p);
  const back = 9999 - e.hp;
  assert.equal(back, L.MELEE.damage * L.MELEE.back, 'three times the damage from behind');
  assert.ok(m.snapshot().ev.some((x) => x[0] === 'hm' && x[1] === 't' && x[3] === 1), 'and the attacker is told');
  // now it turns around: the same hit lands flat
  const e2 = m.spawn('luchador'); e2.x = 0; e2.z = 2; e2.y = groundAt(0, 2, 50); e2.yaw = 0; e2.hp = 9999; e2.maxHp = 9999; e2.spd = 0; e2.hist = [];
  p.P.meleeAt = -Infinity;
  m.melee(p);
  assert.equal(9999 - e2.hp, L.MELEE.damage, 'flat from the front');
});

test('an armour vest is worth 50 shield, and a full shield leaves it on the ground', () => {
  const m = setup(['t']);
  const p = put(m, 't', 0, 0);
  p.P.shield = 10; p.P.lastHit = m.t;   // and keep it from trickling back up during the test
  m.pickups.push({ id: 999, kind: 'chaleco', x: 0, z: 0, y: p.y, life: 30 });
  run(m, 0.3);
  assert.equal(p.P.shield, 60, 'a vest is worth 50 shield');
  assert.equal(m.pickups.length, 0, 'and it is used up');
  const m2 = setup(['t', 'j'], 9);
  const q = put(m2, 't', 0, 0);
  q.P.shield = 100; q.P.lastHit = m2.t;
  m2.pickups.push({ id: 998, kind: 'chaleco', x: 0, z: 0, y: q.y, life: 30 });
  run(m2, 0.3);
  assert.equal(m2.pickups.length, 1, 'the vest stays where it is');
  assert.equal(q.P.shield, 100);
});

test('the big ones leave their gun behind; swap with ACTION or walk over with an open slot', () => {
  const m = setup(['t']);
  const p = put(m, 't', 0, 0);
  const g = m.spawn('gordo'); g.x = 0; g.z = 6; g.y = groundAt(0, 6, 50); g.hp = 1; g.hist = [];
  m.hurtEnemy(g, 50, 'gun', p, p);
  assert.ok(g.dead);
  const drop = m.pickups.find((k) => k.kind === 'weapon');
  assert.ok(drop, 'the heavyweight dropped a gun');
  assert.equal(drop.w, L.WEAPON_DROPS.gordo);
  drop.x = p.x; drop.z = p.z; drop.y = p.y;
  run(m, 0.3);
  // carrying two guns does not overwrite one accidentally just by walking past
  assert.equal(m.pickups.filter((k) => k.kind === 'weapon').length, 1, 'the dropped gun waits on the ground when both slots are full');
  assert.equal(m.personal('t').pr?.k, 'swap');
  m.input('t', { p: [p.x, p.y, p.z], act: true }, 100);
  run(m, 0.2);
  m.input('t', { p: [p.x, p.y, p.z], act: false }, 200);
  assert.ok(p.slots.includes(drop.w) && p.w === drop.w, 'swapped into hand with ACTION');
  assert.ok(m.pickups.some((k) => k.kind === 'weapon' && k.w === 'rifle'), 'replaced rifle stayed on the ground');

  // drop one gun down to 1 slot, then walking over another gun picks it up automatically into the empty slot
  m.input('t', { p: [p.x, p.y, p.z], ev: [['d']] }, 300);
  assert.equal(p.slots.length, 1);
  const picked = m.pickups.find((k) => k.kind === 'weapon' && k.w === 'rifle');
  picked.x = p.x; picked.z = p.z; picked.y = p.y;
  picked.at = m.t - 2; // past the 1.2s self-drop guard
  run(m, 0.3);
  assert.equal(p.slots.length, 2);
  assert.ok(p.slots.includes('rifle'), 'walking over filled the open slot');

  // a gun you already carry just tops up
  const m2 = setup(['t'], 11);
  const q = put(m2, 't', 0, 0);
  q.P.weapons.rifle.mag = 0; q.P.weapons.rifle.reserve = 0;
  assert.ok(m2.takeWeapon(q, 'rifle'));
  assert.equal(q.P.weapons.rifle.mag, L.WEAPONS.rifle.mag, 'topped up');
  assert.ok(q.P.weapons.rifle.reserve >= L.WEAPONS.rifle.reserve);
});

test('a shooter keeps its distance, telegraphs, and fires in bursts', () => {
  const m = setup(['t']);
  const p = put(m, 't', 0, 4);
  m.calm = false;
  const e = m.spawn('mariachi'); e.x = 0; e.z = -4; e.y = groundAt(0, -4, 50); e.hist = [];
  const shot = untilShot(m, 0);
  assert.ok(shot, 'the mariachi shot at you');
  assert.ok(shot.dmg > 0);
  const away = Math.hypot(e.x - p.x, e.z - p.z);
  assert.ok(away > 5, 'and it kept its distance (' + away.toFixed(1) + 'm)');
});

test('a farmer throws his pitchfork, and a thrown thing arcs', () => {
  const m = setup(['t']);
  put(m, 't', 0, 4);
  m.calm = false;
  const e = m.spawn('granjero'); e.x = 0; e.z = -8; e.y = groundAt(0, -8, 50); e.hist = [];
  const shot = untilShot(m, 1);
  assert.ok(shot, 'the pitchfork came out');
  assert.ok(shot.grav > 0, 'and it arcs');
  assert.equal(shot.kind, 1);
});

test('only so many of them may shoot at once; the rest wait their turn', () => {
  const m = setup(['t']);
  const p = put(m, 't', 0, 0);
  m.calm = false;
  for (let i = 0; i < 8; i++) {
    const e = m.spawn('mariachi'); e.x = -6 + i * 1.7; e.z = -9; e.y = groundAt(e.x, e.z, 50); e.hist = [];
  }
  run(m, 0.6);
  const waiting = m.enemies.filter((e) => e.hold).length;
  assert.ok(waiting >= 8 - L.diffOf(m.diff).shooters, 'the rest wait their turn (' + waiting + ' waiting)');
  assert.ok(waiting < 8, 'and some of them do shoot');
});

test('the ones who come at you still arrive', () => {
  const m = setup(['t']);
  const p = put(m, 't', 0, 0);
  m.calm = true;   // we only watch them walk
  const e = m.spawn('luchador'); e.x = 0; e.z = 10; e.y = groundAt(0, 10, 50); e.hist = [];
  run(m, 10);
  const away = Math.hypot(e.x - p.x, e.z - p.z);
  assert.ok(away < 3, 'it reached you (' + away.toFixed(1) + 'm)');
});

test('the horde spreads out instead of piling into the same spot', () => {
  const m = setup(['t']);
  const p = put(m, 't', 0, 0);
  m.calm = true;
  for (let i = 0; i < 6; i++) {
    const e = m.spawn('luchador'); e.x = -5 + i * 2; e.z = 9; e.y = groundAt(e.x, e.z, 50); e.hist = [];
  }
  run(m, 6);
  const near = m.enemies.filter((e) => Math.hypot(e.x - p.x, e.z - p.z) < 8);
  const sides = new Set(near.map((e) => Math.sign(e.x - p.x) || 1));
  assert.ok(sides.size >= 2, 'they come at you from more than one side');
});

test('the padre still blesses the ones around him, now that he shoots too', () => {
  const m = setup(['t']);
  put(m, 't', 0, 0);
  m.calm = true;
  const e = m.spawn('padre'); e.x = 0; e.z = 6; e.y = groundAt(0, 6, 50); e.spd = 0; e.hist = [];
  const o = m.spawn('luchador'); o.x = 1; o.z = 6; o.y = groundAt(1, 6, 50); o.hp = 10; o.spd = 0; o.hist = [];
  run(m, 5);
  assert.ok(o.hp > 10, 'the luchador was healed');
});

test('a thrown thing does not step through a wall it flew over', () => {
  const m = setup(['t']);
  // Cross the mission's thin south wall in both directions, clear of the door.
  const z = BUILDINGS[0].z1;
  assert.ok(m.segBlocked({ x: -18, y: 2, z: z+1 }, { x: -18, y: 2, z: z-1 }), 'the wall stops it');
  assert.ok(m.segBlocked({ x: -18, y: 2, z: z-1.5 }, { x: -18, y: 2, z: z-.2 }), 'and the other way');
  assert.equal(m.segBlocked({ x: 0, y: 2, z: 0 }, { x: 0, y: 2, z: 2 }), false, 'open ground is open');
});

test('the snapshot carries the difficulty, the friendly fire flag, and what each thing is', () => {
  const m = setup(['t']);
  const s = m.snapshot();
  assert.equal(s.df, 'normal');
  assert.equal(s.ff, 0);
  assert.ok(Array.isArray(s.pj) && Array.isArray(s.pk));
});
