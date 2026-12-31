// Drill Arm: "It does not stop when you do." After the miner starts a seep (Shaft 13) or a pool
// (Shaft 7), the bug with the Drill Arm keeps drilling when the miner lets go or walks away.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { World, newWorld } from '../server/valley/world.js';
import { acidWork, BUG_DRILL_RATE } from '../server/valley/acid.js';
import { firstAcidSeconds } from '../server/valley/catalog.js';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Mines } from '../server/mines.js';

const version = { rulesVersion: 2 };

function makeWorld(startNow = 1_740_390_000_000) {
  let now = startNow;
  const game = new World(newWorld(now), () => now, () => 'One to Barn');
  game.geyserRng = () => 0.99;
  const join = (id) => game.connect(id, id, { name: 'Custard', species: 'lamprima', bornAt: 1, level: 8 });
  const tick = (n = 1, miner) => {
    for (let i = 0; i < n; i++) {
      now += 50;
      game.clock();
      if (miner) game.stepMiner(miner);
      else game.step();
    }
  };
  return { game, join, tick };
}

function seepSetup({ drill = true } = {}) {
  const w = makeWorld();
  const p = w.join('Kyle');
  p.drillArm = drill;
  const site = w.game.doc.nodes.find((n) => n.kind === 'acid' && !(n.until > w.game.t));
  Object.assign(p, { x: site.x + 1, z: site.z, safe: false });
  Object.assign(p.partner, { x: site.x + 1.5, z: site.z + 1 });
  w.game.dinosaurs.visits.clear();
  return { ...w, p, site };
}

function hold(w, p, site, seconds) {
  for (let i = 0; i < seconds * 4; i++) {
    w.game.action(p, { act: 'mine', id: site.id });
    w.tick(5, p);
  }
}
const progress = (p) => acidWork(p)?.cut?.elapsed ?? 0;

test('Shaft 13: the Drill Arm bug starts drilling alone after the miner lets go, and keeps going while away', () => {
  const w = seepSetup();
  const { p, site } = w;
  hold(w, p, site, 1);
  const started = progress(p);
  assert.ok(started > 0.5, 'the miner started the seep');
  w.game.action(p, { act: 'stopMining' });
  Object.assign(p, { x: site.x + 40, z: site.z + 30 });
  w.tick(80, p);
  const cut = acidWork(p).cut;
  assert.ok(cut?.auto, 'the bug took over the seep');
  assert.ok(cut.elapsed > started + 2, 'bug kept drilling: ' + started + ' -> ' + cut.elapsed);
  const view = w.game.snapshot(p).players.find((q) => q.id === p.id).mining;
  assert.equal(view.bug, true, 'snapshot tells the client the bug is drilling');
  assert.ok(Math.hypot(p.partner.x - site.x, p.partner.z - site.z) < 4, 'the bug stays at the seep');
});

test('Shaft 13: without the Drill Arm, letting go and walking away stops the cut as before', () => {
  const w = seepSetup({ drill: false });
  const { p, site } = w;
  hold(w, p, site, 1);
  w.game.action(p, { act: 'stopMining' });
  Object.assign(p, { x: site.x + 40, z: site.z + 30 });
  w.tick(80, p);
  assert.equal(acidWork(p).cut, undefined);
  assert.ok(!p.acid);
});

test('Shaft 13: the bug finishes the seep alone, the canister lands in the pack once, with the Drill Arm bonus', () => {
  const w = seepSetup();
  const { p, site } = w;
  hold(w, p, site, 0.5);
  w.game.action(p, { act: 'stopMining' });
  Object.assign(p, { x: site.x + 40, z: site.z + 30 });
  const need = firstAcidSeconds() / BUG_DRILL_RATE + 6;
  for (let i = 0; i < need * 20 && !p.acid; i++) w.tick(1, p);
  assert.ok(p.acid, 'bug finished the seep');
  assert.equal(p.acid.drill, true, 'Drill Arm +10% still applies');
  assert.match(p.notice, /finished the seep/);
  const until = site.until;
  w.tick(100, p);
  assert.equal(site.until, until, 'the seep is not harvested twice');
  assert.equal(acidWork(p)?.cut, undefined);
});

test('Shaft 13: a seep guard near the seep stops the lone bug; once lured away the bug resumes', () => {
  const w = seepSetup();
  const { p, site, game } = w;
  hold(w, p, site, 1);
  w.game.action(p, { act: 'stopMining' });
  Object.assign(p, { x: site.x + 40, z: site.z + 30 });
  let guarded = true;
  game.seepGuarded = () => guarded;
  w.tick(20, p);
  const before = progress(p);
  assert.ok(acidWork(p).cut?.auto);
  w.tick(60, p);
  assert.equal(progress(p), before, 'threatened bug waits');
  assert.equal(game.snapshot(p).players.find((q) => q.id === p.id).mining.threatened, true);
  guarded = false;
  w.tick(60, p);
  assert.ok(progress(p) > before + 1.5, 'resumes once the guard is gone');
});

test('Shaft 13: real seep guards count as a threat only while posted near their seep', () => {
  const w = seepSetup();
  const { site, game } = w;
  game.dinosaurs.visits.clear();
  assert.equal(game.seepGuarded(site), false);
  game.dinosaurs.visits.set('g', { guard: true, mode: 'walk', x: site.x + 10, z: site.z });
  assert.equal(game.seepGuarded(site), true);
  game.dinosaurs.visits.get('g').x = site.x + 60;
  assert.equal(game.seepGuarded(site), false, 'a guard lured far from the seep is no threat');
  game.dinosaurs.visits.set('n', { guard: false, mode: 'walk', x: site.x + 3, z: site.z });
  assert.equal(game.seepGuarded(site), false, 'a wandering dinosaur is not a seep guard');
});

test('Shaft 13: nothing drills while the miner is offline, and a knocked-out bug stops', () => {
  const w = seepSetup();
  const { p, site } = w;
  hold(w, p, site, 1);
  w.game.action(p, { act: 'stopMining' });
  Object.assign(p, { x: site.x + 40, z: site.z + 30 });
  w.tick(60, p);
  assert.ok(acidWork(p).cut?.auto);
  w.game.disconnect(p.id);
  assert.equal(acidWork(p), undefined, 'disconnect drops the pick session, bug drilling included');
  w.tick(200);
  assert.ok(!p.acid, 'no progress while offline');

  const v = seepSetup();
  hold(v, v.p, v.site, 1);
  v.game.action(v.p, { act: 'stopMining' });
  Object.assign(v.p, { x: v.site.x + 40, z: v.site.z + 30 });
  v.tick(60, v.p);
  v.p.partner.hp = 0;
  v.tick(20, v.p);
  assert.equal(acidWork(v.p)?.cut, undefined, 'knocked-out bug stops drilling');
  for (let i = 0; i < 800; i++) v.tick(1, v.p);
  assert.ok(!v.p.acid);
});

test('Shaft 13: coming back and holding the pick takes the cut back from the bug, with no double progress', () => {
  const w = seepSetup();
  const { p, site } = w;
  hold(w, p, site, 1);
  w.game.action(p, { act: 'stopMining' });
  Object.assign(p, { x: site.x + 40, z: site.z + 30 });
  w.tick(60, p);
  const away = progress(p);
  Object.assign(p, { x: site.x + 1, z: site.z });
  p.speed = 0;
  hold(w, p, site, 1);
  const cut = acidWork(p).cut;
  if (cut) {
    assert.ok(!cut.auto, 'miner is drilling again');
    assert.ok(cut.elapsed <= away + 1.2, 'no double counting: ' + away + ' -> ' + cut.elapsed);
  } else assert.ok(p.acid, 'or it finished normally');
});

function fixture(t, { part = 'drill' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-drill-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: 1_800_000_000_000 };
  const store = new Store(dir); const accounts = new Accounts({ store, now: () => clock.now });
  const barn = { fit: () => true, doc: { pens: { miner: { evo: 1 } } }, styleOf: () => (part ? { part: 'part-' + part } : {}), rollEgg: () => false, petView: () => ({ pen: null }) };
  const mines = new Mines({ store, accounts, barn, now: () => clock.now, owned: () => ({}),
    randInt: (n) => (n === 100000 ? 20000 : 0), scareInt: (n) => n - 1, poolInt: () => 99999, caveInt: () => 99, twinInt: () => 99, vein: () => ({ veinMs: 60000, cells: 7 }) });
  const player = store.players.miner = { id: 'miner', name: 'Miner' }; accounts.ensure(player);
  const call = (fn, s, extra) => mines[fn](player, s.shiftId, { ...version, poolId: s.currentPoolId, ...extra });
  return { clock, mines, player, call, start: () => mines.start(player, { ...version }) };
}

function startPool(f) {
  let s = f.call('probe', f.start());
  f.call('extract', s, { action: 'start' });
  for (let i = 0; i < 2; i++) { f.clock.now += 500; s = f.call('extract', s, { action: 'continue' }); }
  return s;
}
const beats = (f, n, ms = 500) => { let r; for (let i = 0; i < n; i++) { f.clock.now += ms; r = f.mines.autoDrillTick(f.player); if (r?.drillDone) return r; } return r; };

test('Shaft 7: after letting go, the Drill Arm bug keeps filling the bucket on each heartbeat', (t) => {
  const f = fixture(t);
  let s = startPool(f);
  const before = s.collected;
  assert.ok(before > 0);
  s = f.call('extract', s, { action: 'stop' });
  assert.ok(s.drillAuto, 'stop hands the pool to the bug');
  const r = beats(f, 4);
  assert.ok(r.collected > before, 'bucket kept filling ' + before + ' -> ' + r.collected);
  assert.ok(r.drillAuto);
});

test('Shaft 7: without the Drill Arm, letting go stops mining', (t) => {
  const f = fixture(t, { part: null });
  let s = startPool(f);
  const before = s.collected;
  s = f.call('extract', s, { action: 'stop' });
  assert.equal(s.drillAuto, undefined);
  assert.ok(!beats(f, 6));
  assert.equal(f.mines.stateFor(f.player).collected, before);
});

test('Shaft 7: the bug stops when the pool runs dry, never opens the next pool, and never overfills the bucket', (t) => {
  const f = fixture(t);
  let s = startPool(f);
  f.call('extract', s, { action: 'stop' });
  let r;
  for (let i = 0; i < 200; i++) { r = beats(f, 1); if (r?.drillDone || r?.ended) break; }
  const st = r?.drillDone || f.mines.stateFor(f.player);
  if (st.result) {
    assert.ok(st.result.collected <= st.result.capacity + 1e-9, 'bucket limit respected');
  } else {
    assert.ok(st.collected <= st.capacity);
    const pool = st.pools.find((q) => q.id === s.currentPoolId);
    assert.equal(pool.remaining, 0, 'pool finished');
    const next = st.pools.find((q) => q.id === st.currentPoolId);
    if (next && next.id !== s.currentPoolId) assert.equal(next.quantity, null, 'next pool not opened by the bug');
  }
});

test('Shaft 7: a long gap between heartbeats (hidden tab, offline) is not credited', (t) => {
  const f = fixture(t);
  let s = startPool(f);
  f.call('extract', s, { action: 'stop' });
  beats(f, 2);
  const mid = f.mines.stateFor(f.player).collected;
  f.clock.now += 10 * 60 * 1000;
  f.mines.autoDrillTick(f.player);
  const after = f.mines.stateFor(f.player);
  const got = (after.collected ?? after.result?.collected ?? 0) - mid;
  assert.ok(got <= 1.5 * 5 + 1e-6 || after.result, 'gap credited only up to the cap, got ' + got);
});

test('Shaft 7: taking the pick back up hands the pool back without double counting', (t) => {
  const f = fixture(t);
  let s = startPool(f);
  f.call('extract', s, { action: 'stop' });
  beats(f, 4);
  const mid = f.mines.stateFor(f.player).collected;
  s = f.call('extract', f.mines.stateFor(f.player), { action: 'start' });
  assert.equal(f.mines.autoDrills.size, 0);
  assert.ok(s.collected >= mid && s.collected <= mid + 0.01, 'bug work counted once');
  f.clock.now += 500;
  s = f.call('extract', s, { action: 'continue' });
  assert.ok(s.collected > mid, 'manual mining continues');
});
