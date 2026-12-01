// Offline push/fold solver: writes server/engine/charts/pushfold.json. Run: node scripts/solve-pushfold.mjs
// (about a minute on 8 cores). Pure code, no network, no AI: Calhoun reads the saved table at runtime.
//
// The game: no antes, blinds 0.5 / 1 big blind, everybody has the same stack S (the effective stack). The first
// player in either shoves all-in or folds; each player behind, in turn, calls or folds (the first caller is the only
// one: once somebody calls, the rest fold, which is how published push/fold charts are usually simplified). Chip EV,
// no ICM. Solved by fictitious play (each side's best response against the running average of the other's strategy),
// with exact card removal between the shover's and the caller's classes and an all-in equity table for every pair of
// the 169 classes computed here by Monte Carlo (8,000 boards per pair, about +-0.6%).
// Without antes, players who already folded don't matter, so the chart for "k players left behind you" is the same
// at a 3-handed or a 9-handed table: k = 1 is the small blind against the big blind (or the button heads-up),
// k = 2 the button, k = 3 the cutoff, and so on up to k = 8 (under the gun at nine-handed).
import fs from 'node:fs';
import os from 'node:os';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { CLASSES } from '../server/engine/hand-classes.js';
import { RANKS, SUITS } from '../server/engine/cards.js';
import { cardInt, score } from '../server/bots/eval.js';

const N = 169;
const STACKS = []; for (let s = 1; s <= 20.001; s += 0.5) STACKS.push(Math.round(s * 10) / 10);
const BOARDS = 8000;

function combosOf(c) {
  const out = []; const hi = RANKS[c.hi], lo = RANKS[c.lo];
  for (let a = 0; a < 4; a++) for (let b = 0; b < 4; b++) {
    if (c.pair ? b <= a : c.suited ? a !== b : a === b) continue;
    out.push([hi + SUITS[a], lo + SUITS[b]]);
  }
  return out;
}
const COMBOS = CLASSES.map(combosOf);

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const DECK = []; for (const s of SUITS) for (const r of RANKS) DECK.push(r + s);
const INT = new Map(DECK.map((c) => [c, cardInt(c)]));

/** Equity of class h against class v (all-in preflop, ties split) and how many v combos fit beside an h combo. */
function equityRow(h) {
  const eq = new Float64Array(N), n = new Float64Array(N);
  const r = rng(1000 + h);
  for (let v = 0; v < N; v++) {
    let compat = 0; for (const x of COMBOS[h]) for (const y of COMBOS[v]) if (x[0] !== y[0] && x[0] !== y[1] && x[1] !== y[0] && x[1] !== y[1]) compat++;
    n[v] = compat / COMBOS[h].length;
    if (!compat) continue;
    let won = 0;
    for (let t = 0; t < BOARDS; t++) {
      let x, y; do { x = COMBOS[h][(r() * COMBOS[h].length) | 0]; y = COMBOS[v][(r() * COMBOS[v].length) | 0]; } while (x[0] === y[0] || x[0] === y[1] || x[1] === y[0] || x[1] === y[1]);
      const used = new Set([...x, ...y]); const board = [];
      while (board.length < 5) { const c = DECK[(r() * 52) | 0]; if (!used.has(c)) { used.add(c); board.push(INT.get(c)); } }
      const a = score([INT.get(x[0]), INT.get(x[1]), ...board]), b = score([INT.get(y[0]), INT.get(y[1]), ...board]);
      won += a > b ? 1 : a === b ? 0.5 : 0;
    }
    eq[v] = won / BOARDS;
  }
  return { eq, n };
}

/** One push/fold game: k players behind the shover, stack S. Returns { push, calls[j] } as 0/1 per class. */
function solve(E, NC, k, S, iters = 300) {
  const postP = k === 1 ? 0.5 : 0; // the shover is the small blind only when one player (the big blind) is left
  const post = Array.from({ length: k }, (_, j) => (j === k - 1 ? 1 : j === k - 2 ? 0.5 : 0));
  const dead = post.map((p) => 1.5 - postP - p); // blinds in the pot that belong to neither player
  let P = new Float64Array(N).fill(0.5); const C = post.map(() => new Float64Array(N).fill(0.3));
  const brPush = () => {
    const out = new Float64Array(N);
    for (let h = 0; h < N; h++) {
      let reach = 1, ev = 0;
      for (let j = 0; j < k; j++) {
        let m = 0, me = 0, tot = 0; const cj = C[j];
        for (let v = 0; v < N; v++) { const w = NC[h * N + v]; tot += w; const cw = cj[v] * w; m += cw; me += cw * E[h * N + v]; }
        const pc = m / tot; if (pc > 0) ev += reach * pc * ((me / m) * (2 * S + dead[j]) - (S - postP));
        reach *= 1 - pc;
      }
      ev += reach * 1.5;
      out[h] = ev > 0 ? 1 : 0;
    }
    return out;
  };
  const brCall = (j) => {
    const out = new Float64Array(N); const risk = S - post[j];
    for (let v = 0; v < N; v++) {
      if (risk <= 0) { out[v] = 1; continue; }
      let m = 0, me = 0;
      for (let h = 0; h < N; h++) { const pw = P[h] * NC[v * N + h]; m += pw; me += pw * E[v * N + h]; }
      out[v] = m > 0 && (me / m) * (2 * S + dead[j]) - risk > 0 ? 1 : 0;
    }
    return out;
  };
  for (let t = 1; t <= iters; t++) {
    const a = 1 / (t + 1);
    const bp = brPush(); const bc = C.map((_, j) => brCall(j));
    for (let i = 0; i < N; i++) { P[i] += (bp[i] - P[i]) * a; for (let j = 0; j < k; j++) C[j][i] += (bc[j][i] - C[j][i]) * a; }
  }
  return { push: Array.from(P, (x) => (x >= 0.5 ? 1 : 0)), calls: C.map((c) => Array.from(c, (x) => (x >= 0.5 ? 1 : 0))) };
}

if (isMainThread) {
  const cpus = Math.max(1, os.cpus().length);
  const run = (data) => new Promise((res, rej) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: data }); w.once('message', res); w.once('error', rej); });
  const t0 = Date.now();
  // 1. equity table, rows split across workers
  const rows = Array.from({ length: N }, (_, i) => i); const chunks = Array.from({ length: cpus }, (_, c) => rows.filter((i) => i % cpus === c));
  const parts = await Promise.all(chunks.map((list) => run({ job: 'eq', list })));
  const E = new Float64Array(N * N), NC = new Float64Array(N * N);
  for (const p of parts) for (const { h, eq, n } of p) { E.set(eq, h * N); NC.set(n, h * N); }
  console.log(`equity table ${(Date.now() - t0) / 1000}s`);
  // 2. every (k, S) game
  const jobs = []; for (let k = 1; k <= 8; k++) for (const S of STACKS) jobs.push({ k, S });
  const jc = Array.from({ length: cpus }, (_, c) => jobs.filter((_, i) => i % cpus === c));
  const solved = (await Promise.all(jc.map((list) => run({ job: 'solve', list, E, NC })))).flat();
  console.log(`solved ${solved.length} games ${(Date.now() - t0) / 1000}s`);
  // 3. "shove up to X big blinds" per class: the largest stack in the grid where the class shoves
  const push = {}, call = {}; let bumps = 0;
  for (let k = 1; k <= 8; k++) {
    const games = STACKS.map((S) => solved.find((g) => g.k === k && g.S === S));
    const upTo = (pick) => CLASSES.map((c) => { let best = 0, seenFold = false; for (const g of games) { if (pick(g)[c.i]) { if (seenFold) bumps++; best = g.S; } else seenFold = true; } return best; });
    push[k] = upTo((g) => g.push);
    call[k] = Array.from({ length: k }, (_, j) => upTo((g) => g.calls[j]));
  }
  // strength order: all-in equity against one random hand (card removal included)
  const vsRandom = CLASSES.map((c) => { let s = 0, w = 0; for (let v = 0; v < N; v++) { s += NC[c.i * N + v] * E[c.i * N + v]; w += NC[c.i * N + v]; } return s / w; });
  const out = {
    about: 'Nash push/fold charts, chip EV, no antes, blinds 0.5/1. Computed by scripts/solve-pushfold.mjs (fictitious play, '
      + 'first caller only, exact card removal, 8,000 boards per class pair). push[k][class] = shove first-in with k players left behind '
      + 'when the effective stack is at most this many big blinds (20 = 20 or more, 0 = never). call[k][j][class] = the j-th player behind '
      + 'that shover (j = k-1 is the big blind, k-2 the small blind) calls when the stack is at most this. vsRandom = all-in equity against one random hand.',
    classes: CLASSES.map((c) => c.key), stacks: STACKS, push, call, vsRandom: vsRandom.map((x) => Math.round(x * 10000) / 10000),
  };
  fs.writeFileSync(new URL('../server/engine/charts/pushfold.json', import.meta.url), JSON.stringify(out) + '\n');
  console.log(`wrote pushfold.json; ${bumps} non-monotone class/stack cells; ${(Date.now() - t0) / 1000}s`);
} else {
  const d = workerData;
  if (d.job === 'eq') parentPort.postMessage(d.list.map((h) => ({ h, ...equityRow(h) })));
  else parentPort.postMessage(d.list.map(({ k, S }) => ({ k, S, ...solve(d.E, d.NC, k, S) })));
}
