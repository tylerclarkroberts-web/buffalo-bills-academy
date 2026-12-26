import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts, cents } from '../server/accounts.js';
import { Market, defaultSources, HOLD_MS, TRADE_CACHE_MS } from '../server/market.js';

const DOGE = 0.125, NSKT = 0.000002;

function jsonRes(body, ok = true) { return { ok, status: ok ? 200 : 500, json: async () => body }; }

/** Fake price feeds. fail: { doge, nskt } makes that coin's live price unavailable. */
function fakeFetch(calls, fail = {}) {
  return async (url) => {
    url = String(url); calls.push(url);
    if (url.includes('coingecko') || url.includes('coinbase.com/v2/prices/DOGE')) {
      if (fail.doge) throw new Error('down');
      return url.includes('coingecko') ? jsonRes({ dogecoin: { usd: DOGE } }) : jsonRes({ data: { amount: String(DOGE) } });
    }
    if (url.includes('jup.ag')) return fail.nskt ? jsonRes({}, false) : jsonRes({ MINT: { usdPrice: NSKT } });
    if (fail.nskt) throw new Error('down');
    if (url.includes('dexscreener')) return jsonRes([{ baseToken: { address: 'MINT' }, priceUsd: String(NSKT), liquidity: { usd: 1 } }]);
    throw new Error('unexpected ' + url);
  };
}

function setup(players, { fail = {}, sources } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'academy-market-'));
  const store = new Store(dir);
  for (const p of players) store.players[p.id] = p;
  store.savePlayers();
  const accounts = new Accounts({ store, now: () => 1000 });
  const ledger = [];
  accounts.onLog = (p, e) => ledger.push({ p: p.id, ...e });
  const calls = [];
  let nowMs = 5000;
  const market = new Market({ store, accounts, now: () => nowMs, fetchImpl: fakeFetch(calls, fail), snapshots: false,
    sources: sources === undefined ? { NSKT: { ...defaultSources('MINT').NSKT } } : sources });
  market.shutdown(); // no background timers in tests
  return { dir, store, accounts, market, calls, ledger, advance: (ms) => { nowMs += ms; }, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
}
const player = (id, name, bankroll, holdings) => ({ id, name, bankroll, holdings, invest: { realized: 0 }, txns: [] });
const dogeCalls = (calls) => calls.filter((u) => u.includes('coingecko') || u.includes('DOGE')).length;

test('market offers NSKT only: DOGE buys and sells are rejected, NSKT trades work', async () => {
  const f = setup([player('a', 'Ann', 1000, {})]);
  try {
    assert.deepEqual(f.market.symbols(), ['NSKT']);
    assert.deepEqual(Object.keys(defaultSources('MINT')), ['NSKT']);
    const p = f.store.players.a;
    await assert.rejects(f.market.buy(p, 'DOGE', 50), /You can only invest in NSKT\./);
    await assert.rejects(f.market.sell(p, 'DOGE', { all: true }), /You can only invest in NSKT\./);
    await assert.rejects(f.market.price('DOGE'), /You can only invest in NSKT\./);
    const b = await f.market.buy(p, 'NSKT', 100);
    assert.equal(b.bankroll, 900);
    assert.ok(Math.abs(p.holdings.NSKT.units - 100 / NSKT) < 1e-3);
    await assert.rejects(f.market.sell(p, 'NSKT', { all: true }), (e) => e.status === 429 && /hold your NSKT/.test(e.message));
    f.advance(HOLD_MS);
    const s = await f.market.sell(p, 'NSKT', { all: true });
    assert.equal(s.bankroll, 1000);
    const q = await f.market.quotes();
    assert.deepEqual(Object.keys(q), ['NSKT']);
    assert.equal(dogeCalls(f.calls), 0, 'normal polling never asks for a DOGE price');
  } finally { f.cleanup(); }
});

test('trades require a fresh non-stale quote and block immediate flipping', async () => {
  const f = setup([player('a', 'Ann', 1000, {})]);
  try {
    const p = f.store.players.a;
    await f.market.quotes(); // populates 60s cache
    const callsAfterQuote = f.calls.length;
    f.advance(TRADE_CACHE_MS + 100);
    await f.market.buy(p, 'NSKT', 50);
    assert.ok(f.calls.length > callsAfterQuote, 'buy refreshes quote instead of reusing stale 60s cache');
    // Stale fallback price refuses trading
    f.advance(TRADE_CACHE_MS + 100);
    f.market.fetchImpl = fakeFetch(f.calls, { nskt: true });
    await assert.rejects(f.market.buy(p, 'NSKT', 50), (e) => e.status === 503 && /live price/.test(e.message));
    f.advance(HOLD_MS);
    await assert.rejects(f.market.sell(p, 'NSKT', { all: true }), (e) => e.status === 503 && /live price/.test(e.message));
  } finally { f.cleanup(); }
});

test('DOGE conversion: live-value swap into NSKT, cost basis kept, ledger written, idempotent', async () => {
  const f = setup([
    player('k', 'KornHog', 1086.51, { DOGE: { units: 1324.5033112582782, cost: 100 } }),
    player('g', 'Geoffrey', 25272.47, { DOGE: { units: 8934.15527561869, cost: 500 }, NSKT: { units: 25503673.83379089, cost: 50 } }),
    player('c', 'Christopher', 1051.24, { NSKT: { units: 38567967.10809112, cost: 100 }, DOGE: { units: 1354.9584705228785, cost: 100 } }),
    player('z', 'Zero', 10, { DOGE: { units: 0, cost: 0 } }),
    player('t', 'Tyler', 746, { NSKT: { units: 1000, cost: 5 } }),
  ]);
  try {
    const before = structuredClone(f.store.players);
    const worth = (p) => cents(p.bankroll + Object.entries(p.holdings).reduce((a, [s, h]) => a + h.units * (s === 'DOGE' ? DOGE : NSKT), 0));
    const cash = Object.values(before).reduce((a, p) => a + p.bankroll, 0);
    const r = await f.market.convertDoge();
    assert.equal(r.converted.length, 3);
    const P = f.store.players;
    for (const id of ['k', 'g', 'c', 'z']) assert.equal(Object.hasOwn(P[id].holdings, 'DOGE'), false, id + ' DOGE removed');
    // KornHog had no NSKT: created
    assert.ok(Math.abs(P.k.holdings.NSKT.units - (1324.5033112582782 * DOGE) / NSKT) < 1e-6);
    assert.equal(P.k.holdings.NSKT.cost, 100);
    // Geoffrey and Christopher already had NSKT: merged
    assert.ok(Math.abs(P.g.holdings.NSKT.units - (25503673.83379089 + (8934.15527561869 * DOGE) / NSKT)) < 1e-6);
    assert.equal(P.g.holdings.NSKT.cost, 550);
    assert.ok(Math.abs(P.c.holdings.NSKT.units - (38567967.10809112 + (1354.9584705228785 * DOGE) / NSKT)) < 1e-6);
    assert.equal(P.c.holdings.NSKT.cost, 200);
    assert.deepEqual(P.t.holdings, before.t.holdings, 'non-holder untouched');
    for (const id of Object.keys(before)) {
      assert.equal(P[id].bankroll, before[id].bankroll, id + ' cash unchanged');
      assert.equal(worth(P[id]), worth(before[id]), id + ' net worth preserved to the penny');
    }
    assert.equal(cents(Object.values(P).reduce((a, p) => a + p.bankroll, 0) - cash), 0);
    const conv = f.ledger.filter((e) => e.type === 'invest-convert');
    assert.equal(conv.length, 3);
    for (const e of conv) { assert.equal(e.amount, 0); assert.match(e.note, /Converted .* DOGE @ \$0\.125 .* into .* NSKT @ \$0\.000002/); }
    assert.equal(conv.find((e) => e.p === 'k').balance, 1086.51);
    assert.equal(P.k.txns.at(-1).type, 'invest-convert');
    // persisted
    const disk = JSON.parse(fs.readFileSync(path.join(f.dir, 'players.json'), 'utf8'));
    assert.equal(Object.values(disk).some((p) => Object.hasOwn(p.holdings || {}, 'DOGE')), false);

    // second run: no-op, no network
    const callsBefore = f.calls.length;
    const snap = JSON.stringify(P);
    const r2 = await f.market.convertDoge();
    assert.equal(r2.skipped, true);
    await f.market.quotes();
    assert.equal(f.calls.length, callsBefore + 1, 'quotes only refreshes NSKT');
    assert.equal(dogeCalls(f.calls), 1, 'DOGE price fetched once, for the conversion only');
    assert.equal(JSON.stringify(P), snap);
    assert.equal(f.ledger.filter((e) => e.type === 'invest-convert').length, 3);
  } finally { f.cleanup(); }
});

for (const fail of [{ doge: true }, { nskt: true }, { doge: true, nskt: true }]) {
  test('DOGE conversion aborts untouched when a live price fails: ' + JSON.stringify(fail), async () => {
    const f = setup([
      player('k', 'KornHog', 100, { DOGE: { units: 1000, cost: 100 } }),
      player('g', 'Geoffrey', 100, { DOGE: { units: 5, cost: 1 }, NSKT: { units: 7, cost: 2 } }),
    ], { fail });
    try {
      const before = JSON.stringify(f.store.players);
      const r = await f.market.convertDoge();
      assert.equal(r.postponed, true);
      assert.equal(JSON.stringify(f.store.players), before);
      assert.equal(JSON.stringify(JSON.parse(fs.readFileSync(path.join(f.dir, 'players.json'), 'utf8'))), before);
      assert.equal(f.ledger.length, 0);
      const q = await f.market.quotes(); // refresh retries, still failing, still untouched
      assert.ok(q.NSKT);
      assert.equal(JSON.stringify(f.store.players), before);
    } finally { f.cleanup(); }
  });
}

test('DOGE conversion with custom sources lacking NSKT, falls back to default NSKT source', async () => {
  const f = setup([player('k', 'KornHog', 100, { DOGE: { units: 1000, cost: 100 } })], { sources: {} });
  try {
    // default NSKT source uses the real mint; fake fetch only answers MINT, so NSKT is unavailable -> postponed, untouched
    const r = await f.market.convertDoge();
    assert.equal(r.postponed, true);
    assert.ok(f.store.players.k.holdings.DOGE.units === 1000);
  } finally { f.cleanup(); }
});
