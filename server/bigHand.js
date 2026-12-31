// Big Hold'em pots get an unskippable 3D cutscene (client/src/table/bighand). Pure helpers, shared with the client.
// Thresholds are dollar amounts of the contested pot: over $1,000 plays a first-tier show (top30, 6 scenes) and
// $5,000+ plays a top-tier show (top5, 4 scenes), at any stakes and on every poker table type.
// Tyler, Dec 31, 2026: "Make that change apply to all big hand animations.
/**
 * On: live tables record and send big hands, so everyone at the table sees the cutscene. The back office
 * Big Hands preview works either way. Approved by Tyler on Dec 26, 2026 after watching the scenes.
 */
export const LIVE_TABLE_BIG_HANDS_OPEN = true;
/** First tier (top30): contested pot over $1,000 ($1,000 exactly does not qualify), at any stakes. */
export const BIG_POT_DOLLARS = 1000;
/** Top tier (top5): contested pot of $5,000 or more, at any stakes. */
export const MEGA_POT_DOLLARS = 5000;
/** Retired in v296: kept for reference only. Big-hand animations no longer require a minimum big blind. */
export const MIN_BIG_BLIND = 20;
/** A table keeps its latest big hand this long, so anyone who opens it soon after still has to watch. */
export const BIG_HAND_TTL_MS = 24 * 60 * 60 * 1000;
/**
 * Off: the six new big-win parodies are preview-only in the back office Big Hands tab. Live fold wins keep
 * the three retreat scenes from v280, and a fold win over $9,000 does not switch to Power Level.
 * On (since v296, approved by Tyler on Dec 31, 2026): the five new rotation scenes join live fold selection, and a fold win over $9,000 plays Power Level.
 */
export const BIG_WIN_PARODIES_LIVE = true;
/**
 * On: live tables play a bowling-alley split-pot parody cutscene when a showdown pot bigger than $1,000
 * splits between exactly 2 or exactly 3 winners, at any stakes and on every poker table type (cash, private,
 * tourney and bot practice tables all run this engine). $1,000 exactly does not qualify. Splits of 4+ ways get
 * no animation for now. Tyler, Dec 31, 2026: "any hand bigger than $1000 regardless of type of game".
 */
export const SPLIT_POT_PARODIES_LIVE = true;

/**
 * Hands won because everyone else folded, with a contested pot of $1,000 or more ($1,000 exactly counts, same
 * threshold as BIG_POT_DOLLARS) and at $10/$20 and up, play one of these fold comedies instead of the
 * showdown scenes. Showdowns keep the scenes above, untouched.
 */
export const FOLD_SCENES = [
  { id: 'french-retreat', title: 'STRATEGIC WITHDRAWAL', ms: 8000 },
  { id: 'orc-flight', title: 'THE ORCS HAVE FLED', ms: 8000 },
  { id: 'saloon-getaway', title: 'YELLOW-BELLIED GETAWAY', ms: 8000 },
  { id: 'curb-stomp', title: 'CURB STOMP', ms: 8500 },
  { id: 'wall-giant', title: 'THE WALL GIANT', ms: 8500 },
  { id: 'haunted-hotel', title: 'HAUNTED HOTEL', ms: 10500 },
  { id: 'dinner-guest', title: 'DINNER GUEST', ms: 8500 },
  { id: 'should-have-folded', title: "SHOULD'VE FOLDED", ms: 8500 },
];

/**
 * A fold win with a contested pot OVER $9,000 (exactly $9,000 still rotates) plays this power-up instead of the
 * rotation pick. Showdowns keep their own tier scenes, however big the pot, as they always have.
 */
export const POWER_POT_DOLLARS = 9000;
export const POWER_SCENE = { id: 'power-level', title: 'POWER LEVEL', ms: 8500 };

/** 2-way split-pot bowling-alley parodies (7 scenes, 3–5s each, unskippable). */
export const SPLIT2_SCENES = [
  { id: 'mib-split', title: 'MEN IN BLACK', ms: 4600, ways: 2 },
  { id: 'dumb-dumber-split', title: 'DUMB & DUMBER', ms: 4800, ways: 2 },
  { id: 'step-brothers-split', title: 'STEP BROTHERS', ms: 4800, ways: 2 },
  { id: 'waynes-world-split', title: "WAYNE'S WORLD", ms: 4800, ways: 2 },
  { id: 'thelma-louise-split', title: 'THELMA & LOUISE', ms: 4600, ways: 2 },
  { id: 'lethal-weapon-split', title: 'LETHAL WEAPON', ms: 4600, ways: 2 },
  { id: 'cheech-chong-split', title: 'VAN SPLIT', ms: 4800, ways: 2 },
];

/** 3-way split-pot bowling-alley parodies (3 scenes, 3–5s each, unskippable). */
export const SPLIT3_SCENES = [
  { id: 'three-amigos-split', title: 'THREE AMIGOS', ms: 4800, ways: 3 },
  { id: 'three-stooges-split', title: 'THREE STOOGES', ms: 4800, ways: 3 },
  { id: 'ghostbusters-split', title: 'GHOSTBUSTERS', ms: 5000, ways: 3 },
];

/** All 10 split-pot parodies. */
export const SPLIT_SCENES = [...SPLIT2_SCENES, ...SPLIT3_SCENES];

export const SCENES = {
  top30: [
    { id: 'spartan-teabag', title: 'SPARTAN TEABAG', ms: 7500 },
    { id: 'chair-drop', title: 'FROM THE TOP ROPE', ms: 7500 },
    { id: 'pack-watch', title: 'PACK WATCH', ms: 7500 },
    { id: 'sun-catapult', title: 'LAUNCHED INTO THE SUN', ms: 7500 },
    { id: 'gavel-smash', title: 'BANKRUPTCY COURT', ms: 7500 },
    { id: 'ufo-abduct', title: 'ABDUCTED', ms: 7500 },
  ],
  top5: [
    { id: 'legendary-teabag', title: 'LEGENDARY TEABAG', ms: 14500 },
    { id: 'orbital-laser', title: 'ORBITAL STRIKE', ms: 14000 },
    { id: 'monster-truck', title: 'MONSTER TRUCK CRUSH', ms: 13500 },
    { id: 'tpose-ascension', title: 'GOD MODE ASCENSION', ms: 13500 },
  ],
};

/** Chips actually fought over: everything won, minus the top bet nobody else matched. */
export function contestedPot(winners, contributed) {
  const won = (winners || []).reduce((a, w) => a + (w.amount || 0), 0);
  const [a = 0, b = 0] = Object.values(contributed || {}).sort((x, y) => y - x);
  return Math.max(0, won - Math.max(0, a - b));
}

/** Retired in v296: every stakes level is allowed a live cutscene. */
export function stakesAllowBigHand(bb) {
  return Number(bb) > 0;
}

/** True if sceneId is one of the 10 split-pot parody scenes. */
export function isSplitScene(sceneId) {
  return SPLIT_SCENES.some((s) => s.id === sceneId);
}

/** Split-pot parody pool for an exact winner count (2 or 3), or null when gated off or 4+ ways. */
export function splitPoolFor(ways, live = SPLIT_POT_PARODIES_LIVE) {
  if (!live) return null;
  if (ways === 2) return SPLIT2_SCENES;
  if (ways === 3) return SPLIT3_SCENES;
  return null;
}

/** Pick a random split-pot parody for 2 or 3 winners, avoiding repeating the last one shown at that table. */
export function pickSplitScene(ways, tableCode, handNo, { live = SPLIT_POT_PARODIES_LIVE, lastSceneId = null, random = Math.random } = {}) {
  const pool = splitPoolFor(ways, live);
  if (!pool) return null;
  const choices = lastSceneId && pool.length > 1 ? pool.filter((s) => s.id !== lastSceneId) : pool;
  const r = Math.min(0.999999999, Math.max(0, Number(random())));
  return choices[Math.floor(r * choices.length)];
}

/** Resolve the split-pot parody scene for a recorded big hand, or null if it does not qualify. */
export function splitSceneFor(big, tableCode = '', { live = SPLIT_POT_PARODIES_LIVE, lastSceneId = null, random = null } = {}) {
  if (!live || !big || big.endedBy === 'fold') return null;
  // Splits: strictly bigger than $1,000, at any stakes. Other big-hand scenes keep their own thresholds.
  if (big.pot != null && !(big.pot > BIG_POT_DOLLARS)) return null;
  const ways = Array.isArray(big.winners) ? big.winners.length : 0;
  const pool = splitPoolFor(ways, live);
  if (!pool) return null;
  if (big.splitSceneId) {
    const chosen = pool.find((s) => s.id === big.splitSceneId);
    if (chosen) return chosen;
  }
  const avoid = lastSceneId ?? big.lastSplitSceneId ?? null;
  if (random) return pickSplitScene(ways, tableCode, big.number, { live, lastSceneId: avoid, random });
  const choices = avoid && pool.length > 1 ? pool.filter((s) => s.id !== avoid) : pool;
  let h = 2166136261;
  for (const c of `split:${ways}:${String(tableCode).toUpperCase()}#${big.number}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return choices[(h >>> 0) % choices.length];
}

/** The three retreat scenes live fold wins used before the new parodies. */
const RETREAT_FOLD_SCENES = FOLD_SCENES.slice(0, 3);

/** Fold scenes live tables may pick. The back office still lists every entry in FOLD_SCENES. */
export function liveFoldScenes(live = BIG_WIN_PARODIES_LIVE) {
  return live ? FOLD_SCENES : RETREAT_FOLD_SCENES;
}

/** Same table + hand always gives the same fold scene, on every screen. Salted so it is not tied to the showdown pick. */
export function pickFoldScene(tableCode, handNo, live = BIG_WIN_PARODIES_LIVE) {
  let h = 2166136261;
  for (const c of 'fold:' + String(tableCode).toUpperCase() + '#' + handNo) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  const pool = liveFoldScenes(live);
  return pool[(h >>> 0) % pool.length];
}

/** The scene a recorded big hand plays: fold wins get a retreat comedy, 2/3-way splits get a split parody, other showdowns keep their tier scene. */
export function sceneFor(big, tableCode, live = BIG_WIN_PARODIES_LIVE, splitLive = SPLIT_POT_PARODIES_LIVE) {
  if (big && big.endedBy === 'fold') {
    if (live && big.pot > POWER_POT_DOLLARS) return POWER_SCENE;
    return pickFoldScene(tableCode, big.number, live);
  }
  if (big && splitLive && Array.isArray(big.winners) && (big.winners.length === 2 || big.winners.length === 3)) {
    const split = splitSceneFor(big, tableCode, { live: splitLive });
    if (split) return split;
  }
  return pickScene(big.tier, tableCode, big.number);
}

/** True for a recorded 2- or 3-way showdown split with a contested pot bigger than $1,000 (any stakes). */
export function splitQualifies(big, live = SPLIT_POT_PARODIES_LIVE) {
  if (!live || !big || big.endedBy === 'fold') return false;
  const ways = Array.isArray(big.winners) ? big.winners.length : 0;
  return (ways === 2 || ways === 3) && Number(big.pot) > BIG_POT_DOLLARS;
}

/** Whether a stored big hand is sent to the table: it meets the normal tier rules, or it is a qualifying split. */
export function bigHandVisible(big, splitLive = SPLIT_POT_PARODIES_LIVE) {
  if (!big) return false;
  return Boolean(tierFor(big.pot, big.bb)) || splitQualifies(big, splitLive);
}

/** Tier for a contested pot in dollars, or null. Any stakes; the pot must be strictly bigger than $1,000. */
export function tierFor(pot, bb) {
  if (!(bb > 0)) return null;
  return pot >= MEGA_POT_DOLLARS ? 'top5' : pot > BIG_POT_DOLLARS ? 'top30' : null;
}

/** Same table + hand always gives the same scene, on every screen. */
export function pickScene(tier, tableCode, handNo) {
  const pool = SCENES[tier];
  if (!pool) return null;
  let h = 2166136261;
  for (const c of `${String(tableCode).toUpperCase()}#${handNo}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h ^= h >>> 15; h = Math.imul(h, 2246822507); h ^= h >>> 13;
  return pool[(h >>> 0) % pool.length];
}

/**
 * The public record of a big hand, or null. result is the engine's {winners, pots, shown}. No cards in here.
 * Winners are whoever took contested chips (an unmatched bet coming back is not a win). Losers are everyone who
 * put chips in and didn't win, showdown players first; if there are none, the rest of the seats take the roast.
 */
export function bigHandRecord({
  number, bb, result, contributed, seats, endedAt, endedBy = 'showdown',
  tableCode = '', lastSplitSceneId = null, splitLive = SPLIT_POT_PARODIES_LIVE, random = Math.random,
}) {
  const pot = contestedPot(result.winners, contributed);
  const tier = tierFor(pot, bb);
  const contested = new Set((result.pots || []).filter((p) => !p.uncalled).flatMap((p) => p.winners));
  const [top = 0, next = 0] = Object.values(contributed || {}).sort((x, y) => y - x);
  const winners = result.winners.filter((w) => !contested.size || contested.has(w.seat)).map((w) => {
    const back = contributed?.[w.playerId] === top ? top - next : 0; // their unmatched bet coming home
    return { playerId: w.playerId, name: w.name, amount: Math.max(0, w.amount - back) };
  });
  const mode = endedBy === 'fold' ? 'fold' : 'showdown';
  // A 2- or 3-way showdown split bigger than $1,000 qualifies at any stakes, even when the normal tier does not.
  const splitQualifiesHere = splitLive && mode === 'showdown' && (winners.length === 2 || winners.length === 3) && pot > BIG_POT_DOLLARS;
  if (!tier && !splitQualifiesHere) return null;
  // Splits of 4 or more ways get no animation for now.
  if (mode === 'showdown' && winners.length >= 4) return null;
  const won = new Set(winners.map((w) => w.playerId));
  const nameOf = new Map((seats || []).filter(Boolean).map((s) => [s.playerId, s.name]));
  const shownIds = new Set(Object.entries(result.shown || {}).map(([seat, s]) => s.playerId || seats?.[seat]?.playerId));
  let losers = Object.entries(contributed || {}).filter(([id, amt]) => amt > 0 && !won.has(id) && nameOf.has(id))
    .sort(([a, x], [b, y]) => (shownIds.has(b) - shownIds.has(a)) || y - x)
    .map(([id]) => ({ playerId: id, name: nameOf.get(id) }));
  // Skipped-preflop blinds are dead money, so a player can lose chips without a "contribution": add anyone who showed.
  for (const id of shownIds) if (id && !won.has(id) && nameOf.has(id) && !losers.some((l) => l.playerId === id)) losers.push({ playerId: id, name: nameOf.get(id) });
  if (!losers.length) losers = [...nameOf].filter(([id]) => !won.has(id)).map(([id, name]) => ({ playerId: id, name }));
  const splitScene = splitQualifiesHere
    ? pickSplitScene(winners.length, tableCode, number, { live: splitLive, lastSceneId: lastSplitSceneId, random })
    : null;
  const rec = { number, endedAt, tier: tier || 'top30', pot, bb, winners, losers, endedBy: mode };
  if (splitScene) rec.splitSceneId = splitScene.id;
  return rec;
}
