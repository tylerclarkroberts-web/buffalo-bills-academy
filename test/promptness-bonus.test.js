import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts, STARTING_BANKROLL } from '../server/accounts.js';
import {
  PromptnessBonus,
  PROMPTNESS_DOC,
  PROMPTNESS_TYPE,
  MIN_POKER_GAMES,
  denverDay,
  prevDay,
  payoutForStreak,
  activePokerGameCount,
} from '../server/promptness-bonus.js';
import { createApp } from '../server/app.js';

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'bba-promptness-'));
}

function makeTable(code, playerIds, { status = 'playing', bots = null, seatOverrides = {} } = {}) {
  const seats = playerIds.map((pid) => ({
    playerId: pid,
    name: pid,
    stack: 100,
    ...(seatOverrides[pid] || {}),
  }));
  return {
    code,
    name: `Table ${code}`,
    status,
    bots,
    seats,
    ledger: Object.fromEntries(playerIds.map((pid) => [pid, { name: pid, in: 100, out: 0 }])),
    settings: { maxPlayers: 9, buyIn: 100, smallBlind: 1, bigBlind: 2, turnSeconds: 86400 },
    createdAt: 1,
  };
}

function addPlayer(store, accounts, id, { name = id, bot = false, hidden = false } = {}) {
  const p = { id, name, createdAt: 1, ...(bot ? { bot: true } : {}), ...(hidden ? { hidden: true } : {}) };
  store.players[id] = p;
  accounts.ensure(p);
  store.savePlayers();
  return p;
}

// 12:00 PM MST (UTC-7) on YYYY-MM-DD in winter (Dec 2026) -> 19:00 UTC.
const mstNoon = (y, m, d) => Date.UTC(y, m - 1, d, 19, 0, 0);
// 00:05 AM MST (UTC-7) on YYYY-MM-DD in winter -> 07:05 UTC.
const mstAfterMidnight = (y, m, d) => Date.UTC(y, m - 1, d, 7, 5, 0);

test('payoutForStreak matches exact ladder: 10, 20, 40, 80, 160, 320, then 69 forever', () => {
  assert.equal(payoutForStreak(0), 0);
  assert.equal(payoutForStreak(-1), 0);
  assert.deepEqual(
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 30].map(payoutForStreak),
    [10, 20, 40, 80, 160, 320, 69, 69, 69, 69, 69],
  );
});

test('prevDay handles month, year, and DST transitions cleanly', () => {
  assert.equal(prevDay('2026-12-18'), '2026-12-17');
  assert.equal(prevDay('2026-01-01'), '2025-12-31');
  assert.equal(prevDay('2026-03-09'), '2026-03-08'); // spring-forward DST
  assert.equal(prevDay('2026-11-02'), '2026-11-01'); // fall-back DST
});

test('activePokerGameCount requires playing human poker tables and active seats', () => {
  const tables = [
    makeTable('T1', ['alice', 'bob']),
    makeTable('T2', ['alice', 'bob']),
    makeTable('T3', ['alice', 'bob']),
    makeTable('T4', ['alice', 'bob']),
    makeTable('T5', ['alice', 'bob']),
    makeTable('T6', ['alice', 'bob']),
    makeTable('CLOSED1', ['alice', 'bob'], { status: 'closed' }),
    makeTable('LOBBY1', ['alice', 'bob'], { status: 'lobby' }),
    makeTable('BOT1', ['alice', 'bot-1'], { bots: { count: 1 } }),
    makeTable('SITOUT', ['alice', 'bob'], { seatOverrides: { alice: { sittingOut: true } } }),
    makeTable('LEAVING', ['alice', 'bob'], { seatOverrides: { alice: { leaving: true } } }),
  ];
  assert.equal(activePokerGameCount(tables, 'alice'), 6);
  assert.equal(activePokerGameCount(tables, 'bob'), 8); // bob is not sittingOut/leaving in SITOUT/LEAVING
  assert.equal(activePokerGameCount(tables, 'bot-1'), 0);
});

test('first boot initializes cleanly with zero retroactive payouts', () => {
  const dir = tmpDir();
  try {
    let clock = mstNoon(2026, 12, 18);
    const store = new Store(dir);
    const accounts = new Accounts({ store, now: () => clock });
    const alice = addPlayer(store, accounts, 'alice');
    for (let i = 1; i <= 7; i++) store.saveTable(makeTable(`T${i}`, ['alice', 'bob']));

    const bonus = new PromptnessBonus({ store, accounts, now: () => clock, tickMs: 0 });
    assert.equal(alice.bankroll, STARTING_BANKROLL);
    assert.equal(bonus.doc.currentDay, '2026-12-18');
    assert.equal(bonus.doc.lastSettledDay, null);

    // Ticking on the same day pays nothing.
    const r = bonus.tick(clock + 3600_000);
    assert.equal(r.settled, false);
    assert.equal(alice.bankroll, STARTING_BANKROLL);
    bonus.shutdown();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('9 consecutive qualifying days pay 10, 20, 40, 80, 160, 320, 69, 69, 69', () => {
  const dir = tmpDir();
  try {
    let clock = mstNoon(2026, 12, 10);
    const store = new Store(dir);
    const accounts = new Accounts({ store, now: () => clock });
    const ledger = [];
    accounts.onLog = (p, e) => ledger.push({ pid: p.id, ...e });

    const alice = addPlayer(store, accounts, 'alice');
    const fiveGames = addPlayer(store, accounts, 'five');
    for (let i = 1; i <= 6; i++) store.saveTable(makeTable(`A${i}`, ['alice', 'other']));
    for (let i = 1; i <= 5; i++) store.saveTable(makeTable(`F${i}`, ['five', 'other']));

    const bonus = new PromptnessBonus({ store, accounts, now: () => clock, tickMs: 0 });

    const expected = [10, 20, 40, 80, 160, 320, 69, 69, 69];
    const actual = [];
    for (let i = 0; i < expected.length; i++) {
      // Advance past midnight MST to the next day (Dec 11 .. Dec 19).
      clock = mstAfterMidnight(2026, 12, 11 + i);
      const res = bonus.tick();
      assert.equal(res.settled, true);
      assert.equal(res.paid.length, 1);
      assert.equal(res.paid[0].playerId, 'alice');
      assert.equal(res.paid[0].streak, i + 1);
      actual.push(res.paid[0].amount);
    }

    assert.deepEqual(actual, expected);
    const sum = expected.reduce((a, b) => a + b, 0);
    assert.equal(alice.bankroll, STARTING_BANKROLL + sum);
    assert.equal(fiveGames.bankroll, STARTING_BANKROLL); // 5 games never qualifies
    assert.equal(bonus.status(alice).streak, 9);
    assert.equal(bonus.status(alice).nextPayout, 69);
    assert.equal(bonus.status(alice).totalEarned, sum);
    assert.equal(ledger.filter((e) => e.pid === 'alice' && e.type === PROMPTNESS_TYPE).length, 9);
    bonus.shutdown();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('wanted poster put up during the day disqualifies and resets streak even if cleared later that day', () => {
  const dir = tmpDir();
  try {
    let clock = mstNoon(2026, 12, 10);
    const store = new Store(dir);
    const accounts = new Accounts({ store, now: () => clock });
    const alice = addPlayer(store, accounts, 'alice');
    for (let i = 1; i <= 6; i++) store.saveTable(makeTable(`T${i}`, ['alice', 'bob']));

    const wantedStub = { state: { players: { alice: { lastAt: 0, streak: false } }, posters: {} } };
    const bonus = new PromptnessBonus({ store, accounts, wanted: wantedStub, now: () => clock, tickMs: 0 });

    // Day 1 & Day 2 qualify -> $10 + $20
    clock = mstAfterMidnight(2026, 12, 11);
    bonus.tick();
    clock = mstAfterMidnight(2026, 12, 12);
    bonus.tick();
    assert.equal(alice.bankroll, STARTING_BANKROLL + 30);
    assert.equal(bonus.status(alice).streak, 2);

    // On Dec 12 afternoon, a wanted poster is put up for Alice, then she acts and clears it!
    clock = mstNoon(2026, 12, 12);
    wantedStub.state.players.alice = { lastAt: clock, streak: true };
    bonus.recordWanted('alice', clock);
    // Later same day she clears all her turns, so streak is false again:
    wantedStub.state.players.alice.streak = false;
    assert.equal(bonus.status(alice).wantedToday, true);
    assert.equal(bonus.status(alice).qualifyingToday, false);

    // Midnight rolls to Dec 13 -> Dec 12 is disqualified and streak resets to 0.
    clock = mstAfterMidnight(2026, 12, 13);
    const r3 = bonus.tick();
    assert.equal(r3.settled, true);
    assert.equal(r3.paid.length, 0);
    assert.equal(alice.bankroll, STARTING_BANKROLL + 30);
    assert.equal(bonus.status(alice).streak, 0);

    // Dec 13 clean -> restarts at Day 1 ($10).
    clock = mstAfterMidnight(2026, 12, 14);
    const r4 = bonus.tick();
    assert.equal(r4.paid.length, 1);
    assert.equal(r4.paid[0].streak, 1);
    assert.equal(r4.paid[0].amount, 10);
    assert.equal(alice.bankroll, STARTING_BANKROLL + 40);
    bonus.shutdown();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('dropping to <= 5 games resets streak to 0 and restarts at $10', () => {
  const dir = tmpDir();
  try {
    let clock = mstNoon(2026, 12, 10);
    const store = new Store(dir);
    const accounts = new Accounts({ store, now: () => clock });
    const alice = addPlayer(store, accounts, 'alice');
    for (let i = 1; i <= 6; i++) store.saveTable(makeTable(`T${i}`, ['alice', 'bob']));

    const bonus = new PromptnessBonus({ store, accounts, now: () => clock, tickMs: 0 });
    clock = mstAfterMidnight(2026, 12, 11);
    bonus.tick(); // $10 (day 1)
    clock = mstAfterMidnight(2026, 12, 12);
    bonus.tick(); // $20 (day 2)
    assert.equal(bonus.status(alice).streak, 2);

    // Close one table -> Alice now has 5 active games.
    const t6 = store.getTable('T6');
    t6.status = 'closed';
    store.saveTable(t6);

    clock = mstAfterMidnight(2026, 12, 13);
    const r = bonus.tick();
    assert.equal(r.paid.length, 0);
    assert.equal(bonus.status(alice).streak, 0);

    // Reopen a 6th game -> next day restarts at $10.
    store.saveTable(makeTable('T7', ['alice', 'bob']));
    clock = mstAfterMidnight(2026, 12, 14);
    const r2 = bonus.tick();
    assert.equal(r2.paid.length, 1);
    assert.equal(r2.paid[0].streak, 1);
    assert.equal(r2.paid[0].amount, 10);
    assert.equal(alice.bankroll, STARTING_BANKROLL + 40);
    bonus.shutdown();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('strict idempotency across repeated ticks, server restarts, and crash recovery', () => {
  const dir = tmpDir();
  try {
    let clock = mstNoon(2026, 12, 10);
    const store1 = new Store(dir);
    const accounts1 = new Accounts({ store: store1, now: () => clock });
    addPlayer(store1, accounts1, 'alice');
    for (let i = 1; i <= 6; i++) store1.saveTable(makeTable(`T${i}`, ['alice', 'bob']));

    const b1 = new PromptnessBonus({ store: store1, accounts: accounts1, now: () => clock, tickMs: 0 });
    clock = mstAfterMidnight(2026, 12, 11);
    assert.equal(b1.tick().paid.length, 1);
    // Repeated ticks on same day never double-pay.
    assert.equal(b1.tick().paid.length, 0);
    assert.equal(b1.tick(clock + 10_000).paid.length, 0);
    b1.shutdown();

    // Simulate full server restart from disk on the same day.
    const store2 = new Store(dir);
    const accounts2 = new Accounts({ store: store2, now: () => clock });
    const b2 = new PromptnessBonus({ store: store2, accounts: accounts2, now: () => clock, tickMs: 0 });
    assert.equal(b2.tick().paid.length, 0);
    assert.equal(store2.players.alice.bankroll, STARTING_BANKROLL + 10);

    // Simulate crash between writing pending payout row (paid: false) and crediting bankroll.
    b2.doc.payouts['2026-12-11:alice'] = { day: '2026-12-11', playerId: 'alice', streak: 2, amount: 20, paid: false, at: clock };
    b2.save();
    b2.shutdown();

    const store3 = new Store(dir);
    const accounts3 = new Accounts({ store: store3, now: () => clock });
    const b3 = new PromptnessBonus({ store: store3, accounts: accounts3, now: () => clock, tickMs: 0 });
    // Reconcile paid the pending row exactly once:
    assert.equal(store3.players.alice.bankroll, STARTING_BANKROLL + 30);
    assert.equal(b3.doc.payouts['2026-12-11:alice'].paid, true);
    // Running reconcile again is a no-op:
    b3.reconcile();
    assert.equal(store3.players.alice.bankroll, STARTING_BANKROLL + 30);
    b3.shutdown();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('bots and hidden accounts are never paid', () => {
  const dir = tmpDir();
  try {
    let clock = mstNoon(2026, 12, 10);
    const store = new Store(dir);
    const accounts = new Accounts({ store, now: () => clock });
    const human = addPlayer(store, accounts, 'human');
    const bot1 = addPlayer(store, accounts, 'bot-dusty', { bot: true });
    const bot2 = addPlayer(store, accounts, 'bot:slim');
    const hidden = addPlayer(store, accounts, 'ghost', { hidden: true });
    for (let i = 1; i <= 6; i++) {
      store.saveTable(makeTable(`H${i}`, ['human', 'ghost']));
      store.saveTable(makeTable(`B${i}`, ['bot-dusty', 'bot:slim']));
    }

    const bonus = new PromptnessBonus({ store, accounts, now: () => clock, tickMs: 0 });
    clock = mstAfterMidnight(2026, 12, 11);
    const r = bonus.tick();
    assert.equal(r.paid.length, 1);
    assert.equal(r.paid[0].playerId, 'human');
    assert.equal(human.bankroll, STARTING_BANKROLL + 10);
    assert.equal(bot1.bankroll, STARTING_BANKROLL);
    assert.equal(bot2.bankroll, STARTING_BANKROLL);
    assert.equal(hidden.bankroll, STARTING_BANKROLL);
    bonus.shutdown();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('createApp wires /api/promptness, /api/me, /api/profile, ledger.jsonl, and wanted.onPosted', async () => {
  const dir = tmpDir();
  let clock = mstNoon(2026, 12, 18);
  const { app, service, promptnessBonus, shutdown } = createApp({
    dataDir: dir,
    now: () => clock,
    env: { ...process.env, PROMPTNESS_TICK_MS: '0', COLONIA_TICK_MS: '0', SLACK_WANTED_POSTERS: '0' },
  });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    const port = server.address().port;
    const url = (p) => `http://127.0.0.1:${port}${p}`;
    const alice = service.createPlayer('Alice');
    const bob = service.createPlayer('Bob');
    const headers = { Authorization: `Bearer ${alice.token}` };

    for (let i = 1; i <= 6; i++) {
      service.store.saveTable(makeTable(`P${i}`, [alice.id, bob.id]));
    }

    const prRes = await fetch(url('/api/promptness'), { headers });
    assert.equal(prRes.status, 200);
    const pr = await prRes.json();
    assert.equal(pr.activePokerGames, 6);
    assert.equal(pr.minPokerGames, MIN_POKER_GAMES);
    assert.equal(pr.qualifyingToday, true);
    assert.equal(pr.wantedToday, false);
    assert.equal(pr.nextPayout, 10);

    const meRes = await fetch(url('/api/me'), { headers });
    const me = await meRes.json();
    assert.equal(me.promptness.qualifyingToday, true);

    const profRes = await fetch(url('/api/profile'), { headers });
    const prof = await profRes.json();
    assert.equal(prof.promptness.activePokerGames, 6);

    // Advance past midnight MST -> Alice and Bob both get Day 1 ($10), logged to ledger.jsonl.
    clock = mstAfterMidnight(2026, 12, 19);
    const tickRes = promptnessBonus.tick();
    assert.equal(tickRes.settled, true);
    assert.equal(tickRes.paid.length, 2);

    const ledgerText = fs.readFileSync(path.join(dir, 'ledger.jsonl'), 'utf8');
    assert.match(ledgerText, /"type":"promptness-bonus"/);
    assert.match(ledgerText, /\[promptness:2026-12-18\]/);

    // Verify promptness-bonus.json persisted on disk.
    const saved = JSON.parse(fs.readFileSync(path.join(dir, `${PROMPTNESS_DOC}.json`), 'utf8'));
    assert.equal(saved.lastSettledDay, '2026-12-18');
    assert.equal(saved.currentDay, '2026-12-19');
    assert.equal(denverDay(clock), '2026-12-19');
  } finally {
    server.close();
    shutdown();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
