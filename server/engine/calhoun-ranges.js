// Calhoun's read on the other players: who folds, who calls, and what they call with. Pure and server-side; it never
// sees anybody's real cards. Opponents are dealt random cards in a simulation and then behave like sensible players:
//   - preflop, where a solved chart covers the spot (./preflop-charts.js) a player holds exactly the chart's range:
//     the Nash push/fold calling range against a short shove, the solver's continuing range against an open or a
//     3-bet, the opener's own range once they've raised. Elsewhere they call with the top slice of starting hands,
//     wider when the price is cheap (calling 1 more chip into a big pot: almost anything; a big shove: only good
//     hands). Hands are ordered by all-in equity against one random hand (from the same offline solve).
//   - after the flop, a player stays in only with a pair or better that uses their own cards.
// That gives fold equity (how often everybody folds) and equity against the hands that actually call, instead of
// equity against every opponent holding random cards as if they all call.
import { RANKS, SUITS, rankOf } from './cards.js';
import { cardInt, score } from '../bots/eval.js';
import { bestHand, CATEGORY } from './evaluator.js';
import { classIx, STRENGTH_PCT } from './preflop-charts.js';

const FULL = []; for (const s of SUITS) for (const r of RANKS) FULL.push(r + s);

/** Share of all starting hands that rank above this one: AA 0.00, QTs about 0.16, 72o near 1.00. */
export const handPct = (a, b) => STRENGTH_PCT[classIx(a, b)];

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
 *   opps     [{ forced: bool, width: 0..1, w?: Float64Array(169), add: chips }] one per opponent still in the hand:
 *            forced = already in for this price (they're in no matter what; their range narrows the hands they hold),
 *            otherwise they stay in only with a hand in their range, and then add `add` chips. The range is `w`
 *            (a chart: how often each of the 169 classes is in it) when given, else the top `width` of hands.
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
  const inRange = (a, b, o) => {
    if (pre && o.w) { const f = o.w[classIx(a, b)]; return f >= 1 || (f > 0 && rng(1e6) < f * 1e6); }
    return o.width >= 1 ? true : pre ? handPct(a, b) < o.width : connects([a, b], board); // postflop: any width < 1 means "has a piece of it"
  };
  let total = 0, foldAll = 0, calledN = 0, eqSum = 0, callerSum = 0, potSum = 0;
  const buf = deck.slice(), m = buf.length;
  for (let t = 0; t < trials; t++) {
    let at = 0; const ins = []; let added = 0;
    const draw = () => { const j = at + rng(m - at); const tmp = buf[at]; buf[at] = buf[j]; buf[j] = tmp; return buf[at++]; };
    for (const o of opps) {
      let a = draw(), b = draw();
      if (o.forced) {
        // already in: resample until the hand fits what they'd plausibly hold (a raiser, a bettor)
        for (let k = 0; k < (o.w ? 150 : 40) && !inRange(a, b, o); k++) { at -= 2; a = draw(); b = draw(); }
        ins.push([a, b]); added += o.add || 0;
      } else if (inRange(a, b, o)) { ins.push([a, b]); added += o.add || 0; }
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
