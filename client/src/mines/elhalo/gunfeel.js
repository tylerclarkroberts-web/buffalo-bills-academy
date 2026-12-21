// EL HALO gun feel: how each gun kicks, blooms and sits in your hands. Numbers and maths only (no three.js, no DOM),
// so node:test drives it. None of this is how hard a gun hits: damage, fire rate, magazines and base spread stay in
// server/elhalo/rules.js. The server takes the aim ray the client sends, so the view kick and the bloom are the
// client's to roll (shotgun pellets are still spread by the server).
//
//   kick     how far one round lifts the view (radians); it comes back by itself
//   side     how far it pushes sideways; `walk` makes an automatic sway in a lazy S instead of twitching at random
//   cap      the most the view climbs however long you hold the trigger
//   hold     seconds after the last round before the view starts back (longer than the gap between rounds, so
//            automatics climb while they fire)
//   settle   how fast it comes back (per second)
//   bloom    [tightest, widest] as a multiple of the gun's spread in rules.js; `heat` is what one round adds (0..1)
//            and `cool` what a second of rest takes off
//   vm       the gun in your hands: [shove back (m), muzzle flip (rad), twist (rad)]; `stiff` and `damp` are the
//            spring that brings it home (soft and slow reads as heavy)
//   flash    muzzle flash size; shake: camera rattle; eject: what flies out of the port (after ejectAt seconds)
//   cycle    [what, starts at, lasts]: the pump or the bolt you see worked after a round
//   hit      how hard whatever you hit rocks back (looks only); streak: tracer length in metres (0 = a solid line)
//   reload   which reload it does (RELOADS below)
export const FEEL = {
  pistol: { kick: 0.02, side: 0.005, cap: 0.06, hold: 0.04, settle: 12, bloom: [0.5, 2.2], heat: 0.4, cool: 1.2, vm: [0.045, 0.22, 0.06], stiff: 260, damp: 20, flash: 1, eject: 'brass', hit: 0.6, streak: 5, reload: 'mag' },
  rifle: { kick: 0.0065, side: 0.0028, walk: 0.85, cap: 0.06, hold: 0.13, settle: 7, bloom: [0.55, 1.3], heat: 0.09, cool: 1.8, vm: [0.022, 0.035, 0.02], stiff: 320, damp: 26, flash: 0.8, eject: 'brass', hit: 0.3, streak: 7, reload: 'mag' },
  rayo: { kick: .025, side: .004, cap: .07, hold: .045, settle: 10, vm: [.065, .19, .06], stiff: 210, damp: 18, flash: 1.4, hit: .55, streak: 9, reload: 'cell' },
  chispas: { kick: 0.011, side: 0.004, cap: 0.045, hold: 0.04, settle: 11, bloom: [0.6, 1.8], heat: 0.3, cool: 1.4, vm: [0.035, 0.14, 0.05], stiff: 240, damp: 18, flash: 0.9, hit: 0.45, streak: 5, reload: 'cell' },
  revolver: { kick: 0.042, side: 0.008, cap: 0.1, hold: 0.06, settle: 8, bloom: [0.45, 1.6], heat: 0.38, cool: 1.4, vm: [0.072, 0.28, 0.08], stiff: 190, damp: 17, flash: 1.4, shake: 0.06, hit: 0.9, streak: 6, reload: 'cylinder' },
  cuates: { kick: 0.0055, side: 0.0042, walk: 1.15, cap: 0.058, hold: 0.1, settle: 8.5, bloom: [0.65, 1.6], heat: 0.08, cool: 2.0, vm: [0.02, 0.045, 0.035], stiff: 340, damp: 24, flash: 0.85, eject: 'brass', hit: 0.22, streak: 6, reload: 'mag' },
  chata: { kick: 0.062, side: 0.014, cap: 0.11, hold: 0.08, settle: 6.5, vm: [0.095, 0.26, 0.1], stiff: 120, damp: 14, flash: 1.7, shake: 0.12, eject: 'shell', hit: 0.5, streak: 4, reload: 'mag' },
  agujas: { kick: 0.0028, side: 0.002, cap: 0.02, hold: 0.13, settle: 9, vm: [0.012, 0.02, 0.03], stiff: 340, damp: 24, flash: 0.45, hit: 0.2, reload: 'cell' },
  clavadora: { kick: 0.009, side: 0.0045, walk: 0.95, cap: 0.065, hold: 0.12, settle: 7.5, vm: [0.032, 0.055, 0.03], stiff: 270, damp: 21, flash: 0.95, hit: 0.45, reload: 'mag' },
  plasma: { kick: 0.006, side: 0.0032, walk: 0.8, cap: 0.045, hold: 0.12, settle: 8.5, vm: [0.022, 0.04, 0.028], stiff: 290, damp: 23, flash: 0.85, hit: 0.35, reload: 'cool' },
  carabina: { kick: 0.014, side: 0.003, cap: 0.05, hold: 0.06, settle: 11, bloom: [0.45, 1.4], heat: 0.22, cool: 1.9, vm: [0.036, 0.09, 0.035], stiff: 260, damp: 22, flash: 0.95, hit: 0.55, streak: 9, reload: 'cell' },
  aguijon: { kick: 0.018, side: 0.0035, cap: 0.06, hold: 0.07, settle: 9.5, vm: [0.042, 0.11, 0.04], stiff: 240, damp: 21, flash: 0.85, hit: 0.65, streak: 9, reload: 'cell' },
  trabuco: { kick: 0.048, side: 0.012, cap: 0.095, hold: 0.11, settle: 5.5, vm: [0.095, 0.16, 0.07], stiff: 95, damp: 13, flash: 1.5, shake: 0.1, hit: 0.4, reload: 'tube' },
  lanzallamas: { kick: 0.002, side: 0.0025, cap: 0.018, hold: 0.1, settle: 8, vm: [0.012, 0.015, 0.02], stiff: 260, damp: 22, flash: 1.6, hit: 0.15, reload: 'cool' },
  haz: { kick: 0.0018, side: 0.0015, cap: 0.016, hold: 0.08, settle: 10, vm: [0.01, 0.012, 0.014], stiff: 320, damp: 26, flash: 0.9, hit: 0.25, streak: 0, reload: 'cool' },
  acido: { kick: 0.056, side: 0.014, cap: 0.11, hold: 0.12, settle: 5, vm: [0.11, 0.15, 0.08], stiff: 82, damp: 12, flash: 1.8, shake: 0.12, hit: 0.2, reload: 'tube' },
  arpon: { kick: 0.095, side: 0.014, cap: 0.13, hold: 0.16, settle: 4, vm: [0.14, 0.22, 0.08], stiff: 72, damp: 11, flash: 2.0, shake: 0.18, hit: 1.5, streak: 0, reload: 'tube' },
  rafaga: { kick: 0.0052, side: 0.0016, cap: 0.042, hold: 0.09, settle: 10, bloom: [0.45, 1.15], heat: 0.11, cool: 1.8, vm: [0.022, 0.04, 0.018], stiff: 310, damp: 25, flash: 0.8, eject: 'brass', hit: 0.4, streak: 8, reload: 'mag' },
  escopeta: { kick: 0.07, side: 0.012, cap: 0.12, hold: 0.09, settle: 5.5, vm: [0.11, 0.24, 0.09], stiff: 95, damp: 13, flash: 1.9, shake: 0.14, eject: 'shell', ejectAt: 0.42, cycle: ['pump', 0.3, 0.3], hit: 0.3, streak: 4, reload: 'shells' },
  escopetita: { kick: 0.078, side: 0.018, cap: 0.14, hold: 0.07, settle: 7.0, vm: [0.115, 0.34, 0.12], stiff: 125, damp: 14, flash: 2.0, shake: 0.16, hit: 0.55, streak: 4, reload: 'shells' },
  francotirador: { kick: 0.085, side: 0.01, cap: 0.12, hold: 0.14, settle: 4.5, vm: [0.1, 0.2, 0.06], stiff: 80, damp: 12, flash: 1.7, shake: 0.1, eject: 'brass', ejectAt: 0.5, cycle: ['bolt', 0.28, 0.42], hit: 1.2, streak: 0, reload: 'mag' },
  laser: { kick: 0.1, side: 0.012, cap: 0.14, hold: 0.18, settle: 3.5, vm: [0.12, 0.1, 0.05], stiff: 60, damp: 11, flash: 2.2, shake: 0.2, hit: 1.2, reload: 'cell' },
  cohetes: { kick: 0.085, side: 0.02, cap: 0.13, hold: 0.15, settle: 4, vm: [0.14, 0.12, 0.1], stiff: 55, damp: 10, flash: 2, shake: 0.16, hit: 0, reload: 'tube' },
  torreta: { kick: 0.0035, side: 0.004, cap: 0.02, hold: 0.12, settle: 8, bloom: [0.7, 1.25], heat: 0.05, cool: 1.2, vm: [0.03, 0.02, 0.03], stiff: 300, damp: 22, flash: 1.2, shake: 0.04, eject: 'brass', hit: 0.4, streak: 8, reload: 'cool' },
  machete: { kick: 0, side: 0, cap: 0, hold: 0, settle: 9, vm: [0, 0, 0], stiff: 200, damp: 18, flash: 0, hit: 1, reload: 'mag' },
  martillo: { kick: 0, side: 0, cap: 0, hold: 0, settle: 9, vm: [0, 0, 0], stiff: 90, damp: 12, flash: 0, hit: 1.4, reload: 'mag' },
};
export const feelOf = (id) => FEEL[id] || FEEL.rifle;

// ---- the view. `up` and `side` are what the gun has pushed the view by and still owes back.
export function newAim() { return { up: 0, side: 0, heat: 0, since: 9, run: 0 }; }

// One round leaves the barrel: how far the view moves ({ up, side } in radians; side > 0 is to the right).
// k scales it (zoomed in, on a phone); k = 0 still warms the gun up, it just leaves the view alone.
export function kickAim(a, id, rnd = Math.random, k = 1) {
  const f = feelOf(id);
  let up = 0, side = 0;
  if (f.kick && k > 0) {
    const room = Math.max(0, 1 - a.up / (f.cap * k)); // less and less as it nears the cap
    up = f.kick * k * room * (0.9 + rnd() * 0.2);
    side = (f.walk ? Math.sin(a.run * f.walk) * 0.7 + (rnd() - 0.5) * 0.6 : (rnd() - 0.5) * 2) * f.side * k;
  }
  a.up += up; a.side += side; a.run += 1; a.since = 0;
  a.heat = Math.min(1, a.heat + (f.heat || 0));
  return { up, side };
}

// A frame goes by: how much of the kick to give back now ({ up, side } to take off the view). Also cools the bloom.
export function settleAim(a, id, dt) {
  const f = feelOf(id);
  a.since += dt;
  if (a.since < f.hold) return { up: 0, side: 0 };
  a.heat = Math.max(0, a.heat - (f.cool || 2) * dt);
  if (a.heat <= 0 && a.since > 0.35) a.run = 0;
  if (!a.up && !a.side) return { up: 0, side: 0 };
  const k = 1 - Math.exp(-f.settle * dt);
  let up = a.up * k, side = a.side * k;
  if (Math.abs(a.up - up) < 0.0004) up = a.up;
  if (Math.abs(a.side - side) < 0.0004) side = a.side;
  a.up -= up; a.side -= side;
  return { up, side };
}

// The player moved the view themselves (radians this frame; dPitch < 0 is down, dYaw > 0 is left). Pulling against
// the kick pays it off, so the gun never hands back more than you let it take.
export function steerAim(a, dPitch, dYaw) {
  if (dPitch < 0 && a.up > 0) a.up = Math.max(0, a.up + dPitch);
  if (a.side > 0 && dYaw > 0) a.side = Math.max(0, a.side - dYaw);
  else if (a.side < 0 && dYaw < 0) a.side = Math.min(0, a.side - dYaw);
}

// What to multiply the gun's spread by right now: tight for the first round, opening as you hold the trigger.
export function spreadMult(a, id) {
  const b = feelOf(id).bloom;
  return b ? b[0] + (b[1] - b[0]) * a.heat : 1;
}
// How big to draw the reticle (1 = its usual size): it breathes with the bloom and pops on every round.
export function reticleScale(a, id, { air = false, pulse = 0 } = {}) {
  const base = feelOf(id).bloom ? 0.8 + 0.65 * a.heat + (air ? 0.3 : 0) : 1;
  return base + pulse * 0.22;
}

// ---- the gun in your hands: one damped spring per direction. s = { x, v }; returns the new x.
export function spring(s, to, stiff, damp, dt) {
  let left = Math.min(dt, 0.1);
  while (left > 1e-6) { const h = Math.min(left, 1 / 120); s.v += ((to - s.x) * stiff - s.v * damp) * h; s.x += s.v * h; left -= h; }
  return s.x;
}

// ---- reloads. Each is a list of [when (0..1 of the reload), what you hear, which way the gun jolts].
export const RELOADS = {
  cylinder: [[.001, 'grab', 0], [.16, 'emptyCylinder', -1], [.53, 'shell', 1], [.84, 'cylinder', 1]],
  mag: [[0.001, 'grab', 0], [0.16, 'magout', -1], [0.58, 'magin', 1], [0.84, 'rack', 0]],
  shells: [[0.001, 'grab', 0], [0.16, 'shell', 1], [0.31, 'shell', 1], [0.46, 'shell', 1], [0.61, 'shell', 1], [0.86, 'pump', 0]],
  break: [[0.04, 'clunk', -1], [0.18, 'shell', -1], [0.43, 'shell', 1], [0.61, 'shell', 1], [0.83, 'rack', 0]],
  cell: [[0.001, 'grab', 0], [0.14, 'vent', -1], [0.56, 'cell', 1], [0.84, 'hum', 0]],
  tube: [[0.001, 'grab', 0], [0.15, 'clunk', -1], [0.6, 'tubein', 1], [0.88, 'rack', 0]],
  cool: [[0.001, 'vent', 0]],
};
// the sounds due as the reload moves from `from` to `to`
export const reloadCues = (kind, from, to, id = '') => {
  const seq = id === 'escopetita' ? RELOADS.break : (RELOADS[kind] || RELOADS.mag);
  return seq.filter((c) => c[0] > from && c[0] <= to).map((c) => c[1]);
};
const ease = (v) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };
const bump = (p, at, w) => Math.max(0, 1 - Math.abs(p - at) / w);
// where the gun is at p (0..1) through its reload: away (0..1 out of the firing position), jolt (each part going
// in or out), rack (the handle, the pump), plus multi-stage weapon posture, mechanism travels and timing for the hands.
export function reloadPose(kind, p, id = '', calm = false) {
  p = Math.max(0, Math.min(1, p));
  const away = ease(p / 0.14) * (1 - ease((p - 0.88) / 0.12));
  let jolt = 0, rack = 0;
  for (const [at, what, dir] of (id === 'escopetita' ? RELOADS.break : (RELOADS[kind] || RELOADS.mag))) {
    if (what === 'rack' || what === 'pump') rack = Math.max(rack, bump(p, at + 0.03, 0.06));
    else if (dir) jolt += dir * bump(p, at + 0.015, 0.05);
  }
  const active = away;
  const bell = (a, b) => (p <= a || p >= b ? 0 : Math.sin(((p - a) / (b - a)) * Math.PI));
  const win = (a, midA, midB, b) => (p <= a || p >= b ? 0 : p < midA ? ease((p - a) / (midA - a)) : p <= midB ? 1 : 1 - ease((p - midB) / (b - midB)));
  // Mechanism channels
  let magOut = 0, shellIn = 0, ventOpen = 0, prime = 0;
  if (kind === 'shells') {
    if (id === 'escopetita') {
      shellIn = Math.max(bell(0.37, 0.52), bell(0.55, 0.70));
      ventOpen = win(0.07, 0.19, 0.74, 0.87);
    } else {
      for (const at of [0.16, 0.31, 0.46, 0.61]) shellIn = Math.max(shellIn, bell(at - 0.055, at + 0.065));
    }
  } else if (kind === 'cell') {
    magOut = win(0.14, 0.30, 0.46, 0.62);
    ventOpen = win(0.08, 0.22, 0.68, 0.84);
    prime = bell(0.76, 0.96);
  } else if (kind === 'cool') {
    ventOpen = win(0.08, 0.25, 0.75, 0.96);
  } else {
    // 'mag' or 'tube': eject down/out smoothly, brief empty dwell, crisp seat home
    if (p > 0.12 && p < 0.63) {
      if (p < 0.28) magOut = ease((p - 0.12) / 0.16);
      else if (p < 0.44) magOut = 1;
      else magOut = 1 - ease((p - 0.44) / 0.19);
    }
  }

  // Gun posture (distinct silhouette per reload family)
  let lift = 0, side = 0, back = 0, pitch = 0, yaw = 0, roll = 0;
  if (kind === 'shells') {
    lift = -0.05 * active + 0.028 * shellIn;
    side = -0.04 * active;
    back = 0.04 * active - 0.025 * rack;
    pitch = (id === 'escopetita' ? 0.16 : 0.22) * active + 0.12 * shellIn - 0.12 * rack;
    yaw = 0.42 * active;
    roll = (id === 'escopetita' ? 0.22 : 0.78) * active + 0.08 * shellIn;
  } else if (kind === 'cell') {
    lift = -0.04 * active + 0.03 * prime;
    side = -0.03 * active;
    back = 0.03 * active;
    pitch = 0.26 * active - 0.14 * ventOpen + 0.12 * jolt;
    yaw = 0.38 * active;
    roll = 0.5 * active + 0.14 * jolt;
  } else if (kind === 'tube') {
    lift = -0.08 * active + 0.035 * jolt;
    side = 0.02 * active;
    back = 0.06 * active;
    pitch = 0.42 * active + 0.12 * jolt - 0.08 * rack;
    yaw = 0.28 * active;
    roll = 0.36 * active;
  } else if (kind === 'cool') {
    lift = -0.05 * active;
    pitch = 0.18 * active;
    roll = 0.25 * active;
  } else {
    lift = -0.065 * active + 0.024 * jolt;
    side = -0.035 * active;
    back = 0.035 * active + 0.02 * rack;
    pitch = 0.28 * active + 0.1 * jolt - 0.09 * rack;
    yaw = 0.34 * active;
    roll = 0.48 * active + 0.08 * jolt;
  }

  // Keep the reload down at the edge of the frame. Dip the receiver
  // into the off hand on the rack instead of reaching across the sights.
  if (!calm && kind==='mag') {
    const rear=id==='rifle' || id==='rafaga';
    const dip=win(.64,.78,.91,1);
    lift=(rear ? .014 : .018)*active-.058*dip+.012*jolt;
    side=-(rear ? .069 : .016)*active;
    back=-(rear ? .167 : .105)*active+.035*dip;
    pitch=-.018*active+.046*jolt-.042*rack;
    yaw=(rear ? .46 : .39)*active-.105*dip;
    roll=-.61*active+.12*dip+.044*jolt;
  } else if (!calm && kind==='shells') {
    lift=.006*active+.017*shellIn;
    pitch=.038*active+.06*shellIn-.07*rack;
    back=-.052*active-.02*rack;
    yaw=.33*active;
  } else if (!calm && (kind==='cell' || kind==='tube')) {
    lift=.009*active+.016*jolt;
    back=-.052*active;
    pitch*=.62;
  }

  return { progress:p, away, jolt, rack, magOut, shellIn, ventOpen, prime, lift, side, back, pitch, yaw, roll, handActive: away };
}
// the pump or the bolt being worked: 0 at rest, 1 fully back, over [starts at, lasts] seconds since the round
export function cyclePose(cycle, since) {
  if (!cycle || since < cycle[1] || since > cycle[1] + cycle[2]) return 0;
  return Math.sin(((since - cycle[1]) / cycle[2]) * Math.PI);
}

// ---- melee attack kinematics: stocked smack ('bash'), alternating forehand/backhand sword cuts ('slashR'/'slashL'),
// and two-handed overhead Gravity Hammer smash ('slam'). `lunge = 1` holds the poised windup apex while closing distance.
export const ATTACKS = {
  bash: { dur: 0.38 },
  slashR: { dur: 0.44 },
  slashL: { dur: 0.44 },
  slam: { dur: 0.36, raised: 0.2 },
};
export function attackPose(kind = 'bash', p = 0, { lunge = 0 } = {}) {
  const zero = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, camP: 0, camY: 0, camR: 0, trail: 0, trailRoll: 0, crush: 0 };
  if (lunge && kind === 'slam') p = ATTACKS.slam.raised;
  else if (lunge) {
    if (kind === 'slashL') return { ...zero, x: -0.26, y: -0.12, z: 0.06, rx: 0.45, ry: 0.55, rz: 1.05, camY: 0.025 };
    return { ...zero, x: 0.16, y: 0.16, z: 0.06, rx: 0.72, ry: -0.45, rz: -0.78, camY: -0.025 };
  }
  if (p <= 0 || p >= 1) return zero;
  const lerp = (a, b, t) => a + (b - a) * t;
  const seg = (t, a, b) => ease((t - a) / (b - a));

  if (kind === 'slam') {
    const { raised } = ATTACKS.slam;
    if (p < raised) {
      const k = seg(p, 0, raised);
      return { ...zero, x: -0.045 * k, y: 0.065 * k, z: 0.02 * k, rx: 0.45 * k, rz: -0.08 * k, camP: 0.035 * k };
    }
    if (p < 0.45) {
      const k = seg(p, raised, 0.45);
      return {
        ...zero,
        x: lerp(-0.045, -0.16, k), y: lerp(0.065, -0.04, k), z: lerp(0.02, -0.22, k),
        rx: lerp(0.45, -0.88, k), ry: -0.08 * k, rz: lerp(-0.08, 0.08, k),
        camP: lerp(0.035, -0.08, k), crush: k,
      };
    }
    if (p < 0.62) {
      const k = seg(p, 0.45, 0.62);
      return {
        ...zero,
        x: lerp(-0.16, -0.13, k), y: -0.04, z: lerp(-0.22, -0.18, k),
        rx: lerp(-0.88, -0.67, k), ry: -0.08 * (1 - k), rz: 0.08 * (1 - k),
        camP: lerp(-0.08, -0.03, k), crush: 1 - k * 0.5, trail: Math.sin(k * Math.PI) * 0.6, trailRoll: 1.57,
      };
    }
    const k = 1 - seg(p, 0.62, 1.0);
    return { ...zero, x: -0.13 * k, y: -0.04 * k, z: -0.18 * k, rx: -0.67 * k, camP: -0.03 * k, crush: 0.5 * k };
  }

  if (kind === 'slashR' || kind === 'slashL') {
    const dir = kind === 'slashR' ? 1 : -1;
    const tRoll = kind === 'slashR' ? -0.52 : 2.58;
    if (p < 0.20) {
      const k = seg(p, 0, 0.20);
      return {
        ...zero,
        x: dir * 0.16 * k - (dir < 0 ? 0.10 * k : 0), y: dir * 0.15 * k, z: 0.06 * k,
        rx: (dir > 0 ? 0.72 : 0.45) * k, ry: -dir * 0.48 * k, rz: -dir * 0.85 * k,
        camY: -dir * 0.025 * k,
      };
    }
    if (p < 0.50) {
      const k = seg(p, 0.20, 0.50);
      const sx = dir > 0 ? lerp(0.16, -0.34, k) : lerp(-0.26, 0.18, k);
      const sy = dir > 0 ? lerp(0.15, -0.16, k) : lerp(-0.15, 0.14, k);
      return {
        ...zero,
        x: sx, y: sy, z: lerp(0.06, -0.22, Math.sin(k * Math.PI)),
        rx: lerp(dir > 0 ? 0.72 : 0.45, -1.05, k),
        ry: lerp(-dir * 0.48, dir * 1.15, k),
        rz: lerp(-dir * 0.85, dir * 0.95, k),
        camY: lerp(-dir * 0.025, dir * 0.045, k), camR: dir * 0.04 * Math.sin(k * Math.PI),
        trail: Math.sin(k * Math.PI), trailRoll: tRoll,
      };
    }
    const k = 1 - seg(p, 0.50, 1.0);
    return {
      ...zero,
      x: (dir > 0 ? -0.34 : 0.18) * k, y: (dir > 0 ? -0.16 : 0.14) * k, z: -0.06 * k,
      rx: -1.05 * k, ry: dir * 1.15 * k, rz: dir * 0.95 * k,
      camY: dir * 0.03 * k,
    };
  }

  // 'bash': quick stocked elbow/butt strike across chest
  if (p < 0.22) {
    const k = seg(p, 0, 0.22);
    return { ...zero, x: 0.06 * k, y: 0.03 * k, z: 0.08 * k, rx: 0.18 * k, ry: -0.45 * k, rz: 0.35 * k };
  }
  if (p < 0.48) {
    const k = seg(p, 0.22, 0.48);
    return {
      ...zero,
      x: lerp(0.06, -0.22, k), y: lerp(0.03, -0.04, k), z: lerp(0.08, -0.24, k),
      rx: lerp(0.18, -0.32, k), ry: lerp(-0.45, 0.78, k), rz: lerp(0.35, 0.85, k),
      camY: 0.035 * Math.sin(k * Math.PI), camR: -0.03 * Math.sin(k * Math.PI),
      trail: Math.sin(k * Math.PI) * 0.45, trailRoll: -0.2,
    };
  }
  const k = 1 - seg(p, 0.48, 1.0);
  return { ...zero, x: -0.22 * k, y: -0.04 * k, z: -0.24 * k, rx: -0.32 * k, ry: 0.78 * k, rz: 0.85 * k };
}
