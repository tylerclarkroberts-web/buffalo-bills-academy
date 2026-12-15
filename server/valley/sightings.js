// Shared, temporary scenes involving the actual animals in the valley.
// Keep references outside the save. No borrowed prey, eggs or fish enter
// the catch pool, take a spawn, or create an extra target for a partner.
import { blocked, clearLine, distance, height, inCamp, waterDepth } from './land.js';
import { temperament } from './instinct.js';
import { flightProfile } from './flight.js';

export const duration = { court: 6, mate: 5, lay: 4, eggs: 16, duel: 5, fish: 7, prey: 6, swoop: 4.5 };
const watchers = new Set(['hallucinochrysa', 'euphoberia', 'rhyniella', 'mesophyletis']);
const fishers = new Set(['callichimaera', 'opabinia', 'jaekelopterus', 'anomalocaris', 'tokummia']);
const hunters = new Set([
  'pulmonoscorpius',
  'chimerarachne',
  'ceratomyrmex',
  'mazoscolopendra',
  'mongolarachne',
  'aethiocarenus',
]);
const { cos, sin, atan2, abs, floor } = Math;
const face = (a, b) => atan2(b.x - a.x, a.z - b.z);
const offset = (a, yaw, d) => ({ x: a.x + sin(yaw) * d, z: a.z - cos(yaw) * d });
const dry = (a, sea) => !waterDepth(a.x, a.z, sea);
const reachable = (a, b, sea) =>
  !inCamp(b) && !blocked(b.x, b.z, false, sea) && distance(b, a.home) < 29 && clearLine(a, b, sea);

// Approach a fishing spot on foot. Only the fry may cross into deep water.
// The extra ring of samples keeps the fry's turn inside the channel.
function fishing(w, sea) {
  for (let k = 0; k < 6; k++) {
    for (let j = 0; j < 12; j++) {
      const angle = w.rhythm + (j * Math.PI) / 6;
      const bank = offset(w, angle, k * 1.65);
      const fish = offset(bank, angle, 2.15);
      if (waterDepth(fish.x, fish.z, sea) < 0.56 || blocked(fish.x, fish.z, true)) continue;
      if (waterDepth(bank.x, bank.z, sea) > 0.54 || !reachable(w, bank, sea)) continue;
      if (height(bank.x, bank.z) > 1.1) continue;
      if (
        [0, 1, 2, 3].some((i) => {
          const q = offset(fish, (i * Math.PI) / 2, 0.72);
          return waterDepth(q.x, q.z, sea) < 0.26 || blocked(q.x, q.z, true);
        })
      )
        continue;
      return { kind: 'fish', goals: [bank], site: fish };
    }
  }
}

// A coal centipede strikes just outside its real burrow, then backs in
// with a struggling beetle. Retain the ordinary ambush on steep slopes.
function atDen(w, sea) {
  if (distance(w, w.home) > 12 || !dry(w.home, sea)) return;
  const den = { x: w.home.x, z: w.home.z };
  for (let i = 0; i < 8; i++) {
    const yaw = w.yaw + i * 2.4;
    const goal = offset(den, yaw, 2.85);
    const prey = offset(goal, yaw, 1.92);
    if (!dry(goal, sea) || !dry(prey, sea) || !reachable(w, goal, sea)) continue;
    if (blocked(prey.x, prey.z, false, sea) || !clearLine(den, prey, sea)) continue;
    if (abs(height(goal.x, goal.z) - height(prey.x, prey.z)) > 0.54) continue;
    return { kind: 'prey', goals: [goal], site: { ...prey, den } };
  }
}

// A lone grazer follows a passing griffinfly. The two airborne animals
// are local scenery, sharing a clock and a clear corridor for all viewers.
function flyby(w, sea) {
  if (w.boot || !dry(w, sea)) return;
  for (let i = 0; i < 4; i++) {
    const yaw = w.yaw + i * 0.78;
    const a = offset(w, yaw, -12),
      b = offset(w, yaw, 12);
    if (inCamp(a) || inCamp(b) || !clearLine(a, b, sea, true)) continue;
    return { kind: 'swoop', goals: [{ x: w.x, z: w.z }], site: { x: w.x, z: w.z, yaw } };
  }
}

function ambush(w, sea) {
  if (!dry(w, sea)) return;
  for (let i = 0; i < 8; i++) {
    const site = offset(w, w.yaw + i * 2.4, 1.92);
    if (dry(site, sea) && reachable(w, site, sea) && abs(height(w.x, w.z) - height(site.x, site.z)) < 0.52)
      return { kind: 'prey', goals: [{ x: w.x, z: w.z }], site };
  }
}

function meeting(a, b, sea, duel) {
  const center = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  const angle = face(a, b);
  const size = ((a.specimen?.scale || 100) + (b.specimen?.scale || 100)) / 200;
  const span = (a.species === 'arthropleura' ? 1.35 : a.species === 'rhyniella' ? 0.72 : 1) * size;
  const radius = span * (duel ? 1.32 : 0.66);
  const goals = [offset(center, angle, -radius), offset(center, angle, radius)];
  if (!reachable(a, goals[0], sea) || !reachable(b, goals[1], sea) || !clearLine(...goals, sea)) return;
  if (abs(height(goals[0].x, goals[0].z) - height(goals[1].x, goals[1].z)) > 0.68) return;
  // The two abdomens meet side by side. Leave room behind the second
  // partner for the clutch when the pair breaks apart.
  const site = offset(goals[1], angle + Math.PI / 2, 1.18 * span);
  if (!duel && (!dry(site, sea) || !reachable(b, site, sea))) return;
  return { kind: duel ? 'duel' : 'court', goals, site };
}

export class Sightings {
  constructor(onMeal) {
    this.onMeal = onMeal;
  }

  active = new Set();
  roles = new Map();
  next = new WeakMap();
  broods = [];

  // Called on the ecology's one-second neighbourhood scan. Starting times
  // vary by individual. A mating pair can quarrel on a subsequent visit.
  plan(local, players, t, sky, skyAt = () => sky) {
    const { sea } = sky;
    const free = local.filter(
      (w) => !this.roles.has(w) && !flightProfile(w.species) && players.some((p) => !p.safe && distance(w, p) < 58)
    );
    for (const w of free) {
      if (this.roles.has(w)) continue;
      if (!this.next.has(w)) this.next.set(w, t + 1 + floor((w.rhythm || 0) % 6));
      if (this.next.get(w) > t) continue;
      this.next.set(w, t + 9);
      if ([...this.active].some((e) => distance(e.bugs[0], w) < 19)) continue;
      let plan, other;
      if (fishers.has(w.species)) plan = fishing(w, sea);
      if (!plan) {
        const territorial = temperament(w.species) === 'territorial';
        for (const v of free) {
          if (v === w || v.species !== w.species || this.roles.has(v) || distance(v, w) > 24) continue;
          if (this.next.get(v) > t + 9) continue;
          const duel = territorial && (floor(t / 33) + floor(w.rhythm || 0)) % 2 === 0;
          plan = meeting(w, v, sea, duel);
          if (plan) {
            other = v;
            break;
          }
        }
      }
      if (!plan && w.species === 'mazoscolopendra') plan = atDen(w, sea);
      if (!plan && hunters.has(w.species)) plan = ambush(w, sea);
      if (!plan && !sky.night && watchers.has(w.species) && !(skyAt(w).gale > 0.6)) plan = flyby(w, sea);
      if (!plan) continue;
      const bugs = other ? [w, other] : [w];
      const event = { ...plan, bugs, created: t, start: null, seen: [] };
      this.active.add(event);
      bugs.forEach((animal, role) => this.roles.set(animal, { event, role }));
    }
  }

  // This runs only after ordinary interest in miners, bait and threats.
  // If either participant stops volunteering, the pair breaks up that tick.
  play(w, t, walk) {
    const { event: e, role } = this.roles.get(w);
    const { goals, kind, site } = e;
    e.seen[role] = t;
    if (e.start === null) {
      w.behavior = 'graze';
      walk(goals[role], 2.6, 0.055);
      return;
    }
    const u = (t - e.start) / duration[kind];
    if (kind === 'swoop') {
      w.yaw = site.yaw + Math.PI * (1 - u);
      w.behavior = 'graze';
    } else if (kind === 'fish' || kind === 'prey') {
      if (site.den && u > 0.48) walk(site.den, 1.63, 0.06);
      w.yaw = face(w, site);
      w.behavior = u >= (kind === 'fish' ? 0.55 : 0.46) ? 'feed' : kind === 'fish' ? 'fish' : 'chase';
    } else {
      const forward = face(goals[role], goals[1 - role]);
      w.behavior = kind === 'duel' ? 'spar' : kind;
      w.yaw = forward;
      if (kind === 'mate' || kind === 'lay' || kind === 'court') {
        // Turn opposite ways at the end of the display. The first bug
        // wanders off while the second lays, without moving the clutch.
        w.yaw += (Math.PI / 2) * (kind === 'court' ? Math.max(0, (u - 0.74) / 0.26) : 1);
        if (kind === 'lay' && !role) {
          w.behavior = 'graze';
          walk(offset(goals[0], forward, -2.6), 1.22, 0.1);
        }
      }
    }
  }

  finish(t, players, sea) {
    for (const e of this.active) {
      const { bugs, kind, site, goals } = e;
      const lost = bugs.some(
        (w, i) =>
          e.seen[i] !== t ||
          w.owner ||
          w.hidden ||
          players.some((p) => p.target === w.id) ||
          distance(w, goals[i]) > (e.start === null ? 25 : 3.5)
      );
      const interrupted =
        lost ||
        !players.some((p) => distance(p, bugs[0]) < 85) ||
        (kind === 'fish' ? waterDepth(site.x, site.z, sea) < 0.28 : kind !== 'duel' && !dry(site, sea));
      if (!interrupted) {
        if (e.start === null) {
          if (bugs.every((w, i) => distance(w, goals[i]) < 0.16)) e.start = t;
          if (t - e.created < 7) continue;
        } else {
          if (t < e.start + duration[kind]) continue;
          if (kind === 'court' || kind === 'mate') {
            e.kind = kind === 'court' ? 'mate' : 'lay';
            e.start = t;
            continue;
          }
          if (kind === 'lay') this.broods.push({ ...site, start: t });
          if (kind === 'fish' || kind === 'prey') this.onMeal?.(bugs[0], t);
        }
      }
      for (const w of bugs) {
        this.roles.delete(w);
        this.next.set(w, t + (interrupted ? 12 : 30 + (w.rhythm || 0)));
      }
      this.active.delete(e);
    }
    if (this.broods.length) this.broods = this.broods.filter((b) => t - b.start < duration.eggs && dry(b, sea));
  }

  view(w, t) {
    const part = this.roles.get(w);
    if (!part || part.event.start === null || w.owner) return;
    const {
      event: { kind, start, site },
      role,
    } = part;
    if (kind === 'lay' && !role) return;
    const showSite = kind === 'fish' || kind === 'prey' || kind === 'lay' || kind === 'swoop';
    return { kind, role, progress: (t - start) / duration[kind], ...(showSite && site) };
  }
}
