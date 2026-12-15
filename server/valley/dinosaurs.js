import { blocked, clearLine, distance, height, inCamp, region, remoteness, surface, waterDepth } from './land.js';
import { lavaDistance } from './lava.js';
import { dinosaurs, isPredator, lampReaches, nearbyHide, predator, crossings } from './dinosaurField.js';
import { dinosaurTrails, riverTrails } from './dinosaurTrails.js';

const face = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);
const facing = (a, b) => Math.cos(a.yaw - face(a, b));
const { min, max, cos, sin, abs } = Math;
const herbivores = ['triceratops', 'brachiosaurus', 'parasaurolophus', 'brontosaurus'];
const raptor = 'velociraptor',
  spino = 'spinosaurus';
const responses = {
  warn: ['alert', -1.02],
  freeze: ['shelter', -1.76],
  protect: ['defend', 1.24],
  threaten: ['prowl', 2.2],
  inspect: ['lured', 2.75],
};
const evading = (p) => p.swimming || p.speed > 5 || p.sneaking || p.dodge;
function reaction(p, gap) {
  const { trait, type } = p.partner;
  if (evading(p) || gap > 40 || trait === 'Watchful') return 'warn';
  if (trait === 'Sleepy') return 'freeze';
  if (trait === 'Devoted') return 'protect';
  if (gap < 25 && (type === 'brawler' || type === 'fire' || type === 'ambush')) return 'threaten';
  return 'inspect';
}

const tactics = {
  tyrannosaurus: { alert: 2.8, speed: 11.9, reach: 5.7, stop: 4.7, wind: 1.15, radius: 3.4, rest: 1.8 },
  velociraptor: { alert: 2.3, speed: 13.4, reach: 6.1, stop: 3.7, wind: 0.92, radius: 2.6, rest: 0.96 },
  spinosaurus: { alert: 2.65, speed: 9.6, reach: 6.7, stop: 5.25, wind: 1.25, radius: 3.1, rest: 1.65 },
};
export function rollDinosaur(roll, river, chance) {
  if (roll < chance / 3) return predator;
  if (roll < (2 * chance) / 3) return raptor;
  if (roll < chance) return river ? spino : raptor;
  return herbivores[min(3, Math.floor(((roll - chance) * 4) / (1 - chance)))];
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
  const walking = a.mode === 'walk';
  if (walking) {
    const acceleration = a.species === raptor ? 6 : 2.8;
    pace = min(pace, (a.previousSpeed || 0) + acceleration * dt, Math.sqrt(2 * acceleration * space));
    pace *= cos(a.yaw - bearing);
  }
  const step = min(pace * dt, space);
  const swim = a.species === spino;
  const width = a.species === raptor ? 0.34 : 0.8;
  const y = surface(a.x, a.z, sea);
  for (const shift of [0, 0.42, -0.42, 0.84, -0.84]) {
    const dir = (walking ? a.yaw : bearing) + shift,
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
  a.watching = null;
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
  move(a, dest, dinosaurs[a.species].pace * (a.wounded ? 0.82 : 1), dt, sea);
  if (distance(a, dest) < 0.22) {
    if (++a.next >= a.route.length) depart(a, t);
    else if (!isPredator(a.species)) {
      a.mode = 'graze';
      a.until = t + 4 + (a.next % 3) * 2;
    }
  }
  if (t > a.start + 185) depart(a, t);
}

// Sight can start a chase. Hearing can only take a visitor to the spot
// where it heard something, even if the miner has since gone round a ridge.
function notice(a, animals, players, sea, night, busy) {
  let prey,
    sound,
    nearest = Infinity,
    heard = night ? 94 : 79;
  for (const p of players) {
    if (!outdoors(p) || p.dive > 0.85 || hidden(p)) continue;
    const loud = noise(p);
    const range = loud ? (p.haul?.length || p.acid ? 68 : 52) : p.sneaking ? 12 : night ? 47 : 36;
    const gap = distance(a, p);
    if (gap < heard && (loud || p.partner?.swing)) {
      sound = p;
      heard = gap;
    }
    if (!free(p) || busy(p)) continue;
    for (const hunter of animals) {
      const d = distance(hunter, p);
      if (d >= nearest) continue;
      const lit = night && lampReaches(p, hunter);
      if (!lit && (d > range || (d > 10 && !loud && facing(hunter, p) < 0.1))) continue;
      if (!sees(hunter, p, sea)) continue;
      prey = { p, d, lit };
      nearest = d;
    }
  }
  return { prey, sound };
}

function investigate(a, point, t, meal) {
  a.interest = { x: point.x, z: point.z, meal };
  a.until = min(t + 18, meal?.until ?? Infinity);
  a.mode = 'investigate';
}

function followScent(a, t, dt, sea) {
  const { meal } = a.interest;
  const stop = meal ? (a.wings ? 1.6 : a.species === spino ? 5 : 4) : 2.4;
  move(a, a.interest, a.wings ? 5.8 : 3.4, dt, sea, stop);
  if (distance(a, a.interest) > stop + 0.1 || (meal && !sightLine(a, a.interest, sea))) return;
  turnTo(a, face(a, a.interest), dt);
  a.mode = meal ? 'feed' : 'listen';
  a.until = min(a.until, t + (meal ? 5.2 : 3.1));
  if (meal) a.fed = true;
}

// No pursuit lock while shadowing. The full alarm plays when a predator
// commits, even if a flanker has already reached pouncing distance.
function stalk(a, prey, t, dt, sea, night) {
  const { p, d, lit } = prey;
  const crossing = a.species === spino && waterDepth(a.x, a.z, sea) > 3.9;
  a.last = { x: p.x, z: p.z };
  if (a.watching !== p) {
    a.watching = p;
    a.commit = t + (a.wings ? (night ? 108 : 38) : crossing ? 14 : night ? 6 : 10);
  }
  if (d <= 7 || distance(a, p) <= 18 || lit || noise(p) || a.intercept || t >= a.commit) {
    a.target = p;
    a.mode = 'alert';
    a.watching = null;
    a.ready = t + tactics[a.species].alert;
    a.deadline = t + 42;
    return;
  }
  a.shadowStart ??= t;
  a.mode = crossing ? 'ambush' : 'stalk';
  if (crossing || (a.wings && distance(a, p) <= 24)) turnTo(a, face(a, p), dt);
  else move(a, a.last, a.wings ? 6.5 : 3.25, dt, sea, a.wings ? 24 : 12);
}

// Only scavenging packs yield. A predator on a player's trail keeps
// its original warnings, timing and escape rules.
function yieldCarcass(a, t, sea, visits) {
  if (!a.wings || !a.interest?.meal || (a.mode !== 'feed' && a.mode !== 'investigate')) return;
  for (const rival of visits.values()) {
    if (
      rival.wings ||
      rival.interest?.meal?.id !== a.interest.meal.id ||
      (rival.mode !== 'feed' && rival.mode !== 'investigate') ||
      distance(a, rival) > 15 ||
      !clearLine(a, rival, sea)
    )
      continue;
    depart(a, t);
    a.repelled = true;
    a.exit = towards(a, face(rival, a), 45);
    return;
  }
}

function forage(a, t, dt, sea, sound, kills, takePrey, visits) {
  if (a.watching) {
    a.watching = null;
    a.shadowStart = null;
    investigate(a, a.last, t);
  }
  // The shared remains list is bounded. A discarded site cannot feed a
  // visitor once it has disappeared from the world.
  if (
    (a.mode === 'feed' || a.mode === 'investigate') &&
    a.interest.meal &&
    !kills.some((k) => k.id === a.interest.meal.id && k.at <= t && k.until > t)
  )
    a.until = t;
  if (a.mode === 'feed' && t < a.until) {
    turnTo(a, face(a, a.interest), dt);
    return;
  }
  if (a.mode === 'investigate' && t < a.until) return followScent(a, t, dt, sea);
  if (a.mode === 'listen' && t < a.until) return;
  if (!(a.scan > t)) {
    a.scan = t + 1;
    if (!a.fed) {
      let site,
        nearest = a.wings ? 55 : 42;
      for (const kill of kills) {
        if (kill.at > t || kill.until <= t || (kill.water && a.species !== spino) || inCamp(kill)) continue;
        const d = distance(a, kill);
        if (d >= nearest || !clearLine(a, kill, sea, a.species === spino)) continue;
        site = kill;
        nearest = d;
      }
      site ??= takePrey?.(a);
      if (site) {
        investigate(a, site, t, site);
        return followScent(a, t, dt, sea);
      }
    }
    if (sound && !(a.hearAgain > t)) {
      a.hearAgain = t + 24;
      investigate(a, sound, t);
      return followScent(a, t, dt, sea);
    }
    if (a.wings && !a.fed && !a.trackedGrazer) {
      for (const grazer of visits.values()) {
        if (!grazer.wounded || grazer.mode === 'leave' || distance(grazer, a) > 48) continue;
        a.trackedGrazer = true;
        investigate(a, grazer, t);
        return followScent(a, t, dt, sea);
      }
    }
  }
  patrol(a, t, dt, sea);
}

function swim(a, t, dt, sea) {
  const depth = waterDepth(a.x, a.z, sea);
  a.swimming = depth > 1.1;
  const dive = a.mode === 'ambush' || a.mode === 'investigate' || (a.mode === 'walk' && (t - a.start) % 16 > 7);
  const room = max(0, depth - 2.5);
  a.submerged = min(room, max(0, (a.submerged || 0) + (dive ? 1.6 : -2.45) * dt), 3.9);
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
    let point;
    const shadowing = a.mode === 'stalk' || (a.mode === 'alert' && a.shadowStart != null);
    if (shadowing) {
      // One stays in view. The other two arc out, then one cuts across
      // the shortest way home. No member knows the player's next input.
      const arc = min(1, (t - a.shadowStart) / 7);
      const behind = face(a.last, a),
        escape = face(a.last, { x: 0, z: 0 });
      const offset = Math.atan2(sin(escape - behind), cos(escape - behind));
      const angle = side === (offset >= 0 ? 1 : -1) ? offset : side * 1.65;
      point = towards(a.last, behind + angle * arc, 14 - i * 3);
    } else
      point = hunting
        ? towards(a.last, yaw + side * (1.31 + 0.36 * sin(t * 2)), 4.2)
        : towards(towards(a, yaw, -3.5 - i * 2.4), yaw + (side * Math.PI) / 2, 1.12);
    // Hold behind a trunk instead of doubling back through the miner.
    if (shadowing && blocked(point.x, point.z, false, sea)) turnTo(wing, face(wing, a.last), dt);
    else if ((!hunting && distance(wing, a) > (shadowing ? 48 : 16)) || blocked(point.x, point.z, false, sea))
      move(wing, a, 13, dt, sea, 2);
    else move(wing, point, hunting ? 13.8 : a.target || shadowing || a.repelled ? 8 : 5.4, dt, sea, 0.32);
    if ((a.target || shadowing) && wing.speed === 0) turnTo(wing, face(wing, a.last), dt);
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
    if (t >= a.ready) {
      if (distance(a, a.last) > 3.6) move(a, a.last, 4.6, dt, sea, 3.6);
      else turnTo(a, face(a, a.last) + 0.6 * sin((t - a.lost) * 2.4), dt);
    }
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
      const lead = towards(p, p.heading, min(p.speed, a.wings ? 10.5 : 3.6) * tactic.wind);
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
      if (this.visits.has(area)) continue;
      // Visitors are shared. Use the least remote miner in range so another
      // party farther up the trail can't raise the danger for a beginner.
      let onTrail = false, byWater = false, risk = 1;
      for (const p of players) {
        if (!outdoors(p) || region(p.x, p.z) !== area) continue;
        const land = distance(p, crossings[area]) < 220;
        const shore = river && distance(p, river[1]) < 145;
        if (!land && !shore) continue;
        onTrail ||= land;
        byWater ||= shore;
        risk = min(risk, remoteness(p));
      }
      if (!(onTrail || byWater)) continue;
      if (!this.due.has(area)) this.due.set(area, t + 65 + Math.random() * 95);
      if (this.due.get(area) > t) continue;
      // A shoreline visit can only start while somebody is in that basin.
      const roll = Math.random();
      const chance = 0.06 + 0.54 * risk;
      if (!onTrail && roll >= chance) {
        this.due.set(area, t + 65 + Math.random() * 95);
        continue;
      }
      const species = onTrail ? rollDinosaur(roll, byWater, chance) : spino;
      const route = species === spino ? river : points;
      let reverse = Math.random() < 0.5;
      const occupied = (pt) => players.some((p) => distance(p, pt) < (species === raptor ? 60 : 54));
      if (occupied(reverse ? route.at(-1) : route[0])) reverse = !reverse;
      if (occupied(reverse ? route.at(-1) : route[0])) continue;
      const visitor = this.arrive(area, species, t, reverse);
      if (!isPredator(species) && Math.random() < 0.08) visitor.wounded = true;
    }
  }

  // A partner can smell a passing animal through the ferns. A warning
  // never creates an encounter, and never exposes another miner's mark.
  danger(p, t) {
    const b = p.partner;
    if (!b?.hp || !free(p) || p.dive || p.drill || b.called > t) return;
    let closest,
      gap = b.trait === 'Watchful' || b.level >= 13 ? 62 : 40;
    for (const a of this.visits.values()) {
      if (!isPredator(a.species) || a.mode === 'leave' || t < a.start + 1) continue;
      for (const member of group(a)) {
        const d = distance(member, p);
        if (d >= gap) continue;
        closest = member;
        gap = d;
      }
    }
    if (!closest) return;
    return { member: closest, reaction: reaction(p, gap) };
  }

  instinct(p, t) {
    const danger = this.danger(p, t);
    if (danger) return { id: danger.member.id, reaction: danger.reaction };
  }

  companion(p, t, sea) {
    if (evading(p)) return;
    const danger = this.danger(p, t);
    if (!danger) return;
    const { member, reaction } = danger;
    const [behavior, reach] = responses[reaction];
    const dest = towards(p, face(p, member), reach);
    if (blocked(dest.x, dest.z, false, sea) || lavaDistance(dest.x, dest.z) < 1 || !clearLine(p, dest, sea)) return;
    p.partner.behavior = behavior;
    return { ...dest, look: member };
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
    if (Math.random() < chance * (0.2 + 0.8 * remoteness(p))) {
      const visitor = createVisit('dino-' + ++this.serial, pass.species, t, pass.route);
      visitor.intercept = true;
      this.visits.set(key, visitor);
    }
  }

  tick(players, t, dt, sea, profile, rescue, note, night = false, kills = [], takePrey) {
    this.schedule(players, t);
    for (const p of players) this.trail(p, players, t, dt, sea, night);
    for (const [area, a] of this.visits) {
      if (t - a.start > 240 || (a.mode === 'leave' && t >= a.until)) {
        this.visits.delete(area);
        continue;
      }
      const animals = group(a);
      for (const animal of animals) {
        animal.previousSpeed = animal.speed;
        animal.speed = 0;
      }
      if (a.mode === 'leave') {
        move(a, a.exit, a.repelled ? 7.5 : 2.6, dt, sea);
      } else if (!isPredator(a.species) || t <= a.start + 4) {
        patrol(a, t, dt, sea);
      } else {
        if (!a.target) {
          if (t > a.start + 185) depart(a, t);
          else {
            const { prey, sound } = notice(a, animals, players, sea, night, (p) => this.hunting(p));
            if (prey && !(a.mode === 'feed' && t < a.until && prey.d > 18)) stalk(a, prey, t, dt, sea, night);
            else {
              forage(a, t, dt, sea, sound, kills, takePrey, this.visits);
              yieldCarcass(a, t, sea, this.visits);
            }
          }
        }
        if (a.target) pursue(a, animals, t, dt, sea, players, rescue, note);
      }
      if (a.species === spino) swim(a, t, dt, sea);
      flank(a, t, dt, sea);
      for (const p of players) {
        if (
          !p.hp ||
          p.dive ||
          a.submerged > 3 ||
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
          mode: waiting ? 'chase' : i && a.mode === 'feed' ? 'listen' : a.mode,
          aim: waiting ? undefined : a.aim || undefined,
          pack: a.wings ? a.id : undefined,
          swimming: a.swimming,
          submerged: a.submerged || undefined,
          wounded: a.wounded,
          stalking: a.watching === p || undefined,
          meal: !i && a.mode === 'feed' ? a.interest.meal.id : undefined,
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
