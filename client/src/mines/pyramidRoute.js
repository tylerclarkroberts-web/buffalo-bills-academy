// Distances in metres. +X points to the right and -Z leads up the pyramid.
// The two arcades around the pendulum are equally valid routes to the press.
const { sin, cos, atan2, hypot, abs, max, min, PI } = Math;
const clamp = (x, lo, hi) => max(lo, min(x, hi));
const wrap = a => atan2(sin(a), cos(a));

export const stairs = { start: 8, end: -1, rise: 5.4, count: 30 };
export const pressDoor = -21.65;
export const furnaceDoor = 11.36;
export const corridorStart = furnaceDoor + 21.4;
// Share the floor marks with the actors and their dialogue cameras.
// The Follower alone stands on the centre line of the stairs.
export const marks = {
  osama: [-2.12,-1.98], jafar: [1.31,-1.64],
  heeshee: [2.59,-1.89], follower: [0,-2.69],
};
export const crew = Object.entries(marks).map(([id,[x,z]]) => [id,x,z]);

function elevation(x, z) {
  if (abs(x) > 3 && z > 5) return 0;
  return stairs.rise * clamp((stairs.start-z) / (stairs.start-stairs.end), 0, 1);
}

// Radii and limits include clearance for the camera. The stairs have narrow
// retaining walls, so a player cannot pop onto them sideways from the court.
function approachFloor(x, z) {
  const a = abs(x);
  if (z > 24.88 || z < pressDoor + .51) return false;
  if (z > 14.68) return a < 2.93 && hypot(a-3.06,z-21.55) > .72;
  if (z > 5.32) {
    if (a > 11.54 || hypot(a-8.13,z-10.9) < 1.35) return false;
    if (hypot(a-3.06,z-14.57) < .72 || hypot(a-3.06,z-9.29) < .72) return false;
    return z > 8.37 || a < 2.2 || a > 3.19;
  }
  if (z > -.54) return a < 2.2;
  if (z > -5.7 || z < -16.82) return a < 1.54;
  for (const p of [-5.813,-16.63]) if (hypot(a-2.436,z-p) < .71) return false;
  if (a > 5.47 || (a < 2.02 && z < -8.39 && z > -13.65)) return false;
  for (const p of [-7.61,-11.07,-14.53]) if (hypot(a-5.29,z-p) < .89) return false;
  return true;
}

function chamberFloor(x, z) {
  const a = abs(x), r = hypot(x,z-3.6);
  if (r < 3.98 || r > 6.59 || z < -2.15) return false;
  if (hypot(a-3,z+.7) < .79 || hypot(a-5.1,z+2.1) < 1.01 || hypot(a-6.3,z-1.42) < 1.02) return false;
  return crew.every(([,cx,cz]) => hypot(x-cx,z-cz) > .8);
}

function approachGoal(x, z) {
  const a = abs(x), s = x > 0 ? 1 : -1;
  if (z > 5 && a > 2.2) {
    // Turn around the foot of the stair, clearing the braziers on both sides.
    if (a > 7 && z > 8.51 && z < 13.03) return [s*(a > 8.13 ? 10.24 : 5.91),z < 10.9 ? 7.68 : 13.55];
    if (a > 7) return [s*5.75, z > 10.9 ? 13.36 : 7.99];
    if (z < 9.95 && a > 3.19) return [s*4.4,10.44];
    return [0,10.91];
  }
  if (z > .3) return [0,-1.31];
  if (z > -5.95) return [0,-6.79];
  if (z > -8.46 && a < 2.37) return [s*3.34,-7.05];
  if (z > -14.21) return [s*3.34,-14.82];
  if (z > -16.82 && a > 1.25) return [0,-15.78];
  return [0,pressDoor];
}

function chamberGoal(x, z) {
  const s = x < 0 ? -1 : 1;
  // Aim along the rim rather than across the open furnace.
  const angle = atan2(abs(x),z-3.6);
  if (abs(x) > 5.44 && angle < 1.88) return [s*4.83,max(z-1.49,2.62)];
  if (angle > 2.25) return s < 0 ? marks.osama : marks.heeshee;
  const next = min(2.72,angle+.69);
  const radius = angle > 1.69 ? 4.34 : 5.19;
  return [s*radius*sin(next),3.6+radius*cos(next)];
}

export function makePyramidRoute() {
  let inside, x, z, yaw, pitch, doorTime;
  return function move(phase, input = {}, dt = 0, still = false) {
    // Opening the final door never moves the player. Both sides of it share
    // the same floor, even when walking backwards into the hall.
    if (inside !== (phase !== 'explore')) {
      inside = phase !== 'explore';
      x = yaw = pitch = doorTime = 0;
      z = !inside ? 23.6 : phase === 'corridor' ? corridorStart : 9.28;
    }
    const { forward=0, strafe=0, turn=0, look=0, dx=0, dy=0, run=false } = input;
    dt = clamp(dt, 0, .1);
    yaw = wrap(yaw + turn * 2.1 * dt + dx);
    pitch = clamp(pitch + look * 1.51 * dt + dy, -1.12, 1.03);
    if (phase === 'chamber') doorTime = still ? 1.7 : min(1.7, doorTime + dt);
    const u = clamp((doorTime - .13) / 1.57, 0, 1);
    const gap = u*u*(3-2*u);
    const hallway = inside && z > furnaceDoor - 1.45;
    const pace = hallway ? (run ? 3.7 : 2.1) : (run ? 5.6 : 3.5);
    const speed = pace*dt/max(1,hypot(forward,strafe));
    const vx = speed * (forward*sin(yaw)+strafe*cos(yaw));
    const vz = speed * (strafe*sin(yaw)-forward*cos(yaw));
    // Small substeps preserve the thin rails even when backing into a corner
    // at a low frame rate. Slide freely on the axis that is still open.
    function walkable(x, z) {
      if (!inside) return approachFloor(x,z);
      if (z < furnaceDoor - 1.45) return chamberFloor(x,z);
      if (abs(z - furnaceDoor) < .59 && abs(x) + .32 > gap*1.5) return false;
      return z < corridorStart + .8 && abs(x) < 1.12;
    }
    const oldX = x, oldZ = z, steps = Math.ceil(hypot(vx,vz)/.076);
    for (let i=0; i<steps; i++) {
      if (walkable(x+vx/steps,z)) x += vx/steps;
      if (walkable(x,z+vz/steps)) z += vz/steps;
    }
    const walked = hypot(x-oldX,z-oldZ);
    const floor = inside ? 0 : elevation(x,z);
    const chamber = inside && z < furnaceDoor - 1.45;
    const zone = !inside ? (!floor ? 'cavern' : z > stairs.end ? 'stairs' : z < -16.82 ? 'press' : 'inside')
      : chamber ? 'chamber' : z > corridorStart - 15 ? 'corridor' : 'threshold';
    const [tx,tz] = !inside ? approachGoal(x,z) : chamber ? chamberGoal(x,z) : [0,8.3];
    // The entire threshold gives way, even when crossed sideways or backwards.
    let near = !inside && z <= pressDoor + 1.45 ? 'press' : null, best = Infinity;
    if (phase === 'corridor' && z <= furnaceDoor + 2.28 && cos(yaw) > .28) near = 'door';
    for (const [name,cx,cz] of chamber ? crew : []) {
      const d = hypot(cx-x,cz-z);
      const angle = abs(wrap(atan2(cx-x,z-cz)-yaw));
      if (d > 2.49 || angle > 1.14) continue;
      const score = d + angle*1.68;
      if (score < best) { best = score; near = name; }
    }
    return {
      x, y:floor+1.56, z, yaw, pitch, zone, near, gap, moving: walked>.0001, walked,
      distance:hypot(tx-x,tz-z), bearing:wrap(atan2(tx-x,z-tz)-yaw),
    };
  };
}
