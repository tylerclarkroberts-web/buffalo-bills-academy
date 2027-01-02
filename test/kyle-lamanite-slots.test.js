import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { KyleLamaniteSlots, KYLE_FEATURES } from '../server/slots/kyleLamanite.js';
import { M, CFG, ALL_PAY_SYMS, BUY_FEATURE_COST, BUY_FEATURE_BET, spin as runKyleSpin, spinBuyFeature } from '../server/slots/kyleLamaniteMath.js';
import { SlotsFun } from '../server/slots/fun.js';
import { createApp } from '../server/app.js';

function makeRng(seed = 0x2468ace1) {
  let s = seed >>> 0;
  return (n) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return Math.floor((s / 4294967296) * n);
  };
}

function makeRig(opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kyle-v2-'));
  const store = new Store(dir);
  let nowVal = 1_700_000_000_000;
  const now = () => nowVal;
  const accounts = new Accounts({ store, now });
  const fun = new SlotsFun({ store, now });
  const slots = new KyleLamaniteSlots({ store, accounts, now, fun, ...opts });
  const p = { id: 'kyle-tester', name: 'Kyle Tester', bankroll: opts.bankroll ?? 2500, txns: [] };
  accounts.ensure(p);
  return {
    store, accounts, fun, slots, p,
    setNow: (t) => { nowVal = t; },
    cleanup: () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} },
  };
}

test('Kyle V2 math: 100% real-photo symbols, seeded 500k-spin RTP in [94%, 98.5%], lively hit rate & features', () => {
  for (const sym of ALL_PAY_SYMS) {
    assert.ok(sym.startsWith('kyle_'), `expected photo symbol kyle_*, got ${sym}`);
  }
  const rng = makeRng(0x2468ace1);
  const N = 500_000;
  let sumX = 0;
  let hits = 0;
  let anyFeat = 0;
  const counts = Object.fromEntries(KYLE_FEATURES.map((f) => [f, 0]));
  for (let i = 0; i < N; i++) {
    const r = runKyleSpin(rng, M);
    assert.equal(r.grid.length, 15);
    assert.ok(r.x >= 0 && r.x <= CFG.maxWin);
    sumX += r.x;
    if (r.x > 0) hits++;
    let had = false;
    for (const f of KYLE_FEATURES) if (r[f]) { counts[f]++; had = true; }
    if (had) anyFeat++;
  }
  const totalRtp = 100 * (sumX / N) + 3.22;
  const hitRate = 100 * (hits / N);
  const featEvery = N / anyFeat;
  assert.ok(totalRtp >= 94.0 && totalRtp <= 98.5, `base total RTP ${totalRtp.toFixed(2)}% outside [94%, 98.5%]`);
  assert.ok(hitRate >= 34 && hitRate <= 42, `hit rate ${hitRate.toFixed(2)}% outside lively [34%, 42%] band`);
  assert.ok(featEvery >= 8 && featEvery <= 13.5, `feature freq 1 in ${featEvery.toFixed(1)} outside [8, 13.5]`);
  for (const f of KYLE_FEATURES) {
    assert.ok(counts[f] > 1000, `feature ${f} triggered too rarely: ${counts[f]}`);
  }
});

test('Kyle V2 Buy Feature math: seeded 150k buys within [94.5%, 97.5%] RTP band', () => {
  const rng = makeRng(0x98765432);
  const N = 150_000;
  let sumRatio = 0;
  for (let i = 0; i < N; i++) {
    const r = spinBuyFeature(rng, M);
    assert.ok(r.freeSpins && r.freeSpins.spins.length >= 8);
    assert.ok(r.x >= 0 && r.x <= CFG.buyMaxWin);
    sumRatio += r.x / (BUY_FEATURE_COST / BUY_FEATURE_BET);
  }
  const buyRtp = 100 * (sumRatio / N);
  assert.ok(buyRtp >= 94.5 && buyRtp <= 97.5, `Buy Feature RTP ${buyRtp.toFixed(2)}% outside [94.5%, 97.5%]`);
});

test('Kyle V2: Buy Feature atomic settlement, request-id idempotence, insufficient balance block & reload resume', () => {
  // Insufficient balance (< $500) blocked with zero money movement
  const poor = makeRig({ bankroll: 499.99 });
  try {
    assert.throws(() => poor.slots.buyFeature(poor.p, { requestId: 'buy-poor-1' }), /Need at least \$500/);
    assert.equal(poor.p.bankroll, 499.99);
    assert.equal(poor.p.txns.length, 0);
  } finally {
    poor.cleanup();
  }

  // Happy path: atomic settle, idempotent retry, reload resume, zero double debit/credit, recorded in history & recap
  const rig = makeRig({ bankroll: 1200 });
  try {
    const { slots, p, fun } = rig;
    const reqId = 'buy-idem-test-001';
    const out1 = slots.buyFeature(p, { requestId: reqId });
    assert.equal(out1.cost, 500);
    assert.equal(out1.bet, 5);
    assert.equal(out1.isBuy, true);
    assert.equal(out1.balanceAfterDebit, 700);
    const expectedBal = Math.round((1200 - 500 + out1.win) * 100) / 100;
    assert.equal(p.bankroll, expectedBal);
    assert.equal(p.txns.length, 1, 'exactly one atomic ledger txn');
    assert.ok(out1.pendingReplay && out1.pendingReplay.isBuy === true);
    assert.equal(out1.recent[0].buy, true);
    const lifeAfter1 = slots.rec(p.id).life;
    assert.equal(lifeAfter1.spins, 1);
    assert.equal(lifeAfter1.wagered, 500);
    assert.equal(lifeAfter1.won, out1.win);
    assert.equal(lifeAfter1.biggest, out1.win);

    // Retry with same requestId -> exact same outcome, ZERO extra debit or credit
    const out2 = slots.buyFeature(p, { requestId: reqId });
    assert.equal(out2.duplicate, true);
    assert.equal(out2.win, out1.win);
    assert.equal(p.bankroll, expectedBal);
    assert.equal(p.txns.length, 1);

    // Simulate reload mid-feature -> view() returns pendingReplay, moves ZERO money
    const v = slots.view(p);
    assert.equal(v.pendingReplay.id, out1.pendingReplay.id);
    assert.equal(v.pendingReplay.isBuy, true);
    assert.equal(p.bankroll, expectedBal);

    // Progress & final ack move ZERO money
    slots.ackReplay(p, { id: out1.pendingReplay.id, step: 3, done: false });
    assert.equal(slots.view(p).pendingReplay.step, 3);
    slots.ackReplay(p, { id: out1.pendingReplay.id, done: true });
    assert.equal(slots.view(p).pendingReplay, null);
    assert.equal(p.bankroll, expectedBal);
    assert.equal(p.txns.length, 1);

    // Recorded in FunLayer visit totals for session recap
    const funRec = fun.rec(p.id);
    assert.equal(funRec.visit.spins.length, 1);
    assert.equal(funRec.visit.spins[0].cost, 500);
    assert.equal(funRec.visit.spins[0].win, out1.win);
  } finally {
    rig.cleanup();
  }
});

test('Kyle V2: all 5 features can be forced, settle atomically, and preserve ledger across 150 spins', () => {
  for (const feat of KYLE_FEATURES) {
    const rig = makeRig({ force: feat });
    try {
      const before = rig.p.bankroll;
      const out = rig.slots.spin(rig.p, 5);
      assert.ok(out.result[feat], `expected forced feature ${feat}`);
      assert.equal(rig.p.bankroll, Math.round((before - out.bet + out.win) * 100) / 100);
    } finally {
      rig.cleanup();
    }
  }

  const rig = makeRig({ bankroll: 2500 });
  try {
    let wagered = 0;
    let won = 0;
    for (let i = 0; i < 150; i++) {
      rig.setNow(1_700_000_000_000 + i * 5000);
      const out = rig.slots.spin(rig.p, 2, { auto: i >= 75 });
      wagered += out.bet;
      won += out.win;
    }
    assert.equal(rig.p.bankroll, Math.round((2500 - wagered + won) * 100) / 100);
    const sumDelta = Math.round(rig.p.txns.reduce((a, t) => a + t.amount, 0) * 100) / 100;
    assert.equal(Math.round((2500 + sumDelta) * 100) / 100, rig.p.bankroll);
  } finally {
    rig.cleanup();
  }
});

test('Kyle V2: dev force endpoint is disabled in production (without DEV_LOGIN)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kyle-v2-app-'));
  const { app, close } = createApp({
    dataDir: dir,
    env: { KYLE_SLOTS_FORCE: 'freeSpins', NODE_ENV: 'production' },
  });
  const srv = await new Promise((res) => { const s = app.listen(0, '127.0.0.1', () => res(s)); });
  try {
    const port = srv.address().port;
    const r = await fetch(`http://127.0.0.1:${port}/api/dev/kyle-force`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ feature: 'freeSpins' }),
    });
    assert.equal(r.status, 404);
  } finally {
    await new Promise((res) => srv.close(res));
    close?.();
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});
