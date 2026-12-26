// Big Hold'em pots get an unskippable bowling-alley show (client/src/table/bighand). Pure helpers, shared with the client.
// Thresholds are contested pot ÷ that hand's big blind, from 840 real hands at human tables (Nov 14 – Dec 26 2026):
// 70th percentile 35.5 BB, 95th percentile 205 BB.
export const BIG_POT_BB = 35;
export const MEGA_POT_BB = 200;
/** A table keeps its latest big hand this long, so anyone who opens it soon after still has to watch. */
export const BIG_HAND_TTL_MS = 24 * 60 * 60 * 1000;

export const SCENES = {
  top30: [
    { id: 'spartan-teabag', title: 'SPARTAN STRIKE', ms: 7000 },
    { id: 'wrecking-ball', title: '7-10 SPLIT WRECKING BALL', ms: 7000 },
    { id: 'pinsetter-sweep', title: 'GUTTER SWEEP & TRASH COMPACTOR', ms: 7000 },
    { id: 'human-pins', title: 'FLAMING SKULL STRIKE', ms: 7000 },
    { id: 'bumper-babies', title: 'BUMPER-LANE ROAST', ms: 7000 },
    { id: 'trophy-champagne', title: 'ALLEY TROPHY PEDESTAL', ms: 7000 },
    { id: 'luchador-drop', title: 'SCOREBOARD BODY SLAM', ms: 7000 },
  ],
  top5: [
    { id: 'spartan-teabag-300', title: 'LEGENDARY 300 TEABAG', ms: 14000 },
    { id: 'cosmic-300', title: 'COSMIC 300 STRIKE', ms: 13500 },
    { id: 'ball-return-parade', title: 'BALL RETURN & LANE-OILER PARADE', ms: 13000 },
    { id: 'monster-truck-lane', title: 'LANE 13 MONSTER TRUCK', ms: 14000 },
  ],
};

/** Chips actually fought over: everything won, minus the top bet nobody else matched. */
export function contestedPot(winners, contributed) {
  const won = (winners || []).reduce((a, w) => a + (w.amount || 0), 0);
  const [a = 0, b = 0] = Object.values(contributed || {}).sort((x, y) => y - x);
  return Math.max(0, won - Math.max(0, a - b));
}

export function tierFor(pot, bb) {
  if (!(bb > 0)) return null;
  const x = pot / bb;
  return x >= MEGA_POT_BB ? 'top5' : x >= BIG_POT_BB ? 'top30' : null;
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
export function bigHandRecord({ number, bb, result, contributed, seats, endedAt }) {
  const pot = contestedPot(result.winners, contributed);
  const tier = tierFor(pot, bb);
  if (!tier) return null;
  const contested = new Set((result.pots || []).filter((p) => !p.uncalled).flatMap((p) => p.winners));
  const [top = 0, next = 0] = Object.values(contributed || {}).sort((x, y) => y - x);
  const winners = result.winners.filter((w) => !contested.size || contested.has(w.seat)).map((w) => {
    const back = contributed?.[w.playerId] === top ? top - next : 0; // their unmatched bet coming home
    return { playerId: w.playerId, name: w.name, amount: Math.max(0, w.amount - back) };
  });
  const won = new Set(winners.map((w) => w.playerId));
  const nameOf = new Map((seats || []).filter(Boolean).map((s) => [s.playerId, s.name]));
  const shownIds = new Set(Object.entries(result.shown || {}).map(([seat, s]) => s.playerId || seats?.[seat]?.playerId));
  let losers = Object.entries(contributed || {}).filter(([id, amt]) => amt > 0 && !won.has(id) && nameOf.has(id))
    .sort(([a, x], [b, y]) => (shownIds.has(b) - shownIds.has(a)) || y - x)
    .map(([id]) => ({ playerId: id, name: nameOf.get(id) }));
  // Skipped-preflop blinds are dead money, so a player can lose chips without a "contribution": add anyone who showed.
  for (const id of shownIds) if (id && !won.has(id) && nameOf.has(id) && !losers.some((l) => l.playerId === id)) losers.push({ playerId: id, name: nameOf.get(id) });
  if (!losers.length) losers = [...nameOf].filter(([id]) => !won.has(id)).map(([id, name]) => ({ playerId: id, name }));
  return { number, endedAt, tier, pot, bb, winners, losers };
}
