// Calhoun's read on the other players: who folds, who calls, and what they call with. Pure and server-side; it never
// sees anybody's real cards. Opponents are dealt random cards in a simulation and then behave like sensible players:
//   - preflop, a player calls a bet only with a hand in the top slice of starting hands, and how wide that slice is
//     depends on the price they're getting (calling 1 more chip into a big pot: almost anything; calling a big
//     shove: only good hands). Hands are ranked by the Chen formula, a standard way to order the 169 starting hands.
//   - after the flop, a player stays in only with a pair or better that uses their own cards.
// That gives fold equity (how often everybody folds) and equity against the hands that actually call, instead of
// equity against every opponent holding random cards as if they all call.
import { RANKS, SUITS, rankOf, suitOf } from './cards.js';
import { cardInt, score } from '../bots/eval.js';
import { bestHand, CATEGORY } from './evaluator.js';

const FULL = []; for (const s of SUITS) for (const r of RANKS) FULL.push(r + s);

/** Chen formula score for a starting hand (higher is better; AA = 20, 72o = -1). */
export function chen(a, b) {
  const pts = (r) => (r === 14 ? 10 : r === 13 ? 8 : r === 12 ? 7 : r === 11 ? 6 : r / 2);
  let hi = rankOf(a), lo = rankOf(b); if (lo > hi) [hi, lo] = [lo, hi];
  if (hi === lo) return Math.max(5, pts(hi) * 2);
  let s = pts(hi);
  if (suitOf(a) === suitOf(b)) s += 2;
  const gap = hi - lo - 1;
  s -= gap === 0 ? 0 : gap === 1 ? 1 : gap === 2 ? 2 : gap === 3 ? 4 : 5;
  if (gap <= 1 && hi < 12) s += 1;
  return Math.ceil(s);
}

// 169 classes ranked best-first; each class's percentile = share of the 1,326 combos that rank above it.
const CLASSES = [];
for (let i = 12; i >= 0; i--) for (let j = i; j >= 0; j--) {
  const hi = RANKS[i], lo = RANKS[j];
  if (i === j) CLASSES.push({ key: hi + lo, combos: 6, s: chen(hi + 's', lo + 'h'), hiR: i, loR: j, suited: false });
  else {
    CLASSES.push({ key: `${hi}${lo}s`, combos: 4, s: chen(hi + 's', lo + 's'), hiR: i, loR: j, suited: true });
    CLASSES.push({ key: `${hi}${lo}o`, combos: 12, s: chen(hi + 's', lo + 'h'), hiR: i, loR: j, suited: false });
  }
}
CLASSES.sort((x, y) => y.s - x.s || (x.combos === 6 ? -1 : 0) - (y.combos === 6 ? -1 : 0) || y.hiR - x.hiR || y.loR - x.loR || (y.suited ? 1 : 0) - (x.suited ? 1 : 0));
const PCT = new Map(); { let acc = 0; for (const c of CLASSES) { PCT.set(c.key, acc / 1326); acc += c.combos; } }
const keyOf = (a, b) => { let x = a, y = b; if (rankOf(y) > rankOf(x)) [x, y] = [y, x]; return rankOf(x) === rankOf(y) ? x[0] + y[0] : x[0] + y[0] + (suitOf(x) === suitOf(y) ? 's' : 'o'); };
/** Share of all starting hands that rank above this one: AA 0.00, QTs about 0.15, 72o near 1.00. */
export const handPct = (a, b) => PCT.get(keyOf(a, b));

/**
 * How wide a player calls (top share of hands) when it costs `cost` to stay in a pot that will hold `potAfter`
 * (everything already in plus your bet) before they put their chips in. Cheap calls into big pots are wide.
 *   price 15% (1 chip into 6): about 97% of hands; 31% (a 3 BB shove): about 62%; 44% (a 10 BB shove): about 33%.
 */
export function callWidth(cost, potAfter) {
  if (cost <= 0) return 1;
  const price = cost / (potAfter + cost);
  return Math.max(0.05, Math.min(1, 1.3 - 2.2 * price));
}
/** What a player who raised to `toBB` big blinds before you probably holds (top share of hands). */
export const raiserWidth = (toBB) => Math.max(0.04, Math.min(0.4, 0.45 - 0.05 * toBB));

function mulberry(seed) { let a = seed >>> 0; return (n) => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) % n; }; }

function partial(cards) { const n = new Map(); for (const c of cards) n.set(rankOf(c), (n.get(rankOf(c)) || 0) + 1); const v = [...n.values()].sort((a, b) => b - a); return v[0] >= 3 ? CATEGORY.TRIPS : v[0] === 2 ? (v[1] === 2 ? CATEGORY.TWO_PAIR : CATEGORY.PAIR) : CATEGORY.HIGH_CARD; }
/** After the flop: does this hand hold a pair or better that uses its own cards? */
function connects(hole, board) {
  if (board.length < 3) return true;
  const boardCat = board.length >= 5 ? bestHand(board).category : partial(board);
  return bestHand([...hole, ...board]).category > boardCat;
}

/**
 * Simulate one line (call, raise or shove) and return its value in chips compared with folding now.
 *   pot      chips already in the middle (including every bet on this street)
 *   heroAdd  chips you add with this line
 *   opps     [{ forced: bool, width: 0..1, add: chips }] one per opponent still in the hand:
 *            forced = already in for this price (they're in no matter what; `width` narrows the hands they hold),
 *            otherwise they stay in only with a hand inside `width`, and then add `add` chips.
 * Returns { ev, foldAll, eqCalled, callers, potCalled, needCalled, trials }: foldAll = how often everybody folds;
 * eqCalled = your share of the chips in the pots where at least one player is in (chip-weighted, so
 * eqCalled x potCalled - heroAdd is exactly what those hands are worth); callers = average number of players in when
 * someone is; potCalled = the average final pot then, and needCalled = the share of it you must win to break even.
 */
export function simulateLine({ hole, board = [], pot, heroAdd, opps, trials = 6000, seed = 1 }) {
  const rng = mulberry(seed);
  const used = new Set([...hole, ...board]);
  const deck = FULL.filter((c) => !used.has(c));
  const heroInts = hole.map(cardInt), boardInts = board.map(cardInt);
  const pre = board.length === 0;
  const inRange = (a, b, w) => (w >= 1 ? true : pre ? handPct(a, b) < w : connects([a, b], board)); // postflop: any width < 1 means "has a piece of it"
  let total = 0, foldAll = 0, calledN = 0, eqSum = 0, callerSum = 0, potSum = 0;
  const buf = deck.slice(), m = buf.length;
  for (let t = 0; t < trials; t++) {
    let at = 0; const ins = []; let added = 0;
    const draw = () => { const j = at + rng(m - at); const tmp = buf[at]; buf[at] = buf[j]; buf[j] = tmp; return buf[at++]; };
    for (const o of opps) {
      let a = draw(), b = draw();
      if (o.forced) {
        // already in: resample until the hand fits what they'd plausibly hold (a raiser, a bettor)
        for (let k = 0; k < 40 && !inRange(a, b, o.width); k++) { at -= 2; a = draw(); b = draw(); }
        ins.push([a, b]); added += o.add || 0;
      } else if (inRange(a, b, o.width)) { ins.push([a, b]); added += o.add || 0; }
    }
    if (!ins.length) { foldAll++; total += pot; continue; }
    const need = 5 - board.length; const full = boardInts.slice(); for (let k = 0; k < need; k++) full.push(cardInt(draw()));
    const hero = score([...heroInts, ...full]);
    let best = hero, winners = 1, heroBest = true;
    for (const [a, b] of ins) { const s = score([cardInt(a), cardInt(b), ...full]); if (s > best) { best = s; winners = 1; heroBest = false; } else if (s === best) winners++; }
    const share = heroBest ? 1 / winners : 0;
    const finalPot = pot + heroAdd + added;
    total += share * finalPot - heroAdd;
    calledN++; eqSum += share * finalPot; callerSum += ins.length; potSum += finalPot;
  }
  return { ev: total / trials, foldAll: foldAll / trials, eqCalled: potSum ? eqSum / potSum : 0, callers: calledN ? callerSum / calledN : 0, potCalled: calledN ? potSum / calledN : pot + heroAdd, needCalled: calledN ? heroAdd / (potSum / calledN) : 0, trials };
}
