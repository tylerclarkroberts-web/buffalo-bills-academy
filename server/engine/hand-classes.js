// The 169 starting-hand classes (AA, AKs, AKo, ... 32o) in one fixed order, shared by the preflop charts, the
// offline push/fold solver (scripts/solve-pushfold.mjs) and Calhoun's range model.
import { RANKS, rankOf, suitOf } from './cards.js';

/** Every class: { key, i, hi, lo, suited, pair, combos }. hi/lo are rank indexes 0 (deuce) .. 12 (ace). */
export const CLASSES = [];
for (let hi = 12; hi >= 0; hi--) for (let lo = hi; lo >= 0; lo--) {
  if (hi === lo) CLASSES.push({ key: RANKS[hi] + RANKS[lo], hi, lo, suited: false, pair: true, combos: 6 });
  else {
    CLASSES.push({ key: `${RANKS[hi]}${RANKS[lo]}s`, hi, lo, suited: true, pair: false, combos: 4 });
    CLASSES.push({ key: `${RANKS[hi]}${RANKS[lo]}o`, hi, lo, suited: false, pair: false, combos: 12 });
  }
}
CLASSES.forEach((c, i) => { c.i = i; });
export const CLASS_INDEX = new Map(CLASSES.map((c) => [c.key, c.i]));

/** "AKs" / "QJo" / "77" for two cards. */
export function classKey(a, b) {
  let x = a, y = b; if (rankOf(y) > rankOf(x)) [x, y] = [y, x];
  if (rankOf(x) === rankOf(y)) return x[0] + y[0];
  return x[0] + y[0] + (suitOf(x) === suitOf(y) ? 's' : 'o');
}
export const classOf = (a, b) => CLASS_INDEX.get(classKey(a, b));

/** Share of all 1,326 starting combos a set of class weights (0..1 each) covers. */
export function rangeShare(w) { let s = 0; for (const c of CLASSES) s += (w[c.i] || 0) * c.combos; return s / 1326; }

const R = (ch) => RANKS.indexOf(ch);
/**
 * Standard range text to class weights: "TT+, A3s+, K9s+, K7s, AJo+, KQo, 76s-54s, 22-55, AK".
 * Returns a Float64Array(169) of 0/1.
 */
export function parseRange(text) {
  const w = new Float64Array(169);
  const set = (key) => { const i = CLASS_INDEX.get(key); if (i == null) throw new Error(`bad hand ${key}`); w[i] = 1; };
  for (const raw of text.split(',').map((s) => s.trim()).filter(Boolean)) {
    const m = raw.match(/^([2-9TJQKA])([2-9TJQKA])([so]?)(\+?)(?:-([2-9TJQKA])([2-9TJQKA])([so]?))?$/);
    if (!m) throw new Error(`bad range token ${raw}`);
    const [, a, b, t, plus, a2, b2] = m;
    const kinds = t ? [t] : ['s', 'o'];
    if (a === b) { // pairs
      const lo = R(a), hi = plus ? 12 : a2 ? Math.max(R(a2), lo) : lo, from = a2 ? Math.min(R(a2), lo) : lo;
      for (let r = from; r <= hi; r++) set(RANKS[r] + RANKS[r]);
      continue;
    }
    const top = R(a); let lo = R(b), hi2 = lo;
    if (plus) hi2 = top - 1; else if (a2) { if (a2 === a) { hi2 = Math.max(R(b2), lo); lo = Math.min(R(b2), lo); } else { // connectors run "76s-54s"
      const gap = R(a) - R(b); for (let x = Math.min(R(a), R(a2)); x <= Math.max(R(a), R(a2)); x++) for (const k of kinds) set(RANKS[x] + RANKS[x - gap] + k); continue; } }
    for (let r = lo; r <= hi2; r++) for (const k of kinds) set(RANKS[top] + RANKS[r] + k);
  }
  return w;
}
