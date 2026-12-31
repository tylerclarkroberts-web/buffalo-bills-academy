// Bespoke feature-heavy math for "Kyle the Lamanite" (5 reels x 3 rows, 243 ways, play money only).
// Pure and deterministic given `rng(n)` in [0, n), so server (crypto.randomInt) and simulator run identical code.
// Target RTP: ~93.3% engine + 3.22% progressive = ~96.5% total (band 94%–98.5%), lively ~31% hit rate,
// and 5 distinct themed features carrying >50% of total RTP:
//   1. Wild-Eyed Kyle Charge (wildCharge): 1–2 middle reels burst into full stacked Expanding Wilds with 2x multiplier.
//   2. "Rebuke!" Mystery Transform (rebukeMystery): Friberg hero points & transforms 3–6 low-pay symbols into matching Top-Pay Kyles.
//   3. Lamanite Hoard Pick Bonus (hoardPick): 4–5 Upside-Down Kyle coins -> pick Bracers, Cimeters & Slings for cash + multipliers.
//   4. Upside-Down Kyle Hold & Spin (holdSpin): 6+ coins stick for 3 resetting respins; Mini/Minor/Major coins + 1000x Grand full board.
//   5. The Great Rebuke Free Spins (freeSpins): 3+ Friberg scatters -> 8+ free spins with climbing multiplier (+1x/spin) + retriggers!

export const KYLE_LOW = ['bow', 'sling', 'bracer', 'cimeter'];
export const KYLE_MID = ['kyle_prom', 'kyle_bolo', 'kyle_boat'];
export const KYLE_HIGH = ['kyle_whitecap', 'kyle_buzz', 'kyle_shades'];
export const KYLE_PAYING = [...KYLE_LOW, ...KYLE_MID, ...KYLE_HIGH];
export const KYLE_WILD = 'kyle_wild';
export const KYLE_SCATTER = 'kyle_rebuke';
export const KYLE_COIN = 'kyle_coin';

// Raw 243-ways pays (x bet per way for 3 / 4 / 5 of a kind), scaled by CFG.payScale
export const PAYS_RAW = {
  bow:           [0.10, 0.22, 0.55],
  sling:         [0.10, 0.22, 0.55],
  bracer:        [0.12, 0.28, 0.70],
  cimeter:       [0.15, 0.35, 0.85],
  kyle_prom:     [0.22, 0.55, 1.15],
  kyle_bolo:     [0.28, 0.70, 1.45],
  kyle_boat:     [0.35, 0.85, 1.80],
  kyle_whitecap: [0.45, 1.15, 2.80],
  kyle_buzz:     [0.60, 1.65, 4.40],
  kyle_shades:   [0.85, 2.25, 6.50],
};

export const CFG = {
  payScale: 1.70,
  // Per-cell weights per reel (x10 integer tables)
  base: {
    bow:           [16, 16, 16, 16, 16],
    sling:         [16, 16, 16, 16, 16],
    bracer:        [14, 14, 14, 14, 14],
    cimeter:       [13, 13, 13, 13, 13],
    kyle_prom:     [8,  8,  8,  8,  8],
    kyle_bolo:     [7,  7,  7,  7,  7],
    kyle_boat:     [6,  6,  6,  6,  6],
    kyle_whitecap: [4,  4,  4,  4,  4],
    kyle_buzz:     [3.5, 3.5, 3.5, 3.5, 3.5],
    kyle_shades:   [3,  3,  3,  3,  3],
    kyle_wild:     [0,  3.2, 3.2, 3.2, 0],
    kyle_rebuke:   [3.0, 3.0, 3.0, 3.0, 3.0],
    kyle_coin:     [12.8, 12.8, 12.8, 12.8, 12.8],
  },
  // Feature 1: Wild-Eyed Kyle Charge (base game, ~1 in 58 spins)
  wildChargeOdds: 54,
  wildChargeTwoReelsPct: 26, // 26% chance of 2 stacked wild reels, 74% chance of 1
  wildChargeMult: 1.5,

  // Feature 2: "Rebuke!" Mystery Transform (base game, ~1 in 65 spins)
  rebukeMysteryOdds: 60,
  rebukeTransformCount: [4, 6], // transforms 4..6 low symbols into a matching top-pay Kyle

  // Feature 3: Lamanite Hoard Pick Bonus (5 kyle_coin medallions -> ~1 in 58 spins)
  pickMinCoins: 5,
  pickMaxCoins: 5,
  pickPrizes: [
    [0.5, 260], [1, 260], [1.5, 200], [2, 140], [3, 85], [5, 40], [8, 15],
  ],
  pickMultWeights: [
    [1, 640], [1.5, 240], [2, 120],
  ],
  pickRelics: ['bracer', 'cimeter', 'sling'],

  // Feature 4: Upside-Down Kyle Hold & Spin (6+ kyle_coin medallions -> ~1 in 175 spins)
  holdMinCoins: 6,
  respins: 3,
  respinHit: 52, // out of 1000 per empty cell per respin
  coinVals: [
    [1, 320], [1.5, 240], [2, 190], [3, 110], [5, 75], [8, 35], [12, 18],
    ['MINI', 8], ['MINOR', 3], ['MAJOR', 0.6],
  ],
  jackpots: { MINI: 20, MINOR: 50, MAJOR: 200, GRAND: 1000 },

  // Feature 5: The Great Rebuke Free Spins (3+ kyle_rebuke scatters -> ~1 in 125 spins)
  freeMinScatters: 3,
  freeBaseSpins: 7,
  freeExtraPerScatter: 2,
  freeRetriggerScatters: 2,
  freeRetriggerSpins: 2,
  freeMaxSpins: 18,
  freeMultStep: 0.5, // climbs +0.5x each spin: 1x, 1.5x, 2x, 2.5x ... up to 5x
  freeMultCap: 5,

  maxWin: 2500,
};

function makeTable(weights) {
  return [0, 1, 2, 3, 4].map((r) => {
    const syms = [];
    const cum = [];
    let t = 0;
    for (const [s, w] of Object.entries(weights)) {
      const v = Math.round(w[r] * 10);
      if (v > 0) {
        t += v;
        syms.push(s);
        cum.push(t);
      }
    }
    return { syms, cum, total: t };
  });
}

function pickFrom(tb, rng) {
  const x = rng(tb.total);
  let i = 0;
  while (tb.cum[i] <= x) i++;
  return tb.syms[i];
}

function pickWeighted(vals, total, rng) {
  let x = rng(total);
  for (const [v, w] of vals) {
    x -= w;
    if (x < 0) return v;
  }
  return vals[0][0];
}

export function build(cfg = CFG) {
  const freeW = {};
  for (const [s, w] of Object.entries(cfg.base)) freeW[s] = [...w];
  // During free spins: no hold&spin coins; slightly fewer scatters (for balanced retriggers)
  freeW.kyle_coin = [0, 0, 0, 0, 0];
  freeW.kyle_rebuke = [1.2, 1.2, 1.2, 1.2, 1.2];
  freeW.kyle_wild = [0, 2.2, 2.2, 2.2, 0];

  const coinVals = cfg.coinVals.map(([v, w]) => [v, Math.round(w * 10)]);
  const pickPrizes = cfg.pickPrizes.map(([v, w]) => [v, Math.round(w * 10)]);
  const pickMults = cfg.pickMultWeights.map(([v, w]) => [v, Math.round(w * 10)]);
  const pays = Object.fromEntries(
    Object.entries(PAYS_RAW).map(([k, v]) => [k, v.map((x) => Math.round(x * cfg.payScale * 1000) / 1000)]),
  );
  return {
    cfg,
    base: makeTable(cfg.base),
    free: makeTable(freeW),
    coinVals,
    coinTotal: coinVals.reduce((a, [, w]) => a + w, 0),
    pickPrizes,
    pickPrizeTotal: pickPrizes.reduce((a, [, w]) => a + w, 0),
    pickMults,
    pickMultTotal: pickMults.reduce((a, [, w]) => a + w, 0),
    pays,
  };
}

export const M = build();
export const KYLE_PAYS = M.pays;

const coinValX = (v, cfg) => (typeof v === 'number' ? v : cfg.jackpots[v]);

/** 243-ways evaluation. Wilds substitute for every paying symbol; an all-wild way pays as Red-Shades Kyle. */
export function evaluate(grid, m = M) {
  const wins = [];
  let total = 0;
  const wc = [0, 0, 0, 0, 0];
  for (let r = 0; r < 5; r++) {
    for (let k = 0; k < 3; k++) {
      if (grid[r * 3 + k] === KYLE_WILD) wc[r]++;
    }
  }
  for (const s of KYLE_PAYING) {
    let ways = 1;
    let wild = 1;
    let n = 0;
    for (let r = 0; r < 5; r++) {
      let c = 0;
      for (let k = 0; k < 3; k++) if (grid[r * 3 + k] === s) c++;
      if (c + wc[r] === 0) break;
      ways *= c + wc[r];
      wild *= wc[r];
      n++;
    }
    const real = ways - wild;
    if (n >= 3 && real > 0) {
      const pay = m.pays[s][n - 3] * real;
      wins.push({ sym: s, n, ways: real, pay });
      total += pay;
    }
  }
  let n = 0;
  let ways = 1;
  for (let r = 0; r < 5 && wc[r]; r++) {
    ways *= wc[r];
    n++;
  }
  if (n >= 3) {
    const pay = m.pays.kyle_shades[n - 3] * ways;
    const w = wins.find((x) => x.sym === 'kyle_shades');
    if (w) {
      w.ways += ways;
      w.pay += pay;
    } else {
      wins.push({ sym: 'kyle_shades', n, ways, pay });
    }
    total += pay;
  }
  return { wins, total };
}

function drawGrid(tb, rng, m) {
  const grid = new Array(15);
  const vals = new Array(15).fill(null);
  for (let r = 0; r < 5; r++) {
    for (let k = 0; k < 3; k++) {
      const s = pickFrom(tb[r], rng);
      grid[r * 3 + k] = s;
      if (s === KYLE_COIN) vals[r * 3 + k] = pickWeighted(m.coinVals, m.coinTotal, rng);
    }
  }
  return { grid, vals };
}

/** One paid spin. Pure & deterministic given rng; returns everything needed for atomic settlement & client replay. */
export function spin(rng, m = M) {
  const { cfg } = m;
  const { grid, vals } = drawGrid(m.base, rng, m);
  const base = evaluate(grid, m);

  const out = {
    grid,
    vals,
    wins: base.wins,
    baseX: base.total,
    wildCharge: null,
    rebukeMystery: null,
    hoardPick: null,
    holdSpin: null,
    freeSpins: null,
  };
  let x = base.total;

  const coins = grid.filter((s) => s === KYLE_COIN).length;
  const scatters = grid.filter((s) => s === KYLE_SCATTER).length;
  const hasBonus = coins >= cfg.pickMinCoins || scatters >= cfg.freeMinScatters;

  // Feature 1: Wild-Eyed Kyle Charge (expanding stacked wild reels with 2x multiplier)
  if (!hasBonus && rng(cfg.wildChargeOdds) === 0) {
    const numReels = rng(100) < cfg.wildChargeTwoReelsPct ? 2 : 1;
    const pool = [1, 2, 3];
    const reels = [];
    for (let i = 0; i < numReels; i++) {
      reels.push(pool.splice(rng(pool.length), 1)[0]);
    }
    reels.sort((a, b) => a - b);
    const charged = [...grid];
    for (const r of reels) {
      for (let k = 0; k < 3; k++) charged[r * 3 + k] = KYLE_WILD;
    }
    const ev = evaluate(charged, m);
    const cx = ev.total * cfg.wildChargeMult;
    out.wildCharge = {
      reels,
      mult: cfg.wildChargeMult,
      grid: charged,
      wins: ev.wins.map((w) => ({ ...w, pay: w.pay * cfg.wildChargeMult })),
      x: cx,
    };
    x = cx;
    out.baseX = 0;
    out.wins = [];
  }
  // Feature 2: "Rebuke!" Mystery Transform (Friberg hero points and turns low symbols into a matching top Kyle)
  else if (!hasBonus && rng(cfg.rebukeMysteryOdds) === 0) {
    const lowCells = [];
    for (let i = 0; i < 15; i++) if (KYLE_LOW.includes(grid[i])) lowCells.push(i);
    if (lowCells.length >= 3) {
      const targetSym = KYLE_HIGH[rng(KYLE_HIGH.length)];
      const want = cfg.rebukeTransformCount[0] + rng(cfg.rebukeTransformCount[1] - cfg.rebukeTransformCount[0] + 1);
      const cells = [];
      for (let j = 0; j < want && lowCells.length; j++) {
        cells.push(lowCells.splice(rng(lowCells.length), 1)[0]);
      }
      cells.sort((a, b) => a - b);
      const transformed = [...grid];
      for (const idx of cells) transformed[idx] = targetSym;
      const ev = evaluate(transformed, m);
      out.rebukeMystery = {
        targetSym,
        cells,
        grid: transformed,
        wins: ev.wins,
        x: ev.total,
      };
      x = ev.total;
      out.baseX = 0;
      out.wins = [];
    }
  }

  // Feature 3: Lamanite Hoard Pick Bonus (4–5 Upside-Down Kyle coins; all picks pre-decided server-side)
  if (coins >= cfg.pickMinCoins && coins <= cfg.pickMaxCoins && scatters < cfg.freeMinScatters) {
    const picksCount = 3 + rng(3); // 3..5 winning picks before revealing Collect
    const picks = [];
    let subTotal = 0;
    for (let i = 0; i < picksCount; i++) {
      const prize = pickWeighted(m.pickPrizes, m.pickPrizeTotal, rng);
      const relic = cfg.pickRelics[rng(cfg.pickRelics.length)];
      picks.push({ relic, prize, collect: false });
      subTotal += prize;
    }
    const mult = pickWeighted(m.pickMults, m.pickMultTotal, rng);
    picks.push({ relic: cfg.pickRelics[rng(cfg.pickRelics.length)], prize: 0, mult, collect: true });
    const px = Math.round(subTotal * mult * 100) / 100;
    out.hoardPick = {
      coins,
      picks, // sequential reveals: player clicks any relic card -> reveals picks[0], picks[1], ..., Collect
      subTotal: Math.round(subTotal * 100) / 100,
      mult,
      x: px,
    };
    x += px;
  }

  // Feature 4: Upside-Down Kyle Hold & Spin (6+ coins)
  if (coins >= cfg.holdMinCoins) {
    const held = vals.map((v, i) => (grid[i] === KYLE_COIN ? v : null));
    const steps = [];
    let left = cfg.respins;
    while (left > 0 && held.some((v) => v === null)) {
      const add = [];
      for (let i = 0; i < 15; i++) {
        if (held[i] === null && rng(1000) < cfg.respinHit) {
          held[i] = pickWeighted(m.coinVals, m.coinTotal, rng);
          add.push({ cell: i, v: held[i] });
        }
      }
      left = add.length ? cfg.respins : left - 1;
      steps.push({ add, left });
    }
    const full = held.every((v) => v !== null);
    let hx = held.reduce((a, v) => a + (v === null ? 0 : coinValX(v, cfg)), 0);
    if (full) hx += cfg.jackpots.GRAND;
    out.holdSpin = {
      start: held.map((v, i) => (grid[i] === KYLE_COIN ? vals[i] : null)),
      steps,
      held,
      full,
      x: hx,
    };
    x += hx;
  }

  // Feature 5: The Great Rebuke Free Spins (3+ Friberg scatters, climbing multiplier + retriggers)
  if (scatters >= cfg.freeMinScatters) {
    let left = cfg.freeBaseSpins + (scatters - cfg.freeMinScatters) * cfg.freeExtraPerScatter;
    const spins = [];
    let fx = 0;
    let spinNum = 0;
    let retriggers = 0;
    while (left > 0 && spins.length < cfg.freeMaxSpins) {
      left--;
      spinNum++;
      const mult = Math.min(cfg.freeMultCap, 1 + (spinNum - 1) * cfg.freeMultStep);
      const d = drawGrid(m.free, rng, m);
      const g = d.grid;
      // Upgrade mid-tier Kyles progressively at spin 5+ (to Captain Kyle) and spin 8+ (to Murmurin' Kyle)
      const upgradeTier = spinNum >= 8 ? 3 : spinNum >= 5 ? 2 : 1;
      const shown = upgradeTier === 1
        ? g
        : g.map((s) => (KYLE_MID.includes(s) ? (upgradeTier === 2 ? 'kyle_boat' : 'kyle_buzz') : s));
      const ev = evaluate(shown, m);
      const sx = ev.total * mult;
      fx += sx;
      const sc = g.filter((s) => s === KYLE_SCATTER).length;
      let retriggered = 0;
      if (sc >= cfg.freeRetriggerScatters && spins.length + left + cfg.freeRetriggerSpins <= cfg.freeMaxSpins) {
        retriggered = cfg.freeRetriggerSpins;
        left += retriggered;
        retriggers++;
      }
      spins.push({
        spinNum,
        mult,
        upgradeTier,
        grid: g,
        shown,
        wins: ev.wins.map((w) => ({ ...w, pay: w.pay * mult })),
        x: sx,
        retriggered,
        left,
      });
    }
    out.freeSpins = {
      scatters,
      retriggers,
      spins,
      maxMult: spins.length ? spins[spins.length - 1].mult : 1,
      x: fx,
    };
    x += fx;
  }

  out.capped = x > cfg.maxWin;
  out.x = Math.min(x, cfg.maxWin);
  return out;
}
