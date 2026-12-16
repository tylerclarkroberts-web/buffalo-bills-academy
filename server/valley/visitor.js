import { blocked, clearLine, distance, height, inCamp, waterDepth } from './land.js';

const lines = [
  'Is this the county line? I’ve got a bag of letters for Dale.',
  'Do you happen to know when the post office gets built?',
  'I was told to leave it with a neighbour. They’re all eggs.',
  'He wrote “the big fern” as his entire address.',
  'The little one ate my bicycle.',
  'I have a parcel for Occupant. There’s a dreadful number of them.',
];

const eligible = (p) => !p.off && !p.safe && !p.hunt && !p.target && p.hp && p.partner.hp;
const { sin, cos, atan2, abs, min, max } = Math;
const mix = (a, b, k) => a + (b - a) * k;
const dry = (a, sea) => !inCamp(a) && !blocked(a.x, a.z, false, sea) && !waterDepth(a.x, a.z, sea);

// A short cut across the miner's path, never a follower. Check the whole
// walk before he appears so he won't march through a tree or over a river.
function crossing(p, sea, side) {
  for (const turn of [0, 0.52, -0.52, 0.96, -0.96]) {
    const yaw = p.yaw + turn;
    const center = { x: p.x + sin(yaw) * 17, z: p.z - cos(yaw) * 17 };
    if (!clearLine(p, center, sea)) continue;
    const path = [];
    for (let i = -10; i <= 10; i++) {
      const point = { x: center.x + side * cos(yaw) * i, z: center.z + side * sin(yaw) * i };
      if (
        !dry(point, sea) ||
        (path.length && (!clearLine(path.at(-1), point, sea) || abs(height(point.x, point.z) - path.at(-1).y) > 0.61))
      )
        break;
      path.push({ ...point, y: height(point.x, point.z) });
    }
    if (path.length === 21) return { from: path[0], to: path[20], yaw: atan2(side * cos(yaw), side * sin(yaw)) };
  }
}

// One shared traveller, even when several miners spot him. Nothing about
// the visit confers items or needs to outlive the running valley.
export class FaunVisit {
  next = null;
  visit = null;
  tick(players, t, sky, skyAt = () => sky) {
    if (!this.visit) {
      if (this.next == null) {
        if (players.some(eligible)) this.next = t + 75 + Math.random() * 95;
        return;
      }
      if (t < this.next) return;
      this.next = t + 8;
      for (const p of players) {
        if (!eligible(p) || p.running) continue;
        const local = skyAt(p);
        if (local.volcanic > 0.2 || local.gale > 0.7) continue;
        const route = crossing(p, sky.sea, Math.random() < 0.5 ? -1 : 1);
        if (!route) continue;
        this.visit = { ...route, start: t, pause: 8 };
        this.next = t + 310 + Math.random() * 250;
        break;
      }
      if (!this.visit) return;
    }
    const v = this.visit;
    const elapsed = t - v.start;
    if (elapsed >= 24) {
      this.visit = null;
      return;
    }
    // Eight seconds to check the address. Stop early if a passing miner
    // comes within earshot, then finish the rest of the same route.
    const u = (elapsed - min(8, max(0, elapsed - v.pause))) / 16;
    v.x = mix(v.from.x, v.to.x, u);
    v.z = mix(v.from.z, v.to.z, u);
    if (!dry(v, sky.sea)) {
      this.visit = null;
      return;
    }
    if (elapsed <= v.pause + 5.6 && v.hello == null) {
      const radius = elapsed < v.pause ? 8 : 14;
      const audience = players.find((p) => eligible(p) && distance(p, v) < radius && clearLine(v, p, sky.sea));
      if (audience) {
        v.pause = min(v.pause, elapsed);
        v.hello = t;
        v.facing = atan2(audience.x - v.x, audience.z - v.z);
        v.line = audience.acid
          ? 'I’d keep that end up. I lost a shoe to a leak.'
          : audience.haul.length
            ? 'Has yours signed for itself? Mine did.'
            : ['drizzle', 'rain'].includes(skyAt(v).weather)
              ? 'It’s been coming down for several million years.'
              : lines[Math.floor(Math.random() * lines.length)];
      }
    }
    v.pace = elapsed < v.pause || elapsed >= v.pause + 8 ? 1.25 : 0;
  }
  view(p, t) {
    const v = this.visit;
    if (!v || distance(p, v) > 61) return;
    const elapsed = t - v.start;
    const since = v.hello == null ? -1 : t - v.hello;
    const turn = max(0, min(1, since * 2, (v.pause + 8 - elapsed) * 2));
    const yaw = v.yaw + (turn ? atan2(sin(v.facing - v.yaw), cos(v.facing - v.yaw)) * turn : 0);
    const greeting = since >= 0 && since < 5 && eligible(p) && distance(p, v) < 16;
    return {
      x: v.x,
      y: height(v.x, v.z),
      z: v.z,
      yaw,
      pace: v.pace,
      fade: min(1, elapsed, 24 - elapsed),
      wave: since >= 0 && since < 2.4 ? since : null,
      line: greeting ? v.line : undefined,
    };
  }
}
