// Lyle C. Vance — Inter-Shaft Monorail Syndicate tests.
// Covers: eligibility & VIP tiering, Phase I 3x test payouts with audited ledger entries,
// strict anti-farming caps (max 2 tests, $3,000 cumulative test principal, no mid-tier exploit),
// Phase II rugpull on significant share of net worth (>= 40%), permanent fled lock,
// edge cases (insufficient funds, debt, NaN/negative, concurrent requests), and persistence across restart.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { MONORAIL_CFG } from '../server/monorail.js';

async function boot(dir, now = Date.UTC(2026, 11, 27, 23)) {
  const owned = !dir;
  const dataDir = dir || fs.mkdtempSync(path.join(os.tmpdir(), 'bba-monorail-'));
  const clock = { t: now };
  const { app, service, shutdown, telemetry } = createApp({ dataDir, devLogin: true, now: () => clock.t, env: {} });
  const server = app.listen(0);
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const call = (c, m, p, b) =>
    fetch(base + p, {
      method: m,
      headers: { ...(c ? { cookie: c } : {}), 'content-type': 'application/json' },
      body: b !== undefined ? JSON.stringify(b) : undefined,
    }).then(async (r) => ({
      status: r.status,
      body: await r.json().catch(() => null),
      cookie: r.headers.get('set-cookie')?.split(';')[0],
    }));
  const login = async (name) => {
    const r = await call(null, 'POST', '/auth/dev', { name, email: `${name.toLowerCase()}@x.test` });
    return r.cookie;
  };
  const setBankroll = (name, target) => {
    const p = Object.values(service.store.players).find((x) => x.name === name);
    assert.ok(p, `player ${name} not found`);
    service.accounts.ensure(p);
    service.accounts.change(p, target - p.bankroll, 'dev', 'test setup');
    return p;
  };
  const stop = (cleanup = owned) => {
    server.close();
    shutdown();
    if (cleanup) fs.rmSync(dataDir, { recursive: true, force: true });
  };
  return { dataDir, clock, call, login, setBankroll, stop, service, telemetry };
}

test('eligibility: below $5,000 is ineligible; $5,000+ eligible; $50,000+ is VIP', async () => {
  const s = await boot();
  try {
    const smallCk = await s.login('SmallFry');
    const stSmall = await s.call(smallCk, 'GET', '/api/monorail');
    assert.equal(stSmall.status, 200);
    assert.equal(stSmall.body.eligible, false);
    assert.equal(stSmall.body.phase, 'ineligible');
    const meSmall = await s.call(smallCk, 'GET', '/api/me');
    assert.equal(meSmall.body.monorail, undefined);
    const invSmall = await s.call(smallCk, 'POST', '/api/monorail/invest', { amount: 500 });
    assert.equal(invSmall.status, 403);

    const midCk = await s.login('MidRoller');
    s.setBankroll('MidRoller', 12000);
    const stMid = await s.call(midCk, 'GET', '/api/monorail');
    assert.equal(stMid.body.eligible, true);
    assert.equal(stMid.body.vip, false);
    assert.equal(stMid.body.phase, 'pitch');
    assert.equal(stMid.body.testMax, 960); // 8% of $12,000
    assert.equal(stMid.body.foundingMin, 4800); // 40% of $12,000

    const whaleCk = await s.login('MegaWhale');
    s.setBankroll('MegaWhale', 316459.84);
    const stWhale = await s.call(whaleCk, 'GET', '/api/monorail');
    assert.equal(stWhale.body.eligible, true);
    assert.equal(stWhale.body.vip, true);
    assert.equal(stWhale.body.testMax, MONORAIL_CFG.TEST_MAX_SINGLE); // $2,500 cap
    assert.equal(stWhale.body.foundingMin, 126583.94); // 40% of $316,459.84
  } finally {
    s.stop();
  }
});

test('Phase I test investment pays exact 3x with audited ledger entries', async () => {
  const s = await boot();
  try {
    const ck = await s.login('KashSim');
    const p = s.setBankroll('KashSim', 103585.36);

    const res = await s.call(ck, 'POST', '/api/monorail/invest', { amount: 1000 });
    assert.equal(res.status, 200);
    assert.equal(res.body.outcome, 'payout');
    assert.equal(res.body.staked, 1000);
    assert.equal(res.body.payout, 3000);
    assert.equal(res.body.net, 2000);
    assert.equal(res.body.bankroll, 105585.36);
    assert.equal(p.bankroll, 105585.36);

    // Verify audited ledger entries in both p.txns and telemetry ledger.jsonl
    const lastTwo = p.txns.slice(-2);
    assert.equal(lastTwo[0].type, 'monorail-invest');
    assert.equal(lastTwo[0].amount, -1000);
    assert.equal(lastTwo[1].type, 'monorail-payout');
    assert.equal(lastTwo[1].amount, 3000);

    const ledgerRows = s.telemetry.readLedger().filter((r) => r.p === p.id);
    assert.ok(ledgerRows.some((r) => r.type === 'monorail-invest' && r.amt === -1000));
    assert.ok(ledgerRows.some((r) => r.type === 'monorail-payout' && r.amt === 3000));
    assert.equal(p.moneyBy['monorail-invest'], -1000);
    assert.equal(p.moneyBy['monorail-payout'], 3000);
  } finally {
    s.stop();
  }
});

test('anti-farming: caps test count at 2, cumulative test principal at $3,000, and rejects mid-tier stakes', async () => {
  const s = await boot();
  try {
    const ck = await s.login('BentzSim');
    s.setBankroll('BentzSim', 316459.84);

    // Mid-tier stake ($25,000) between testMax ($2,500) and foundingMin ($126,583.94) is rejected
    const mid = await s.call(ck, 'POST', '/api/monorail/invest', { amount: 25000 });
    assert.equal(mid.status, 400);
    assert.match(mid.body.error, /falls between tiers/i);

    // First test: max single $2,500 -> pays $7,500 (+$5,000 net)
    const t1 = await s.call(ck, 'POST', '/api/monorail/invest', { amount: 2500 });
    assert.equal(t1.status, 200);
    assert.equal(t1.body.outcome, 'payout');
    assert.equal(t1.body.status.testMax, 500); // only $500 left of $3,000 cumulative cap!

    // Trying $1,000 on second test is blocked by cumulative $3,000 cap
    const tooMuch = await s.call(ck, 'POST', '/api/monorail/invest', { amount: 1000 });
    assert.equal(tooMuch.status, 400);

    // Second test: $500 -> pays $1,500 (+$1,000 net), total principal now $3,000 (2/2 tests)
    const t2 = await s.call(ck, 'POST', '/api/monorail/invest', { amount: 500 });
    assert.equal(t2.status, 200);
    assert.equal(t2.body.outcome, 'payout');
    assert.equal(t2.body.status.testOpen, false);
    assert.equal(t2.body.status.phase, 'series_b');

    // Third small test is permanently blocked
    const t3 = await s.call(ck, 'POST', '/api/monorail/invest', { amount: 500 });
    assert.equal(t3.status, 400);
    assert.match(t3.body.error, /Phase I water-testing is closed/i);

    // Another player doing two small $200 tests also hits the 2-test count cap
    const ck2 = await s.login('TwoTests');
    s.setBankroll('TwoTests', 20000);
    assert.equal((await s.call(ck2, 'POST', '/api/monorail/invest', { amount: 200 })).status, 200);
    assert.equal((await s.call(ck2, 'POST', '/api/monorail/invest', { amount: 200 })).status, 200);
    const t2c = await s.call(ck2, 'POST', '/api/monorail/invest', { amount: 200 });
    assert.equal(t2c.status, 400);
    assert.match(t2c.body.error, /Phase I water-testing is closed/i);
  } finally {
    s.stop();
  }
});

test('Phase II rugpull: huge stake (>= 40% of vault) triggers permanent flight with audited debit', async () => {
  const s = await boot();
  try {
    const ck = await s.login('WhaleTarget');
    const p = s.setBankroll('WhaleTarget', 103585.36);

    // Test once for $1,500 -> bankroll becomes $106,585.36
    const t1 = await s.call(ck, 'POST', '/api/monorail/invest', { amount: 1500 });
    assert.equal(t1.status, 200);
    assert.equal(p.bankroll, 106585.36);

    // Now go big: $80,000 (~75% of vault) -> RUGPULL!
    const rug = await s.call(ck, 'POST', '/api/monorail/invest', { amount: 80000 });
    assert.equal(rug.status, 200);
    assert.equal(rug.body.outcome, 'rugpull');
    assert.equal(rug.body.staked, 80000);
    assert.equal(rug.body.payout, 0);
    assert.equal(rug.body.net, -80000);
    assert.equal(rug.body.bankroll, 26585.36);
    assert.equal(p.bankroll, 26585.36);
    assert.match(rug.body.certificateNo, /^MR-1904-[A-F0-9]{6}$/);
    assert.equal(rug.body.status.fled, true);
    assert.equal(rug.body.status.phase, 'fled');
    assert.equal(rug.body.status.stolen, 80000);

    // Audited ledger debit recorded
    const lastTxn = p.txns.at(-1);
    assert.equal(lastTxn.type, 'monorail-rugpull');
    assert.equal(lastTxn.amount, -80000);
    assert.equal(p.moneyBy['monorail-rugpull'], -80000);

    // Cannot invest again after Lyle flees
    const retry = await s.call(ck, 'POST', '/api/monorail/invest', { amount: 500 });
    assert.equal(retry.status, 409);
    assert.match(retry.body.error, /North Haverbrook/i);
    assert.equal(p.bankroll, 26585.36);
  } finally {
    s.stop();
  }
});

test('edge cases: invalid inputs, insufficient funds, Foreman debt, concurrent submits, and persistence across restart', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-monorail-persist-'));
  let s = await boot(dir);
  try {
    const ck = await s.login('EdgePlayer');
    const p = s.setBankroll('EdgePlayer', 50000);

    // Negative / zero / NaN / below min
    for (const bad of [-500, 0, 'abc', null, 50]) {
      const r = await s.call(ck, 'POST', '/api/monorail/invest', { amount: bad });
      assert.equal(r.status, 400, `expected 400 for ${bad}`);
    }

    // Exceeds bankroll
    const over = await s.call(ck, 'POST', '/api/monorail/invest', { amount: 50001 });
    assert.equal(over.status, 402);

    // Concurrent burst of 5 test requests of $2,000 each: only the first ($2,000) can succeed
    // because remaining cumulative cap becomes $1,000 (< $2,000)!
    const burst = await Promise.all(
      Array.from({ length: 5 }, () => s.call(ck, 'POST', '/api/monorail/invest', { amount: 2000 })),
    );
    const okCount = burst.filter((r) => r.status === 200).length;
    const errCount = burst.filter((r) => r.status === 400).length;
    assert.equal(okCount, 1);
    assert.equal(errCount, 4);
    assert.equal(p.bankroll, 54000);

    // Trigger rugpull with all-in ($54,000)
    const rug = await s.call(ck, 'POST', '/api/monorail/invest', { amount: 54000 });
    assert.equal(rug.status, 200);
    assert.equal(rug.body.outcome, 'rugpull');
    assert.equal(p.bankroll, 0);
    const cert = rug.body.certificateNo;

    // Foreman's debt check on another player
    const debtCk = await s.login('Debtor');
    const dp = s.setBankroll('Debtor', 10000);
    // Give them a test first so they have history, then put them in negative debt
    assert.equal((await s.call(debtCk, 'POST', '/api/monorail/invest', { amount: 200 })).status, 200);
    s.service.accounts.change(dp, -dp.bankroll - 500, 'dev', 'debt', { force: true });
    const debtRes = await s.call(debtCk, 'POST', '/api/monorail/invest', { amount: 200 });
    assert.equal(debtRes.status, 402);

    // Restart server on same dataDir and confirm persistence
    s.stop(false);
    s = await boot(dir);
    const ckAfter = await s.login('EdgePlayer');
    const stAfter = await s.call(ckAfter, 'GET', '/api/monorail');
    assert.equal(stAfter.status, 200);
    assert.equal(stAfter.body.eligible, true);
    assert.equal(stAfter.body.fled, true);
    assert.equal(stAfter.body.stolen, 54000);
    assert.equal(stAfter.body.certificateNo, cert);
    assert.equal(stAfter.body.history.length, 2);
    const again = await s.call(ckAfter, 'POST', '/api/monorail/invest', { amount: 500 });
    assert.equal(again.status, 409);
  } finally {
    s.stop(false);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
