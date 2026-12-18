// EL HALO defensive traps: kickable stair-top tepache barrels and choke-point Salsa Brava puddles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../client/src/mines/elhalo/logic.js';
import { Match } from '../server/elhalo/match.js';
import { MAP, FORT_BARRELS, CHOKE_SPOTS, STATIONS, OPENINGS, fortRects, FORT_DECK, groundAt, buildingAt, rng as seeded, floorAt } from '../server/elhalo/map.js';

const run = (m, secs, dt = 0.1) => { for (let t = 0; t < secs - 1e-9; t += dt) m.tick(dt); };
function setup(names = ['t'], wave = 1) {
  const m = new Match({ rnd: seeded(11) });
  for (const n of names) assert.ok(m.join(n, { name: n.toUpperCase(), nowMs: 0 }).ok);
  m.begin(names[0]);
  m.emptyWave = true;
  m.wave = wave - 1; m.phase = 'break'; m.phaseUntil = m.t; m.tick(0.1);
  return m;
}
const put = (m, id, x, z, y) => {
  const p = m.players.get(id);
  p.x = x; p.z = z;
  p.y = y !== undefined ? y : floorAt(x, z);
  p.groundY = p.y; p.airT = 0; p.hist = []; p.corr = null;
  return p;
};
const foe = (m, type, x, z, y, extra = {}) => {
  const e = m.spawn(type);
  e.x = x; e.z = z;
  e.y = y !== undefined ? y : floorAt(x, z);
  e.hist = [];
  Object.assign(e, extra);
  return e;
};

test('fort barrels: kick rolls down the single staircase, bowls enemies including La Doña, rebuys mid-wave, refills next wave', () => {
  assert.equal(FORT_BARRELS.length, 2);
  const m = setup(['t'], 3);
  m.calm = true;
  const norte = fortRects.find((f) => f.id === 'norte'), bn = FORT_BARRELS[0];
  assert.deepEqual(m.barrels.map((b) => b.ready), [true, true]);

  // Un-kicked barrel on the landing never blocks La Doña climbing the staircase onto the deck
  const p = put(m, 't', 0, -53, norte.y + FORT_DECK);
  const donaClimb = foe(m, 'gordo', 7.0, -45.5, undefined, { lcool: 99, cool: 99 });
  for (let i = 0; i < 160 && donaClimb.y < norte.y + FORT_DECK - 0.1; i++) m.tick(0.1);
  assert.ok(donaClimb.y >= norte.y + FORT_DECK - 0.1, `La Doña climbed past resting barrel (y=${donaClimb.y.toFixed(2)})`);
  donaClimb.dead = true; m.tick(0.1);

  // Move to the Norte stair-top barrel rack and verify prompt + kick
  put(m, 't', bn.x, bn.z, bn.y);
  m.tick(0.1);
  assert.equal(m.personal('t').pr?.k, 'barrel');
  assert.equal(m.personal('t').pr?.label, 'PATEAR BARRIL');

  // Place a luchador and La Doña mid-staircase on Norte
  const lu = foe(m, 'luchador', 7.0, -53.2, groundAt(7.0, -53.2, norte.y + 4), { spd: 0, hp: 100 });
  const dona = foe(m, 'gordo', 7.0, -50.8, groundAt(7.0, -50.8, norte.y + 4), { spd: 0, lcool: 99 });
  const donaZ0 = dona.z, donaHp0 = dona.hp;

  let clk = 1000;
  m.input('t', { p: [p.x, p.y, p.z], act: true }, clk += 100);
  m.tick(0.1);
  m.input('t', { p: [p.x, p.y, p.z], act: false }, clk += 100);

  assert.equal(m.barrels[0].ready, false, 'barrel spent until rebought or next wave');
  assert.ok(m.events.some((e) => e[0] === 'brk' && e[1] === 't' && e[2] === 0));
  assert.equal(m.rollingBarrels.length, 1);
  assert.ok(JSON.stringify(m.snapshot()).length < 7000, 'snapshot stays compact');

  let boomed = false;
  for (let i = 0; i < 30; i++) {
    m.tick(0.1);
    if (m.events.some((e) => e[0] === 'brx')) boomed = true;
  }
  assert.ok(boomed, 'barrel reached bottom and burst');
  assert.equal(m.rollingBarrels.length, 0);
  assert.ok(lu.dead, 'luchador bowled over by the barrel');
  assert.ok(dona.hp < donaHp0, 'La Doña took heavy barrel damage');
  assert.ok(dona.z > donaZ0 + 1.5, `La Doña was knocked downhill along the stairs (${donaZ0} -> ${dona.z.toFixed(2)})`);
  assert.ok(p.traps >= 1);

  // Empty rack offers OTRO BARRIL for 250 PTS
  p.pts = 200; m.tick(0.1);
  assert.equal(m.personal('t').pr?.k, 'buy');
  assert.equal(m.personal('t').pr?.label, 'OTRO BARRIL');
  assert.equal(m.personal('t').pr?.cost, L.BARREL.cost);
  m.input('t', { p: [p.x, p.y, p.z], act: true }, clk += 100); m.tick(0.1);
  assert.equal(m.barrels[0].ready, false, 'cannot rebuy when broke');
  m.input('t', { p: [p.x, p.y, p.z], act: false }, clk += 100); m.tick(0.1);

  p.pts = 300;
  m.input('t', { p: [p.x, p.y, p.z], act: true }, clk += 100); m.tick(0.1);
  m.input('t', { p: [p.x, p.y, p.z], act: false }, clk += 100); m.tick(0.1);
  assert.equal(m.barrels[0].ready, true);
  assert.equal(p.pts, 300 - L.BARREL.cost);

  // Sur barrel rolls northward (-z)
  const sur = fortRects.find((f) => f.id === 'sur'), bs = FORT_BARRELS[1];
  put(m, 't', bs.x, bs.z, bs.y);
  m.input('t', { p: [p.x, p.y, p.z], act: true }, clk += 100); m.tick(0.1);
  assert.equal(m.rollingBarrels.length, 1);
  const zSur0 = m.rollingBarrels[0].z;
  m.tick(0.2);
  assert.ok(m.rollingBarrels[0].z < zSur0, 'Fortín Sur barrel rolls downhill toward -z');
  m.input('t', { p: [p.x, p.y, p.z], act: false }, clk += 100); m.tick(0.1);

  // New wave refills both barrels for free
  m.barrels[0].ready = false; m.barrels[1].ready = false;
  m.wave = 3; m.phase = 'break'; m.phaseUntil = m.t; m.tick(0.1);
  assert.deepEqual(m.barrels.map((b) => b.ready), [true, true]);
});

test('salsa brava: buy in forts, free bottle on wave clear, pour in doorways and stairs, slows/burns enemies only', () => {
  assert.ok(STATIONS.some((s) => s.b === 'norte' && s.kind === 'salsa'));
  assert.ok(STATIONS.some((s) => s.b === 'sur' && s.kind === 'salsa'));
  assert.ok(CHOKE_SPOTS.some((c) => c.kind === 'door') && CHOKE_SPOTS.some((c) => c.kind === 'stair'));

  const m = setup(['t', 'j'], 3);
  m.calm = true;
  const p = m.players.get('t');
  assert.equal(p.salsa, L.SALSA.start);
  assert.equal(m.personal('t').sl, L.SALSA.start);

  // Clear wave 3 -> +1 free salsa bottle (capped at max)
  m.emptyWave = false; m.queue = []; m.enemies = [];
  m.tick(0.1);
  assert.equal(m.phase, 'truck');
  assert.equal(p.salsa, Math.min(L.SALSA.max, L.SALSA.start + 1));

  // Pour salsa in La Michoacana doorway
  m.emptyWave = true; m.phase = 'wave';
  const door = OPENINGS.find((o) => o.b === 'michoacana' && o.door);
  put(m, 't', door.x, door.z);
  m.tick(0.1);
  assert.equal(m.personal('t').pr?.k, 'salsa');
  let clk = 1000;
  m.input('t', { p: [p.x, p.y, p.z], act: true }, clk += 100); m.tick(0.1);
  m.input('t', { p: [p.x, p.y, p.z], act: false }, clk += 100);
  assert.equal(m.salsas.length, 1);
  assert.equal(p.salsa, 1);

  // Luchador walking across puddle gets slowed and takes tick damage, while players are unharmed
  const luSlow = foe(m, 'luchador', door.x, door.z, undefined, { tackle: 0.4, tdir: { x: -1, z: 0 }, tcool: 99, cool: 99 });
  const luFast = foe(m, 'luchador', -15, -24, undefined, { tcool: 99, cool: 99 });
  luSlow.spd = 5; luFast.spd = 5;
  put(m, 'j', door.x, door.z);
  const jSh = m.players.get('j').P.shield, jHp = m.players.get('j').P.health;
  const xSlow0 = luSlow.x, hpSlow0 = luSlow.hp;
  run(m, 1.2);
  assert.equal(luSlow.salsaOn, true);
  assert.equal(luSlow.tackle, 0, 'salsa stops tackles cold');
  assert.ok(luSlow.hp < hpSlow0, 'salsa sizzles enemies inside the puddle');
  assert.equal(m.players.get('j').P.shield, jSh);
  assert.equal(m.players.get('j').P.health, jHp);
  assert.ok(Math.hypot(luSlow.x - xSlow0, luSlow.z - door.z) < 5 * 1.2 * 0.7, 'enemy in salsa moves slower');

  // Pour remaining bottle on Fortín Norte stair mid spot, then test salsa refill station inside Fortín Norte
  const stairMid = CHOKE_SPOTS.find((s) => s.id === 'stair_mid_norte');
  put(m, 't', stairMid.x, stairMid.z, stairMid.y);
  m.tick(0.1);
  assert.equal(m.personal('t').pr?.k, 'salsa');
  m.input('t', { p: [p.x, p.y, p.z], act: true }, clk += 100); m.tick(0.1);
  m.input('t', { p: [p.x, p.y, p.z], act: false }, clk += 100);
  assert.equal(p.salsa, 0);
  assert.equal(m.salsas.length, 2);

  // Refill at SALSA BRAVA station inside Fortín Norte
  const stn = STATIONS.find((s) => s.b === 'norte' && s.kind === 'salsa');
  put(m, 't', stn.x, stn.z, stn.y);
  p.pts = 1000;
  m.tick(0.1);
  assert.equal(m.personal('t').pr?.k, 'buy');
  assert.equal(m.personal('t').pr?.label, 'SALSA BRAVA');
  m.input('t', { p: [p.x, p.y, p.z], act: true }, clk += 100); m.tick(0.1);
  m.input('t', { p: [p.x, p.y, p.z], act: false }, clk += 100);
  assert.equal(p.salsa, L.SALSA.pack);
  assert.equal(p.pts, 1000 - L.SALSA.cost);

  // Buying up to cap blocks spending more points
  p.salsa = L.SALSA.max;
  m.tick(0.1);
  assert.equal(m.personal('t').pr?.label, 'SALSA LLENA');
  const ptsBefore = p.pts;
  m.input('t', { p: [p.x, p.y, p.z], act: true }, clk += 100); m.tick(0.1);
  assert.equal(p.pts, ptsBefore);

  // Bien Enchilado end-board badge
  const board = L.buildEndBoard([...m.players.values()]);
  assert.ok(board.find((r) => r.id === 't').badges.some((b) => b.id === 'enchilado'));

  // Puddles expire after SALSA.duration
  run(m, L.SALSA.duration + 0.5);
  assert.equal(m.salsas.length, 0);
});

test('purchase plaques fit solid wall sections and can only be used from inside',()=>{
  const m=setup();
  for (const s of STATIONS) {
    const nx=Math.sin(s.yaw), nz=Math.cos(s.yaw);
    for(const edge of [-.83,.83]) {
      const x=s.mx+edge*nz-.16*nx, z=s.mz-edge*nx-.16*nz;
      assert.ok(MAP.boxes.some(b=>b.b===s.b && ['fortwall','wall'].includes(b.k)
        && b.x0<=x && b.x1>=x && b.z0<=z && b.z1>=z
        && b.y0<s.y+1.25 && b.y1>s.y+2.03),s.b+' plaque crosses an opening');
    }
    const p=put(m,'t',s.mx+nx,s.mz+nz,s.y);
    p.salsa=0; p.pts=1000;
    m.action(p,.1);
    assert.equal(p.prompt?.k,'buy',s.b);
    assert.equal(p.prompt.cost,s.cost);
    put(m,'t',s.mx-nx,s.mz-nz,s.y);
    m.action(p,.1);
    assert.notEqual(p.prompt?.k,'buy',s.b+' through the wall');
  }
});
