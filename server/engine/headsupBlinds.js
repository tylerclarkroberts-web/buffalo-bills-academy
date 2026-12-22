// Heads-up blind escalation for tourney tables (WSOP-style: once two players are left, the blinds climb).
//
// Only tourney tables (t.tourney) ever escalate, and only while exactly two seated players still have chips
// (stacks plus anything they have in the current pot). A tourney table starts dealing as soon as two players sit, so a
// table that opens two-handed is heads-up from its first hand; a table that had more players becomes heads-up when the
// others bust, leave or sit out of chips. The count of heads-up hands dealt so far lives on the table itself
// (t.huBlinds = { hands }), so it is saved and reloaded with the table and survives a server restart.
//
// Cadence: every HU_HANDS_PER_LEVEL heads-up hands the level goes up one step. Level 1 is the table's base blinds.
// Ladder (multiples of the base blinds): 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, then 48, 64, 96 ... (each pair x1.5, x2).
// Blinds are always whole dollars and the big blind is always twice the small blind: the small blind is the base small
// blind times the multiplier, rounded to a nice chip size (see niceSmallBlind), and never lower than the level before.
//
// Nothing here moves money beyond the blinds the engine posts; blinds are still posted with Math.min(stack, blind).

export const HU_HANDS_PER_LEVEL = 4;
export const HU_LADDER = [1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32];

const niceSteps = (v) => (v < 25 ? 1 : v < 100 ? 5 : v < 1000 ? 25 : v < 10000 ? 100 : 500);

/** Base small blind x multiplier, rounded to a nice whole-dollar chip size. */
export function niceSmallBlind(baseSmall, mult) {
  const raw = baseSmall * mult;
  if (Number.isInteger(raw)) return raw;
  const step = niceSteps(raw);
  return Math.max(baseSmall, Math.round(raw / step) * step);
}

/** Multiplier for a 1-based heads-up level. */
export function huMultiplier(level) {
  const i = Math.max(0, level - 1);
  if (i < HU_LADDER.length) return HU_LADDER[i];
  // past the listed ladder: 48, 64, 96, 128, ... (x1.5 then x2 of the previous power of two)
  const k = i - HU_LADDER.length; // 0 -> 48
  const pow = Math.floor(k / 2);
  return (k % 2 === 0 ? 48 : 64) * 2 ** pow;
}

/** Level for the N-th heads-up hand (1-based): hands 1-4 level 1, 5-8 level 2, ... */
export const huLevelForHand = (handNo) => Math.floor((Math.max(1, handNo) - 1) / HU_HANDS_PER_LEVEL) + 1;

/** Small/big blind for a 1-based heads-up level at a table with these base blinds. Never drops below the level before. */
export function huBlindsForLevel(settings, level) {
  let sb = settings.smallBlind;
  // rounding can land two levels on the same small blind (base $1: 1.5x and 2x both round to $2): step up by one chip
  // size so every level is a real raise.
  for (let l = 2; l <= level; l++) {
    let next = niceSmallBlind(settings.smallBlind, huMultiplier(l));
    if (next <= sb) next = sb + niceSteps(sb + 1);
    sb = next;
  }
  return { smallBlind: sb, bigBlind: sb * 2 };
}

const inPot = (h, i) => {
  const p = h?.players?.[i];
  return p ? (p.total || 0) + (h.blinds ? h.blinds[i] || 0 : 0) : 0;
};

/** Seated players who still have chips, including chips they have in the current pot. */
export function playersWithChips(t) {
  return t.seats.filter((s, i) => s && s.stack + inPot(t.hand, i) > 0).length;
}

/** A tourney table that is heads-up right now: exactly two seated players still have chips. */
export const isHeadsUpTourney = (t) => !!t.tourney && t.status !== 'closed' && playersWithChips(t) === 2;

/**
 * Forget the heads-up count once the table is no longer heads-up (someone busted out and won the cup, a player left,
 * a third player sat down...). Call after anything that changes who has chips. Returns true if it changed something.
 */
export function syncHeadsUp(t) {
  if (!t.huBlinds) return false;
  if (isHeadsUpTourney(t)) return false;
  delete t.huBlinds;
  return true;
}

/**
 * Called by startHand once the seats for the hand are settled. Counts this hand if the table is heads-up and returns
 * the blinds to post: { smallBlind, bigBlind, level, huHand } (level 0 = base blinds, not heads-up).
 */
export function blindsForNewHand(t) {
  const base = { smallBlind: t.settings.smallBlind, bigBlind: t.settings.bigBlind, level: 0, huHand: 0 };
  if (!isHeadsUpTourney(t)) { delete t.huBlinds; return base; }
  const hands = (t.huBlinds?.hands || 0) + 1;
  t.huBlinds = { hands };
  const level = huLevelForHand(hands);
  return { ...huBlindsForLevel(t.settings, level), level, huHand: hands };
}

/** Blinds in force for the hand being played (hands dealt before this feature have none stored: base blinds). */
export function handBlinds(t) {
  const h = t.hand;
  if (h && Number.isFinite(h.bigBlind)) return { smallBlind: h.smallBlind, bigBlind: h.bigBlind };
  return { smallBlind: t.settings.smallBlind, bigBlind: t.settings.bigBlind };
}

const nextInFor = (huHand) => HU_HANDS_PER_LEVEL - ((huHand - 1) % HU_HANDS_PER_LEVEL);

/**
 * What the table view shows. While a hand is on, the blinds that hand was dealt with; between hands, the blinds the
 * next hand will be dealt with. `handsLeft` counts the hands still to be dealt at this level, including the one on
 * (or coming next): 1 means the level goes up on the following hand. Null on anything but a tourney table.
 */
export function headsUpView(t) {
  const base = { smallBlind: t.settings.smallBlind, bigBlind: t.settings.bigBlind };
  if (!t.tourney) return null;
  const h = t.hand;
  let huHand = 0, dealt = null;
  if (h) {
    dealt = handBlinds(t);
    if (h.huLevel) huHand = h.huHand;
  } else if (isHeadsUpTourney(t)) {
    huHand = (t.huBlinds?.hands || 0) + 1;
  }
  if (!huHand) return { active: false, level: 0, ...(dealt || base), base };
  const level = huLevelForHand(huHand);
  const b = dealt || huBlindsForLevel(t.settings, level);
  return { active: true, level, huHand, smallBlind: b.smallBlind, bigBlind: b.bigBlind, handsLeft: nextInFor(huHand),
    next: huBlindsForLevel(t.settings, level + 1), base, perLevel: HU_HANDS_PER_LEVEL };
}
