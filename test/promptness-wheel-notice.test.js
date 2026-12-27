import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn } from '../server/barn.js';
import { Shop } from '../server/shop.js';
import { PromptnessBonus } from '../server/promptness-bonus.js';

const tmpDir = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bba-promptness-wheel-notice-'));
const mstNoon = (y, m, d) => Date.UTC(y, m - 1, d, 19, 0, 0);
const mstAfterMidnight = (y, m, d) => Date.UTC(y, m - 1, d, 7, 5, 0);

function makeTable(code, playerIds) {
  const seats = playerIds.map((pid) => ({ playerId: pid, name: pid, stack: 100 }));
  return {
    code, name: `Table ${code}`, status: 'playing', bots: null, seats,
    ledger: Object.fromEntries(playerIds.map((pid) => [pid, { name: pid, in: 100, out: 0 }])),
    settings: { maxPlayers: 9, buyIn: 100, smallBlind: 1, bigBlind: 2, turnSeconds: 86400 },
    createdAt: 1,
  };
}

function setup(dir) {
  let clock = mstNoon(2026, 12, 10);
  const store = new Store(dir);
  const accounts = new Accounts({ store, now: () => clock });
  const barn = new Barn({ store, accounts, now: () => clock });
  const shop = new Shop({ store, accounts, barn, now: () => clock });
  const alice = { id: 'alice', name: 'Alice', createdAt: 1 };
  store.players.alice = alice;
  accounts.ensure(alice);
  store.savePlayers();
  for (let i = 1; i <= 6; i++) store.saveTable(makeTable('A' + i, ['alice', 'other']));
  const bonus = new PromptnessBonus({ store, accounts, shop, barn, now: () => clock, randInt: () => 0, tickMs: 0 });
  // Settle midnight after days Dec 10 .. Dec 10+n-1, so Alice qualifies each day.
  const settleDays = (n, from = 11) => { for (let i = 0; i < n; i++) { clock = mstAfterMidnight(2026, 12, from + i); bonus.tick(); } };
  return { store, alice, bonus, settleDays, setClock: (t) => { clock = t; } };
}

test('wheel notice appears when a spin is granted, and claiming the only spin dismisses it', () => {
  const dir = tmpDir();
  try {
    const { alice, bonus, settleDays } = setup(dir);
    settleDays(5); // days 1-4 cash, day 5 wheel spin
    let st = bonus.status(alice);
    assert.equal(st.unclaimedSpins, 1);
    assert.equal(st.notice?.kind, 'wheel');
    assert.match(st.notice.title, /Wheel spin unlocked/);
    assert.equal(bonus.doc.notices.alice.dismissed, false);

    const res = bonus.spin(alice);
    assert.equal(res.status.unclaimedSpins, 0);
    assert.equal(res.status.notice, null, 'spin response status has no wheel notice');
    assert.equal(bonus.noticeFor(alice.id), null);
    assert.equal(bonus.status(alice).notice, null);
    assert.equal(bonus.doc.notices.alice.dismissed, true, 'wheel notice persisted as dismissed');
    bonus.shutdown();

    // Survives a reload from disk.
    const store2 = new Store(dir);
    const accounts2 = new Accounts({ store: store2, now: () => mstNoon(2026, 12, 15) });
    const bonus2 = new PromptnessBonus({ store: store2, accounts: accounts2, now: () => mstNoon(2026, 12, 15), tickMs: 0 });
    assert.equal(bonus2.doc.notices.alice.dismissed, true);
    assert.equal(bonus2.status(store2.players.alice).notice, null);
    bonus2.shutdown();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('claiming 1 of 2 spins keeps the wheel notice until the 2nd spin is claimed', () => {
  const dir = tmpDir();
  try {
    const { alice, bonus, settleDays } = setup(dir);
    settleDays(6); // day 5 and day 6 each grant a spin
    assert.equal(bonus.status(alice).unclaimedSpins, 2);
    assert.equal(bonus.status(alice).notice?.kind, 'wheel');

    bonus.spin(alice);
    let st = bonus.status(alice);
    assert.equal(st.unclaimedSpins, 1);
    assert.equal(st.notice?.kind, 'wheel', 'notice stays while a spin is still waiting');
    assert.equal(bonus.doc.notices.alice.dismissed, false);

    bonus.spin(alice);
    st = bonus.status(alice);
    assert.equal(st.unclaimedSpins, 0);
    assert.equal(st.notice, null);
    assert.equal(bonus.doc.notices.alice.dismissed, true);
    bonus.shutdown();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a pre-existing undismissed wheel notice with 0 unclaimed spins is hidden by noticeFor', () => {
  const dir = tmpDir();
  try {
    const { alice, bonus, settleDays } = setup(dir);
    settleDays(5);
    // Simulate live data from before the fix: spin claimed, but the banner was never dismissed.
    for (const s of Object.values(bonus.doc.spins)) if (s.playerId === alice.id) s.spunAt = 1;
    bonus.doc.notices.alice.dismissed = false;
    assert.equal(bonus.unclaimedSpinsFor(alice.id).length, 0);
    assert.equal(bonus.noticeFor(alice.id), null);
    assert.equal(bonus.status(alice).notice, null);
    bonus.shutdown();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('cash settlement notices are unaffected by spinning and still dismiss normally', () => {
  const dir = tmpDir();
  try {
    const { alice, bonus, settleDays } = setup(dir);
    settleDays(4);
    let st = bonus.status(alice);
    assert.equal(st.notice?.kind, 'cash');
    assert.equal(st.notice.amount, 69);
    assert.equal(st.unclaimedSpins, 0);
    assert.equal(bonus.noticeFor(alice.id)?.kind, 'cash', 'cash notice shows with 0 unclaimed spins');

    const dis = bonus.dismissNotice(alice, st.notice.id);
    assert.equal(dis.notice, null);
    assert.equal(bonus.doc.notices.alice.dismissed, true);

    // Next midnight grants a wheel spin and a fresh wheel notice.
    settleDays(1, 15);
    st = bonus.status(alice);
    assert.equal(st.notice?.kind, 'wheel');
    bonus.spin(alice);
    assert.equal(bonus.status(alice).notice, null);
    bonus.shutdown();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
