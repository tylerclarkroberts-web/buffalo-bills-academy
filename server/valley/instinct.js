// The journal and the simulation share the same field notes. Bait
// preferences describe how these creatures act in the valley.
import { species } from './catalog.js';
import { blocked, clearLine, distance, inCamp } from './land.js';

const notes = {
  hallucinochrysa: ['shy', 'pollen', 'Pollen draws the shy ones. The boot sticks to its route.'],
  darwinylus: ['shy', 'pollen', 'Walk up with pollen. Running scatters the beetles.'],
  arthropleura: ['territorial', 'sap', 'Leave sap outside the nest to draw the plates away.'],
  pulmonoscorpius: ['stalker', 'sap', 'Lose the tail behind a trunk, then set out sap.'],
  pseudopulex: ['stalker', 'sap', 'Watch behind you. Set down sap before the flea springs.'],
  chimerarachne: ['stalker', 'sap', 'Sneak past the silk or draw it out with sap.'],
  titanomyrma: ['territorial', 'pollen', 'Place pollen short of the nest. The queen comes to you.'],
  ceratomyrmex: ['stalker', 'sap', 'Break its line of sight before the jaws close. It likes sap.'],
  kalligramma: ['shy', 'pollen', 'Bring pollen and slow down when the eyespots turn.'],
  isotelus: ['territorial', 'brine', 'Draw it off the mud with brine before walking in.'],
  hallucigenia: ['shy', 'brine', 'Walk softly and let the spines come to the brine.'],
  callichimaera: ['territorial', 'brine', 'Set brine at the edge of the nest. Stay out of the middle.'],
  opabinia: ['stalker', 'brine', 'Five eyes. One rock hides you from all five. Bring brine.'],
  jaekelopterus: ['territorial', 'brine', 'Bait the bank with brine. Sprinting wakes the whole estuary.'],
  anomalocaris: ['stalker', 'brine', 'Set brine in open water before the shadow closes in.'],
  secondhand: ['stalker', 'sap', 'Break sight to reset its clock. Set out sap while it looks away.'],
  uniontick: ['territorial', 'sap', 'Leave sap outside the picket line. It takes its break there.'],
  euphoberia: ['territorial', 'sap', 'Back away from the nest and lay sap on the trail.'],
  mazothairos: ['shy', 'pollen', 'Six wings beat two boots. Sneak in with pollen.'],
  eophyllium: ['shy', 'sap', 'Let the leaf come to the sap. Running sends it skittering.'],
  archaboilus: ['territorial', 'pollen', 'Place pollen outside the singing ground. Approach quietly.'],
  mesophyletis: ['shy', 'sap', 'Lay sap where the snout can see it. No sprinting.'],
  aethiocarenus: ['territorial', 'sap', 'Sneak around its nest or tempt it out with sap.'],
  jeholopsyche: ['shy', 'pollen', 'Walk the last stretch. The long tube follows pollen.'],
  cascoplecia: ['stalker', 'pollen', 'It follows loud boots. Sneak close and leave pollen.'],
  marrella: ['shy', 'brine', 'A sprint spooks the crab. Walk in with brine.'],
  wiwaxia: ['territorial', 'brine', 'Set brine between you and the nest. Let it cross first.'],
  tokummia: ['stalker', 'brine', 'Lose it behind a rock or distract it with brine.'],
  aegirocassis: ['shy', 'brine', 'Even a giant bolts at a run. Set brine and wait.'],
  rhyniella: ['shy', 'pollen', 'Sneak up with pollen before the tail springs.'],
  mazoscolopendra: ['stalker', 'sap', 'Leave sap on the trail before it catches up.'],
  mongolarachne: ['stalker', 'sap', 'Use a boulder to shake it, then lure it back with sap.'],
  gigatitan: ['territorial', 'pollen', 'Leave pollen on the rim. Keep your boots off its nest.'],
};
export const temperament = (id) => notes[id]?.[0];
export const baitFor = (id) => notes[id]?.[1];
export const tip = (id) => notes[id]?.[2];
export const lureRadius = 26;
const leash = 32;

// clearLine covers terrain. Camp is walkable, so also check the point on
// the segment nearest its centre, even if both ends are outside the fence.
function visible(a, b, sea) {
  const x = b.x - a.x,
    z = b.z - a.z;
  const u = Math.max(0, Math.min(1, -(a.x * x + a.z * z) / (x * x + z * z || 1)));
  return !inCamp({ x: a.x + u * x, z: a.z + u * z }) && clearLine(a, b, sea);
}

function approach(w, goal, walk, speed, stop) {
  const { x, z } = w;
  walk(w, goal, speed, stop);
  // The shared walker may bend around a rock on the edge of camp.
  if (inCamp(w) || distance(w, w.refuge || w.home) > leash) Object.assign(w, { x, z });
}

function flee(w, p, walk, rank, sea) {
  const away = Math.atan2(w.x - p.x, p.z - w.z);
  for (const turn of [0, 0.8, -0.8, 1.48, -1.48]) {
    const goal = { x: w.x + 3 * Math.sin(away + turn), z: w.z - 3 * Math.cos(away + turn) };
    if (distance(goal, w.refuge || w.home) > leash || blocked(goal.x, goal.z, false, sea) || !visible(w, goal, sea))
      continue;
    w.behavior = 'flee';
    approach(w, goal, walk, 6 + rank * 0.6, 0.1);
    return;
  }
}

// Do not persist a miner's identity or a half-finished ambush in a save.
const shadows = new WeakMap();

// true spends this tick, a miner hands off to ordinary combat, null grazes.
export function instinct(w, nearby, t, walk, sky = {}) {
  const { sea } = sky;
  if (w.owner || w.contest || w.aim || !w.home || inCamp(w)) return null;
  const home = w.refuge || w.home;
  const shadow = shadows.get(w);
  shadows.delete(w);
  const prey = w.aggro && nearby.find((p) => p.id === w.aggro);
  w.behavior = null;
  if (prey && !prey.safe && distance(w, prey) <= 21 && distance(w, home) <= leash && visible(w, prey, sea)) return prey;
  w.aggro = null;
  if (distance(w, home) > leash) return null;

  // The inspector's boot stays on its short patrol for everyone's first hunt.
  if (w.boot) return nearby.find((p) => !p.safe && distance(w, p) < 6 && visible(w, p, sea)) ?? null;

  let bait,
    nearest = lureRadius;
  for (const { lure } of nearby) {
    if (lure?.kind !== 'bait' || lure.bait !== baitFor(w.species) || !(lure.until > t)) continue;
    const d = distance(w, lure);
    if (d > nearest || distance(home, lure) > leash || blocked(lure.x, lure.z, false, sea) || !visible(w, lure, sea))
      continue;
    nearest = d;
    bait = lure;
  }
  if (bait) {
    w.yaw = Math.atan2(bait.x - w.x, w.z - bait.z);
    w.behavior = nearest <= 1.5 ? 'feed' : 'lured';
    if (w.altitude != null) w.foodDistance = nearest;
    if (nearest > 1.5) approach(w, bait, walk, 3.4, 1.3);
    return true;
  }

  const kind = temperament(w.species),
    rank = species[w.species].rank;
  const guard = kind === 'territorial';
  const range = (kind === 'shy' ? 10 : 16) + 2 * rank;
  let target,
    closest = Infinity;
  for (const p of nearby) {
    // A downpour masks footsteps. Existing aggro and the boot are unaffected.
    const noise = (p.running ? 1.6 : p.sneaking ? 0.42 : 1) * (1 - (sky.gale || 0) * 0.32);
    const d = distance(guard ? home : w, p) / noise;
    if (p.safe || d > range || distance(home, p) > leash) continue;
    // A quiet observer nearby cannot mask another miner's sprint.
    const priority = kind === 'shy' && !p.running ? range + 1 + d : d;
    if (priority >= closest || !visible(w, p, sea)) continue;
    closest = priority;
    target = p;
  }
  if (!target) return null;

  w.yaw = Math.atan2(target.x - w.x, w.z - target.z);
  w.behavior = 'alert';
  if (kind === 'shy') {
    if (target.running) flee(w, target, walk, rank, sea);
  } else if (guard) {
    if (closest < 7 + rank && distance(w, target) <= 21) return target;
    // Stand between the intruder and the nest rather than chasing a miner
    // who happens to pass near the far end of a patrol.
    w.behavior = 'defend';
    const k = 3 / Math.max(3, distance(home, target));
    const post = { x: home.x + k * (target.x - home.x), z: home.z + k * (target.z - home.z) };
    if (!blocked(post.x, post.z, false, sea) && visible(w, post, sea)) approach(w, post, walk, 3.6, 0.3);
  } else {
    const run = target.run ?? target.id;
    const same = shadow && shadow.run === run && shadow.home === home && t - shadow.seen <= 3;
    const track = same ? shadow : { run, home, since: t };
    track.seen = t;
    const elapsed = t - track.since;
    if (elapsed >= 2.2 && distance(w, target) <= 18) return target;
    shadows.set(w, track);
    if (elapsed < 1.75 || distance(w, target) > 18) {
      w.behavior = 'stalk';
      approach(w, target, walk, 3.6 + rank * 0.5, 6);
    }
  }
  return true;
}
