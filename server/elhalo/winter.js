import { buildingAt, terrain, waterAt, hotSpring } from './map.js';

export function iceAt(x, z, feet) {
  const ice = hotSpring(x,z) ? null : waterAt(x, z);
  return ice != null && Math.abs(feet - ice) < .12;
}

export function stepBoots(slide, vx, vz, dt, icy) {
  if (icy && !vx && !vz) {
    // Lose speed steadily on release. A 5.4 m/s walk glides about 4.3 m.
    const speed = Math.hypot(slide.x, slide.z);
    const keep = speed ? Math.max(0, 1 - 3.4 * dt / speed) : 0;
    slide.x *= keep;
    slide.z *= keep;
    return;
  }
  const grip = icy ? 1 - Math.exp(-dt * 3.2) : 1;
  slide.x += (vx - slide.x) * grip;
  slide.z += (vz - slide.z) * grip;
}

// Keep the avalanche out of the support calculation. It can bury a player on ice.
export function winterFloor(winter, floor, x, z, ...args) {
  const y = floor(x, z, ...args);
  return winter && !hotSpring(x,z) ? Math.max(y, waterAt(x, z) ?? -Infinity) : y;
}

// Street dogs follow the bare terrain under bridges, but stand on frozen water.
export function dogFloor(winter, x, z) {
  return winterFloor(winter, terrain, x, z);
}

export const TRACK_LIFE = 30;
// Ten samples per second for up to 30 enemies, eight players and three vehicles.
export const TRACK_LIMIT = 41 * 10 * TRACK_LIFE;

// Only the renderer consumes these marks. No player IDs or AI targets go on the wire.
export class SnowTracks {
  history = [];
  last = new WeakMap();

  sample(match, full) {
    const t = match.t, fresh = [];
    const step = (p, kind, position = p) => {
      const { x, y, z } = position;
      const prev = this.last.get(p);
      if (prev && Math.hypot(x - prev.x, z - prev.z) < (kind === 3 ? .9 : .72)) return;
      const side = prev?.side === 1 ? -1 : 1;
      this.last.set(p, { x, z, side });
      if (!prev || buildingAt(x,z) || waterAt(x,z) != null || Math.abs(terrain(x,z)-y) > .14) return;
      const angle = Math.atan2(x-prev.x, z-prev.z);
      fresh.push([Math.round(t*10), Math.round(x*100), Math.round(y*100), Math.round(z*100), Math.round(angle*100), kind, side]);
    };
    if (!full) {
      for (const p of match.players.values()) {
        if (p.online && p.joined && !p.seat && p.state === 'alive') step(p, 0);
        else this.last.delete(p);
      }
      for (const e of match.enemies) if (!e.dead && !['lechuza','llorona'].includes(e.type)) step(e, e.type === 'chupacabra' ? 2 : 1);
      for (const j of match.jeeps) step(j, 3);
      this.history.push(...fresh);
    }
    let expired = Math.max(0,this.history.length-TRACK_LIMIT);
    while (this.history[expired]?.[0] <= (t-TRACK_LIFE)*10) expired++;
    if (expired) this.history.splice(0,expired);
    return full ? this.history.slice() : fresh;
  }
}
