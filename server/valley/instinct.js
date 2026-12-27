// The journal and the simulation share the same field notes. Bait
// preferences describe how these creatures act in the valley.
import { lampReaches, nearbyHide } from './dinosaurField.js';
import { species } from './catalog.js';
import { blocked, clearLine, distance, inCamp } from './land.js';

const notes = {
  archaea: ['stalker', 'sap', 'Look above the egg sacs in the Understory. Draw the jaws down with sap.'],
  megamonodontium: ['territorial', 'sap', 'Sneak to the rim. Leave sap outside the hinge and back off.'],
  douglassarachne: ['territorial', 'sap', 'Sap draws the briar out of its thorny disguise.'],
  sirenobethylus: ['stalker', 'pollen', 'Set pollen in a clearing. Study it while the clamp is open.'],
  deinocroton: ['stalker', 'sap', 'Follow shed feathers. Watch quietly while it drinks, or set sap.'],
  meganeuropsis: ['stalker', 'pollen', 'Bring it down with pollen. Its shadow moves faster than you do.'],
  pambdelurion: ['territorial', 'brine', 'Lay brine beside the buried ring. Keep your boots off the plates.'],
  sanctacaris: ['stalker', 'brine', 'Set brine near the shallows and back away before ten claws fan open.'],
  pterygotus: ['territorial', 'brine', 'Lay brine at the water line. Sprinting brings the paddles out fast.'],
  clatrotitan: ['territorial', 'pollen', 'Follow the wing drums with pollen. Step inside when the gong rises.'],
  coxoplectoptera: ['stalker', 'pollen', 'Set pollen below the amber boughs and sidestep its drop.'],
  hurdia: ['shy', 'brine', 'Walk softly with brine before the hollow prow stirs up a silt cloud.'],
  hibbertopterus: ['territorial', 'brine', 'Leave brine on the mudflat. Cut across the wake when the blades comb in.'],
  brontoscorpio: ['stalker', 'sap', 'Set sap clear of the cinder ridge and watch the stinger glow.'],
  dynastes: ['territorial', 'sap', 'A rare Level 25+ titan in Fern Hollow. Its twin horns shatter the ground — roll fast.'],
  goliathscorpio: ['stalker', 'sap', 'A rare Level 26+ emperor on Cinder Ridge. Watch the jagged claws and blisteringly fast tail strike.'],
  acidpulex: ['stalker', 'brine', 'The rarest nightmare in Shaft 13. Gorged on mine acid, bloodthirsty, enormous, and brutally fast to dodge.'],
  hallucinochrysa: ['shy', 'pollen', 'Pollen draws the shy ones. Look for a moving heap of leaves.'],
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
// A single pair of eyes follows each miner. Neither the miner's identity nor a
// stale warning should follow them into another trip.
const watches = new WeakMap();
const prowlers = new Set(['chimerarachne', 'ceratomyrmex', 'pseudopulex', 'mazoscolopendra', 'mongolarachne']);
export const watching = (w, p) => w.behavior === 'prowl' && shadows.get(w)?.run === (p.run ?? p.id);
export const burrows = (id) => prowlers.has(id) || id === 'pulmonoscorpius';

// A pounce is committed to a fixed point. Only advance along a clear path,
// and leave the last metre open so the animal doesn't overlap the miner.
export function advancePounce(w, previous, move, sea) {
  const mark = w.aim;
  if (w.wind <= 0.65 || !visible(w, mark, sea)) return;
  const left = distance(w, mark);
  if (left <= 1.2) return;
  const start = Math.max(previous, 0.65);
  const fraction = ((w.wind - start) / (1 - start)) * (1 - 1.2 / left);
  move(w, (mark.x - w.x) * fraction, (mark.z - w.z) * fraction, sea);
}

const concealment = {
  archaea: 'perch',
  megamonodontium: 'buried',
  douglassarachne: 'thicket',
  pambdelurion: 'buried',
  deinocroton: 'drinking',
};

// Running wakes a buried hunter sooner. Lures, active claims and a
// committed wind-up take priority over this idle ambush cycle.
function ambush(w, nearby, t, sea) {
  const phase = (t + w.rhythm) % 32;
  const meal = phase >= 24;
  const posture = concealment[w.species];
  let closest = 20;
  for (const p of nearby) {
    const d = distance(w, p);
    if (p.safe || p.duel || p.hunt || d > 20 || !visible(w, p, sea)) continue;
    // Track the nearest footfall from the canopy. Lock the orientation
    // when prey enters the scene so its path stays fixed for all viewers.
    if (posture === 'perch' && phase < 21 && d < closest) {
      closest = d;
      w.yaw = Math.atan2(p.x - w.x, w.z - p.z);
    }
    const sentPartner = p.target === w.id && p.partner?.hp && distance(p.partner, w) <= 5;
    const range = p.sneaking ? 2.2 : p.running ? 10 : 5.5;
    if (sentPartner || (d < range && (!meal || p.running))) {
      w.behavior = 'alert';
      return p;
    }
  }
  w.behavior = meal ? 'feed' : posture === 'drinking' && phase < 8 ? 'sleep' : posture;
  return true;
}

// true spends this tick, a miner hands off to ordinary combat, null grazes.
export function instinct(w, nearby, t, walk, sky = {}, eating = false) {
  const { sea } = sky;
  if (w.owner || w.contest || w.aim || !w.home || inCamp(w)) return null;
  const home = w.refuge || w.home;
  const shadow = shadows.get(w);
  shadows.delete(w);
  const prey = w.aggro && nearby.find((p) => p.id === w.aggro);
  w.behavior = null;
  const nightHunter = sky.night && prowlers.has(w.species);
  if (
    prey &&
    !prey.safe &&
    !(nightHunter && (prey.hunt || prey.duel)) &&
    distance(w, prey) <= 21 &&
    distance(w, home) <= leash &&
    visible(w, prey, sea)
  )
    return prey;
  w.aggro = null;
  if (distance(w, home) > leash) return null;

  // The rail-side lacewing stays on its short patrol.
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

  // A successful meal buys a quiet window for research. Bait and combat
  // still interrupt it, so a feeding predator can be tempted or challenged.
  if (eating) return null;
  if (concealment[w.species]) return ambush(w, nearby, t, sea);
  const nocturnal = nightHunter && !(w.exposed > t);
  const kind = temperament(w.species),
    rank = species[w.species].rank;
  const guard = kind === 'territorial';
  const range = (nocturnal ? 24 : kind === 'shy' ? 10 : 16) + 2 * rank;
  let target,
    closest = Infinity;
  for (const p of nearby) {
    if (nightHunter) {
      const current = watches.get(p);
      if (p.hunt || p.duel || p.swimming || (current?.until > t && current.w !== w)) continue;
    }
    // A downpour masks footsteps. Existing aggro and the rail-side lacewing are unaffected.
    const sprint = p.acid || p.haul?.length ? 2.15 : 1.6;
    const noise = (p.running ? sprint : p.sneaking ? 0.42 : 1) * (1 - (sky.gale || 0) * 0.32);
    const lit = nightHunter && lampReaches(p, w) && !(p.sneaking && nearbyHide(p));
    const d = distance(guard ? home : w, p) / (lit ? Math.max(1.5, noise) : noise);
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
    const same =
      shadow &&
      shadow.run === run &&
      shadow.home === home &&
      shadow.nocturnal === nocturnal &&
      t - shadow.seen <= (nocturnal ? 0.16 : 3);
    const track = same ? shadow : { run, home, nocturnal, since: t };
    track.seen = t;
    const elapsed = t - track.since;
    if (nocturnal) {
      // A hunter reveals itself for at least 2.5 s before the ordinary
      // telegraph. Sneaking or breaking sight during that time shakes it.
      if (elapsed >= 2.5 && distance(w, target) <= 12 && !(w.cooldown > t)) {
        w.aggro = target.id;
        w.from = t;
        w.at = t + 1.65;
        w.wind = 0.001;
        w.aim = { x: target.x, z: target.z, r: 3.35, pounce: true };
        watches.set(target, { until: t + 12 });
      } else {
        shadows.set(w, track);
        watches.set(target, { w, until: t + 0.35 });
        w.behavior = 'prowl';
        approach(w, target, walk, 4.6, 7);
      }
      return true;
    }
    if (elapsed >= 2.2 && distance(w, target) <= 18) return target;
    shadows.set(w, track);
    if (elapsed < 1.75 || distance(w, target) > 18) {
      w.behavior = 'stalk';
      approach(w, target, walk, 3.6 + rank * 0.5, 6);
    }
  }
  return true;
}
