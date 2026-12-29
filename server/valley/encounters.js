import { distance, clearLine, inCamp } from './land.js';

// A move locks its entire footprint when the warning starts. The client draws
// these same circles and islands. A victim in overlapping circles is hit once.
const sets = {
  archaea: [
    { move: 'silk', r: 2.3, time: 1.42, sweep: 3.6, cue: 'Silk tightens · back away' },
    { move: 'shears', r: 2.65, time: 1.07, lane: true, cue: 'Jaws spread · guard your partner' },
  ],
  megamonodontium: [
    { move: 'trapdoor', r: 3.8, time: 1.55, cue: 'Lid lifting · recall and run across the seam' },
  ],
  douglassarachne: [
    { move: 'thorns', r: 7.8, inner: 2.7, time: 1.38, centered: true, cue: 'Spines unfolding · get close' },
  ],
  sirenobethylus: [
    { move: 'feint', r: 6.1, inner: 2.55, time: 1.28, centered: true, cue: 'Wings flare · slip inside' },
    { move: 'clamp', r: 2.6, time: 1.32, cue: 'Clamp open · recall now' },
  ],
  deinocroton: [
    { move: 'latch', r: 2.9, time: 1.24, lane: true, cue: 'Bloodsucker · step out of its path' },
  ],
  meganeuropsis: [
    { move: 'hook', r: 2.2, time: 1.24, lane: true, cue: 'Shadow crossing · sidestep' },
    { move: 'plunge', r: 3.25, time: 1.16, cue: 'Wings fold · recall now' },
  ],
  pambdelurion: [
    { move: 'sand', r: 7.85, inner: 3, time: 1.52, centered: true, cue: 'Sand rising · step inside' },
    { move: 'maw', r: 4.9, time: 1.46, centered: true, cue: 'Teeth closing · get out' },
  ],
  sanctacaris: [
    { move: 'basket', r: 2.75, time: 1.32, cue: 'Ten claws opening · recall now' },
  ],
  pterygotus: [
    { move: 'wake', r: 2.6, time: 1.22, lane: true, cue: 'Paddles surge · sidestep the wake' },
    { move: 'pincer', r: 3.1, time: 1.05, cue: 'Shears snapping · recall your partner' },
  ],
  clatrotitan: [
    { move: 'gong', r: 7.6, inner: 2.8, time: 1.4, centered: true, cue: 'Wing drums rising · step inside' },
    { move: 'glide', r: 2.5, time: 1.2, lane: true, cue: 'Canopy drop · sidestep' },
  ],
  coxoplectoptera: [
    { move: 'ambush', r: 2.4, time: 1.22, lane: true, cue: 'Amber hover breaks · sidestep the drop' },
  ],
  hurdia: [
    { move: 'silt', r: 6.4, inner: 2.5, time: 1.42, centered: true, cue: 'Silt cloud billowing · get close' },
  ],
  hibbertopterus: [
    { move: 'sweep', r: 7.4, inner: 2.8, time: 1.48, centered: true, cue: 'Comb blades pulling · step inside' },
    { move: 'plow', r: 3.1, time: 1.26, lane: true, cue: 'Mud plow charging · cut sideways' },
  ],
  brontoscorpio: [
    { move: 'sting', r: 3.4, time: 1.28, cue: 'Stinger glowing · leave the circle' },
    { move: 'tailwhip', r: 7.2, inner: 2.7, time: 1.36, centered: true, cue: 'Tail sweeping · slip inside' },
  ],
  jaekelopterus: [
    { move: 'breach', r: 3.85, time: 1.25, cue: 'Ripples · leave the circle' },
    { move: 'snap', r: 2.85, time: 0.82, cue: 'Pincers · recall your partner' },
  ],
  anomalocaris: [
    { move: 'flood', r: 2.75, time: 1.22, sweep: 3.9, cue: 'Broadside · back away' },
    { move: 'ebb', r: 2.45, time: 1, sweep: -3.8, cue: 'Return wave · sidestep' },
  ],
  archaboilus: [
    { move: 'song', r: 7.4, inner: 2.8, time: 1.46, centered: true, cue: 'First call · slip inside the ring' },
    { move: 'trill', r: 4.65, time: 1.1, centered: true, cue: 'Second call · back out!' },
  ],
  cascoplecia: [
    { move: 'dive', r: 2.4, time: 1.24, lane: true, cue: 'Horn dive · step to the side' },
    { move: 'gore', r: 2.85, time: 0.89, cue: 'Second horn · guard' },
  ],
  aegirocassis: [
    { move: 'current', r: 3.2, time: 1.37, lane: true, cue: 'Feeding current · run across it' },
    { move: 'filter', r: 5.65, time: 1.26, centered: true, cue: 'Mouth closing · get clear' },
  ],
  gigatitan: [
    { move: 'leap', r: 3.5, time: 1.41, cue: 'Leap · clear the landing' },
    { move: 'shock', r: 7.25, inner: 3.25, time: 1.18, centered: true, cue: 'Shockwave · safe at its feet' },
  ],
  secondhand: [{ move: 'rewind', r: 3.8, time: 1.19, cue: 'Ignore the afterimages · watch the ring' }],
  uniontick: [{ move: 'punch', r: 4.25, time: 1.05, cue: 'Punching out · dodge the bite' }],
  dynastes: [
    { move: 'titan_charge', r: 3.1, time: 0.74, lane: true, cue: 'Giant horns lowering · dodge sideways NOW' },
    { move: 'quake_slam', r: 8.6, inner: 2.8, time: 0.86, centered: true, cue: 'Earth shattering · dive inside the ring' },
    { move: 'horn_toss', r: 4.4, time: 0.64, cue: 'Horn snapping upward · roll clear!' },
  ],
  goliathscorpio: [
    { move: 'venom_lance', r: 3.5, time: 0.62, cue: 'Stinger snapping · dodge NOW!' },
    { move: 'pincer_vice', r: 3.0, time: 0.74, sweep: 3.9, cue: 'Colossal claws closing · clear the arc' },
    { move: 'crimson_whip', r: 8.4, inner: 2.6, time: 0.78, centered: true, cue: 'Magma tail whipping · slip inside' },
  ],
  acidpulex: [
    { move: 'acid_lunge', r: 4.2, time: 0.68, cue: 'Flea coiling · roll out of the leap!' },
    { move: 'bile_spray', r: 3.2, time: 0.58, sweep: 4.2, cue: 'Acid bile erupting · dodge NOW!' },
    { move: 'blood_frenzy', r: 4.6, time: 0.56, cue: 'BLOODTHIRSTY STRIKE · evade!' },
  ],
};

function next(w) {
  const attacks = sets[w.species];
  return attacks?.[w.phase % attacks.length];
}

// A fixed follow-up goes off even if everyone got out. Don't chase a player
// across the safety gap between the landing and the shockwave.
export const anchored = (w) => (w.phase % (sets[w.species]?.length || 2) > 0) && next(w)?.centered;

export function beginEncounter(w, target, t, step) {
  const action = next(w);
  if (!action) return false;
  const { move, r, time, centered, inner, sweep, lane } = action;
  const { x, z } = centered ? w : target;
  const aim = { x, z, r, move };
  if (inner) aim.inner = inner;
  if (sweep) {
    const bearing = w.yaw + (sweep > 0 ? Math.PI / 2 : 0);
    aim.wings = [-sweep, sweep].map((d) => ({ x: x + d * Math.sin(bearing), z: z - d * Math.cos(bearing) }));
  }
  if (lane) {
    const length = distance(w, target);
    // Even a point-blank dive carries through. Keep the lane continuous
    // without stacking a second warning right on the locked target.
    aim.wings = [1.5, 5.5]
      .filter((d) => Math.abs(d - length) > 0.7)
      .map((d) => ({ x: w.x + d * Math.sin(w.yaw), z: w.z - d * Math.cos(w.yaw) }));
  }
  if (move === 'rewind' && w.trail.length) {
    // Predict which point on the three-second trail will be oldest at impact.
    // Short trails (fresh spawns) rewind to the earliest available sample.
    const index = Math.max(0, w.trail.length - Math.round((3 - time) / step));
    aim.returnTo = w.trail[index];
  }
  w.at = t + time;
  w.aim = aim;
  return true;
}

export function advanceLeap(w, previous, move, sea) {
  const landing = w.aim;
  if (w.wind <= 0.3 || inCamp(landing) || !clearLine(w, landing, sea)) return;
  const jump = (w.wind - 0.3) / 0.7;
  w.altitude = 4.8 * 4 * jump * (1 - jump);
  const progress = Math.max(previous, 0.3);
  const fraction = (w.wind - progress) / (1 - progress);
  move(w, (landing.x - w.x) * fraction, (landing.z - w.z) * fraction, sea);
}

export function insideStrike(aim, a) {
  const d = distance(aim, a);
  if (aim.inner && d < aim.inner) return false;
  return d <= aim.r || !!aim.wings?.some((center) => distance(center, a) <= aim.r);
}

export function encounterState(w, t, night) {
  if (w.ready) return;
  if (w.aim?.move) return { cue: next(w).cue };
  if (w.species === 'uniontick' && w.exposed > t) {
    return { cue: 'Mandatory lunch · strike now', lunch: true };
  }
  if (
    w.species === 'archaboilus' &&
    night &&
    !w.owner &&
    !w.aggro &&
    w.behavior !== 'sleep' &&
    (t + (w.rhythm || 0)) % 9 < 2.5
  ) {
    return { cue: 'Two notes in the ferns', call: true };
  }
}
