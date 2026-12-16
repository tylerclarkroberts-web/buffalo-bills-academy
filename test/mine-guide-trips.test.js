import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, idOf } from '../server/barn.js';
import { Mines } from '../server/mines.js';
import { xpFor } from '../server/engine/creatures.js';
import { GUIDE_TRIPS } from '../server/valley/offering.js';
import { changeGuide } from '../server/valley/guideSwap.js';

const version = { rulesVersion: 2 };
const gift = { acid: 5, amount: 5 };
function fixture(t, training = false) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-guide-trips-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let time = Date.parse('2032-05-01T18:00:00Z');
  const now = () => time, f = {};
  f.restart = () => {
    const store = new Store(dir), accounts = new Accounts({ store, now });
    const barn = new Barn({ store, accounts, now });
    barn.rollPurple = barn.rollCollect = () => false;
    const mines = new Mines({ store, accounts, now, barn, training, vein: () => ({ cells: 7 }),
      randInt: n => n - 1, scareInt: n => n - 1, poolInt: () => 10000, caveInt: n => n - 1 });
    barn.mines = mines;
    const player = store.players.lin ||= { id: 'lin', name: 'Lin' };
    accounts.ensure(player);
    Object.assign(f, { store, barn, mines, player });
  };
  f.restart();
  f.add = (species = 'lamprima', level = 10, name = 'Mittens') => {
    time += 100;
    return idOf(f.barn.adopt('lin', { species, level, name, wildId: name, battleId: name }));
  };
  f.assignGuide = () => {
    const home = f.add('sagra', 15, 'Pip'), id = f.add();
    changeGuide(f.barn, 'lin', { bug: id, partner: home });
    return { id, home };
  };
  f.active = () => f.mines.doc.active.lin;
  f.start = (options = {}) => f.mines.start(f.player, { ...version, ...options, afterShiftId: f.mines.doc.completed?.lin?.shiftId });
  f.wait = ms => { time += ms; };
  f.care = (action, id = f.player.mining.guideCare?.id) => f.mines.treatGuide(f.player, { action, id });
  f.recover = () => {
    const { care } = f.care('medicine');
    f.wait(care.remainingMs);
    assert.equal(f.care('home').care, null);
  };
  f.quit = (s) => f.mines.quit(f.player, s.shiftId, version);
  f.dig = (s, full = false) => {
    const req = { ...version, poolId: s.currentPoolId };
    f.mines.probe(f.player, s.shiftId, req);
    f.mines.extract(f.player, s.shiftId, { ...req, action: 'start' });
    for (let i = 0; i < 50; i++) {
      time += 500;
      const turn = f.mines.extract(f.player, s.shiftId, { ...req, action: 'continue' });
      if (!full || turn.result) return turn;
    }
    assert.fail('the full bucket never settled');
  };
  return f;
}

for (const training of [false, true]) {
  test((training ? 'training' : 'ordinary') + ' Shaft 7 counts a full bucket once per shift up to the goal', (t) => {
    const f = fixture(t, training), { id } = f.assignGuide();
    for (let n = 1; n <= GUIDE_TRIPS + 1; n++) {
      const s = f.start();
      assert.equal(!!s.training, training);
      assert.equal(f.active().guideId, id);
      const number = n <= GUIDE_TRIPS ? n : undefined;
      assert.equal(s.guideTripNumber, number);
      assert.equal(f.mines.stateFor(f.player).guideTripNumber, number);
      assert.equal(f.start().guideTripNumber, number);
      const before = f.player.bankroll;
      const { result } = f.dig(s, true);
      assert.equal(result.amount, number ? 125 : 120);
      assert.equal(f.player.bankroll, before + result.amount);
      assert.equal(f.player.mining.history.at(-1).amount, result.amount);
      const credit = n <= GUIDE_TRIPS ? { id, name: 'Mittens', trips: n, goal: GUIDE_TRIPS, gift } : undefined;
      assert.deepEqual(result.guideTrip, credit && { ...credit, species: s.bug.species, style: s.bug.style });
      assert.deepEqual(f.player.mining.lastSettlement.guideTrip, credit);
      assert.equal(f.player.mining.history.at(-1).guideTrip, undefined);
      f.restart();
      assert.deepEqual(f.quit(s).result, result);
      assert.deepEqual(f.mines.finish(f.player, s.shiftId, version).result, result);
      assert.deepEqual(f.player.mining.guideTrips, { [id]: Math.min(n, GUIDE_TRIPS) });
      assert.equal(f.player.mining.shifts, n);
      assert.equal(f.player.bankroll, before + result.amount);
      assert.equal(f.player.mining.earned, 120 * n + 5 * Math.min(n, GUIDE_TRIPS));
      if (n === 3) f.recover();
    }
  });
}

test('partial buckets still pay but no partial, empty, blackout or zero-cent return earns a trip', (t) => {
  const f = fixture(t), { id } = f.assignGuide();
  assert.equal(f.quit(f.start()).result, undefined);
  let s = f.start();
  f.dig(s);
  f.active().hp = 0;
  assert.equal(f.quit(s).result, undefined);
  s = f.start();
  f.dig(s);
  f.active().outcome.amount = 0;
  assert.equal(f.quit(s).result.guideTrip, undefined);
  assert.equal(f.player.mining.guideTrips, undefined);
  s = f.start();
  f.dig(s);
  const { result } = f.quit(s);
  assert.ok(result.amount > 0 && result.collected < result.capacity);
  assert.equal(result.guideTrip, undefined);
  assert.equal(result.amount, Math.round(120 * result.collected * 100 / result.capacity) / 100);
  assert.equal(f.player.mining.guideTrips, undefined);
  assert.equal(f.dig(f.start(), true).result.guideTrip.id, id);
});

test('an ambush can fill the bucket but cannot earn a guide trip or a gift', t => {
  const f = fixture(t);
  f.assignGuide();
  const s = f.start();
  f.dig(s);
  f.mines.doc.active.other = { id: 'other-shift', rulesVersion: 2, collected: 100000, startedAt: f.active().startedAt };
  const raid = f.mines.applyRaid({ id: 'raid', winner: 'lin', winnerShift: s.shiftId, loser: 'other', loserShift: 'other-shift' });
  assert.ok(raid.gained > 0);
  f.restart();
  const { result } = f.quit(s);
  assert.equal(result.collected, 100);
  assert.ok(result.amount > 0);
  assert.equal(result.guideTrip, undefined);
  assert.equal(f.player.mining.guideTrips, undefined);
});

test('full-bucket auto-pay only bills worms up to the last mining pulse', t => {
  const f = fixture(t), { id } = f.assignGuide();
  const s = f.start();
  const tick = () => f.dig(s);
  for (let i = 0; i < 38; i++) tick();
  assert.equal(f.active().collected, 95000);
  // A worm lands as the miner takes the last two swings. It starts drinking
  // at the one-second mark, exactly when the bucket reaches the limit.
  f.mines.tickWorms(f.player, { spawn: true });
  const save = f.mines.commit.bind(f.mines);
  f.mines.commit = (pid, shift, receipt) => {
    save(pid, shift, receipt);
    if (shift?.collected === 100000) f.wait(16); // disk write time cannot reduce the payout
  };
  tick();
  const { result } = tick();
  assert.equal(result.collected, 100);
  assert.equal(result.guideTrip.id, id);
});

test('the third rescue follows the same guide through a restart, partner switch, failed payment and one paid vigil', t => {
  const f = fixture(t), { id, home } = f.assignGuide();
  for (let i = 1; i <= 2; i++) f.dig(f.start(), true);
  const partial = f.start();
  f.dig(partial);
  assert.equal(f.quit(partial).result.guideTrip, undefined);
  assert.equal(f.mines.guideCare(f.player), null);
  const s = f.start();
  const { result } = f.dig(s, true);
  const before = f.player.bankroll, logs = f.player.txns.length;
  assert.equal(result.guideTrip.trips, 3);
  assert.equal(f.player.mining.guideCare.id, id);
  f.restart();
  assert.deepEqual(f.quit(s).result, result);
  assert.throws(f.start, { code: 'guide_care', status: 409 });
  f.barn.setPartner('lin', home);
  f.barn.toFarm('lin', id);
  assert.throws(f.start, { code: 'guide_care' });
  assert.equal(f.mines.guideCare(f.player).species, s.bug.species);
  assert.throws(() => f.care('medicine', home), { status: 409 });
  assert.throws(() => f.care('medicine', String(id)), { status: 409 });
  assert.throws(() => f.care('home'), { status: 409 });
  assert.throws(() => f.care('skip'), { status: 400 });
  f.store.commitPlayerDrafts = () => { throw new Error('wallet failure'); };
  assert.throws(() => f.care('medicine'), /wallet failure/);
  assert.equal(f.player.bankroll, before);
  assert.equal(f.player.txns.length, logs);
  assert.equal(f.mines.guideCare(f.player).stage, 'infected');
  f.restart();
  const bill = f.care('medicine');
  assert.equal(bill.bankroll, before - 500);
  assert.equal(bill.care.stage, 'vigil');
  assert.equal(bill.care.remainingMs, 18000);
  f.wait(17999);
  f.restart();
  assert.equal(f.care('medicine').care.remainingMs, 1);
  assert.equal(f.player.txns.length, logs + 1);
  assert.equal(f.player.txns.at(-1).amount, -500);
  assert.throws(() => f.care('home'), { status: 409 });
  assert.throws(() => f.start({ alone: true }), { code: 'guide_care' });
  f.wait(1);
  assert.deepEqual(f.care('home'), { bankroll: before - 500, care: null });
  f.restart();
  assert.deepEqual(f.care('home', id), { bankroll: before - 500, care: null });
  assert.throws(() => f.care('medicine', id), { status: 409 });
  assert.equal(f.player.bankroll, before - 500);
  assert.equal(f.mines.guideCare(f.player), null);
  changeGuide(f.barn, 'lin', { bug: id, partner: home });
  assert.equal(f.start().guideTripNumber, 4);
});

test('the nurse cannot bill for a missing bug or one that would starve during treatment', t => {
  const f = fixture(t), { id } = f.assignGuide();
  for (let i = 0; i < 3; i++) f.dig(f.start(), true);
  const pen = f.barn.penOf('lin', id), before = f.player.bankroll;
  f.wait(f.barn.deathAt(pen) - f.barn.now() - 1000);
  assert.throws(() => f.care('medicine'), /Feed Mittens/);
  f.wait(1000);
  assert.equal(f.mines.guideCare(f.player), null);
  assert.throws(() => f.care('medicine'), { status: 409 });
  assert.equal(f.player.bankroll, before);
  assert.equal(f.start().guideTripNumber, undefined);
});

test('a broke miner can work solo to pay the nurse without taking the patient along', t => {
  const f = fixture(t), { id } = f.assignGuide();
  for (let i = 0; i < 3; i++) f.dig(f.start(), true);
  f.player.bankroll = 400;
  assert.throws(() => f.care('medicine'), { status: 402 });
  assert.equal(f.player.bankroll, 400);
  f.barn.rollPurple = f.barn.rollCollect = () => true;
  f.mines.heesheeForce = true;
  const solo = f.start({ alone: true });
  assert.equal(solo.bug, undefined);
  assert.equal(solo.purple, undefined);
  assert.equal(f.active().collect, undefined);
  f.restart();
  assert.equal(f.mines.guideCare(f.player).solo, true);
  assert.equal(f.start().bug, undefined);
  assert.equal(f.mines.stateFor(f.player).guideTripNumber, undefined);
  assert.throws(() => f.mines.stealBug(f.player, solo.shiftId), /no bug/);
  assert.throws(() => f.care('medicine'), /Finish your shift/);
  assert.equal(f.dig(solo, true).result.guideTrip, undefined);
  assert.equal(f.player.bankroll, 520);
  assert.equal(f.mines.guideCare(f.player).solo, false);
  assert.deepEqual(f.player.mining.guideTrips, { [id]: 3 });
  f.recover();
  assert.equal(f.player.bankroll, 20);
  assert.equal(f.start().guideTripNumber, 4);
});

test('the guide must be eligible at both ends and resuming cannot stamp an old shift', (t) => {
  const f = fixture(t);
  f.assignGuide();
  f.barn.penOf('lin').xp = xpFor(9);
  let s = f.start();
  assert.ok(!('guideTripNumber' in s));
  f.barn.penOf('lin').xp = xpFor(10);
  assert.equal(f.start().shiftId, s.shiftId);
  assert.equal(f.dig(s, true).result.guideTrip, undefined);
  for (const invalidate of [
    () => { f.barn.penOf('lin').faintedAt = 1; },
    () => { f.active().heesheeStolen = true; },
    () => { f.barn.penOf('lin').xp = xpFor(9); },
    () => { delete f.active().guideId; },
    () => { delete f.active().guideHome; },
    () => { f.active().guideHome++; },
    () => { f.active().shaft = '13'; },
  ]) {
    f.barn.penOf('lin').xp = xpFor(10);
    delete f.barn.penOf('lin').faintedAt;
    s = f.start();
    f.dig(s);
    invalidate();
    assert.ok(!('guideTripNumber' in f.mines.stateFor(f.player)));
    assert.equal(f.dig(s, true).result.guideTrip, undefined);
  }
  assert.equal(f.player.mining.guideTrips, undefined);
});

test('an ordinary partner earns the usual pay, with no bond or vial before assignment', t => {
  const f = fixture(t), id = f.add();
  const s = f.mines.start(f.player, { ...version, guideId: id, guideTripNumber: 1 });
  assert.equal(s.bug.id, id);
  assert.ok(!('guideTripNumber' in s));
  assert.ok(!('guideId' in f.active()));
  const { result } = f.dig(s, true);
  assert.equal(result.amount, 120);
  assert.equal(result.guideTrip, undefined);
  assert.equal(f.player.mining.guideTrips, undefined);
});

test('a switch to another partner or a switch back before payday cannot claim either trip', (t) => {
  const f = fixture(t), { id: b, home: a } = f.assignGuide();
  let s = f.start();
  f.dig(s);
  f.barn.setPartner('lin', a);
  assert.ok(!('guideTripNumber' in f.mines.stateFor(f.player)));
  assert.equal(f.dig(s, true).result.guideTrip, undefined);
  changeGuide(f.barn, 'lin', { bug: b, partner: a });
  s = f.start();
  f.barn.setPartner('lin', a);
  f.barn.setPartner('lin', b);
  f.restart();
  assert.equal(f.start().shiftId, s.shiftId);
  assert.ok(!('guideTripNumber' in f.start()));
  assert.equal(f.dig(s, true).result.guideTrip, undefined);
  assert.equal(f.player.mining.guideTrips, undefined);
  assert.equal(f.dig(f.start(), true).result.guideTrip, undefined);
  changeGuide(f.barn, 'lin', { bug: a, partner: b });
  assert.equal(f.dig(f.start(), true).result.guideTrip.id, a);
  f.barn.setPartner('lin', b);
  f.barn.setPartner('lin', a);
  changeGuide(f.barn, 'lin', { bug: b, partner: a });
  assert.equal(f.dig(f.start(), true).result.guideTrip.id, b);
  assert.deepEqual(f.player.mining.guideTrips, { [a]: 1, [b]: 1 });
});

test('a selected guide turns the twin away at the lift on a credited return only', t => {
  const f = fixture(t), { id } = f.assignGuide();
  const run = () => {
    const s = f.start(), before = f.player.bankroll;
    f.active().twin = true;
    const { result } = f.dig(s, true);
    assert.equal(f.player.bankroll, before + result.amount);
    assert.deepEqual(f.quit(s).result, result);
    assert.equal(f.player.bankroll, before + result.amount);
    return result;
  };
  const saved = run();
  assert.equal(saved.guideTrip.id, id);
  assert.equal(saved.guideTrip.stoppedTwin, true);
  assert.deepEqual(saved.guideTrip.gift, gift);
  assert.equal(saved.twin, undefined);
  assert.equal(saved.amount, 125);
  f.restart();
  assert.equal(f.player.mining.lastSettlement.guideTrip.stoppedTwin, true);
  for (let i = 1; i < GUIDE_TRIPS; i++) {
    run();
    if (i === 2) f.recover();
  }
  const ordinary = run();
  assert.equal(ordinary.guideTrip, undefined);
  assert.deepEqual(ordinary.twin, { took: 40 });
  assert.equal(ordinary.amount, 80);
});

test('an assigned farm scout keeps the vial separate from a full bucket, mud and rare finds', t => {
  const f = fixture(t), home = f.add();
  f.add('pyrops', 8, 'Sunny');
  f.add('bocydium', 8, 'Uno');
  const scout = f.add('sagra', 11, 'Pip');
  assert.equal(f.barn.whereIs('lin', scout), 'farm');
  changeGuide(f.barn, 'lin', { bug: scout, partner: home });
  assert.equal(f.barn.whereIs('lin', home), 'farm');
  for (const [outcome, amount, expected] of [['dud', 10, 15], ['motherlode', 10000, 10005], ['normal', 120, 245]]) {
    const s = f.start();
    assert.ok(s.guideTripNumber);
    f.active().outcome = { ...f.active().outcome, outcome, amount };
    f.active().hazard = 2;
    const { result } = f.dig(s, true);
    assert.equal(result.amount, expected);
    assert.equal(result.guideTrip.id, scout);
    assert.deepEqual(result.guideTrip.gift, gift);
    assert.equal(result.collected, result.capacity);
  }
});

test('earned trips unlock the scout at the pyramid, with no progress while closed or after payment', (t) => {
  const f = fixture(t), { id: scout, home: keeper } = f.assignGuide();
  f.mines.shaft13Open = false;
  const closed = f.start();
  assert.equal(f.active().guideId, undefined);
  assert.ok(!('guideTripNumber' in closed));
  assert.ok(f.dig(closed, true).result.amount > 0);
  assert.equal(f.player.mining.guideTrips, undefined);

  f.mines.shaft13Open = true;
  for (let n = 1; n <= GUIDE_TRIPS; n++) {
    f.dig(f.start(), true);
    if (n === 3) f.recover();
  }
  changeGuide(f.barn, 'lin', { bug: keeper, partner: scout });
  const quote = f.barn.shaftOffering('lin');
  assert.equal(quote.bugs.find(b => b.id === scout).trips, GUIDE_TRIPS);
  f.barn.offerShaft('lin', { token: quote.token, bugs: [scout], scout });
  f.restart();
  const paid = f.start();
  assert.equal(f.active().guideId, undefined);
  assert.ok(!('guideTripNumber' in paid));
  assert.equal(f.dig(paid, true).result.guideTrip, undefined);
  assert.equal(f.player.mining.guideTrips[keeper], undefined);
  assert.equal(f.player.mining.shifts, GUIDE_TRIPS + 2);
});

function spareGuide(f) {
  const { id, home } = f.assignGuide();
  for (let n = 1; n <= GUIDE_TRIPS; n++) {
    f.dig(f.start(), true);
    if (n === 3) f.recover();
  }
  changeGuide(f.barn, 'lin', { bug: home, partner: id });
  const { token } = f.barn.shaftOffering('lin');
  f.barn.refuseShaft('lin', { scout: id, token });
  f.barn.setPartner('lin', id);
  return { id, home };
}

test('a Lifetime Partner adds 20% to earned acid once, including after payout recovery', t => {
  const f = fixture(t), { id, home } = spareGuide(f);
  const s = f.start(), opening = f.player.bankroll;
  assert.equal(s.bug.lifetimePartner, true);
  assert.equal(s.guideTripNumber, undefined);
  assert.ok(['heeshee', 'tamperer'].every(k => typeof s.bug.guards[k] === 'boolean'));
  f.restart();
  assert.deepEqual(f.start().bug.guards, s.bug.guards);
  f.active().hazard = 2;
  f.active().twin = true;
  f.store.commitPlayerDrafts = () => { throw new Error('wallet failure'); };
  assert.throws(() => f.dig(s, true), /wallet failure/);
  f.restart();
  f.barn.setPartner('lin', home);
  const { result } = f.quit(s);
  assert.deepEqual(result.twin, { took: 80 });
  assert.deepEqual(result.partnerBonus, { id, name: 'Mittens', amount: 32 });
  assert.equal(result.guideTrip, undefined);
  assert.equal(result.amount, 192);
  assert.equal(f.player.bankroll, opening + 192);
  f.restart();
  assert.deepEqual(f.quit(s).result, result);
  assert.equal(f.player.bankroll, opening + 192);
  const plain = f.start();
  assert.ok(!plain.bug.lifetimePartner && !plain.bug.guards);
  f.barn.setPartner('lin', id);
  assert.ok(!f.start().bug.guards);
  assert.equal(f.dig(plain, true).result.amount, 120, 'a late swap never counts');
});

test('Lifetime Partner guards roll independently per shift and stop after a swap or knockout', t => {
  const f = fixture(t, true), { id, home } = spareGuide(f);
  const s = f.start(), shift = f.active();
  const cases = new Set();
  // Fixed inputs keep this a deterministic check, including restart behavior.
  for (let i = 0; i < 200; i++) {
    const row = { ...shift, id: 'guard-' + i };
    const view = () => f.mines.publicShift(row, true, 'lin', s.bug).bug.guards;
    const rolls = view();
    assert.deepEqual(view(), rolls);
    cases.add(rolls.heeshee + '/' + rolls.tamperer);
  }
  assert.equal(cases.size, 4);
  f.barn.setPartner('lin', home);
  f.barn.setPartner('lin', id);
  f.restart();
  assert.ok(!f.start().bug.guards);
  assert.equal(f.dig(s, true).result.amount, 120);
  const next = f.start();
  assert.ok(next.bug.guards);
  f.dig(next);
  f.barn.penOf('lin').faintedAt = f.barn.now();
  assert.equal(f.start().bug, undefined);
  assert.equal(f.quit(next).result.partnerBonus, undefined);
});

test('Lifetime Partner pay applies to partial ordinary returns, never to empty exits, mud or fixed prizes', t => {
  const f = fixture(t);
  spareGuide(f);
  assert.equal(f.quit(f.start()).result, undefined);
  const shift = f.start();
  f.dig(shift);
  const partial = f.quit(shift).result;
  const earned = Math.round(120 * partial.collected * 100 / partial.capacity) / 100;
  assert.equal(partial.amount, Math.round(earned * 120) / 100);
  assert.ok(partial.partnerBonus.amount > 0);
  for (const [outcome, amount] of [['dud', 10], ['motherlode', 10000]]) {
    const s = f.start();
    f.active().outcome = { ...f.active().outcome, outcome, amount };
    const { result } = f.dig(s, true);
    assert.equal(result.amount, amount);
    assert.equal(result.partnerBonus, undefined);
  }
});

test('a pending receipt freezes the guide credit across failed wallet and shift writes', (t) => {
  const f = fixture(t), { id, home: second } = f.assignGuide();
  const before = f.player.bankroll;
  const s = f.start();
  f.store.commitPlayerDrafts = () => { throw new Error('wallet failure'); };
  assert.throws(() => f.dig(s, true), /wallet failure/);
  assert.equal(f.player.mining.guideTrips, undefined);
  f.restart();
  const frozen = f.active().settlement.result.guideTrip;
  assert.equal(frozen.id, id);
  assert.deepEqual(frozen.gift, gift);
  assert.equal(f.player.bankroll, before);
  f.barn.setPartner('lin', second);
  const save = f.store.saveDoc.bind(f.store);
  f.store.saveDoc = (key, doc) => {
    if (key === 'mines' && !doc.active.lin) throw new Error('receipt failure');
    save(key, doc);
  };
  assert.throws(() => f.quit(s), /receipt failure/);
  f.restart();
  const paid = f.player.bankroll;
  assert.equal(paid, before + f.player.mining.lastSettlement.amount);
  assert.deepEqual(f.quit(s).result.guideTrip, { ...frozen, species: s.bug.species, style: s.bug.style });
  assert.deepEqual(f.player.mining.lastSettlement.guideTrip, frozen);
  assert.equal(f.player.bankroll, paid);
  assert.deepEqual(f.player.mining.guideTrips, { [id]: 1 });
  assert.equal(f.player.mining.shifts, 1);
});

test('a paid return keeps the walking sprite across wardrobe changes, renames, partner changes and retries', t => {
  const f = fixture(t), { id, home: other } = f.assignGuide();
  const pen = f.barn.penOf('lin');
  pen.evo = 1;
  pen.shiny = true;
  f.barn.save();
  const hat = { id: 'hardhat', shape: 'helmet' };
  f.barn.styleOf = () => ({ bughat: hat, gear: 'gear-vest', gearBonus: 12, toyXp: 3 });
  const s = f.start(), style = structuredClone(s.bug.style);
  assert.ok(style.variety && style.shiny && style.evo === 1 && style.bughat);
  assert.ok(!('gearBonus' in style));
  assert.ok(!('guideLook' in s));
  hat.shape = 'cap';
  f.restart();
  assert.deepEqual(f.start().bug.style, style);
  const result = f.dig(f.start(), true).result;
  const trip = { id, name: 'Mittens', trips: 1, goal: GUIDE_TRIPS, gift, species: 'lamprima', style };
  assert.deepEqual(result.guideTrip, trip);
  const before = structuredClone(f.player.mining);
  assert.ok(!JSON.stringify(before).includes('hardhat'));
  result.guideTrip.style.bughat.shape = 'changed';
  result.guideTrip.gift.amount = 0;
  f.barn.rename('lin', { bug: id, name: 'Socks' });
  f.barn.setPartner('lin', other);
  assert.deepEqual(f.quit(s).result.guideTrip, trip);
  f.restart();
  assert.deepEqual(f.mines.start(f.player, version).result.guideTrip, trip);
  assert.deepEqual(f.player.mining, before);
});

test('a walking guide needs a matching ID, including on shifts started before portraits', t => {
  const f = fixture(t);
  assert.ok(!('guideTripNumber' in f.start()));
  f.quit(f.start());
  const { id } = f.assignGuide(), s = f.start();
  const wrong = { ...s.bug, id: id + 1, species: 'sagra' };
  assert.ok(!('guideTripNumber' in f.mines.publicShift(f.active(), true, 'lin', wrong)));
  delete f.active().guideLook;
  const { guideTrip } = f.dig(s, true).result;
  assert.equal(guideTrip.id, id);
  assert.equal(guideTrip.species, s.bug.species);
  assert.deepEqual(guideTrip.style, s.bug.style);
});
