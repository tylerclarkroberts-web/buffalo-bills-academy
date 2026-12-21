import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as L from '../server/elhalo/rules.js';
import { Match } from '../server/elhalo/match.js';
import { creekX, floorAt, rng as seeded } from '../server/elhalo/map.js';

const EYE = 1.62;
const at = (wave = 1, names = ['t', 'j']) => {
  const m = new Match({ rnd: seeded(11), emptyWave: true, calm: true });
  for (const n of names) m.join(n, { name: n, nowMs: 0 });
  m.begin(names[0]);
  m.phase = 'wave';
  m.wave = wave;
  m.phaseUntil = m.t + 120;
  return m;
};
const put = (m, id, x, z) => {
  const p = m.players.get(id);
  p.x = x; p.z = z; p.y = floorAt(x, z); p.groundY = p.y; p.airT = 0; p.hist = []; p.corr = null;
  p.state = 'alive'; p.P.dead = false; p.P.shield = 100; p.P.health = 100;
  return p;
};
const foe = (m, type, x, z, hp = 5000) => {
  const e = m.spawn(type);
  e.x = x; e.z = z; e.y = floorAt(x, z); e.spd = 0; e.hp = hp; e.maxHp = hp; e.hist = [];
  return e;
};
const aim = (p, x, y, z, meta) => {
  const o = { x: p.x, y: p.y + EYE, z: p.z };
  const dx = x - o.x, dy = y - o.y, dz = z - o.z, l = Math.hypot(dx, dy, dz) || 1;
  const ev = ['s', o.x, o.y, o.z, dx / l, dy / l, dz / l];
  if (meta) ev.push(meta);
  return ev;
};
let clock = 5000;
const fire = (m, id, ev) => m.input(id, { ev: [ev] }, (clock += 500));

test('ray gun splashes nearby enemies and drops from the winter nahual', () => {
  const m = at(3, ['t']);
  const p = put(m, 't', 0, 8);
  m.takeWeapon(p, 'rayo');
  const target = foe(m, 'luchador', 0, 0);
  const other = foe(m, 'luchador', 1.4, 0);
  fire(m, 't', aim(p, 0, target.y + 1, 0));
  assert.ok(target.hp < other.hp && other.hp < 5000);
  assert.equal(p.P.weapons.rayo.mag, L.WEAPONS.rayo.mag - 1);
  for (const winter of [false, true]) {
    m.winter = winter;
    m.hurtEnemy(foe(m, 'nahual', 4, 4, 1), 100, 'gun', p);
    assert.equal(m.pickups.filter(k => k.kind === 'weapon').at(-1).w, winter ? 'rayo' : 'chispas');
  }
});

test('sawed-off pellets ignite survivors once per volley', () => {
  const m = at(3, ['t']);
  const p = put(m, 't', 0, 3);
  m.takeWeapon(p, 'escopetita');
  const target = foe(m, 'luchador', 0, 0);
  fire(m, 't', aim(p, 0, target.y + 1, 0));
  assert.equal(target.burn.by, p.id);
  const hp = target.hp;
  for (let i = 0; i < 9; i++) m.tick(.05);
  assert.equal(hp - target.hp, Math.round(.35 * L.WEAPONS.lanzallamas.burnDmg));
});

test('chispas overcharge fires a splashing plasma orb that stuns enemies and strips PvP shields', () => {
  const m = at(2, ['t', 'j']);
  m.ff = true;
  const t = put(m, 't', 0, 8);
  t.w = 'chispas'; t.slots = ['chispas', 'pistol']; t.P = L.createPlayer(t.slots); t.tokens = 3;
  const j = put(m, 'j', 0.8, 0);
  const e1 = foe(m, 'luchador', 0, 0, 500);
  const e2 = foe(m, 'luchador', 1.6, 0, 500);

  fire(m, 't', aim(t, e1.x, e1.y + 1, e1.z, 'c'));
  assert.equal(t.P.weapons.chispas.mag, L.WEAPONS.chispas.mag - L.WEAPONS.chispas.chargeCost, 'overcharge spends 5 cells');
  for (let i = 0; i < 12 && m.shots.length; i++) m.tick(0.05);
  assert.ok(e1.hp < 500 && e2.hp < 500, 'splash damages nearby enemies');
  assert.ok(e1.stunUntil > m.t + 1.5 && e2.stunUntil > m.t + 1.5, 'plasma orb stuns targets in blast radius');
  assert.equal(j.P.shield, 0, 'overcharged plasma orb strips enemy player shield in PvP');
});

test('trabuco and acido launch bouncing explosive rounds; heavy weapons retain their melee bonuses', () => {
  for (const id of ['trabuco', 'acido']) {
    const m = at(3, ['t']);
    const t = put(m, 't', 0, 8);
    t.w = id; t.slots = [id, 'pistol']; t.P = L.createPlayer(t.slots); t.tokens = 3;
    const e = foe(m, 'luchador', 0, 0, 1000);
    fire(m, 't', aim(t, e.x, e.y + 1, e.z));
    assert.equal(m.shots.length, 1, `${id} spawns a projectile`);
    assert.ok(m.shots[0].bounces >= 1, `${id} supports wall/floor bounce`);
    for (let i = 0; i < 20 && m.shots.length; i++) m.tick(0.05);
    assert.ok(e.hp < 1000, `${id} damages target on impact`);
  }

  for (const id of ['trabuco', 'chata', 'clavadora', 'revolver']) {
    const m = at(2, ['t']);
    const t = put(m, 't', 0, 1.4);
    t.w = id; t.slots = [id, 'pistol']; t.P = L.createPlayer(t.slots); t.yaw = 0;
    const e = foe(m, 'luchador', 0, 0, 500);
    m.input('t', { yaw: 0, ev: [['m']] }, (clock += 900));
    assert.equal(500 - e.hp, L.WEAPONS[id].meleeBonus, `${id} deals its melee bonus`);
  }
});

test('heat weapons (plasma, haz) drain heat, passively cool, overheat-vent, and haz ramps beam damage', () => {
  const p = L.createPlayer(['plasma', 'haz']);
  assert.ok(L.tryFire(p, 0));
  assert.ok(p.weapons.plasma.mag < 100, 'plasma consumes heat headroom');
  const afterShot = p.weapons.plasma.mag;
  L.tickHeat(p, 0.5, 1.0);
  assert.ok(p.weapons.plasma.mag > afterShot, 'plasma passively cools down');
  p.weapons.plasma.mag = 2;
  assert.ok(L.tryFire(p, 2));
  assert.ok(L.reloading(p, 2.05), 'pushing heat to zero triggers overheat vent');
  L.tickReload(p, 5);
  assert.equal(p.weapons.plasma.mag, 100, 'vent restores full heat capacity');

  const m = at(4, ['t', 'j']);
  m.ff = true;
  const t = put(m, 't', 0, 8);
  t.w = 'haz'; t.slots = ['haz', 'plasma']; t.P = L.createPlayer(t.slots); t.tokens = 3;
  const e = foe(m, 'gordo', 0, 0, 5000);
  const firstBefore = e.hp;
  fire(m, 't', aim(t, e.x, e.y + 1, e.z));
  const firstDmg = firstBefore - e.hp;
  for (let i = 0; i < 6; i++) {
    t.tokens = 3;
    m.tick(0.1);
    m.input('t', { ev: [aim(t, e.x, e.y + 1, e.z)] }, (clock += 120));
  }
  const lastBefore = e.hp;
  t.tokens = 3; m.tick(0.1);
  m.input('t', { ev: [aim(t, e.x, e.y + 1, e.z)] }, (clock += 120));
  const rampedDmg = lastBefore - e.hp;
  assert.ok(rampedDmg > firstDmg, `haz beam ramps damage (${firstDmg} -> ${rampedDmg})`);

  const j = put(m, 'j', 2, 0);
  t.w = 'plasma'; t.P.weapons.plasma = L.loadout('plasma'); t.tokens = 3;
  m.hurtPlayer(j, 20, { x: t.x, z: t.z }, t, 'gun', false, false, 'plasma');
  assert.equal(j.P.shield, 68, 'plasma applies 1.6x damage against shields');
});

test('lanzallamas burns enemies over time and aguijon triggers a 4-hit supercombine', () => {
  const m = at(3, ['t']);
  const t = put(m, 't', 0, 4);
  t.w = 'lanzallamas'; t.slots = ['lanzallamas', 'pistol']; t.P = L.createPlayer(t.slots); t.tokens = 3;
  const e = foe(m, 'luchador', 0, 0, 500);
  fire(m, 't', aim(t, e.x, e.y + 1, e.z));
  const afterJet = e.hp;
  assert.ok(afterJet < 500, 'flamethrower cone hits immediately');
  for (let i = 0; i < 15; i++) m.tick(0.1);
  assert.ok(e.hp < afterJet, 'burn DoT keeps ticking damage');

  e.dead = true;
  t.w = 'aguijon'; t.slots = ['aguijon', 'pistol']; t.P = L.createPlayer(t.slots);
  const big = foe(m, 'gordo', 0, -4, 2000);
  let hpBefore = big.hp;
  for (let i = 0; i < 4; i++) {
    hpBefore = big.hp;
    t.tokens = 3;
    fire(m, 't', aim(t, big.x, big.y + 1, big.z));
  }
  assert.ok(hpBefore - big.hp >= L.WEAPONS.aguijon.combineDamage - 25, '4th aguijon needle triggers supercombine blast');
});

test('supply truck delivers tiered weapons and always drops a staple sniper', () => {
  const m = at(1, ['t']);
  put(m, 't', 0, 0);
  m.startTruck({ skipExternal: true });
  assert.equal(m.truck.weapon, 'chispas');
  assert.ok(m.pickups.some((k) => k.kind === 'weapon' && k.w === 'francotirador'), 'sniper staple dropped on wave 1 truck');

  const seenT4 = new Set();
  for (let i = 0; i < 10; i++) {
    m.wave = 10 + i;
    m.startTruck({ skipExternal: true });
    assert.ok(L.TRUCK_BRACKETS[3].includes(m.truck.weapon), `wave ${m.wave} pulls from tier 4`);
    seenT4.add(m.truck.weapon);
  }
  assert.ok(seenT4.size >= 5, 'tier rotation avoids repeating right away');
});

test('overcharge respects teammates and spawn protection before removing an enemy shield', () => {
  const m = at();
  m.mode = 'teams'; m.phase = 'pvp';
  const t = put(m, 't', 0, 8), j = put(m, 'j', 0, 0);
  const burst = () => m.blast({ x: j.x, y: j.y + 1, z: j.z }, 4, 20, t, 'plasma_orb', 'grenade', .3, 1, { shieldStrip: true });
  t.team = j.team = 0;
  burst();
  assert.equal(j.P.shield, 100);
  j.team = 1; j.protectUntil = m.t + 2;
  burst();
  assert.equal(j.P.shield, 100);
  j.protectUntil = 0;
  burst();
  assert.equal(j.P.shield, 0);
  assert.equal(j.P.health, 80);
});

test('the focus beam and plasma bolts can hit El Toro in free-for-all', () => {
  const m = at();
  m.mode = 'ffa';
  m.startPvp();
  const t = put(m, 't', 0, 8), toro = m.jeeps[0];
  put(m, 'j', 15, 8);
  Object.assign(toro, { x: 0, z: 0, y: floorAt(0, 0), yaw: 0 });
  t.slots = ['haz', 'plasma']; t.P = L.createPlayer(t.slots);
  for (const id of t.slots) {
    const before = toro.hp;
    t.w = id; t.tokens = 3;
    fire(m, 't', aim(t, toro.x, toro.y + .55, toro.z));
    for (let i = 0; i < 12 && m.shots.length; i++) m.projectiles(.05);
    assert.ok(toro.hp < before, id);
  }
});

test('dry fuel ignites late arrivals, keeps ticking on contact and wears off after leaving', () => {
  const m = at(3, ['t']);
  const p = put(m, 't', 0, 4);
  p.w = 'lanzallamas'; p.slots = [p.w, 'pistol']; p.P = L.createPlayer(p.slots); p.tokens = 3;
  const shot = aim(p, 0, floorAt(0,0), 0);
  fire(m, 't', shot);
  assert.equal(m.fires.length, 1);
  for (let i=0; i<10; i++) m.tick(.1);
  fire(m, 't', shot);
  const patches = m.snapshot({ events:false }).fires;
  assert.equal(patches.length, 1);
  assert.equal(patches[0][3], 5);
  const e = foe(m, 'luchador', 0, 0, 500);
  for (let i=0; i<10; i++) m.tick(.1);
  assert.ok(e.hp < 500);
  assert.equal(e.burn.by, p.id);
  e.x = -6;
  const hp = e.hp;
  for (let i=0; i<32; i++) m.tick(.1);
  assert.ok(e.hp < hp);
  const cooled = e.hp;
  for (let i=0; i<12; i++) m.tick(.1);
  assert.equal(e.hp, cooled);
  assert.deepEqual(m.snapshot().fires, []);
  const late = foe(m, 'luchador', 0, 0, 500);
  m.tick(.1);
  assert.ok(!late.burn);
});

test('flames stick to walls but not water or empty air', () => {
  const m = at();
  const eye = x => ({ x, y:floorAt(x,0)+EYE, z:0 });
  m.lightSurface('t', eye(creekX(0)), { x:0,y:-1,z:0 });
  m.lightSurface('t', eye(0), { x:0,y:1,z:0 });
  assert.equal(m.fires.length, 0);
  m.lightSurface('t', eye(20), { x:1,y:0,z:0 });
  assert.equal(m.fires.length, 1);
  assert.ok(Math.abs(m.fires[0].x - 25.8) < .1);
  const beside = foe(m, 'luchador', 25.1, 0);
  m.tickFires();
  assert.ok(beside.burn);
  m.reset();
  assert.equal(m.fires.length, 0);
});

test('the rising flood puts out surface fires and prevents relighting', () => {
  const m = at();
  const light = () => m.lightSurface('t', { x:0,y:floorAt(0,0)+EYE,z:0 }, { x:0,y:-1,z:0 });
  m.flood = { at:0 };
  m.t = 9;
  light();
  assert.equal(m.fires.length, 1);
  m.t = 11.2;
  m.tickFires();
  assert.equal(m.fires.length, 0);
  light();
  assert.equal(m.fires.length, 0);
});

test('faster charged spark, launcher and acid rounds keep their speeds and hit at 10 Hz', () => {
  for (const [id,speed] of [['chispas',46],['trabuco',36],['acido',38]]) {
    const m = at(3,['t']), p = put(m,'t',0,8);
    p.w = id; p.slots = [id,'pistol']; p.P = L.createPlayer(p.slots); p.tokens = 3;
    const e = foe(m,'luchador',0,0,900);
    fire(m,'t',aim(p,0,p.y+EYE,0,id==='chispas' ? 'c' : undefined));
    assert.equal(m.shots[0].vz,-speed);
    for (let i=0; i<3; i++) m.tick(.1);
    assert.ok(e.hp<900,id);
    assert.equal(m.acidPools.length,id==='acido' ? 1 : 0);
  }
});

test('acid coats dry ground, burns late arrivals without stacking and wears off', () => {
  const m = at(3,['t']);
  const p = put(m,'t',0,10);
  const spill = x => m.spillAcid({x,y:floorAt(x,0)+1,z:0},p.id);
  spill(creekX(0));
  assert.equal(m.acidPools.length,0);
  spill(0); spill(.2); spill(1.5);
  assert.equal(m.snapshot({events:false}).acid.length,2);
  m.tick(.1);
  const e = foe(m,'luchador',1,0,500);
  m.tick(.1);
  assert.equal(e.hp,495);
  assert.equal(e.acid.by,p.id);
  assert.ok(m.snapshot().en[0][10]&32);
  e.x=-6;
  for(let i=0;i<22;i++) m.tick(.1);
  assert.ok(e.hp<495);
  const hp=e.hp;
  for(let i=0;i<21;i++) m.tick(.1);
  assert.equal(e.hp,hp);
  assert.deepEqual(m.snapshot().acid,[]);
  assert.equal(m.snapshot().en[0][10]&32,0);
});

test('acid leaves a splash on the first bounce and floodwater clears it', () => {
  const m=at(3,['t']), p=put(m,'t',0,4);
  p.w='acido'; p.slots=[p.w,'pistol']; p.P=L.createPlayer(p.slots); p.tokens=3;
  fire(m,'t',aim(p,0,floorAt(0,0),0));
  for(let i=0;i<4 && !m.acidPools.length;i++) m.tick(.05);
  assert.equal(m.shots[0].bounces,0);
  assert.equal(m.acidPools.length,1);
  m.flood={at:m.t-11.2};
  m.tickAcid();
  assert.equal(m.acidPools.length,0);
});

test('embedded crystals follow the server count, expire, and clear on a supercombine', () => {
  const m = at(3,['t','q']), p = put(m,'t',0,8), q = put(m,'q',4,4);
  const e = foe(m,'luchador',0,0);
  const w=L.WEAPONS.aguijon;
  m.trackNeedle(e,true,p,w);
  m.trackNeedle(q,false,p,w);
  const state = m.snapshot({events:false});
  assert.equal(state.en[0][11],1);
  assert.equal(state.pl.find(r=>r[0]==='q')[26],1);
  m.t+=3.1;
  assert.equal(m.snapshot().en[0][11],0);
  for (let i=0;i<4;i++) m.trackNeedle(e,true,p,w);
  const combined=m.snapshot();
  assert.equal(combined.en[0][11],0);
  assert.ok(combined.ev.some(r=>r[0]==='cb'));
});

test('a skewer leaves a shaft on each pierced enemy', () => {
  const m=at(3,['t']), p=put(m,'t',0,8);
  p.w='arpon'; p.slots=[p.w,'pistol']; p.P=L.createPlayer(p.slots); p.tokens=3;
  const a=foe(m,'luchador',0,4), b=foe(m,'luchador',0,0);
  fire(m,'t',aim(p,0,b.y+1,0));
  const pins=m.snapshot().ev.filter(r=>r[0]==='pin' && r[1]!=null);
  assert.deepEqual(pins.map(r=>r[1]),[a.id,b.id]);
  assert.ok(pins.every(r=>r.slice(3).every(Number.isFinite)));
});

test('close projectile impacts retain the correct launch sound for other players', () => {
  for (const id of ['trabuco','plasma','acido','clavadora']) {
    const m=at(3,['t']), p=put(m,'t',0,4);
    p.w=id; p.slots=[id,'pistol']; p.P=L.createPlayer(p.slots); p.tokens=3;
    const e=foe(m,'luchador',0,0);
    fire(m,'t',aim(p,0,e.y+1,0));
    for (let i=0;i<4;i++) m.tick(.05);
    const events=m.snapshot().ev;
    const launch=events.find(r=>r[0]==='nd' || r[0]==='rk');
    assert.equal(L.WEAPON_IDS[launch[3]],id);
    if (id==='plasma') assert.ok(events.some(r=>r[0]==='ion'));
  }
});
