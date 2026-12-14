import { distance, nearestGround, blocked, inCamp, randomStream, region, clearLine, deepWater } from './land.js';
import { species } from './catalog.js';
import {
  clues,
  noteTypes,
  noteReward,
  studyTicks,
  signsNeeded,
  trailSize,
  price,
  balance,
  requestedTag,
  censusReward,
  localTag,
  surveyReward,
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
    if (!blocked(x, z) && !inCamp({ x, z })) return { x, z };
  }
  return { x: anchors[area][0], z: anchors[area][1] };
}

// A numbered sign belongs to one species and one personal notebook. Caching
// the terrain probes here keeps them off the 10 Hz snapshot path.
const routes = new Map();
const kinds = Object.keys(clues);
const bearing = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);

// One optional, local lead per census request. The sign stays put as the
// animal wanders. A new spawn has a new home and invalidates old waypoints.
const leads = new WeakMap();
function censusSign(h, p, wilds) {
  if (!p || !wilds || (!h.pin && (p.haul.length || balance(h, p) >= price(h, 'hallucinochrysa')))) return;
  const id = requestedTag(h);
  if (!id || h.lead === id || (h.pin && h.pin !== id)) return;
  const w = wilds.find((a) => a.home && !a.hidden && !a.owner && a.species === id);
  if (!w) return;
  const n = h.census || 0,
    area = species[id].area;
  const home = w.home;
  if (!leads.has(home)) {
    let spot = home;
    for (let j = 0; j < 16; j++) {
      const a = Math.atan2(-home.z, -home.x) + j * 2.4;
      const x = home.x + 28 * Math.cos(a),
        z = home.z + 28 * Math.sin(a);
      if (region(x, z) === area && !inCamp({ x, z }) && !blocked(x, z) && clearLine(home, { x, z })) {
        spot = { x, z };
        break;
      }
    }
    leads.set(home, { x: spot.x, z: spot.z, yaw: bearing(spot, home) });
  }
  return {
    ...leads.get(home),
    id: 'lead-' + n + '-' + w.id,
    area,
    kind: 'sign',
    speciesId: id,
    clue: kinds[n % kinds.length],
    census: true,
  };
}
export function nextSign(h, p, wilds, sea = 0) {
  const sign = routeSign(h, p, wilds);
  // Wash clues onto a reachable bank without moving the cached route.
  if (!sign || !deepWater(sign.x, sign.z, sea)) return sign;
  return { ...sign, ...nearestGround(sign.x, sign.z, sea) };
}
function routeSign(h, p, wilds) {
  if (h.route != null) return;
  if (!h.pin || !species[h.pin]?.rank) return censusSign(h, p, wilds);
  const id = h.pin;
  if (!id || !Object.hasOwn(species, id)) return;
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
  const area = h.route;
  if (area != null) {
    if (!h.cards.includes(area)) {
      const card = sites.find((n) => n.kind === 'card' && n.area === area);
      if (card) return { ...card, label: 'Timecard' };
    }
    if (!h.samples.includes(area) && !p.samples?.includes(area)) {
      const sample = closest(supplies[area].filter((n) => !(n.until > time) && !deepWater(n.x, n.z, sea)));
      if (sample) return { id: sample.id, x: sample.x, z: sample.z, label: 'Sample' };
    }
    if (!localTag(h, area)) {
      const w = closest(
        wilds.filter(
          (w) =>
            w.home &&
            !w.hidden &&
            !w.owner &&
            species[w.species].area === area &&
            species[w.species].rank === (area === 3 ? 2 : 0)
        )
      );
      if (!w) return null;
      return wildGuide(w, 'Tag a local', false, sea);
    }
    return { x: 0, z: 0, label: 'File at camp' };
  }
  const sign = nextSign(h, p, wilds, sea);
  if (sign) return { ...sign, label: clues[sign.clue] };
  if (!h.pin && p.haul.length) return null;
  const study = !h.pin && balance(h, p) < price(h, 'hallucinochrysa');
  const request = study && requestedTag(h);
  if (!h.pin && h.book.length && !study) return null;
  const first = !h.pin && !h.book.length && h.tagged.length < 3;
  if (!h.pin && !first && !h.book.length) {
    const goal =
      h.cards.length < 2
        ? closest(sites.filter((n) => n.kind === 'card' && !h.cards.includes(n.area)))
        : h.areas.length < 3
          ? closest(sites.filter((n) => n.kind === 'gate' && !h.areas.includes(n.area)))
          : null;
    if (goal) return { x: goal.x, z: goal.z, label: goal.kind === 'card' ? 'Timecard' : 'New region' };
  }
  // The guide points to a hunt the miner can start. Rivals remain visible
  // in the field for players who deliberately choose to contest a claim.
  const choices = wilds.filter(
    (w) => w.home && !w.hidden && !w.owner && (h.pin ? w.species === h.pin : !species[w.species].rank)
  );
  const wanted = (request || (h.pin && h.pin === h.lead)) && choices.find((w) => w.species === (request || h.pin));
  const untapped = study && closest(choices.filter((w) => !h.tagged.includes(w.species)));
  const w = (first && !h.tagged.length && choices.find((a) => a.boot)) || wanted || untapped || closest(choices);
  if (!w) return null;
  return wildGuide(w, w === wanted ? 'Tag +' + censusReward : w.boot ? 'Boot' : 'Tracks', !!wanted, sea);
}
function wildGuide(w, label, search, sea) {
  // Rare tracks point to a search area. The last stretch needs eyes or a partner scan.
  const point =
    species[w.species].rank || search ? nearestGround(60 * Math.round(w.x / 60), 60 * Math.round(w.z / 60), sea) : w;
  return {
    x: point.x,
    z: point.z,
    label: species[w.species].rank ? 'Search area' : label,
    species: w.species,
  };
}

// Research survives a failed trip. The charge for it travels in the pack.
export function record(p, h, id, behavior) {
  if (!Object.hasOwn(noteTypes, behavior) || !Object.hasOwn(species, id)) return false;
  const notes = ((h.notes ??= {})[id] ??= []);
  if (notes.includes(behavior)) return false;
  notes.push(behavior);
  if (!h.seen.includes(id)) h.seen.push(id);
  evidence(p, noteReward);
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
      (w.behavior !== 'feed' && w.behavior !== 'sleep') ||
      (species[w.species].rank === 3 && !h.tuned) ||
      h.notes?.[w.species]?.includes(w.behavior)
    )
      continue;
    const d = distance(p, w);
    if (d > range || (w.x - p.x) * Math.sin(p.yaw) + (p.z - w.z) * Math.cos(p.yaw) < d * 0.5 || !clearLine(p, w, sea))
      continue;
    target = w;
    range = d;
  }
  if (!target) return;
  const { id, behavior, species: sp } = target;
  const ticks = last?.id === id && last.behavior === behavior ? last.ticks + 1 : 1;
  if (ticks < studyTicks) {
    p.observation = { id, behavior, ticks };
    return;
  }
  if (record(p, h, sp, behavior))
    return species[sp].name + ' · ' + noteTypes[behavior] + ' +' + noteReward + ' · See Log';
}

// A new discovery or a useful field action keeps the partner on a fresh scent
// for the next four stretches of active fieldwork. Repeating a packet adds
// nothing. Loose charge must cross the same camp line as the rest of the haul.
export function evidence(p, bonus = 0) {
  p.fresh = 4;
  p.charge = (p.charge || 0) + bonus;
}
// A specimen can be released. The report needs its identification, the
// inspector’s account and an actual sample brought back from that region.
export function fileReports(h, p) {
  for (const a of p.samples || []) if (!h.samples.includes(a)) h.samples.push(a);
  p.samples = [];
  const completed = h.samples.filter((a) => !h.reports.includes(a) && h.cards.includes(a) && localTag(h, a));
  h.reports.push(...completed);
  if (completed.includes(h.route)) h.route = null;
  const award = completed.length * surveyReward;
  h.charge += award;
  return award;
}
export function survey(p) {
  // Called once per simulation second for online miners only. No offline time,
  // wall pushing, camp circuits, tiny loops, or movement messages without travel.
  if (p.safe || !p.partner.hp) {
    p.survey = null;
    return;
  }
  const work = (p.survey ??= { x: p.x, z: p.z, seconds: 0 });
  const activeHunt = p.hunt && (p.dodge || p.partner.guard || p.partner.skill || p.partner.attack);
  if (!activeHunt && !(p.speed >= 1)) return;
  work.seconds++;
  if (work.seconds < 36) return;
  work.seconds = 0;
  if (!activeHunt && distance(work, p) < 17) return;
  work.x = p.x;
  work.z = p.z;
  p.charge = (p.charge || 0) + (p.fresh > 0 ? 2 : 1);
  if (p.fresh > 0) p.fresh--;
}
