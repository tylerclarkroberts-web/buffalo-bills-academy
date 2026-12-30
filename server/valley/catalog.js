import { lifetimeRate } from '../engine/creatures.js';
import { rarityOf } from '../engine/bug-types.js';

// A Relic's field rank determines its collection tier. Keep rarityOf for
// combat balance, ordinary eggs and the Academy's one-of-a-kind wild bugs.
export function collectionRarity(id) {
  return Object.hasOwn(species, id) ? species[id].rank + 1 : rarityOf(id);
}

// Distance between boot contacts for the animation and its footsteps.
export const stepLength = ({ depth, running, sneaking }) =>
  sneaking ? 0.83 : running ? 2.21 - 0.69 * Math.min(1, (depth || 0) / 0.85) : depth > 0.05 ? 1.06 : 1.36;
export const species = {};
function add(id, name, area, rank, tell, pattern, condition = '') {
  species[id] = { id, name, area, rank, tell, pattern, condition, need: rank + 1 };
}
add('hallucinochrysa', 'Diogenes lacewing', 0, 0, 'Dodge its rush, then strike while it turns.', 'rush');
add('darwinylus', 'Pollen beetle', 0, 0, 'Yellow dust gives it away. Stay out of the cloud.', 'cloud');
add('arthropleura', 'Arthropleura', 0, 0, 'Plates lock before a charge. Hit the exposed flank afterward.', 'rush');
add('pulmonoscorpius', 'Pulmonoscorpius', 0, 1, 'A raised tail marks the next venom pool.', 'venom', 'Daylight');
add('pseudopulex', 'Jurassic flea', 1, 0, 'Look for flattened nests. Recall before it latches on.', 'drain');
add('chimerarachne', 'Tailed spider', 1, 0, 'Keep moving when the silk starts vibrating.', 'venom');
add('titanomyrma', 'Titanomyrma', 1, 0, 'Her colony circles the queen. Move clear of the swarm.', 'cloud');
add('ceratomyrmex', 'Hell ant', 1, 1, 'Sidestep the horn. Attack while the jaws are locked.', 'rush', 'After dark');
add('kalligramma', 'Kalligramma', 1, 1, 'Avoid the eyespots or lose your target.', 'flash', 'Rain or mist');
add('isotelus', 'Giant trilobite', 2, 0, 'Mud churns just before it breaks the surface.', 'rush');
add('hallucigenia', 'Hallucigenia', 2, 0, 'Withdraw before the spines unfold.', 'cloud');
add('callichimaera', 'Callichimaera', 2, 0, 'Follow the wake. It cuts sideways before striking.', 'rush');
add('opabinia', 'Opabinia', 2, 1, 'A long reach. Dodge or it pulls you in.', 'pull', 'Low tide');
add('jaekelopterus', 'Jaekelopterus', 3, 2, 'Ripples mark the ambush. Call your partner back for the snap.', 'rush', 'Estuary');
add(
  'anomalocaris',
  'Anomalocaris',
  3,
  2,
  'Back away from the first wave. The second cuts across it.',
  'pull',
  'Red Gorge'
);
add('secondhand', 'Second Hand', 3, 3, 'Ignore the afterimages. It darts back to the ring.', 'rewind', 'Crystal flare');
add('uniontick', 'The Union Tick', 3, 3, 'Dodge the bite. The lunch whistle guarantees a break.', 'drain', 'Eclipse');
// The outer valleys have their own residents and weather windows.
add('euphoberia', 'Spiny millipede', 4, 0, 'Step across the trail before the spines rise.', 'venom');
add('mazothairos', 'Six-wing', 4, 1, 'Its wingbeat kicks up a ring of spores. Back off.', 'cloud', 'Rain or mist');
add('eophyllium', 'Fossil leaf', 4, 1, 'Watch the leaf turn. A flash breaks pursuit.', 'flash', 'Daylight');
add('archaboilus', 'Singing katydid', 4, 2, 'Follow the song at night. Step in on the first call and out on the second.', 'pull', 'After dark');
add('mesophyletis', 'Amber weevil', 5, 0, 'Sidestep the snout as it drops.', 'rush');
add(
  'aethiocarenus',
  'Triangle head',
  5,
  1,
  'Its reflection blinds your partner. Give the order again.',
  'flash',
  'Mist'
);
add('jeholopsyche', 'Tube fly', 5, 1, 'Recall your partner before the feeding strike.', 'drain', 'Daylight');
add('cascoplecia', 'Unicorn fly', 5, 2, 'Sidestep the dive. Guard your partner from the second horn.', 'rush', 'Storm');
add('marrella', 'Lace crab', 6, 0, 'Keep moving until the wake clears.', 'pull');
add('wiwaxia', 'Scale slug', 6, 1, 'Red spines mark the edge of a poison patch.', 'venom', 'Low tide');
add('tokummia', 'Tin clam', 6, 1, 'The shell snaps shut around both of you. Spread out.', 'cloud', 'High tide');
add('aegirocassis', 'Sieve giant', 6, 2, 'Run across its feeding current, then get away from its mouth.', 'pull', 'Low tide');
add('rhyniella', 'Flint springtail', 7, 0, 'The tail folds flat before it springs.', 'rush');
add('mazoscolopendra', 'Coal centipede', 7, 1, 'Avoid the jaws. Venom follows the bite.', 'venom', 'After dark');
add(
  'mongolarachne',
  'Jurassic spider',
  7,
  1,
  'Break away from the silk before it reels you in.',
  'pull',
  'Clear skies'
);
add('gigatitan', 'Titan hopper', 7, 2, 'Dodge the landing. Slip inside the shockwave.', 'leap', 'Crystal flare');
// Keep the original book and its ending independent of future expeditions.
export const originalBook = Object.keys(species);
add('archaea', 'Spider hunter', 1, 2, 'A tailed spider runs past. Dodge the silk, then guard against the jaws.', 'rush', 'After dark');
add('megamonodontium', 'Trapdoor spider', 4, 1, 'Look for a seam in the leaves. Recall as the lid lifts.', 'pull', 'Rain or mist');
add('douglassarachne', 'Walking briar', 7, 1, 'One bush leans into the wind. Slip inside its crown of spines.', 'venom', 'Daylight');
add('sirenobethylus', 'Flytrap wasp', 1, 2, 'It turns its back. Recall before the clamp shuts.', 'clamp', 'Mist');
add('deinocroton', 'Dracula tick', 6, 1, 'Look for a twitching feather near Bone Orchard. Dodge the bite.', 'drain');
add('meganeuropsis', 'Sky hook', 5, 2, 'Watch the small fliers scatter. Sidestep, then recall on the dive.', 'rush', 'Clear skies');
add('pambdelurion', 'Buried mouth', 6, 2, 'The sand shifts in rings. Step inside the first, then clear the jaws.', 'pull', 'Low tide');
export const undergrowth = Object.keys(species).slice(originalBook.length);
add('sanctacaris', 'Santa Claws', 2, 1, 'Ten head claws fan open. Recall before the basket shuts.', 'clamp', 'Mist');
add('pterygotus', 'Sea Scythe', 3, 2, 'Twin paddles cut the tide. Sidestep the lunge, then strike the tail.', 'rush', 'High tide');
add('clatrotitan', 'Drum Wing', 4, 2, 'Wing drums thunder before the shockwave. Slip inside the quiet center.', 'flash', 'After dark');
add('coxoplectoptera', 'Mantis Mayfly', 5, 1, 'It hovers still as amber, then drops with raptorial forelegs. Sidestep the drop.', 'leap', 'Daylight');
add('hurdia', 'Trench Carapace', 6, 1, 'The hollow shell scoops silt into a blinding cloud. Wait for the turn.', 'cloud', 'Low tide');
add('hibbertopterus', 'Sweep Plow', 6, 2, 'Spined blades comb the mud toward its mouth. Cut across the wake.', 'pull', 'Rain or mist');
add('brontoscorpio', 'Thunder Scorpion', 7, 2, 'Its stinger glows before the strike. Clear the ring before the venom pools.', 'venom', 'After dark');
export const deepStrata = Object.keys(species).slice(originalBook.length + undergrowth.length);
add('dynastes', 'Hercules Titan', 4, 3, 'Twin horns lock before the charge. Roll clear of the gore, then dive inside the tremor ring.', 'rush', 'Rare emergence');
add('goliathscorpio', 'Dread Emperor', 7, 3, 'Blistering tail strikes and sweeping claws leave no room to hesitate. Slip inside the magma whip.', 'venom', 'Rare emergence');
add('acidpulex', 'Acidblood Flea', 3, 3, 'An enormous acid-gorged flea from the deep mine fissures. Lightning leaps, corrosive bile, and bloodthirsty fangs.', 'drain', 'Rarest emergence');
export const legendaryTitans = Object.keys(species).slice(originalBook.length + undergrowth.length + deepStrata.length);
export const isLegendaryTitan = (id) => legendaryTitans.includes(id);
export const isTunedAnomaly = (id) => id === 'secondhand' || id === 'uniontick';
export const completed = (book, list) => list.every((id) => book.includes(id));

export const medic = { place: 'medic', x: -7, z: -3, fee: 10 };
export const acidCart = { kind: 'cart', id: 'cart', x: 0, z: 13, value: 750 };
export const SEEP_COOLDOWN_S = 5 * 60;
// Haul premium for each complete 25 m beyond the inner ring. Measure the
// source, never the route walked. Saved canisters without an origin keep
// the original flat rate. Neither gear changes nor a relocated seep reprice it.
export function firstAcidValue(source, origin) {
  const metres = origin ? Math.hypot(origin.x - acidCart.x, origin.z - acidCart.z) : 0;
  const bands = Math.max(0, Math.min(30, Math.floor((metres - 165) / 25)));
  const danger = origin?.dangerMult > 1 ? origin.dangerMult : 1;
  return Math.round((acidCart.value + bands * 60) * danger * lifetimeRate(source));
}

// Drill Arm mech part on an evolved partner: every First Acid shipment pays a tenth more.
export const DRILL_ARM_BONUS = 0.1;
export const drillArmValue = (value, drill) => (drill ? Math.round(value * (1 + DRILL_ARM_BONUS)) : value);

export const acidValueTier = (value) => (value >= 2100 ? 'high' : value >= 1300 ? 'medium' : 'low');

export const shipmentValue = cargo => cargo.origin
  ? firstAcidValue(cargo, { ...cargo.origin, ...(cargo.dangerMult > 1 ? { dangerMult: cargo.dangerMult } : {}) })
  : Math.round(650 * lifetimeRate(cargo));

// Even a Chimera and Shop-Vac must spend time cutting through the rock.
// Mine gear keeps its advertised fill multiplier on a 24 s bare-handed cut: the Bendy Straw (2×) halves it to 12 s.
// Faster tools (Shop-Vac 10×, Diamond Pickaxe 12×, Chimera) bottom out at an 8 s hold, so a guarded seep stays a risk.
export const FIRST_ACID_FLOOR_S = 8;
export const firstAcidSeconds = (rate = 1) => Math.max(FIRST_ACID_FLOOR_S, Math.ceil(24 / Math.max(1, rate)));
export const SEEP_REACH = 2.5;
export const GEYSER_CHANCE = 0.2;
export const CRAWL_SPEED = 2.2;
export const ACID_HAUL_SPEED_MULT = 0.58;
export const NURSE_REACH = 5.5;
export const NURSE_HEAL_SECONDS = 3;
export const SEEP_MIN_DIST_INNER = 360;
export const SEEP_MIN_DIST_OUTER = 540;

export const materials = ['wood', 'stone', 'resin', 'fiber'];
export const upgrades = [
  { name: 'Emergency Shelter', bonus: 'Return with your first bug alone · 2 slots after that' },
  { name: 'Field Station', bonus: 'Uncommon Relics · tracker · dressings (+25 HP) · 3 slots', count: 3, cost: [4, 2, 2, 1] },
  { name: 'Research Outpost', bonus: 'Rare Relics · forecast · venom cure (+40 HP) · 4 slots', count: 7, cost: [7, 6, 5, 4] },
  { name: 'Permanent Problem', bonus: 'Receiver for Legendary Relics · timeproof seals · dressings also heal standing partners', count: 12, cost: [8, 10, 9, 6] },
];
export const capacity = (tier) => Math.min(4, tier + 1);
export const furniture = {
  tent: [1, 2.5, 0],
  lamp: [1, 0.45, 1],
  fern: [1, 0.6, 1],
  fence: [1, 1.4, 1],
  bench: [2, 1.5, 2],
  trophy: [2, 1, 2],
  pen: [1, 2.6, 3],
  cabin: [3, 3.1, 5],
  dish: [3, 1.5, 2],
  chair: [4, 1, 1],
  photo: [2, 1, 1],
  plate: [2, 1, 2],
  jaw: [2, 1, 2],
  path: [1, 1.2, 1],
  stove: [1, 1.1, 2],
  awning: [2, 2.5, 2],
  hammock: [2, 2.3, 2],
  station: [3, 1.4, 3],
  beacon: [4, 1, 3],
};
export const cards = [
  'AUG 3, 1994 · Boot Marsh. Sent out for a wiring fault. Somebody ran a dozer through a bug nursery at the intake.',
  'Amberwood · Every shell has its own markings. I took rubbings. Dale, tell the county I need more crayons.',
  'Dead Sea · Same markings on the live bugs over here. Thirty-three kinds. That’s my witness list.',
  'Red Gorge · I hid the signed report under the stone seat. Bring all 33 kinds back to camp and sit down.',
  'Fern Hollow · Last thing I heard on the wire. The Follower cursed all three men to work the mines forever.',
  'Glasswood · One written objection to the demolition. Signed by the switchman. Kept his copy.',
  'Salt Flats · I can see the rails through the salt. Been three days since the seal shut. Down to one biscuit.',
  'Cinder Ridge · Last tape stashed above Red Gorge. I’m taking the return cable back to the rails.',
];
export const ability = (type) =>
  ['water', 'flier', 'sonic', 'shell', 'stone', 'brawler'].includes(type)
    ? 'Echo'
    : ['dazzle', 'fire', 'amber'].includes(type)
      ? 'Glow'
      : 'Scent';
// Each partner keeps its species' combat type. Special moves are timed by the miner.
export const powers = {
  flier: ['Dive', 'Close the gap in a burst.'],
  shell: ['Brace', 'Block the counterattack.'],
  brawler: ['Ram', 'Deal a heavy blow.'],
  fire: ['Flare', 'Deal a heavy blow.'],
  toxic: ['Sap', 'Restore some partner health.'],
  abyss: ['Drain', 'Restore some partner health.'],
  water: ['Surge', 'Close the gap in a burst.'],
  ambush: ['Pounce', 'Deal a heavy blow.'],
  sonic: ['Echo', 'Extend an opening.'],
  dazzle: ['Flash', 'Extend an opening.'],
  amber: ['Seal', 'Extend an opening.'],
  stone: ['Fortify', 'Block the counterattack.'],
};
// Five-minute fronts ride the shared 40-minute day. The gorge takes the
// prevailing weather. Marshes hold fog, the flats catch coastal squalls,
// and the ridge gets the heavier fallout. Keep a daily window for every hunt.
const prevailing = ['clear', 'rain', 'mist', 'clear', 'storm', 'rift', 'ash', 'mist'];
const climates = [
  ['mist',  'rain',  'mist',  'clear', 'rain',  'clear', 'mist',  'mist'],  // Boot Marsh
  ['clear', 'rain',  'mist',  'clear', 'rain',  'clear', 'clear', 'mist'],  // Amberwood
  ['mist',  'rain',  'clear', 'clear', 'storm', 'mist',  'rain',  'clear'], // Dead Sea
  prevailing,
  ['rain',  'rain',  'storm', 'clear', 'storm', 'rift',  'mist',  'mist'],  // Fern Hollow
  ['storm', 'rain',  'mist',  'clear', 'storm', 'rift',  'clear', 'mist'],  // Glasswood
  ['storm', 'rain',  'mist',  'clear', 'storm', 'rift',  'mist',  'storm'], // Salt Flats
  ['ash',   'clear', 'storm', 'clear', 'storm', 'rift',  'ash',   'ash'],   // Cinder Ridge
];
const shelteredFront = { rain: 'drizzle', storm: 'rain', ash: 'clear', rift: 'mist' };
const variable = [0, 2, 7];

function weatherFor(turn, area, sheltered) {
  const day = Math.floor(turn / 8);
  let i = (turn % 8 + 8) % 8;
  if (area === 'camp') return i === 1 + (day & 1) ? 'drizzle' : 'clear';
  // Rotate the overnight and dawn fronts without moving the eclipse,
  // migration or fracture. Rejoining never rerolls a region's weather.
  const k = variable.indexOf(i);
  if (k >= 0 && area != null && area !== 3) {
    const shift = (day * (1 + area % 2) % 3 + 3) % 3;
    i = variable[(k + shift) % 3];
  }
  const weather = (climates[area] || prevailing)[i];
  return sheltered ? shelteredFront[weather] || weather : weather;
}

const smooth = (x) => {
  const f = Math.min(1, Math.max(0, x));
  return f * f * (3 - 2 * f);
};

// The tide, light, migration and eclipse are valley-wide. Rain, ash,
// lightning and warnings belong to the front at the observer's location.
export function conditions(seconds, area, sheltered = false) {
  const local = seconds % 2400;
  const day = local / 2400;
  const i = Math.floor(local / 300);
  const turn = Math.floor(seconds / 300);
  const elapsed = local % 300;
  const weather = weatherFor(turn, area, sheltered);
  const before = weatherFor(turn - 1, area, sheltered);
  const after = weatherFor(turn + 1, area, sheltered);
  let turns = 1, next = after;
  while (next === weather && turns < 16) {
    turns++;
    next = weatherFor(turn + turns, area, sheltered);
  }
  // Start building the incoming front during the warning and let the
  // outgoing one taper off. Consecutive wet turns stay wet.
  const fadeIn = smooth((elapsed + 42) / 65);
  const fadeOut = smooth((310 - elapsed) / 44);
  function strength(kind) {
    if (weather === kind) return (before === kind ? 1 : fadeIn) * (after === kind ? 1 : fadeOut);
    if (before === kind && elapsed < 10) return smooth((10 - elapsed) / 44);
    return after === kind ? smooth((elapsed - 258) / 65) : 0;
  }
  const gale = Math.max(0.16 * strength('drizzle'), 0.64 * strength('rain'), strength('storm'));
  const volcanic = strength('ash');
  const eclipse = i === 4;
  const surge = eclipse ? smooth((elapsed - 12) / 65) * smooth((150 - elapsed) / 45) : 0;
  // A storm surge interrupts the ebb. The following drawdown leaves a
  // short, unusually wide shelf exposed before the regular tide returns.
  const low = eclipse ? elapsed >= 150 : i % 2 === 0;
  const sea = eclipse
    ? surge * 1.04 - 0.98 * Math.sin((Math.PI * Math.max(0, elapsed - 150)) / 150) ** 2
    : (low ? -0.62 : i === 1 ? 0.74 : 0.56) * Math.sin((Math.PI * elapsed) / 300) ** 2;
  const interval = weather === 'storm' ? 12 : weather === 'ash' ? 18 : 30;
  const bolt = Math.floor(elapsed / interval);
  const strike = bolt * interval + 2 + ((bolt * 37 + i) % (interval - 4));
  const age = elapsed - strike;
  const charged = weather === 'storm' || weather === 'rain' || weather === 'ash';
  const thunder = charged && age >= 0 && age < 1.3 ? turn * 300 + strike : 0;
  return {
    time: seconds,
    day,
    event: i === 1 ? 'Migration' : eclipse ? 'Eclipse flood' : weather === 'rift' ? 'Crystal flare' : weather === 'ash' ? 'Ashfall' : '',
    weather,
    shelter: area === 'camp' ? 'Meadow' : sheltered ? 'Jungle' : undefined,
    next,
    changeIn: Math.ceil(turns * 300 - elapsed),
    low,
    night: day < 0.22 || day > 0.78,
    gale,
    volcanic,
    surge,
    sea,
    thunder,
    flash: thunder ? (1 - age / 1.3) ** 2 : 0,
    floodWarning: i === 3 && elapsed >= 255,
    warning: elapsed >= 255 && weather !== after && ['rain', 'storm', 'ash'].includes(after) ? after : '',
  };
}
export function available(id, c) {
  // The journal can be open at camp while the quarry is several valleys
  // away. Its emergence window always follows its native district.
  const weather = c.time == null ? c.weather : weatherFor(Math.floor(c.time / 300), species[id]?.area);
  switch (species[id]?.condition) {
    case 'Daylight':
      return !c.night;
    case 'After dark':
      return c.night;
    case 'Rain or mist':
      return ['mist', 'rain', 'storm'].includes(weather);
    case 'Low tide':
      return c.low;
    case 'High tide':
      return !c.low;
    case 'Crystal flare':
      return weather === 'rift';
    case 'Eclipse':
      return c.time == null ? weather === 'storm' : c.event === 'Eclipse flood';
    case 'Storm':
      return weather === 'storm';
    case 'Clear skies':
      return weather === 'clear';
    case 'Mist':
      return weather === 'mist';
    default:
      return true;
  }
}
export function missing(home) {
  const u = upgrades[home.tier];
  if (!u) return 'Camp complete';
  if (home.book.length < u.count) return 'Bring home ' + u.count + ' species';
  if (home.tier === 2 && home.areas.length < 5) return 'Explore five regions';
  if (home.tier === 3 && (home.book.filter((id) => species[id]?.rank === 2).length < 3 || home.cards.length < 6))
    return 'Bring home three different Rare Relics and find six timecards';
  if (materials.some((m, i) => home.stock[m] < u.cost[i])) return 'Gather more materials';
  return '';
}
