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
  chispas: { kick: 0.011, side: 0.004, cap: 0.045, hold: 0.04, settle: 11, bloom: [0.6, 1.8], heat: 0.3, cool: 1.4, vm: [0.035, 0.14, 0.05], stiff: 240, damp: 18, flash: 0.9, hit: 0.45, streak: 5, reload: 'cell' },
  agujas: { kick: 0.0028, side: 0.002, cap: 0.02, hold: 0.13, settle: 9, vm: [0.012, 0.02, 0.03], stiff: 340, damp: 24, flash: 0.45, hit: 0.2, reload: 'cell' },
  rafaga: { kick: 0.0085, side: 0.002, cap: 0.05, hold: 0.1, settle: 9, bloom: [0.6, 1.6], heat: 0.14, cool: 1.6, vm: [0.026, 0.05, 0.02], stiff: 300, damp: 24, flash: 0.85, eject: 'brass', hit: 0.4, streak: 8, reload: 'mag' },
  escopeta: { kick: 0.07, side: 0.012, cap: 0.12, hold: 0.09, settle: 5.5, vm: [0.11, 0.24, 0.09], stiff: 95, damp: 13, flash: 1.9, shake: 0.14, eject: 'shell', ejectAt: 0.42, cycle: ['pump', 0.3, 0.3], hit: 0.3, streak: 4, reload: 'shells' },
  escopetita: { kick: 0.05, side: 0.014, cap: 0.11, hold: 0.06, settle: 7.5, vm: [0.09, 0.3, 0.12], stiff: 130, damp: 14, flash: 1.6, shake: 0.12, hit: 0.3, streak: 4, reload: 'shells' },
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
  mag: [[0.001, 'grab', 0], [0.16, 'magout', -1], [0.58, 'magin', 1], [0.84, 'rack', 0]],
  shells: [[0.001, 'grab', 0], [0.16, 'shell', 1], [0.31, 'shell', 1], [0.46, 'shell', 1], [0.61, 'shell', 1], [0.86, 'pump', 0]],
  cell: [[0.001, 'grab', 0], [0.14, 'vent', -1], [0.56, 'cell', 1], [0.84, 'hum', 0]],
  tube: [[0.001, 'grab', 0], [0.15, 'clunk', -1], [0.6, 'tubein', 1], [0.88, 'rack', 0]],
  cool: [[0.001, 'vent', 0]],
};
// the sounds due as the reload moves from `from` to `to`
export const reloadCues = (kind, from, to) => (RELOADS[kind] || RELOADS.mag).filter((c) => c[0] > from && c[0] <= to).map((c) => c[1]);
const ease = (v) => { const k = Math.max(0, Math.min(1, v)); return k * k * (3 - 2 * k); };
const bump = (p, at, w) => Math.max(0, 1 - Math.abs(p - at) / w);
// where the gun is at p (0..1) through its reload: away (0..1 out of the firing position), jolt (each part going
// in or out), rack (the handle, the pump)
export function reloadPose(kind, p) {
  const away = ease(p / 0.14) * (1 - ease((p - 0.88) / 0.12));
  let jolt = 0, rack = 0;
  for (const [at, what, dir] of RELOADS[kind] || RELOADS.mag) {
    if (what === 'rack' || what === 'pump') rack = Math.max(rack, bump(p, at + 0.03, 0.06));
    else if (dir) jolt += dir * bump(p, at + 0.015, 0.05);
  }
  return { away, jolt, rack };
}
// the pump or the bolt being worked: 0 at rest, 1 fully back, over [starts at, lasts] seconds since the round
export function cyclePose(cycle, since) {
  if (!cycle || since < cycle[1] || since > cycle[1] + cycle[2]) return 0;
  return Math.sin(((since - cycle[1]) / cycle[2]) * Math.PI);
}
