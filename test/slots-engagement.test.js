import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Slots } from '../server/slots/index.js';
import { HobbitHoleSlots } from '../server/slots/hobbitHole.js';
import {
  SlotsEngagement,
  SLOTS_ENGAGEMENT_LIVE,
  SECRET_SYMBOL_ODDS,
  SECRET_SYMBOL_PRIZE,
  SLACK_RATE_LIMITS,
  COLLECTION_SETS,
  denverDay,
  denverWeekKey,
  denverMidnightMs,
  nextMondayDenverMs,
  streakBetFor,
} from '../server/slots/engagement.js';
import { createApp } from '../server/app.js';

function makeHarness({ startMs = Date.parse('2026-12-29T19:00:00Z'), forceSecret = false, slackClient = null, enabled = true } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-slots-eng-'));
  let nowMs = startMs;
  const now = () => nowMs;
  const store = new Store(dir);
  const accounts = new Accounts({ store, now });
  const eng = new SlotsEngagement({ store, now, slackClient, channel: '#test-academy', enabled, forceSecret });
  const slots = new Slots({ store, accounts, now, engagement: eng, jackpotForce: 'off' });
  const hobbit = new HobbitHoleSlots({ store, accounts, now, engagement: eng, jackpotForce: 'off' });
  const makePlayer = (id, name, extra = {}) => {
    const p = { id, name, createdAt: nowMs - 48 * 3600e3, google: { sub: id }, ...extra };
    store.players[id] = p;
    accounts.ensure(p);
    return p;
  };
  return {
    dir, store, accounts, eng, slots, hobbit, makePlayer,
    getNow: () => nowMs,
    setNow: (ms) => { nowMs = ms; },
    advance: (ms) => { nowMs += ms; },
    cleanup: () => fs.rmSync(dir, { recursive: true, force: true }),
  };
}

test('SLOTS_ENGAGEMENT_LIVE defaults to true', () => {
  assert.equal(SLOTS_ENGAGEMENT_LIVE, true);
});

test('America/Denver calendar day and Monday 00:00 week key handle boundaries and DST', () => {
  // Dec 29, 2026 11:59:30 PM MST (UTC-7) -> 2026-12-30T06:59:30Z -> still 2026-12-29 in Denver
  assert.equal(denverDay(Date.parse('2026-12-30T06:59:30Z')), '2026-12-29');
  // 30 seconds later -> 2026-12-30 in Denver
  assert.equal(denverDay(Date.parse('2026-12-30T07:00:00Z')), '2026-12-30');

  // Sunday Jan 3, 2027 23:59:59 MST -> still week of Monday 2026-12-28
  const sunLate = Date.parse('2027-01-04T06:59:59Z');
  assert.equal(denverWeekKey(sunLate), '2026-12-28');
  // Monday Jan 4, 2027 00:00:00 MST -> new week 2027-01-04
  const monStart = Date.parse('2027-01-04T07:00:00Z');
  assert.equal(denverWeekKey(monStart), '2027-01-04');
  assert.equal(nextMondayDenverMs(sunLate), monStart);
  assert.equal(denverMidnightMs('2027-01-04'), monStart);

  // DST spring-forward week (March 2026: Mar 8 is DST transition)
  const monAfterDst = denverMidnightMs('2026-03-09');
  assert.equal(denverDay(monAfterDst), '2026-03-09');
  assert.equal(denverDay(monAfterDst - 1000), '2026-03-08');
});

test('Daily free spin streak progression, $0 cost, reset on missed day, and idempotency', () => {
  const h = makeHarness({ startMs: Date.parse('2026-12-29T18:00:00Z') }); // Tue Dec 29 11 AM MT
  try {
    const p = h.makePlayer('p1', 'Alice');
    const expectedBets = [1, 1, 2, 2, 3, 3, 5, 5];

    for (let dayIdx = 0; dayIdx < expectedBets.length; dayIdx++) {
      const before = p.bankroll;
      const jpBefore = h.slots.jackpot.view().grand;
      const machine = dayIdx % 2 === 0 ? 'tootin-weenies' : 'hobbit-hole';
      const target = machine === 'hobbit-hole' ? h.hobbit : h.slots;

      const res = h.eng.claimDailySpin(p, machine, (effBet, meta) => target.freeSpin(p, effBet, meta));
      assert.equal(res.freeSpin, true);
      assert.equal(res.cost, 0);
      assert.equal(res.bet, expectedBets[dayIdx], `day ${dayIdx + 1} effective bet`);
      assert.equal(res.dailyFree.streak, dayIdx + 1);
      assert.equal(p.bankroll, Math.round((before + res.win) * 100) / 100, 'bankroll only increases by win, $0 debited');
      assert.equal(h.slots.jackpot.view().grand, jpBefore, 'free spin does not touch progressive jackpot');

      // Second claim same Denver day fails with 409
      assert.throws(
        () => h.eng.claimDailySpin(p, machine, (effBet, meta) => target.freeSpin(p, effBet, meta)),
        (e) => e.status === 409 && e.code === 'daily_spin_claimed',
      );

      // Advance 24 hours to next Denver day
      h.advance(24 * 3600e3);
    }

    // Skip a full day -> streak resets to Day 1 ($1)
    h.advance(24 * 3600e3);
    const status = h.eng.dailyStatus(p);
    assert.equal(status.streak, 0);
    assert.equal(status.nextStreak, 1);
    assert.equal(status.effectiveBet, 1);
    const resetRes = h.eng.claimDailySpin(p, 'tootin-weenies', (effBet, meta) => h.slots.freeSpin(p, effBet, meta));
    assert.equal(resetRes.dailyFree.streak, 1);
    assert.equal(resetRes.bet, 1);
  } finally {
    h.cleanup();
  }
});

test('Anti-Sybil: fresh password-only greenhorn blocked from daily free spin; graduated allowed', () => {
  const h = makeHarness();
  try {
    const freshPw = h.makePlayer('pw1', 'FreshAlt', {
      google: null,
      login: { username: 'freshalt', hash: 'fakehash' },
      createdAt: h.getNow() - 2 * 3600e3, // only 2h old
      mining: { shifts: 0 },
    });
    assert.equal(h.eng.dailyStatus(freshPw).eligible, false);
    assert.throws(
      () => h.eng.claimDailySpin(freshPw, 'tootin-weenies', (b, m) => h.slots.freeSpin(freshPw, b, m)),
      (e) => e.status === 403,
    );

    // Graduate: >= 24h old AND >= 3 shifts
    freshPw.createdAt = h.getNow() - 25 * 3600e3;
    freshPw.mining.shifts = 3;
    assert.equal(h.eng.dailyStatus(freshPw).eligible, true);
    const res = h.eng.claimDailySpin(freshPw, 'hobbit-hole', (b, m) => h.hobbit.freeSpin(freshPw, b, m));
    assert.equal(res.freeSpin, true);
  } finally {
    h.cleanup();
  }
});

test('Concurrent HTTP requests to POST /api/slots/daily-spin never double-credit', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-slots-conc-'));
  const { app, service } = createApp({ dataDir: dir, devLogin: true, env: { NODE_ENV: 'test', BJ_TICK_MS: '0' } });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    const port = server.address().port;
    const base = `http://127.0.0.1:${port}`;
    const login = await fetch(`${base}/auth/dev`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Racer', email: 'racer@example.test' }),
    });
    const cookie = login.headers.get('set-cookie').split(';')[0];

    // Fire 6 simultaneous daily-spin requests
    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        fetch(`${base}/api/slots/daily-spin`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', cookie },
          body: JSON.stringify({ machine: 'tootin-weenies' }),
        }).then(async (r) => ({ status: r.status, body: await r.json() })),
      ),
    );
    const ok = results.filter((r) => r.status === 200);
    const conflicts = results.filter((r) => r.status === 409);
    assert.equal(ok.length, 1, 'exactly one concurrent claim succeeds');
    assert.equal(conflicts.length, 5, 'all other concurrent claims rejected with 409');
    assert.equal(service.slotsEngagement.rec(ok[0].body.engagement ? Object.keys(service.slotsEngagement.doc.players)[0] : '').daily.totalClaimed, 1);
  } finally {
    await new Promise((r) => server.close(r));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('Weekly leaderboard ranks by biggest multiplier and resets Monday 00:00 America/Denver', () => {
  // Sunday Jan 3, 2027 10:00 PM MST
  const h = makeHarness({ startMs: Date.parse('2027-01-04T05:00:00Z') });
  try {
    const whale = h.makePlayer('whale', 'Whale');
    const minnow = h.makePlayer('minnow', 'Minnow');

    // Whale bets $100, hits 8x ($800)
    h.eng.recordSpin(whale, { machine: 'tootin-weenies', bet: 100, win: 800, x: 8, grid: [] });
    // Minnow bets $1, hits 45x ($45)
    h.eng.recordSpin(minnow, { machine: 'hobbit-hole', bet: 1, win: 45, x: 45, grid: [], feature: 'cheapRent' });

    const lb1 = h.eng.leaderboardView(minnow);
    assert.equal(lb1.week, '2026-12-28');
    assert.equal(lb1.top[0].playerId, 'minnow', 'higher multiplier beats bigger dollar win');
    assert.equal(lb1.top[0].bestX, 45);
    assert.equal(lb1.top[1].playerId, 'whale');
    assert.equal(lb1.top[1].bestX, 8);

    // Cross Monday 00:00 MST -> resets and archives lastWeek
    h.setNow(Date.parse('2027-01-04T07:05:00Z'));
    const lb2 = h.eng.leaderboardView(minnow);
    assert.equal(lb2.week, '2027-01-04');
    assert.equal(lb2.top.length, 0);
    assert.equal(lb2.lastWeek.week, '2026-12-28');
    assert.equal(lb2.lastWeek.top[0].name, 'Minnow');
    assert.equal(lb2.lastWeek.top[0].bestX, 45);
  } finally {
    h.cleanup();
  }
});

test('Collections record rare symbols and unlock cosmetic-only titles (zero cash)', () => {
  const h = makeHarness();
  try {
    const p = h.makePlayer('col1', 'Collector');
    const startCash = p.bankroll;
    const squatchSet = COLLECTION_SETS.find((s) => s.id === 'squatches');

    // Land first 4 symbols
    const r1 = h.eng.recordSpin(p, { machine: 'tootin-weenies', bet: 1, win: 0, x: 0, grid: squatchSet.symbols.slice(0, 4) });
    assert.equal(r1.newFinds.length, 4);
    assert.equal(r1.newTitles.length, 0);

    // Land 5th symbol -> unlocks cosmetic title, no cash added
    const r2 = h.eng.recordSpin(p, { machine: 'tootin-weenies', bet: 1, win: 0, x: 0, grid: [squatchSet.symbols[4]] });
    assert.equal(r2.newFinds.length, 1);
    assert.equal(r2.newTitles.length, 1);
    assert.equal(r2.newTitles[0].id, squatchSet.reward.id);
    assert.equal(p.bankroll, startCash, 'completing a collection grants zero cash');

    // Can unequip and re-equip unlocked title; cannot equip locked title
    h.eng.setTitle(p, null);
    assert.equal(h.eng.collectionsView(p).equippedTitle, null);
    h.eng.setTitle(p, squatchSet.reward.id);
    assert.equal(h.eng.collectionsView(p).equippedTitle.id, squatchSet.reward.id);
    assert.throws(() => h.eng.setTitle(p, 'parlor_myth'), (e) => e.status === 403);
  } finally {
    h.cleanup();
  }
});

test('Rare secret symbol probability matches 1/SECRET_SYMBOL_ODDS and pays fixed $25 on paid spins only', () => {
  const h = makeHarness();
  try {
    // Deterministic seeded PRNG for 200,000 trials
    let seed = 0x12345678;
    const fastRng = (n) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed % n;
    };
    h.eng.rng = fastRng;

    // Never triggers on free spins
    for (let i = 0; i < 5000; i++) {
      assert.equal(h.eng.rollSecretSymbol('tootin-weenies', { paid: false }), null);
    }

    const trials = 200000;
    let hits = 0;
    for (let i = 0; i < trials; i++) {
      const hit = h.eng.rollSecretSymbol('tootin-weenies', { paid: true });
      if (hit) {
        hits++;
        assert.equal(hit.prize, SECRET_SYMBOL_PRIZE);
        assert.equal(hit.id, 'golden_rat');
      }
    }
    const expected = trials / SECRET_SYMBOL_ODDS; // 500
    assert.ok(hits > expected * 0.8 && hits < expected * 1.2, `expected ~${expected} hits, got ${hits}`);

    // Forced secret on a real spin credits exactly +$25 in addition to normal win and records collection
    h.eng.forceSecret = 'on';
    const p = h.makePlayer('sec1', 'Lucky');
    const before = p.bankroll;
    const spinRes = h.slots.spin(p, 1);
    assert.ok(spinRes.secretSymbol);
    assert.equal(spinRes.secretSymbol.prize, SECRET_SYMBOL_PRIZE);
    assert.equal(p.bankroll, Math.round((before - 1 + spinRes.win + SECRET_SYMBOL_PRIZE) * 100) / 100);
    assert.equal(h.eng.collectionsView(p).sets.find((s) => s.id === 'secrets').collected, 1);
  } finally {
    h.cleanup();
  }
});

test('Slack win posts fire on big hits/bonuses/secrets and obey per-player & global rate limits', () => {
  const posted = [];
  const fakeSlack = {
    postChannel: (channel, payload) => {
      posted.push({ channel, ...payload });
      return Promise.resolve({ ok: true });
    },
  };
  const h = makeHarness({ slackClient: fakeSlack });
  try {
    const p1 = h.makePlayer('s1', 'PlayerOne');
    const p2 = h.makePlayer('s2', 'PlayerTwo');

    // Small win -> no post
    h.eng.recordSpin(p1, { machine: 'tootin-weenies', bet: 1, win: 5, x: 5, grid: [] });
    assert.equal(posted.length, 0);

    // Big win (>=25x and >=$50) -> posts
    h.eng.recordSpin(p1, { machine: 'tootin-weenies', bet: 5, win: 150, x: 30, grid: [] });
    assert.equal(posted.length, 1);
    assert.equal(posted[0].channel, '#test-academy');
    assert.match(posted[0].text, /PlayerOne/);

    // Same player 1 minute later -> blocked by 10-min per-player cooldown
    h.advance(60e3);
    h.eng.recordSpin(p1, { machine: 'hobbit-hole', bet: 5, win: 200, x: 40, grid: [] });
    assert.equal(posted.length, 1);

    // Different player 1 minute later -> blocked by 2-min global gap
    h.eng.recordSpin(p2, { machine: 'hobbit-hole', bet: 5, win: 200, x: 40, grid: [] });
    assert.equal(posted.length, 1);

    // After global gap passes -> p2 can post
    h.advance(SLACK_RATE_LIMITS.globalGapMs);
    h.eng.recordSpin(p2, { machine: 'hobbit-hole', bet: 5, win: 200, x: 40, grid: [], feature: 'cheapRent' });
    assert.equal(posted.length, 2);

    // Global hourly cap (6 posts/hour) stops the 7th post
    for (let i = 3; i <= 8; i++) {
      h.advance(SLACK_RATE_LIMITS.globalGapMs + 1000);
      const px = h.makePlayer(`sp${i}`, `Player${i}`);
      h.eng.recordSpin(px, { machine: 'tootin-weenies', bet: 5, win: 250, x: 50, grid: [] });
    }
    assert.equal(posted.length, SLACK_RATE_LIMITS.globalMaxPosts);
  } finally {
    h.cleanup();
  }
});

test('Feature gate disabled turns off daily spin, secret symbol, and engagement views cleanly', () => {
  const h = makeHarness({ enabled: false });
  try {
    const p = h.makePlayer('off1', 'Off');
    assert.equal(h.eng.fullView(p).enabled, false);
    assert.equal(h.eng.rollSecretSymbol('tootin-weenies', { paid: true }), null);
    assert.throws(() => h.eng.claimDailySpin(p, 'tootin-weenies', () => {}), (e) => e.status === 403);
  } finally {
    h.cleanup();
  }
});
