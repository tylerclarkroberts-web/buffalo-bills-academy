// The Chimera Pickaxe: a partner that drinks the purple acid on a Heeshee Mazode shift grows into its miner's pick.
// It leaves the barn for good; the pick mines three times as fast, swings three times as quick, lunges at miners and
// screams when it eats. A purple, collected or fossil ending is never "bailing on the Heeshee" (no typing test).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, strongestTrainers } from '../server/barn.js';
import { Foreman } from '../server/foreman.js';
import { Shop } from '../server/shop.js';
import { Mines, EXTRACTION_RATE } from '../server/mines.js';
import { Pvp } from '../server/pvp.js';
import { HEESHEE_APPEAR_MS } from '../server/foremanTyping.js';
import { xpFor } from '../server/engine/creatures.js';
import { makeMaze, FIRST_POOL_STEPS } from '../server/engine/maze.js';
import { TOUCH_TILES } from '../server/engine/pvp-geometry.js';
import { CHIMERA_MINE_MULT, CHIMERA_SWING_MULT, LUNGE, lungeAim, swingGapMs, chimeraTint, chimeraPublic } from '../server/engine/chimera.js';
import { HIT_GAP_MS } from '../server/engine/npc-miners.js';
import { migrateFirstChimera, FIRST_CHIMERA, FIRST_CHIMERA_ID } from '../server/chimeraMigration.js';
import { buildMineHands, setChimeraHands, stepMineHands, lungeMineHands } from '../client/src/mines/hands.js';
import { minerHint } from '../client/src/mines/pvpClient.js';

const V = { rulesVersion: 2 };
const EAST = -Math.PI / 2, WEST = Math.PI / 2;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

/** A real barn, Foreman and mine; `purple` is the evolution roll (0 = this shift has purple acid). */
function fixture(t, { purple = 0, heeshee = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-chimera-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2026-12-10T19:00:00Z') }, now = () => clock.now, f = { dir, clock, purple };
  f.store = new Store(dir); f.accounts = new Accounts({ store: f.store, now });
  f.barn = new Barn({ store: f.store, accounts: f.accounts, now, incubateMs: 1000, eggInt: (n) => (n === 100000 ? 99999 : 0), evoInt: (n) => (n === 1000 ? f.purple : 1) });
  f.foreman = new Foreman({ store: f.store, accounts: f.accounts, now, randInt: () => 0 });
  f.mines = new Mines({ store: f.store, accounts: f.accounts, barn: f.barn, foreman: f.foreman, now, randInt: (n) => (n === 100000 ? 50000 : 0), scareInt: () => 0, poolInt: () => 40000 });
  f.mines.heesheeForce = heeshee;
  const player = f.store.players.ann = { id: 'ann', name: 'ANN', kind: 'password', login: { username: 'ann' }, createdAt: clock.now - 30 * 86400e3 };
  f.accounts.ensure(player); player.bankroll = 1001; f.store.savePlayers(); f.ann = player;
  /** Hatch a bug as the partner, at `level`; later calls put copies of it (new ids and names) in stalls. */
  f.hatch = (level = 11) => {
    const had = f.barn.doc.pens.ann;
    if (had) {
      const n = (f.barn.doc.bench.ann || []).length + 2, copy = { ...structuredClone(had), name: `Stall Bug ${n}`, eggAt: had.bornAt + n, bornAt: had.bornAt + n, xp: xpFor(level), benchedAt: clock.now };
      f.barn.doc.bench.ann = [...(f.barn.doc.bench.ann || []), copy]; f.barn.save(); return copy;
    }
    f.barn.layEgg('ann'); clock.now += 2000; f.barn.view('ann'); f.barn.doc.pens.ann.xp = xpFor(level); f.barn.save();
    return f.barn.doc.pens.ann;
  };
  return f;
}
const mineFor = (f, s, ms) => { // walk up, inspect, hold Mine for `ms`, let go: returns acid units collected
  let v = f.mines.publicShift(f.mines.doc.active.ann, true, 'ann');
  const poolId = v.currentPoolId;
  f.mines.probe(f.ann, s.shiftId, { ...V, poolId });
  const before = f.mines.doc.active.ann.collected;
  f.mines.extract(f.ann, s.shiftId, { ...V, poolId, action: 'start' });
  f.clock.now += ms;
  v = f.mines.extract(f.ann, s.shiftId, { ...V, poolId, action: 'stop' });
  return ((f.mines.doc.active.ann?.collected ?? v.result?.collected * 1000) - before) / 1000;
};

test('purple acid on a Heeshee shift fuses the partner into the pick: gone from the barn, no sickness, no typing test', (t) => {
  const f = fixture(t);
  const partner = f.hatch(11), stall = f.hatch(4);
  const s = f.mines.start(f.ann, V);
  assert.ok(s.heeshee && s.purple, 'a Heeshee shift with purple acid in it');
  assert.equal(f.mines.doc.active.ann.heesheeHadBug, true);
  f.mines.seeHeeshee(f.ann, s.shiftId); // it showed up, and the bug drank anyway
  f.clock.now += HEESHEE_APPEAR_MS + 30000;
  const out = f.mines.quit(f.ann, s.shiftId, V); // the page ends a purple shift with a clock-out
  assert.equal(out.chimera?.name, partner.name);
  assert.equal(out.chimera.species, partner.species);
  assert.equal(out.sick, undefined, 'it never gets as far as sick');
  assert.equal(out.pending, null, 'no lecture');
  assert.equal(f.foreman.pending('ann'), null, 'and no typing lock');
  const row = f.barn.chimeraOf('ann');
  assert.deepEqual([row.name, row.species, row.bornAt, row.shiftId, row.fusedAt], [partner.name, partner.species, partner.bornAt, s.shiftId, f.clock.now]);
  assert.ok(row.tint?.vein && row.tint?.eye, 'coloured from the bug');
  const ids = [...f.barn.bugs('ann'), ...f.barn.farmBugs('ann')].map((p) => p.bornAt);
  assert.ok(!ids.includes(partner.bornAt), 'gone from the stalls, the partner place and the farm');
  assert.equal(f.barn.doc.pens.ann.bornAt, stall.bornAt, 'the stall bug steps up');
  const view = f.barn.view('ann');
  assert.equal(view.chimera.name, partner.name);
  assert.equal(view.pen.name, stall.name);
  assert.equal(view.stable.bugs.length, 1);
  assert.ok(!f.barn.fighter || f.barn.bugs('ann').every((p) => p.bornAt !== partner.bornAt));
  assert.throws(() => f.barn.ready('ann', partner.bornAt), /./, 'it cannot fight');
  // next shift: the pick comes down with you, and the bug walking with you is the new partner
  const next = f.mines.start(f.ann, { ...V, afterShiftId: s.shiftId });
  assert.equal(next.chimera.name, partner.name);
  assert.equal(next.bug?.name, stall.name);
  assert.equal(f.ann.bankroll, 1001, 'no Bug Center, no bill');
});

test('fusing the last bug leaves an empty barn every page can still draw', (t) => {
  const f = fixture(t);
  const partner = f.hatch(11);
  f.barn.doc.farm.ann = [{ ...f.barn.doc.pens.ann, bornAt: partner.bornAt + 5, eggAt: partner.bornAt + 5, name: 'Farm Hand', farmedAt: f.clock.now }]; f.barn.save();
  const s = f.mines.start(f.ann, V);
  f.mines.quit(f.ann, s.shiftId, V);
  assert.equal(f.barn.doc.pens.ann, undefined, 'nobody in the partner place');
  assert.equal(f.barn.farmBugs('ann').length, 1, 'the farm is left alone');
  const view = f.barn.view('ann');
  assert.equal(view.pen, null); assert.equal(view.chimera.name, partner.name);
  assert.equal(f.barn.petView('ann').pen, null);
  assert.doesNotThrow(() => strongestTrainers(f.barn));
  const office = f.mines.office(f.ann);
  assert.equal(office.chimera.name, partner.name); assert.equal(office.partner, undefined);
  assert.equal(f.mines.guideBug('ann'), null);
  const again = f.mines.start(f.ann, { ...V, afterShiftId: s.shiftId });
  assert.equal(again.bug, undefined, 'no guide');
  assert.equal(again.chimera.name, partner.name);
});

test('without the Heeshee, purple acid still sends the bug home sick (the old way)', (t) => {
  const f = fixture(t, { heeshee: false });
  const partner = f.hatch(11);
  const s = f.mines.start(f.ann, V);
  assert.ok(s.purple && !s.heeshee);
  const out = f.mines.quit(f.ann, s.shiftId, V);
  assert.equal(out.sick, partner.name); assert.equal(out.chimera, undefined);
  assert.equal(f.barn.chimeraOf('ann'), null);
  assert.equal(f.barn.doc.pens.ann.sick > 0, true);
});

test('a pick holds one bug: a second purple Heeshee shift sends that bug home sick, and still no typing test', (t) => {
  const f = fixture(t);
  f.hatch(11); f.hatch(11);
  const s = f.mines.start(f.ann, V); f.mines.quit(f.ann, s.shiftId, V);
  const second = f.barn.doc.pens.ann;
  const s2 = f.mines.start(f.ann, { ...V, afterShiftId: s.shiftId });
  assert.ok(s2.purple && s2.heeshee && s2.chimera);
  f.mines.seeHeeshee(f.ann, s2.shiftId); f.clock.now += HEESHEE_APPEAR_MS + 1000;
  const out = f.mines.quit(f.ann, s2.shiftId, V);
  assert.equal(out.sick, second.name);
  assert.equal(f.foreman.pending('ann'), null, 'a purple ending is not bailing');
});

test('shouldTypingTest: purple, collected and fossil endings never arm it; a real bail still does', () => {
  const m = Object.assign(Object.create(Mines.prototype), { foreman: { scoldTyping() {} } });
  const cur = { heeshee: true, heesheeSeen: true, heesheeHadBug: true, hp: 3 };
  const bail = { manualQuit: true, ms: 40000, result: null };
  assert.equal(m.shouldTypingTest(cur, bail), true, 'a quit after seeing it, with a bug, is bailing');
  for (const extra of [{ sick: 'Pip' }, { taken: 'Pip' }, { chimera: { name: 'Pip' } }, { fossilLost: 'amber' }, { reason: 'fossil' }]) {
    assert.equal(m.shouldTypingTest(cur, { ...bail, ...extra }), false, JSON.stringify(extra));
  }
});

test('3x mining: the Chimera Pickaxe fills the bucket three times as fast, and the office says so', (t) => {
  const base = fixture(t, { purple: 999, heeshee: false });
  base.hatch(3);
  const plain = base.mines.start(base.ann, V);
  const plainUnits = mineFor(base, plain, 400);
  const f = fixture(t, { purple: 999, heeshee: false });
  f.hatch(3);
  f.barn.doc.chimera.ann = { name: 'Pip', species: 'candela', bornAt: 1, fusedAt: f.clock.now, tint: chimeraTint('candela') }; f.barn.save();
  assert.equal(f.mines.office(f.ann).extractionRate, EXTRACTION_RATE * CHIMERA_MINE_MULT);
  const s = f.mines.start(f.ann, V);
  assert.equal(s.extractionRate, EXTRACTION_RATE * CHIMERA_MINE_MULT);
  assert.equal(s.chimera.name, 'Pip');
  const units = mineFor(f, s, 400);
  assert.ok(plainUnits > 0);
  assert.ok(Math.abs(units - plainUnits * CHIMERA_MINE_MULT) < 1e-6, `${units} vs ${plainUnits} x3`);
  assert.equal(CHIMERA_MINE_MULT, 3); assert.equal(CHIMERA_SWING_MULT, 3);
});

test('3x swings: the server lets a chimera pick come round three times as often; the page swings three times as fast', () => {
  assert.equal(swingGapMs(HIT_GAP_MS, null), HIT_GAP_MS);
  assert.equal(swingGapMs(HIT_GAP_MS, { name: 'Pip' }), Math.round(HIT_GAP_MS / 3));
  for (const file of ['server/npcMiners.js', 'server/mazodeChase.js']) assert.match(read(file), /swingGapMs\(HIT_GAP_MS, shift\.chimera\)/, file);
  const plain = buildMineHands(), fused = buildMineHands();
  setChimeraHands(fused, { name: 'Pip', species: 'peruphasma', tint: chimeraTint('peruphasma') });
  for (let i = 0; i < 4; i++) { stepMineHands(plain, .05, { mining: true }); stepMineHands(fused, .05, { mining: true }); }
  assert.ok(Math.abs(fused.mining - plain.mining * 3) < 1e-9, 'the mining stroke runs three times as fast');
  assert.match(read('client/src/mines/Mines.jsx'), /320 \/ CHIMERA_SWING_MULT/);
});

test('the Chimera Pickaxe looks the part: chitin, veins, a jaw, mandibles, feelers and an eye that blinks and looks', () => {
  const hands = buildMineHands();
  setChimeraHands(hands, { name: 'Pip', species: 'peruphasma', tint: chimeraTint('peruphasma') });
  const c = hands.chimera;
  assert.ok(c && hands.pickaxe.getObjectByName('chimera'));
  assert.equal(c.plates.length, 6); assert.equal(c.veins.length, 2); assert.ok(c.teeth.length >= 10); assert.equal(c.mandibles.length, 2); assert.equal(c.tendrils.length, 3);
  assert.notEqual(hands.blade.material, hands.steel, 'the steel head is chitin now');
  const lid = c.lids[0].rotation.x, plate = c.plates[0].scale.x;
  for (let i = 0; i < 40; i++) stepMineHands(hands, .05);
  assert.ok(c.plates[0].scale.x !== plate || c.lids[0].rotation.x !== lid, 'it breathes and blinks');
  hands.chimera.target = { x: 1, y: 0 };
  for (let i = 0; i < 20; i++) stepMineHands(hands, .05);
  assert.ok(c.look.position.x > 0.01, 'the eye looks where it is told');
  lungeMineHands(hands); stepMineHands(hands, .1);
  assert.ok(hands.lunge > 0);
  // reduced motion: still, apart from what you asked for
  const still = buildMineHands(); setChimeraHands(still, { name: 'Pip', species: 'x' });
  for (let i = 0; i < 10; i++) stepMineHands(still, .05, { reduce: true });
  assert.equal(still.chimera.plates[0].scale.x, 1);
  setChimeraHands(hands, null);
  assert.equal(hands.chimera, null); assert.equal(hands.blade.material, hands.steel); assert.equal(hands.speed, 1);
  const meshes = []; hands.group.traverse((m) => { if (m.isMesh) meshes.push(m); });
  assert.ok(meshes.every((m) => m.parent === hands.pickaxe), 'a plain pick again');
  const tint = chimeraTint('candela', { hue: 40 });
  for (const k of ['shell', 'plate', 'vein', 'eye']) assert.match(tint[k], /^#[0-9a-f]{6}$/);
  assert.deepEqual(chimeraPublic({ name: 'Pip', species: 'candela', fusedAt: 5, bug: { xp: 9 } }).bug, undefined, 'the page never gets the whole bug');
});

test('lunge geometry: within reach, roughly ahead, open tunnel all the way; lands touching', () => {
  const grid = [
    [1, 1, 1, 1, 1, 1, 1, 1],
    [1, 0, 0, 0, 0, 0, 0, 1],
    [1, 0, 1, 1, 1, 1, 0, 1],
    [1, 0, 0, 0, 0, 0, 0, 1],
    [1, 1, 1, 1, 1, 1, 1, 1],
  ];
  const me = { x: 1, y: 1, yaw: EAST };
  const hit = lungeAim(grid, me, { x: 4, y: 1 });
  assert.equal(hit.ok, true); assert.ok(Math.abs(hit.to.x - (4 - LUNGE.stopShort)) < 1e-9); assert.ok(hit.touching);
  assert.ok(Math.hypot(hit.to.x - 4, hit.to.y - 1) <= TOUCH_TILES);
  assert.equal(lungeAim(grid, me, { x: 1 + LUNGE.tiles + 0.2, y: 1 }).reason, 'far');
  assert.equal(lungeAim(grid, { ...me, yaw: WEST }, { x: 4, y: 1 }).reason, 'aim', 'behind you');
  assert.equal(lungeAim(grid, me, { x: 3, y: 3 }).ok, false, 'off to the side, or through rock');
  assert.equal(lungeAim(grid, { x: 1, y: 1, yaw: Math.PI }, { x: 1, y: 3 }).ok, true, 'down an open side tunnel');
  assert.equal(lungeAim(grid, { x: 2, y: 1, yaw: Math.PI }, { x: 2, y: 3 }).reason, 'wall', 'never through rock');
});

function pvpFixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-chimera-pvp-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2026-12-10T19:00:00Z') }, now = () => clock.now, f = { dir, clock };
  f.store = new Store(dir); f.accounts = new Accounts({ store: f.store, now });
  f.barn = new Barn({ store: f.store, accounts: f.accounts, now });
  f.shop = new Shop({ store: f.store, accounts: f.accounts, barn: f.barn, now });
  f.mines = new Mines({ store: f.store, accounts: f.accounts, barn: f.barn, now, randInt: (n) => (n === 100000 ? 50000 : 0), scareInt: (n) => n - 1, poolInt: () => 40000, wormInt: (n) => n - 1 });
  f.pvp = new Pvp({ store: f.store, accounts: f.accounts, mines: f.mines, shop: f.shop, barn: f.barn, avatars: null, now, randInt: () => 0 });
  const player = (id) => { const p = f.store.players[id] = { id, name: id.toUpperCase(), kind: 'password', login: { username: id }, createdAt: clock.now - 30 * 86400e3 }; f.accounts.ensure(p); p.mining.shifts = 10; f.store.savePlayers(); return p; };
  f.ann = player('ann'); f.bob = player('bob');
  f.barn.doc.chimera.ann = { name: 'Pip', species: 'peruphasma', bornAt: 1, fusedAt: clock.now, tint: chimeraTint('peruphasma') }; f.barn.save();
  f.tick = (p, s, pos) => f.pvp.tick(p, { ...V, shiftId: s.shiftId, ...pos });
  f.setup = ({ gap = 2.5, bobFacing = WEST, annFacing = EAST } = {}) => {
    const a = f.mines.start(f.ann, V), b = f.mines.start(f.bob, V);
    f.tick(f.ann, a, { x: 1, y: 1, yaw: 0, fresh: true }); f.tick(f.bob, b, { x: 1, y: 1, yaw: 0, fresh: true });
    clock.now += 60000;
    const m = makeMaze(a.seed, a.cells, FIRST_POOL_STEPS[a.cells]), g = m.grid;
    let at = null;
    for (let y = 1; y < g.length - 1 && !at; y++) for (let x = 1; x < g.length - 5 && !at; x++) {
      if ([0, 1, 2, 3, 4].every((k) => !g[y][x + k]) && Math.hypot(x - 1, y - 1) > 4) at = { x, y };
    }
    assert.ok(at, 'a straight tunnel to meet in');
    f.tick(f.bob, b, { x: at.x + gap, y: at.y, yaw: bobFacing });
    const view = f.tick(f.ann, a, { x: at.x, y: at.y, yaw: annFacing });
    return { a, b, at, view };
  };
  return f;
}

test('the lunge: lock-on from 2.5 tiles face to face, SWING lands it as an ambush, then a cooldown', (t) => {
  const f = pvpFixture(t);
  const { a, b, at, view } = f.setup();
  assert.equal(view.ambush, null, 'face to face: no backstab');
  assert.equal(view.lunge?.id, 'bob', 'but the pick has him');
  assert.equal(view.chimera.cooldownMs, 0);
  assert.match(minerHint(view, { ...at, yaw: EAST }, f.pvp.maze(f.mines.doc.active.ann).grid), /SWING TO LUNGE/);
  const bobView = f.tick(f.bob, b, { x: at.x + 2.5, y: at.y, yaw: WEST });
  assert.equal(bobView.lunge, undefined, 'a plain pick has no lunge');
  const annBefore = f.ann.bankroll, bobBefore = f.bob.bankroll;
  const r = f.pvp.lunge(f.ann, { shiftId: a.shiftId, target: 'bob' });
  assert.equal(r.raid.lunge, true); assert.equal(r.raid.won, true);
  assert.ok(Math.hypot(r.landed.x - (at.x + 2.5), r.landed.y - at.y) <= TOUCH_TILES, 'lands touching');
  assert.equal(f.ann.bankroll - annBefore, bobBefore - f.bob.bankroll, 'the usual ambush spoils, nothing made or lost');
  assert.equal(f.mines.doc.active.bob, undefined, 'his shift is over');
  const pr = f.pvp.presence.get('ann'); assert.deepEqual([pr.x, pr.y], [r.landed.x, r.landed.y], 'the server moved you');
  const after = f.tick(f.ann, a, { x: r.landed.x, y: r.landed.y, yaw: EAST });
  assert.equal(after.snap, undefined, 'and the next beat agrees');
  assert.ok(after.chimera.cooldownMs > 0);
  assert.throws(() => f.pvp.lunge(f.ann, { shiftId: a.shiftId, target: 'bob' }), /catching its breath/);
});

test('no lunge out of reach, behind you, without the chimera, or at a shielded miner', (t) => {
  let f = pvpFixture(t);
  let s = f.setup({ gap: LUNGE.tiles + 0.4 > 4 ? 3.9 : LUNGE.tiles + 0.4 });
  assert.equal(s.view.lunge, null);
  assert.throws(() => f.pvp.lunge(f.ann, { shiftId: s.a.shiftId, target: 'bob' }), /lunges at nothing/);
  f = pvpFixture(t);
  s = f.setup({ annFacing: WEST });
  assert.equal(s.view.lunge, null, 'he is behind you');
  f = pvpFixture(t);
  s = f.setup();
  assert.throws(() => f.pvp.lunge(f.bob, { shiftId: s.b.shiftId, target: 'ann' }), /just a pick/);
  f = pvpFixture(t);
  f.bob.mining.shifts = 0; f.store.savePlayers(); // a greenhorn
  s = f.setup();
  assert.equal(s.view.lunge, null);
  assert.throws(() => f.pvp.lunge(f.ann, { shiftId: s.a.shiftId, target: 'bob' }), /lunges at nothing/);
});

test('the page: SWING lunges, the reticle locks on, mining acid screams, and a fusion has its own screen', () => {
  const src = read('client/src/mines/Mines.jsx'), audio = read('client/src/mines/audio.js');
  assert.match(src, /if \(lunge\(\)\) return; \/\/ then a miner the chimera has locked on to/);
  assert.match(src, /data-test="lunge-reticle"/);
  assert.match(src, /audio\?\.chunk\(\); screech\(\);/);
  assert.match(src, /phase === 'chimera' && fused && <ChimeraFused/);
  assert.match(src, /lungeRef\.current\)\) \{ e\.preventDefault\(\);/, 'Space lunges even next to acid');
  assert.match(audio, /screech\(\{ vol = 0\.42 \} = \{\}\) \{\n\s+if \(!this\.on \|\| !this\.ctx\) return;/, 'silent with sound off');
  assert.match(audio, /lunge\(\) \{\n\s+if \(!this\.on \|\| !this\.ctx\) return;/);
});

// --- the one-time fix-up for the first chimera (synthetic data shaped like the real case; no real player data) ---
function migrationFixture(t, { lock = true, where = 'partner' } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-chimera-mig-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const now = () => Date.parse('2026-12-11T17:00:00Z'), id = FIRST_CHIMERA.playerId;
  const bug = (bornAt, name, species, extra = {}) => ({ stage: 'creature', species, name, eggAt: bornAt, bornAt, fedAt: bornAt, xp: 900, dayXpAt: bornAt, stats: { hunger: { v: 80, at: bornAt }, mood: { v: 80, at: bornAt } }, cap: 23, ...extra });
  const target = bug(FIRST_CHIMERA.bug, 'Stick Thing', FIRST_CHIMERA.species, { evo: 1 });
  const other = bug(FIRST_CHIMERA.bug - 5000, 'Other One', 'photuris');
  const farm = bug(FIRST_CHIMERA.bug - 9000, 'Farm One', 'photuris', { farmedAt: 1 });
  const someone = bug(FIRST_CHIMERA.bug - 7000, 'Not Theirs', 'candela');
  const players = { [id]: { id, name: 'Miner One', bankroll: 500 }, zed: { id: 'zed', name: 'Zed', bankroll: 77 } };
  fs.writeFileSync(path.join(dir, 'players.json'), JSON.stringify(players));
  const barn = { pens: { [id]: where === 'partner' ? target : other, zed: someone }, bench: { [id]: [{ ...(where === 'partner' ? other : target), benchedAt: 1 }] }, farm: { [id]: [farm] }, names: {}, count: {} };
  fs.writeFileSync(path.join(dir, 'barn.json'), JSON.stringify(barn));
  const typing = { id: 'x', kind: 'typing', reason: 'heeshee-quit', lines: [], prompt: 'p', at: 1 };
  fs.writeFileSync(path.join(dir, 'foreman.json'), JSON.stringify({ pending: { ...(lock ? { [id]: typing } : {}), zed: { ...typing, id: 'z' } }, bonuses: {}, notes: {}, typingLog: [] }));
  const boot = () => {
    const store = new Store(dir), accounts = new Accounts({ store, now });
    return { store, barn: new Barn({ store, accounts, now }), foreman: new Foreman({ store, accounts, now }), now };
  };
  return { dir, id, target, other, farm, boot };
}

test('first chimera fix-up: fuses the bug, clears the stuck lock, touches nobody else, and runs once', (t) => {
  const m = migrationFixture(t);
  let s = m.boot();
  const before = { players: JSON.stringify(s.store.players), zed: JSON.stringify(s.barn.doc.pens.zed), zedLock: JSON.stringify(s.foreman.pending('zed')) };
  const r = migrateFirstChimera(s);
  assert.deepEqual(r, { fused: 'Stick Thing', cleared: true });
  assert.equal(s.barn.chimeraOf(m.id).bornAt, FIRST_CHIMERA.bug);
  assert.equal(s.barn.chimeraOf(m.id).shiftId, FIRST_CHIMERA.shiftId);
  assert.equal(s.barn.chimeraOf(m.id).bug.evo, 1, 'the whole bug is kept inside the pick');
  assert.equal(s.foreman.pending(m.id), null);
  assert.equal(s.barn.doc.pens[m.id].name, 'Other One', 'the stall bug steps up');
  assert.deepEqual(s.barn.farmBugs(m.id).map((p) => p.name), ['Farm One']);
  assert.equal(JSON.stringify(s.store.players), before.players, 'no money moves');
  assert.equal(JSON.stringify(s.barn.doc.pens.zed), before.zed);
  assert.equal(JSON.stringify(s.foreman.pending('zed')), before.zedLock, "someone else's lock stays");
  const disk = JSON.parse(fs.readFileSync(path.join(m.dir, 'migrations.json'), 'utf8'));
  assert.equal(disk.done[FIRST_CHIMERA_ID].fused, 'Stick Thing');
  // a second boot: nothing
  s = m.boot();
  const barnBefore = fs.readFileSync(path.join(m.dir, 'barn.json'), 'utf8'), foremanBefore = fs.readFileSync(path.join(m.dir, 'foreman.json'), 'utf8');
  assert.deepEqual(migrateFirstChimera(s), { skipped: 'done' });
  assert.equal(fs.readFileSync(path.join(m.dir, 'barn.json'), 'utf8'), barnBefore);
  assert.equal(fs.readFileSync(path.join(m.dir, 'foreman.json'), 'utf8'), foremanBefore);
  assert.equal(s.barn.chimeraOf(m.id).name, 'Stick Thing');
});

test('first chimera fix-up finds the bug in a stall too, and does nothing on a server without that miner', (t) => {
  const m = migrationFixture(t, { where: 'stall', lock: false });
  const s = m.boot();
  assert.deepEqual(migrateFirstChimera(s), { fused: 'Stick Thing', cleared: false });
  assert.equal(s.barn.doc.pens[m.id].name, 'Other One', 'the partner keeps its place');
  assert.equal(s.barn.doc.bench[m.id].length, 0);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-chimera-none-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = new Store(dir), accounts = new Accounts({ store, now: Date.now });
  assert.deepEqual(migrateFirstChimera({ store, barn: new Barn({ store, accounts, now: Date.now }), foreman: null }), { skipped: 'no player' });
  assert.ok(!fs.existsSync(path.join(dir, 'migrations.json')) || !JSON.parse(fs.readFileSync(path.join(dir, 'migrations.json'), 'utf8')).done?.[FIRST_CHIMERA_ID], 'and is not marked done');
  assert.match(read('server/app.js'), /migrateFirstChimera\(\{ store: service\.store, barn, foreman, now: service\.now \}\)/, 'runs at boot');
});
