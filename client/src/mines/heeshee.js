// The Heeshee Mazode: a rare, exclusive mine encounter. Pure logic (no three.js) so node --test can drive it.
// It bumbles the tunnels with a jerky, stop-start gait, freezes when you look at it, then lunges to snatch a
// hatched bug guide. It never takes a bug the server has not already said is on this shift; the steal itself is
// reported to the server. No bug hatched = it still wanders, but it has nothing to grab.
import { bfs, tileOf, TILE } from './stalker.js';
import { mazodeAt, routePoint, HEAD_START } from '../../../server/engine/mazode-chase.js';

export const APPEAR_AFTER_MS = 5000; // they hear it first
export const BODY_RADIUS = 0.55;
export const WANDER_SPEED = 1.55;
export const BURST_SPEED = 2.4;
export const LUNGE_SPEED = 9.5;
export const LUNGE_RANGE = 2.6;  // world units: close enough to uncoil
export const GRAB_RANGE = 1.15;
export const HEAR_RANGE = 22;
export const CARRY_SPEED = 1.7;     // slow enough that the carry-off stays on camera
export const CARRY_MIN_S = 3.6;     // stays in view a few seconds before it can vanish
export const CARRY_MAX_S = 6.8;
export const CARRY_GONE_RANGE = 9;  // then it is swallowed by the dark
export const LOOK_COS = Math.cos(0.62); // ~35° either side of the lamp

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const open = (g, x, y) => g[y]?.[x] === 0;
function neighbors(grid, tx, ty) {
  return DIRS.filter(([dx, dy]) => open(grid, tx + dx, ty + dy)).map(([dx, dy]) => [tx + dx, ty + dy]);
}
/** How far the BODY_RADIUS circle at (x, z) pokes into any solid cell (0 when clear of rock). */
function wallPoke(grid, x, z) {
  let worst = 0;
  const [cx, cy] = tileOf(x, z);
  for (let j = cy - 1; j <= cy + 1; j++) for (let i = cx - 1; i <= cx + 1; i++) {
    if (open(grid, i, j)) continue;
    const nx = Math.max(i * TILE - TILE / 2, Math.min(i * TILE + TILE / 2, x));
    const nz = Math.max(j * TILE - TILE / 2, Math.min(j * TILE + TILE / 2, z));
    worst = Math.max(worst, BODY_RADIUS - Math.hypot(x - nx, z - nz));
  }
  return worst;
}

/** Unit forward of the miner's yaw, dotted with the direction to the Heeshee. */
export function lookDot(px, pz, yaw, hx, hz) {
  const dx = hx - px, dz = hz - pz, len = Math.hypot(dx, dz);
  if (len < 1e-4) return 1;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  return (fx * dx + fz * dz) / len;
}
export function isLookingAt(px, pz, yaw, hx, hz) { return lookDot(px, pz, yaw, hx, hz) > LOOK_COS; }
export function panOf(px, pz, yaw, hx, hz) {
  const dx = hx - px, dz = hz - pz;
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const side = dx * rx + dz * rz, ahead = dx * fx + dz * fz;
  const m = Math.hypot(side, ahead) || 1;
  return Math.max(-1, Math.min(1, side / m));
}
export function proximity(dist, range = HEAR_RANGE) { return dist >= range ? 0 : (1 - dist / range) ** 1.35; }
/**
 * Did the miner actually notice the Heeshee? Heard: it is present within HEAR_RANGE (its noises carry that far,
 * through rock). Seen: it is present, in line of sight, inside the fog, and somewhere in front of the lamp.
 * Spawning alone is not noticing. p = { x, z, yaw, los, fogFar }.
 */
export const SIGHT_COS = 0; // anything in the front half can be on screen (the camera is at least 72 degrees wide)
export function heesheeNoticed(h, p = {}) {
  if (!h?.present) return false;
  const dist = Math.hypot(p.x - h.x, p.z - h.z);
  if (dist <= HEAR_RANGE) return true;
  const fogFar = Number.isFinite(p.fogFar) ? p.fogFar : Infinity;
  if (p.los === false || dist > fogFar) return false;
  return lookDot(p.x, p.z, p.yaw ?? 0, h.x, h.z) > SIGHT_COS;
}

export class HeesheeMazode {
  /**
   * @param maze {{ grid:number[][], pool:{x:number,y:number}, start?:{x:number,y:number} }}
   * @param opts {{ armed?:boolean, hasBug?:boolean, afterMs?:number, rand?:()=>number }}
   */
  constructor(maze, { armed = false, hasBug = false, afterMs = APPEAR_AFTER_MS, rand = Math.random } = {}) {
    this.grid = maze.grid; this.pool = maze.pool; this.start = maze.start || { x: 1, y: 1 };
    this.rand = rand; this.afterMs = Math.max(0, afterMs || 0);
    this.hasBug = !!hasBug;
    this.state = armed ? 'dormant' : 'off'; // off | dormant | wandering | frozen | lunging | fleeing | chased | gone
    this.x = 0; this.z = 0; this.facing = 0;
    this.moving = false; this.next = null;
    this.burst = 0; this.pause = 0; this.hold = 0;
    this.lungeT = 0; this.events = [];
    this.carryT = 0; this.carrying = false; this.nextSqueal = 0;
    this.nextNoise = 1.4 + this.rand() * 1.8;
    this.fan = 0; // 0 closed .. 1 open; feathers slowly breathe, then snap
    this.snap = 0;
    this.cd = null; this.bolting = false;
  }
  get present() { return !['off', 'dormant', 'gone'].includes(this.state); }
  get stolen() { return this.state === 'fleeing' || this.state === 'chased' || this.state === 'gone'; }

  setHasBug(v) { this.hasBug = !!v; }

  /**
   * After the steal the server runs it (server/mazodeChase.js): `view` is its latest word on the chase, `route` the
   * tiles it runs, `skew` server clock minus ours. From here on it is wherever the server's clock says it is.
   */
  follow(view, route, skew = 0) {
    if (!view || !route) return;
    const first = !this.chase;
    const fromSteal = first && this.state === 'fleeing' && view.phase === 'chase';
    this.chase = { view, route, skew };
    if (first) {
      this.cd = fromSteal ? 0 : null;
      this.bolting = fromSteal;
      this.state = 'chased'; this.carrying = view.phase !== 'freed'; this.carryT = 0; this.nextSqueal = 0.3; this.slowSeen = false; this.turn = 0;
    }
  }
  /** Where the server says it is right now (tiles), or null. */
  chaseNow(nowMs = Date.now()) {
    const c = this.chase; return c ? mazodeAt(c.view, c.route, nowMs + c.skew) : null;
  }
  stepChase(dt, p) {
    const at = this.chaseNow(); if (!at) return;
    const v = this.chase.view;
    if (at.state === 'gone') { if (this.state !== 'gone') { this.ceiling = false; this.drop(); } return; }
    // Glide onto the server's spot, but ALONG THE ROUTE, never in a straight line across the map: a straight glide cut
    // every corner (and, when a late heartbeat threw the server's spot back a few tiles, ran it through the rock).
    // `cd` is how far along the route we draw it; the route is made of open tiles, so wherever cd points is open floor.
    // A fresh steal bolts from tile 0 across HEAD_START; a page reload mid-chase snaps straight onto `at.d`.
    if (this.cd == null) this.cd = at.d;
    const snapGap = this.bolting ? HEAD_START + 2 : 2.5;
    if (Math.abs(at.d - this.cd) > snapGap) { this.cd = at.d; this.bolting = false; }
    else {
      this.cd += (at.d - this.cd) * (1 - Math.exp(-dt * 14));
      if (this.bolting && Math.abs(at.d - this.cd) <= 2.5) this.bolting = false;
    }
    const here = routePoint(this.chase.route, this.cd);
    this.x = here.x * TILE; this.z = here.y * TILE;
    this.ceiling = !!at.ceiling && at.state === 'chase';
    this.moving = at.speed > 0;
    const toYou = Math.atan2(p.x - this.x, p.z - this.z);
    const want = this.moving ? here.facing : toYou; // stopped: it turns round to look at you
    const diff = Math.atan2(Math.sin(want - this.facing), Math.cos(want - this.facing));
    this.facing += diff * (1 - Math.exp(-dt * (this.moving ? 16 : 5)));
    this.carrying = v.phase !== 'freed';
    this.laugh = at.state === 'caught' || at.state === 'laugh' ? 1 : Math.max(0, (this.laugh || 0) - dt * 2);
    if (at.state === 'chase' && at.slow && !this.slowSeen) { this.slowSeen = true; this.events.push('slow'); }
    if (this.carrying && this.moving) {
      this.nextSqueal -= dt;
      if (this.nextSqueal <= 0) { this.events.push('squeal'); this.nextSqueal = 0.8 + this.rand() * 0.8; }
    }
    if (v.phase === 'freed' && !this.freedAt) { this.freedAt = Date.now(); this.carrying = false; this.events.push('release'); }
    if (this.freedAt && Date.now() - this.freedAt > 3200) { this.drop(); }
  }
  setPool(p) { if (p) this.pool = p; }

  /**
   * One frame. p = { t, x, z, yaw, elapsedMs, los (optional line-of-sight) }.
   */
  update(dt, p) {
    if (this.state === 'dormant') {
      if (p.elapsedMs >= this.afterMs) this.spawn(p);
      return;
    }
    if (!this.present) return;
    if (this.chase) { this.fan = Math.min(1, this.fan + dt * 0.5); if (this.snap > 0) this.snap = Math.max(0, this.snap - dt * 3); this.stepChase(dt, p); return; }
    const dist = Math.hypot(p.x - this.x, p.z - this.z);
    this.nextNoise -= dt;
    if (this.nextNoise <= 0 && dist <= HEAR_RANGE) {
      this.events.push('noise');
      this.nextNoise = 1.1 + this.rand() * 2.4;
    }
    this.fan = Math.max(0, Math.min(1, this.fan + dt * (this.state === 'frozen' || dist < 6 ? 0.55 : 0.22)));
    if (this.snap > 0) this.snap = Math.max(0, this.snap - dt * 3);

    if (this.state === 'lunging') { this.stepLunge(dt, p, dist); return; }
    if (this.state === 'fleeing') { this.stepFlee(dt, p); return; }

    const looking = (p.los !== false) && isLookingAt(p.x, p.z, p.yaw, this.x, this.z) && dist < HEAR_RANGE;
    if (looking && this.state !== 'frozen') {
      this.state = 'frozen'; this.moving = false; this.hold = 0.4 + this.rand() * 1.2;
      this.facing = Math.atan2(p.x - this.x, p.z - this.z);
      this.snap = 1; this.events.push('freeze');
    }

    // Close enough (round a corner yes, through solid rock no): it uncoils even if you are staring. The grab only fires when a bug is on shift.
    if (this.hasBug && dist <= LUNGE_RANGE) {
      const [ptx, pty] = tileOf(p.x, p.z), [htx, hty] = tileOf(this.x, this.z);
      const steps = bfs(this.grid, ptx, pty)[hty]?.[htx] ?? -1;
      if (steps >= 0 && steps <= 3) {
        this.state = 'lunging'; this.lungeT = 0.28; this.moving = true; this.snap = 1;
        this.events.push('lunge');
        return;
      }
    }

    if (this.state === 'frozen') {
      this.hold -= dt;
      this.facing = Math.atan2(p.x - this.x, p.z - this.z);
      if (!looking && this.hold <= 0) { this.state = 'wandering'; this.pause = 0.15; }
      return;
    }

    this.stepWander(dt, p);
  }

  stepWander(dt, p) {
    this.burst -= dt; this.pause -= dt;
    this.moving = false;
    // Jerky stop-start: short bursts, then a dead stop, sometimes a long freeze even when not looked at.
    if (this.pause > 0) return;
    if (this.burst <= 0) {
      if (this.rand() < 0.22) { this.pause = 0.35 + this.rand() * 1.1; return; }
      this.burst = 0.18 + this.rand() * 0.45;
      this.pickStep(p);
    }
    if (!this.next) this.pickStep(p);
    if (!this.next) return;
    const speed = (this.rand() < 0.15 ? BURST_SPEED : WANDER_SPEED) * dt;
    this.walkTo(this.next[0] * TILE, this.next[1] * TILE, speed);
    const [tx, ty] = tileOf(this.x, this.z);
    if (tx === this.next[0] && ty === this.next[1] && Math.hypot(this.x - this.next[0] * TILE, this.z - this.next[1] * TILE) < 0.12) {
      this.next = null;
      if (this.rand() < 0.4) this.pause = 0.2 + this.rand() * 0.8;
    }
  }

  stepLunge(dt, p, dist) {
    this.lungeT -= dt;
    this.facing = Math.atan2(p.x - this.x, p.z - this.z);
    this.walkTo(p.x, p.z, LUNGE_SPEED * dt);
    if (this.hasBug && dist <= GRAB_RANGE) {
      this.hasBug = false;
      this.carrying = true; this.carryT = 0; this.nextSqueal = 0.12;
      this.events.push('steal');
      this.state = 'fleeing';
      this.next = null;
      this.pickEscape(p);
      return;
    }
    if (this.lungeT <= 0 && dist > GRAB_RANGE) {
      // Missed (they sidestepped, or there was no bug): it recoils into a bumble.
      this.state = 'wandering'; this.pause = 0.4; this.next = null;
    }
  }

  stepFlee(dt, p) {
    this.moving = true;
    this.carryT += dt;
    if (this.carrying) {
      this.nextSqueal -= dt;
      if (this.nextSqueal <= 0) { this.events.push('squeal'); this.nextSqueal = 0.45 + this.rand() * 0.4; }
    }
    if (!this.next) this.pickEscape(p);
    if (!this.next && this.carryT >= CARRY_MIN_S) { this.drop(); return; }
    const speed = (this.carrying ? CARRY_SPEED : BURST_SPEED * 1.6) * dt;
    if (this.next) this.walkTo(this.next[0] * TILE, this.next[1] * TILE, speed);
    const dist = Math.hypot(p.x - this.x, p.z - this.z);
    const [tx, ty] = tileOf(this.x, this.z);
    if (this.next && tx === this.next[0] && ty === this.next[1]) this.next = null;
    const longEnough = this.carryT >= CARRY_MIN_S;
    const outOfSight = dist > (this.carrying ? CARRY_GONE_RANGE : HEAR_RANGE * 0.85);
    if ((longEnough && outOfSight) || this.carryT >= CARRY_MAX_S) this.drop();
  }
  drop() {
    this.carrying = false;
    this.state = 'gone';
    this.events.push('gone');
  }

  walkTo(x, z, maxStep) {
    const dx = x - this.x, dz = z - this.z, distance = Math.hypot(dx, dz);
    if (distance < 1e-5) return false;
    const step = Math.min(maxStep, distance);
    const nx = this.x + dx * step / distance, nz = this.z + dz * step / distance;
    // Never into rock: keep the full BODY_RADIUS circle out of solid cells (round corners by sliding, never through diagonal seams).
    const allow = wallPoke(this.grid, this.x, this.z);
    const free = (px, pz) => open(this.grid, ...tileOf(px, pz)) && wallPoke(this.grid, px, pz) <= allow + 1e-9;
    if (free(nx, nz)) { this.x = nx; this.z = nz; }
    else if (free(nx, this.z)) this.x = nx;
    else if (free(this.x, nz)) this.z = nz;
    this.facing = Math.atan2(dx, dz); this.moving = true;
    return true;
  }

  pickStep(p) {
    const [tx, ty] = tileOf(this.x, this.z);
    const opts = neighbors(this.grid, tx, ty);
    if (!opts.length) { this.next = [tx, ty]; return; }
    // Prefer moving along the tunnel, slightly biased away from the miner so it is heard before it is seen,
    // unless it is already close (then it edges in).
    const dist = Math.hypot(p.x - this.x, p.z - this.z);
    const scored = opts.map(([x, y]) => {
      const d = Math.hypot(p.x - x * TILE, p.z - y * TILE);
      const away = d - dist;
      const prefer = dist > 8 ? away : -away;
      return { x, y, s: prefer + this.rand() * 1.4 };
    });
    scored.sort((a, b) => b.s - a.s);
    this.next = [scored[0].x, scored[0].y];
  }

  pickEscape(p) {
    const [ptx, pty] = tileOf(p.x, p.z);
    const [etx, ety] = tileOf(this.x, this.z);
    const d = bfs(this.grid, ptx, pty);
    const here = d[ety]?.[etx] ?? 0;
    const opts = neighbors(this.grid, etx, ety).filter(([x, y]) => (d[y]?.[x] ?? 0) >= here);
    const pool = opts.length ? opts : neighbors(this.grid, etx, ety);
    if (!pool.length) { this.next = null; return; }
    const pick = pool[Math.floor(this.rand() * pool.length)];
    this.next = pick;
  }

  spawn(p) {
    const [ptx, pty] = tileOf(p.x, p.z);
    const d = bfs(this.grid, ptx, pty);
    const nearPool = (x, y) => this.pool && Math.abs(x - this.pool.x) + Math.abs(y - this.pool.y) <= 1;
    const c = [];
    for (let y = 0; y < d.length; y++) for (let x = 0; x < (d[0]?.length || 0); x++) {
      if (d[y][x] >= 4 && d[y][x] <= 8 && !nearPool(x, y)) c.push([x, y]);
    }
    if (!c.length) {
      for (let y = 0; y < d.length; y++) for (let x = 0; x < (d[0]?.length || 0); x++) {
        if (d[y][x] >= 3 && d[y][x] <= 10 && !nearPool(x, y)) c.push([x, y]);
      }
    }
    let at = c.length ? c[Math.floor(this.rand() * c.length)] : null;
    if (!at && open(this.grid, this.start.x, this.start.y) && !(this.start.x === ptx && this.start.y === pty)) at = [this.start.x, this.start.y];
    if (!at) {
      const n = neighbors(this.grid, ptx, pty).filter(([x, y]) => !nearPool(x, y));
      if (n.length) at = n[Math.floor(this.rand() * n.length)];
    }
    if (!at) return;
    this.x = at[0] * TILE; this.z = at[1] * TILE;
    this.facing = Math.atan2(p.x - this.x, p.z - this.z);
    this.state = 'wandering';
    this.events.push('appear');
    this.events.push('noise');
    this.nextNoise = 0.8 + this.rand() * 1.2;
  }
}
