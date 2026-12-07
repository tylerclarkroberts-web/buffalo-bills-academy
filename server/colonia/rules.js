// Colonia rules: a small turn-based conquest game on a square grid. Pure functions over one plain JSON state:
// no I/O, no clock, no randomness after the map is made. The browser imports this file too (move and attack
// highlights, prices), so keep it free of node imports. The server is the only one whose answer counts.

export class RuleError extends Error {}
const fail = (m) => { throw new RuleError(m); };

export const MAX_TURNS = 30;                 // on the smallest map; bigger maps get longer games
export const SIZES = { tiny: 11, small: 14, normal: 16, large: 18, huge: 20, massive: 30 };
export const MAP_TYPES = {
  drylands:    { name: 'Sunbaked Dirt',   short: 'Dry',      wetness: [0, 0.08],    desc: 'All dry earth. Water colonies keep two fish puddles.' },
  lakes:       { name: 'Puddle Yard',     short: 'Puddles',  wetness: [0.25, 0.30], desc: 'Scattered puddles, edge land bridges, connected mounds.' },
  continents:  { name: 'Split Turf',      short: 'Turfs',    wetness: [0.44, 0.58], desc: 'Discrete landmasses & 1-tile creek crossings.' },
  pangea:      { name: 'Big Lawn',        short: 'Big Lawn', wetness: [0.44, 0.56], desc: 'One central landmass ringed by deep water.' },
  archipelago: { name: 'Stepping Stones', short: 'Islands',  wetness: [0.62, 0.78], desc: 'Broken island chains; almost every mound is coastal.' },
  waterworld:  { name: 'Flooded Gutter',  short: 'Flooded',  wetness: [0.90, 0.96], desc: 'Open water with tiny sod islands forced for mounds.' },
};
export const WIN_MODES = { might: 'Might', score: 'Glory' };
export const START_SUGAR = 5;
export const EMBASSY_COST = 5;
export const AMBER_SUGAR = 8;

const WATER_HOMELAND = new Set(['diving', 'skaters', 'bombardiers', 'picasso']);

export const SPAWN_MODS = {
  ants:        { crumb: 1.4, rock: 0.8 },
  ironclads:   { rock: 1.5, quartz: 1.5 },
  sticks:      { rock: 0.5, forest: 1.5, aphid: 1.3 },
  bombardiers: { rock: 1.2, fish: 1.5 },
  weevils:     { rock: 0.7, forest: 0.7, crumb: 1.6 },
  cleanup:     { forest: 0.9, crumb: 1.5 },
  picasso:     {},
  globeheads:  { rock: 0.5, forest: 1.4, aphid: 1.2 },
  diving:      { rock: 0.5, fish: 1.5 },
  caddis:      { rock: 1.5, quartz: 1.4 },
  lacewings:   { forest: 1.1, crumb: 1.4 },
  lanterns:    { rock: 1.5, aphid: 0.5, crumb: 0.8 },
  cicadas:     { rock: 0.6, forest: 1.4, aphid: 1.2 },
  bertholdia:  { rock: 0.7, forest: 1.3, aphid: 1.2 },
  longhorns:   { rock: 1.5, forest: 1.1, quartz: 1.4 },
  steeze:      { rock: 1.5, quartz: 1.6, crumb: 0.5, aphid: 0.5 },
  skaters:     { forest: 0.5, fish: 1.5 },
  lice:        { rock: 0.8, crumb: 1.2 },
  clearing:    { rock: 0.6, forest: 1.5, aphid: 1.2 },
  grotto:      { rock: 1.2, forest: 1.2, crumb: 0.6 },
};

// Twenty bug colonies (16 regular + 4 rule-bending specials). Each has a head-start tech (`tech`), starting unit
// (`start`), starting sugar (`sugar`), picker/label `color`, one `perk`, a `cast` (Barn species IDs in bugs.js),
// `land` around their capital, optional `unique` bug override (never hp), own building (`BUILD` with `tribe`),
// `cheap` tech branch index, and `kit` summary.
export const TRIBES = {
  ants: { name: 'Fire Ant Syndicate', short: 'Ants', color: '#c8371f', tech: 'forage', start: 'grunt', sugar: 5, perk: 'swarm', blurb: 'Grunts cost 1. Every mound feeds one more bug.',
    cast: { grunt: 'solenopsis', shield: 'colobopsis', spitter: 'odontomachus', hopper: 'dasymutilla', bomber: 'ampulex', scout: 'acanthaspis', giant: 'megachile', stinger: 'platymeris', nurse: 'graphocephala', borer: 'gryllotalpa', reaper: 'mantispa', cloak: 'acanthaspis', mystic: 'nemoptera' }, land: { t: 'field', res: 'crumb', p: 0.45 },
    unique: { type: 'hopper', name: 'Raider', cost: 4 }, cheap: 3, kit: 'Raiders: Hoppers for 4. Brood chambers hold 2 more bugs. Water techs cost less.' },
  ironclads: { name: 'Ironclad Order', short: 'Ironclads', color: '#5d6673', tech: 'strategy', start: 'grunt', sugar: 5, perk: 'homeguard', blurb: 'Half again as hard to hurt anywhere on their own land.',
    cast: { grunt: 'onymacris', shield: 'phloeodes', spitter: 'manticora', hopper: 'sagra', bomber: 'macrodontia', scout: 'gyrinus', giant: 'lamprima', stinger: 'ceroplophana', nurse: 'phanaeus', borer: 'trachelophorus', reaper: 'dytiscus', cloak: 'arachnocampa', mystic: 'phanaeus' }, land: { t: 'rock', res: 'quartz', p: 0.25 },
    unique: { type: 'shield', name: 'Bulwark', def: 4 }, cheap: 1, kit: 'Bulwarks: Shields that guard 4. Stoneworks feed from bare rock. Ground techs cost less.' },
  sticks: { name: 'Stick Cult', short: 'Sticks', color: '#3c7a35', tech: 'climb', start: 'grunt', sugar: 5, perk: 'woodwise', blurb: 'Woods never slow them, and hide them: cover among the trees.',
    cast: { grunt: 'peruphasma', shield: 'heteropteryx', spitter: 'empusa', hopper: 'pseudocreobotra', bomber: 'deroplatys', scout: 'dryococelus', giant: 'meganeura', stinger: 'umbonia', nurse: 'nemoptera', borer: 'myrmeleon', reaper: 'phrictus', cloak: 'pseudocreobotra', mystic: 'empusa' }, land: { t: 'forest', res: 'aphid', p: 0.45 },
    unique: { type: 'spitter', name: 'Lurker', atk: 3 }, cheap: 4, kit: 'Lurkers: Spitters that hit 3. Canopy farms feed 2 from any woods. Roaming techs cost less.' },
  bombardiers: { name: 'Bombardier Union', short: 'Bombardiers', color: '#d8a621', tech: 'spit', start: 'grunt', sugar: 5, perk: 'hotshot', blurb: 'Spitters from the first turn. Shots from range hit 1 harder.',
    cast: { grunt: 'brachinus', shield: 'chrysochroa', spitter: 'pheropsophus', hopper: 'polyphylla', bomber: 'phrixothrix', scout: 'photuris', giant: 'melanophila', stinger: 'pyrrhocoris', nurse: 'pyrops', borer: 'eupholus', reaper: 'pachyrhynchus', cloak: 'photuris', mystic: 'pyrops' }, land: { t: 'water', res: 'fish', p: 0.25 },
    unique: { type: 'bomber', name: 'Grenadier', cost: 6 }, cheap: 2, kit: 'Grenadiers: Bombers for 6. Sulphur works feed 1 and pay 2 sugar a turn. Army techs cost less.' },
  weevils: { name: 'Weevil Co-op', short: 'Weevils', color: '#2f6fb5', tech: 'forage', start: 'grunt', sugar: 5, perk: 'weevil', blurb: 'Their crumbs feed 2.',
    cast: { grunt: 'pachyrhynchus', shield: 'ceroplophana', spitter: 'eupholus', hopper: 'sagra', bomber: 'macrodontia', scout: 'gyrinus', giant: 'lamprima', stinger: 'trachelophorus', nurse: 'graphocephala', borer: 'gryllotalpa', reaper: 'manticora', cloak: 'acanthaspis', mystic: 'eupholus' }, land: { t: 'field', res: 'crumb', p: 0.45 },
    unique: { type: 'stinger', name: 'Billbug', cost: 2 }, cheap: 0, kit: 'Billbugs: Stingers for 2. Granaries feed 1 and pay 1 sugar a turn. Food techs cost less.' },
  cleanup: { name: 'Cleanup Crew', short: 'Cleanup', color: '#7a4a2b', tech: 'forage', start: 'grunt', sugar: 5, perk: 'composter', blurb: 'Compost heaps feed 2 per garden beside them.',
    cast: { grunt: 'phanaeus', shield: 'phloeodes', spitter: 'pyrrhocoris', hopper: 'polyphylla', bomber: 'macrodontia', scout: 'acanthaspis', giant: 'lamprima', stinger: 'ceroplophana', nurse: 'graphocephala', borer: 'gryllotalpa', reaper: 'manticora', cloak: 'arachnocampa', mystic: 'arachnocampa' }, land: { t: 'field', res: 'crumb', p: 0.45 },
    unique: { type: 'grunt', name: 'Dung Roller', def: 3 }, cheap: 0, kit: 'Dung Rollers: Grunts that guard 3. Middens feed 1 and count as gardens for heaps and works. Food techs cost less.' },
  picasso: { name: 'Picasso Assembly', short: 'Picasso', color: '#d6457f', tech: null, start: 'scout', sugar: 10, perk: 'patron', blurb: 'Starts with 10 sugar and no tech. Statues pay 2 sugar a turn.',
    cast: { grunt: 'sphaerocoris', shield: 'chrysochroa', spitter: 'pyrops', hopper: 'pseudocreobotra', bomber: 'eupholus', scout: 'pachyrhynchus', giant: 'lamprima', stinger: 'umbonia', nurse: 'nemoptera', borer: 'trachelophorus', reaper: 'mantispa', cloak: 'bertholdia', mystic: 'chrysochroa' }, land: { t: 'field', res: 'crumb', p: 0.45 },
    unique: { type: 'scout', name: 'Critic', cost: 2 }, cheap: 0, kit: 'Critics: Scouts for 2. Galleries pay +1 sugar a turn and +300 score. Food techs cost less.' },
  globeheads: { name: 'Globe-head Society', short: 'Globe-heads', color: '#8a5cc2', tech: 'scout', start: 'shield', sugar: 5, perk: 'decoys', blurb: 'Decoys: the first blow a bug takes each turn does 1 less.',
    cast: { grunt: 'umbonia', shield: 'bocydium', spitter: 'graphocephala', hopper: 'phrictus', bomber: 'deroplatys', scout: 'dryococelus', giant: 'meganeura', stinger: 'platymeris', nurse: 'nemoptera', borer: 'myrmeleon', reaper: 'mantispa', cloak: 'bertholdia', mystic: 'bocydium' }, land: { t: 'forest', res: 'aphid', p: 0.45 },
    unique: { type: 'shield', name: 'Knobhead', cost: 2 }, cheap: 2, kit: 'Knobheads: Shields for 2 (start with one). Gall nurseries feed 2 on empty woods. Army techs cost less.' },
  diving: { name: 'Diving Club', short: 'Divers', color: '#1f9aa8', tech: 'fish', start: 'grunt', sugar: 5, perk: 'divers', blurb: 'Docks cost 2 and feed 2.',
    cast: { grunt: 'dytiscus', shield: 'lethocerus', spitter: 'notonecta', hopper: 'gyrinus', bomber: 'phrixothrix', scout: 'micronecta', giant: 'meganeura', stinger: 'platymeris', nurse: 'graphocephala', borer: 'trachelophorus', reaper: 'manticora', cloak: 'micronecta', mystic: 'micronecta' }, land: { t: 'water', res: 'fish', p: 0.25 },
    unique: { type: 'spitter', name: 'Backswimmer', cost: 2 }, cheap: 3, kit: 'Backswimmers: Spitters for 2. Fish weirs feed 2 on water. Water techs cost less.' },
  caddis: { name: 'Caddis Bureau', short: 'Caddis', color: '#9a8f7a', tech: 'climb', start: 'grunt', sugar: 5, perk: 'masonry', blurb: 'Gravel works count as quartz pits for kilns beside them.',
    cast: { grunt: 'helicopsyche', shield: 'phloeodes', spitter: 'onymacris', hopper: 'sagra', bomber: 'macrodontia', scout: 'gyrinus', giant: 'lamprima', stinger: 'ceroplophana', nurse: 'phanaeus', borer: 'trachelophorus', reaper: 'dytiscus', cloak: 'phloeodes', mystic: 'gyrinus' }, land: { t: 'rock', res: 'quartz', p: 0.25 },
    unique: { type: 'borer', name: 'Case-cutter', cost: 4 }, cheap: 1, kit: 'Case-cutters: Borers for 4. Gravel works feed 2 on bare rock. Ground techs cost less.' },
  lacewings: { name: 'Lacewing Fellowship', short: 'Lacewings', color: '#7ec242', tech: 'garden', start: 'nurse', sugar: 4, perk: 'triage', blurb: 'Nurses cost 2 and heal 5.',
    cast: { grunt: 'graphocephala', shield: 'chrysochroa', spitter: 'pyrops', hopper: 'pseudocreobotra', bomber: 'ampulex', scout: 'photuris', giant: 'megachile', stinger: 'umbonia', nurse: 'nemoptera', borer: 'myrmeleon', reaper: 'mantispa', cloak: 'nemoptera', mystic: 'mantispa' }, land: { t: 'field', res: 'crumb', p: 0.45 },
    unique: { type: 'nurse', name: 'Lacewing', cost: 2 }, cheap: 0, kit: 'Lacewings: Nurses for 2 (start with one). Aphidaries feed 2 on fields. Food techs cost less.' },
  lanterns: { name: 'Lantern Trust', short: 'Lanterns', color: '#f08a24', tech: 'scout', start: 'scout', sugar: 5, perk: 'lamps', blurb: 'Lamps: every bug sees a tile further.',
    cast: { grunt: 'melanophila', shield: 'phloeodes', spitter: 'pyrops', hopper: 'polyphylla', bomber: 'phrixothrix', scout: 'photuris', giant: 'lamprima', stinger: 'pyrrhocoris', nurse: 'graphocephala', borer: 'trachelophorus', reaper: 'manticora', cloak: 'photuris', mystic: 'photuris' }, land: { t: 'rock', res: 'quartz', p: 0.25 },
    unique: { type: 'scout', name: 'Lampwright', cost: 2 }, cheap: 4, kit: 'Lampwrights: Scouts for 2 (start with one). Lamp rooms reveal 3 tiles around bare rock. Roaming techs cost less.' },
  cicadas: { name: 'Cicada Choir', short: 'Cicadas', color: '#4f5d2f', tech: 'trail', start: 'grunt', sugar: 5, perk: 'brood', blurb: 'Brood: every fifth turn each mound hatches a free Grunt.',
    cast: { grunt: 'brevisana', shield: 'umbonia', spitter: 'phrictus', hopper: 'bocydium', bomber: 'deroplatys', scout: 'dryococelus', giant: 'meganeura', stinger: 'platymeris', nurse: 'nemoptera', borer: 'gryllotalpa', reaper: 'mantispa', cloak: 'bertholdia', mystic: 'umbonia' }, land: { t: 'forest', res: 'aphid', p: 0.45 },
    unique: { type: 'scout', name: 'Chorister', cost: 1 }, cheap: 4, kit: 'Choristers: Scouts for 1. Twig nurseries feed 1 on empty woods. Roaming techs cost less.' },
  bertholdia: { name: 'Bertholdia Society', short: 'Bertholdia', color: '#a33d5c', tech: 'scout', start: 'spitter', sugar: 5, perk: 'jamming', blurb: 'Jamming: shots from two tiles or more do 1 less to them.',
    cast: { grunt: 'pyrops', shield: 'chrysochroa', spitter: 'bertholdia', hopper: 'brevisana', bomber: 'phrixothrix', scout: 'photuris', giant: 'meganeura', stinger: 'umbonia', nurse: 'graphocephala', borer: 'eupholus', reaper: 'mantispa', cloak: 'bertholdia', mystic: 'bertholdia' }, land: { t: 'forest', res: 'aphid', p: 0.45 },
    unique: { type: 'spitter', name: 'Jammer', cost: 2 }, cheap: 2, kit: 'Jammers: Spitters for 2 (start with one). Scale stores feed 2 on fields. Army techs cost less.' },
  longhorns: { name: 'Longhorn Guild', short: 'Longhorns', color: '#3a3f4a', tech: 'climb', start: 'grunt', sugar: 4, perk: 'borers', blurb: 'Borers cost 4.',
    cast: { grunt: 'macrodontia', shield: 'phloeodes', spitter: 'onymacris', hopper: 'ceroplophana', bomber: 'melanophila', scout: 'gyrinus', giant: 'lamprima', stinger: 'trachelophorus', nurse: 'phanaeus', borer: 'eupholus', reaper: 'manticora', cloak: 'arachnocampa', mystic: 'phloeodes' }, land: { t: 'rock', res: 'quartz', p: 0.25 },
    unique: { type: 'grunt', name: 'Sawyer', atk: 3, cost: 3 }, cheap: 1, kit: 'Sawyers: Grunts that hit 3 for 3 (start with one). Sawmills feed 2 on bare rock. Ground techs cost less.' },
  steeze: { name: 'STEEZE', short: 'STEEZE', color: '#101010', tech: null, start: 'grunt', sugar: 9, perk: 'omniscient', blurb: 'Nobody knows how it got here: sees the whole map from turn one.',
    cast: { grunt: 'steeze', shield: 'phloeodes', spitter: 'arachnocampa', hopper: 'gryllotalpa', bomber: 'melanophila', scout: 'photuris', giant: 'steeze', stinger: 'platymeris', nurse: 'nemoptera', borer: 'myrmeleon', reaper: 'manticora', cloak: 'steeze', mystic: 'steeze' }, land: { t: 'field', res: 'crumb', p: 0.45 },
    unique: { type: 'grunt', name: 'Steeze', cost: 1 }, cheap: 4, kit: 'Steezes: Grunts for 1. Builds nothing at all. Roaming techs cost less.' },
  // Four special colonies: each bends one rule.
  skaters: { name: 'Skater Fleet', short: 'Skaters', color: '#7fd6e8', special: true, tech: 'fish', start: 'grunt', sugar: 5, perk: 'skater', blurb: 'Walks on water like open field. No docks, no rafts, no climbing rocks.',
    cast: { grunt: 'halobates', shield: 'lethocerus', spitter: 'notonecta', hopper: 'micronecta', bomber: 'dytiscus', scout: 'gyrinus', giant: 'meganeura', stinger: 'platymeris', nurse: 'graphocephala', borer: 'trachelophorus', reaper: 'manticora', cloak: 'micronecta', mystic: 'gyrinus' }, land: { t: 'water', res: 'fish', p: 0.35 },
    unique: { type: 'grunt', name: 'Skimmer', move: 3, atk: 2, def: 1, cost: 3 }, cheap: 3, kit: 'Skimmers: walk 3, hit 2 for 3. Buoys feed 1 on water and link mounds. Water techs cost less.' },
  lice: { name: 'Louse Delegation', short: 'Lice', color: '#e8d9b0', special: true, tech: 'garden', start: 'grunt', sugar: 5, perk: 'parasite', blurb: 'Cannot gather or build food. Blows pay 1 sugar; kills grow your nearest mound by 1.',
    cast: { grunt: 'menacanthus', shield: 'colobopsis', spitter: 'odontomachus', hopper: 'dasymutilla', bomber: 'ampulex', scout: 'acanthaspis', giant: 'megachile', stinger: 'platymeris', nurse: 'menacanthus', borer: 'gryllotalpa', reaper: 'mantispa', cloak: 'acanthaspis', mystic: 'menacanthus' }, land: { t: 'field', res: 'crumb', p: 0.45 },
    unique: { type: 'nurse', name: 'Louse', cost: 1 }, cheap: 2, kit: 'Lice: Nurses for 1. Hostels raise bug cap by 2 on fields. Army techs cost less.' },
  clearing: { name: 'The Clearing', short: 'Hissers', color: '#6e5a3a', special: true, tech: 'climb', start: 'shield', sugar: 5, perk: 'devour', blurb: 'A bug ending its go on woods or bare rock eats it into open field.',
    cast: { grunt: 'gromphadorhina', shield: 'gromphadorhina', spitter: 'empusa', hopper: 'pseudocreobotra', bomber: 'deroplatys', scout: 'dryococelus', giant: 'meganeura', stinger: 'umbonia', nurse: 'nemoptera', borer: 'myrmeleon', reaper: 'phrictus', cloak: 'dryococelus', mystic: 'dryococelus' }, land: { t: 'forest', res: 'aphid', p: 0.45 },
    unique: { type: 'shield', name: 'Hisser', atk: 2 }, cheap: 2, kit: 'Hissers: Shields that hit 2 (start with one). Larders feed 1 per cleared tile beside them. Army techs cost less.' },
  grotto: { name: 'Glowworm Grotto', short: 'Glowworms', color: '#243a6b', special: true, tech: 'scout', start: 'spitter', sugar: 5, perk: 'grotto', blurb: 'Hidden beyond 2 tiles, and sees 2 tiles further in the dark.',
    cast: { grunt: 'arachnocampa', shield: 'phloeodes', spitter: 'arachnocampa', hopper: 'phrictus', bomber: 'phrixothrix', scout: 'photuris', giant: 'meganeura', stinger: 'umbonia', nurse: 'nemoptera', borer: 'myrmeleon', reaper: 'mantispa', cloak: 'arachnocampa', mystic: 'arachnocampa' }, land: { t: 'forest', res: 'aphid', p: 0.45 },
    unique: { type: 'spitter', name: 'Glowworm', atk: 3 }, cheap: 2, kit: 'Glowworms: Spitters that hit 3 (start with one). Snares on woods stop enemies cold. Army techs cost less.' },
};
const perk = (s, p, name) => TRIBES[s.players[p]?.tribe]?.perk === name;
/** What this colony pays for a unit. */
export const unitCost = (s, p, type) => (
  type === 'grunt' && perk(s, p, 'swarm') ? 1
    : type === 'borer' && perk(s, p, 'borers') ? 4
      : type === 'nurse' && perk(s, p, 'triage') ? 2
        : unitOf(s.players[p].tribe, type).cost
);

// Skills: dash = may hit after walking; escape = may walk again after hitting; dig = cover when it has stood still;
// far = sees a tile further. The counters: brace = double against fast bugs (walk 3 or more); chase = half again
// against bugs that shoot; shell = half again as hard to hurt from range; breach = mounds and walls are no cover
// from it; mend = at the end of your turn, 3 hp to every friendly bug beside it.
export const UNITS = {
  grunt: { name: 'Grunt', hp: 10, atk: 2, def: 2, move: 1, range: 1, cost: 2, tech: null, skills: ['dash'] },
  shield: { name: 'Shield', hp: 15, atk: 1, def: 3, move: 1, range: 1, cost: 3, tech: 'strategy', skills: ['dig', 'shell'] },
  stinger: { name: 'Stinger', hp: 10, atk: 2, def: 2, move: 1, range: 1, cost: 3, tech: 'forestry', skills: ['dash', 'brace'] },
  borer: { name: 'Borer', hp: 10, atk: 3, def: 1, move: 1, range: 1, cost: 6, tech: 'smithery', skills: ['dash', 'breach'] },
  nurse: { name: 'Nurse', hp: 10, atk: 0, def: 1, move: 1, range: 1, cost: 4, tech: 'garden', skills: ['mend'] },
  mystic: { name: 'Mystic', hp: 10, atk: 0, def: 1, move: 1, range: 1, cost: 5, tech: 'philosophy', skills: ['mend', 'convert'] },
  spitter: { name: 'Spitter', hp: 10, atk: 2, def: 1, move: 1, range: 2, cost: 3, tech: 'spit', skills: ['dash'] },
  hopper: { name: 'Hopper', hp: 10, atk: 3, def: 1, move: 3, range: 1, cost: 5, tech: 'wings', skills: ['dash', 'escape', 'chase'] },
  bomber: { name: 'Bomber', hp: 10, atk: 4, def: 0, move: 1, range: 3, cost: 8, tech: 'blast', skills: ['splash'] },
  reaper: { name: 'Reaper', hp: 10, atk: 4, def: 1, move: 3, range: 1, cost: 8, tech: 'frenzy', skills: ['dash', 'persist'] },
  scout: { name: 'Scout', hp: 5, atk: 0, def: 1, move: 3, range: 1, cost: 3, tech: 'scout', skills: ['far'] }, // cannot fight
  cloak: { name: 'Cloak', hp: 5, atk: 0, def: 1, move: 2, range: 1, cost: 8, tech: 'diplomacy', skills: ['creep', 'infiltrate'] }, // invisible spy
  giant: { name: 'Behemoth', hp: 40, atk: 5, def: 4, move: 1, range: 1, cost: 20, tech: 'never', skills: ['dash'] }, // only from a level-5 mound
};
// Any bug that steps onto its own dock sails off on a raft: these numbers replace its own until it lands.
export const RAFT = { name: 'Raft', atk: 1, def: 1, move: 2, range: 1, skills: ['dash'] };
export const RAMRAFT = { name: 'Rammer', atk: 3, def: 2, move: 3, range: 1, skills: ['dash'] };
export const WARRAFT = { name: 'War raft', atk: 3, def: 2, move: 2, range: 2, skills: ['dash', 'splash'] };
const WARRAFT_FAST = { ...WARRAFT, move: 3 };
export const SKILLS = { dash: 'Hits after walking', escape: 'Walks again after hitting', dig: 'Digs in when it stands still', far: 'Sees further',
  brace: 'Double against fast bugs', chase: 'Half again against shooters', shell: 'Shrugs off shots', breach: 'Mounds and walls are no cover from it',
  mend: 'Heals bugs beside it', convert: 'Converts an adjacent foe to your colony', persist: 'Kills let it strike again', splash: 'Splashes bugs beside the target',
  creep: 'Hides in fog & ignores enemy zones', infiltrate: 'Infiltrates rival mounds for sugar & rebels', surprise: 'Foes cannot strike back' };
export const VET_KILLS = 3;
/** Three kills make a veteran: 5 more hp. */
export const maxHp = (u) => UNITS[u.type].hp + (u.vet ? 5 : 0); // ponytail: no tribe here, so a unique bug may not change hp
/** A bug type as this tribe fields it: its own name and numbers where the tribe has its own version. */
const OWN = {};
export const unitOf = (tribe, type) => (TRIBES[tribe]?.unique?.type === type ? (OWN[tribe] ||= { ...UNITS[type], ...TRIBES[tribe].unique }) : UNITS[type]);
/** How this bug fights and walks right now (a bug on a raft is the raft/rammer/war-raft; Cloaks keep stealth dinghy stats). */
export const statsOf = (s, u) => {
  if (u.raft && u.type !== 'cloak') {
    const hasWar = !!(u.warship || s.players[u.owner]?.techs?.includes('warship'));
    const hasRam = !!(u.rammer || s.players[u.owner]?.techs?.includes('ramming'));
    if (hasWar) return hasRam ? WARRAFT_FAST : WARRAFT;
    if (hasRam) return RAMRAFT;
    return RAFT;
  }
  const base = unitOf(s.players[u.owner].tribe, u.type);
  if (u.rebel && !base.skills.includes('surprise')) return { ...base, skills: [...base.skills, 'surprise'] };
  return base;
};
const skilled = (s, u, k) => statsOf(s, u).skills.includes(k);

// Five Polytopia-mapped spokes (each: 1 Tier-1 + 2 Tier-2 + 2 Tier-3 = 25 techs, 5 per discount branch).
// Base tech price is tier × your mounds + 4 (Philosophy/Literacy −33%, colony branch discount −30%).
export const BRANCHES = ['Food', 'Ground', 'Army', 'Water', 'Roaming'];
export const TECHS = {
  // Spoke 0: Organization spoke
  forage: { name: 'Organization', branch: 0, tier: 1, needs: null, gives: 'Gather crumbs' },
  garden: { name: 'Farming', branch: 0, tier: 2, needs: 'forage', gives: 'Fungus gardens & Nurses' },
  compost: { name: 'Construction', branch: 0, tier: 3, needs: 'garden', gives: 'Compost heaps & Burn Woods' },
  strategy: { name: 'Strategy', branch: 2, tier: 2, needs: 'forage', gives: 'Shields & Peace treaties' },
  diplomacy: { name: 'Diplomacy', branch: 2, tier: 3, needs: 'strategy', gives: 'Cloaks, Embassies & Capital Vision' },
  // Spoke 1: Climbing spoke
  climb: { name: 'Climbing', branch: 1, tier: 1, needs: null, gives: 'Walk & defend on mountains' },
  quarry: { name: 'Mining', branch: 1, tier: 2, needs: 'climb', gives: 'Quartz pits' },
  smithery: { name: 'Smithery', branch: 1, tier: 3, needs: 'quarry', gives: 'Borers & Kilns' },
  meditation: { name: 'Meditation', branch: 1, tier: 2, needs: 'climb', gives: 'Mountain Temples & Pacifist task' },
  philosophy: { name: 'Philosophy', branch: 1, tier: 3, needs: 'meditation', gives: 'Mystics, Literacy (−33% tech) & Genius task' },
  // Spoke 2: Fishing spoke
  fish: { name: 'Fishing', branch: 3, tier: 1, needs: null, gives: 'Catch fish' },
  raft: { name: 'Sailing', branch: 3, tier: 2, needs: 'fish', gives: 'Docks, ocean sailing & amber' },
  warship: { name: 'Navigation', branch: 3, tier: 3, needs: 'raft', gives: 'Ranged splash War Rafts' },
  ramming: { name: 'Ramming', branch: 3, tier: 2, needs: 'fish', gives: 'Fast 3-move Rammer rafts' },
  aquatism: { name: 'Aquatism', branch: 3, tier: 3, needs: 'ramming', gives: 'Water Temples & water defense' },
  // Spoke 3: Hunting spoke
  ranch: { name: 'Hunting', branch: 0, tier: 1, needs: null, gives: 'Milk wild aphids in woods' },
  spit: { name: 'Archery', branch: 2, tier: 2, needs: 'ranch', gives: 'Spitters & woods defense' },
  spiritualism: { name: 'Spiritualism', branch: 2, tier: 3, needs: 'spit', gives: 'Forest Temples & Grow Woods' },
  forestry: { name: 'Forestry', branch: 0, tier: 2, needs: 'ranch', gives: 'Sap taps, Clear Woods & Stingers' },
  blast: { name: 'Mathematics', branch: 2, tier: 3, needs: 'forestry', gives: 'Bombers & Sap works' },
  // Spoke 4: Riding spoke
  scout: { name: 'Riding', branch: 4, tier: 1, needs: null, gives: 'Train Scouts' },
  trail: { name: 'Roads', branch: 4, tier: 2, needs: 'scout', gives: 'Trails, Bridges & Network task' },
  trade: { name: 'Trade', branch: 4, tier: 3, needs: 'trail', gives: 'Markets & Wealth task' },
  wings: { name: 'Free Spirit', branch: 4, tier: 2, needs: 'scout', gives: 'Hoppers, Temples & Disband' },
  frenzy: { name: 'Chivalry', branch: 4, tier: 3, needs: 'wings', gives: 'Reapers & Destroy buildings' },
};

// What a tile's resource costs to gather (once) and how much it feeds the mound that owns the tile.
export const GATHER = {
  crumb: { name: 'Crumbs', tech: 'forage', cost: 2, pop: 1 },
  aphid: { name: 'Aphids', tech: 'ranch', cost: 3, pop: 2 },
  fish: { name: 'Fish', tech: 'fish', cost: 2, pop: 1 },
};
// What stays on a tile (tile.b). `on` is the ground it needs, `res` a resource it uses up. A booster (`near`) feeds
// `per` for every such building beside it, now and as they are built; a mound's land holds one of each booster.
export const BUILD = {
  garden: { name: 'Fungus garden', tech: 'garden', cost: 5, pop: 2, on: 'field' },
  tap: { name: 'Sap tap', tech: 'forestry', cost: 3, pop: 1, on: 'forest' },
  mine: { name: 'Quartz pit', tech: 'quarry', cost: 5, pop: 2, on: 'rock', res: 'quartz' },
  port: { name: 'Dock', tech: 'raft', cost: 5, pop: 1, on: 'water' },
  bridge: { name: 'Bridge', tech: 'trail', cost: 5, pop: 0, on: 'water', bridge: true },
  compost: { name: 'Compost heap', tech: 'compost', cost: 5, on: 'field', near: 'garden', per: 1 },
  works: { name: 'Sap works', tech: 'blast', cost: 5, on: 'field', near: 'tap', per: 1 },
  kiln: { name: 'Kiln', tech: 'smithery', cost: 5, on: 'field', near: 'mine', per: 2 },
  temple: { name: 'Temple', tech: 'wings', cost: 10, pop: 1, on: 'field', temple: true },
  foresttemple: { name: 'Forest temple', tech: 'spiritualism', cost: 10, pop: 1, on: 'forest', temple: true },
  mtntemple: { name: 'Mountain temple', tech: 'meditation', cost: 10, pop: 1, on: 'rock', temple: true },
  watertemple: { name: 'Water temple', tech: 'aquatism', cost: 10, pop: 1, on: 'water', temple: true },
  market: { name: 'Market', tech: 'trade', cost: 5, pop: 0, on: 'field', one: true, market: true },
  altar: { name: 'Altar of Peace', tech: null, cost: 0, pop: 3, score: 400, on: 'field', monument: 'pacifist' },
  wisdom: { name: 'Tower of Wisdom', tech: null, cost: 0, pop: 3, score: 400, on: 'field', monument: 'genius' },
  bazaar: { name: 'Grand Bazaar', tech: null, cost: 0, pop: 3, score: 400, on: 'field', monument: 'network' },
  tomb: { name: 'Emperor’s Tomb', tech: null, cost: 0, pop: 3, score: 400, on: 'field', monument: 'wealth' },
  // one colony each, from the first turn; `one` = one to a mound
  brood: { name: 'Brood chamber', tech: null, cost: 5, pop: 0, on: 'field', one: true, cap: 2, tribe: 'ants' },
  stone: { name: 'Stoneworks', tech: null, cost: 4, pop: 3, on: 'rock', tribe: 'ironclads' },
  canopy: { name: 'Canopy farm', tech: null, cost: 5, pop: 2, on: 'forest', tribe: 'sticks' },
  vent: { name: 'Sulphur works', tech: null, cost: 5, pop: 1, on: 'field', one: true, sugar: 2, tribe: 'bombardiers' },
  granary: { name: 'Granary', tech: null, cost: 4, pop: 1, on: 'field', one: true, sugar: 1, tribe: 'weevils' },
  midden: { name: 'Midden', tech: null, cost: 4, pop: 1, on: 'field', tribe: 'cleanup' },
  gallery: { name: 'Gallery', tech: null, cost: 6, pop: 0, on: 'field', one: true, sugar: 1, score: 300, tribe: 'picasso' },
  gall: { name: 'Gall nursery', tech: null, cost: 5, pop: 2, on: 'forest', tribe: 'globeheads' },
  weir: { name: 'Fish weir', tech: null, cost: 4, pop: 2, on: 'water', tribe: 'diving' },
  gravel: { name: 'Gravel works', tech: null, cost: 3, pop: 2, on: 'rock', tribe: 'caddis' },
  aphidary: { name: 'Aphidary', tech: null, cost: 4, pop: 2, on: 'field', tribe: 'lacewings' },
  lamproom: { name: 'Lamp room', tech: null, cost: 4, pop: 0, on: 'rock', reveal: 3, tribe: 'lanterns' },
  twignursery: { name: 'Twig nursery', tech: null, cost: 4, pop: 1, on: 'forest', one: true, tribe: 'cicadas' },
  scalestore: { name: 'Scale store', tech: null, cost: 4, pop: 2, on: 'field', tribe: 'bertholdia' },
  sawmill: { name: 'Sawmill', tech: null, cost: 4, pop: 2, on: 'rock', tribe: 'longhorns' },
  buoy: { name: 'Buoy', tech: null, cost: 3, pop: 1, on: 'water', tribe: 'skaters' },
  hostel: { name: 'Hostel', tech: null, cost: 4, pop: 0, on: 'field', cap: 2, tribe: 'lice' },
  larder: { name: 'Larder', tech: null, cost: 4, pop: 0, on: 'field', one: true, nearCleared: true, per: 1, tribe: 'clearing' },
  snare: { name: 'Snare', tech: null, cost: 4, pop: 0, on: 'forest', tribe: 'grotto' },
};
export const ROAD = { name: 'Trail', tech: 'trail', cost: 2 };
export const RUIN_SUGAR = 10;
const RUIN_NOTES = {
  sugar: ['Amber honeycombs (+10 sugar)', 'Sealed royal jelly cache (+10 sugar)', 'Fossilized sugar-beet vault (+10 sugar)'],
  tech: ['Carved pheromone tablet', 'Ancient colony blueprint'],
  pop: ['Warm ancestral brood comb (+3 food)', 'Fossilized nursery cells (+3 food)'],
  explorer: ['Released a nimble Scout Fly!'],
  recruit: ['Awakened a sleeping Veteran Borer!'],
  warraft: ['Refloated an ancient Veteran War Raft!'],
  lostcity: ['Raised a Sunken Lv.3 Hive from the deep!'],
};
// A mound that grows offers one of two rewards (level 5 and every level after it share the last pair).
export const PICKS = { 2: ['shop', 'scout'], 3: ['wall', 'hoard'], 4: ['grow', 'borders'], 5: ['park', 'giant'] };
export const PICK = {
  shop: { name: 'Workshop', gives: '+1 sugar a turn' }, scout: { name: 'Scouts', gives: 'Shows the land all around' },
  wall: { name: 'Wall', gives: 'A bug inside is far harder to hurt' }, hoard: { name: 'Hoard', gives: '+5 sugar now' },
  grow: { name: 'Feast', gives: '+3 food' }, borders: { name: 'Wider borders', gives: 'More land' },
  park: { name: 'Statue', gives: '+1 sugar a turn, +250 score' }, giant: { name: 'Behemoth', gives: 'A giant bug, free' },
};
export const picksFor = (level) => PICKS[Math.min(5, level)];

export const dist = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
export const inside = (s, x, y) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < s.size && y < s.size;
export const unitAt = (s, x, y) => s.units.find((u) => u.x === x && u.y === y);
export const has = (s, p, tech) => !tech || s.players[p].techs.includes(tech);
export const moundsOf = (s, p) => s.mounds.filter((m) => m && m.owner === p);
export const techCost = (s, p, tech) => {
  const full = TECHS[tech].tier * Math.max(1, moundsOf(s, p).length) + 4;
  const lit = has(s, p, 'philosophy') ? Math.ceil(full * (2 / 3)) : full;
  return TRIBES[s.players[p].tribe]?.cheap === TECHS[tech].branch ? Math.ceil(lit * 0.7) : lit;
};
export const atPeace = (s, a, b) => a >= 0 && b >= 0 && a !== b && !!(s.treaties?.some(([x, y]) => (x === a && y === b) || (x === b && y === a)));
export const hasMet = (s, a, b) => a === b || !!(s.players[a]?.met?.includes(b));
export const armyCount = (s, p) => s.units.filter((v) => v.owner === p && !v.rebel).length;
export const canGather = (s, p) => !perk(s, p, 'parasite');
export const gatherPop = (s, p, res) => (res === 'crumb' && perk(s, p, 'weevil') ? 2 : (GATHER[res]?.pop ?? 0));
export const buildCost = (s, p, what) => (what === 'port' && perk(s, p, 'divers') ? 2 : (BUILD[what]?.cost ?? 0));
export const buildPop = (s, p, what) => (what === 'port' && perk(s, p, 'divers') ? 2 : (BUILD[what]?.pop ?? 0));
export const boosterPer = (s, p, what) => (what === 'compost' && perk(s, p, 'composter') ? 2 : (BUILD[what]?.per ?? 0));
export const countsForBooster = (boosterKey, b) => !!b && (b === BUILD[boosterKey]?.near || (b === 'midden' && (boosterKey === 'compost' || boosterKey === 'works')) || (b === 'gravel' && boosterKey === 'kiln'));
export const templeLevel = (s, t) => (!t || !BUILD[t.b]?.temple ? 0 : Math.min(4, 1 + Math.floor(Math.max(0, (s.turn || 1) - (t.builtTurn ?? (s.turn || 1))) / 3)));
export const templeScore = (s, t) => (BUILD[t?.b]?.temple ? 50 + templeLevel(s, t) * 50 : 0);
export function marketSugar(s, x, y) {
  let n = 0;
  around(s, x, y, 1, (xx, yy, i) => {
    if (xx === x && yy === y) return;
    const b = s.tiles[i]?.b;
    if (b === 'compost' || b === 'works' || b === 'kiln') n++;
  });
  return Math.min(8, n * 2);
}
export function canResearch(s, p, tech) {
  if (!TECHS[tech]) return false;
  if (perk(s, p, 'skater') && (tech === 'climb' || tech === 'raft' || tech === 'warship')) return false;
  if (perk(s, p, 'parasite') && tech === 'compost') return false;
  return true;
}
/** May this colony build that at all (its tech, and nobody else's own building)? */
export function canUse(s, p, what) {
  const B = BUILD[what];
  if (!B || perk(s, p, 'omniscient')) return false;
  if (what === 'port' && perk(s, p, 'skater')) return false;
  if (B.monument) {
    if (perk(s, p, 'parasite')) return false;
    return !!(s.players[p]?.tasks?.[B.monument] && !s.players[p]?.builtMonuments?.[what]);
  }
  if (perk(s, p, 'parasite') && ((B.pop || 0) > 0 || B.near || B.nearCleared)) return false;
  return has(s, p, B.tech) && (!B.tribe || B.tribe === s.players[p].tribe);
}
/** True when a hostile enemy bug stands on this owned mound (sieged: pays 0 sugar and breaks trail links). */
export function isSieged(s, m) {
  return !!(m && m.owner >= 0 && s.units.some((u) => u.x === m.x && u.y === m.y && u.owner !== m.owner && !atPeace(s, u.owner, m.owner)));
}
export const income = (s, p) => moundsOf(s, p).reduce((n, m) => n + (isSieged(s, m) || m.rioting ? 0 : m.level + (m.cap >= 0 ? 1 : 0) + (m.shop || 0) + (m.parks || 0) * (perk(s, p, 'patron') ? 2 : 1)), 0)
  + s.tiles.reduce((n, t, i) => n + (t && (BUILD[t.b]?.sugar || BUILD[t.b]?.market) && s.mounds[t.own]?.owner === p && !isSieged(s, s.mounds[t.own]) && !s.mounds[t.own]?.rioting ? (BUILD[t.b].sugar || 0) + (BUILD[t.b].market ? marketSugar(s, i % s.size, Math.floor(i / s.size)) : 0) : 0), 0)
  + s.mounds.reduce((n, m) => n + (m && m.cap >= 0 && m.owner >= 0 && m.owner !== p && m.embassies?.includes(p) && !isSieged(s, m) && !m.rioting ? (atPeace(s, p, m.owner) ? 4 : 2) : 0), 0);
export const unitCap = (s, p) => moundsOf(s, p).reduce((n, m) => n + m.level + 1 + (perk(s, p, 'swarm') ? 1 : 0), 0)
  + s.tiles.reduce((n, t) => n + (t && BUILD[t.b]?.cap && s.mounds[t.own]?.owner === p ? BUILD[t.b].cap : 0), 0);
/** Indices of non-capital mounds of colony p connected to p's capital via trails, bridges, owned mounds, or ports/buoys across explored water. */
export function connectedMounds(s, p) {
  const capIdx = s.mounds.findIndex((m) => m && m.cap === p && m.owner === p);
  if (capIdx < 0 || isSieged(s, s.mounds[capIdx])) return new Set();
  const seen = s.players[p]?.seen, isSeaHub = (t) => t.b === 'port' || t.b === 'buoy', ok = (i, t) => {
    if (!t || (seen && !seen[i])) return false;
    const own = t.own === undefined ? -1 : s.mounds[t.own]?.owner ?? -1;
    if (own >= 0 && own !== p && !atPeace(s, p, own)) return false;
    return (t.m !== undefined && s.mounds[t.m]?.owner === p && !isSieged(s, s.mounds[t.m])) || !!t.road || isSeaHub(t);
  };
  const cap = s.mounds[capIdx], vis = new Set([cap.y * s.size + cap.x]), q = [[cap.x, cap.y]], out = new Set();
  const seaPorts = (px, py) => {
    const start = py * s.size + px, dists = new Map([[start, 0]]), wq = [[px, py]], found = [];
    while (wq.length) {
      const [wx, wy] = wq.shift(), d = dists.get(wy * s.size + wx);
      if (d >= 5) continue;
      around(s, wx, wy, 1, (nx, ny, ni) => {
        if (dists.has(ni)) return;
        const nt = s.tiles[ni];
        if (!nt || (seen && !seen[ni]) || nt.t !== 'water') return;
        dists.set(ni, d + 1);
        if (isSeaHub(nt) && ok(ni, nt)) found.push([nx, ny, ni]);
        wq.push([nx, ny]);
      });
    }
    return found;
  };
  while (q.length) {
    const [x, y] = q.shift(), cur = s.tiles[y * s.size + x];
    around(s, x, y, 1, (xx, yy, i) => {
      if (vis.has(i) || !ok(i, s.tiles[i])) return;
      vis.add(i); q.push([xx, yy]);
      if (s.tiles[i].m !== undefined && s.mounds[s.tiles[i].m]?.owner === p && s.tiles[i].m !== capIdx) out.add(s.tiles[i].m);
    });
    if (cur && isSeaHub(cur)) for (const [xx, yy, i] of seaPorts(x, y)) if (!vis.has(i)) { vis.add(i); q.push([xx, yy]); }
  }
  return out;
}
/** The mound whose land this tile is, when that mound is yours. */
export function landlord(s, p, x, y) { const t = s.tiles[y * s.size + x]; const m = t && t.own !== undefined ? s.mounds[t.own] : null; return m && m.owner === p ? m : null; }
export const score = (s, p) => moundsOf(s, p).reduce((n, m) => n + m.level * 100 + (m.parks || 0) * 250, 0)
  + s.tiles.reduce((n, t) => n + (t && s.mounds[t.own]?.owner === p ? (BUILD[t.b]?.score || 0) + templeScore(s, t) : 0), 0)
  + s.players[p].techs.length * 50
  + s.units.reduce((n, u) => n + (u.owner === p ? unitCost(s, p, u.type) * 10 : 0), 0);
/** A tech and everything it needs first, e.g. a tribe that starts on a second-tier tech knows the first too. */
const withNeeds = (tech) => (tech ? [...withNeeds(TECHS[tech].needs), tech] : []);

function rng(seed) {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function around(s, x, y, r, fn) {
  for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) if (inside(s, xx, yy)) fn(xx, yy, yy * s.size + xx);
}
function reveal(s, p, x, y, r) { const seen = s.players[p].seen; around(s, x, y, r, (_x, _y, i) => { seen[i] = 1; }); }
function claim(s, mi, r) { const m = s.mounds[mi]; around(s, m.x, m.y, r, (_x, _y, i) => { if (s.tiles[i].own === undefined) s.tiles[i].own = mi; }); }
function sightRange(s, u) {
  return (s.tiles[u.y * s.size + u.x].t === 'rock' ? 2 : 1) + (skilled(s, u, 'far') ? 1 : 0) + (perk(s, u.owner, 'lamps') ? 1 : 0) + (perk(s, u.owner, 'grotto') ? 2 : 0);
}
function look(s, u) { reveal(s, u.owner, u.x, u.y, sightRange(s, u)); }
export function canSeeUnit(s, viewer, u) {
  if (s.over || viewer === undefined || viewer === null || viewer < 0 || u.owner === viewer) return true;
  const seen = s.players[viewer]?.seen;
  if (seen && !seen[u.y * s.size + u.x]) return false;
  if (u.type === 'cloak' && u.cloaked && !u.revealed) return false;
  if (perk(s, u.owner, 'grotto')) {
    return s.units.some((v) => v.owner === viewer && dist(v.x, v.y, u.x, u.y) <= 2)
      || s.mounds.some((m) => m && m.owner === viewer && dist(m.x, m.y, u.x, u.y) <= 2);
  }
  return true;
}
export const visibleUnitAt = (s, viewer, x, y) => s.units.find((u) => u.x === x && u.y === y && canSeeUnit(s, viewer, u));

/** Track mutual colony discovery and reveal discovered capitals to colonies with Diplomacy. */
export function syncDiplomacy(s) {
  const n = s.players.length;
  for (let p = 0; p < n; p++) {
    const P = s.players[p];
    if (!P.alive) continue;
    P.met ||= [];
    for (let i = 0; i < s.tiles.length; i++) {
      if (!P.seen[i]) continue;
      const t = s.tiles[i];
      if (t.own !== undefined) {
        const q = s.mounds[t.own]?.owner ?? -1;
        if (q >= 0 && q !== p && s.players[q]?.alive) {
          if (!P.met.includes(q)) P.met.push(q);
          const Q = s.players[q];
          Q.met ||= [];
          if (!Q.met.includes(p)) Q.met.push(p);
        }
      }
    }
    for (const u of s.units) {
      if (u.owner === p || !s.players[u.owner]?.alive) continue;
      if (canSeeUnit(s, p, u)) {
        if (!P.met.includes(u.owner)) P.met.push(u.owner);
        const Q = s.players[u.owner];
        Q.met ||= [];
        if (!Q.met.includes(p)) Q.met.push(p);
      }
    }
  }
  for (let p = 0; p < n; p++) {
    if (!s.players[p].alive || !has(s, p, 'diplomacy')) continue;
    for (const q of s.players[p].met || []) {
      for (const m of s.mounds) {
        if (!m || m.cap < 0) continue;
        if (m.cap === q || m.owner === q) reveal(s, p, m.x, m.y, 1);
      }
    }
  }
}

// ---------------------------------------------------------------- a new game (Polytopia-style map pipeline)
const sizeTier = (size) => (size <= 12 ? 0 : size <= 14 ? 1 : size <= 16 ? 2 : size <= 18 ? 3 : size <= 24 ? 4 : 5);
const TINY_ISLAND_COUNTS = [0, 1, 2, 3, 4, 9];
const RUIN_COUNTS = [4, 5, 7, 9, 11, 23];

function shuffle(r, arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function noiseGrid(r, size, cell = 3.2) {
  const g = Math.ceil(size / cell) + 2;
  const grid = Array.from({ length: g * g }, () => r());
  const val = Array(size * size);
  for (let y = 0; y < size; y++) {
    const gy = (y / size) * (g - 2), y0 = Math.floor(gy), fy = gy - y0, sy = fy * fy * (3 - 2 * fy);
    for (let x = 0; x < size; x++) {
      const gx = (x / size) * (g - 2), x0 = Math.floor(gx), fx = gx - x0, sx = fx * fx * (3 - 2 * fx);
      const a = grid[y0 * g + x0], b = grid[y0 * g + x0 + 1], c = grid[(y0 + 1) * g + x0], d = grid[(y0 + 1) * g + x0 + 1];
      val[y * size + x] = (a + (b - a) * sx) + ((c + (d - c) * sx) - (a + (b - a) * sx)) * sy;
    }
  }
  return val;
}

function computeTerrainRates(mod = {}) {
  let rock = 0.14, forest = 0.38, field = 0.48;
  if (mod.rock && mod.rock !== 1) {
    const oldRest = forest + field;
    rock = Math.min(0.65, rock * mod.rock);
    const newRest = Math.max(0, 1 - rock);
    forest *= newRest / oldRest;
    field *= newRest / oldRest;
  }
  if (mod.forest !== undefined && mod.forest !== 1) {
    forest = Math.min(1 - rock, forest * mod.forest);
  }
  field = Math.max(0, 1 - rock - forest);
  return { rock, forest, field };
}

function generate(seed, tribes, size, win = 'score', mapType = 'lakes') {
  const r = rng(seed), n = tribes.length, sIdx = sizeTier(size);
  const mt = MAP_TYPES[mapType] ? mapType : 'lakes';
  const maxTurns = size >= 25 ? 75 : size >= 20 ? 60 : size >= 18 ? 50 : size >= 16 ? 40 : 30;
  const land = Array(size * size).fill(true); // false = water
  const mounds = []; // { x, y, cap, owner }
  const at = (x, y) => y * size + x;
  const nearWater = (x, y) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = x + dx, ny = y + dy;
      if ((dx || dy) && nx >= 0 && ny >= 0 && nx < size && ny < size && !land[at(nx, ny)]) return true;
    }
    return false;
  };
  const freeMound = (x, y, margin = 1) => x >= margin && y >= margin && x < size - margin && y < size - margin && mounds.every((m) => dist(m.x, m.y, x, y) >= 3);
  const canPostMound = (x, y) => {
    if (!freeMound(x, y, 2) || !land[at(x, y)]) return false;
    if (size >= 14 && (x === 3 || x === size - 4 || y === 3 || y === size - 4)) return false;
    return true;
  };
  const placePostMounds = () => {
    const coords = [];
    for (let y = 2; y <= size - 3; y++) for (let x = 2; x <= size - 3; x++) coords.push([x, y]);
    shuffle(r, coords);
    for (const [x, y] of coords) if (canPostMound(x, y)) mounds.push({ x, y, cap: -1, owner: -1 });
  };
  const placeQuadrants = () => {
    const dGrid = n <= 4 ? 2 : 3;
    const minC = 2, span = Math.max(1, size - 4);
    const quads = [];
    for (let qy = 0; qy < dGrid; qy++) {
      for (let qx = 0; qx < dGrid; qx++) {
        const x0 = Math.max(2, Math.floor(minC + (qx / dGrid) * span));
        const x1 = Math.min(size - 3, Math.floor(minC + ((qx + 1) / dGrid) * span) - 1);
        const y0 = Math.max(2, Math.floor(minC + (qy / dGrid) * span));
        const y1 = Math.min(size - 3, Math.floor(minC + ((qy + 1) / dGrid) * span) - 1);
        quads.push([x0, Math.max(x0, x1), y0, Math.max(y0, y1)]);
      }
    }
    // Order domains so 2 players spawn in opposite corners with generous separation
    const ordered = n === 2 ? [quads[0], quads[3]] : shuffle(r, quads);
    const minCapDist = Math.max(5, Math.floor(size * 0.52));
    for (let p = 0; p < n; p++) {
      const [x0, x1, y0, y1] = ordered[p];
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      const cands = [];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        if (mounds.every((m) => dist(m.x, m.y, x, y) >= minCapDist)) cands.push([x, y, Math.max(0.1, 4 - Math.hypot(x - cx, y - cy))]);
      }
      if (!cands.length) for (let y = 2; y <= size - 3; y++) for (let x = 2; x <= size - 3; x++) if (mounds.every((m) => dist(m.x, m.y, x, y) >= minCapDist - 1)) cands.push([x, y, 1]);
      if (!cands.length) for (let y = 2; y <= size - 3; y++) for (let x = 2; x <= size - 3; x++) if (mounds.every((m) => dist(m.x, m.y, x, y) >= 3)) cands.push([x, y, 1]);
      let tot = cands.reduce((a, c) => a + c[2], 0), pick = r() * tot, chosen = cands[0];
      for (const c of cands) { pick -= c[2]; if (pick <= 0) { chosen = c; break; } }
      mounds.push({ x: chosen[0], y: chosen[1], cap: p, owner: p });
    }
  };
  const placeSuburbsAndPre = (doSuburbs, preCoeff) => {
    if (doSuburbs) {
      for (let p = 0; p < n; p++) {
        const cap = mounds[p], cands = [];
        for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
          const x = cap.x + dx, y = cap.y + dy, d = dist(cap.x, cap.y, x, y);
          if (d >= 3 && d <= 4 && freeMound(x, y, 1)) cands.push([x, y]);
        }
        shuffle(r, cands);
        let placed = 0;
        for (const [x, y] of cands) { if (placed < 2 && freeMound(x, y, 1)) { mounds.push({ x, y, cap: -1, owner: -1 }); placed++; } }
      }
    }
    const wantPre = Math.max(0, Math.round((Math.floor(size / 3) ** 2 - mounds.length) * preCoeff));
    const pool = [];
    for (let y = 1; y <= size - 2; y++) for (let x = 1; x <= size - 2; x++) pool.push([x, y]);
    shuffle(r, pool);
    let added = 0;
    for (const [x, y] of pool) {
      if (added >= wantPre) break;
      if (freeMound(x, y, 1)) { mounds.push({ x, y, cap: -1, owner: -1 }); added++; }
    }
  };
  const placeTinyIslands = () => {
    const want = TINY_ISLAND_COUNTS[sIdx] || 0;
    if (!want) return;
    const cands = [];
    for (let y = 1; y <= size - 2; y++) for (let x = 1; x <= size - 2; x++) cands.push([x, y]);
    shuffle(r, cands);
    let added = 0;
    for (const [x, y] of cands) {
      if (added >= want) break;
      if (!freeMound(x, y, 1) || land[at(x, y)]) continue;
      let isolated = true;
      for (let dy = -1; dy <= 1 && isolated; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && land[at(x + dx, y + dy)]) isolated = false;
      if (isolated) { land[at(x, y)] = true; mounds.push({ x, y, cap: -1, owner: -1 }); added++; }
    }
  };

  const bridgeLand = new Set();
  if (mt === 'drylands') {
    placeQuadrants();
    placePostMounds();
  } else if (mt === 'lakes') {
    placeQuadrants();
    placeSuburbsAndPre(true, 0.3);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      if (x === 0 || y === 0 || x === size - 1 || y === size - 1) bridgeLand.add(at(x, y));
    }
    const noise = noiseGrid(r, size, 3.0);
    const wetTarget = 0.25 + r() * 0.05;
    const inner = [];
    for (let y = 1; y <= size - 2; y++) for (let x = 1; x <= size - 2; x++) inner.push([x, y, noise[at(x, y)]]);
    inner.sort((a, b) => a[2] - b[2]);
    let waterWant = Math.round(size * size * wetTarget);
    const lockedLand = new Set(bridgeLand);
    for (const m of mounds) {
      lockedLand.add(at(m.x, m.y));
      // keep at least one orthogonal neighbor dry around capitals
      if (m.cap >= 0 && m.x + 1 < size - 1) lockedLand.add(at(m.x + 1, m.y));
    }
    for (const [x, y] of inner) {
      if (waterWant <= 0) break;
      if (!lockedLand.has(at(x, y))) { land[at(x, y)] = false; waterWant--; }
    }
    // Guarantee every player can reach at least 2 neutral mounds over dry land
    const floodLand = (sx, sy) => {
      const vis = new Set([at(sx, sy)]), q = [[sx, sy]];
      while (q.length) {
        const [cx, cy] = q.shift();
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
          const idx = at(nx, ny);
          if (!vis.has(idx) && land[idx]) { vis.add(idx); q.push([nx, ny]); }
        }
      }
      return vis;
    };
    const carvePath = (sx, sy, gx, gy) => {
      let cx = sx, cy = sy;
      while (cx !== gx || cy !== gy) {
        cx += Math.sign(gx - cx);
        cy += Math.sign(gy - cy);
        land[at(cx, cy)] = true;
        bridgeLand.add(at(cx, cy));
      }
    };
    for (let p = 0; p < n; p++) {
      const cap = mounds[p];
      for (let pass = 0; pass < 3; pass++) {
        const vis = floodLand(cap.x, cap.y);
        const reachedNeutral = mounds.filter((m) => m.cap < 0 && vis.has(at(m.x, m.y)));
        if (reachedNeutral.length >= 2) break;
        const target = mounds.filter((m) => m.cap < 0 && !vis.has(at(m.x, m.y)))
          .sort((a, b) => dist(cap.x, cap.y, a.x, a.y) - dist(cap.x, cap.y, b.x, b.y))[0];
        if (!target) break;
        carvePath(cap.x, cap.y, target.x, target.y);
      }
    }
    placePostMounds();
  } else if (mt === 'archipelago') {
    placeQuadrants();
    placeSuburbsAndPre(true, 0.3);
    land.fill(false);
    const noise = noiseGrid(r, size, 2.5);
    const wetTarget = 0.62 + r() * 0.16;
    let dryCount = 0;
    const dryWant = Math.round(size * size * (1 - wetTarget));
    // Carve an irregular 2-5 tile coastal island under each mound, keeping at least 1 water neighbor beside it
    for (const m of mounds) {
      if (!land[at(m.x, m.y)]) { land[at(m.x, m.y)] = true; dryCount++; }
      const nbs = [];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = m.x + dx, ny = m.y + dy;
        if ((dx || dy) && nx >= 0 && ny >= 0 && nx < size && ny < size) nbs.push([nx, ny, noise[at(nx, ny)]]);
      }
      nbs.sort((a, b) => b[2] - a[2]);
      const extra = m.cap >= 0 ? 3 : 2;
      for (let k = 0; k < Math.min(extra, Math.max(1, nbs.length - 2)); k++) {
        const idx = at(nbs[k][0], nbs[k][1]);
        if (!land[idx]) { land[idx] = true; dryCount++; }
      }
    }
    // Grow remaining islands up to target wetness while avoiding turning coastal mounds inland
    const order = [];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) order.push([x, y, noise[at(x, y)]]);
    order.sort((a, b) => b[2] - a[2]);
    for (const [x, y] of order) {
      if (dryCount >= dryWant) break;
      if (land[at(x, y)]) continue;
      // Don't landlock an existing mound
      let wouldLandlock = false;
      for (const m of mounds) {
        if (dist(m.x, m.y, x, y) === 1) {
          let waterAround = 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
            const nx = m.x + dx, ny = m.y + dy;
            if ((dx || dy) && nx >= 0 && ny >= 0 && nx < size && ny < size && !land[at(nx, ny)] && !(nx === x && ny === y)) waterAround++;
          }
          if (waterAround === 0) { wouldLandlock = true; break; }
        }
      }
      if (!wouldLandlock) { land[at(x, y)] = true; dryCount++; }
    }
    placePostMounds();
  } else if (mt === 'waterworld') {
    placeQuadrants();
    placeSuburbsAndPre(false, 0.1);
    land.fill(false);
    const noise = noiseGrid(r, size, 2.2);
    for (const m of mounds) {
      land[at(m.x, m.y)] = true;
      if (m.cap >= 0) {
        // Give capitals 2 small neighboring turf tiles on tiny starter islet while preserving ~90% ocean on normal+
        const nbs = [[m.x + 1, m.y], [m.x, m.y + 1], [m.x - 1, m.y], [m.x, m.y - 1]]
          .filter(([nx, ny]) => nx >= 1 && ny >= 1 && nx < size - 1 && ny < size - 1)
          .sort((a, b) => noise[at(b[0], b[1])] - noise[at(a[0], a[1])]);
        for (let k = 0; k < Math.min(2, nbs.length); k++) land[at(nbs[k][0], nbs[k][1])] = true;
      }
    }
    placePostMounds();
    placeTinyIslands();
  } else if (mt === 'pangea') {
    land.fill(false);
    const noise = noiseGrid(r, size, 3.0);
    const wetTarget = 0.44 + r() * 0.12;
    const targetDry = Math.round(size * size * (1 - wetTarget));
    const mid = Math.floor(size / 2);
    const frontier = [[mid, mid, 1]], seen = new Set([at(mid, mid)]);
    let dryCount = 0;
    while (frontier.length && dryCount < targetDry) {
      frontier.sort((a, b) => b[2] - a[2]);
      const [cx, cy] = frontier.shift();
      land[at(cx, cy)] = true;
      dryCount++;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx, ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
        const idx = at(nx, ny);
        if (seen.has(idx)) continue;
        seen.add(idx);
        const radDist = Math.hypot(nx - mid, ny - mid) / (size * 0.52);
        const edgePen = (nx === 0 || ny === 0 || nx === size - 1 || ny === size - 1) ? 0.55 : 0;
        frontier.push([nx, ny, noise[idx] * 0.8 + (1 - radDist) - edgePen]);
      }
    }
    // Fill land mounds, preferring inner [2..size-3] and avoiding 3 from edge
    const cands = [];
    for (let y = 1; y <= size - 2; y++) for (let x = 1; x <= size - 2; x++) {
      if (land[at(x, y)]) cands.push([x, y, x >= 2 && y >= 2 && x <= size - 3 && y <= size - 3 ? 0 : 1]);
    }
    shuffle(r, cands);
    cands.sort((a, b) => a[2] - b[2]);
    for (const [x, y] of cands) {
      if (size >= 14 && (x === 3 || x === size - 4 || y === 3 || y === size - 4) && x >= 2 && y >= 2 && x <= size - 3 && y <= size - 3) continue;
      if (freeMound(x, y, 1)) mounds.push({ x, y, cap: -1, owner: -1 });
    }
    // Convert n spread-out coastal-preferring mounds with [2..size-3] into capitals
    const capPool = mounds.filter((m) => m.x >= 2 && m.y >= 2 && m.x <= size - 3 && m.y <= size - 3);
    const chosenCaps = [];
    for (let p = 0; p < n; p++) {
      const pool = capPool.length >= n ? capPool : mounds;
      let best = null, bestScore = -Infinity;
      for (const m of pool) {
        if (chosenCaps.includes(m)) continue;
        const minD = chosenCaps.length ? Math.min(...chosenCaps.map((c) => Math.hypot(m.x - c.x, m.y - c.y))) : dist(m.x, m.y, mid, mid);
        const sc = minD + (nearWater(m.x, m.y) ? 2.5 : 0) + r() * 0.4;
        if (sc > bestScore) { bestScore = sc; best = m; }
      }
      if (best) chosenCaps.push(best);
    }
    chosenCaps.forEach((m, p) => { m.cap = p; m.owner = p; });
    const rest = mounds.filter((m) => m.cap < 0);
    mounds.length = 0; mounds.push(...chosenCaps, ...rest);
    placeTinyIslands();
  } else if (mt === 'continents') {
    land.fill(false);
    const noise = noiseGrid(r, size, 2.8);
    const wetTarget = 0.44 + r() * 0.14;
    const totalDry = Math.round(size * size * (1 - wetTarget));
    const numCont = Math.max(n, Math.min(6, Math.round((size * size * 0.5) / 52)));
    const seeds = [];
    for (let c = 0; c < numCont; c++) {
      let best = null, bestD = -Infinity;
      for (let t = 0; t < 40; t++) {
        const sx = 2 + Math.floor(r() * (size - 4)), sy = 2 + Math.floor(r() * (size - 4));
        const d = seeds.length ? Math.min(...seeds.map((q) => Math.hypot(sx - q[0], sy - q[1]))) : 99;
        if (d > bestD) { bestD = d; best = [sx, sy]; }
      }
      seeds.push(best);
    }
    const contOf = Array(size * size).fill(-1);
    const queues = seeds.map(([sx, sy], ci) => {
      contOf[at(sx, sy)] = ci; land[at(sx, sy)] = true;
      return [[sx, sy]];
    });
    const contSizes = Array(numCont).fill(1);
    let dryCount = numCont;
    const touchesOtherCont = (x, y, ci) => {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx, ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < size && ny < size) {
          const oc = contOf[at(nx, ny)];
          if (oc >= 0 && oc !== ci) return true;
        }
      }
      return false;
    };
    const perMax = Math.min(200, Math.max(Math.ceil(totalDry / numCont) + 6, 30));
    let active = true;
    while (active && dryCount < totalDry) {
      active = false;
      for (let ci = 0; ci < numCont && dryCount < totalDry; ci++) {
        const q = queues[ci];
        if (!q.length || contSizes[ci] >= perMax) continue;
        // Expand frontier sorted by noise
        const nexts = [];
        for (const [cx, cy] of q) {
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = cx + dx, ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= size || ny >= size) continue;
            const idx = at(nx, ny);
            if (!land[idx] && !touchesOtherCont(nx, ny, ci)) nexts.push([nx, ny, noise[idx] + r() * 0.25]);
          }
        }
        if (!nexts.length) { q.length = 0; continue; }
        nexts.sort((a, b) => b[2] - a[2]);
        const [bx, by] = nexts[0];
        land[at(bx, by)] = true;
        contOf[at(bx, by)] = ci;
        contSizes[ci]++; dryCount++;
        q.push([bx, by]);
        if (q.length > 18) q.shift();
        active = true;
      }
    }
    // Guarantee >= 1 mound on every continent, preferring [2..size-3]
    for (let ci = 0; ci < numCont; ci++) {
      const cells = [];
      for (let y = 1; y <= size - 2; y++) for (let x = 1; x <= size - 2; x++) {
        if (contOf[at(x, y)] === ci) cells.push([x, y, x >= 2 && y >= 2 && x <= size - 3 && y <= size - 3 ? 0 : 1]);
      }
      shuffle(r, cells); cells.sort((a, b) => a[2] - b[2]);
      for (const [x, y] of cells) if (freeMound(x, y, 1)) { mounds.push({ x, y, cap: -1, owner: -1, _ci: ci }); break; }
    }
    placePostMounds();
    // Pick n capitals across distinct continents first, preferring [2..size-3], coastal, max distance
    const capPool = mounds.filter((m) => m.x >= 2 && m.y >= 2 && m.x <= size - 3 && m.y <= size - 3);
    const chosenCaps = [];
    for (let p = 0; p < n; p++) {
      const pool = capPool.length >= n ? capPool : mounds;
      let best = null, bestSc = -Infinity;
      for (const m of pool) {
        if (chosenCaps.includes(m)) continue;
        const mCi = contOf[at(m.x, m.y)];
        const newCont = chosenCaps.every((c) => contOf[at(c.x, c.y)] !== mCi);
        const minD = chosenCaps.length ? Math.min(...chosenCaps.map((c) => Math.hypot(m.x - c.x, m.y - c.y))) : 6;
        const sc = (newCont ? 50 : 0) + minD + (nearWater(m.x, m.y) ? 2 : 0) + r() * 0.4;
        if (sc > bestSc) { bestSc = sc; best = m; }
      }
      if (best) chosenCaps.push(best);
    }
    chosenCaps.forEach((m, p) => { m.cap = p; m.owner = p; });
    const rest = mounds.filter((m) => m.cap < 0);
    mounds.length = 0; mounds.push(...chosenCaps, ...rest);
    placeTinyIslands();
  }

  // Drylands exception: diving, skaters, bombardiers, picasso capitals include 2 adjacent shallow water tiles with fish
  if (mt === 'drylands') {
    for (let p = 0; p < n; p++) {
      if (!WATER_HOMELAND.has(tribes[p])) continue;
      const c = mounds[p];
      const spots = [[c.x + 1, c.y + 1], [c.x + 1, c.y], [c.x, c.y + 1], [c.x - 1, c.y]]
        .filter(([wx, wy]) => wx >= 0 && wy >= 0 && wx < size && wy < size && mounds.every((m) => m.x !== wx || m.y !== wy));
      for (let k = 0; k < Math.min(2, spots.length); k++) {
        land[at(spots[k][0], spots[k][1])] = false;
      }
    }
  }

  // Initialize tiles: mark shallow water vs deep ocean
  const tiles = Array.from({ length: size * size }, (_, i) => {
    const x = i % size, y = Math.floor(i / size);
    if (land[i]) return { t: 'field' };
    return nearWater && [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]].some(([dx, dy]) => {
      const nx = x + dx, ny = y + dy;
      return nx >= 0 && ny >= 0 && nx < size && ny < size && land[at(nx, ny)];
    }) ? { t: 'water' } : { t: 'water', deep: true };
  });

  // Stamp biome climate `c` by nearest capital (inner/outer ring of capital stays its own colony)
  const caps = mounds.slice(0, n);
  for (let i = 0; i < tiles.length; i++) {
    const x = i % size, y = Math.floor(i / size);
    const jitter = (((Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663) ^ seed) >>> 0) % 13) - 6;
    let best = 0, bestD = Infinity;
    caps.forEach((c, idx) => {
      const d = (x - c.x) ** 2 + (y - c.y) ** 2 + (dist(x, y, c.x, c.y) <= 2 ? -999 : (idx ? jitter : 0));
      if (d < bestD) { bestD = d; best = idx; }
    });
    tiles[i].c = tribes[best];
  }

  // Assign terrain quotas (field/forest/rock) per colony biome using Polytopia spawn rate order (keeping carved bridgeLand passable)
  const moundPos = new Set(mounds.map((m) => at(m.x, m.y)));
  for (const tribe of new Set(tribes)) {
    const landIdxs = [];
    for (let i = 0; i < tiles.length; i++) if (tiles[i].t !== 'water' && tiles[i].c === tribe && !moundPos.has(i) && !bridgeLand.has(i)) landIdxs.push(i);
    shuffle(r, landIdxs);
    const { rock, forest } = computeTerrainRates(SPAWN_MODS[tribe] || {});
    const nRock = Math.round(landIdxs.length * rock);
    const nForest = Math.min(landIdxs.length - nRock, Math.round(landIdxs.length * forest));
    landIdxs.forEach((idx, k) => {
      tiles[idx].t = k < nRock ? 'rock' : k < nRock + nForest ? 'forest' : 'field';
    });
  }

  const s = {
    size, seed, mapType: mt, win: win === 'might' ? 'might' : 'score', maxTurns,
    turn: 1, up: 0, tiles, mounds: [], units: [], nextId: 1, over: null, treaties: [], offers: [],
    players: tribes.map((tribe) => ({ tribe, sugar: TRIBES[tribe].sugar ?? START_SUGAR, techs: withNeeds(TRIBES[tribe].tech), seen: Array(size * size).fill(0), alive: true, met: [] })),
  };

  for (const m of mounds) {
    const mi = s.mounds.length;
    delete m._ci;
    tiles[at(m.x, m.y)] = { t: 'field', m: mi, own: mi, c: tiles[at(m.x, m.y)].c };
    s.mounds.push({ x: m.x, y: m.y, owner: m.owner, level: 1, pop: 0, cap: m.cap });
    claim(s, mi, 1);
  }

  // Resources spawn ONLY within 2 tiles of mounds/cities (inner ring = dist 1, outer ring = dist 2)
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    if (t.m !== undefined) continue;
    const x = i % size, y = Math.floor(i / size);
    let minD = Infinity;
    for (const m of s.mounds) { const d = dist(m.x, m.y, x, y); if (d < minD) minD = d; }
    if (minD > 2) continue;
    const mod = SPAWN_MODS[t.c] || {};
    const inner = minD === 1;
    if (t.t === 'field') {
      const p = Math.min(0.95, (inner ? 0.36 : 0.12) * (mod.crumb ?? 1));
      if (r() < p) t.res = 'crumb';
    } else if (t.t === 'forest') {
      const p = Math.min(0.95, (inner ? 0.50 : 0.158) * (mod.aphid ?? 1));
      if (r() < p) t.res = 'aphid';
    } else if (t.t === 'rock') {
      const p = Math.min(0.95, (inner ? 0.786 : 0.214) * (mod.quartz ?? 1));
      if (r() < p) t.res = 'quartz';
    } else if (t.t === 'water') {
      const p = Math.min(0.95, (!t.deep ? 0.50 : 0.15) * (mod.fish ?? 1));
      if (r() < p) t.res = 'fish';
    }
  }

  // Preserve capital turn-1 fairness: passable starter neighbor ground + homeland pair + 2 starter crumbs for forage/ants
  caps.forEach((c, p) => {
    const L = TRIBES[tribes[p]].land;
    let passable = 0;
    around(s, c.x, c.y, 1, (xx, yy, i) => {
      if (tiles[i].m === undefined && tiles[i].t !== 'water' && tiles[i].t !== 'rock') passable++;
    });
    if (passable < 2 && c.x + 1 < size) {
      for (const [dx, dy] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
        if (passable >= 2) break;
        const nx = c.x + dx, ny = c.y + dy;
        if (!inside(s, nx, ny)) continue;
        const ti = tiles[at(nx, ny)];
        if (ti.m === undefined && (ti.t === 'rock' || (mt === 'drylands' && ti.t === 'water'))) {
          tiles[at(nx, ny)] = { t: 'field', own: p, c: tribes[p], res: 'crumb' };
          passable++;
        }
      }
    }
    const iRes = at(c.x + 1, c.y + 1), iBare = at(c.x - 1, c.y + 1);
    if (mt === 'drylands' && WATER_HOMELAND.has(tribes[p])) {
      // Mark two water tiles by dryland water-colony capitals with fish
      const wSpots = [];
      around(s, c.x, c.y, 1, (wx, wy, idx) => { if (tiles[idx].t === 'water') wSpots.push(idx); });
      for (const wi of wSpots) tiles[wi] = { t: 'water', res: 'fish', own: p, c: tribes[p] };
    } else if (mt === 'lakes' || mt === 'drylands') {
      if (inside(s, c.x + 1, c.y + 1) && tiles[iRes].m === undefined) tiles[iRes] = { t: L.t, res: L.res, own: p, c: tribes[p] };
      if (inside(s, c.x - 1, c.y + 1) && tiles[iBare].m === undefined) tiles[iBare] = { t: L.t, own: p, c: tribes[p] };
    }
    if (TRIBES[tribes[p]].tech === 'forage' || tribes[p] === 'ants') {
      let crumbCnt = 0, empties = [];
      around(s, c.x, c.y, 1, (xx, yy, idx) => {
        if (tiles[idx].own !== p || tiles[idx].m !== undefined) return;
        if (tiles[idx].res === 'crumb') crumbCnt++;
        else if (tiles[idx].t !== 'water' && idx !== iRes && idx !== iBare) empties.push(idx);
      });
      while (crumbCnt < 2 && empties.length) { tiles[empties.pop()] = { t: 'field', res: 'crumb', own: p, c: tribes[p] }; crumbCnt++; }
    }
    if (tribes[p] === 'bertholdia' && inside(s, c.x + 1, c.y - 1) && tiles[at(c.x + 1, c.y - 1)].m === undefined && mt !== 'waterworld') {
      tiles[at(c.x + 1, c.y - 1)] = { t: 'field', own: p, c: tribes[p] };
    }

    const startType = TRIBES[tribes[p]].start || 'grunt';
    const u = { id: s.nextId++, type: startType, owner: p, x: c.x, y: c.y, hp: UNITS[startType].hp, moved: false, acted: false };
    s.units.push(u); reveal(s, p, c.x, c.y, 2); look(s, u);
    if (perk(s, p, 'omniscient')) s.players[p].seen.fill(1);
  });

  // Water collectibles (Amber — Starfish equivalent): ~1 per 25 water tiles, not adjacent to mounds, ports, buoys, or other amber
  const waterIdxs = [];
  for (let i = 0; i < tiles.length; i++) if (tiles[i].t === 'water' && !tiles[i].res && !tiles[i].b) waterIdxs.push(i);
  const wantAmber = Math.floor(tiles.filter((t) => t.t === 'water').length / 25);
  shuffle(r, waterIdxs);
  let amberPlaced = 0;
  for (const idx of waterIdxs) {
    if (amberPlaced >= wantAmber) break;
    const x = idx % size, y = Math.floor(idx / size);
    let ok = true;
    around(s, x, y, 1, (_nx, _ny, ni) => {
      const nt = tiles[ni];
      if (nt.m !== undefined || nt.res === 'amber' || nt.b === 'port' || nt.b === 'buoy') ok = false;
    });
    if (ok) { tiles[idx].res = 'amber'; amberPlaced++; }
  }

  // Bug-themed Ruins: exact Polytopia counts per map size, never on shallow water, never adjacent to mounds or ruins, lakes <= 1/3 water
  const wantRuins = RUIN_COUNTS[sIdx] || 7;
  const maxWaterRuins = mt === 'lakes' ? Math.floor(wantRuins / 3) : wantRuins;
  const ruinCands = [];
  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i];
    if (t.m !== undefined || t.b || (t.t === 'water' && (!t.deep || t.res === 'amber'))) continue;
    ruinCands.push(i);
  }
  shuffle(r, ruinCands);
  let ruinsPlaced = 0, waterRuins = 0;
  for (const idx of ruinCands) {
    if (ruinsPlaced >= wantRuins) break;
    const t = tiles[idx];
    if (t.t === 'water' && waterRuins >= maxWaterRuins) continue;
    const x = idx % size, y = Math.floor(idx / size);
    let nearBlocked = false;
    around(s, x, y, 1, (_nx, _ny, ni) => {
      if (tiles[ni].m !== undefined || tiles[ni].ruin) nearBlocked = true;
    });
    if (nearBlocked) continue;
    t.ruin = true;
    ruinsPlaced++;
    if (t.t === 'water') waterRuins++;
  }

  syncDiplomacy(s);
  return s;
}

/** Validate map quality per map type while preserving land reachability where required. */
function validMap(s, mapType) {
  if (s.mounds.length < s.players.length) return false;
  if (mapType === 'drylands') {
    const seen = new Set([s.mounds[0].y * s.size + s.mounds[0].x]), q = [[s.mounds[0].x, s.mounds[0].y]];
    while (q.length) {
      const [x, y] = q.pop();
      around(s, x, y, 1, (xx, yy, i) => {
        const t = s.tiles[i].t;
        if (!seen.has(i) && t !== 'water') { seen.add(i); q.push([xx, yy]); }
      });
    }
    return s.mounds.every((m) => seen.has(m.y * s.size + m.x));
  }
  return true;
}

export function newGame({ seed, tribes, size = tribes.length > 2 ? SIZES.normal : SIZES.tiny, win = 'score', mapType = 'lakes' }) {
  const sz = Number.isInteger(size) ? size : (SIZES[size] || (size === 'medium' ? SIZES.normal : (tribes.length > 2 ? SIZES.normal : SIZES.tiny)));
  const mt = MAP_TYPES[mapType] ? mapType : 'lakes';
  for (let k = 0; k < 50; k++) {
    const s = generate((seed + k) | 0, tribes, sz, win, mt);
    if (validMap(s, mt)) return s;
  }
  throw new Error('Colonia could not draw a map.');
}

// ---------------------------------------------------------------- what a unit can do
/** A trail, bridge, or mound (respecting borders when roadUsable checks enemy ownership). */
const paved = (t) => !!t && (t.road || t.b === 'bridge' || t.m !== undefined);
const tileOwner = (s, t) => (!t || t.own === undefined ? -1 : s.mounds[t.own]?.owner ?? -1);
const roadUsable = (s, p, t) => {
  if (!paved(t)) return false;
  const o = tileOwner(s, t);
  return o < 0 || o === p || atPeace(s, p, o);
};
/** Push an occupying unit off (mx, my) onto the best open passable adjacent tile (used by Behemoth spawn & Ruin recruits). */
function pushUnitOffTile(s, occ, mx, my) {
  const skater = perk(s, occ.owner, 'skater');
  const climb = !skater && has(s, occ.owner, 'climb');
  const isCloak = occ.type === 'cloak';
  const cands = [];
  around(s, mx, my, 1, (nx, ny, ni) => {
    if (nx === mx && ny === my) return;
    if (unitAt(s, nx, ny)) return;
    const nt = s.tiles[ni];
    if (!nt || (nt.t === 'rock' && !climb)) return;
    const wet = nt.t === 'water' && nt.b !== 'bridge';
    if (wet && !skater && !isCloak && !occ.raft && !(nt.b === 'port' && tileOwner(s, nt) === occ.owner)) return;
    const ownScore = tileOwner(s, nt) === occ.owner ? 0 : 1;
    const wetScore = (wet === !!occ.raft) ? 0 : 1;
    cands.push([nx, ny, nt, ownScore * 10 + wetScore]);
  });
  cands.sort((a, b) => a[3] - b[3]);
  if (!cands.length) {
    s.units.splice(s.units.indexOf(occ), 1);
    return null;
  }
  const [nx, ny, nt] = cands[0];
  const ev = { k: 'move', p: occ.owner, id: occ.id, type: occ.type, fx: occ.x, fy: occ.y, x: nx, y: ny, path: [[nx, ny]], pushed: true };
  occ.x = nx; occ.y = ny;
  if (nt.t === 'water' && nt.b !== 'bridge' && !skater) occ.raft = true;
  else delete occ.raft;
  look(s, occ);
  return ev;
}

/**
 * Tiles this unit can walk to this turn. Woods and rocks stop it; bridges cross shallow water like paved land;
 * rocks need Climbing; nobody walks into the unknown. Stepping next to a hostile enemy ends the walk (unless Cloak creep).
 */
export function reachable(s, u) {
  if (u.moved || u.chain || (u.acted && !u.esc)) return [];
  const seen = s.players[u.owner].seen, skater = perk(s, u.owner, 'skater');
  const climb = !skater && has(s, u.owner, 'climb'), woodwise = perk(s, u.owner, 'woodwise'), afloat = !!u.raft;
  const creep = skilled(s, u, 'creep');
  const foes = creep ? [] : s.units.filter((v) => v.owner !== u.owner && !atPeace(s, u.owner, v.owner) && canSeeUnit(s, u.owner, v));
  const start = u.y * s.size + u.x;
  const left = new Map([[start, statsOf(s, u).move * 2]]), prev = new Map(), q = [[u.x, u.y]], dests = []; // counted in half-steps
  while (q.length) {
    const [x, y] = q.shift(), fromIdx = y * s.size + x, m = left.get(fromIdx), from = s.tiles[fromIdx];
    if (m <= 0) continue;
    around(s, x, y, 1, (xx, yy, i) => {
      const t = s.tiles[i];
      if (!t || (seen && !seen[i]) || (t.t === 'rock' && !climb) || visibleUnitAt(s, u.owner, xx, yy)) return;
      const onBridge = t.b === 'bridge';
      const wet = t.t === 'water' && !onBridge;
      if (wet && !skater && !afloat && !creep && !(t.b === 'port' && landlord(s, u.owner, xx, yy))) return;
      const trail = roadUsable(s, u.owner, from) && roadUsable(s, u.owner, t);
      const snare = t.b === 'snare' && s.mounds[t.own]?.owner !== u.owner && !atPeace(s, u.owner, s.mounds[t.own]?.owner);
      const shoreStop = !skater && !creep && wet !== afloat;
      const stop = snare || shoreStop || (!trail && ((t.t === 'forest' && !woodwise) || t.t === 'rock')) || foes.some((v) => dist(v.x, v.y, xx, yy) <= 1);
      const rest = stop ? 0 : Math.max(0, m - (trail ? 1 : 2));
      if (left.has(i) && left.get(i) >= rest) return;
      if (!left.has(i)) dests.push([xx, yy, i]);
      left.set(i, rest); prev.set(i, fromIdx); q.push([xx, yy]);
    });
  }
  return dests.map(([x, y, idx]) => {
    const path = [];
    for (let cur = idx; cur !== undefined && cur !== start; cur = prev.get(cur)) path.push([cur % s.size, Math.floor(cur / s.size)]);
    path.reverse();
    return { x, y, path };
  });
}
/** Enemy units this unit can hit from where it stands. */
export function targets(s, u) {
  const U = statsOf(s, u);
  if (u.acted || !U.atk || (u.moved && !skilled(s, u, 'dash'))) return [];
  return s.units.filter((v) => v.owner !== u.owner && !atPeace(s, u.owner, v.owner) && !s.players[u.owner]?.brokePeace?.[v.owner] && dist(u.x, u.y, v.x, v.y) <= U.range && canSeeUnit(s, u.owner, v));
}
/** Enemy mounds adjacent to this Cloak ready to be infiltrated. */
export function canInfiltrate(s, u, mx, my) {
  if (!u || u.acted || !skilled(s, u, 'infiltrate')) return false;
  if (dist(u.x, u.y, mx, my) > 1) return false;
  const t = s.tiles[my * s.size + mx], m = t && t.m !== undefined ? s.mounds[t.m] : null;
  return !!(m && m.owner >= 0 && m.owner !== u.owner && !atPeace(s, u.owner, m.owner) && !s.players[u.owner]?.brokePeace?.[m.owner]);
}
/** Enemy units adjacent to a Mystic ready to convert. */
export function convertTargets(s, u) {
  if (!u || u.moved || u.acted || u.chain || !skilled(s, u, 'convert')) return [];
  return s.units.filter((v) => v.owner !== u.owner && !atPeace(s, u.owner, v.owner) && !s.players[u.owner]?.brokePeace?.[v.owner] && dist(u.x, u.y, v.x, v.y) <= 1 && canSeeUnit(s, u.owner, v));
}
export function canConvert(s, u, tx, ty) {
  return convertTargets(s, u).some((v) => v.x === tx && v.y === ty);
}
export const canDisband = (s, u) => !!(u && has(s, u.owner, 'wings') && !u.moved && !u.acted && !u.chain);
export const disbandRefund = (s, u) => (u.rebel ? 0 : Math.max(1, Math.floor(unitCost(s, u.owner, u.type) / 2)));
/** One blow, decided before it lands: what the defender loses and what it gives back if it lives and can reach. */
export function strike(s, a, d) {
  const A0 = statsOf(s, a), D = statsOf(s, d), t = s.tiles[d.y * s.size + d.x];
  const baseA = unitOf(s.players[a.owner].tribe, a.type);
  const raftLanding = a.raft && dist(a.x, a.y, d.x, d.y) === 1 && t.t !== 'water' && UNITS[a.type].range === 1;
  const atkVal = raftLanding ? Math.max(A0.atk, baseA.atk) : A0.atk;
  const home = t.own !== undefined && s.mounds[t.own]?.owner === d.owner, inMound = t.m !== undefined && home;
  const far = dist(a.x, a.y, d.x, d.y) > 1, breach = skilled(s, a, 'breach') || (raftLanding && baseA.skills.includes('breach'));
  const edge = (skilled(s, a, 'brace') && D.move >= 3 ? 2 : 1) * (skilled(s, a, 'chase') && D.range > 1 ? 1.5 : 1);
  const woodCov = t.t === 'forest' && (perk(s, d.owner, 'woodwise') || d.woodGuard || has(s, d.owner, 'spit'));
  const waterCov = t.t === 'water' && t.b !== 'bridge' && (d.waterGuard || has(s, d.owner, 'aquatism'));
  const cover = (far && skilled(s, d, 'shell') ? 1.5 : 1) * (inMound && breach ? 1 : inMound && s.mounds[t.m].wall ? 3
    : inMound || t.t === 'rock' || (home && perk(s, d.owner, 'homeguard')) || woodCov || waterCov || (skilled(s, d, 'dig') && !d.moved) ? 1.5 : 1);
  const af = atkVal * a.hp / maxHp(a), df = D.def * d.hp / maxHp(d) * cover;
  const rawDmg = Math.max(1, Math.round(af / (af + df) * atkVal * 4.5 * edge)) + (far && perk(s, a.owner, 'hotshot') ? 1 : 0);
  const cut = (perk(s, d.owner, 'decoys') && !d.decoyed ? 1 : 0) + (far && perk(s, d.owner, 'jamming') ? 1 : 0);
  const dmg = Math.max(0, rawDmg - cut);
  const surprise = skilled(s, a, 'surprise');
  const back = surprise || dmg >= d.hp || dist(a.x, a.y, d.x, d.y) > D.range ? 0 : Math.round(df / (af + df) * D.def * 4.5);
  return { dmg, back };
}
/** true when this building can go on this tile, else why not. (Whose land and which tech are the caller's to check.) */
export function canBuild(s, x, y, what) {
  const B = BUILD[what], t = s.tiles[y * s.size + x];
  if (t?.ruin) return 'Examine the ruin first.';
  if (B?.bridge) {
    if (!t || t.b || t.m !== undefined || t.t !== 'water' || t.deep || t.res) return 'Bridge needs clear shallow water.';
    const isLand = (nx, ny) => { const nt = inside(s, nx, ny) ? s.tiles[ny * s.size + nx] : null; return !!nt && nt.t !== 'water'; };
    const ew = isLand(x - 1, y) && isLand(x + 1, y), ns = isLand(x, y - 1) && isLand(x, y + 1);
    return (ew || ns) ? true : 'Bridge needs dry land on two opposite sides.';
  }
  if (!B || !t || t.b || t.m !== undefined || t.t !== B.on || (t.res || undefined) !== B.res) return `${B?.name || 'That'} needs ${B?.res ? 'quartz' : `empty ${B?.on === 'forest' ? 'woods' : B?.on}`}.`;
  if ((B.near || B.one) && s.tiles.some((o) => o && o.own === t.own && o.b === what)) return 'This mound already has one.';
  if (B.market) {
    return marketSugar(s, x, y) > 0 ? true : 'Put it beside a compost heap, sap works, or kiln.';
  }
  if (B.nearCleared) {
    let n = 0; around(s, x, y, 1, (_x, _y, i) => { if (s.tiles[i]?.cleared) n++; });
    return n ? true : 'Put it beside a cleared tile.';
  }
  if (!B.near) return true;
  let n = 0; around(s, x, y, 1, (_x, _y, i) => { if (countsForBooster(what, s.tiles[i]?.b)) n++; });
  return n ? true : `Put it beside a ${BUILD[B.near].name.toLowerCase()}.`;
}
/** A unit that began the turn on somebody else's mound (and not at peace / post-break) can take it. */
export function canCapture(s, u) {
  const tile = s.tiles[u.y * s.size + u.x];
  const m = tile ? s.mounds[tile.m] : null;
  if (!m || m.owner === u.owner || u.moved || u.acted) return false;
  if (m.owner >= 0 && (atPeace(s, u.owner, m.owner) || s.players[u.owner]?.brokePeace?.[m.owner])) return false;
  return true;
}
/** A unit that began the turn on a ruin can examine it (consuming all actions this turn). */
export function canExamine(s, u) {
  return !!(u && s.tiles[u.y * s.size + u.x]?.ruin && !u.moved && !u.acted);
}
/** How much HP Recover would restore for u right now. */
export const healAmount = (s, u) => Math.min(maxHp(u) - u.hp, landlord(s, u.owner, u.x, u.y) ? 4 : 2);
export const canHeal = (s, u) => !u.moved && !u.acted && !u.chain && u.hp < maxHp(u);

function syncTasks(s) {
  const allTechKeys = Object.keys(TECHS);
  for (let p = 0; p < s.players.length; p++) {
    const P = s.players[p];
    if (!P?.alive) continue;
    P.tasks ||= {};
    if (!P.tasks.pacifist && has(s, p, 'meditation') && (P.peaceTurns || 0) >= 5) P.tasks.pacifist = true;
    if (!P.tasks.genius && has(s, p, 'philosophy') && allTechKeys.every((tk) => P.techs.includes(tk) || !canResearch(s, p, tk))) P.tasks.genius = true;
    if (!P.tasks.network && has(s, p, 'trail') && connectedMounds(s, p).size >= 5) P.tasks.network = true;
    if (!P.tasks.wealth && has(s, p, 'trade') && P.sugar >= 100) P.tasks.wealth = true;
  }
}

// ---------------------------------------------------------------- turns
function startTurn(s) {
  const p = s.up, evs = [];
  delete s.players[p].brokePeace;
  delete s.players[p].attackedThisTurn;
  s.players[p].sugar += income(s, p);
  syncTasks(s);
  for (const m of moundsOf(s, p)) delete m.rioting;
  for (const u of s.units) {
    delete u.decoyed;
    if (u.owner === p) { u.moved = false; u.acted = false; delete u.esc; delete u.chain; }
  }
  if (s.turn > 1 && s.turn % 5 === 0 && perk(s, p, 'brood')) {
    for (const m of moundsOf(s, p)) {
      if (!unitAt(s, m.x, m.y)) {
        const nu = { id: s.nextId++, type: 'grunt', owner: p, x: m.x, y: m.y, hp: UNITS.grunt.hp, moved: false, acted: false };
        s.units.push(nu);
        evs.push({ k: 'train', p, id: nu.id, type: 'grunt', x: m.x, y: m.y, brood: true });
      }
    }
  }
  syncTasks(s);
  return evs;
}
function settle(s) {
  for (const [p, P] of s.players.entries()) if (P.alive && !moundsOf(s, p).length) { P.alive = false; s.units = s.units.filter((u) => u.owner !== p); }
  const alive = s.players.flatMap((P, p) => (P.alive ? [p] : []));
  const caps = s.mounds.filter((m) => m && m.cap >= 0);
  const capHolder = caps.length && caps[0].owner >= 0 && caps.every((m) => m.owner === caps[0].owner) ? caps[0].owner : -1;
  if (alive.length <= 1) s.over = { winner: alive[0] ?? -1, reason: 'conquest' };
  else if (capHolder >= 0) s.over = { winner: capHolder, reason: 'conquest' };
  else if (s.win !== 'might' && s.turn > s.maxTurns) s.over = { winner: alive.reduce((a, b) => (score(s, b) > score(s, a) ? b : a)), reason: 'score' };
  return !!s.over;
}
function endTurn(s) {
  const p = s.up, evs = [];
  const mendHp = perk(s, p, 'triage') ? 5 : 3;
  for (const n of s.units) if (n.owner === p && skilled(s, n, 'mend')) for (const u of s.units) if (u !== n && u.owner === p && dist(u.x, u.y, n.x, n.y) <= 1) u.hp = Math.min(maxHp(u), u.hp + mendHp);
  for (const u of s.units) if (u.owner === p && !u.moved && !u.acted) u.hp = Math.min(maxHp(u), u.hp + (landlord(s, p, u.x, u.y) ? 4 : 2)); // a quiet turn heals
  if (perk(s, p, 'devour')) {
    for (const u of s.units) if (u.owner === p) {
      const t = s.tiles[u.y * s.size + u.x];
      if (t && t.m === undefined && !t.b && (t.t === 'forest' || (t.t === 'rock' && !t.res))) {
        t.t = 'field'; delete t.res; t.cleared = true;
        around(s, u.x, u.y, 1, (_xx, _yy, i) => {
          const lt = s.tiles[i], lm = lt?.b === 'larder' && lt.own !== undefined ? s.mounds[lt.own] : null;
          if (lm && lm.owner >= 0) {
            lm.pop += BUILD.larder.per;
            while (lm.pop >= lm.level + 1) { lm.pop -= lm.level + 1; lm.level++; (lm.picks ||= []).push(lm.level); }
          }
        });
        evs.push({ k: 'clear', p, x: u.x, y: u.y });
      }
    }
  }
  const P = s.players[p];
  P.peaceTurns = P.attackedThisTurn ? 0 : (P.peaceTurns || 0) + 1;
  delete P.attackedThisTurn;
  syncTasks(s);
  if (settle(s)) return evs;
  let q = p; do { q = (q + 1) % s.players.length; if (q === 0) s.turn++; } while (!s.players[q].alive);
  s.up = q;
  if (!settle(s)) evs.push(...startTurn(s));
  return evs;
}
const feedMound = (m, pop) => { m.pop += pop; while (m.pop >= m.level + 1) { m.pop -= m.level + 1; m.level++; (m.picks ||= []).push(m.level); } };
export function syncAllLinks(s) {
  const evs = [];
  for (let q = 0; q < s.players.length; q++) {
    if (!s.players[q].alive) continue;
    const linked = connectedMounds(s, q), cap = s.mounds.find((m) => m && m.cap === q && m.owner === q);
    for (const [mi, m] of s.mounds.entries()) {
      if (!m || m.owner !== q || m.cap === q) continue;
      if (linked.has(mi)) {
        m.connected = true;
        if (!m.linked) { m.linked = true; feedMound(m, 1); if (cap) feedMound(cap, 1); evs.push({ k: 'link', p: q, x: m.x, y: m.y, ...(cap ? { cx: cap.x, cy: cap.y } : {}) }); }
      } else delete m.connected;
    }
  }
  syncTasks(s);
  return evs;
}
/** A player walks away (or is walked off by the clock): their mounds go wild, their bugs go home. */
export function forfeit(s, p) {
  if (s.over || !s.players[p].alive) return;
  for (const m of s.mounds) if (m.owner === p) m.owner = -1;
  s.treaties = (s.treaties || []).filter(([a, b]) => a !== p && b !== p);
  s.offers = (s.offers || []).filter((o) => o.from !== p && o.to !== p);
  settle(s);
  if (!s.over) syncAllLinks(s);
  if (!s.over && s.up === p) endTurn(s);
}

/** Do one thing as player p. Throws RuleError when it is not allowed; otherwise changes the state and returns what happened. */
export function apply(s, p, a) {
  if (s.over) fail('The game is over.');
  if (s.up !== p) fail('Not your go.');
  const P = s.players[p], k = a?.k, x = Number(a?.x), y = Number(a?.y);
  const mine = () => s.units.find((v) => v.id === Number(a.id) && v.owner === p) || fail('That is not your bug.');
  const pay = (n) => { if (P.sugar < n) fail('Not enough sugar.'); P.sugar -= n; };
  const feed = feedMound;
  const beside = (xx, yy, what) => { let n = 0; around(s, xx, yy, 1, (_x, _y, i) => { if (countsForBooster(what, s.tiles[i].b)) n++; }); return n; };
  const besideCleared = (xx, yy) => { let n = 0; around(s, xx, yy, 1, (_x, _y, i) => { if (s.tiles[i]?.cleared) n++; }); return n; };
  const syncLinks = () => syncAllLinks(s);
  if (k === 'end') return [{ k, p }, ...endTurn(s)];
  if (k === 'move') {
    const u = mine(), dest = reachable(s, u).find((t) => t.x === x && t.y === y) || fail('It cannot walk there.');
    let path = dest.path, tx = x, ty = y;
    for (let idx = 0; idx < dest.path.length; idx++) {
      const [px, py] = dest.path[idx];
      const blk = unitAt(s, px, py);
      if (blk) {
        if (blk.type === 'cloak' && blk.cloaked) {
          blk.revealed = true; delete blk.cloaked;
          if (idx === 0) {
            u.moved = true; delete u.esc;
            return [{ k, p, id: u.id, type: u.type, fx: u.x, fy: u.y, x: u.x, y: u.y, path: [], revealedId: blk.id }];
          }
        }
        if (idx === 0) fail('Something unseen blocks the way.');
        path = dest.path.slice(0, idx);
        [tx, ty] = path[path.length - 1];
        break;
      }
    }
    const sx = (tx - ty) - (u.x - u.y); if (sx !== 0) u.dir = sx > 0 ? 1 : -1;
    const ev = { k, p, id: u.id, type: u.type, fx: u.x, fy: u.y, x: tx, y: ty, path };
    const t = s.tiles[ty * s.size + tx], beforeSeen = P.seen.slice(), evs = [ev];
    u.x = tx; u.y = ty; u.moved = true; delete u.esc;
    if (t.t === 'water' && t.b !== 'bridge' && !perk(s, p, 'skater')) u.raft = true; else delete u.raft;
    if (u.type === 'cloak') { u.cloaked = true; delete u.revealed; }
    look(s, u);
    syncDiplomacy(s);
    const opened = [];
    for (let i = 0; i < P.seen.length; i++) if (!beforeSeen[i] && P.seen[i]) opened.push([i % s.size, Math.floor(i / s.size)]);
    if (opened.length) ev.opened = opened;
    evs.push(...syncLinks());
    return evs;
  }
  if (k === 'examine') {
    const u = mine();
    if (!canExamine(s, u)) fail('A bug has to start its turn on the ruin to examine it.');
    const ux = u.x, uy = u.y, t = s.tiles[uy * s.size + ux];
    delete t.ruin;
    u.moved = true; u.acted = true; delete u.esc; delete u.chain;
    const beforeSeen = P.seen.slice(), evs = [];
    if (perk(s, p, 'skater') && t.t === 'water' && t.deep) {
      const mi = s.mounds.length;
      t.t = 'field'; delete t.deep; delete t.res; t.m = mi; t.own = mi; t.c = P.tribe;
      s.mounds.push({ x: ux, y: uy, owner: p, level: 3, pop: 0, cap: -1, wall: true });
      claim(s, mi, 1); reveal(s, p, ux, uy, 2);
      let fishAdded = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        if (fishAdded >= 4) break;
        const nx = ux + dx, ny = uy + dy;
        if (!inside(s, nx, ny)) continue;
        const nt = s.tiles[ny * s.size + nx];
        if (nt.t === 'water') {
          delete nt.deep;
          if (!nt.res && !nt.b) { nt.res = 'fish'; fishAdded++; }
        }
      }
      syncDiplomacy(s);
      evs.push({ k: 'ruin', p, x: ux, y: uy, reward: 'lostcity', note: RUIN_NOTES.lostcity[0] });
      evs.push(...syncLinks());
      return evs;
    }

    const r = rng((s.seed ^ Math.imul(s.turn + 1, 7919) ^ Math.imul(ux + 3, 65537) ^ Math.imul(uy + 5, 131071) ^ Math.imul(p + 1, 997)) | 0);
    const availTechs = Object.keys(TECHS).filter((n) => !P.techs.includes(n) && has(s, p, TECHS[n].needs) && canResearch(s, p, n));
    const ownedCaps = s.mounds.filter((m) => m && m.owner === p && m.cap >= 0);
    let hasFogIn5x5 = false;
    around(s, ux, uy, 2, (_ax, _ay, ai) => { if (!P.seen[ai]) hasFogIn5x5 = true; });
    const pool = ['sugar'];
    if (availTechs.length) pool.push('tech');
    if (ownedCaps.length) pool.push('pop');
    if (hasFogIn5x5 && !(perk(s, p, 'grotto') && t.t === 'water')) pool.push('explorer');
    if (t.t !== 'water') pool.push('recruit');
    else pool.push('warraft');

    let reward = pool[Math.floor(r() * pool.length)];
    const extra = {};
    if (reward === 'tech') {
      const tech = availTechs[Math.floor(r() * availTechs.length)];
      P.techs.push(tech);
      extra.tech = tech;
    } else if (reward === 'pop') {
      const cap = ownedCaps.find((m) => m.cap === p) || [...ownedCaps].sort((a1, b1) => b1.level - a1.level)[0];
      feed(cap, 3);
      extra.mx = cap.x; extra.my = cap.y; extra.pop = 3;
    } else if (reward === 'explorer') {
      let ex = ux, ey = uy;
      const expPath = [[ex, ey]], expR = 1 + (perk(s, p, 'lamps') ? 1 : 0);
      reveal(s, p, ex, ey, expR);
      for (let step = 0; step < 15; step++) {
        const opts = [];
        around(s, ex, ey, 1, (nx, ny, ni) => {
          if (nx === ex && ny === ey) return;
          let fogScore = 0;
          around(s, nx, ny, expR, (_fx, _fy, fi) => { if (!P.seen[fi]) fogScore++; });
          opts.push([nx, ny, ni, fogScore]);
        });
        if (!opts.length) break;
        opts.sort((a1, b1) => b1[3] - a1[3]);
        const topScore = opts[0][3];
        const best = opts.filter((o) => o[3] === topScore);
        const [nx, ny] = best[Math.floor(r() * best.length)];
        ex = nx; ey = ny;
        expPath.push([ex, ey]);
        reveal(s, p, ex, ey, expR);
      }
      extra.explorerPath = expPath;
    } else if (reward === 'recruit' || reward === 'warraft') {
      const pushEv = pushUnitOffTile(s, u, ux, uy);
      if (pushEv) {
        evs.push(pushEv);
        const nu = reward === 'warraft'
          ? { id: s.nextId++, type: 'grunt', owner: p, x: ux, y: uy, hp: UNITS.grunt.hp + 5, vet: true, raft: true, warship: true, moved: true, acted: true }
          : { id: s.nextId++, type: 'borer', owner: p, x: ux, y: uy, hp: UNITS.borer.hp + 5, vet: true, moved: true, acted: true };
        s.units.push(nu);
        extra.id = nu.id; extra.type = nu.type;
      } else {
        reward = 'sugar';
      }
    }
    if (reward === 'sugar') P.sugar += RUIN_SUGAR;
    syncDiplomacy(s);
    const opened = [];
    for (let i = 0; i < P.seen.length; i++) if (!beforeSeen[i] && P.seen[i]) opened.push([i % s.size, Math.floor(i / s.size)]);
    const notePool = RUIN_NOTES[reward] || RUIN_NOTES.sugar;
    const note = notePool[Math.floor(r() * notePool.length)];
    evs.push({ k: 'ruin', p, x: ux, y: uy, reward, note, ...extra, ...(opened.length ? { opened } : {}) });
    evs.push(...syncLinks());
    return evs;
  }
  if (k === 'collect') {
    const u = mine();
    if (u.acted) fail('That bug has already acted.');
    const t = s.tiles[u.y * s.size + u.x];
    if (!t || t.res !== 'amber') fail('No sunken amber here.');
    if (!perk(s, p, 'skater') && !has(s, p, 'raft')) fail('Needs Rafts to haul amber.');
    delete t.res;
    P.sugar += AMBER_SUGAR;
    u.moved = u.acted = true;
    syncTasks(s);
    return [{ k: 'collect', p, id: u.id, x: u.x, y: u.y, sugar: AMBER_SUGAR }];
  }
  if (k === 'attack') {
    const u = mine(), d = targets(s, u).find((v) => v.x === x && v.y === y) || fail('Nothing to hit there.');
    P.attackedThisTurn = true; P.peaceTurns = 0;
    const fx = u.x, fy = u.y, sx = (x - y) - (fx - fy); if (sx !== 0) u.dir = sx > 0 ? 1 : -1;
    if (s.players[d.owner]?.seen && (!perk(s, p, 'grotto') || dist(fx, fy, x, y) <= 2)) s.players[d.owner].seen[fy * s.size + fx] = 1; // attacking out of fog reveals your square
    const { dmg, back } = strike(s, u, d), ev = { k, p, id: u.id, type: u.type, fx, fy, x, y, foe: d.owner, foeId: d.id, foeType: d.type, dmg, back };
    if (perk(s, d.owner, 'decoys') && !d.decoyed) d.decoyed = true;
    d.hp -= dmg; u.moved = u.acted = true;
    if (d.hp <= 0) {
      s.units.splice(s.units.indexOf(d), 1); ev.killed = true;
      const destTile = s.tiles[y * s.size + x];
      const climber = has(s, p, 'climb') && !perk(s, p, 'skater');
      const destPassable = destTile.t !== 'water' && (destTile.t !== 'rock' || climber);
      const destWater = destTile.t === 'water' && destTile.b !== 'bridge';
      const canStep = perk(s, p, 'skater')
        ? destTile.t !== 'rock'
        : u.raft
          ? (destWater || (UNITS[u.type].range === 1 && destPassable))
          : !destWater && (destTile.t !== 'rock' || climber);
      const meleeFromRaft = !!u.raft && UNITS[u.type].range === 1 && dist(fx, fy, x, y) === 1;
      if ((statsOf(s, u).range === 1 || meleeFromRaft) && canStep) {
        u.x = x; u.y = y;
        if (u.raft && !destWater && !perk(s, p, 'skater')) { delete u.raft; ev.landed = true; }
        look(s, u);
        syncDiplomacy(s);
        ev.took = true;
      }
      u.kills = (u.kills || 0) + 1;
    } else {
      if (sx !== 0) d.dir = sx > 0 ? -1 : 1;
      if (back) { u.hp -= back; if (u.hp <= 0) { s.units.splice(s.units.indexOf(u), 1); ev.died = true; } }
    }
    if (!ev.died && skilled(s, u, 'splash')) {
      const sd = Math.max(1, Math.floor(dmg * 0.4)), splash = [];
      for (const v of s.units.filter((v) => v.owner !== p && !atPeace(s, p, v.owner) && v !== d && dist(v.x, v.y, x, y) <= 1)) {
        if (s.players[v.owner]?.seen && (!perk(s, p, 'grotto') || dist(fx, fy, v.x, v.y) <= 2)) s.players[v.owner].seen[fy * s.size + fx] = 1;
        v.hp -= sd;
        const dead = v.hp <= 0;
        if (dead) { s.units.splice(s.units.indexOf(v), 1); u.kills = (u.kills || 0) + 1; }
        splash.push({ id: v.id, type: v.type, owner: v.owner, x: v.x, y: v.y, dmg: sd, killed: dead });
      }
      if (splash.length) ev.splash = splash;
    }
    if (perk(s, p, 'parasite')) {
      if (dmg > 0) { P.sugar += 1; ev.parasiteSugar = 1; }
      const kills = (ev.killed ? 1 : 0) + (ev.splash?.filter((v) => v.killed).length || 0);
      if (kills > 0) {
        const nearest = moundsOf(s, p).sort((m1, m2) => dist(m1.x, m1.y, x, y) - dist(m2.x, m2.y, x, y))[0];
        if (nearest) {
          const prevLvl = nearest.level;
          feed(nearest, kills);
          ev.fedMound = { mx: nearest.x, my: nearest.y, pop: kills, level: nearest.level, grew: nearest.level > prevLvl };
        }
      }
    }
    if (!ev.died && !u.vet && (u.kills || 0) >= VET_KILLS && u.type !== 'giant') { u.vet = true; u.hp = maxHp(u); ev.vet = true; }
    if (!ev.died && ev.killed && skilled(s, u, 'persist')) {
      u.acted = false;
      if (targets(s, u).length) { u.moved = true; u.chain = true; ev.chain = true; }
      else { u.acted = true; delete u.chain; }
    } else delete u.chain;
    if (!ev.died && !u.chain && skilled(s, u, 'escape')) { u.moved = false; u.esc = true; }
    return [ev, ...syncLinks()];
  }
  if (k === 'infiltrate') {
    const u = mine();
    if (!canInfiltrate(s, u, x, y)) fail('Move a Cloak beside a hostile enemy mound to infiltrate.');
    P.attackedThisTurn = true; P.peaceTurns = 0;
    const m = s.mounds[s.tiles[y * s.size + x].m], target = m.owner;
    s.units.splice(s.units.indexOf(u), 1);
    const loot = Math.max(1, m.level);
    P.sugar += loot;
    m.rioting = true;
    const wantRebels = Math.min(5, Math.max(2, m.level)), rebels = [];
    const skater = perk(s, p, 'skater');
    const cands = [];
    around(s, m.x, m.y, 1, (nx, ny, ni) => {
      if (nx === m.x && ny === m.y) return;
      if (unitAt(s, nx, ny)) return;
      const nt = s.tiles[ni];
      if (!nt || nt.t === 'rock') return;
      const wet = nt.t === 'water' && nt.b !== 'bridge';
      if (wet && !skater) return;
      cands.push([nx, ny]);
    });
    for (let i = 0; i < Math.min(wantRebels, cands.length); i++) {
      const [rx, ry] = cands[i];
      const ru = { id: s.nextId++, type: 'grunt', owner: p, x: rx, y: ry, hp: UNITS.grunt.hp, moved: true, acted: true, rebel: true };
      s.units.push(ru);
      look(s, ru);
      rebels.push(ru.id);
    }
    syncDiplomacy(s);
    syncTasks(s);
    return [{ k: 'infiltrate', p, foe: target, id: u.id, fx: u.x, fy: u.y, x: m.x, y: m.y, loot, rebels }];
  }
  if (k === 'convert') {
    const u = mine();
    if (!canConvert(s, u, x, y)) fail('Step beside a hostile foe with a Mystic to convert it.');
    const d = s.units.find((v) => v.x === x && v.y === y && v.owner !== p);
    const oldOwner = d.owner;
    P.attackedThisTurn = true; P.peaceTurns = 0;
    d.owner = p; d.moved = true; d.acted = true; delete d.esc; delete d.chain; delete d.cloaked; delete d.revealed;
    u.moved = true; u.acted = true; delete u.esc; delete u.chain;
    look(s, d);
    syncDiplomacy(s);
    return [{ k: 'convert', p, foe: oldOwner, id: u.id, targetId: d.id, targetType: d.type, fx: u.x, fy: u.y, x: d.x, y: d.y }, ...syncLinks()];
  }
  if (k === 'disband') {
    const u = mine();
    if (!canDisband(s, u)) fail('Free Spirit is required before this bug acts to disband.');
    const refund = disbandRefund(s, u);
    s.units.splice(s.units.indexOf(u), 1);
    P.sugar += refund;
    syncTasks(s);
    return [{ k: 'disband', p, id: u.id, type: u.type, x: u.x, y: u.y, sugar: refund }];
  }
  if (k === 'heal') {
    const u = mine();
    if (!canHeal(s, u)) fail('That bug has already moved or is at full health.');
    const hp = healAmount(s, u);
    u.hp += hp; u.moved = u.acted = true;
    return [{ k, p, id: u.id, x: u.x, y: u.y, hp }];
  }
  if (k === 'capture') {
    const u = mine();
    if (!canCapture(s, u)) fail('A bug has to start its turn on the mound to take it.');
    const m = s.mounds[s.tiles[u.y * s.size + u.x].m], from = m.owner;
    m.owner = p; delete m.picks; delete m.linked; delete m.connected; delete m.rioting;
    if (m.embassies) { m.embassies = m.embassies.filter((e) => e !== p); if (!m.embassies.length) delete m.embassies; }
    u.moved = u.acted = true; reveal(s, p, m.x, m.y, 2);
    syncDiplomacy(s);
    const evs = [{ k, p, x: m.x, y: m.y, from }];
    if (!settle(s)) evs.push(...syncLinks());
    return evs;
  }
  if (k === 'train') {
    const m = s.mounds[Number(a.mound)], U = UNITS[a.type];
    if (!m || m.owner !== p) fail('That is not your mound.');
    if (!U || U.tech === 'never' || !has(s, p, U.tech)) fail('You cannot train that yet.');
    if (unitAt(s, m.x, m.y)) fail('The mound is busy. Move the bug standing on it.');
    if (armyCount(s, p) >= unitCap(s, p)) fail('Your mounds cannot feed another bug.');
    pay(unitCost(s, p, a.type));
    s.units.push({ id: s.nextId++, type: a.type, owner: p, x: m.x, y: m.y, hp: U.hp, moved: true, acted: true });
    return [{ k, p, id: s.nextId - 1, type: a.type, x: m.x, y: m.y }];
  }
  if (k === 'gather') {
    if (!inside(s, x, y)) fail('Nothing there.');
    const t = s.tiles[y * s.size + x];
    if (t?.ruin) fail('Examine the ruin first.');
    if (t?.res === 'amber') {
      const m = landlord(s, p, x, y) || fail('That is not your land.');
      if (!perk(s, p, 'skater') && !has(s, p, 'raft')) fail('Needs Rafts to collect amber.');
      delete t.res; P.sugar += AMBER_SUGAR;
      syncTasks(s);
      return [{ k: 'collect', p, x, y, mx: m.x, my: m.y, sugar: AMBER_SUGAR }];
    }
    if (!canGather(s, p)) fail('The Louse Delegation does not gather food.');
    const m = landlord(s, p, x, y) || fail('That is not your land.'), G = GATHER[t.res];
    if (!G || t.b) fail('Nothing to gather there.');
    if (!has(s, p, G.tech)) fail(`That needs ${TECHS[G.tech].name}.`);
    pay(G.cost); delete t.res;
    const pop = gatherPop(s, p, G === GATHER.crumb ? 'crumb' : G === GATHER.aphid ? 'aphid' : 'fish');
    const prevLevel = m.level;
    feed(m, pop);
    return [{ k, p, x, y, mx: m.x, my: m.y, pop, level: m.level, ...(m.level > prevLevel ? { grew: true } : {}) }];
  }
  if (k === 'build') {
    if (!inside(s, x, y)) fail('Nothing there.');
    const t = s.tiles[y * s.size + x], B = BUILD[a.what] || fail('Nothing like that to build.');
    if (!canUse(s, p, a.what)) fail(perk(s, p, 'omniscient') ? 'This colony does not build.' : perk(s, p, 'parasite') ? 'The Louse Delegation does not build food.' : B.tribe ? 'Only another colony builds that.' : `That needs ${TECHS[B.tech].name}.`);
    const m = B.bridge
      ? (t.own === undefined ? null : (s.mounds[t.own]?.owner === p ? s.mounds[t.own] : fail('That is not your land.')))
      : (landlord(s, p, x, y) || fail('That is not your land.'));
    if (!P.seen[y * s.size + x]) fail('Explore that tile first.');
    if (canBuild(s, x, y, a.what) !== true) fail(canBuild(s, x, y, a.what));
    pay(buildCost(s, p, a.what)); t.b = a.what; delete t.res;
    if (B.temple) t.builtTurn = s.turn;
    if (B.monument) (P.builtMonuments ||= {})[a.what] = true;
    if (B.bridge) {
      t.road = true;
      const isL = (nx, ny) => inside(s, nx, ny) && s.tiles[ny * s.size + nx]?.t !== 'water';
      t.bridgeDir = (isL(x - 1, y) && isL(x + 1, y)) ? 'ew' : 'ns';
      return [{ k, p, what: a.what, x, y }, ...syncLinks()];
    }
    let pop = B.near ? boosterPer(s, p, a.what) * beside(x, y, a.what) : B.nearCleared ? B.per * besideCleared(x, y) : buildPop(s, p, a.what);
    const prevLevel = m.level;
    feed(m, pop);
    if (!B.near && !B.nearCleared) around(s, x, y, 1, (xx, yy, i) => {
      const bKey = s.tiles[i].b, nb = BUILD[bKey], lm = nb?.near && countsForBooster(bKey, a.what) ? landlord(s, p, xx, yy) : null;
      if (lm) { const add = boosterPer(s, lm.owner, bKey); feed(lm, add); pop += add; }
    });
    let opened;
    if (B.reveal) {
      const beforeSeen = P.seen.slice();
      reveal(s, p, x, y, B.reveal);
      syncDiplomacy(s);
      opened = [];
      for (let i = 0; i < P.seen.length; i++) if (!beforeSeen[i] && P.seen[i]) opened.push([i % s.size, Math.floor(i / s.size)]);
    }
    syncTasks(s);
    return [{ k, p, what: a.what, x, y, mx: m.x, my: m.y, pop, level: m.level, ...(m.level > prevLevel ? { grew: true } : {}), ...(opened?.length ? { opened } : {}) }, ...((a.what === 'port' || a.what === 'buoy' || opened?.length) ? syncLinks() : [])];
  }
  if (k === 'clear_forest') {
    if (!inside(s, x, y)) fail('Nothing there.');
    if (!has(s, p, 'forestry')) fail('Research Forestry first.');
    if (perk(s, p, 'omniscient')) fail('This colony does not alter woods.');
    const t = s.tiles[y * s.size + x];
    if (!P.seen[y * s.size + x]) fail('Explore that tile first.');
    landlord(s, p, x, y) || fail('That is not your land.');
    if (!t || t.t !== 'forest' || t.b || t.m !== undefined || t.ruin) fail('Needs empty or aphid woods on your land.');
    t.t = 'field'; delete t.res; t.cleared = true; P.sugar += 1;
    around(s, x, y, 1, (_xx, _yy, i) => {
      const lt = s.tiles[i], lm = lt?.b === 'larder' && lt.own !== undefined ? s.mounds[lt.own] : null;
      if (lm && lm.owner === p) feed(lm, BUILD.larder.per);
    });
    syncTasks(s);
    return [{ k, p, x, y, sugar: 1 }];
  }
  if (k === 'burn_forest') {
    if (!inside(s, x, y)) fail('Nothing there.');
    if (!has(s, p, 'compost')) fail('Research Construction first.');
    if (!canGather(s, p) || perk(s, p, 'omniscient')) fail('This colony cannot burn woods for food.');
    const t = s.tiles[y * s.size + x], m = landlord(s, p, x, y) || fail('That is not your land.');
    if (!P.seen[y * s.size + x]) fail('Explore that tile first.');
    if (!t || t.t !== 'forest' || t.b || t.m !== undefined || t.ruin) fail('Needs woods on your land.');
    pay(3);
    t.t = 'field'; delete t.res; t.cleared = true;
    const prevLevel = m.level;
    feed(m, 1);
    around(s, x, y, 1, (_xx, _yy, i) => {
      const lt = s.tiles[i], lm = lt?.b === 'larder' && lt.own !== undefined ? s.mounds[lt.own] : null;
      if (lm && lm.owner === p) feed(lm, BUILD.larder.per);
    });
    syncTasks(s);
    return [{ k, p, x, y, mx: m.x, my: m.y, pop: 1, level: m.level, ...(m.level > prevLevel ? { grew: true } : {}) }];
  }
  if (k === 'grow_forest') {
    if (!inside(s, x, y)) fail('Nothing there.');
    if (!has(s, p, 'spiritualism')) fail('Research Spiritualism first.');
    if (perk(s, p, 'omniscient')) fail('This colony does not grow woods.');
    const t = s.tiles[y * s.size + x];
    if (!P.seen[y * s.size + x]) fail('Explore that tile first.');
    landlord(s, p, x, y) || fail('That is not your land.');
    if (!t || t.t !== 'field' || t.b || t.res || t.m !== undefined || t.ruin) fail('Needs bare empty field on your land.');
    pay(5);
    t.t = 'forest'; delete t.cleared;
    return [{ k, p, x, y }];
  }
  if (k === 'destroy') {
    if (!inside(s, x, y)) fail('Nothing there.');
    if (!has(s, p, 'frenzy')) fail('Research Chivalry first.');
    if (perk(s, p, 'omniscient')) fail('This colony does not destroy buildings.');
    const t = s.tiles[y * s.size + x], m = landlord(s, p, x, y) || fail('That is not your land.');
    if (!t || !t.b || t.ruin) fail('Nothing to tear down there.');
    const what = t.b, B = BUILD[what];
    let lostPop = B?.near ? boosterPer(s, p, what) * beside(x, y, what) : B?.nearCleared ? B.per * besideCleared(x, y) : buildPop(s, p, what);
    m.pop -= lostPop;
    if (B && !B.near && !B.nearCleared) {
      around(s, x, y, 1, (xx, yy, i) => {
        const bKey = s.tiles[i]?.b, nb = BUILD[bKey], lm = nb?.near && countsForBooster(bKey, what) ? landlord(s, p, xx, yy) : null;
        if (lm) { const sub = boosterPer(s, lm.owner, bKey); lm.pop -= sub; lostPop += sub; }
      });
    }
    delete t.b; delete t.builtTurn; delete t.bridgeDir;
    if (what === 'bridge') delete t.road;
    return [{ k, p, what, x, y, mx: m.x, my: m.y, lostPop }, ...syncLinks()];
  }
  if (k === 'road') {
    if (!inside(s, x, y)) fail('Nothing there.');
    const t = s.tiles[y * s.size + x], own = t.own === undefined ? null : s.mounds[t.own].owner;
    if (!has(s, p, ROAD.tech)) fail(`That needs ${TECHS[ROAD.tech].name}.`);
    if (t.ruin) fail('Examine the ruin first.');
    if (!P.seen[y * s.size + x] || t.t === 'water' || t.t === 'rock' || t.road || t.m !== undefined) fail('No trail can go there.');
    if (own !== null && own !== p && own !== -1) fail('That is somebody else\'s land.');
    pay(ROAD.cost); t.road = true;
    return [{ k, p, x, y }, ...syncLinks()];
  }
  if (k === 'pick') {
    const m = s.mounds[Number(a.mound)];
    if (!m || m.owner !== p || !m.picks?.length) fail('Nothing to choose there.');
    const c = a.choice, mi = s.mounds.indexOf(m);
    if (!picksFor(m.picks[0]).includes(c)) fail('That is not on offer.');
    const preEvs = [];
    if (c === 'giant') {
      const occ = unitAt(s, m.x, m.y);
      if (occ) {
        const pushEv = pushUnitOffTile(s, occ, m.x, m.y);
        if (pushEv) preEvs.push(pushEv);
      }
    }
    m.picks.shift();
    if (c === 'shop') m.shop = 1;
    if (c === 'scout') reveal(s, p, m.x, m.y, 5);
    if (c === 'wall') m.wall = true;
    if (c === 'hoard') P.sugar += 5;
    if (c === 'borders') { claim(s, mi, 2); reveal(s, p, m.x, m.y, 3); }
    if (c === 'park') m.parks = (m.parks || 0) + 1;
    if (c === 'giant') s.units.push({ id: s.nextId++, type: 'giant', owner: p, x: m.x, y: m.y, hp: UNITS.giant.hp, moved: true, acted: true });
    if (c === 'grow') feed(m, 3);
    syncDiplomacy(s);
    syncTasks(s);
    return [...preEvs, { k, p, choice: c, x: m.x, y: m.y, ...(c === 'giant' ? { id: s.nextId - 1, type: 'giant' } : {}) }, ...(c === 'borders' || c === 'scout' ? syncLinks() : [])];
  }
  if (k === 'research') {
    const T = TECHS[a.tech];
    if (!T || P.techs.includes(a.tech)) fail('Nothing new to learn there.');
    if (!canResearch(s, p, a.tech)) fail('Your colony cannot learn that.');
    if (!has(s, p, T.needs)) fail(`That needs ${TECHS[T.needs].name} first.`);
    pay(techCost(s, p, a.tech)); P.techs.push(a.tech);
    const beforeSeen = P.seen.slice();
    syncDiplomacy(s);
    syncTasks(s);
    const opened = [];
    for (let i = 0; i < P.seen.length; i++) if (!beforeSeen[i] && P.seen[i]) opened.push([i % s.size, Math.floor(i / s.size)]);
    return [{ k, p, tech: a.tech, ...(opened.length ? { opened } : {}) }, ...(opened.length ? syncLinks() : [])];
  }
  if (k === 'embassy') {
    if (!has(s, p, 'diplomacy')) fail('Research Diplomacy first.');
    const target = Number(a.target);
    if (!Number.isInteger(target) || target === p || !s.players[target]?.alive) fail('Pick another living colony.');
    if (!hasMet(s, p, target)) fail('Discover that colony first.');
    const cap = s.mounds.find((m) => m && m.owner === target && m.cap >= 0) || fail('That colony has no capital.');
    if (cap.embassies?.includes(p)) fail('You already have an embassy there.');
    pay(EMBASSY_COST);
    (cap.embassies ||= []).push(p);
    reveal(s, p, cap.x, cap.y, 1);
    return [{ k: 'embassy', p, foe: target, x: cap.x, y: cap.y }];
  }
  if (k === 'peace_offer') {
    if (!has(s, p, 'strategy')) fail('Research Strategy first.');
    const to = Number(a.to);
    if (!Number.isInteger(to) || to === p || !s.players[to]?.alive) fail('Pick another living colony.');
    if (!hasMet(s, p, to)) fail('Discover that colony first.');
    if (atPeace(s, p, to)) fail('Already at peace with them.');
    if (P.brokePeace?.[to]) fail('Cannot offer peace on the same turn you broke it.');
    s.offers ||= [];
    if (s.offers.some((o) => o.from === p && o.to === to)) fail('Peace treaty offer already pending.');
    const mutualIdx = s.offers.findIndex((o) => o.from === to && o.to === p);
    if (mutualIdx >= 0) {
      s.offers.splice(mutualIdx, 1);
      (s.treaties ||= []).push(p < to ? [p, to] : [to, p]);
      return [{ k: 'peace_respond', p, from: to, accept: true }, ...syncLinks()];
    }
    s.offers.push({ from: p, to, turn: s.turn });
    return [{ k: 'peace_offer', p, foe: to }];
  }
  if (k === 'peace_respond') {
    const from = Number(a.from), accept = !!a.accept;
    s.offers ||= [];
    const idx = s.offers.findIndex((o) => o.from === from && o.to === p);
    if (idx < 0) fail('No peace offer from that colony.');
    s.offers.splice(idx, 1);
    if (accept && !atPeace(s, p, from)) {
      (s.treaties ||= []).push(p < from ? [p, from] : [from, p]);
      return [{ k: 'peace_respond', p, from, accept: true }, ...syncLinks()];
    }
    return [{ k: 'peace_respond', p, from, accept: false }];
  }
  if (k === 'peace_break') {
    const w = Number(a.with);
    if (!atPeace(s, p, w)) fail('You are not at peace with them.');
    s.treaties = (s.treaties || []).filter(([a1, b1]) => !((a1 === p && b1 === w) || (a1 === w && b1 === p)));
    (P.brokePeace ||= {})[w] = true;
    const disbanded = [];
    for (let i = s.units.length - 1; i >= 0; i--) {
      const u = s.units[i];
      if (u.owner !== p) continue;
      const ut = s.tiles[u.y * s.size + u.x];
      if (tileOwner(s, ut) === w) { disbanded.push(u.id); s.units.splice(i, 1); }
      else { u.moved = true; u.acted = true; delete u.esc; delete u.chain; }
    }
    return [{ k: 'peace_break', p, foe: w, disbanded }, ...syncLinks()];
  }
  return fail('Unknown move.');
}

function tileVisTo(s, p, x, y, actor = -1) {
  if (x === undefined || y === undefined) return false;
  const seen = s.players[p]?.seen;
  if (seen && !seen[y * s.size + x]) return false;
  if (actor >= 0 && actor !== p && perk(s, actor, 'grotto')) {
    const nearUnit = s.units.some((v) => v.owner === p && dist(v.x, v.y, x, y) <= 2);
    const nearMound = s.mounds.some((m) => m && m.owner === p && dist(m.x, m.y, x, y) <= 2);
    if (!nearUnit && !nearMound) return false;
  }
  return true;
}

/** What player p may know: the tiles they have explored and whatever stands on them. Everything once the game is over. */
export function viewFor(s, p) {
  const seen = s.over ? null : s.players[p].seen, see = (x, y) => !seen || !!seen[y * s.size + x];
  const fullDip = !!s.over || has(s, p, 'diplomacy');
  return {
    size: s.size, mapType: s.mapType || 'lakes', nameSeed: s.nameSeed || 1, win: s.win || 'score', turn: s.turn, maxTurns: s.maxTurns, up: s.up, over: s.over,
    treaties: fullDip ? (s.treaties || []) : (s.treaties || []).filter(([a, b]) => a === p || b === p),
    offers: (s.offers || []).filter((o) => o.from === p || o.to === p),
    tiles: s.tiles.map((t, i) => {
      if (seen && !seen[i]) return null;
      const out = t.own !== undefined ? { ...t, owner: s.mounds[t.own]?.owner ?? -1 } : (t.ruin && t.res ? { ...t } : t);
      if (out.ruin && out.res) { const c = { ...out }; delete c.res; return c; }
      return out;
    }),
    mounds: s.mounds.map((m) => (see(m.x, m.y) ? m : null)),
    units: s.units.filter((u) => canSeeUnit(s, p, u)).map((u) => {
      const techs = s.players[u.owner]?.techs || [];
      const warship = !!(u.raft && u.type !== 'cloak' && (u.warship || techs.includes('warship')));
      const rammer = !!(u.raft && u.type !== 'cloak' && (u.rammer || techs.includes('ramming')));
      const woodGuard = techs.includes('spit');
      const waterGuard = techs.includes('aquatism');
      return (warship || rammer || woodGuard || waterGuard)
        ? { ...u, ...(warship ? { warship: true } : {}), ...(rammer ? { rammer: true } : {}), ...(woodGuard ? { woodGuard: true } : {}), ...(waterGuard ? { waterGuard: true } : {}) }
        : u;
    }),
    players: s.players.map((P, i) => ({
      tribe: P.tribe, alive: P.alive, score: score(s, i), met: hasMet(s, p, i),
      ...(i === p ? { sugar: P.sugar, techs: P.techs, income: income(s, i), unitCap: unitCap(s, i), army: armyCount(s, i), metList: P.met || [], brokePeace: P.brokePeace || null, tasks: P.tasks || {}, builtMonuments: P.builtMonuments || {}, peaceTurns: P.peaceTurns || 0 } : { techs: [] }),
    })),
  };
}
/** Did this event happen somewhere player p has explored? (Their own always count.) */
export function sawEvent(s, p, e) {
  if (e.p === p || e.foe === p || e.from === p || e.k === 'end' || e.k === 'left') return true;
  if (e.k === 'peace_offer' || e.k === 'peace_respond' || e.k === 'peace_break') {
    return has(s, p, 'diplomacy');
  }
  if (e.k === 'embassy') return has(s, p, 'diplomacy') || tileVisTo(s, p, e.x, e.y);
  if (e.k === 'infiltrate') return tileVisTo(s, p, e.x, e.y);
  if (e.k === 'move') {
    const pts = [[e.fx, e.fy], ...(e.path || [[e.x, e.y]])];
    return pts.some(([px, py]) => tileVisTo(s, p, px, py, e.p));
  }
  if (e.x === undefined) return false;
  if (e.k === 'attack') {
    return tileVisTo(s, p, e.fx, e.fy, e.p) || tileVisTo(s, p, e.x, e.y, e.foe ?? -1) || !!(e.splash?.some((v) => tileVisTo(s, p, v.x, v.y, v.owner ?? -1)));
  }
  if (e.k === 'convert') {
    return tileVisTo(s, p, e.fx, e.fy, e.p) || tileVisTo(s, p, e.x, e.y, e.p);
  }
  if (e.k === 'link') return tileVisTo(s, p, e.x, e.y) || tileVisTo(s, p, e.cx, e.cy);
  const unitEv = e.k === 'train' || e.k === 'heal' || e.k === 'disband' || e.choice === 'giant';
  return tileVisTo(s, p, e.x, e.y, unitEv ? e.p : -1) || tileVisTo(s, p, e.fx, e.fy, unitEv ? e.p : -1);
}
/** Strip unexplored fog coords and hidden identities from events so neither did nor news leaks fogged info. */
export function scrubEvent(s, p, e) {
  if (!e || s.over || !s.players[p]?.seen) return e;
  const vis = (x, y) => tileVisTo(s, p, x, y);
  const visU = (x, y, actor) => tileVisTo(s, p, x, y, actor);
  if (e.p === p) {
    if (e.k === 'attack' && e.splash) {
      const sp = e.splash.filter((v) => visU(v.x, v.y, v.owner ?? -1));
      const copy = { ...e };
      if (sp.length) copy.splash = sp; else delete copy.splash;
      return copy;
    }
    return e;
  }
  const copy = { ...e }; delete copy.opened; delete copy.explorerPath;
  if (copy.k === 'infiltrate') { delete copy.fx; delete copy.fy; delete copy.id; if (!vis(copy.x, copy.y)) return null; return copy; }
  if (copy.k === 'link') {
    const seeM = vis(copy.x, copy.y), seeC = vis(copy.cx, copy.cy);
    if (!seeM && !seeC) return null;
    if (!seeM) { copy.x = copy.cx; copy.y = copy.cy; delete copy.cx; delete copy.cy; }
    else if (!seeC) { delete copy.cx; delete copy.cy; }
    return copy;
  }
  if (copy.cx !== undefined && !vis(copy.cx, copy.cy)) { delete copy.cx; delete copy.cy; }
  if (copy.mx !== undefined && !vis(copy.mx, copy.my)) { delete copy.mx; delete copy.my; }
  if (copy.fedMound && !vis(copy.fedMound.mx, copy.fedMound.my)) delete copy.fedMound;
  if (copy.k === 'attack') {
    const seeFrom = visU(copy.fx, copy.fy, e.p), seeTo = visU(copy.x, copy.y, e.foe ?? -1);
    const sp = (copy.splash || []).filter((v) => visU(v.x, v.y, v.owner ?? -1));
    if (!seeFrom && !seeTo && !sp.length) return null;
    if (!seeFrom) { delete copy.fx; delete copy.fy; delete copy.id; delete copy.type; copy.p = -1; copy.fromFog = true; }
    if (!seeTo) { delete copy.x; delete copy.y; delete copy.foeId; delete copy.foeType; copy.foe = -1; copy.toFog = true; }
    if (sp.length) copy.splash = sp; else delete copy.splash;
    return copy;
  }
  if (copy.k === 'move') {
    const pts = [[copy.fx, copy.fy], ...(copy.path || [[copy.x, copy.y]])];
    const visPts = pts.filter(([px, py]) => visU(px, py, e.p));
    if (!visPts.length) return null;
    if (!visU(pts[0][0], pts[0][1], e.p)) copy.fromFog = true;
    if (!visU(pts[pts.length - 1][0], pts[pts.length - 1][1], e.p)) copy.toFog = true;
    copy.fx = visPts[0][0]; copy.fy = visPts[0][1];
    copy.x = visPts[visPts.length - 1][0]; copy.y = visPts[visPts.length - 1][1];
    copy.path = visPts.slice(1).length ? visPts.slice(1) : [[copy.x, copy.y]];
    return copy;
  }
  if (copy.k === 'convert') {
    const seeFrom = visU(copy.fx, copy.fy, e.p), seeTo = visU(copy.x, copy.y, e.p);
    if (!seeFrom && !seeTo) return null;
    if (!seeFrom) { delete copy.fx; delete copy.fy; delete copy.id; }
    if (!seeTo) { delete copy.x; delete copy.y; delete copy.targetId; delete copy.targetType; }
    return copy;
  }
  if ((copy.k === 'gather' || copy.k === 'build' || copy.k === 'burn_forest' || copy.k === 'destroy') && !vis(copy.mx, copy.my)) { copy.mx = copy.x; copy.my = copy.y; }
  if (copy.splash) copy.splash = copy.splash.filter((v) => visU(v.x, v.y, v.owner ?? -1));
  return copy;
}
