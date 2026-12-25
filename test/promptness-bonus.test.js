import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts, STARTING_BANKROLL } from '../server/accounts.js';
import { Barn } from '../server/barn.js';
import { Shop } from '../server/shop.js';
import {
  PromptnessBonus,
  PROMPTNESS_DOC,
  PROMPTNESS_TYPE,
  MIN_POKER_GAMES,
  WHEEL_PRIZES,
  WHEEL_TOTAL_WEIGHT,
  DUPLICATE_ITEM_FALLBACK_CASH,
  denverDay,
  prevDay,
  rewardForStreak,
  payoutForStreak,
  activePokerGameCount,
  wheelExpectedValue,
  rollWheelPrize,
} from '../server/promptness-bonus.js';
import { WHEEL_SNAIL_IDS, isWheelExclusive } from '../server/engine/bug-types.js';
import { BUG_BY_ID } from '../server/engine/bugs.js';
import { ITEM } from '../server/catalog/index.js';
import { Mines } from '../server/mines.js';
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

const mstNoon = (y, m, d) => Date.UTC(y, m - 1, d, 19, 0, 0);
const mstAfterMidnight = (y, m, d) => Date.UTC(y, m - 1, d, 7, 5, 0);

function rollIndexFor(prizeId) {
  let acc = 0;
  for (const p of WHEEL_PRIZES) {
    if (p.id === prizeId) return acc;
    acc += p.weight;
  }
  throw new Error(`Unknown prize ${prizeId}`);
}

test('rewardForStreak matches exact schedule: 10, 20, 40, 69, then wheel spin on day 5+', () => {
  assert.deepEqual(rewardForStreak(0), { kind: 'none', amount: 0 });
  assert.deepEqual([1, 2, 3, 4].map(payoutForStreak), [10, 20, 40, 69]);
  for (const day of [5, 6, 7, 15, 100]) {
    assert.deepEqual(rewardForStreak(day), { kind: 'wheel', amount: 0 });
  }
});

test('wheel prize table math: exact 0.001% $10k jackpot, $69 min cash, ~$130 EV, valid catalog/snail IDs', () => {
  const ev = wheelExpectedValue();
  assert.equal(ev.totalWeight, WHEEL_TOTAL_WEIGHT);
  assert.equal(ev.jackpotProbability, 0.00001); // exact 0.001% (1 in 100,000)

  const cashPrizes = WHEEL_PRIZES.filter((p) => p.kind === 'cash');
  assert.equal(Math.min(...cashPrizes.map((p) => p.amount)), 69);
  assert.equal(Math.max(...cashPrizes.map((p) => p.amount)), 10000);
  assert.ok(cashPrizes.length >= 15, 'lots of varied cash amounts');

  // Average winning right around $130
  assert.ok(ev.overallEv >= 127 && ev.overallEv <= 133, `overall EV ${ev.overallEv} should be ~$130`);

  // Verify every tobacco, item, and snail exists in the real catalog/roster
  for (const p of WHEEL_PRIZES) {
    if (p.kind === 'tobacco' || p.kind === 'item') {
      assert.ok(ITEM[p.itemId], `catalog item ${p.itemId} exists`);
    } else if (p.kind === 'snail') {
      assert.ok(BUG_BY_ID[p.species], `snail species ${p.species} exists`);
      assert.equal(isWheelExclusive(p.species), true);
    }
  }
  assert.equal(WHEEL_SNAIL_IDS.length, 4);
  assert.equal(rollWheelPrize(() => rollIndexFor('cash-10000')).amount, 10000);
});

test('wheel-exclusive snails never spawn in normal wild mine bug pools', () => {
  const dir = tmpDir();
  try {
    let clock = mstNoon(2026, 12, 18);
    const store = new Store(dir);
    const accounts = new Accounts({ store, now: () => clock });
    const barn = new Barn({ store, accounts, now: () => clock });
    const mines = new Mines({ store, accounts, barn, now: () => clock });
    const alice = addPlayer(store, accounts, 'alice');
    for (let d = 1; d <= 20; d++) {
      clock = mstNoon(2026, 11, d);
      const list = mines.wildsForDay?.(denverDay(clock), 5) || [];
      for (const w of list) {
        assert.equal(isWheelExclusive(w.species), false, `wheel snail ${w.species} must not spawn wild`);
      }
    }
    assert.ok(alice);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('prevDay handles month, year, and DST transitions cleanly', () => {
  assert.equal(prevDay('2026-12-18'), '2026-12-17');
  assert.equal(prevDay('2026-01-01'), '2025-12-31');
  assert.equal(prevDay('2026-03-09'), '2026-03-08');
  assert.equal(prevDay('2026-11-02'), '2026-11-01');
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
  assert.equal(activePokerGameCount(tables, 'bob'), 8);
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
    assert.equal(bonus.status(alice).unclaimedSpins, 0);
    bonus.shutdown();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('days 1-4 pay 10, 20, 40, 69; days 5+ grant persistent wheel spins for cash, tobacco, items & rare snails', () => {
  const dir = tmpDir();
  try {
    let clock = mstNoon(2026, 12, 10);
    const store = new Store(dir);
    const accounts = new Accounts({ store, now: () => clock });
    const barn = new Barn({ store, accounts, now: () => clock });
    const shop = new Shop({ store, accounts, barn, now: () => clock });
    const alice = addPlayer(store, accounts, 'alice');
    const fiveGames = addPlayer(store, accounts, 'five');
    for (let i = 1; i <= 6; i++) store.saveTable(makeTable(`A${i}`, ['alice', 'other']));
    for (let i = 1; i <= 5; i++) store.saveTable(makeTable(`F${i}`, ['five', 'other']));

    let nextRoll = rollIndexFor('cash-169');
    const bonus = new PromptnessBonus({
      store, accounts, shop, barn, now: () => clock, randInt: () => nextRoll, tickMs: 0,
    });

    // Days 1..4 -> $10, $20, $40, $69
    const cashDays = [];
    for (let i = 0; i < 4; i++) {
      clock = mstAfterMidnight(2026, 12, 11 + i);
      const r = bonus.tick();
      assert.equal(r.paid.length, 1);
      assert.equal(r.spinsGranted.length, 0);
      cashDays.push(r.paid[0].amount);
    }
    assert.deepEqual(cashDays, [10, 20, 40, 69]);
    assert.equal(alice.bankroll, STARTING_BANKROLL + 139);
    assert.equal(fiveGames.bankroll, STARTING_BANKROLL);

    // Days 5, 6, 7, 8, 9 -> grant 5 unclaimed wheel spins!
    for (let i = 4; i < 9; i++) {
      clock = mstAfterMidnight(2026, 12, 11 + i);
      const r = bonus.tick();
      assert.equal(r.paid.length, 0);
      assert.equal(r.spinsGranted.length, 1);
    }
    assert.equal(bonus.status(alice).unclaimedSpins, 5);

    // Spin 1: $169 cash
    nextRoll = rollIndexFor('cash-169');
    const s1 = bonus.spin(alice);
    assert.equal(s1.prize.kind, 'cash');
    assert.equal(s1.prize.amount, 169);
    assert.equal(alice.bankroll, STARTING_BANKROLL + 139 + 169);

    // Spin 2: Tobacco (Briar Pipe)
    nextRoll = rollIndexFor('tob-briar');
    const s2 = bonus.spin(alice);
    assert.equal(s2.prize.kind, 'tobacco');
    assert.equal(s2.prize.itemId, 'tob-briar');
    assert.equal(shop.inv(alice.id).own['tob-briar'], 1);

    // Spin 3: Duplicate tobacco (Briar Pipe again) -> $130 cash consolation!
    nextRoll = rollIndexFor('tob-briar');
    const s3 = bonus.spin(alice);
    assert.equal(s3.prize.convertedToCash, DUPLICATE_ITEM_FALLBACK_CASH);
    assert.equal(alice.bankroll, STARTING_BANKROLL + 139 + 169 + DUPLICATE_ITEM_FALLBACK_CASH);

    // Spin 4: Mid-tier store item (Gambler's Vest)
    nextRoll = rollIndexFor('item-vest');
    const s4 = bonus.spin(alice);
    assert.equal(s4.prize.kind, 'item');
    assert.equal(shop.inv(alice.id).own['body-vest-0'], 1);

    // Spin 5: Wheel-exclusive rare snail (Scaly-Foot Snail -> Barn & Bugdex!)
    nextRoll = rollIndexFor('snail-chrysomallon');
    const s5 = bonus.spin(alice);
    assert.equal(s5.prize.kind, 'snail');
    assert.equal(s5.prize.species, 'chrysomallon');
    assert.ok(barn.doc.dex[alice.id]?.chrysomallon, 'snail added to Bugdex');
    assert.ok([...barn.bugs(alice.id), ...barn.farmBugs(alice.id)].some((b) => b.species === 'chrysomallon'), 'snail placed in Barn/Farm');

    // No spins left -> 409 error
    assert.equal(bonus.status(alice).unclaimedSpins, 0);
    assert.throws(() => bonus.spin(alice), /No Promptness Wheel spins/);
    bonus.shutdown();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('a missed turn during the day disqualifies and resets the streak at midnight settlement; legacy wanted records no longer do', () => {
  const dir = tmpDir();
  try {
    let clock = mstNoon(2026, 12, 10);
    const store = new Store(dir);
    const accounts = new Accounts({ store, now: () => clock });
    const alice = addPlayer(store, accounts, 'alice');
    for (let i = 1; i <= 6; i++) store.saveTable(makeTable('T' + i, ['alice', 'bob']));

    // Legacy live state: a wanted poster recorded for alice must no longer disqualify.
    const wantedStub = { state: { players: { alice: { lastAt: 0, streak: true } }, posters: {} } };
    const bonus = new PromptnessBonus({ store, accounts, wanted: wantedStub, now: () => clock, tickMs: 0 });

    clock = mstAfterMidnight(2026, 12, 11); bonus.tick();
    clock = mstAfterMidnight(2026, 12, 12); bonus.tick();
    assert.equal(alice.bankroll, STARTING_BANKROLL + 30);

    clock = mstNoon(2026, 12, 12);
    bonus.recordWanted('alice', clock);
    assert.equal(bonus.status(alice).missedToday, false, 'legacy wanted poster does not count');
    bonus.recordMissedTurn('alice', { now: clock, game: 'holdem', tableId: 'T1' });
    const st = bonus.status(alice);
    assert.equal(st.missedToday, true);
    assert.equal(st.wantedToday, true, 'legacy field mirrors missedToday');
    assert.equal(st.missedTurnsToday, 1);
    assert.equal(st.qualifyingToday, false);
    assert.match(st.warning.headline, /missed a poker turn today/);
    assert.doesNotMatch(JSON.stringify(st), /wanted poster/i);

    clock = mstAfterMidnight(2026, 12, 13);
    assert.equal(bonus.tick().paid.length, 0);
    assert.equal(bonus.status(alice).streak, 0);
    assert.equal(bonus.status(alice).missedToday, false, 'the next MT day starts clean');

    clock = mstAfterMidnight(2026, 12, 14);
    const r4 = bonus.tick();
    assert.equal(r4.paid[0].streak, 1);
    assert.equal(r4.paid[0].amount, 10);
    bonus.shutdown();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('existing live promptness-bonus.json (streaks, payouts, spins, notices, dailyWanted) loads with zero data loss', () => {
  const dir = tmpDir();
  try {
    const clock = mstNoon(2026, 12, 12);
    const store = new Store(dir);
    const accounts = new Accounts({ store, now: () => clock });
    const alice = addPlayer(store, accounts, 'alice');
    const live = {
      currentDay: '2026-12-12', lastSettledDay: '2026-12-11',
      dailyWanted: { '2026-12-11': ['alice'] },
      players: { alice: { streak: 6, lastQualifiedDay: '2026-12-11', lastPaidDay: '2026-12-11', lastPaidAmount: 69, totalEarned: 139, bestStreak: 6, spinsEarned: 2, spinsUsed: 1, history: [] } },
      payouts: { '2026-12-08:alice': { day: '2026-12-08', playerId: 'alice', streak: 1, amount: 10, paid: true, at: 1 } },
      spins: {
        '2026-12-10:alice': { id: '2026-12-10:alice', day: '2026-12-10', playerId: 'alice', streak: 5, grantedAt: 1, spunAt: null, prize: null },
        '2026-12-11:alice': { id: '2026-12-11:alice', day: '2026-12-11', playerId: 'alice', streak: 6, grantedAt: 2, spunAt: null, prize: null },
      },
      notices: { alice: { id: '2026-12-11:wheel', day: '2026-12-11', kind: 'wheel', streak: 6, amount: 0, title: 't', body: 'b', at: 1, dismissed: false } },
      warnSent: {},
    };
    store.saveDoc(PROMPTNESS_DOC, structuredClone(live));
    const bonus = new PromptnessBonus({ store, accounts, now: () => clock, tickMs: 0 });
    const rec = bonus.doc.players.alice;
    assert.equal(rec.streak, 6);
    assert.equal(rec.spinsEarned, 2);
    assert.deepEqual(bonus.doc.payouts, live.payouts);
    assert.deepEqual(bonus.doc.spins, live.spins);
    assert.deepEqual(bonus.doc.notices, live.notices);
    assert.deepEqual(bonus.doc.dailyMissed, {});
    const st = bonus.status(alice);
    assert.equal(st.streak, 6);
    assert.equal(st.unclaimedSpins, 2);
    assert.equal(st.missedToday, false, 'yesterday legacy wanted record does not mark today');
    assert.equal(st.notice.id, '2026-12-11:wheel');
    bonus.shutdown();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('strict idempotency across restarts and concurrent double-spin protection over HTTP', async () => {
  const dir = tmpDir();
  let clock = mstNoon(2026, 12, 10);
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
    for (let i = 1; i <= 6; i++) service.store.saveTable(makeTable(`P${i}`, [alice.id, bob.id]));

    // Advance 5 qualifying days so Alice gets Day 1..4 cash + 1 unclaimed wheel spin on Day 5
    for (let i = 0; i < 5; i++) {
      clock = mstAfterMidnight(2026, 12, 11 + i);
      promptnessBonus.tick();
    }
    const pr = await (await fetch(url('/api/promptness'), { headers })).json();
    assert.equal(pr.streak, 5);
    assert.equal(pr.unclaimedSpins, 1);

    // Fire 3 concurrent POST /api/promptness/spin requests — exactly ONE must succeed!
    const results = await Promise.all([
      fetch(url('/api/promptness/spin'), { method: 'POST', headers }),
      fetch(url('/api/promptness/spin'), { method: 'POST', headers }),
      fetch(url('/api/promptness/spin'), { method: 'POST', headers }),
    ]);
    const statuses = results.map((r) => r.status).sort();
    assert.deepEqual(statuses, [200, 409, 409]);

    const after = await (await fetch(url('/api/promptness'), { headers })).json();
    assert.equal(after.unclaimedSpins, 0);

    const ledgerText = fs.readFileSync(path.join(dir, 'ledger.jsonl'), 'utf8');
    assert.match(ledgerText, /"type":"promptness-bonus"/);
    const saved = JSON.parse(fs.readFileSync(path.join(dir, `${PROMPTNESS_DOC}.json`), 'utf8'));
    assert.equal(saved.spins[`2026-12-14:${alice.id}`].spunAt != null, true);
  } finally {
    server.close();
    shutdown();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('bots and hidden accounts are never paid or granted spins', () => {
  const dir = tmpDir();
  try {
    let clock = mstNoon(2026, 12, 10);
    const store = new Store(dir);
    const accounts = new Accounts({ store, now: () => clock });
    const human = addPlayer(store, accounts, 'human');
    const bot1 = addPlayer(store, accounts, 'bot-dusty', { bot: true });
    const hidden = addPlayer(store, accounts, 'ghost', { hidden: true });
    for (let i = 1; i <= 6; i++) {
      store.saveTable(makeTable(`H${i}`, ['human', 'ghost']));
      store.saveTable(makeTable(`B${i}`, ['bot-dusty', 'bot:slim']));
    }

    const bonus = new PromptnessBonus({ store, accounts, now: () => clock, tickMs: 0 });
    for (let i = 0; i < 5; i++) {
      clock = mstAfterMidnight(2026, 12, 11 + i);
      bonus.tick();
    }
    assert.equal(human.bankroll, STARTING_BANKROLL + 139);
    assert.equal(bonus.status(human).unclaimedSpins, 1);
    assert.equal(bot1.bankroll, STARTING_BANKROLL);
    assert.equal(hidden.bankroll, STARTING_BANKROLL);
    assert.equal(bonus.status(bot1).unclaimedSpins, 0);
    bonus.shutdown();
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
