// After a big-pot cutscene for a hand that went to showdown, the showdown result follows the animation, so everyone
// still sees the hands that were shown. Pure helpers, shared by the table page and the tests.
import { evaluate5, compareScores } from '../../../server/engine/evaluator.js';

/**
 * The showdown record to play after a big-pot show, or null.
 * Only a showdown record for the same hand qualifies: a fold win has no shown hands, so nothing follows it.
 * The record is returned as the server sent it; its reveals only ever hold seats that reached showdown.
 */
export function showdownAfterBig(big, showdown) {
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

/** Beat sheet (ms from the start). The whole reveal lands inside ~3.2 s, whatever the number of hands. */
export function payoffBeats(n) {
  const count = Math.max(1, n);
  const start = 250;
  const stagger = Math.min(420, Math.floor(1500 / count));
  const lastFlip = start + (count - 1) * stagger;
  const stamp = lastFlip + 520;
  const pot = stamp + 380;
  const end = Math.min(3500, pot + 850);
  return { start, stagger, stamp, pot, end, flipAt: Array.from({ length: count }, (_, i) => start + i * stagger) };
}

/** How the payoff feels for this viewer: 'win' if they won the main pot, 'lose' if they showed and lost, else 'watch'. */
export function payoffMood(sd, myId) {
  if (!myId) return 'watch';
  const win = mainWinnerSeats(sd);
  const mine = (sd?.reveals || []).find((r) => r.playerId === myId);
  if (!mine) return 'watch';
  return win.has(mine.seat) ? 'win' : 'lose';
}
