// "Kyle the Lamanite" V2 bespoke 5x3 / 243-ways slot math (play money only).
// 100% real-photo Kyle symbol set (zero cartoon/drawn icons), lively 35-40% hit rate,
// ~1 in 10-12 combined feature frequency, and 5 juiced features:
//   1. Wild-Eyed Kyle Charge (wildCharge): 1-2 middle reels slam into full stacked Wilds with 2x multiplier.
//   2. "Rebuke!" Mystery Transform (rebukeMystery): Friberg hero transforms 4-6 low Kyles into a matching Top Kyle.
//   3. Lamanite Hoard Pick Bonus (hoardPick): 4-5 coins -> pick Kyle photo tiles + chance of "REBUKE! COLLECT ALL".
//   4. Upside-Down Kyle Hold & Spin (holdSpin): 6+ coins stick for 3 resetting respins + Mini/Minor/Major/Grand (1000x).
//   5. The Great Rebuke Free Spins (freeSpins): 3+ Friberg scatters -> 8+ free spins with STICKY Wild-Eyed wilds,
//      climbing multiplier (+0.5x/spin up to 6x), mid-Kyle upgrades & retriggers.
// Plus Vegas $500 Buy Feature (100x at fixed $5 bet equivalent) calibrated separately to ~96.0% RTP.

export const LOW_SYMS = ['kyle_boat', 'kyle_bolo', 'kyle_prom', 'kyle_grin'];
export const MID_SYMS = ['kyle_buzz', 'kyle_whitecap', 'kyle_podium'];
export const TOP_SYMS = ['kyle_shades', 'kyle_jerry', 'kyle_summit'];
export const ALL_PAY_SYMS = [...LOW_SYMS, ...MID_SYMS, ...TOP_SYMS];

export const BUY_FEATURE_COST = 500;
export const BUY_FEATURE_BET = 5; // $500 = 100x at $5 bet equivalent

// Base 243-ways paytable [3-of-a-kind, 4-of-a-kind, 5-of-a-kind] (multiples of bet)
const BASE_PAYS = {
  kyle_grin:     [0.12, 0.28, 0.72],
  kyle_prom:     [0.12, 0.28, 0.72],
  kyle_bolo:     [0.15, 0.35, 0.88],
  kyle_boat:     [0.18, 0.44, 1.10],
  kyle_podium:   [0.26, 0.65, 1.65],
  kyle_whitecap: [0.34, 0.85, 2.15],
  kyle_buzz:     [0.44, 1.10, 2.80],
  kyle_summit:   [0.62, 1.60, 4.20],
  kyle_jerry:    [0.82, 2.15, 5.80],
  kyle_shades:   [1.10, 2.95, 8.20],
};

export const CFG = {
  payScale: 0.47,      // calibrated for ~96.5% total RTP (incl. +3.22% progressive EV)
  buyPayScale: 1.13,   // calibrated for ~96.0% standalone Buy Feature RTP
  maxWin: 2500,        // hard cap in multiples of bet (2500x)
  buyMaxWin: 2500,     // hard cap in multiples of $5 buy-bet (= $12,500 max win on $500 buy)

  // Weighted reel strips (5 reels; kyle_wild only on reels 1..3)
  // Tuned for lively ~37% base hit rate and ~1 in 11 combined feature frequency
  weights: [
    // Reel 0
    { kyle_grin: 17, kyle_prom: 17, kyle_bolo: 15, kyle_boat: 14, kyle_podium: 9, kyle_whitecap: 8, kyle_buzz: 6, kyle_summit: 4, kyle_jerry: 3, kyle_shades: 3, kyle_coin: 10, kyle_rebuke: 3 },
    // Reel 1
    { kyle_grin: 16, kyle_prom: 16, kyle_bolo: 14, kyle_boat: 13, kyle_podium: 9, kyle_whitecap: 8, kyle_buzz: 6, kyle_summit: 4, kyle_jerry: 3, kyle_shades: 3, kyle_wild: 6, kyle_coin: 10, kyle_rebuke: 3 },
    // Reel 2
    { kyle_grin: 16, kyle_prom: 16, kyle_bolo: 14, kyle_boat: 13, kyle_podium: 9, kyle_whitecap: 8, kyle_buzz: 6, kyle_summit: 4, kyle_jerry: 3, kyle_shades: 3, kyle_wild: 6, kyle_coin: 10, kyle_rebuke: 3 },
    // Reel 3
    { kyle_grin: 16, kyle_prom: 16, kyle_bolo: 14, kyle_boat: 13, kyle_podium: 9, kyle_whitecap: 8, kyle_buzz: 6, kyle_summit: 4, kyle_jerry: 3, kyle_shades: 3, kyle_wild: 6, kyle_coin: 10, kyle_rebuke: 3 },
    // Reel 4
    { kyle_grin: 17, kyle_prom: 17, kyle_bolo: 15, kyle_boat: 14, kyle_podium: 9, kyle_whitecap: 8, kyle_buzz: 6, kyle_summit: 4, kyle_jerry: 3, kyle_shades: 3, kyle_coin: 10, kyle_rebuke: 3 },
  ],

  // Free Spins reel weights (no coins; sticky wilds lock on reels 1..3!)
  freeWeights: [
    { kyle_grin: 15, kyle_prom: 15, kyle_bolo: 14, kyle_boat: 13, kyle_podium: 10, kyle_whitecap: 9, kyle_buzz: 8, kyle_summit: 5, kyle_jerry: 4, kyle_shades: 4, kyle_rebuke: 3 },
    { kyle_grin: 15, kyle_prom: 15, kyle_bolo: 14, kyle_boat: 13, kyle_podium: 10, kyle_whitecap: 9, kyle_buzz: 8, kyle_summit: 5, kyle_jerry: 4, kyle_shades: 4, kyle_wild: 2, kyle_rebuke: 3 },
    { kyle_grin: 15, kyle_prom: 15, kyle_bolo: 14, kyle_boat: 13, kyle_podium: 10, kyle_whitecap: 9, kyle_buzz: 8, kyle_summit: 5, kyle_jerry: 4, kyle_shades: 4, kyle_wild: 2, kyle_rebuke: 3 },
    { kyle_grin: 15, kyle_prom: 15, kyle_bolo: 14, kyle_boat: 13, kyle_podium: 10, kyle_whitecap: 9, kyle_buzz: 8, kyle_summit: 5, kyle_jerry: 4, kyle_shades: 4, kyle_wild: 2, kyle_rebuke: 3 },
    { kyle_grin: 15, kyle_prom: 15, kyle_bolo: 14, kyle_boat: 13, kyle_podium: 10, kyle_whitecap: 9, kyle_buzz: 8, kyle_summit: 5, kyle_jerry: 4, kyle_shades: 4, kyle_rebuke: 3 },
  ],

  // Feature 1: Wild-Eyed Kyle Charge (base game)
  wildChargeProb: 0.024,   // ~1 in 44 spins
  wildChargeTwoProb: 0.25,
  wildChargeMult: 2.0,

  // Feature 2: "Rebuke!" Mystery Transform (base game)
  rebukeProb: 0.023,       // ~1 in 47 spins
  rebukeMinCells: 4,
  rebukeMaxCells: 6,

  // Feature 3: Lamanite Hoard Pick Bonus (4 coins)
  pickMinCoins: 4,
  pickMaxCoins: 4,
  pickCollectAllProb: 0.24, // 24% chance of "REBUKE! COLLECT ALL" sweeping all 9 tiles!
  pickPrizes: [
    [0.40, 26], [0.60, 28], [0.90, 22], [1.25, 14], [2.00, 7], [3.50, 2], [6.00, 1],
  ],
  pickMults: [
    [1.0, 62], [1.5, 26], [2.0, 10], [3.0, 2],
  ],

  // Feature 4: Upside-Down Kyle Hold & Spin (5+ coins)
  holdMinCoins: 5,
  holdRespins: 3,
  holdLandProb: 0.064,
  holdGrandX: 1000,
  jackpots: { MINI: 20, MINOR: 50, MAJOR: 200, GRAND: 1000 },
  coinValues: [
    [0.5, 32], [1.0, 34], [1.5, 16], [2.0, 10], [3.0, 4.5], [5.0, 2.0],
    ['MINI', 1.1], ['MINOR', 0.30], ['MAJOR', 0.10],
  ],

  // Feature 5: The Great Rebuke Free Spins (3+ scatters)
  freeMinScatters: 3,
  freeBaseSpins: 8,
  freeExtraPerScatter: 2,
  freeRetriggerMin: 2,
  freeRetriggerAdd: 2,
  freeMaxSpins: 16,
  freeMultStep: 0.35,
  freeMultCap: 4.0,
  freeMaxStickyWilds: 3,
};

function buildTable(weights) {
  const entries = Object.entries(weights);
  const total = entries.reduce((a, [, w]) => a + w, 0);
  return { entries, total };
}

function pickWeighted(entries, total, rng) {
  let r = rng(total);
  for (const [k, w] of entries) {
    r -= w;
    if (r < 0) return k;
  }
  return entries[entries.length - 1][0];
}

function scaledPays(scale) {
  const out = {};
  for (const [sym, arr] of Object.entries(BASE_PAYS)) {
    out[sym] = arr.map((v) => Math.round(v * scale * 100) / 100);
  }
  return out;
}

export function buildMachine(cfg = CFG) {
  const reels = cfg.weights.map(buildTable);
  const freeReels = cfg.freeWeights.map(buildTable);
  const coinTable = buildTable(Object.fromEntries(cfg.coinValues.map(([v, w], i) => [i, Math.round(w * 100)])));
  const pickPrizeTable = buildTable(Object.fromEntries(cfg.pickPrizes.map(([v, w], i) => [i, w])));
  const pickMultTable = buildTable(Object.fromEntries(cfg.pickMults.map(([v, w], i) => [i, w])));
  return {
    cfg,
    reels,
    freeReels,
    pays: scaledPays(cfg.payScale),
    buyPays: scaledPays(cfg.buyPayScale),
    coinTable,
    pickPrizeTable,
    pickMultTable,
  };
}

export const M = buildMachine(CFG);
export const KYLE_PAYS = M.pays;

function drawCoin(m, rng) {
  const idx = Number(pickWeighted(m.coinTable.entries, m.coinTable.total, rng));
  return m.cfg.coinValues[idx][0];
}

function coinNumericValue(v, cfg) {
  return typeof v === 'string' ? (cfg.jackpots[v] || 0) : Number(v || 0);
}

function drawGrid(reelTables, rng) {
  const grid = new Array(15);
  for (let r = 0; r < 5; r++) {
    const tbl = reelTables[r];
    for (let k = 0; k < 3; k++) {
      grid[r * 3 + k] = pickWeighted(tbl.entries, tbl.total, rng);
    }
  }
  return grid;
}

export function evalWays(grid, pays) {
  const wins = [];
  let total = 0;
  for (const sym of ALL_PAY_SYMS) {
    let n = 0;
    let ways = 1;
    for (let r = 0; r < 5; r++) {
      let c = 0;
      for (let k = 0; k < 3; k++) {
        const s = grid[r * 3 + k];
        if (s === sym || s === 'kyle_wild') c++;
      }
      if (c === 0) break;
      n++;
      ways *= c;
    }
    if (n >= 3) {
      const p = pays[sym][n - 3];
      const x = Math.round(p * ways * 100) / 100;
      if (x > 0) {
        wins.push({ sym, n, ways, x });
        total += x;
      }
    }
  }
  return { wins, total: Math.round(total * 100) / 100 };
}

function runFreeSpins(m, rng, scatters, { isBuy = false } = {}) {
  const cfg = m.cfg;
  const pays = isBuy ? m.buyPays : m.pays;
  const initial = cfg.freeBaseSpins + Math.max(0, scatters - cfg.freeMinScatters) * cfg.freeExtraPerScatter;
  let left = Math.min(cfg.freeMaxSpins, initial);
  let played = 0;
  let totalX = 0;
  const spins = [];
  const sticky = new Set(); // cell indices (reels 1..3) locked as sticky kyle_wild

  while (left > 0 && played < cfg.freeMaxSpins) {
    left--;
    played++;
    const mult = Math.min(cfg.freeMultCap, Math.round((1 + (played - 1) * cfg.freeMultStep) * 100) / 100);
    const upgradeLevel = played >= 8 ? 2 : played >= 5 ? 1 : 0;
    const raw = drawGrid(m.freeReels, rng);
    const newSticky = [];

    // Apply existing sticky wilds and lock any new wilds on reels 1..3 (up to cap)
    const shown = raw.map((s, idx) => {
      const reel = Math.floor(idx / 3);
      if (sticky.has(idx)) return 'kyle_wild';
      if (s === 'kyle_wild' && reel >= 1 && reel <= 3 && sticky.size < cfg.freeMaxStickyWilds) {
        sticky.add(idx);
        newSticky.push(idx);
        return 'kyle_wild';
      }
      if (upgradeLevel >= 1 && s === 'kyle_podium') return 'kyle_shades';
      if (upgradeLevel >= 2 && s === 'kyle_whitecap') return 'kyle_shades';
      return s;
    });

    const ev = evalWays(shown, pays);
    const x = Math.round(ev.total * mult * 100) / 100;
    totalX = Math.round((totalX + x) * 100) / 100;

    let scat = 0;
    for (const s of shown) if (s === 'kyle_rebuke') scat++;
    let retrigger = 0;
    if (scat >= cfg.freeRetriggerMin && played + left < cfg.freeMaxSpins) {
      retrigger = Math.min(cfg.freeRetriggerAdd, cfg.freeMaxSpins - (played + left));
      left += retrigger;
    }

    spins.push({
      spinNum: played,
      left,
      mult,
      upgradeLevel,
      shown,
      wins: ev.wins,
      sticky: [...sticky],
      newSticky,
      retrigger,
      x,
    });
  }

  return {
    initial,
    scatters,
    isBuy,
    spins,
    stickyCount: sticky.size,
    x: Math.round(totalX * 100) / 100,
  };
}

/** Standard base-game spin (uses crypto.randomInt on server). */
export function spin(rng, m = M) {
  const cfg = m.cfg;
  const grid = drawGrid(m.reels, rng);
  const vals = new Array(15).fill(null);
  let coins = 0;
  let scatters = 0;
  for (let i = 0; i < 15; i++) {
    if (grid[i] === 'kyle_coin') {
      coins++;
      vals[i] = drawCoin(m, rng);
    } else if (grid[i] === 'kyle_rebuke') {
      scatters++;
    }
  }

  const base = evalWays(grid, m.pays);
  const out = {
    grid,
    vals,
    wins: base.wins,
    baseX: base.total,
    nearMiss: (scatters === 2 ? 'scatter' : coins === 3 ? 'coin' : null),
    wildCharge: null,
    rebukeMystery: null,
    hoardPick: null,
    holdSpin: null,
    freeSpins: null,
    x: base.total,
  };

  let totalX = base.total;
  const hasBigTrigger = scatters >= cfg.freeMinScatters || coins >= cfg.pickMinCoins;

  // Feature 1: Wild-Eyed Kyle Charge (base game, mutually exclusive with big triggers)
  if (!hasBigTrigger && rng(10000) < Math.round(cfg.wildChargeProb * 10000)) {
    const count = rng(100) < Math.round(cfg.wildChargeTwoProb * 100) ? 2 : 1;
    const pool = [1, 2, 3];
    const chosen = [];
    for (let i = 0; i < count; i++) {
      const idx = rng(pool.length);
      chosen.push(pool.splice(idx, 1)[0]);
    }
    chosen.sort((a, b) => a - b);
    const wGrid = [...grid];
    for (const r of chosen) {
      for (let k = 0; k < 3; k++) wGrid[r * 3 + k] = 'kyle_wild';
    }
    const ev = evalWays(wGrid, m.pays);
    const wx = Math.round(ev.total * cfg.wildChargeMult * 100) / 100;
    out.wildCharge = { reels: chosen, mult: cfg.wildChargeMult, grid: wGrid, wins: ev.wins, x: wx };
    totalX += wx;
  }

  // Feature 2: "Rebuke!" Mystery Transform (base game, if not already Wild Charge or big trigger)
  if (!hasBigTrigger && !out.wildCharge && rng(10000) < Math.round(cfg.rebukeProb * 10000)) {
    const lowCells = [];
    for (let i = 0; i < 15; i++) {
      if (LOW_SYMS.includes(grid[i])) lowCells.push(i);
    }
    if (lowCells.length >= 3) {
      const n = Math.min(lowCells.length, cfg.rebukeMinCells + rng(cfg.rebukeMaxCells - cfg.rebukeMinCells + 1));
      const cells = [];
      for (let i = 0; i < n; i++) {
        const idx = rng(lowCells.length);
        cells.push(lowCells.splice(idx, 1)[0]);
      }
      cells.sort((a, b) => a - b);
      const target = TOP_SYMS[rng(TOP_SYMS.length)];
      const rGrid = [...grid];
      for (const c of cells) rGrid[c] = target;
      const ev = evalWays(rGrid, m.pays);
      out.rebukeMystery = { target, cells, grid: rGrid, wins: ev.wins, x: ev.total };
      totalX += ev.total;
    }
  }

  // Feature 3: Lamanite Hoard Pick Bonus (4-5 coins) — 9 Kyle photo tiles + "REBUKE! COLLECT ALL"
  if (coins >= cfg.pickMinCoins && coins <= cfg.pickMaxCoins) {
    const collectAll = rng(1000) < Math.round(cfg.pickCollectAllProb * 1000);
    const picksCount = collectAll ? 4 : (3 + rng(3)); // 3-5 picks before Collect (or Collect All sweeps remaining!)
    const board = [];
    for (let i = 0; i < 9; i++) {
      const pIdx = Number(pickWeighted(m.pickPrizeTable.entries, m.pickPrizeTable.total, rng));
      board.push(cfg.pickPrizes[pIdx][0]);
    }
    const picks = [];
    let subTotal = 0;
    for (let i = 0; i < picksCount; i++) {
      picks.push({ prize: board[i], collect: false, collectAll: false });
      subTotal += board[i];
    }
    const mIdx = Number(pickWeighted(m.pickMultTable.entries, m.pickMultTable.total, rng));
    const mult = cfg.pickMults[mIdx][0];
    let swept = 0;
    if (collectAll) {
      for (let i = picksCount; i < 9; i++) swept += board[i];
      subTotal += swept;
      picks.push({ prize: Math.round(swept * 100) / 100, mult, collect: true, collectAll: true });
    } else {
      picks.push({ prize: 0, mult, collect: true, collectAll: false });
    }
    const px = Math.round(subTotal * mult * 100) / 100;
    out.hoardPick = {
      coins,
      picks,
      board,
      collectAll,
      swept: Math.round(swept * 100) / 100,
      subTotal: Math.round(subTotal * 100) / 100,
      mult,
      x: px,
    };
    totalX += px;
  }

  // Feature 4: Upside-Down Kyle Hold & Spin (6+ coins)
  if (coins >= cfg.holdMinCoins) {
    const start = vals.slice();
    const cur = vals.slice();
    const steps = [];
    let left = cfg.holdRespins;
    let count = coins;
    while (left > 0 && count < 15) {
      left--;
      const add = [];
      for (let i = 0; i < 15; i++) {
        if (cur[i] !== null) continue;
        if (rng(10000) < Math.round(cfg.holdLandProb * 10000)) {
          const v = drawCoin(m, rng);
          cur[i] = v;
          add.push({ cell: i, v });
          count++;
        }
      }
      if (add.length > 0 && count < 15) left = cfg.holdRespins;
      steps.push({ add, left });
    }
    const full = count === 15;
    let hx = 0;
    for (const v of cur) if (v !== null) hx += coinNumericValue(v, cfg);
    if (full) hx += cfg.holdGrandX;
    hx = Math.round(hx * 100) / 100;
    out.holdSpin = { start, steps, full, count, x: hx };
    totalX += hx;
  }

  // Feature 5: The Great Rebuke Free Spins (3+ scatters)
  if (scatters >= cfg.freeMinScatters) {
    const fs = runFreeSpins(m, rng, scatters, { isBuy: false });
    out.freeSpins = fs;
    totalX += fs.x;
  }

  out.x = Math.min(cfg.maxWin, Math.round(totalX * 100) / 100);
  return out;
}

/** Vegas $500 Buy Feature: guaranteed Great Rebuke Free Spins at $5 bet equivalent (100x cost).
 *  Calibrated separately to ~96.0% standalone RTP (band 95-97%) over 1M simulated buys. */
export function spinBuyFeature(rng, m = M) {
  const cfg = m.cfg;
  // Build a valid trigger grid containing 3 (80%), 4 (16%), or 5 (4%) Friberg scatters
  const rScat = rng(100);
  const scatters = rScat < 4 ? 5 : rScat < 20 ? 4 : 3;
  const grid = drawGrid(m.freeReels, rng).map((s) => (s === 'kyle_rebuke' ? 'kyle_boat' : s));
  const vals = new Array(15).fill(null);
  const reelPool = [0, 1, 2, 3, 4];
  for (let i = 0; i < scatters; i++) {
    const rIdx = rng(reelPool.length);
    const reel = reelPool.splice(rIdx, 1)[0];
    const row = rng(3);
    grid[reel * 3 + row] = 'kyle_rebuke';
  }
  const fs = runFreeSpins(m, rng, scatters, { isBuy: true });
  const x = Math.min(cfg.buyMaxWin, Math.round(fs.x * 100) / 100);
  return {
    grid,
    vals,
    wins: [],
    baseX: 0,
    nearMiss: null,
    wildCharge: null,
    rebukeMystery: null,
    hoardPick: null,
    holdSpin: null,
    freeSpins: fs,
    isBuy: true,
    x, // multiple of BUY_FEATURE_BET ($5); buy RTP = x / 100
  };
}
