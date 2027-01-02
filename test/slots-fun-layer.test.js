// Slots fun layer: tiered celebrations, "biggest hit tonight" and the session recap. Display only: the spin math,
// payouts and balances must be exactly what they were, and the recap must agree with the ledger to the cent.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';
import * as tootinMath from '../server/slots/math.js';
import * as hobbitMath from '../server/slots/hobbitHoleMath.js';
import { SlotsFun } from '../server/slots/fun.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

// sha256 of the math files on main at 6730433f (v290, live). Any change to reels, paytables or bonus triggers changes these.
const MATH_SHA = {
  'math.js': '50fbe3d9696cc959396bd0810ef09875db87c772b72753fda462094a61b6ebd8',
  'hobbitHoleMath.js': '1658fbc7b6656e3e0fab044935f529e1a0953c4193f9f211627d5be3ef2836bc',
  'progressive.js': 'e285db00d3b382ca281cf97d52421ade896f3f62e28e97a8e409d8b2248bfb78',
};
// sha256 of 20,000 seeded spins (full results) from those same files.
const SEQ_SHA = {
  tootin: 'edce62894878434bfcd5c4e86ce9320ebf3ed834a49a0a49fbdcb7223d1a4706',
  hobbit: 'fcd1e39aa9169e2fa9d0dac7cfbffd82c97059afaa693a969981080fc6bb12b4',
};
function seeded(seed) { let s = seed >>> 0; return (k) => { s = (s * 1664525 + 1013904223) >>> 0; return Math.floor((s / 4294967296) * k); }; }

test('spin math is untouched: math files and 20,000-spin seeded outcome sequences match v290', () => {
  for (const [f, h] of Object.entries(MATH_SHA)) assert.equal(sha(fs.readFileSync(path.join(here, '..', 'server', 'slots', f))), h, f);
  for (const [name, m] of [['tootin', tootinMath], ['hobbit', hobbitMath]]) {
    const rng = seeded(20261230); const h = crypto.createHash('sha256');
    for (let i = 0; i < 20000; i++) h.update(JSON.stringify(m.spin(rng, m.M)));
    assert.equal(h.digest('hex'), SEQ_SHA[name], name);
  }
});

async function boot(env = {}) {
  env = { SLOTS_TEST_JACKPOT: 'off', ...env };
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poker-slots-fun-'));
  const clock = { t: Date.UTC(2026, 11, 30, 20, 0, 0) };
  const r = createApp({ dataDir, now: () => clock.t, devLogin: true, env });
  const server = await new Promise((res) => { const s = r.app.listen(0, () => res(s)); });
  const base = `http://127.0.0.1:${server.address().port}`;
  const stop = async () => { r.shutdown(); server.closeAllConnections?.(); await new Promise((res) => server.close(res)); };
  return { base, clock, stop, service: r.service, dataDir };
}
async function login(base, email, name = 'Fun') {
  const r = await fetch(base + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const req = async (m, u, b) => { const x = await fetch(base + u, { method: m, headers: { 'content-type': 'application/json', cookie }, body: b ? JSON.stringify(b) : undefined }); return { status: x.status, body: await x.json() }; };
  return { post: (u, b) => req('POST', u, b || {}), get: (u) => req('GET', u) };
}
const cents = (n) => Math.round(n * 100) / 100;

test('recap and tonight banner come from the settled spins and match the balance change exactly', async () => {
  const b = await boot();
  try {
    const p = await login(b.base, 'fun-recap@example.com');
    const start = (await p.get('/api/me')).body.bankroll;
    let wagered = 0, won = 0, best = null, spins = 0;
    for (let i = 0; i < 12; i++) {
      const hobbit = i % 3 === 2;
      b.clock.t += 2000;
      const r = await p.post(hobbit ? '/api/slots/hobbit-hole/spin' : '/api/slots/spin', { bet: i % 2 ? 2 : 1 });
      assert.equal(r.status, 200, JSON.stringify(r.body));
      const total = cents(r.body.win + (r.body.progressiveWin?.amount || 0) + (r.body.secretSymbol?.prize || 0));
      wagered += r.body.bet; won += total; spins++;
      const x = Math.round((total / r.body.bet) * 100) / 100;
      if (total > 0 && (!best || x > best.x)) best = { x, amount: total };
      assert.ok(r.body.tonight, 'spin response carries tonight');
    }
    const end = (await p.get('/api/me')).body.bankroll;
    const peek = (await p.get('/api/slots/fun')).body;
    assert.equal(peek.visit.spins, spins);
    assert.equal(peek.visit.wagered, cents(wagered));
    assert.equal(peek.visit.won, cents(won));
    assert.equal(peek.visit.net, cents(won - wagered));
    assert.equal(peek.visit.net, cents(end - start), 'net equals the ledger balance change');
    if (best) { assert.equal(peek.tonight.best.x, best.x); assert.equal(peek.tonight.best.amount, best.amount); }
    const got = (await p.post('/api/slots/recap')).body;
    assert.ok(got.recap, 'recap after 12 spins');
    assert.equal(got.recap.spins, 12);
    assert.equal(got.recap.net, cents(end - start));
    assert.ok(got.recap.durationMs >= 0);
    const again = (await p.post('/api/slots/recap')).body;
    assert.equal(again.recap, null, 'recap is handed out once');
    assert.equal((await p.get('/api/me')).body.bankroll, end, 'reading the recap never moves money');
  } finally { await b.stop(); }
});

test('no recap under 10 spins; a 15-minute idle gap starts a new visit', async () => {
  const b = await boot();
  try {
    const p = await login(b.base, 'fun-short@example.com');
    for (let i = 0; i < 9; i++) { b.clock.t += 2000; assert.equal((await p.post('/api/slots/spin', { bet: 1 })).status, 200); }
    assert.equal((await p.post('/api/slots/recap')).body.recap, null);
    b.clock.t += 2000; await p.post('/api/slots/spin', { bet: 1 });
    b.clock.t += 16 * 60e3;
    await p.post('/api/slots/hobbit-hole/spin', { bet: 1 });
    const peek = (await p.get('/api/slots/fun')).body;
    assert.equal(peek.visit.spins, 1, 'idle gap resets the visit');
  } finally { await b.stop(); }
});

test('tonight resets on a new Denver day', () => {
  const docs = {};
  const store = { loadDoc: (n, f) => (docs[n] ||= f), saveDoc: (n, d) => { docs[n] = d; } };
  let t = Date.UTC(2026, 11, 30, 20, 0, 0);
  const fun = new SlotsFun({ store, now: () => t });
  fun.record('p1', { machine: 'tootin-weenies', bet: 2, cost: 2, win: 30, t });
  assert.equal(fun.tonightView('p1').best.x, 15);
  const r = fun.record('p1', { machine: 'hobbit-hole', bet: 2, cost: 2, win: 10, t });
  assert.equal(r.beaten, false);
  assert.equal(fun.tonightView('p1').best.machine, 'tootin-weenies');
  t += 24 * 3600e3;
  assert.equal(fun.tonightView('p1').best, null);
});

test('celebration tiers: 5x nice, 10x big, 25x huge; nothing under 5x or under the bet', async () => {
  const src = fs.readFileSync(path.join(here, '..', 'client', 'src', 'slots', 'FunLayer.jsx'), 'utf8');
  const m = src.match(/export function celebrationTier[\s\S]*?\n}/);
  assert.ok(m);
  const tier = new Function(`${m[0].replace('export ', '')}; return celebrationTier;`)();
  assert.equal(tier(0, 0, 1), null);
  assert.equal(tier(0.5, 0.5, 1), null);
  assert.equal(tier(4.99, 4.99, 1), null);
  assert.equal(tier(5, 5, 1), 'nice');
  assert.equal(tier(9.9, 99, 10), 'nice');
  assert.equal(tier(10, 10, 1), 'big');
  assert.equal(tier(24.9, 24.9, 1), 'big');
  assert.equal(tier(25, 25, 1), 'huge');
  assert.equal(tier(6, 3, 5), null, 'a win smaller than the bet is never celebrated');
  assert.equal(tier(6, 6, 1), 'nice');
});

test('a long visit keeps every spin in the recap', () => {
  const docs = {};
  const store = { loadDoc: (n, f) => (docs[n] ||= f), saveDoc: (n, d) => { docs[n] = d; } };
  const t = Date.UTC(2026, 11, 30, 20, 0, 0);
  const fun = new SlotsFun({ store, now: () => t });
  for (let i = 0; i < 1205; i++) fun.record('p1', { machine: i % 2 ? 'hobbit-hole' : 'tootin-weenies', bet: 1, cost: 1, win: i === 0 ? 30 : 0.5, t });
  const recap = fun.takeRecap('p1').recap;
  assert.equal(recap.spins, 1205);
  assert.equal(recap.wagered, 1205);
  assert.equal(recap.won, 632);
  assert.equal(recap.net, -573);
  assert.equal(recap.best.x, 30);
  assert.equal(recap.games['tootin-weenies'] + recap.games['hobbit-hole'], 1205);
});
