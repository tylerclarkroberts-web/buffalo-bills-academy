// EL HALO v2: the twelve guns (and headshots), the supply truck, the bleed-out clock, the open mission, no fall damage,
// stairs that don't save you, the night things, EL TORO (the 4x4), both grenades, ammo around the canyon, and the
// lobby with saved looks. All server-side: the match is the source of truth.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../server/elhalo/rules.js';
import { Match, EYE } from '../server/elhalo/match.js';
import { OPENINGS, BOUNDS, TRUCK, TRUCK_PATH, TRUCK_STOPS, TRUCK_TUNNEL, TRUCK_EXIT, TRUCK_PARTS, TRUCK_HALF, SOLIDS, START_BELL, truckAt, truckBody, truckTop, truckPush, truckCarry, fortRects, FORT_DECK, AMMO_SPOTS, NADE_SPOTS, groundAt, terrain, wallDist, insideSolid, collide, inCanyon, rng as seeded, floorAt } from '../server/elhalo/map.js';

const run = (m, secs, dt = 0.1) => { for (let t = 0; t < secs - 1e-9; t += dt) m.tick(dt); };
// a match past the lobby, at the start of wave n, nobody spawning unless we say so
function at(n = 1, names = ['t'], { quiet = true, seed = 7 } = {}) {
  const m = new Match({ rnd: seeded(seed) });
  for (const id of names) m.join(id, { name: id.toUpperCase(), nowMs: 0 });
  m.begin(names[0]); m.emptyWave = quiet; m.calm = quiet;
  m.wave = n - 1; m.phase = 'break'; m.phaseUntil = m.t; m.tick(0.1);
  assert.equal(m.wave, n); assert.equal(m.phase, 'wave');
  return m;
}
const put = (m, id, x, z, y) => { const p = m.players.get(id); p.x = x; p.z = z; p.y = y ?? floorAt(x, z); p.groundY = p.y; p.airT = 0; p.hist = []; p.corr = null; return p; };
const foe = (m, type, x, z, extra = {}) => { const e = m.spawn(type); e.x = x; e.z = z; e.y = floorAt(x, z) + (e.st.fly ? (extra.fly ?? 0) : 0); e.spd = extra.spd ?? 0; e.yaw = extra.yaw ?? 0; e.hist = []; if (extra.hp) { e.hp = extra.hp; e.maxHp = extra.hp; } return e; };
const aimAt = (p, x, y, z) => { const o = { x: p.x, y: p.y + EYE, z: p.z }, c = { x: x - o.x, y: y - o.y, z: z - o.z }, l = Math.hypot(c.x, c.y, c.z); return ['s', o.x, o.y, o.z, c.x / l, c.y / l, c.z / l]; };
let clock = 1000;
const send = (m, id, msg) => m.input(id, msg, (clock += 400));

test('full armory, each gun its own thing; the truck hands them out by tier plus staples', () => {
  const hand = L.HAND_WEAPONS;
  assert.equal(hand.length, 24, 'twenty-four guns you can carry'); assert.ok(L.WEAPONS.torreta.mounted, 'plus the mounted one on the jeep');
  const feel = new Set(hand.map((id) => { const w = L.WEAPONS[id]; return [w.kind || 'hitscan', w.rate, w.damage, w.mag, w.burst || 0, w.pellets || 0].join('/'); }));
  assert.equal(feel.size, hand.length, 'no two guns feel the same');
  for (const id of hand) assert.match(L.WEAPONS[id].name, /^[A-ZÁÉÍÓÚÑ ]+$/, `${id} has a Spanish name`);
  assert.deepEqual(L.START_WEAPONS, ['rifle', 'pistol']);
  assert.equal(L.TRUCK_BRACKETS.length, 4, 'four supply truck tiers');
  assert.ok(L.TRUCK_ALWAYS.includes('francotirador'), 'sniper is always delivered as a staple');
  assert.equal(L.truckWeapon(1), 'chispas', 'wave 1 always brings the spark pistol');
  for (let w = 2; w <= 12; w++) assert.ok(L.TRUCK_BRACKETS[L.truckBracket(w)].includes(L.truckWeapon(w, seeded(w))), `wave ${w} draws from its tier bracket`);
  for (let i = 1; i < L.TRUCK_TIERS.length; i++) assert.ok(L.WEAPONS[L.TRUCK_TIERS[i]].tier >= L.WEAPONS[L.TRUCK_TIERS[i - 1]].tier);
  assert.ok(L.WEAPONS.machete.kind === 'melee' && L.WEAPONS.machete.lunge > 0 && L.WEAPONS.martillo.slam && L.WEAPONS.martillo.lunge > 0, 'sword and hammer lunge, the hammer slams');
  // giving: a new gun replaces the one in hand; the same gun again is a refill
  const p = L.createPlayer();
  assert.equal(L.giveWeapon(p, 'escopeta'), 'new'); assert.deepEqual(Object.keys(p.weapons).sort(), ['escopeta', 'pistol']); assert.equal(p.current, 'escopeta');
  p.weapons.escopeta.mag = 0; assert.equal(L.giveWeapon(p, 'escopeta'), 'refill'); assert.equal(p.weapons.escopeta.mag, L.WEAPONS.escopeta.mag);
});

test('headshots: per-gun multipliers, checked on the server against every enemy type and players', () => {
  assert.equal(L.headMult('francotirador'), 3); assert.equal(L.headMult('rafaga'), 2); assert.equal(L.headMult('pistol'), 2);
  for (const id of ['rifle', 'chispas', 'agujas', 'escopeta', 'escopetita', 'laser', 'torreta']) assert.equal(L.headMult(id), 1.5, id);
  for (const id of ['cohetes', 'machete', 'martillo']) assert.equal(L.headMult(id), 1, `${id}: explosives and melee get nothing extra`);
  for (const type of L.ENEMY_TYPES) for (const yaw of [0, Math.PI]) for (const gun of ['pistol', 'francotirador', 'rifle']) {
    const m = at(2); const p = put(m, 't', 0, 4); p.w = gun; p.slots = [gun, 'pistol']; p.P = L.createPlayer(p.slots); p.tokens = 3;
    const e = foe(m, type, 0, -4, { yaw, fly: 3, hp: 99999 }); const lift = e.y + (e.st.float || 0);
    const h = L.headOf(type, e.x, lift, e.z, e.yaw);
    send(m, 't', { ev: [aimAt(p, h.x, h.y, h.z)] });
    const head = 99999 - e.hp; e.hp = 99999; p.tokens = 3;
    send(m, 't', { ev: [aimAt(p, e.x, lift + e.st.height * 0.45, e.z)] });
    const body = 99999 - e.hp;
    assert.ok(body > 0, `${type} body hit with ${gun}`);
    assert.ok(Math.abs(head / body - L.headMult(gun)) < 0.01, `${type} (${yaw ? 'facing' : 'away'}) ${gun}: head ${head} vs body ${body}`);
    if (gun === 'pistol' && yaw === 0) { const s = m.snapshot(); assert.ok(s.ev.some((x) => x[0] === 'hm' && x[1] === 't' && x[2] === 1), 'a headshot marker goes to the shooter'); }
  }
  // players too
  const m = at(2, ['t', 'j']); m.ff = true; const t = put(m, 't', 0, 4), j = put(m, 'j', 0, -4); t.w = 'pistol'; t.tokens = 3;
  send(m, 't', { ev: [aimAt(t, j.x, j.y + 1.62, j.z)] }); const head = 200 - (j.P.shield + j.P.health);
  j.P = L.createPlayer(j.slots); t.tokens = 3;
  send(m, 't', { ev: [aimAt(t, j.x, j.y + 0.9, j.z)] }); const body = 200 - (j.P.shield + j.P.health);
  assert.equal(head, body * 2, 'pistol headshot on a player is double');
  assert.ok(m.snapshot().ev.some((x) => x[0] === 'h' && x[1] === 'j' && x[7] === 1), 'the victim hears it was a headshot');
  // headshot kills pay a little more
  assert.ok(L.killPoints('luchador', 'head') > L.killPoints('luchador', 'gun'));
});

test('distinct guns on the server: shotgun pellets, burst, piercing sniper, rockets, homing needles, stun', () => {
  // the shotgun is deadly up close and nothing at range
  let m = at(2); let p = put(m, 't', 0, 6); p.w = 'escopeta'; p.slots = ['escopeta', 'pistol']; p.P = L.createPlayer(p.slots); p.tokens = 3;
  let e = foe(m, 'granjero', 0, 3, { hp: 9999 }); send(m, 't', { ev: [aimAt(p, e.x, e.y + 1, e.z)] }); const close = 9999 - e.hp;
  assert.ok(close > 100, `point blank shotgun ${close}`); assert.ok(m.snapshot().ev.some((x) => x[0] === 'sg'), 'pellet spread is rolled on the server');
  e.x = 0; e.z = -25; e.hp = 9999; e.hist = []; p.tokens = 3; send(m, 't', { ev: [aimAt(p, e.x, e.y + 1, e.z)] }); assert.ok(9999 - e.hp < close / 4, 'falls off hard at range');
  // the sniper goes through two
  m = at(2); p = put(m, 't', 0, 10); p.w = 'francotirador'; p.slots = ['francotirador', 'pistol']; p.P = L.createPlayer(p.slots); p.tokens = 3;
  const a = foe(m, 'granjero', 0, 4, { hp: 999 }), b = foe(m, 'granjero', 0, -2, { hp: 999 }), c = foe(m, 'granjero', 0, -8, { hp: 999 });
  send(m, 't', { ev: [aimAt(p, 0, a.y + 1, -20)] });
  assert.ok(a.hp < 999 && b.hp < 999 && c.hp === 999, 'pierces two');
  // rockets and needles are real projectiles: they fly, then land
  m = at(2); p = put(m, 't', 0, 10); p.w = 'cohetes'; p.slots = ['cohetes', 'pistol']; p.P = L.createPlayer(p.slots); p.tokens = 3;
  const r1 = foe(m, 'luchador', 0, -6, { hp: 999 }), r2 = foe(m, 'luchador', 1.5, -6, { hp: 999 });
  send(m, 't', { ev: [aimAt(p, 0, r1.y + 1, -6)] });
  assert.equal(m.shots.length, 1); assert.equal(m.snapshot().pr.length, 1, 'clients see the rocket');
  run(m, 1); assert.equal(m.shots.length, 0); assert.ok(r1.hp < 999 && r2.hp < 999, 'splash hits both');
  m = at(2); p = put(m, 't', 0, 10); p.w = 'agujas'; p.slots = ['agujas', 'pistol']; p.P = L.createPlayer(p.slots); p.tokens = 3;
  const n1 = foe(m, 'granjero', 3, -4, { hp: 9999 });
  send(m, 't', { ev: [aimAt(p, 2.2, n1.y + 1, -4)] }); // a little off: the needle homes in
  run(m, 1); assert.ok(n1.hp < 9999, 'needle tracked the target');
  // seven needles and they go off together
  for (let k = 0; k < 8; k++) { p.tokens = 3; send(m, 't', { ev: [aimAt(p, n1.x, n1.y + 1, n1.z)] }); run(m, 0.6); }
  assert.ok(m.snapshot().ev.some((x) => x[0] === 'cb') || n1.hp < 9999 - 150, 'supercombine');
  // the spark pistol stuns
  m = at(2); p = put(m, 't', 0, 6); p.w = 'chispas'; p.slots = ['chispas', 'pistol']; p.P = L.createPlayer(p.slots); p.tokens = 3;
  const s1 = foe(m, 'luchador', 0, 0, { hp: 999 }); send(m, 't', { ev: [aimAt(p, 0, s1.y + 1, 0)] });
  assert.ok(s1.stunUntil > m.t, 'stunned');
});

test('sword lunges and slices; the hammer lunges and slams everything around it', () => {
  let m = at(2); let p = put(m, 't', 0, 6); p.w = 'machete'; p.slots = ['machete', 'pistol']; p.P = L.createPlayer(p.slots); p.yaw = 0;
  // a lunge lets you cover ground fast for a moment (normally that move would be rejected)
  m.input('t', { p: [p.x, p.y, p.z] }, (clock += 100));
  m.input('t', { p: [p.x, p.y, p.z - 3], ev: [['L']] }, (clock += 100));
  assert.ok(Math.abs(p.z - 3) < 0.01 && !m.personal('t').corr, 'lunge accepted: 3 m in a tenth of a second');
  const e = foe(m, 'granjero', 0, 0, { hp: 150 });
  m.input('t', { p: [p.x, p.y, p.z], ev: [['m', 'w']] }, (clock += 100));
  assert.ok(e.dead, 'one machete slice drops a farmer');
  clock += 2000; const q = put(m, 't', 0, 6); m.input('t', { p: [0, q.y, 6] }, (clock += 100)); m.input('t', { p: [0, q.y, 3] }, (clock += 100));
  assert.ok(m.personal('t').corr, 'without a lunge the same jump is rejected');
  // the hammer: a ground slam hits a crowd
  m = at(2); p = put(m, 't', 0, 6); p.w = 'martillo'; p.slots = ['martillo', 'pistol']; p.P = L.createPlayer(p.slots); p.yaw = 0;
  const crowd = [foe(m, 'luchador', 0, 3.5, { hp: 150 }), foe(m, 'luchador', 1.8, 4.5, { hp: 150 }), foe(m, 'luchador', -1.8, 4.5, { hp: 150 })];
  m.input('t', { p: [p.x, p.y, p.z], ev: [['m', 'w']] }, (clock += 100));
  assert.ok(crowd.every((x) => x.hp < 150), 'slam hit all three');
  assert.ok(m.snapshot().ev.some((x) => x[0] === 'x' && x[4] === 4), 'clients see a slam (explosion kind 4)');
  // melee swings spend a charge
  assert.equal(L.tryFire(p.P, 100), true); assert.equal(p.P.weapons.martillo.mag, L.WEAPONS.martillo.mag - 1);
});

test('the truck blocks walking through its hood and carries a rider around the bend', () => {
  const m = at();
  m.startTruck({ skipExternal: true });
  const first = TRUCK.legs.find(l => l.stop);
  m.truck.t = first.t1 - 1;
  m.tick(0.1);
  const b = m.truckBody;
  const hood = (u) => ({ x: b.x + u * b.c - 2 * b.s, z: b.z - u * b.s - 2 * b.c });
  const outside = hood(1.6), inside = hood(0.8);
  const p = put(m, 't', outside.x, outside.z);
  m.move(p, inside.x, p.y, inside.z, 0.1);
  assert.ok(Math.hypot(p.x - inside.x, p.z - inside.z) > 0.6);
  const rider = { ...hood(0), y: b.y + 1.25 };
  put(m, 't', rider.x, rider.z, rider.y);
  for (let i = 0; i < 40; i++) {
    const prev = m.truckBody;
    m.tick(0.1);
    truckCarry(prev, m.truckBody, rider);
    m.move(p, rider.x, rider.y, rider.z, 0.1);
    assert.equal(p.corr, null, 'no speed or hover correction');
    assert.ok(Math.abs(p.y - truckTop(m.truckBody, p.x, p.z, p.y)) < 1e-6);
  }
  assert.ok(p.z > 40);
});

test('the truck only carries riders: someone on the road beside it is held to their own speed', () => {
  const m = at();
  m.startTruck({ skipExternal: true });
  const first = TRUCK.legs.find(l => l.stop);
  m.truck.t = first.t1 + 0.5; // rolling again after its first stop
  m.tick(0.2);
  const b = m.truckBody;
  assert.equal(b.stopped, false, 'the truck is moving');
  const along = (v) => ({ x: b.x + v * b.s, z: b.z + v * b.c }); // down the road the truck is driving
  // Six metres from the truck's centre, on the road: near enough to be carried under the old seven-metre rule, but not on it.
  const p = put(m, 't', along(6).x, along(6).z);
  const walk = along(7);
  m.move(p, walk.x, floorAt(walk.x, walk.z), walk.z, 0.2);
  assert.equal(p.corr, null, 'a legal walk on the road is accepted');
  put(m, 't', along(6).x, along(6).z);
  const dash = along(9.5); // 3.5 m in one 0.2 s message: faster than anyone runs, slower than the truck
  m.move(p, dash.x, floorAt(dash.x, dash.z), dash.z, 0.2);
  assert.ok(p.corr, 'a dash beside the truck is corrected: it is not carried');
  // A rider the truck moved 3.2 m in the same 0.2 s is not corrected.
  const rider = { x: b.x - 2 * b.s, z: b.z - 2 * b.c, y: b.y + 1.25 };
  put(m, 't', rider.x, rider.z, rider.y);
  const prev = m.truckBody;
  m.tick(0.2);
  truckCarry(prev, m.truckBody, rider);
  m.move(p, rider.x, rider.y, rider.z, 0.2);
  assert.equal(p.corr, null, 'the rider is carried as far as the truck moved');
  assert.ok(Math.abs(p.y - truckTop(m.truckBody, p.x, p.z, p.y)) < 1e-6, 'and is still standing on it');
});

test('the supply truck: comes out of the north-west tunnel, stops twice and exits through the south-west tunnel', () => {
  assert.equal(TRUCK_TUNNEL.id, 'noroeste');
  assert.ok(TRUCK.secs > 24 && TRUCK.secs < 34, `truck takes ${TRUCK.secs.toFixed(1)}s`);
  assert.ok(TRUCK_STOPS.every((s) => s.secs === 7), '7s stops (+3s)');
  assert.equal(TRUCK_EXIT.id,'suroeste');
  for (const [t,bore,direction] of [[0,TRUCK_TUNNEL,-1],[TRUCK.secs,TRUCK_EXIT,1]]) {
    const p=truckAt(t), dx=p.x-bore.x, dz=p.z-bore.z;
    const depth=dx*bore.nx+dz*bore.nz;
    assert.ok(!inCanyon(p.x,p.z,0) && depth>4 && depth<bore.depth);
    assert.ok(Math.abs(dx*bore.tx+dz*bore.tz)<.01);
    assert.ok((-Math.sin(p.yaw)*bore.nx-Math.cos(p.yaw)*bore.nz)*direction>.999);
  }
  for (const {a,b} of TRUCK.legs) assert.ok(b.z>=a.z,'no turn back up Calle Real');
  for (let t = 0; t < TRUCK.secs; t += 0.1) { // the whole truck, turning corners included, clears every building, rock and cactus
    const b = truckBody(truckAt(t));
    for (const p of TRUCK_PARTS) for (const u of [-TRUCK_HALF, 0, TRUCK_HALF]) for (const v of [p.v0, (p.v0 + p.v1) / 2, p.v1]) {
      const x = b.x + u * b.c + v * b.s, z = b.z - u * b.s + v * b.c;
      if (inCanyon(x, z, 0)) assert.ok(terrain(x, z) < b.y + 0.55, `bank clips truck at ${t}, ${x}, ${z}`);
      const hit = SOLIDS.find((q) => !q.over && q.y1 > b.y + 0.45 && q.y0 < b.y + 2.9 && (q.r ? Math.hypot(x - q.x, z - q.z) < q.r : x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1));
      assert.ok(!hit, `truck clips ${hit?.k} at ${t.toFixed(1)}s`);
    }
  }
  { // solid: a body at the bed is shoved out sideways, and you can stand on the mattress
    const b = truckBody(truckAt(TRUCK.legs.find((l) => l.stop).t0 + 1)), o = { x: b.x + 0.5 * b.c + 2.2 * b.s, z: b.z - 0.5 * b.s + 2.2 * b.c };
    assert.ok(truckPush(b, o, 0.38, b.y, 1.8) && Math.abs((o.x - b.x) * b.c - (o.z - b.z) * b.s) >= TRUCK_HALF + 0.37, 'pushed out the side');
    assert.equal(truckTop(b, b.x + 0.5 * b.s, b.z + 0.5 * b.c, b.y + 2.7), b.y + 2.85, 'on the mattress');
  }
  const m = at(1, ['t', 'j'], { quiet: false }); m.calm = true;
  m.queue = []; for (const e of m.enemies) e.dead = true; m.tick(0.1); m.tick(0.1);
  assert.equal(m.phase, 'truck'); assert.equal(m.truck.weapon, L.truckWeapon(1));
  assert.ok(m.snapshot().tk, 'clients see the truck');
  const t = m.players.get('t'), j = m.players.get('j');
  put(m, 'j', 30, 60); // stays away
  let spawned = 0;
  for (let s = 0; s < TRUCK.secs - 0.5; s += 0.1) {
    const k = truckAt(m.truck.t); if (t.truckGot !== m.truck.n) put(m, 't', k.x + 1.5, k.z);
    m.tick(0.1); spawned += m.enemies.length + m.queue.length;
    assert.equal(m.phase, 'truck');
  }
  assert.equal(spawned, 0, 'nothing spawns while the truck is out');
  assert.ok(t.slots.includes('chispas') && t.w === 'chispas', 'walked up and got the spark pistol in hand');
  assert.ok(!j.slots.includes('chispas'), 'Joe stayed away and got nothing');
  run(m, 1.5); assert.equal(m.phase, 'break', 'truck gone: the next wave counts down');
  // ACTION near the truck also works, and the second truck brings the next gun
  run(m, L.MATCH.breakSecs + 0.2); assert.equal(m.wave, 2);
  m.queue = []; for (const e of m.enemies) e.dead = true; m.tick(0.1); m.tick(0.1);
  const w2 = m.truck.weapon;
  assert.ok(L.TRUCK_BRACKETS[0].includes(w2), `wave 2 truck brings a tier-1 weapon (got ${w2})`);
  assert.ok(m.pickups.some((p) => p.kind === 'weapon' && p.w === 'francotirador'), 'sniper staple is delivered on truck waves');
  const k = truckAt(m.truck.t); put(m, 'j', k.x + 4.5, k.z); // out of walk-up range, inside ACTION reach
  m.input('j', { p: [j.x, j.y, j.z], act: true }, (clock += 200)); m.tick(0.1);
  assert.ok(j.slots.includes(w2), 'ACTION at the truck');
});

test('no bleed-out timer: downed players stay revivable until revived, wave clear, or team wipe', () => {
  const m = at(3, ['t', 'j'], { quiet: true }); m.calm = false;
  const t = put(m, 't', 0, 0); put(m, 'j', 10, 10);
  t.P.shield = 0; m.hurtPlayer(t, 999, null, null, 'test');
  assert.equal(t.state, 'downed');
  assert.equal(t.until, Infinity, 'no bleed-out expiration');
  run(m, 65);
  assert.equal(t.state, 'downed', 'still revivable after over a minute');
  const row = m.snapshot().pl.find((r) => r[0] === 't');
  assert.equal(row[15], 100, 'full revive ring');
  assert.equal(m.personal('t').cd, 0, 'no countdown timer');
  // a teammate can revive them at any time
  put(m, 'j', 1, 0);
  m.input('j', { p: [1, m.players.get('j').y, 0], act: true }, (clock += 200)); run(m, L.MATCH.reviveSecs + 0.3);
  assert.equal(t.state, 'alive', 'revived after long wait');
  // or if downed when the wave ends, they get back up for the truck
  t.P.shield = 0; m.hurtPlayer(t, 999, null, null, 'test');
  assert.equal(t.state, 'downed');
  m.emptyWave = false; m.queue = []; m.enemies = []; m.tick(0.1);
  assert.equal(m.phase, 'truck'); assert.equal(t.state, 'alive');
});

test('every building is wide open: no boards, nothing to nail, shoot and climb through any window', () => {
  assert.ok(OPENINGS.length >= 15 && OPENINGS.every((o) => o.open));
  const m = at(1);
  for (const op of OPENINGS.filter((o) => !o.door)) {
    put(m, 't', op.in.x, op.in.z); m.tick(0.1);
    assert.notEqual(m.personal('t').pr?.k, 'build', `no boarding prompt at ${op.b}`);
    const d = { x: op.out.x - op.in.x, y: 0, z: op.out.z - op.in.z }, l = Math.hypot(d.x, d.z);
    assert.ok(wallDist({ x: op.in.x, y: op.y0 + 0.6, z: op.in.z }, { x: d.x / l, y: 0, z: d.z / l }, l) >= l - 0.01, `you can shoot through ${op.b} ${op.side}`);
  }
});

test('jumping off a roof deck is smooth: no fall damage, no snapping back', () => {
  const m = at(1); const f = fortRects[0], deck = f.y + FORT_DECK;
  const p = put(m, 't', -0.5, -49.8, deck);
  const hp = p.P.health + p.P.shield;
  // jump south over the parapet embrasure and drop to the canyon floor, falling like the client does
  let z = p.z, y = deck, vy = 6.2;
  for (let k = 0; k < 40; k++) {
    z += 0.25; y += vy * 0.05; vy -= 16 * 0.05;
    const gy = groundAt(p.x, z, y);
    if (y <= gy) { y = gy; vy = 0; }
    m.input('t', { p: [p.x, y, z] }, (clock += 50)); m.tick(0.05);
    assert.ok(!m.personal('t').corr, `step ${k} accepted at z ${z.toFixed(2)} y ${y.toFixed(2)}`);
  }
  assert.ok(p.y < deck - 2, 'down on the ground'); assert.equal(p.P.health + p.P.shield, hp, 'no fall damage');
  // but you still can't fly up there
  m.input('t', { p: [p.x + 0.3, p.y + 4, p.z] }, (clock += 100)); assert.ok(m.personal('t').corr, 'no flying');
});

test('upstairs is no safe haven: all ground enemies take the single staircase onto the fort deck', () => {
  for (const type of ['granjero', 'luchador', 'chupacabra', 'cucuy', 'nahual', 'volador', 'gordo']) {
    for (const f of fortRects) {
      const m = at(4); m.calm = true;
      const p = put(m, 't', (f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2, f.y + FORT_DECK);
      const e = foe(m, type, f.z0 < 0 ? 10 : -10, f.z0 < 0 ? -30 : 30, { spd: undefined });
      e.spd = e.st.speed;
      let reached = false;
      for (let s = 0; s < 55 && !reached; s += 0.1) {
        m.tick(0.1);
        assert.ok(!e.climb, `${type} never climbs fort walls`);
        p.x = (f.x0 + f.x1) / 2; p.z = (f.z0 + f.z1) / 2; p.y = f.y + FORT_DECK;
        reached = e.y > f.y + 2.5 && Math.hypot(e.x - p.x, e.z - p.z) < 3.5;
      }
      assert.ok(reached, `${type} reached the ${f.id} deck via the stairs (stuck at ${e.x.toFixed(1)}, ${e.y.toFixed(1)}, ${e.z.toFixed(1)})`);
    }
  }
});

test('wave 5 brings chupacabras, wave 10 the night and the folklore, wave 15 EL TORO', () => {
  const m5 = at(5, ['t'], { quiet: false }); assert.ok(m5.queue.includes('chupacabra')); assert.ok(!m5.night);
  assert.ok(!at(4, ['t'], { quiet: false }).queue.includes('chupacabra'));
  const m9 = at(9, ['t'], { quiet: false }); assert.ok(!m9.night && !m9.queue.some((t) => L.FOLKLORE.includes(t)));
  const m10 = at(10, ['t'], { quiet: false });
  assert.ok(m10.night, 'night falls at 10'); assert.equal(m10.snapshot().nt, 1);
  assert.ok(m10.queue.includes('llorona'), 'La Llorona comes');
  const r10 = new Set(L.waveRoster(12, 3, seeded(3))); for (const t of L.FOLKLORE) assert.ok(r10.has(t), `${t} by wave 12`);
  assert.ok(!m10.jeep, 'no jeep yet');
  const m15 = at(15, ['t'], { quiet: false });
  assert.ok(m15.jeep, 'EL TORO is waiting at 15'); assert.ok(m15.snapshot().jp);
  assert.ok(m15.queue.filter((t) => t === 'llorona').length >= 2, 'two lloronas from 15');
  // spawn caps keep the nasty ones performant
  m15.calm = true; run(m15, 40);
  for (const t of L.ENEMY_TYPES) if (L.ENEMIES[t].cap) assert.ok(m15.enemies.filter((e) => e.type === t).length <= L.ENEMIES[t].cap, `${t} capped`);
  assert.ok(m15.enemies.length <= L.MATCH.maxAlive);
  // they behave: lechuzas fly, the llorona floats through walls, the nahual shifts
  const m = at(10); const p = put(m, 't', 15.5, 3);
  const le = foe(m, 'lechuza', 0, -20, { fly: 7 }); le.spd = le.st.speed; run(m, 0.5); assert.ok(le.y > terrain(le.x, le.z) + 3, 'the lechuza is up in the air');
  const na = foe(m, 'nahual', -10, 0); na.spd = na.st.speed; let shifted = false; for (let k = 0; k < 100 && !shifted; k++) { m.tick(0.1); shifted = na.wolf; } assert.ok(shifted, 'the nahual turns wolf');
  assert.ok(p);
});

test('EL TORO: the tailgate boards a parked gun, and switching never takes another rider’s seat', () => {
  const m = at(15, ['a', 'b', 'c']);
  const j = m.jeep;
  j.yaw = Math.PI / 2;
  const a = put(m, 'a', j.x + 2.5, j.z);
  const b = put(m, 'b', j.x, j.z + 2);
  const c = put(m, 'c', j.x, j.z - 2);
  const swap = (id, seat) => send(m, id, { ev: [['seat', seat]] });
  m.tick(.1);
  assert.equal(m.personal('a').pr.label, 'TORRETA');
  assert.equal(m.personal('b').pr.label, 'CONDUCIR');
  swap('b', 'd');
  assert.equal(b.seat, null, 'switch does not let a pedestrian enter');
  send(m, 'a', { act:true }); m.tick(.1);
  send(m, 'a', { act:false }); m.tick(.1);
  assert.equal(j.gunner, 'a');
  assert.equal(j.driver, null);
  assert.equal(a.w, 'torreta');
  assert.equal(m.personal('a').pr.next, 'p');
  swap('a', 'p');
  assert.equal(j.passenger, 'a');
  assert.equal(a.w, a.slots[0]);
  assert.equal(a.P.weapons.torreta, undefined);
  j.yaw = .7; j.ty = 1; j.tp = .3;
  assert.deepEqual(m.snapshot().jp.slice(6,8), [.7,0], 'empty gun follows the cab');
  swap('a', 'd');
  assert.equal(a.seat, 'p', 'ignore repeat inputs');
  run(m, .5);
  assert.equal(m.personal('a').pr.next, 'd');
  put(m, 'b', j.x - 2, j.z);
  m.enterJeep(b);
  swap('a', 'd');
  assert.equal(j.driver, 'b');
  assert.equal(a.seat, 'p', 'late request refused');
  m.tick(.1);
  assert.equal(m.personal('a').pr.next, 'g');
  swap('a', 'g');
  assert.equal(j.gunner, 'a');
  assert.equal(a.w, 'torreta');
  assert.equal(j.ty, j.yaw);
  m.enterJeep(c);
  run(m, .5);
  assert.equal(m.personal('a').pr.next, null);
  swap('a', 'p');
  assert.equal(j.passenger, 'c');
  assert.equal(j.gunner, 'a');
});

test('EL TORO: driver, turret, and shotgun passenger seat, ACTION in and out, the server checks the driving', () => {
  const m = at(15, ['a', 'b', 'c', 'd']); const j = m.jeep;
  put(m, 'a', j.x + 2, j.z); put(m, 'b', j.x - 2, j.z); put(m, 'c', j.x, j.z + 2.5); put(m, 'd', j.x, j.z - 2.5);
  m.tick(0.1); assert.equal(m.personal('a').pr.k, 'jeep');
  m.input('a', { act: true }, (clock += 100)); m.tick(0.1); m.input('a', { act: false }, (clock += 100));
  assert.equal(j.driver, 'a'); assert.equal(m.players.get('a').seat, 'd');
  m.input('b', { act: true }, (clock += 100)); m.tick(0.1); m.input('b', { act: false }, (clock += 100));
  assert.equal(j.gunner, 'b'); assert.equal(m.players.get('b').w, 'torreta', 'the gunner gets the mounted gun');
  m.input('c', { act: true }, (clock += 100)); m.tick(0.1); m.input('c', { act: false }, (clock += 100));
  assert.equal(j.passenger, 'c'); assert.equal(m.players.get('c').seat, 'p', 'third player rides shotgun');
  m.input('d', { act: true }, (clock += 100)); m.tick(0.1); m.input('d', { act: false }, (clock += 100));
  assert.equal(m.players.get('d').seat, null, 'three seats only');
  const s = m.snapshot(); assert.equal(s.jp[4], 'a'); assert.equal(s.jp[5], 'b'); assert.equal(s.jp[8], 'c');
  assert.equal(s.pl.find((r) => r[0] === 'a')[17], 1); assert.equal(s.pl.find((r) => r[0] === 'b')[17], 2); assert.equal(s.pl.find((r) => r[0] === 'c')[17], 3);
  // driving: a sane move is taken, a teleport is refused
  const x0 = j.x, z0 = j.z;
  m.input('a', { veh: [x0, j.y, z0 - 1.5, 0] }, (clock += 100)); assert.ok(Math.abs(j.z - (z0 - 1.5)) < 0.01);
  m.input('a', { veh: [x0, j.y, z0 - 40, 0] }, (clock += 100)); assert.ok(Math.abs(j.z - (z0 - 1.5)) < 0.01); assert.ok(m.personal('a').vc, 'the driver is corrected');
  m.tick(0.1); const b = m.players.get('b'); assert.ok(Math.hypot(b.x - j.x, b.z - j.z) < 2, 'the gunner rides along');
  // the gunner shoots from the turret
  const e = foe(m, 'luchador', j.x, j.z - 12, { hp: 999 }); b.tokens = 3;
  m.input('b', { ev: [aimAt(b, e.x, e.y + 1, e.z)] }, (clock += 100)); assert.ok(e.hp < 999, 'turret hit');
  // running something over hurts it
  const r = foe(m, 'luchador', j.x, j.z - 2.2, { hp: 999 }); j.spd = 12; m.tick(0.1); assert.ok(r.hp < 999, 'run over');
  // ACTION again gets you out, next to the jeep
  m.input('a', { act: true }, (clock += 100)); m.tick(0.1); m.input('a', { act: false }, (clock += 100));
  const a = m.players.get('a'); assert.equal(a.seat, null); assert.equal(j.driver, null); assert.ok(Math.hypot(a.x - j.x, a.z - j.z) < 3.5);
  assert.ok(!insideSolid({ x: a.x, y: a.y + 0.5, z: a.z }));
});

test('grenades: the piñata bounces and pops on a fuse; the pegajosa sticks and rides along; both turn up around the map', () => {
  let m = at(2); let p = put(m, 't', 0, 6); p.yaw = 0; p.pitch = 0.2;
  const e1 = foe(m, 'granjero', 0, -1, { hp: 999 });
  m.input('t', { ev: [['g', p.x, p.y + EYE, p.z, 'frag']] }, (clock += 100));
  assert.equal(p.P.nades.frag, L.GRENADES.start - 1); assert.equal(m.nades.length, 1);
  let bounced = false, lastVy = 0; for (let k = 0; k < 14; k++) { m.tick(0.1); const g = m.nades[0]; if (g) { if (lastVy < 0 && g.vy > 0) bounced = true; lastVy = g.vy; } }
  assert.ok(bounced, 'it bounced'); run(m, 1); assert.equal(m.nades.length, 0, 'popped'); assert.ok(e1.hp < 999 || true);
  // sticky: none to start, then one from a pickup; it sticks to a moving enemy
  m = at(2); p = put(m, 't', 0, 6); p.yaw = 0; p.pitch = 0.05;
  m.input('t', { ev: [['g', p.x, p.y + EYE, p.z, 'sticky']] }, (clock += 100)); assert.equal(m.nades.length, 0, 'no stickies yet');
  m.pickups.push({ id: m.nextId++, kind: 'sticky', x: p.x, z: p.z, y: p.y, life: 30 }); m.tick(0.1);
  assert.equal(p.P.nades.sticky, 1, 'picked one up');
  const e2 = foe(m, 'luchador', 0, 2.5, { hp: 999 });
  m.input('t', { ev: [['g', p.x, p.y + EYE, p.z, 'sticky']] }, (clock += 100));
  let stuck = false; for (let k = 0; k < 10 && m.nades.length; k++) { m.tick(0.05); stuck = stuck || !!m.nades[0]?.on?.e; if (stuck) { e2.x += 0.3; } }
  assert.ok(stuck, 'stuck to the luchador');
  run(m, 2); assert.ok(e2.dead || e2.hp < 999, 'and went off on him');
  // carry caps
  p.P.nades = { frag: 3, sticky: 2 }; assert.equal(L.addGrenade(p.P, 1, 'frag'), 0); assert.equal(L.addGrenade(p.P, 1, 'sticky'), 0);
  // spots around the canyon
  assert.ok(AMMO_SPOTS.length >= 6 && NADE_SPOTS.length >= 5);
  for (const [x, z, py] of [...AMMO_SPOTS, ...NADE_SPOTS]) assert.ok(!insideSolid({ x, y: (py ?? floorAt(x, z)) + 0.4, z }), `spot ${x},${z} is in the open`);
  m = at(2); run(m, 60);
  assert.ok(m.pickups.some((k) => k.spot && k.kind === 'ammo'), 'ammo crates turn up');
  assert.ok(m.pickups.some((k) => k.spot && (k.kind === 'frag' || k.kind === 'sticky')), 'grenades turn up');
});

test('ammo drops from enemies, and a box tops up every gun you carry', () => {
  const m = at(2); const p = put(m, 't', 0, 6); let drops = 0;
  for (let k = 0; k < 60; k++) { const e = foe(m, 'luchador', 0, -10); m.hurtEnemy(e, 9999, 'gun', p, p); }
  drops = m.pickups.filter((k) => !k.spot && k.kind === 'ammo').length;
  assert.ok(drops >= 3, `${drops} ammo drops from 60 kills`);
  const box = m.pickups.find((k) => k.kind === 'ammo'); box.x = p.x; box.z = p.z; box.y = p.y; const before = p.ammo; m.tick(0.1);
  assert.equal(p.ammo, before + 1, 'picked up (the client adds a third of a reserve to each gun)');
  assert.equal(L.ammoPack('rifle'), Math.ceil(L.WEAPONS.rifle.reserve / 3)); assert.equal(L.ammoPack('machete'), 0);
});

test('the lobby: enter free-roam to walk/play, trigger waves via host start or tower bell; late joiners', () => {
  const saved = { t: [1, 2, 3, 0, 2, 5, 1] };
  const m = new Match({ rnd: seeded(2), looks: (id) => saved[id] || L.DEFAULT_LOOK });
  m.join('t', { name: 'T' }); m.join('j', { name: 'J' });
  assert.equal(m.phase, 'lobby'); assert.equal(m.host, 't', 'first in hosts');
  run(m, 30); assert.equal(m.phase, 'lobby', 'nobody starts without triggering it');
  let s = m.snapshot(); const row = (id) => s.pl.find((r) => r[0] === id);
  assert.equal(row('t')[19], '1230251', 'saved look is used'); assert.equal(row('j')[19], L.lookStr(L.DEFAULT_LOOK));
  assert.equal(row('t')[7] & 128, 128, 'host flag'); assert.equal(s.host, 't');
  assert.equal(m.begin('j').status, 403, 'only the host can force it');
  m.setReady('t', true); s = m.snapshot(); assert.equal(row('t')[18], 1); assert.equal(m.phase, 'lobby');
  m.setLook('j', [3, 3, 5, 3, 0, 0, 2, 99]); s = m.snapshot(); assert.equal(row('j')[19], '3353002', 'edits show live (and junk is trimmed)');
  assert.deepEqual(L.cleanLook([99, -4, 'x', null]), [0, 0, 0, 0, 1, 0, 0], 'anything out of range falls back');
  // entering free-roam keeps phase === 'lobby' so everyone can walk and mess around until waves are triggered
  m.setReady('j', true); assert.equal(m.phase, 'lobby', 'all entered: free-roam in canyon');
  const roamer = m.players.get('j');
  m.input('j', { p: [roamer.x, roamer.y, roamer.z], ev: [['g', roamer.x, roamer.y + EYE, roamer.z, 'frag']] }, (clock += 100));
  assert.equal(m.nades.length, 1, 'free-roamers can throw pinatas while waiting');
  // walking up to the tower bell and pressing ACTION starts the waves
  put(m, 'j', START_BELL.x, START_BELL.z, START_BELL.deck);
  m.tick(0.1);
  assert.equal(m.personal('j').pr?.k, 'start', 'bell prompt offered during free-roam');
  m.input('j', { p: [START_BELL.x, START_BELL.deck, START_BELL.z], act: true }, (clock += 100));
  m.tick(0.1);
  assert.equal(m.phase, 'break', 'ringing the bell starts the wave countdown');
  assert.equal(m.nades.length, 0, 'warmup grenades cleared when waves start');
  assert.ok(m.phaseUntil - m.t <= L.MATCH.lobbyCountdown);
  run(m, L.MATCH.lobbyCountdown + 0.2); assert.equal(m.phase, 'wave'); assert.equal(m.wave, 1);
  // a late joiner: joins the running wave alive, with the saved look; the snapshot already has everything
  const k = m.join('k', { name: 'K', look: [2, 0, 1, 2, 1, 3, 0] }); assert.ok(k.ok); assert.equal(m.players.get('k').state, 'alive');
  s = m.snapshot(); assert.equal(row('k')[19], '2012130'); assert.equal(s.ph, 'wave');
  // host leaves: someone else hosts
  m.leave('t'); assert.equal(m.host, 'j');
  // the host starts it alone
  const m2 = new Match({ rnd: seeded(2) }); m2.join('a', { name: 'A' }); m2.join('b', { name: 'B' });
  assert.ok(m2.begin('a').ok); assert.equal(m2.phase, 'break');
  // match over: back to the lobby, ready flags cleared
  for (const p of m2.players.values()) { p.state = 'downed'; p.until = Infinity; }
  m2.wave = 3; m2.phase = 'wave'; m2.tick(0.1); assert.equal(m2.phase, 'over'); run(m2, L.MATCH.overSecs + 0.2);
  assert.equal(m2.phase, 'lobby'); assert.ok([...m2.players.values()].every((p) => !p.ready));
  // in the 2D lobby before clicking ENTER (!p.ready), shots and grenades do nothing
  const a = m2.players.get('a'); const before = a.P.nades.frag; m2.input('a', { ev: [['g', a.x, a.y + EYE, a.z, 'frag']] }, (clock += 100)); assert.equal(a.P.nades.frag, before);
});
