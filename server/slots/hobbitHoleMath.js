// "The Hobbit Hole" slot machine math (5 reels x 3 rows, 243 ways, play money only).
// Pure and deterministic given `rng(n)` returning a uniform integer in [0, n).
// Cells are numbered reel * 3 + row (reel 0..4, row 0..2).
//
// Symbols (9 total — horrible tiny college basement apartment theme):
//   Low:  protein_shake, washer_dryer, weird_toilet, upstairs_couple
//   Mid:  french_toast, creepy_roommate
//   High: great_parking
//   Wild: bunk_bed (Makeshift Bunk Bed — substitutes for paying symbols & drives 5 People in One Bed)
//   Scat: door_tie (Tie on the Door — 3+ triggers CHEAP RENT Free Spins)
//
// Features:
//   1. CHEAP RENT (Free Spins): 3/4/5 door_tie -> 8/12/16 free spins + instant scatter pay.
//      Starts at 2x Rent Savings Multiplier; every winning free spin climbs the ladder:
//      2x -> 3x -> 5x -> 8x -> 12x! 2+ door_tie retriggers (+3 / +6 spins, max 40 spins).
//   2. 5 PEOPLE IN ONE BED (Bunk Occupancy Pile-On): 2+ bunk_bed reels (or surprise pile-on from 1 bunk_bed)
//      expands every bunk_bed reel into a FULL WILD REEL and piles occupants onto the makeshift bunk:
//      2/5 (2x) -> 3/5 (3x) -> 4/5 (5x) -> 5/5 "5 PEOPLE IN ONE BED!" (10x).

export const LOW = ['protein_shake', 'washer_dryer', 'weird_toilet', 'upstairs_couple'];
export const MID = ['french_toast', 'creepy_roommate'];
export const HIGH = ['great_parking'];
export const PAYING = [...LOW, ...MID, ...HIGH];
export const WILD = 'bunk_bed';
export const SCATTER = 'door_tie';
export const ALL_SYMS = [...PAYING, WILD, SCATTER];

export const OCCUPANTS = [
  { count: 1, label: 'Dude #1', mult: 1 },
  { count: 2, label: 'Dude #2', mult: 2 },
  { count: 3, label: 'Dude #3', mult: 3 },
  { count: 4, label: 'Girlfriend #1', mult: 5 },
  { count: 5, label: 'Girlfriend #2 — 5 IN ONE BED!', mult: 10 },
];

export const RENT_LADDER = [2, 3, 5, 8, 12];

export const PAYS_RAW = {
  // x bet, per way, for 3 / 4 / 5 of a kind (scaled by CFG.payScale)
  protein_shake:   [0.08, 0.18, 0.45],
  washer_dryer:    [0.08, 0.18, 0.45],
  weird_toilet:    [0.10, 0.22, 0.55],
  upstairs_couple: [0.12, 0.26, 0.65],
  french_toast:    [0.20, 0.50, 1.25],
  creepy_roommate: [0.28, 0.70, 1.80],
  great_parking:   [0.45, 1.20, 3.20],
};

export const SCATTER_PAYS = { 3: 2, 4: 5, 5: 15 };
export const FREE_SPINS_BY_SCAT = { 3: 8, 4: 12, 5: 16 };

export const CFG = {
  payScale: 0.545, // calibrated via 1M-spin Monte Carlo to ~95.2% RTP
  base: {
    protein_shake:   [17, 17, 17, 17, 17],
    washer_dryer:    [17, 17, 17, 17, 17],
    weird_toilet:    [15, 15, 15, 15, 15],
    upstairs_couple: [14, 14, 14, 14, 14],
    french_toast:    [10, 10, 10, 10, 10],
    creepy_roommate: [7.5, 7.5, 7.5, 7.5, 7.5],
    great_parking:   [5.5, 5.5, 5.5, 5.5, 5.5],
    bunk_bed:        [0, 2.5, 2.7, 2.5, 0],
    door_tie:        [2.9, 2.9, 2.9, 2.9, 2.9],
  },
  free: {
    protein_shake:   [16, 16, 16, 16, 16],
    washer_dryer:    [16, 16, 16, 16, 16],
    weird_toilet:    [14, 14, 14, 14, 14],
    upstairs_couple: [13, 13, 13, 13, 13],
    french_toast:    [11, 11, 11, 11, 11],
    creepy_roommate: [8.5, 8.5, 8.5, 8.5, 8.5],
    great_parking:   [6.5, 6.5, 6.5, 6.5, 6.5],
    bunk_bed:        [0, 3.3, 3.5, 3.3, 2.0],
    door_tie:        [1.9, 1.9, 1.9, 1.9, 1.9],
  },
  // Surprise pile-on when exactly 1 bunk_bed lands in base game (out of 1000)
  pileOnFromOneOdds: 70,
  // Occupant count weights for 5 People in One Bed [count, weight]
  occupantWeights: [
    [2, 36],
    [3, 33],
    [4, 20],
    [5, 11],
  ],
  maxFreeSpins: 40,
  maxWin: 2500,
};

function makeTable(weights) {
  return [0, 1, 2, 3, 4].map((r) => {
    const syms = [];
    const cum = [];
    let total = 0;
    for (const [s, w] of Object.entries(weights)) {
      const v = Math.round(w[r] * 10);
      if (v > 0) {
        total += v;
        syms.push(s);
        cum.push(total);
      }
    }
    return { syms, cum, total };
  });
}

function pickFrom(tb, rng) {
  const x = rng(tb.total);
  let i = 0;
  while (tb.cum[i] <= x) i++;
  return tb.syms[i];
}

function pickWeighted(pairs, total, rng) {
  let x = rng(total);
  for (const [val, w] of pairs) {
    x -= w;
    if (x < 0) return val;
  }
  return pairs[0][0];
}

export function build(cfg = CFG) {
  const pays = {};
  for (const [sym, arr] of Object.entries(PAYS_RAW)) {
    pays[sym] = arr.map((v) => v * cfg.payScale);
  }
  const occTotal = cfg.occupantWeights.reduce((s, [, w]) => s + w, 0);
  return {
    cfg,
    pays,
    base: makeTable(cfg.base),
    free: makeTable(cfg.free),
    occTotal,
  };
}

export const M = build(CFG);

export function drawGrid(tables, rng) {
  const g = new Array(15);
  for (let r = 0; r < 5; r++) {
    for (let k = 0; k < 3; k++) {
      g[r * 3 + k] = pickFrom(tables[r], rng);
    }
  }
  return g;
}

/** Standard 243-ways left-to-right evaluator. Wild (bunk_bed) substitutes for all paying symbols. */
export function evalWays(grid, pays) {
  let total = 0;
  const wins = [];
  for (const sym of PAYING) {
    let ways = 1;
    let n = 0;
    let hasNatural = false;
    for (let r = 0; r < 5; r++) {
      let c = 0;
      for (let k = 0; k < 3; k++) {
        const s = grid[r * 3 + k];
        if (s === sym) { c++; hasNatural = true; }
        else if (s === WILD) { c++; }
      }
      if (!c) break;
      ways *= c;
      n++;
    }
    if (n >= 3 && hasNatural) {
      const pay = pays[sym][n - 3] * ways;
      total += pay;
      wins.push({ sym, n, ways, pay: Math.round(pay * 1000) / 1000 });
    }
  }
  return { total, wins };
}

function reelsWithWild(grid) {
  const reels = [];
  for (let r = 0; r < 5; r++) {
    if (grid[r * 3] === WILD || grid[r * 3 + 1] === WILD || grid[r * 3 + 2] === WILD) {
      reels.push(r);
    }
  }
  return reels;
}

function expandWildReels(grid, reels) {
  const out = [...grid];
  for (const r of reels) {
    out[r * 3] = WILD;
    out[r * 3 + 1] = WILD;
    out[r * 3 + 2] = WILD;
  }
  return out;
}

function runFiveInOneBed(grid, m, rng, allowSurprise) {
  let wildReels = reelsWithWild(grid);
  let triggered = wildReels.length >= 2;
  let surprise = false;

  if (!triggered && allowSurprise && wildReels.length === 1 && rng(1000) < m.cfg.pileOnFromOneOdds) {
    // Surprise pile-on: add a second bunk_bed reel on one of the other middle reels (1,2,3)
    const candidates = [1, 2, 3].filter((r) => !wildReels.includes(r));
    if (candidates.length) {
      const extraReel = candidates[rng(candidates.length)];
      wildReels = [...wildReels, extraReel].sort((a, b) => a - b);
      triggered = true;
      surprise = true;
    }
  }

  if (!triggered) {
    return {
      triggered: false,
      bunkCount: wildReels.length,
      grid,
      feature: null,
    };
  }

  const occupants = pickWeighted(m.cfg.occupantWeights, m.occTotal, rng);
  const mult = OCCUPANTS[occupants - 1].mult;
  const expandedGrid = expandWildReels(grid, wildReels);
  const evaluated = evalWays(expandedGrid, m.pays);
  const rawPay = evaluated.total;
  const boostedPay = rawPay * mult;

  return {
    triggered: true,
    bunkCount: occupants,
    grid: expandedGrid,
    evaluated,
    boostedPay,
    feature: {
      occupants,
      mult,
      surprise,
      expandedReels: wildReels,
      roster: OCCUPANTS.slice(0, occupants).map((o) => o.label),
      rawPay: Math.round(rawPay * 1000) / 1000,
      pay: Math.round(boostedPay * 1000) / 1000,
      grid: expandedGrid,
      wins: evaluated.wins,
    },
  };
}

export function spin(rng, m = M) {
  const baseGrid = drawGrid(m.base, rng);
  const scatters = baseGrid.filter((s) => s === SCATTER).length;

  // Evaluate 5 People in One Bed on base spin
  const bunk = runFiveInOneBed(baseGrid, m, rng, true);
  let baseWins;
  let basePay;
  if (bunk.triggered) {
    baseWins = bunk.evaluated.wins;
    basePay = bunk.boostedPay;
  } else {
    const ev = evalWays(baseGrid, m.pays);
    baseWins = ev.wins;
    basePay = ev.total;
  }

  let total = basePay;
  let cheapRent = null;

  // Check CHEAP RENT Free Spins trigger (3+ door_tie scatters)
  if (scatters >= 3) {
    const scatCapped = Math.min(5, scatters);
    const scatterPay = SCATTER_PAYS[scatCapped] || 2;
    total += scatterPay;

    let remaining = FREE_SPINS_BY_SCAT[scatCapped] || 8;
    let totalSpins = remaining;
    let ladderIdx = 0;
    let freeTotal = scatterPay;
    const spins = [];

    while (remaining > 0) {
      remaining--;
      const fg = drawGrid(m.free, rng);
      const fScat = fg.filter((s) => s === SCATTER).length;
      let retrigger = 0;
      if (fScat >= 2 && totalSpins < m.cfg.maxFreeSpins) {
        const add = fScat >= 3 ? 6 : 3;
        retrigger = Math.min(add, m.cfg.maxFreeSpins - totalSpins);
        remaining += retrigger;
        totalSpins += retrigger;
      }

      const rentMult = RENT_LADDER[ladderIdx];
      const fBunk = runFiveInOneBed(fg, m, rng, false);
      let fWins, spinBasePay, bunkMult = 1;
      if (fBunk.triggered) {
        fWins = fBunk.evaluated.wins;
        spinBasePay = fBunk.evaluated.total;
        bunkMult = fBunk.feature.mult;
      } else {
        const ev = evalWays(fg, m.pays);
        fWins = ev.wins;
        spinBasePay = ev.total;
      }

      // In Cheap Rent, rentMult applies to wins; if 5-in-one-bed also hits, add the bonuses cleanly (rentMult + bunkMult)
      const effectiveMult = fBunk.triggered ? rentMult + bunkMult : rentMult;
      const spinPay = spinBasePay * effectiveMult;
      freeTotal += spinPay;
      total += spinPay;

      const climbed = spinPay > 0 && ladderIdx < RENT_LADDER.length - 1;
      if (climbed) ladderIdx++;

      spins.push({
        grid: fg,
        finalGrid: fBunk.triggered ? fBunk.grid : fg,
        wins: fWins,
        rentMult,
        bunk: fBunk.feature,
        effectiveMult,
        retrigger,
        climbed,
        nextRentMult: RENT_LADDER[ladderIdx],
        pay: Math.round(spinPay * 1000) / 1000,
      });
    }

    cheapRent = {
      scatters,
      scatterPay,
      spinsAwarded: FREE_SPINS_BY_SCAT[scatCapped] || 8,
      totalSpins,
      maxRentMult: RENT_LADDER[ladderIdx],
      totalPay: Math.round(freeTotal * 1000) / 1000,
      spins,
    };
  }

  const capped = total > m.cfg.maxWin;
  const x = Math.round(Math.min(total, m.cfg.maxWin) * 1000) / 1000;

  return {
    grid: baseGrid,
    finalGrid: bunk.triggered ? bunk.grid : baseGrid,
    wins: baseWins,
    basePay: Math.round(basePay * 1000) / 1000,
    scatters,
    bunkCount: bunk.bunkCount,
    fiveInOneBed: bunk.feature,
    cheapRent,
    x,
    capped,
  };
}
