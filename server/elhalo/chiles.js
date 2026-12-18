// EL HALO chili-pepper power-ups. One pepper appears inside La Michoacana each wave,
// within the first two minutes, and the first player to eat it gets a 30-second power.
// Original designs and audio only; nothing borrowed from other games.
// Times are seconds.

export const CHILE_DURATION = 30;

// One pepper per round, at a time rolled when the wave starts (from the match's seeded random, on the
// server, so everyone sees the same pepper at the same moment): right as the wave opens (10%, within
// 4 s of the break ending), a random instant in the first minute (50%), or in minute 2 (40%).
// If the wave is cleared before its time comes, that wave simply has no pepper (the truck clears it).
export const CHILE_WINDOWS = [
  { p: 0.1, t0: 0.5, t1: 4 },
  { p: 0.5, t0: 0.5, t1: 60 },
  { p: 0.4, t0: 60, t1: 120 },
];

// Mid-floor of La Michoacana (the paletería), clear of the ice-cream cases
// and the elote cart. The server still snaps Y to the pad with groundAt.
export const CHILE_SPOT = { x: 15.2, z: 2.8 };

export const CHILE_POWERS = [
  { id: 'invis', name: 'INVISIBLE', en: 'INVISIBLE', color: [0.82, 0.95, 0.55] },
  { id: 'invuln', name: 'INTOCABLE', en: 'UNTOUCHABLE', color: [1, 0.82, 0.18] },
  { id: 'instakill', name: 'UN TIRO', en: 'ONE SHOT', color: [0.85, 0.07, 0.12] },
  { id: 'gigante', name: 'GIGANTISMO', en: 'GIGANTISM', color: [0.55, 0.16, 0.86] },
  { id: 'schnuttin', name: 'LAST MAN SCHNUTTIN HIS PANTS', en: 'LAST MAN SCHNUTTIN HIS PANTS', color: [1, 0.38, 0.78] },
  { id: 'mazo', name: 'EL MAZO DE LA FERIA', en: 'THE FAIRGROUND HAMMER', color: [1, 0.7, 0.08] },
  { id: 'caballos', name: 'CABALLOS DE AGUA', en: 'WATER HORSES', color: [0.18, 0.7, 0.95] },
];

export const CHILE_IDS = CHILE_POWERS.map((p) => p.id);
// The cave and High Pass have independent, match-wide clocks.
export const FIXED_CHILES = { cm: 'invis', os: 'invuln' };
export const SHOP_CHILES = CHILE_IDS.filter(id => !Object.values(FIXED_CHILES).includes(id));
export const CHILE_BY_ID = Object.fromEntries(CHILE_POWERS.map((p) => [p.id, p]));

export const CHILE = {
  duration: CHILE_DURATION,
  respawn: 180,
  reveal: 1.75,
  eatRange: 1.4,
  eatY: 1.8,
  // "300% faster" = four times the usual walk speed.
  schnuttinSpeed: 4,
  schnuttinGravity: 0.5,
  schnuttinJump: 1.35,
  // Visual scale is 3x; collision is a little shy of that. A giant still cannot
  // fit through a doorway (the lintel sits at 2.4 m), so grantPower first moves
  // them to open ground, then grows them.
  giganteScale: 3,
  giganteRadius: 1.8,
  giganteHeight: 4.8,
  giganteVitals: 5,
  mazoPeriod: 0.42,
  mazoReach: 4.4,
  mazoUp: 11,
  mazoOut: 16,
};

export function pickChileWindow(rnd) {
  const r = rnd();
  let acc = 0;
  for (const w of CHILE_WINDOWS) {
    acc += w.p;
    if (r < acc) return w;
  }
  return CHILE_WINDOWS[CHILE_WINDOWS.length - 1];
}

export function pickChileAt(rnd) {
  const w = pickChileWindow(rnd);
  return w.t0 + rnd() * (w.t1 - w.t0);
}

export function pickChilePower(rnd) {
  return SHOP_CHILES[Math.min(SHOP_CHILES.length - 1, Math.floor(rnd() * SHOP_CHILES.length))];
}

export function isChilePower(id) {
  return !!CHILE_BY_ID[id];
}

// The first wash clears the map. After the wall descent, four herds run
// downstream (+Z). The front and last row bound the hit area.
export function stampede(age) {
  if (age < 2 || age >= CHILE_DURATION) return null;
  const period = (CHILE_DURATION - 2) / 4;
  const pass = Math.floor((age - 2) / period);
  const progress = (age - 2) / period - pass;
  const front = -79 + 172 * progress;
  return { pass, front, back: front - 12 };
}
