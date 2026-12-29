// Hold'em equity from only what one player can see: their two hole cards, the
// visible board, how many opponents are still in, and (optionally) opponent
// ranges inferred strictly from public betting actions. Opponents' real holes
// and the undealt shoe are never inputs. Ties count as an equal share of the pot.
import { RANKS, SUITS, rankOf } from './cards.js';
import { cardInt } from '../bots/eval.js';
import { CATEGORY, bestHand } from './evaluator.js';
import { buildComboWeights, inferOpponentRanges } from './equity-ranges.js';

export const DEFAULT_TRIALS = 30000;
export const PREFLOP_HU_TRIALS = 50000;
export const MAX_TRIALS = 200000;
export const EXACT_CAP = 1100000;

const FULL = [];
for (const s of SUITS) for (const r of RANKS) FULL.push(r + s);

const CARD = /^[2-9TJQKA][shdc]$/;

// ---------- Fast bitboard 7-card evaluator (~44M evals/sec, bit-exact with evaluator.js) ----------
const STRAIGHT_HI = new Int8Array(8192).fill(-1);
const TOP5 = new Int32Array(8192);
const TOP3 = new Int32Array(8192);
const TOP2 = new Int32Array(8192);
const TOP1 = new Int8Array(8192).fill(-1);

for (let m = 0; m < 8192; m++) {
  const w = (m << 1) | ((m >> 12) & 1);
  for (let h = 13; h >= 4; h--) {
    if (((w >> (h - 4)) & 31) === 31) { STRAIGHT_HI[m] = h - 1; break; }
  }
  const top = [];
  for (let r = 12; r >= 0; r--) if (m & (1 << r)) { top.push(r); if (top.length === 5) break; }
  if (top.length >= 1) TOP1[m] = top[0];
  let t5 = 0;
  for (let i = 0; i < Math.min(5, top.length); i++) t5 = (t5 << 4) | top[i];
  TOP5[m] = t5 << (4 * (5 - Math.min(5, top.length)));
  let t3 = 0;
  for (let i = 0; i < Math.min(3, top.length); i++) t3 = (t3 << 4) | top[i];
  TOP3[m] = t3 << (4 * (4 - Math.min(3, top.length)));
  let t2 = 0;
  for (let i = 0; i < Math.min(2, top.length); i++) t2 = (t2 << 4) | top[i];
  TOP2[m] = t2 << (4 * (4 - Math.min(2, top.length)));
}

/** Fast 7-card evaluator on integer cards (rank*4 + suit). Bit-exact with server/bots/eval.js. */
export function fastScore7(c0, c1, c2, c3, c4, c5, c6) {
  let s0 = 0, s1 = 0, s2 = 0, s3 = 0;
  let n0 = 0, n1 = 0, n2 = 0, n3 = 0;
  let r1 = 0, r2 = 0, r3 = 0, r4 = 0;
  let b, s;

  b = 1 << (c0 >> 2); r1 = b; s = c0 & 3;
  if (s === 0) { s0 = b; n0 = 1; } else if (s === 1) { s1 = b; n1 = 1; } else if (s === 2) { s2 = b; n2 = 1; } else { s3 = b; n3 = 1; }

  b = 1 << (c1 >> 2); r2 = r1 & b; r1 |= b; s = c1 & 3;
  if (s === 0) { s0 |= b; n0++; } else if (s === 1) { s1 |= b; n1++; } else if (s === 2) { s2 |= b; n2++; } else { s3 |= b; n3++; }

  b = 1 << (c2 >> 2); r3 = r2 & b; r2 |= r1 & b; r1 |= b; s = c2 & 3;
  if (s === 0) { s0 |= b; n0++; } else if (s === 1) { s1 |= b; n1++; } else if (s === 2) { s2 |= b; n2++; } else { s3 |= b; n3++; }

  b = 1 << (c3 >> 2); r4 = r3 & b; r3 |= r2 & b; r2 |= r1 & b; r1 |= b; s = c3 & 3;
  if (s === 0) { s0 |= b; n0++; } else if (s === 1) { s1 |= b; n1++; } else if (s === 2) { s2 |= b; n2++; } else { s3 |= b; n3++; }

  b = 1 << (c4 >> 2); r4 |= r3 & b; r3 |= r2 & b; r2 |= r1 & b; r1 |= b; s = c4 & 3;
  if (s === 0) { s0 |= b; n0++; } else if (s === 1) { s1 |= b; n1++; } else if (s === 2) { s2 |= b; n2++; } else { s3 |= b; n3++; }

  b = 1 << (c5 >> 2); r4 |= r3 & b; r3 |= r2 & b; r2 |= r1 & b; r1 |= b; s = c5 & 3;
  if (s === 0) { s0 |= b; n0++; } else if (s === 1) { s1 |= b; n1++; } else if (s === 2) { s2 |= b; n2++; } else { s3 |= b; n3++; }

  b = 1 << (c6 >> 2); r4 |= r3 & b; r3 |= r2 & b; r2 |= r1 & b; r1 |= b; s = c6 & 3;
  if (s === 0) { s0 |= b; n0++; } else if (s === 1) { s1 |= b; n1++; } else if (s === 2) { s2 |= b; n2++; } else { s3 |= b; n3++; }

  const fm = n0 >= 5 ? s0 : n1 >= 5 ? s1 : n2 >= 5 ? s2 : n3 >= 5 ? s3 : 0;
  if (fm) {
    const sf = STRAIGHT_HI[fm];
    if (sf >= 0) return (8 << 20) | (sf << 16);
  }
  if (r4) {
    const q = TOP1[r4];
    return (7 << 20) | (q << 16) | (TOP1[r1 & ~(1 << q)] << 4);
  }
  if (r3) {
    const t1 = TOP1[r3];
    const remPairs = r2 & ~(1 << t1);
    if (remPairs) return (6 << 20) | (t1 << 16) | (TOP1[remPairs] << 12);
    if (fm) return (5 << 20) | TOP5[fm];
    const st = STRAIGHT_HI[r1];
    if (st >= 0) return (4 << 20) | (st << 16);
    return (3 << 20) | (t1 << 16) | TOP2[r1 & ~(1 << t1)];
  }
  if (fm) return (5 << 20) | TOP5[fm];
  const st = STRAIGHT_HI[r1];
  if (st >= 0) return (4 << 20) | (st << 16);
  if (r2) {
    const p1 = TOP1[r2];
    const rem = r2 & ~(1 << p1);
    if (rem) {
      const p2 = TOP1[rem];
      return (2 << 20) | (p1 << 16) | (p2 << 12) | (TOP1[r1 & ~(1 << p1) & ~(1 << p2)] << 8);
    }
    return (1 << 20) | (p1 << 16) | TOP3[r1 & ~(1 << p1)];
  }
  return TOP5[r1];
}

// ---------- PRNG & Deterministic Canonical Seeding ----------
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
}

function canonicalSeed(hole, board, opponents, rangeKey) {
  let h = 2166136261 >>> 0;
  const mix = (str) => {
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
  };
  mix([...hole].sort().join(''));
  mix('|');
  mix([...board].sort().join(''));
  mix('|');
  mix(String(opponents));
  if (rangeKey) { mix('|'); mix(rangeKey); }
  return h || 1;
}

function validCard(c) {
  return typeof c === 'string' && CARD.test(c);
}

function uniqueCards(...lists) {
  const out = [];
  const seen = new Set();
  for (const list of lists) {
    if (!list) continue;
    for (const c of list) {
      if (!validCard(c)) throw new Error(`Bad card: ${c}`);
      if (seen.has(c)) throw new Error(`Duplicate card: ${c}`);
      seen.add(c);
      out.push(c);
    }
  }
  return out;
}

function remainingDeck(used) {
  const skip = new Set(used);
  const rest = [];
  for (const c of FULL) if (!skip.has(c)) rest.push(c);
  return rest;
}

// ---------- Exact Enumeration Solvers ----------

// Build compact combo list from remainInts + optional weights (skipping zero-weight combos)
function buildActiveCombos(remainInts, weights) {
  const n = remainInts.length;
  const maxC = (n * (n - 1)) >> 1;
  const c1 = new Uint8Array(maxC);
  const c2 = new Uint8Array(maxC);
  const w = new Float64Array(maxC);
  let len = 0;
  let idx = 0;
  for (let i = 0; i < n; i++) {
    const a = remainInts[i];
    for (let j = i + 1; j < n; j++) {
      const wt = weights ? weights[idx] : 1;
      idx++;
      if (wt > 0) {
        c1[len] = a;
        c2[len] = remainInts[j];
        w[len] = wt;
        len++;
      }
    }
  }
  return { c1, c2, w, len };
}

// Exact River, 1 opponent (990 combos, < 0.2ms)
function exactRiverHU(h0, h1, b0, b1, b2, b3, b4, remainInts, weights) {
  const hero = fastScore7(h0, h1, b0, b1, b2, b3, b4);
  const { c1, c2, w, len } = buildActiveCombos(remainInts, weights);
  let winW = 0, tieW = 0, totalW = 0;
  for (let i = 0; i < len; i++) {
    const wt = w[i];
    const s = fastScore7(c1[i], c2[i], b0, b1, b2, b3, b4);
    totalW += wt;
    if (hero > s) winW += wt;
    else if (hero === s) tieW += wt;
  }
  const d = totalW || 1;
  return {
    win: winW / d,
    tie: tieW / d,
    equity: (winW + 0.5 * tieW) / d,
    trials: len,
    exact: true,
  };
}

// Exact River, 2 opponents (893,970 disjoint pairs in O(990) via inclusion-exclusion, < 0.5ms)
const CARD_SUM_A = new Float64Array(52);
const CARD_SUM_B = new Float64Array(52);

function disjointPairWeight(a, b, c1, c2, nCombos) {
  let sumA = 0, sumB = 0, same = 0;
  CARD_SUM_A.fill(0);
  CARD_SUM_B.fill(0);
  for (let i = 0; i < nCombos; i++) {
    const va = a[i], vb = b[i];
    if (va > 0) {
      sumA += va;
      CARD_SUM_A[c1[i]] += va;
      CARD_SUM_A[c2[i]] += va;
    }
    if (vb > 0) {
      sumB += vb;
      CARD_SUM_B[c1[i]] += vb;
      CARD_SUM_B[c2[i]] += vb;
    }
    if (va > 0 && vb > 0) same += va * vb;
  }
  let overlap = 0;
  for (let c = 0; c < 52; c++) overlap += CARD_SUM_A[c] * CARD_SUM_B[c];
  const res = sumA * sumB - overlap + same;
  return res > 0 ? res : 0;
}

function exactRiver3Way(h0, h1, b0, b1, b2, b3, b4, remainInts, w1In, w2In) {
  const hero = fastScore7(h0, h1, b0, b1, b2, b3, b4);
  const n = remainInts.length;
  const nCombos = (n * (n - 1)) >> 1;
  const c1 = new Uint8Array(nCombos);
  const c2 = new Uint8Array(nCombos);
  const w1 = w1In || new Float64Array(nCombos).fill(1);
  const w2 = w2In || new Float64Array(nCombos).fill(1);
  const w1Lt = new Float64Array(nCombos);
  const w1Eq = new Float64Array(nCombos);
  const w2Lt = new Float64Array(nCombos);
  const w2Eq = new Float64Array(nCombos);

  let idx = 0;
  for (let i = 0; i < n; i++) {
    const a = remainInts[i];
    for (let j = i + 1; j < n; j++) {
      const b = remainInts[j];
      c1[idx] = a;
      c2[idx] = b;
      const s = fastScore7(a, b, b0, b1, b2, b3, b4);
      if (hero > s) {
        w1Lt[idx] = w1[idx];
        w2Lt[idx] = w2[idx];
      } else if (hero === s) {
        w1Eq[idx] = w1[idx];
        w2Eq[idx] = w2[idx];
      }
      idx++;
    }
  }

  const totalW = disjointPairWeight(w1, w2, c1, c2, nCombos);
  if (totalW <= 1e-12) {
    // Degenerate custom ranges that share all cards; fall back to uniform exact
    return exactRiver3Way(h0, h1, b0, b1, b2, b3, b4, remainInts, null, null);
  }
  const winW = disjointPairWeight(w1Lt, w2Lt, c1, c2, nCombos);
  const tie1W = disjointPairWeight(w1Eq, w2Lt, c1, c2, nCombos);
  const tie2W = disjointPairWeight(w1Lt, w2Eq, c1, c2, nCombos);
  const tie3W = disjointPairWeight(w1Eq, w2Eq, c1, c2, nCombos);

  return {
    win: winW / totalW,
    tie: (tie1W + tie2W + tie3W) / totalW,
    equity: (winW + 0.5 * (tie1W + tie2W) + (tie3W / 3)) / totalW,
    trials: nCombos * ((n - 2) * (n - 3) / 2),
    exact: true,
  };
}

// Exact Turn, 1 opponent (46 x 990 = 45,540 deals, ~2ms)
function exactTurnHU(h0, h1, b0, b1, b2, b3, remainInts, weights) {
  const { c1, c2, w, len } = buildActiveCombos(remainInts, weights);
  const n = remainInts.length;
  let winW = 0, tieW = 0, totalW = 0, trials = 0;

  for (let r = 0; r < n; r++) {
    const rv = remainInts[r];
    const hero = fastScore7(h0, h1, b0, b1, b2, b3, rv);
    for (let i = 0; i < len; i++) {
      const a = c1[i], b = c2[i];
      if (a === rv || b === rv) continue;
      const wt = w[i];
      const s = fastScore7(a, b, b0, b1, b2, b3, rv);
      totalW += wt;
      trials++;
      if (hero > s) winW += wt;
      else if (hero === s) tieW += wt;
    }
  }
  const d = totalW || 1;
  return {
    win: winW / d,
    tie: tieW / d,
    equity: (winW + 0.5 * tieW) / d,
    trials,
    exact: true,
  };
}

// Exact Flop, 1 opponent (1,081 x 990 = 1,070,190 deals, ~25ms desktop / ~70ms phone)
function exactFlopHU(h0, h1, b0, b1, b2, remainInts, weights) {
  const { c1, c2, w, len } = buildActiveCombos(remainInts, weights);
  const n = remainInts.length;
  let winW = 0, tieW = 0, totalW = 0, trials = 0;

  for (let t = 0; t < n; t++) {
    const tv = remainInts[t];
    for (let r = t + 1; r < n; r++) {
      const rv = remainInts[r];
      const hero = fastScore7(h0, h1, b0, b1, b2, tv, rv);
      for (let i = 0; i < len; i++) {
        const a = c1[i], b = c2[i];
        if (a === tv || b === tv || a === rv || b === rv) continue;
        const wt = w[i];
        const s = fastScore7(a, b, b0, b1, b2, tv, rv);
        totalW += wt;
        trials++;
        if (hero > s) winW += wt;
        else if (hero === s) tieW += wt;
      }
    }
  }
  const d = totalW || 1;
  return {
    win: winW / d,
    tie: tieW / d,
    equity: (winW + 0.5 * tieW) / d,
    trials,
    exact: true,
  };
}

// ---------- High-Sample Deterministic Monte Carlo ----------

// Fast zero-allocation Monte Carlo for uniform random opponents
function monteCarloUniform(h0, h1, boardInts, remainInts, boardNeed, opponents, trials, seed) {
  const next = mulberry(seed);
  const buf = Int32Array.from(remainInts);
  const m = buf.length;
  const need = boardNeed + opponents * 2;
  const bLen = boardInts.length;
  const b = new Int32Array(5);
  for (let i = 0; i < bLen; i++) b[i] = boardInts[i];

  let wins = 0, ties = 0, eqSum = 0;

  for (let t = 0; t < trials; t++) {
    for (let i = 0; i < need; i++) {
      const j = i + (next() % (m - i));
      const tmp = buf[i]; buf[i] = buf[j]; buf[j] = tmp;
    }
    for (let k = 0; k < boardNeed; k++) b[bLen + k] = buf[k];
    const b0 = b[0], b1 = b[1], b2 = b[2], b3 = b[3], b4 = b[4];
    const hero = fastScore7(h0, h1, b0, b1, b2, b3, b4);

    let best = hero, winners = 1, heroBest = true;
    let at = boardNeed;
    for (let o = 0; o < opponents; o++) {
      const s = fastScore7(buf[at], buf[at + 1], b0, b1, b2, b3, b4);
      at += 2;
      if (s > best) { best = s; winners = 1; heroBest = false; break; }
      else if (s === best) winners++;
    }
    if (!heroBest) continue;
    if (winners === 1) { wins++; eqSum++; }
    else { ties++; eqSum += 1 / winners; }
  }

  return {
    win: wins / trials,
    tie: ties / trials,
    equity: eqSum / trials,
    trials,
    exact: false,
  };
}

// Build CDF sampler over active 2-card combos for one opponent
function buildSampler(remainInts, weights) {
  const { c1, c2, w, len } = buildActiveCombos(remainInts, weights);
  const cdf = new Float64Array(len);
  let total = 0;
  for (let i = 0; i < len; i++) {
    total += w[i];
    cdf[i] = total;
  }
  return { c1, c2, cdf, len, total };
}

function sampleFromCdf(sampler, u) {
  const target = u * sampler.total;
  const cdf = sampler.cdf;
  let lo = 0, hi = sampler.len - 1;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (cdf[mid] < target) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

// Range-weighted Monte Carlo with exact joint-rejection card-removal (zero card-removal bias)
function monteCarloRanged(h0, h1, boardInts, remainInts, boardNeed, oppWeightsList, trials, seed) {
  const next = mulberry(seed);
  const inv32 = 1 / 4294967296;
  const opponents = oppWeightsList.length;
  const samplers = oppWeightsList.map((w) => buildSampler(remainInts, w));
  const oppC1 = new Int32Array(opponents);
  const oppC2 = new Int32Array(opponents);
  const bLen = boardInts.length;
  const b = new Int32Array(5);
  for (let i = 0; i < bLen; i++) b[i] = boardInts[i];
  const m = remainInts.length;
  const remBuf = Int32Array.from(remainInts);

  let wins = 0, ties = 0, eqSum = 0;

  for (let t = 0; t < trials; t++) {
    // Joint rejection sampling: draw all opponents independently; retry whole tuple on any card overlap
    let usedLo = 0, usedHi = 0;
    let ok = false;
    for (let attempt = 0; attempt < 64; attempt++) {
      usedLo = 0; usedHi = 0;
      ok = true;
      for (let o = 0; o < opponents; o++) {
        const idx = sampleFromCdf(samplers[o], next() * inv32);
        const a = samplers[o].c1[idx];
        const c = samplers[o].c2[idx];
        const aBit = a < 32 ? (1 << a) : (1 << (a - 32));
        if (a < 32) {
          if (usedLo & aBit) { ok = false; break; }
          usedLo |= aBit;
        } else {
          if (usedHi & aBit) { ok = false; break; }
          usedHi |= aBit;
        }
        const cBit = c < 32 ? (1 << c) : (1 << (c - 32));
        if (c < 32) {
          if (usedLo & cBit) { ok = false; break; }
          usedLo |= cBit;
        } else {
          if (usedHi & cBit) { ok = false; break; }
          usedHi |= cBit;
        }
        oppC1[o] = a;
        oppC2[o] = c;
      }
      if (ok) break;
    }

    // Fallback for degenerate colliding custom ranges
    if (!ok) {
      usedLo = 0; usedHi = 0;
      let at = 0;
      for (let o = 0; o < opponents; o++) {
        for (let k = 0; k < 2; k++) {
          const j = at + (next() % (m - at));
          const tmp = remBuf[at]; remBuf[at] = remBuf[j]; remBuf[j] = tmp;
          const card = remBuf[at++];
          if (card < 32) usedLo |= (1 << card); else usedHi |= (1 << (card - 32));
          if (k === 0) oppC1[o] = card; else oppC2[o] = card;
        }
      }
    }

    // Draw remaining board cards uniformly from unused remaining deck
    if (boardNeed > 0) {
      let drawn = 0;
      let guard = 0;
      while (drawn < boardNeed && guard++ < 256) {
        const card = remainInts[next() % m];
        if (card < 32) {
          const bit = 1 << card;
          if (usedLo & bit) continue;
          usedLo |= bit;
        } else {
          const bit = 1 << (card - 32);
          if (usedHi & bit) continue;
          usedHi |= bit;
        }
        b[bLen + drawn++] = card;
      }
    }

    const b0 = b[0], b1 = b[1], b2 = b[2], b3 = b[3], b4 = b[4];
    const hero = fastScore7(h0, h1, b0, b1, b2, b3, b4);

    let best = hero, winners = 1, heroBest = true;
    for (let o = 0; o < opponents; o++) {
      const s = fastScore7(oppC1[o], oppC2[o], b0, b1, b2, b3, b4);
      if (s > best) { best = s; winners = 1; heroBest = false; break; }
      else if (s === best) winners++;
    }
    if (!heroBest) continue;
    if (winners === 1) { wins++; eqSum++; }
    else { ties++; eqSum += 1 / winners; }
  }

  return {
    win: wins / trials,
    tie: ties / trials,
    equity: eqSum / trials,
    trials,
    exact: false,
  };
}

/**
 * Compute pot equity. Only these fields are read: hole, board, opponents,
 * optional opponentRanges (public-action inferred or caller-supplied ranges),
 * optional rangeKey, optional trials, and optional seed.
 * Any other property (including leaked opponentCards or deck) is ignored.
 */
export function computeEquity(input = {}) {
  const hole = uniqueCards(input.hole);
  if (hole.length !== 2) throw new Error('Need exactly two hole cards');
  const board = uniqueCards(input.board || []);
  if (board.length > 5) throw new Error('Board has at most five cards');
  const opponents = Math.max(0, Math.floor(Number(input.opponents) || 0));
  if (opponents > 9) throw new Error('Too many opponents');
  const used = uniqueCards(hole, board);
  const remain = remainingDeck(used);
  const boardNeed = 5 - board.length;
  const need = boardNeed + opponents * 2;
  if (need > remain.length) throw new Error('Not enough cards left');

  if (opponents === 0) {
    return { win: 1, tie: 0, equity: 1, trials: 1, exact: true, ranged: false };
  }

  const heroHole = hole.map(cardInt);
  const boardInts = board.map(cardInt);
  const remainInts = remain.map(cardInt);

  const rawRanges = Array.isArray(input.opponentRanges) ? input.opponentRanges : null;
  let hasRanges = false;
  let oppWeights = null;
  if (rawRanges && rawRanges.length > 0) {
    oppWeights = new Array(opponents);
    for (let i = 0; i < opponents; i++) {
      const spec = rawRanges[i] || null;
      if (spec) {
        oppWeights[i] = buildComboWeights(spec, remainInts, boardInts);
        hasRanges = true;
      } else {
        oppWeights[i] = null;
      }
    }
    if (!hasRanges) oppWeights = null;
  }

  const h0 = heroHole[0], h1 = heroHole[1];

  // Exact enumeration paths (100% exact, uniform or range-weighted)
  if (boardNeed === 0 && opponents === 1) {
    const r = exactRiverHU(h0, h1, boardInts[0], boardInts[1], boardInts[2], boardInts[3], boardInts[4], remainInts, oppWeights ? oppWeights[0] : null);
    return { ...r, ranged: hasRanges };
  }
  if (boardNeed === 0 && opponents === 2) {
    const r = exactRiver3Way(h0, h1, boardInts[0], boardInts[1], boardInts[2], boardInts[3], boardInts[4], remainInts, oppWeights ? oppWeights[0] : null, oppWeights ? oppWeights[1] : null);
    return { ...r, ranged: hasRanges };
  }
  if (boardNeed === 1 && opponents === 1) {
    const r = exactTurnHU(h0, h1, boardInts[0], boardInts[1], boardInts[2], boardInts[3], remainInts, oppWeights ? oppWeights[0] : null);
    return { ...r, ranged: hasRanges };
  }
  if (boardNeed === 2 && opponents === 1) {
    const r = exactFlopHU(h0, h1, boardInts[0], boardInts[1], boardInts[2], remainInts, oppWeights ? oppWeights[0] : null);
    return { ...r, ranged: hasRanges };
  }

  // High-sample deterministic Monte Carlo
  const defaultTrials = (boardNeed === 5 && opponents === 1) ? PREFLOP_HU_TRIALS : DEFAULT_TRIALS;
  const trials = Math.max(200, Math.min(MAX_TRIALS, Math.floor(Number(input.trials) || defaultTrials)));
  const seed = input.seed != null ? (Number(input.seed) >>> 0) : canonicalSeed(hole, board, opponents, input.rangeKey || (hasRanges ? 'r' : ''));

  const res = hasRanges
    ? monteCarloRanged(h0, h1, boardInts, remainInts, boardNeed, oppWeights, trials, seed)
    : monteCarloUniform(h0, h1, boardInts, remainInts, boardNeed, opponents, trials, seed);

  return { ...res, ranged: hasRanges };
}

/**
 * Pull equity inputs from a table view. Copies only this player's hole cards,
 * the public board, the count of players still in (not folded), and (when public
 * betting actions exist in the hand log) public-action-inferred opponent ranges.
 * Opponent card fields on the view, if somehow present, are never copied or used.
 */
export function equityFacts(view) {
  if (!view?.hand) return null;
  const street = view.hand.street;
  if (street === 'showdown') return null;
  const seat = view.me?.seat;
  if (!Number.isInteger(seat) || seat < 0) return null;
  const mine = view.seats?.[seat];
  if (!mine || mine.folded || !mine.inHand) return null;
  const hole = Array.isArray(mine.cards) ? mine.cards.filter(validCard).slice(0, 2) : null;
  if (!hole || hole.length !== 2) return null;
  const board = Array.isArray(view.hand.board) ? view.hand.board.filter(validCard).slice(0, 5) : [];
  let opponents = 0;
  for (const s of view.seats || []) {
    if (!s || s.seat === seat) continue;
    if (s.inHand && !s.folded) opponents++;
  }
  const facts = { hole, board, opponents };
  if (opponents > 0 && Array.isArray(view.log) && view.log.length > 0) {
    const inferred = inferOpponentRanges(view);
    if (inferred.ranged && inferred.ranges) {
      facts.opponentRanges = inferred.ranges;
      facts.rangeKey = inferred.rangeKey;
    }
  }
  return facts;
}

const FACE = { 11: 'Jack', 12: 'Queen', 13: 'King', 14: 'Ace' };
function rankWord(r, many = false) {
  if (r >= 11) return many ? FACE[r] + 's' : FACE[r];
  return many ? `${r}s` : String(r);
}

function formatMade(s) {
  const [c, a, b] = s;
  switch (c) {
    case CATEGORY.STRAIGHT_FLUSH: return a === 14 ? 'Royal flush' : `Straight flush, ${rankWord(a)} high`;
    case CATEGORY.QUADS: return `Four of a kind, ${rankWord(a, true)}`;
    case CATEGORY.FULL_HOUSE: return `Full house, ${rankWord(a, true)} over ${rankWord(b, true)}`;
    case CATEGORY.FLUSH: return `Flush, ${rankWord(a)} high`;
    case CATEGORY.STRAIGHT: return `Straight, ${rankWord(a)} high`;
    case CATEGORY.TRIPS: return `Three of a kind, ${rankWord(a, true)}`;
    case CATEGORY.TWO_PAIR: return `Two pair, ${rankWord(a, true)} and ${rankWord(b, true)}`;
    case CATEGORY.PAIR: return `Pair of ${rankWord(a, true)}`;
    default: return `High card, ${rankWord(a)}`;
  }
}

/** Best made hand from hole cards plus the visible board. Preflop uses the two hole cards only. */
export function madeHandName(hole, board = []) {
  const cards = [];
  const seen = new Set();
  for (const c of [...(hole || []), ...(board || [])]) {
    if (!validCard(c) || seen.has(c)) continue;
    seen.add(c);
    cards.push(c);
  }
  if (cards.length < 2) return null;
  if (cards.length < 5) {
    const ranks = cards.map(rankOf).sort((a, b) => b - a);
    const counts = new Map();
    for (const r of ranks) counts.set(r, (counts.get(r) || 0) + 1);
    const groups = [...counts.entries()].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
    const [r, n] = groups[0];
    if (n >= 2) return `Pair of ${rankWord(r, true)}`;
    return `High card, ${rankWord(ranks[0])}`;
  }
  return formatMade(bestHand(cards).score);
}

/** Red at 0, yellow at 50%, green at 100%. */
export function equityColor(p) {
  const t = Math.max(0, Math.min(1, Number(p) || 0));
  const stops = [[0, [196, 48, 48]], [0.5, [232, 196, 58]], [1, [46, 176, 92]]];
  let i = 0;
  while (i < stops.length - 2 && t > stops[i + 1][0]) i++;
  const [t0, c0] = stops[i], [t1, c1] = stops[i + 1];
  const u = (t - t0) / (t1 - t0 || 1);
  const rgb = c0.map((v, j) => Math.round(v + (c1[j] - v) * u));
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}

export function formatEquity(eq) {
  if (!eq) return null;
  const winPct = Math.round(eq.equity * 100);
  const tiePct = Math.round(eq.tie * 100);
  return {
    winPct,
    tiePct,
    color: equityColor(eq.equity),
    exact: !!eq.exact,
    ranged: !!eq.ranged,
    trials: eq.trials || 0,
  };
}
