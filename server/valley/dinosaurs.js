import { blocked, clearLine, distance, height, inCamp, region } from './land.js';
import { lavaDistance } from './lava.js';
import { dinosaurs, nearbyHide, predator, crossings } from './dinosaurField.js';
import { dinosaurTrails } from './dinosaurTrails.js';

const face = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);
const facing = (a, b) => Math.cos(a.yaw - face(a, b));
const { min, max, cos, sin, abs } = Math;
const herbivores = ['triceratops', 'brachiosaurus', 'parasaurolophus'];
export const rollDinosaur = (roll) =>
  roll < 1 / 8 ? predator : herbivores[Math.min(2, Math.floor(((roll - 1 / 8) * 24) / 7))];
const outdoors = (p) => p.hp > 0 && !p.safe && !p.duel && !inCamp(p);
const noise = (p) => p.running || p.dodge > 0;
const hidden = (p) => p.sneaking && !!nearbyHide(p);

// Search the last known position. A hunter cannot follow a miner through
// a trunk, over a ridge or across a deep channel by reading inputs.
export function sees(a, p, sea) {
  return !hidden(p) && !p.swimming && sightLine(a, p, sea);
}
function sightLine(a, p, sea) {
  if (!clearLine(a, p, sea)) return false;
  const eye = height(a.x, a.z) + 3.8,
    body = height(p.x, p.z) + (p.sneaking ? 0.82 : 1.5);
  const n = Math.ceil(distance(a, p) / 1.5);
  for (let i = 1; i < n; i++) {
    const f = i / n;
    if (height(a.x + (p.x - a.x) * f, a.z + (p.z - a.z) * f) > eye + (body - eye) * f) return false;
  }
  return true;
}

function move(a, b, pace, dt, sea, stop = 0) {
  const space = distance(a, b) - stop;
  if (space <= 0.01) return;
  const bearing = face(a, b);
  const turn = bearing - a.yaw;
  a.yaw += max(-dt * 3.5, min(dt * 3.5, Math.atan2(sin(turn), cos(turn))));
  if (cos(a.yaw - bearing) < 0.65) return;
  const step = min(pace * dt, space);
  const y = height(a.x, a.z);
  for (const shift of [0, 0.42, -0.42, 0.84, -0.84]) {
    const dir = bearing + shift,
      dx = sin(dir),
      dz = -cos(dir);
    const x = a.x + dx * step,
      z = a.z + dz * step;
    if (
      Math.hypot(x, z) < 74 ||
      blocked(x, z, false, sea) ||
      lavaDistance(x, z) < 1.5 ||
      abs(height(x, z) - y) > step * 0.82
    )
      continue;
    if (blocked(x + dz * 0.8, z - dx * 0.8, false, sea) || blocked(x - dz * 0.8, z + dx * 0.8, false, sea)) continue;
    a.x = x;
    a.z = z;
    a.speed = step / dt;
    return;
  }
}

function depart(a, t) {
  a.target = null;
  a.aim = null;
  a.wind = 0;
  a.mode = 'leave';
  a.until = t + 7;
  a.exit = { x: a.x + sin(a.yaw) * 45, z: a.z - cos(a.yaw) * 45 };
}

function patrol(a, t, dt, sea) {
  if (a.mode === 'graze' && t < a.until) return;
  a.mode = 'walk';
  const dest = a.route[a.next];
  move(a, dest, dinosaurs[a.species].pace, dt, sea);
  if (distance(a, dest) < 0.22) {
    if (++a.next >= a.route.length) depart(a, t);
    else if (a.species !== predator) {
      a.mode = 'graze';
      a.until = t + 4 + (a.next % 3) * 2;
    }
  }
  if (t > a.start + 185) depart(a, t);
}

function spot(a, players, sea, busy) {
  let target,
    best = Infinity;
  for (const p of players) {
    if (!outdoors(p) || p.hunt || p.target || p.swimming || busy(p)) continue;
    const d = distance(a, p);
    const reach = noise(p) ? 52 : p.sneaking ? 12 : 36;
    if (d >= best || d > reach || (d > 10 && !noise(p) && facing(a, p) < 0.1) || !sees(a, p, sea)) continue;
    target = p;
    best = d;
  }
  return target;
}

const biteTime = 1.15;
function pursue(a, t, dt, sea, players, rescue, note) {
  const p = a.target;
  if (!players.includes(p) || !outdoors(p) || p.duel || p.hunt) return depart(a, t);
  const d = distance(a, p);
  const lose = () => {
    note(p, 'T. rex lost your trail.');
    depart(a, t);
  };
  if (t > a.deadline || d > 76) return lose();
  if (a.mode === 'bite') {
    a.wind = min(1, (t - a.from) / biteTime);
    if (a.wind < 1) return;
    // A bite belongs to a single miner and commits to one location. A
    // bystander can never be killed by someone else's pursuit or a stale tick.
    if (t - a.from < biteTime + 0.25 && !p.dodge && d < 7 && distance(a.aim, p) <= a.aim.r && sees(a, p, sea)) {
      depart(a, t);
      rescue(p, a.id);
      return;
    }
    a.mode = 'chase';
    a.wind = 0;
    a.aim = null;
    a.rest = t + 1.8;
  }
  if (!sees(a, p, sea)) {
    if (a.mode !== 'search') {
      a.mode = 'search';
      a.lost = t;
      a.quiet = null;
    }
    if (p.sneaking && p.speed < 0.3) a.quiet ??= t;
    else a.quiet = null;
    a.until = min(a.lost + 6, (a.quiet ?? Infinity) + 3);
    if (t >= a.until) return lose();
    if (t >= a.ready) move(a, a.last, 4.6, dt, sea, 5.8);
    return;
  }
  a.last = { x: p.x, z: p.z };
  if (t < a.ready) {
    a.mode = 'alert';
    const turn = face(a, p) - a.yaw;
    a.yaw += Math.atan2(sin(turn), cos(turn)) * min(1, dt * 3.2);
    return;
  }
  a.mode = 'chase';
  if (t < a.rest) return;
  if (d <= 5.7 && (d < 1 || facing(a, p) > 0.78)) {
    a.mode = 'bite';
    a.from = t;
    a.aim = { x: p.x, z: p.z, r: 3.4 };
  } else {
    // Faster than an unobstructed sprint, with a wide turn and short pauses.
    move(a, p, 11.9, dt, sea, d < 5.7 ? 0 : 4.7);
  }
}

// Encounters live in the shared running valley, never in a player's pack.
// Only the species a miner has actually observed go into the save.
export class DinosaurVisits {
  visits = new Map();
  due = new Map();
  serial = 0;
  nextCheck = 0;

  arrive(area, species, t, reverse = false) {
    const path = dinosaurTrails[area].points;
    const route = reverse ? [...path].reverse() : path;
    const a = {
      ...route[0],
      id: 'dino-' + ++this.serial,
      species,
      route,
      next: 1,
      speed: 0,
      yaw: face(route[0], route[1]),
      mode: 'walk',
      start: t,
      wind: 0,
      observing: new WeakMap(),
    };
    this.visits.set(area, a);
    this.due.set(area, t + 420 + Math.random() * 300);
    return a;
  }

  schedule(players, t) {
    if (t < this.nextCheck) return;
    this.nextCheck = t + 2;
    for (const { area, points } of dinosaurTrails) {
      if (
        this.visits.has(area) ||
        !players.some((p) => outdoors(p) && region(p.x, p.z) === area && distance(p, crossings[area]) < 220)
      )
        continue;
      if (!this.due.has(area)) this.due.set(area, t + 100 + Math.random() * 180);
      if (this.due.get(area) > t) continue;
      // Enter from a distant end, never on top of somebody coming down the path.
      let reverse = Math.random() < 0.5;
      const near = (pt) => players.some((p) => distance(p, pt) < 54);
      if (near(reverse ? points.at(-1) : points[0])) reverse = !reverse;
      if (near(reverse ? points.at(-1) : points[0])) continue;
      this.arrive(area, rollDinosaur(Math.random()), t, reverse);
    }
  }
  hunting(p) {
    for (const a of this.visits.values()) if (a.target === p) return true;
    return false;
  }

  tick(players, t, dt, sea, profile, rescue, note) {
    this.schedule(players, t);
    for (const [area, a] of this.visits) {
      a.speed = 0;
      if (t - a.start > 240 || (a.mode === 'leave' && t >= a.until)) {
        this.visits.delete(area);
        continue;
      }
      if (a.mode === 'leave') {
        move(a, a.exit, 2.6, dt, sea);
      } else {
        if (a.species === predator && !a.target && t > a.start + 4) {
          const prey = spot(a, players, sea, (p) => this.hunting(p));
          if (prey) {
            a.target = prey;
            a.mode = 'alert';
            a.ready = t + 2.8;
            a.deadline = t + 42;
            a.last = { x: prey.x, z: prey.z };
          }
        }
        if (a.target) pursue(a, t, dt, sea, players, rescue, note);
        else patrol(a, t, dt, sea);
      }
      for (const p of players) {
        if (!p.hp || p.dive || distance(a, p) > 80 || facing(p, a) < 0.85 || !sightLine(a, p, sea)) {
          a.observing.delete(p);
          continue;
        }
        const h = profile(p);
        if (h.dinosaurLog?.includes(a.species)) continue;
        let watching = a.observing.get(p);
        if (!watching || t - watching.last > 0.15) {
          watching = { start: t };
          a.observing.set(p, watching);
        }
        watching.last = t;
        if (t - watching.start >= 1.2) {
          (h.dinosaurLog ??= []).push(a.species);
          note(p, dinosaurs[a.species].name + ' · Added to the journal');
        }
      }
    }
  }

  view(p, t) {
    const seen = [];
    for (const a of this.visits.values()) {
      const d = distance(a, p);
      if (d > 190) continue;
      const { id, species, x, z, yaw, speed, wind, mode, aim } = a;
      const targeting = a.target === p;
      const left = targeting && mode === 'search' ? a.until - t : undefined;
      const fade = max(0, min(1, (t - a.start) / 2, (190 - d) / 36, mode === 'leave' ? (a.until - t) / 3 : 1));
      seen.push({
        id,
        species,
        x,
        z,
        yaw,
        speed,
        wind,
        mode,
        aim: aim || undefined,
        targeting,
        fade,
        left,
        quiet: targeting && mode === 'search' && a.quiet != null,
      });
    }
    return seen;
  }
}
