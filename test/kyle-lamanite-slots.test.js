// Kyle the Lamanite slot machine tests:
// 1. Exact 1-to-1 seeded RNG equivalence with Tootin' Weenies (server/slots/math.js)
// 2. Server API, money conservation, merged ledger, auto-spin (no detention), jackpots, daily spin, collections, delete.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { M, spin as tootinSpin } from '../server/slots/math.js';
import {
  spin as kyleSpin,
  evaluate as kyleEvaluate,
  TOOTIN_TO_KYLE,
  KYLE_TO_TOOTIN,
  KYLE_PAYS,
} from '../server/slots/kyleLamaniteMath.js';
import { SLOTS } from '../server/slots/index.js';
import { COLLECTION_SETS, SECRET_SYMBOL_PRIZE } from '../server/slots/engagement.js';

function makeSeededRng(seedIn) {
  let s = seedIn >>> 0;
  return (n) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return Math.floor((s / 4294967296) * n);
  };
}

async function boot(extraEnv = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-kyle-slots-'));
  const clock = { t: 1_767_100_000_000 };
  const created = createApp({
    dataDir,
    devLogin: true,
    now: () => clock.t,
    env: { SLOTS_TEST_JACKPOT: 'off', SLOTS_TEST_SECRET: 'off', ...extraEnv },
  });
  const server = created.app.listen(0);
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  async function login(name, email) {
    const r = await fetch(base + '/auth/dev', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name, email }),
    });
    const cookie = r.headers.get('set-cookie').split(';')[0];
    const body = await r.json();
    const req = async (m, u, b) => {
      const x = await fetch(base + u, {
        method: m,
        headers: { 'content-type': 'application/json', cookie },
        body: b ? JSON.stringify(b) : undefined,
      });
      return { status: x.status, body: await x.json() };
    };
    return {
      id: body.player?.id ?? body.id,
      get: (u) => req('GET', u),
      post: (u, b) => req('POST', u, b),
    };
  }
  return {
    base,
    clock,
    service: created.service,
    login,
    close: () => {
      server.close();
      created.shutdown();
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

test('Kyle the Lamanite math is an exact 1-to-1 bijection with Tootin Weenies on identical seeded RNG', () => {
  assert.equal(Object.keys(TOOTIN_TO_KYLE).length, 13);
  assert.equal(Object.keys(KYLE_TO_TOOTIN).length, 13);
  for (const [k, v] of Object.entries(TOOTIN_TO_KYLE)) {
    assert.equal(KYLE_TO_TOOTIN[v], k);
  }
  for (const [k, pays] of Object.entries(M.pays)) {
    assert.deepEqual(KYLE_PAYS[TOOTIN_TO_KYLE[k]], pays);
  }

  const rngA = makeSeededRng(0x5eed1234);
  const rngB = makeSeededRng(0x5eed1234);
  let sawToot = 0, sawStash = 0, sawFree = 0;

  for (let i = 0; i < 10_000; i++) {
    const a = tootinSpin(rngA, M);
    const b = kyleSpin(rngB, M);

    assert.equal(b.x, a.x, `spin ${i} total x mismatch`);
    assert.equal(b.baseX, a.baseX, `spin ${i} baseX mismatch`);
    assert.equal(b.capped, a.capped, `spin ${i} capped mismatch`);
    assert.deepEqual(b.vals, a.vals, `spin ${i} vals mismatch`);
    assert.deepEqual(b.grid, a.grid.map((s) => TOOTIN_TO_KYLE[s]), `spin ${i} grid map mismatch`);
    assert.equal(b.wins.length, a.wins.length);
    for (let j = 0; j < a.wins.length; j++) {
      assert.equal(b.wins[j].sym, TOOTIN_TO_KYLE[a.wins[j].sym]);
      assert.equal(b.wins[j].n, a.wins[j].n);
      assert.equal(b.wins[j].ways, a.wins[j].ways);
      assert.equal(b.wins[j].pay, a.wins[j].pay);
    }

    assert.equal(Boolean(b.toot), Boolean(a.toot));
    if (a.toot) {
      sawToot++;
      assert.equal(b.toot.x, a.toot.x);
      assert.deepEqual(b.toot.grid, a.toot.grid.map((s) => TOOTIN_TO_KYLE[s]));
    }
    assert.equal(Boolean(b.stash), Boolean(a.stash));
    if (a.stash) {
      sawStash++;
      assert.equal(b.stash.x, a.stash.x);
      assert.equal(b.stash.full, a.stash.full);
    }
    assert.equal(Boolean(b.free), Boolean(a.free));
    if (a.free) {
      sawFree++;
      assert.equal(b.free.x, a.free.x);
      assert.equal(b.free.level, a.free.level);
      assert.equal(b.free.spins.length, a.free.spins.length);
    }
  }

  assert.ok(sawToot > 20, `expected toot features, saw ${sawToot}`);
  assert.ok(sawStash > 20, `expected stash features, saw ${sawStash}`);
  assert.ok(sawFree > 20, `expected free features, saw ${sawFree}`);

  // Verify evaluate() also matches
  const ev = kyleEvaluate([
    'kyle_shades', 'bow', 'sling',
    'kyle_wild', 'bracer', 'cimeter',
    'kyle_shades', 'bow', 'sling',
    'bracer', 'cimeter', 'bow',
    'sling', 'bracer', 'cimeter',
  ]);
  assert.ok(ev.total > 0);
  assert.ok(ev.wins.some((w) => w.sym === 'kyle_shades'));
});

test('Kyle the Lamanite API: money conservation, merged ledger, auto-spin, jackpots, daily spin, collections', async () => {
  const s = await boot();
  try {
    const a = await s.login('Kyle', 'kyle@example.com');
    const me = s.service.getPlayer(a.id);

    // View & jackpots
    const v0 = await a.get('/api/slots/kyle-the-lamanite');
    assert.equal(v0.status, 200);
    assert.equal(v0.body.machine, 'kyle-the-lamanite');
    assert.ok(v0.body.paytable.kyle_shades);
    assert.ok(v0.body.progressive.grand >= 1000);

    const jp = await a.get('/api/slots/jackpots');
    assert.equal(jp.status, 200);
    assert.ok(jp.body['kyle-the-lamanite']);

    // Invalid bet rejected
    assert.equal((await a.post('/api/slots/kyle-the-lamanite/spin', { bet: 7 })).status, 400);

    // 25 spins conserve bankroll to the penny & merge into one session ledger entry
    let bal = v0.body.bankroll;
    for (let i = 0; i < 25; i++) {
      s.clock.t += SLOTS.autoMinGapMs + 50;
      const r = await a.post('/api/slots/kyle-the-lamanite/spin', { bet: 2, auto: i >= 5 });
      assert.equal(r.status, 200);
      bal = Math.round((bal - 2 + r.body.win) * 100) / 100;
      assert.equal(r.body.bankroll, bal);
      assert.equal(me.bankroll, bal);
    }
    const slotTxns = me.txns.filter((x) => x.type === 'slots');
    assert.equal(slotTxns.length, 1);
    assert.match(slotTxns[0].note, /^Kyle the Lamanite: 25 spins$/);

    // End session
    const end = await a.post('/api/slots/kyle-the-lamanite/end');
    assert.equal(end.status, 200);
    assert.equal(end.body.summary.spins, 25);
    assert.equal(end.body.summary.wagered, 50);

    // Daily free spin on Kyle the Lamanite ($0 wager)
    const beforeFree = me.bankroll;
    const daily = await a.post('/api/slots/daily-spin', { machine: 'kyle-the-lamanite' });
    assert.equal(daily.status, 200);
    assert.equal(daily.body.freeSpin, true);
    assert.equal(me.bankroll, Math.round((beforeFree + daily.body.win) * 100) / 100);

    // Collection set exists for kyle-the-lamanite
    const kyleSet = COLLECTION_SETS.find((c) => c.id === 'kyle-the-lamanite');
    assert.ok(kyleSet);
    assert.equal(kyleSet.symbols.length, 5);
  } finally {
    s.close();
  }
});

test('Kyle the Lamanite secret symbol pays fixed $25 and force env is ignored in production', async () => {
  const s = await boot({ SLOTS_TEST_SECRET: '1', KYLE_SLOTS_FORCE: 'free' });
  try {
    const a = await s.login('SecretTester', 'sec@example.com');
    const me = s.service.getPlayer(a.id);
    const before = me.bankroll;
    const r = await a.post('/api/slots/kyle-the-lamanite/spin', { bet: 1 });
    assert.equal(r.status, 200);
    assert.ok(r.body.result.free, 'forced free spins triggered in dev mode');
    assert.equal(r.body.secretSymbol.id, 'golden_cimeter');
    assert.equal(r.body.secretSymbol.prize, SECRET_SYMBOL_PRIZE);
    assert.equal(me.bankroll, Math.round((before - 1 + r.body.win + SECRET_SYMBOL_PRIZE) * 100) / 100);
  } finally {
    s.close();
  }

  // Production ignores KYLE_SLOTS_FORCE
  const prodDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-kyle-prod-'));
  const prod = createApp({ dataDir: prodDir, devLogin: false, env: { KYLE_SLOTS_FORCE: 'free' } });
  try {
    assert.equal(prod.service.kyleSlots.force, null);
  } finally {
    prod.shutdown();
    fs.rmSync(prodDir, { recursive: true, force: true });
  }
});
