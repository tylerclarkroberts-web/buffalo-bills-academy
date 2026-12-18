// EL HALO gameplay updates: enemy speed tuning, 2x optic burst rifle & pickup models,
// Spartan jump tolerances, elote +2 grenades, 2+ doors per building, Cave Camo invisibility,
// rooftop ranged AI, assists & end-of-round gains, and site leaderboard furthest wave/difficulty.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as THREE from 'three';
import * as L from '../client/src/mines/elhalo/logic.js';
import { Match, EYE } from '../server/elhalo/match.js';
import {
  BUILDINGS, OPENINGS, ELOTE, CAMO_SPOT,
  groundAt, floorAt, buildingAt, onBuildingRoof, terrain, rng as seeded,
} from '../server/elhalo/map.js';
import { makeViewModels, makePickup } from '../client/src/mines/elhalo/models.js';
import { createApp } from '../server/app.js';
import { client } from './helpers.js';

const run = (m, secs, dt = 0.1) => { for (let t = 0; t < secs - 1e-9; t += dt) m.tick(dt); };
const toWave = (m, n) => { m.wave = n - 1; m.phase = 'break'; m.phaseUntil = m.t; m.tick(0.1); assert.equal(m.wave, n); };
const put = (m, id, x, z, y = floorAt(x, z)) => { const p = m.players.get(id); p.x = x; p.z = z; p.y = y; p.groundY = y; p.hist = []; return p; };

function setup(names = ['t', 'j'], seed = 7, { lobby = false } = {}) {
  const m = new Match({ rnd: seeded(seed) });
  for (const n of names) assert.ok(m.join(n, { name: n.toUpperCase(), nowMs: 0 }).ok);
  if (!lobby) { assert.equal(m.phase, 'lobby'); assert.ok(m.begin(names[0]).ok); }
  return m;
}

test('faster enemies are tuned so a fleeing player can nearly escape while gordo stays slow', () => {
  assert.ok(L.ENEMIES.chupacabra.speed <= 6.2, 'chupacabra slightly slower than before');
  assert.ok(L.ENEMIES.lechuza.speed <= 6.0 && L.ENEMIES.lechuza.fly.swoop < 9, 'lechuza speed & swoop tuned');
  assert.ok(L.ENEMIES.nahual.speed <= 5.6 && L.ENEMIES.nahual.shift.wolf <= 1.15, 'nahual speed tuned');
  assert.ok(L.ENEMIES.luchador.speed <= 4.8 && L.ENEMIES.volador.speed <= 4.5, 'luchador/volador tuned');
  assert.ok(L.ENEMIES.gordo.speed < L.ENEMIES.luchador.speed * 0.5, 'gordo stays under half a luchador');
});

test('burst rifle (rafaga) has usable 2x optic scope, tighter accuracy, and clear 3D pickup models', () => {
  const r = L.WEAPONS.rafaga;
  assert.equal(r.zoom, 2);
  assert.equal(r.scope, 'optic');
  assert.ok(r.spread <= 0.002, 'tighter accuracy');
  assert.ok(r.range >= 110);

  const vm = makeViewModels();
  assert.ok(vm.guns?.rafaga instanceof THREE.Group, 'rafaga viewmodel builds');
  const box = new THREE.Box3().setFromObject(vm.guns.rafaga);
  const rifleBox = new THREE.Box3().setFromObject(vm.guns.rifle);
  assert.ok(box.max.y > 0.09 && box.max.y > rifleBox.max.y, `raised optic rail & larger scope sit high (${box.max.y.toFixed(3)} vs rifle ${rifleBox.max.y.toFixed(3)})`);

  for (const kind of ['health', 'ammo', 'frag', 'sticky', 'chaleco', 'camo']) {
    const pk = makePickup(kind);
    assert.ok(pk instanceof THREE.Group && pk.children.length >= 2, `pickup model ${kind} has layered meshes + halo`);
  }
});

test('higher Spartan jump clears step tolerance cleanly while multi-meter roof snaps still reject', () => {
  const m = setup(['t']);
  m.calm = true;
  toWave(m, 1);
  m.queue = [];
  m.enemies = [];
  const t = put(m, 't', 2, -8);
  const y0 = t.y;
  m.personal('t');
  let now = 1000;
  let y = y0;
  let vy = 7.8;
  const g = 15.2;
  let peak = y0;
  // Simulate a full client jump arc at 20 Hz across >2m height
  for (let i = 0; i < 24; i++) {
    vy -= g * 0.05;
    y += vy * 0.05;
    if (y <= y0) { y = y0; vy = 0; }
    peak = Math.max(peak, y);
    m.input('t', { p: [2, y, -8] }, (now += 50));
    assert.equal(m.personal('t').corr, undefined, `jump step ${i} (y=${y.toFixed(2)}) not rejected`);
  }
  assert.ok(peak - y0 >= 1.75, `jump peaks at ~2m (${(peak - y0).toFixed(2)}m)`);

  // Instant +4m teleport snap onto a building roof from outside is still rejected
  const wallZ = -24, xOut = BUILDINGS[0].x0 - .8;
  put(m, 't', xOut, wallZ);
  m.personal('t');
  m.input('t', { p: [xOut + 1.2, groundAt(xOut + 1.2, wallZ, 50), wallZ] }, (now += 100));
  assert.equal(t.x, xOut, 'roof wall-jump snap still blocked');
});

test('elote cart refills at least 2 frag grenades and pickups report exact amounts', () => {
  // Lobby elote refill (player must be ready / free-roaming)
  const lobby = setup(['t'], 7, { lobby: true });
  assert.ok(lobby.setReady('t', true).ok);
  const lp = put(lobby, 't', ELOTE.x + 0.5, ELOTE.z, terrain(ELOTE.x + 0.5, ELOTE.z));
  lp.P.health = 55;
  lp.P.nades.frag = 1;
  lobby.input('t', { p: [lp.x, lp.y, lp.z], act: true }, 100);
  lobby.tick(0.1);
  assert.equal(lp.P.health, L.HEALTH.max);
  assert.equal(lp.P.nades.frag, 3, 'lobby elote adds +2 frag grenades (1 -> 3)');

  // In-wave elote refill (keep a stationary foe so the wave stays open)
  const m = setup(['t']);
  m.calm = true;
  toWave(m, 1);
  m.queue = [];
  m.enemies = [];
  const stay = m.spawn('luchador'); stay.x = 0; stay.z = -50; stay.spd = 0; stay.hist = [];
  const p = put(m, 't', ELOTE.x + 0.4, ELOTE.z, terrain(ELOTE.x + 0.4, ELOTE.z));
  p.P.health = 60;
  p.P.nades.frag = 0;
  m.events = [];
  m.input('t', { p: [p.x, p.y, p.z], act: true }, 200);
  m.tick(0.1);
  assert.equal(p.P.nades.frag, 2, 'in-wave elote refills +2 frag grenades');
  const elEv = m.events.find((e) => e[0] === 'el' && e[1] === 't');
  assert.ok(elEv && elEv[6] === 2, 'el event includes grenade refill count');

  // Ground pickups emit positive amount values
  p.P.health = 40;
  p.P.shield = 20;
  p.P.nades.frag = 1;
  p.P.nades.sticky = 0;
  m.pickups.push(
    { id: 901, kind: 'health', x: p.x, z: p.z, y: p.y, life: 20 },
    { id: 902, kind: 'chaleco', x: p.x, z: p.z, y: p.y, life: 20 },
    { id: 903, kind: 'frag', x: p.x, z: p.z, y: p.y, life: 20 },
    { id: 904, kind: 'sticky', x: p.x, z: p.z, y: p.y, life: 20 },
  );
  m.events = [];
  m.tick(0.1);
  const pks = m.events.filter((e) => e[0] === 'pk' && e[2] === 't');
  assert.equal(pks.length, 4);
  for (const ev of pks) assert.ok(ev[5] > 0, `pickup ${ev[3]} carries positive amount (${ev[5]})`);
});

test('every building has at least two ground-floor doors on distinct sides', () => {
  for (const b of BUILDINGS) {
    const doors = OPENINGS.filter((o) => o.b === b.id && !o.up && o.door);
    assert.ok(doors.length >= 2, `${b.id} has >= 2 ground doors (found ${doors.length})`);
    const sides = new Set(doors.map((d) => d.side));
    assert.ok(sides.size >= 2, `${b.id} doors sit on distinct sides (${[...sides].join(', ')})`);
  }
});

test('cave invisibility lasts 30s, respawns every 180s, hides stationary/quiet players and reveals when firing', () => {
  assert.equal(L.CHILE.duration, 30);
  assert.equal(L.CHILE.respawn, 180);

  const m = setup(['t']);
  m.calm = true;
  toWave(m, 1);
  m.queue = [];
  m.enemies = [];
  assert.equal(m.camo.up, true);
  assert.ok(Math.hypot(m.camo.x - CAMO_SPOT.x, m.camo.z - CAMO_SPOT.z) < 0.01);

  const p = put(m, 't', CAMO_SPOT.x, CAMO_SPOT.z);
  const e = m.spawn('luchador');
  e.x = CAMO_SPOT.x - 4;
  e.z = CAMO_SPOT.z;
  e.y = floorAt(e.x, e.z);
  e.target = p;

  m.tick(0.1);
  assert.equal(m.camo.up, false, 'cave pepper picked up');
  assert.equal(p.power.id, 'invis');
  assert.equal(p.chiles, 1);
  assert.equal(m.snapshot().cmAt, Number((m.t+180).toFixed(2)));
  assert.ok(m.isHidden(p), 'player hidden immediately after picking up camo');
  assert.equal(e.target, null, 'enemy loses sight of cloaked player who is not shooting');
  assert.equal(e.state, 'idle');

  // Firing reveals briefly so enemies acquire target
  m.input('t', { p: [p.x, p.y, p.z], ev: [['s', p.x, p.y + EYE, p.z, -1, 0, 0]] }, 500);
  assert.equal(m.isHidden(p), false, 'firing temporarily reveals player');
  run(m, 1.1);
  assert.ok(e.target === p, 'enemy acquires revealed player');

  // Holding fire drops the reveal window before 30s camo ends
  run(m, L.CHILE.reveal + 0.3);
  assert.ok(m.isHidden(p), 'player becomes hidden again after reveal window');
  m.tick(0.1);
  assert.equal(e.target, null, 'enemy drops target again once cloak re-engages');

  // After 30s camo wears off; step clear of pedestal and wait 180s for cave respawn
  run(m, L.CHILE.duration);
  assert.equal(m.isHidden(p), false, '30s camo expired');
  put(m, 't', CAMO_SPOT.x - 4, CAMO_SPOT.z);
  run(m, L.CHILE.respawn);
  assert.equal(m.camo.up, true, '180s cave camo respawned');
});

test('rooftop AI: ranged foes stay or exit outdoors with LOS and shoot up while pure melee still goes indoors', () => {
  const m = setup(['t']);
  m.calm = true;
  toWave(m, 1);
  m.queue = [];
  m.enemies = [];

  // Put Spartan right in the middle of La Michoacana's roof
  const t = put(m, 't', -16.5, 3, groundAt(-16.5, 3, 50));
  assert.equal(onBuildingRoof(t.x, t.z, t.y)?.id, 'michoacana');

  // Ranged mariachi starts outdoors, granjero starts inside under roof, melee luchador starts outdoors
  const mariachi = m.spawn('mariachi');
  mariachi.x = 0; mariachi.z = 3; mariachi.y = groundAt(0, 3, 50); mariachi.hist = [];
  const granjero = m.spawn('granjero');
  granjero.x = -16.5; granjero.z = 3; granjero.y = floorAt(-16.5, 3); granjero.hist = [];
  const luchador = m.spawn('luchador');
  luchador.x = -7; luchador.z = 3; luchador.y = groundAt(-7, 3, 50); luchador.hist = [];

  // Garden cover breaks sight briefly as the shooter strafes. Check that
  // it can keep a firing lane for most of the chase, across multiple passes.
  let visible=0, fired=false;
  for(let i=0;i<120;i++) {
    m.tick(.1);
    if(mariachi.los) visible++;
    if(m.notes.length) fired=true;
    assert.equal(buildingAt(mariachi.x,mariachi.z),null);
  }
  assert.equal(buildingAt(mariachi.x, mariachi.z), null, 'mariachi stays outdoors instead of crowding inside');
  assert.ok(visible>80, 'mariachi holds clear rooftop line of sight for most of the chase');
  assert.equal(buildingAt(granjero.x, granjero.z), null, 'pitchfork farmer exits building for a rooftop shot');
  assert.ok(fired, 'ranged foes actively fire up toward rooftop');
  assert.equal(buildingAt(luchador.x, luchador.z)?.id, 'michoacana', 'pure melee luchador still takes cover indoors');
});

test('assists, end-of-round gains board, and furthest wave + difficulty on site leaderboard', async (t) => {
  // 1. Assists & End-of-round gains
  const m = setup(['a', 'b'], 7);
  m.calm = true;
  toWave(m, 1);
  m.queue = [];
  m.enemies = [];
  const a = put(m, 'a', 0, -4);
  const b = put(m, 'b', 4, -4);
  const g = m.spawn('granjero');
  g.x = 2; g.z = -12; g.y = floorAt(2, -12); g.spd = 0; g.hist = [];

  let now = 200;
  const shoot = (who) => {
    const o = { x: who.x, y: who.y + EYE, z: who.z };
    const c = { x: g.x - o.x, y: g.y + 1 - o.y, z: g.z - o.z };
    const l = Math.hypot(c.x, c.y, c.z);
    m.input(who.id, { p: [who.x, who.y, who.z], ev: [['s', o.x, o.y, o.z, c.x / l, c.y / l, c.z / l]] }, (now += 150));
  };
  shoot(a);
  while (!g.dead) shoot(b);
  assert.equal(b.kills, 1);
  assert.equal(a.assists, 1, 'player A credited with assist when B finishes target');

  m.bestWave = () => 3;
  m.diff = 'heroico';
  for (const p of [a, b]) { p.state = 'downed'; p.until = Infinity; }
  m.tick(0.1);
  assert.equal(m.phase, 'over');
  assert.equal(m.last.diff, 'heroico');
  const rowA = m.last.board.find((r) => r.id === 'a');
  assert.equal(rowA.assists, 1);
  assert.ok(rowA.gains && typeof rowA.gains.cash === 'number' && typeof rowA.gains.xp === 'number');

  // 2. Site leaderboard integration via createApp
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elhalo-lb-'));
  const app = createApp({ dataDir, env: { ...process.env, ELHALO_TICK_MS: '0', SLACK_BOT_TOKEN: '' } });
  const server = await new Promise((r) => { const s = app.app.listen(0, () => r(s)); });
  t.after(async () => {
    app.shutdown?.();
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const anon = client(base);
  const norm = (await anon.post('/players', { name: 'NormalRunner' })).body;
  const hero = (await anon.post('/players', { name: 'HeroRunner' })).body;
  const champ = (await anon.post('/players', { name: 'ChampRunner' })).body;

  app.elhalo.claimWave(norm.id, 6, 'normal');
  app.elhalo.claimWave(hero.id, 6, 'heroico');
  app.elhalo.claimWave(champ.id, 9, 'normal');

  const look = await client(base, hero.token).get('/elhalo/look');
  assert.equal(look.body.bestWave, 6);
  assert.equal(look.body.bestDiff, 'heroico');

  const lb = await client(base, hero.token).get('/games/elhalo');
  assert.equal(lb.status, 200);
  const el = lb.body.status.leaders;
  assert.equal(el.length, 3);
  assert.deepEqual(
    el.map((r) => [r.name, r.wave, r.difficulty, r.difficultyLabel]),
    [
      ['ChampRunner', 9, 'normal', 'Normal'],
      ['HeroRunner', 6, 'heroico', 'Heroic'],
      ['NormalRunner', 6, 'normal', 'Normal'],
    ],
  );
});
