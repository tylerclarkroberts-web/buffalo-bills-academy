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

const version = { rulesVersion: 2 };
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
  f.active = () => f.mines.doc.active.lin;
  f.start = () => f.mines.start(f.player, { ...version, afterShiftId: f.mines.doc.completed?.lin?.shiftId });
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
  test((training ? 'training' : 'ordinary') + ' Shaft 7 counts a paid guide once per shift up to the goal', (t) => {
    const f = fixture(t, training), id = f.add();
    for (let n = 1; n <= GUIDE_TRIPS + 1; n++) {
      const s = f.start();
      assert.equal(!!s.training, training);
      assert.equal(f.active().guideId, id);
      const number = n <= GUIDE_TRIPS ? n : undefined;
      assert.equal(s.guideTripNumber, number);
      assert.equal(f.mines.stateFor(f.player).guideTripNumber, number);
      assert.equal(f.start().guideTripNumber, number);
      const { result } = f.dig(s, true);
      assert.ok(result.amount > 0);
      const credit = n <= GUIDE_TRIPS ? { id, name: 'Mittens', trips: n, goal: GUIDE_TRIPS } : undefined;
      assert.deepEqual(result.guideTrip, credit && { ...credit, species: s.bug.species, style: s.bug.style });
      assert.deepEqual(f.player.mining.lastSettlement.guideTrip, credit);
      assert.equal(f.player.mining.history.at(-1).guideTrip, undefined);
      f.restart();
      assert.deepEqual(f.quit(s).result, result);
      assert.deepEqual(f.mines.finish(f.player, s.shiftId, version).result, result);
      assert.deepEqual(f.player.mining.guideTrips, { [id]: Math.min(n, GUIDE_TRIPS) });
      assert.equal(f.player.mining.shifts, n);
    }
  });
}

test('only actual pay counts, including a partial bucket but no empty exit, blackout, or zero-cent result', (t) => {
  const f = fixture(t), id = f.add();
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
  assert.deepEqual(f.player.mining.guideTrips, { [id]: 1 });
});

test('the guide must be eligible at both ends and resuming cannot stamp an old shift', (t) => {
  const f = fixture(t);
  f.add('lamprima', 9);
  let s = f.start();
  assert.ok(!('guideTripNumber' in s));
  f.barn.penOf('lin').xp = xpFor(10);
  assert.equal(f.start().shiftId, s.shiftId);
  f.dig(s);
  assert.equal(f.quit(s).result.guideTrip, undefined);
  for (const invalidate of [
    () => { f.barn.penOf('lin').faintedAt = 1; },
    () => { f.active().heesheeStolen = true; },
    () => { f.barn.penOf('lin').xp = xpFor(9); },
    () => { delete f.active().guideId; },
    () => { f.active().shaft = '13'; },
  ]) {
    f.barn.penOf('lin').xp = xpFor(10);
    delete f.barn.penOf('lin').faintedAt;
    s = f.start();
    f.dig(s);
    invalidate();
    assert.ok(!('guideTripNumber' in f.mines.stateFor(f.player)));
    assert.equal(f.quit(s).result.guideTrip, undefined);
  }
  assert.equal(f.player.mining.guideTrips, undefined);
});

test('a switch to another partner or a switch back before payday cannot claim either trip', (t) => {
  const f = fixture(t), a = f.add(), b = f.add('sagra', 15, 'Pip');
  let s = f.start();
  f.dig(s);
  f.barn.setPartner('lin', b);
  assert.ok(!('guideTripNumber' in f.mines.stateFor(f.player)));
  assert.equal(f.quit(s).result.guideTrip, undefined);
  s = f.start();
  f.barn.setPartner('lin', a);
  f.barn.setPartner('lin', b);
  f.restart();
  assert.equal(f.start().shiftId, s.shiftId);
  assert.ok(!('guideTripNumber' in f.start()));
  f.dig(s);
  assert.equal(f.quit(s).result.guideTrip, undefined);
  assert.equal(f.player.mining.guideTrips, undefined);
  assert.equal(f.dig(f.start(), true).result.guideTrip.id, b);
  f.barn.setPartner('lin', a);
  assert.equal(f.dig(f.start(), true).result.guideTrip.id, a);
  assert.deepEqual(f.player.mining.guideTrips, { [a]: 1, [b]: 1 });
});

test('earned trips unlock the scout at the pyramid, with no progress while closed or after payment', (t) => {
  const f = fixture(t), scout = f.add(), keeper = f.add('sagra', 15, 'Pip');
  f.mines.shaft13Open = false;
  const closed = f.start();
  assert.equal(f.active().guideId, undefined);
  assert.ok(!('guideTripNumber' in closed));
  assert.ok(f.dig(closed, true).result.amount > 0);
  assert.equal(f.player.mining.guideTrips, undefined);

  f.mines.shaft13Open = true;
  for (let n = 0; n < GUIDE_TRIPS; n++) f.dig(f.start(), true);
  f.barn.setPartner('lin', keeper);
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

test('a pending receipt freezes the guide credit across failed wallet and shift writes', (t) => {
  const f = fixture(t), id = f.add(), second = f.add('sagra', 15, 'Pip');
  const s = f.start();
  f.dig(s);
  f.store.commitPlayerDrafts = () => { throw new Error('wallet failure'); };
  assert.throws(() => f.quit(s), /wallet failure/);
  assert.equal(f.player.mining.guideTrips, undefined);
  f.restart();
  const frozen = f.active().settlement.result.guideTrip;
  assert.equal(frozen.id, id);
  f.barn.setPartner('lin', second);
  const save = f.store.saveDoc.bind(f.store);
  f.store.saveDoc = (key, doc) => {
    if (key === 'mines' && !doc.active.lin) throw new Error('receipt failure');
    save(key, doc);
  };
  assert.throws(() => f.quit(s), /receipt failure/);
  f.restart();
  const paid = f.player.bankroll;
  assert.deepEqual(f.quit(s).result.guideTrip, { ...frozen, species: s.bug.species, style: s.bug.style });
  assert.deepEqual(f.player.mining.lastSettlement.guideTrip, frozen);
  assert.equal(f.player.bankroll, paid);
  assert.deepEqual(f.player.mining.guideTrips, { [id]: 1 });
  assert.equal(f.player.mining.shifts, 1);
});

test('a paid return keeps the walking sprite across wardrobe changes, renames, partner changes and retries', t => {
  const f = fixture(t), id = f.add(), other = f.add('sagra', 10, 'Pip');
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
  const trip = { id, name: 'Mittens', trips: 1, goal: GUIDE_TRIPS, species: 'lamprima', style };
  assert.deepEqual(result.guideTrip, trip);
  const before = structuredClone(f.player.mining);
  assert.ok(!JSON.stringify(before).includes('hardhat'));
  result.guideTrip.style.bughat.shape = 'changed';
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
  const id = f.add(), s = f.start();
  const wrong = { ...s.bug, id: id + 1, species: 'sagra' };
  assert.ok(!('guideTripNumber' in f.mines.publicShift(f.active(), true, 'lin', wrong)));
  delete f.active().guideLook;
  const { guideTrip } = f.dig(s, true).result;
  assert.equal(guideTrip.id, id);
  assert.equal(guideTrip.species, s.bug.species);
  assert.deepEqual(guideTrip.style, s.bug.style);
});
