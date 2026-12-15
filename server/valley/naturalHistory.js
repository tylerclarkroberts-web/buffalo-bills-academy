import { clearLine, distance } from './land.js';

// Private field notes, deliberately outside the hunt roster. A marker only
// guides the miner. Observation uses the same world coordinates without it.
export const historySites = [
  {
    id: 'burmaculex', x: -71, z: 102,
    lead: 'A whine in the reeds', when: 'Rain or mist',
    name: 'Burmaculex', note: 'The swarm got quiet. I should’ve been more worried about that.',
  },
  {
    id: 'campanile', x: -111, z: 301,
    lead: 'A silver trail along the beach',
    name: 'Campanile', note: 'One giant snail, six yards of tracks. The whole beach shines.',
  },
  {
    id: 'manipulator', x: -495, z: 275,
    lead: 'Long arms in the flowers',
    name: 'Manipulator', note: 'Went right for my face. Took a petal instead.',
  },
  {
    id: 'aptenoperissus', x: 490, z: 158,
    lead: 'Something ticking inside amber',
    name: 'Aptenoperissus', note: 'A wingless wasp kicked straight through the resin.',
  },
  {
    id: 'platyceramus', x: -105, z: -511,
    lead: 'A row of shell ridges', when: 'Low tide',
    name: 'Platyceramus', note: 'Seven clams slammed shut in order, all the way down the beach.',
  },
  {
    id: 'cameroceras', x: -325, z: -184,
    lead: 'A submerged log', when: 'Swim or dive',
    name: 'Cameroceras', note: 'The log turned around. The end facing me had tentacles.',
  },
  {
    id: 'nursery', x: 130, z: 120,
    lead: 'Dew on a hollow trunk', when: 'After dark · Lamp on', seconds: 6,
    name: 'The Nursery', note: 'Lagonomegopidae. The dew blinked. She tucked all that dew under her chin.',
  },
  {
    id: 'tracks', x: -211, z: -188,
    lead: '“Spider. Bigger than Dale.” — Inspector',
    name: 'Inspector’s sketch', note: 'No silk. Follow the tracks north to the water at low tide.',
  },
  {
    id: 'megarachne', x: -211, z: -210,
    lead: 'Tracks into the water', when: 'Low tide · Stay on the bank', seconds: 6,
    name: 'The Inspector’s Mistake', note: 'Megarachne. Sea scorpion. “You signed out for a spider. This is a different department.” — Foreman',
  },
];

export function validNaturalHistory(h) {
  const entries = h.history;
  return entries === undefined || (
    Array.isArray(entries) &&
    entries.length <= historySites.length &&
    new Set(entries).size === entries.length &&
    entries.every((id) => historySites.some((site) => site.id === id)) &&
    (!entries.includes('megarachne') || entries.includes('tracks'))
  );
}

export function historyWeather(id, sky) {
  if (id === 'nursery') return sky.night;
  if (id === 'megarachne' || id === 'platyceramus') return sky.low;
  if (id === 'burmaculex') return ['mist', 'storm', 'rain', 'drizzle'].includes(sky.weather);
  return true;
}

function watching(p, h, sky, site) {
  const { id } = site;
  if (Math.abs(site.x - p.x) > 14 || Math.abs(site.z - p.z) > 14 || !historyWeather(id, sky)) return false;
  if (id === 'nursery' && !p.lamp) return false;
  if (id === 'megarachne' && !h.history?.includes('tracks')) return false;
  if (id === 'cameroceras' ? !p.swimming : p.swimming) return false;
  const d = distance(p, site);
  const facing = (site.x - p.x) * Math.sin(p.yaw) + (p.z - site.z) * Math.cos(p.yaw);
  return d <= (id === 'tracks' ? 6 : 14) && facing >= d * 0.72 && clearLine(p, site, sky.sea, true);
}

export class NaturalHistory {
  // The private moment ends on movement, a gap in online ticks, or danger.
  // Only a completed observation persists. Nothing here creates a catch ID.
  moments = new WeakMap();

  view(p) {
    return this.moments.get(p)?.event;
  }

  step(p, h, t, sky, hunted) {
    const quiet = !p.safe && !p.target && !p.duel && !p.hunt && !p.hurt && !p.dodge && !hunted && !(p.speed > 0.3);
    const site = quiet && historySites.find((entry) => watching(p, h, sky, entry));
    if (!site) {
      this.moments.delete(p);
      return;
    }
    const { id, seconds = 2 } = site;
    let moment = this.moments.get(p);
    if (id !== moment?.event.id || t - moment.last > 0.15) {
      moment = { event: { id, at: t }, last: t };
      this.moments.set(p, moment);
    }
    moment.last = t;
    if (t - moment.event.at < seconds || h.history?.includes(id)) return;
    (h.history ??= []).push(id);
    if (h.waypoint && distance(h.waypoint, site) < 1) h.waypoint = null;
    return id === 'tracks' ? site.note : site.name + ' · Wildlife note recorded';
  }
}
