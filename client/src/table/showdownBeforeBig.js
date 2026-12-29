// Before a big-pot cutscene for a hand that went to showdown, the showdown result plays first, so everyone
// still sees the hands that were shown. Pure helpers, shared by the table page and the tests.
import { evaluate5, compareScores } from '../../../server/engine/evaluator.js';

/**
 * The showdown record to play before a big-pot show, or null.
 * Only a showdown record for the same hand qualifies: a fold win has no shown hands, so its cutscene starts at once.
 * The record is returned as the server sent it; its reveals only ever hold seats that reached showdown.
 */
export function showdownBeforeBig(big, showdown) {
  if (!big || big.endedBy === 'fold') return null;
  if (!showdown || showdown.kind !== 'showdown' || showdown.number !== big.number) return null;
  if (!Array.isArray(showdown.reveals) || !showdown.reveals.length) return null;
  return showdown;
}

/** Seats that won the main pot (the first pot that was actually contested). */
export function mainWinnerSeats(sd) {
  const pots = (sd?.pots || []).filter((p) => !p.uncalled);
  const main = pots[0] || sd?.pots?.[0];
  return new Set((main?.winners || []).map((w) => w.seat));
}

/**
 * Reveal order for the payoff: the losing shown hands first, weakest first, then the winner's hand last.
 * A split pot puts every winner last, in showdown order. Only hands in sd.reveals are ever returned.
 */
export function payoffOrder(sd) {
  const reveals = (sd?.reveals || []).filter((r) => Array.isArray(r.cards) && r.cards.length === 2);
  const win = mainWinnerSeats(sd);
  const score = (r) => (r.best?.length === 5 ? evaluate5(r.best) : null);
  const losers = reveals.filter((r) => !win.has(r.seat)).map((r, i) => ({ r, i, s: score(r) }));
  losers.sort((a, b) => {
    if (a.s && b.s) { const c = compareScores(a.s, b.s); if (c) return c; }
    return a.i - b.i;
  });
  return [...losers.map((x) => x.r), ...reveals.filter((r) => win.has(r.seat))];
}

export const PAYOFF_HOLD_MS = 1000;
/** Reduced motion shows the whole result at once and holds it still, long enough to read every hand. */
export const PAYOFF_REDUCED_MS = 3000;
export const PAYOFF_FADE_MS = 400;

/** Beat sheet (ms from the start). The reveal takes 3.4 s for any number of hands, then holds before the cutscene. */
export function payoffBeats(n) {
  const count = Math.max(1, n);
  const start0 = 250;
  const stagger0 = Math.min(500, Math.floor(1700 / count));
  const last = start0 + (count - 1) * stagger0;
  const stamp0 = last + 520;
  const pot0 = stamp0 + 380;
  const end0 = pot0 + 850;
  const end = 3400;
  const k = end / end0;
  const at = (x) => Math.round(x * k);
  const flipAt = Array.from({ length: count }, (_, i) => at(start0 + i * stagger0));
  return { start: flipAt[0], stagger: at(stagger0), stamp: at(stamp0), pot: at(pot0), end, handoff: end + PAYOFF_HOLD_MS, flipAt };
}

/** Reduced motion: the static result from the first moment, then the cutscene. */
export function payoffHandoff(beats, reduced) {
  return reduced ? PAYOFF_REDUCED_MS : beats.handoff;
}

/** How the payoff feels for this viewer: 'win' if they won the main pot, 'lose' if they showed and lost, else 'watch'. */
export function payoffMood(sd, myId) {
  if (!myId) return 'watch';
  const win = mainWinnerSeats(sd);
  const mine = (sd?.reveals || []).find((r) => r.playerId === myId);
  if (!mine) return 'watch';
  return win.has(mine.seat) ? 'win' : 'lose';
}
