import { distance, nearestGround, blocked, inCamp, randomStream } from './land.js';
import { species } from './catalog.js';
import {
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
export function nextSign(h) {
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
      path.push({ ...point, id: 'sign-' + id + '-' + j, speciesId: id, area, kind: 'sign' });
    }
    routes.set(id, path);
  }
  return routes.get(id)[i];
}

export function guideFor(h, p, wilds, sites, supplies, time) {
  const closest = (list) => list.reduce((best, n) => (!best || distance(n, p) < distance(best, p) ? n : best), null);
  const area = h.route;
  if (area != null) {
    if (!h.cards.includes(area)) {
      const card = sites.find((n) => n.kind === 'card' && n.area === area);
      if (card) return { ...card, label: 'Timecard' };
    }
    if (!h.samples.includes(area) && !p.samples?.includes(area)) {
      const sample = closest(supplies[area].filter((n) => !(n.until > time)));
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
      return wildGuide(w, 'Tag a local');
    }
    return { x: 0, z: 0, label: 'File at camp' };
  }
  const sign = nextSign(h);
  if (sign) return { ...sign, label: 'Trail sign' };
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
  const choices = wilds.filter((w) => w.home && !w.hidden && (h.pin ? w.species === h.pin : !species[w.species].rank));
  const wanted = request && closest(choices.filter((w) => w.species === request && !w.owner));
  const untapped = study && closest(choices.filter((w) => !h.tagged.includes(w.species)));
  const w = (first && !h.tagged.length && choices.find((a) => a.boot)) || wanted || untapped || closest(choices);
  if (!w) return null;
  return wildGuide(w, w === wanted ? 'Tag +' + censusReward : w.boot ? 'Boot' : 'Tracks');
}
function wildGuide(w, label) {
  // Rare tracks point to a search area. The last stretch needs eyes or a partner scan.
  const point = species[w.species].rank ? nearestGround(60 * Math.round(w.x / 60), 60 * Math.round(w.z / 60)) : w;
  return {
    x: point.x,
    z: point.z,
    label: species[w.species].rank ? 'Search area' : label,
    species: w.species,
  };
}

// A new discovery or a useful field action keeps the partner on a fresh scent
// for the next twelve stretches of active fieldwork. Repeating a packet adds
// nothing. Loose charge must cross the same camp line as the rest of the haul.
export function evidence(p, bonus = 0) {
  p.fresh = 12;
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
  if (work.seconds < 12) return;
  work.seconds = 0;
  if (!activeHunt && distance(work, p) < 17) return;
  work.x = p.x;
  work.z = p.z;
  p.charge = (p.charge || 0) + (p.fresh > 0 ? 2 : 1);
  if (p.fresh > 0) p.fresh--;
}
