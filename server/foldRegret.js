// Fold-regret evaluation: tells a player who folded whether their own hole cards would have beaten (or tied)
// the hands actually shown at a real showdown with a full 5-card board. Pure helpers, shared with the client.
//
// FAIRNESS CONTRACT:
// - Triggers ONLY when showdown.kind === 'showdown', showdown.board.length === 5, and at least 2 hands were
//   legitimately shown at showdown (showdown.reveals).
// - Evaluates ONLY the viewing player's own 2 hole cards + the public 5-card board against the public shown
//   hands in showdown.reveals. Mucked or unshown cards are NEVER read, used, or revealed.
// - Recorded when a live showdown ends and returned per-player by viewFor(): private to that folder.
// - Zero effect on money, pots, stacks, stats, or hand timing.
import { BIG_POT_DOLLARS } from './bigHand.js';
import { bestHand, compareScores, describeTieBreak } from './engine/evaluator.js';

/**
 * On: live tables show the fold-regret overlay (and the bookshelf parody cutscene for big pots) privately to
 * a player who folded the best hand at a real showdown. Back-office preview always works either way.
 */
export const FOLD_REGRET_LIVE = true;

/** Contested final pot (in dollars) a folded winner must beat to trigger the 3D bookshelf parody cutscene (over $1,000). */
export const FOLD_REGRET_CUTSCENE_POT = BIG_POT_DOLLARS;

/** Scene descriptor for the bowling-style Interstellar bookshelf parody. */
export const FOLD_REGRET_SCENE = { id: 'bookshelf-regret', title: "DON'T FOLD", ms: 10500 };

/**
 * Contested final pot from a showdown record (excludes any uncalled bet returned to the bettor).
 */
export function showdownContestedPot(showdown) {
  if (!showdown || !Array.isArray(showdown.pots)) return 0;
  return showdown.pots
    .filter((p) => p && !p.uncalled)
    .reduce((sum, p) => sum + (Number(p.amount) || 0), 0);
}

/**
 * Evaluate whether a folded player would have won or split against the hands legitimately shown at showdown.
 * Returns null if the hand was not a real showdown, did not deal all 5 board cards, the player did not fold,
 * the player would have lost, or the feature flag is off.
 */
export function evaluateFoldRegret({ showdown, foldedCards, playerId, live = FOLD_REGRET_LIVE }) {
  if (!live) return null;
  if (!showdown || showdown.kind !== 'showdown') return null;
  if (!Array.isArray(showdown.board) || showdown.board.length !== 5) return null;
  if (!Array.isArray(showdown.reveals) || showdown.reveals.length < 2) return null;
  if (!playerId || !Array.isArray(foldedCards) || foldedCards.length !== 2) return null;
  // Player reached showdown — they did not fold.
  if (showdown.reveals.some((r) => r && r.playerId === playerId)) return null;

  // Guard: every reveal must be a real 2-card showdown hand (never a voluntary muck peek).
  const shownEvals = [];
  for (const r of showdown.reveals) {
    if (!r || r.voluntary || !Array.isArray(r.cards) || r.cards.length !== 2) return null;
    shownEvals.push({
      playerId: r.playerId,
      name: r.name,
      cards: r.cards,
      eval: bestHand([...r.cards, ...showdown.board]),
    });
  }

  let bestShownScore = null;
  let bestShownList = [];
  for (const s of shownEvals) {
    const c = bestShownScore ? compareScores(s.eval.score, bestShownScore) : 1;
    if (c > 0) {
      bestShownScore = s.eval.score;
      bestShownList = [s];
    } else if (c === 0) {
      bestShownList.push(s);
    }
  }
  if (!bestShownScore || !bestShownList.length) return null;

  const myEval = bestHand([...foldedCards, ...showdown.board]);
  const cmp = compareScores(myEval.score, bestShownScore);
  if (cmp < 0) return null; // Would have lost — no regret.

  const pot = showdownContestedPot(showdown);
  if (!(pot > 0)) return null;

  const outcome = cmp > 0 ? 'win' : 'split';
  const shownNames = bestShownList.map((s) => s.name);
  const shownHandName = bestShownList[0].eval.name;
  const splitWays = outcome === 'split' ? bestShownList.length + 1 : 1;
  const splitEstimate = outcome === 'split' ? Math.floor(pot / splitWays) : pot;
  const why = outcome === 'win'
    ? (describeTieBreak(myEval.score, bestShownScore)?.reason || `${myEval.name} beats ${shownHandName}`)
    : `Ties ${shownNames.join(' & ')}'s ${shownHandName}`;

  return {
    handNumber: showdown.number,
    endedAt: showdown.endedAt,
    outcome,
    pot,
    splitWays,
    splitEstimate,
    foldedCards: foldedCards.slice(),
    board: showdown.board.slice(),
    handName: myEval.name,
    bestCards: myEval.cards.slice(),
    bestShown: {
      names: shownNames,
      handName: shownHandName,
    },
    why,
    cutscene: outcome === 'win' && pot > FOLD_REGRET_CUTSCENE_POT,
  };
}

/** Keep each folder's latest private results for a day, so a later hand or a reload cannot erase one they still owe. */
export const FOLD_REGRET_TTL_MS = 24 * 60 * 60 * 1000;
const FOLD_REGRET_KEEP = 5;

export function recordFoldRegrets(t, h, ctx) {
  if (!FOLD_REGRET_LIVE || !h || t.lastShowdown?.number !== h.number || t.lastShowdown.kind !== 'showdown') return;
  const saved = t.foldRegrets || {};
  for (const id of Object.keys(saved)) {
    const kept = (saved[id] || []).filter((r) => ctx.now - r.endedAt < FOLD_REGRET_TTL_MS);
    if (kept.length) saved[id] = kept; else delete saved[id];
  }
  t.seats.forEach((s, i) => {
    const p = h.players[i];
    if (!p || !p.folded || !p.hole || s?.bot) return;
    const r = evaluateFoldRegret({ showdown: t.lastShowdown, foldedCards: p.hole, playerId: p.playerId, live: FOLD_REGRET_LIVE });
    if (!r) return;
    const list = (saved[p.playerId] || []).filter((x) => x.handNumber !== r.handNumber);
    saved[p.playerId] = [...list, r].slice(-FOLD_REGRET_KEEP);
  });
  if (Object.keys(saved).length) t.foldRegrets = saved; else delete t.foldRegrets;
}

export function foldRegretsFor(t, playerId, now) {
  if (!FOLD_REGRET_LIVE || !playerId || !t.foldRegrets || !Object.prototype.hasOwnProperty.call(t.foldRegrets, playerId)) return [];
  return (t.foldRegrets[playerId] || []).filter((r) => now - r.endedAt < FOLD_REGRET_TTL_MS).map((r) => ({
    ...r, foldedCards: r.foldedCards.slice(), board: r.board.slice(), bestCards: r.bestCards.slice(),
    bestShown: { ...r.bestShown, names: r.bestShown.names.slice() },
  }));
}
