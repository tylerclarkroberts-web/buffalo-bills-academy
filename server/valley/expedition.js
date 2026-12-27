import { randomStream, regions, region, distance, LIMIT, plots, rimDistance } from './land.js';
import { fieldReward } from './traces.js';
import { species, materials, completed, undergrowth, deepStrata, legendaryTitans, isLegendaryTitan, isTunedAnomaly } from './catalog.js';

// The valley enlarges everything. These are field measurements of the game
// animals, not estimates of the size of the fossils they were based on.
const lengths = {
  archaea: 182, megamonodontium: 153, douglassarachne: 135, sirenobethylus: 141,
  deinocroton: 86, meganeuropsis: 244, pambdelurion: 263,
  sanctacaris: 138, pterygotus: 326, clatrotitan: 258, coxoplectoptera: 129,
  hurdia: 214, hibbertopterus: 298, brontoscorpio: 242,
  dynastes: 420, goliathscorpio: 445, acidpulex: 485,
  arthropleura: 292,
  jaekelopterus: 314,
  anomalocaris: 268,
  aegirocassis: 306,
  isotelus: 175,
  mazoscolopendra: 258,
  euphoberia: 241,
  meganeura: 186,
  rhyniella: 52,
  darwinylus: 74,
  pseudopulex: 63,
  gigatitan: 192,
  mesophyletis: 72,
};
const natures = ['Nosy', 'Watchful', 'Sleepy', 'Devoted'];
const marks = ['Ivory freckles', 'Old scar', 'Copper brow'];
const patterns = ['Tiger bars', 'Porcelain spots', 'Jade stripes', 'Split shell', 'Ember rings', 'Moon veins'];
const fieldId = (id) => typeof id === 'string' && /^[A-Z0-9]{5}$/.test(id);
export const sizeName = (a) =>
  a?.scale >= 190 ? 'Colossal' : a?.giant ? 'Giant' : a?.scale >= 124 ? 'Large' : a?.scale <= 76 ? 'Tiny' : '';
export const dyes = [
  ['Canvas', 0],
  ['Amber', 1],
  ['Lagoon', 5],
  ['Rift', 12],
  ['Ghost', 0],
  ['Blackthorn', 0],
  ['Obsidian', 0],
  ['Acid-Etched', 0],
];
export const canUseDye = (h, i) =>
  Number.isInteger(i) && !!dyes[i] && (i === 4 ? !!fieldReward(h) : i === 5 ? completed(h.book, undergrowth) : i === 6 ? completed(h.book, deepStrata) : i === 7 ? completed(h.book, legendaryTitans) : h.book.length >= dyes[i][1]);
function stream(seed) {
  let hash = 2166136261;
  for (const c of seed) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  return randomStream(hash >>> 0);
}
export function individual(id, seed) {
  const rng = stream('field/' + seed);
  // Keep the original giant roll. One in four giants outgrows even the old record book.
  const size = rng();
  const giant = size < 1 / 512;
  const scale = Math.round(
    size < 1 / 2048
      ? 190 + 25 * rng()
      : giant
        ? 147 + 18 * rng()
        : size < 0.068
          ? 124 + 17 * rng()
          : size > 0.95
            ? 62 + 14 * rng()
            : 78 + 22 * (rng() + rng())
  );
  const cm = Math.round(((lengths[id] || 113) * scale) / 100);
  const grams = Math.round((0.006 + rng() * 0.005) * cm ** 3);
  const trait = natures[Math.floor(rng() * natures.length)];
  const tint = Math.floor(rng() * 7) - 3;
  const pattern = rng();
  const mark =
    pattern < 0.24
      ? marks[Math.floor(rng() * marks.length)]
      : pattern < 0.25
        ? 'Moon veins'
        : pattern < 0.45 || giant
          ? patterns[Math.floor(rng() * (patterns.length - 1))]
          : undefined;
  const code = Math.floor(rng() * 36 ** 5)
    .toString(36)
    .toUpperCase()
    .padStart(5, '0');
  return { cm, grams, scale, trait, tint, code, ...(mark ? { mark } : {}), ...(giant ? { giant } : {}) };
}
export function appearance(a) {
  if (!a) return;
  return {
    scale: a.scale,
    tint: a.tint,
    ...(a.code ? { code: a.code } : {}),
    ...(a.mark ? { mark: a.mark } : {}),
    ...(a.giant ? { giant: true } : {}),
  };
}
export function provenance(w, p, t) {
  return {
    ...w.specimen,
    discoverer: p.name,
    area: region(w.x, w.z),
    location: regions[region(w.x, w.z)],
    caught: Math.round(t * 1000),
  };
}
export function validSpecimen(a) {
  return (
    a == null ||
    (!!a &&
      [a.cm, a.grams, a.scale, a.tint, a.caught].every(Number.isFinite) &&
      a.scale >= 62 &&
      a.scale <= 215 &&
      (a.code === undefined || fieldId(a.code)) &&
      natures.includes(a.trait) &&
      (!a.mark || marks.includes(a.mark) || patterns.includes(a.mark)) &&
      typeof a.discoverer === 'string' &&
      Number.isInteger(a.area) &&
      !!regions[a.area])
  );
}
function validPoint(m) {
  return [m.x, m.z].every((v) => Number.isFinite(v) && Math.abs(v) <= LIMIT);
}
export function validCollection(h) {
  return (
    (h.sightings == null ||
      (typeof h.sightings === 'object' &&
        !Array.isArray(h.sightings) &&
        Object.entries(h.sightings).every(
          ([id, a]) =>
            Object.hasOwn(species, id) &&
            a &&
            fieldId(a.code) &&
            Number.isInteger(a.cm) &&
            a.cm > 0 &&
            !!regions[a.area] &&
            Number.isInteger(a.area) &&
            Number.isInteger(a.scale) &&
            a.scale >= 62 &&
            a.scale <= 215 &&
            (!a.mark || marks.includes(a.mark) || patterns.includes(a.mark))
        ))) &&
    (h.waypoint == null || (validPoint(h.waypoint) && h.waypoint.label === 'My marker')) &&
    (h.canvas == null || (Number.isInteger(h.canvas) && !!dyes[h.canvas] && (h.canvas < 4 || (Array.isArray(h.book) && canUseDye(h, h.canvas))))) &&
    (h.site == null || (Number.isInteger(h.site) && !!plots[h.site])) &&
    (h.lastTrip == null ||
      (Array.isArray(h.lastTrip.names) &&
        h.lastTrip.names.every((name) => typeof name === 'string') &&
        typeof h.lastTrip.receipt === 'string' &&
        typeof h.lastTrip.supplies === 'string' &&
        Number.isFinite(h.lastTrip.at))) &&
    (h.records == null ||
      (typeof h.records === 'object' &&
        !Array.isArray(h.records) &&
        Object.entries(h.records).every(([k, a]) => Object.hasOwn(species, k) && a && validSpecimen(a))))
  );
}
// One page per species. Inspecting a stranger never erases a larger field sighting.
export function rememberSpecimen(h, w) {
  const a = w.specimen;
  if (!a?.code || h.sightings?.[w.species]?.cm >= a.cm) return false;
  const best = { ...appearance(a), cm: a.cm, area: region(w.x, w.z) };
  (h.sightings ??= {})[w.species] = best;
  return true;
}
export function tally(p) {
  return materials
    .filter((k) => p.items[k])
    .map((k) => p.items[k] + ' ' + k)
    .concat(p.acid ? ['First Acid'] : [])
    .join(' · ');
}
// Only called after a successful Barn receipt, including checkpoint recovery.
export function logReturn(h, p, t, receipt) {
  const first = !h.book.length && !!p.haul.length;
  const names = [];
  for (const c of p.haul) {
    const a = c.specimen,
      id = c.species;
    names.push((sizeName(a) ? sizeName(a) + ' ' : '') + species[id].name);
    h.display ??= id;
    if (a && (!h.records?.[id] || a.cm > h.records[id].cm)) {
      h.records = { ...h.records, [id]: { ...a, shiny: !!c.shiny } };
    }
  }
  h.lastTrip = { at: t, first, names, supplies: tally(p), receipt: receipt || 'Home.' };
  if (names.length) p.partner.joyUntil = t + 5;
}
// Only the species and measured length go on the public trophy shelf.
export function trophy(h) {
  let best;
  for (const id of h.book) {
    if (
      !best ||
      species[id].rank > species[best].rank ||
      (species[id].rank === species[best].rank && (h.records?.[id]?.cm || 0) > (h.records?.[best]?.cm || 0))
    )
      best = id;
  }
  if (best) return { species: best, cm: h.records?.[best]?.cm };
}
export function exhibits(h) {
  if (!h.book.length) return [];
  const pens = h.layout.filter((o) => o.kind === 'pen').length;
  const ordered = h.book
    .slice()
    .sort((a, b) => species[b].rank - species[a].rank || (h.records?.[b]?.cm || 0) - (h.records?.[a]?.cm || 0));
  return [...new Set([h.display, ...ordered].filter(Boolean))].slice(0, Math.max(1, Math.min(3, pens))).map((id) => {
    const a = h.records?.[id];
    const specimen = a && { ...appearance(a), cm: a.cm, grams: a.grams, trait: a.trait };
    return { species: id, shiny: a?.shiny, specimen };
  });
}

export function campAction(h, p, m, t, note) {
  const b = p.partner;
  switch (m.act) {
    case 'waypoint':
      if (m.clear === true) h.waypoint = null;
      else if (validPoint(m) && rimDistance(Math.round(m.x), Math.round(m.z)) >= 0) {
        h.waypoint = { x: Math.round(m.x), z: Math.round(m.z), label: 'My marker' };
        h.followCase = false;
      } else return false;
      note(h.waypoint ? 'Marked on your map.' : 'Marker cleared.');
      return true;
    case 'canvas':
      if (!p.safe || !canUseDye(h, m.color)) return false;
      h.canvas = m.color;
      return true;
    case 'cook':
      if (!p.safe || p.duel || p.meal > t) return false;
      if (!h.stock.wood || !h.stock.resin) return false;
      h.stock.wood--;
      h.stock.resin--;
      p.meal = t + 600;
      note('Resin toast · Tracks stay lit 6s longer for ten minutes.');
      return true;
    case 'wave':
    case 'sit':
      if (!p.safe || p.duel || p.speed > 0.1 || p.dodge > 0) return false;
      p.heading = p.yaw;
      p.gesture = m.act === 'sit' && p.gesture === 'sit' ? null : m.act;
      p.waveUntil = t + 2.4;
      return true;
    case 'pet':
    case 'feed':
      if (!b.hp || p.hunt || p.target || p.duel || p.timers.care > t) return false;
      if (m.act === 'feed' && !p.safe) return false;
      if (distance(p, b) > 4) {
        note('Call ' + b.name + ' closer.');
        return true;
      }
      p.timers.care = t + 3;
      if (m.act === 'feed') b.feedUntil = t + 3;
      else b.joyUntil = t + 2;
      note(
        b.name +
          (m.act === 'feed'
            ? ' ate the emergency biscuit.'
            : {
                Nosy: ' checked your pockets.',
                Watchful: ' kept one eye open.',
                Sleepy: ' leaned in. All the way.',
                Devoted: ' has decided you can stay.',
              }[b.trait])
      );
      return true;
    default:
      return false;
  }
}

// Only curiosity can move a pet away from heel, never into a fight. Recheck
// infrequently, and only use clues that this player can actually see.
export function companion(p, h, wilds, t, clue) {
  const b = p.partner;
  if (p.hunt || p.duel || p.target) return;
  if (b.feedUntil > t) b.behavior = 'feed';
  else if (b.joyUntil > t) b.behavior = 'joy';
  else if (b.called > t) return;
  else if (p.safe) {
    const tent = plots[p.slot];
    if (distance(p, tent) > 7 || p.speed > 0.2) p.restAt = t;
    else if (t - (p.restAt ??= t) > (b.trait === 'Sleepy' ? 2 : 6)) {
      const bed = { x: tent.x - 2.3, z: tent.z + 1.5 };
      if (distance(b, bed) < 0.55) b.behavior = 'sleep';
      return bed;
    }
  } else if (p.speed < 5 && !p.sneaking) {
    if (!(p.senseAt > t)) {
      p.senseAt = t + 0.5;
      const threat = wilds.find(
        (w) =>
          w.home &&
          !w.hidden &&
          w.hp > 0 &&
          (species[w.species].rank === 2 || isLegendaryTitan(w.species) || (isTunedAnomaly(w.species) && h.tuned)) &&
          distance(p, w) < (b.trait === 'Watchful' ? 36 : 24)
      );
      const sign = threat ? null : clue();
      p.interest = threat
        ? { x: threat.x, z: threat.z, alert: true }
        : sign && distance(p, sign) < (b.trait === 'Nosy' ? 15 : 10)
          ? { x: sign.x, z: sign.z }
          : null;
    }
    const a = p.interest;
    if (!a) return;
    b.behavior = a.alert ? 'alert' : 'lured';
    const reach = a.alert || b.trait === 'Devoted' ? 1.25 : 3.6;
    const k = Math.min(1, reach / Math.max(0.01, distance(p, a)));
    return { x: p.x + (a.x - p.x) * k, z: p.z + (a.z - p.z) * k, look: a };
  }
}
