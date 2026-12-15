// Short-lived encounters have no owner, damage or loot. An interested
// miner, an active claim or the smell of bait takes priority on every tick.
import { blocked, clearLine, distance, inCamp } from './land.js';
import { species } from './catalog.js';
import { Sightings } from './sightings.js';
import { temperament, baitFor } from './instinct.js';
import { circuit, herdSite } from './territories.js';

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
  ['lured', 'alert', 'defend', 'stalk', 'prowl', 'flee', 'shelter'].includes(w.behavior);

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
  const [dx, dz] = circuit[Math.floor(t / 12) % circuit.length];
  const dest = { x: w.home.x + dx, z: w.home.z + dz };
  if (blocked(dest.x, dest.z, false, sea)) return false;
  const feeding = distance(w, dest) < 0.8;
  w.behavior = feeding ? 'feed' : 'herd';
  if (!feeding) toward(w, dest, walk, 2.35 + 0.2 * Math.sin(t + w.rhythm), 0.45);
  return true;
}

export class Ecology {
  sightings = new Sightings((w, t) => {
    // A successful fish catch or small-prey ambush holds the hunter for
    // another observation window. Interrupted displays never count.
    this.eating.set(w, { x: w.x, z: w.z, home: w.home, until: t + 5 });
  });
  pairs = new Map();
  scraps = new Map();
  eating = new Map();
  startled = new Map();
  raids = new Map();

  feeding(w, t) {
    const meal = this.eating.get(w);
    return !!meal && meal.home === w.home && meal.until > t && distance(w, meal) <= 2.5;
  }

  // A cornered animal slips away, leaving its outer casing to the hunter.
  // Brood raiders can instead eat an actual clutch before the hatch. Both
  // events buy a quiet observation window, then draw scavengers to the site.
  dine(w, site, t, kind) {
    const { x, z } = site;
    this.eating.set(w, { x, z, home: w.home, until: t + 7 });
    this.scraps.set(w.id, { x, z, kind, until: t + 29, bait: baitFor(w.species) });
    w.behavior = 'feed';
    w.yaw = Math.atan2(x - w.x, w.z - z);
  }

  finish(t, players, sea) {
    this.sightings.finish(t, players, sea);
    // Both animals must have completed a pursuit tick uncontested. Check
    // this after the whole herd moves so array order cannot decide a meal.
    for (const [w, { action, other }] of this.pairs) {
      if (action !== 'chase' || w.behavior !== 'chase' || other.behavior !== 'scatter') continue;
      if (busy(w) || busy(other) || players.some((p) => p.target === w.id || p.target === other.id)) continue;
      if (distance(w, other) > 2.1 || !clearLine(w, other, sea)) continue;
      this.dine(w, other, t, 'molt');
      this.startled.set(other, { home: other.home, until: t + 11 });
      this.pairs.delete(w);
      this.pairs.delete(other);
    }
  }

  remains(p, t) {
    const sites = [];
    for (const meal of this.scraps.values()) {
      if (meal.kind && meal.kind !== 'carrion' && meal.until > t && distance(p, meal) < 55) sites.push({ kind: meal.kind, x: meal.x, z: meal.z });
    }
    return sites;
  }

  // Use the existing foraging rules. Put out one tiny scrap at a time
  // so a body can't hold every scavenger there or outrank an active hunt.
  scavenge(sites, t) {
    for (const site of sites) {
      const age = Math.floor(t - site.at);
      if (age < 8 || age % 35 !== 8 || site.water || site.until - t < 25) continue;
      this.scraps.set(site.id, { x: site.x, z: site.z, kind: 'carrion', until: t + 21 });
    }
  }

  // Refresh neighbours once a second, only in occupied patches. Limit
  // pursuits to part of each cycle so the same prey has time to rest.
  survey(wilds, players, t, sky, skyAt) {
    const tick = Math.floor(t);
    if (tick === this.tick) return;
    this.tick = tick;
    this.pairs.clear();
    this.raids.clear();
    for (const map of [this.eating, this.startled])
      for (const [w, state] of map)
        if (w.home !== state.home || t >= state.until || w.owner || w.hidden || players.some((p) => p.target === w.id))
          map.delete(w);
    for (const [id, meal] of this.scraps) if (t >= meal.until) this.scraps.delete(id);
    const local = wilds.filter(
      (w) =>
        !busy(w) &&
        species[w.species].rank < 3 &&
        players.some((p) => distance(p, w) < 90) &&
        !players.some((p) => p.target === w.id)
    );
    const eligible = local.filter((w) => {
      if (this.sightings.roles.has(w) || this.feeding(w, t) || this.startled.has(w)) return false;
      if (w.behavior === 'feed') {
        if (temperament(w.species) !== 'shy' && !this.scraps.get(w.id)?.kind)
          this.scraps.set(w.id, { x: w.x, z: w.z, until: t + 18, bait: baitFor(w.species) });
        return false;
      }
      return w.behavior !== 'sleep' && (sky.event !== 'Migration' || !herdSite(w));
    });
    // Clutches are edible only during incubation, before the hatch animation.
    for (const w of eligible) {
      if (temperament(w.species) !== 'stalker' || w.altitude != null) continue;
      const nest = this.sightings.broods.find(
        (b) => t - b.start < 9 && distance(b, w) <= 21 && distance(b, w.home) < 28 && clearLine(w, b, sky.sea)
      );
      if (nest) this.raids.set(w, nest);
    }
    const free = eligible.filter((w) => !this.raids.has(w));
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
    this.sightings.plan(
      free.filter((w) => !this.pairs.has(w)),
      players,
      t,
      sky,
      skyAt
    );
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
    if (this.feeding(w, t)) {
      w.behavior = 'feed';
      return true;
    }
    const alarm = this.startled.get(w);
    if (alarm?.until > t && alarm.home === w.home) {
      const home = w.refuge || w.home;
      w.behavior = distance(w, home) < 1.2 ? 'shelter' : 'scatter';
      toward(w, home, walk, 5.2, 0.75);
      return true;
    }
    if (sky.event === 'Migration' && forage(w, t, sky.sea, walk)) return true;
    const eggs = this.raids.get(w);
    if (eggs && t - eggs.start < 9 && this.sightings.broods.includes(eggs)) {
      w.behavior = 'raid';
      toward(w, eggs, walk, 3.4, 1.2);
      if (distance(w, eggs) <= 1.55 && clearLine(w, eggs, sky.sea)) {
        this.sightings.broods.splice(this.sightings.broods.indexOf(eggs), 1);
        this.dine(w, eggs, t, 'shells');
      }
      return true;
    }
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
        } else toward(w, other, walk, d < 8 ? 6.7 : 5.3, 1.55);
        return true;
      }
    }
    if (profile || temperament(w.species) !== 'shy') return false;
    for (const [id, meal] of this.scraps) {
      if (
        id === w.id ||
        meal.until <= t ||
        (!meal.kind && meal.bait !== baitFor(w.species)) ||
        meal.until - t > (meal.kind ? 22 : 14) ||
        distance(meal, w.home) > 27 ||
        distance(meal, w) > 16 ||
        !clearLine(w, meal, sky.sea)
      )
        continue;
      w.behavior = distance(meal, w) < 1.6 ? 'feed' : 'scavenge';
      toward(w, meal, walk, 2.6, 1.35);
      if (w.behavior === 'feed' && meal.kind) {
        this.eating.set(w, { ...meal, home: w.home, until: t + 5 });
        this.scraps.delete(id);
      }
      return true;
    }
    return false;
  }
}
