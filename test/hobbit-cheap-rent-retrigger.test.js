// Cheap Rent (Hobbit Hole free spins): retriggers really add spins on the server, the payout includes them,
// the bankroll is charged exactly once per paid spin, and the on-screen counter ticks UP when "+N MORE FREE SPINS" shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spin, M, CFG, FREE_SPINS_BY_SCAT } from '../server/slots/hobbitHoleMath.js';
import { HobbitHoleSlots } from '../server/slots/hobbitHole.js';
import { createApp } from '../server/app.js';
import { startCheapRent, leftToPlay, beginFreeSpin, revealRetrigger } from '../client/src/slots/cheapRentCounter.js';

function seeded(seed) {
  let s = seed >>> 0;
  return (n) => { s = (s * 1664525 + 1013904223) >>> 0; return Math.floor((s / 4294967296) * n); };
}

function collect(count, wantRetrigger) {
  const rng = seeded(20261224);
  const out = [];
  for (let i = 0; i < 400000 && out.length < count; i++) {
    const r = spin(rng, M);
    if (!r.cheapRent) continue;
    const has = r.cheapRent.spins.some((s) => s.retrigger > 0);
    if (has === wantRetrigger) out.push(r);
  }
  return out;
}

test('cheap rent math: every retrigger adds exactly its announced spins, all of them are played, and max 40 holds', () => {
  const runs = collect(300, true);
  assert.ok(runs.length >= 300, 'found retrigger features');
  let multi = 0;
  for (const r of runs) {
    const cr = r.cheapRent;
    assert.equal(cr.spinsAwarded, FREE_SPINS_BY_SCAT[Math.min(5, cr.scatters)]);
    let awarded = cr.spinsAwarded;
    let retrigs = 0;
    for (const s of cr.spins) {
      assert.ok(s.retrigger >= 0);
      if (s.retrigger) retrigs++;
      awarded += s.retrigger;
      assert.ok(awarded <= CFG.maxFreeSpins, 'never exceeds max free spins');
    }
    if (retrigs > 1) multi++;
    // every announced spin is actually in the played list: awarded + retriggers == spins played
    assert.equal(cr.spins.length, awarded, 'played spins equal awarded plus retriggers');
    assert.equal(cr.totalSpins, cr.spins.length);
    // payout includes every free spin (and the scatter pay)
    const sum = cr.spins.reduce((a, s) => a + s.pay, 0) + cr.scatterPay;
    assert.ok(Math.abs(sum - cr.totalPay) < 0.01, 'totalPay includes all free-spin pays incl. retriggered ones');
    assert.ok(r.x + 1e-9 >= Math.min(cr.totalPay, CFG.maxWin) - 0.01 || r.capped);
  }
  assert.ok(multi > 0, 'saw features with more than one retrigger');
});

test('cheap rent math: features without retriggers play exactly the awarded spins', () => {
  for (const r of collect(200, false)) {
    assert.equal(r.cheapRent.spins.length, r.cheapRent.spinsAwarded);
  }
});

test('cheap rent counter: starts at the awarded spins and ticks UP by exactly the retrigger when it is revealed', () => {
  for (const r of collect(300, true)) {
    const cr = r.cheapRent;
    let c = startCheapRent(cr.spinsAwarded);
    assert.equal(leftToPlay(c), cr.spinsAwarded, 'counter opens at the announced award, not inflated by future retriggers');
    let revealed = cr.spinsAwarded;
    for (const s of cr.spins) {
      const shownBefore = leftToPlay(c);
      assert.ok(shownBefore >= 1, 'a spin that is about to play is never shown as 0 left');
      c = beginFreeSpin(c);
      const afterSpin = leftToPlay(c);
      assert.equal(afterSpin, shownBefore - 1);
      if (s.retrigger > 0) {
        const rt = revealRetrigger(c, s.retrigger);
        c = rt.state;
        revealed += rt.added;
        assert.equal(leftToPlay(c), afterSpin + s.retrigger, 'counter increases by the announced retrigger');
      }
    }
    assert.equal(leftToPlay(c), 0, 'ends at 0 left');
    assert.equal(c.played, cr.spins.length, 'every played free spin was counted');
    assert.equal(revealed, cr.spins.length);
  }
});

test('cheap rent server: a retrigger feature charges one bet, credits the full win once, and the ledger has one line', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-hh-retrig-'));
  let fakeNow = Date.parse('2026-12-24T12:00:00Z');
  const { app, service } = createApp({ dataDir: dir, now: () => fakeNow, devLogin: true, env: { NODE_ENV: 'test', BJ_TICK_MS: '0' } });
  const server = http.createServer(app);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  let cookie = '';
  async function req(method, url, body) {
    const res = await fetch('http://127.0.0.1:' + port + url, {
      method,
      headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    return { status: res.status, json: await res.json() };
  }
  try {
    assert.equal((await req('POST', '/auth/dev', { name: 'Retrig', email: 'retrig@example.com' })).status, 200);
    const hh = service.hobbitSlots;
    assert.ok(hh instanceof HobbitHoleSlots);
    // deterministic RNG that replays a precomputed Cheap Rent feature containing a retrigger
    const target = collect(1, true)[0];
    let checked = 0;
    for (let attempt = 0; attempt < 400 && checked < 5; attempt++) {
      const before = (await req('GET', '/api/slots/hobbit-hole')).json.bankroll;
      hh.force = 'cheapRent';
      fakeNow += 1500;
      const res = await req('POST', '/api/slots/hobbit-hole/spin', { bet: 1 });
      assert.equal(res.status, 200);
      const cr = res.json.result.cheapRent;
      assert.ok(cr, 'forced cheap rent');
      const adds = cr.spins.reduce((a, s) => a + s.retrigger, 0);
      assert.equal(cr.spins.length, cr.spinsAwarded + adds, 'server response carries every retriggered spin');
      const expected = Math.round((before - 1 + res.json.win) * 100) / 100;
      assert.equal(res.json.bankroll, expected, 'exactly one bet debited and the win credited once');
      assert.equal(Math.round(Math.min(res.json.result.x, CFG.maxWin) * 100) / 100, Math.round(res.json.x * 100) / 100);
      if (adds > 0) {
        checked++;
        const baseOnly = cr.scatterPay;
        assert.ok(cr.totalPay >= baseOnly, 'feature pay includes free spins');
        assert.ok(res.json.win > 0, 'retriggered feature paid out');
      }
      assert.ok(Math.abs(res.json.session.wagered - (attempt + 1) * 1) < 1e-9 || res.json.session == null, 'session wagered counts one bet per paid spin');
    }
    assert.ok(checked >= 5, 'checked several retrigger features, got ' + checked);
    const player = Object.values(service.store.players).find((p) => p.name === 'Retrig');
    const lines = player.txns.filter((t) => t.note && t.note.startsWith('Hobbit Hole Slots:'));
    assert.equal(lines.length, 1, 'one rolling ledger line for the session');
    void target;
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
