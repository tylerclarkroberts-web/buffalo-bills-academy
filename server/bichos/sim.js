// Bichos: the turn simulator. One pure, deterministic engine shared by the browser (live play and replays), the
// server (which re-runs every submitted turn from its saved state and keeps only its own result) and the CPU.
// A turn is the saved state at its start plus a list of inputs stamped with the frame they happened on
// ({ f, k, ... }); 60 frames a second. Same state + same inputs = the same turn, pixel for pixel.
import { aimVec, rngNext, rngInt } from './core.js';
import { W, H, WATER0, solidAt, carve, standingSpots } from './terrain.js';
import { WEAPON_BY_ID, startAmmo, CRATE_POOL } from './weapons.js';

export const FPS = 60;
export const CHARGE_F = Math.round(FPS * 1.5); // 1.5s to full power, classic Worms timing
export const TURN_F = 45 * FPS;       // aim time, like the classic 45 seconds
export const RETREAT_F = 5 * FPS;     // after you fire
export const SETTLE_MAX = 15 * FPS;   // waiting for things to stop moving, at most
export const MAX_TURN_F = TURN_F + RETREAT_F + SETTLE_MAX * 4;
export const G = 0.13, R = 7, WIND_K = 0.0045, HP0 = 100;
export const FALL_V = 5.6;            // impact speed (px/frame) before a fall hurts: about a 120 px drop
export const TEAM_COLORS = ['#ff4b4b', '#3d8bff', '#3ed46a', '#ffd23d', '#c86bff', '#36e0e0'];
export const SD_TURN_PER_TEAM = 9;    // sudden death after this many turns per team

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const RING = (() => { const o = []; for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const d2 = dx * dx + dy * dy; if (d2 <= R * R && d2 >= (R - 1.5) * (R - 1.5)) o.push([dx, dy]); } return o; })();

const OBJ = {
  shell: { r: 3, impact: true, wind: true, boom: [36, 50] },
  gren: { r: 4, bounce: 0.5, boom: [36, 50] },
  pinata: { r: 4, bounce: 0.5, boom: [28, 30], split: 'candy' },
  candy: { r: 3, impact: true, boom: [22, 22] },
  platano: { r: 4, bounce: 0.55, boom: [44, 60], split: 'plat2' },
  plat2: { r: 3, impact: true, boom: [40, 50] },
  santa: { r: 5, bounce: 0.3, boom: [84, 100] },
  dyn: { r: 4, bounce: 0.15, boom: [70, 75] },
  mine: { r: 3, bounce: 0.2, boom: [40, 45] },
  drum: { r: 7, bounce: 0.1, boom: [54, 50] },
  crate: { r: 8, bounce: 0, boom: [28, 20], chute: true },
  bomb: { r: 3, impact: true, wind: true, boom: [32, 30] },
  roach: { r: 4, boom: [60, 70] },
  swarm: { r: 0 },
};

// ------------------------------------------------------------------ a new match
/**
 * teams: [{ name, color?, bugs: [{ name, sp, style?, level? }] }] (four bugs each). Every bug is equal: 100 hp, the
 * same walk, jump and weapons. Species is only the costume.
 */
export function newMatch(m, { seed, theme = 'granero', teams, water = false }) {
  const s = { v: 1, seed: seed >>> 0, theme, rng: (seed ^ 0x9e3779b9) >>> 0, frame: 0, turn: 0, team: -1, bug: 0, phase: 'idle', timer: 0, wind: 0,
    water: WATER0, rise: water ? 8 : 0, sdAt: Math.max(12, teams.length * SD_TURN_PER_TEAM), sd: false, nextId: 1, teams: [], bugs: [], objs: [],
    used: false, shotsLeft: 0, mv: 0, rl: 0, aimA: 30, w: 'bugzooka', chg: -1, quiet: 0, settleF: 0, over: null };
  const per = teams.map((t) => t.bugs.length);
  const total = per.reduce((a, b) => a + b, 0);
  const spots = standingSpots(m, seed, total + 9, { apart: 46 });
  // shuffle the spots so teams are mixed across the islands
  for (let i = spots.length - 1; i > 0; i--) { const j = Math.floor(rngNext(s) * (i + 1)); [spots[i], spots[j]] = [spots[j], spots[i]]; }
  let k = 0;
  teams.forEach((t, ti) => {
    s.teams.push({ name: String(t.name || `Team ${ti + 1}`).slice(0, 24), color: t.color || TEAM_COLORS[ti % TEAM_COLORS.length], ptr: 0, ammo: startAmmo(), w: 'bugzooka', bugs: [] });
  });
  // deal spots round-robin by team so nobody gets one island to themselves
  const order = []; for (let r = 0; r < Math.max(...per); r++) teams.forEach((t, ti) => { if (r < per[ti]) order.push([ti, r]); });
  for (const [ti, r] of order) {
    const def = teams[ti].bugs[r], p = spots[k++] || { x: 100 + k * 50, y: 60 };
    const b = { id: s.nextId++, team: ti, name: String(def.name || 'Bicho').slice(0, 18), sp: def.sp || null, style: def.style || null, level: def.level || null,
      x: p.x, y: p.y, vx: 0, vy: 0, hp: def.hp > 0 ? Math.min(def.hp, HP0) : HP0, max: def.hp > 0 ? Math.min(def.hp, HP0) : HP0, alive: true, st: 'ground', face: p.x < W / 2 ? 1 : -1, hurt: false, knock: false };
    s.bugs.push(b); s.teams[ti].bugs.push(b.id);
  }
  for (let i = 0; i < 6 && k < spots.length; i++) { const p = spots[k++]; s.objs.push({ id: s.nextId++, t: 'mine', x: p.x, y: p.y + R - 3, vx: 0, vy: 0, rest: false, fuse: -1, arm: 0 }); }
  for (let i = 0; i < 3 && k < spots.length; i++) { const p = spots[k++]; s.objs.push({ id: s.nextId++, t: 'drum', x: p.x, y: p.y, vx: 0, vy: 0, rest: false, fuse: -1, hp: 30 }); }
  s.team = rngInt(s, 0, teams.length - 1) - 1;
  return s;
}

export const clone = (s) => JSON.parse(JSON.stringify(s));

/** A short fingerprint of a state: positions, health and what's flying. Replays compare these. */
export function digest(s) {
  let h = 2166136261;
  const mix = (v) => { const n = Math.round(v * 100) | 0; h = Math.imul(h ^ n, 16777619) >>> 0; };
  mix(s.turn); mix(s.frame); mix(s.wind); mix(s.water); mix(s.rng);
  for (const b of s.bugs) { mix(b.x); mix(b.y); mix(b.hp); mix(b.alive ? 1 : 0); }
  for (const o of s.objs) { mix(o.x); mix(o.y); mix(o.id); }
  return h.toString(36);
}

// ------------------------------------------------------------------ the world
export class World {
  /** m: the terrain (Uint8Array, carved in place). s: the state (mutated in place). dry: a CPU thought experiment
   *  that stops at the first explosion and never touches the map. */
  constructor(m, s, { dry = false, onEvent = null } = {}) {
    this.m = m; this.s = s; this.dry = dry; this.emit = onEvent || (() => {}); this.carves = []; this.booms = []; this.halt = false;
  }
  get active() { return this.s.bugs.find((b) => b.id === this.s.bug) || null; }
  solid(x, y) { return solidAt(this.m, x, y); }
  bodyHits(x, y) { for (const [dx, dy] of RING) if (solidAt(this.m, x + dx, y + dy)) return true; return false; }
  ptHits(x, y, r) {
    if (solidAt(this.m, x, y)) return true;
    if (!r) return false;
    return solidAt(this.m, x + r, y) || solidAt(this.m, x - r, y) || solidAt(this.m, x, y + r) || solidAt(this.m, x, y - r);
  }
  grounded(x, y, r = R) { return solidAt(this.m, x, y + r + 1) || solidAt(this.m, x - 3, y + r + 1) || solidAt(this.m, x + 3, y + r + 1); }
  normalAt(x, y, rad = 6) {
    let sx = 0, sy = 0;
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) if (dx * dx + dy * dy <= rad * rad && solidAt(this.m, x + dx, y + dy)) { sx += dx; sy += dy; }
    const l = Math.sqrt(sx * sx + sy * sy);
    return l < 0.001 ? { x: 0, y: -1 } : { x: -sx / l, y: -sy / l };
  }
  controllable() { const s = this.s, b = this.active; return !!b && b.alive && b.st !== 'gone' && (s.phase === 'aim' || s.phase === 'retreat'); }

  // -------------------------------------------------------------- turn flow
  /** Next team's go: rising water, wind, maybe a crate. Leaves phase 'aim', or 'over' when one team (or none) is left. */
  beginTurn() {
    const s = this.s;
    s.objs = s.objs.filter((o) => o.t !== 'swarm');
    const aliveTeams = () => s.teams.map((t, i) => i).filter((i) => s.bugs.some((b) => b.team === i && b.alive && b.st !== 'gone'));
    if (s.turn > 0) {
      if (!s.sd && s.turn >= s.sdAt) { s.sd = true; this.emit({ k: 'sd' }); }
      const rise = s.sd ? 24 : s.rise;
      if (rise) { s.water = Math.max(120, s.water - rise); this.emit({ k: 'rise', water: s.water }); }
      for (const b of s.bugs) if (b.st !== 'gone' && b.y + R > s.water) this.drown(b);
      s.objs = s.objs.filter((o) => o.y < s.water);
    }
    const alive = aliveTeams();
    if (alive.length <= 1) { s.phase = 'over'; s.over = { winner: alive.length ? alive[0] : -1 }; this.emit({ k: 'over', winner: s.over.winner }); return; }
    let ti = s.team;
    for (let i = 1; i <= s.teams.length; i++) { const c = (s.team + i + s.teams.length) % s.teams.length; if (alive.includes(c)) { ti = c; break; } }
    const team = s.teams[ti], ids = team.bugs;
    let pick = null;
    for (let i = 0; i < ids.length; i++) { const id = ids[(team.ptr + i) % ids.length]; const b = s.bugs.find((x) => x.id === id); if (b.alive && b.st !== 'gone') { pick = b; team.ptr = (team.ptr + i + 1) % ids.length; break; } }
    s.team = ti; s.bug = pick.id; s.turn++;
    s.wind = rngInt(s, -10, 10);
    Object.assign(s, { phase: 'aim', timer: TURN_F, frame: 0, used: false, shotsLeft: 0, mv: 0, rl: 0, chg: -1, quiet: 0, settleF: 0, w: team.w || 'bugzooka' });
    for (const b of s.bugs) { b.hurt = false; b.knock = false; }
    const crates = s.objs.filter((o) => o.t === 'crate').length;
    if (s.turn > 1 && crates < 5 && rngNext(s) < 0.45) {
      const x = 80 + rngInt(s, 0, W - 160);
      let what = 'hp';
      if (rngNext(s) >= 0.35) { const tot = CRATE_POOL.reduce((a, [, w]) => a + w, 0); let r = rngNext(s) * tot; what = CRATE_POOL[CRATE_POOL.length - 1][0]; for (const [id, w] of CRATE_POOL) { if ((r -= w) < 0) { what = id; break; } } }
      s.objs.push({ id: s.nextId++, t: 'crate', what, x, y: -30, vx: 0, vy: 0, rest: false, fuse: -1 });
      this.emit({ k: 'crate', what, x });
    }
    this.emit({ k: 'turn', team: ti, bug: pick.id });
  }
  /** Run a whole turn from its inputs (server, CPU, fast-forward). Stops at 'done' (or a hard frame cap). */
  runTurn(events = [], { until = Infinity } = {}) {
    const evs = cleanEvents(events);
    let i = 0;
    while (this.s.phase !== 'done' && this.s.phase !== 'over' && this.s.frame < MAX_TURN_F && this.s.frame < until && !this.halt) {
      const now = []; while (i < evs.length && evs[i].f <= this.s.frame) { if (evs[i].f === this.s.frame) now.push(evs[i]); i++; }
      this.step(now);
    }
    if (this.s.frame >= MAX_TURN_F && this.s.phase !== 'over') this.s.phase = 'done';
    return this.s;
  }
  step(evs = []) {
    const s = this.s;
    for (const e of evs) this.input(e);
    this.tick();
    s.frame++;
  }
  toSettle() { const s = this.s; if (s.phase === 'aim' || s.phase === 'retreat') { s.phase = 'settle'; s.mv = 0; s.rl = 0; s.chg = -1; s.quiet = 0; s.settleF = 0; const b = this.active; if (b && b.st === 'rope') this.release(b); } }

  // -------------------------------------------------------------- input
  input(e) {
    const s = this.s, b = this.active; if (!b || !e) return;
    const ctl = this.controllable();
    switch (e.k) {
      case 'mv': if (!ctl) return; s.mv = e.d > 0 ? 1 : e.d < 0 ? -1 : 0; if (s.mv && b.st !== 'rope') b.face = s.mv; return;
      case 'aim': if (!ctl) return; s.aimA = clamp(Math.round(num(e.a, s.aimA)), -90, 90); if (e.face) b.face = e.face > 0 ? 1 : -1; return;
      case 'w': if (!ctl || s.phase !== 'aim' || s.shotsLeft) return; if (WEAPON_BY_ID[e.w]) { s.w = e.w; s.teams[s.team].w = e.w; } return;
      case 'chg': if (ctl && s.phase === 'aim') s.chg = e.off ? -1 : s.frame; return;
      case 'jp': case 'bf':
        if (!ctl || b.st !== 'ground') return;
        b.st = 'air'; b.knock = false;
        if (e.k === 'jp') { b.vx = b.face * 2.2; b.vy = -3.2; } else { b.vx = -b.face * 1.0; b.vy = -4.9; }
        this.emit({ k: 'jump', id: b.id }); return;
      case 'rl': if (!ctl) return; s.rl = e.d > 0 ? 1 : e.d < 0 ? -1 : 0; return;
      case 'act': {
        if (!ctl && s.phase !== 'settle') return;
        if (b.st === 'rope') { this.release(b); return; }
        const roach = s.objs.find((o) => o.t === 'roach' && o.team === s.team);
        if (roach) roach.fuse = 1;
        return;
      }
      case 'fire': if (ctl && s.phase === 'aim') this.fire(b, e); return;
      case 'end': if (ctl) this.toSettle(); return;
      default:
    }
  }
  release(b) { b.st = 'air'; b.rope = null; b.vx *= 1.1; b.vy *= 1.1; this.emit({ k: 'unrope', id: b.id }); }

  fire(b, e) {
    const s = this.s, w = WEAPON_BY_ID[e.w || s.w]; if (!w) return;
    const team = s.teams[s.team];
    if (s.shotsLeft && w.id !== 'escopeta') return;
    if (team.ammo[w.id] === 0) return;
    if (w.id === 'seda' ? b.st === 'gone' : b.st !== 'ground') return;
    const face = e.face ? (e.face > 0 ? 1 : -1) : b.face; b.face = face;
    const a = clamp(Math.round(num(e.a, s.aimA)), -90, 90); s.aimA = a;
    const p = clamp(num(e.p, 100), 5, 100) / 100, fuse = clamp(Math.round(num(e.fu, 3)), 1, 5) * FPS;
    const d = aimVec(a, face), ox = b.x + d.x * 11, oy = b.y + d.y * 11;
    s.w = w.id; team.w = w.id; s.chg = -1;
    const add = (o) => { const x = { id: s.nextId++, vx: 0, vy: 0, rest: false, fuse: -1, age: 0, by: b.id, team: s.team, ...o }; s.objs.push(x); return x; };
    let next = 'retreat';
    switch (w.id) {
      case 'bugzooka': add({ t: 'shell', x: ox, y: oy, vx: d.x * p * 11.5, vy: d.y * p * 11.5 }); break;
      case 'granada': add({ t: 'gren', x: ox, y: oy, vx: d.x * p * 10, vy: d.y * p * 10, fuse }); break;
      case 'pinata': add({ t: 'pinata', x: ox, y: oy, vx: d.x * p * 10, vy: d.y * p * 10, fuse }); break;
      case 'platano': add({ t: 'platano', x: ox, y: oy, vx: d.x * p * 10, vy: d.y * p * 10, fuse }); break;
      case 'santa': add({ t: 'santa', x: ox, y: oy, vx: d.x * p * 9, vy: d.y * p * 9, fuse: 3 * FPS }); break;
      case 'cucaracha': add({ t: 'roach', x: b.x + face * 8, y: b.y, face, life: 15 * FPS, hops: 0, still: 0, air: false }); break;
      case 'dinamita': add({ t: 'dyn', x: b.x + face * 4, y: b.y, vx: face * 0.6, vy: -1, fuse: 5 * FPS }); break;
      case 'mina': add({ t: 'mine', x: b.x + face * 8, y: b.y, vx: face * 0.8, vy: -1, arm: 2 * FPS }); break;
      case 'escopeta': this.shotgun(b, d); if (!s.shotsLeft) { s.shotsLeft = 1; next = 'aim'; } else s.shotsLeft = 0; break;
      case 'chancla': this.chancla(b, d, face); break;
      case 'mosquitos': {
        const tx = clamp(num(e.tx, b.x), 0, W), dir = face, drop = tx - dir * 150;
        add({ t: 'swarm', x: drop - dir * 420, y: 30, vx: dir * 7, dropX: drop, dropped: false, face: dir });
        break;
      }
      case 'agujero': {
        const tx = Math.round(num(e.tx, -1)), ty = Math.round(num(e.ty, -1));
        if (tx < 8 || tx > W - 8 || ty < 8 || ty > s.water - 10 || this.bodyHits(tx, ty)) return;
        this.emit({ k: 'tele', id: b.id, x0: b.x, y0: b.y, x: tx, y: ty });
        b.x = tx; b.y = ty; b.vx = 0; b.vy = 0; b.st = this.grounded(tx, ty) ? 'ground' : 'air';
        next = 'settle'; break;
      }
      case 'seda': {
        for (let t = 4; t < 320; t += 2) {
          const x = b.x + d.x * t, y = b.y + d.y * t;
          if (this.solid(x, y)) {
            const ax = b.x + d.x * (t - 1), ay = b.y + d.y * (t - 1);
            b.rope = { ax, ay, len: Math.max(16, t - 2) }; b.st = 'rope'; b.knock = false;
            this.emit({ k: 'rope', id: b.id, ax, ay });
            return;
          }
        }
        this.emit({ k: 'miss', id: b.id });
        return;
      }
      case 'pasar': this.emit({ k: 'skip', id: b.id }); this.toSettle(); return;
      default: return;
    }
    if (team.ammo[w.id] > 0) team.ammo[w.id]--;
    s.used = true;
    this.emit({ k: 'fire', w: w.id, id: b.id, x: b.x, y: b.y, a, face });
    if (next === 'retreat') { s.phase = 'retreat'; s.timer = RETREAT_F; s.chg = -1; }
    else if (next === 'settle') this.toSettle();
  }
  shotgun(b, d) {
    const s = this.s;
    for (let t = 8; t < 520; t += 1) {
      const x = b.x + d.x * t, y = b.y + d.y * t;
      if (y > s.water || x < -20 || x > W + 20) return;
      const hit = s.bugs.find((q) => q !== b && q.st !== 'gone' && (q.x - x) * (q.x - x) + (q.y - y) * (q.y - y) < (R + 1) * (R + 1));
      if (hit || this.solid(x, y)) { this.emit({ k: 'shot', x0: b.x, y0: b.y, x, y }); this.boom(x, y, 16, 25); if (!this.dry && hit && hit.st !== 'gone') { hit.vx += d.x * 2.1; hit.vy += d.y * 0.9 - 0.5; } return; }
    }
  }
  chancla(b, d, face) {
    const s = this.s, cx = b.x + face * 12, cy = b.y;
    this.emit({ k: 'swat', id: b.id, face });
    for (const q of s.bugs) {
      if (q === b || q.st === 'gone') continue;
      const dx = q.x - cx, dy = q.y - cy;
      if (dx * dx + dy * dy > 15 * 15) continue;
      q.vx = d.x * 8.5; q.vy = d.y * 8.5 - 1; q.st = 'air'; q.rope = null; q.knock = true;
      if (q.alive) this.hurt(q, 30);
    }
  }
  hurt(b, n) {
    if (!b.alive || n <= 0) return;
    b.hp = Math.max(0, b.hp - n); b.hurt = true;
    this.emit({ k: 'dmg', id: b.id, n, x: b.x, y: b.y });
  }
  drown(b) {
    if (b.st === 'gone') return;
    b.st = 'gone'; b.rope = null;
    if (b.alive) { b.alive = false; b.hp = 0; b.hurt = true; }
    this.emit({ k: 'drown', id: b.id, x: b.x, y: b.y });
  }

  // -------------------------------------------------------------- explosions
  boom(x, y, r, dmg) {
    if (this.dry) { this.booms.push({ x, y, r, dmg }); this.halt = true; return; }
    const s = this.s;
    const c = [Math.round(x), Math.round(y), Math.round(r)];
    carve(this.m, c[0], c[1], c[2]); this.carves.push(c);
    this.emit({ k: 'boom', x, y, r });
    for (const b of s.bugs) {
      if (b.st === 'gone') continue;
      const dx = b.x - x, dy = b.y - y, d = Math.sqrt(dx * dx + dy * dy), reach = r + R;
      if (d >= reach) continue;
      const k = 1 - d / reach;
      let ux = 0, uy = -1; if (d > 0.5) { ux = dx / d; uy = dy / d; }
      uy -= 0.45; const ul = Math.sqrt(ux * ux + uy * uy); ux /= ul; uy /= ul;
      const imp = (0.8 + dmg / 13) * k;
      b.vx += ux * imp; b.vy += uy * imp; b.st = 'air'; b.rope = null; b.knock = true;
      this.hurt(b, Math.round(dmg * Math.min(1, k * 1.3)));
    }
    for (const o of s.objs) {
      if (o.t === 'swarm' || o.dead) continue;
      const dx = o.x - x, dy = o.y - y, d = Math.sqrt(dx * dx + dy * dy), reach = r + (OBJ[o.t]?.r || 4);
      if (d >= reach) continue;
      const k = 1 - d / reach;
      if (o.t === 'mine' && o.fuse < 0) o.fuse = 12;
      else if (o.t === 'drum') { o.hp -= dmg * k * 2; if (o.hp <= 0 && o.fuse < 0) o.fuse = 6; }
      else if (o.t === 'crate' && o.fuse < 0) o.fuse = 8;
      else if (o.t === 'roach') o.fuse = 1;
      let ux = 0, uy = -1; if (d > 0.5) { ux = dx / d; uy = dy / d; }
      const imp = (0.5 + dmg / 20) * k;
      o.vx += ux * imp; o.vy += uy * imp - 0.5 * k; o.rest = false;
    }
    this.afterHurt();
  }
  afterHurt() { const s = this.s, b = this.active; if (b && (b.hurt || b.st === 'gone') && (s.phase === 'aim' || s.phase === 'retreat')) this.toSettle(); }
  explodeObj(o) {
    if (o.dead) return;
    o.dead = true;
    const k = OBJ[o.t];
    if (o.t === 'santa') this.emit({ k: 'aleluya', x: o.x, y: o.y });
    this.boom(o.x, o.y, k.boom[0], k.boom[1]);
    if (k.split && !this.dry) {
      for (let i = 0; i < 5; i++) {
        const vx = (rngNext(this.s) - 0.5) * (o.t === 'platano' ? 7 : 6), vy = -(2.5 + rngNext(this.s) * 3);
        this.s.objs.push({ id: this.s.nextId++, t: k.split, x: o.x, y: o.y - 4, vx, vy, rest: false, fuse: -1, age: 0, by: 0, team: o.team });
      }
    }
  }

  // -------------------------------------------------------------- the frame
  tick() {
    const s = this.s;
    if (this.dry === 'shot') { // CPU aim check: only the shot moves; everyone else holds still
      for (const o of s.objs) { if (this.halt) return; if (!o.dead && o.by !== undefined) this.stepObj(o); }
      return;
    }
    if (s.phase === 'aim' || s.phase === 'retreat') { if (--s.timer <= 0) this.toSettle(); }
    for (const o of s.objs.slice()) { if (this.halt) return; if (!o.dead) this.stepObj(o); }
    for (const b of s.bugs) { if (this.halt) return; this.stepBug(b); }
    s.objs = s.objs.filter((o) => !o.dead);
    this.afterHurt();
    if (s.phase === 'settle') {
      s.settleF++;
      s.quiet = this.quiet() ? s.quiet + 1 : 0;
      if (s.quiet >= 20 || s.settleF > SETTLE_MAX) {
        const dying = s.bugs.find((b) => b.alive && b.hp <= 0 && b.st !== 'gone');
        if (dying) {
          dying.alive = false; this.emit({ k: 'die', id: dying.id, x: dying.x, y: dying.y });
          this.boom(dying.x, dying.y, 24, 20);
          s.quiet = 0; s.settleF = Math.min(s.settleF, SETTLE_MAX - 4 * FPS);
        } else {
          for (const b of s.bugs) if (b.alive && b.hp <= 0) { b.alive = false; }
          s.phase = 'done'; this.emit({ k: 'done' });
        }
      }
    }
  }
  quiet() {
    const s = this.s;
    for (const o of s.objs) {
      if (o.t === 'swarm' || o.t === 'roach' || o.fuse > 0) return false;
      if (!o.rest && !(o.t === 'mine' || o.t === 'drum' || o.t === 'crate')) return false;
      if (!o.rest && (Math.abs(o.vx) + Math.abs(o.vy) > 0.05)) return false;
    }
    for (const b of s.bugs) if (b.st === 'air' || b.st === 'rope') return false;
    return true;
  }

  stepBug(b) {
    const s = this.s;
    if (b.st === 'gone') return;
    if (b.y + R > s.water || b.x < -200 || b.x > W + 200) { this.drown(b); return; }
    const me = b.id === s.bug && b.alive && this.controllable();
    if (b.st === 'ground') {
      if (!this.grounded(b.x, b.y) && !this.bodyHits(b.x, b.y + 1)) { b.st = 'air'; b.vx = 0; b.vy = 0; }
      else {
        if (me && s.mv && s.frame % 2 === 0) this.walk(b, s.mv);
        this.pickCrates(b);
        return;
      }
    }
    if (b.st === 'rope') { this.swing(b, me); this.pickCrates(b); return; }
    // in the air
    const bx = b.x, by = b.y;
    b.vy = Math.min(12, b.vy + G);
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy))));
    for (let i = 0; i < steps; i++) {
      const nx = b.x + b.vx / steps, ny = b.y + b.vy / steps;
      if (!this.bodyHits(nx, ny)) { b.x = nx; b.y = ny; continue; }
      const n = this.normalAt(nx, ny, R + 2), vn = b.vx * n.x + b.vy * n.y, impact = -vn;
      if (n.y < -0.55) {
        if (b.knock && impact > 2.6) { // knocked flying: skid and bounce like a hit worm
          b.vx -= 1.3 * vn * n.x; b.vy -= 1.3 * vn * n.y; b.vx *= 0.75; b.vy *= 0.75;
          if (impact > FALL_V + 1.2 && b.alive) this.hurt(b, Math.min(20, Math.round((impact - FALL_V - 1.2) * 4)));
        } else {
          if (impact > FALL_V && b.alive) this.hurt(b, Math.min(40, Math.round((impact - FALL_V) * 7)));
          b.st = 'ground'; b.vx = 0; b.vy = 0; b.knock = false;
          for (let k = 0; k < 3 && !this.grounded(b.x, b.y) && !this.bodyHits(b.x, b.y + 1); k++) b.y++;
          this.emit({ k: 'land', id: b.id });
        }
      } else if (vn < 0) { b.vx -= 1.3 * vn * n.x; b.vy -= 1.3 * vn * n.y; b.vx *= 0.8; b.vy *= 0.8; }
      else { b.vx *= 0.5; b.vy = Math.max(b.vy, 0.5); }
      break;
    }
    // wedged in a crack: call it standing
    if (b.st === 'air') { b.stuck = Math.abs(b.x - bx) + Math.abs(b.y - by) < 0.05 ? (b.stuck || 0) + 1 : 0; if (b.stuck > 8) { b.st = 'ground'; b.vx = 0; b.vy = 0; b.knock = false; b.stuck = 0; } }
    this.pickCrates(b);
  }
  walk(b, d) {
    const nx = b.x + d;
    let up = -1;
    for (let k = 0; k <= 6; k++) if (!this.bodyHits(nx, b.y - k)) { up = k; break; }
    if (up < 0) return;
    b.x = nx; b.y -= up;
    let k = 0; while (!this.grounded(b.x, b.y) && k < 4 && !this.bodyHits(b.x, b.y + 1)) { b.y++; k++; }
    if (!this.grounded(b.x, b.y)) { b.st = 'air'; b.vx = d * 0.8; b.vy = 0; }
  }
  swing(b, me) {
    const s = this.s, r = b.rope;
    if (!r) { b.st = 'air'; return; }
    b.vy += G; if (me) { b.vx += s.mv * 0.07; if (s.rl) r.len = clamp(r.len + s.rl * 1.6, 16, 320); }
    let nx = b.x + b.vx, ny = b.y + b.vy;
    const dx = nx - r.ax, dy = ny - r.ay, d = Math.sqrt(dx * dx + dy * dy);
    if (d > r.len && d > 0.001) { nx = r.ax + dx / d * r.len; ny = r.ay + dy / d * r.len; }
    let vx = (nx - b.x) * 0.998, vy = (ny - b.y) * 0.998;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(vx), Math.abs(vy))));
    for (let i = 0; i < steps; i++) {
      const px = b.x + vx / steps, py = b.y + vy / steps;
      if (!this.bodyHits(px, py)) { b.x = px; b.y = py; continue; }
      const n = this.normalAt(px, py, R + 2), vn = vx * n.x + vy * n.y;
      if (vn < 0) { vx -= 1.2 * vn * n.x; vy -= 1.2 * vn * n.y; }
      vx *= 0.7; vy *= 0.7; break;
    }
    b.vx = vx; b.vy = vy;
    if (!me && s.phase !== 'aim' && s.phase !== 'retreat') this.release(b);
  }
  pickCrates(b) {
    if (!b.alive) return;
    const s = this.s;
    for (const o of s.objs) {
      if (o.t !== 'crate' || o.dead || o.fuse > 0) continue;
      const dx = o.x - b.x, dy = o.y - b.y;
      if (dx * dx + dy * dy > (R + 9) * (R + 9)) continue;
      o.dead = true;
      if (o.what === 'hp') { b.hp += 25; this.emit({ k: 'pick', id: b.id, what: 'hp', x: o.x, y: o.y }); }
      else { const t = s.teams[b.team]; if (t.ammo[o.what] >= 0) t.ammo[o.what]++; this.emit({ k: 'pick', id: b.id, what: o.what, x: o.x, y: o.y }); }
    }
  }

  stepObj(o) {
    const s = this.s, K = OBJ[o.t];
    o.age = (o.age || 0) + 1;
    if (o.t === 'swarm') {
      o.x += o.vx;
      if (!o.dropped && (o.vx > 0 ? o.x >= o.dropX : o.x <= o.dropX)) {
        o.dropped = true;
        for (let i = -2; i <= 2; i++) s.objs.push({ id: s.nextId++, t: 'bomb', x: o.x + i * 22, y: o.y + 6, vx: o.vx * 0.32, vy: 0.5, rest: false, fuse: -1, age: 0, by: 0, team: o.team });
        this.emit({ k: 'drop', x: o.x });
      }
      if (o.x < -500 || o.x > W + 500) o.dead = true;
      return;
    }
    if (o.fuse > 0 && --o.fuse === 0) { this.explodeObj(o); return; }
    if (o.t === 'mine') {
      if (o.arm > 0) o.arm--;
      else if (o.fuse < 0 && s.bugs.some((b) => b.st !== 'gone' && (b.x - o.x) * (b.x - o.x) + (b.y - o.y) * (b.y - o.y) < 26 * 26)) { o.fuse = 60; this.emit({ k: 'beep', x: o.x, y: o.y }); }
    }
    if (o.t === 'roach') { this.stepRoach(o); return; }
    if (o.rest) { if (this.grounded(o.x, o.y, K.r) || this.ptHits(o.x, o.y + 1, K.r)) return; o.rest = false; }
    o.vy += G; if (K.chute) { if (o.vy > 0.9) o.vy = 0.9; o.vx = (o.vx + s.wind * 0.006) * 0.92; }
    if (K.wind) o.vx += s.wind * WIND_K;
    const ox0 = o.x, oy0 = o.y;
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(o.vx), Math.abs(o.vy))));
    for (let i = 0; i < steps; i++) {
      const nx = o.x + o.vx / steps, ny = o.y + o.vy / steps;
      if (K.impact) {
        if (this.solid(nx, ny)) { o.x = nx; o.y = ny; this.explodeObj(o); return; }
        const hit = s.bugs.find((b) => b.st !== 'gone' && (b.id !== o.by || o.age > 8) && (b.x - nx) * (b.x - nx) + (b.y - ny) * (b.y - ny) < (R + K.r) * (R + K.r));
        if (hit) { o.x = nx; o.y = ny; this.explodeObj(o); return; }
        o.x = nx; o.y = ny; continue;
      }
      if (!this.ptHits(nx, ny, K.r)) { o.x = nx; o.y = ny; continue; }
      const n = this.normalAt(nx, ny, K.r + 3), vn = o.vx * n.x + o.vy * n.y;
      if (vn < 0) { o.vx -= (1 + K.bounce) * vn * n.x; o.vy -= (1 + K.bounce) * vn * n.y; }
      o.vx *= 0.85; o.vy *= 0.85;
      if (vn < -1.5) this.emit({ k: 'bounce', t: o.t, x: o.x, y: o.y });
      if (o.vx * o.vx + o.vy * o.vy < 0.5 * 0.5 && n.y < -0.4) { o.vx = 0; o.vy = 0; o.rest = true; }
      break;
    }
    if (!o.rest && !K.impact) { o.stuck = Math.abs(o.x - ox0) + Math.abs(o.y - oy0) < 0.05 ? (o.stuck || 0) + 1 : 0; if (o.stuck > 8) { o.vx = 0; o.vy = 0; o.rest = true; o.stuck = 0; } }
    if (o.y > s.water) { o.dead = true; this.emit({ k: 'splash', x: o.x, y: s.water, t: o.t }); }
    else if (o.x < -300 || o.x > W + 300) o.dead = true;
  }
  stepRoach(o) {
    const s = this.s;
    if (--o.life <= 0) { this.explodeObj(o); return; }
    if (o.y + 4 > s.water) { o.dead = true; this.emit({ k: 'splash', x: o.x, y: s.water, t: 'roach' }); return; }
    if (o.air) {
      o.vy = Math.min(10, o.vy + G);
      const steps = Math.max(1, Math.ceil(Math.max(Math.abs(o.vx), Math.abs(o.vy))));
      for (let i = 0; i < steps; i++) {
        const nx = o.x + o.vx / steps, ny = o.y + o.vy / steps;
        if (!this.ptHits(nx, ny, 4)) { o.x = nx; o.y = ny; continue; }
        if (o.vy > 0) { o.air = false; o.vx = 0; o.vy = 0; } else { o.vy = 0.5; o.vx *= -0.3; }
        break;
      }
      return;
    }
    if (!this.grounded(o.x, o.y, 4)) { o.air = true; o.vx = o.face * 1.2; o.vy = 0; return; }
    if (o.age % 70 === 0) { o.air = true; o.vx = o.face * 1.8; o.vy = -2.4; return; } // a happy hop
    const nx = o.x + o.face * 1.2;
    let up = -1; for (let k = 0; k <= 5; k++) if (!this.ptHits(nx, o.y - k, 4)) { up = k; break; }
    if (up < 0) {
      o.still++;
      if (o.still > 2) { o.hops++; o.still = 0; o.air = true; o.vx = o.face * 1.6; o.vy = -3.6; if (o.hops % 4 === 0) o.face = -o.face; }
      return;
    }
    o.x = nx; o.y -= up; o.still = 0;
    let k = 0; while (!this.grounded(o.x, o.y, 4) && k < 4 && !this.ptHits(o.x, o.y + 1, 4)) { o.y++; k++; }
  }
  /** One team walks away (three missed turns in a row): their bugs pack up and leave. */
  forfeit(ti) {
    for (const b of this.s.bugs) if (b.team === ti && b.st !== 'gone') { b.alive = false; b.hp = 0; b.st = 'gone'; this.emit({ k: 'leave', id: b.id }); }
  }
}

/** Inputs as the sim reads them: valid, sorted by frame, capped. */
export function cleanEvents(events) {
  const KINDS = new Set(['mv', 'aim', 'w', 'chg', 'jp', 'bf', 'rl', 'act', 'fire', 'end']);
  const out = [];
  for (const e of Array.isArray(events) ? events.slice(0, 5000) : []) {
    if (!e || !KINDS.has(e.k)) continue;
    const f = Math.floor(Number(e.f)); if (!(f >= 0 && f < MAX_TURN_F)) continue;
    const c = { f, k: e.k };
    for (const key of ['d', 'a', 'face', 'p', 'fu', 'tx', 'ty', 'off']) if (e[key] !== undefined && Number.isFinite(Number(e[key]))) c[key] = Number(e[key]);
    if (typeof e.w === 'string' && WEAPON_BY_ID[e.w]) c.w = e.w;
    out.push(c);
  }
  return out.sort((a, b) => a.f - b.f);
}
