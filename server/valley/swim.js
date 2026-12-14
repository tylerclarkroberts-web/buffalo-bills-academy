import { blocked, distance, waterDepth, deepWater } from './land.js';

// A fixed bite point and clock drive both the server hit and the visible fin.
// The animal aims ahead when the channel permits. Once the ring appears it
// cannot home in, switch miners or follow a dodge back onto a gravel bar.
export const biteRadius = 2.2;
export const approachSeconds = 2;
export const diveSeconds = 1.15;

function ambush(p, t, sea) {
  const ahead = { x: p.x + p.vx * 1.55, z: p.z + p.vz * 1.55 };
  const { x, z } = waterDepth(ahead.x, ahead.z, sea) > 1.17 ? ahead : p;
  const bearing = (p.heading ?? p.yaw) + ((Math.sin(t + p.slot) > 0 ? 1 : -1) * Math.PI) / 2;
  // Choose a continuous run through deep water, with room for the tail
  // behind the fin on approach and a dive past the marked bite.
  for (let i = 0; i < 12; i++) {
    const angle = bearing + (i * Math.PI * 5) / 6;
    const dx = Math.sin(angle),
      dz = -Math.cos(angle);
    let clear = true;
    for (let d = -11; d <= 5; d += 0.5) {
      const a = x + dx * d,
        b = z + dz * d;
      if (!deepWater(a, b, sea) || blocked(a, b, true, sea)) {
        clear = false;
        break;
      }
    }
    if (clear) return { x, z, dx, dz, at: t + approachSeconds };
  }
}

// Absolute times survive a server restart. A missed simulation interval may
// discard a strike but should never apply an unseen attack on rejoining.
export function sharkPass(p, t, sea) {
  if (!p.swimming) {
    delete p.shark;
    delete p.inDeep;
    return;
  }
  p.inDeep ??= t;
  const pass = p.shark;
  if (pass) {
    if (t > pass.at + diveSeconds || !deepWater(pass.x, pass.z, sea)) delete p.shark;
    else if (!pass.spent && t >= pass.at) {
      pass.spent = true;
      if (t - pass.at < 0.35 && !p.dodge && distance(pass, p) <= biteRadius) {
        p.hp = Math.max(0, p.hp - 28);
        p.hurt = 0.42;
        return true;
      }
    }
  } else if (p.depth >= 1.32 && t >= p.inDeep + 1.35 && !(p.timers.shark > t)) {
    p.shark = ambush(p, t, sea);
    p.timers.shark = t + (p.shark ? 9 : 0.8);
  }
}
