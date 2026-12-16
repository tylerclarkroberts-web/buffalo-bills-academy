import { createHash } from 'node:crypto';
import { GameError } from '../engine/game.js';

export const GUIDE_TRIPS = 5;

// Rank spares before accounting for temporary holds. Posting the most valuable
// one for trade must never let a cheaper bug take its place.
export function shaftQuote(playerId, partnerId, bugs, reason) {
  bugs.sort((a, b) => b.rare - a.rare || b.level - a.level || a.id - b.id);
  const eligible = bugs.length, count = Math.max(1, Math.floor(eligible / 2));
  const rares = bugs.filter((b) => b.rare);
  const rareCount = Math.min(count, Math.max(0, rares.length - 1));
  const ordinaryCount = count - rareCount;

  if (!rareCount) for (const b of rares) b.blocked ||= 'Your last level 10+ Rare stays.';
  const freeRares = rares.filter((b) => !b.blocked);
  if (freeRares.length < rareCount) reason ||= rares.find((b) => b.blocked && b.where !== 'partner')?.blocked || 'Free another level 10+ Rare first.';
  if (freeRares.length === rareCount) for (const b of freeRares) b.required = true;

  const ordinary = bugs.filter((b) => !b.rare && b.where !== 'partner');
  const cutoff = ordinary[ordinaryCount - 1]?.level;
  if (ordinaryCount && !cutoff) {
    reason ||= (rares.length ? 'Your last level 10+ Rare stays. ' : '') + 'Raise a spare non-Rare bug to level 10.';
  }
  for (const b of ordinary) {
    if (!ordinaryCount) b.blocked ||= 'Surplus Rares go first.';
    else if (b.level < cutoff) b.blocked ||= 'Higher levels go first.';
    else if (b.level > cutoff && b.blocked) reason ||= b.blocked;
  }
  const free = ordinary.filter((b) => !b.blocked);
  if (free.length < ordinaryCount) reason ||= ordinary.find((b) => b.level === cutoff && b.blocked)?.blocked || 'Free another level 10+ spare first.';
  for (const b of free) b.required = b.level > cutoff || free.length === ordinaryCount;

  // A roster fingerprint, not authorization. At the final step the server
  // computes it again and checks every selection against that fresh quote.
  const token = createHash('sha256').update(JSON.stringify([playerId, partnerId, bugs, count, rareCount, reason])).digest('base64url');
  return { paid: false, count, eligible, rareCount, bugs, reason, token, guideGoal: GUIDE_TRIPS };
}

function checkQuote(quote, body) {
  if (quote.paid) throw new GameError('The shaft is already open.', 409);
  if (quote.reason) throw new GameError(quote.reason, 409);
  if (body?.token !== quote.token) throw new GameError('Your Barn changed. Review the offering again.', 409);
}

// Saying no is a choice only when this miner could actually pay, with
// this exact scout. As with payment, never trust trip counts from the UI.
export function checkRefusal(quote, body) {
  checkQuote(quote, body);
  const scout = quote.bugs.find(b => b.id === body.scout);
  if (!scout || scout.blocked || !Number.isSafeInteger(scout.trips) || scout.trips < GUIDE_TRIPS) {
    throw new GameError('Return with the scout who helped you fill ' + GUIDE_TRIPS + ' buckets in Shaft 7.', 409);
  }
  return scout;
}

export function checkOffering(quote, body) {
  checkQuote(quote, body);
  const ids = body.bugs;
  if (!Array.isArray(ids) || ids.length !== quote.count || ids.some((id) => !Number.isSafeInteger(id)) || new Set(ids).size !== quote.count) {
    throw new GameError('Choose exactly the bugs the pyramid asks for.');
  }
  const byId = new Map(quote.bugs.map((b) => [b.id, b]));
  const chosen = ids.map((id) => byId.get(id));
  if (chosen.some((b) => !b || b.blocked)) throw new GameError('One of those bugs cannot be offered.', 409);
  if (chosen.filter((b) => b.rare).length !== quote.rareCount || quote.bugs.some((b) => b.required && !ids.includes(b.id))) {
    throw new GameError('Surplus Rares first, then your highest-level spares.', 409);
  }
  // Recheck the very same scout among the losses. A second, untravelled
  // spare of equal rank can't take its place once the ceremony begins.
  if (!chosen.some(b => b.id === body.scout && b.trips >= GUIDE_TRIPS)) {
    throw new GameError('Include the scout who helped you fill ' + GUIDE_TRIPS + ' buckets in Shaft 7.', 409);
  }
  return chosen;
}
