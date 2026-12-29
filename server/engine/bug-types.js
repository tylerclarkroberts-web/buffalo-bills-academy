// Bug types: what a species is, what it beats and what beats it. One relation does all of it: a type "beats" four
// others, which means its hits land harder on them and theirs land softer on it (EDGE). Twelve types, and every one
// beats four and loses to four. Six are everyday: among themselves each beats two and loses to two. Fire, Sonic and
// Water each beat two of those six and one another in a ring. Stone, Amber and Abyss are the Ancient Triad (extinct
// Shaft 13 species): each beats one another in a ring plus three modern types, and loses to the other three.
export const MODERN_TYPES = ['flier', 'brawler', 'shell', 'toxic', 'ambush', 'dazzle', 'fire', 'sonic', 'water'];
export const ANCIENT_TYPES = ['stone', 'amber', 'abyss'];

export const TYPES = {
  flier: { name: 'Flier', color: '#8fc7ff', beats: ['brawler', 'toxic', 'fire', 'abyss'] },
  brawler: { name: 'Brawler', color: '#e0a060', beats: ['shell', 'dazzle', 'fire', 'stone'] },
  shell: { name: 'Shell', color: '#9aa6b8', beats: ['toxic', 'dazzle', 'sonic', 'abyss'] },
  toxic: { name: 'Toxic', color: '#9be36a', beats: ['ambush', 'brawler', 'sonic', 'amber'] },
  ambush: { name: 'Ambush', color: '#c9a37a', beats: ['flier', 'shell', 'water', 'abyss'] },
  dazzle: { name: 'Dazzle', color: '#f0a8ff', beats: ['ambush', 'flier', 'water', 'amber'] },
  fire: { name: 'Fire', color: '#ff7a3a', beats: ['shell', 'ambush', 'sonic', 'amber'] },
  sonic: { name: 'Sonic', color: '#ffe27a', beats: ['flier', 'dazzle', 'water', 'stone'] },
  water: { name: 'Water', color: '#3fd0c0', beats: ['brawler', 'toxic', 'fire', 'stone'] },
  stone: { name: 'Stone', color: '#b8956a', beats: ['amber', 'fire', 'toxic', 'dazzle'] },
  amber: { name: 'Amber', color: '#ffae2b', beats: ['abyss', 'flier', 'ambush', 'shell'] },
  abyss: { name: 'Abyss', color: '#6b7cff', beats: ['stone', 'brawler', 'water', 'sonic'] },
};
// Move-only neutral type: always deals 100% (1.0x) against every species type, never STAB.
export const NORMAL_TYPE = { name: 'Normal', color: '#d8cfb8', beats: [] };
export const MOVE_TYPES = { ...TYPES, normal: NORMAL_TYPE };
/** Why each type beats what it beats. */
export const WHY = {
  'flier>brawler': 'Jaws are no use on something that will not land.',
  'flier>toxic': 'A spray only works on what stays in range.',
  'flier>fire': 'It leaves. Fire cannot follow.',
  'flier>abyss': 'A two-metre sea scorpion still cannot reach three feet off the ground.',
  'brawler>shell': 'Horns are for getting under a shell and tipping it over.',
  'brawler>dazzle': 'It charges head down. It sees nothing. It arrives anyway.',
  'brawler>fire': 'It stamps it out.',
  'brawler>stone': 'Heavy horns and a bad attitude are just a pickaxe with legs.',
  'shell>toxic': 'Spit, stink and spray run off a good shell.',
  'shell>dazzle': 'It pulls its head in and waits for the show to end.',
  'shell>sonic': 'It cannot hear you in there.',
  'shell>abyss': 'Sea scorpions cracked soft mud-grubs. Modern beetle plate will not give.',
  'toxic>ambush': 'An ambusher eats what it catches. That was the mistake.',
  'toxic>brawler': 'Size is no defence against chemistry.',
  'toxic>sonic': 'You have to breathe in to sing.',
  'toxic>amber': 'Solvent eats tree sap right down to what was hiding inside.',
  'ambush>flier': 'Mantises take flying insects out of the air for a living.',
  'ambush>shell': 'It waits by the one gap in the armour. It has all day.',
  'ambush>water': 'Something is always waiting at the edge of a pond.',
  'ambush>abyss': 'Big claws swing wide. Something patient slips right behind the hinge.',
  'dazzle>ambush': 'A sudden eyespot ruins a patient hunter\'s whole afternoon.',
  'dazzle>flier': 'Fliers go to the light. They have never once learned.',
  'dazzle>water': 'Water bugs fly to lights too. They are known for it.',
  'dazzle>amber': 'Clear amber acts like a lens. The flash cooks everything inside.',
  'fire>shell': 'A shell is also an oven.',
  'fire>ambush': 'The leaf it was hiding on is gone.',
  'fire>sonic': 'Nobody sings in a fire.',
  'fire>amber': 'Fossil resin burns like a pine torch. Always has.',
  'sonic>flier': 'Hard to fly through a noise like that.',
  'sonic>dazzle': 'It does not need to see you.',
  'sonic>water': 'Sound carries further in water. There is nowhere to hide from it.',
  'sonic>stone': 'Hit the right pitch and old shale splits straight along the seam.',
  'water>brawler': 'It cannot charge what it cannot stand on.',
  'water>toxic': 'It dilutes.',
  'water>fire': 'Obviously.',
  'water>stone': 'Drip on a rock long enough and you win. Water has the time.',
  'stone>amber': 'Half a ton of shale cracks resin like peanut brittle.',
  'stone>fire': 'Rock does not burn. It was already underground when trees were invented.',
  'stone>toxic': 'Try poisoning a slab of limestone. We will wait.',
  'stone>dazzle': 'Trilobite eyes are made of solid calcite. A light show does nothing to them.',
  'amber>abyss': 'Tree pitch does not dissolve. Once you are stuck in it, you stay stuck for ninety million years.',
  'amber>flier': 'Every museum piece of amber has a flying bug stuck in it. They never look before landing.',
  'amber>ambush': 'Hold perfectly still on a pine trunk for twenty minutes and see what drips on you.',
  'amber>shell': 'Armour does not help when all six legs are glued to the floor.',
  'abyss>stone': 'Four hundred million years of salt water wears any rock flat.',
  'abyss>brawler': 'You do not out-wrestle an eight-foot scorpion with claws the size of bolt cutters.',
  'abyss>water': 'Today\'s pond bugs are swimming in its old dining room.',
  'abyss>sonic': 'Click all you want down in the mud. Nothing down there has ears.',
};

// Each species' type rests on its fact sheet (server/engine/bugs.js): how it moves, what it is covered in, what it
// does to its dinner. `rarity`: 1 common; 2 uncommon (its own sheet says it is rare, threatened or barely known, or
// it holds a record); 3 rare (one more stat point than the rest, and it keeps to the harder days down the mine).
const SPECIES = {
  phrictus: ['flier', 1], pyrops: ['flier', 1], nemoptera: ['flier', 1], mantispa: ['flier', 1], polyphylla: ['flier', 2],
  ceroplophana: ['brawler', 2], lamprima: ['brawler', 1], macrodontia: ['brawler', 2], manticora: ['brawler', 1], trachelophorus: ['brawler', 1],
  eupholus: ['shell', 1], pachyrhynchus: ['shell', 1], helicopsyche: ['shell', 1], onymacris: ['shell', 1], heteropteryx: ['shell', 1],
  platymeris: ['toxic', 1], sphaerocoris: ['toxic', 1], graphocephala: ['toxic', 1],
  pseudocreobotra: ['ambush', 1], deroplatys: ['ambush', 1], empusa: ['ambush', 2], acanthaspis: ['ambush', 1], umbonia: ['ambush', 1],
  phrixothrix: ['dazzle', 2], chrysochroa: ['dazzle', 1], phanaeus: ['dazzle', 1], sagra: ['dazzle', 1], bocydium: ['dazzle', 1],
  brachinus: ['fire', 1], pheropsophus: ['fire', 3], melanophila: ['fire', 2], solenopsis: ['fire', 1], pyrrhocoris: ['fire', 1],
  brevisana: ['sonic', 3], micronecta: ['sonic', 2], bertholdia: ['sonic', 2], gromphadorhina: ['sonic', 1], gryllotalpa: ['sonic', 1],
  lethocerus: ['water', 2], dytiscus: ['water', 1], notonecta: ['water', 1], gyrinus: ['water', 1], halobates: ['water', 3],
  phloeodes: ['shell', 3], photuris: ['dazzle', 2], arachnocampa: ['dazzle', 3], myrmeleon: ['ambush', 1], odontomachus: ['brawler', 2],
  dasymutilla: ['toxic', 2], peruphasma: ['toxic', 3], ampulex: ['toxic', 3], colobopsis: ['toxic', 3],
  dryococelus: ['shell', 4], megachile: ['flier', 4], meganeura: ['ambush', 4],
  steeze: ['dazzle', 2],
  menacanthus: ['toxic', 3],
  arthropleura: ['stone', 3], isotelus: ['stone', 3], hallucigenia: ['stone', 3],
  titanomyrma: ['amber', 3], pseudopulex: ['amber', 3], chimerarachne: ['amber', 3],
  jaekelopterus: ['abyss', 3], pulmonoscorpius: ['abyss', 3], anomalocaris: ['abyss', 3],
  hallucinochrysa: ['stone', 3], darwinylus: ['stone', 3], ceratomyrmex: ['amber', 3],
  kalligramma: ['amber', 3], opabinia: ['abyss', 3], callichimaera: ['abyss', 3],
  secondhand: ['amber', 3], uniontick: ['stone', 3],
  euphoberia: ['stone', 3], mazothairos: ['stone', 3], eophyllium: ['amber', 3], archaboilus: ['amber', 3],
  cascoplecia: ['amber', 3], aethiocarenus: ['amber', 3], mesophyletis: ['amber', 3], jeholopsyche: ['amber', 3],
  marrella: ['abyss', 3], wiwaxia: ['abyss', 3], aegirocassis: ['abyss', 3], tokummia: ['abyss', 3],
  mongolarachne: ['stone', 3], gigatitan: ['stone', 3], mazoscolopendra: ['stone', 3], rhyniella: ['stone', 3],
  archaea: ['amber', 3], megamonodontium: ['stone', 3], douglassarachne: ['stone', 3], sirenobethylus: ['amber', 3],
  deinocroton: ['amber', 3], meganeuropsis: ['stone', 3], pambdelurion: ['abyss', 3],
  pterygotus: ['abyss', 3], brontoscorpio: ['amber', 3], hibbertopterus: ['abyss', 3], hurdia: ['abyss', 3],
  sanctacaris: ['amber', 3], clatrotitan: ['amber', 3], coxoplectoptera: ['amber', 3],
  dynastes: ['stone', 3], goliathscorpio: ['amber', 3], acidpulex: ['abyss', 3],
  chrysomallon: ['shell', 3], polymita: ['dazzle', 3], conus: ['toxic', 3], janthina: ['water', 3],
  cypraea: ['shell', 3], papustyla: ['dazzle', 3],
};
// 4 legendary: thought extinct and found again. Two more stat points than a common, never in an egg or the day's
// ordinary wild bugs, and only one of each alive in the whole Academy at a time (server/mines.js LEGEND_DAYS).
export const RARITY = { 1: { name: 'Common', mark: '●' }, 2: { name: 'Uncommon', mark: '◆' }, 3: { name: 'Rare', mark: '★' }, 4: { name: 'Legendary', mark: '✦' } };
export const LEGENDARY = 4;
export const EXTINCT_FOSSIL = {
  arthropleura: 'stone',
  isotelus: 'stone',
  hallucigenia: 'stone',
  jaekelopterus: 'stone',
  pulmonoscorpius: 'stone',
  anomalocaris: 'stone',
  titanomyrma: 'amber',
  pseudopulex: 'amber',
  chimerarachne: 'amber',
};
// Keep the original nine fossil IDs in save order. A field catch need not have an egg equivalent.
export const EXTINCT_IDS = Object.keys(EXTINCT_FOSSIL);
const EXTINCT = new Set([...EXTINCT_IDS, 'hallucinochrysa', 'darwinylus', 'ceratomyrmex', 'kalligramma', 'opabinia', 'callichimaera',
  'euphoberia', 'mazothairos', 'eophyllium', 'archaboilus',
  'cascoplecia', 'aethiocarenus', 'mesophyletis', 'jeholopsyche',
  'marrella', 'wiwaxia', 'aegirocassis', 'tokummia',
  'mongolarachne', 'gigatitan', 'mazoscolopendra', 'rhyniella',
  'archaea', 'megamonodontium', 'douglassarachne', 'sirenobethylus', 'deinocroton', 'meganeuropsis', 'pambdelurion',
  'pterygotus', 'brontoscorpio', 'hibbertopterus', 'hurdia', 'sanctacaris', 'clatrotitan', 'coxoplectoptera',
  'dynastes', 'goliathscorpio', 'acidpulex',
]);
export const isExtinct = (species) => EXTINCT.has(species);
export const isValleySpecies = (species) => isExtinct(species) || species === 'secondhand' || species === 'uniontick';
export const WHEEL_SNAIL_IDS = Object.freeze(['chrysomallon', 'polymita', 'conus', 'janthina']);
export const PLINKO_SNAIL_IDS = Object.freeze(['cypraea', 'papustyla']);
export const ALL_COOL_SNAIL_IDS = Object.freeze([...PLINKO_SNAIL_IDS, ...WHEEL_SNAIL_IDS]);
const WHEEL_EXCLUSIVE = new Set([...WHEEL_SNAIL_IDS, ...PLINKO_SNAIL_IDS]);
export const isWheelExclusive = (species) => WHEEL_EXCLUSIVE.has(species);
export const fossilKindOf = (species) => EXTINCT_FOSSIL[species] || null;
export const typeOf = (species) => SPECIES[species]?.[0] || null;
export const rarityOf = (species) => SPECIES[species]?.[1] || 1;
/** The types some species has: the ones worth naming on a card or a chart. */
export const LIVE_TYPES = Object.keys(TYPES).filter((type) => Object.values(SPECIES).some(([t]) => t === type));
export const BOUNTY_TYPES = MODERN_TYPES.filter((type) => LIVE_TYPES.includes(type));
/** 1 if a bug of type `a` beats one of type `b`, -1 if it is the other way round, 0 if neither. */
export const edge = (a, b) => (TYPES[a]?.beats.includes(b) ? 1 : TYPES[b]?.beats.includes(a) ? -1 : 0);
/** The types that beat `type`, by key. */
export const weakTo = (type) => Object.keys(TYPES).filter((other) => TYPES[other].beats.includes(type));

// What an edge is worth to each hit: true 2x / 0.5x type effectiveness with zero hidden multipliers.
export const EDGE = { strong: 2, weak: 0.5 };

/** What a hit of `moveType` is multiplied by against a target of `targetType` (honours Fire Ant rafting vs Water). */
export const moveTypeEdge = (moveType, targetType, { attSpecies = null, defSpecies = null } = {}) => {
  if (!moveType || !targetType || attSpecies === 'steeze' || defSpecies === 'steeze') return 1;
  if (moveType === 'normal' || targetType === 'normal') return 1;
  if ((attSpecies === 'solenopsis' && targetType === 'water') || (defSpecies === 'solenopsis' && moveType === 'water')) return 1;
  const e = edge(moveType, targetType);
  return e > 0 ? EDGE.strong : e < 0 ? EDGE.weak : 1;
};

/** What a species-typed hit from `attacker` is multiplied by against `target`. */
export const typeEdge = (attacker, target) => moveTypeEdge(typeOf(attacker), typeOf(target), { attSpecies: attacker, defSpecies: target });

// How often a common, an uncommon and a rare turn up, to each other: as a wild bug in the mine on any day (rares
// only from RARE_TIER up), and in an egg, which is always a common.
export const WILD_ODDS = { 1: 10, 2: 4, 3: 1 };
export const RARE_TIER = 3;
export const RARE_RARITY = 3;
export const isRarePlus = (species) => rarityOf(species) >= RARE_RARITY;

const IGNORE_EFF = new Set(['heal', 'bounce', 'clam', 'dead', 'flourish', 'swap', 'snack']);
/** Type matchup chip shown on move & squad buttons (accepts move type OR species; honours fire ants rafting over Water). */
export function matchupTag(moveOrAttSpecies, defSpecies, effect = 'strike', attSpecies = null) {
  if (!moveOrAttSpecies || !defSpecies || moveOrAttSpecies === 'steeze' || defSpecies === 'steeze' || attSpecies === 'steeze') return null;
  if (IGNORE_EFF.has(effect)) return null;
  const knownType = Boolean(MOVE_TYPES[moveOrAttSpecies]);
  const at = knownType ? moveOrAttSpecies : typeOf(moveOrAttSpecies);
  const att = knownType ? attSpecies : moveOrAttSpecies;
  const dt = typeOf(defSpecies);
  if (!at || !dt || at === 'normal') return null;
  if ((att === 'solenopsis' && dt === 'water') || (defSpecies === 'solenopsis' && at === 'water')) return null;
  const e = edge(at, dt);
  if (e > 0) return { edge: 1, label: '2× CRUSHES', tone: 'super' };
  if (e < 0) return { edge: -1, label: '½× WEAK', tone: 'weak' };
  return null;
}

/** Squad switch card matchup indicator against the active opponent. */
export function squadMatchupTag(candidateSpecies, foeSpecies) {
  return matchupTag(candidateSpecies, foeSpecies, 'strike') || { edge: 0, label: 'EVEN', tone: 'even' };
}
