// Field danger and arrival level are separate from Barn rarity.
// Distance between boot contacts for the animation and its footsteps.
export const stepLength = ({ depth, running, sneaking }) =>
  sneaking ? 0.83 : depth > 0.05 ? 1.06 : running ? 2.21 : 1.36;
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
add('jaekelopterus', 'Jaekelopterus', 3, 2, 'Watch for a second lunge in the red water.', 'rush', 'Estuary apex');
add(
  'anomalocaris',
  'Anomalocaris',
  3,
  2,
  'Wide sweeps. Call your partner back before the second wave.',
  'pull',
  'Spillway apex'
);
add('secondhand', 'Second Hand', 3, 3, 'Returns to where it was three seconds ago.', 'rewind', 'Time fracture');
add('uniontick', 'The Union Tick', 3, 3, 'Fights on company time. Hit it on break.', 'drain', 'Eclipse');
// The outer valleys have their own residents and weather windows.
add('euphoberia', 'Spiny millipede', 4, 0, 'Step across the trail before the spines rise.', 'venom');
add('mazothairos', 'Six-wing', 4, 1, 'Its wingbeat kicks up a ring of spores. Back off.', 'cloud', 'Rain or mist');
add('eophyllium', 'Fossil leaf', 4, 1, 'Watch the leaf turn. A flash breaks pursuit.', 'flash', 'Daylight');
add('archaboilus', 'Singing katydid', 4, 2, 'Two calls. Wait out the second before closing in.', 'pull', 'After dark');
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
add('cascoplecia', 'Unicorn fly', 5, 2, 'Dodge the first horn. Save guard for the second.', 'rush', 'Storm');
add('marrella', 'Lace crab', 6, 0, 'Keep moving until the wake clears.', 'pull');
add('wiwaxia', 'Scale slug', 6, 1, 'Red spines mark the edge of a poison patch.', 'venom', 'Low tide');
add('tokummia', 'Tin clam', 6, 1, 'The shell snaps shut around both of you. Spread out.', 'cloud', 'High tide');
add('aegirocassis', 'Sieve giant', 6, 2, 'Two broad feeding sweeps. Run across the current.', 'pull', 'Low tide');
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
add('gigatitan', 'Titan hopper', 7, 2, 'Guard the first leap. Dodge the landing.', 'rush', 'Time fracture');
export const materials = ['wood', 'stone', 'resin', 'scrap'];
export const upgrades = [
  { name: 'Emergency Shelter', bonus: 'Calibrate the field jar · 2 slots' },
  { name: 'Field Station', bonus: 'Uncommon catches · tracker · 3 slots', count: 3, cost: [4, 2, 2, 1] },
  { name: 'Research Outpost', bonus: 'Apex catches · forecast · 4 slots', count: 7, cost: [7, 6, 5, 4] },
  { name: 'Permanent Problem', bonus: 'Anomaly receiver · timeproof jar', count: 12, cost: [8, 10, 9, 6] },
];
export const capacity = (tier) => Math.min(4, tier + 1);
export const furniture = {
  tent: [1, 2.5, 0],
  lamp: [1, 0.45, 1],
  fern: [1, 0.6, 1],
  fence: [1, 1.4, 1],
  bench: [2, 1.5, 2],
  trophy: [2, 1, 2],
  pen: [3, 2.6, 3],
  cabin: [3, 3.1, 5],
  dish: [3, 1.5, 2],
  chair: [4, 1, 1],
  photo: [2, 1, 1],
  plate: [2, 1, 2],
  jaw: [2, 1, 2],
};
export const cards = [
  'AUG 3, 1994 · County inspection. One left boot reported missing. Right boot declines to comment.',
  'AUG 2, 1994 · The elevator clock is running backwards. Dale has unplugged the clock.',
  'JUN 9, 1891 · Water comes through the ceiling in the shape of a man. He wants his boot.',
  'MONDAY · They put a chair above the Spillway. When the book is full, somebody’s meant to sit in it.',
  '11:04 AM · Fern Hollow. Sample bag full of ferns. Ferns full of sample bags.',
  '11:05 AM · Glasswood. Met my reflection. He owes me eleven dollars.',
  '11:06 AM · Salt Flats. The sea has been moved. Nobody put a sign up.',
  '11:07 AM · Cinder Ridge. Lunch whistle went off under the mountain. I whistled back.',
];
export const ability = (type) =>
  ['water', 'flier', 'sonic'].includes(type)
    ? 'Echo'
    : ['shell', 'stone', 'brawler'].includes(type)
      ? 'Clear'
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
export function conditions(seconds) {
  const day = (seconds % 2400) / 2400;
  const cycle = ['clear', 'rain', 'mist', 'clear', 'storm', 'rift', 'clear', 'mist'];
  const i = Math.floor(seconds / 300) % cycle.length;
  const event = ['', 'Migration', '', '', 'Eclipse flood', 'Time fracture', '', ''][i];
  return {
    day,
    event,
    weather: cycle[i],
    next: cycle[(i + 1) % cycle.length],
    low: seconds % 600 < 300,
    night: day < 0.22 || day > 0.78,
  };
}
export function available(id, c) {
  switch (species[id]?.condition) {
    case 'Daylight':
      return !c.night;
    case 'After dark':
      return c.night;
    case 'Rain or mist':
      return ['mist', 'rain', 'storm'].includes(c.weather);
    case 'Low tide':
      return c.low;
    case 'High tide':
      return !c.low;
    case 'Time fracture':
      return c.weather === 'rift';
    case 'Eclipse':
    case 'Storm':
      return c.weather === 'storm';
    case 'Clear skies':
      return c.weather === 'clear';
    case 'Mist':
      return c.weather === 'mist';
    default:
      return true;
  }
}
export function missing(home) {
  const u = upgrades[home.tier];
  if (!u) return 'Camp complete';
  if (home.book.length < u.count) return 'Bank ' + u.count + ' species';
  if (home.tier === 2 && home.areas.length < 5) return 'Explore five regions';
  if (home.tier === 3 && (home.book.filter((id) => species[id]?.rank === 2).length < 3 || home.cards.length < 6))
    return 'Bank three apex species and find six timecards';
  if (materials.some((m, i) => home.stock[m] < u.cost[i])) return 'Gather more materials';
  return '';
}
