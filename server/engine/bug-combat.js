import { BY_ID, ABILITY_LEVELS, LEVEL_CAP } from './creatures.js';
import { TYPES, typeOf } from './bug-types.js';

export const MOVE_IDS = ['basic', 'technique', 'signature', 'tactic', 'capstone'];
export const COACH_MOVE_IDS = ['parry', 'interrupt'];
export const STANCES = {
  balanced: { id: 'balanced', name: 'Balanced', description: 'Left alone, it rotates through its specials as they come ready. Normal damage and defence.', damage: 1, taken: 1 },
  aggressive: { id: 'aggressive', name: 'Aggressive', description: 'Left alone, it reaches for piercing and venom first. Deal and take 8% more direct attack damage.', damage: 1.08, taken: 1.08 },
  defensive: { id: 'defensive', name: 'Defensive', description: 'Left alone, it heals and guards first. Deal and take 8% less direct attack damage.', damage: 0.92, taken: 0.92 },
};

// The first three names stay with their species; effects and new moves share a small combat vocabulary.
const KITS = {
  ceroplophana: ['guard', 'pierce', 'Horn Feint', 'weaken', 'Sumatran Second Wind', 'heal'],
  bocydium: ['heal', 'weaken', 'Orbital Shell', 'guard', 'Globe Drill', 'pierce'],
  phrictus: ['guard', 'weaken', 'Dragon Sap', 'heal', 'Five-Point Lance', 'pierce'],
  pyrops: ['pierce', 'weaken', 'Longan Sip', 'heal', 'Lantern Shield', 'guard'],
  graphocephala: ['weaken', 'venom', 'Striped Shelter', 'guard', 'Meadow Renewal', 'heal'],
  umbonia: ['pierce', 'guard', 'Thorn Warning', 'spines', 'Sapling Revival', 'heal'],
  trachelophorus: ['guard', 'pierce', 'Neck Sway', 'weaken', 'Rolled-Leaf Rest', 'heal'],
  eupholus: ['pierce', 'guard', 'Blue Scale Dazzle', 'weaken', 'Weevil Recovery', 'heal'],
  pachyrhynchus: ['guard', 'pierce', 'Prism Dazzle', 'weaken', 'Island Renewal', 'heal'],
  platymeris: ['venom', 'drain', 'Two-Spot Threat', 'weaken', 'Assassin Carapace', 'guard'],
  acanthaspis: ['pierce', 'heal', 'Ant-Cloak Screen', 'guard', 'Assassin Secretion', 'venom'],
  helicopsyche: ['weaken', 'heal', 'Pebble Bastion', 'guard', 'Spiral Lance', 'pierce'],
  chrysochroa: ['weaken', 'pierce', 'Jewel Carapace', 'guard', 'Summer Renewal', 'heal'],
  lamprima: ['guard', 'heal', 'Stag Threat', 'weaken', 'Golden Mandible Drill', 'pierce'],
  onymacris: ['guard', 'heal', 'Dune Dazzle', 'weaken', 'Desert Piercer', 'pierce'],
  brachinus: ['venom', 'pierce', 'Warning Crackle', 'weaken', 'Pressure Shield', 'bounce'],
  phrixothrix: ['heal', 'weaken', 'Railway Carapace', 'guard', 'Red-Light Lance', 'pierce'],
  macrodontia: ['pierce', 'weaken', 'Gallery Shelter', 'guard', 'Longhorn Recovery', 'heal'],
  sagra: ['weaken', 'pierce', 'Vine Shelter', 'guard', 'Leaf-Sap Renewal', 'heal'],
  manticora: ['weaken', 'pierce', 'Dune Carapace', 'guard', 'Nightfall Recovery', 'heal'],
  heteropteryx: ['weaken', 'spines', 'Jungle Sap', 'heal', 'Nymph Spike', 'pierce'],
  mantispa: ['heal', 'guard', 'Lacewing Feint', 'weaken', 'Lightning Pincer', 'pierce'],
  nemoptera: ['weaken', 'heal', 'Spoon-Wing Shield', 'guard', 'Lacewing Needle', 'pierce'],
  pseudocreobotra: ['weaken', 'pierce', 'Petal Shelter', 'guard', 'Flower Renewal', 'heal'],
  deroplatys: ['guard', 'weaken', 'Forest Renewal', 'heal', 'Dead-Leaf Ambush', 'pierce'],
  empusa: ['weaken', 'pierce', 'Conehead Guard', 'guard', 'Night-Sap Recovery', 'heal'],
  polyphylla: ['guard', 'pierce', 'Pine-Scent Feint', 'weaken', 'Forest Rest', 'heal'],
  phanaeus: ['heal', 'guard', 'Rainbow Dazzle', 'weaken', 'Scarab Horn Drill', 'pierce'],
  lethocerus: ['pierce', 'guard', 'Pond Recovery', 'heal', 'Water-Bug Venom', 'venom'],
  sphaerocoris: ['venom', 'guard', 'Painted Warning', 'weaken', 'Picasso Recovery', 'heal'],
  pheropsophus: ['venom', 'pierce', 'Miidera Warning', 'weaken', 'Pressure Chamber', 'guard'],
  melanophila: ['pierce', 'weaken', 'Charred Bark', 'guard', 'Fresh Burn', 'heal'],
  solenopsis: ['venom', 'guard', 'Mound Rally', 'heal', 'Unconquered', 'pierce'],
  pyrrhocoris: ['guard', 'weaken', 'Lime Tree Huddle', 'heal', 'Extra Instar', 'pierce'],
  brevisana: ['weaken', 'pierce', 'Thorn Perch', 'guard', 'Midday Chorus', 'heal'],
  micronecta: ['weaken', 'heal', 'Shallows', 'guard', 'Calibration Check', 'pierce'],
  bertholdia: ['jam', 'guard', 'Wake Forest', 'heal', 'Highest Click Rate', 'pierce'],
  gromphadorhina: ['guard', 'weaken', 'Glass Climb', 'heal', 'Breeding Rights', 'pierce'],
  gryllotalpa: ['pierce', 'weaken', 'Resonator Bulb', 'guard', 'Sunset Solo', 'heal'],
  dytiscus: ['pierce', 'guard', 'Wet Road Landing', 'weaken', 'Bubble Breath', 'heal'],
  notonecta: ['pierce', 'weaken', 'Drag Reduction', 'guard', 'A Hundred and Twenty Days', 'heal'],
  gyrinus: ['weaken', 'guard', 'Bubble Gill', 'heal', 'Split Sight', 'pierce'],
  halobates: ['weaken', 'pierce', 'Storm Drift', 'guard', 'Plastic Jug Nursery', 'heal'],
  phloeodes: ['guard', 'pierce', 'Eight Good Years', 'heal', 'Dead Weight', 'weaken'],
  photuris: ['weaken', 'pierce', 'Dusk Patrol', 'guard', 'Rover for Supper', 'drain'],
  arachnocampa: ['weaken', 'pierce', 'Midge Supper', 'heal', 'Silk Hammock', 'guard'],
  myrmeleon: ['pierce', 'weaken', 'Backward Shuffle', 'guard', 'Cocoon of Sand', 'heal'],
  odontomachus: ['pierce', 'guard', 'Four Trigger Hairs', 'weaken', 'Another Nest', 'heal'],
  dasymutilla: ['venom', 'guard', 'Warning Squeak', 'weaken', 'Nectar Stop', 'heal'],
  peruphasma: ['venom', 'pierce', 'Stands Very Still', 'guard', 'Schinus Leaves', 'heal'],
  ampulex: ['venom', 'pierce', 'Half an Antenna', 'drain', 'One Egg', 'egg'],
  dryococelus: ['guard', 'pierce', 'Ball\'s Pyramid', 'heal', 'Twenty-Four Left', 'weaken'],
  megachile: ['pierce', 'weaken', 'Sealed With Resin', 'guard', 'Bacan Nectar', 'heal'],
  meganeura: ['pierce', 'weaken', 'Stephanian Rest', 'heal', 'Seventy Centimetres', 'guard'],
  steeze: ['flourish', 'flourish', 'Flex his big calves', 'flourish', 'Order chicken fingers at a restaurant', 'flourish'],
  colobopsis: ['venom', 'guard', 'Epiphyte Graze', 'heal', 'Sixty Metres Up', 'pierce'],
  menacanthus: ['venom', 'guard', 'Turkey Ruff', 'weaken', 'Will Not Come Off', 'heal'],
};

const EFFECTS = {
  strike: { power: 18, accuracy: 0.9, cooldown: 0, description: 'A reliable direct attack.' },
  guard: { power: 12, accuracy: 0.9, cooldown: 3, guard: 0.5, description: 'Attack and halve the next incoming attack. Guard does not block venom.' },
  venom: { power: 10, accuracy: 0.9, cooldown: 3, venom: 5, duration: 2, description: 'On hit, poison for two turns. Venom bypasses armour and does not stack.' },
  pierce: { power: 20, accuracy: 0.88, cooldown: 3, description: 'Ignore armour and half of any guard. Stance protection still applies.' },
  heal: { power: 0, accuracy: 1, cooldown: 4, heal: 22, description: 'Recover HP instead of attacking. Left alone, a bug waits until 65% HP or lower.' },
  weaken: { power: 14, accuracy: 0.9, cooldown: 3, weaken: 0.65, description: 'On hit, reduce the next enemy attack by 35%. Does not stack.' },
  flourish: { power: 0, accuracy: 1, cooldown: 2, description: 'A short show. It does no damage.' },
  // The stranger ones, each on a species whose sheet says it does this (KITS above).
  drain: { power: 15, accuracy: 0.9, cooldown: 3, drain: 0.5, description: 'On hit, drink half the damage dealt back as HP.' },
  bounce: { power: 0, accuracy: 1, cooldown: 6, bounce: 1, description: 'Brace instead of attacking. If the opponent attacks on its next turn, the hit does nothing to this bug and all of its damage goes back.' },
  spines: { power: 13, accuracy: 0.9, cooldown: 3, spines: 0.4, description: 'Attack and raise spines. The next attack to land on this bug costs the attacker 40% of the damage it does.' },
  egg: { power: 8, accuracy: 0.9, cooldown: 5, egg: 14, hatch: 3, description: 'On hit, lay an egg on the opponent. It hatches at the start of its third turn from now, through armour and guard. One egg at a time.' },
  jam: { power: 19, accuracy: 0.9, cooldown: 3, jam: 3, description: 'On hit, the last special the opponent used stays out of reach for three more of its turns.' },
  parry: { power: 0, accuracy: 1, cooldown: 3, parry: 0.75, description: 'Duck low instead of attacking. If the opponent attacks next, take 75% less and snap back hard (+2 Grit).' },
  interrupt: { power: 11, accuracy: 0.96, cooldown: 2, description: 'Fast low poke. Punishes a foe winding up a special or mend: hits harder, locks that move 2 turns, and weakens (+1 Grit).' },
};

export const COACH_MOVES = [
  { id: 'parry', name: 'Duck & Counter', tier: 1, effect: 'parry', ...EFFECTS.parry, unlocked: true, coach: true },
  { id: 'interrupt', name: 'Cheap Shot', tier: 1, effect: 'interrupt', ...EFFECTS.interrupt, unlocked: true, coach: true },
];
export function coachMovesFor(species) {
  return species === 'steeze' ? [] : COACH_MOVES.map((m) => ({ ...m }));
}

export function evoPerkFor({ evo = 0, donorSpecies = null, species = null } = {}) {
  if (species === 'steeze') return null;
  if (evo === 0) return { stage: 0, name: 'Underfoot', description: 'Stage I agility: +8% dodge and +10% special damage against evolved foes.' };
  if (evo === 1) {
    return { stage: 1, name: 'Acid Carapace', description: 'Purple-acid hide: +6% special damage, 25% weaker poison/weaken taken, and +3 signature/tactic power & −1 capstone cooldown from Lv 15.' };
  }
  const myType = typeOf(species), donorType = donorSpecies ? typeOf(donorSpecies) : null;
  if (donorType && myType && donorType !== myType && TYPES[donorType]) {
    return { stage: 2, donorType, name: `Donor Splice · ${TYPES[donorType].name}`, description: `Carries ${TYPES[donorType].name} parts: +10% damage to and −10% damage from types ${TYPES[donorType].name} beats.` };
  }
  return { stage: 2, name: 'Reinforced Frame', description: 'Stage III metal chassis: takes 6% less direct hit damage and boosts capstone mastery.' };
}

export function movesFor(species, level, legacyAbilities = 0, evo = 0) {
  const bug = BY_ID[species];
  if (!bug) throw new RangeError('Unknown bug species.');
  const [technique, signature, tacticName, tactic, capstoneName, capstone] = KITS[species];
  const names = [...bug.abilities, tacticName, capstoneName];
  const effects = species === 'steeze' ? ['flourish', 'flourish', 'flourish', 'flourish', 'flourish'] : ['strike', technique, signature, tactic, capstone];
  const stageTwo = species !== 'steeze' && evo >= 1 && level >= 15;
  const stageThree = species !== 'steeze' && evo >= 2 && level >= 23;
  return MOVE_IDS.map((id, tier) => {
    const effect = effects[tier], base = EFFECTS[effect], extra = Math.max(0, tier - 1) * 2;
    const flourish = effect === 'flourish' ? ['pose', 'wealth', 'golf', 'calves', 'chicken'][tier] : null;
    const masteryPower = (stageTwo && (tier === 2 || tier === 3) ? 3 : 0) + (stageThree && id === 'capstone' ? 5 : 0);
    const cooldown = stageTwo && id === 'capstone' ? Math.max(1, base.cooldown - 1) : base.cooldown;
    let guard = base.guard, weaken = base.weaken, venom = base.venom, bounce = base.bounce, description = base.description;
    if (stageThree && id === 'capstone') {
      if (effect === 'bounce') { // a brace has no power to add to, so the mastery goes on what comes back
        bounce = 1.25;
        description = 'Brace instead of attacking. If the opponent attacks on its next turn, the hit does nothing to this bug and goes back a quarter harder.';
      }
      if (effect === 'guard') {
        guard = 0.6;
        description = 'Attack and block 60% of the next incoming attack. Guard does not block venom.';
      } else if (effect === 'weaken') {
        weaken = 0.55;
        description = 'On hit, reduce the next enemy attack by 45%. Does not stack.';
      } else if (effect === 'venom') {
        venom = base.venom + 2;
      }
    }
    return { id, name: names[tier], level: ABILITY_LEVELS[tier], unlocked: level >= ABILITY_LEVELS[tier] || tier < Math.min(3, legacyAbilities),
      tier, effect, ...base, cooldown, description,
      ...(guard !== undefined ? { guard } : {}), ...(weaken !== undefined ? { weaken } : {}), ...(venom !== undefined ? { venom } : {}), ...(bounce !== undefined ? { bounce } : {}),
      power: base.power ? base.power + extra + masteryPower : 0, ...(base.heal ? { heal: base.heal + extra + masteryPower } : {}), ...(base.egg ? { egg: base.egg + extra } : {}), ...(flourish ? { flourish } : {}),
      ...(id === 'capstone' && effect === 'pierce' ? { criticalChance: 0.05, description: `${description} On a nonlethal hit, 5% chance to leave the opponent at 1 HP.` } : {}) };
  });
}

/** The saved stance, and the specials a bug reaches for when nobody lines a move up: all of them (older saves chose two). */
export function battleFor(species, level, legacyAbilities = 0, stored = null, evo = 0) {
  const specials = movesFor(species, level, legacyAbilities, evo).filter(move => move.unlocked && move.id !== 'basic').map(move => move.id);
  return { stance: Object.hasOwn(STANCES, stored?.stance) ? stored.stance : 'balanced', specials };
}

// One trait per species, each from a fact on its sheet (server/engine/bugs.js). TRAIT holds the numbers the fight
// reads (server/engine/bout.js). They were set by simulating every pairing at levels 1, 4, 7 and 10, both bugs left
// to themselves, until each species averaged near an even record. No single level is perfectly even: a trait tied to
// a move does nothing until that move is learned.
export const TRAIT = {
  lobster: 0.12, giant: 0.1, griffin: 0.06, griffinDodge: 0.05,
  still: 0.05, shell: 0.1, vanish: 0.25, fifth: 0.35, linger: 0.25, stun: 0.04, blind: 0.12, mask: 0.35, caseGuard: 0.35, log: 0.3, regen: 0.75, pop: 8, xylella: 0.3,
  scales: 0.55, lights: 0.06, front: 0.1, kick: 0.4, maneater: 0.3, heavy: 0.07, calm: 0.25, lure: 1, prey: 0.02, fan: 0.05, streak: 0.02, turtles: 0.05, smell: 0.15,
  // the thirteen that came with Fire, Sonic and Water, set the same way with the type perks on
  // (the bombardier's pop went from 5 to 8 when it left Toxic for Fire)
  vomit: 0.43, heat: 0.12, raft: 0.06, moult: 10, din: 0.04, tiny: 0.05, jam: 0.12, hiss: 0.22, horn: 0.5, grip: 0.1, upside: 0.4, eyes: 0.06, skate: 0.08,
  // and the nine after those, for the types that were here already. `spray` and `goo` are HP; `thread` is a share per attack. An exploding ant's burst only ever helps it, and each point of `goo` was worth over a point of win rate, so `minor` takes a share off its hits to pay for a burst worth having.
  // (Three Sonic traits went up a little with them, tiny, jam and hiss: the newcomers were mostly Shell and Toxic, which beat Sonic.)
  iron: 0.2, encore: 0.6, thread: 0.012, pit: 0.08, jump: 0.3, pain: 0.14, spray: 3, sting: 0.05, goo: 14, minor: 0.12,
  cling: 0.1,
};
const pct = (x) => `${Math.round(x * 1000) / 10}%`;
const TRAITS = {
  ceroplophana: ['Type Specimen Missing', () => `Below a quarter HP, ${pct(TRAIT.vanish)} of attacks can't find it.`],
  bocydium: ['Purpose Unknown', () => 'Each fight the globes add +1 to a random stat.'],
  phrictus: ['Five Points', () => `Every fifth attack hits ${pct(TRAIT.fifth)} harder.`],
  pyrops: ['Through the Bark', () => 'Its pierce ignores guard completely.'],
  graphocephala: ['Carries Xylella', () => `Its venom does ${pct(TRAIT.xylella)} more each turn.`],
  umbonia: ['She Stays', () => `Its guard lingers: the attack after the blocked one is cut by ${pct(TRAIT.linger)}.`],
  trachelophorus: ['Off the Leaf', () => `${pct(TRAIT.stun)} of its hits knock the opponent off the leaf: it loses its next turn.`],
  eupholus: ['Scales, Not Pigment', () => `Venom and weaken are ${pct(TRAIT.scales)} weaker on it.`],
  pachyrhynchus: ['Fused Shell', () => `Pierce does not get past its armour or its guard, and does ${pct(TRAIT.shell)} less.`],
  platymeris: ['Spits', () => `When its venom lands, the opponent's next attack is ${pct(TRAIT.blind)} less likely to hit.`],
  acanthaspis: ['Corpse Mask', () => `The first hit against it does ${pct(TRAIT.mask)} less.`],
  helicopsyche: ['Coiled Case', () => `Healing also raises a guard that blocks ${pct(TRAIT.caseGuard)} of the next attack.`],
  chrysochroa: ['Tamamushi-iro', () => 'Its damage is rolled twice and read the favourable way.'],
  lamprima: ['His Log', () => `+${pct(TRAIT.log)} damage while it has more of its HP left than the opponent.`],
  onymacris: ['Headstand', () => `Regains ${TRAIT.regen * 4} HP every four turns.`],
  brachinus: ['Firing Chamber', () => `The first time it drops below half HP, it pops back for ${TRAIT.pop}.`],
  phrixothrix: ['Two Sets of Lights', () => `Its specials hit ${pct(TRAIT.lights)} harder.`],
  macrodontia: ['A Few Months as an Adult', () => `+${pct(TRAIT.front)} damage for its first three turns.`],
  sagra: ['Frog Legs', () => `After an attack misses it, its next hit deals +${pct(TRAIT.kick)}.`],
  manticora: ['Man-eater', () => `+${pct(TRAIT.maneater)} damage to an opponent below 30% HP.`],
  heteropteryx: ['65 Grams', () => `+${pct(TRAIT.heavy)} max HP.`],
  mantispa: ['60 Milliseconds', () => 'Always takes the first turn.'],
  nemoptera: ['Above 17 °C, No Wind', () => `Attacks are ${pct(TRAIT.calm)} less likely to hit it until it first takes damage.`],
  pseudocreobotra: ['Mistaken for a Flower', () => `Heals ${TRAIT.lure} HP whenever it lands a hit.`],
  deroplatys: ['Lies Still', () => `The first knockout blow leaves it at 1 HP, if it had more than ${pct(TRAIT.still)} of its HP.`],
  empusa: ['Only Live, Moving Prey', () => `+${pct(TRAIT.prey)} damage per point of the opponent's speed.`],
  polyphylla: ['Antenna Fan', () => `Its attacks ignore the opponent's speed and are ${pct(TRAIT.fan)} more likely to hit.`],
  phanaeus: ['Keeps Digging', () => `Each hit in a row adds +${pct(TRAIT.streak)} damage, up to five; a miss resets it.`],
  lethocerus: ['Has Taken Turtles', () => `+${pct(TRAIT.turtles)} damage to an opponent with more of its HP left.`],
  sphaerocoris: ['Nasty Smell', () => `Land a special on it and your next attack is ${pct(TRAIT.smell)} weaker.`],
  pheropsophus: ['Comes Back Up', () => `${pct(TRAIT.vomit)} of the time, the first knockout blow leaves it at 1 HP instead.`],
  melanophila: ['Follows the Heat', () => `Its attacks are ${pct(TRAIT.heat)} more likely to hit an opponent below half health.`],
  solenopsis: ['Raft', () => `Takes ${pct(TRAIT.raft)} less from hits while above half health, and Water types get no edge on it.`],
  pyrrhocoris: ['Extra Moult', () => `The first time it drops below a third of its health, it moults and gets ${TRAIT.moult} HP back.`],
  brevisana: ['Loudest on Record', () => `${pct(TRAIT.din)} of its hits deafen the opponent: it loses its next turn.`],
  micronecta: ['Two Millimetres', () => `Attacks are ${pct(TRAIT.tiny)} less likely to hit it.`],
  bertholdia: ['Jams Sonar', () => `Every other attack against it is ${pct(TRAIT.jam)} less likely to hit.`],
  gromphadorhina: ['Three Hisses', () => `The opponent's first three attacks each do ${pct(TRAIT.hiss)} less.`],
  gryllotalpa: ['Tuned Burrow', () => `Its first special of a fight hits ${pct(TRAIT.horn)} harder.`],
  dytiscus: ['Suction Cups', () => `After it lands a hit, its next attack is ${pct(TRAIT.grip)} more likely to hit.`],
  notonecta: ['Upside Down', () => `The first attack against it is ${pct(TRAIT.upside)} less likely to hit.`],
  gyrinus: ['Split Eyes', () => `Its attacks are ${pct(TRAIT.eyes)} more likely to hit.`],
  halobates: ['Open Water', () => `While it has more than half its health, attacks are ${pct(TRAIT.skate)} less likely to hit it.`],
  phloeodes: ['39,000 Times Its Weight', () => `No single hit takes more than ${pct(TRAIT.iron)} of its health.`],
  photuris: ['Second Signal', () => `It flashes again the first time it drops below a quarter of its health: the opponent's next attack does ${pct(TRAIT.encore)} less.`],
  arachnocampa: ['Thirty Threads', () => `Every attack against it leaves the attacker in one more thread. Each takes ${pct(TRAIT.thread)} off that bug's hits, up to 30.`],
  myrmeleon: ['The Pit', () => `Once the opponent has attacked it three times it has slid in: the antlion's attacks are ${pct(TRAIT.pit)} more likely to hit.`],
  odontomachus: ['Escape Jump', () => `The first hit to land on it once it is below half health does ${pct(TRAIT.jump)} less.`],
  dasymutilla: ['Cow Killer', () => `A poisoned opponent's hits do ${pct(TRAIT.pain)} less.`],
  peruphasma: ['Sprays When Disturbed', () => `The first two hits that land on it cost the attacker ${TRAIT.spray} HP each.`],
  dryococelus: ['Thought Extinct', () => `Hard to finish off: every hit on it does ${pct(TRAIT.lobster)} less.`],
  meganeura: ['Griffinfly', () => `Every hit it lands is ${pct(TRAIT.griffin)} harder, and attacks are ${pct(TRAIT.griffinDodge)} less likely to hit it.`],
  megachile: ['Largest Living Bee', () => `Every hit it lands is ${pct(TRAIT.giant)} harder.`],
  ampulex: ['Second Sting', () => `Once it has landed two hits, the opponent's hits do ${pct(TRAIT.sting)} less for the rest of the fight. Twice that on a cockroach.`],
  colobopsis: ['Yellow Goo', () => `Its hits do ${pct(TRAIT.minor)} less. The blow that would knock it out sets it off instead: ${TRAIT.goo} damage to the opponent, and if that finishes the opponent it is left standing on 1 HP.`],
  steeze: ['The Stall Is His Now', () => 'Once he is in a stall, he stays. The calves are not going anywhere.'],
  menacanthus: ['Clings Tight', () => `The first knockout blow leaves it at 1 HP, if it had more than ${pct(TRAIT.cling)} of its HP.`],
};
// The line and what follows it. `p` is a bug's chance by the line (engine/bout.js).
/** What the other corner puts up against `stake` from a bug the line gives `p`: fair odds, so the favourite risks more. To the whole dollar: bout money never has cents. */
export const riskFor = (stake, p) => Math.round((stake * (1 - p)) / p);
/** A winner's bonus XP: `bonus` in an even fight, nearly double for the longest shot, a sliver for a sure thing. */
export const upsetXp = (bonus, p = 0.5) => Math.round(bonus * 2 * (1 - p));
// XP by level. A grown bug learns little from routine: care, daily and losing XP are whole through level FADE.from and
// fall in a straight line to FADE.floor of that at level FADE.to and beyond. A win is scaled by the gap to the bug it
// beat: more for each level above (up to GAP.most), much less for each level below.
export const FADE = { from: 5, to: 10, floor: 1 / 6 };
export const GAP = { up: 0.25, most: 2, down: [0.6, 0.3, 0.1] };
export const xpFade = (level) => Math.max(FADE.floor, Math.min(1, 1 - ((level - FADE.from) * (1 - FADE.floor)) / (FADE.to - FADE.from)));
/** XP that fades with the level of the bug earning it, never below 1. */
export const fadedXp = (xp, level) => (xp > 0 ? Math.max(1, Math.round(xp * xpFade(level))) : 0);
export const gapXp = (mine, theirs) => { const gap = theirs - mine; return gap >= 0 ? Math.min(GAP.most, 1 + GAP.up * gap) : GAP.down[Math.min(GAP.down.length, -gap) - 1]; };
/** What a fight pays: a win is `base` plus the upset `bonus`, scaled by the level gap; anything else is `base`, faded by the bug's own level. */
export const fightXp = ({ won, base, bonus, odds = 0.5, level, foeLevel = level }) => (won ? Math.max(1, Math.round((base + upsetXp(bonus, odds)) * gapXp(level, foeLevel))) : fadedXp(base, level));
export const traitFor = (species) => { const [name, text] = TRAITS[species] || []; return name ? { name, description: text() } : null; };

// What a level is worth: HP and move damage grow quadratically while Attack/Defense/Agility stats scale per level.
export const GROWTH = { from: 1, hp: 6, hpCurve: 0.08, dmg: 0.04, dmgCurve: 0.0006, stat: 0.02 };
export const LATE_BLOOM_BONUS = { 1: { hp: 2, atk: 3, def: 1, spd: 1 }, 2: { hp: 3, atk: 4, def: 1, spd: 1 } };
const clampStat = (n) => Math.max(1, Math.min(8, Math.round(n)));
export function effectiveStats(species, evo = 0) {
  const bug = BY_ID[species];
  const base = bug?.stats || { hp: 3, atk: 3, def: 3, spd: 3 };
  const raw = { hp: base.hp ?? 3, atk: base.atk ?? 3, def: base.def ?? 3, spd: base.spd ?? 3 };
  if (!bug?.lateBloomer || evo < 1) return raw;
  const b = LATE_BLOOM_BONUS[evo >= 2 ? 2 : 1];
  return { hp: clampStat(raw.hp + b.hp), atk: clampStat(raw.atk + b.atk), def: clampStat(raw.def + b.def), spd: clampStat(raw.spd + b.spd) };
}
export const statTotal = (stats) => (stats?.hp ?? 3) + (stats?.atk ?? 3) + (stats?.def ?? 3) + (stats?.spd ?? 3);
export function archetypeOf(species, evo = 0) {
  const bug = BY_ID[species];
  if (bug?.lateBloomer && evo >= 1) return 'Awakened Titan';
  return bug?.archetype || 'Scrapper';
}
export function combatStats(level, species = null, evo = 0) {
  const g = Math.max(0, Math.min(LEVEL_CAP, Number.isFinite(level) ? Math.floor(level) : 3) - GROWTH.from);
  const baseHp = Math.round(100 + g * GROWTH.hp + g * g * GROWTH.hpCurve);
  const hpMult = species && BY_ID[species] ? 1 + (effectiveStats(species, evo).hp - 3) * 0.10 : 1;
  return {
    maxHp: Math.max(1, Math.round(baseHp * hpMult)),
    damageMultiplier: Math.round((1 + g * GROWTH.dmg + g * g * GROWTH.dmgCurve) * 1000) / 1000,
    statScale: Math.round((1 + g * GROWTH.stat) * 1000) / 1000,
  };
}
