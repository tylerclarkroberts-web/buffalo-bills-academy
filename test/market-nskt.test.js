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

const SOL_USD = 100;
/** Build a fake pump.fun bonding-curve account with the given virtual reserves (raw units). */
function curveAccount(vToken, vSol, complete = false) {
  const b = Buffer.alloc(81);
  b.writeBigUInt64LE(BigInt(vToken), 8); b.writeBigUInt64LE(BigInt(vSol), 16); b[48] = complete ? 1 : 0;
  return { owner: '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P', data: [b.toString('base64'), 'base64'] };
}
// Baseline reserves chosen so spot = 30 SOL / 1.5e9 tokens x $100 = $0.000002 = NSKT.
const BASE = { vToken: 1_500_000_000_000_000, vSol: 30_000_000_000 };

/**
 * Fake price feeds. fail: { doge, nskt } makes that coin's live price unavailable.
 * chain.curve is the bonding-curve account served by the fake Solana RPC (mutable, to simulate trades).
 * Jupiter reports an inflated last-trade price, which must never be used.
 */
function fakeFetch(calls, fail = {}, chain = { curve: curveAccount(BASE.vToken, BASE.vSol) }) {
  return async (url, opts = {}) => {
    url = String(url); calls.push(url);
    if (url.includes('coingecko') || url.includes('coinbase.com/v2/prices/DOGE')) {
      if (fail.doge) throw new Error('down');
      return url.includes('coingecko') ? jsonRes({ dogecoin: { usd: DOGE } }) : jsonRes({ data: { amount: String(DOGE) } });
    }
    if (url.includes('coinbase.com/v2/prices/SOL-USD')) return fail.nskt ? jsonRes({}, false) : jsonRes({ data: { amount: String(SOL_USD) } });
    if (url.includes('solana.com') || url.includes('publicnode.com')) {
      if (fail.nskt) throw new Error('down');
      const body = JSON.parse(opts.body);
      if (body.method === 'getAccountInfo') return jsonRes({ result: { value: body.params[0] === 'CURVE' || (chain.anyCurve && body.params[0] !== 'POOL') ? chain.curve : (chain.pools?.[body.params[0]] ?? null) } });
      if (body.method === 'getMultipleAccounts') return jsonRes({ result: { value: chain.vaults || [] } });
      throw new Error('unexpected rpc ' + body.method);
    }
    if (url.includes('jup.ag')) return jsonRes({ MINT: { usdPrice: NSKT * 1.15 } });
    if (url.includes('dexscreener')) return jsonRes(chain.pairs || [{ baseToken: { address: 'MINT' }, priceUsd: String(NSKT * 1.15), liquidity: { usd: 1 } }]);
    if (url.includes('geckoterminal')) return jsonRes({ data: [{ attributes: { base_token_price_usd: String(NSKT * 1.15) } }] });
    throw new Error('unexpected ' + url);
  };
}

function setup(players, { fail = {}, sources, chain } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'academy-market-'));
  const store = new Store(dir);
  for (const p of players) store.players[p.id] = p;
  store.savePlayers();
  const accounts = new Accounts({ store, now: () => 1000 });
  const ledger = [];
  accounts.onLog = (p, e) => ledger.push({ p: p.id, ...e });
  const calls = [];
  let nowMs = 5000;
  const market = new Market({ store, accounts, now: () => nowMs, fetchImpl: fakeFetch(calls, fail, chain), snapshots: false,
    sources: sources === undefined ? { NSKT: { ...defaultSources('MINT', 'CURVE').NSKT } } : sources });
  market.shutdown(); // no background timers in tests
  return { dir, store, accounts, market, calls, ledger, chain, advance: (ms) => { nowMs += ms; }, cleanup: () => fs.rmSync(dir, { recursive: true, force: true }) };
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
    assert.equal(f.calls.length, callsBefore + 2, 'quotes only refreshes NSKT (curve reserves + SOL-USD)');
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
    // default NSKT source uses the real mint and its real curve account; the fake RPC only serves CURVE, so NSKT is unavailable -> postponed, untouched
    const r = await f.market.convertDoge();
    assert.equal(r.postponed, true);
    assert.ok(f.store.players.k.holdings.DOGE.units === 1000);
  } finally { f.cleanup(); }
});

// ---- NSKT spot price from live reserves (Dec 2026 fix) ----
const B58A = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58decode(s) {
  let n = 0n;
  for (const c of s) n = n * 58n + BigInt(B58A.indexOf(c));
  let hex = n.toString(16); if (hex.length % 2) hex = '0' + hex;
  let b = Buffer.from(hex, 'hex');
  for (const c of s) { if (c === '1') b = Buffer.concat([Buffer.alloc(1), b]); else break; }
  return b;
}
const setReserves = (chain, vToken, vSol, complete = false) => { chain.curve = curveAccount(vToken, vSol, complete); };
const spot = (vToken, vSol) => (vSol / 1e9) / (vToken / 1e6) * SOL_USD;

test('NSKT is priced from bonding-curve reserves, never from Jupiter/DexScreener/GeckoTerminal last-trade prices', async () => {
  const chain = { curve: curveAccount(BASE.vToken, BASE.vSol) };
  const f = setup([player('a', 'Ann', 1000, {})], { chain });
  try {
    const q = await f.market.price('NSKT');
    assert.ok(Math.abs(q.price - NSKT) < 1e-15, 'spot from reserves: ' + q.price);
    assert.ok(!f.calls.some((u) => /jup\.ag|geckoterminal/.test(u)), 'aggregators are not consulted');
    assert.ok(!f.calls.some((u) => u.includes('dexscreener')), 'DexScreener is not consulted while on the curve');
  } finally { f.cleanup(); }
});

test('a real pump shows up immediately, and a buy followed by an equal-size sell returns the price to baseline', async () => {
  const chain = { curve: curveAccount(BASE.vToken, BASE.vSol) };
  const f = setup([player('b', 'Bentz', 1000, {})], { chain });
  try {
    const p = f.store.players.b;
    const base = (await f.market.price('NSKT')).price;
    // Real pump: ~4.87 SOL buys into the curve (constant product on virtual reserves).
    const k = BASE.vToken * BASE.vSol;
    const pumpedSol = BASE.vSol + 4_873_700_000;
    const pumpedTok = Math.round(k / pumpedSol);
    setReserves(chain, pumpedTok, pumpedSol);
    f.advance(TRADE_CACHE_MS + 100);
    const pumped = (await f.market.price('NSKT', { maxAge: TRADE_CACHE_MS })).price;
    assert.ok(Math.abs(pumped - spot(pumpedTok, pumpedSol)) < 1e-18);
    assert.ok(pumped > base * 1.25, `pump is reflected right away (${base} -> ${pumped})`);
    const buy = await f.market.buy(p, 'NSKT', 1000);
    assert.equal(buy.price, pumped, 'an in-app buy during a real pump pays the pumped spot price');
    // Equal-size sell: the same tokens come back and reserves return to baseline. The sell's average
    // execution price equals the buy's (well above baseline), but the spot price is back to baseline.
    setReserves(chain, BASE.vToken, BASE.vSol);
    f.advance(HOLD_MS);
    const after = (await f.market.price('NSKT', { maxAge: TRADE_CACHE_MS })).price;
    assert.ok(Math.abs(after - base) < 1e-18, `price back to baseline after the dump (${after} vs ${base})`);
    const sell = await f.market.sell(p, 'NSKT', { all: true });
    assert.equal(sell.price, after);
    assert.ok(Math.abs(sell.proceeds - 1000 * base / pumped) <= 0.01, 'sold at the reverted baseline price, not the sell trade average: ' + sell.proceeds);
  } finally { f.cleanup(); }
});

test('if the reserve read fails, the last known price is used (marked stale) and aggregators are still not used', async () => {
  const chain = { curve: curveAccount(BASE.vToken, BASE.vSol) };
  const f = setup([player('a', 'Ann', 1000, {})], { chain });
  try {
    const first = await f.market.price('NSKT');
    f.advance(61_000);
    f.market.fetchImpl = fakeFetch(f.calls, { nskt: true }, chain);
    const q = await f.market.price('NSKT');
    assert.equal(q.stale, true);
    assert.equal(q.price, first.price);
    assert.ok(!f.calls.some((u) => /jup\.ag|geckoterminal/.test(u)));
  } finally { f.cleanup(); }
});

test('the backup Solana RPC is tried when the first one fails', async () => {
  const chain = { curve: curveAccount(BASE.vToken, BASE.vSol) };
  const f = setup([player('a', 'Ann', 1000, {})], { chain });
  try {
    const inner = fakeFetch(f.calls, {}, chain);
    f.market.fetchImpl = async (url, opts) => { if (String(url).includes('api.mainnet-beta.solana.com')) { f.calls.push(String(url)); throw new Error('down'); } return inner(url, opts); };
    const q = await f.market.price('NSKT');
    assert.ok(Math.abs(q.price - NSKT) < 1e-15);
    assert.ok(f.calls.some((u) => u.includes('publicnode.com')));
  } finally { f.cleanup(); }
});

test('after graduation the price comes from the PumpSwap pool vault reserves', async () => {
  const { NSKT_MINT } = await import('../server/market.js');
  const POOL = 'POOL';
  const poolBuf = Buffer.alloc(211);
  b58decode(NSKT_MINT).copy(poolBuf, 43);
  b58decode('So11111111111111111111111111111111111111112').copy(poolBuf, 75);
  b58decode(NSKT_MINT).copy(poolBuf, 139); // base vault (any valid pubkey)
  b58decode('So11111111111111111111111111111111111111112').copy(poolBuf, 171); // quote vault
  const vault = (ui) => ({ data: { parsed: { info: { tokenAmount: { uiAmount: ui } } } } });
  const chain = { anyCurve: true, curve: curveAccount(0, 0, true),
    pairs: [{ dexId: 'pumpswap', pairAddress: POOL, baseToken: { address: NSKT_MINT }, quoteToken: { address: 'So11111111111111111111111111111111111111112' }, priceUsd: '0.0009', liquidity: { usd: 5 } }],
    pools: { POOL: { owner: 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA', data: [poolBuf.toString('base64'), 'base64'] } },
    vaults: [vault(200_000_000), vault(80)] };
  const f = setup([player('a', 'Ann', 1000, {})], { chain, sources: undefined });
  try {
    f.market.sources = { NSKT: { ...defaultSources(NSKT_MINT).NSKT } };
    const q = await f.market.price('NSKT');
    const expect = (80 / 200_000_000) * SOL_USD;
    assert.ok(Math.abs(q.price - expect) < 1e-18, `${q.price} vs ${expect}`);
  } finally { f.cleanup(); }
});
