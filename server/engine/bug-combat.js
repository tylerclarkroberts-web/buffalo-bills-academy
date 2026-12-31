import { BY_ID, ABILITY_LEVELS, LEVEL_CAP } from './creatures.js';
import { TYPES, typeOf, rarityOf } from './bug-types.js';

export const MOVE_IDS = ['basic', 'technique', 'coverage', 'capstone', 'signature', 'normal'];
export const SIGNATURE_LEVEL = 7;
export const LOADOUT_MAX = 6;
const STEEZE_MOVE_IDS = ['basic', 'technique', 'signature', 'tactic', 'capstone'];
const STEEZE_LEVELS = [1, 1, 4, 7, 10];

export const STANCES = {
  balanced: { id: 'balanced', name: 'Balanced', description: 'Left alone, it picks whatever hits hardest as things stand. Normal damage and defence.', damage: 1, taken: 1 },
  aggressive: { id: 'aggressive', name: 'Aggressive', description: 'Left alone, it reaches for piercing, venom and heavy hits first. Deal and take 8% more direct attack damage.', damage: 1.08, taken: 1.08 },
  defensive: { id: 'defensive', name: 'Defensive', description: 'Left alone, it heals and guards first. Deal and take 8% less direct attack damage.', damage: 0.92, taken: 0.92 },
};

// Visible power bonus printed directly on every move card by rarity tier (zero invisible damage perks).
export const RARITY_POWER_BONUS = { 1: 0, 2: 2, 3: 4, 4: 7 };

// Per-species kit: [basicAnim, techEff, techAnim, covType, covEff, covAnim, capstoneName, capEff, capAnim].
// Every species' 3 original names (bugs.js abilities) sit at basic/technique/coverage, plus its capstone.
// Coverage (`tier 2`, Lv 4) always carries an off-type that beats at least one of the species' natural counters.
const KITS = {
  // Flier (weak to ambush, dazzle, sonic)
  phrictus:       ['horn',  'guard',  'shell',  'dazzle',  'weaken', 'beam',   'Five-Point Lance',       'pierce', 'lance'],
  pyrops:         ['lance', 'pierce', 'lance',  'dazzle',  'weaken', 'beam',   'Longan Sip',             'heal',   'mend'],
  nemoptera:      ['dive',  'weaken', 'dive',   'dazzle',  'guard',  'beam',   'Lacewing Needle',        'pierce', 'lance'],
  mantispa:       ['slash', 'guard',  'slash',  'dazzle',  'drain',  'beam',   'Lightning Pincer',       'pierce', 'jaws'],
  polyphylla:     ['dive',  'guard',  'shell',  'brawler', 'pierce', 'horn',   'Forest Rest',            'heal',   'mend'],
  megachile:      ['jaws',  'pierce', 'jaws',   'brawler', 'guard',  'shell',  'Bacan Nectar',           'heal',   'mend'],
  // Brawler (weak to flier, toxic, water)
  ceroplophana:   ['horn',  'guard',  'shell',  'shell',   'pierce', 'horn',   'Sumatran Second Wind',   'heal',   'mend'],
  lamprima:       ['jaws',  'guard',  'shell',  'dazzle',  'weaken', 'beam',   'Eucalypt Rest',          'heal',   'mend'],
  macrodontia:    ['jaws',  'pierce', 'jaws',   'ambush',  'weaken', 'shadow', 'Longhorn Recovery',      'heal',   'mend'],
  manticora:      ['jaws',  'weaken', 'shadow', 'ambush',  'pierce', 'jaws',   'Nightfall Recovery',     'heal',   'mend'],
  trachelophorus: ['horn',  'guard',  'horn',   'ambush',  'pierce', 'shadow', 'Rolled-Leaf Rest',       'heal',   'mend'],
  odontomachus:   ['jaws',  'pierce', 'jaws',   'sonic',   'guard',  'sonic',  'Another Nest',           'heal',   'mend'],
  // Shell (weak to brawler, ambush, fire)
  eupholus:       ['horn',  'guard',  'shell',  'dazzle',  'weaken', 'beam',   'Blue Scale Lance',       'pierce', 'lance'],
  pachyrhynchus:  ['beam',  'guard',  'shell',  'water',   'weaken', 'wave',   'Island Piercer',         'pierce', 'lance'],
  helicopsyche:   ['shell', 'weaken', 'shell',  'water',   'guard',  'wave',   'Spiral Lance',           'pierce', 'lance'],
  onymacris:      ['shell', 'guard',  'shell',  'water',   'weaken', 'wave',   'Desert Piercer',         'pierce', 'horn'],
  heteropteryx:   ['jaws',  'weaken', 'sonic',  'flier',   'spines', 'dive',   'Nymph Spike',            'pierce', 'lance'],
  phloeodes:      ['shell', 'guard',  'shell',  'toxic',   'weaken', 'spray',  'Eight Good Years',       'pierce', 'jaws'],
  dryococelus:    ['jaws',  'guard',  'shell',  'water',   'pierce', 'wave',   'Twenty-Four Left',       'weaken', 'spines'],
  // Toxic (weak to shell, flier, water)
  platymeris:     ['lance', 'venom',  'spray',  'ambush',  'drain',  'drain',  'Two-Spot Carapace',      'guard',  'shell'],
  sphaerocoris:   ['beam',  'venom',  'spray',  'brawler', 'guard',  'shell',  'Picasso Recovery',       'heal',   'mend'],
  graphocephala:  ['dive',  'venom',  'spray',  'fire',    'weaken', 'flame',  'Meadow Renewal',         'heal',   'mend'],
  dasymutilla:    ['jaws',  'venom',  'lance',  'sonic',   'spines', 'sonic',  'Nectar Stop',            'heal',   'mend'],
  peruphasma:     ['lance', 'venom',  'spray',  'dazzle',  'spines', 'beam',   'Schinus Leaves',         'heal',   'mend'],
  ampulex:        ['jaws',  'drain',  'drain',  'ambush',  'pierce', 'shadow', 'One Egg',                'egg',    'egg'],
  colobopsis:     ['jaws',  'venom',  'spray',  'brawler', 'guard',  'shell',  'Sixty Metres Up',        'pierce', 'spray'],
  menacanthus:    ['jaws',  'venom',  'lance',  'ambush',  'weaken', 'shadow', 'Will Not Come Off',      'pierce', 'jaws'],
  chrysomallon:   ['shell', 'guard',  'shell',  'fire',    'spines', 'flame',  'Iron-Sulfide Forge',     'pierce', 'shell'],
  polymita:       ['beam',  'weaken', 'beam',   'flier',   'drain',  'dive',   'Baracoa Prism',          'heal',   'mend'],
  conus:          ['lance', 'venom',  'spray',  'water',   'pierce', 'wave',   'Harpoon Tooth',          'pierce', 'spray'],
  janthina:       ['wave',  'guard',  'wave',   'dazzle',  'weaken', 'beam',   'Bubble-Raft Surge',      'heal',   'mend'],
  cypraea:        ['shell', 'guard',  'shell',  'water',   'pierce', 'wave',   'Porcelain Gleam',        'heal',   'mend'],
  papustyla:      ['beam',  'weaken', 'beam',   'flier',   'drain',  'dive',   'Manus Canopy Flash',     'heal',   'mend'],
  // Ambush (weak to toxic, dazzle, fire)
  pseudocreobotra:['slash', 'weaken', 'beam',   'brawler', 'drain',  'slash',  'Flower Renewal',         'heal',   'mend'],
  deroplatys:     ['shadow','guard',  'shell',  'flier',   'weaken', 'dive',   'Forest Renewal',         'heal',   'mend'],
  empusa:         ['shadow','weaken', 'shadow', 'brawler', 'pierce', 'jaws',   'Night-Sap Recovery',     'heal',   'mend'],
  acanthaspis:    ['shadow','guard',  'shell',  'brawler', 'weaken', 'shadow', 'Assassin Secretion',     'venom',  'spray'],
  umbonia:        ['lance', 'spines', 'spines', 'shell',   'guard',  'shell',  'Sapling Revival',        'heal',   'mend'],
  myrmeleon:      ['jaws',  'pierce', 'jaws',   'shell',   'weaken', 'shell',  'Cocoon of Sand',         'heal',   'mend'],
  meganeura:      ['dive',  'pierce', 'slash',  'flier',   'weaken', 'dive',   'Seventy Centimetres',    'guard',  'shell'],
  // Dazzle (weak to brawler, shell, sonic)
  phrixothrix:    ['beam',  'weaken', 'beam',   'fire',    'pierce', 'flame',  'Railway Renewal',        'heal',   'mend'],
  chrysochroa:    ['beam',  'pierce', 'beam',   'flier',   'weaken', 'dive',   'Summer Renewal',         'heal',   'mend'],
  phanaeus:       ['horn',  'guard',  'shell',  'brawler', 'pierce', 'horn',   'Rainbow Renewal',        'heal',   'mend'],
  sagra:          ['lance', 'weaken', 'dive',   'brawler', 'pierce', 'horn',   'Leaf-Sap Renewal',       'heal',   'mend'],
  bocydium:       ['horn',  'weaken', 'beam',   'flier',   'guard',  'dive',   'Globe Drill',            'pierce', 'horn'],
  photuris:       ['beam',  'weaken', 'beam',   'fire',    'drain',  'drain',  'Dusk Piercer',           'pierce', 'dive'],
  arachnocampa:   ['beam',  'weaken', 'beam',   'water',   'drain',  'wave',   'Silk Hammock',           'guard',  'shell'],
  // Fire (weak to flier, brawler, water)
  brachinus:      ['flame', 'pierce', 'flame',  'toxic',   'weaken', 'spray',  'Pressure Shield',        'bounce', 'brace'],
  pheropsophus:   ['flame', 'venom',  'spray',  'toxic',   'pierce', 'flame',  'Boiling Cloud',          'bounce', 'brace'],
  melanophila:    ['jaws',  'pierce', 'lance',  'dazzle',  'weaken', 'beam',   'Fresh Burn',             'heal',   'mend'],
  solenopsis:     ['jaws',  'venom',  'spray',  'ambush',  'guard',  'wave',   'Unconquered',            'pierce', 'flame'],
  pyrrhocoris:    ['flame', 'guard',  'shell',  'toxic',   'weaken', 'spray',  'Extra Instar',           'pierce', 'horn'],
  // Sonic (weak to shell, toxic, fire)
  brevisana:      ['dive',  'weaken', 'sonic',  'brawler', 'pierce', 'sonic',  'Midday Chorus',          'heal',   'mend'],
  micronecta:     ['wave',  'heal',   'mend',   'water',   'guard',  'wave',   'Calibration Check',      'pierce', 'sonic'],
  bertholdia:     ['dive',  'jam',    'jam',    'flier',   'weaken', 'dive',   'Highest Click Rate',     'pierce', 'sonic'],
  gromphadorhina: ['shell', 'guard',  'sonic',  'brawler', 'weaken', 'horn',   'Breeding Rights',        'pierce', 'sonic'],
  gryllotalpa:    ['jaws',  'pierce', 'horn',   'brawler', 'weaken', 'sonic',  'Sunset Solo',            'heal',   'mend'],
  // Water (weak to ambush, dazzle, sonic)
  lethocerus:     ['jaws',  'pierce', 'jaws',   'toxic',   'drain',  'drain',  'Pond Recovery',          'heal',   'mend'],
  dytiscus:       ['jaws',  'pierce', 'jaws',   'dazzle',  'guard',  'beam',   'Bubble Breath',          'heal',   'mend'],
  notonecta:      ['wave',  'pierce', 'lance',  'dazzle',  'weaken', 'beam',   'Hundred and Twenty Days','heal',   'mend'],
  gyrinus:        ['wave',  'weaken', 'wave',   'shell',   'guard',  'shell',  'Split Sight',            'pierce', 'dive'],
  halobates:      ['wave',  'weaken', 'wave',   'dazzle',  'pierce', 'beam',   'Plastic Jug Nursery',    'heal',   'mend'],
  // Stone (weak to brawler, water, sonic, abyss)
  arthropleura:   ['horn',  'guard',  'shell',  'amber',   'spines', 'spines', 'Howick Slab',            'pierce', 'horn'],
  isotelus:       ['shell', 'guard',  'shell',  'dazzle',  'weaken', 'beam',   'Churchill Limestone',    'pierce', 'horn'],
  hallucigenia:   ['lance', 'spines', 'spines', 'flier',   'weaken', 'dive',   'Burgess Shale',          'guard',  'shell'],
  // Amber (weak to stone, fire, toxic, dazzle)
  titanomyrma:    ['jaws',  'weaken', 'spray',  'water',   'guard',  'wave',   'Eocene Swarm',           'heal',   'mend'],
  pseudopulex:    ['lance', 'drain',  'drain',  'brawler', 'pierce', 'jaws',   'Saurian Gorge',          'weaken', 'slash'],
  chimerarachne:  ['jaws',  'venom',  'spray',  'water',   'weaken', 'wave',   'Burmese Resin',          'pierce', 'slash'],
  // Abyss (weak to amber, flier, ambush, shell)
  jaekelopterus:  ['jaws',  'pierce', 'jaws',   'fire',    'weaken', 'flame',  'Willwerath Clamp',       'guard',  'shell'],
  pulmonoscorpius:['lance', 'venom',  'spray',  'dazzle',  'pierce', 'beam',   'East Kirkton Venom',     'drain',  'drain'],
  anomalocaris:   ['slash', 'pierce', 'jaws',   'stone',   'weaken', 'horn',   'Three-Animal Clamp',     'drain',  'drain'],
  // Beyond Shaft 13. These are their Barn kits, separate from field behaviour.
  hallucinochrysa:['jaws',  'guard',  'shell',  'flier',   'weaken', 'dive',   'Scrap Heap',             'spines', 'spines'],
  darwinylus:     ['horn',  'weaken', 'spray',  'amber',   'guard',  'shell',  'Last Pollination',       'pierce', 'horn'],
  ceratomyrmex:   ['jaws',  'pierce', 'jaws',   'water',   'weaken', 'wave',   'Vertical Vice',          'guard',  'shell'],
  kalligramma:    ['dive',  'weaken', 'beam',   'brawler', 'drain',  'drain',  'Jurassic Kaleidoscope', 'pierce', 'lance'],
  opabinia:       ['jaws',  'pierce', 'lance',  'stone',   'guard',  'shell',  'Backwards Bite',         'drain',  'drain'],
  callichimaera:  ['jaws',  'guard',  'shell',  'sonic',   'weaken', 'wave',   'Perplexing Pinch',       'pierce', 'jaws'],
  secondhand:     ['slash', 'pierce', 'slash',  'water',   'drain',  'drain',  'Yesterday Again',        'heal',   'mend'],
  uniontick:      ['jaws',  'drain',  'drain',  'dazzle',  'weaken', 'beam',   'Paid Leave',             'heal',   'mend'],
  euphoberia:      ['shell', 'guard', 'shell', 'flier', 'weaken', 'dive', 'Barbed Ring', 'spines', 'spines'],
  mazothairos:     ['dive', 'guard', 'shell', 'flier', 'pierce', 'dive', 'Forest Canopy', 'weaken', 'beam'],
  eophyllium:      ['slash', 'weaken', 'shadow', 'brawler', 'pierce', 'lance', 'Messel Mulch', 'heal', 'mend'],
  archaboilus:     ['sonic', 'weaken', 'sonic', 'water', 'pierce', 'sonic', 'Jurassic Encore', 'guard', 'shell'],
  cascoplecia:     ['dive', 'guard', 'beam', 'water', 'weaken', 'spray', 'Three Light Signal', 'pierce', 'lance'],
  aethiocarenus:   ['jaws', 'venom', 'spray', 'brawler', 'guard', 'shell', 'About Face', 'pierce', 'jaws'],
  mesophyletis:    ['lance', 'guard', 'shell', 'brawler', 'pierce', 'horn', 'Drill Press', 'weaken', 'lance'],
  jeholopsyche:    ['lance', 'drain', 'drain', 'water', 'weaken', 'wave', 'Last Drop', 'heal', 'mend'],
  marrella:        ['wave', 'weaken', 'wave', 'stone', 'pierce', 'horn', 'Gill Net', 'guard', 'shell'],
  wiwaxia:         ['shell', 'spines', 'spines', 'dazzle', 'weaken', 'beam', 'Under the Scales', 'heal', 'mend'],
  aegirocassis:    ['wave', 'guard', 'shell', 'stone', 'drain', 'drain', 'Ordovician Tide', 'pierce', 'wave'],
  tokummia:        ['jaws', 'pierce', 'jaws', 'fire', 'weaken', 'flame', 'Valve Closure', 'guard', 'shell'],
  mongolarachne:   ['slash', 'weaken', 'shadow', 'flier', 'pierce', 'jaws', 'Feathered Snare', 'drain', 'drain'],
  gigatitan:       ['jaws', 'guard', 'shell', 'flier', 'weaken', 'beam', 'Titan Crush', 'pierce', 'jaws'],
  mazoscolopendra: ['slash', 'venom', 'spray', 'flier', 'pierce', 'jaws', 'Full Extension', 'weaken', 'wave'],
  rhyniella:       ['horn', 'guard', 'shell', 'flier', 'weaken', 'beam', 'Spring Loaded', 'pierce', 'horn'],
  archaea:         ['lance', 'pierce', 'jaws', 'sonic', 'weaken', 'sonic', 'Long Distance Bite', 'drain', 'drain'],
  megamonodontium: ['slash', 'guard', 'shell', 'flier', 'pierce', 'dive', 'Down the Hatch', 'bounce', 'brace'],
  douglassarachne: ['slash', 'spines', 'spines', 'flier', 'pierce', 'lance', 'Thicket Wall', 'guard', 'shell'],
  sirenobethylus:  ['jaws', 'jam', 'jaws', 'sonic', 'weaken', 'sonic', 'Parting Gift', 'egg', 'egg'],
  deinocroton:     ['jaws', 'drain', 'drain', 'water', 'weaken', 'spray', 'Eight Refills', 'heal', 'mend'],
  meganeuropsis:   ['dive', 'pierce', 'slash', 'flier', 'weaken', 'dive', 'Clear the Canopy', 'guard', 'shell'],
  pambdelurion:    ['jaws', 'weaken', 'spray', 'stone', 'pierce', 'horn', 'Triple Grinder', 'drain', 'drain'],
  pterygotus:      ['slash', 'pierce', 'jaws', 'water', 'weaken', 'spray', 'Estuary Shears', 'guard', 'shell'],
  brontoscorpio:   ['slash', 'venom', 'spray', 'stone', 'pierce', 'jaws', 'Silurian Sting', 'guard', 'shell'],
  hibbertopterus:  ['horn', 'guard', 'shell', 'shell', 'weaken', 'spray', 'Mud Dredge', 'bounce', 'brace'],
  hurdia:          ['spray', 'guard', 'shell', 'flier', 'weaken', 'beam', 'Hollow Prow', 'heal', 'mend'],
  sanctacaris:     ['jaws', 'pierce', 'slash', 'sonic', 'weaken', 'dive', 'Ten-Claw Snare', 'drain', 'drain'],
  clatrotitan:     ['sonic', 'weaken', 'slash', 'flier', 'pierce', 'beam', 'Triassic Gong', 'guard', 'shell'],
  coxoplectoptera: ['dive', 'pierce', 'slash', 'flier', 'weaken', 'lance', 'Mantis Drop', 'drain', 'drain'],
  dynastes:        ['horn', 'guard', 'shell', 'stone', 'pierce', 'horn', 'Colossus Gore', 'bounce', 'brace'],
  goliathscorpio:  ['slash', 'venom', 'pierce', 'fire', 'weaken', 'jaws', 'Emperor Sting', 'guard', 'shell'],
  acidpulex:       ['dive', 'drain', 'spray', 'toxic', 'venom', 'jaws', 'Acid Bloodbath', 'drain', 'drain'],
};

// No cooldowns. A move is held back by its own price instead: a lower hit chance, a set number of uses a fight
// (`uses`), or an extra effect that gets less likely each time the same move is used turn after turn (`fades`: 100%,
// then 50%, then 25%). `still` moves do no damage.
export const REPEAT_FADE = 0.5;
export const EFFECTS = {
  strike:    { power: 15, accuracy: 0.94, priority: 0, criticalChance: 0.08, description: 'A reliable direct attack.' },
  guard:     { power: 12, accuracy: 0.92, priority: 0, guard: 0.5, fades: true, criticalChance: 0.08, description: 'Attack and halve the next incoming attack. Guard does not block venom.' },
  venom:     { power: 11, accuracy: 0.92, priority: 0, venom: 5, duration: 2, criticalChance: 0.08, description: 'On hit, poison for two turns. A poisoned bug cannot be poisoned again until it wears off.' },
  pierce:    { power: 17, accuracy: 0.80, priority: 0, criticalChance: 0.16, description: 'Shatters braces and counters (1.25× dmg), ignores high Defense and half a guard, with double crit odds.' },
  heal:      { power: 0,  accuracy: 1,    priority: 0, heal: 22, uses: 2, still: true, description: 'Recover HP instead of attacking. Twice a fight. Left alone, a bug waits until 65% HP or lower.' },
  weaken:    { power: 13, accuracy: 0.92, priority: 0, weaken: 0.65, fades: true, criticalChance: 0.08, description: 'On hit, reduce the next enemy attack by 35%. Does not stack.' },
  flourish:  { power: 0,  accuracy: 1,    priority: 0, still: true, description: 'A short show. It does no damage.' },
  drain:     { power: 14, accuracy: 0.92, priority: 0, drain: 0.5, fades: true, criticalChance: 0.08, description: 'On hit, drink half the damage dealt back as HP.' },
  bounce:    { power: 0,  accuracy: 1,    priority: 2, bounce: 1, fades: true, still: true, description: 'Priority +2. Brace this round: if the opponent attacks into it without Pierce, all of its damage goes back.' },
  spines:    { power: 13, accuracy: 0.92, priority: 0, spines: 0.4, fades: true, criticalChance: 0.08, description: 'Attack and raise spines. The next attack to land on this bug costs the attacker 40% of the damage it does.' },
  egg:       { power: 10, accuracy: 0.92, priority: 0, egg: 16, hatch: 3, criticalChance: 0.08, description: 'On hit, lay an egg on the opponent. It hatches at the start of its third turn from now, through defence and guard. One egg at a time.' },
  jam:       { power: 15, accuracy: 0.92, priority: 0, jam: 3, fades: true, criticalChance: 0.08, description: 'On hit, the last special the opponent used stays out of reach for three more of its turns.' },
  // Signature families (one per species, level 7). Each one fails sometimes, and a failed one does nothing.
  jump:      { power: 10, accuracy: 1,    priority: 2, criticalChance: 0.08, jump: [0.65, 0.05, 0.35, 0.9], description: 'Priority +2, first turn in the ring only. Works 65% of the time, 5 points more or less for each point of Speed over or under the foe: a small hit and the foe loses its turn. A false start does nothing.' },
  lurk:      { power: 16, accuracy: 0.92, priority: 1, criticalChance: 0.08, description: 'Priority +1. Hits only if the foe is attacking this round. If the foe heals, braces or holds back, it does nothing.' },
  clam:      { power: 0,  accuracy: 1,    priority: 2, parry: 0.6, back: 0.3, fades: true, still: true, description: 'Priority +2. Blocks 60% of this round\'s hit, Pierce included, and sends 30% back. Used turn after turn it gets less likely to work.' },
  dead:      { power: 0,  accuracy: 1,    priority: 2, fool: 0.65, uses: 1, still: true, description: 'Priority +2, once a fight. 65%: this round\'s hit does half and cannot knock it out. Otherwise the foe pokes it with a stick and the hit does 25% more.' },
  heckle:    { power: 10, accuracy: 0.9,  priority: 0, heckle: 3, criticalChance: 0.08, description: 'A small, loud hit. If it lands, the foe can only use moves that do damage for its next three turns.' },
  startle:   { power: 8,  accuracy: 0.95, priority: 1, criticalChance: 0.08, startle: 0.5, fades: true, description: 'Priority +1. A small hit, and half the time the foe loses its turn. Used turn after turn it gets less likely to work.' },
  dash:      { power: 12, accuracy: 0.9,  priority: 0, dodge: 0.5, criticalChance: 0.08, description: 'On a hit, the next standing bug from the stalls comes in for free. With nobody to tag in, it hits and gets clear: if it went first, the foe\'s attack this round has a 50% chance to swing at nothing.' },
  haymaker:  { power: 26, accuracy: 0.7,  priority: 0, criticalChance: 0.08, description: 'A big swing that lands 70% of the time.' },
  tackle:    { power: 12, accuracy: 1,    priority: 0, criticalChance: 0.08, description: 'Always 100% type-even. A straightforward physical check with steady aim.' },
  quick:     { power: 10, accuracy: 1,    priority: 1, criticalChance: 0.08, description: 'Priority +1, always 100% type-even. Strikes first with a quick, sure lunge.' },
  cleave:    { power: 12, accuracy: 0.95, priority: 0, criticalChance: 0.2,  description: 'Always 100% type-even. A sharp cut or clamp with a 20% critical-hit chance.' },
  headbutt:  { power: 11, accuracy: 0.95, priority: 0, startle: 0.25, fades: true, criticalChance: 0.08, description: 'Always 100% type-even. If this bug acts first, 25% chance the foe loses its turn. Fades when repeated.' },
  swift:     { power: 11, accuracy: 1,    priority: 0, sureHit: true, criticalChance: 0.08, description: 'Always 100% type-even and never misses, ignoring speed dodge, traits and dark flicker.' },
  takedown:  { power: 15, accuracy: 0.88, priority: 0, recoil: 0.25, criticalChance: 0.08, description: 'Always 100% type-even. A full-weight charge that costs the attacker 25% of the damage dealt.' },
  burst:     { power: 60, accuracy: 0.85, priority: 0, uses: 1, criticalChance: 0.08, description: 'An enormous hit. If it knocks the foe out the bug hangs on at 1 HP; if not, it faints.' },
};
export const STILL_EFFECTS = Object.keys(EFFECTS).filter((k) => EFFECTS[k].still);

// One signature per species: [family, name]. From a fact on its sheet (server/engine/bugs.js).
export const SIGNATURES = {
  ceroplophana: ['haymaker', 'Bigger Male, Bigger Horn'], bocydium: ['startle', 'What Are the Globes For'],
  phrictus: ['startle', 'Hind-Wing Flash'], pyrops: ['startle', 'No Light Whatsoever'],
  graphocephala: ['dash', 'Nuisance to Park Visitors'], umbonia: ['clam', 'Mother Stays Put'],
  trachelophorus: ['haymaker', 'Knocked Off the Leaf'], eupholus: ['clam', 'Tuck and Shine'],
  pachyrhynchus: ['dead', 'Survives the Bird'], platymeris: ['lurk', 'Bite Worse Than a Bee'],
  acanthaspis: ['dead', 'Ball of Dead Ants'], helicopsyche: ['clam', 'Into the Spiral'],
  chrysochroa: ['startle', 'Tamamushi-iro'], lamprima: ['haymaker', 'Off My Log'],
  onymacris: ['clam', 'Under the Sand'], brachinus: ['jump', 'First Pop'],
  phrixothrix: ['startle', 'Lights On'], macrodontia: ['haymaker', '17.7 Centimetres'],
  sagra: ['dash', 'Off the Kudzu'], manticora: ['jump', 'Out of the Dark'],
  heteropteryx: ['lurk', 'Scissor Snap'], mantispa: ['jump', 'Under 60 Milliseconds'],
  nemoptera: ['dash', 'Above 17 Degrees'], pseudocreobotra: ['lurk', 'Pollinate Me'],
  deroplatys: ['dead', 'Drop and Lie Still'], empusa: ['lurk', 'Rarely Found'],
  polyphylla: ['haymaker', 'Full Fan'], phanaeus: ['clam', 'Cement Coat'],
  lethocerus: ['lurk', 'Stays Put'], sphaerocoris: ['heckle', 'Nasty Smell'],
  pheropsophus: ['dead', 'Twelve to 107 Minutes'], melanophila: ['jump', 'Smelled It From 12 km'],
  solenopsis: ['haymaker', '14 Million a Year'], pyrrhocoris: ['startle', 'Red and Black'],
  brevisana: ['heckle', 'Louder Than Second Place'], micronecta: ['heckle', 'Checked the Instruments'],
  bertholdia: ['dash', 'Out of the Beam'], gromphadorhina: ['jump', 'Jump the Queue'],
  gryllotalpa: ['heckle', 'Heard 600 m Away'], dytiscus: ['haymaker', 'Wet Road Dive'],
  notonecta: ['lurk', '70 to 140 Hertz'], gyrinus: ['dash', 'Fast Circles'],
  halobates: ['dash', 'Blown Ashore'], phloeodes: ['clam', 'Run Over by a Car'],
  photuris: ['lurk', 'Wrong Firefly'], arachnocampa: ['lurk', 'Thirty Threads'],
  myrmeleon: ['lurk', 'Bottom of the Pit'], odontomachus: ['jump', 'Trigger Hair'],
  dasymutilla: ['clam', 'Squeak and Brace'], peruphasma: ['startle', 'Small Red Wings'],
  ampulex: ['startle', '72 Hours of Nothing'], colobopsis: ['burst', 'On Purpose'],
  dryococelus: ['dead', 'Believed Extinct'], megachile: ['haymaker', 'Largest Bee Alive'],
  meganeura: ['dash', 'Coal Forest Pass'], menacanthus: ['lurk', 'Already On You'],
  chrysomallon: ['clam', 'Magnetic Iron'], polymita: ['startle', 'Painted Spiral'], conus: ['lurk', 'Insulin Cloud'], janthina: ['jump', 'Upside-Down Raft'],
  cypraea: ['clam', 'Royal Mantle'], papustyla: ['startle', 'Emerald Flash'],
  arthropleura: ['haymaker', 'Two Point Six Three Metres'], isotelus: ['clam', 'Roll Up'],
  titanomyrma: ['haymaker', 'Hummingbird Weight'], pseudopulex: ['lurk', 'Backward Bristles'],
  jaekelopterus: ['haymaker', 'Two and a Half Metres'], pulmonoscorpius: ['jump', 'Daylight Hunter'],
  hallucigenia: ['dead', 'Wrong Way Up'], chimerarachne: ['lurk', 'Feels It Behind'],
  anomalocaris: ['startle', 'Three Separate Animals'],
  hallucinochrysa: ['lurk', 'Something in the Brush'], darwinylus: ['dash', '126 Grains'],
  ceratomyrmex: ['haymaker', 'Up Goes the Roach'], kalligramma: ['startle', 'Two Huge Eyes'],
  opabinia: ['jump', 'Saw You First'], callichimaera: ['clam', 'Out With Both Oars'],
  secondhand: ['dash', 'Three Seconds Ago'], uniontick: ['clam', 'Mandatory Break'],
  euphoberia: ['clam', 'Hands Off the Handrail'], mazothairos: ['dash', 'First Three Pairs'],
  eophyllium: ['lurk', 'Also a Leaf'], archaboilus: ['heckle', 'Six Point Four'],
  cascoplecia: ['dash', 'Eyes on the Roof'], aethiocarenus: ['startle', 'Look Behind You'],
  mesophyletis: ['jump', 'Seed Money'], jeholopsyche: ['dash', 'Brought a Straw'],
  marrella: ['dash', 'Paddle Out'], wiwaxia: ['clam', 'Fifty Rows Deep'],
  aegirocassis: ['haymaker', 'Bottomless Brunch'], tokummia: ['jump', 'Half a Hundred'],
  mongolarachne: ['lurk', 'Web of Lies'], gigatitan: ['haymaker', 'Caught in the Act'],
  mazoscolopendra: ['jump', 'Twenty One Pairs'], rhyniella: ['dash', 'Four Little Heads'],
  archaea: ['lurk', 'Follow the Thread'], megamonodontium: ['startle', 'Wrong Doormat'],
  douglassarachne: ['clam', 'Keep Off the Grass'], sirenobethylus: ['jump', 'Mind the Back End'],
  deinocroton: ['dead', 'Playing Undead'], meganeuropsis: ['dash', 'Low Clearance'], pambdelurion: ['haymaker', 'All Teeth'],
  pterygotus: ['dash', 'Rudder Surge'], brontoscorpio: ['haymaker', 'Thunder Tail'], hibbertopterus: ['clam', 'Bottom Feeder'],
  hurdia: ['burst', 'Silt Curtain'], sanctacaris: ['lurk', 'Gift Wrapped'], clatrotitan: ['heckle', 'Sound Check'], coxoplectoptera: ['jump', 'Unexpected Guest'],
  dynastes: ['haymaker', 'Titan Flip'], goliathscorpio: ['dash', 'Magma Lance'], acidpulex: ['jump', 'Mine Acid Frenzy'],
};
export const NORMAL_CATALOG = {
  tackle:   { effect: 'tackle',   name: 'Tackle',       anim: 'shell' },
  quick:    { effect: 'quick',    name: 'Quick Attack', anim: 'feint' },
  slash:    { effect: 'cleave',   name: 'Slash',        anim: 'slash' },
  visegrip: { effect: 'cleave',   name: 'Vise Grip',    anim: 'jaws' },
  headbutt: { effect: 'headbutt', name: 'Headbutt',     anim: 'horn' },
  swift:    { effect: 'swift',    name: 'Swift',        anim: 'beam' },
  takedown: { effect: 'takedown', name: 'Take Down',    anim: 'horn' },
};
export const NORMALS = {
  // Flier
  phrictus: ['headbutt', 3], pyrops: ['quick', 2], nemoptera: ['swift', 5], mantispa: ['quick', 1], polyphylla: ['tackle', 1], megachile: ['visegrip', 5],
  // Brawler
  ceroplophana: ['tackle', 1], lamprima: ['visegrip', 1], macrodontia: ['takedown', 6], manticora: ['slash', 5], trachelophorus: ['headbutt', 2], odontomachus: ['quick', 2],
  // Shell
  eupholus: ['tackle', 1], pachyrhynchus: ['headbutt', 6], helicopsyche: ['tackle', 1], onymacris: ['tackle', 1], heteropteryx: ['takedown', 6], phloeodes: ['headbutt', 6], dryococelus: ['takedown', 6], chrysomallon: ['headbutt', 6],
  // Toxic
  platymeris: ['quick', 3], sphaerocoris: ['tackle', 1], graphocephala: ['swift', 5], dasymutilla: ['headbutt', 3], peruphasma: ['swift', 5], ampulex: ['slash', 5], colobopsis: ['tackle', 1], menacanthus: ['quick', 1], conus: ['slash', 5],
  // Ambush
  pseudocreobotra: ['slash', 5], deroplatys: ['slash', 6], empusa: ['quick', 2], acanthaspis: ['tackle', 1], umbonia: ['headbutt', 3], myrmeleon: ['visegrip', 1], meganeura: ['takedown', 6],
  // Dazzle
  phrixothrix: ['swift', 5], chrysochroa: ['swift', 5], phanaeus: ['headbutt', 1], sagra: ['takedown', 5], bocydium: ['tackle', 1], photuris: ['quick', 3], arachnocampa: ['swift', 6], polymita: ['swift', 5],
  // Fire
  brachinus: ['quick', 3], pheropsophus: ['visegrip', 3], melanophila: ['quick', 2], solenopsis: ['visegrip', 1], pyrrhocoris: ['quick', 1],
  // Sonic
  brevisana: ['swift', 5], micronecta: ['tackle', 1], bertholdia: ['swift', 5], gromphadorhina: ['takedown', 6], gryllotalpa: ['slash', 6],
  // Water
  lethocerus: ['visegrip', 3], dytiscus: ['tackle', 1], notonecta: ['quick', 2], gyrinus: ['swift', 5], halobates: ['quick', 1], janthina: ['quick', 2],
  cypraea: ['headbutt', 6], papustyla: ['swift', 5],
  // Stone
  arthropleura: ['takedown', 6], isotelus: ['headbutt', 1], hallucigenia: ['tackle', 2],
  // Amber
  titanomyrma: ['takedown', 6], pseudopulex: ['slash', 6], chimerarachne: ['quick', 6],
  // Abyss
  jaekelopterus: ['visegrip', 5], pulmonoscorpius: ['slash', 3], anomalocaris: ['quick', 2],
  // Beyond Shaft 13
  hallucinochrysa: ['tackle', 2], darwinylus: ['swift', 5], ceratomyrmex: ['visegrip', 6], kalligramma: ['swift', 6],
  opabinia: ['visegrip', 1], callichimaera: ['slash', 3], secondhand: ['quick', 6], uniontick: ['headbutt', 3],
  euphoberia: ['tackle', 1], mazothairos: ['takedown', 6], eophyllium: ['slash', 6], archaboilus: ['swift', 6],
  cascoplecia: ['quick', 6], aethiocarenus: ['headbutt', 6], mesophyletis: ['headbutt', 6], jeholopsyche: ['quick', 6],
  marrella: ['swift', 5], wiwaxia: ['tackle', 1], aegirocassis: ['takedown', 6], tokummia: ['visegrip', 3],
  mongolarachne: ['slash', 5], gigatitan: ['takedown', 6], mazoscolopendra: ['quick', 2], rhyniella: ['quick', 1],
  archaea: ['visegrip', 4], megamonodontium: ['takedown', 5], douglassarachne: ['slash', 3],
  sirenobethylus: ['visegrip', 3], deinocroton: ['tackle', 1], meganeuropsis: ['quick', 2], pambdelurion: ['headbutt', 4],
  pterygotus: ['visegrip', 5], brontoscorpio: ['slash', 5], hibbertopterus: ['takedown', 6], hurdia: ['headbutt', 4],
  sanctacaris: ['visegrip', 3], clatrotitan: ['slash', 4], coxoplectoptera: ['quick', 2],
  dynastes: ['takedown', 6], goliathscorpio: ['visegrip', 6], acidpulex: ['quick', 6],
};
const SIGNATURE_ANIM = { jump: 'feint', lurk: 'jaws', clam: 'parry', dead: 'parry', heckle: 'sonic', startle: 'feint', dash: 'dive', haymaker: 'horn', burst: 'spray' };

export function evoPerkFor({ evo = 0, donorSpecies = null, species = null } = {}) {
  if (species === 'steeze' || evo < 2) return null;
  const myType = typeOf(species), donorType = donorSpecies ? typeOf(donorSpecies) : null;
  if (donorType && myType && donorType !== myType && TYPES[donorType]) {
    return { stage: 2, donorType, name: `Donor Splice · ${TYPES[donorType].name}`, description: `Carries ${TYPES[donorType].name} parts: +10% damage to and −10% damage from types ${TYPES[donorType].name} beats.` };
  }
  return { stage: 2, name: 'Reinforced Frame', description: 'Stage III metal chassis: takes 6% less direct hit damage and boosts capstone mastery.' };
}

const STEEZE_EVO_STATS = { hp: 8, atk: 8, def: 7, spd: 8 };
const STEEZE_EVO_MOVES = [
  { id: 'basic', name: 'Calf Flex', level: 1, tier: 0, effect: 'strike', moveType: 'normal', anim: 'horn', power: 28, accuracy: 0.98, priority: 0, criticalChance: 0.18, description: 'Steps in on absurdly sculpted calves for a heavy, reliable hit.' },
  { id: 'technique', name: 'Golf Polo Collar', level: 1, tier: 1, effect: 'guard', moveType: 'normal', anim: 'shell', power: 24, accuracy: 0.96, priority: 0, guard: 0.55, fades: true, criticalChance: 0.14, description: 'Pops the collar, strikes hard, and cuts the next incoming hit by 55%.' },
  { id: 'coverage', name: '$600 Tour Driver', level: 4, tier: 2, effect: 'pierce', moveType: 'normal', anim: 'lance', power: 34, accuracy: 0.94, priority: 0, criticalChance: 0.28, uses: 5, description: 'Shatters braces and counters (1.25× dmg), ignores high Defense and half a guard, with huge crit odds.' },
  { id: 'signature', name: 'Chicken Finger Recovery', level: 7, tier: 2, effect: 'heal', moveType: 'normal', anim: 'mend', power: 0, accuracy: 1, priority: 0, heal: 34, uses: 2, still: true, signature: true, description: 'Orders chicken fingers mid-round and recovers a massive chunk of HP. Twice a fight.' },
  { id: 'capstone', name: 'Run Over My Head', level: 10, tier: 3, effect: 'drain', moveType: 'normal', anim: 'beam', power: 38, accuracy: 0.96, priority: 0, drain: 0.5, criticalChance: 0.25, uses: 4, description: 'A devastating self-deprecating finisher that heals half the damage dealt.' },
];
const TIER_POWER = [0, 2, 4, 10];
export const CAPSTONE_USES = 2;
export const COVERAGE_USES = 4; // the off-type move built to beat its own counters; unlimited, it would come out every turn and type edges would stop mattering
export function movesFor(species, level, legacyAbilities = 0, evo = 0) {
  const bug = BY_ID[species];
  if (!bug) throw new RangeError('Unknown bug species.');
  if (species === 'steeze') {
    if (Number(evo) >= 1) {
      return STEEZE_EVO_MOVES.map((m) => ({ ...m, unlocked: level >= m.level || m.tier < Math.min(3, legacyAbilities) }));
    }
    const names = [...bug.abilities, 'Flex his big calves', 'Order chicken fingers at a restaurant'];
    const flourishes = ['pose', 'wealth', 'golf', 'calves', 'chicken'];
    return STEEZE_MOVE_IDS.map((id, tier) => ({
      id, name: names[tier], level: STEEZE_LEVELS[tier],
      unlocked: level >= STEEZE_LEVELS[tier] || tier < Math.min(3, legacyAbilities),
      tier, effect: 'flourish', moveType: 'dazzle', anim: 'flourish',
      ...EFFECTS.flourish, power: 0, flourish: flourishes[tier],
    }));
  }
  const [basicAnim, techEff, techAnim, covType, covEff, covAnim, capstoneName, capEff, capAnim] = KITS[species];
  const speciesType = typeOf(species);
  const rarityBonus = RARITY_POWER_BONUS[rarityOf(species)] || 0;
  const names = [...bug.abilities, capstoneName];
  const effects = ['strike', techEff, covEff, capEff];
  const moveTypes = [speciesType, speciesType, covType, speciesType];
  const anims = [basicAnim, techAnim, covAnim, capAnim];
  const stageTwo = evo >= 1 && level >= 15;
  const stageThree = evo >= 2 && level >= 23;
  const pureOne = evo === 0 && !bug?.lateBloomer && level >= 15;
  const apexOne = evo === 0 && !bug?.lateBloomer && level >= 23;
  const kit = MOVE_IDS.slice(0, 4).map((id, tier) => {
    const effect = effects[tier], base = EFFECTS[effect], moveType = moveTypes[tier], anim = anims[tier];
    const stabBonus = moveType === speciesType ? 3 : 0;
    const masteryPower = (stageTwo && (tier === 1 || tier === 2) ? 3 : 0)
      + (stageThree && id === 'capstone' ? 5 : 0)
      + (tier === 0 ? (pureOne ? 3 : 0) + (apexOne ? 3 : 0) : 0);
    let guard = base.guard, weaken = base.weaken, venom = base.venom, bounce = base.bounce, description = base.description;
    if (stageThree && id === 'capstone') {
      if (effect === 'bounce') {
        bounce = 1.25;
        description = 'Priority +2. Brace this round: if the opponent attacks into it without Pierce, the hit does nothing and goes back a quarter harder.';
      } else if (effect === 'guard') {
        guard = 0.6;
        description = 'Attack and block 60% of the next incoming attack. Guard does not block venom.';
      } else if (effect === 'weaken') {
        weaken = 0.55;
        description = 'On hit, reduce the next enemy attack by 45%. Does not stack.';
      } else if (effect === 'venom') {
        venom = base.venom + 2;
      }
    }
    const tierExtra = TIER_POWER[tier] || 0;
    const power = base.power ? base.power + tierExtra + stabBonus + rarityBonus + masteryPower : 0;
    const heal = base.heal ? base.heal + tierExtra + rarityBonus + masteryPower : undefined;
    const egg = base.egg ? base.egg + Math.floor(rarityBonus / 2) + (stageThree && id === 'capstone' ? 4 : 0) : undefined;
    const criticalChance = tier === 0 && pureOne && base.criticalChance ? +(base.criticalChance + 0.06).toFixed(2) : base.criticalChance;
    return {
      id, name: names[tier], level: ABILITY_LEVELS[tier],
      unlocked: level >= ABILITY_LEVELS[tier] || tier < Math.min(3, legacyAbilities),
      tier, effect, moveType, anim, ...base, description,
      ...(criticalChance !== undefined ? { criticalChance } : {}),
      ...(id === 'coverage' && !base.uses ? { uses: COVERAGE_USES + (stageTwo ? 1 : 0) } : id === 'capstone' ? { uses: CAPSTONE_USES + (stageTwo || apexOne ? 1 : 0) } : base.uses ? { uses: base.uses + (stageTwo ? 1 : 0) } : {}),
      ...(guard !== undefined ? { guard } : {}),
      ...(weaken !== undefined ? { weaken } : {}),
      ...(venom !== undefined ? { venom } : {}),
      ...(bounce !== undefined ? { bounce } : {}),
      power,
      ...(heal !== undefined ? { heal } : {}),
      ...(egg !== undefined ? { egg } : {}),
    };
  });
  const [family, sigName] = SIGNATURES[species] || ['haymaker', 'Big Swing'], sig = EFFECTS[family];
  const sigCrit = pureOne && sig.criticalChance ? +(sig.criticalChance + 0.06).toFixed(2) : sig.criticalChance;
  const sigUses = apexOne && sig.uses ? sig.uses + 1 : sig.uses;
  kit.push({
    id: 'signature', name: sigName, level: SIGNATURE_LEVEL, unlocked: level >= SIGNATURE_LEVEL,
    tier: 2, effect: family, moveType: speciesType, anim: SIGNATURE_ANIM[family], signature: true, ...sig,
    ...(sigCrit !== undefined ? { criticalChance: sigCrit } : {}),
    ...(sigUses !== undefined ? { uses: sigUses } : {}),
    power: sig.power ? sig.power + 3 + rarityBonus + (pureOne ? 3 : 0) + (apexOne ? 3 : 0) : 0,
  });
  const [normKey, normLevel] = NORMALS[species] || ['tackle', 1];
  const normCat = NORMAL_CATALOG[normKey], normBase = EFFECTS[normCat.effect];
  const normCrit = pureOne && normBase.criticalChance ? +(normBase.criticalChance + 0.06).toFixed(2) : normBase.criticalChance;
  kit.push({
    id: 'normal', name: normCat.name, level: normLevel, unlocked: level >= normLevel,
    tier: 1, effect: normCat.effect, moveType: 'normal', anim: normCat.anim, ...normBase,
    ...(normCrit !== undefined ? { criticalChance: normCrit } : {}),
    power: normBase.power + rarityBonus + (stageTwo || pureOne ? 3 : 0),
  });
  return kit;
}

/** Active ring loadout (the species' 5 moves), plus AI special pool & stance. */
export function battleFor(species, level, legacyAbilities = 0, stored = null, evo = 0) {
  const speciesMoves = movesFor(species, level, legacyAbilities, evo);
  const unlockedSpecies = speciesMoves.filter((m) => m.unlocked);
  const allowed = new Set(unlockedSpecies.map((m) => m.id));
  const preferredOrder = species === 'steeze' && Number(evo) < 1
    ? [...unlockedSpecies.map((m) => m.id).reverse(), 'basic']
    : MOVE_IDS;
  const defaultMoves = [...new Set(preferredOrder.filter((id) => allowed.has(id)))].slice(0, LOADOUT_MAX);
  let moves = defaultMoves;
  if (Array.isArray(stored?.moves) && stored.moves.length) {
    const picked = [...new Set(stored.moves.filter((id) => typeof id === 'string' && allowed.has(id)))].slice(0, LOADOUT_MAX);
    if (picked.length) moves = picked;
  }
  const hasExplicitSpecials = !Array.isArray(stored?.moves) && Array.isArray(stored?.specials);
  const specials = hasExplicitSpecials
    ? [...new Set(stored.specials.filter((id) => unlockedSpecies.some((m) => m.id === id && m.id !== 'basic')))]
    : unlockedSpecies.filter((m) => m.id !== 'basic' && moves.includes(m.id)).map((m) => m.id);
  const fallbackSpecials = !specials.length ? unlockedSpecies.filter((m) => m.id !== 'basic' && moves.includes(m.id)).map((m) => m.id) : specials;
  return {
    stance: Object.hasOwn(STANCES, stored?.stance) ? stored.stance : 'balanced',
    moves,
    specials: fallbackSpecials,
  };
}

// One trait per species, each from a fact on its sheet (server/engine/bugs.js).
export const TRAIT = {
  lobster: 0.12, giant: 0.1, griffin: 0.06, griffinDodge: 0.05,
  still: 0.05, shell: 0.1, vanish: 0.25, fifth: 0.35, linger: 0.25, stun: 0.04, blind: 0.12, mask: 0.35, caseGuard: 0.7, log: 0.3, regen: 0.75, pop: 8, xylella: 0.3,
  scales: 0.55, lights: 0.06, front: 0.1, kick: 0.4, maneater: 0.3, heavy: 0.07, calm: 0.25, lure: 1, prey: 0.02, fan: 0.05, streak: 0.02, turtles: 0.05, smell: 0.15,
  vomit: 0.43, heat: 0.12, raft: 0.06, moult: 10, din: 0.04, tiny: 0.05, jam: 0.12, hiss: 0.22, horn: 0.5, grip: 0.1, upside: 0.4, eyes: 0.06, skate: 0.08,
  iron: 0.2, encore: 0.6, thread: 0.012, pit: 0.08, jump: 0.3, pain: 0.14, spray: 3, sting: 0.05, goo: 14, minor: 0.12,
  cling: 0.1, first: 0.12,
  exuvium: 0.25, calcite: 0.04, queen: 0.06, stylet: 0.12, chelicera: 0.1, daylight: 0.08,
  coneSpines: 0.08, flagellum: 0.06, radiodont: 0.1,
  debris: 0.14, pollen: 0.05, hornTrap: 0.14, eyespots: 0.1, fiveEyes: 0.06, paddle: 0.1, rewind: 0.15, dues: 0.08,
  fork: 0.08, soar: 0.05, leaf: 0.13, pitch: 0.06, perch: 0.06, swivel: 0.07,
  bore: 0.14, straw: 0.09, paddleTurn: 0.07, tiles: 0.16, fins: 0.05, catch: 0.08,
  silk: 0.07, vise: 0.11, sweep: 0.11, spring: 0.05,
  dragline: 0.08, lid: 0.13, briar: 0.07, tailTrap: 0.09, engorged: 0.09, sky: 0.07, grinder: 0.12,
  scythe: 0.10, thunderTail: 0.11, dredge: 0.09, prow: 0.12, clawCage: 0.08, wingDrum: 0.09, hoverDrop: 0.08,
  titanHorn: 0.13, dreadVenom: 0.14, acidFrenzy: 0.16,
};
const pct = (x) => `${Math.round(x * 1000) / 10}%`;
const hpAt = (base, m) => Math.max(1, Math.round(base * m)); // flat HP numbers grow with level in a fight (bout.js scaleHp), so the text does too
const TRAITS = {
  ceroplophana: ['Type Specimen Missing', () => `Below a quarter HP, ${pct(TRAIT.vanish)} of attacks can't find it.`],
  bocydium: ['Purpose Unknown', () => 'Each fight the globes add +1 to Attack, Defense or Speed, at random.'],
  phrictus: ['Five Points', () => `Every fifth attack hits ${pct(TRAIT.fifth)} harder.`],
  pyrops: ['Through the Bark', () => 'Its pierce ignores guard completely.'],
  graphocephala: ['Carries Xylella', () => `Its venom does ${pct(TRAIT.xylella)} more each turn.`],
  umbonia: ['She Stays', () => `Its guard lingers: the attack after the blocked one is cut by ${pct(TRAIT.linger)}.`],
  trachelophorus: ['Off the Leaf', () => `${pct(TRAIT.stun)} of its hits knock the opponent off the leaf: it loses its next turn.`],
  eupholus: ['Scales, Not Pigment', () => `Venom and weaken are ${pct(TRAIT.scales)} weaker on it.`],
  pachyrhynchus: ['Fused Shell', () => `Pierce does not get past its armour or its guard, and does ${pct(TRAIT.shell)} less.`],
  platymeris: ['Spits', () => `When its venom lands, the opponent's next attack is ${pct(TRAIT.blind)} less likely to hit.`],
  acanthaspis: ['Corpse Mask', () => `The first hit against it does ${pct(TRAIT.mask)} less.`],
  helicopsyche: ['Coiled Case', () => `Its guard blocks ${pct(TRAIT.caseGuard)} of the next attack, not half.`],
  chrysochroa: ['Tamamushi-iro', () => 'Its damage is rolled twice and read the favourable way.'],
  lamprima: ['His Log', () => `+${pct(TRAIT.log)} damage while it has more of its HP left than the opponent.`],
  onymacris: ['Headstand', (m) => `Regains about ${Math.round(TRAIT.regen * 4 * m)} HP every four turns, a little at a time.`],
  brachinus: ['Firing Chamber', (m) => `The first time it drops below half HP, it pops back for ${hpAt(TRAIT.pop, m)}.`],
  phrixothrix: ['Two Sets of Lights', () => `Its specials hit ${pct(TRAIT.lights)} harder.`],
  macrodontia: ['A Few Months as an Adult', () => `+${pct(TRAIT.front)} damage for its first three turns.`],
  sagra: ['Frog Legs', () => `After an attack misses it, its next hit deals +${pct(TRAIT.kick)}.`],
  manticora: ['Man-eater', () => `+${pct(TRAIT.maneater)} damage to an opponent below 30% HP.`],
  heteropteryx: ['65 Grams', () => `+${pct(TRAIT.heavy)} max HP.`],
  mantispa: ['60 Milliseconds', () => 'Always strikes first in round 1 (Priority +1).'],
  nemoptera: ['Above 17 °C, No Wind', () => `Attacks are ${pct(TRAIT.calm)} less likely to hit it until it first takes damage.`],
  pseudocreobotra: ['Mistaken for a Flower', (m) => `Heals ${hpAt(TRAIT.lure, m)} HP whenever it lands a hit.`],
  deroplatys: ['Lies Still', () => `The first knockout blow leaves it at 1 HP, if it had more than ${pct(TRAIT.still)} of its HP.`],
  empusa: ['Only Live, Moving Prey', () => `+${pct(TRAIT.prey)} damage per point of the opponent's speed.`],
  polyphylla: ['Antenna Fan', () => `Its attacks ignore the opponent's speed and are ${pct(TRAIT.fan)} more likely to hit.`],
  phanaeus: ['Keeps Digging', () => `Each hit in a row adds +${pct(TRAIT.streak)} damage, up to five; a miss resets it.`],
  lethocerus: ['Has Taken Turtles', () => `+${pct(TRAIT.turtles)} damage to an opponent with more of its HP left.`],
  sphaerocoris: ['Nasty Smell', () => `Land a special on it and your next attack is ${pct(TRAIT.smell)} weaker.`],
  pheropsophus: ['Comes Back Up', () => `${pct(TRAIT.vomit)} of the time, the first knockout blow leaves it at 1 HP instead.`],
  melanophila: ['Follows the Heat', () => `Its attacks are ${pct(TRAIT.heat)} more likely to hit an opponent below half health.`],
  solenopsis: ['Raft', () => `Takes ${pct(TRAIT.raft)} less from hits while above half health, and Water types get no edge on it.`],
  pyrrhocoris: ['Extra Moult', (m) => `The first time it drops below a third of its health, it moults and gets ${hpAt(TRAIT.moult, m)} HP back.`],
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
  arachnocampa: ['Thirty Threads', () => `Every attack against it leaves the attacker in one more thread. Each takes ${pct(TRAIT.thread)} off that bug's hits.`],
  myrmeleon: ['The Pit', () => `Once the opponent has attacked it three times it has slid in: the antlion's attacks are ${pct(TRAIT.pit)} more likely to hit.`],
  odontomachus: ['Escape Jump', () => `The first hit to land on it once it is below half health does ${pct(TRAIT.jump)} less.`],
  dasymutilla: ['Cow Killer', () => `A poisoned opponent's hits do ${pct(TRAIT.pain)} less.`],
  peruphasma: ['Sprays When Disturbed', (m) => `The first two hits that land on it cost the attacker ${hpAt(TRAIT.spray, m)} HP each.`],
  dryococelus: ['Thought Extinct', () => `Hard to finish off: every hit on it does ${pct(TRAIT.lobster)} less.`],
  meganeura: ['Griffinfly', () => `Every hit it lands is ${pct(TRAIT.griffin)} harder, and attacks are ${pct(TRAIT.griffinDodge)} less likely to hit it.`],
  megachile: ['Largest Living Bee', () => `Every hit it lands is ${pct(TRAIT.giant)} harder.`],
  ampulex: ['Second Sting', () => `Once it has landed two hits, the opponent's hits do ${pct(TRAIT.sting)} less for the rest of the fight. Twice that on a cockroach.`],
  colobopsis: ['Yellow Goo', (m) => `Its hits do ${pct(TRAIT.minor)} less. The blow that would knock it out sets it off instead: ${hpAt(TRAIT.goo, m)} damage to the opponent, and if that finishes the opponent it is left standing on 1 HP.`],
  steeze: ['The Stall Is His Now', () => 'Once he is in a stall, he stays. The calves are not going anywhere.'],
  menacanthus: ['Clings Tight', () => `The first knockout blow leaves it at 1 HP, if it had more than ${pct(TRAIT.cling)} of its HP.`],
  chrysomallon: ['Iron-Sulfide Armour', () => `Takes ${pct(TRAIT.minor)} less damage from every hit.`],
  polymita: ['Painted Bands', () => `Its first hit in a fight deals ${pct(TRAIT.first)} extra damage.`],
  conus: ['Conotoxin Dart', () => `Its venom hits deal ${pct(TRAIT.minor)} extra damage.`],
  janthina: ['Buoyant Raft', () => `Recovers a touch of HP at the end of every round.`],
  cypraea: ['Porcelain Mantle', () => `Takes ${pct(TRAIT.minor)} less damage while above half health.`],
  papustyla: ['Emerald Canopy', () => `Its first hit in a fight deals ${pct(TRAIT.first)} extra damage.`],
  arthropleura: ['Segmented Exuvium', () => `The first hit to land on it once it is below half health sheds a plate and does ${pct(TRAIT.exuvium)} less.`],
  isotelus: ['Calcite Lenses', () => `Solid crystal eyes: its attacks are ${pct(TRAIT.calcite)} more likely to hit.`],
  titanomyrma: ['Hummingbird Queen', () => `Above half health, every hit it lands is ${pct(TRAIT.queen)} harder.`],
  pseudopulex: ['Serrated Stylet', () => `Its hits deal ${pct(TRAIT.stylet)} more damage against a guarded target.`],
  jaekelopterus: ['Estuary Reach', () => `Its first landed hit deals ${pct(TRAIT.chelicera)} more damage.`],
  pulmonoscorpius: ['Daylight Eyes', () => `Against a poisoned opponent, its hits deal ${pct(TRAIT.daylight)} more damage.`],
  hallucigenia: ['Cone-in-Cone Spines', () => `Seven pairs of rigid dorsal spines: hits against it do ${pct(TRAIT.coneSpines)} less while it is above half health.`],
  chimerarachne: ['Sensory Flagellum', () => `A whip tail covered in sensory hairs: attacks are ${pct(TRAIT.flagellum)} less likely to hit it.`],
  anomalocaris: ['Soft-Prey Hunter', () => `Built for unarmoured prey: its hits deal ${pct(TRAIT.radiodont)} more damage against an unguarded target.`],
  hallucinochrysa: ['Fern Disguise', () => `Before the first wound, enemy accuracy drops by ${pct(TRAIT.debris)}.`],
  darwinylus: ['Trailing Pollen', () => `A dusting of pollen adds ${pct(TRAIT.pollen)} accuracy after its first hit.`],
  ceratomyrmex: ['Horn Trap', () => `Its first landed hit deals ${pct(TRAIT.hornTrap)} extra damage.`],
  kalligramma: ['False Eyes', () => `Above half health, its wings cut enemy accuracy by ${pct(TRAIT.eyespots)}.`],
  opabinia: ['Five Spotters', () => `Its extra eyes add ${pct(TRAIT.fiveEyes)} accuracy.`],
  callichimaera: ['Paddle Away', () => `Below half health, its paddles reduce incoming hit damage by ${pct(TRAIT.paddle)}.`],
  secondhand: ['Rewind', () => `Every third incoming attack loses ${pct(TRAIT.rewind)} accuracy.`],
  uniontick: ['Back Dues', () => `Deals ${pct(TRAIT.dues)} more damage to targets below half health.`],
  euphoberia: ['Fork Fence', () => `Above half health, its spikes reduce incoming damage by ${pct(TRAIT.fork)}.`],
  mazothairos: ['Glide Path', () => `Above half health, its dives gain ${pct(TRAIT.soar)} accuracy.`],
  eophyllium: ['Perfect Leaf', () => `Until it takes damage, enemy accuracy drops by ${pct(TRAIT.leaf)}.`],
  archaboilus: ['Clear Tone', () => `After the first hit, its rhythm adds ${pct(TRAIT.pitch)} damage.`],
  cascoplecia: ['High Perch', () => `Three eyes up high give it ${pct(TRAIT.perch)} more accuracy.`],
  aethiocarenus: ['Over the Shoulder', () => `Below half health, it spots trouble and cuts enemy accuracy by ${pct(TRAIT.swivel)}.`],
  mesophyletis: ['Seed Bore', () => `The snout deals ${pct(TRAIT.bore)} extra damage to guarded opponents.`],
  jeholopsyche: ['Deep Reach', () => `Gains ${pct(TRAIT.straw)} accuracy against opponents below half health.`],
  marrella: ['Paddle Turn', () => `Every second incoming attack loses ${pct(TRAIT.paddleTurn)} accuracy.`],
  wiwaxia: ['Roof Tiles', () => `Overlapping scales reduce the first hit by ${pct(TRAIT.tiles)}.`],
  aegirocassis: ['Second Fins', () => `Below half health, the second row of fins adds ${pct(TRAIT.fins)} damage.`],
  tokummia: ['Catch and Close', () => `Grips unguarded targets for ${pct(TRAIT.catch)} extra damage.`],
  mongolarachne: ['Trip Line', () => `Gains ${pct(TRAIT.silk)} accuracy after the opponent has attacked twice.`],
  gigatitan: ['In the Vice', () => `The first hit to land deals ${pct(TRAIT.vise)} more damage.`],
  mazoscolopendra: ['Rear Sweep', () => `Deals ${pct(TRAIT.sweep)} extra damage against poisoned opponents.`],
  rhyniella: ['Spring Release', () => `Its little jumps lower enemy accuracy by ${pct(TRAIT.spring)}.`],
  archaea: ['Silk Trail', () => `Gains ${pct(TRAIT.dragline)} accuracy after the opponent lands a hit.`],
  megamonodontium: ['False Floor', () => `The opponent loses ${pct(TRAIT.lid)} accuracy on its first attack.`],
  douglassarachne: ['Briar Patch', () => `Incoming hits deal ${pct(TRAIT.briar)} less damage while below half health.`],
  sirenobethylus: ['Clothes Peg', () => `Deals ${pct(TRAIT.tailTrap)} more damage to opponents that have attacked twice or more.`],
  deinocroton: ['Full Tank', () => `Takes ${pct(TRAIT.engorged)} less damage after landing two hits.`],
  meganeuropsis: ['High Ground', () => `Gains ${pct(TRAIT.sky)} accuracy on its first two attacks.`],
  pambdelurion: ['Third Ring', () => `Every third attack deals ${pct(TRAIT.grinder)} more damage.`],
  pterygotus: ['Tide Shears', () => `Deals ${pct(TRAIT.scythe)} extra damage against unguarded opponents.`],
  brontoscorpio: ['Thunder Tail', () => `Deals ${pct(TRAIT.thunderTail)} extra damage against poisoned opponents.`],
  hibbertopterus: ['Mud Plow', () => `Incoming hits deal ${pct(TRAIT.dredge)} less damage while above half health.`],
  hurdia: ['Hollow Prow', () => `The opponent loses ${pct(TRAIT.prow)} accuracy on its first two attacks.`],
  sanctacaris: ['Claw Basket', () => `Gains ${pct(TRAIT.clawCage)} accuracy after landing a hit.`],
  clatrotitan: ['Wing Gong', () => `Every second attack deals ${pct(TRAIT.wingDrum)} more damage.`],
  coxoplectoptera: ['Amber Hover', () => `Gains ${pct(TRAIT.hoverDrop)} accuracy on its first two attacks.`],
  dynastes: ['Colossal Plate', () => `Takes ${pct(TRAIT.titanHorn)} less damage while above half health.`],
  goliathscorpio: ['Dread Venom', () => `Deals ${pct(TRAIT.dreadVenom)} extra damage against poisoned opponents.`],
  acidpulex: ['Acid Bloodthirst', () => `Every second attack deals ${pct(TRAIT.acidFrenzy)} more damage.`],
};

// The line and what follows it. `p` is a bug's chance by the line (engine/bout.js).
export const riskFor = (stake, p) => Math.round((stake * (1 - p)) / p);
export const upsetXp = (bonus, p = 0.5) => Math.round(bonus * 2 * (1 - p));
export const FADE = { from: 5, to: 10, floor: 1 / 6 };
export const GAP = { up: 0.25, most: 2, down: [0.6, 0.3, 0.1] };
export const xpFade = (level) => Math.max(FADE.floor, Math.min(1, 1 - ((level - FADE.from) * (1 - FADE.floor)) / (FADE.to - FADE.from)));
export const fadedXp = (xp, level) => (xp > 0 ? Math.max(1, Math.round(xp * xpFade(level))) : 0);
export const gapXp = (mine, theirs) => { const gap = theirs - mine; return gap >= 0 ? Math.min(GAP.most, 1 + GAP.up * gap) : GAP.down[Math.min(GAP.down.length, -gap) - 1]; };
export const fightXp = ({ won, base, bonus, odds = 0.5, level, foeLevel = level }) => (won ? Math.max(1, Math.round((base + upsetXp(bonus, odds)) * gapXp(level, foeLevel))) : fadedXp(base, level));
/** `level`: the bug the text is for. Flat HP numbers in a trait are sized to it, as the fight sizes them. */
export const traitFor = (species, level = 1) => { const [name, text] = TRAITS[species] || []; return name ? { name, description: text(combatStats(level).damageMultiplier) } : null; };

// Flattened level scaling so a 2-3 level underdog can still upset with coverage, crits, and reads.
export const GROWTH = { from: 1, hp: 5.5, hpCurve: 0.04, dmg: 0.038, dmgCurve: 0.0004, stat: 0.015 };
export const LATE_BLOOM_BONUS = { 1: { hp: 2, atk: 3, def: 1, spd: 1 }, 2: { hp: 3, atk: 4, def: 1, spd: 1 } };
const clampStat = (n) => Math.max(1, Math.min(8, Math.round(n)));
export function effectiveStats(species, evo = 0) {
  const bug = BY_ID[species];
  const base = bug?.stats || { hp: 3, atk: 3, def: 3, spd: 3 };
  if (species === 'steeze' && evo >= 1) return { ...STEEZE_EVO_STATS };
  const raw = { hp: base.hp ?? 3, atk: base.atk ?? 3, def: base.def ?? 3, spd: base.spd ?? 3 };
  if (!bug?.lateBloomer && evo >= 2) {
    return { hp: raw.hp, atk: raw.atk, def: clampStat(raw.def + 1), spd: clampStat(raw.spd - 1) };
  }
  if (!bug?.lateBloomer || evo < 1) return raw;
  const b = LATE_BLOOM_BONUS[evo >= 2 ? 2 : 1];
  return { hp: clampStat(raw.hp + b.hp), atk: clampStat(raw.atk + b.atk), def: clampStat(raw.def + b.def), spd: clampStat(raw.spd + b.spd) };
}
export const statTotal = (stats) => (stats?.hp ?? 3) + (stats?.atk ?? 3) + (stats?.def ?? 3) + (stats?.spd ?? 3);
export function archetypeOf(species, evo = 0) {
  const bug = BY_ID[species];
  if (species === 'steeze' && evo >= 1) return 'Clubhouse Apex';
  if (bug?.lateBloomer && evo >= 1) return 'Awakened Titan';
  return bug?.archetype || 'Scrapper';
}
export function combatStats(level, species = null, evo = 0, plain = false) {
  const g = Math.max(0, Math.min(LEVEL_CAP, Number.isFinite(level) ? Math.floor(level) : 3) - GROWTH.from);
  const baseHp = Math.round(118 + g * GROWTH.hp + g * g * GROWTH.hpCurve);
  const hpMult = species && BY_ID[species] ? 1 + (effectiveStats(species, evo).hp - 3) * 0.11 : 1;
  return {
    maxHp: Math.max(1, Math.round(Math.round(baseHp * hpMult) * (species === 'heteropteryx' && !plain ? 1 + TRAIT.heavy : 1))), // 65 Grams is part of the number every screen prints, not a fight-only extra
    damageMultiplier: Math.round((1 + g * GROWTH.dmg + g * g * GROWTH.dmgCurve) * 1000) / 1000,
    statScale: Math.round((1 + g * GROWTH.stat) * 1000) / 1000,
  };
}
