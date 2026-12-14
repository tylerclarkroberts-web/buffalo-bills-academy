// Field danger and arrival level are separate from Barn rarity.
// Distance between boot contacts for the animation and its footsteps.
export const stepLength = ({ depth, running }) => (depth > 0.05 ? 1.06 : running ? 2.21 : 1.36);
export const species = {};
function add(id, name, area, rank, tell, pattern, condition = '') {
  species[id] = { id, name, area, rank, tell, pattern, condition, need: rank === 3 ? 4 : rank === 2 ? 3 : 1 };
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
export const materials = ['wood', 'stone', 'resin', 'scrap'];
export const upgrades = [
  { name: 'Emergency Shelter', bonus: 'Field jar · 2 catches' },
  { name: 'Field Station', bonus: 'Tracker · 3 catches · longer seal', count: 3, cost: [4, 2, 2, 1] },
  { name: 'Research Outpost', bonus: 'Apex jar · 4 catches · forecast', count: 7, cost: [7, 6, 5, 4] },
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
  switch (id) {
    case 'pulmonoscorpius':
      return !c.night;
    case 'ceratomyrmex':
      return c.night;
    case 'kalligramma':
      return ['mist', 'rain', 'storm'].includes(c.weather);
    case 'opabinia':
      return c.low;
    case 'secondhand':
      return c.weather === 'rift';
    case 'uniontick':
      return c.weather === 'storm';
    default:
      return true;
  }
}
export function missing(home) {
  const u = upgrades[home.tier];
  if (!u) return 'Camp complete';
  if (home.book.length < u.count) return 'Bank ' + u.count + ' species';
  if (home.tier === 2 && home.areas.length < 3) return 'Explore three regions';
  if (
    home.tier === 3 &&
    (!['jaekelopterus', 'anomalocaris'].every((s) => home.book.includes(s)) || home.cards.length < 4)
  )
    return 'Bank both apex bugs and find four timecards';
  if (materials.some((m, i) => home.stock[m] < u.cost[i])) return 'Gather more materials';
  return '';
}
