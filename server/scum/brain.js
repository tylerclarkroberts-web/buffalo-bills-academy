// The Scum bots' brain: they play to win. For each move they could make, they deal the cards they can't see at
// random among the other players (right counts, no peeking at real hands), play the round out many times with the
// quick house heuristic (autoMove), and pick the move that finishes highest on average. Bounded by a playout count
// and a few milliseconds, so a table full of bots never stalls the server. Pure: randomness comes from the rng passed in.
import { ACE, rank, sortHand, play, pass, autoMove } from './rules.js';

export const BRAIN = { playouts: 1000, maxMs: 120 };

/** Small fast PRNG seeded once per decision from the table's rng (crypto rng is too slow for thousands of draws). */
function prng(seed) {
  let a = seed >>> 0;
  return (n) => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n); };
}
const groupsOf = (hand) => { const g = new Map(); for (const c of sortHand(hand)) g.set(rank(c), [...(g.get(rank(c)) || []), c]); return g; };

/** Every distinct move this seat may make now (suits never matter, so one set per rank and size), plus pass. */
export function legalMoves(r, seat) {
  if (r.pile && (r.passed || []).includes(seat)) return [{ pass: true }];
  const out = [];
  for (const [k, g] of groupsOf(r.hands[seat])) {
    if (!r.pile) { for (let n = 1; n <= g.length; n++) out.push({ play: g.slice(0, n) }); continue; }
    const p = r.pile; if (p.rank === ACE || g.length < p.count) continue;
    if (k === ACE || k >= p.rank) out.push({ play: g.slice(0, p.count) });
  }
  if (r.pile) out.push({ pass: true });
  return out;
}

function clone(r) {
  const hands = {}; for (const s of r.order) hands[s] = (r.hands[s] || []).slice();
  return { ...r, hands, finished: r.finished.slice(), gone: r.gone.slice(), passed: (r.passed || []).slice(), pile: r.pile && { ...r.pile }, exchange: null, lastPlay: null };
}
/** Re-deal what this seat can't see among the others, keeping everyone's card count. */
function determinize(r, seat, rnd) {
  const x = clone(r);
  const others = x.order.filter((s) => s !== seat && x.hands[s].length);
  const pool = others.flatMap((s) => x.hands[s]);
  for (let i = pool.length - 1; i > 0; i--) { const j = rnd(i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  let k = 0; for (const s of others) { const n = x.hands[s].length; x.hands[s] = sortHand(pool.slice(k, k + n)); k += n; }
  return x;
}
const apply = (r, s, m) => (m.play ? play(r, s, m.play) : pass(r, s));
/** How well `seat` did: 1 for King down to 0 for Scum, with a little extra for King (the swap keeps you there). */
function score(r, seat) {
  const n = r.order.length - r.gone.length; const i = r.finished.indexOf(seat);
  if (i < 0) return 0;
  return (n - 1 - i) / Math.max(1, n - 1) + (i === 0 ? 0.25 : 0);
}
function playout(r, seat, rnd) {
  for (let n = 0; n < 400 && r.phase === 'play'; n++) {
    const s = r.turn; if (s == null) break;
    let m = autoMove(r, s, { bot: true });
    // A little noise so the playouts don't all agree with themselves.
    if (rnd(8) === 0) { const ms = legalMoves(r, s); m = ms[rnd(ms.length)]; }
    try { apply(r, s, m); } catch { if (r.pile) pass(r, s); else break; }
  }
  return score(r, seat);
}

/** The bot's move: { play: [cards] } or { pass: true }. */
export function botMove(r, seat, { rng, playouts = BRAIN.playouts, maxMs = BRAIN.maxMs, now = Date.now } = {}) {
  const moves = legalMoves(r, seat);
  if (moves.length <= 1) return moves[0] || { pass: true };
  // Going out right now is always right.
  const outNow = moves.find((m) => m.play && m.play.length === r.hands[seat].length);
  if (outNow) return outNow;
  const rnd = prng(rng ? rng(2 ** 31) : 1);
  const n = new Array(moves.length).fill(0), sum = new Array(moves.length).fill(0);
  const t0 = now();
  for (let it = 0; it < playouts; it++) {
    if ((it & 15) === 15 && now() - t0 > maxMs) break;
    // UCB1: try every move once, then lean on the promising ones.
    let i = it < moves.length ? it : 0;
    if (it >= moves.length) { let best = -Infinity; for (let j = 0; j < moves.length; j++) { const u = sum[j] / n[j] + 0.6 * Math.sqrt(Math.log(it) / n[j]); if (u > best) { best = u; i = j; } } }
    const x = determinize(r, seat, rnd);
    try { apply(x, seat, moves[i]); } catch { n[i] = 1e9; continue; }
    n[i]++; sum[i] += playout(x, seat, rnd);
  }
  let best = -1; for (let j = 0; j < moves.length; j++) if (n[j] && (best < 0 || sum[j] / n[j] > sum[best] / n[best])) best = j;
  if (best < 0) return autoMove(r, seat, { bot: true });
  return moves[best];
}

/** A bot King/Queen gives back its loneliest low cards, keeping pairs and anything high together. */
export function botGift(hand, k) {
  const singles = [], rest = [];
  for (const [, g] of groupsOf(hand)) (g.length === 1 && rank(g[0]) < 11 ? singles : rest).push(...g);
  return [...singles, ...sortHand(rest)].slice(0, k);
}
