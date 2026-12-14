// Short-lived encounters have no owner, damage or loot. An interested
// miner, an active claim or the smell of bait takes priority on every tick.
import { blocked, clearLine, distance, inCamp } from './land.js';
import { species } from './catalog.js';
import { Sightings } from './sightings.js';
import { temperament, baitFor } from './instinct.js';

// Cohorts share a feeding circuit, leaving the remaining individuals in
// each region on their original scattered routes. Never move existing homes.
const clearings = {
  arthropleura: [-96, 80],
  mesophyletis: [544, 592],
  euphoberia: [-582, 581],
  marrella: [-539, -525],
  rhyniella: [535, -537],
};
export function herdSite(w) {
  const site = clearings[w.species];
  const lane = Number(w.id.split('-')[1]) - 4;
  if (!site || Math.abs(lane) > 1) return;
  return [site[0] - lane * 2.6, site[1] + lane * 3.7];
}

const busy = (w) =>
  !w.home ||
  w.hidden ||
  w.boot ||
  w.owner ||
  w.contest ||
  w.aim ||
  w.aggro ||
  w.ready ||
  !w.hp ||
  w.altitude > 0.15 ||
  ['lured', 'alert', 'defend', 'stalk', 'flee', 'shelter'].includes(w.behavior);

function toward(w, goal, walk, speed, stop) {
  w.yaw = Math.atan2(goal.x - w.x, w.z - goal.z);
  const { x, z } = w;
  walk(w, goal, speed, stop);
  if (inCamp(w) || (distance(w, w.home) > 30 && distance(w, w.home) >= distance({ x, z }, w.home)))
    Object.assign(w, { x, z });
}

function forage(w, t, sea, walk) {
  const site = herdSite(w);
  if (!site || distance(w.home, { x: site[0], z: site[1] }) > 1) return false;
  const leg = Math.floor(t / 12) % 4;
  const dest = { x: w.home.x + [-8, 7, 8, -6][leg], z: w.home.z + [-3, -4, 4, 4][leg] };
  if (blocked(dest.x, dest.z, false, sea)) return false;
  const feeding = distance(w, dest) < 0.8;
  w.behavior = feeding ? 'feed' : 'herd';
  if (!feeding) toward(w, dest, walk, 2.35 + 0.2 * Math.sin(t + w.rhythm), 0.45);
  return true;
}

export class Ecology {
  sightings = new Sightings();
  pairs = new Map();
  scraps = new Map();

  // Refresh neighbours once a second, only in occupied patches. Limit
  // pursuits to part of each cycle so the same prey has time to rest.
  survey(wilds, players, t, sky) {
    const tick = Math.floor(t);
    if (tick === this.tick) return;
    this.tick = tick;
    this.pairs.clear();
    for (const [id, meal] of this.scraps) if (t >= meal.until) this.scraps.delete(id);
    const local = wilds.filter(
      (w) =>
        !busy(w) &&
        species[w.species].rank < 3 &&
        players.some((p) => distance(p, w) < 90) &&
        !players.some((p) => p.target === w.id)
    );
    const eligible = local.filter((w) => {
      if (this.sightings.roles.has(w)) return false;
      if (w.behavior === 'feed') {
        if (temperament(w.species) !== 'shy')
          this.scraps.set(w.id, { x: w.x, z: w.z, until: t + 18, bait: baitFor(w.species) });
        return false;
      }
      return w.behavior !== 'sleep' && (sky.event !== 'Migration' || !herdSite(w));
    });
    this.sightings.plan(eligible, players, t, sky);
    const free = eligible.filter((w) => !this.sightings.roles.has(w));
    for (const w of free) {
      if (this.pairs.has(w)) continue;
      const temper = temperament(w.species);
      const predator = temper === 'stalker' || w.species === 'jaekelopterus';
      if (!predator && temper !== 'territorial') continue;
      if ((tick + w.species.length) % 29 >= (predator ? 10 : 7)) continue;
      let other,
        best = predator ? 21 : 11;
      for (const v of free) {
        if (v === w || this.pairs.has(v)) continue;
        if (
          predator
            ? v.species === w.species ||
              species[v.species].rank > species[w.species].rank ||
              temperament(v.species) === 'stalker'
            : temperament(v.species) !== 'territorial'
        )
          continue;
        const d = distance(w, v);
        if (d >= best || !clearLine(w, v, sky.sea)) continue;
        other = v;
        best = d;
      }
      if (other) {
        this.pairs.set(w, { other, action: predator ? 'chase' : 'spar' });
        this.pairs.set(other, { other: w, action: predator ? 'scatter' : 'spar' });
      }
    }
  }

  roam(w, t, sky, walk, profile) {
    if (w.boot || w.owner || w.contest || w.aim || w.aggro) return false;
    if (
      profile &&
      (sky.volcanic > 0.34 || (sky.gale > 0.87 && w.species !== 'cascoplecia')) &&
      (t + w.rhythm) % 44 < 26
    ) {
      w.behavior = 'shelter';
      return true;
    }
    if (sky.event === 'Migration' && forage(w, t, sky.sea, walk)) return true;
    if (this.sightings.roles.has(w)) {
      this.sightings.play(w, t, (goal, speed, stop) => toward(w, goal, walk, speed, stop));
      return true;
    }
    const pair = this.pairs.get(w);
    if (pair && !busy(pair.other) && !profile && !['sleep', 'feed'].includes(pair.other.behavior)) {
      const { other, action } = pair;
      const d = distance(w, other);
      if (d < 24) {
        w.behavior = action;
        if (action === 'scatter') {
          const angle = Math.atan2(w.x - other.x, w.z - other.z) + 0.72 * Math.sin(t * 2);
          toward(w, { x: w.x + 3 * Math.sin(angle), z: w.z + 3 * Math.cos(angle) }, walk, 4.9, 0.12);
        } else if (action === 'spar') {
          // Lunge and yield. No aim marker or damage outside a hunt.
          const lead = w.id < other.id ? 1 : -1;
          const beat = Math.sin(t * 3) * lead;
          const k = beat < -0.62 && d < 3 ? -0.6 : 1;
          toward(w, { x: w.x + (other.x - w.x) * k, z: w.z + (other.z - w.z) * k }, walk, 3.1, k > 0 ? 1.65 : 0.1);
          w.yaw = Math.atan2(other.x - w.x, w.z - other.z);
        } else toward(w, other, walk, 4.35, 1.6);
        return true;
      }
    }
    if (profile || temperament(w.species) !== 'shy') return false;
    for (const [id, meal] of this.scraps) {
      if (
        id === w.id ||
        meal.bait !== baitFor(w.species) ||
        meal.until - t > 14 ||
        distance(meal, w.home) > 27 ||
        distance(meal, w) > 16 ||
        !clearLine(w, meal, sky.sea)
      )
        continue;
      w.behavior = distance(meal, w) < 1.6 ? 'feed' : 'scavenge';
      toward(w, meal, walk, 2.6, 1.35);
      return true;
    }
    return false;
  }
}
