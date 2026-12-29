// The journal and the server use the same permanent checklist. Only field
// actions can write evidence. The jar is the only consumable on an attempt.
import { species, available, conditions, undergrowth, deepStrata, isLegendaryTitan, isTunedAnomaly } from './catalog.js';
import { LEGENDARY_CONFIG } from './legendaries.js';

export const signsNeeded = (id) => [0, 3, 5, 7][species[id].rank];
export const sealsNeeded = (id) => species[id].rank + 1;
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
export const noteBonusMs = 40;
export const openingSeconds = (s) => (LEGENDARY_CONFIG[s.id]?.openSeconds ?? (s.id === 'uniontick' ? 3.4 : 2.3 - 0.18 * (s.area % 4)));

// Half-width in seconds. The same 1.6 s pulse drives the server and reticle.
// Free tagging always uses the ordinary window, regardless of inventory.
export function sealWidth(id, tier, h, jar) {
  // Keep the first window. Even a fully studied common at tier IV should
  // still have a miss on a Shop-Vac. Only the Velvet Bag bypasses timing.
  const base = 0.365 + (tier - 1) * 0.025 - species[id].rank * 0.089;
  const nominal = isLegendaryTitan(id) ? base * 0.82 : base;
  const multiplier = jar === 'jar-mayo' ? 0.65 : jar === 'jar-shopvac' ? 1.35 : 1;
  return nominal * multiplier + ((h?.notes?.[id]?.length || 0) * noteBonusMs) / 2000;
}

export const PULSE_PERIOD = 1.6;
export const PULSE_CENTER = 0.84;

/**
 * Resolve the seal pulse phase, allowing a bounded client-reported phase so
 * normal snapshot/network latency doesn't turn a dead-center click into a miss.
 * Falls back to the exact server phase when omitted or outside tolerance.
 */
export function resolveSealPhase(serverPhase, clientPhase) {
  const s = ((serverPhase % PULSE_PERIOD) + PULSE_PERIOD) % PULSE_PERIOD;
  if (typeof clientPhase !== 'number' || !Number.isFinite(clientPhase)) return s;
  const c = ((clientPhase % PULSE_PERIOD) + PULSE_PERIOD) % PULSE_PERIOD;
  const lag = (s - c + PULSE_PERIOD) % PULSE_PERIOD;
  if (lag <= 0.24 || PULSE_PERIOD - lag <= 0.05) return c;
  return s;
}

export const firstSurveys = 1;
export const learning = (h) => (!h.book.length || h.countyCatch === 'first') && h.reports.length < firstSurveys;

// Keep the gift and the guide independent. A miss costs the jar, and a
// miner can choose a different jar and bank the catch with the gift intact.
export function earnsClearance(h, run) {
  if (!h || h.clearance || run?.haul?.length || h.reports.length < firstSurveys) return false;
  return !h.book.length || (h.countyCatch === 'first' && h.book.length === 1 && h.book[0] === 'arthropleura');
}

export function issueClearance(h, run) {
  if (earnsClearance(h, run)) h.clearance = { jar: true, guiding: true };
}

export const starterRegion = (h) => [0, 1, 2, 4, 5, 6, 7, 3].find((area) => !h.reports.includes(area));
export function localTag(h, area) {
  return [...h.tagged, ...h.book].some((id) => species[id].area === area);
}
// The first trip is a short lesson in Boot Marsh. Later practice surveys
// use the same notes and tracks that count toward a future rare catch.
// Filed reports and journals that already cleared the lift stay cleared.
const fieldSurvey = (h, area) => area !== 0 && learning(h) && !h.reports.includes(area);
const nativeTrails = Object.values(species).filter((s) => s.rank && s.rank < 3);
export function surveyTrail(h, area) {
  if (!fieldSurvey(h, area)) return;
  // Prefer progress the miner already made. A completed local trail always
  // counts, including when that animal is dormant or somebody else claimed it.
  let best,
    progress = -1;
  for (const { id, area: habitat } of nativeTrails) {
    if (area !== habitat) continue;
    const fraction = trailSize(h, id) / signsNeeded(id);
    if (fraction > progress) {
      progress = fraction;
      best = id;
    }
  }
  return best;
}

export function surveyStudy(h, area) {
  const kinds = new Set();
  for (const [id, list] of Object.entries(h.notes || {}))
    if (species[id].area === area) for (const behavior of list) kinds.add(behavior);
  const need = fieldSurvey(h, area) ? 2 : 1;
  return { done: kinds.size >= need, watch: kinds.has('strike'), count: kinds.size, need };
}

export function reportSteps(h, p, area) {
  const filed = h.reports.includes(area);
  const trail = surveyTrail(h, area);
  const { done, count, need } = surveyStudy(h, area);
  const steps = [
    [filed || localTag(h, area), 'Tag a local bug'],
    [filed || done, need === 1 ? 'Record one behavior' : Math.min(count, need) + '/2 different behaviors'],
    [filed || h.cards.includes(area), 'Read the timecard'],
    [filed || h.samples.includes(area), p.samples?.includes(area) ? 'Bring sample to camp' : 'Gather a supply'],
  ];
  if (trail) {
    const total = signsNeeded(trail),
      found = Math.min(total, trailSize(h, trail));
    steps.push([found === total, found + '/' + total + ' signs · ' + species[trail].name]);
  }
  return steps;
}

export function research(h, id) {
  const s = species[id];
  const steps = [];
  const add = (ok, label) => steps.push({ done: !!ok, label });
  if (isLegendaryTitan(id)) return steps;
  add(h.tier >= s.need, 'Camp tier ' + s.need);
  if (isTunedAnomaly(id)) add(h.tuned, 'Tune the receiver at a blue crystal');
  // A previously deposited species is proof of study, including older saves.
  if (h.book.includes(id)) return steps;
  if (s.rank) add(h.reports.includes(s.area), 'File this region’s survey');
  if (s.rank) {
    const count = signsNeeded(id),
      found = trailSize(h, id);
    add(found >= count, found + '/' + count + ' trail signs');
  }
  return steps;
}

export function requirement(h, run, id) {
  if (run.haul.some((c) => c.county)) return 'Take the county specimen to camp';
  if (!h.book.length && run.haul.length) return 'Take your first catch to camp';
  if (learning(h)) return h.reports.length + '/' + firstSurveys + (firstSurveys === 1 ? ' survey' : ' surveys') + ' · Open Log';
  const missing = research(h, id).find((step) => !step.done);
  return missing?.label || '';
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
