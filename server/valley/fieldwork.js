import { nearDen } from './den.js';
import { distance, nearestGround, blocked, inCamp, randomStream, region, clearLine, deepWater } from './land.js';
import { species } from './catalog.js';
import { lavaDistance } from './lava.js';
import {
  clues,
  noteTypes,
  studyTicks,
  signsNeeded,
  trailSize,
  learning,
  issueClearance,
  starterRegion,
  localTag,
  surveyStudy,
  surveyTrail,
  requirement,
  reportSteps,
} from './research.js';

export const anchors = [
  [-136, 104],
  [121, 116],
  [-120, -141],
  [155, -155],
  [-520, 520],
  [520, 520],
  [-520, -520],
  [520, -520],
];

export function surveySite(area) {
  const [x, z] = anchors[area];
  const scale = area < 4 ? 1.75 : 1.2;
  return { x: x * scale, z: z * scale };
}

// The outer habitats wrap around the old valley on two sides. Choose a
// continuous strip at random, rather than stacking all new life in the corners.
export function spots(area, rng, min = 78) {
  for (let i = 0; i < 36; i++) {
    const draw = () => min + rng() * ((area < 4 ? 416 : 670) - min);
    let x = draw(),
      z = draw();
    if (area >= 4) {
      if (rng() < 0.5) x = 480 + rng() * 190;
      else z = 480 + rng() * 190;
    }
    x *= area % 2 ? 1 : -1;
    z *= area % 4 < 2 ? 1 : -1;
    if (!nearDen(x, z) && !blocked(x, z) && !inCamp({ x, z }) && lavaDistance(x, z) > 2) return { x, z };
  }
  return { x: anchors[area][0], z: anchors[area][1] };
}

// A numbered sign belongs to one species and one personal notebook. Caching
// the terrain probes here keeps them off the 10 Hz snapshot path.
const routes = new Map();
const kinds = Object.keys(clues);
const bearing = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);

export function nextSign(h, p, wilds, sea = 0) {
  const area = h.route ?? (!h.pin && learning(h) ? starterRegion(h) : null);
  const id = area == null ? h.pin : h.cards.includes(area) ? surveyTrail(h, area) : undefined;
  const sign = routeSign(h, id);
  // Wash clues onto a reachable bank without moving the cached route.
  if (!sign || !deepWater(sign.x, sign.z, sea)) return sign;
  return { ...sign, ...nearestGround(sign.x, sign.z, sea) };
}
function routeSign(h, id) {
  if (!Object.hasOwn(species, id) || !species[id].rank) return;
  const i = trailSize(h, id);
  if (i >= signsNeeded(id)) return;
  if (!routes.has(id)) {
    const rng = randomStream([...id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 13));
    const path = [];
    for (let j = 0; j < signsNeeded(id); j++) {
      const area = species[id].area;
      let point;
      for (let k = 0; k < 50; k++) {
        point = spots(area, rng);
        if (path.every((a) => distance(point, a) > 62) && (!j || distance(point, path[j - 1]) < 425)) break;
      }
      const prev = path.at(-1);
      if (prev) prev.yaw = bearing(prev, point);
      const clue = j === signsNeeded(id) - 1 ? 'nest' : kinds[j % 4];
      path.push({ ...point, id: 'sign-' + id + '-' + j, speciesId: id, area, kind: 'sign', clue, yaw: 0 });
    }
    routes.set(id, path);
  }
  return routes.get(id)[i];
}

export function guideFor(h, p, wilds, sites, supplies, time, sea = 0) {
  const closest = (list) => list.reduce((best, n) => (!best || distance(n, p) < distance(best, p) ? n : best), null);
  // First crossings use the same routes the miner can pick in the Log.
  // Guide one job at a time.
  const first = learning(h) && !h.pin && h.route == null;
  const area = first ? starterRegion(h) : h.route;
  if (area != null) {
    const local = wilds.filter((w) => w.home && !w.hidden && !w.owner && species[w.species].area === area);
    const needsTag = !localTag(h, area);
    const study = surveyStudy(h, area);
    const watch = !needsTag && !study.done && study.watch;
    const localGuide = () => {
      const candidates = local.filter(
        (w) => !species[w.species].rank || (area === 3 && (species[w.species].rank < 3 || h.tuned))
      );
      // One more strike cannot add a new kind of behavior. Point an
      // observer at a real meal or nap nearby, otherwise a baitable animal.
      const observing =
        watch &&
        closest(candidates.filter((w) => (w.behavior === 'feed' || w.behavior === 'sleep') && distance(w, p) <= 25));
      const w =
        observing || closest(candidates.filter((v) => h.tagged.includes(v.species))) || closest(candidates);
      if (!w) return null;
      return wildGuide(w, needsTag ? 'Tag a local' : watch ? 'Watch quietly' : 'Study behavior', sea);
    };
    if ((first || (area === 0 && learning(h) && !h.tagged.length)) && needsTag && local.length) {
      const target = localGuide();
      if (target) return target;
    }
    if (!h.cards.includes(area)) {
      const card = sites.find((n) => n.kind === 'card' && n.area === area);
      if (card) return { ...card, label: 'Timecard' };
    }
    if (!h.samples.includes(area) && !p.samples?.includes(area)) {
      const sample = closest(supplies[area].filter((n) => !(n.until > time) && !deepWater(n.x, n.z, sea)));
      if (sample) return { id: sample.id, x: sample.x, z: sample.z, label: 'Sample' };
      return null;
    }
    const trail = nextSign(h, p, wilds, sea);
    if (trail) return { ...trail, label: clues[trail.clue] };
    if (needsTag || !study.done) return localGuide();
    return { x: 0, z: 0, label: 'File at camp' };
  }
  const sign = nextSign(h, p, wilds, sea);
  if (sign) return { ...sign, label: clues[sign.clue] };
  const guided = h.clearance?.guiding && !h.pin;
  if (guided && p.haul.length) return { x: 0, z: 0, label: 'Bank catch' };
  if (!h.pin && !guided && (p.haul.length || h.book.length)) return null;
  const choices = wilds.filter(
    (w) =>
      w.home && !w.hidden && !w.owner &&
      (h.pin ? w.species === h.pin : !species[w.species].rank) &&
      (!guided || (w.hp > 0 && !(w.respawn > time) && !deepWater(w.x, w.z, sea)))
  );
  // Prefer a new species over another millipede, then fall back to the
  // nearest legal catch or the next piece of research.
  const ready = choices.filter((w) => !requirement(h, p, w.species));
  const goal = (guided && closest(ready.filter((w) => !h.book.includes(w.species)))) || closest(ready);
  const w = goal || closest(choices.filter((w) => h.tagged.includes(w.species))) || closest(choices);
  if (!w) return null;
  const lead = wildGuide(w, goal ? 'Ready to catch' : h.tagged.includes(w.species) ? 'Study behavior' : 'Tag a local', sea);
  return guided ? { ...lead, id: w.id, firstHunt: true } : lead;
}
function wildGuide(w, label, sea) {
  // Rare tracks point to a search area. The last stretch needs eyes or a partner scan.
  const point = species[w.species].rank ? nearestGround(60 * Math.round(w.x / 60), 60 * Math.round(w.z / 60), sea) : w;
  return {
    x: point.x,
    z: point.z,
    label: species[w.species].rank ? 'Search area' : label,
    species: w.species,
  };
}

// Write each discovery to the permanent journal as it happens.
export function record(p, h, id, behavior) {
  if (!Object.hasOwn(noteTypes, behavior) || !Object.hasOwn(species, id)) return false;
  const notes = ((h.notes ??= {})[id] ??= []);
  if (notes.includes(behavior)) return false;
  notes.push(behavior);
  if (!h.seen.includes(id)) h.seen.push(id);
  return true;
}

export function observe(p, h, wilds, sea) {
  const last = p.observation;
  p.observation = null;
  if (!p.sneaking || p.speed > 0.3 || p.safe || !p.partner.hp || p.hunt || p.target || p.duel) return;
  let target,
    range = 18;
  for (const w of wilds) {
    if (
      !w.home ||
      w.hidden ||
      w.owner ||
      !w.hp ||
      w.altitude > 0.15 ||
      (w.behavior !== 'feed' && w.behavior !== 'sleep' && w.behavior !== 'drinking') ||
      (species[w.species].rank === 3 && !h.tuned) ||
      h.notes?.[w.species]?.includes(w.behavior === 'drinking' ? 'feed' : w.behavior)
    )
      continue;
    const d = distance(p, w);
    if (d > range || (w.x - p.x) * Math.sin(p.yaw) + (p.z - w.z) * Math.cos(p.yaw) < d * 0.5 || !clearLine(p, w, sea))
      continue;
    target = w;
    range = d;
  }
  if (!target) return;
  const { id, species: sp } = target;
  const behavior = target.behavior === 'drinking' ? 'feed' : target.behavior;
  const ticks = last?.id === id && last.behavior === behavior ? last.ticks + 1 : 1;
  if (ticks < studyTicks) {
    p.observation = { id, behavior, ticks };
    return;
  }
  if (record(p, h, sp, behavior)) return species[sp].name + ' · ' + noteTypes[behavior] + ' noted · Easier seal';
}

// A carried sample is the only part of a report that can be lost.
export function fileReports(h, p) {
  for (const a of p.samples || []) if (!h.samples.includes(a)) h.samples.push(a);
  p.samples = [];
  const completed = h.samples.filter((a) => !h.reports.includes(a) && reportSteps(h, p, a).every(([ok]) => ok));
  const training = learning(h);
  h.reports.push(...completed);
  if (training && !learning(h)) issueClearance(h, p);
  if (completed.includes(h.route)) h.route = null;
  return completed.length;
}
