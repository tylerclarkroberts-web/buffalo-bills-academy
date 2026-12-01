// Solved preflop strategy for Calhoun: static tables, read once at startup. Pure code, no network, no AI.
//
// Where the numbers come from:
//   - Push/fold (stacks up to 15 big blinds): charts/pushfold.json, a chip-EV Nash equilibrium we computed offline
//     with scripts/solve-pushfold.mjs (no antes; the shover against everyone left behind, first caller only; exact
//     card removal). Checked against HoldemResources.net's published heads-up push/fold Nash chart (no ante,
//     https://www.holdemresources.net/hr/sngs/hune.html): K2o shoves up to 11.6 there and 11.5 here, Q2o 7.0 / 7,
//     72o 1.6 / 1.5; the big blind calls K2o up to 8.1 / 8, 22 up to 15.0 / 15.
//   - Deeper stacks, 6-max and every seat from the lojack on at a full table: Leakproof preflop ranges,
//     6max-100bb-norake 1.0.0 (https://github.com/a-hanamoto/leakproof-preflop-ranges), CC BY 4.0
//     (https://creativecommons.org/licenses/by/4.0/). Stored unchanged in charts/leakproof-6max-100bb-norake-1.0.0.json;
//     here we only read it (most-played action per hand, frequencies for the opponents' ranges).
//   - Full-ring early seats (UTG, UTG+1, UTG+2 at 7-9 handed): AceSolver's free 9-max 100bb cash opening charts
//     (https://acesolver.com/preflop-charts/cash-9max-utg-open, -utg1-open, -utg2-open; read 2026-11-30).
//     AceSolver notes that from the lojack on a full-ring seat plays like the matching 6-max seat, which is what we do.
import { readFileSync } from 'node:fs';
import { RANKS, SUITS } from './cards.js';
import { CLASSES, CLASS_INDEX, rangeShare, parseRange } from './hand-classes.js';

const load = (f) => JSON.parse(readFileSync(new URL(`./charts/${f}`, import.meta.url), 'utf8'));
const PF = load('pushfold.json');
const LP = load('leakproof-6max-100bb-norake-1.0.0.json');
if (PF.classes.join() !== CLASSES.map((c) => c.key).join()) throw new Error('pushfold.json class order changed');

export const PUSH_FOLD_MAX_BB = 15;
export const SOURCES = {
  nash: 'Nash push/fold, solved in-house (chip EV)',
  chart: 'Leakproof 6-max solver ranges (CC BY 4.0)',
  fullRing: 'AceSolver 9-max opening charts',
};

// ---------- the 52x52 class lookup and the strength order ----------
const CARD_IX = new Map(); { let i = 0; for (const s of SUITS) for (const r of RANKS) CARD_IX.set(r + s, i++); }
const CLS = new Int16Array(52 * 52).fill(-1);
for (const a of CARD_IX.keys()) for (const b of CARD_IX.keys()) {
  if (a === b) continue;
  const ra = RANKS.indexOf(a[0]), rb = RANKS.indexOf(b[0]);
  const hi = Math.max(ra, rb), lo = Math.min(ra, rb);
  const key = ra === rb ? RANKS[hi] + RANKS[lo] : RANKS[hi] + RANKS[lo] + (a[1] === b[1] ? 's' : 'o');
  CLS[CARD_IX.get(a) * 52 + CARD_IX.get(b)] = CLASS_INDEX.get(key);
}
/** Class index (0..168) of two cards. */
export const classIx = (a, b) => CLS[CARD_IX.get(a) * 52 + CARD_IX.get(b)];

// Strength: all-in equity against one random hand (from the same offline run). STRENGTH_PCT[i] = share of all
// 1,326 combos that rank above class i, so AA is 0 and 32o is near 1. "Top 15%" in his lessons means this.
const ORDER = CLASSES.map((c) => c.i).sort((x, y) => PF.vsRandom[y] - PF.vsRandom[x]);
export const STRENGTH_PCT = new Float64Array(169);
{ let acc = 0; for (const i of ORDER) { STRENGTH_PCT[i] = acc / 1326; acc += CLASSES[i].combos; } }
/** Where a class sits among all starting hands, as a whole "top N%" (at least 1). */
export const topPct = (i) => Math.max(1, Math.round((STRENGTH_PCT[i] + CLASSES[i].combos / 1326) * 100));

// ---------- push/fold ----------
const snap = (S) => Math.max(1, S);
const k8 = (k) => Math.max(1, Math.min(8, k));
/** Shove range (0/1 per class) first in with `k` players left to act behind you and `S` big blinds effective. */
export function pushRange(k, S) { const row = PF.push[k8(k)], s = snap(S); return Float64Array.from(row, (v) => (s <= v + 1e-9 ? 1 : 0)); }
/**
 * Call range facing a shove: the shover had `k` players behind; you are the `j`-th of them (0 = first after the
 * shover; k-1 = the big blind). Everybody between folded.
 */
export function callRange(k, j, S) {
  const kk = k8(k); const jj = Math.max(0, Math.min(kk - 1, j - Math.max(0, k - kk))); // past 8 behind: treat as 8
  const row = PF.call[kk][jj], s = snap(S); return Float64Array.from(row, (v) => (s <= v + 1e-9 ? 1 : 0));
}

// ---------- deeper: positions and the Leakproof nodes ----------
/**
 * Chart seat for a player: `d` = seats before the button among those dealt in (0 = button, 1 = cutoff, ...),
 * `blind` = 'SB' | 'BB' | null, `n` = players dealt in. Returns { seat, lp }: the seat name we show and the 6-max
 * seat whose Leakproof ranges it uses. Heads-up the button is the small blind and uses the small blind's ranges.
 */
export function chartSeat({ d, blind, n }) {
  if (blind === 'BB') return { seat: 'BB', lp: 'BB' };
  if (blind === 'SB') return { seat: 'SB', lp: 'SB' };
  if (d === 0) return { seat: 'BTN', lp: 'BTN' };
  if (d === 1) return { seat: 'CO', lp: 'CO' };
  if (d === 2) return { seat: 'HJ', lp: 'HJ' };
  if (n <= 6 || d === 3) return { seat: n <= 6 ? 'UTG' : 'LJ', lp: 'UTG' };
  return { seat: d === 4 ? 'UTG+2' : d === 5 ? 'UTG+1' : 'UTG', lp: 'UTG', fullRing: true };
}
const FULL_RING_RFI = { // AceSolver 9-max cash 100bb, simplified opens (see the header)
  UTG: { text: 'TT+, A3s+, K9s+, K7s, K5s, AJo+, KQo', size: 2.5 },
  'UTG+1': { text: 'TT+, A3s+, K9s+, K7s, K5s, QJs, AJo+, KQo', size: 2.5 },
  'UTG+2': { text: '88+, A2s+, K9s+, K5s, QTs+, ATo+, KJo+', size: 2.5 },
};
for (const v of Object.values(FULL_RING_RFI)) v.w = parseRange(v.text);
const LP_ORDER = ['UTG', 'HJ', 'CO', 'BTN', 'SB', 'BB'];

// node index: "actor|UTG:r,HJ:r" (r = raise, a = all-in) -> node, with each class's strategy as arrays by action
const NODES = new Map();
for (const n of LP) {
  const seq = n.line ? n.line.split(', ').map((s) => { const [pos, act] = s.split(' '); return `${pos}:${act === 'allin' ? 'a' : 'r'}`; }) : [];
  const strat = n.actions.map(() => new Float64Array(169)); const reach = new Float64Array(169);
  for (const [k, v] of Object.entries(n.classes)) { const i = CLASS_INDEX.get(k); reach[i] = v.reach; v.strategy.forEach((f, a) => { strat[a][i] = f; }); }
  const sizes = n.actions.map((a) => { const m = a.match(/^raise ([\d.]+)bb$/); return m ? Number(m[1]) : null; });
  NODES.set(`${n.actor}|${seq.join(',')}`, { ...n, seq, strat, reach, sizes });
}
/** The Leakproof decision for `actor` after `seq` (e.g. [['UTG','r'], ['BTN','r']]), or null when it isn't in the tree. */
export function lpNode(actor, seq) { return NODES.get(`${actor}|${seq.map(([p, a]) => `${p}:${a}`).join(',')}`) || null; }
/** A responder seat that exists after `opener` in the 6-max tree: yourself, or the next seat when yours maps onto the opener's. */
export function responderSeat(lp, openerLp) {
  const o = LP_ORDER.indexOf(openerLp), m = LP_ORDER.indexOf(lp);
  return m > o ? lp : LP_ORDER[Math.min(5, o + 1)];
}

/** Open (raise first in) range and size in big blinds for a chart seat. */
export function rfi(seat) {
  if (FULL_RING_RFI[seat.seat] && seat.fullRing) return { w: FULL_RING_RFI[seat.seat].w, size: FULL_RING_RFI[seat.seat].size, src: 'fullRing' };
  if (seat.lp === 'BB') return null;
  const n = lpNode(seat.lp, []);
  return { w: n.strat[1], size: n.sizes[1], src: 'chart' };
}

/**
 * What the node says for one class: the action it plays most (ties go to the more active action), the share of
 * hands taking each kind of action, and the opponent-facing ranges (continue = everything but fold).
 */
export function nodeChoice(node, i) {
  const acts = node.actions.map((a) => (a === 'fold' ? 'fold' : a === 'call' ? 'call' : a === 'allin' ? 'allin' : 'raise'));
  let best = 0; for (let a = 1; a < acts.length; a++) if (node.strat[a][i] >= node.strat[best][i] - 1e-9) best = a;
  const share = {}; acts.forEach((k, a) => { share[k] = (share[k] || 0) + rangeShare(Float64Array.from(node.strat[a], (f, c) => f * node.reach[c])) / Math.max(1e-9, rangeShare(node.reach)); });
  return { action: acts[best], freq: node.strat[best][i], size: node.sizes[best], toCallBB: node.to_call_bb, potBB: node.pot_bb, share, acts };
}
/** Class weights of the hands that take any of `kinds` at a node, counting how often they got there (reach). */
export function nodeRange(node, kinds) {
  const w = new Float64Array(169);
  node.actions.forEach((a, k) => { const kind = a === 'fold' ? 'fold' : a === 'call' ? 'call' : a === 'allin' ? 'allin' : 'raise'; if (kinds.includes(kind)) for (let i = 0; i < 169; i++) w[i] += node.strat[k][i] * node.reach[i]; });
  return w;
}
export { rangeShare };
