// Thorax Throwdown: the platform-fighter engine. Pure and deterministic (fixed 60 Hz steps, seeded RNG, no DOM), so the
// browser runs matches with it and the tests can play whole matches headless. Damage is a percent; knockback grows with
// it; leave the blast zones and you lose a stock. Nothing here knows about money.
import { BY_ID, ROSTER } from '../engine/creatures.js';

export const FPS = 60;
export const MATCH_FRAMES = 5 * 60 * FPS; // five minutes on the clock
export const RESPAWN_WAIT = 60, RESPAWN_INVULN = 120, RESPAWN_HOLD = 150;
export const LEDGE_HANG_MAX = 180, LEDGE_INVULN = 30, LEDGE_REGRAB = 36;
export const SHIELD_MAX = 50, SHIELD_BREAK_STUN = 170;
export const KB_DECAY = 0.0105; // launch speed lost per frame
export const GRAVITY = 0.0115, MAX_FALL = 0.17, FAST_FALL = 0.25;
export const CREDIT_FRAMES = 8 * FPS; // a fall within 8 s of a hit is that hitter's KO

// ------------------------------------------------------------------ stages (world units; y up, the main floor at y = 0)
export const STAGES = {
  starhive: {
    id: 'starhive', name: 'Starhive', blurb: 'One steel hive-plate adrift in the nebula. Nowhere to hide.',
    blast: { left: -16.5, right: 16.5, top: 12.5, bottom: -9 },
    solids: [{ x1: -7.4, x2: 7.4, y: 0, depth: 1.5 }],
    platforms: [],
    spawns: [[-4, 0], [4, 0], [-1.4, 0], [1.4, 0]], respawn: [0, 5.6],
  },
  hayloft: {
    id: 'hayloft', name: 'The Hayloft', blurb: 'Three planks over the barnyard.',
    blast: { left: -15.5, right: 15.5, top: 12, bottom: -8.5 },
    solids: [{ x1: -6.4, x2: 6.4, y: 0, depth: 1.6 }],
    platforms: [{ x1: -4.7, x2: -1.7, y: 2.5 }, { x1: 1.7, x2: 4.7, y: 2.5 }, { x1: -1.5, x2: 1.5, y: 4.8 }],
    spawns: [[-3.6, 0], [3.6, 0], [-1.2, 0], [1.2, 0]], respawn: [0, 6.6],
  },
  shaft: {
    id: 'shaft', name: 'Shaft 13', blurb: 'One long girder over the acid. No excuses.',
    blast: { left: -16, right: 16, top: 12, bottom: -8.5 },
    solids: [{ x1: -7.2, x2: 7.2, y: 0, depth: 1.2 }],
    platforms: [],
    spawns: [[-4, 0], [4, 0], [-1.4, 0], [1.4, 0]], respawn: [0, 5.4],
  },
  mound: {
    id: 'mound', name: 'The Mound', blurb: 'A small hill and a leaf that will not sit still.',
    blast: { left: -14, right: 14, top: 11.5, bottom: -8 },
    solids: [{ x1: -5, x2: 5, y: 0, depth: 1.8 }],
    platforms: [{ x1: -1.4, x2: 1.4, y: 2.9, swing: 2.6, period: 480 }],
    spawns: [[-3, 0], [3, 0], [-1, 0], [1, 0]], respawn: [0, 6],
  },
};

/** A swinging platform's position at frame `f` (others never move). */
export function platformAt(p, f) {
  if (!p.swing) return p;
  const dx = Math.sin((f / p.period) * Math.PI * 2) * p.swing;
  return { ...p, x1: p.x1 + dx, x2: p.x2 + dx, dx: dx - Math.sin(((f - 1) / p.period) * Math.PI * 2) * p.swing };
}

// ------------------------------------------------------------------ fighters from the Barn's species
const WINGED = new Set(['moth', 'lacewing', 'cicada', 'dragonfly', 'lanternfly', 'queen-ant']);
const HOPPER = new Set(['cricket', 'leafhopper', 'treehopper', 'frogleg', 'flea']);
const HEAVY = new Set(['stag', 'chafer', 'dung', 'longhorn', 'weevil', 'tiger', 'roach', 'tree-lobster', 'millipede', 'trilobite', 'eurypterid', 'scorpion', 'lobopod', 'tailed-spider']);
const SLICK = new Set(['skater', 'waterbug', 'radiodont']);
export const PLAYABLE = ROSTER.filter((b) => b.id !== 'steeze');
const PROJ = { ant: 'acid', 'queen-ant': 'acid', ground: 'boil', darkling: 'fog', jewel: 'spark', larva: 'glow', lobopod: 'spit', moth: 'dust', cicada: 'shriek', waterbug: 'bubble', skater: 'bubble', radiodont: 'bubble', scorpion: 'boil', eurypterid: 'bubble', flea: 'spit', 'tailed-spider': 'spit' };
export const ARCHETYPE_LABEL = { winged: 'Flier', hopper: 'Hopper', heavy: 'Heavyweight', slick: 'Skater', normal: 'All-rounder' };

/**
 * Everything the engine needs to know about one fighter. Species stats (hp/atk/def/spd, 1-7) pick weight, power and
 * speed; the body type adds a twist (fliers get extra jumps, heavies shrug off hits). A barn bug's level adds a little
 * power, capped at +8 %.
 */
export function fighterSpec(sp, { level = 1, name = null } = {}) {
  const b = BY_ID[sp] && sp !== 'steeze' ? BY_ID[sp] : PLAYABLE[0];
  const st = b.stats || { hp: 3, atk: 3, def: 3, spd: 3 };
  const kind = b.look?.kind || 'ant';
  const arch = WINGED.has(kind) ? 'winged' : HOPPER.has(kind) ? 'hopper' : HEAVY.has(kind) ? 'heavy' : SLICK.has(kind) ? 'slick' : 'normal';
  const lv = Math.max(1, Math.min(30, Number(level) || 1));
  const weight = 86 + st.def * 4 + st.hp * 3 + (arch === 'heavy' ? 14 : arch === 'winged' ? -10 : 0);
  return {
    sp: b.id, name: name || b.name, species: b.name, kind, arch,
    weight,
    dmgMul: (0.86 + st.atk * 0.045) * (1 + Math.min(0.08, (lv - 1) * 0.004)) * (arch === 'heavy' ? 1.05 : 1),
    run: (0.084 + st.spd * 0.009) * (arch === 'heavy' ? 0.92 : arch === 'slick' ? 1.12 : 1),
    air: 0.072 + st.spd * 0.004 + (arch === 'winged' ? 0.012 : 0),
    airAcc: 0.0065 + st.spd * 0.0004,
    friction: arch === 'slick' ? 0.006 : 0.014,
    jumpV: 0.262 * (arch === 'hopper' ? 1.14 : 1), shortV: 0.172 * (arch === 'hopper' ? 1.1 : 1), djV: 0.24 * (arch === 'hopper' ? 1.08 : 1),
    jumps: arch === 'winged' ? 3 : 1,
    fall: arch === 'heavy' ? 1.08 : arch === 'winged' ? 0.88 : 1,
    w: 1.0, h: 0.8,
    proj: PROJ[kind] || 'spit',
    moves: (b.abilities || []).slice(0, 3),
    level: lv, stats: st,
  };
}

// ------------------------------------------------------------------ moves (frames at 60 Hz; hitbox offsets in fighter units, x toward facing)
// dmg is percent; bkb is launch speed at 0 %; kbg how fast it grows; ang in degrees (0 forward, 90 up, negative down).
export const MOVES = {
  jab:    { st: 2, act: 3, end: 8,  hb: [{ x: 0.72, y: 0.4, r: 0.42 }], dmg: 3,  bkb: 0.07, kbg: 0.06, ang: 35 },
  ftilt:  { st: 5, act: 4, end: 14, hb: [{ x: 0.92, y: 0.4, r: 0.5 }],  dmg: 9,  bkb: 0.13, kbg: 0.24, ang: 32 },
  utilt:  { st: 4, act: 5, end: 13, hb: [{ x: 0.2, y: 1.0, r: 0.6 }],   dmg: 8,  bkb: 0.15, kbg: 0.24, ang: 88 },
  dtilt:  { st: 4, act: 3, end: 10, hb: [{ x: 0.85, y: 0.15, r: 0.45 }], dmg: 7, bkb: 0.12, kbg: 0.17, ang: 20 },
  dash:   { st: 5, act: 8, end: 18, hb: [{ x: 0.62, y: 0.4, r: 0.55 }], dmg: 10, bkb: 0.18, kbg: 0.21, ang: 45, keepVx: 0.9 },
  fsmash: { st: 12, act: 4, end: 26, hb: [{ x: 1.02, y: 0.45, r: 0.6 }], dmg: 16, bkb: 0.22, kbg: 0.36, ang: 38, smash: true },
  usmash: { st: 9, act: 6, end: 26, hb: [{ x: 0.1, y: 1.1, r: 0.72 }], dmg: 15, bkb: 0.22, kbg: 0.34, ang: 86, smash: true },
  dsmash: { st: 8, act: 5, end: 26, hb: [{ x: 0.85, y: 0.2, r: 0.55 }, { x: -0.85, y: 0.2, r: 0.55 }], dmg: 13, bkb: 0.2, kbg: 0.31, ang: 20, smash: true, both: true },
  nair:   { st: 3, act: 14, end: 10, land: 8,  hb: [{ x: 0, y: 0.4, r: 0.78 }], dmg: 9, bkb: 0.14, kbg: 0.19, ang: 40, air: true, both: true },
  fair:   { st: 8, act: 4, end: 18, land: 14, hb: [{ x: 0.86, y: 0.42, r: 0.56 }], dmg: 12, bkb: 0.17, kbg: 0.3, ang: 40, air: true },
  bair:   { st: 6, act: 4, end: 16, land: 12, hb: [{ x: -0.86, y: 0.42, r: 0.56 }], dmg: 13, bkb: 0.2, kbg: 0.3, ang: 140, air: true },
  uair:   { st: 5, act: 5, end: 14, land: 10, hb: [{ x: 0, y: 1.02, r: 0.62 }], dmg: 10, bkb: 0.16, kbg: 0.26, ang: 85, air: true },
  dair:   { st: 10, act: 4, end: 22, land: 20, hb: [{ x: 0, y: -0.15, r: 0.56 }], dmg: 14, bkb: 0.12, kbg: 0.27, ang: -78, air: true, spike: true },
  getup:  { st: 6, act: 4, end: 14, hb: [{ x: 0.7, y: 0.3, r: 0.6 }], dmg: 7, bkb: 0.17, kbg: 0.08, ang: 30 },
  nspec:  { st: 10, act: 1, end: 20, dmg: 6, bkb: 0.08, kbg: 0.09, ang: 25, proj: true },
  sspec:  { st: 6, act: 14, end: 16, land: 14, hb: [{ x: 0.7, y: 0.4, r: 0.56 }], dmg: 11, bkb: 0.19, kbg: 0.22, ang: 35, lunge: 0.3 },
  uspec:  { st: 4, act: 18, end: 0, hb: [{ x: 0, y: 0.6, r: 0.62 }], dmg: 8, bkb: 0.16, kbg: 0.15, ang: 80, rise: 0.33 },
  dspec:  { st: 7, act: 60, end: 18, land: 18, hb: [{ x: 0, y: 0.0, r: 0.58 }], dmg: 12, bkb: 0.13, kbg: 0.25, ang: -75, air: true, spike: true, stomp: true },
  quake:  { st: 8, act: 4, end: 18, hb: [{ x: 0.95, y: 0.15, r: 0.6 }, { x: -0.95, y: 0.15, r: 0.6 }], dmg: 9, bkb: 0.2, kbg: 0.19, ang: 70, both: true },
};
export const MOVE_NAMES = { jab: 'Jab', ftilt: 'Tilt', utilt: 'Up tilt', dtilt: 'Low sweep', dash: 'Dash attack', fsmash: 'Smash', usmash: 'Up smash', dsmash: 'Down smash',
  nair: 'Spin', fair: 'Forward air', bair: 'Back kick', uair: 'Up air', dair: 'Spike', getup: 'Ledge attack', nspec: 'Spit', sspec: 'Lunge', uspec: 'Wing up', dspec: 'Stomp', quake: 'Stomp' };

/**
 * Launch speed from one hit (world units per frame). Grows with the target's percent AFTER the hit and with the hit's
 * damage; heavier bugs fly less. Speed bleeds off at KB_DECAY a frame, so distance is about speed^2 / (2 * KB_DECAY).
 */
export function knockback({ pctAfter, dmg, bkb, kbg, weight }) {
  const raw = bkb + kbg * (Math.max(0, pctAfter) / 100) * (0.5 + dmg * 0.05);
  return raw * (200 / (weight + 100));
}
export const hitstunOf = (kb) => Math.round(kb * 62);
export const hitlagOf = (dmg) => Math.min(16, 3 + Math.floor(dmg * 0.35));
/** How far a launch carries before it has bled off (ignores gravity). */
export const launchDistance = (kb) => (kb * kb) / (2 * KB_DECAY);

// ------------------------------------------------------------------ world
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const NO_INPUT = Object.freeze({ x: 0, y: 0, attack: false, special: false, jump: false, shield: false, smashX: 0, smashY: 0 });

export function createWorld({ stage = 'hayloft', fighters, stocks = 3, timeFrames = MATCH_FRAMES, seed = 1 }) {
  const S = STAGES[stage] || STAGES.hayloft;
  const w = { stage: S, frame: 0, timeLeft: timeFrames, stocks, over: false, winner: null, suddenDeath: false, projectiles: [], events: [], seed, rand: rng(seed), nextId: 1, ledges: {} };
  w.fighters = fighters.map((f, i) => {
    const spec = f.spec || fighterSpec(f.sp, f);
    const [sx, sy] = S.spawns[i % S.spawns.length];
    return { i, team: f.team ?? i, name: f.name || spec.name, cpu: !!f.cpu, spec, x: sx, y: sy, vx: 0, vy: 0, kvx: 0, kvy: 0, face: sx <= 0 ? 1 : -1,
      pct: 0, stocks, state: 'idle', t: 0, move: null, grounded: true, jumpsLeft: spec.jumps, usedUp: false, usedSide: false, usedDodge: false, fastFall: false,
      hitlag: 0, hitstun: 0, invuln: 90, hopCut: 0, shield: SHIELD_MAX, ledge: null, ledgeCool: 0, dropThrough: 0, plat: null, respawnT: 0,
      lastHitBy: -1, lastHitAt: -9999, prevIn: NO_INPUT, flickX: 99, flickY: 99, flickSX: 0, flickSY: 0, jumpHeld: 0, out: false,
      stats: { kos: 0, falls: 0, sds: 0, dealt: 0, taken: 0, biggest: 0, maxPct: 0, hits: 0 } };
  });
  return w;
}

const emit = (w, e) => { w.events.push({ f: w.frame, ...e }); };
const actionable = (f) => (f.state === 'idle' || f.state === 'run' || f.state === 'air');
const alive = (w) => w.fighters.filter((f) => !f.out);

function solidsOf(w) { return w.stage.solids; }
function platsOf(w) { return w.stage.platforms.map((p) => platformAt(p, w.frame)); }

function startMove(w, f, id, extra = {}) {
  f.state = 'attack'; f.t = 0; f.move = { id, t: 0, hit: new Set(), charge: 0, ...extra };
  const m = MOVES[id];
  if (m.lunge) { if (!f.grounded) f.usedSide = true; }
  if (id === 'uspec') { f.usedUp = true; f.grounded = false; f.plat = null; }
  emit(w, { k: 'move', i: f.i, m: id });
}

function groundAttack(f, inp) {
  const sx = inp.smashX || (f.flickX <= 6 ? f.flickSX : 0), sy = inp.smashY || (f.flickY <= 6 ? f.flickSY : 0);
  if (sy > 0) return 'usmash';
  if (sy < 0) return 'dsmash';
  if (sx) { f.face = sx > 0 ? 1 : -1; return 'fsmash'; }
  if (f.state === 'run' && Math.abs(f.vx) > f.spec.run * 0.75 && Math.abs(inp.x) > 0.6) return 'dash';
  if (inp.y > 0.5) return 'utilt';
  if (inp.y < -0.5) return 'dtilt';
  if (Math.abs(inp.x) > 0.35) { f.face = inp.x > 0 ? 1 : -1; return 'ftilt'; }
  return 'jab';
}
function airAttack(f, inp) {
  const x = inp.smashX || inp.x, y = inp.smashY || inp.y;
  if (y > 0.5 && Math.abs(y) >= Math.abs(x)) return 'uair';
  if (y < -0.5 && Math.abs(y) >= Math.abs(x)) return 'dair';
  if (x * f.face > 0.35) return 'fair';
  if (x * f.face < -0.35) return 'bair';
  return 'nair';
}
function special(f, inp) {
  if (inp.y > 0.5 && Math.abs(inp.y) >= Math.abs(inp.x)) return f.usedUp ? null : 'uspec';
  if (inp.y < -0.5 && Math.abs(inp.y) >= Math.abs(inp.x)) return f.grounded ? 'quake' : 'dspec';
  if (Math.abs(inp.x) > 0.5) { if (!f.grounded && f.usedSide) return null; f.face = inp.x > 0 ? 1 : -1; return 'sspec'; }
  return 'nspec';
}

function land(w, f, y, plat = null) {
  f.y = y; f.vy = 0; f.grounded = true; f.plat = plat; f.jumpsLeft = f.spec.jumps; f.usedUp = false; f.usedSide = false; f.usedDodge = false; f.fastFall = false;
  if (f.kvy < 0) f.kvy = 0;
  if (f.state === 'attack' && f.move) {
    const m = MOVES[f.move.id];
    if (f.move.id === 'dspec') { emit(w, { k: 'quake', i: f.i }); f.state = 'attack'; f.move = { id: 'quake', t: MOVES.quake.st, hit: new Set(), charge: 0 }; f.t = 0; return; }
    if (m.air || f.move.id === 'sspec') { f.state = 'land'; f.t = 0; f.lag = m.land || 6; f.move = null; emit(w, { k: 'land', i: f.i, hard: true }); return; }
  } else if (f.state === 'helpless' || f.state === 'airdodge') { f.state = 'land'; f.t = 0; f.lag = 12; emit(w, { k: 'land', i: f.i, hard: true }); return; }
  else if (f.state === 'hitstun') { /* slides on */ }
  else if (f.state === 'air') { f.state = 'land'; f.t = 0; f.lag = 3; }
  emit(w, { k: 'land', i: f.i });
}

function goAirborne(f) { f.grounded = false; f.plat = null; if (f.state === 'idle' || f.state === 'run' || f.state === 'shield' || f.state === 'land') { f.state = 'air'; f.t = 0; } }

function grabLedge(w, f) {
  if (f.ledgeCool > 0 || f.grounded || f.vy > 0.02 || (f.state === 'hitstun' && f.hitstun > 0)) return false;
  if (!(f.state === 'air' || f.state === 'helpless' || (f.state === 'attack' && f.move?.id === 'uspec' && f.move.t > 8) || f.state === 'hitstun')) return false;
  for (let s = 0; s < solidsOf(w).length; s++) {
    const so = solidsOf(w)[s];
    for (const side of [-1, 1]) {
      const lx = side < 0 ? so.x1 : so.x2, key = `${s}:${side}`;
      if (w.ledges[key] != null && w.ledges[key] !== f.i) continue;
      const dx = (f.x - lx) * side; // >0 means outside the stage on that side
      if (dx < -0.3 || dx > 1.15) continue;
      const top = f.y + f.spec.h;
      if (top < so.y - 0.35 || top > so.y + 0.95) continue;
      w.ledges[key] = f.i;
      f.state = 'ledge'; f.t = 0; f.ledge = { key, x: lx, y: so.y, side }; f.face = -side;
      f.x = lx + side * (f.spec.w / 2 + 0.04); f.y = so.y - f.spec.h * 0.85; f.vx = f.vy = f.kvx = f.kvy = 0;
      f.jumpsLeft = f.spec.jumps; f.usedUp = false; f.usedSide = false; f.usedDodge = false; f.fastFall = false; f.move = null;
      f.invuln = Math.max(f.invuln, LEDGE_INVULN);
      emit(w, { k: 'ledge', i: f.i });
      return true;
    }
  }
  return false;
}
function releaseLedge(w, f) { if (f.ledge) delete w.ledges[f.ledge.key]; f.ledgeCool = LEDGE_REGRAB; }

function koFighter(w, f) {
  const credit = f.lastHitBy >= 0 && w.frame - f.lastHitAt <= CREDIT_FRAMES ? f.lastHitBy : -1;
  f.stocks -= 1; f.stats.falls += 1;
  if (credit >= 0) w.fighters[credit].stats.kos += 1; else f.stats.sds += 1;
  if (f.ledge) releaseLedge(w, f);
  emit(w, { k: 'ko', i: f.i, by: credit, x: f.x, y: f.y, stocks: f.stocks });
  f.vx = f.vy = f.kvx = f.kvy = 0; f.move = null; f.hitstun = 0; f.lastHitBy = -1;
  if (f.stocks <= 0) { f.out = true; f.state = 'out'; return; }
  f.state = 'dead'; f.t = 0; f.respawnT = RESPAWN_WAIT;
}

function respawn(w, f) {
  const [rx, ry] = w.stage.respawn;
  const others = alive(w).filter((o) => o !== f && o.state === 'respawn').length;
  f.x = rx + (others ? (f.i % 2 ? 1.4 : -1.4) : 0); f.y = ry; f.pct = w.suddenDeath ? 300 : 0; f.shield = SHIELD_MAX;
  f.state = 'respawn'; f.t = 0; f.invuln = RESPAWN_INVULN; f.grounded = false; f.jumpsLeft = f.spec.jumps; f.usedUp = f.usedSide = f.usedDodge = false;
  emit(w, { k: 'respawn', i: f.i });
}

function tickInputMemory(f, inp) {
  const p = f.prevIn;
  f.flickX++; f.flickY++;
  if (Math.abs(inp.x) >= 0.75 && (Math.abs(p.x) < 0.35 || Math.sign(p.x) !== Math.sign(inp.x))) { f.flickX = 0; f.flickSX = Math.sign(inp.x); }
  if (Math.abs(inp.y) >= 0.75 && (Math.abs(p.y) < 0.35 || Math.sign(p.y) !== Math.sign(inp.y))) { f.flickY = 0; f.flickSY = Math.sign(inp.y); }
  // a flick only counts as a smash direction for the axis that dominates
  if (Math.abs(inp.x) < Math.abs(inp.y)) f.flickX = 99;
  if (Math.abs(inp.y) < Math.abs(inp.x)) f.flickY = 99;
}

/** One fighter's inputs and state machine for one frame (before physics). */
function think(w, f, inp) {
  const p = f.prevIn, press = (k) => inp[k] && !p[k];
  const attackP = press('attack') || ((inp.smashX || inp.smashY) && !(p.smashX || p.smashY));
  f.t++;
  if (f.invuln > 0) f.invuln--;
  if (f.ledgeCool > 0) f.ledgeCool--;
  if (f.dropThrough > 0) f.dropThrough--;
  if (f.state !== 'shield' && f.state !== 'shieldbreak') f.shield = Math.min(SHIELD_MAX, f.shield + 0.08);

  switch (f.state) {
    case 'dead':
      if (--f.respawnT <= 0) respawn(w, f);
      return;
    case 'respawn':
      f.vx = f.vy = 0;
      if (f.t > RESPAWN_HOLD || Math.abs(inp.x) > 0.3 || inp.y < -0.3 || press('jump') || attackP || press('special') || press('shield')) { f.state = 'air'; f.t = 0; }
      return;
    case 'hitstun':
      if (f.hitstun > 0) { f.hitstun--; return; }
      f.state = f.grounded ? 'idle' : 'air'; f.t = 0;
      break;
    case 'shieldbreak':
      if (f.t >= SHIELD_BREAK_STUN) { f.state = f.grounded ? 'idle' : 'air'; f.shield = SHIELD_MAX * 0.4; f.t = 0; }
      return;
    case 'shieldstun':
      if (f.t >= f.lag) { f.state = 'shield'; f.t = 0; }
      return;
    case 'land':
      if (f.t >= f.lag) { f.state = 'idle'; f.t = 0; }
      return;
    case 'jumpsquat':
      if (!inp.jump) f.jumpHeld = Math.min(f.jumpHeld, f.t);
      if (f.t >= 4) {
        const full = f.jumpHeld >= 4;
        f.vy = full ? f.spec.jumpV : f.spec.shortV; f.vx = f.vx * 0.85 + inp.x * f.spec.air * 0.35;
        f.grounded = false; f.plat = null; f.state = 'air'; f.t = 0; f.hopCut = full ? 6 : 0; emit(w, { k: 'jump', i: f.i, short: !full });
      }
      return;
    case 'roll': case 'spotdodge': {
      const dur = f.state === 'roll' ? 22 : 18;
      if (f.state === 'roll') f.vx = f.t < 16 ? f.rollDir * 0.16 : 0;
      if (f.t >= dur) { f.state = 'idle'; f.t = 0; f.vx = 0; }
      return;
    }
    case 'airdodge':
      if (f.t >= 26) { f.state = 'air'; f.t = 0; }
      return;
    case 'ledge': {
      const L = f.ledge, toward = -L.side;
      const climb = (to) => { releaseLedge(w, f); f.ledgeCool = LEDGE_REGRAB; f.x = L.x + toward * (f.spec.w / 2 + 0.25); f.y = L.y; f.grounded = true; f.plat = null; f.invuln = Math.max(f.invuln, 14); f.state = to; f.t = 0; emit(w, { k: 'climb', i: f.i }); };
      if (f.t < 8) return; // settle on the edge
      if (attackP) { climb('attack'); f.move = { id: 'getup', t: 0, hit: new Set(), charge: 0 }; f.face = toward; return; }
      if (press('jump') || inp.y > 0.6) {
        if (press('jump')) { releaseLedge(w, f); f.x = L.x + L.side * 0.05; f.y = L.y - 0.1; f.vy = f.spec.jumpV * 1.05; f.vx = toward * 0.05; f.state = 'air'; f.t = 0; f.grounded = false; f.jumpsLeft = Math.max(0, f.spec.jumps - 0); emit(w, { k: 'jump', i: f.i }); return; }
        climb('land'); f.lag = 8; return;
      }
      if (press('shield')) { climb('roll'); f.rollDir = toward; f.invuln = Math.max(f.invuln, 16); return; }
      if (inp.y < -0.6 || inp.x * L.side > 0.6 || f.t > LEDGE_HANG_MAX) { releaseLedge(w, f); f.state = 'air'; f.t = 0; f.vy = -0.02; f.x += L.side * 0.12; return; }
      return;
    }
    default: break;
  }

  if (f.state === 'attack' && f.move) {
    const m = MOVES[f.move.id];
    const mv = f.move;
    // smash attacks charge while the button stays down, up to 0.75 s
    if (m.smash && mv.t === m.st - 1 && mv.charge < 45 && (inp.attack || inp.smashX || inp.smashY)) { mv.charge++; if (mv.charge === 1) emit(w, { k: 'charge', i: f.i }); return; }
    mv.t++;
    if (m.proj && mv.t === m.st) spawnProjectile(w, f);
    if (m.lunge && mv.t >= m.st && mv.t < m.st + m.act) { f.vx = f.face * m.lunge; f.vy = Math.max(f.vy, -0.01); }
    if (f.move.id === 'uspec' && mv.t === m.st) { f.vy = m.rise; f.vx = inp.x * 0.07; emit(w, { k: 'rise', i: f.i }); }
    if (f.move.id === 'uspec' && mv.t > m.st) f.vx += inp.x * 0.004;
    if (f.move.id === 'dspec' && mv.t === m.st) { f.vy = -0.42; f.vx *= 0.3; }
    if (!f.grounded && m.air && f.move.id !== 'dspec') { f.vx += inp.x * f.spec.airAcc * 0.8; f.vx = Math.max(-f.spec.air, Math.min(f.spec.air, f.vx)); }
    if (mv.t >= m.st + m.act + m.end) {
      f.move = null; f.t = 0;
      if (mv.id === 'uspec') { f.state = 'helpless'; return; }
      f.state = f.grounded ? 'idle' : 'air';
    }
    return;
  }

  if (f.state === 'helpless') {
    f.vx += inp.x * f.spec.airAcc * 0.5; f.vx = Math.max(-f.spec.air * 0.6, Math.min(f.spec.air * 0.6, f.vx));
    return;
  }

  if (f.state === 'shield') {
    f.shield -= 0.15;
    if (f.shield <= 0) { f.state = 'shieldbreak'; f.t = 0; f.vy = 0.28; f.grounded = false; emit(w, { k: 'shieldbreak', i: f.i }); return; }
    if (press('jump')) { f.state = 'jumpsquat'; f.t = 0; f.jumpHeld = 99; return; }
    if (!inp.shield) { f.state = 'land'; f.lag = 7; f.t = 0; return; }
    if (f.flickX <= 3 && Math.abs(inp.x) > 0.6) { f.state = 'roll'; f.t = 0; f.rollDir = Math.sign(inp.x); f.invuln = Math.max(f.invuln, 14); emit(w, { k: 'dodge', i: f.i }); return; }
    if (f.flickY <= 3 && inp.y < -0.6) { f.state = 'spotdodge'; f.t = 0; f.invuln = Math.max(f.invuln, 13); emit(w, { k: 'dodge', i: f.i }); return; }
    return;
  }

  // actionable: idle / run / air
  if (f.grounded) {
    if (press('shield')) {
      if (Math.abs(inp.x) > 0.6) { f.state = 'roll'; f.t = 0; f.rollDir = Math.sign(inp.x); f.invuln = Math.max(f.invuln, 14); emit(w, { k: 'dodge', i: f.i }); return; }
      if (inp.y < -0.6) { f.state = 'spotdodge'; f.t = 0; f.invuln = Math.max(f.invuln, 13); emit(w, { k: 'dodge', i: f.i }); return; }
      f.state = 'shield'; f.t = 0; f.vx = 0; emit(w, { k: 'shield', i: f.i }); return;
    }
    if (inp.shield && !press('shield') && f.prevIn.shield && f.state !== 'attack') { f.state = 'shield'; f.t = 0; f.vx = 0; return; }
    if (press('jump')) { f.state = 'jumpsquat'; f.t = 0; f.jumpHeld = 99; return; }
    if (attackP) { startMove(w, f, groundAttack(f, inp)); return; }
    if (press('special')) { const s = special(f, inp); if (s) { startMove(w, f, s); return; } }
    if (f.plat && f.flickY <= 2 && inp.y < -0.7) { f.dropThrough = 12; goAirborne(f); f.y -= 0.02; return; }
    // run
    if (Math.abs(inp.x) > 0.2) {
      f.face = inp.x > 0 ? 1 : -1;
      const target = inp.x * f.spec.run;
      f.vx += Math.sign(target - f.vx) * Math.min(Math.abs(target - f.vx), 0.02);
      f.state = 'run';
    } else {
      f.vx -= Math.sign(f.vx) * Math.min(Math.abs(f.vx), f.spec.friction * 1.5);
      if (f.state === 'run') { f.state = 'idle'; f.t = 0; }
    }
  } else {
    // a full hop let go of early comes down sooner (touch taps last longer than the 4-frame squat)
    if (f.hopCut > 0) { f.hopCut--; if (!inp.jump && f.vy > 0) { f.vy *= 0.6; f.hopCut = 0; } }
    if (press('shield') && !f.usedDodge) {
      f.state = 'airdodge'; f.t = 0; f.usedDodge = true; f.invuln = Math.max(f.invuln, 20);
      const m = Math.hypot(inp.x, inp.y);
      if (m > 0.5) { f.vx = (inp.x / m) * 0.2; f.vy = (inp.y / m) * 0.2; } else { f.vx *= 0.3; f.vy = 0; }
      emit(w, { k: 'dodge', i: f.i, air: true }); return;
    }
    if (press('jump') && f.jumpsLeft > 0) {
      f.jumpsLeft--; f.vy = f.spec.djV * (f.spec.jumps > 1 ? 0.92 : 1); f.vx = inp.x * f.spec.air; f.fastFall = false;
      if (Math.abs(inp.x) > 0.5) f.face = Math.sign(inp.x);
      emit(w, { k: 'jump', i: f.i, double: true }); return;
    }
    if (attackP) { startMove(w, f, airAttack(f, inp)); return; }
    if (press('special')) { const s = special(f, inp); if (s) { startMove(w, f, s); return; } }
    if (f.flickY <= 1 && inp.y < -0.7 && f.vy <= 0.04 && !f.fastFall) { f.fastFall = true; f.vy = -FAST_FALL * f.spec.fall; emit(w, { k: 'fastfall', i: f.i }); }
    if (Math.abs(inp.x) > 0.15) { f.vx += inp.x * f.spec.airAcc; f.vx = Math.max(-f.spec.air, Math.min(f.spec.air, f.vx)); }
    else f.vx -= Math.sign(f.vx) * Math.min(Math.abs(f.vx), 0.0018);
  }
}

function spawnProjectile(w, f) {
  if (w.projectiles.filter((p) => p.owner === f.i).length >= 2) return;
  w.projectiles.push({ id: w.nextId++, owner: f.i, team: f.team, kind: f.spec.proj, x: f.x + f.face * 0.75, y: f.y + 0.45, vx: f.face * 0.2, vy: f.grounded ? 0 : -0.01, life: 55, dmg: MOVES.nspec.dmg * f.spec.dmgMul });
  emit(w, { k: 'proj', i: f.i });
}

/** Physics: gravity, launch speed, stage collision, ledges. */
function move(w, f) {
  if (f.state === 'dead' || f.state === 'out' || f.state === 'ledge' || f.state === 'respawn') return;
  const S = w.stage, prevY = f.y;
  if (f.grounded && f.plat?.swing) { const pp = platformAt(f.plat, w.frame); f.x += pp.dx || 0; }
  if (!f.grounded) {
    const g = f.state === 'airdodge' && f.t < 14 ? 0 : (f.state === 'attack' && f.move?.id === 'sspec' && f.move.t < MOVES.sspec.st + MOVES.sspec.act) ? GRAVITY * 0.2 : GRAVITY * f.spec.fall;
    f.vy -= g;
    const maxF = f.fastFall ? FAST_FALL * f.spec.fall : (f.state === 'attack' && f.move?.id === 'dspec' ? 0.45 : MAX_FALL * f.spec.fall);
    if (f.vy < -maxF) f.vy = -maxF;
  } else if (f.state === 'attack' && !MOVES[f.move?.id]?.lunge) {
    const keep = MOVES[f.move?.id]?.keepVx;
    f.vx *= keep || 0.8;
  } else if (f.state === 'hitstun' || f.state === 'land' || f.state === 'shield' || f.state === 'shieldstun') {
    f.vx -= Math.sign(f.vx) * Math.min(Math.abs(f.vx), f.spec.friction);
  }
  // launch speed bleeds off
  const km = Math.hypot(f.kvx, f.kvy);
  if (km > 0) { const nm = Math.max(0, km - KB_DECAY); f.kvx *= nm / km; f.kvy *= nm / km; }
  f.x += f.vx + f.kvx; f.y += f.vy + f.kvy;

  // stage
  const hw = f.spec.w / 2;
  let onGround = false;
  for (const so of S.solids) {
    const inX = f.x + hw * 0.4 > so.x1 && f.x - hw * 0.4 < so.x2;
    if (inX && prevY >= so.y - 0.001 && f.y <= so.y && (f.vy + f.kvy) <= 0.0001) {
      if (f.state === 'hitstun' && f.kvy < -0.22) { f.kvy = -f.kvy * 0.55; f.y = so.y; emit(w, { k: 'bounce', i: f.i }); continue; }
      if (!f.grounded) land(w, f, so.y); else { f.y = so.y; }
      onGround = true; continue;
    }
    if (f.grounded && !f.plat && inX && Math.abs(f.y - so.y) < 0.001) onGround = true;
    // the stage's body: push out sideways, or bonk the underside
    const bottom = so.y - so.depth;
    if (f.y < so.y - 0.02 && f.y + f.spec.h > bottom && f.x + hw > so.x1 && f.x - hw < so.x2) {
      if (prevY + f.spec.h <= bottom + 0.02) { f.y = bottom - f.spec.h; if (f.vy > 0) f.vy = 0; if (f.kvy > 0) f.kvy = -f.kvy * 0.3; }
      else { const left = f.x - so.x1, right = so.x2 - f.x; if (left < right) { f.x = so.x1 - hw; } else { f.x = so.x2 + hw; } if (f.state === 'hitstun') f.kvx = -f.kvx * 0.5; else f.vx = 0; }
    }
  }
  if (!onGround) {
    for (const pl of platsOf(w)) {
      const inX = f.x > pl.x1 - 0.1 && f.x < pl.x2 + 0.1;
      if (!inX) continue;
      if (f.grounded && f.plat && f.plat.x1 !== undefined && Math.abs(f.y - pl.y) < 0.001) { f.plat = pl; onGround = true; break; }
      if (f.dropThrough > 0) continue;
      if (prevY >= pl.y - 0.001 && f.y <= pl.y && (f.vy + f.kvy) <= 0.0001) {
        if (f.state === 'hitstun' && f.kvy < -0.22) { f.kvy = -f.kvy * 0.55; f.y = pl.y; continue; }
        if (!f.grounded) land(w, f, pl.y, pl); else f.y = pl.y;
        f.plat = pl; onGround = true; break;
      }
    }
  }
  if (f.grounded && !onGround) goAirborne(f);
  if (!f.grounded) grabLedge(w, f);
}

function hurtHit(f, cx, cy, r) {
  const hx = Math.max(f.x - f.spec.w / 2, Math.min(cx, f.x + f.spec.w / 2));
  const hy = Math.max(f.y, Math.min(cy, f.y + f.spec.h));
  return (cx - hx) ** 2 + (cy - hy) ** 2 <= r * r;
}

/** Land a hit: damage, launch, hitlag, credit. `dirX` is which way "forward" points for this hit. */
function applyHit(w, a, d, m, dirX, { proj = false, charge = 0, dmgBase = null } = {}) {
  const chargeMul = 1 + 0.4 * (charge / 45);
  const dmg = (dmgBase ?? m.dmg * a.spec.dmgMul) * chargeMul;
  if (d.state === 'shield' || d.state === 'shieldstun') {
    d.shield -= dmg * 1.05 + 1;
    d.state = 'shieldstun'; d.t = 0; d.lag = Math.round(4 + dmg * 0.55);
    d.vx = dirX * Math.min(0.12, 0.02 + dmg * 0.006);
    const lag = Math.max(2, Math.floor(hitlagOf(dmg) * 0.6)); d.hitlag = lag; if (!proj) a.hitlag = lag;
    emit(w, { k: 'shieldhit', i: d.i, by: a.i, dmg, x: d.x, y: d.y + 0.4 });
    if (d.shield <= 0) { d.state = 'shieldbreak'; d.t = 0; d.vy = 0.28; d.grounded = false; d.plat = null; emit(w, { k: 'shieldbreak', i: d.i }); }
    return;
  }
  d.pct = Math.min(999, d.pct + dmg);
  let ang = m.ang;
  if (m.spike && d.grounded) ang = 70; // a spike on the floor pops them up instead
  let kb = knockback({ pctAfter: d.pct, dmg, bkb: m.bkb, kbg: m.kbg, weight: d.spec.weight });
  if (m.spike && d.grounded) kb *= 0.6;
  let rad = (ang * Math.PI) / 180;
  // a little influence from the defender's stick (perpendicular to the launch)
  const di = d.cpu ? 0 : ((d.prevIn.x * -Math.sin(rad) * dirX) + (d.prevIn.y * Math.cos(rad))) * 0.2;
  rad += Math.max(-0.2, Math.min(0.2, di));
  d.kvx = Math.cos(rad) * dirX * kb; d.kvy = Math.sin(rad) * kb;
  d.vx = 0; d.vy = 0; d.fastFall = false;
  if (d.kvy > 0.02 || !d.grounded) { d.grounded = false; d.plat = null; }
  d.hitstun = hitstunOf(kb); d.state = 'hitstun'; d.t = 0; d.move = null;
  if (d.ledge) { releaseLedge(w, d); d.ledge = null; }
  const lag = hitlagOf(dmg) + (charge > 30 ? 3 : 0); d.hitlag = lag; if (!proj) a.hitlag = lag;
  d.lastHitBy = a.i; d.lastHitAt = w.frame;
  a.stats.dealt += dmg; a.stats.hits += 1; a.stats.biggest = Math.max(a.stats.biggest, dmg); d.stats.taken += dmg; d.stats.maxPct = Math.max(d.stats.maxPct, d.pct);
  emit(w, { k: 'hit', i: d.i, by: a.i, m: proj ? 'nspec' : a.move?.id, dmg, kb, pct: d.pct, x: d.x, y: d.y + d.spec.h / 2, launch: kb > 0.42, dist: launchDistance(kb) });
}

function hits(w) {
  const F = w.fighters;
  for (const a of F) {
    if (a.state !== 'attack' || !a.move || a.hitlag > 0) continue;
    const m = MOVES[a.move.id];
    if (!m.hb) continue;
    const t = a.move.t;
    if (t < m.st || t >= m.st + m.act) continue;
    for (const d of F) {
      if (d === a || d.out || d.team === a.team || d.invuln > 0 || a.move.hit.has(d.i) || d.state === 'dead' || d.state === 'respawn') continue;
      for (const hb of m.hb) {
        const cx = a.x + hb.x * a.face, cy = a.y + hb.y;
        if (!hurtHit(d, cx, cy, hb.r)) continue;
        a.move.hit.add(d.i);
        // "forward" for this hit: away from the attacker for two-sided moves; behind them for back hits (bair)
        let mm = m, dirX = a.face;
        if (m.both) dirX = d.x >= a.x ? 1 : -1;
        else if (m.ang > 90) { mm = { ...m, ang: 180 - m.ang }; dirX = -a.face; }
        applyHit(w, a, d, mm, dirX, { charge: a.move.charge });
        break;
      }
    }
  }
  for (const p of w.projectiles) {
    for (const d of F) {
      if (d.team === p.team || d.out || d.invuln > 0 || d.state === 'dead' || d.state === 'respawn' || p.life <= 0) continue;
      if (!hurtHit(d, p.x, p.y, 0.3)) continue;
      p.life = 0;
      applyHit(w, F[p.owner], d, MOVES.nspec, Math.sign(p.vx) || 1, { proj: true, dmgBase: p.dmg });
    }
  }
}

function stepProjectiles(w) {
  for (const p of w.projectiles) {
    p.x += p.vx; p.y += p.vy; p.vy -= 0.0006; p.life--;
    for (const so of w.stage.solids) if (p.x > so.x1 && p.x < so.x2 && p.y < so.y && p.y > so.y - so.depth) p.life = 0;
  }
  w.projectiles = w.projectiles.filter((p) => p.life > 0);
}

function blast(w) {
  const B = w.stage.blast;
  for (const f of w.fighters) {
    if (f.out || f.state === 'dead') continue;
    if (f.x < B.left || f.x > B.right || f.y > B.top || f.y < B.bottom) koFighter(w, f);
  }
}

function checkEnd(w) {
  const teams = new Set(alive(w).map((f) => f.team));
  if (teams.size <= 1) { finish(w, [...teams][0] ?? null); return; }
  if (w.timeLeft != null && !w.suddenDeath) {
    w.timeLeft--;
    if (w.timeLeft <= 0) {
      const live = alive(w);
      const best = Math.max(...live.map((f) => f.stocks));
      const top = live.filter((f) => f.stocks === best);
      const lowPct = Math.min(...top.map((f) => f.pct));
      const lead = top.filter((f) => Math.abs(f.pct - lowPct) < 0.5);
      if (lead.length === 1) { finish(w, lead[0].team, 'time'); return; }
      // sudden death: whoever's tied goes back in at 300 %
      w.suddenDeath = true; w.timeLeft = null;
      for (const f of w.fighters) { if (!lead.includes(f)) { f.out = true; f.state = 'out'; } else { f.stocks = 1; f.pct = 300; } }
      emit(w, { k: 'sudden' });
    }
  }
}

function finish(w, team, how = 'stocks') {
  if (w.over) return;
  w.over = true; w.winner = team; w.how = how;
  emit(w, { k: 'over', team, how });
}

/** Advance the world one frame. `inputs[i]` is fighter i's input this frame (missing = nothing held). */
export function step(w, inputs = []) {
  if (w.over) { w.events = []; return w; }
  w.events = [];
  w.frame++;
  const F = w.fighters;
  for (const f of F) {
    const inp = { ...NO_INPUT, ...(inputs[f.i] || {}) };
    if (f.out) { f.prevIn = inp; continue; }
    tickInputMemory(f, inp);
    if (f.hitlag > 0) { f.hitlag--; f.prevIn = { ...inp, attack: f.prevIn.attack && inp.attack, jump: f.prevIn.jump && inp.jump, special: f.prevIn.special && inp.special, shield: f.prevIn.shield && inp.shield }; continue; }
    think(w, f, inp);
    f.prevIn = inp;
  }
  for (const f of F) if (!f.out && f.hitlag <= 0) move(w, f);
  hits(w);
  stepProjectiles(w);
  blast(w);
  checkEnd(w);
  return w;
}

/** Final standings, best first: winner, then by stocks left, KOs, then least damage taken. */
export function results(w) {
  const order = [...w.fighters].sort((a, b) => (b.team === w.winner) - (a.team === w.winner) || b.stocks - a.stocks || b.stats.kos - a.stats.kos || a.stats.taken - b.stats.taken);
  return order.map((f, place) => ({ place: place + 1, i: f.i, name: f.name, sp: f.spec.sp, cpu: f.cpu, team: f.team, won: f.team === w.winner, stocks: Math.max(0, f.stocks), ...f.stats,
    dealt: Math.round(f.stats.dealt), taken: Math.round(f.stats.taken), biggest: Math.round(f.stats.biggest), maxPct: Math.round(f.stats.maxPct) }));
}

// ------------------------------------------------------------------ the CPU
export const CPU_LEVELS = {
  1: { name: 'Larva', react: 22, aggro: 0.35, shield: 0.05, smashAt: 140, recover: 0.7, miss: 0.35 },
  2: { name: 'Nymph', react: 12, aggro: 0.6, shield: 0.18, smashAt: 105, recover: 0.95, miss: 0.15 },
  3: { name: 'Imago', react: 6, aggro: 0.85, shield: 0.32, smashAt: 85, recover: 1, miss: 0.04 },
};

/**
 * A CPU's input for this frame. It re-plans every `react` frames (so the easy one is slow, not psychic): gets back to the
 * stage first, then closes in, pokes, smashes once you're high enough, shields what it sees coming.
 */
export function cpuInput(w, i, level = 2) {
  const L = CPU_LEVELS[level] || CPU_LEVELS[2];
  const f = w.fighters[i];
  f.ai = f.ai || { next: 0, plan: { ...NO_INPUT }, hold: 0 };
  const ai = f.ai;
  if (f.out || f.state === 'dead') return NO_INPUT;
  const so = w.stage.solids[0];
  const offstage = f.x < so.x1 - 0.2 || f.x > so.x2 + 0.2 || f.y < so.y - 0.3;
  // recovery overrides the plan, every frame (but easy CPUs sometimes panic and do nothing)
  if (offstage && !f.grounded && f.state !== 'ledge' && f.state !== 'hitstun') {
    const ledgeX = f.x < 0 ? so.x1 : so.x2, toward = Math.sign(ledgeX - f.x) || 1;
    if (w.rand() > L.recover && f.t % 20 === 0) return NO_INPUT;
    const inp = { ...NO_INPUT, x: toward };
    const below = f.y < so.y - 0.4;
    if (f.vy < 0 && below && f.jumpsLeft > 0 && !f.prevIn.jump) inp.jump = true;
    else if (f.vy < 0 && f.y < so.y - 1.1 && f.jumpsLeft === 0 && !f.usedUp && actionable(f)) { inp.special = !f.prevIn.special; inp.y = 1; inp.x = toward * 0.4; }
    else if (f.vy < -0.05 && f.jumpsLeft === 0 && !f.usedSide && f.y > so.y - 1.2 && Math.abs(ledgeX - f.x) > 2.5 && actionable(f)) { inp.special = !f.prevIn.special; inp.x = toward; }
    return inp;
  }
  if (f.state === 'ledge') {
    if (f.t < 10 + L.react) return NO_INPUT;
    const r = w.rand();
    return r < 0.4 ? { ...NO_INPUT, y: 1 } : r < 0.6 ? { ...NO_INPUT, attack: true } : r < 0.8 ? { ...NO_INPUT, jump: true } : { ...NO_INPUT, shield: true };
  }
  if (f.state === 'respawn') return f.t > 40 + L.react * 2 ? { ...NO_INPUT, y: -1 } : NO_INPUT;
  // pick a target: nearest living foe
  const foes = w.fighters.filter((o) => !o.out && o.team !== f.team && o.state !== 'dead');
  if (!foes.length) return NO_INPUT;
  const tgt = foes.reduce((a, b) => (Math.hypot(b.x - f.x, b.y - f.y) < Math.hypot(a.x - f.x, a.y - f.y) ? b : a));
  const dx = tgt.x - f.x, dy = tgt.y - f.y, dist = Math.abs(dx), dir = Math.sign(dx) || 1;
  // release one-frame presses so the next one counts
  const p = ai.plan;
  if (ai.hold > 0) { ai.hold--; return p; }
  if (w.frame < ai.next) return { ...p, attack: false, special: false, jump: p.jump && f.state === 'jumpsquat', shield: p.shield, smashX: 0, smashY: 0 };
  ai.next = w.frame + L.react + Math.floor(w.rand() * L.react);
  const r = w.rand();
  const out = { ...NO_INPUT };
  const threat = tgt.state === 'attack' && tgt.move && dist < 2 && tgt.move.t < MOVES[tgt.move.id].st + 2;
  const tgtOff = tgt.x < so.x1 || tgt.x > so.x2;
  if (f.grounded && threat && r < L.shield) { out.shield = true; ai.hold = 10; ai.plan = out; return out; }
  if (tgtOff && f.grounded) { // don't chase them off the edge; wait near the ledge
    const edge = dir < 0 ? so.x1 + 1 : so.x2 - 1; out.x = Math.sign(edge - f.x) * (Math.abs(edge - f.x) > 0.3 ? 1 : 0);
    if (dist < 2.2 && Math.abs(dy) < 1.5 && r < L.aggro) { out.attack = true; out.x = dir * 0.5; }
    ai.plan = out; return out;
  }
  if (w.rand() < L.miss) { out.x = (w.rand() - 0.5) * 2; ai.plan = out; return out; }
  const inRange = dist < 1.6 && Math.abs(dy) < 1.1;
  if (inRange && r < L.aggro) {
    if (!f.grounded) { out.attack = true; out.x = dy > 0.6 ? 0 : dir; out.y = dy > 0.6 ? 1 : dy < -0.6 ? -1 : 0; }
    else if (tgt.pct >= L.smashAt * (tgt.spec.weight / 110)) { if (dy > 0.6) out.smashY = 1; else out.smashX = dir; out.attack = true; ai.hold = 6; }
    else if (dy > 0.6) { out.attack = true; out.y = 1; }
    else { const k = w.rand(); out.attack = true; out.x = k < 0.5 ? dir * 0.6 : 0; out.y = k > 0.85 ? -0.7 : 0; if (k < 0.5) f.face = dir; }
  } else if (dist > 5 && r < 0.18 && f.grounded) { f.face = dir; out.special = true; }
  else if (dy > 1.4 && f.grounded && r < 0.6) { out.jump = true; out.x = dir * 0.5; ai.hold = 6; }
  else if (!f.grounded && dy > 0.8 && f.jumpsLeft > 0 && f.vy < 0 && r < 0.4) { out.jump = true; out.x = dir; }
  else { out.x = dir; if (dist < 3 && r < 0.12 && f.grounded) { out.jump = true; ai.hold = 3; } }
  ai.plan = out;
  return out;
}
