// Promptness streak: only poker (Hold'em) missed turns count. Scum, Blackjack, GFR Party, Bichos and
// Colonia timeouts are ignored, including non-poker rows already saved in dailyMissed.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts, STARTING_BANKROLL } from '../server/accounts.js';
import { PromptnessBonus, PROMPTNESS_DOC, MISSED_TURN_GAMES, isPokerMissedTurn } from '../server/promptness-bonus.js';

const mstNoon = (y, m, d) => Date.UTC(y, m - 1, d, 19, 0, 0);
const mstAfterMidnight = (y, m, d) => Date.UTC(y, m - 1, d, 7, 5, 0);
const NON_POKER = ['scum', 'blackjack', 'party', 'bichos', 'colonia'];

function makeTable(code, playerIds) {
  return {
    code, name: 'Table ' + code, status: 'playing', bots: null,
    seats: playerIds.map((pid) => ({ playerId: pid, name: pid, stack: 100 })),
    ledger: Object.fromEntries(playerIds.map((pid) => [pid, { name: pid, in: 100, out: 0 }])),
    settings: { maxPlayers: 9, buyIn: 100, smallBlind: 1, bigBlind: 2, turnSeconds: 86400 },
    createdAt: 1,
  };
}

function setup(clockRef) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-promptness-poker-'));
  const store = new Store(dir);
  const accounts = new Accounts({ store, now: () => clockRef.t });
  const add = (id) => {
    const p = { id, name: id, createdAt: 1 };
    store.players[id] = p;
    accounts.ensure(p);
    store.savePlayers();
    return p;
  };
  for (let i = 1; i <= 6; i++) store.saveTable(makeTable('T' + i, ['alice', 'bob', 'carol']));
  return { dir, store, accounts, add };
}

test('MISSED_TURN_GAMES is poker only', () => {
  assert.deepEqual([...MISSED_TURN_GAMES], ['holdem']);
  assert.equal(isPokerMissedTurn({ game: 'holdem' }), true);
  assert.equal(isPokerMissedTurn({ game: 'HOLDEM' }), true);
  assert.equal(isPokerMissedTurn({ game: null }), true, 'legacy rows without a game are poker');
  for (const g of NON_POKER) assert.equal(isPokerMissedTurn({ game: g }), false, g);
});

test('poker missed turns still record and break the streak; non-poker missed turns are not recorded', () => {
  const clock = { t: mstNoon(2026, 12, 22) };
  const { dir, store, accounts, add } = setup(clock);
  try {
    const alice = add('alice'), bob = add('bob'), carol = add('carol');
    const bonus = new PromptnessBonus({ store, accounts, now: () => clock.t, tickMs: 0 });
    clock.t = mstAfterMidnight(2026, 12, 23); bonus.tick();
    clock.t = mstAfterMidnight(2026, 12, 24); bonus.tick();
    assert.equal(bonus.status(alice).streak, 2);
    assert.equal(bonus.status(bob).streak, 2);

    clock.t = mstNoon(2026, 12, 24);
    for (const g of NON_POKER) {
      assert.equal(bonus.recordMissedTurn(bob.id, { now: clock.t, game: g, tableId: 'X' + g }), false, g + ' is ignored');
      assert.equal(bonus.recordMissedTurn(carol.id, { now: clock.t, game: g, tableId: 'X' + g }), false, g + ' is ignored');
    }
    assert.equal(bonus.doc.dailyMissed['2026-12-24'], undefined, 'non-poker misses are never written');
    for (const p of [bob, carol]) {
      const st = bonus.status(p);
      assert.equal(st.missedToday, false);
      assert.equal(st.missedTurnsToday, 0);
      assert.equal(st.warning, null);
      assert.equal(st.qualifyingToday, true);
    }

    assert.equal(bonus.recordMissedTurn(alice.id, { now: clock.t, game: 'holdem', tableId: 'T1' }), true);
    assert.equal(bonus.recordMissedTurn(alice.id, { now: clock.t, game: 'party', tableId: 'KC2L7' }), false);
    const st = bonus.status(alice);
    assert.equal(st.missedToday, true);
    assert.equal(st.missedTurnsToday, 1, 'only the poker miss is counted');
    assert.equal(st.warning.kind, 'missed');
    assert.equal(st.warning.lastGame, 'holdem');
    assert.match(st.warning.headline, /missed a poker turn today/);
    assert.equal(bonus.doc.dailyMissed['2026-12-24'][alice.id].length, 1);

    clock.t = mstAfterMidnight(2026, 12, 25);
    const r = bonus.tick();
    assert.equal(bonus.status(alice).streak, 0, 'poker miss resets the streak');
    assert.ok(!r.paid.some((x) => x.playerId === alice.id));
    for (const p of [bob, carol]) {
      const paid = r.paid.find((x) => x.playerId === p.id);
      assert.ok(paid, p.id + ' keeps the streak despite non-poker timeouts');
      assert.equal(paid.streak, 3);
      assert.equal(paid.amount, 40);
      assert.equal(p.bankroll, STARTING_BANKROLL + 10 + 20 + 40);
    }
    bonus.shutdown();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('existing non-poker entries already saved in dailyMissed (e.g. 2026-12-24 party KC2L7) are ignored by status and settlement', () => {
  const clock = { t: mstNoon(2026, 12, 23) };
  const { dir, store, accounts, add } = setup(clock);
  try {
    const alice = add('alice'), bob = add('bob'), carol = add('carol');
    let bonus = new PromptnessBonus({ store, accounts, now: () => clock.t, tickMs: 0 });
    clock.t = mstAfterMidnight(2026, 12, 24); bonus.tick();
    assert.equal(bonus.status(alice).streak, 1);
    bonus.shutdown();

    // Simulate rows written by the old code on Dec 24 (Christmas Eve), before the poker-only change.
    const doc = store.loadDoc(PROMPTNESS_DOC, null);
    assert.equal(doc.currentDay, '2026-12-24');
    doc.dailyMissed['2026-12-24'] = {
      alice: [{ game: 'party', tableId: 'KC2L7', at: 1798176548972 }],
      bob: [{ game: 'party', tableId: 'KC2L7', at: 1798176548972 }, { game: 'scum', tableId: 'SCUM01', at: 1798176548973 }],
      carol: [{ game: 'party', tableId: 'KC2L7', at: 1798176548972 }, { game: 'holdem', tableId: 'T2', at: 1798176600000 }, { game: 'blackjack', tableId: 'BJ1', at: 1798176700000 }],
    };
    store.saveDoc(PROMPTNESS_DOC, doc);

    clock.t = mstNoon(2026, 12, 24) + 11 * 3600e3; // ~11 PM MT
    bonus = new PromptnessBonus({ store, accounts, now: () => clock.t, tickMs: 0 });

    for (const p of [alice, bob]) {
      const st = bonus.status(p);
      assert.equal(st.missedToday, false, p.id + ' party/scum rows do not count');
      assert.equal(st.wantedToday, false);
      assert.equal(st.missedTurnsToday, 0);
      assert.equal(st.warning, null);
      assert.equal(st.qualifyingToday, true);
      assert.equal(st.streak, 1);
      assert.notEqual(st.nextReward.kind, 'none');
    }
    const cs = bonus.status(carol);
    assert.equal(cs.missedToday, true, 'carol also has a poker miss, which still counts');
    assert.equal(cs.missedTurnsToday, 1);
    assert.equal(cs.warning.count, 1);
    assert.equal(cs.warning.lastGame, 'holdem');

    clock.t = mstAfterMidnight(2026, 12, 25);
    const r = bonus.tick();
    assert.equal(r.settled, true);
    assert.equal(r.day, '2026-12-24');
    for (const p of [alice, bob]) {
      const paid = r.paid.find((x) => x.playerId === p.id);
      assert.ok(paid, p.id + ' qualifies on Dec 24');
      assert.equal(paid.streak, 2);
      assert.equal(paid.amount, 20);
      assert.equal(bonus.status(p).streak, 2);
    }
    assert.equal(bonus.status(carol).streak, 0, 'poker miss still resets');
    assert.ok(!r.paid.some((x) => x.playerId === carol.id));
    // Saved rows are left as-is on disk (read-time filter only).
    assert.equal(bonus.doc.dailyMissed['2026-12-24'].alice[0].game, 'party');
    bonus.shutdown();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
