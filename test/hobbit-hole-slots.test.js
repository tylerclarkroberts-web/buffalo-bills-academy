import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { createApp } from '../server/app.js';
import { ALL_SYMS, CFG, M, evalWays, spin } from '../server/slots/hobbitHoleMath.js';
import { HobbitHoleSlots } from '../server/slots/hobbitHole.js';

function seededRng(seed = 0x9e3779b9) {
  let s = seed >>> 0;
  return (n) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return Math.floor((s / 4294967296) * n);
  };
}

test('hobbit-hole math: 500k seeded spins preserve ~97.3% base RTP with reduced volatility, both features fire, cap respected', () => {
  const rng = seededRng(0x12345678);
  const N = 500000;
  const valid = new Set(ALL_SYMS);
  let sum = 0, sum2 = 0, tail100 = 0, cheapRent = 0, fiveBed = 0, fiveFull = 0, maxX = 0;

  for (let i = 0; i < N; i++) {
    const r = spin(rng, M);
    assert.ok(r.x >= 0 && r.x <= CFG.maxWin, `x out of bounds: ${r.x}`);
    if (i < 500) {
      assert.equal(r.grid.length, 15);
      for (const s of r.grid) assert.ok(valid.has(s), `invalid symbol ${s}`);
    }
    sum += r.x;
    sum2 += r.x * r.x;
    if (r.x >= 100) tail100 += r.x;
    if (r.x > maxX) maxX = r.x;
    if (r.cheapRent) {
      cheapRent++;
      assert.ok(r.cheapRent.spins.length >= 8, 'cheapRent must award at least 8 spins');
      assert.ok(r.cheapRent.spins.length <= CFG.maxFreeSpins, 'cheapRent must respect maxFreeSpins');
    }
    if (r.fiveInOneBed) {
      fiveBed++;
      assert.ok(r.fiveInOneBed.occupants >= 2 && r.fiveInOneBed.occupants <= 5);
      assert.ok(r.fiveInOneBed.expandedReels.length >= 2);
      if (r.fiveInOneBed.occupants === 5) fiveFull++;
    }
  }

  const mean = sum / N;
  const rtp = mean * 100;
  const sd = Math.sqrt(sum2 / N - mean * mean);
  const tail100Share = (tail100 / sum) * 100;
  assert.ok(rtp >= 95.5 && rtp <= 99.0, `RTP ${rtp.toFixed(2)}% outside 95.5-99.0% base envelope`);
  assert.ok(sd < 6.5, `per-spin SD ${sd.toFixed(2)}x too high (expected de-volatilized < 6.5x)`);
  assert.ok(tail100Share < 10.0, `100x+ tail share ${tail100Share.toFixed(1)}% too high (expected < 10%)`);
  assert.ok(cheapRent > 2500, `expected frequent cheapRent triggers, got ${cheapRent}`);
  assert.ok(fiveBed > 10000, `expected frequent fiveInOneBed triggers, got ${fiveBed}`);
  assert.ok(fiveFull > 1000, `expected frequent 5/5 full bed triggers, got ${fiveFull}`);
  assert.ok(maxX <= CFG.maxWin);
});

test('hobbit-hole math: 243-ways pays with bunk_bed wild substitution', () => {
  const g = [
    'great_parking', 'protein_shake', 'washer_dryer',
    'bunk_bed', 'protein_shake', 'washer_dryer',
    'great_parking', 'weird_toilet', 'upstairs_couple',
    'french_toast', 'creepy_roommate', 'weird_toilet',
    'french_toast', 'creepy_roommate', 'weird_toilet',
  ];
  const ev = evalWays(g, M.pays);
  const gp = ev.wins.find((w) => w.sym === 'great_parking');
  assert.ok(gp, 'great_parking 3-of-a-kind via bunk_bed wild should pay');
  assert.equal(gp.n, 3);
  assert.equal(gp.ways, 1);
});

test('hobbit-hole HTTP: view, spin, bankroll accounting, bet caps, rate limit, session end, and Tootin Weenies untouched', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-hobbit-test-'));
  let fakeNow = Date.parse('2026-12-21T12:00:00Z');
  const { app, service } = createApp({
    dataDir: dir,
    now: () => fakeNow,
    devLogin: true, env: { NODE_ENV: 'test', BJ_TICK_MS: '0', SLOTS_TEST_JACKPOT: 'off' },
  });
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;

  let cookie = '';
  async function req(method, url, body) {
    const res = await fetch(`http://127.0.0.1:${port}${url}`, {
      method,
      headers: {
        ...(body ? { 'content-type': 'application/json' } : {}),
        ...(cookie ? { cookie } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const json = await res.json();
    return { status: res.status, json };
  }

  try {
    // Sign in via dev login
    const login = await req('POST', '/auth/dev', { name: 'Tester', email: 'tester@example.com' });
    assert.equal(login.status, 200);

    // 1. View Hobbit Hole
    const view = await req('GET', '/api/slots/hobbit-hole');
    assert.equal(view.status, 200);
    assert.equal(view.json.machine, 'hobbit-hole');
    assert.equal(view.json.maxWinX, 2500);
    assert.equal(Object.keys(view.json.paytable).length, 7);
    const startBank = view.json.bankroll;
    assert.deepEqual([view.json.progressive.mini, view.json.progressive.major, view.json.progressive.grand], [50, 250, 100000]);

    // 2. Invalid bet rejected
    const badBet = await req('POST', '/api/slots/hobbit-hole/spin', { bet: 7 });
    assert.equal(badBet.status, 400);

    // 3. Valid spin debits bet and credits exact win
    const s1 = await req('POST', '/api/slots/hobbit-hole/spin', { bet: 5 });
    assert.equal(s1.status, 200);
    const expected1 = Math.round((startBank - 5 + s1.json.win) * 100) / 100;
    assert.equal(s1.json.bankroll, expected1);
    assert.equal(s1.json.progressiveWin, null);
    assert.deepEqual([s1.json.progressive.mini, s1.json.progressive.major, s1.json.progressive.grand], [50.04, 250.03, 100000.02]); // $5 fed this machine only
    assert.equal((await req('GET', '/api/slots')).json.progressive.mini, 50);

    // 4. Rate limit enforced
    const tooFast = await req('POST', '/api/slots/hobbit-hole/spin', { bet: 5 });
    assert.equal(tooFast.status, 429);

    // 5. Second spin after gap merges statement line
    fakeNow += 1000;
    const s2 = await req('POST', '/api/slots/hobbit-hole/spin', { bet: 5 });
    assert.equal(s2.status, 200);
    const player = Object.values(service.store.players)[0];
    const hhTxn = player.txns.find((t) => t.note && t.note.startsWith('Hobbit Hole Slots:'));
    assert.ok(hhTxn, 'Hobbit Hole rolling ledger line should exist');
    assert.equal(hhTxn.spins, 2);

    // 6. End session
    const end = await req('POST', '/api/slots/hobbit-hole/end');
    assert.equal(end.status, 200);
    assert.equal(end.json.summary.spins, 2);

    // 7. Existing Tootin' Weenies /api/slots remains completely intact & independent
    const twView = await req('GET', '/api/slots');
    assert.equal(twView.status, 200);
    assert.equal(twView.json.rtp, '~95%');
    fakeNow += 1000;
    const twSpin = await req('POST', '/api/slots/spin', { bet: 1 });
    assert.equal(twSpin.status, 200);
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
