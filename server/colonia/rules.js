// Colonia rules: a small turn-based conquest game on a square grid. Pure functions over one plain JSON state:
// no I/O, no clock, no randomness after the map is made. The browser imports this file too (move and attack
// highlights, prices), so keep it free of node imports. The server is the only one whose answer counts.

export class RuleError extends Error {}
const fail = (m) => { throw new RuleError(m); };

export const MAX_TURNS = 30;                 // on the smallest map; bigger maps get longer games
export const SIZES = { small: 11, medium: 15, large: 19, huge: 23 };
export const WIN_MODES = { might: 'Might', score: 'Glory' };
export const START_SUGAR = 5;

// Four bug tribes. Each has a head-start tech, one perk (`perk` is what the rules below look for, `blurb` is what
// the lobby says), a cast (the Barn species that plays each unit) and the land that lies thick around their capital.
// Each also has its own version of one standard bug (`unique`: what differs), one building nobody else can build
// (BUILD entries with `tribe`), a branch of the tech tree it learns for less (`cheap`), and `kit`, which says so.
export const TRIBES = {
  ants: { name: 'Fire Ant Syndicate', short: 'Ants', tech: 'forage', perk: 'swarm', blurb: 'Grunts cost 1. Every mound feeds one more bug.',
    cast: { grunt: 'solenopsis', shield: 'colobopsis', spitter: 'odontomachus', hopper: 'dasymutilla', bomber: 'ampulex', scout: 'acanthaspis', giant: 'megachile', stinger: 'platymeris', nurse: 'graphocephala', borer: 'gryllotalpa', reaper: 'mantispa' }, land: { t: 'field', res: 'crumb', p: 0.45 },
    unique: { type: 'hopper', name: 'Raider', cost: 4 }, cheap: 3, kit: 'Raiders: Hoppers for 4. Brood chambers hold 2 more bugs. Water techs cost less.' },
  ironclads: { name: 'Ironclad Order', short: 'Ironclads', tech: 'shell', perk: 'homeguard', blurb: 'Half again as hard to hurt anywhere on their own land.',
    cast: { grunt: 'onymacris', shield: 'phloeodes', spitter: 'manticora', hopper: 'sagra', bomber: 'macrodontia', scout: 'gyrinus', giant: 'lamprima', stinger: 'ceroplophana', nurse: 'phanaeus', borer: 'trachelophorus', reaper: 'dytiscus' }, land: { t: 'rock', res: 'quartz', p: 0.25 },
    unique: { type: 'shield', name: 'Bulwark', def: 4 }, cheap: 1, kit: 'Bulwarks: Shields that guard 4. Stoneworks feed from bare rock. Ground techs cost less.' },
  sticks: { name: 'Stick Cult', short: 'Sticks', tech: 'climb', perk: 'woodwise', blurb: 'Woods never slow them, and hide them: cover among the trees.',
    cast: { grunt: 'peruphasma', shield: 'heteropteryx', spitter: 'empusa', hopper: 'pseudocreobotra', bomber: 'deroplatys', scout: 'dryococelus', giant: 'meganeura', stinger: 'umbonia', nurse: 'nemoptera', borer: 'myrmeleon', reaper: 'phrictus' }, land: { t: 'forest', res: 'aphid', p: 0.45 },
    unique: { type: 'spitter', name: 'Lurker', atk: 3 }, cheap: 4, kit: 'Lurkers: Spitters that hit 3. Canopy farms feed 2 from any woods. Roaming techs cost less.' },
  bombardiers: { name: 'Bombardier Union', short: 'Bombardiers', tech: 'spit', perk: 'hotshot', blurb: 'Spitters from the first turn. Shots from range hit 1 harder.',
    cast: { grunt: 'brachinus', shield: 'chrysochroa', spitter: 'pheropsophus', hopper: 'polyphylla', bomber: 'phrixothrix', scout: 'photuris', giant: 'melanophila', stinger: 'pyrrhocoris', nurse: 'pyrops', borer: 'eupholus', reaper: 'pachyrhynchus' }, land: { t: 'water', res: 'fish', p: 0.25 },
    unique: { type: 'bomber', name: 'Grenadier', cost: 6 }, cheap: 2, kit: 'Grenadiers: Bombers for 6. Sulphur works feed 1 and pay 2 sugar a turn. Army techs cost less.' },
};
const perk = (s, p, name) => TRIBES[s.players[p].tribe]?.perk === name;
/** What this colony pays for a unit. */
export const unitCost = (s, p, type) => (type === 'grunt' && perk(s, p, 'swarm') ? 1 : unitOf(s.players[p].tribe, type).cost);

// Skills: dash = may hit after walking; escape = may walk again after hitting; dig = cover when it has stood still;
// far = sees a tile further. The counters: brace = double against fast bugs (walk 3 or more); chase = half again
// against bugs that shoot; shell = half again as hard to hurt from range; breach = mounds and walls are no cover
// from it; mend = at the end of your turn, 3 hp to every friendly bug beside it.
export const UNITS = {
  grunt: { name: 'Grunt', hp: 10, atk: 2, def: 2, move: 1, range: 1, cost: 2, tech: null, skills: ['dash'] },
  shield: { name: 'Shield', hp: 15, atk: 1, def: 3, move: 1, range: 1, cost: 3, tech: 'shell', skills: ['dig', 'shell'] },
  stinger: { name: 'Stinger', hp: 10, atk: 2, def: 2, move: 1, range: 1, cost: 3, tech: 'ambush', skills: ['dash', 'brace'] },
  borer: { name: 'Borer', hp: 10, atk: 3, def: 1, move: 1, range: 1, cost: 6, tech: 'quarry', skills: ['dash', 'breach'] },
  nurse: { name: 'Nurse', hp: 10, atk: 0, def: 1, move: 1, range: 1, cost: 4, tech: 'garden', skills: ['mend'] },
  spitter: { name: 'Spitter', hp: 10, atk: 2, def: 1, move: 1, range: 2, cost: 3, tech: 'spit', skills: ['dash'] },
  hopper: { name: 'Hopper', hp: 10, atk: 3, def: 1, move: 3, range: 1, cost: 5, tech: 'wings', skills: ['dash', 'escape', 'chase'] },
  bomber: { name: 'Bomber', hp: 10, atk: 4, def: 0, move: 1, range: 3, cost: 8, tech: 'blast', skills: ['splash'] },
  reaper: { name: 'Reaper', hp: 10, atk: 4, def: 1, move: 3, range: 1, cost: 8, tech: 'frenzy', skills: ['dash', 'persist'] },
  scout: { name: 'Scout', hp: 5, atk: 0, def: 1, move: 3, range: 1, cost: 3, tech: 'scout', skills: ['far'] }, // cannot fight
  giant: { name: 'Behemoth', hp: 40, atk: 5, def: 4, move: 1, range: 1, cost: 20, tech: 'never', skills: ['dash'] }, // only from a level-5 mound
};
// Any bug that steps onto its own dock sails off on a raft: these numbers replace its own until it lands.
export const RAFT = { name: 'Raft', atk: 1, def: 1, move: 2, range: 1, skills: ['dash'] };
export const WARRAFT = { name: 'War raft', atk: 3, def: 2, move: 2, range: 2, skills: ['dash'] };
export const SKILLS = { dash: 'Hits after walking', escape: 'Walks again after hitting', dig: 'Digs in when it stands still', far: 'Sees further',
  brace: 'Double against fast bugs', chase: 'Half again against shooters', shell: 'Shrugs off shots', breach: 'Mounds and walls are no cover from it',
  mend: 'Heals bugs beside it', persist: 'Kills let it strike again', splash: 'Splashes bugs beside the target' };
export const VET_KILLS = 3;
/** Three kills make a veteran: 5 more hp. */
export const maxHp = (u) => UNITS[u.type].hp + (u.vet ? 5 : 0); // ponytail: no tribe here, so a unique bug may not change hp
/** A bug type as this tribe fields it: its own name and numbers where the tribe has its own version. */
const OWN = {};
export const unitOf = (tribe, type) => (TRIBES[tribe]?.unique.type === type ? (OWN[tribe] ||= { ...UNITS[type], ...TRIBES[tribe].unique }) : UNITS[type]);
/** How this bug fights and walks right now (a bug on a raft is the raft). */
export const statsOf = (s, u) => (u.raft ? ((u.warship || s.players[u.owner]?.techs?.includes('warship')) ? WARRAFT : RAFT) : unitOf(s.players[u.owner].tribe, u.type));
const skilled = (s, u, k) => statsOf(s, u).skills.includes(k);

// Five branches. A tech costs tier × your mounds + 4.
export const BRANCHES = ['Food', 'Ground', 'Army', 'Water', 'Roaming'];
export const TECHS = {
  forage: { name: 'Foraging', branch: 0, tier: 1, needs: null, gives: 'Gather crumbs' },
  ranch: { name: 'Aphid Ranching', branch: 0, tier: 2, needs: 'forage', gives: 'Milk aphids, tap sap' },
  garden: { name: 'Fungus Gardens', branch: 0, tier: 3, needs: 'ranch', gives: 'Gardens, Nurses' },
  compost: { name: 'Composting', branch: 0, tier: 4, needs: 'garden', gives: 'Compost heaps, sap works' },
  climb: { name: 'Climbing', branch: 1, tier: 1, needs: null, gives: 'Walk on rocks' },
  quarry: { name: 'Quarrying', branch: 1, tier: 2, needs: 'climb', gives: 'Quartz pits, Borers' },
  blast: { name: 'Hot Chemistry', branch: 1, tier: 3, needs: 'quarry', gives: 'Bombers, kilns' },
  shell: { name: 'Thick Shells', branch: 2, tier: 1, needs: null, gives: 'Train Shields' },
  spit: { name: 'Spitting', branch: 2, tier: 2, needs: 'shell', gives: 'Train Spitters' },
  wings: { name: 'Wings', branch: 2, tier: 3, needs: 'spit', gives: 'Train Hoppers' },
  frenzy: { name: 'Frenzy', branch: 2, tier: 4, needs: 'wings', gives: 'Train Reapers' },
  fish: { name: 'Fishing', branch: 3, tier: 1, needs: null, gives: 'Catch fish' },
  raft: { name: 'Rafts', branch: 3, tier: 2, needs: 'fish', gives: 'Docks: bugs sail from them' },
  warship: { name: 'War Rafts', branch: 3, tier: 3, needs: 'raft', gives: 'Rafts hit hard, from 2 away' },
  scout: { name: 'Scouting', branch: 4, tier: 1, needs: null, gives: 'Train Scouts' },
  trail: { name: 'Trail Blazing', branch: 4, tier: 2, needs: 'scout', gives: 'Lay trails' },
  ambush: { name: 'Ambush', branch: 4, tier: 3, needs: 'trail', gives: 'Train Stingers' },
};

// What a tile's resource costs to gather (once) and how much it feeds the mound that owns the tile.
export const GATHER = {
  crumb: { name: 'Crumbs', tech: 'forage', cost: 2, pop: 1 },
  aphid: { name: 'Aphids', tech: 'ranch', cost: 3, pop: 2 },
  fish: { name: 'Fish', tech: 'fish', cost: 2, pop: 1 },
};
// What stays on a tile (tile.b). `on` is the ground it needs, `res` a resource it uses up. A booster (`near`) feeds
// `per` for every such building beside it, now and as they are built; a mound's land holds one of each booster.
export const BUILD = {
  garden: { name: 'Fungus garden', tech: 'garden', cost: 5, pop: 2, on: 'field' },
  tap: { name: 'Sap tap', tech: 'ranch', cost: 3, pop: 1, on: 'forest' },
  mine: { name: 'Quartz pit', tech: 'quarry', cost: 5, pop: 2, on: 'rock', res: 'quartz' },
  port: { name: 'Dock', tech: 'raft', cost: 5, pop: 1, on: 'water' },
  compost: { name: 'Compost heap', tech: 'compost', cost: 5, on: 'field', near: 'garden', per: 1 },
  works: { name: 'Sap works', tech: 'compost', cost: 5, on: 'field', near: 'tap', per: 1 },
  kiln: { name: 'Kiln', tech: 'blast', cost: 5, on: 'field', near: 'mine', per: 2 },
  // one colony each, from the first turn; `one` = one to a mound
  brood: { name: 'Brood chamber', tech: null, cost: 5, pop: 0, on: 'field', one: true, cap: 2, tribe: 'ants' },
  stone: { name: 'Stoneworks', tech: null, cost: 4, pop: 3, on: 'rock', tribe: 'ironclads' },
  canopy: { name: 'Canopy farm', tech: null, cost: 5, pop: 2, on: 'forest', tribe: 'sticks' },
  vent: { name: 'Sulphur works', tech: null, cost: 5, pop: 1, on: 'field', one: true, sugar: 2, tribe: 'bombardiers' },
};
export const ROAD = { name: 'Trail', tech: 'trail', cost: 2 };
export const RUIN_SUGAR = 8;
const RUIN_NOTES = {
  sugar: ['Half-melted pocket Snickers (+8 sugar)', 'Warm Mountain Dew from Shaft 4 (+8 sugar)', "Foreman's desk drawer stash (+8 sugar)"],
  tech: ['Soggy mine clipboard', 'Hand-written Calhoun margin note'],
  vet: ['Dented Shaft 4 hard hat', 'Lucky brass spur'],
};
// A mound that grows offers one of two rewards (level 5 and every level after it share the last pair).
export const PICKS = { 2: ['shop', 'scout'], 3: ['wall', 'hoard'], 4: ['grow', 'borders'], 5: ['park', 'giant'] };
export const PICK = {
  shop: { name: 'Workshop', gives: '+1 sugar a turn' }, scout: { name: 'Scouts', gives: 'Shows the land all around' },
  wall: { name: 'Wall', gives: 'A bug inside is far harder to hurt' }, hoard: { name: 'Hoard', gives: '+5 sugar now' },
  grow: { name: 'Feast', gives: '+3 food' }, borders: { name: 'Wider borders', gives: 'More land' },
  park: { name: 'Statue', gives: '+1 sugar a turn, +250 score' }, giant: { name: 'Behemoth', gives: 'A giant bug, free' },
};
export const picksFor = (level) => PICKS[Math.min(5, level)];
const RES_OF = { field: 'crumb', forest: 'aphid', rock: 'quartz', water: 'fish' };

export const dist = (ax, ay, bx, by) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
export const inside = (s, x, y) => Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < s.size && y < s.size;
export const unitAt = (s, x, y) => s.units.find((u) => u.x === x && u.y === y);
export const has = (s, p, tech) => !tech || s.players[p].techs.includes(tech);
export const moundsOf = (s, p) => s.mounds.filter((m) => m && m.owner === p);
export const techCost = (s, p, tech) => { const full = TECHS[tech].tier * Math.max(1, moundsOf(s, p).length) + 4; return TRIBES[s.players[p].tribe]?.cheap === TECHS[tech].branch ? Math.ceil(full * 0.7) : full; };
/** How many of a building stand on this colony's land. */
const built = (s, p, what) => s.tiles.filter((t) => t && t.b === what && s.mounds[t.own]?.owner === p).length;
/** May this colony build that at all (its tech, and nobody else's own building)? */
export const canUse = (s, p, what) => !!BUILD[what] && has(s, p, BUILD[what].tech) && (!BUILD[what].tribe || BUILD[what].tribe === s.players[p].tribe);
/** True when an enemy bug stands on this owned mound (sieged: pays 0 sugar and breaks trail links). */
export function isSieged(s, m) { return !!(m && m.owner >= 0 && s.units.some((u) => u.x === m.x && u.y === m.y && u.owner !== m.owner)); }
export const income = (s, p) => moundsOf(s, p).reduce((n, m) => n + (isSieged(s, m) ? 0 : m.level + (m.cap >= 0 ? 1 : 0) + (m.shop || 0) + (m.parks || 0)), 0)
  + s.tiles.filter((t) => t && t.b === 'vent' && s.mounds[t.own]?.owner === p && !isSieged(s, s.mounds[t.own])).length * BUILD.vent.sugar;
export const unitCap = (s, p) => moundsOf(s, p).reduce((n, m) => n + m.level + 1 + (perk(s, p, 'swarm') ? 1 : 0), 0) + built(s, p, 'brood') * BUILD.brood.cap;
/** Indices of non-capital mounds of colony p connected to p's capital via trails, owned mounds, or ports across explored water. */
export function connectedMounds(s, p) {
  const capIdx = s.mounds.findIndex((m) => m && m.cap === p && m.owner === p);
  if (capIdx < 0 || isSieged(s, s.mounds[capIdx])) return new Set();
  const seen = s.players[p]?.seen, ok = (i, t) => {
    if (!t || (seen && !seen[i])) return false;
    const own = t.own === undefined ? -1 : s.mounds[t.own]?.owner ?? -1;
    if (own >= 0 && own !== p) return false;
    return (t.m !== undefined && s.mounds[t.m]?.owner === p && !isSieged(s, s.mounds[t.m])) || !!t.road || t.b === 'port';
  };
  const cap = s.mounds[capIdx], vis = new Set([cap.y * s.size + cap.x]), q = [[cap.x, cap.y]], out = new Set();
  const seaPorts = (px, py) => {
    const start = py * s.size + px, dists = new Map([[start, 0]]), wq = [[px, py]], found = [];
    while (wq.length) {
      const [wx, wy] = wq.shift(), d = dists.get(wy * s.size + wx);
      if (d >= 5) continue;
      around(s, wx, wy, 1, (nx, ny, ni) => {
        if (dists.has(ni)) return;
        const nt = s.tiles[ni];
        if (!nt || (seen && !seen[ni]) || nt.t !== 'water') return;
        dists.set(ni, d + 1);
        if (nt.b === 'port' && ok(ni, nt)) found.push([nx, ny, ni]);
        wq.push([nx, ny]);
      });
    }
    return found;
  };
  while (q.length) {
    const [x, y] = q.shift(), cur = s.tiles[y * s.size + x];
    around(s, x, y, 1, (xx, yy, i) => {
      if (vis.has(i) || !ok(i, s.tiles[i])) return;
      vis.add(i); q.push([xx, yy]);
      if (s.tiles[i].m !== undefined && s.mounds[s.tiles[i].m]?.owner === p && s.tiles[i].m !== capIdx) out.add(s.tiles[i].m);
    });
    if (cur?.b === 'port') for (const [xx, yy, i] of seaPorts(x, y)) if (!vis.has(i)) { vis.add(i); q.push([xx, yy]); }
  }
  return out;
}
/** The mound whose land this tile is, when that mound is yours. */
export function landlord(s, p, x, y) { const t = s.tiles[y * s.size + x]; const m = t && t.own !== undefined ? s.mounds[t.own] : null; return m && m.owner === p ? m : null; }
export const score = (s, p) => moundsOf(s, p).reduce((n, m) => n + m.level * 100 + (m.parks || 0) * 250, 0) + s.players[p].techs.length * 50
  + s.units.reduce((n, u) => n + (u.owner === p ? unitCost(s, p, u.type) * 10 : 0), 0);
/** A tech and everything it needs first, e.g. a tribe that starts on a second-tier tech knows the first too. */
const withNeeds = (tech) => (tech ? [...withNeeds(TECHS[tech].needs), tech] : []);

function rng(seed) {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
function around(s, x, y, r, fn) {
  for (let yy = y - r; yy <= y + r; yy++) for (let xx = x - r; xx <= x + r; xx++) if (inside(s, xx, yy)) fn(xx, yy, yy * s.size + xx);
}
function reveal(s, p, x, y, r) { const seen = s.players[p].seen; around(s, x, y, r, (_x, _y, i) => { seen[i] = 1; }); }
function claim(s, mi, r) { const m = s.mounds[mi]; around(s, m.x, m.y, r, (_x, _y, i) => { if (s.tiles[i].own === undefined) s.tiles[i].own = mi; }); }
function look(s, u) { reveal(s, u.owner, u.x, u.y, (s.tiles[u.y * s.size + u.x].t === 'rock' ? 2 : 1) + (skilled(s, u, 'far') ? 1 : 0)); }

// ---------------------------------------------------------------- a new game
function generate(seed, tribes, size, win = 'score') {
  const r = rng(seed), n = tribes.length, e = size - 3;
  const tiles = Array.from({ length: size * size }, () => {
    const v = r(), t = v < 0.07 ? 'water' : v < 0.2 ? 'rock' : v < 0.48 ? 'forest' : 'field';
    return r() < 0.33 && RES_OF[t] ? { t, res: RES_OF[t] } : { t };
  });
  for (let k = 0; k < size / 4; k++) { // a few lakes, so there is somewhere to sail
    const cx = Math.floor(r() * size), cy = Math.floor(r() * size);
    for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) if (x >= 0 && y >= 0 && x < size && y < size && r() < 0.7) tiles[y * size + x] = r() < 0.25 ? { t: 'water', res: 'fish' } : { t: 'water' };
  }
  const s = { size, seed, win: win === 'might' ? 'might' : 'score', maxTurns: MAX_TURNS + Math.round((size - 11) * 2.5), turn: 1, up: 0, tiles, mounds: [], units: [], nextId: 1, over: null,
    players: tribes.map((tribe) => ({ tribe, sugar: START_SUGAR, techs: withNeeds(TRIBES[tribe].tech), seen: Array(size * size).fill(0), alive: true })) };
  const found = (x, y, owner) => {
    Object.assign(tiles[y * size + x], { t: 'field', m: s.mounds.length }); delete tiles[y * size + x].res;
    s.mounds.push({ x, y, owner, level: 1, pop: 0, cap: owner });
    claim(s, s.mounds.length - 1, 1);
  };
  const homes = [[2, 2], [e, e], [e, 2], [2, e]].slice(0, n);
  homes.forEach(([x, y], p) => {
    // a fair start: dry open ground around every capital, and two crumbs to gather
    let k = 0;
    around(s, x, y, 1, (_x, _y, i) => { if (tiles[i].t === 'water' || tiles[i].t === 'rock') tiles[i] = { t: 'field' }; if (k++ < 2) tiles[i] = { t: 'field', res: 'crumb' }; });
    found(x, y, p);
    const capMi = s.mounds.length - 1;
    const L = TRIBES[tribes[p]].land; // the country this tribe comes from, just past its borders
    around(s, x, y, 3, (xx, yy, i) => { if (dist(x, y, xx, yy) > 1 && r() < L.p) tiles[i] = r() < 0.5 ? { t: L.t, res: L.res } : { t: L.t }; });
    tiles[(y + 1) * size + x + 1] = { t: L.t, res: L.res, own: capMi }; tiles[(y + 1) * size + x - 1] = { t: L.t, own: capMi }; // and two tiles of it inside the borders: one to gather, one bare to build on
    const u = { id: s.nextId++, type: 'grunt', owner: p, x, y, hp: UNITS.grunt.hp, moved: false, acted: false };
    s.units.push(u); reveal(s, p, x, y, 2);
  });
  for (let i = 0; i < tiles.length; i++) { // stamp each region with its nearest colony's climate so homelands read visually
    const x = i % size, y = Math.floor(i / size);
    const jitter = (((Math.imul(x + 1, 73856093) ^ Math.imul(y + 1, 19349663) ^ seed) >>> 0) % 21) - 10;
    let best = 0, bestD = Infinity;
    homes.forEach(([hx, hy], idx) => { const d = (x - hx) ** 2 + (y - hy) ** 2 + (idx ? jitter : 0); if (d < bestD) { bestD = d; best = idx; } });
    tiles[i].c = tribes[best];
  }
  const want = n + Math.round(size * size / 40);
  for (let tries = 0; tries < 600 && s.mounds.length < n + want; tries++) {
    const x = 1 + Math.floor(r() * (size - 2)), y = 1 + Math.floor(r() * (size - 2));
    if (s.mounds.every((m) => dist(m.x, m.y, x, y) >= 3)) found(x, y, -1);
  }
  for (let tries = 0, left = Math.round(size * size / 50); tries < 400 && left > 0; tries++) { // ruins: something for whoever walks there first
    const t = tiles[Math.floor(r() * size * size)];
    if (t.t !== 'water' && t.own === undefined && t.m === undefined && !t.res && !t.ruin) { t.ruin = true; left--; }
  }
  return s;
}
/** Every mound can be walked to from the first capital without Climbing. */
function connected(s) {
  const seen = new Set([s.mounds[0].y * s.size + s.mounds[0].x]), q = [[s.mounds[0].x, s.mounds[0].y]];
  while (q.length) { const [x, y] = q.pop(); around(s, x, y, 1, (xx, yy, i) => { const t = s.tiles[i].t; if (!seen.has(i) && t !== 'water' && t !== 'rock') { seen.add(i); q.push([xx, yy]); } }); }
  return s.mounds.every((m) => seen.has(m.y * s.size + m.x));
}
export function newGame({ seed, tribes, size = tribes.length > 2 ? 15 : 11, win = 'score' }) {
  for (let k = 0; k < 50; k++) { const s = generate((seed + k) | 0, tribes, size, win); if (connected(s)) return s; }
  throw new Error('Colonia could not draw a map.');
}

// ---------------------------------------------------------------- what a unit can do
/** A trail, or a mound (every mound joins the trails that reach it). */
const paved = (t) => !!t && (t.road || t.m !== undefined);
/**
 * Tiles this unit can walk to this turn. Woods and rocks stop it; water never; rocks need Climbing; nobody walks into
 * the unknown. A step along a trail costs half. Stepping next to an enemy it can see ends the walk. A bug boards a
 * raft by stepping onto its own dock (that ends the walk), sails water from then on, and lands on any shore.
 */
export function reachable(s, u) {
  if (u.moved || u.chain || (u.acted && !u.esc)) return [];
  const seen = s.players[u.owner].seen, climb = has(s, u.owner, 'climb'), woodwise = perk(s, u.owner, 'woodwise'), afloat = !!u.raft;
  const foes = s.units.filter((v) => v.owner !== u.owner && (!seen || seen[v.y * s.size + v.x]));
  const start = u.y * s.size + u.x;
  const left = new Map([[start, statsOf(s, u).move * 2]]), prev = new Map(), q = [[u.x, u.y]], dests = []; // counted in half-steps
  while (q.length) {
    const [x, y] = q.shift(), fromIdx = y * s.size + x, m = left.get(fromIdx), from = s.tiles[fromIdx];
    if (m <= 0) continue;
    around(s, x, y, 1, (xx, yy, i) => {
      const t = s.tiles[i];
      if (!t || (seen && !seen[i]) || (t.t === 'rock' && !climb) || unitAt(s, xx, yy)) return;
      const wet = t.t === 'water';
      if (wet && !afloat && !(t.b === 'port' && landlord(s, u.owner, xx, yy))) return; // on foot, the only water is your own dock
      const trail = paved(from) && paved(t);
      const stop = wet !== afloat /* boarding, or landing */ || (!trail && ((t.t === 'forest' && !woodwise) || t.t === 'rock')) || foes.some((v) => dist(v.x, v.y, xx, yy) <= 1);
      const rest = stop ? 0 : Math.max(0, m - (trail ? 1 : 2));
      if (left.has(i) && left.get(i) >= rest) return;
      if (!left.has(i)) dests.push([xx, yy, i]);
      left.set(i, rest); prev.set(i, fromIdx); q.push([xx, yy]);
    });
  }
  return dests.map(([x, y, idx]) => {
    const path = [];
    for (let cur = idx; cur !== undefined && cur !== start; cur = prev.get(cur)) path.push([cur % s.size, Math.floor(cur / s.size)]);
    path.reverse();
    return { x, y, path };
  });
}
/** Enemy units this unit can hit from where it stands. */
export function targets(s, u) {
  const U = statsOf(s, u);
  if (u.acted || !U.atk || (u.moved && !skilled(s, u, 'dash'))) return [];
  const seen = s.players[u.owner].seen;
  return s.units.filter((v) => v.owner !== u.owner && dist(u.x, u.y, v.x, v.y) <= U.range && (!seen || seen[v.y * s.size + v.x]));
}
/** One blow, decided before it lands: what the defender loses and what it gives back if it lives and can reach. */
export function strike(s, a, d) {
  const A = statsOf(s, a), D = statsOf(s, d), t = s.tiles[d.y * s.size + d.x];
  const home = t.own !== undefined && s.mounds[t.own]?.owner === d.owner, inMound = t.m !== undefined && home;
  const far = dist(a.x, a.y, d.x, d.y) > 1, breach = skilled(s, a, 'breach');
  const edge = (skilled(s, a, 'brace') && D.move >= 3 ? 2 : 1) * (skilled(s, a, 'chase') && D.range > 1 ? 1.5 : 1);
  const cover = (far && skilled(s, d, 'shell') ? 1.5 : 1) * (inMound && breach ? 1 : inMound && s.mounds[t.m].wall ? 3
    : inMound || t.t === 'rock' || (home && perk(s, d.owner, 'homeguard')) || (t.t === 'forest' && perk(s, d.owner, 'woodwise')) || (skilled(s, d, 'dig') && !d.moved) ? 1.5 : 1);
  const af = A.atk * a.hp / maxHp(a), df = D.def * d.hp / maxHp(d) * cover;
  const dmg = Math.max(1, Math.round(af / (af + df) * A.atk * 4.5 * edge)) + (far && perk(s, a.owner, 'hotshot') ? 1 : 0);
  const back = dmg >= d.hp || dist(a.x, a.y, d.x, d.y) > D.range ? 0 : Math.round(df / (af + df) * D.def * 4.5);
  return { dmg, back };
}
/** true when this building can go on this tile, else why not. (Whose land and which tech are the caller's to check.) */
export function canBuild(s, x, y, what) {
  const B = BUILD[what], t = s.tiles[y * s.size + x];
  if (!B || !t || t.b || t.m !== undefined || t.t !== B.on || (t.res || undefined) !== B.res) return `${B?.name || 'That'} needs ${B?.res ? 'quartz' : `empty ${B?.on === 'forest' ? 'woods' : B?.on}`}.`;
  if ((B.near || B.one) && s.tiles.some((o) => o && o.own === t.own && o.b === what)) return 'This mound already has one.';
  if (!B.near) return true;
  let n = 0; around(s, x, y, 1, (_x, _y, i) => { if (s.tiles[i]?.b === B.near) n++; });
  return n ? true : `Put it beside a ${BUILD[B.near].name.toLowerCase()}.`;
}
/** A unit that began the turn on somebody else's mound can take it. */
export function canCapture(s, u) {
  const tile = s.tiles[u.y * s.size + u.x];
  const m = tile ? s.mounds[tile.m] : null;
  return !!m && m.owner !== u.owner && !u.moved && !u.acted;
}
/** How much HP Recover would restore for u right now. */
export const healAmount = (s, u) => Math.min(maxHp(u) - u.hp, landlord(s, u.owner, u.x, u.y) ? 4 : 2);
export const canHeal = (s, u) => !u.moved && !u.acted && !u.chain && u.hp < maxHp(u);

// ---------------------------------------------------------------- turns
function startTurn(s) {
  const p = s.up;
  s.players[p].sugar += income(s, p);
  for (const u of s.units) if (u.owner === p) { u.moved = false; u.acted = false; delete u.esc; delete u.chain; }
}
function settle(s) {
  for (const [p, P] of s.players.entries()) if (P.alive && !moundsOf(s, p).length) { P.alive = false; s.units = s.units.filter((u) => u.owner !== p); }
  const alive = s.players.flatMap((P, p) => (P.alive ? [p] : []));
  const caps = s.mounds.filter((m) => m && m.cap >= 0);
  const capHolder = caps.length && caps[0].owner >= 0 && caps.every((m) => m.owner === caps[0].owner) ? caps[0].owner : -1;
  if (alive.length <= 1) s.over = { winner: alive[0] ?? -1, reason: 'conquest' };
  else if (capHolder >= 0) s.over = { winner: capHolder, reason: 'conquest' };
  else if (s.win !== 'might' && s.turn > s.maxTurns) s.over = { winner: alive.reduce((a, b) => (score(s, b) > score(s, a) ? b : a)), reason: 'score' };
  return !!s.over;
}
function endTurn(s) {
  const p = s.up;
  for (const n of s.units) if (n.owner === p && skilled(s, n, 'mend')) for (const u of s.units) if (u !== n && u.owner === p && dist(u.x, u.y, n.x, n.y) <= 1) u.hp = Math.min(maxHp(u), u.hp + 3);
  for (const u of s.units) if (u.owner === p && !u.moved && !u.acted) u.hp = Math.min(maxHp(u), u.hp + (landlord(s, p, u.x, u.y) ? 4 : 2)); // a quiet turn heals
  if (settle(s)) return;
  let q = p; do { q = (q + 1) % s.players.length; if (q === 0) s.turn++; } while (!s.players[q].alive);
  s.up = q;
  if (!settle(s)) startTurn(s);
}
const feedMound = (m, pop) => { m.pop += pop; while (m.pop >= m.level + 1) { m.pop -= m.level + 1; m.level++; (m.picks ||= []).push(m.level); } };
export function syncAllLinks(s) {
  const evs = [];
  for (let q = 0; q < s.players.length; q++) {
    if (!s.players[q].alive) continue;
    const linked = connectedMounds(s, q), cap = s.mounds.find((m) => m && m.cap === q && m.owner === q);
    for (const [mi, m] of s.mounds.entries()) {
      if (!m || m.owner !== q || m.cap === q) continue;
      if (linked.has(mi)) {
        m.connected = true;
        if (!m.linked) { m.linked = true; feedMound(m, 1); if (cap) feedMound(cap, 1); evs.push({ k: 'link', p: q, x: m.x, y: m.y, ...(cap ? { cx: cap.x, cy: cap.y } : {}) }); }
      } else delete m.connected;
    }
  }
  return evs;
}
/** A player walks away (or is walked off by the clock): their mounds go wild, their bugs go home. */
export function forfeit(s, p) {
  if (s.over || !s.players[p].alive) return;
  for (const m of s.mounds) if (m.owner === p) m.owner = -1;
  settle(s);
  if (!s.over) syncAllLinks(s);
  if (!s.over && s.up === p) endTurn(s);
}

/** Do one thing as player p. Throws RuleError when it is not allowed; otherwise changes the state and returns what happened. */
export function apply(s, p, a) {
  if (s.over) fail('The game is over.');
  if (s.up !== p) fail('Not your go.');
  const P = s.players[p], k = a?.k, x = Number(a?.x), y = Number(a?.y);
  const mine = () => s.units.find((v) => v.id === Number(a.id) && v.owner === p) || fail('That is not your bug.');
  const pay = (n) => { if (P.sugar < n) fail('Not enough sugar.'); P.sugar -= n; };
  const feed = feedMound;
  const beside = (xx, yy, what) => { let n = 0; around(s, xx, yy, 1, (_x, _y, i) => { if (s.tiles[i].b === what) n++; }); return n; };
  const syncLinks = () => syncAllLinks(s);
  if (k === 'end') { endTurn(s); return [{ k, p }]; }
  if (k === 'move') {
    const u = mine(), dest = reachable(s, u).find((t) => t.x === x && t.y === y) || fail('It cannot walk there.');
    const sx = (x - y) - (u.x - u.y); if (sx !== 0) u.dir = sx > 0 ? 1 : -1;
    const ev = { k, p, id: u.id, type: u.type, fx: u.x, fy: u.y, x, y, path: dest.path };
    const t = s.tiles[y * s.size + x], beforeSeen = P.seen.slice(), evs = [ev];
    u.x = x; u.y = y; u.moved = true; delete u.esc;
    if (t.t === 'water') u.raft = true; else delete u.raft;
    look(s, u);
    const opened = [];
    for (let i = 0; i < P.seen.length; i++) if (!beforeSeen[i] && P.seen[i]) opened.push([i % s.size, Math.floor(i / s.size)]);
    if (opened.length) ev.opened = opened;
    if (t.ruin) { // whoever gets there first: sugar, the next tech, or old armour that makes a veteran
      delete t.ruin;
      const tech = Object.keys(TECHS).filter((n) => !P.techs.includes(n) && has(s, p, TECHS[n].needs)).sort((m, n) => TECHS[m].tier - TECHS[n].tier)[0];
      let reward = ['sugar', 'tech', 'vet'][Math.abs(s.seed + y * s.size + x) % 3];
      if ((reward === 'tech' && !tech) || (reward === 'vet' && (u.vet || !UNITS[u.type].atk || u.type === 'giant'))) reward = 'sugar';
      if (reward === 'sugar') P.sugar += RUIN_SUGAR; else if (reward === 'tech') P.techs.push(tech); else { u.vet = true; u.hp = maxHp(u); }
      const pool = RUIN_NOTES[reward], note = pool[Math.abs(s.seed + x * 13 + y * 7) % pool.length];
      evs.push({ k: 'ruin', p, x, y, reward, note, ...(reward === 'tech' ? { tech } : {}) });
    }
    evs.push(...syncLinks());
    return evs;
  }
  if (k === 'attack') {
    const u = mine(), d = targets(s, u).find((v) => v.x === x && v.y === y) || fail('Nothing to hit there.');
    const fx = u.x, fy = u.y, sx = (x - y) - (fx - fy); if (sx !== 0) u.dir = sx > 0 ? 1 : -1;
    if (s.players[d.owner]?.seen) s.players[d.owner].seen[fy * s.size + fx] = 1; // attacking out of fog reveals your square
    const { dmg, back } = strike(s, u, d), ev = { k, p, id: u.id, type: u.type, fx, fy, x, y, foe: d.owner, foeId: d.id, foeType: d.type, dmg, back };
    d.hp -= dmg; u.moved = u.acted = true;
    if (d.hp <= 0) {
      s.units.splice(s.units.indexOf(d), 1); ev.killed = true;
      if (statsOf(s, u).range === 1 && (s.tiles[y * s.size + x].t === 'water') === !!u.raft) { u.x = x; u.y = y; look(s, u); ev.took = true; } // a brawler takes the ground (not across a shoreline)
      u.kills = (u.kills || 0) + 1;
    } else {
      if (sx !== 0) d.dir = sx > 0 ? -1 : 1;
      if (back) { u.hp -= back; if (u.hp <= 0) { s.units.splice(s.units.indexOf(u), 1); ev.died = true; } }
    }
    if (!ev.died && skilled(s, u, 'splash')) {
      const sd = Math.max(1, Math.floor(dmg * 0.4)), splash = [];
      for (const v of s.units.filter((v) => v.owner !== p && v !== d && dist(v.x, v.y, x, y) <= 1)) {
        if (s.players[v.owner]?.seen) s.players[v.owner].seen[fy * s.size + fx] = 1;
        v.hp -= sd;
        const dead = v.hp <= 0;
        if (dead) { s.units.splice(s.units.indexOf(v), 1); u.kills = (u.kills || 0) + 1; }
        splash.push({ id: v.id, type: v.type, owner: v.owner, x: v.x, y: v.y, dmg: sd, killed: dead });
      }
      if (splash.length) ev.splash = splash;
    }
    if (!ev.died && !u.vet && (u.kills || 0) >= VET_KILLS && u.type !== 'giant') { u.vet = true; u.hp = maxHp(u); ev.vet = true; }
    if (!ev.died && ev.killed && skilled(s, u, 'persist')) {
      u.acted = false;
      if (targets(s, u).length) { u.moved = true; u.chain = true; ev.chain = true; }
      else { u.acted = true; delete u.chain; }
    } else delete u.chain;
    if (!ev.died && !u.chain && skilled(s, u, 'escape')) { u.moved = false; u.esc = true; }
    return [ev, ...syncLinks()];
  }
  if (k === 'heal') {
    const u = mine();
    if (!canHeal(s, u)) fail('That bug has already moved or is at full health.');
    const hp = healAmount(s, u);
    u.hp += hp; u.moved = u.acted = true;
    return [{ k, p, id: u.id, x: u.x, y: u.y, hp }];
  }
  if (k === 'capture') {
    const u = mine();
    if (!canCapture(s, u)) fail('A bug has to start its turn on the mound to take it.');
    const m = s.mounds[s.tiles[u.y * s.size + u.x].m], from = m.owner;
    m.owner = p; delete m.picks; delete m.linked; delete m.connected; u.moved = u.acted = true; reveal(s, p, m.x, m.y, 2);
    const evs = [{ k, p, x: m.x, y: m.y, from }];
    if (!settle(s)) evs.push(...syncLinks());
    return evs;
  }
  if (k === 'train') {
    const m = s.mounds[Number(a.mound)], U = UNITS[a.type];
    if (!m || m.owner !== p) fail('That is not your mound.');
    if (!U || U.tech === 'never' || !has(s, p, U.tech)) fail('You cannot train that yet.');
    if (unitAt(s, m.x, m.y)) fail('The mound is busy. Move the bug standing on it.');
    if (s.units.filter((v) => v.owner === p).length >= unitCap(s, p)) fail('Your mounds cannot feed another bug.');
    pay(unitCost(s, p, a.type));
    s.units.push({ id: s.nextId++, type: a.type, owner: p, x: m.x, y: m.y, hp: U.hp, moved: true, acted: true });
    return [{ k, p, id: s.nextId - 1, type: a.type, x: m.x, y: m.y }];
  }
  if (k === 'gather') {
    if (!inside(s, x, y)) fail('Nothing there.');
    const t = s.tiles[y * s.size + x], m = landlord(s, p, x, y) || fail('That is not your land.'), G = GATHER[t.res];
    if (!G || t.b) fail('Nothing to gather there.');
    if (!has(s, p, G.tech)) fail(`That needs ${TECHS[G.tech].name}.`);
    pay(G.cost); delete t.res;
    const prevLevel = m.level;
    feed(m, G.pop);
    return [{ k, p, x, y, mx: m.x, my: m.y, pop: G.pop, level: m.level, ...(m.level > prevLevel ? { grew: true } : {}) }];
  }
  if (k === 'build') {
    if (!inside(s, x, y)) fail('Nothing there.');
    const t = s.tiles[y * s.size + x], m = landlord(s, p, x, y) || fail('That is not your land.'), B = BUILD[a.what] || fail('Nothing like that to build.');
    if (!canUse(s, p, a.what)) fail(B.tribe ? 'Only another colony builds that.' : `That needs ${TECHS[B.tech].name}.`);
    if (canBuild(s, x, y, a.what) !== true) fail(canBuild(s, x, y, a.what));
    pay(B.cost); t.b = a.what; delete t.res;
    // what it feeds: itself, plus any booster beside it, or (a booster) everything of its kind beside it
    let pop = B.near ? B.per * beside(x, y, B.near) : B.pop;
    const prevLevel = m.level;
    feed(m, pop);
    if (!B.near) around(s, x, y, 1, (xx, yy, i) => { const nb = BUILD[s.tiles[i].b], lm = nb?.near === a.what ? landlord(s, p, xx, yy) : null; if (lm) { feed(lm, nb.per); pop += nb.per; } });
    return [{ k, p, what: a.what, x, y, mx: m.x, my: m.y, pop, level: m.level, ...(m.level > prevLevel ? { grew: true } : {}) }, ...(a.what === 'port' ? syncLinks() : [])];
  }
  if (k === 'road') {
    if (!inside(s, x, y)) fail('Nothing there.');
    const t = s.tiles[y * s.size + x], own = t.own === undefined ? null : s.mounds[t.own].owner;
    if (!has(s, p, ROAD.tech)) fail(`That needs ${TECHS[ROAD.tech].name}.`);
    if (!P.seen[y * s.size + x] || t.t === 'water' || t.t === 'rock' || t.road || t.m !== undefined) fail('No trail can go there.');
    if (own !== null && own !== p && own !== -1) fail('That is somebody else\'s land.');
    pay(ROAD.cost); t.road = true;
    return [{ k, p, x, y }, ...syncLinks()];
  }
  if (k === 'pick') {
    const m = s.mounds[Number(a.mound)];
    if (!m || m.owner !== p || !m.picks?.length) fail('Nothing to choose there.');
    const c = a.choice, mi = s.mounds.indexOf(m);
    if (!picksFor(m.picks[0]).includes(c)) fail('That is not on offer.');
    if (c === 'giant' && unitAt(s, m.x, m.y)) fail('The mound is busy. Move the bug standing on it.');
    m.picks.shift();
    if (c === 'shop') m.shop = 1;
    if (c === 'scout') reveal(s, p, m.x, m.y, 5);
    if (c === 'wall') m.wall = true;
    if (c === 'hoard') P.sugar += 5;
    if (c === 'borders') { claim(s, mi, 2); reveal(s, p, m.x, m.y, 3); }
    if (c === 'park') m.parks = (m.parks || 0) + 1;
    if (c === 'giant') s.units.push({ id: s.nextId++, type: 'giant', owner: p, x: m.x, y: m.y, hp: UNITS.giant.hp, moved: true, acted: true });
    if (c === 'grow') feed(m, 3);
    return [{ k, p, choice: c, x: m.x, y: m.y, ...(c === 'giant' ? { id: s.nextId - 1, type: 'giant' } : {}) }, ...(c === 'borders' || c === 'scout' ? syncLinks() : [])];
  }
  if (k === 'research') {
    const T = TECHS[a.tech];
    if (!T || P.techs.includes(a.tech)) fail('Nothing new to learn there.');
    if (!has(s, p, T.needs)) fail(`That needs ${TECHS[T.needs].name} first.`);
    pay(techCost(s, p, a.tech)); P.techs.push(a.tech);
    return [{ k, p, tech: a.tech }];
  }
  return fail('Unknown move.');
}

/** What player p may know: the tiles they have explored and whatever stands on them. Everything once the game is over. */
export function viewFor(s, p) {
  const seen = s.over ? null : s.players[p].seen, see = (x, y) => !seen || !!seen[y * s.size + x];
  return { size: s.size, nameSeed: s.nameSeed || 1, win: s.win || 'score', turn: s.turn, maxTurns: s.maxTurns, up: s.up, over: s.over,
    tiles: s.tiles.map((t, i) => (!seen || seen[i] ? (t.own !== undefined ? { ...t, owner: s.mounds[t.own]?.owner ?? -1 } : t) : null)),
    mounds: s.mounds.map((m) => (see(m.x, m.y) ? m : null)),
    units: s.units.filter((u) => see(u.x, u.y)).map((u) => (u.raft && s.players[u.owner].techs.includes('warship') ? { ...u, warship: true } : u)),
    players: s.players.map((P, i) => ({ tribe: P.tribe, alive: P.alive, score: score(s, i), ...(i === p ? { sugar: P.sugar, techs: P.techs, income: income(s, i), unitCap: unitCap(s, i) } : { techs: [] }) })) };
}
/** Did this event happen somewhere player p has explored? (Their own always count.) */
export function sawEvent(s, p, e) {
  if (e.p === p || e.foe === p || e.from === p || e.k === 'end' || e.k === 'left') return true;
  if (e.x === undefined) return false;
  const seen = s.players[p].seen, see = (x, y) => x !== undefined && y !== undefined && !!seen[y * s.size + x];
  if (e.k === 'attack') return see(e.fx, e.fy) || see(e.x, e.y) || !!(e.splash?.some((v) => see(v.x, v.y)));
  if (e.k === 'move') return see(e.fx, e.fy) || see(e.x, e.y) || !!(e.path?.some(([px, py]) => see(px, py)));
  if (e.k === 'link') return see(e.x, e.y) || see(e.cx, e.cy);
  return see(e.x, e.y) || see(e.fx, e.fy);
}
/** Strip unexplored fog coords and hidden identities from events so neither did nor news leaks fogged info. */
export function scrubEvent(s, p, e) {
  if (!e || s.over || !s.players[p]?.seen) return e;
  const seen = s.players[p].seen, vis = (x, y) => x !== undefined && y !== undefined && !!seen[y * s.size + x];
  if (e.p === p) {
    if (e.k === 'attack' && e.splash) {
      const sp = e.splash.filter((v) => vis(v.x, v.y));
      const copy = { ...e };
      if (sp.length) copy.splash = sp; else delete copy.splash;
      return copy;
    }
    return e;
  }
  const copy = { ...e }; delete copy.opened;
  if (copy.k === 'link') {
    const seeM = vis(copy.x, copy.y), seeC = vis(copy.cx, copy.cy);
    if (!seeM && !seeC) return null;
    if (!seeM) { copy.x = copy.cx; copy.y = copy.cy; delete copy.cx; delete copy.cy; }
    else if (!seeC) { delete copy.cx; delete copy.cy; }
    return copy;
  }
  if (copy.cx !== undefined && !vis(copy.cx, copy.cy)) { delete copy.cx; delete copy.cy; }
  if (copy.k === 'attack') {
    const seeFrom = vis(copy.fx, copy.fy), seeTo = vis(copy.x, copy.y);
    const sp = (copy.splash || []).filter((v) => vis(v.x, v.y));
    if (!seeFrom && !seeTo && !sp.length) return null;
    if (!seeFrom) { delete copy.fx; delete copy.fy; delete copy.id; delete copy.type; copy.p = -1; copy.fromFog = true; }
    if (!seeTo) { delete copy.x; delete copy.y; delete copy.foeId; delete copy.foeType; copy.foe = -1; copy.toFog = true; }
    if (sp.length) copy.splash = sp; else delete copy.splash;
    return copy;
  }
  if (copy.k === 'move') {
    const pts = [[copy.fx, copy.fy], ...(copy.path || [[copy.x, copy.y]])];
    const visPts = pts.filter(([px, py]) => vis(px, py));
    if (!visPts.length) return null;
    if (!vis(pts[0][0], pts[0][1])) copy.fromFog = true;
    if (!vis(pts[pts.length - 1][0], pts[pts.length - 1][1])) copy.toFog = true;
    copy.fx = visPts[0][0]; copy.fy = visPts[0][1];
    copy.x = visPts[visPts.length - 1][0]; copy.y = visPts[visPts.length - 1][1];
    copy.path = visPts.slice(1).length ? visPts.slice(1) : [[copy.x, copy.y]];
    return copy;
  }
  if ((copy.k === 'gather' || copy.k === 'build') && !vis(copy.mx, copy.my)) { copy.mx = copy.x; copy.my = copy.y; }
  if (copy.splash) copy.splash = copy.splash.filter((v) => vis(v.x, v.y));
  return copy;
}
