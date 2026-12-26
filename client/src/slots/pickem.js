// The progressive pick-em's reveal order. The server has already decided (and paid) the tier; this only lays out a
// believable 12-tile game that always ends on the third emblem of that tier, with the others left one short.
export const PICK_TIERS = ['mini', 'major', 'grand'];
export const PICK_TILES = 12;

const shuffle = (a, rand) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

/** picks: what each tap reveals, in order. rest: what the untouched tiles turn out to hold. */
export function buildPicks(tier, rand = Math.random) {
  if (!PICK_TIERS.includes(tier)) throw new Error(`Unknown tier ${tier}`);
  const others = PICK_TIERS.filter((t) => t !== tier);
  const total = [5, 6, 7, 7][Math.floor(rand() * 4)]; // at most 7: two of each loser, then the third winner
  const losers = shuffle([others[0], others[0], others[1], others[1]], rand).slice(0, total - 3);
  const picks = [...shuffle([tier, tier, ...losers], rand), tier];
  const rest = [];
  for (const t of PICK_TIERS) for (let n = picks.filter((x) => x === t).length; n < PICK_TILES / PICK_TIERS.length; n++) rest.push(t);
  return { picks, rest: shuffle(rest, rand) };
}
