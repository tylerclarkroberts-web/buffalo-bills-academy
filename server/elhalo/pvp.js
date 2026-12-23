// EL HALO PvP: the canyon without the horde. Shared by the server match (server/elhalo/match.js) and the client
// (through rules.js), so no three.js and no DOM. Times are seconds, distances metres.
//   TODOS CONTRA TODOS: everybody shoots everybody, first to the kill limit (or the most when the clock runs out)
//   NORTE VS SUR:       two teams, one fort each, one El Toro each, first team to the kill limit
import { JEEP_SPAWN } from './map.js';

export const MODES = {
  horda: { id: 'horda', name: 'HORDA', en: 'HORDE', pvp: false },
  ffa: { id: 'ffa', name: 'TODOS CONTRA TODOS', en: 'FREE-FOR-ALL', pvp: true },
  teams: { id: 'teams', name: 'NORTE VS SUR', en: 'NORTH VS SOUTH', pvp: true },
};
export const MODE_IDS = Object.keys(MODES);
export const DEFAULT_MODE = 'horda';
export const isPvpMode = (id) => !!MODES[id]?.pvp;

export const TEAMS = [
  { id: 0, name: 'NORTE', en: 'NORTH', color: 6 }, // the player palette: 6 is the blue
  { id: 1, name: 'SUR', en: 'SOUTH', color: 5 },   // and 5 the orange
];

export const PVP = {
  // the host picks one of each in the lobby
  kills: { ffa: [15, 25], teams: [30, 50] },
  mins: [8, 12],
  countdown: 5,
  // dead for `respawn` seconds, one more for every death in a row without a kill, never more than `respawnMax`
  respawn: 4, respawnStep: 1, respawnMax: 8,
  spawnJitter: 0.4, // maximum offset in either direction from a spawn point
  protect: 2,      // fresh off a spawn: other players can't hurt you until this runs out or you fire
  credit: 5,       // fell off something (or into La Bufadora) within this long of being shot: the shooter gets the kill
  assist: 5,       // hurt them within this long of them dying: an assist
  dropLife: 20,    // a gun left on the ground (dropped, or off a body) goes away after this long
  elote: 45,       // one elote per player this often (no piñatas in it)
  barrel: 45,      // a kicked fort barrel is back this long after
  chile: [45, 75], // a fresh pepper turns up somewhere in this window after the last one is gone
  chiles: ['instakill', 'gigante', 'schnuttin'], // invisibility stays in Crystal Cave
  streaks: [3, 5, 8, 12], // kills in a row the feed shouts about
  toro: {
    hp: 1000, respawn: 60, warn: 10, wreck: 5, tow: 30, runOver: 260, hitEvery: 0.6,
    blastRadius: 6, blastDamage: 320,
    // what a hit on El Toro does to El Toro, by how it was done
    take: { gun: 0.06, head: 0.06, heavy: 0.65, tire: 1, melee: 1, grenade: 1.5 },
    heavy: ['francotirador', 'laser', 'arpon', 'torreta', 'haz'],
    tireHp: 40,
    // the box players shoot at, in El Toro's own frame (-z forward): half width, from/to height, half length
    box: { hw: 1.05, y0: 0.15, y1: 1.15, hl: 2.15 },
  },
  pay: { finish: 40, win: 40, daily: 3, minAlive: 120 },
};

// How hard each gun hits another player, against what it does to the horde. Shield 100 + health 100 = 200: the starting
// guns kill in about a second and a half, the power weapons kill in one, and the mounted guns don't erase the canyon.
export const PVP_DMG = { pistol: 1.25, rifle: 1.4, chispas: 1.2, agujas: 1.3, rafaga: 1.2, torreta: 0.6 };
export const pvpScale = (wid, how) => ((how === 'gun' || how === 'head') ? (PVP_DMG[wid] ?? 1) : 1);
export const respawnSecs = (dry = 1) => Math.min(PVP.respawnMax, PVP.respawn + PVP.respawnStep * Math.max(0, dry - 1));

// [x, z]. Players face the centre of the canyon on respawn.
export const PVP_SPAWNS = {
  ffa: [[-10, -44], [12, -42], [-22, -50], [22, -56], [-14, -64], [-26, -30], [24, -28], [-8, -20], [15, -14], [-24, 4], [33, -12],
    [4, -10], [12, 24], [-24, 17], [22, 24], [-6, 36], [12, 40], [-12, 44], [16, 50], [-22, 56], [-16, 66]],
  teams: [
    [[-10, -62], [10, -62], [-14, -52], [14, -52], [-8, -44], [8, -44]], // Norte, round its fort
    [[-10, 62], [10, 62], [-14, 52], [14, 52], [-8, 44], [8, 44]],       // Sur, round its fort
  ],
};
export const TORO_SPAWNS = {
  ffa: [{ x: JEEP_SPAWN.x, z: JEEP_SPAWN.z, yaw: JEEP_SPAWN.yaw, team: -1 }],
  teams: [{ x: 14, z: -44, yaw: Math.PI, team: 0 }, { x: -14, z: 44, yaw: 0, team: 1 }],
};

// Pads: something sits here, and comes back `every` seconds after somebody takes it. `y` (when given) is the height to
// look down for a floor from (upstairs, a tower deck). The three fixed weapons use POWER_GUNS in bunker.js.
export const PVP_PADS = [
  { id: 'rafaga', item: 'rafaga', x: -15, z: -24, every: 30 },               // La Misión
  { id: 'chispas', item: 'chispas', x: -24, z: -8, every: 30 },               // under El Paso Alto
  { id: 'agujas', item: 'agujas', x: 24, z: 16, every: 30 },                  // the east bank
  { id: 'escopeta', item: 'escopeta', x: -17, z: 25, every: 30 },             // La Mansión, downstairs
  { id: 'escopetaN', item: 'escopeta', x: -3, z: -53, every: 30 },            // Fortín Norte's roof
  { id: 'escopetaS', item: 'escopeta', x: -3, z: 53, every: 30 },             // Fortín Sur's roof
  { id: 'escopetita', item: 'escopetita', x: -13, z: 2, every: 75 },           // La Michoacana
  { id: 'machete', item: 'machete', x: -12, z: 26, y: 3.9, every: 120, power: true }, // La Mansión, upstairs
  { id: 'martillo', item: 'martillo', x: -13.2, z: -32.2, y: 6.6, every: 120, power: true }, // the bell tower

  { id: 'chalecoO', item: 'chaleco', x: -20, z: 10, every: 45 },
  { id: 'chalecoE', item: 'chaleco', x: 24, z: -20, every: 45 },
  { id: 'equip', item: 'equip', x: -6, z: -30, every: 60 },
];
// where a pad is, said out loud
export const PAD_PLACES = {
  rafaga: ['LA MISIÓN', 'THE MISSION'], chispas: ['EL PASO ALTO', 'THE HIGH PASS'], agujas: ['LA ORILLA', 'THE EAST BANK'],
  escopeta: ['LA MANSIÓN', 'THE MANSION'], escopetaN: ['FORTÍN NORTE', 'NORTH FORT'], escopetaS: ['FORTÍN SUR', 'SOUTH FORT'],
  escopetita: ['LA MICHOACANA', 'THE MICHOACANA'], machete: ['LA MANSIÓN', 'THE MANSION'], martillo: ['LA TORRE', 'THE TOWER'],
  chalecoO: ['EL PASO ALTO', 'THE HIGH PASS'], chalecoE: ['LA ORILLA', 'THE EAST BANK'], equip: ['EL CAMINO', 'THE ROAD'],
};
export const PVP_PAD_IDX = Object.fromEntries(PVP_PADS.map((p, i) => [p.id, i]));

// The safest of the spawn points: furthest from the nearest foe, much worse when a foe can see it, a little worse
// when it's where you just were. Then one of the best three, so nobody can time it.
export function pickSpawn(points, foes, { rnd = Math.random, seen = () => false, last = null } = {}) {
  const scored = points.map((pt, i) => {
    let d = 60;
    for (const f of foes) d = Math.min(d, Math.hypot(f.x - pt[0], f.z - pt[1]));
    let s = d;
    if (foes.some((f) => Math.hypot(f.x - pt[0], f.z - pt[1]) < 45 && seen(pt, f))) s -= 25;
    if (last === i) s -= 15;
    return { i, s };
  }).sort((a, b) => b.s - a.s);
  const pick = scored[Math.floor(rnd() * Math.min(3, scored.length)) % Math.max(1, Math.min(3, scored.length))];
  return pick ? pick.i : 0;
}

// Even the teams: whoever picked a side keeps it while the sides stay within one of each other; the rest fill the
// smaller side, earliest arrivals first. Returns Map(id -> team).
export function evenTeams(players) {
  const out = new Map(), count = [0, 0];
  const list = [...players].sort((a, b) => (a.joinedAt || 0) - (b.joinedAt || 0));
  const want = list.filter((p) => p.team === 0 || p.team === 1), free = list.filter((p) => p.team !== 0 && p.team !== 1);
  for (const p of want) {
    const other = 1 - p.team;
    if (count[p.team] - count[other] >= 1 && count[p.team] + 1 > Math.ceil(list.length / 2)) { free.push(p); continue; }
    out.set(p.id, p.team); count[p.team]++;
  }
  for (const p of free) { const t = count[0] <= count[1] ? 0 : 1; out.set(p.id, t); count[t]++; }
  return out;
}
export const smallerTeam = (players) => {
  const c = [0, 0]; for (const p of players) if (p.team === 0 || p.team === 1) c[p.team]++;
  return c[0] <= c[1] ? 0 : 1;
};

// Who won. FFA: the most frags (ties share it). Teams: the bigger team score (a tie: nobody).
export function pvpWinners(mode, players, teamScore = [0, 0]) {
  const list = [...players];
  if (mode === 'teams') {
    if (teamScore[0] === teamScore[1]) return { team: -1, ids: [] };
    const team = teamScore[0] > teamScore[1] ? 0 : 1;
    return { team, ids: list.filter((p) => p.team === team).map((p) => p.id) };
  }
  const top = Math.max(-Infinity, ...list.map((p) => p.frags || 0));
  if (!list.length || top <= 0) return { team: -1, ids: [] };
  return { team: -1, ids: list.filter((p) => (p.frags || 0) === top).map((p) => p.id) };
}

// End-of-match superlatives for PvP, the same shape as the horde's (badges.js).
export const PVP_BADGES = [
  { id: 'plomo', name: 'Puro Plomo', en: 'Pure Lead', stat: 'frags', dir: 'max', min: 1 },
  { id: 'turista', name: 'Vino a Ver', en: 'Came to Watch', stat: 'frags', dir: 'min', spread: true },
  { id: 'iguana', name: 'Cae Como Iguana', en: 'Falls Like an Iguana', stat: 'deaths', dir: 'max', min: 1 },
  { id: 'racha', name: 'Racha de Fuego', en: 'On Fire', stat: 'bestStreak', dir: 'max', min: 3 },
  { id: 'machete', name: 'A Machete Limpio', en: 'A Clean Machete', stat: 'melee', dir: 'max', min: 1 },
  { id: 'torero', name: 'El Torero', en: 'The Bullfighter', stat: 'toros', dir: 'max', min: 1 },
  { id: 'atropella', name: 'Licencia Vencida', en: 'Expired License', stat: 'roadkills', dir: 'max', min: 1 },
  { id: 'piepie', name: 'Se Disparó en el Pie', en: 'Shot Himself in the Foot', stat: 'suicides', dir: 'max', min: 1 },
  { id: 'ayudante', name: 'El Compadre', en: 'The Wingman', stat: 'assists', dir: 'max', min: 2 },
  { id: 'chile', name: 'Se Comió el Chile', en: 'Ate the Chili', stat: 'chiles', dir: 'max', min: 1 },
  { id: 'bufadora', name: 'Se Lo Llevó el Agua', en: 'The Water Took Him', stat: 'launches', dir: 'max', min: 1 },
];
export function buildPvpBoard(players, mode, winners) {
  const win = new Set(winners?.ids || []);
  const rows = [...players]
    .filter((p) => p && (p.joined || p.pvp || p.deaths || p.frags || p.assists))
    .map((p) => ({
      id: p.id, name: p.name, color: p.color ?? 0, team: mode === 'teams' ? (p.team ?? -1) : -1,
      frags: p.frags || 0, kills: p.pvp || 0, pvp: p.pvp || 0, deaths: p.deaths || 0, assists: p.assists || 0, heads: p.heads || 0,
      suicides: p.suicides || 0, melee: p.melee || 0, toros: p.toros || 0, roadkills: p.roadkills || 0, bestStreak: p.bestStreak || 0,
      chiles: p.chiles || 0, launches: p.launches || 0, score: p.frags || 0, pts: p.frags || 0, won: win.has(p.id),
      gains: { cash: p.gains?.cash || 0, xp: 0, bugName: '', leveledUp: false, unlocked: [] },
      badges: [],
    }))
    .sort((a, b) => b.frags - a.frags || a.deaths - b.deaths || b.assists - a.assists || String(a.name).localeCompare(String(b.name)))
    .slice(0, 12);
  for (const def of PVP_BADGES) {
    const vals = rows.map((r) => r[def.stat] || 0);
    if (!rows.length) break;
    const lo = Math.min(...vals), hi = Math.max(...vals);
    const ids = def.dir === 'max'
      ? (hi < (def.min || 0) ? [] : rows.filter((r) => (r[def.stat] || 0) === hi).map((r) => r.id))
      : (def.spread && hi <= lo ? [] : rows.filter((r) => (r[def.stat] || 0) === lo).map((r) => r.id));
    for (const r of rows) if (ids.includes(r.id)) r.badges.push({ id: def.id, name: def.name });
  }
  const top = Math.max(0, ...rows.map((r) => r.frags));
  for (const r of rows) { r.topKiller = top > 0 && r.frags === top; r.topReviver = false; }
  return rows;
}

// El Toro can limp home on the rims.
export function toroGrip(flats) {
  let grip = 1;
  for (let i=0; i<4; i++) if (flats & (1 << i)) grip -= .18;
  return grip;
}
