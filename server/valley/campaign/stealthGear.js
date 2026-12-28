// Buyable Sneak Gear for Shaft 13 Campaign (Valley Scrip only — zero poker bankroll touch).

export const SNEAK_GEAR = [
  {
    id: 'soft-moccasins',
    name: 'Soft-Soled Moccasins',
    tier: 1,
    slot: 'boots',
    cost: 60,
    origin: 'Camp Zero Surplus',
    rating: 15,
    detectionMult: 0.82,
    alertRateMult: 0.94,
    sneakSpeedMult: 1.0,
    distractionBonus: 0.08,
    summary: 'Padded elk-hide soles dampen footstep crunch. Cuts dinosaur detection radius by 18%.',
  },
  {
    id: 'fern-cloak',
    name: 'Fern-Smear Camo Cloak',
    tier: 2,
    slot: 'cloak',
    cost: 120,
    origin: 'Boot Marsh Fieldcraft',
    rating: 22,
    detectionMult: 0.78,
    alertRateMult: 0.75,
    sneakSpeedMult: 1.0,
    distractionBonus: 0.10,
    summary: 'Smears Paleocene fern sap across your silhouette. Cuts sight cones by 22% and slows ? alert buildup by 25%.',
  },
  {
    id: 'dino-musk',
    name: 'Dino-Musk Decoy Spray',
    tier: 3,
    slot: 'utility',
    cost: 180,
    origin: 'Nurse Hikari Lab Blend',
    rating: 25,
    detectionMult: 0.76,
    alertRateMult: 0.85,
    sneakSpeedMult: 1.0,
    distractionBonus: 0.30,
    summary: 'Masks human scent with herbivore musk. Cuts dinosaur aggro range by 24% and adds +30% decoy escape chance.',
  },
  {
    id: 'chrono-boots',
    name: 'Chrono-Muffle Boots',
    tier: 4,
    slot: 'boots',
    cost: 260,
    origin: '2847 Camp Chrono-9 Tech',
    rating: 28,
    detectionMult: 0.80,
    alertRateMult: 0.82,
    sneakSpeedMult: 1.38,
    distractionBonus: 0.14,
    summary: 'Acoustic phase-canceling soles salvaged from Chrono-9. +38% faster sneak speed and 20% smaller detection range.',
  },
  {
    id: 'thermal-poncho',
    name: 'Thermal Dampener Poncho',
    tier: 5,
    slot: 'cloak',
    cost: 380,
    origin: 'Chrome Harvester Surplus',
    rating: 40,
    detectionMult: 0.70,
    alertRateMult: 0.60,
    sneakSpeedMult: 1.06,
    distractionBonus: 0.22,
    summary: 'Apex-grade thermal baffling lets you slip past Carnotaurus and Raptor packs. -30% detection range, -40% alert buildup.',
  },
];

export const SNEAK_GEAR_BY_ID = Object.fromEntries(SNEAK_GEAR.map((g) => [g.id, g]));

export const MATERIAL_TRADE_COST = 2;
export const MATERIAL_TRADE_SCRIP = 30;
export const STARTING_SCRIP = 100;

export function stealthStats(campaign) {
  const owned = Array.isArray(campaign?.ownedGear) ? campaign.ownedGear : [];
  const equipped = Array.isArray(campaign?.equippedGear) ? campaign.equippedGear : [];
  let rating = 0;
  let detectionMult = 1;
  let alertRateMult = 1;
  let sneakSpeedMult = 1;
  let distractionBonus = 0;

  // One item per slot counts if somehow duplicated; equipped items stack cleanly across slots.
  const seenSlots = new Set();
  for (const id of equipped) {
    const item = SNEAK_GEAR_BY_ID[id];
    if (!item || !owned.includes(id)) continue;
    if (seenSlots.has(item.slot)) continue;
    seenSlots.add(item.slot);
    rating += item.rating;
    detectionMult *= item.detectionMult;
    alertRateMult *= item.alertRateMult;
    sneakSpeedMult = Math.max(sneakSpeedMult, item.sneakSpeedMult);
    distractionBonus += item.distractionBonus;
  }

  // Grand Payoff relic: The Master Time-Punch (13/13 Runes)
  if (campaign?.masterTimePunch) {
    rating += 20;
    detectionMult *= 0.85;
    alertRateMult *= 0.85;
    distractionBonus += 0.15;
  }

  detectionMult = Math.max(0.28, Number(detectionMult.toFixed(3)));
  alertRateMult = Math.max(0.25, Number(alertRateMult.toFixed(3)));
  sneakSpeedMult = Number(sneakSpeedMult.toFixed(3));
  distractionBonus = Math.min(0.65, Number(distractionBonus.toFixed(3)));

  return {
    rating,
    detectionMult,
    alertRateMult,
    sneakSpeedMult,
    distractionBonus,
    ownedCount: owned.length,
    equippedCount: seenSlots.size,
  };
}
