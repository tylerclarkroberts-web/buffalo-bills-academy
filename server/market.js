// Play-money investing in exactly one asset: NSKT. (DOGE was retired Dec 2026; leftover DOGE is converted to NSKT once.)
// Live prices are fetched server-side, cached ~60s, and fall back to the last known price.
import { GameError } from './engine/game.js';
import { cents, fmt } from './accounts.js';

const CACHE_MS = 60 * 1000;
export const TRADE_CACHE_MS = 3 * 1000;
export const HOLD_MS = 2 * 60 * 1000;
const SNAPSHOT_MS = 5 * 60 * 1000;
const MAX_SNAPSHOTS = 7 * 24 * 12; // a week of 5-minute points
const MIN_TRADE = 1; // dollars

async function getJson(url, fetchImpl) {
  const ctl = new AbortController();
  const to = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetchImpl(url, { signal: ctl.signal, headers: { accept: 'application/json', 'user-agent': 'buffalo-bills-academy/1.0' } });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally { clearTimeout(to); }
}

// NSKT = "Nisket Coin" on pump.fun, confirmed by Tyler (Oct 2026). NSKT_MINT env overrides.
export const NSKT_MINT = 'FjJhCb5a62rJqrySks8y4YHNsKhLGmUHjhPaM12qpump';
// Its pump.fun bonding-curve account (owned by the pump.fun program 6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P).
export const NSKT_BONDING_CURVE = 'F8MJ8J1bANhHhbgyY3Gyiz8zpkpMHvBbCZmAcca1UikV';
const PUMP_PROGRAM = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';

const SOLANA_RPCS = ['https://api.mainnet-beta.solana.com', 'https://solana-rpc.publicnode.com'];
const PUMPSWAP_PROGRAM = 'pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA';
const WSOL_MINT = 'So11111111111111111111111111111111111111112';
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58(buf) {
  let n = BigInt('0x' + (buf.toString('hex') || '0')), s = '';
  while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; }
  for (const b of buf) { if (b === 0) s = '1' + s; else break; }
  return s;
}

async function rpc(method, params, f) {
  let err;
  for (const url of SOLANA_RPCS) {
    try {
      const r = await f(url, { method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }), signal: AbortSignal.timeout(6000) });
      if (!r.ok) throw new Error(`rpc ${r.status}`);
      const j = await r.json();
      if (j?.error) throw new Error(`rpc ${j.error.message || 'error'}`);
      return j?.result;
    } catch (e) { err = e; }
  }
  throw err || new Error('rpc failed');
}
async function solUsd(f) {
  const sol = await getJson('https://api.coinbase.com/v2/prices/SOL-USD/spot', f);
  const usd = Number(sol?.data?.amount);
  if (!(usd > 0)) throw new Error('no SOL price');
  return usd;
}

/** Decode a pump.fun bonding curve account: price in SOL per token = virtual SOL reserves / virtual token reserves. */
export function decodePumpCurve(buf) {
  if (buf.length < 49) throw new Error('short curve account');
  const vToken = Number(buf.readBigUInt64LE(8)), vSol = Number(buf.readBigUInt64LE(16));
  const complete = buf[48] === 1;
  if (!complete && !(vToken > 0 && vSol > 0)) throw new Error('empty curve');
  return { solPerToken: (vSol / 1e9) / (vToken / 1e6), complete };
}
/** Spot price in SOL per token from the curve's current virtual reserves (not from any trade). */
export async function pumpCurvePrice(curve, f) {
  const v = (await rpc('getAccountInfo', [curve, { encoding: 'base64' }], f))?.value;
  if (!v || v.owner !== PUMP_PROGRAM) throw new Error('not a pump.fun curve');
  const { solPerToken, complete } = decodePumpCurve(Buffer.from(v.data[0], 'base64'));
  if (complete) return { complete: true };
  return { complete: false, price: solPerToken * (await solUsd(f)) };
}

/** Decode a PumpSwap pool account: the pool's two token vault addresses. */
export function decodePumpSwapPool(buf) {
  if (buf.length < 203) throw new Error('short pool account');
  return { baseMint: base58(buf.subarray(43, 75)), quoteMint: base58(buf.subarray(75, 107)),
    baseVault: base58(buf.subarray(139, 171)), quoteVault: base58(buf.subarray(171, 203)) };
}
/**
 * Once the coin graduates, its spot price comes from the PumpSwap pool's live vault balances
 * (quote SOL in the pool / NSKT in the pool). Pool addresses are looked up on DexScreener, but only
 * the address is used; the price is computed from the reserves read straight from Solana.
 */
export async function graduatedPoolPrice(mint, f) {
  const pairs = await getJson(`https://api.dexscreener.com/tokens/v1/solana/${encodeURIComponent(mint)}`, f);
  const pools = (Array.isArray(pairs) ? pairs : []).filter((x) => x?.baseToken?.address === mint && x?.quoteToken?.address === WSOL_MINT
    && x.dexId === 'pumpswap' && x.pairAddress).sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0));
  if (!pools.length) throw new Error('no PumpSwap pool found');
  const poolAddr = pools[0].pairAddress;
  const pv = (await rpc('getAccountInfo', [poolAddr, { encoding: 'base64' }], f))?.value;
  if (!pv || pv.owner !== PUMPSWAP_PROGRAM) throw new Error('not a PumpSwap pool');
  const pool = decodePumpSwapPool(Buffer.from(pv.data[0], 'base64'));
  if (pool.baseMint !== mint || pool.quoteMint !== WSOL_MINT) throw new Error('pool mints mismatch');
  const vals = (await rpc('getMultipleAccounts', [[pool.baseVault, pool.quoteVault], { encoding: 'jsonParsed' }], f))?.value || [];
  const amt = (a) => Number(a?.data?.parsed?.info?.tokenAmount?.uiAmount);
  const base = amt(vals[0]), quote = amt(vals[1]);
  if (!(base > 0 && quote > 0)) throw new Error('empty pool reserves');
  return (quote / base) * (await solUsd(f));
}

/** Live Dogecoin USD price (CoinGecko, Coinbase fallback). Only used by the one-time DOGE -> NSKT conversion. */
export async function fetchLiveDogePrice(f) {
  try {
    const j = await getJson('https://api.coingecko.com/api/v3/simple/price?ids=dogecoin&vs_currencies=usd', f);
    const p = Number(j?.dogecoin?.usd); if (p > 0) return p;
  } catch { /* try the next source */ }
  const j = await getJson('https://api.coinbase.com/v2/prices/DOGE-USD/spot', f);
  const p = Number(j?.data?.amount); if (p > 0) return p;
  throw new Error('no DOGE price');
}

export function defaultSources(nsktMint, bondingCurve) {
  return {
    NSKT: {
      name: 'Nisket Coin', ticker: 'NSKT', mint: nsktMint || null, source: 'pump.fun bonding curve reserves (PumpSwap pool reserves after graduation)',
      async fetch(f) {
        if (!nsktMint) throw new Error('NSKT mint not configured');
        // The coin's actual spot price from live reserves. Aggregator prices (Jupiter, DexScreener,
        // GeckoTerminal) can report the last trade's average execution price, which stays high after a
        // pump-and-dump even though the real price fell back, so they are not used.
        // 1. Still on the pump.fun bonding curve: virtual SOL reserves / virtual token reserves x SOL-USD.
        const curve = bondingCurve || (nsktMint === NSKT_MINT ? NSKT_BONDING_CURVE : null);
        let graduated = !curve;
        if (curve) {
          const c = await pumpCurvePrice(curve, f);
          if (!c.complete && c.price > 0) return c.price;
          graduated = c.complete;
        }
        // 2. Graduated: PumpSwap pool reserves x SOL-USD.
        if (graduated) {
          const p = await graduatedPoolPrice(nsktMint, f);
          if (p > 0) return p;
        }
        throw new Error('no NSKT price');
      },
    },
  };
}

export class Market {
  constructor({ store, accounts, now, fetchImpl = globalThis.fetch, sources, nsktMint = process.env.NSKT_MINT || NSKT_MINT, snapshots = true }) {
    this.store = store; this.accounts = accounts; this.now = now; this.fetchImpl = fetchImpl;
    this.nsktMint = nsktMint;
    this.sources = sources || defaultSources(nsktMint);
    this.defaultNskt = null;
    this.converting = null;
    this.doc = store.loadDoc('prices', { last: {}, series: {} });
    this.inflight = {};
    if (snapshots) {
      this.snapTimer = setInterval(() => this.snapshot().catch(() => {}), SNAPSHOT_MS);
      this.snapTimer.unref?.();
      setTimeout(() => this.snapshot().catch(() => {}), 2000).unref?.();
    }
    // One-time DOGE -> NSKT conversion for anyone still holding Dogecoin (no-op, no network, once nobody does).
    this.convertTimer = setTimeout(() => this.convertDoge().catch((e) => console.warn('[market] DOGE conversion', e?.message || e)), 1500);
    this.convertTimer.unref?.();
  }

  dogeHolders() {
    return Object.values(this.store.players || {}).filter((p) => p?.holdings && Object.hasOwn(p.holdings, 'DOGE'));
  }

  /**
   * One-time, idempotent: turn every remaining DOGE holding into NSKT of the same live USD value,
   * keeping the original dollar cost basis. Cash never moves. If either live price is unavailable,
   * nothing changes and the next startup/refresh tries again.
   */
  convertDoge() {
    if (!this.dogeHolders().length) return Promise.resolve({ converted: [], skipped: true });
    this.converting ||= this.runDogeConversion().finally(() => { this.converting = null; });
    return this.converting;
  }

  async runDogeConversion() {
    const holders = this.dogeHolders();
    if (!holders.length) return { converted: [], skipped: true };
    const active = holders.filter((p) => Number(p.holdings.DOGE?.units) > 0);
    const converted = [];
    if (active.length) {
      let dogePrice = null, nsktPrice = null;
      try { dogePrice = Number(await fetchLiveDogePrice(this.fetchImpl)); } catch { dogePrice = null; }
      try {
        const src = this.sources.NSKT || (this.defaultNskt ||= defaultSources(this.nsktMint).NSKT);
        nsktPrice = Number(await src.fetch(this.fetchImpl));
      } catch { nsktPrice = null; }
      if (!(dogePrice > 0) || !(nsktPrice > 0) || !Number.isFinite(dogePrice) || !Number.isFinite(nsktPrice)) {
        console.warn('[market] DOGE -> NSKT conversion postponed: live price unavailable (DOGE ' + dogePrice + ', NSKT ' + nsktPrice + '); ' + active.length + ' holder(s) keep their DOGE and it retries later.');
        return { converted: [], postponed: true };
      }
      for (const p of active) {
        const doge = p.holdings.DOGE;
        if (!(Number(doge?.units) > 0)) continue;
        const dogeUnits = Number(doge.units);
        const usdValue = dogeUnits * dogePrice;
        const nsktUnits = usdValue / nsktPrice;
        const n = (p.holdings.NSKT ||= { units: 0, cost: 0 });
        n.units = (Number(n.units) || 0) + nsktUnits;
        n.cost = cents((Number(n.cost) || 0) + (Number(doge.cost) || 0));
        delete p.holdings.DOGE;
        converted.push({ p, dogeUnits, dogeCost: Number(doge.cost) || 0, dogePrice, usdValue, nsktUnits, nsktPrice });
      }
    }
    // Drop empty DOGE entries (zero units) without any conversion.
    let cleaned = 0;
    for (const p of this.dogeHolders()) { delete p.holdings.DOGE; cleaned++; }
    this.store.savePlayers(); // atomic write: holdings change lands before any ledger line
    for (const c of converted) {
      const note = 'Converted ' + fmtUnits(c.dogeUnits) + ' DOGE @ $' + c.dogePrice + ' ($' + fmt(cents(c.usdValue)) + ') into ' + fmtUnits(c.nsktUnits) + ' NSKT @ $' + c.nsktPrice + '; Dogecoin retired';
      try { this.accounts.log(c.p, 'invest-convert', 0, note); } catch (e) { console.warn('[market] conversion ledger', e?.message || e); }
      console.log('[market] ' + c.p.name + ': ' + note);
    }
    if (cleaned) console.log('[market] removed ' + cleaned + ' empty DOGE holding(s)');
    if (converted.length) this.store.savePlayers();
    return { converted };
  }
  symbols() { return Object.keys(this.sources); }
  save() { this.store.saveDoc('prices', this.doc); }

  /** Current price: cached for maxAge (60s for reads, 3s for trades); on failure, last known price marked stale; null if never known. */
  async price(sym, { maxAge = CACHE_MS } = {}) {
    const src = this.sources[sym];
    if (!src) throw new GameError('You can only invest in NSKT.');
    const last = this.doc.last[sym];
    if (last && this.now() - last.at < maxAge) return { ...last, stale: false };
    const failCooldown = maxAge < CACHE_MS ? maxAge : CACHE_MS / 2;
    if (this.failedAt?.[sym] && this.now() - this.failedAt[sym] < failCooldown) return last ? { ...last, stale: true } : null;
    this.inflight[sym] ||= src.fetch(this.fetchImpl).finally(() => { delete this.inflight[sym]; });
    try {
      const price = await this.inflight[sym];
      this.doc.last[sym] = { price, at: this.now() };
      this.save();
      return { price, at: this.now(), stale: false };
    } catch (e) {
      (this.failedAt ||= {})[sym] = this.now();
      if (last) return { ...last, stale: true };
      return null;
    }
  }
  async snapshot() {
    await this.convertDoge().catch((e) => console.warn('[market] DOGE conversion', e?.message || e));
    for (const sym of this.symbols()) {
      const q = await this.price(sym);
      if (!q || q.stale) continue;
      const s = (this.doc.series[sym] ||= []);
      const lastPt = s[s.length - 1];
      if (lastPt && this.now() - lastPt[0] < SNAPSHOT_MS / 2) continue;
      s.push([this.now(), q.price]);
      if (s.length > MAX_SNAPSHOTS) s.splice(0, s.length - MAX_SNAPSHOTS);
    }
    this.save();
  }
  /** Last known prices without hitting the network (for leaderboards). */
  cachedPrice(sym) { return this.doc.last[sym]?.price ?? null; }
  holdingsValue(p, priceOf = (s) => this.cachedPrice(s)) {
    let v = 0;
    for (const [sym, h] of Object.entries(p.holdings || {})) { const pr = priceOf(sym); if (pr && h.units > 0) v += h.units * pr; }
    return cents(v);
  }

  async quotes() {
    if (this.dogeHolders().length) await this.convertDoge().catch((e) => console.warn('[market] DOGE conversion', e?.message || e));
    const out = {};
    for (const sym of this.symbols()) {
      const src = this.sources[sym];
      const q = await this.price(sym);
      out[sym] = { sym, name: src.name, source: src.source, mint: src.mint ?? undefined, price: q?.price ?? null, at: q?.at ?? null, stale: q?.stale ?? false,
        available: !!q, series: (this.doc.series[sym] || []).slice(-288) };
    }
    return out;
  }

  async buy(p, sym, usd) {
    if (sym !== 'NSKT' || !this.sources.NSKT) throw new GameError('You can only invest in NSKT.');
    usd = cents(Number(usd));
    if (!(usd >= MIN_TRADE)) throw new GameError(`The smallest trade is $${MIN_TRADE}.`);
    const q = await this.price(sym, { maxAge: TRADE_CACHE_MS });
    if (!q || q.stale) throw new GameError(`${sym} does not have a live price right now, so trading is paused.`, 503);
    this.accounts.requireFunds(p, usd, `that ${sym} buy`);
    const units = usd / q.price;
    const h = (p.holdings[sym] ||= { units: 0, cost: 0 });
    h.units += units; h.cost = cents(h.cost + usd); h.lastBuyAt = this.now();
    this.accounts.change(p, -usd, 'invest-buy', `Bought ${fmtUnits(units)} ${sym} @ $${q.price}`);
    return { sym, units, price: q.price, usd, bankroll: p.bankroll };
  }

  /** Sell `units` (or everything with all=true). Cost basis leaves proportionally (average cost). */
  async sell(p, sym, { units, all } = {}) {
    if (sym !== 'NSKT' || !this.sources.NSKT) throw new GameError('You can only invest in NSKT.');
    const h = p.holdings[sym];
    if (!h || !(h.units > 0)) throw new GameError(`You do not own any ${sym}.`);
    if (h.lastBuyAt && this.now() - h.lastBuyAt < HOLD_MS) throw new GameError(`Easy, Wolf of Shaft 7 — hold your ${sym} at least two minutes before flipping it.`, 429);
    const q = await this.price(sym, { maxAge: TRADE_CACHE_MS });
    if (!q || q.stale) throw new GameError(`${sym} does not have a live price right now, so trading is paused.`, 503);
    let n = all ? h.units : Number(units);
    if (!(n > 0)) throw new GameError('Enter how much to sell.');
    if (n > h.units * (1 + 1e-9)) throw new GameError(`You only own ${fmtUnits(h.units)} ${sym}.`);
    n = Math.min(n, h.units);
    const result = sellMath(h, n, q.price);
    p.invest.realized = cents((p.invest.realized || 0) + result.realized);
    if (h.units <= 1e-12) delete p.holdings[sym];
    this.accounts.change(p, result.proceeds, 'invest-sell', `Sold ${fmtUnits(n)} ${sym} @ $${q.price}`);
    return { sym, units: n, price: q.price, proceeds: result.proceeds, realized: result.realized, bankroll: p.bankroll };
  }

  portfolio(p) {
    const rows = {};
    for (const sym of this.symbols()) {
      const h = p.holdings?.[sym] || { units: 0, cost: 0 };
      const price = this.cachedPrice(sym);
      const value = price ? cents(h.units * price) : null;
      rows[sym] = { units: h.units, cost: h.cost, value, unrealized: value === null ? null : cents(value - h.cost), avgPrice: h.units > 0 ? h.cost / h.units : null };
    }
    return { holdings: rows, realized: p.invest?.realized || 0, value: this.holdingsValue(p) };
  }
  shutdown() { clearInterval(this.snapTimer); clearTimeout(this.convertTimer); }
}

/** Pure average-cost sell math (tested directly). Mutates the holding. */
export function sellMath(h, units, price) {
  const frac = units / h.units;
  const costOut = cents(h.cost * frac);
  const proceeds = cents(units * price);
  h.units -= units; h.cost = cents(h.cost - costOut);
  if (h.units <= 1e-12) { h.units = 0; h.cost = 0; }
  return { proceeds, costOut, realized: cents(proceeds - costOut) };
}
export const fmtUnits = (u) => (u >= 1000 ? fmt(Math.round(u * 100) / 100) : Number(u.toPrecision(6)).toString());
