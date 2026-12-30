import { bodyGap, contacts, hitsBody } from './dinosaurBodies.js';
import { grassAt, fieldGrass } from './dinosaurField.js';
import { blocked, clearLine, distance, inCamp, region, remoteness, surface, waterDepth } from './land.js';
import { lavaDistance } from './lava.js';
import { cutting } from './acid.js';
import { dinosaurs, guardChance, isPredator, lampReaches, nearbyHide, predator, crossings, seepGuard, seepGuardPack, sightLine } from './dinosaurField.js';
import { dinosaurTrails, riverTrails } from './dinosaurTrails.js';
import {
  isPerched,
  TREE_WAIT_MIN,
  TREE_WAIT_MAX,
  ROCK_GUARD_MAX_PULL,
  ROCK_PURSUIT_BASE_CHANCE,
  clampPullPoint,
} from './treeRocks.js';
import {
  MEAT_FEED_SECONDS,
  MEAT_TRAVEL_TIMEOUT,
  MEAT_PURSUIT_CHANCE,
  MEAT_GUARD_MAX_PULL,
  MEAT_SMELL_RADIUS,
  MEAT_GUARD_COOLDOWN,
} from './goats.js';


// Goat-meat bait. A predator lured by meat walks to it and feeds for ~20 s,
// ignoring miners who keep their distance. Seep guards may leave their leash for meat.
function stepMeatBait(a, t, dt, sea, players, note) {
  const bait = a.meatBait;
  if (!bait) return false;
  const name = a.wings ? 'The raptor pack' : a.species === predator ? 'T. rex' : dinosaurs[a.species].name;
  const finish = (msg) => {
    if (a.guard) a.meatIgnoreUntil = t + MEAT_GUARD_COOLDOWN;
    a.meatBait = null;
    a.interest = null;
    a.mode = 'walk';
    if (a.guard) a.rest = t + 3;
    if (msg && bait.owner) note?.(bait.owner, msg);
  };
  if (bait.piece.eaten || t > bait.piece.expireAt + 1) {
    finish();
    return true;
  }
  // A miner who walks right up to a feeding predator still gets noticed.
  const close = players.find((p) => !p.safe && p.hp > 0 && !isPerched(p) && distance(p, a) < 3.4 && !p.sneaking);
  if (close) {
    if (a.guard) a.meatIgnoreUntil = t + MEAT_GUARD_COOLDOWN;
    a.meatBait = null;
    return false;
  }
  a.target = null;
  if (!bait.eating) {
    if (t > bait.giveUpAt) {
      finish();
      return true;
    }
    a.mode = 'investigate';
    a.interest = { x: bait.x, z: bait.z, meat: true };
    a.until = bait.giveUpAt;
    move(a, bait, a.wings ? 6.2 : 4.4, dt, sea, 2.2);
    if (distance(a, bait) <= 2.8) {
      bait.eating = true;
      bait.eatUntil = t + MEAT_FEED_SECONDS;
      // A predator that found the meat late still gets its full meal.
      bait.piece.expireAt = Math.max(bait.piece.expireAt, bait.eatUntil + 1);
      bait.piece.feeding = true;
      a.mode = 'feed';
      a.until = bait.eatUntil;
      if (bait.owner) note?.(bait.owner, name + ' is eating the Goat Meat · slip past now.');
    }
    return true;
  }
  a.mode = 'feed';
  a.interest = { x: bait.x, z: bait.z, meat: true };
  a.until = bait.eatUntil;
  turnTo(a, face(a, bait), dt);
  if (t >= bait.eatUntil) {
    bait.piece.eaten = true;
    finish(a.guard ? name + ' finished the meat and heads back to its seep.' : null);
  }
  return true;
}

export { guardChance };
const face = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);
const facing = (a, b) => Math.cos(a.yaw - face(a, b));
const { min, max, cos, sin, abs } = Math;
const herbivores = Object.keys(dinosaurs).filter((id) => !isPredator(id));
const dilo = 'dilophosaurus',
  allo = 'allosaurus';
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
  allosaurus: { alert: 1.65, speed: 14.5, reach: 5.6, stop: 3.8, wind: 0.85, radius: 3.2, rest: 0.95 },
  dilophosaurus: { alert: 1.55, speed: 11.6, reach: 27, stop: 14, wind: 0.85, radius: 1.8, rest: 2.9 },
  tyrannosaurus: { alert: 2.2, speed: 13.4, reach: 6.3, stop: 4.7, wind: 0.95, radius: 3.85, rest: 1.3 },
  velociraptor: { alert: 1.75, speed: 14.8, reach: 6.6, stop: 3.7, wind: 1.0, radius: 2.95, rest: 0.72 },
  spinosaurus: { alert: 2.05, speed: 11.2, reach: 7.4, stop: 5.25, wind: 1.05, radius: 3.55, rest: 1.2 },
};
// Seep guards and predators chasing an acid carrier move faster, alert quicker, and strike sooner.
function tacticFor(a, p) {
  const base = tactics[a.species];
  if (!a.guard && !p?.acid) return base;
  return {
    ...base,
    alert: a.guard ? base.alert * 0.74 : base.alert,
    speed: base.speed * 1.14,
    reach: base.reach * 1.1,
    rest: a.guard ? base.rest * 0.8 : base.rest,
  };
}
export function rollDinosaur(roll, river, chance) {
  const hunters = river ? [predator, allo, dilo, raptor, spino] : [predator, allo, dilo, raptor];
  if (roll < chance) return hunters[Math.floor((roll / chance) * hunters.length)];
  return herbivores[min(herbivores.length - 1, Math.floor(((roll - chance) / (1 - chance)) * herbivores.length))];
}
const outdoors = (p) => p.hp > 0 && !p.safe && !p.duel && !p.burned && !inCamp(p);
const free = (p) => outdoors(p) && !p.hunt && !p.target;
const noise = (p) => p.running || p.dodge > 0 || cutting(p);
const hidden = (p) => p.sneaking && !!nearbyHide(p);
const group = (a) => [a, ...(a.wings || a.herd || [])];
const towards = (point, yaw, length) => ({ x: point.x + sin(yaw) * length, z: point.z - cos(yaw) * length });

export function sees(a, p, sea) {
  if (isPerched(p) || (hidden(p) && bodyGap(a, p.x, p.z) > 1.1) || (p.swimming && a.species !== spino) || p.dive > 0.85) return false;
  return sightLine(a, p, sea);
}

function turnTo(a, bearing, dt) {
  const turn = bearing - a.yaw;
  const rate = a.species === raptor ? 6.4 : 4.2;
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
  // Keep a consistent passing side while rounding a trunk or boulder.
  const side = a.passSide || 1;
  const detour = a.mode === 'search' || a.mode === 'chase' || a.mode === 'investigate' || a.mode === 'leave';
  for (const shift of detour
    ? [0, side * 0.46, side * 0.91, side * 1.39, side * 1.68, -side * 0.46, -side * 0.91, -side * 1.39]
    : [0, 0.42, -0.42, 0.84, -0.84]) {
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
    if (detour && shift) a.passSide = Math.sign(shift);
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
  if (a.guard) {
    a.mode = 'walk';
    a.rest = t + 5;
    a.shadowStart = null;
    a.interest = null;
    a.next = 1;
    return;
  }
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
    if (++a.next >= a.route.length) {
      if (a.guard) {
        a.route = [...a.route].reverse();
        a.next = 1;
        a.mode = 'graze';
        a.until = t + (isPredator(a.species) ? 3.5 : 5);
      } else depart(a, t);
    } else if (!isPredator(a.species)) {
      a.mode = 'graze';
      a.until = t + 4 + (a.next % 3) * 2;
    } else if (a.guard && a.next > 1) {
      a.mode = 'graze';
      a.until = t + 3 + (a.next % 2) * 2.5;
    }
  }
  if (!a.guard && t > a.start + 185) depart(a, t);
}

// Sight can start a chase. Hearing can only take a visitor to the spot
// where it heard something, even if the miner has since gone round a ridge.
function notice(a, animals, players, sea, night, busy) {
  let prey,
    sound,
    nearest = Infinity,
    heard = (a.guard ? 116 : night ? 104 : 88);
  for (const p of players) {
    if (!outdoors(p) || p.dive > 0.85 || (hidden(p) && animals.every((h) => bodyGap(h, p.x, p.z) > 1.1))) continue;
    const loud = noise(p);
    const acidBoost = a.guard || p.acid ? 16 : 0;
    const range = (loud ? (p.acid ? 105 : p.haul?.length ? 76 : 60) : night ? 60 : 48) + (p.acid ? 0 : acidBoost);
    const gap = distance(a, p);
    if (!isPerched(p) && gap < heard && (loud || p.partner?.swing || p.attack > 0 || p.partner?.attack > 0)) {
      sound = p;
      heard = gap;
    }
    if (!free(p) || isPerched(p) || busy(p)) continue;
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
  a.until = min(t + 22, meal?.until ?? Infinity);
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
  const fierce = !!(a.guard || p.acid);
  if (a.watching !== p) {
    a.watching = p;
    a.commit = t + (fierce ? (a.wings ? 4.5 : 4.0) : a.wings ? (night ? 9 : 7.5) : crossing ? 11 : night ? 4.5 : 7.5);
  }
  if (d <= (fierce ? 9 : 7) || distance(a, p) <= (fierce ? 28 : 22) || lit || noise(p) || a.intercept || t >= a.commit) {
    a.target = p;
    a.mode = 'alert';
    a.watching = null;
    a.ready = t + tacticFor(a, p).alert;
    a.deadline = t + (fierce ? 75 : 54);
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
    if (a.mode === 'search') {
      point = towards(a.last, side * (1.6 + (t - a.lost) * 0.55), 4 + 2 * i);
    } else if (shadowing) {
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
    else move(wing, point, hunting ? 15.2 : a.target || shadowing || a.repelled ? 8.8 : 5.8, dt, sea, 0.32);
    if ((a.target || shadowing) && wing.speed === 0) turnTo(wing, face(wing, a.last), dt);
  }
}

// One warning and one locked landing point, even with three animals. Wings
// take turns. Missing a pounce buys time to dodge the next animal or escape.
function pursue(a, animals, t, dt, sea, players, rescue, note) {
  const p = a.target;
  if (!players.includes(p) || !free(p)) return depart(a, t);
  const tactic = tacticFor(a, p);
  const d = distance(a, p);
  const lose = () => {
    note(
      p,
      (a.wings ? 'The pack' : a.species === predator ? 'T. rex' : dinosaurs[a.species].name) + ' lost your trail.'
    );
    depart(a, t);
  };
  if (isPerched(p)) {
    // Player climbed a sturdy tree: cancel any mid-strike windup and pace at the base for 8-15s.
    a.aim = null;
    a.wind = 0;
    a.mode = 'treeWait';
    if (!a.treeWaitUntil) {
      const wait = TREE_WAIT_MIN + Math.random() * (TREE_WAIT_MAX - TREE_WAIT_MIN);
      a.treeWaitUntil = t + wait;
      a.deadline = max(a.deadline || 0, a.treeWaitUntil + 6);
    }
    if (t >= a.treeWaitUntil) {
      a.treeWaitUntil = null;
      const name = a.wings ? 'The pack' : a.species === predator ? 'T. rex' : dinosaurs[a.species].name;
      note(p, name + ' lost interest and wandered off.');
      if (a.guard) {
        a.target = null;
        a.mode = 'walk';
        a.rest = t + 12;
        return;
      }
      depart(a, t);
      return;
    }
    const trunk = p.tree;
    const orbitR = (trunk?.r || 1.2) + (a.species === dilo ? 4.8 : 3.4);
    const angle = (t * 0.55 + (a.id?.length || 1)) % (Math.PI * 2);
    const goal = {
      x: (trunk?.x ?? p.x) + sin(angle) * orbitR,
      z: (trunk?.z ?? p.z) - cos(angle) * orbitR,
    };
    if (distance(a, goal) > 1.2 && !blocked(goal.x, goal.z, false, sea)) {
      move(a, goal, a.wings ? 5.6 : 3.6, dt, sea, 0.8);
    } else {
      turnTo(a, face(a, trunk || p), dt);
    }
    a.last = { x: trunk?.x ?? p.x, z: trunk?.z ?? p.z };
    return;
  }
  if (a.treeWaitUntil) {
    a.treeWaitUntil = null;
    if (a.mode === 'treeWait') a.mode = 'chase';
  }
  if (t > a.deadline || d > (a.guard || p.acid ? 120 : 92)) return lose();
  if (a.mode === 'spit') {
    turnTo(animals[a.striker], face(animals[a.striker], a.aim), dt);
    a.wind = min(1, (t - a.from) / tactic.wind);
    if (a.wind < 1) return;
    const h = animals[a.striker];
    const mouth = towards(h, face(h, a.aim), 2.7);
    const origin = clearLine(h, mouth, sea, true) && !blocked(mouth.x, mouth.z, true, sea) ? mouth : h;
    a.shot = {
      id: a.id + '-' + t,
      x: origin.x,
      z: origin.z,
      dest: a.aim,
      start: t,
      duration: max(0.2, distance(origin, a.aim) / 24),
      target: p,
    };
    a.aim = null;
    a.wind = 0;
    a.mode = 'chase';
    a.rest = t + tactic.rest;
    a.nextStrike = (a.striker + 1) % animals.length;
    return;
  }
  if (a.mode === 'bite') {
    const striker = animals[a.striker];
    a.wind = min(1, (t - a.from) / tactic.wind);
    if (a.wings) {
      // Close the first part of a running interception on foot, then leap.
      if (a.wind < 0.6) {
        if (distance(striker, a.aim) > 6.3) move(striker, a.aim, 16.4, dt, sea, 6.3);
        else turnTo(striker, face(striker, a.aim), dt);
      } else move(striker, a.aim, 19.5, dt, sea, 1.48);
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
      if ((!a.wings && a.species !== allo) || p.hp <= (a.wings ? 55 : 75)) {
        depart(a, t);
        rescue(p, striker.id, a.species);
        return;
      }
      p.hp -= a.wings ? 55 : 75;
      p.hurt = 0.4;
      note(p, a.species === allo ? 'Allosaurus · −75 HP!' : 'Raptor · −55 HP. Cut sideways!');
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
    if (hidden(p) && p.speed < 0.3) a.quiet ??= t;
    else a.quiet = null;
    a.until = a.lost + (a.wings ? 18 : a.species === dilo ? 12 : 16);
    if (a.quiet != null && !nearbyHide(p)?.r) a.until = min(a.until, a.quiet + 3);
    if (t >= a.until) return lose();
    if (t >= a.ready) {
      if (a.quiet != null && !nearbyHide(p)?.r) turnTo(a, face(a, a.last), dt);
      else if (distance(a, a.last) > 1.1) move(a, a.last, 5.2, dt, sea, 1);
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
  if (a.species === dilo && (d < 6 || t < a.rest)) {
    const away = face(p, a);
    move(a, towards(p, away + (d < 6 ? 0 : 0.64), 15), 9, dt, sea);
    return;
  }
  if (t < a.rest) return;
  for (let i = 0; i < animals.length; i++) {
    const index = (a.nextStrike + i) % animals.length;
    const hunter = animals[index];
    const gap = distance(hunter, p);
    if (gap > tactic.reach || (!a.wings && gap > 1 && facing(hunter, p) < 0.78) || !sees(hunter, p, sea)) continue;
    if (a.species === dilo && gap < 6) continue;
    a.mode = a.species === dilo ? 'spit' : 'bite';
    a.striker = index;
    a.from = t;
    // Lead a straight runner or surface swimmer exactly once. The circle
    // never follows a change of direction, even during the actual leap.
    let point = p;
    if (
      (a.wings || a.species === allo || a.species === dilo || (a.swimming && p.swimming)) &&
      p.speed > 0.3 &&
      !p.dodge &&
      Number.isFinite(p.heading)
    ) {
      const lead = towards(
        p,
        p.heading,
        min(p.speed, a.swimming ? 3.6 : 10.5) * (a.species === dilo ? 1 + gap / 20 : tactic.wind)
      );
      if (!blocked(lead.x, lead.z, a.swimming, sea) && clearLine(hunter, lead, sea, a.swimming)) point = lead;
    }
    a.aim = { x: point.x, z: point.z, r: tactic.radius };
    return;
  }
  // Running on dry ground can outrun a sailback. Swimming across its
  // fishing ground cannot. A deep dive breaks sight while air lasts.
  let dest = p;
  if ((a.species === allo || a.species === spino) && d > 8 && p.speed > 1 && Number.isFinite(p.heading)) {
    const lead = towards(p, p.heading, min(d * 0.48, p.speed * 1.1));
    if (clearLine(a, lead, sea, a.species === spino)) dest = lead;
  }
  move(a, dest, a.swimming ? 8.7 : tactic.speed, dt, sea, d < tactic.reach ? 0 : tactic.stop);
}

const spacing = (s) =>
  ({ brontosaurus: 18, brachiosaurus: 12, allosaurus: 8, pachycephalosaurus: 5, dilophosaurus: 5 })[s] || 7;
function followHerd(a, t, dt, sea) {
  if (!a.herd) return;
  const gap = spacing(a.species);
  for (const [i, m] of a.herd.entries()) {
    if ((a.aim || (a.target && !isPredator(a.species))) && a.striker === i + 1) continue;
    const side = i % 2 ? -1 : 1;
    const angle =
      a.target && isPredator(a.species) && a.last
        ? face(a.last, a) + side * 0.92
        : a.yaw + side * (2.04 + 0.17 * sin(t * 0.38 + i));
    const anchor = (a.target && isPredator(a.species) && a.last) || a;
    const dest = towards(anchor, angle, anchor === a ? gap * (1 + Math.floor(i / 2)) : a.species === dilo ? 14 : 6);
    const old = { x: m.x, z: m.z };
    const drift = distance(m, dest);
    m.mode = a.mode === 'flee' ? 'flee' : drift < 1 && !a.target && !isPredator(a.species) ? 'graze' : 'walk';
    if (drift > 1)
      move(
        m,
        blocked(dest.x, dest.z, false, sea) ? a : dest,
        a.target || a.mode === 'flee' ? 10 : Math.min(7, dinosaurs[a.species].pace + drift * 0.25),
        dt,
        sea,
        0.65
      );
    if (isPredator(a.species) && a.target && drift < 1) turnTo(m, face(m, a.last), dt);
    for (const other of group(a)) {
      if (m === other || distance(m, other) > gap * 0.8) continue;
      if (distance(m, other) < distance(old, other)) Object.assign(m, old, { speed: 0 });
      const push = towards(m, face(other, m), dt * 4);
      if (!blocked(push.x, push.z, false, sea) && !inCamp(push)) Object.assign(m, push);
    }
  }
}

function defend(a, animals, players, t, dt, sea, rescue, busy) {
  if (t < a.fleeUntil) {
    a.mode = 'flee';
    move(a, a.flee, 8, dt, sea);
    return true;
  }
  const tail = ['stegosaurus', 'ankylosaurus', 'brontosaurus'].includes(a.species);
  if (!a.target && !(t < a.rest)) {
    // A flock bolts together instead of attacking the source of a loud noise.
    if (a.species === 'parasaurolophus') {
      const scare = players.find((p) => free(p) && noise(p) && animals.some((m) => distance(m, p) < 19));
      if (scare) {
        a.flee = towards(a, face(scare, a), 29);
        a.fleeUntil = t + 4;
        a.rest = t + 10;
        return true;
      }
    }
    // A pick ringing against a seep makes its grazing guards come look.
    // Stop outside contact range. Quiet miners can leave before the herd arrives.
    if (a.guard && !a.inspect && !(t < a.listenAgain)) {
      const miner = players.find((p) => free(p) && cutting(p) && distance(a, p) < 45 && clearLine(a, p, sea));
      if (miner) {
        a.inspect = { x: miner.x, z: miner.z, until: t + 12 };
        a.listenAgain = t + 18;
      }
    }
    for (const [i, m] of animals.entries()) {
      const p = players.find((p) => free(p) && !busy(p) && bodyGap(m, p.x, p.z) < 2.6 && sees(m, p, sea));
      if (!p) continue;
      a.target = p;
      a.striker = i;
      a.inspect = null;
      a.mode = 'alert';
      a.ready = t + 1.7;
      break;
    }
  }
  const p = a.target;
  if (!p && a.inspect) {
    if (t < a.inspect.until && distance(a, a.inspect) > 3.8) {
      a.mode = 'investigate';
      move(a, a.inspect, 3.6, dt, sea, 3.75);
      return true;
    }
    a.inspect = null;
  }
  if (!p) return false;
  const m = animals[a.striker];
  function reset() {
    a.mode = 'walk';
    a.rest = t + 6;
    a.target = null;
    a.aim = null;
    a.wind = 0;
  }
  if (!players.includes(p) || !free(p) || bodyGap(m, p.x, p.z) > 4 || !sees(m, p, sea)) {
    reset();
    return false;
  }
  if (t < a.ready) {
    turnTo(m, face(m, p) + (tail ? Math.PI : 0), dt);
    return true;
  }
  if (a.species === 'parasaurolophus') {
    const flee = towards(a, face(p, a), 24);
    reset();
    a.flee = flee;
    a.fleeUntil = t + 4;
    return true;
  }
  if (!a.aim) {
    a.mode = tail ? 'sweep' : 'charge';
    a.aim = { x: p.x, z: p.z, r: tail ? 3 : 2.2 };
    a.from = t;
  }
  a.wind = min(1, (t - a.from) / 1.05);
  if (!tail && a.wind > 0.48) move(m, a.aim, 9, dt, sea, 1.6);
  if (a.wind >= 1) {
    const hit = !p.dodge && distance(p, a.aim) <= a.aim.r && bodyGap(m, p.x, p.z) < 3;
    reset();
    if (hit) {
      const damage = tail ? 45 : 30;
      if (p.hp <= damage) rescue(p, m.id, 'herd');
      else {
        p.hp -= damage;
        p.hurt = 0.4;
      }
    }
  }
  return true;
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
  const sizes = dinosaurs[species].herd;
  if (sizes) {
    const count = sizes[0] + Math.floor(Math.random() * (sizes[1] - sizes[0] + 1));
    a.herd = [];
    for (let i = 1; i < count; i++) {
      const gap = spacing(species);
      for (let j = 0; j < 32; j++) {
        const pt = towards(a, yaw + 2.4 * (i + j), gap * (1 + Math.floor(j / 8) * 0.55));
        if (
          inCamp(pt) ||
          blocked(pt.x, pt.z, false, 1.04) ||
          lavaDistance(pt.x, pt.z) < 3 ||
          group(a).some((m) => distance(m, pt) < gap * 0.94)
        )
          continue;
        a.herd.push({ ...pt, id: id + '-' + i, species, yaw, speed: 0 });
        break;
      }
    }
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

  sites = new Map();
  previousGrass = new Map();
  shots = [];

  seeps(nodes, players, t, sea, borrow) {
    const grass = [];
    for (const n of nodes) {
      if (n.kind !== 'acid') continue;
      const key = 'seep-' + n.area;
      let site = this.sites.get(key);
      if (site && (site.x !== n.x || site.z !== n.z || site.until !== n.until)) {
        this.previousGrass.set(key, site.grass);
        for (const gKey of [key, key + '-1', key + '-2']) {
          const old = this.visits.get(gKey);
          if (old) {
            old.guard = false;
            if (!old.target) depart(old, t);
          }
        }
        this.sites.delete(key);
        site = null;
      }
      const previous = this.previousGrass.get(key);
      if (previous && players.some((p) => previous.some((g) => distance(p, g) < 112))) grass.push(...previous);
      else this.previousGrass.delete(key);
      if (n.until > t) continue;
      if (!site) {
        // A site has one roll across reconnects and server restarts.
        const guard = seepGuard(n);
        const pack = seepGuardPack(n);
        site = { x: n.x, z: n.z, until: n.until, seed: guard.seed, roll: guard.roll, species: guard.species, pack, grass: grassAt(n) };
        this.sites.set(key, site);
      }
      grass.push(...site.grass);
      if (site.done || site.roll >= 1 || this.visits.has(key) || blocked(n.x, n.z, false, sea)) continue;
      if (!players.some((p) => distance(p, n) < 340) || t < site.retry) continue;
      site.retry = t + 2;
      // Tighter guard patrols around acid seeps with multiple predators on far seeps.
      const tight = ((site.seed >>> 8) & 1) === 0;
      const buildRoute = (offsetIdx) => {
        const outerMin = (tight ? 16 : 22) + offsetIdx * 6;
        const outerSpan = tight ? 16 : 24;
        const minGap = tight ? 10 : 14;
        const route = [];
        for (let i = 0; i < 120 && route.length < 4; i++) {
          const passNear = route.length === 0;
          const reach = passNear ? 12 + offsetIdx * 5 + (i % 12) : outerMin + ((i * 13 + offsetIdx * 7) % outerSpan);
          const pt = towards(n, i * 1.9 + n.z + offsetIdx * 2.1 + (site.seed & 15) * 0.4, reach);
          if (
            Math.hypot(pt.x, pt.z) < 76 ||
            blocked(pt.x, pt.z, false, 1.04) ||
            lavaDistance(pt.x, pt.z) < 4 ||
            (passNear && !clearLine(n, pt, sea)) ||
            route.some((q) => distance(q, pt) < minGap) ||
            (route.length && !clearLine(route.at(-1), pt, sea))
          )
            continue;
          route.push(pt);
        }
        if (route.length < 2) {
          for (let i = 0; i < 90 && route.length < 3; i++) {
            const pt = towards(n, i * 2.4 + n.z + offsetIdx * 2.1, 14 + (i % 24));
            if (
              Math.hypot(pt.x, pt.z) < 76 ||
              blocked(pt.x, pt.z, false, 1.04) ||
              lavaDistance(pt.x, pt.z) < 4 ||
              !clearLine(n, pt, sea) ||
              route.some((q) => distance(q, pt) < 10) ||
              (route.length && !clearLine(route.at(-1), pt, sea))
            )
              continue;
            route.push(pt);
          }
        }
        return route;
      };
      const primaryRoute = buildRoute(0);
      if (primaryRoute.length < 2 || players.some((p) => distance(p, primaryRoute[0]) < 42)) continue;
      if (site.roll >= 0.85 && site.pack.length <= 1 && borrow(n, towards(n, face(n, primaryRoute[0]), 7))) {
        site.done = true;
        continue;
      }
      const primary = createVisit('dino-' + ++this.serial, site.species, t, primaryRoute);
      primary.guard = true;
      this.visits.set(key, primary);
      for (let g = 1; g < site.pack.length; g++) {
        const flankRoute = buildRoute(g);
        if (flankRoute.length < 2 || players.some((p) => distance(p, flankRoute[0]) < 34)) continue;
        const flanker = createVisit('dino-' + ++this.serial, site.pack[g], t, flankRoute);
        flanker.guard = true;
        this.visits.set(key + '-' + g, flanker);
      }
      site.done = true;
    }
    for (const p of players)
      fieldGrass.set(
        p,
        grass.filter((g) => distance(g, p) < 112)
      );
  }

  effects(p, t) {
    return this.shots
      .filter((s) => distance(p, s) < 100)
      .map(({ id, x, z, until, start, duration }) => ({
        id,
        x,
        z,
        pool: !!until,
        flight: min(1, (t - start) / duration),
      }));
  }

  acid(players, t, dt, sea, rescue) {
    this.shots = this.shots.filter((s) => !(t > s.until));
    for (const s of this.shots) {
      const p = s.target;
      const vulnerable = players.includes(p) && free(p) && !isPerched(p) && !p.dodge && !p.dive;
      let damage = 0;
      if (!s.until) {
        const step = min(distance(s, s.dest), 20 * dt);
        const next = towards(s, face(s, s.dest), step);
        const wall = blocked(next.x, next.z, true, sea) || !clearLine(s, next, sea, true);
        if (!wall) Object.assign(s, next);
        const hit = !wall && vulnerable && distance(p, s) < 1.35;
        if (wall || hit || distance(s, s.dest) < 0.05) {
          s.until = t + 4;
          s.next = t + 0.99;
          if (hit) {
            damage = 25;
            p.acidSlow = t + 1.6;
          }
        }
      } else if (t >= s.next) {
        s.next += 1;
        if (vulnerable && distance(s, p) < 2.2 && clearLine(s, p, sea, true)) damage = 5;
      }
      if (damage) {
        if (p.hp <= damage) rescue(p, s.id, dilo);
        else {
          p.hp -= damage;
          p.hurt = 0.35;
        }
      }
    }
  }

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
      let onTrail = false,
        byWater = false,
        risk = 1;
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
    if (state.loud < (p.acid ? 1.5 : 2) || t < state.retry || Math.hypot(p.x, p.z) < 136) return;
    const key = 'trail-' + region(p.x, p.z);
    if (this.visits.has(key)) return;
    const pass = intercept(p, players, sea, Math.random() < 0.5 ? 1 : -1);
    if (!pass) {
      state.retry = t + 1;
      return;
    }
    state.done = true;
    const chance = (p.acid ? 0.88 : p.haul.length > 1 ? 0.64 : 0.48) + (night ? 0.16 : 0);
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
      if (!a.guard && !a.target && !a.meatBait && t - a.start > 240 && a.mode !== 'leave') depart(a, t);
      if (a.mode === 'leave' && t >= a.until && !players.some((p) => group(a).some((m) => distance(m, p) <= 190))) {
        this.visits.delete(area);
        continue;
      }
      const animals = group(a);
      for (const animal of animals) {
        animal.previousSpeed = animal.speed;
        animal.speed = 0;
      }
      if (a.mode === 'leave') {
        if (distance(a, a.exit) < 2 || (!a.previousSpeed && t >= a.until)) {
          a.exit = towards(a, a.yaw + (a.previousSpeed ? 0 : 1.4), 45);
          a.until = t + 2;
        }
        move(a, a.exit, a.repelled ? 7.5 : 2.6, dt, sea);
      } else if (!isPredator(a.species) && t > a.start + 4) {
        if (!defend(a, animals, players, t, dt, sea, rescue, (p) => this.hunting(p))) patrol(a, t, dt, sea);
      } else if (a.meatBait && stepMeatBait(a, t, dt, sea, players, (owner, msg) => {
        const who = players.find((q) => q.id === owner);
        if (who) note(who, msg);
      })) {
        // Busy with the Goat Meat.
      } else if (t <= a.start + 4) {
        patrol(a, t, dt, sea);
      } else {
        if (!a.target) {
          if (!a.guard && t > a.start + 185) depart(a, t);
          else if (a.guard && t < a.rest) patrol(a, t, dt, sea);
          else {
            const { prey, sound } = notice(a, animals, players, sea, night, (p) => this.hunting(p));
            if (prey && !(a.mode === 'feed' && t < a.until && prey.d > 18) && !(a.mode === 'investigate' && a.interest?.rock && t < a.until && prey.d > 8 && !noise(prey.p))) stalk(a, prey, t, dt, sea, night);
            else {
              forage(a, t, dt, sea, sound, kills, takePrey, this.visits);
              yieldCarcass(a, t, sea, this.visits);
            }
          }
        }
        if (a.target) pursue(a, animals, t, dt, sea, players, rescue, note);
      }
      if (a.species === spino) swim(a, t, dt, sea);
      if (a.shot) {
        this.shots.push(a.shot);
        a.shot = null;
      }
      flank(a, t, dt, sea);
      followHerd(a, t, dt, sea);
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
    this.acid(players, t, dt, sea, rescue);
    const bodies = Array.from(this.visits.values()).flatMap(group);
    for (const p of players) {
      if (isPerched(p)) {
        contacts.set(p, []);
        continue;
      }
      const near = bodies.filter((m) => distance(m, p) < 17);
      contacts.set(p, near);
      if (!hitsBody(near, p.x, p.z)) continue;
      // Prefer the shortest clear slide as a moving animal crosses the miner.
      outer: for (let r = 0.12; r < 5; r += 0.14)
        for (let j = 0; j < 24; j++) {
          const q = towards(p, (j * Math.PI) / 12, r);
          if (
            !hitsBody(near, q.x, q.z) &&
            !blocked(q.x, q.z, true, sea) &&
            clearLine(p, q, sea, true) &&
            lavaDistance(q.x, q.z) > 0
          ) {
            Object.assign(p, q);
            break outer;
          }
        }
    }
  }

  // React to a landed thrown rock: pull patrolling/stalking predators to investigate;
  // guards stay leashed within ROCK_GUARD_MAX_PULL of their seep post; pursuing dinos rarely peel off.
  hearRock(rock, radius, t, sea, testRoll) {
    const distracted = [];
    const resisted = [];
    const targetPt = { x: rock.toX, z: rock.toZ };
    for (const a of this.visits.values()) {
      if (!isPredator(a.species) || a.mode === 'leave') continue;
      if (distance(a, targetPt) > radius) continue;
      const name = a.wings ? 'Velociraptor pack' : a.species === predator ? 'T. rex' : dinosaurs[a.species].name;
      let dest = targetPt;
      if (a.guard && a.route?.[0]) {
        dest = clampPullPoint(a.route[0], targetPt, ROCK_GUARD_MAX_PULL);
      }
      if (!a.target) {
        a.watching = null;
        a.shadowStart = null;
        a.interest = { x: dest.x, z: dest.z, rock: true };
        a.mode = 'investigate';
        a.until = t + (a.guard ? 7.5 : 10.5);
        distracted.push(name);
      } else {
        if (a.mode === 'bite' || a.mode === 'spit') {
          resisted.push(name);
          continue;
        }
        const chance = min(0.35, ROCK_PURSUIT_BASE_CHANCE + (rock.distractionBonus || 0) * 0.45);
        const roll = typeof testRoll === 'number' ? testRoll : Math.random();
        if (roll < chance) {
          a.target = null;
          a.treeWaitUntil = null;
          a.aim = null;
          a.wind = 0;
          a.watching = null;
          a.interest = { x: dest.x, z: dest.z, rock: true };
          a.mode = 'investigate';
          a.until = t + (a.guard ? 7.5 : 10.5);
          distracted.push(name);
        } else {
          resisted.push(name);
        }
      }
    }
    return { distracted, resisted };
  }

  // Goat meat: strong scent. Idle predators reliably go eat; pursuing predators usually break off.
  // Guards may stray up to MEAT_GUARD_MAX_PULL from their seep post.
  smellMeat(piece, t, sea, testRoll) {
    const lured = [];
    const resisted = [];
    const targetPt = { x: piece.toX, z: piece.toZ };
    for (const a of this.visits.values()) {
      if (!isPredator(a.species) || a.mode === 'leave') continue;
      if (a.meatBait?.piece === piece) continue;
      piece.judged ??= new Set();
      if (piece.judged.has(a.id)) continue;
      if (a.guard && t < (a.meatIgnoreUntil || 0)) continue;
      const reach = MEAT_SMELL_RADIUS + (a.guard ? 6 : 0);
      if (distance(a, targetPt) > reach) continue;
      const name = a.wings ? 'Velociraptor pack' : a.species === predator ? 'T. rex' : dinosaurs[a.species].name;
      let dest = targetPt;
      if (a.guard && a.route?.[0] && distance(a.route[0], targetPt) > MEAT_GUARD_MAX_PULL) continue;
      piece.judged.add(a.id);
      const pursuing = !!a.target;
      if (pursuing) {
        if (a.mode === 'bite' || a.mode === 'spit') {
          resisted.push(name);
          continue;
        }
        const roll = typeof testRoll === 'number' ? testRoll : Math.random();
        if (roll >= MEAT_PURSUIT_CHANCE) {
          resisted.push(name);
          continue;
        }
      }
      a.target = null;
      a.treeWaitUntil = null;
      a.aim = null;
      a.wind = 0;
      a.watching = null;
      a.shadowStart = null;
      a.inspect = null;
      a.meatBait = {
        piece,
        x: dest.x,
        z: dest.z,
        owner: piece.owner,
        giveUpAt: t + MEAT_TRAVEL_TIMEOUT,
        eating: false,
        pursuing,
      };
      a.interest = { x: dest.x, z: dest.z, meat: true };
      a.mode = 'investigate';
      a.until = t + MEAT_TRAVEL_TIMEOUT;
      lured.push({ name, pursuing, guard: !!a.guard });
    }
    return { lured, resisted };
  }

  view(p, t) {
    const seen = [];
    for (const a of this.visits.values()) {
      const targeting = a.target === p;
      const left = targeting && a.mode === 'search'
        ? a.until - t
        : targeting && a.mode === 'treeWait' && a.treeWaitUntil
          ? max(0, a.treeWaitUntil - t)
          : undefined;
      for (const [i, member] of group(a).entries()) {
        const d = distance(member, p);
        if (d > 190) continue;
        const { id, species, x, z, yaw, speed } = member;
        const waiting = (a.aim || (!isPredator(a.species) && a.target)) && i !== a.striker;
        const fade = max(0, min(1, (t - a.start) / 2, (190 - d) / 36));
        seen.push({
          id,
          species,
          x,
          z,
          yaw,
          speed,
          wind: waiting ? 0 : a.wind,
          mode: waiting
            ? isPredator(a.species)
              ? 'chase'
              : 'walk'
            : i && a.herd && !a.target
              ? member.mode
              : i && a.mode === 'feed'
                ? 'listen'
                : a.mode,
          aim: waiting ? undefined : a.aim || undefined,
          pack: a.wings ? a.id : undefined,
          herd: a.herd?.length ? a.id : undefined,
          swimming: a.swimming,
          submerged: a.submerged || undefined,
          wounded: a.wounded,
          stalking: a.watching === p || undefined,
          meal: !i && a.mode === 'feed' ? a.interest?.meal?.id : undefined,
          meat: a.meatBait ? (a.meatBait.eating ? 'eating' : 'going') : undefined,
          targeting: targeting && (isPredator(a.species) || i === a.striker),
          fade,
          left,
          quiet: targeting && a.mode === 'search' && a.quiet != null,
        });
      }
    }
    return seen;
  }
}
