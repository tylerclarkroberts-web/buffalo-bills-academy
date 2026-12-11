// The Chimera Pickaxe. A partner that drinks the purple acid on a Heeshee Mazode shift does not come home sick: it
// grows into its miner's pick and stays there. The bug is gone from the barn, the farm and every fight; the pick
// mines three times as fast, comes round three times as quick, lunges like it has somewhere to be, and screams
// when it bites acid. Shared by the server (rules) and the page (the same numbers and the same geometry).
import { bearing, lineOfSight, onTunnel, TOUCH_TILES } from './pvp-geometry.js';

export const CHIMERA_MINE_MULT = 3;  // acid per second while mining
export const CHIMERA_SWING_MULT = 3; // how fast the pick comes round (old-timers, the Heeshee, the swing animation)
/** The quickest the server lets a pick come round, for a miner with or without the chimera. */
export const swingGapMs = (baseMs, chimera) => (chimera ? Math.round(baseMs / CHIMERA_SWING_MULT) : baseMs);

// The lunge (an energy sword, more or less): a miner roughly ahead, within reach, nothing but tunnel between you.
export const LUNGE = {
  tiles: 3.25,                     // how far it goes for them (a tile is 2.2 m)
  halfAngle: Math.PI * 28 / 180,   // "roughly in front of you": a 56-degree cone round where you are looking
  cooldownMs: 6000,                // between lunges, hit or miss
  stopShort: 0.45,                 // where you land: this far short of them, well inside TOUCH_TILES
  ms: 220,                         // how long the dash takes on screen
};

/**
 * Could `attacker` lunge at `target` right now? Pure geometry on the day's grid, so the page and the server agree.
 * Returns `{ ok, to, distance }` with the landing spot, or `{ ok: false, reason }`.
 */
export function lungeAim(grid, attacker, target) {
  if (!attacker || !target) return { ok: false, reason: 'nobody' };
  const dx = target.x - attacker.x, dy = target.y - attacker.y, distance = Math.hypot(dx, dy);
  if (!(distance <= LUNGE.tiles)) return { ok: false, reason: 'far', distance };
  if (bearing(attacker, target) > LUNGE.halfAngle) return { ok: false, reason: 'aim', distance };
  if (!lineOfSight(grid, attacker, target)) return { ok: false, reason: 'wall', distance };
  const back = Math.min(LUNGE.stopShort, distance);
  const to = distance > 1e-6 ? { x: target.x - (dx / distance) * back, y: target.y - (dy / distance) * back } : { x: attacker.x, y: attacker.y };
  // the dash itself never cuts a corner: every step of it is open tunnel, and so is where you land
  for (let i = 1, n = Math.max(2, Math.ceil(distance * 10)); i <= n; i++) {
    const p = { x: attacker.x + ((to.x - attacker.x) * i) / n, y: attacker.y + ((to.y - attacker.y) * i) / n };
    if (!onTunnel(grid, p)) return { ok: false, reason: 'wall', distance };
  }
  return { ok: true, to, distance, touching: Math.hypot(target.x - to.x, target.y - to.y) <= TOUCH_TILES + 1e-9 };
}

// The colours the pick takes from the bug that went into it. A few species have their own; the rest come from the
// bug's variety hue, so two chimeras of the same species can still look like different nightmares.
const TINTS = {
  peruphasma: { shell: '#15100f', plate: '#2b1c1d', vein: '#d01f3c', eye: '#ffc93a' }, // black stick, red wings, gold eyes
  dryococelus: { shell: '#1d1712', plate: '#3a2b1f', vein: '#c2551f', eye: '#ffb347' },
  photuris: { shell: '#1b1a10', plate: '#3a3416', vein: '#c8ff3a', eye: '#f6ff8a' },
};
const hsl = (h, s, l) => {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))));
  return `#${[f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};
/** `{ shell, plate, vein, eye }` hex colours for a fused bug. */
export function chimeraTint(species, variety = null) {
  if (TINTS[species]) return { ...TINTS[species] };
  let h = 0; for (const ch of String(species || 'bug')) h = (h * 31 + ch.charCodeAt(0)) % 360;
  const hue = (h + (Number.isFinite(variety?.hue) ? variety.hue : 0) + 360) % 360;
  return { shell: hsl(hue, 30, 9), plate: hsl(hue, 34, 18), vein: hsl(hue + 340, 85, 48), eye: hsl(hue + 40, 100, 62) };
}

/** What the page and the shift carry about the pick: never the whole bug. */
export function chimeraPublic(row) {
  if (!row) return null;
  return { name: row.name, species: row.species, ...(row.speciesName ? { speciesName: row.speciesName } : {}), fusedAt: row.fusedAt, tint: row.tint || chimeraTint(row.species, row.variety), ...(row.shiny ? { shiny: true } : {}) };
}
