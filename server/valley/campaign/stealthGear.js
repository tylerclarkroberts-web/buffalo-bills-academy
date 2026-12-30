// Buyable Sneak Gear for Shaft 13 Campaign (Valley Scrip only — zero poker bankroll touch).
// Prices are tuned so a Phase 1 playthrough (about 1,620 Scrip) can afford the first few tiers,
// and the full set is a reachable goal with a little extra play or material trading.
// Bonuses are modest and stack with diminishing returns. A hard floor keeps sneaking difficult
// even with the best loadout plus The Master Time-Punch.

export const SNEAK_GEAR = [
  {
    id: 'soft-moccasins',
    name: 'Soft-Soled Moccasins',
    tier: 1,
    slot: 'boots',
    cost: 300,
    origin: 'Camp Zero Surplus',
    rating: 8,
    detectionCut: 0.08,
    alertCut: 0.06,
    sneakSpeedMult: 1.0,
    distractionBonus: 0.04,
    summary: 'Padded elk-hide soles quiet your footsteps. Alone: −8% detection radius, −6% alert buildup. Still no substitute for crouching and timing the patrol.',
  },
  {
    id: 'fern-cloak',
    name: 'Fern-Smear Camo Cloak',
    tier: 2,
    slot: 'cloak',
    cost: 600,
    origin: 'Boot Marsh Fieldcraft',
    rating: 11,
    detectionCut: 0.11,
    alertCut: 0.09,
    sneakSpeedMult: 1.0,
    distractionBonus: 0.05,
    summary: 'Fern sap breaks up your outline. Alone: −11% detection radius, −9% alert buildup. A dinosaur looking straight at you can still spot you.',
  },
  {
    id: 'dino-musk',
    name: 'Dino-Musk Decoy Spray',
    tier: 3,
    slot: 'utility',
    cost: 1000,
    origin: 'Nurse Hikari Lab Blend',
    rating: 10,
    detectionCut: 0.10,
    alertCut: 0.08,
    sneakSpeedMult: 1.0,
    distractionBonus: 0.12,
    summary: 'Herbivore musk dulls your scent. Alone: −10% detection radius, −8% alert buildup, and a better decoy escape if you are spotted.',
  },
  {
    id: 'chrono-boots',
    name: 'Chrono-Muffle Boots',
    tier: 4,
    slot: 'boots',
    cost: 1500,
    origin: '2847 Camp Chrono-9 Tech',
    rating: 10,
    detectionCut: 0.10,
    alertCut: 0.08,
    sneakSpeedMult: 1.22,
    distractionBonus: 0.06,
    summary: 'Phase-canceling soles from Chrono-9. Alone: −10% detection radius, −8% alert buildup, and +22% sneak speed so you can cross a gap between patrol turns.',
  },
  {
    id: 'thermal-poncho',
    name: 'Thermal Dampener Poncho',
    tier: 5,
    slot: 'cloak',
    cost: 2500,
    origin: 'Chrome Harvester Surplus',
    rating: 14,
    detectionCut: 0.14,
    alertCut: 0.12,
    sneakSpeedMult: 1.04,
    distractionBonus: 0.08,
    summary: 'Thermal baffling helps against apex patrols. Alone: −14% detection radius, −12% alert buildup. Carnotaurus and raptors still punish a careless approach.',
  },
];

export const SNEAK_GEAR_BY_ID = Object.fromEntries(SNEAK_GEAR.map((g) => [g.id, g]));

export const MATERIAL_TRADE_COST = 4;
export const MATERIAL_TRADE_SCRIP = 6;
export const STARTING_SCRIP = 25;

// Even a full kit plus The Master Time-Punch cannot push detection below these floors.
export const DETECTION_FLOOR = 0.52;
export const ALERT_FLOOR = 0.58;
export const RELIC_DETECTION_CUT = 0.07;
export const RELIC_ALERT_CUT = 0.06;
const DIMINISH = 0.62;

function stackCuts(cuts, floor) {
  const sorted = [...cuts].sort((a, b) => b - a);
  let remaining = 1;
  let weight = 1;
  for (const cut of sorted) {
    remaining *= 1 - cut * weight;
    weight *= DIMINISH;
  }
  return Math.max(floor, remaining);
}

export function stealthStats(campaign) {
  const owned = Array.isArray(campaign?.ownedGear) ? campaign.ownedGear : [];
  const equipped = Array.isArray(campaign?.equippedGear) ? campaign.equippedGear : [];
  let rating = 0;
  let sneakSpeedMult = 1;
  let distractionBonus = 0;
  const detectionCuts = [];
  const alertCuts = [];

  // One item per slot counts. Boots, cloak, and utility can be worn together.
  const seenSlots = new Set();
  for (const id of equipped) {
    const item = SNEAK_GEAR_BY_ID[id];
    if (!item || !owned.includes(id)) continue;
    if (seenSlots.has(item.slot)) continue;
    seenSlots.add(item.slot);
    rating += item.rating;
    detectionCuts.push(item.detectionCut);
    alertCuts.push(item.alertCut);
    sneakSpeedMult = Math.max(sneakSpeedMult, item.sneakSpeedMult);
    distractionBonus += item.distractionBonus;
  }

  if (campaign?.masterTimePunch) {
    rating += 8;
    detectionCuts.push(RELIC_DETECTION_CUT);
    alertCuts.push(RELIC_ALERT_CUT);
    distractionBonus += 0.06;
  }

  const detectionMult = Number(stackCuts(detectionCuts, DETECTION_FLOOR).toFixed(3));
  const alertRateMult = Number(stackCuts(alertCuts, ALERT_FLOOR).toFixed(3));
  sneakSpeedMult = Number(sneakSpeedMult.toFixed(3));
  distractionBonus = Math.min(0.28, Number(distractionBonus.toFixed(3)));

  return {
    rating,
    detectionMult,
    alertRateMult,
    sneakSpeedMult,
    distractionBonus,
    detectionFloor: DETECTION_FLOOR,
    alertFloor: ALERT_FLOOR,
    ownedCount: owned.length,
    equippedCount: seenSlots.size,
  };
}
