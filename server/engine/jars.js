// Parody Pokeball jar tiers for catching knocked-out wild bugs in the mines and on the circuit.
import { typeOf, rarityOf } from './bug-types.js';
import { effectiveStats } from './bug-combat.js';

export const JAR_IDS = ['jar-mayo', 'jar', 'jar-shopvac', 'jar-velvet'];
export const DEFAULT_JAR_ID = 'jar';

export const JAR_TIERS = {
  'jar-mayo': {
    id: 'jar-mayo',
    name: 'Rinsed Mayo Jar',
    short: 'Mayo Jar',
    price: 40,
    emoji: '🫙',
    pix: 'jar_mayo',
    mult: 0.65,
    cap: 0.85,
    desc: 'Single use, down the mine or on the circuit. Cheap glass, lid barely threads, still smells faintly like sandwich. Holds 39% a throw. Shaft 13 gives this jar a narrow timing window. Spent win or lose.',
  },
  jar: {
    id: 'jar',
    name: 'Good Tupperware',
    short: 'Tupperware',
    price: 150,
    emoji: '🫙',
    pix: 'jar_tupper',
    mult: 1.0,
    cap: 0.95,
    desc: 'Single use, down the mine or on the circuit. Solid burp-seal plastic; your mom wants it back. Knock the wild bug out first, then throw up to 5 times before it wakes: 60% a throw (30% on the Stick Insect, 90% on STEEZE). Shaft 13 gives this jar the standard timing window. It arrives at most 2 levels above your bug, and goes to GFR Farms if your stalls are full. Spent win or lose.',
  },
  'jar-shopvac': {
    id: 'jar-shopvac',
    name: 'Heavy-Duty Shop-Vac Canister',
    short: 'Shop-Vac',
    price: 450,
    emoji: '🛢️',
    pix: 'jar_vac',
    mult: 1.35,
    specialMult: 2.2,
    cap: 0.95,
    desc: 'Single use, down the mine or on the circuit. 6.5 peak HP on casters: 81% a throw, 1.35× a Tupperware seal, and 95% on Fliers, Speedsters (SPD 5+), Rares or Legendaries. In Shaft 13 the green window is wider and the bug recovers less between seals. Spent win or lose.',
  },
  'jar-velvet': {
    id: 'jar-velvet',
    name: 'Crown Royal Velvet Bag',
    short: 'Velvet Bag',
    price: 0,
    award: true,
    emoji: '👑',
    pix: 'jar_crown',
    master: true,
    cap: 1.0,
    desc: 'Purple felt, gold drawstring, zero dignity. Earned from Ribbon 8, the Grand Champion, or pulled out of deep-shaft muck—100% guaranteed catch on any wild bug. In Shaft 13, select it in the Log to skip timing on every seal of one attempt.',
  },
};

export function isShopVacBoosted({ species, shaft = '7' } = {}) {
  return !!(species && (typeOf(species) === 'flier' || effectiveStats(species).spd >= 5 || rarityOf(species) >= 3 || (shaft != null && String(shaft) !== '7')));
}

/** Catch probability & bonus metadata for one jar tier against a wild species and shaft. */
export function jarChanceFor(jarId, { species, baseChance, shaft = '7' }) {
  const t = JAR_TIERS[jarId] || JAR_TIERS.jar;
  if (t.master) return { chance: 1, boosted: true, master: true };
  // bosses and specials: the tier's plain seal on their own odds, never the Shop-Vac surge
  if (species === 'dryococelus' || species === 'steeze' || species === 'menacanthus') {
    return { chance: Math.min(t.cap, +(baseChance * t.mult).toFixed(4)), boosted: false, master: false };
  }
  if ((t.id === 'jar') || !JAR_TIERS[jarId]) return { chance: baseChance, boosted: false, master: false };
  const boosted = jarId === 'jar-shopvac' && isShopVacBoosted({ species, shaft });
  const mult = boosted ? t.specialMult : t.mult;
  return { chance: Math.min(t.cap, +(baseChance * mult).toFixed(4)), boosted, master: false };
}

/** Deterministic wobble count (1–3) when a jar bursts open on the tunnel floor. */
export function missShakes(chance, seed01 = 0.5) {
  if (chance >= 0.55) return seed01 < 0.45 ? 3 : 2;
  if (chance >= 0.28) return seed01 < 0.25 ? 3 : seed01 < 0.75 ? 2 : 1;
  return seed01 < 0.12 ? 3 : seed01 < 0.45 ? 2 : 1;
}
