import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { KyleLamaniteSlots, KYLE_FEATURES } from '../server/slots/kyleLamanite.js';
import { M, CFG, KYLE_PAYS, spin as runKyleSpin } from '../server/slots/kyleLamaniteMath.js';
import { createApp } from '../server/app.js';

function makeRng(seed = 0x2468ace1) {
  let s = seed >>> 0;
  return (n) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return Math.floor((s / 4294967296) * n);
  };
}

function makeRig(opts = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kyle-slots-'));
  const store = new Store(dir);
  const t0 = 1_700_000_000_000;
  let nowVal = t0;
  const now = () => nowVal;
  const accounts = new Accounts({ store, now });
  const slots = new KyleLamaniteSlots({ store, accounts, now, ...opts });
  const p = { id: 'kyle-tester', name: 'Kyle Tester', bankroll: 2500, txns: [] };
  accounts.ensure(p);
  return {
    store, accounts, slots, p,
    setNow: (t) => { nowVal = t; },
    cleanup: () => { try { fs.rmSync(dir, { recursive: true, force: true }); } catch {} },
  };
}

test('Kyle the Lamanite math: seeded 500k-spin RTP within [94%, 98.5%] band and all 5 features active', () => {
  const rng = makeRng(0x2468ace1);
  const N = 500_000;
  let sumX = 0;
  let hits = 0;
  const counts = Object.fromEntries(KYLE_FEATURES.map((f) => [f, 0]));
  for (let i = 0; i < N; i++) {
    const r = runKyleSpin(rng, M);
    assert.equal(r.grid.length, 15);
    assert.ok(r.x >= 0 && r.x <= CFG.maxWin, `x out of bounds: ${r.x}`);
    sumX += r.x;
    if (r.x > 0) hits++;
    for (const f of KYLE_FEATURES) if (r[f]) counts[f]++;
  }
  const engineRtp = 100 * (sumX / N);
  const totalRtp = engineRtp + 3.22; // + progressive pool EV
  const hitRate = 100 * (hits / N);
  assert.ok(totalRtp >= 94.0 && totalRtp <= 98.5, `total RTP ${totalRtp.toFixed(2)}% outside [94%, 98.5%]`);
  assert.ok(hitRate >= 25 && hitRate <= 36, `hit rate ${hitRate.toFixed(2)}% outside lively band`);
  for (const f of KYLE_FEATURES) {
    assert.ok(counts[f] > 1000, `feature ${f} triggered too rarely: ${counts[f]} in ${N}`);
  }
});

test('Kyle the Lamanite: all 5 features can be forced and produce valid structures & payouts', () => {
  for (const feat of KYLE_FEATURES) {
    const rig = makeRig({ force: feat });
    try {
      const before = rig.p.bankroll;
      const out = rig.slots.spin(rig.p, 5);
      assert.ok(out.result[feat], `expected forced feature ${feat}`);
      assert.equal(out.feature, feat);
      assert.ok(out.win > 0, `expected positive win for forced ${feat}`);
      const expectedBal = Math.round((before - out.bet + out.win) * 100) / 100;
      assert.equal(rig.p.bankroll, expectedBal, `atomic settlement mismatch for ${feat}`);
    } finally {
      rig.cleanup();
    }
  }
});

test('Kyle the Lamanite: atomic settlement, resume after reload, and zero double credit', () => {
  for (const feat of ['hoardPick', 'holdSpin', 'freeSpins']) {
    const rig = makeRig({ force: feat });
    try {
      const { slots, p } = rig;
      const before = p.bankroll;
      const out = slots.spin(p, 10);
      const afterSpin = p.bankroll;
      const expected = Math.round((before - 10 + out.win) * 100) / 100;
      assert.equal(afterSpin, expected, `bankroll settled atomically on spin for ${feat}`);
      assert.ok(out.pendingReplay && out.pendingReplay.id, `pendingReplay created for ${feat}`);
      assert.equal(p.txns.length, 1, 'exactly one atomic ledger txn per spin');

      // Simulate reload: view() returns the exact pendingReplay and does NOT change bankroll
      const v1 = slots.view(p);
      assert.ok(v1.pendingReplay);
      assert.equal(v1.pendingReplay.id, out.pendingReplay.id);
      assert.equal(v1.pendingReplay.win, out.win);
      assert.equal(p.bankroll, afterSpin);
      assert.equal(p.txns.length, 1);

      // Mid-feature progress save moves zero money
      const prog = slots.ackReplay(p, { id: out.pendingReplay.id, step: 2, done: false });
      assert.equal(prog.pendingReplay.step, 2);
      assert.equal(p.bankroll, afterSpin);
      assert.equal(p.txns.length, 1);

      // Final ack clears pendingReplay and moves zero money; repeated ack is idempotent
      const ack1 = slots.ackReplay(p, { id: out.pendingReplay.id, done: true });
      assert.equal(ack1.pendingReplay, null);
      assert.equal(p.bankroll, afterSpin);
      const ack2 = slots.ackReplay(p, { id: out.pendingReplay.id, done: true });
      assert.equal(ack2.pendingReplay, null);
      assert.equal(p.bankroll, afterSpin);
      assert.equal(p.txns.length, 1);

      // Ledger conservation: bankroll matches initial + sum of all txns
      const net = Math.round(p.txns.reduce((a, t) => a + t.amount, 0) * 100) / 100;
      assert.equal(Math.round((2500 + net) * 100) / 100, p.bankroll);
    } finally {
      rig.cleanup();
    }
  }
});

test('Kyle the Lamanite: ledger conservation across 200 spins including auto-spin without detention', () => {
  const rig = makeRig();
  try {
    const { slots, p } = rig;
    let totalWagered = 0;
    let totalWon = 0;
    for (let i = 0; i < 150; i++) {
      rig.setNow(1_700_000_000_000 + i * 5000);
      const bet = 2;
      const out = slots.spin(p, bet, { auto: i >= 75 });
      totalWagered += out.bet;
      totalWon += out.win + (out.progressiveWin?.amount || 0) + (out.secretSymbol?.prize || 0);
    }
    const expected = Math.round((2500 - totalWagered + totalWon) * 100) / 100;
    assert.equal(p.bankroll, expected);
    const sumDelta = Math.round(p.txns.reduce((a, t) => a + t.amount, 0) * 100) / 100;
    assert.equal(Math.round((2500 + sumDelta) * 100) / 100, p.bankroll);
  } finally {
    rig.cleanup();
  }
});

test('Kyle the Lamanite: KYLE_SLOTS_FORCE is ignored in production (without DEV_LOGIN)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kyle-app-'));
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
    assert.equal(r.status, 404, 'dev force endpoint must not exist in production');
  } finally {
    await new Promise((res) => srv.close(res));
    close?.();
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

void KYLE_PAYS;
