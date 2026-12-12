// The ambush (engine/tamperer.js has the odds and the wrecked meter): once you are a few tiles into the shaft,
// one of the two strangers rushes up in your face, holds you, shoves you about while the other hand wrecks your geiger
// counter, then bolts down the tunnel. Positions are scene metres (x, z); the scene draws, this decides.
import { TAMPER_HOLD_MS } from '../../../server/engine/tamperer.js';
import { distFrom } from '../../../server/engine/maze.js';

const TILE = 2.2;
export const STAND = 1.2; // metres from your eyes while they have hold of you: right in your face
const RUSH_S = 0.55, FLEE_SPEED = 7.5, FLEE_MAX_S = 3.2;

export class TampererAmbush {
  constructor(maze, { who = 1, afterTiles = 4, tampered = false, minMs = 6000, rand = Math.random } = {}) {
    this.maze = maze; this.who = who === 2 ? 2 : 1; this.afterTiles = afterTiles; this.minMs = minMs; this.rand = rand;
    this.state = tampered ? 'gone' : 'waiting'; // waiting | rush | rough | flee | gone
    this.tampered = !!tampered; this.walked = 0; this.events = []; this.x = 0; this.z = 0; this.t = 0; this.lurch = 0;
  }
  get present() { return this.state === 'rush' || this.state === 'rough' || this.state === 'flee'; }
  /** They have you: no walking, turning or swinging. */
  get holding() { return this.state === 'rush' || this.state === 'rough'; }
  open(x, z) { return this.maze.grid[Math.round(z / TILE)]?.[Math.round(x / TILE)] === 0; }
  /** How far along a heading (radians, the scene's yaw) the tunnel stays open, up to max metres. */
  reach(x, z, yaw, max) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw); let d = 0;
    for (let s = 0.2; s <= max; s += 0.2) { if (!this.open(x + fx * s, z + fz * s)) break; d = s; }
    return d;
  }
  /** Come at the miner now: out of the tunnel ahead if there is room, else from behind (and they spin you round). */
  spring(p) {
    let yaw = p.yaw, d = this.reach(p.x, p.z, yaw, 6);
    if (d < 2.2) { const back = this.reach(p.x, p.z, yaw + Math.PI, 6); if (back > d) { yaw += Math.PI; d = back; } }
    d = Math.max(STAND + 0.2, Math.min(d, 5));
    this.x = p.x - Math.sin(yaw) * d; this.z = p.z - Math.cos(yaw) * d;
    this.from = { x: this.x, z: this.z }; this.state = 'rush'; this.t = 0; this.nextShove = 0.35; this.wrenched = false; this.shoves = 0;
    this.events.push('rush');
  }
  /** Where they run to: an open tile a good way off down the tunnels, then the steps to get there. */
  route(p) {
    const g = this.maze.grid, tx = Math.round(p.x / TILE), tz = Math.round(p.z / TILE), me = distFrom(g, tx, tz);
    const ax = Math.round(this.x / TILE), az = Math.round(this.z / TILE);
    let best = null, bs = -1;
    for (let y = 1; y < g.length - 1; y++) for (let x = 1; x < g.length - 1; x++) {
      const m = me[y][x]; if (!(m >= 6 && m <= 16)) continue;
      const s = m + (Math.abs(x - ax) + Math.abs(y - az) < Math.abs(x - tx) + Math.abs(y - tz) ? 6 : 0) + this.rand() * 3; // away past where they stood
      if (s > bs) { bs = s; best = { x, y }; }
    }
    if (!best) return [];
    const to = distFrom(g, best.x, best.y), path = []; let cx = Math.round(this.x / TILE), cy = Math.round(this.z / TILE);
    if (!(to[cy]?.[cx] >= 0)) { cx = tx; cy = tz; }
    for (let k = 0; k < 40 && to[cy]?.[cx] > 0; k++) {
      const nx = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => [cx + dx, cy + dy]).find(([X, Y]) => to[Y]?.[X] === to[cy][cx] - 1);
      if (!nx) break; [cx, cy] = nx; path.push({ x: cx * TILE, z: cy * TILE });
    }
    return path;
  }
  /** One frame. p = { x, z, yaw, elapsedMs, moved (metres walked this frame), busy (mining, dancing, a fight, the map...) } */
  update(dt, p) {
    this.lurch = Math.max(0, this.lurch - dt * 3.5);
    if (this.state === 'waiting') {
      this.walked += p.moved || 0;
      if (this.walked >= this.afterTiles * TILE && p.elapsedMs >= this.minMs && !p.busy) this.spring(p);
      return;
    }
    if (this.state === 'rush') {
      this.t += dt; const u = Math.min(1, this.t / RUSH_S), e = 1 - (1 - u) ** 3;
      const dx = this.from.x - p.x, dz = this.from.z - p.z, L = Math.hypot(dx, dz) || 1;
      const tx = p.x + dx / L * STAND, tz = p.z + dz / L * STAND;
      this.x = this.from.x + (tx - this.from.x) * e; this.z = this.from.z + (tz - this.from.z) * e;
      if (u >= 1) { this.state = 'rough'; this.t = 0; this.lurch = 1; this.events.push('grab'); }
      return;
    }
    if (this.state === 'rough') {
      this.t += dt;
      const dx = this.x - p.x, dz = this.z - p.z, L = Math.hypot(dx, dz) || 1; // stay right in your face as they shove you about
      this.x = p.x + dx / L * STAND; this.z = p.z + dz / L * STAND;
      if (!this.wrenched && this.t > 1.1) { this.wrenched = true; this.tampered = true; this.events.push('wrench'); }
      if (this.t >= this.nextShove) { this.nextShove = this.t + 0.7 + this.rand() * 0.35; this.shoves++; this.lurch = 1; this.events.push('shove'); }
      if (this.t * 1000 >= TAMPER_HOLD_MS) {
        if (!this.wrenched) { this.wrenched = true; this.tampered = true; this.events.push('wrench'); }
        this.path = this.route(p); this.state = 'flee'; this.t = 0; this.events.push('flee');
      }
      return;
    }
    if (this.state === 'flee') {
      this.t += dt; let step = FLEE_SPEED * dt;
      while (step > 0 && this.path?.length) {
        const n = this.path[0], dx = n.x - this.x, dz = n.z - this.z, L = Math.hypot(dx, dz);
        if (L <= step) { this.x = n.x; this.z = n.z; this.path.shift(); step -= L; } else { this.x += dx / L * step; this.z += dz / L * step; step = 0; }
      }
      if (!this.path?.length || this.t > FLEE_MAX_S) { this.state = 'gone'; this.events.push('gone'); }
    }
  }
}
