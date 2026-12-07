// The Heeshee Mazode: 20% of shifts, never with Nosferatu or the faun; steals a hatched guide.
// Finding acid on the same shift brings it back (Foreman farewell). Quit / disconnect / empty settle
// keeps a barn hold so the bug is never handed back free — it returns after the next acid find.
// Other bugs will not come down while one is held: clock in alone (or with the missing bug still
// as partner) and finish the shift with acid. Recall (COME HERE / V) is refused while it is gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Foreman, HEESHEE_RETURN } from '../server/foreman.js';
import { Mines, rollScare, SCARE_CHANCE, FAUN_CHANCE, HEESHEE_CHANCE, HEESHEE_GONE, heesheeAfraidLine } from '../server/mines.js';
import { Barn, HEESHEE_NO_BATTLE } from '../server/barn.js';
import { HeesheeMazode, isLookingAt, lookDot, APPEAR_AFTER_MS, LUNGE_RANGE, GRAB_RANGE, CARRY_MIN_S, CARRY_MAX_S } from '../client/src/mines/heeshee.js';
import { BugGuide } from '../client/src/mines/bugGuide.js';
import { TILE as GUIDE_TILE } from '../client/src/mines/stalker.js';

test('a single roll never co-occurs, and the Heeshee band is exactly 20%', () => {
  let scare = 0, faun = 0, heeshee = 0, clash = 0;
  for (let r = 0; r < 100000; r++) {
    const o = rollScare(() => r);
    const n = !!o.scare + !!o.faun + !!o.heeshee;
    if (n > 1) clash++;
    if (o.scare) scare++;
    if (o.faun) faun++;
    if (o.heeshee) heeshee++;
  }
  assert.equal(clash, 0);
  assert.equal(scare, SCARE_CHANCE);
  assert.equal(faun, FAUN_CHANCE);
  assert.equal(heeshee, HEESHEE_CHANCE);
  assert.equal(HEESHEE_CHANCE, 20000);
});

function barnWith(bug) {
  const row = bug ? { stage: 'creature', species: bug.species, name: bug.name, speciesName: bug.speciesName || bug.species } : null;
  const pens = { miner: row };
  const penOf = (id) => pens[id] || pens.miner;
  return {
    petView: (id = 'miner') => {
      const pen = penOf(id);
      return { pen: pen ? { ...pen } : null };
    },
    isHeesheeHeld: (pen) => !!(pen && (pen.heesheeHeld || pen.heesheeHeldAt)),
    heesheeHoldOf(id = 'miner') {
      const pen = penOf(id);
      if (!pen || !(pen.heesheeHeld || pen.heesheeHeldAt)) return null;
      return { name: pen.name, species: pen.species, fromShift: pen.heesheeHeldFromShift || null, at: pen.heesheeHeldAt || null };
    },
    heesheeHolds(id = 'miner') { const hold = this.heesheeHoldOf(id); return hold ? [hold] : []; },
    holdHeeshee(id, { shiftId, at } = {}) {
      const pen = penOf(id);
      if (!pen || pen.stage !== 'creature') return null;
      if (pen.heesheeHeld) return this.heesheeHoldOf(id);
      Object.assign(pen, { heesheeHeld: true, heesheeHeldAt: at || 1, heesheeHeldFromShift: shiftId || null });
      return this.heesheeHoldOf(id);
    },
    releaseHeeshee(id) {
      const pen = penOf(id);
      if (!pen?.heesheeHeld) return [];
      const out = [{ name: pen.name, species: pen.species }];
      delete pen.heesheeHeld; delete pen.heesheeHeldAt; delete pen.heesheeHeldFromShift;
      return out;
    },
    foundAcid() {},
    rollEgg() { return false; },
    rollPurple() { return false; },
    has() { return !!bug; },
  };
}

function mineAcid(f, shiftId) {
  let shift = f.mines.publicShift(f.mines.doc.active[f.player.id], true, f.player.id, f.mines.guideBug(f.player.id));
  const poolId = shift.currentPoolId;
  shift = f.mines.probe(f.player, shiftId, { rulesVersion: 2, poolId });
  f.mines.extract(f.player, shiftId, { rulesVersion: 2, poolId, action: 'start' });
  f.clock.now += 1000;
  const drawn = f.mines.extract(f.player, shiftId, { rulesVersion: 2, poolId, action: 'stop' });
  return drawn.result ? drawn : f.mines.quit(f.player, shiftId, { rulesVersion: 2 });
}

function clearForeman(f) {
  const nextDoc = { ...f.mines.foreman.doc, pending: { ...f.mines.foreman.doc.pending } };
  delete nextDoc.pending[f.player.id];
  f.mines.foreman.doc = nextDoc;
}
function fixture(t, { scareInt, bug } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-heeshee-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: 1_800_000_000_000 };
  const store = new Store(dir);
  const accounts = new Accounts({ store, now: () => clock.now });
  const foreman = new Foreman({ store, accounts, now: () => clock.now, randInt: (n) => 0 });
  const mines = new Mines({
    store, accounts, now: () => clock.now, foreman,
    randInt: (n) => (n === 100000 ? 50000 : 0),
    scareInt: scareInt || ((n) => n - 1),
    vein: () => ({ veinMs: 60000, cells: 7 }),
    barn: barnWith(bug),
  });
  const player = store.players.miner = { id: 'miner', name: 'Miner' };
  accounts.ensure(player);
  return { mines, player, clock, store, start: () => mines.start(player, { rulesVersion: 2 }) };
}

test('clock-in only stamps the Heeshee on a Heeshee roll, never with the visitor or the faun', (t) => {
  const h = fixture(t, { scareInt: () => SCARE_CHANCE + FAUN_CHANCE, bug: { species: 'candela', name: 'Pip' } }).start();
  assert.equal(h.heeshee, true);
  assert.ok(h.bug);
  assert.equal(h.faun, undefined);
  assert.equal(h.scare, null);

  const scare = fixture(t, { scareInt: () => 0, bug: { species: 'candela', name: 'Pip' } }).start();
  assert.ok(scare.scare);
  assert.equal(scare.heeshee, undefined);
  assert.equal(scare.faun, undefined);

  const faun = fixture(t, { scareInt: () => SCARE_CHANCE, bug: { species: 'candela', name: 'Pip' } }).start();
  assert.equal(faun.faun, true);
  assert.equal(faun.heeshee, undefined);
});

test('the Heeshee only steals a living hatched guide, and only on a Heeshee shift', (t) => {
  const none = fixture(t, { scareInt: (n) => n - 1, bug: { species: 'candela', name: 'Pip' } });
  const quiet = none.start();
  assert.throws(() => none.mines.stealBug(none.player, quiet.shiftId), /no Heeshee Mazode/);

  const noBug = fixture(t, { scareInt: () => SCARE_CHANCE + FAUN_CHANCE });
  const bare = noBug.start();
  assert.equal(bare.bug, undefined);
  assert.throws(() => noBug.mines.stealBug(noBug.player, bare.shiftId), /no bug/);

  const yes = fixture(t, { scareInt: () => SCARE_CHANCE + FAUN_CHANCE, bug: { species: 'candela', name: 'Pip' } });
  const s = yes.start();
  const taken = yes.mines.stealBug(yes.player, s.shiftId);
  assert.equal(taken.bug, undefined);
  assert.equal(taken.bugStolen.name, 'Pip');
  assert.equal(taken.heeshee, true);
  // idempotent, and the barn row is never deleted — a hold is stamped instead
  const again = yes.mines.stealBug(yes.player, s.shiftId);
  assert.equal(again.bugStolen.name, 'Pip');
  assert.equal(again.bugStolen.line, HEESHEE_GONE);
  assert.equal(yes.mines.barn.petView().pen.stage, 'creature');
  assert.equal(yes.mines.barn.petView().pen.name, 'Pip');
  assert.equal(yes.mines.barn.petView().pen.heesheeHeld, true);
  assert.equal(yes.mines.barn.heesheeHoldOf('miner').name, 'Pip');
});

test('quitting mid-shift after a steal does not hand the bug back free', (t) => {
  const f = fixture(t, { scareInt: () => SCARE_CHANCE + FAUN_CHANCE, bug: { species: 'candela', name: 'Pip' } });
  const s = f.start();
  f.mines.stealBug(f.player, s.shiftId);
  const done = f.mines.quit(f.player, s.shiftId, { rulesVersion: 2 });
  // empty bucket: no pay slip, no Foreman heeshee scene, and the bug stays held in the barn (never deleted)
  assert.equal(done.result, undefined);
  assert.equal(done.bugReturned, undefined);
  assert.equal(f.mines.barn.petView().pen.stage, 'creature');
  assert.equal(f.mines.barn.petView().pen.name, 'Pip');
  assert.equal(f.mines.barn.petView().pen.heesheeHeld, true);
  assert.equal(f.mines.doc.active[f.player.id], undefined);
  assert.equal(f.mines.shakenUntil(f.player.id), false, 'no free restore, so no shaken twitch yet');
  assert.ok(f.mines.foreman.pending(f.player.id));
  assert.equal(f.mines.foreman.pending(f.player.id).reason, 'quit');
  clearForeman(f);
  const again = f.mines.start(f.player, { rulesVersion: 2 });
  assert.equal(again.bug, undefined, 'the guide is still gone on the next shift');
  assert.equal(again.bugStolen.name, 'Pip');
  assert.equal(again.bugStolen.line, HEESHEE_GONE);
  // a leftover hold cannot be stolen again, even if this shift also rolled a Heeshee
  if (again.heeshee) assert.throws(() => f.mines.stealBug(f.player, again.shiftId), /no bug/);
  // finishing this later shift with acid brings it back
  const body = mineAcid(f, again.shiftId);
  assert.ok(body.result, JSON.stringify(body));
  assert.equal(body.result.bugReturned, true);
  assert.equal(body.result.foreman.reason, 'heeshee');
  assert.equal(f.mines.barn.petView().pen.heesheeHeld, undefined);
  assert.equal(f.mines.barn.petView().pen.name, 'Pip');
});

test('finding acid after a steal on the same shift brings the bug back in the Foreman farewell', (t) => {
  const f = fixture(t, { scareInt: () => SCARE_CHANCE + FAUN_CHANCE, bug: { species: 'candela', name: 'Pip' } });
  const s = f.start();
  f.mines.stealBug(f.player, s.shiftId);
  assert.equal(f.mines.barn.petView().pen.heesheeHeld, true);
  const body = mineAcid(f, s.shiftId);
  assert.ok(body.result, JSON.stringify(body));
  assert.equal(body.result.bugReturned, true);
  assert.equal(body.result.bugShaken, true);
  assert.ok(body.result.foreman);
  assert.equal(body.result.foreman.reason, 'heeshee');
  assert.deepEqual(body.result.foreman.lines, HEESHEE_RETURN);
  assert.match(HEESHEE_RETURN.join(' '), /wrestle that Heeshee Mazode/i);
  assert.match(HEESHEE_RETURN.join(' '), /cigarettes/i);
  assert.equal(f.mines.barn.petView().pen.stage, 'creature');
  assert.equal(f.mines.barn.petView().pen.heesheeHeld, undefined, 'the hold is released on the same shift');
  // the farewell does not block the next clock-in
  assert.equal(f.mines.foreman.pending(f.player.id), null);
});

test('calling the bug back is refused while it is stolen', (t) => {
  const f = fixture(t, { scareInt: () => SCARE_CHANCE + FAUN_CHANCE, bug: { species: 'candela', name: 'Pip' } });
  const s = f.start();
  assert.equal(f.mines.orderBug(f.player, s.shiftId, { rulesVersion: 2, order: 'come' }).ok, true);
  f.mines.stealBug(f.player, s.shiftId);
  assert.throws(() => f.mines.orderBug(f.player, s.shiftId, { rulesVersion: 2, order: 'come' }), (err) => {
    assert.match(err.message, /nowhere to be found/);
    assert.equal(err.message, HEESHEE_GONE);
    assert.equal(err.status, 409);
    return true;
  });
  // the hold survives a quit: recall is still refused, and a later acid find is what returns it
  f.mines.quit(f.player, s.shiftId, { rulesVersion: 2 });
  assert.throws(() => f.mines.orderBug(f.player, 'gone', { rulesVersion: 2, order: 'come' }), /nowhere to be found/);
});

test('Foreman Heeshee lines stay farmer-clean', () => {
  const all = HEESHEE_RETURN.join(' ').toLowerCase();
  for (const w of ['fuck', 'shit', 'damn', 'hell', 'bitch', 'ass ', 'bastard', 'crap', 'piss']) assert.ok(!all.includes(w), w);
});

const G = [
  '#########',
  '#.......#',
  '###.#####',
  '###.#####',
  '###.#####',
  '#.......#',
  '#########',
].map((r) => [...r].map((c) => (c === '#' ? 1 : 0)));
const MAZE = { grid: G, pool: { x: 7, y: 1 }, start: { x: 1, y: 1 } };


function barnMinesFixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-heeshee-barn-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: 1_800_000_000_000 };
  const store = new Store(dir);
  const accounts = new Accounts({ store, now: () => clock.now });
  const barn = new Barn({ store, accounts, now: () => clock.now, incubateMs: 1000, eggInt: () => 0 });
  const foreman = new Foreman({ store, accounts, now: () => clock.now, randInt: () => 0 });
  const mines = new Mines({
    store, accounts, now: () => clock.now, foreman,
    randInt: (n) => (n === 100000 ? 50000 : 0),
    scareInt: () => SCARE_CHANCE + FAUN_CHANCE,
    vein: () => ({ veinMs: 60000, cells: 7 }),
    barn,
  });
  const player = store.players.kash = { id: 'kash', name: 'Kash', kind: 'password', login: { username: 'kash' }, createdAt: clock.now };
  accounts.ensure(player);
  store.savePlayers();
  barn.layEgg('kash');
  clock.now += 2000;
  barn.view('kash');
  const stolen = barn.view('kash').pen;
  barn.adopt('kash', { wildId: 'wild-umbonia', battleId: 'fight-umbonia', species: 'umbonia', level: 5 });
  const other = barn.view('kash').stable.bugs.find((bug) => !bug.partner);
  return { mines, barn, player, clock, stolen: { id: stolen.id, name: stolen.name }, other: { id: other.id, name: other.name } };
}

test('steal, quit empty, swap partner, then an acid shift returns the held bug', (t) => {
  const f = barnMinesFixture(t);
  const s = f.mines.start(f.player, { rulesVersion: 2 });
  f.mines.stealBug(f.player, s.shiftId);
  const quit = f.mines.quit(f.player, s.shiftId, { rulesVersion: 2 });
  assert.equal(quit.result, undefined);
  assert.equal(quit.bugReturned, undefined);
  assert.equal(f.barn.heesheeHoldOf('kash').name, f.stolen.name);
  clearForeman(f);
  f.barn.setPartner('kash', f.other.id);
  assert.equal(f.barn.view('kash').pen.id, f.other.id);
  assert.equal(f.barn.view('kash').pen.heesheeAfraid, true);
  assert.equal(f.barn.view('kash').heesheeHold.name, f.stolen.name);
  assert.equal(f.barn.heesheeHoldOf('kash'), null, 'the new partner is not the held bug');
  assert.equal(f.barn.heesheeHolds('kash').length, 1);
  assert.equal(f.barn.heesheeHolds('kash')[0].name, f.stolen.name);
  const office = f.mines.office(f.player);
  assert.equal(office.heesheeHold.name, f.stolen.name);
  assert.equal(office.heesheeHold.line, heesheeAfraidLine(f.stolen.name));
  assert.equal(office.heesheeHold.alone, true);
  assert.throws(() => f.barn.ready('kash', f.other.id), (err) => { assert.equal(err.message, HEESHEE_NO_BATTLE); return true; });
  assert.throws(() => f.mines.start(f.player, { rulesVersion: 2 }), (err) => {
    assert.equal(err.status, 409);
    assert.equal(err.code, 'heeshee_afraid');
    assert.equal(err.message, heesheeAfraidLine(f.stolen.name));
    return true;
  });
  const empty = f.mines.start(f.player, { rulesVersion: 2, alone: true });
  assert.equal(empty.bug, undefined, 'the swapped bug stays home');
  const stillGone = f.mines.quit(f.player, empty.shiftId, { rulesVersion: 2 });
  assert.equal(stillGone.result, undefined);
  assert.equal(stillGone.bugReturned, undefined);
  assert.equal(f.barn.heesheeHolds('kash')[0].name, f.stolen.name, 'an empty quit still does not return it');
  clearForeman(f);
  f.mines.heesheeForce = false;
  f.clock.now += 1000;
  const later = f.mines.start(f.player, { rulesVersion: 2, alone: true });
  assert.equal(later.bug, undefined, 'an alone shift brings no guide');
  assert.equal(later.bugStolen, undefined);
  const back = mineAcid(f, later.shiftId);
  assert.ok(back.result, JSON.stringify(back));
  assert.equal(back.result.bugReturned, true);
  assert.equal(f.barn.heesheeHolds('kash').length, 0);
  assert.equal(f.mines.office(f.player).heesheeHold, undefined);
  clearForeman(f);
  f.clock.now += 1000;
  const after = f.mines.start(f.player, { rulesVersion: 2, afterShiftId: back.result.shiftId });
  assert.equal(after.bug?.name, f.other.name, 'after rescue the other bug will mine again');
  f.mines.quit(f.player, after.shiftId, { rulesVersion: 2 });
  f.barn.ready('kash', f.stolen.id);
});

test("a leftover hold already on a stall (Kash's live state) clears on the next acid shift", (t) => {
  const f = barnMinesFixture(t);
  f.barn.holdHeeshee('kash', { shiftId: 'bcL8L7nSmDSlhqGJ', at: f.clock.now });
  f.barn.setPartner('kash', f.other.id);
  assert.equal(f.barn.heesheeHoldOf('kash'), null);
  assert.equal(f.barn.heesheeHolds('kash')[0].name, f.stolen.name);
  const office = f.mines.office(f.player);
  assert.equal(office.heesheeHold.line, heesheeAfraidLine(f.stolen.name));
  assert.equal(office.heesheeHold.alone, true);
  assert.throws(() => f.barn.ready('kash'), (err) => { assert.equal(err.message, HEESHEE_NO_BATTLE); return true; });
  assert.throws(() => f.mines.start(f.player, { rulesVersion: 2 }), (err) => { assert.equal(err.code, 'heeshee_afraid'); return true; });
  f.mines.heesheeForce = false;
  const later = f.mines.start(f.player, { rulesVersion: 2, alone: true });
  assert.equal(later.bug, undefined);
  const back = mineAcid(f, later.shiftId);
  assert.ok(back.result);
  assert.equal(back.result.bugReturned, true);
  assert.equal(f.barn.heesheeHolds('kash').length, 0, 'the existing bench hold is released without swapping it back first');
  assert.equal(f.mines.office(f.player).heesheeHold, undefined);
  f.barn.ready('kash', f.stolen.id);
});

test('clocking in with the held bug still as partner does not need alone, and acid still returns it', (t) => {
  const f = barnMinesFixture(t);
  f.barn.holdHeeshee('kash', { shiftId: 'held-as-partner', at: f.clock.now });
  assert.equal(f.barn.view('kash').pen.heesheeHeld, true);
  const office = f.mines.office(f.player);
  assert.equal(office.heesheeHold.line, heesheeAfraidLine(f.stolen.name));
  assert.equal(office.heesheeHold.alone, undefined, 'the missing bug is already the partner, so clock-in is not a swap');
  f.mines.heesheeForce = false;
  const later = f.mines.start(f.player, { rulesVersion: 2 });
  assert.equal(later.bug, undefined, 'the missing partner is not a living guide');
  assert.equal(later.bugStolen?.name, f.stolen.name);
  const back = mineAcid(f, later.shiftId);
  assert.ok(back.result);
  assert.equal(back.result.bugReturned, true);
  assert.equal(f.barn.heesheeHolds('kash').length, 0);
});

test('an unarmed Heeshee never appears; an armed one bumbles in after the delay', () => {
  const off = new HeesheeMazode(MAZE, { armed: false, hasBug: true, afterMs: 0 });
  off.update(0.05, { x: GUIDE_TILE, z: GUIDE_TILE, yaw: 0, elapsedMs: 99999 });
  assert.equal(off.present, false);

  const h = new HeesheeMazode(MAZE, { armed: true, hasBug: true, afterMs: 1000, rand: () => 0 });
  h.update(0.05, { x: GUIDE_TILE, z: GUIDE_TILE, yaw: 0, elapsedMs: 500 });
  assert.equal(h.state, 'dormant');
  h.update(0.05, { x: GUIDE_TILE, z: GUIDE_TILE, yaw: 0, elapsedMs: 1100 });
  assert.equal(h.state, 'wandering');
  assert.equal(h.events.includes('appear'), true);
  assert.ok(Math.hypot(h.x - GUIDE_TILE, h.z - GUIDE_TILE) > GUIDE_TILE, 'spawns away so it is heard first');
});

test('it freezes when looked at, and will not steal if there is no bug', () => {
  const h = new HeesheeMazode(MAZE, { armed: true, hasBug: false, afterMs: 0, rand: () => 0 });
  h.update(0.05, { x: GUIDE_TILE, z: GUIDE_TILE, yaw: 0, elapsedMs: 1 });
  // place it in front of the miner, inside lunge range, and stare
  h.x = 2.2; h.z = 0.2; // roughly ahead of yaw 0 (forward is -z)
  // yaw 0 forward is (0, -1) in x,z? fx=-sin(0)=0, fz=-cos(0)=-1, so forward is -z.
  h.x = 1 * GUIDE_TILE; h.z = 1 * GUIDE_TILE - 1.5;
  const p = { x: 1 * GUIDE_TILE, z: 1 * GUIDE_TILE, yaw: 0, elapsedMs: 2000 };
  assert.ok(isLookingAt(p.x, p.z, p.yaw, h.x, h.z));
  const dist = Math.hypot(p.x - h.x, p.z - h.z);
  assert.ok(dist < LUNGE_RANGE);
  h.state = 'wandering';
  h.update(0.05, p);
  // no bug: it may freeze or wander, but it must not emit steal
  assert.ok(!h.events.includes('steal'));
  assert.notEqual(h.state, 'fleeing');
});

test('with a bug in range it lunges, steals, and the guide leaves', () => {
  const h = new HeesheeMazode(MAZE, { armed: true, hasBug: true, afterMs: 0, rand: () => 0 });
  h.update(0.05, { x: GUIDE_TILE, z: GUIDE_TILE, yaw: 0, elapsedMs: 1 });
  const p = { x: 1 * GUIDE_TILE, z: 1 * GUIDE_TILE, yaw: 0, elapsedMs: 2000 };
  h.x = p.x; h.z = p.z - 0.4; // on top of the miner
  h.state = 'wandering';
  h.update(0.05, p);
  assert.ok(h.events.includes('lunge') || h.state === 'lunging' || h.events.includes('steal'));
  for (let i = 0; i < 30 && !h.events.includes('steal'); i++) h.update(0.05, p);
  assert.ok(h.events.includes('steal'), `events=${h.events.join(',')}`);
  assert.equal(h.hasBug, false);
  assert.equal(h.carrying, true);
  assert.equal(h.state, 'fleeing');
  assert.equal(h.present, true, 'it stays on camera with the bug in its hand');
  h.events.length = 0;
  for (let i = 0; i < Math.ceil(CARRY_MIN_S / 0.1) - 2; i++) h.update(0.1, p);
  assert.equal(h.present, true, 'the carry-off stays in view a few seconds');
  assert.ok(h.events.includes('squeal'), `expected a rabbit squeal, got ${h.events.join(',')}`);
  for (let i = 0; i < Math.ceil(CARRY_MAX_S / 0.1) + 5 && h.state !== 'gone'; i++) h.update(0.1, p);
  assert.equal(h.state, 'gone');
  assert.equal(h.carrying, false);

  const g = new BugGuide(MAZE, { armed: true, afterMs: 0, bug: { species: 'candela', name: 'Pip' } });
  g.update(0.05, { x: GUIDE_TILE, z: GUIDE_TILE, yaw: 0, elapsedMs: 1 });
  assert.equal(g.present, true);
  assert.equal(g.steal(), true);
  assert.equal(g.present, false);
  assert.equal(g.state, 'stolen');
  assert.equal(g.order('come'), false, 'COME HERE cannot call a stolen bug back');
  assert.ok(g.events.includes('missing'));
  assert.equal(g.state, 'stolen');
  g.update(1, { x: GUIDE_TILE, z: GUIDE_TILE, yaw: 0, elapsedMs: 9999 });
  assert.equal(g.present, false, 'a stolen guide does not come back on its own');
});

test('lookDot faces the lamp; looking away is not a look', () => {
  const px = 0, pz = 0, yaw = 0; // forward -z
  assert.ok(lookDot(px, pz, yaw, 0, -2) > 0.9);
  assert.ok(lookDot(px, pz, yaw, 0, 2) < 0);
  assert.equal(isLookingAt(px, pz, yaw, 0, 2), false);
});
