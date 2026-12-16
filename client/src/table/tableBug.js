// Pure helpers for the table-side hatched-bug companion (Hold'em + blackjack).
// Observe the live result, never a replay frame. Hold'em includes returned
// uncalled bets in winners, so require a share of an actual pot as well.
export function partnerResult(view) {
  const blackjack = view?.mySeat != null;
  const seat = blackjack ? view.mySeat : view?.me?.seat;
  const player = view?.seats?.[seat];
  const id = blackjack ? player?.id : player?.playerId;
  if (!id || !Number.isInteger(seat) || player.bot || !showTableBug(player.bug)) return null;
  const number = (blackjack ? view.last?.no : view.lastHand?.number) ?? 0;
  const won = blackjack
    ? player.me && view.last?.results?.some(r => r.seat === seat && r.net > 0 && (r.out === 'win' || r.out === 'blackjack'))
    : view.lastHand?.winners?.some(w => w.seat === seat && w.playerId === id && w.amount > 0)
      && view.lastHand.pots?.some(p => !p.uncalled && p.winners?.includes(seat));
  return {
    owner: [view.code, seat, id].join('/'), number, blackjack,
    celebrate: !!won && !player.bug.fainted && !view.gagsOff && !view.noGags,
  };
}

// The first snapshot establishes a baseline, even on reload. A delayed
// showdown or deal consumes the win only once its last card is visible.
export function followPartnerWins() {
  let owner, seen;
  return (result, busy, allowed) => {
    if (!result || result.owner !== owner) {
      owner = result?.owner;
      seen = result?.number;
      return null;
    }
    if (result.number <= seen) return null;
    if (result.celebrate && allowed !== false && (busy || allowed == null)) return null;
    seen = result.number;
    return result.celebrate && allowed ? owner + '/' + seen : null;
  };
}

export const MASSAGE_MIN_MS = 20_000;
export const MASSAGE_MAX_MS = 45_000;
export const MASSAGE_ANIM_MS = 3_600;
export const MASSAGE_RETRY_MS = 4_000;

export function showTableBug(bug) {
  return !!(bug && bug.species);
}

/** No massages while the viewer has an action prompt, during a showdown/deal reveal, or when motion is reduced. */
export function canStartMassage({ reduced = false, myAction = false, busy = false } = {}) {
  return !reduced && !myAction && !busy;
}

export function nextMassageDelay(rand = Math.random) {
  const span = MASSAGE_MAX_MS - MASSAGE_MIN_MS;
  const t = typeof rand === 'function' ? rand() : Number(rand);
  const u = Number.isFinite(t) ? Math.min(1, Math.max(0, t)) : 0;
  return MASSAGE_MIN_MS + Math.min(span, Math.floor(u * (span + 1)));
}

/** First wait, staggered by seat so neighbouring bugs are not in lockstep. */
export function initialMassageDelay(playerId, rand = Math.random) {
  const s = String(playerId || '');
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  const span = MASSAGE_MAX_MS - MASSAGE_MIN_MS;
  return MASSAGE_MIN_MS + (h % (span + 1) + Math.floor((typeof rand === 'function' ? rand() : 0) * 1_000)) % (span + 1);
}
