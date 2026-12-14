// Keep the three unique Shaft 7 legends first, then Legendary Relics.
// All other tiers follow printed card numbers, independent of origin.
import { ROSTER } from '../../../server/engine/creatures.js';
import { isValleySpecies, RARITY } from '../../../server/engine/bug-types.js';
import { collectionRarity } from '../../../server/valley/catalog.js';

const LEGEND_RANK = { megachile: 0, meganeura: 1, dryococelus: 2 };
const rank = (bug) => LEGEND_RANK[bug.id] ?? 99;

/** The roster, rarest first. Each bug keeps its card number (`no`, from 1). */
export const DEX_ORDER = ROSTER.map((bug, i) => ({
  bug, no: i + 1, rarity: collectionRarity(bug.id), relic: isValleySpecies(bug.id),
}))
  .sort((a, b) => b.rarity - a.rarity || rank(a.bug) - rank(b.bug) || a.no - b.no);

/** The same, in tiers for the dividers: [{ rarity, name, mark, bugs }], Legendary first. */
export const DEX_TIERS = [4, 3, 2, 1].map((rarity) => ({ rarity, ...RARITY[rarity], bugs: DEX_ORDER.filter((e) => e.rarity === rarity) })).filter((t) => t.bugs.length);
