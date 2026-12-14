// Shared by the server and the field journal. The server alone awards charge,
// advances a trail or decides whether a seal can take a live animal home.
import { species, available, conditions } from './catalog.js';

export const ranks = ['Common', 'Uncommon', 'Apex', 'Anomaly'];
export const firstJar = 1120;
const prices = [180, 560, 1080, 1550];
export const signsNeeded = (id) => [0, 3, 5, 7][species[id].rank];
export const sealsNeeded = (id) => [1, 2, 3, 4][species[id].rank];
export const price = (h, id) => (h.book.length ? prices[species[id].rank] : firstJar);
export const trailSize = (h, id) => (h.book.includes(id) ? signsNeeded(id) : h.trails[id] || 0);
export const recipes = { pollen: ['wood', 'resin'], sap: ['wood', 'fiber'], brine: ['stone', 'resin'] };
export const lureSeconds = 60;
export const clues = {
  prints: 'Footprints',
  feeding: 'Feeding site',
  molt: 'Shed shell',
  brush: 'Bent fronds',
  nest: 'Nest',
};
export const noteTypes = { feed: 'Feeding', sleep: 'Sleeping', strike: 'Attack' };
export const studyTicks = 40;
export const noteReward = 10;
export const leadReward = 8;
export const signReward = 6;
export const noteBonusMs = 40;
export const openingSeconds = (s) => (s.id === 'uniontick' ? 3.4 : 2.3 - 0.18 * (s.area % 4));
// The timing check measures half the width on either side of the pulse.
export const sealWidth = (id, tier, h) =>
  0.31 + tier * 0.055 - species[id].rank * 0.089 + ((h?.notes?.[id]?.length || 0) * noteBonusMs) / 2000;
export const spent = (haul) => haul.reduce((total, a) => total + (a.cost || 0), 0);
export const balance = (h, run) => h.charge + (run.charge || 0) - spent(run.haul);

export const surveyReward = 40;
export function localTag(h, area) {
  return h.tagged.some((id) => species[id].area === area) || h.book.some((id) => species[id].area === area);
}

export function calibration(h) {
  return [
    [h.tagged.length, 3, 'species tagged'],
    [h.areas.length, 3, 'regions visited'],
    [h.cards.length, 2, 'timecards read'],
  ];
}
// The county wants its headcount in this order. Consecutive requests
// cross habitats, so repeatedly releasing one nearby animal never pays.
const census = [
  'euphoberia',
  'chimerarachne',
  'marrella',
  'mesophyletis',
  'isotelus',
  'darwinylus',
  'rhyniella',
  'pseudopulex',
  'hallucigenia',
  'arthropleura',
  'titanomyrma',
  'hallucinochrysa',
  'callichimaera',
];
export const censusReward = 14;
export function requestedTag(h) {
  if (!h.book.length && calibration(h).some(([n, goal]) => n < goal)) return null;
  return census[(h.census || 0) % census.length];
}

export function requirement(h, run, id) {
  const spec = species[id];
  if (h.tier < spec.need) return 'Needs camp tier ' + spec.need;
  if (spec.rank === 3 && !h.tuned) return 'Tune the receiver at a blue crystal';
  if (!h.book.length) {
    if (run.haul.length) return 'Bank your first catch';
    for (const [n, goal, label] of calibration(h)) if (n < goal) return n + '/' + goal + ' ' + label;
  }
  const progress = trailSize(h, id);
  if (progress < signsNeeded(id)) return progress + '/' + signsNeeded(id) + ' signs · track in Log';
  const charge = balance(h, run);
  if (charge < price(h, id)) return 'Charge ' + charge + '/' + price(h, id);
  return '';
}

// Forecast conditions, never a promise of a spawn. A hunter may have just
// taken the last one. Check the boundaries of the actual weather and light cycle.
export function nextWindow(id, sky, seconds) {
  if (available(id, sky)) return 0;
  // Dawn, dusk and the ebb after the eclipse fall between weather turns.
  const start = Math.floor(seconds / 2400) * 2400;
  for (let i = 0; i < 16; i++) {
    const turn = start + 300 * i;
    const edge = i % 8 === 1 ? 228 : i % 8 === 6 ? 73 : i % 8 === 4 ? 150 : 0;
    for (const at of [turn, turn + edge]) {
      if (at > seconds && available(id, conditions(at))) return Math.ceil((at - seconds) / 60);
    }
  }
  return null;
}
