import { blocked, clearLine, distance, height, inCamp, region, surface, waterDepth } from './land.js';
import { lavaDistance } from './lava.js';
import { dinosaurs, isPredator, nearbyHide, predator, crossings } from './dinosaurField.js';
import { dinosaurTrails, riverTrails } from './dinosaurTrails.js';

const face = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);
const facing = (a, b) => Math.cos(a.yaw - face(a, b));
const { min, max, cos, sin, abs } = Math;
const herbivores = ['triceratops', 'brachiosaurus', 'parasaurolophus', 'brontosaurus'];
const raptor = 'velociraptor',
  spino = 'spinosaurus';
const tactics = {
  tyrannosaurus: { alert: 2.8, speed: 11.9, reach: 5.7, stop: 4.7, wind: 1.15, radius: 3.4, rest: 1.8 },
  velociraptor: { alert: 2.3, speed: 13.4, reach: 6.1, stop: 3.7, wind: 0.92, radius: 2.6, rest: 0.96 },
  spinosaurus: { alert: 2.65, speed: 9.6, reach: 6.7, stop: 5.25, wind: 1.25, radius: 3.1, rest: 1.65 },
};
export function rollDinosaur(roll, river = true) {
  if (roll < 0.1) return predator;
  if (roll < 0.2) return raptor;
  if (roll < 0.3) return river ? spino : raptor;
  return herbivores[min(3, Math.floor(((roll - 0.3) * 4) / 0.7))];
}
const outdoors = (p) => p.hp > 0 && !p.safe && !p.duel && !inCamp(p);
const free = (p) => outdoors(p) && !p.hunt && !p.target;
const noise = (p) => p.running || p.dodge > 0;
const hidden = (p) => p.sneaking && !!nearbyHide(p);
const group = (a) => (a.wings ? [a, ...a.wings] : [a]);
const towards = (point, yaw, length) => ({ x: point.x + sin(yaw) * length, z: point.z - cos(yaw) * length });

export function sees(a, p, sea) {
  if (hidden(p) || (p.swimming && a.species !== spino) || p.dive > 0.85) return false;
  return sightLine(a, p, sea);
}
function sightLine(a, p, sea) {
  const amphibious = a.species === spino;
  if (!clearLine(a, p, sea, amphibious)) return false;
  const eye = surface(a.x, a.z, sea) + (a.species === raptor ? 1.56 : a.swimming ? 1.2 : 3.8),
    body = surface(p.x, p.z, sea) + (p.swimming ? 0.4 : p.sneaking ? 0.82 : 1.5);
  const n = Math.ceil(distance(a, p) / 1.5);
  for (let i = 1; i < n; i++) {
    const f = i / n;
    if (height(a.x + (p.x - a.x) * f, a.z + (p.z - a.z) * f) > eye + (body - eye) * f) return false;
  }
  return true;
}

function turnTo(a, bearing, dt) {
  const turn = bearing - a.yaw;
  const rate = a.species === raptor ? 5.6 : 3.5;
  a.yaw += max(-dt * rate, min(dt * rate, Math.atan2(sin(turn), cos(turn))));
}

function move(a, b, pace, dt, sea, stop = 0) {
  const space = distance(a, b) - stop;
  const bearing = face(a, b);
  if (space <= 0.01) return;
  turnTo(a, bearing, dt);
  if (cos(a.yaw - bearing) < 0.65) return;
  const step = min(pace * dt, space);
  const swim = a.species === spino;
  const width = a.species === raptor ? 0.34 : 0.8;
  const y = surface(a.x, a.z, sea);
  for (const shift of [0, 0.42, -0.42, 0.84, -0.84]) {
    const dir = bearing + shift,
      dx = sin(dir),
      dz = -cos(dir);
    const x = a.x + dx * step,
      z = a.z + dz * step;
    if (
      Math.hypot(x, z) < 74 ||
      blocked(x, z, swim, sea) ||
      lavaDistance(x, z) < 1.5 ||
      abs(surface(x, z, sea) - y) > step * 0.82
    )
      continue;
    if (blocked(x + dz * width, z - dx * width, swim, sea) || blocked(x - dz * width, z + dx * width, swim, sea))
      continue;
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
  a.exit = towards(a, a.yaw, 45);
}

function patrol(a, t, dt, sea) {
  if (a.mode === 'graze' && t < a.until) return;
  a.mode = 'walk';
  const dest = a.route[a.next];
  move(a, dest, dinosaurs[a.species].pace, dt, sea);
  if (distance(a, dest) < 0.22) {
    if (++a.next >= a.route.length) depart(a, t);
    else if (!isPredator(a.species)) {
      a.mode = 'graze';
      a.until = t + 4 + (a.next % 3) * 2;
    }
  }
  if (t > a.start + 185) depart(a, t);
}

function spot(animals, players, sea, busy) {
  let target,
    best = Infinity;
  for (const p of players) {
    if (!free(p) || busy(p)) continue;
    const rattling = noise(p) && (p.haul?.length || p.acid);
    const reach = rattling ? 68 : noise(p) ? 52 : p.sneaking ? 12 : 36;
    for (const a of animals) {
      const d = distance(a, p);
      if (d >= best || d > reach || (d > 10 && !noise(p) && facing(a, p) < 0.1) || !sees(a, p, sea)) continue;
      target = p;
      best = d;
    }
  }
  return target;
}

// The two outriders run on actual terrain. They take opposite sides of a
// moving miner, but can only follow the last visible position during search.
function flank(a, t, dt, sea) {
  if (!a.wings) return;
  const hunting = a.mode === 'chase' || a.mode === 'bite';
  for (const [i, wing] of a.wings.entries()) {
    if (a.mode === 'bite' && a.striker === i + 1) continue;
    const side = i ? 1 : -1;
    const yaw = hunting ? face(a, a.last) : a.yaw;
    const point = hunting
      ? towards(a.last, yaw + side * (1.31 + 0.36 * sin(t * 2)), 4.2)
      : towards(towards(a, yaw, -3.5 - i * 2.4), yaw + (side * Math.PI) / 2, 1.12);
    if (distance(wing, a) > 16 || blocked(point.x, point.z, false, sea)) move(wing, a, 13, dt, sea, 2);
    else move(wing, point, hunting ? 13.8 : a.target ? 8 : 5.4, dt, sea, 0.32);
    if (a.target && wing.speed === 0) turnTo(wing, face(wing, a.last), dt);
  }
}

// One warning and one locked landing point, even with three animals. Wings
// take turns. Missing a pounce buys time to dodge the next animal or escape.
function pursue(a, animals, t, dt, sea, players, rescue, note) {
  const p = a.target;
  if (!players.includes(p) || !free(p)) return depart(a, t);
  const tactic = tactics[a.species];
  const d = distance(a, p);
  const lose = () => {
    note(p, (a.wings ? 'The pack' : a.species === predator ? 'T. rex' : 'Spinosaurus') + ' lost your trail.');
    depart(a, t);
  };
  if (t > a.deadline || d > 76) return lose();
  if (a.mode === 'bite') {
    const striker = animals[a.striker];
    a.wind = min(1, (t - a.from) / tactic.wind);
    if (a.wings) {
      // Close the first part of a running interception on foot, then leap.
      if (a.wind < 0.6) {
        if (distance(striker, a.aim) > 6.3) move(striker, a.aim, 15.2, dt, sea, 6.3);
        else turnTo(striker, face(striker, a.aim), dt);
      } else move(striker, a.aim, 18, dt, sea, 1.48);
    } else if (a.swimming && distance(striker, a.aim) > tactic.reach) {
      move(striker, a.aim, 4.2, dt, sea, tactic.stop);
    }
    if (a.wind < 1) return;
    if (
      t - a.from < tactic.wind + 0.25 &&
      !p.dodge &&
      distance(striker, p) < (a.wings ? 4.2 : tactic.reach + 1.3) &&
      distance(a.aim, p) <= a.aim.r &&
      sees(striker, p, sea)
    ) {
      if (!a.wings || p.hp <= 40) {
        depart(a, t);
        rescue(p, striker.id, a.species);
        return;
      }
      p.hp -= 40;
      p.hurt = 0.4;
      note(p, 'Raptor · −40 HP. Cut sideways!');
    }
    a.mode = 'chase';
    a.wind = 0;
    a.aim = null;
    a.rest = t + tactic.rest;
    a.nextStrike = (a.striker + 1) % animals.length;
  }
  if (!animals.some((hunter) => sees(hunter, p, sea))) {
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
    turnTo(a, face(a, p), dt);
    return;
  }
  a.mode = 'chase';
  if (t < a.rest) return;
  for (let i = 0; i < animals.length; i++) {
    const index = (a.nextStrike + i) % animals.length;
    const hunter = animals[index];
    const gap = distance(hunter, p);
    if (gap > tactic.reach || (!a.wings && gap > 1 && facing(hunter, p) < 0.78) || !sees(hunter, p, sea)) continue;
    a.mode = 'bite';
    a.striker = index;
    a.from = t;
    // Lead a straight runner or surface swimmer exactly once. The circle
    // never follows a change of direction, even during the actual leap.
    let point = p;
    if ((a.wings || (a.swimming && p.swimming)) && p.speed > 0.3 && !p.dodge && Number.isFinite(p.heading)) {
      const lead = towards(p, p.heading, min(p.speed, a.wings ? 10.5 : 3.1) * tactic.wind);
      if (!blocked(lead.x, lead.z, a.swimming, sea) && clearLine(hunter, lead, sea, a.swimming)) point = lead;
    }
    a.aim = { x: point.x, z: point.z, r: tactic.radius };
    return;
  }
  // Running on dry ground can outrun a sailback. Swimming across its
  // fishing ground cannot. A deep dive breaks sight while air lasts.
  move(a, p, a.swimming ? 8.7 : tactic.speed, dt, sea, d < tactic.reach ? 0 : tactic.stop);
}

function createVisit(id, species, t, route) {
  const yaw = face(route[0], route[1]);
  const a = {
    ...route[0],
    id,
    species,
    route,
    next: 1,
    speed: 0,
    yaw,
    mode: 'walk',
    start: t,
    wind: 0,
    nextStrike: 0,
    observing: new WeakMap(),
  };
  if (species === raptor) {
    // The first few metres are on the checked lane, including on a reverse
    // crossing. Leave room between pack members from their first frame.
    Object.assign(a, towards(a, yaw, 5.9));
    a.wings = [-1, 1].map((side, i) => ({
      ...towards(towards(a, yaw, -3.5 - 2.4 * i), yaw + (side * Math.PI) / 2, 1.1),
      id: id + '-' + i,
      species,
      yaw,
      speed: 0,
    }));
  }
  return a;
}

// Pick an entrance down the trail of a noisy runner. This is a real shared
// patrol, not a hit roll. It must still spot, warn and catch someone.
function intercept(p, players, sea, turn) {
  for (const angle of [0.32, -0.32, 0.6, -0.6, 0.94, -0.94]) {
    const start = towards(p, p.heading + turn * angle, 63);
    if (players.some((other) => distance(other, start) < 60) || Math.hypot(start.x, start.z) < 91) continue;
    const finish = { x: p.x, z: p.z };
    const yaw = face(start, finish);
    const wet = [0, 10, 22, 34, 46, 58].some((n) => {
      const pt = towards(start, yaw, n);
      return waterDepth(pt.x, pt.z, sea) > 0.85;
    });
    if (
      blocked(start.x, start.z, wet, sea) ||
      lavaDistance(start.x, start.z) < 5 ||
      !clearLine(start, finish, sea, wet)
    )
      continue;
    if (
      !wet &&
      [-1.1, 1.1].some((s) => {
        const edge = towards(start, yaw + Math.PI / 2, s);
        return !clearLine(edge, towards(edge, yaw, 7), sea) || blocked(edge.x, edge.z, false, sea);
      })
    )
      continue;
    return { route: [start, finish], species: wet ? spino : raptor };
  }
}

// Encounters live in the shared running valley, never in a player's pack.
// Only the species a miner has actually observed go into the save.
export class DinosaurVisits {
  visits = new Map();
  due = new Map();
  freight = new WeakMap();
  serial = 0;
  nextCheck = 0;

  arrive(area, species, t, reverse = false) {
    const path = (species === spino && riverTrails[area]) || dinosaurTrails[area].points;
    const a = createVisit('dino-' + ++this.serial, species, t, reverse ? [...path].reverse() : path);
    this.visits.set(area, a);
    this.due.set(area, t + 250 + Math.random() * 170);
    return a;
  }

  schedule(players, t) {
    if (t < this.nextCheck) return;
    this.nextCheck = t + 2;
    for (const { area, points } of dinosaurTrails) {
      const river = riverTrails[area];
      const near = (pt, radius) =>
        players.some((p) => outdoors(p) && region(p.x, p.z) === area && distance(p, pt) < radius);
      const onTrail = near(crossings[area], 220);
      const byWater = river && near(river[1], 145);
      if (this.visits.has(area) || !(onTrail || byWater)) continue;
      if (!this.due.has(area)) this.due.set(area, t + 65 + Math.random() * 95);
      if (this.due.get(area) > t) continue;
      // A shoreline visit can only start while somebody is in that basin.
      const roll = Math.random();
      if (!onTrail && roll >= 0.3) {
        this.due.set(area, t + 65 + Math.random() * 95);
        continue;
      }
      const species = onTrail ? rollDinosaur(roll, !!byWater) : spino;
      const route = species === spino ? river : points;
      let reverse = Math.random() < 0.5;
      const occupied = (pt) => players.some((p) => distance(p, pt) < (species === raptor ? 60 : 54));
      if (occupied(reverse ? route.at(-1) : route[0])) reverse = !reverse;
      if (occupied(reverse ? route.at(-1) : route[0])) continue;
      this.arrive(area, species, t, reverse);
    }
  }

  hunting(p) {
    for (const a of this.visits.values()) if (a.target === p) return true;
    return false;
  }

  // A single check per run, regardless of sprint taps. Stopping to walk
  // lets the noise die down before it carries. No cost for empty packs.
  trail(p, players, t, dt, sea, night) {
    if (p.safe || (!p.haul?.length && !p.acid)) {
      this.freight.delete(p);
      return;
    }
    let state = this.freight.get(p);
    if (!state || state.run !== p.run) {
      state = { run: p.run, loud: 0, done: false };
      this.freight.set(p, state);
    }
    if (state.done) return;
    if (this.hunting(p)) {
      state.done = true;
      return;
    }
    if (!p.running || !free(p) || !Number.isFinite(p.heading)) {
      state.loud = max(0, state.loud - dt * 0.65);
      return;
    }
    state.loud += dt;
    if (state.loud < 2 || t < state.retry || Math.hypot(p.x, p.z) < 136) return;
    const key = 'trail-' + region(p.x, p.z);
    if (this.visits.has(key)) return;
    const pass = intercept(p, players, sea, Math.random() < 0.5 ? 1 : -1);
    if (!pass) {
      state.retry = t + 1;
      return;
    }
    state.done = true;
    const chance = (p.acid ? 0.76 : p.haul.length > 1 ? 0.64 : 0.48) + (night ? 0.16 : 0);
    if (Math.random() < chance) this.visits.set(key, createVisit('dino-' + ++this.serial, pass.species, t, pass.route));
  }

  tick(players, t, dt, sea, profile, rescue, note, night = false) {
    this.schedule(players, t);
    for (const p of players) this.trail(p, players, t, dt, sea, night);
    for (const [area, a] of this.visits) {
      if (t - a.start > 240 || (a.mode === 'leave' && t >= a.until)) {
        this.visits.delete(area);
        continue;
      }
      const animals = group(a);
      for (const animal of animals) animal.speed = 0;
      if (a.species === spino) a.swimming = waterDepth(a.x, a.z, sea) > 1.1;
      if (a.mode === 'leave') {
        move(a, a.exit, 2.6, dt, sea);
      } else {
        if (isPredator(a.species) && !a.target && t > a.start + 4) {
          const prey = spot(animals, players, sea, (p) => this.hunting(p));
          if (prey) {
            a.target = prey;
            a.mode = 'alert';
            a.ready = t + tactics[a.species].alert;
            a.deadline = t + 42;
            a.last = { x: prey.x, z: prey.z };
          }
        }
        if (a.target) pursue(a, animals, t, dt, sea, players, rescue, note);
        else patrol(a, t, dt, sea);
      }
      flank(a, t, dt, sea);
      for (const p of players) {
        if (
          !p.hp ||
          p.dive ||
          !animals.some((v) => distance(v, p) <= 80 && facing(p, v) >= 0.85 && sightLine(v, p, sea))
        ) {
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
      const targeting = a.target === p;
      const left = targeting && a.mode === 'search' ? a.until - t : undefined;
      for (const [i, member] of group(a).entries()) {
        const d = distance(member, p);
        if (d > 190) continue;
        const { id, species, x, z, yaw, speed } = member;
        const waiting = a.mode === 'bite' && i !== a.striker;
        const fade = max(0, min(1, (t - a.start) / 2, (190 - d) / 36, a.mode === 'leave' ? (a.until - t) / 3 : 1));
        seen.push({
          id,
          species,
          x,
          z,
          yaw,
          speed,
          wind: waiting ? 0 : a.wind,
          mode: waiting ? 'chase' : a.mode,
          aim: waiting ? undefined : a.aim || undefined,
          pack: a.wings ? a.id : undefined,
          swimming: a.swimming,
          targeting,
          fade,
          left,
          quiet: targeting && a.mode === 'search' && a.quiet != null,
        });
      }
    }
    return seen;
  }
}
