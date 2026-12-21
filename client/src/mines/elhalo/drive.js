import { iceAt, winterFloor } from '../../../../server/elhalo/winter.js';
import { toroGrip } from '../../../../server/elhalo/pvp.js';
import { trainPushJeep, BOUNDS, collideJeep, jeepGround, truckPush } from '../../../../server/elhalo/map.js';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const approach = (n, target, step) => n + clamp(target - n, -step, step);

export function resetDrive(v) {
  v.spd = v.side = v.steer = v.spin = v.accel = 0;
}

// Velocity in chassis coordinates (forward, right), metres per second.
// Keep the old velocity in world space as the nose turns, then let tyre
// grip pull it into line. The server still checks the resulting pose.
export function motor(v, dt, throttle, steer, wet, ice = false) {
  const speed = Math.abs(v.spd);
  const gas = Math.abs(throttle) < .05 ? 0 : throttle;
  const limit = gas < 0 ? 7 : 17;
  const braking = gas * v.spd < 0;
  const torque = gas * (gas < 0 ? 8 : 12) * (1 - .55 * speed / limit);
  const traction = ice ? 3 : wet ? 5 : 9;
  const before = v.spd;
  if (braking) v.spd = approach(v.spd, 0, Math.abs(gas) * (ice ? 6 : wet ? 12 : 19) * dt);
  else if (!gas) v.spd = approach(v.spd, 0, ((ice ? .65 : 2.2) + .009 * speed * speed) * dt);
  else v.spd = clamp(v.spd + clamp(torque, -traction, traction) * dt, -7, 17);
  v.accel = (v.spd - before) / dt;
  // Excess torque spins the driven rear wheels until they catch up.
  const slip = braking ? 0 : torque - clamp(torque, -traction, traction);
  v.spin += (slip * 1.8 - v.spin) * (1 - Math.exp(-dt * 10));

  const angle = -steer * .56 / (1 + .004 * speed * speed);
  v.steer = approach(v.steer, angle, (steer ? 2.8 : 4) * dt);
  const turn = clamp(v.spd * Math.tan(v.steer) / 2.5, -1.85, 1.85) * dt;
  const c = Math.cos(turn), s = Math.sin(turn);
  v.yaw += turn;
  const lateral = v.side * c + v.spd * s;
  v.spd = v.spd * c - v.side * s;
  v.side = lateral * Math.exp(-dt * (ice ? 1.25 : wet ? 4 : 8));
  const scale = Math.max(1, Math.hypot(v.spd, v.side) / ((v.spd < 0 ? 7 : 17) * toroGrip(v.flats)));
  v.spd /= scale;
  v.side /= scale;
}

export function driveJeep(v, dt, throttle, steer, waterAt, truck, winter = false) {
  const steps = Math.ceil(dt * 60);
  const h = dt / steps;
  for (let i = 0; i < steps; i++) {
    motor(v, h, throttle, steer, v.y < (waterAt(v.x, v.z) ?? -Infinity) + .1, winter && iceAt(v.x, v.z, v.y));
    const sin = Math.sin(v.yaw), cos = Math.cos(v.yaw);
    let vx = -sin * v.spd + cos * v.side, vz = -cos * v.spd - sin * v.side;
    const x = v.x + vx * h, z = v.z + vz * h;
    const q = { x: clamp(x, BOUNDS.x0 + 1, BOUNDS.x1 - 1), z: clamp(z, BOUNDS.z0 + 1, BOUNDS.z1 - 1) };
    const floor = winterFloor(winter, jeepGround, q.x, q.z, v.y + .6);
    collideJeep(q, floor);
    if (truck?.cars ? trainPushJeep(truck, q, v.yaw, floor) : truckPush(truck, q, 1, floor, 1.6)) collideJeep(q, floor);
    const nx = q.x - x, nz = q.z - z, lengthSq = nx * nx + nz * nz;
    const y = lengthSq ? winterFloor(winter, jeepGround, q.x, q.z, v.y + .6) : floor;
    if (Math.abs(y - v.y) > 1.1) { v.spd = v.side = 0; break; }
    // Shed only the component heading into a wall, so glancing hits slide.
    if (lengthSq > 1e-10) {
      const into = Math.min(0, (vx * nx + vz * nz) / lengthSq);
      vx -= nx * into;
      vz -= nz * into;
      v.spd = -sin * vx - cos * vz;
      v.side = cos * vx - sin * vz;
    }
    v.x = q.x; v.z = q.z; v.y = y;
  }
}
