// EL HALO smoothness: where things are between server updates, and how many pixels the device can afford.
// Pure functions only, so node can test them (test/el-halo-smooth.test.js).

export function angLerp(a, b, k) { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * k; }

// ---- positions between updates
// The server sends where everything is ~10 times a second, and on a phone those arrive unevenly. Each thing keeps its
// last few positions stamped with the match clock, and we draw a moment in the past so there are always two to slide
// between. A late update then costs nothing; a very late one coasts on for a tick, then waits.
const KEEP = 4;

export function pushSample(buf, t, x, y, z, yaw = 0) {
  if (buf.length && t <= buf[buf.length - 1].t) buf.length = 0; // the match clock went back (new match): start over
  buf.push({ t, x, y, z, yaw });
  if (buf.length > KEEP) buf.shift();
  return buf;
}

// Where it is at match time `t`. Past the newest position it carries on at the same speed for at most `coast` seconds.
export function sampleAt(buf, t, coast = 0.1) {
  const n = buf.length;
  if (!n) return null;
  let i = n - 1; while (i > 0 && buf[i].t > t) i--; // the newest position at or before t
  const a = buf[i], b = buf[i + 1] || (i > 0 ? buf[i - 1] : null);
  if (!b || t <= a.t) return { x: a.x, y: a.y, z: a.z, yaw: a.yaw };
  // between a and the next one, or (a is the newest) on from the one before it
  const k = b.t > a.t ? (t - a.t) / (b.t - a.t) : -Math.min(t - a.t, coast) / (a.t - b.t);
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, z: a.z + (b.z - a.z) * k, yaw: angLerp(a.yaw, b.yaw, k) };
}

// Our clock minus the match clock: the smallest of the last two seconds' updates, the ones that got here fastest, so a
// late update never drags it. `recent` is the caller's list. A jump (new match, a stalled server) starts the list over.
export function clockOffset(recent, sample, keep = 20) {
  if (recent.length && Math.abs(sample - recent[recent.length - 1]) > 0.5) recent.length = 0;
  recent.push(sample);
  if (recent.length > keep) recent.shift();
  return Math.min(...recent);
}

// The clock we actually draw by eases toward that estimate, so a correction is a 3% change of pace nobody sees, not a
// lurch. Anything bigger than a quarter second is a new match or a stall and is taken at once.
export function easeClock(cur, target, dt, rate = 0.03) {
  const d = target - cur;
  return !(Math.abs(d) <= 0.25) ? target : cur + Math.max(-rate * dt, Math.min(rate * dt, d));
}

// A short dip and rebound in radians. Use real seconds like the audio
// clock and keep only the strongest kick when pressure waves overlap.
export function createBlastShake(reduceMotion) {
  const pulses = [];
  return {
    hit(at, strength) {
      if (!reduceMotion && strength > 0) pulses.push({ at, strength });
    },
    sample(now) {
      let pitch = 0;
      for (let i = pulses.length - 1; i >= 0; i--) {
        const age = now - pulses[i].at;
        if (age < 0) continue;
        if (age >= .22) { pulses.splice(i, 1); continue; }
        const kick = -pulses[i].strength * Math.cos(38 * age) * (1 - age / .22) ** 2;
        if (Math.abs(kick) > Math.abs(pitch)) pitch = kick;
      }
      return pitch;
    },
  };
}

// ---- render scale
// Start sharp, and give up pixels only when that buys frames. Once a second it hears the frame rate. Two slow seconds
// and it tries a step down, then checks the step helped: if it did not, something other than pixels is holding the game
// back (a 30 fps battery saver, a long hitch), so it takes the pixels back. A few quick seconds and it tries a step up,
// and steps back if that hurt. A try that failed is left alone for 20 seconds, then 40, then 80, so it never flickers.
export function createScaleGovernor({ max = 2, min = 1, start = max, step = 0.25, slowFps = 50, fastFps = 57 } = {}) {
  const lo = Math.min(min, max), fit = (v) => Math.max(lo, Math.min(max, Math.round(v * 100) / 100));
  let scale = fit(start), slow = 0, fast = 0, trial = null;
  const rest = { down: 0, up: 0 }, wait = { down: 10, up: 10 };
  const begin = (dir, fps) => { trial = { dir, from: scale, fps, left: 2 }; scale = fit(scale + (dir === 'up' ? step : -step)); slow = fast = 0; };
  return {
    get scale() { return scale; },
    tick(fps) {
      if (rest.down) rest.down--; if (rest.up) rest.up--;
      if (trial) {
        if (--trial.left > 0) return scale; // one second for the new size to settle, then judge the next
        const failed = trial.dir === 'down' ? fps < trial.fps * 1.08 : fps < slowFps;
        if (failed) { scale = trial.from; rest[trial.dir] = (wait[trial.dir] *= 2); }
        trial = null; slow = fast = 0;
        return scale;
      }
      if (fps < slowFps) { fast = 0; if (++slow >= 2 && scale > lo && !rest.down) begin('down', fps); }
      else if (fps >= fastFps) { slow = 0; if (++fast >= 4 && scale < max && !rest.up) begin('up', fps); }
      else slow = fast = 0;
      return scale;
    },
  };
}
