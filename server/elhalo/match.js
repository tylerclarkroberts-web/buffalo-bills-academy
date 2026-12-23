import { FREIGHT_LOADS, FREIGHT_ROUTES, trainCover, freightCeiling } from './map.js';
import { SnowTracks, winterFloor, dogFloor } from './winter.js';
// EL HALO horde match: one shared world, simulated here and streamed to every client (server/elhalo/index.js).
// The server owns the lobby, enemies (and their leaps), waves, the street dogs and the elote man, the supply truck, the jeep, grenades, rockets, needles, damage
// and points; clients own their own movement (checked here: speed, bounds, walls, falls) and send what they did
// (shots as rays, grenade throws, swings, holding ACTION). Free play: nothing in here knows about money.
import * as L from './rules.js';
import { arrival, floodHeight, surfaceAt, surfaceHit, tunnelFlow } from './flood.js';
import { CART, CALL_BOXES, stationState, cartDistance, parkedCart, railAt } from './minecart.js';
import { waterAt, creekX, creekWaterY, OPENINGS, BUILDINGS, ELOTE, START_BELL, aimingAtBell, collideJeep, jeepGround, BUFADORA, ENEMY_SPAWNS, ENEMY_TUNNELS, PLAYER_SPAWNS, STATIONS, OBSTACLES, FORT_ROUTES, TOWER, TOWER_STAIR, TOWER_ROUTE, FORT_BARRELS, CHOKE_SPOTS, fortRects, MAP, PLANT_ROOMS,
  buildingAt, onBuildingRoof, fortAt, onFortDeck, onFortStair, onTowerDeck, onTowerStair, terrain, groundAt, collide, stepBody, fortStairOnly, wallDist, insideSolid, segHitsRect, truckAt, TRUCK, trainRun, TRAIN_TAIL, TRUCK_SPEED, truckBody, truckTop, truckPush, trainPushJeep, AMMO_SPOTS, NADE_SPOTS, JEEP_SPAWN, LOCKER, CAMO_SPOT, OVERSHIELD_SPOT,
  SECRET, BLAST_DOORS, crossesArmor, VOIDS, PLANT, GATEHOUSE, CRACK, MINE_CRATES, mineRoomAt, ORBITAL_CONSOLE, ORBITAL, RADIO, RADIO_DOOR, inRadio, inOrbitalShelter, LEVER, MINIGUN, CREST, DAM, SPILL_SLAB, onMineRamp, crestPolar, onGunDeck, FLOOD, inVoid, voidFloor, pointInPoly, canyonSpanX, slideDam,
  inCanyon, clampInCanyon, canyonCollide, boundsCollide, RIDGE_FACE, overRidgeFace, outdoorClear, nearestOutdoor, sealIndoors, floorAt, mansionZone, MANSION_ROUTE, MANSION_BRIDGE } from './map.js';
import { KEY_HOOKS, POWER_GUNS, bunkerGoal } from './bunker.js';
import { canyonGoal, mineRoomGoal, westApproach } from './hordeRoutes.js';
import { dogsAt, eloteShout } from './critters.js';

const { MATCH, WEAPONS, ENEMIES, BUFADORA_RULES: BF } = L;
// Weapon deliveries always take the same Main Street route: La Misión then La Mansión.
const DELIVERY_ROUTE = 138;
const deliveryPlan = trainRun(DELIVERY_ROUTE);
if (deliveryPlan.calls.join() !== 'La Misión,La Mansión') throw new Error('Invalid winter train delivery route');
export const EYE = L.EYE;
const behindShutter = p => !SECRET.radioOpen && inRadio(p.x,p.y,p.z);
const P_RADIUS = 0.38, MAX_SPEED = 7.6, MOVE_SLACK = 1.3, LUNGE_SPEED = 24;
const TYPE_IDX = Object.fromEntries(L.ENEMY_TYPES.map((t, i) => [t, i]));
const atLocker = (p) => p.z - LOCKER.z < LOCKER.reach && p.z > LOCKER.z && p.x > LOCKER.slots[0] - 1 && p.x < LOCKER.slots.at(-1) + 1 && Math.abs(p.y - LOCKER.y) < 1.6;
const jeepSeats = { d:'driver', g:'gunner', p:'passenger' };
const jeepOrder = ['d','g','p'];
const gunSeat = (p) => p.seat === 'g' || p.seat === 'm'; // the jeep's turret, or LA ABUELA on the dam
const W_IDX = Object.fromEntries(L.WEAPON_IDS.map((t, i) => [t, i]));
const RIDGE_TOP = { x0: -Infinity, x1: RIDGE_FACE.x1, z0: -Infinity, z1: Infinity };
const STATE_IDX = { walk: 0, hit: 1, grab: 2, tackle: 3, shoot: 4, bless: 5, idle: 6, climb: 7, swoop: 8, wail: 9, windup: 10, leap: 11, slam: 12 };
const NADE_IDX = { frag: 0, sticky: 1 };
const r2 = (v) => Math.round(v * 100) / 100;
const r1 = (v) => Math.round(v * 10) / 10;
const finite = (...a) => a.every((v) => typeof v === 'number' && Number.isFinite(v));
const COLORS = 12;
const AROUND_OBS = [...OBSTACLES, ...MAP.circles.filter((c) => c.k !== 'cave_rock').map((c) => ({ x0: c.x - c.r, x1: c.x + c.r, z0: c.z - c.r, z1: c.z + c.r, rock: true }))];
const fwdOf = (yaw) => ({ x: -Math.sin(yaw), z: -Math.cos(yaw) });
const rightOf = (yaw) => ({ x: Math.cos(yaw), z: -Math.sin(yaw) });

// Position along either route, including the last flight to the crest.
// Compare elevation too, since the road passes over both stairwells.
function inWorks(p) {
  return p.z < -41 && p.y < CREST.y-.25 && (p.x>41 || (p.x>17 && p.z<-69 && p.y>7));
}
function passageIndex(p,passage) {
  // A gentle rail grade stays within a step of the road for several
  // metres. Hand off to crest navigation only after clearing the lip.
  if(passage===VOIDS[0] && p.x< -6 && p.z< -79 && onMineRamp(crestPolar(p.x,p.z)) && p.y<CREST.y-.001)
    return passage.segs.length-.5;
  if (p.y >= CREST.y-.25 && p.z < -67) return passage.segs.length;
  if(passage===PLANT ? !inWorks(p) : p.y<3 || (p.x>-32 && p.z>-74)) return -1;
  if (passage === VOIDS[0]) {
    const mr = mineRoomAt(p.x, p.z, p.y, 0.4);
    if (mr) return mr.room.seg + Math.max(0, Math.min(1, mr.v / mr.room.s.len));
  }
  // All three pump halls extend beyond the narrow stair centreline.
  // Losing the player at an outer wall sends pursuers back down the dam.
  const room=passage===PLANT && PLANT_ROOMS.find(r=>p.x>=r.x0 && p.x<=r.x1 &&
    p.z>=r.z0 && p.z<=r.z1 && p.y>=r.y-1.3 && p.y<=r.y+r.height);
  let best=room ? Infinity : 2.1, index=-1;
  for (const [i,s] of passage.segs.entries()) {
    if (room && s.room!==room) continue;
    const u = Math.max(0,Math.min(s.len,(p.x-s.ax)*s.tx+(p.z-s.az)*s.tz));
    const d = Math.hypot(p.x-s.ax-s.tx*u,p.z-s.az-s.tz*u,p.y-s.ay-(s.by-s.ay)*u/s.len);
    if (d < best) { best = d; index = i + u/s.len; }
  }
  return index;
}

// The crest road is clear all the way to the turret approach.
function crestGoal(e, target) {
  const entry = MINIGUN.approach;
  const from = crestPolar(e.x,e.z);
  const onPad = p => onGunDeck(p) && p.r < CREST.r0;
  const via = (x,z) => ({x,z,direct:false});
  const g=GATEHOUSE, s=g.door, z=(s.z0+s.z1)/2, base=18.2;
  const level=q=>q.y>=g.y-.5 && q.x>=g.x0+.7 ? 3 :
    q.x>=base+.55 && q.x<=g.x0+.7 && q.z>=s.z0 && q.z<=s.z1 && q.y>=CREST.y-.25 ? 2 :
    Math.abs(q.x-base)<.56 && q.z>s.z0+.18 && q.z<s.z1 && q.y>=CREST.y-.25 ? 1 : 0;
  const u=level(e),v=level(target);
  if (u>=2 || v>=2 || (u===1 && !onGunDeck(from))) {
    if(u===v) return {x:target.x,z:target.z,direct:true};
    if(u>v) return u===3 ? via(g.x0-.5,z) : u===2 ? via(base,z) : via(base,-80.5);
    if(!u && (Math.abs(e.x-base)>.41 || e.z<-81)) return via(base,-80.5);
    return u ? via(g.x0+1,z) : via(base,z);
  }
  const to = crestPolar(target.x,target.z);
  if (onPad(from) && !onGunDeck(to)) return via(entry.x,entry.z);
  // Follow the arc instead of aiming through the downstream parapet.
  if (Math.abs(from.a-to.a)>.23) {
    const a=from.a+.16*Math.sign(to.a-from.a), r=CREST.r0+2.2;
    return via(DAM.cx+r*Math.sin(a),DAM.cz-r*Math.cos(a));
  }
  if (onPad(to) && Math.abs(from.a-MINIGUN.a) > .022) return via(entry.x,entry.z);
  return { x:target.x,z:target.z,direct:true };
}

export class Match {
  ground(...args) { return winterFloor(this.winter, groundAt, ...args); }
  jeepFloor(...args) { return winterFloor(this.winter, jeepGround, ...args); }
  openLobby() {
    this.phase = 'lobby';
    this.winter = this.december();
    this.tracks = this.winter ? new SnowTracks() : null;
  }
  constructor({ december = () => false, rnd = Math.random, looks = null, onWaveClear = null, onPvpEnd = null, bestWave = null } = {}) {
    this.december = december; this.rnd = rnd; this.looks = looks; this.onWaveClear = onWaveClear; this.onPvpEnd = onPvpEnd; this.bestWave = bestWave; // looks: (playerId) => saved look array, or null
    this.diff = L.DEFAULT_DIFF;   // how hard the match bites; the host sets it in the lobby
    this.ff = false;              // friendly fire: off by default, so a stray grenade is not a friendship test
    this.mode = L.DEFAULT_MODE;   // HORDA, or one of the PvP modes (pvp.js); the host sets it in the lobby
    this.limits = { kills: L.PVP.kills.ffa[0], mins: L.PVP.mins[0] };
    this.players = new Map(); // id -> record (kept for the scoreboard until the match resets)
    this.reset(true);
  }
  // El Toro. The horde gets one at wave 15; NORTE VS SUR gets one per fort. Most of the horde code talks to `jeep`.
  get jeep() { return this.jeeps[0] || null; }
  set jeep(j) { this.jeeps = j ? [j] : []; }
  jeepOf(p) {
    if (!p) return null;
    if (p.jid) return this.jeeps.find((j) => j.id === p.jid) || null;
    return this.jeeps.find((j) => j.driver === p.id || j.gunner === p.id || j.passenger === p.id) || null;
  }
  isPvp() { return L.isPvpMode(this.mode); }
  pvpLive() { return this.isPvp() && (this.phase === 'break' || this.phase === 'pvp'); }

  // ---- lifecycle. idle (nobody) -> lobby (pick your look, get ready) -> break (countdown) -> wave -> truck -> break -> wave ...
  reset(hard = false) {
    this.winter = false; this.tracks = null;
    this.t = 0; this.phase = 'idle'; this.wave = 0; this.phaseUntil = 0; this.queue = []; this.spawnT = 0;
    this.enemies = []; this.notes = []; this.nades = []; this.shots = []; this.pickups = []; this.events = []; this.nextId = 1;
    this.idleT = 0; this.last = this.last || null;
    this.pendingFreight=null; this.freightWave=3; this.freightAt=Infinity;
    this.truck = null; this.truckBody = null; this.truckUsed = new Set(); this.jeeps = []; this.night = false; this.ammoT = 6; this.nadeT = 12; this.host = null; this.forceNight = null;
    this.teamScore = [0, 0]; this.endsAt = 0; this.pads = []; this.toroAt = []; this.pvpWin = null;
    this.bufNext = null; this.bfPh = 'idle'; this.bfUntil = 0;
    this.chile = null; this.chileAt = null; this.chileWave = 0;
    this.barrels = FORT_BARRELS.map((b) => ({ ...b, ready: true })); this.rollingBarrels = []; this.salsas = []; this.fires = []; this.acidPools = [];
    this.equips = [];
    this.camo = { up: true, at: 0, x: CAMO_SPOT.x, y: floorAt(CAMO_SPOT.x, CAMO_SPOT.z), z: CAMO_SPOT.z };
    this.overshield = { up: true, at: 0, x: OVERSHIELD_SPOT.x, y: floorAt(OVERSHIELD_SPOT.x, OVERSHIELD_SPOT.z), z: OVERSHIELD_SPOT.z };
    this.dogGiftT = 22 + this.rnd() * 14;
    this.lastWaveKiller = null;
    this.shutSecrets();
    if (hard) { this.players.clear(); this.mode = L.DEFAULT_MODE; return; }
    for (const [id, p] of this.players) { if (!p.joined) this.players.delete(id); else { this.paintTeam(p, true); this.freshStats(p); } }
    if (this.online().length) { this.openLobby(); this.pickHost(); }
  }
  baseShieldMax(p) { return L.SHIELD.max + (L.streakTier(p.streak)?.shieldBonus || 0); }
  syncShieldMax(p) { p.shMax = this.baseShieldMax(p) * (p.power?.id === 'gigante' ? L.CHILE.giganteVitals : 1); }
  freshStats(p) {
    Object.assign(p, { kills: 0, assists: 0, pvp: 0, deaths: 0, heads: 0, score: 0, pts: 500, ammo: 0, salsa: L.SALSA.start, ready: false, truckGot: -1, eloteAt: -Infinity, eloteWave: 0,
      revives: 0, revived: 0, melee: 0, chiles: 0, launches: 0, dmg: 0, alive: 0, traps: 0, streak: 0, downedWave: false, wvRevives: 0, wvTraps: 0, shMax: L.SHIELD.max, bestWave: this.bestWave?.(p.id) || 0,
      camoReveal: 0, equip: null, gains: { cash: 0, xp: 0, bugName: '', leveledUp: false, unlocked: [] },
      frags: 0, suicides: 0, betrayals: 0, toros: 0, roadkills: 0, kstreak: 0, bestStreak: 0, dry: 0, hitBy: {}, protectUntil: 0, killedBy: null, lastSpawn: null });
    p.act = p.actWas = p.actTap = false;
    p.prompt = null; p.codeAt = 0; p.launchAt = null; p.practiced = false;
    p.state = 'dead'; // a new match: back to the starting guns
    this.respawn(p);
  }
  online() { return [...this.players.values()].filter((p) => p.joined && p.online); }
  alive() { return [...this.players.values()].filter((p) => p.joined && p.online && p.state === 'alive'); }
  ev(...e) { this.events.push(e); }

  join(id, { name = 'Miner', nowMs = 0, look } = {}) {
    let p = this.players.get(id);
    if (!p) {
      if (this.online().length >= MATCH.maxPlayers) return { error: 'full' };
      const counts = new Int32Array(COLORS);
      for (const q of this.online()) counts[(q.ownColor ?? q.color) % COLORS]++;
      let color = 0;
      for (let i = 1; i < COLORS; i++) if (counts[i] < counts[color]) color = i;
      p = { id, name: String(name).slice(0, 18), color, joined: false, online: true, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, state: 'dead', P: L.createPlayer(),
        w: 'rifle', slots: [...L.START_WEAPONS], wv: 0, moving: 0, firing: 0, lastIn: nowMs, tokens: 3, act: false, actWas: false, rev: 0, revOf: null, prompt: null,
        hist: [], kills: 0, assists: 0, pvp: 0, deaths: 0, heads: 0, score: 0, pts: 500, ammo: 0, salsa: L.SALSA.start, eloteAt: -Infinity, eloteWave: 0, inputs: 0, inWin: 0, until: 0, offT: 0, corr: null, seq: 0,
        revives: 0, revived: 0, melee: 0, chiles: 0, launches: 0, dmg: 0, alive: 0, traps: 0, streak: 0, downedWave: false, wvRevives: 0, wvTraps: 0, shMax: L.SHIELD.max, bestWave: this.bestWave?.(id) || 0,
        camoReveal: 0, equip: null, gains: { cash: 0, xp: 0, bugName: '', leveledUp: false, unlocked: [] },
        ready: false, joinedAt: 0, seat: null, lungeMs: 0, airT: 0, groundY: 0, look: L.cleanLook(look ?? this.looks?.(id)), needles: null, truckGot: -1,
        team: -1, jid: null, frags: 0, suicides: 0, betrayals: 0, toros: 0, roadkills: 0, kstreak: 0, bestStreak: 0, dry: 0, hitBy: {}, protectUntil: 0, killedBy: null, lastSpawn: null };
      this.players.set(id, p);
      if (this.online().length > MATCH.maxPlayers) { this.players.delete(id); return { error: 'full' }; }
    } else {
      if (!p.joined && this.online().filter((q) => q !== p).length >= MATCH.maxPlayers) return { error: 'full' };
      p.name = String(name).slice(0, 18);
      if (look !== undefined) p.look = L.cleanLook(look);
      p.bestWave = Math.max(p.bestWave || 0, this.bestWave?.(id) || 0);
    }
    if (this.phase === 'idle') { this.openLobby(); this.wave = 0; }
    const was = p.joined;
    p.joined = true; p.online = true; p.offT = 0; p.lastIn = nowMs; p.tokens = 3;
    // a late arrival to NORTE VS SUR goes to whichever side is short
    if (!was && this.mode === 'teams' && this.pvpLive()) { p.team = L.smallerTeam(this.online().filter((q) => q !== p)); this.paintTeam(p); }
    if (!was) { p.joinedAt = this.t + this.nextId * 1e-6; p.ready = false; if (p.state !== 'downed' && p.state !== 'dead') this.respawn(p); else if (p.state === 'dead' && !(p.until > this.t)) this.respawn(p); this.ev('j', id, p.name); }
    this.pickHost();
    return { ok: true, player: p };
  }
  leave(id) {
    const p = this.players.get(id); if (!p || !p.joined) return;
    this.exitJeep(p); this.dropKey(p); p.joined = false; p.act = p.actTap = false; p.ready = false; this.ev('l', id); this.pickHost();
  }
  setOnline(id, on) {
    const p = this.players.get(id); if (!p) return;
    p.online = !!on; p.offT = 0; if (!on) { p.act = p.actTap = false; this.exitJeep(p); }
    this.pickHost();
  }
  pickHost() {
    const on = this.online().sort((a, b) => a.joinedAt - b.joinedAt);
    if (!on.some((p) => p.id === this.host)) this.host = on[0]?.id || null;
  }
  setLook(id, look) { const p = this.players.get(id); if (p) p.look = L.cleanLook(look); return p ? p.look : L.cleanLook(look); }
  // The lobby's two knobs. Only the host may turn them and only before the match starts.
  setDifficulty(id, diff) {
    if (this.phase !== 'lobby') return { error: 'the match already started', status: 409 };
    if (this.host && this.host !== id) return { error: 'only the host can change it', status: 403 };
    const d = L.DIFF_IDS.includes(diff) ? diff : L.DEFAULT_DIFF;
    if (d === this.diff) return { ok: true, diff: this.diff };
    this.diff = d;
    this.ev('df', d);
    return { ok: true, diff: d };
  }
  setFriendlyFire(id, on) {
    if (this.phase !== 'lobby') return { error: 'the match already started', status: 409 };
    if (this.host && this.host !== id) return { error: 'only the host can change it', status: 403 };
    const v = !!on;
    if (v === this.ff) return { ok: true, ff: this.ff };
    this.ff = v;
    this.ev('ff', v ? 1 : 0);
    return { ok: true, ff: this.ff };
  }
  // HORDA, TODOS CONTRA TODOS or NORTE VS SUR, with a kill limit and a clock for the PvP ones. Host only, lobby only.
  setMode(id, { mode, kills, mins } = {}) {
    if (this.phase !== 'lobby') return { error: 'the match already started', status: 409 };
    if (this.host !== id) return { error: 'only the host can change it', status: 403 };
    const m = mode === undefined ? this.mode : (L.MODE_IDS.includes(mode) ? mode : L.DEFAULT_MODE);
    const changed = m !== this.mode;
    this.mode = m;
    if (L.isPvpMode(m)) {
      const ks = L.PVP.kills[m];
      const k = Number(kills);
      this.limits.kills = ks.includes(k) ? k : (changed || !ks.includes(this.limits.kills) ? ks[0] : this.limits.kills);
      const mm = Number(mins);
      if (L.PVP.mins.includes(mm)) this.limits.mins = mm;
    }
    if (m !== 'teams') for (const p of this.players.values()) {
      p.team = -1;
      this.paintTeam(p, true);
    }
    this.ev('md', this.mode, this.limits.kills, this.limits.mins);
    return { ok: true, mode: this.mode, limits: { ...this.limits } };
  }
  // NORTE VS SUR: pick a side in the lobby (the start evens them out if it has to)
  setTeam(id, team) {
    const p = this.players.get(id);
    if (!p || !p.joined) return { error: 'not in the match' };
    if (this.phase !== 'lobby') return { error: 'the match already started', status: 409 };
    if (this.mode !== 'teams') return { error: 'no teams in this mode', status: 409 };
    p.team = team === 0 || team === 1 ? team : -1;
    this.ev('tm', id, p.team);
    return { ok: true, team: p.team };
  }
  // a team match wears its colours: blue for Norte, orange for Sur. Everyone gets their own colour back after.
  paintTeam(p, off = false) {
    if (p.ownColor === undefined) p.ownColor = p.color;
    p.color = !off && this.mode === 'teams' && (p.team === 0 || p.team === 1) ? L.TEAMS[p.team].color : p.ownColor;
  }
  // how many of them may press an attack at the same time
  get shooters() { return L.diffOf(this.diff).shooters; }

  // ---- the lobby: enter to walk/play around in the canyon; the host or the mission bell starts the waves
  setReady(id, on) {
    const p = this.players.get(id);
    if (!p || !p.joined) return { error: 'not in the match' };
    if (this.phase !== 'lobby') return { ok: true, phase: this.phase };
    p.ready = !!on;
    if (p.ready) {
      p.practiced = true;
      if (!this.jeep && this.toroAt[0] == null) this.spawnJeep();
    } else this.exitJeep(p,true);
    if (p.ready && p.state !== 'alive') this.respawn(p);
    this.ev('rd', id, p.ready ? 1 : 0);
    return { ok: true, phase: this.phase };
  }
  begin(id) {
    const p = this.players.get(id);
    if (!p || !p.joined) return { error: 'not in the match' };
    if (this.phase !== 'lobby') return { ok: true, phase: this.phase };
    if (this.host && this.host !== id) return { error: 'only the host can start it', status: 403 };
    this.countdown(); return { ok: true, phase: this.phase };
  }
  checkLobby() {
    // Entering free-roam (`ready`) lets players walk/practice until the host clicks Start or someone rings the bell.
  }
  countdown() {
    // End all practice rides before rebuilding the world. Respawn the crew
    // together so nobody is sealed behind a shutter or inside the mine crates.
    const practiced = [...this.players.values()].some(p => p.practiced || p.ready);
    this.shutSecrets(!practiced && this.phase === 'lobby');
    this.jeep = null; this.toroAt = [];
    this.pickups = []; this.rollingBarrels = []; this.salsas = []; this.fires = []; this.acidPools = [];
    for (const b of this.barrels) b.ready = true;
    this.pendingFreight=null; this.freightWave=3; this.freightAt=Infinity;
    this.phase = 'break'; this.wave = 0; this.phaseUntil = this.t + MATCH.lobbyCountdown;
    this.nades = []; this.shots = []; this.equips = [];
    this.camo = { up: true, at: 0, x: CAMO_SPOT.x, y: floorAt(CAMO_SPOT.x, CAMO_SPOT.z), z: CAMO_SPOT.z };
    this.overshield = { up: true, at: 0, x: OVERSHIELD_SPOT.x, y: floorAt(OVERSHIELD_SPOT.x, OVERSHIELD_SPOT.z), z: OVERSHIELD_SPOT.z };
    this.dogGiftT = 22 + this.rnd() * 14;
    this.bufNext = this.t + BF.period;
    this.bfPh = 'idle'; this.bfUntil = 0;
    if (this.isPvp()) { this.pvpCountdown(); this.ev('go'); return; }
    for (const p of this.players.values()) if (p.joined) {
      this.clearPower(p);
      p.prompt = null; p.codeAt = 0; p.launchAt = null; delete p.launched;
      if (p.practiced || p.ready || p.state !== 'alive') this.freshStats(p);
      p.practiced = false;
    }
    this.ev('go');
  }

  respawn(p) {
    if (this.pvpLive()) return this.pvpRespawn(p);
    const others = this.alive().filter((q) => q !== p);
    const far = PLAYER_SPAWNS.map(([x, z]) => {
      let ed = 99;
      for (const e of this.enemies) { const d = Math.hypot(e.x - x, e.z - z); if (d < ed) ed = d; }
      let pd = 99;
      for (const q of others) { const d = Math.hypot(q.x - x, q.z - z); if (d < pd) pd = d; }
      return { x, z, score: ed + Math.min(8, pd) * 0.6 };
    }).sort((a, b) => b.score - a.score);
    const pool = Math.min(far.length, Math.max(3, Math.min(6, others.length + 1)));
    const s = far[Math.floor(this.rnd() * pool)];
    this.exitJeep(p, true);
    p.x = s.x + (this.rnd() - 0.5) * 1.5; p.z = s.z + (this.rnd() - 0.5) * 1.5; p.y = this.ground(p.x, p.z, 50); p.groundY = p.y; p.airT = 0;
    p.yaw = Math.atan2(p.x, p.z); p.pitch = 0; // face down the canyon toward the middle
    if (!p.slots || p.state === 'dead' || !p.wv) { p.slots = [...L.START_WEAPONS]; p.w = p.slots[0]; p.wv = (p.wv || 0) + 1; }
    const nades = p.P?.nades; p.P = L.createPlayer(p.slots); if (nades && p.state === 'downed') p.P.nades = nades;
    p.state = 'alive'; p.until = 0; p.hist = []; p.rev = 0;
    this.flood?.submerged.delete(p.id);
    p.corr = [r2(p.x), r2(p.y), r2(p.z), r2(p.yaw)];
  }

  // ---- PvP (pvp.js). lobby -> break (a short countdown, nobody can be hurt) -> pvp (respawns, pads, El Toro) -> over
  pvpCountdown() {
    this.phaseUntil = this.t + L.PVP.countdown;
    this.teamScore = [0, 0]; this.pvpWin = null; this.endsAt = 0; this.pads = []; this.toroAt = [];
    this.jeeps = []; this.enemies = []; this.queue = []; this.notes = []; this.truck = null; this.truckBody = null; this.pickups = [];
    this.clearChile(true);
    const on = this.online();
    if (this.mode === 'teams') { const side = L.evenTeams(on); for (const p of on) { p.team = side.get(p.id); this.paintTeam(p); } }
    else for (const p of on) this.paintTeam(p, true);
    for (const p of on) {
      this.freshStats(p);
      p.salsa = 0;
      p.protectUntil = this.phaseUntil + L.PVP.protect;
    }
  }
  pvpRespawn(p) {
    const teams = this.mode === 'teams';
    const pts = teams ? L.PVP_SPAWNS.teams[p.team === 1 ? 1 : 0] : L.PVP_SPAWNS.ffa;
    const foes = this.alive().filter((q) => q !== p && !(teams && q.team === p.team));
    const eye = (x, z) => ({ x, y: this.ground(x, z, 50) + EYE, z });
    const i = L.pickSpawn(pts, foes, { rnd: this.rnd, last: p.lastSpawn, seen: (pt, f) => !this.segBlocked(eye(pt[0], pt[1]), { x: f.x, y: f.y + EYE, z: f.z }) });
    const [sx, sz] = pts[i];
    p.lastSpawn = i;
    this.exitJeep(p, true);
    if (p.power) this.clearPower(p);
    p.x = sx + (this.rnd() * 2 - 1) * L.PVP.spawnJitter;
    p.z = sz + (this.rnd() * 2 - 1) * L.PVP.spawnJitter;
    p.y = this.ground(p.x, p.z, 50); p.groundY = p.y; p.airT = 0; p.launched = false;
    p.yaw = Math.atan2(p.x, p.z); p.pitch = 0; // facing the middle of the canyon
    p.slots = [...L.START_WEAPONS]; p.w = p.slots[0]; p.wv = (p.wv || 0) + 1;
    p.P = L.createPlayer(p.slots);
    p.hpMax = L.HEALTH.max; p.streak = 0; this.syncShieldMax(p);
    p.state = 'alive'; p.until = 0; p.hist = []; p.rev = 0; p.hitBy = {};
    p.needles = null; p.beam = null;
    p.protectUntil = this.t + L.PVP.protect;
    this.flood?.submerged.delete(p.id);
    p.corr = [r2(p.x), r2(p.y), r2(p.z), r2(p.yaw)];
    this.ev('rs', p.id);
  }
  startPvp() {
    this.freightAt=this.t+40;
    this.phase = 'pvp'; this.wave = 0; this.endsAt = this.t + this.limits.mins * 60;
    this.pads = L.PVP_PADS.map((d) => ({ d, pk: null, at: this.t, warned: true, y: d.y !== undefined ? this.ground(d.x, d.z, d.y) : floorAt(d.x, d.z) }));
    const spots = L.TORO_SPAWNS[this.mode === 'teams' ? 'teams' : 'ffa'];
    this.jeeps = []; this.toroAt = spots.map(() => this.t);
    for (const b of this.barrels) { b.ready = true; b.backAt = 0; }
    this.chile = null; this.chileAt = null; this.ammoT = 6; this.nadeT = 12;
    this.ev('pvp0', this.mode, this.limits.kills, this.limits.mins);
    this.tickPads(); this.tickToros();
  }
  pvpTick() {
    const t = this.t;
    for (const p of this.online()) if (p.state === 'dead' && t >= p.until) this.respawn(p);
    this.tickPads();
    this.tickToros();
    for (const b of this.barrels) if (!b.ready && b.backAt && t >= b.backAt) { b.ready = true; b.backAt = 0; }
    const [c0, c1] = L.PVP.chile;
    if (!this.chile && this.chileAt == null) this.chileAt = t + c0 + this.rnd() * (c1 - c0);
    if (!this.chile && t >= this.chileAt) this.spawnChile(L.PVP.chiles[Math.floor(this.rnd() * L.PVP.chiles.length)]);
    const top = this.mode === 'teams' ? Math.max(...this.teamScore) : Math.max(0, ...this.online().map((p) => p.frags || 0));
    if (top >= this.limits.kills || t >= this.endsAt) this.endMatch();
  }
  // a pad's thing sits there until somebody takes it, then comes back `every` seconds later
  tickPads() {
    for (const pad of this.pads) {
      const d = pad.d;
      if (pad.pk) {
        if (!this.pickups.includes(pad.pk)) { pad.pk = null; pad.at = this.t + d.every; pad.warned = !d.power; }
        continue;
      }
      if (!pad.warned && this.t >= pad.at - L.PVP.toro.warn) { pad.warned = true; this.ev('pad', d.id, 0); }
      if (this.t < pad.at) continue;
      const k = { id: this.nextId++, kind: WEAPONS[d.item] ? 'weapon' : d.item, x: d.x, y: pad.y, z: d.z, life: Infinity, pad: d.id, at: this.t };
      if (k.kind === 'weapon') k.w = d.item;
      if (k.kind === 'equip') k.eq = L.EQUIP_IDS[Math.floor(this.rnd() * L.EQUIP_IDS.length)];
      this.pickups.push(k); pad.pk = k;
      if (d.power) this.ev('pad', d.id, 1);
    }
  }
  // Whoever put them down gets the kill; a fall, a geyser or the flood shortly after being shot goes to the shooter.
  // Nobody to credit: a suicide (a point off). A teammate (with friendly fire on): a betrayal (a point off them).
  pvpDeath(q, by, how, head) {
    const t = this.t, teams = this.mode === 'teams';
    let k = by && by.id && by !== q && this.players.has(by.id) ? by : null;
    if (!k) {
      let best = -Infinity;
      for (const [id, at] of Object.entries(q.hitBy || {})) if (id !== q.id && t - at <= L.PVP.credit && at > best && this.players.get(id)?.joined) { best = at; k = this.players.get(id); }
    }
    this.flood?.submerged.delete(q.id);
    this.exitJeep(q, true);
    this.dropGuns(q);
    q.state = 'dead'; q.deaths++; q.act = false; q.dry = (q.dry || 0) + 1;
    q.until = t + L.respawnSecs(q.dry);
    q.killedBy = k?.id || null;
    if ((q.kstreak || 0) >= 3) this.ev('st0', q.id, q.kstreak, k?.id ?? null);
    q.kstreak = 0;
    const traitor = k && teams && k.team === q.team;
    if (k && !traitor) {
      k.pvp++; k.frags = (k.frags || 0) + 1; k.dry = 0; k.score += MATCH.points.pvpKill; k.pts += MATCH.points.pvpKill;
      if (head) k.heads++;
      if (how === 'melee') k.melee = (k.melee || 0) + 1;
      if (how === 'jeep') k.roadkills = (k.roadkills || 0) + 1;
      if (teams) this.teamScore[k.team]++;
      k.kstreak = (k.kstreak || 0) + 1; k.bestStreak = Math.max(k.bestStreak || 0, k.kstreak);
      this.ev('pvp', k.id, q.id, how || 'gun');
      if (L.PVP.streaks.includes(k.kstreak)) this.ev('ks', k.id, k.kstreak);
    } else if (traitor) {
      k.frags = (k.frags || 0) - 1; k.betrayals = (k.betrayals || 0) + 1; this.teamScore[k.team]--;
      this.ev('pvp', k.id, q.id, 'traicion');
    } else {
      q.frags = (q.frags || 0) - 1; q.suicides = (q.suicides || 0) + 1;
      if (teams && (q.team === 0 || q.team === 1)) this.teamScore[q.team]--;
      this.ev('sui', q.id, how || '');
    }
    for (const [id, at] of Object.entries(q.hitBy || {})) {
      const a = this.players.get(id);
      if (!a || a === k || a === q || t - at > L.PVP.assist || (teams && a.team === q.team)) continue;
      a.assists = (a.assists || 0) + 1;
    }
    q.hitBy = {};
    this.ev('rip', q.id, Math.ceil(q.until - t));
  }
  // what they were carrying (past the starting guns) falls where they fell
  dropGuns(q) {
    let n = 0;
    for (const s of q.slots || []) {
      if (L.START_WEAPONS.includes(s) || !WEAPONS[s]) continue;
      const slot = q.P.weapons[s]; if (!slot) continue;
      const a = n++ * 2.1, x = q.x + Math.sin(a) * 0.5, z = q.z + Math.cos(a) * 0.5;
      this.spawnWeaponPickup(s, q, { ...slot }, { at: { x, z, y: this.ground(x, z, q.y + 0.6) } });
    }
  }

  // ---- input from one client. msg: { p:[x,y,z], yaw, pitch, w, act, veh:[x,y,z,yaw], ev:[...] }. Returns { ok } or { error }.
  input(id, msg, nowMs) {
    const p = this.players.get(id);
    if (!p || !p.joined) return { error: 'not in the match' };
    if (!msg || typeof msg !== 'object') return { error: 'bad input' };
    // rate limit: 30 messages a second, measured over a sliding one-second window
    if (nowMs - p.inWin >= 1000) { p.inWin = nowMs; p.inputs = 0; }
    if (++p.inputs > 30) return { error: 'slow down', status: 429 };
    const dtMs = Math.max(0, nowMs - p.lastIn); p.lastIn = nowMs; p.online = true; p.offT = 0;
    const dt = Math.min(1, dtMs / 1000);
    if (finite(msg.yaw)) p.yaw = ((msg.yaw % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
    if (finite(msg.pitch)) p.pitch = Math.max(-1.5, Math.min(1.5, msg.pitch));
    if (gunSeat(p)) p.w = 'torreta';
    else if (typeof msg.w === 'string' && (msg.wv === undefined || msg.wv === p.wv) && p.slots.includes(msg.w)) p.w = msg.w;
    if (!gunSeat(p) && p.w === 'torreta') p.w = p.slots[0];
    if ((!p.seat || p.seat === 'p') && p.state === 'alive' && (msg.wv === undefined || msg.wv === p.wv) && Array.isArray(msg.am) && msg.am.length === 2 && finite(msg.am[0], msg.am[1])) {
      const slot = p.P.weapons[p.w], curW = WEAPONS[p.w];
      // A beam has no reload. Its packet already includes the shot below,
      // so count it only once, on the authoritative firing event.
      if (slot && curW && !curW.mounted && curW.kind!=='beam' && !curW.heat) {
        const mag = Math.max(0, Math.min(curW.mag, Math.floor(msg.am[0])));
        const res = Math.max(0, Math.min((curW.reserve || 0) * 2, Math.floor(msg.am[1])));
        if (mag + res <= slot.mag + slot.reserve) { slot.mag = mag; slot.reserve = res; }
      }
    }
    // A press and release can arrive between ticks. Keep the tap, never the hold.
    if (msg.act && !p.act && p.state === 'alive' && (this.phase !== 'lobby' || p.ready)) p.actTap = true;
    p.act = !!msg.act;
    p.crouched = !!msg.crouch && !p.seat;
    // Cosmetic only. A delayed input cannot animate a replacement weapon.
    p.reloadStep = !p.seat && p.state==='alive' && msg.w===p.w && msg.wv===p.wv &&
      Number.isInteger(msg.rp) && msg.rp>0 && msg.rp<=L.RELOAD_STEPS ? msg.rp : 0;
    if (p.reloadStep) {
      p.reloadGun=p.w;
      p.reloadVersion=p.wv;
      p.reloadExpiry=this.t+.4;
    }
    const evs = Array.isArray(msg.ev) ? msg.ev.slice(0, 24) : [];
    // a lunge arrives with the first fast step: open the window before the move is checked
    if (!p.seat && p.state === 'alive' && WEAPONS[p.w]?.kind === 'melee' && evs.some((e) => Array.isArray(e) && e[0] === 'L')) p.lungeMs = nowMs + 700;
    if (p.seat) {
      if (p.seat === 'd' && Array.isArray(msg.veh) && msg.veh.length === 4 && finite(...msg.veh)) this.drive(p, msg.veh, dt);
      if (p.seat === 'g') {
        const j = this.jeepOf(p);
        // The gunner sees an interpolated chassis. Keep their aim relative to that pose.
        if (j) {
          if (finite(msg.traverse)) p.yaw = j.yaw + msg.traverse % (2*Math.PI);
          j.ty = p.yaw; j.tp = p.pitch;
        }
      }
    } else if (p.state === 'alive' && Array.isArray(msg.p) && msg.p.length === 3 && finite(...msg.p)) this.move(p, msg.p[0], msg.p[1], msg.p[2], dt, nowMs);
    else if (p.state !== 'alive' && Array.isArray(msg.p) && finite(...msg.p) && Math.hypot(msg.p[0] - p.x, msg.p[2] - p.z) > 0.6) p.corr = [r2(p.x), r2(p.y), r2(p.z)];
    // fire-rate bucket for the gun in hand (a burst counts as its three rounds; slow, heavy guns can't bank shots)
    const w = WEAPONS[p.w], rate = w.rate * (w.burst || 1), cap = rate >= 4 ? 3 : 1.25;
    if (p.tokW !== p.w) { // each gun keeps its own bucket, so swapping neither drains nor refills it
      p.tokBy = p.tokBy || {}; if (p.tokW) p.tokBy[p.tokW] = { v: p.tokens, t: this.t };
      const b = p.tokBy[p.w]; p.tokens = b ? Math.min(cap, b.v + (this.t - b.t) * rate * 1.15) : cap; p.tokW = p.w;
    }
    p.tokens = Math.min(cap, p.tokens + dt * rate * 1.15);
    for (const e of evs) {
      if (!Array.isArray(e) || p.state !== 'alive' || (this.phase === 'lobby' && !p.ready)) continue;
      if (e[0] === 's' && e.length >= 7 && finite(...e.slice(1, 7))) this.shot(p, { x: e[1], y: e[2], z: e[3] }, { x: e[4], y: e[5], z: e[6] }, e[7]);
      else if (e[0] === 'g' && e.length >= 4 && finite(...e.slice(1, 4)) && (!p.seat || p.seat === 'p')) this.throwNade(p, { x: e[1], y: e[2], z: e[3] }, e[4] === 'sticky' ? 'sticky' : 'frag');
      else if (e[0] === 'm' && (!p.seat || p.seat === 'p')) { if (e[1] === 'w' && WEAPONS[p.w].kind === 'melee') this.weaponMelee(p); else this.melee(p); }
      else if (e[0] === 'eq' && p.seat !== 'd') this.useEquip(p, e.slice(1, 4));
      else if (e[0] === 'seat' && !p.act && !p.actTap) this.switchSeat(p,e[1]);
      else if (e[0] === 'dk' && !p.seat) this.dropKey(p);
      else if (e[0] === 'd' && !p.seat) this.dropWeapon(p);
      else if (e[0] === 'bell' && this.phase === 'lobby') {
        const c = Math.cos(p.pitch);
        const ray = { x:-Math.sin(p.yaw)*c, y:Math.sin(p.pitch), z:-Math.cos(p.yaw)*c };
        const height = (p.crouched ? L.CROUCH_EYE : EYE) * (p.power?.id === 'gigante' ? L.CHILE.giganteScale : 1);
        if (aimingAtBell({ x:p.x, y:p.y + height, z:p.z }, ray)) { this.ev('bel', p.id); this.countdown(); }
      }
      else if (e[0] === 'code' && e[2] === 'orbital' && typeof e[1] === 'string') this.tryCode(p,e[1],'orbital');
    }
    if (this.phase === 'lobby' && p.ready) {
      const slot = p.P.weapons[p.w], cw = WEAPONS[p.w];
      if (slot && cw && cw.reserve && slot.reserve < cw.mag) slot.reserve = cw.reserve;
      if (p.P.nades.frag <= 0) p.P.nades.frag = L.GRENADES.start;
    }
    return { ok: true };
  }

  // the truck's top under you as your client drew it: anywhere from a tick ahead of ours to 0.3 s behind (the ping),
  // so a rider is never dropped off the mattress for lag
  nearbyTruck(x, z) {
    if (!this.truck || !this.truckBody || Math.hypot(x - this.truckBody.x, z - this.truckBody.z) > (this.truckBody.cars ? (this.truck.plan?.tail ?? TRAIN_TAIL) + 6 : 10)) return [];
    // A doorway has 88 cm of clearance after player radius. At 11 m/s
    // a tenth of a second can skip the entire opening between poses.
    const offsets=this.truckBody.cars ? [-.3,-.25,-.2,-.15,-.1,-.05,0,.05,.1] : [-.3,-.2,-.1,0,.1];
    return this.truck.poses ??= offsets.map(d => d ? truckBody(truckAt(this.truck.t + d, this.truck.plan!==TRUCK, this.truck.plan)) : this.truckBody);
  }
  move(p, x, y, z, dt, nowMs = 0) {
    // A late packet from the old position must preserve the new spawn's facing direction.
    const reject = () => { if (p.corr?.length !== 4) p.corr = [r2(p.x), r2(p.y), r2(p.z)]; };
    // A launched player may request a pose a few metres past the face (the geyser throws them);
    // we clamp them onto the rock rather than snapping them back mid-air. Anyone else that far
    // out is a teleport and gets rejected. The body never sits in the rock: see boundsCollide.
    const carved = inVoid(x, z, y); // in the passage, on the crest, in the bunker
    if (!carved && !inCanyon(x, z, p.launched ? -8 : -0.2)) return reject();
    const dist = Math.hypot(x - p.x, z - p.z);
    const boost = p.power?.id === 'schnuttin' ? L.CHILE.schnuttinSpeed : 1;
    const top = (nowMs < p.lungeMs ? LUNGE_SPEED : MAX_SPEED) * boost; // a sword or hammer lunge covers ground fast
    const tb = this.truckBody; // the truck carries its riders and shoves whoever it meets
    const poses = this.nearbyTruck(x, z); // judged by the truck the client saw (it lags ours, and swings its tail on a turn)
    // Only someone standing on the moving truck is carried by it, and only as far as it really moved since their last message.
    // Either end of the message counts, so a gap between messages never drops a rider who is still on the mattress.
    const onTruck = poses.some((b) => truckTop(b, p.x, p.z, p.y, 0.6) > -Infinity || truckTop(b, x, z, y, 0.6) > -Infinity);
    const ride = tb && !tb.stopped && onTruck ? TRUCK_SPEED * dt + 1 : 0;
    if (dist > top * Math.max(0.1, dt) + MOVE_SLACK + ride) return reject();
    const topAt = (x, z) => poses.reduce((h, b) => Math.max(h, truckTop(b, x, z, y, 0.6)), -Infinity);
    if(p.y+1.8<=freightCeiling(tb,p) && y+1.8>freightCeiling(tb,{x,y:p.y,z})+.02 && y>p.y) return reject();
    const g = Math.max(this.ground(x, z, y), topAt(x, z));
    // voidFloor already allows a step up. Extra slack here selects the landing above the stairs.
    if (y < (carved ? voidFloor(x, z, y) ?? terrain(x, z) : terrain(x, z)) - 0.6) return reject();
    // La Bufadora: a launched player is allowed to go very high and come down. No fall damage, and no 3s hover snap.
    // The jet clears the stair-only deck restriction. Physical walls still stop bodies.
    if (p.launched) {
      const q = { x: p.x, z: p.z };
      stepBody(q, x - p.x, z - p.z, P_RADIUS, y, 1.8);
      boundsCollide(q, P_RADIUS, y);
      if (Math.hypot(q.x - x, q.z - z) > 1e-4) { x = q.x; z = q.z; p.corr = [r2(x), r2(y), r2(z)]; }
      const g2 = this.ground(x, z, y);
      p.moving = dist > 0.03 ? 1 : 0; p.x = x; p.y = y; p.z = z;
      const air = y - g2;
      // A ground packet sent before the blast can arrive before the launch event reaches the client.
      if (air < 0.3 && (p.launchAt == null || this.t - p.launchAt >= .35)) { p.launched = false; p.groundY = y; p.airT = 0; }
      else p.airT = 0; // keep the launch until they land; the usual hover snap must not cancel it
      return;
    }
    // high above the ground is fine on the way DOWN (stepping or jumping off a roof deck: no fall damage, no snapping
    // back); going up is capped by a jump from the last place you stood
    const high = p.power?.id === 'schnuttin';
    if (y > Math.max(g + (high ? 9 : 2.9), p.groundY + (high ? 8 : 2.45))) return reject();
    if (y - p.y > (high ? 4 : 1.85) + 2.2 * Math.min(dt, 0.5)) return reject();
    // no walking through walls: check the path at shin, chest and head height, then sub-step the body
    if (dist > 0.05 && !carved && !inVoid(p.x, p.z, p.y)) { // through a way in, the body's push does the walls
      const d = { x: (x - p.x) / dist, y: 0, z: (z - p.z) / dist };
      for (const h of [0.55, 1.15, 1.72]) { const o = { x: p.x, y: Math.max(p.y, y) + h, z: p.z }; if (wallDist(o, d, dist + 0.1, true) < dist - 0.05) return reject(); }
    }
    const bulky = p.power?.id === 'gigante';
    const rad = bulky ? P_RADIUS * L.CHILE.giganteRadius : P_RADIUS;
    const tall = bulky ? L.CHILE.giganteHeight : 1.8;
    const q = { x: p.x, z: p.z };
    slideDam(q,rad,p.y,y);
    stepBody(q, x - q.x, z - q.z, rad * 0.85, y, tall);
    if (bulky) sealIndoors(q, rad, y, tall); // the whole building is solid: a giant never walks in and gets stuck
    fortStairOnly(q, p.x, p.z, p.y, rad, y);
    boundsCollide(q, rad, y); // full radius, respecting the same open tunnels as stepBody
    // Only correct penetration when even the lagged truck positions agree.
    if (poses.length && poses.every(b => truckPush(b, { ...q }, rad, y, tall))) {
      truckPush(tb, q, rad, y, tall);
      collide(q, rad, y, tall);
    }
    const pushed = Math.hypot(q.x - x, q.z - z);
    if (pushed > 1.2) return reject();
    // Inputs round each axis to centimetres. Keep the collision result on
    // the server, but don't rewind a moving client for rounding at a curve.
    if (pushed > 1e-4) { x = q.x; z = q.z; }
    if (pushed > .008) p.corr = [r2(x), r2(y), r2(z)];
    const gNow = Math.max(this.ground(x, z, y), topAt(x, z));
    if (this.winter && y < gNow - .02 && gNow === waterAt(x,z)) {
      y = gNow;
      p.corr = [r2(x),r2(y),r2(z)];
    }
    p.moving = dist > 0.03 ? 1 : 0; p.x = x; p.y = y; p.z = z;
    const air = y - gNow;
    if (air >= 0.25) p.airT += dt;
    if (air < 0.25 || p.airT > 3) {
      if (p.airT > 3) { p.y = gNow; p.corr = [r2(p.x), r2(p.y), r2(p.z)]; } // nobody hovers
      // groundY stays at the takeoff point in flight, but follows the stairs on foot.
      if (p.groundY >= SPILL_SLAB.y - .25 && p.y < CREST.y - 6 && pointInPoly(x, z)) {
        this.breakShield(p);
        const water = surfaceAt(x,z,this.flood ? this.t-this.flood.at : -1);
        if (water !== null && p.y <= water + .15) this.ev('plunge', r2(x), r2(water), r2(z));
      }
      p.groundY = p.y; p.airT = 0;
    }
  }

  // ---- the jeep (wave 15+, or one per fort in NORTE VS SUR): the driver's client drives it like its own feet, the server checks the moves
  spawnJeep(spot = JEEP_SPAWN, { team = -1, idx = 0 } = {}) {
    const y = this.ground(spot.x, spot.z, 50);
    const j = { id: this.nextId++, idx, team, x: spot.x, y, z: spot.z, yaw: spot.yaw, spd: 0, driver: null, gunner: null, passenger: null, ty: 0, tp: 0, corr: null,
      hp: L.PVP.toro.hp, tires: Array(4).fill(L.PVP.toro.tireHp), flats: 0, idleT: 0, dead: false, home: { x: spot.x, z: spot.z, yaw: spot.yaw } };
    this.jeeps = [...this.jeeps.filter((q) => q.idx !== idx), j].sort((a, b) => a.idx - b.idx);
    this.ev('jp', j.id, team);
    return j;
  }
  seatPos(seat, j = this.jeep) {
    const f = fwdOf(j.yaw), r = rightOf(j.yaw);
    if (seat === 'd') return { x: j.x + f.x * 0.25 - r.x * 0.45, y: j.y - 0.25, z: j.z + f.z * 0.25 - r.z * 0.45 };
    if (seat === 'p') return { x: j.x + f.x * 0.25 + r.x * 0.45, y: j.y + 0.15, z: j.z + f.z * 0.25 + r.z * 0.45 };
    return { x: j.x - f.x * 1.15, y: j.y + 0.85, z: j.z - f.z * 1.15 };
  }
  // the nearest El Toro you could get into from here
  nearJeep(p) {
    let best = null, bd = MATCH.jeep.enter;
    for (const j of this.jeeps) {
      if (j.dead || (j.driver && j.gunner && j.passenger) || Math.abs(j.y - p.y) >= 2) continue;
      const d = Math.hypot(j.x - p.x, j.z - p.z); if (d < bd) { bd = d; best = j; }
    }
    return best;
  }
  availableSeat(p,j=this.jeepOf(p)) {
    if (!j || j.dead) return null;
    if (p.seat) {
      const here=jeepOrder.indexOf(p.seat);
      if (here<0 || j[jeepSeats[p.seat]]!==p.id) return null;
      for (const offset of [1,2]) {
        const next=jeepOrder[(here+offset)%3];
        if (!j[jeepSeats[next]]) return next;
      }
      return null;
    }
    // The tailgate boards the gun even when the cab is empty.
    const dx=p.x-j.x, dz=p.z-j.z;
    if (!j.gunner && Math.hypot(dx,dz)<MATCH.jeep.enter && dx*Math.sin(j.yaw)+dz*Math.cos(j.yaw)>1.15) return 'g';
    return jeepOrder.find(seat=>!j[jeepSeats[seat]]) || null;
  }
  occupySeat(p,seat,j) {
    p.jid=j.id; j.idleT=0;
    j[jeepSeats[seat]]=p.id;
    if (seat==='g') {
      p.w='torreta'; p.P.weapons.torreta=L.loadout('torreta');
      j.ty=p.yaw=j.yaw; j.tp=p.pitch=0;
    }
    p.seat=seat; Object.assign(p,this.seatPos(seat,j)); p.hist=[];
    p.prompt=null;
    this.ev('je',p.id,seat,j.id);
  }
  releaseSeat(p,j) {
    p.jid=null;
    if (j.driver===p.id) { j.driver=null; j.spd=0; j.corr=null; }
    if (j.gunner===p.id) { j.gunner=null; j.ty=j.yaw; j.tp=0; }
    if (j.passenger===p.id) j.passenger=null;
    delete p.P.weapons.torreta;
    if (p.w==='torreta') p.w=p.slots[0];
  }
  enterJeep(p, j=this.nearJeep(p)||this.jeep) {
    if (p.seat) return false;
    const seat=this.availableSeat(p,j);
    if (!seat) return false;
    this.occupySeat(p,seat,j);
    return true;
  }
  switchSeat(p,next) {
    // Recheck the requested seat at input time. A late packet must never
    // displace another rider or move the sender to a different seat.
    if (!p.seat || !next || p.seatReady>this.t || this.availableSeat(p)!==next) return;
    const j=this.jeepOf(p); this.releaseSeat(p,j);
    this.occupySeat(p,next,j);
    p.seatReady=this.t+.35;
  }
  exitJeep(p, quiet = false) {
    if (p.seat === 'c') {
      const q = railAt(this.cart.d);
      this.cart.rider = null; p.seat = null;
      // Step clear of the buffer at either platform, facing the way out.
      const offset = this.cart.dir ? 0 : (this.cart.d === CART.top ? 1.5 : -1.5);
      p.x = q.x + q.tx*offset; p.z = q.z + q.tz*offset;
      if (!this.cart.dir && this.cart.d === CART.top) {
        // Step onto the platform beside the car, clear of the closed stair door.
        p.x = q.x+.36; p.z = VOIDS[0].segs.at(-1).az;
      }
      if (!this.cart.dir && this.cart.d === CART.bottom && !SECRET.crack) p.x = q.x-1.5;
      p.groundY = p.y = this.ground(p.x, p.z, q.y); p.airT = 0; p.hist = [];
      p.corr = [r2(p.x), r2(p.y), r2(p.z)];
      return;
    }
    if (p.seat === 'm') { // off LA ABUELA, standing where you stood
      if (this.abuela === p.id) this.abuela = null;
      delete p.P.weapons.torreta; if (p.w === 'torreta') p.w = p.slots[0];
      p.seat = null; p.x = MINIGUN.sx; p.z = MINIGUN.sz; p.y = MINIGUN.y; p.groundY = p.y; p.airT = 0; p.hist = [];
      p.corr = [r2(p.x), r2(p.y), r2(p.z)];
      if (!quiet) this.ev('jx', p.id);
      return;
    }
    const j = this.jeepOf(p) || this.jeep; if (!p.seat || !j) { p.seat = null; p.jid = null; return; }
    this.releaseSeat(p,j);
    const r = rightOf(j.yaw), side = p.seat === 'd' ? -1 : 1, fy = this.ground(j.x, j.z, j.y + 1);
    let spot = null;
    for (const s of [side, -side]) {
      const q = { x: j.x, z: j.z };
      stepBody(q, r.x * 2.2 * s, r.z * 2.2 * s, P_RADIUS, fy, 1.8);
      const qy = this.ground(q.x, q.z, j.y + 1);
      if (Math.hypot(q.x - j.x, q.z - j.z) >= 1.1 && !insideSolid({ x: q.x, y: qy + 0.5, z: q.z })) { spot = q; break; }
    }
    if (!spot) spot = { x: j.x, z: j.z };
    p.seat = null; p.x = spot.x; p.z = spot.z; p.y = this.ground(p.x, p.z, j.y + 1); p.groundY = p.y; p.airT = 0; p.hist = [];
    p.corr = [r2(p.x), r2(p.y), r2(p.z)];
    if (!quiet) this.ev('jx', p.id);
  }
  turnJeep(j, yaw) {
    const delta = yaw - j.yaw;
    j.yaw = yaw;
    j.ty = j.gunner ? j.ty + delta : yaw;
    const gunner = this.players.get(j.gunner);
    if (gunner) gunner.yaw = j.ty;
  }
  drive(p, [x, y, z, yaw], dt) {
    const j = this.jeepOf(p); if (!j || j.dead || j.driver !== p.id) return;
    const reject = () => { j.corr = [r2(j.x), r2(j.y), r2(j.z), r2(j.yaw)]; };
    if (j.blowVy != null) return;
    if (!inCanyon(x, z, -0.5)) return reject();
    const dist = Math.hypot(x - j.x, z - j.z);
    if (dist > MATCH.jeep.maxSpeed * L.toroGrip(j.flats) * Math.max(0.1, dt) + 1.5) return reject();
    const g = this.jeepFloor(x, z, j.y + 0.6);
    if (Math.abs(y - g) > 1.2) return reject();
    const q = { x, z }; collideJeep(q, g);
    canyonCollide(q, 1.0);
    const shoved = Math.hypot(q.x - x, q.z - z);
    if (shoved > 0.35) {
      // ramming the canyon face: park on the clamped pose rather than sinking into the rock
      if (shoved < 2 && inCanyon(q.x, q.z, 0.9)) { j.x = q.x; j.z = q.z; j.y = this.jeepFloor(q.x, q.z, j.y + 0.6); this.turnJeep(j, yaw); j.spd *= 0.4; j.corr = [r2(j.x), r2(j.y), r2(j.z), r2(j.yaw)]; return; }
      return reject();
    }
    if (shoved > 1e-4) { x = q.x; z = q.z; j.corr = [r2(x), r2(g), r2(z), r2(yaw)]; }
    j.spd = j.spd * 0.5 + (dist / Math.max(0.05, dt)) * 0.5;
    j.x = x; j.y = g; j.z = z; this.turnJeep(j, yaw);
  }

  // ---- El Toro: it can be shot up, blown up, and comes back to its spot a minute later
  // where a ray (origin o, unit d) first meets a Toro's body (an oriented box), or Infinity
  rayJeep(j, o, d, hit = {}) {
    const B = L.PVP.toro.box, c = Math.cos(j.yaw), s = Math.sin(j.yaw);
    const lx = o.x - j.x, lz = o.z - j.z;
    const ro = { x: lx * c - lz * s, y: o.y - j.y, z: lx * s + lz * c }, rd = { x: d.x * c - d.z * s, y: d.y, z: d.x * s + d.z * c };
    const box = (x,z,w,l,bottom,top) => {
      let t0 = 0, t1 = Infinity;
      for (const [a, lo, hi] of [['x', x-w, x+w], ['y', bottom, top], ['z', z-l, z+l]]) {
        if (Math.abs(rd[a]) < 1e-9) { if (ro[a] < lo || ro[a] > hi) return Infinity; continue; }
        let ta = (lo - ro[a]) / rd[a], tb = (hi - ro[a]) / rd[a]; if (ta > tb) [ta, tb] = [tb, ta];
        t0 = Math.max(t0, ta); t1 = Math.min(t1, tb); if (t0 > t1) return Infinity;
      }
      return t0;
    };
    let t = box(0,0,B.hw,B.hl,B.y0,B.y1);
    // Same order as the four wheel IDs in makeJeep. Only exposed rubber counts.
    for (let i=0; i<4; i++) {
      const wheel = box(i%2 ? 1 : -1, i<2 ? -1.25 : 1.25, .19,.5,0,1);
      if (wheel < t) { t = wheel; hit.tire = i; }
    }
    return t;
  }
  jeepAt(x, y, z) { return this.jeeps.find((j) => !j.dead && this.rayJeep(j, { x, y, z }, { x: 0, y: -1, z: 0 }) === 0) || null; }
  hurtJeep(j, dmg, by, how, from = null, tire, weapon = by?.w) {
    if (!j || j.dead || dmg <= 0) return;
    const riders = [j.driver, j.gunner, j.passenger].map((id) => id && this.players.get(id)).filter(Boolean);
    if (by && this.mode === 'teams' && !this.ff) { // your own side's Toro (or one only your side is riding) shrugs it off
      const ours = riders.length ? riders.every((r) => r.team === by.team) : j.team === by.team;
      if (ours) return;
    }
    const T = L.PVP.toro;
    const bullet = how === 'gun' || how === 'head';
    let type = bullet && T.heavy.includes(weapon) ? 'heavy' : how;
    if (tire != null && j.tires[tire] > 0) {
      j.tires[tire] -= dmg;
      if (j.tires[tire] <= 0) j.flats |= 1 << tire;
      type = 'tire';
    }
    j.hp -= dmg * (T.take[type] ?? 1);
    if (by?.id) this.ev('hm', by.id, 0, 0);
    if (bullet && tire == null) for (const r of riders) if (r.seat !== 'g') this.hurtPlayer(r, dmg * 0.25, from, by, how); // a few rounds get through the doors
    if (j.hp <= 0) this.wreckToro(j, by);
  }
  wreckToro(j, by) {
    const T = L.PVP.toro;
    j.dead = true; j.hp = 0; j.spd = 0; j.wreckUntil = this.t + T.wreck;
    for (const id of [j.driver, j.gunner, j.passenger]) { const r = id && this.players.get(id); if (r) this.exitJeep(r, true); }
    if (by && this.players.has(by.id)) by.toros = (by.toros || 0) + 1;
    this.ev('tx', j.id, by?.id ?? null, r2(j.x), r2(j.y), r2(j.z));
    this.blast({ x: j.x, y: j.y + 0.8, z: j.z }, T.blastRadius, T.blastDamage, by && this.players.has(by.id) ? by : null, 'rocket', 'grenade', 0.5, L.SHOVE.rocket);
    this.toroAt[j.idx] = this.t + T.respawn; (this.toroWarn ||= [])[j.idx] = false;
  }
  // wrecks clear away, and a fresh Toro turns up at its spot (with a warning first)
  tickToros() {
    const spots = this.phase === 'pvp' ? L.TORO_SPAWNS[this.mode === 'teams' ? 'teams' : 'ffa'] : [JEEP_SPAWN];
    this.toroWarn ||= [];
    this.jeeps = this.jeeps.filter((j) => !(j.dead && this.t >= j.wreckUntil));
    spots.forEach((spot, i) => {
      if (this.jeeps.some((j) => j.idx === i) || this.toroAt[i] == null) return;
      if (!this.toroWarn[i] && this.t >= this.toroAt[i] - L.PVP.toro.warn && this.t < this.toroAt[i]) { this.toroWarn[i] = true; this.ev('tw', i, spot.team); }
      if (this.t >= this.toroAt[i]) { this.spawnJeep(spot, { team: spot.team, idx: i }); this.toroAt[i] = null; this.toroWarn[i] = false; }
    });
  }

  // ---- combat
  // every enemy and player the ray crosses before a wall, nearest first; head = the head sphere took the hit
  shotDistance(o,d,range,noGround=false) {
    return Math.min(wallDist(o,d,range,noGround),trainCover(this.truckBody,o,d));
  }
  castRay(p, o, d, maxD = 140) {
    let wd = this.shotDistance(o, d, maxD);
    for (const f of this.equips) {
      if (f.kind !== 'burbuja') continue;
      const r = L.EQUIP.burbuja.radius, c = { x: f.x, y: f.y + 0.6, z: f.z };
      // raySphere answers 0 for a ray that starts inside the dome, so a shot from within it is stopped at once.
      const tEnter = L.raySphere(o, d, c, r);
      if (tEnter < wd) wd = tEnter;
    }
    const hits = [];
    for (const e of this.enemies) {
      if (e.dead) continue;
      let best = Infinity, head = false;
      const eH = e.st.height * 0.5, eR = e.st.radius * 1.4, hPad = 0.45 + e.st.head.f * 1.4;
      const testEnemyPose = (hx, hy, hz, hyaw) => {
        const lift = this.lift(e, hy);
        const tb = L.raySphere(o, d, { x: hx, y: lift + eH, z: hz }, eR);
        const hd = L.headOf(e.type, hx, lift, hz, hyaw); const th = L.raySphere(o, d, hd, hd.r);
        // a head that sticks out in front (chupacabras, nahual wolves) can still be tagged from behind, over the back
        const isHead = th < Infinity && th <= tb + hPad, t = isHead ? th : Math.min(tb, th);
        if (t < best) { best = t; head = isHead; }
      };
      testEnemyPose(e.x, e.y, e.z, e.yaw);
      for (let i = 0; i < e.hist.length; i++) { const h = e.hist[i]; testEnemyPose(h[0], h[1], h[2], h[3]); }
      if (best < wd) hits.push({ t: best, e, head });
    }
    for (const q of this.players.values()) {
      if (q === p || !q.joined || !q.online || q.state !== 'alive') continue;
      let best = Infinity, head = false;
      const testPlayerPose = (hx, hy, hz) => {
        const tb = L.raySphere(o, d, { x: hx, y: hy + 1.0, z: hz }, 0.52), th = L.raySphere(o, d, { x: hx, y: hy + 1.62, z: hz }, 0.27);
        const isHead = th < Infinity && th <= tb + 0.45, t = Math.min(tb, th);
        if (t < best) { best = t; head = isHead; }
      };
      testPlayerPose(q.x, q.y, q.z);
      for (let i = 0; i < q.hist.length; i++) { const h = q.hist[i]; testPlayerPose(h[0], h[1], h[2]); }
      if (best < wd) hits.push({ t: best, q, head });
    }
    for (const j of this.jeeps) {
      if (j.dead || (p?.jid && p.jid === j.id)) continue;
      const hit = {};
      const t = this.rayJeep(j, o, d, hit);
      if (t < wd && t > 0) hits.push({ t, j, tire: hit.tire, head: false });
    }
    hits.sort((a, b) => a.t - b.t);
    return { hits, wall: wd };
  }
  lift(e, y = e.y) { return y + (e.st.float || 0); }
  // Where a shot or nade should start. A tight 2m muzzle check was dropping fire after a rejected
  // move, a stair/roof desync, a Bufadora launch, or a laggy jeep seat — the tracer might still
  // draw on the client, but the server never applied damage. Accept a plausible client origin;
  // if it is inside a wall or wildly far, fire from the server eye instead of silently eating it.
  aimOrigin(p, o, d) {
    if (p.seat === 'm') return { x: MINIGUN.x, y: MINIGUN.y + EYE, z: MINIGUN.z };
    const eye = { x: p.x, y: p.y + EYE, z: p.z };
    if (!o || !finite(o.x, o.y, o.z)) return eye;
    const off = Math.hypot(o.x - eye.x, o.y - eye.y, o.z - eye.z);
    const maxOff = (p.launched || p.seat) ? 32 : 12;
    let src = off <= maxOff ? { x: o.x, y: o.y, z: o.z } : eye;
    const clipped = (q) => insideSolid(q) || wallDist(q, d, 0.3, true) <= 0.02;
    if (clipped(src)) {
      const dx = eye.x - src.x, dy = eye.y - src.y, dz = eye.z - src.z, len = Math.hypot(dx, dy, dz);
      if (len > 1e-6) {
        for (let i = 1; i <= 8; i++) {
          const k = i / 8, q = { x: src.x + dx * k, y: src.y + dy * k, z: src.z + dz * k };
          if (!clipped(q)) { src = q; break; }
        }
      }
      if (clipped(src)) src = { ...eye };
      if (clipped(src)) src = { x: eye.x + d.x * 0.45, y: eye.y + d.y * 0.45, z: eye.z + d.z * 0.45 };
    }
    return crossesArmor(eye,src) ? eye : src;
  }
  shot(p, o, d, meta = null) {
    const len = Math.hypot(d.x, d.y, d.z); if (len < 0.5 || len > 1.5) return;
    d = { x: d.x / len, y: d.y / len, z: d.z / len };
    o = this.aimOrigin(p, o, d);
    if (p.tokens < 1) return; p.tokens -= 1;
    const id = p.w, w = WEAPONS[id];
    if (w?.kind==='beam' && !p.P.weapons[id]?.mag) return;
    p.firing = 2;
    this.revealCamo(p);
    if (!w || w.kind === 'melee') return;
    const slot = p.P.weapons[id];
    const charged = meta === 'c' && id === 'chispas' && w.chargeRadius;
    if (slot && !w.mounted) {
      if (w.heat) {
        slot.mag = Math.max(0, slot.mag - (w.heatPerShot || 5));
        slot.lastFire = this.t;
      } else if (charged) {
        const spend = Math.min(slot.mag, w.chargeCost || 5);
        slot.mag = Math.max(0, slot.mag - spend);
      } else {
        if (slot.mag > 0) slot.mag--;
        else if (slot.reserve > 0) slot.reserve--;
      }
    }
    if (charged) { this.launch(p, o, d, 'plasma_orb'); return; }
    if (w.kind === 'rocket') { this.launch(p, o, d, 'rocket'); return; }
    if (w.kind === 'needle') { this.launch(p, o, d, 'needle'); return; }
    if (w.kind === 'grenade_shot' || w.kind === 'fuel_rod' || w.kind === 'bolt') { this.launch(p, o, d, w.kind); return; }
    if (w.kind === 'flame') {
      const f = d, reach = w.range || 11;
      let hits = 0;
      const hitCone = (tx, ty, tz, rad) => {
        const vx = tx - o.x, vy = ty - o.y, vz = tz - o.z, dist = Math.hypot(vx, vy, vz);
        if (dist > reach + rad || dist < 0.05) return false;
        if ((vx * f.x + vy * f.y + vz * f.z) / dist < 0.72) return false;
        if (crossesArmor(o, { x: tx, y: ty, z: tz })) return false;
        return wallDist(o, { x: vx / dist, y: vy / dist, z: vz / dist }, dist) >= dist - rad - 0.2;
      };
      this.lightSurface(p.id, o, d);
      this.ev('fl', p.id, r2(o.x), r2(o.y), r2(o.z), r2(d.x), r2(d.y), r2(d.z));
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (!hitCone(e.x, this.lift(e) + e.st.height * 0.5, e.z, e.st.radius)) continue;
        this.ignite(e, p.id);
        this.hurtEnemy(e, w.damage, 'gun', p, o, { push: L.SHOVE.gun, quietHit: hits > 0 });
        hits++;
      }
      for (const q of this.players.values()) {
        if (q === p || !q.joined || !q.online || q.state !== 'alive') continue;
        if (!hitCone(q.x, q.y + 1, q.z, P_RADIUS)) continue;
        this.hurtPlayer(q, w.damage, { x: p.x, z: p.z }, p, 'gun');
      }
      return;
    }
    if (w.kind === 'pellets') {
      const sum = new Map();
      for (let i = 0; i < w.pellets; i++) {
        const s = w.spread, dd = { x: d.x + (this.rnd() - 0.5) * 2 * s, y: d.y + (this.rnd() - 0.5) * 2 * s, z: d.z + (this.rnd() - 0.5) * 2 * s };
        const l = Math.hypot(dd.x, dd.y, dd.z); dd.x /= l; dd.y /= l; dd.z /= l;
        const h = this.castRay(p, o, dd, w.range * 1.6).hits[0]; if (!h) continue;
        const k = h.e || h.q || (h.tire == null ? h.j : h.j.id + "/" + h.tire), cur = sum.get(k) || { dmg: 0, head: false, e: h.e, q: h.q, j: h.j, tire: h.tire };
        cur.dmg += w.damage * L.falloff(id, h.t) * (h.head ? w.head : 1); cur.head = cur.head || h.head; sum.set(k, cur);
      }
      this.ev('sg', p.id, r2(o.x), r2(o.y), r2(o.z), r2(d.x), r2(d.y), r2(d.z), W_IDX[id]);
      const full = w.damage * w.pellets, shove = L.SHOVE[id]; // the whole load at point blank shoves the full distance
      for (const h of sum.values()) {
        if (h.dmg <= 0) continue;
        if (h.e) {
          if (w.incendiary) this.ignite(h.e, p.id);
          this.hurtEnemy(h.e, h.dmg, h.head ? 'head' : 'gun', p, o, { head: h.head, push: shove ? shove * Math.min(1, h.dmg / full) : undefined });
        } else if (h.j) this.hurtJeep(h.j, h.dmg, p, 'gun', { x: p.x, z: p.z }, h.tire, id);
        else this.hurtPlayer(h.q, h.dmg, { x: p.x, z: p.z }, p, h.head ? 'head' : 'gun', h.head);
      }
      return;
    }
    const { hits, wall } = this.castRay(p, o, d, Math.min(220, (w.range || 140) * 1.5));
    const use = hits.slice(0, w.pierce || 1);
    const end = use.length && use.length === (w.pierce || 1) ? use[use.length - 1].t : wall;
    const first = use[0];
    this.ev('s', p.id, r2(o.x), r2(o.y), r2(o.z), r2(o.x + d.x * end), r2(o.y + d.y * end), r2(o.z + d.z * end), first ? (first.e ? 1 : 2) : 0, W_IDX[id], first?.head ? 1 : 0);
    if (id === 'arpon') {
      // A piercing shot can cross several bodies before it hits masonry.
      for (const h of use) {
        this.ev('pin', h.e?.id ?? null, h.q?.id ?? null,
          r2(o.x+d.x*h.t), r2(o.y+d.y*h.t), r2(o.z+d.z*h.t), r2(d.x), r2(d.y), r2(d.z));
      }
      if (use.length < w.pierce && wall < Math.min(220,w.range*1.5)-.01)
        this.ev('pin',null,null,r2(o.x+d.x*wall),r2(o.y+d.y*wall),r2(o.z+d.z*wall),r2(d.x),r2(d.y),r2(d.z));
    }
    for (const h of use) {
      let baseDmg = w.damage;
      if (w.kind === 'stream' && w.rampMax) {
        const key = h.e || h.q || h.j;
        if (p.beam && p.beam.tgt === key && this.t - p.beam.at < 0.35) p.beam.ramp = Math.min(1, p.beam.ramp + (1 / w.rate) / (w.rampSecs || 1.2));
        else p.beam = { tgt: key, ramp: 0, at: this.t };
        p.beam.at = this.t;
        baseDmg = w.damage + (w.rampMax - w.damage) * p.beam.ramp;
      }
      const dmg = baseDmg * L.falloff(id, h.t) * (h.head ? w.head : 1);
      if (h.e) {
        this.hurtEnemy(h.e, dmg, h.head ? 'head' : 'gun', p, o, { head: h.head, stun: w.stun, push: L.SHOVE[id] });
        if (w.kind === 'needle_rifle' && !h.e.dead) this.trackNeedle(h.e, true, p, w);
      } else if (h.j) {
        this.hurtJeep(h.j, dmg, p, 'gun', { x: p.x, z: p.z }, h.tire, id);
      } else {
        const hit = this.hurtPlayer(h.q, dmg, { x: p.x, z: p.z }, p, h.head ? 'head' : 'gun', h.head, false, id);
        if (hit && w.kind === 'needle_rifle') this.trackNeedle(h.q, false, p, w);
      }
    }
    if (id === 'rayo' && (first || end < w.range * 1.5)) {
      const impact = { x: o.x + d.x * end, y: o.y + d.y * end, z: o.z + d.z * end };
      this.blast(impact, w.radius, w.splashDamage, p, 'plasma_orb', 'gun', .25);
    }
  }
  trackNeedle(tgt, isEnemy, by, w) {
    if (!tgt.needles || this.t - tgt.needles.t > 3) tgt.needles = { n: 0, t: this.t };
    tgt.needles.n++; tgt.needles.t = this.t;
    if (tgt.needles.n >= (w.combine || 7)) {
      tgt.needles = null;
      this.blast({ x: tgt.x, y: (isEnemy ? this.lift(tgt) : tgt.y) + 0.9, z: tgt.z }, w.combineRadius, w.combineDamage, by, 'combine', 'grenade', 0.5, L.SHOVE.combine);
      if (by?.id) this.ev('cb', by.id);
    }
  }
  // rockets, needles, plasma orbs, grenade launcher rounds, acid globs and spikes fly straight off the right-hand barrel
  launch(p, o, d, kind) {
    const w = WEAPONS[p.w], r = rightOf(p.yaw);
    const spd = kind === 'plasma_orb' ? (w.chargeSpeed || 28) : w.speed;
    let sx = o.x + d.x * 0.55 + r.x * 0.14, sy = o.y + d.y * 0.55 - 0.12, sz = o.z + d.z * 0.55 + r.z * 0.14;
    if (insideSolid({ x: sx, y: sy, z: sz })) { sx = o.x + d.x * 0.45; sy = o.y + d.y * 0.45 - 0.08; sz = o.z + d.z * 0.45; }
    if (crossesArmor(o,{x:sx,y:sy,z:sz})) { sx=o.x; sy=o.y; sz=o.z; }
    const life = kind === 'rocket' ? 5.5 : kind === 'plasma_orb' ? 3.2 : kind === 'grenade_shot' || kind === 'fuel_rod' ? (w.fuse || 2.0) : kind === 'bolt' ? 2.0 : 1.8;
    const s = {
      id: this.nextId++, kind, by: p.id, x: sx, y: sy, z: sz,
      vx: d.x * spd, vy: d.y * spd + (kind === 'grenade_shot' ? 2.2 : kind === 'fuel_rod' ? 1.0 : 0), vz: d.z * spd,
      life, age: 0, w: p.w, tgt: null, grav: kind === 'bolt' || kind === 'grenade_shot' || kind === 'fuel_rod' ? (w.grav || 0) : 0,
      bounces: kind === 'grenade_shot' || kind === 'fuel_rod' ? (w.bounces || 0) : 0,
      color: w.boltColor || 0,
    };
    if (kind === 'needle') {
      let best = null, bs = 0.32;
      const consider = (k, c) => { const v = { x: c.x - o.x, y: c.y - o.y, z: c.z - o.z }, l = Math.hypot(v.x, v.y, v.z); if (l > w.range) return; const a = Math.acos(Math.max(-1, Math.min(1, (v.x * d.x + v.y * d.y + v.z * d.z) / l))); if (a < bs && wallDist(o, { x: v.x / l, y: v.y / l, z: v.z / l }, l) >= l - 0.5) { bs = a; best = k; } };
      for (const e of this.enemies) if (!e.dead) consider({ e }, { x: e.x, y: this.lift(e) + e.st.height * 0.5, z: e.z });
      for (const q of this.players.values()) if (q !== p && q.joined && q.online && q.state === 'alive') consider({ q }, { x: q.x, y: q.y + 1, z: q.z });
      s.tgt = best;
    }
    this.shots.push(s);
    // Only variants need an extra field. A close impact can consume the
    // projectile before the next snapshot, leaving no mesh to identify it.
    if (kind === 'rocket') this.ev('rk',p.id,s.id);
    else if (kind === 'needle') this.ev('nd',p.id,s.id);
    else this.ev(kind === 'fuel_rod' || kind === 'grenade_shot' ? 'rk' : 'nd',p.id,s.id,W_IDX[p.w]);
  }
  throwNade(p, o, kind = 'frag') {
    const cp = Math.cos(p.pitch), f = { x: -Math.sin(p.yaw) * cp, y: Math.sin(p.pitch), z: -Math.cos(p.yaw) * cp };
    o = this.aimOrigin(p, o, f);
    if (!L.throwGrenade(p.P, kind)) return;
    this.revealCamo(p);
    const G = kind === 'sticky' ? L.STICKY : L.GRENADES;
    const n = { id: this.nextId++, kind, by: p.id, x: o.x + f.x * 0.6, y: o.y - 0.15 + f.y * 0.6, z: o.z + f.z * 0.6,
      vx: f.x * G.speed, vy: f.y * G.speed + G.lift, vz: f.z * G.speed, fuse: G.fuse, on: null, age: 0 };
    if (insideSolid(n) || crossesArmor(o,n)) { n.x = o.x; n.y = o.y - 0.2; n.z = o.z; }
    this.nades.push(n); this.ev('g', p.id, NADE_IDX[kind]);
  }
  melee(p) {
    if (!L.tryMelee(p.P, this.t)) return;
    this.revealCamo(p);
    this.ev('ml', p.id);
    this.cone(p, L.MELEE.range, WEAPONS[p.w]?.meleeBonus || L.MELEE.damage, 'melee', true);
  }
  // Is the attacker behind them? The fist does three times the damage from behind.
  behind(tx, tz, tyaw, ax, az) {
    const dx = ax - tx, dz = az - tz, l = Math.hypot(dx, dz) || 1;
    return (dx / l) * -Math.sin(tyaw) + (dz / l) * -Math.cos(tyaw) < -0.35;
  }
  cone(p, range, dmg, how, back = false) {
    const f = fwdOf(p.yaw);
    const inCone = (x, z, y, r) => { const dx = x - p.x, dz = z - p.z, dd = Math.hypot(dx, dz); return dd < range + r && Math.abs(y - p.y) < 8 && (dx * f.x + dz * f.z) / (dd || 1) > 0.45 &&
      !crossesArmor({x:p.x,y:p.y+1,z:p.z},{x,y:y+1,z}); };
    let n = 0;
    for (const e of this.enemies) if (!e.dead && inCone(e.x, e.z, this.lift(e) + (e.st.fly ? -0.6 : 0), e.st.radius)) {
      const b = back && this.behind(e.x, e.z, e.yaw, p.x, p.z);
      const damage = b ? dmg * L.MELEE.back : dmg;
      // Keep a close target in reach for the follow-up bash.
      const push = back && damage < e.hp ? 0.45 : undefined;
      this.hurtEnemy(e, damage, how, p, p, { back: b, push }); n++;
    }
    for (const q of this.players.values()) if (q !== p && q.joined && q.online && q.state === 'alive' && !q.seat && inCone(q.x, q.z, q.y, P_RADIUS)) {
      const b = back && this.behind(q.x, q.z, q.yaw, p.x, p.z);
      this.hurtPlayer(q, b ? dmg * L.MELEE.back : dmg, { x: p.x, z: p.z }, p, how, false, b); n++;
    }
    return n;
  }
  // the machete slices what's in front of you; the hammer slams the ground and throws everything round you
  weaponMelee(p) {
    const w = WEAPONS[p.w];
    if (!L.tryMelee(p.P, this.t, 1 / w.rate)) return;
    this.revealCamo(p);
    if (w.slam) {
      const f = fwdOf(p.yaw), c = { x: p.x + f.x * 1.6, y: p.y + 0.4, z: p.z + f.z * 1.6 };
      this.blast(c, w.radius, w.damage, p, 'slam', 'melee', 0, L.SHOVE.slam);
    } else { this.ev('sw', p.id); this.cone(p, w.reach, w.damage, 'melee'); }
  }
  // kinds: 0 frag, 1 sticky, 2 rocket, 3 needle supercombine, 4 hammer slam, 5 grenade_shot, 6 fuel_rod, 7 plasma_orb
  blast(at, radius, damage, by, kindName, how = 'grenade', selfK = 0.5, push = 0.8, { stun = 0, shieldStrip = false } = {}) {
    const kind = { frag: 0, sticky: 1, rocket: 2, combine: 3, slam: 4, grenade_shot: 5, fuel_rod: 6, plasma_orb: 7 }[kindName] ?? 0;
    if (kind===4 && by && crossesArmor({x:by.x,y:by.y+.4,z:by.z},at)) at={x:by.x,y:by.y+.4,z:by.z};
    if (kindName === 'fuel_rod') this.spillAcid(at, by?.id);
    this.ev('x', r2(at.x), r2(at.y), r2(at.z), kind);
    if (!SECRET.crack && kind !== 4 && Math.hypot(at.x - CRACK.x, at.z - CRACK.z) < CRACK.blast && Math.abs(at.y - CRACK.y - 1) < 3) this.openSecret('crack', by);
    for (const e of this.enemies) { if (e.dead) continue; const dmg = L.splash(Math.hypot(e.x - at.x, this.lift(e) + e.st.height * 0.5 - at.y, e.z - at.z), radius, damage); if (dmg > 0 && !crossesArmor(at,{x:e.x,y:this.lift(e)+e.st.height*.5,z:e.z})) this.hurtEnemy(e, dmg, how, by, at, { stun, push: push * (kind === 4 ? 1 : 0.4 + 0.6 * Math.min(1, dmg / damage)) }); }
    for (const q of this.players.values()) {
      if (!q.joined || !q.online || q.state !== 'alive') continue;
      let dmg = L.splash(Math.hypot(q.x - at.x, q.y + 1 - at.y, q.z - at.z), radius, damage); if (by && q.id === by.id) dmg = Math.round(dmg * selfK);
      if (dmg > 0 && !crossesArmor(at,{x:q.x,y:q.y+1,z:q.z})) {
        this.hurtPlayer(q, dmg, { x: at.x, z: at.z }, by && by !== q ? by : null, how, false, false, null, shieldStrip);
      }
    }
    for (const j of this.jeeps) {
      if (j.dead) continue;
      const dmg = L.splash(Math.hypot(j.x - at.x, j.y + 0.7 - at.y, j.z - at.z), radius + 1, damage);
      if (dmg > 0) this.hurtJeep(j, dmg, by, how, { x: at.x, z: at.z });
    }
  }
  explode(n) {
    const by = this.players.get(n.by), G = n.kind === 'sticky' ? L.STICKY : L.GRENADES;
    this.blast(n, G.radius, G.damage, by, n.kind, 'grenade', 0.5, L.SHOVE[n.kind]);
  }

  hurtEnemy(e, dmg, how, by, from, { head = false, stun = 0, push, quietHit = false, back = false } = {}) {
    if (e.dead) return;
    if (by && by.power) {
      if (by.power.id === 'instakill' && (how === 'gun' || how === 'head')) dmg = Math.max(dmg, e.hp);
      if (by.power.id === 'gigante' && how === 'melee') dmg = Math.max(dmg, e.hp);
    }
    e.hp -= dmg; e.flash = 1;
    if (by?.id && dmg > 0 && this.players.has(by.id)) {
      if (!e.damagers) e.damagers = new Set();
      e.damagers.add(by.id);
    }
    if (stun) e.stunUntil = this.t + stun;
    // a hit spoils their aim: the shot you land while they are lining you up is worth taking
    if (e.aiming && this.rnd() < 0.7) { e.aiming = false; e.aimT = 0; e.burstLeft = 0; e.ncool = Math.max(e.ncool, 0.4); }
    else if (dmg > 0 && this.rnd() < 0.18) e.stunUntil = Math.max(e.stunUntil, this.t + 0.14);
    if (from && push !== 0 && !e.st.etereo) { // shoved back from where it came, stepped so big shoves stop at walls and windows instead of passing through
      const k = (push ?? (how === 'melee' ? L.SHOVE.melee : how === 'grenade' ? 0.8 : L.SHOVE.gun)) * (e.st.heavy ? 0.2 : 1) * (e.leapS?.ph === 'air' ? 0 : 1); const dx = e.x - from.x, dz = e.z - from.z, dd = Math.hypot(dx, dz) || 1;
      if (e.st.fly) { e.x += dx / dd * k; e.z += dz / dd * k; canyonCollide(e, e.st.radius); }
      else {
        const px = e.x, pz = e.z;
        stepBody(e, dx / dd * k, dz / dd * k, e.st.radius, e.y, e.st.height, true);
        const nextY = this.ground(e.x, e.z, e.y);
        fortStairOnly(e, px, pz, e.y, e.st.radius, nextY);
        e.y = this.ground(e.x, e.z, e.y);
      }
    }
    if (by) { by.pts += MATCH.points.hit + (head ? MATCH.points.head : 0); by.score += MATCH.points.hit + (head ? MATCH.points.head : 0); if (!quietHit) this.ev('hm', by.id, head ? 1 : 0, back ? 1 : 0); }
    if (e.hp > 0) return;
    e.dead = true;
    if (this.phase === 'wave' && by?.id) this.lastWaveKiller = by.id;
    const pts = L.killPoints(e.type, how);
    if (by) { by.kills++; by.pts += pts; by.score += pts; if (head) by.heads++; if (how === 'melee') by.melee = (by.melee || 0) + 1; }
    if (e.damagers) for (const aid of e.damagers) if (aid !== by?.id) { const helper = this.players.get(aid); if (helper) helper.assists = (helper.assists || 0) + 1; }
    this.ev('k', e.id, TYPE_IDX[e.type], r2(e.x), r2(this.lift(e)), r2(e.z), by ? by.id : null, how,
      ...(how === 'pilar' && from ? [r2(from.x), r2(from.z)] : []));
    const roll = this.rnd();
    const kind = roll < 0.16 ? 'ammo' : roll < 0.24 ? 'health' : roll < 0.30 ? 'chaleco' : roll < 0.34 ? 'frag' : roll < 0.37 ? 'sticky' : null;
    if (kind && this.pickups.filter((k) => k.kind !== 'weapon').length < 14) this.pickups.push({ id: this.nextId++, kind, x: e.x, z: e.z, y: this.ground(e.x, e.z, e.y + 1), life: MATCH.pickupLife });
    // the big ones leave their gun behind for the wave + truck break (16-gun FIFO ground cap, no mid-wave timer despawn)
    const drop = this.winter && e.type === 'nahual' ? 'rayo' : L.WEAPON_DROPS[e.type];
    if (drop) {
      const wDrops = this.pickups.filter((k) => k.kind === 'weapon' && !k.rack);
      if (wDrops.length >= 16) {
        const idx = this.pickups.indexOf(wDrops[0]);
        if (idx >= 0) this.pickups.splice(idx, 1);
      }
      this.pickups.push({ id: this.nextId++, kind: 'weapon', w: drop, at: this.t, x: e.x, z: e.z, y: this.ground(e.x, e.z, e.y + 1), life: Infinity });
    }
    // heavy/folklore enemies often drop one-shot tactical equipment; wave 2+ horde occasionally drops it too
    const heavyEq = ['gordo', 'cucuy', 'llorona', 'nahual', 'lechuza'].includes(e.type);
    const eqOdds = heavyEq ? 0.45 : (this.wave >= 2 ? 0.06 : 0);
    if (eqOdds > 0 && this.rnd() < eqOdds && this.pickups.filter((k) => k.kind === 'equip').length < 3) {
      const eq = L.EQUIP_IDS[Math.floor(this.rnd() * L.EQUIP_IDS.length)];
      this.pickups.push({ id: this.nextId++, kind: 'equip', eq, x: e.x, z: e.z, y: this.ground(e.x, e.z, e.y + 1), life: 35 });
    }
  }

  breakShield(p) {
    p.P.lastHit = this.t;
    if (p.P.shield > 0) this.hurtPlayer(p, p.P.shield, null, null, 'impact');
  }

  // can a hurt b? The horde: only with friendly fire on. FFA: always. Teams: the other side always, your own with it on.
  canHurt(a, b) {
    if (this.phase !== 'pvp') return this.ff;
    return this.mode !== 'teams' || a.team !== b.team || this.ff;
  }
  hurtPlayer(q, amount, from, by, how, head = false, back = false, wid = null, shieldStrip = false) {
    if (q.state !== 'alive') return;
    // Window glass stops shots, but proximity attacks and existing hazards
    // can ignore line of sight. Shelter the whole crew during the strike.
    if (behindShutter(q)) return;
    const pvp = this.phase === 'pvp';
    if (this.isPvp() && (this.phase === 'break' || this.phase === 'over')) return; // the countdown and the end board: nobody gets hurt
    const environment = how === 'train' || how === 'impact' || how === 'agua' || how === 'pilar';
    if (this.calm && !environment && !(by && by.id)) return; // test hook: the horde is all bark
    const fromPlayer = by && by.id && this.players.has(by.id);
    const other = fromPlayer && by !== q;
    // Friendly fire is off by default: a stray grenade should not end a friendship. The host can turn it on.
    if (other && !environment && !this.canHurt(by, q)) {
      if (this.t - (q.ffT || -Infinity) > 1.5) { q.ffT = this.t; this.ev('ffb', q.id); }
      return;
    }
    if (pvp && other && !environment && this.t < (q.protectUntil || 0)) { this.ev('blk', q.id); return; } // fresh off a spawn
    // INTOCABLE stops horde damage only. Other players can still hurt you in PvP.
    if (q.power?.id === 'invuln' && !fromPlayer && !environment) { this.ev('blk', q.id); return; }
    if (pvp && other) {
      amount *= L.pvpScale(wid || by.w, how);
      if (by.power?.id === 'instakill' && (how === 'gun' || how === 'head')) amount = Math.max(amount, q.P.shield + q.P.health);
      if (by.power?.id === 'gigante' && how === 'melee') amount = Math.max(amount, q.P.shield + q.P.health);
      (q.hitBy ||= {})[by.id] = this.t;
    }
    // Apply weapon effects only after team and spawn protection. Use the firing
    // weapon for projectiles even if the shooter has switched guns in flight.
    const shieldMult = WEAPONS[wid]?.shieldMult || 1;
    if (shieldStrip) amount += q.P.shield;
    else if (shieldMult > 1 && q.P.shield > 0) {
      const shieldHit = Math.min(q.P.shield, amount * shieldMult);
      amount = shieldHit + Math.max(0, amount - q.P.shield / shieldMult);
    }
    const r = L.applyDamage(q.P, amount, this.t, !fromPlayer && how !== 'test' && how !== 'train' && how !== 'agua' && how !== 'pilar'); // the horde can only take health so fast
    if (this.phase === 'lobby') { q.P.health = Math.max(1, q.P.health); q.P.dead = false; return; }
    q.dmg = (q.dmg || 0) + r.toShield + r.toHealth;
    // Continuous drowning has its own countdown. Don't shake the camera ten times a second.
    if (how !== 'agua') this.ev('h', q.id, from ? r1(from.x) : null, from ? r1(from.z) : null, Math.round(amount), r.toShield > 0 ? 1 : 0, r.shieldBroke ? 1 : 0, head ? 1 : 0);
    if (by && by.id && by !== q) this.ev('hm', by.id, head ? 1 : 0, back ? 1 : 0);
    if (!r.dead) return true; // surviving hit, eligible to accumulate needles
    if (pvp) { this.dropKey(q); this.pvpDeath(q, by, how, head); return; }
    this.flood?.submerged.delete(q.id);
    this.exitJeep(q, true);
    this.dropKey(q);
    q.state = 'downed'; q.until = Infinity; q.deaths++; q.act = false;
    q.downedWave = true;
    if ((q.streak || 0) >= L.STREAK.paradoAt) this.ev('st0', q.id, q.streak, fromPlayer ? by.id : null);
    q.streak = 0; this.syncShieldMax(q);
    if (by && by !== q && typeof by === 'object' && by.id) { by.pvp++; by.pts += MATCH.points.pvpKill; by.score += MATCH.points.pvpKill; if (head) by.heads++; this.ev('pvp', by.id, q.id, how || 'gun'); }
    this.ev('dn', q.id);
  }

  // ---- the tick
  tick(dt) {
    this.t += dt;
    const t = this.t;
    for (const [i,k] of this.keys.entries()) {
      if (k.homeAt <= t) this.keys[i] = { ...KEY_HOOKS[i] };
    }
    // offline players drop out after a while; an empty match resets
    for (const p of this.players.values()) {
      if (!p.joined) continue;
      if (!p.online) { p.offT += dt; if (p.offT >= MATCH.offlineDropSecs) { this.dropKey(p); p.joined = false; p.ready = false; this.ev('l', p.id); this.pickHost(); } }
    }
    const online = this.online();
    if (!online.length) {
      if (this.phase !== 'idle') { this.idleT += dt; if (this.idleT >= MATCH.emptyResetSecs) this.reset(); }
      this.flush(); return;
    }
    this.idleT = 0;
    this.tickFires();
    if (this.phase === 'lobby') {
      this.vehicles(dt);
      this.tickCart();
      this.tickFlood();
      this.tickOrbital();
      this.tickBarrels(dt);
      this.tickSalsas(dt);
      this.tickAcid();
      for (const p of online) {
        p.hist.unshift([p.x, p.y, p.z]); p.hist.length = Math.min(p.hist.length, 5);
        if (p.firing > 0) p.firing--;
        if (p.state === 'alive') L.tickShield(p.P, t, dt, p.shMax || L.SHIELD.max, L.SHIELD.delay);
        if (p.seat && p.seat!=='c' && p.seat!=='m' && this.jeep) Object.assign(p,this.seatPos(p.seat));
        if (p.ready) this.action(p, dt); else p.prompt = null;
        if (this.phase !== 'lobby') break; // the bell reset the world
      }
      if (online.some((p) => p.ready)) this.tickBufadora();
      this.tickPowers(dt);
      this.tickFixedChiles(online.filter((p) => p.ready));
      this.tickEquips(dt);
      this.projectiles(dt);
      this.flush(); return;
    }
    // history for lag-forgiving hit checks (last five ticks, ~500ms at 10 Hz)
    for (const e of this.enemies) { e.hist.unshift([e.x, e.y, e.z, e.yaw]); e.hist.length = Math.min(e.hist.length, 5); }
    for (const p of online) { p.hist.unshift([p.x, p.y, p.z]); p.hist.length = Math.min(p.hist.length, 5); if (p.firing > 0) p.firing--; }

    // players: shields, riding in the jeep, the ACTION button (no bleed-out: always revivable)
    for (const p of online) {
      if (p.state === 'alive') { p.alive = (p.alive || 0) + dt; L.tickShield(p.P, t, dt, p.shMax || L.SHIELD.max, L.streakTier(p.streak)?.delay || L.SHIELD.delay); }
      else if (p.power) this.clearPower(p);
      if (p.seat === 'm') { p.x = MINIGUN.sx; p.y = MINIGUN.y; p.z = MINIGUN.sz; }
      else if (p.seat && p.seat !== 'c' && this.jeepOf(p)) Object.assign(p, this.seatPos(p.seat, this.jeepOf(p)));
    }
    this.tickCart();
    this.tickFlood();
    this.tickOrbital();
    this.tickChile(dt);
    this.tickFixedChiles(online);
    this.tickPowers(dt);
    for (const p of online) this.action(p, dt);
    this.phases(dt);
    this.tickBufadora(dt);
    this.ai(dt);
    this.tickBarrels(dt);
    this.tickSalsas(dt);
    this.tickEquips(dt);
    this.projectiles(dt);
    this.vehicles(dt);
    this.spots(dt);
    if (this.phase === 'wave' || this.phase === 'break' || this.phase === 'pvp') this.tickDogGifts(dt);
    // pickups
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const k = this.pickups[i]; k.life -= dt;
      const who = online.find((p) => p.state === 'alive' && !p.seat && Math.hypot(p.x - k.x, p.z - k.z) < 1.4 && Math.abs(p.y - k.y) < 1.8);
      let took = false, amt = 0;
      if (who) {
        if (k.kind === 'ammo') {
          const before = Object.values(who.P.weapons).reduce((a, s) => a + (s?.reserve || 0), 0);
          who.ammo++;
          for (const wid of Object.keys(who.P.weapons)) L.addAmmo(who.P, wid, L.ammoPack(wid));
          const after = Object.values(who.P.weapons).reduce((a, s) => a + (s?.reserve || 0), 0);
          amt = Math.max(0, after - before);
          took = true;
        } else if (k.kind === 'health' && who.P.health < (who.hpMax || L.HEALTH.max)) {
          const before = who.P.health;
          L.heal(who.P, 40, who.hpMax || L.HEALTH.max);
          amt = Math.round(who.P.health - before);
          took = amt > 0;
        } else if (k.kind === 'chaleco') {
          const max = who.shMax || L.SHIELD.max;
          if (who.P.shield < max) {
            const before = who.P.shield;
            who.P.shield = Math.min(max, who.P.shield + L.ARMOR.amount);
            amt = Math.round(who.P.shield - before);
            took = amt > 0;
          }
        } else if (k.kind === 'frag' || k.kind === 'sticky') {
          amt = L.addGrenade(who.P, 1, k.kind, L.streakTier(who.streak)?.extraNade || 0);
          took = amt > 0;
        } else if (k.kind === 'equip' && k.eq && !who.equip) {
          who.equip = k.eq; amt = 1; took = true;
        } else if (k.kind === 'weapon' && k.w && !k.rack) {
          if (k.by === who.id && this.t - (k.at || 0) < 1.2) continue;
          if (who.slots.includes(k.w) || who.slots.length < 2) {
            const existing = who.P.weapons[k.w];
            const before = existing ? existing.mag + existing.reserve : 0;
            took = this.takeWeapon(who, k.w, k.dropped ? { mag: k.mag, reserve: k.reserve } : null);
            if (took && existing) {
              const nowS = who.P.weapons[k.w];
              amt = Math.max(0, (nowS ? nowS.mag + nowS.reserve : before) - before);
            }
          }
        }
      }
      if (took) this.ev('pk', k.id, who.id, k.kind, k.w || k.eq || 0, amt);
      if (!took && k.life <= 0 && k.dropped && !k.rack && !this.isPvp()) { this.rackGun(k); continue; }
      if (took || k.life <= 0) this.pickups.splice(i, 1);
    }
    this.tickAcid();
    for (const p of online) if (p.state === 'alive') L.tickHeat(p.P, t, dt);
    for (const e of this.enemies) {
      if (e.flash > 0) e.flash = Math.max(0, e.flash - dt * 6);
      if (!e.dead && e.burn && e.burn.until > t && t >= e.burn.next) {
        e.burn.next = t + 0.35;
        this.hurtEnemy(e, Math.max(1, Math.round(e.burn.dps * 0.35)), 'salsa', this.players.get(e.burn.by) || null, null, { quietHit: true });
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.flush();
  }
  flush() { if (this.events.length > 400) this.events.splice(0, this.events.length - 400); }

  // Freight shares the vehicle slot and clock with deliveries, never the wave timer.
  tickFreight() {
    const pvp=this.phase==='pvp';
    if(!pvp && this.phase!=='wave') return;
    if(!this.truck && !this.pendingFreight){
      if(!pvp && this.wave>=this.freightWave && !Number.isFinite(this.freightAt)){
        this.freightAt=this.t+10+this.rnd()*20;
      }
      if(this.t>=this.freightAt && (!pvp || this.endsAt-this.t>10)){
        const code=FREIGHT_ROUTES[Math.floor(this.rnd()*FREIGHT_ROUTES.length)];
        const plan=trainRun(code,Math.floor(this.rnd()*FREIGHT_LOADS.length));
        this.pendingFreight={plan,at:this.t+5};
        if(pvp) this.freightAt=this.t+75+this.rnd()*45;
        else { this.freightWave=this.wave+2+Math.floor(this.rnd()*2); this.freightAt=Infinity; }
        this.ev('freight',plan.entrance);
      }
    }
    if(this.pendingFreight && this.t>=this.pendingFreight.at){
      const {plan,at}=this.pendingFreight;
      this.pendingFreight=null;
      this.truck={plan,at,started:at,t:0,supply:this.rnd()<.5};
    }
    if(this.truck?.plan?.freight==null) return;
    this.advanceTrain();
    const b=this.truckBody;
    if(!b) return;
    const slot=b.cars.findIndex(c=>c.car.supplySlot);
    for(const p of this.alive()){
      if(p.seat) continue;
      if(this.truck.supply && this.nearbyTruck(p.x,p.z).some(pose=>{
        const load=pose?.cars[slot];
        return load && Math.abs(p.y-load.y-.8)<.25 && Math.hypot(p.x-load.x,p.z-load.z)<.8;
      })){
        this.truck.supply=false;
        p.ammo++;
        for(const id of Object.keys(p.P.weapons)) L.addAmmo(p.P,id,L.ammoPack(id));
        p.P.nades.frag=Math.min(L.GRENADES.max,p.P.nades.frag+1);
        this.ev('freightLoot',p.id);
      }
      if(this.t>=(p.protectUntil||0) && this.trainStrike(b,p,.38)){
        this.hurtPlayer(p,95,b,null,'train');
      }
    }
    for(const e of this.enemies){
      if(!e.dead && !e.st.fly && !e.st.etereo && this.trainStrike(b,e,e.st.radius))
        this.hurtEnemy(e,320,'train',null,b,{push:3});
    }
  }
  trainStrike(b,target,radius) {
    // Only the moving front of the locomotive does damage. Let people jump onto the sides.
    if(b.speed!=null && b.speed<=1.5) return false;
    const dx=target.x-b.x,dz=target.z-b.z;
    const front=-dx*b.s-dz*b.c;
    if(front<.5 || front>3.4+radius || Math.abs(dx*b.c-dz*b.s)>1.05+radius ||
        target.y>=b.y+2.15 || target.y+1.6<b.y || target.lastTrain===this.truck.started) return false;
    target.lastTrain=this.truck.started;
    return true;
  }
  weaponAnchor(tb, tk) {
    return tb?.cars?.find((c) => c.car.weaponCar) || tb || tk;
  }
  advanceTrain() {
    const ride=this.truck;
    ride.t+=this.t-ride.at;
    ride.at=this.t;
    const pose=truckAt(ride.t,ride.plan!==TRUCK,ride.plan);
    this.truckBody=truckBody(pose);
    ride.poses=null;
    if(pose.done){
      this.truck=null;
      if(this.phase==='truck'){
        this.phase='break'; this.phaseUntil=this.t+MATCH.breakSecs;
        this.ev('tg0',pose.plan?.exit);
      }
    } else if(this.truckBody.cars){
      for(const j of this.jeeps) if(!j.dead) this.trainImpact(j,this.truckBody);
    }
    return pose;
  }
  phases() {
    const t = this.t, alive = this.alive();
    if (!['over', 'idle', 'lobby'].includes(this.phase) && !alive.length && this.online().some((p) => p.state !== 'alive') && this.wave > 0) {
      this.endMatch(); return;
    }
    if (this.phase === 'over' && t >= this.phaseUntil) { this.reset(); this.ev('new'); return; }
    this.tickFreight();
    if (this.phase === 'pvp') { this.pvpTick(); return; }
    if (this.phase === 'break' && this.isPvp()) { if (t >= this.phaseUntil) this.startPvp(); return; }
    if (this.phase === 'truck') {
      const tk=this.advanceTrain(), j=this.jeep, anchor=this.weaponAnchor(this.truckBody, tk);
      if (this.truckBody && anchor && inCanyon(anchor.x, anchor.z, 0)) for (const p of this.alive()) if (!p.seat && p.truckGot !== this.truck.n && Math.hypot(p.x - anchor.x, p.z - anchor.z) < MATCH.truck.grab && Math.abs(p.y - anchor.y) < 3.4) this.gift(p);
      if (j && this.truckBody && !this.truckBody.cars && !j.driver && j.blowVy == null) { // a parked jeep gets shoved out of the way
        const q = { x: j.x, z: j.z };
        if (truckPush(this.truckBody, q, 1.0, j.y, 1.6)) { collideJeep(q, j.y); j.x = q.x; j.z = q.z; j.y = this.jeepFloor(q.x, q.z, j.y + 0.6); }
      }
      return;
    }
    if (this.phase === 'break' && t >= this.phaseUntil) {
      this.wave++; this.phase = 'wave';
      this.rackLoose();
      this.night = this.forceNight ?? this.wave >= MATCH.nightWave;
      if (this.wave === MATCH.nightWave) this.ev('night');
      this.queue = this.emptyWave ? [] : L.waveRoster(this.wave, Math.max(1, this.online().length), this.rnd); this.spawnT = t + 0.5;
      this.lastWaveKiller = null;
      for (const p of this.online()) {
        p.downedWave = false; p.wvRevives = 0; p.wvTraps = 0;
        if (p.state === 'alive') L.heal(p.P, p.hpMax || L.HEALTH.max, p.hpMax || L.HEALTH.max);
        else if (p.state === 'dead') this.respawn(p);
      }
      if (this.wave >= MATCH.jeepWave && !this.jeep && this.toroAt[0] == null) this.spawnJeep();
      for (const b of this.barrels) b.ready = true; // fresh tepache barrel at each fort stair each wave
      this.scheduleChile();
      this.ev('wave', this.wave); return;
    }
    if (this.phase === 'wave') {
      const sc = L.waveScale(this.wave, this.diff);
      if (this.queue.length && t >= this.spawnT && this.enemies.length < MATCH.maxAlive) {
        const i = this.queue.findIndex((ty) => !ENEMIES[ty].cap || this.enemies.filter((e) => e.type === ty).length < ENEMIES[ty].cap);
        if (i >= 0) { this.spawn(this.queue.splice(i, 1)[0], sc); this.spawnT = t + sc.gap; }
      }
      if (!this.queue.length && !this.enemies.length && !this.emptyWave) this.startTruck();
    }
  }
  // between waves: the truck drives through handing out the next gun on the list. Nothing spawns while it's out.
  startTruck({ skipExternal = false } = {}) {
    const t = this.t, survivors = [];
    this.clearChile(false);
    for (const p of this.online()) {
      if (p.state === 'alive') {
        survivors.push(p);
        const wb = L.waveBonus(this.wave, this.diff);
        p.pts += wb; p.score += wb;
        // Reserve top-up on clear so rooftop defenders can replenish
        p.ammo++; for (const wid of Object.keys(p.P.weapons)) L.addAmmo(p.P, wid, L.ammoPack(wid));
        if (!p.downedWave) {
          p.streak = (p.streak || 0) + 1;
          this.syncShieldMax(p);
          const tr = L.streakTier(p.streak);
          if (p.streak === L.STREAK.paradoAt || p.streak === L.STREAK.plataAt || p.streak === L.STREAK.meromeroAt) {
            p.P.shield = Math.max(p.P.shield, p.shMax);
            this.ev('stk', p.id, p.streak, tr.id);
          }
        }
        L.addGrenade(p.P, 1, 'frag', L.streakTier(p.streak)?.extraNade || 0);
        p.salsa = Math.min(L.SALSA.max, (p.salsa || 0) + 1);
      } else if (p.state === 'downed') {
        p.state = 'alive'; p.P.dead = false; p.P.health = Math.max(50, p.P.health); p.until = 0; p.downedWave = true;
      } else if (p.state === 'dead') this.respawn(p); // the dead come back for the truck
    }
    const rem = this.lastWaveKiller && survivors.find((p) => p.id === this.lastWaveKiller);
    if (rem) { rem.pts += MATCH.points.highlight; rem.score += MATCH.points.highlight; this.ev('hi', rem.id, 'remate', MATCH.points.highlight); }
    const med = survivors.filter((p) => (p.wvRevives || 0) >= 1).sort((a, b) => b.wvRevives - a.wvRevives)[0];
    if (med) { med.pts += MATCH.points.highlight; med.score += MATCH.points.highlight; this.ev('hi', med.id, 'santo', MATCH.points.highlight); }
    const trp = survivors.filter((p) => (p.wvTraps || 0) >= 2).sort((a, b) => b.wvTraps - a.wvTraps)[0];
    if (trp) { trp.pts += MATCH.points.highlight; trp.score += MATCH.points.highlight; this.ev('hi', trp.id, 'trampero', MATCH.points.highlight); }
    this.ev('clear', this.wave);
    if (!skipExternal && this.onWaveClear && survivors.length) {
      const rewards = this.onWaveClear(this.wave, survivors, this.diff) || [];
      for (const r of rewards) {
        const sp = this.players.get(r.pid);
        if (sp) {
          sp.bestWave = Math.max(sp.bestWave || 0, r.bestWave || 0);
          if (!sp.gains) sp.gains = { cash: 0, xp: 0, bugName: '', leveledUp: false, unlocked: [] };
          sp.gains.cash += Number(r.cash) || 0;
          if (r.xp) { sp.gains.xp += Number(r.xp) || 0; if (r.bugName) sp.gains.bugName = r.bugName; if (r.leveledUp) sp.gains.leveledUp = true; }
          if (r.unlocked && !sp.gains.unlocked.includes(r.unlocked)) sp.gains.unlocked.push(r.unlocked);
        }
        this.ev('rw', r.pid, this.wave, r.cash || 0, r.xp || 0, r.bugName || '', r.leveledUp || 0, r.unlocked || '', r.already ? 1 : 0, r.diff || this.diff);
      }
    }
    for (const e of this.enemies) e.dead = true; // anything left (test waves) is held off: the canyon goes quiet
    this.queue = []; this.notes = [];
    this.pendingFreight=null;
    this.freightAt=Infinity;
    const passing=this.truck?.plan?.freight!=null ? this.truck : null;
    const plan=passing?.plan ?? (this.winter ? deliveryPlan : TRUCK);
    this.phase = 'truck'; this.phaseUntil = t + plan.secs - (passing?.t || 0);
    const wId = L.truckWeapon(this.wave, this.rnd, this.truckUsed);
    this.truckUsed ||= new Set();
    const pool = L.TRUCK_BRACKETS[L.truckBracket(this.wave)];
    if (pool.every((id) => this.truckUsed.has(id) || id === wId)) this.truckUsed.clear();
    this.truckUsed.add(wId);
    this.truck = { n: this.wave, at: t, t: passing?.t || 0, plan, weapon: wId };
    // A wave can end mid-pass. Keep the same train moving and leave a
    // spare on Main Street so a departing engine can't take the reward away.
    if(passing) this.spawnWeaponPickup(wId,null,null,{at:{x:-4,z:-6,y:this.ground(-4,-6,50)}});
    L.TRUCK_ALWAYS.forEach((staple, idx) => {
      if (!this.pickups.some((k) => k.kind === 'weapon' && k.w === staple)) {
        const x = -2.8 - idx * 1.4, z = -4.2;
        this.spawnWeaponPickup(staple, null, null, { at: { x, z, y: this.ground(x, z, 50) } });
      }
    });
    this.ev('tr', this.truck.weapon, plan.entrance);
  }
  spawnWeaponPickup(w, p, slot = null, { offset = 0.55, at = null } = {}) {
    if (!WEAPONS[w] || WEAPONS[w].mounted) return null;
    let q;
    if (at) {
      q = { x: at.x, z: at.z };
    } else {
      const f = fwdOf(p.yaw);
      q = { x: p.x, z: p.z };
      stepBody(q, f.x * offset, f.z * offset, P_RADIUS, p.y, 1.8);
    }
    const y = at?.y !== undefined ? at.y : this.ground(q.x, q.z, p.y + 0.6);
    const wDrops = this.pickups.filter((k) => k.kind === 'weapon' && !k.rack);
    if (wDrops.length >= 16) {
      const idx = this.pickups.indexOf(wDrops[0]);
      if (idx >= 0) this.pickups.splice(idx, 1);
    }
    const base = WEAPONS[w];
    const pk = {
      id: this.nextId++,
      kind: 'weapon',
      w,
      mag: slot && Number.isFinite(slot.mag) ? Math.max(0, Math.floor(slot.mag)) : base.mag,
      reserve: slot && Number.isFinite(slot.reserve) ? Math.max(0, Math.floor(slot.reserve)) : (base.reserve || 0),
      dropped: true,
      by: p?.id || null,
      at: this.t,
      x: q.x,
      z: q.z,
      y,
      life: this.isPvp() ? L.PVP.dropLife : Infinity, // PvP: off the floor in a bit, so the pads stay worth running to
    };
    this.pickups.push(pk);
    return pk;
  }
  gift(p) {
    const id = this.truck.weapon; p.truckGot = this.truck.n;
    // the gun in hand is the one that gets swapped out and left on the ground with its ammo
    const held = p.w === 'torreta' || !p.slots.includes(p.w) ? p.slots[0] : p.w;
    for (const k of Object.keys(p.P.weapons)) if (!p.slots.includes(k) && k !== 'torreta') delete p.P.weapons[k];
    if (p.slots.includes(id)) {
      L.refillWeapon(p.P, id);
      p.P.current = id;
      if (!p.seat) p.w = id;
      p.wv++; this.ev('tg', p.id, id, 'refill');
      return;
    }
    if (p.slots.length < 2) {
      p.slots.push(id);
      p.P.weapons[id] = L.loadout(id);
      p.P.other = p.slots.find((s) => s !== id) || id;
      p.P.current = id;
      if (!p.seat) p.w = id;
      p.wv++; this.ev('tg', p.id, id, 'new');
      return;
    }
    const oldSlot = p.P.weapons[held] ? { ...p.P.weapons[held] } : L.loadout(held);
    this.spawnWeaponPickup(held, p, oldSlot, { offset: 0.45 });
    p.P.current = held;
    const r = L.giveWeapon(p.P, id);
    if (r === 'new') { const i = p.slots.indexOf(held); p.slots[i >= 0 ? i : 0] = id; }
    p.P.other = p.slots.find((s) => s !== id) || id;
    if (!p.seat) p.w = id; // you're holding what you just got
    p.wv++; this.ev('tg', p.id, id, r);
  }
  dropWeapon(p) {
    if (!p || p.state !== 'alive' || p.seat || p.slots.length < 2) return false;
    const held = p.slots.includes(p.w) ? p.w : p.slots[0];
    const oldSlot = p.P.weapons[held] ? { ...p.P.weapons[held] } : L.loadout(held);
    const pk = this.spawnWeaponPickup(held, p, oldSlot, { offset: 0.75 });
    if (pk && atLocker(p)) this.rackGun(pk);
    p.slots = p.slots.filter((s) => s !== held);
    delete p.P.weapons[held];
    p.w = p.slots[0];
    p.P.current = p.w;
    p.P.other = p.slots[1] || p.w;
    p.wv++;
    this.ev('dr', p.id, held);
    return true;
  }

  // La Armería: guns left lying around stay on the ground through the wave + truck break (up to 16 FIFO),
  // then when the next wave begins the newest go up on the bunker rack and any extra overflow clears off the floor.
  rackGun(k) {
    const racked = this.pickups.filter((q) => q.rack);
    let slot = LOCKER.slots.findIndex((_, i) => !racked.some((q) => q.slot === i));
    if (slot < 0) { const old = racked.reduce((a, b) => (a.at <= b.at ? a : b)); slot = old.slot; this.pickups.splice(this.pickups.indexOf(old), 1); }
    Object.assign(k, { rack: true, slot, x: LOCKER.slots[slot], z: LOCKER.z, y: LOCKER.y, life: Infinity, by: null, at: this.t });
  }
  rackLoose() {
    const loose = this.pickups.filter((k) => k.kind === 'weapon' && !k.rack);
    if (!loose.length) return;
    const cap = LOCKER.slots.length;
    const drop = loose.slice(0, Math.max(0, loose.length - cap));
    for (const k of drop) {
      const idx = this.pickups.indexOf(k);
      if (idx >= 0) this.pickups.splice(idx, 1);
    }
    const keep = loose.slice(-cap);
    for (const k of keep) this.rackGun(k);
    if (keep.length) this.ev('rkl', keep.length);
  }
  // Pick up a weapon from the ground into an open slot, swap with the held gun, or scavenge ammo if already carried.
  takeWeapon(p, id, ammo = null) {
    if (!L.WEAPONS[id] || !p.slots.length) return false;
    if (p.P.weapons[id]) {
      const slot = p.P.weapons[id], w = WEAPONS[id];
      if (ammo && (ammo.mag !== undefined || ammo.reserve !== undefined)) {
        let pool = Math.max(0, ammo.mag || 0) + Math.max(0, ammo.reserve || 0);
        const beforeMag = slot.mag, beforeRes = slot.reserve;
        if (slot.mag < w.mag && pool > 0) { const take = Math.min(w.mag - slot.mag, pool); slot.mag += take; pool -= take; }
        if (w.reserve && slot.reserve < w.reserve * 2 && pool > 0) { const take = Math.min(w.reserve * 2 - slot.reserve, pool); slot.reserve += take; pool -= take; }
        if (slot.mag === beforeMag && slot.reserve === beforeRes) return false;
      } else {
        L.refillWeapon(p.P, id);
      }
      p.P.current = p.w; p.wv++; return true;
    }
    const makeSlot = () => {
      const ld = L.loadout(id), w = WEAPONS[id];
      if (ammo) {
        if (Number.isFinite(ammo.mag)) ld.mag = Math.max(0, Math.min(w.mag, Math.floor(ammo.mag)));
        if (Number.isFinite(ammo.reserve)) ld.reserve = Math.max(0, Math.min((w.reserve || 0) * 2, Math.floor(ammo.reserve)));
      }
      return ld;
    };
    if (p.slots.length < 2) {
      p.slots.push(id);
      p.P.weapons[id] = makeSlot();
      p.w = id;
      p.P.current = p.w;
      p.P.other = p.slots.find((s) => s !== p.w) || p.w;
      p.wv++;
      return true;
    }
    const held = p.slots.includes(p.w) ? p.w : p.slots[0];
    const oldSlot = p.P.weapons[held] ? { ...p.P.weapons[held] } : L.loadout(held);
    this.spawnWeaponPickup(held, p, oldSlot, { offset: 0.45 });
    const i = p.slots.indexOf(held);
    if (i >= 0) p.slots[i] = id;
    const keep = {};
    for (const s of p.slots) keep[s] = s === id ? makeSlot() : (p.P.weapons[s] || L.loadout(s));
    if (p.P.weapons.torreta) keep.torreta = p.P.weapons.torreta;
    p.P.weapons = keep;
    p.w = id;
    p.P.current = p.w;
    p.P.other = p.slots.find((s) => s !== p.w) || p.w;
    p.wv++;
    return true;
  }
  pickupOrSwapGround(p, wpk) {
    const idx = this.pickups.indexOf(wpk);
    if (idx < 0 || !wpk.w || !WEAPONS[wpk.w]) return false;
    const ammo = { mag: wpk.mag, reserve: wpk.reserve };
    if (p.slots.includes(wpk.w)) {
      const slotBefore = p.P.weapons[wpk.w], before = slotBefore ? slotBefore.mag + slotBefore.reserve : 0;
      const took = this.takeWeapon(p, wpk.w, wpk.dropped ? ammo : null);
      if (took) {
        const slotAfter = p.P.weapons[wpk.w], amt = Math.max(0, (slotAfter ? slotAfter.mag + slotAfter.reserve : before) - before);
        this.pickups.splice(idx, 1); this.ev('pk', wpk.id, p.id, 'weapon', wpk.w, amt);
      }
      return took;
    }
    if (p.slots.length < 2) {
      this.pickups.splice(idx, 1);
      this.takeWeapon(p, wpk.w, wpk.dropped ? ammo : null);
      this.ev('pk', wpk.id, p.id, 'weapon', wpk.w);
      return true;
    }
    const held = p.slots.includes(p.w) ? p.w : p.slots[0];
    const oldSlot = p.P.weapons[held] ? { ...p.P.weapons[held] } : L.loadout(held);
    this.pickups.splice(idx, 1);
    const left = this.spawnWeaponPickup(held, p, oldSlot, { at: { x: wpk.x, y: wpk.y, z: wpk.z } });
    if (left && wpk.rack) Object.assign(left, { rack: true, slot: wpk.slot, life: Infinity, by: null });
    const i = p.slots.indexOf(held);
    if (i >= 0) p.slots[i] = wpk.w;
    const ld = L.loadout(wpk.w), w = WEAPONS[wpk.w];
    if (wpk.dropped || wpk.mag !== undefined || wpk.reserve !== undefined) {
      if (Number.isFinite(wpk.mag)) ld.mag = Math.max(0, Math.min(w.mag, Math.floor(wpk.mag)));
      if (Number.isFinite(wpk.reserve)) ld.reserve = Math.max(0, Math.min((w.reserve || 0) * 2, Math.floor(wpk.reserve)));
    }
    p.P.weapons[wpk.w] = ld;
    if (held !== wpk.w) delete p.P.weapons[held];
    p.w = wpk.w;
    p.P.current = p.w;
    p.P.other = p.slots.find((s) => s !== p.w) || p.w;
    p.wv++;
    this.ev('pk', wpk.id, p.id, 'weapon', wpk.w);
    return true;
  }

  spawn(type, sc = L.waveScale(this.wave || 1, this.diff)) {
    const ps = this.alive();
    const opts = ENEMY_TUNNELS.map((tn) => {
      const mx = tn.x - tn.nx * 2, mz = tn.z - tn.nz * 2;
      return { tn, x: mx, z: mz, d: ps.length ? Math.min(...ps.map((p) => Math.hypot(p.x - mx, p.z - mz))) : 99 };
    });
    let pool = opts.filter((o) => o.d > 22); if (!pool.length) pool = opts.sort((a, b) => b.d - a.d).slice(0, 3);
    const s = pool[Math.floor(this.rnd() * pool.length)];
    const st = ENEMIES[type];
    const lat = (this.rnd() - 0.5) * (s.tn.half || 1.2);
    const pt = { x: s.x + -s.tn.nz * lat, z: s.z + s.tn.nx * lat };
    canyonCollide(pt, Math.max(0.85, st.radius + 0.2));
    const e = { id: this.nextId++, type, st, x: pt.x, z: pt.z, y: 0, yaw: Math.atan2(s.tn.nx, s.tn.nz),
      hp: Math.round(st.hp * sc.hp), maxHp: Math.round(st.hp * sc.hp), spd: st.speed * sc.speed * (0.92 + this.rnd() * 0.16), dmg: sc.damage,
      cool: 0.8 + this.rnd(), tcool: 1 + this.rnd() * 2, gcool: 0, tackle: 0, tdir: null, ncool: 1 + this.rnd(), bcool: 2, haste: 0, state: 'walk', act: 0,
      target: null, retarget: 0, route: null, hist: [], chk: { x: 0, z: 0, t: 0 }, detour: null, los: false, losT: 0, flash: 0, strafe: this.rnd() < 0.5 ? 1 : -1, strafeT: 0, dead: false, damagers: new Set(),
      side: this.rnd() < 0.5 ? 1 : -1, hold: false, aiming: false, aimT: 0, burstLeft: 0, burstT: 0, repos: null, reposT: 2 + this.rnd() * 3, reposLeft: 0,
      stunUntil: 0, jit: 0, jx: 0, jz: 0, wolf: false, shiftT: st.shift ? st.shift.every * this.rnd() : 0, wailT: st.wail ? 3 + this.rnd() * 3 : 0, blinkT: st.blink ? st.blink.every : 0,
      climb: null, swoop: 0, swoopWind: 0, rise: 0, fortRoute: null, leapS: null, lcool: st.leap ? 1.5 + this.rnd() * 2 : 0, grabT: 0, recover: 0 };
    e.y = this.ground(e.x, e.z, 50);
    if (st.fly) e.y += st.fly.cruise;
    this.enemies.push(e); this.ev('sp', e.id);
    if (type === 'chupacabra' || type === 'llorona' || type === 'gordo') this.ev('sh', e.id);
    return e;
  }

  // ---- enemy brains
  ai(dt) {
    const t = this.t, ps = this.alive();
    this.assignTokens(ps);
    for (const e of this.enemies) {
      if (e.dead) continue;
      if (e.fling) { this.tickFling(e, dt); continue; }
      if (e.blowVy != null) {
        // Integrate constant gravity exactly, even if a tick ends at the apex.
        e.y += (e.blowVy - 8 * dt) * dt;
        e.blowVy -= 16 * dt;
        const floor = this.ground(e.x, e.z, e.y);
        if (e.y <= floor) { e.y = floor; e.blowVy = null; }
        else continue; // in the air off La Bufadora: no walking or leaping this tick
      }
      const st = e.st;
      // Ground attackers can operate the same latches from either side.
      // The separate orbital shutter remains sealed during a strike.
      if (!st.fly && !(e.stunUntil > t)) {
        for (const [i,d] of BLAST_DOORS.entries()) {
          if ((SECRET.doors & d.bit) || this.t < this.doorReady[i] || Math.abs(e.y-d.floor)>1.5) continue;
          const dx=Math.abs(e.x-d.x), dz=Math.abs(e.z-d.z);
          if ((d.south ? dz : dx) > st.radius+.85 || (d.south ? dx : dz)>d.hw) continue;
          SECRET.doors |= d.bit;
          this.doorReady[i]=this.t+.6;
        }
      }
      e.cool -= dt; e.tcool -= dt; e.ncool -= dt; e.bcool -= dt; e.strafeT -= dt; e.lcool -= dt;
      if (e.gcool > 0) e.gcool -= dt;
      if (e.reposLeft > 0) e.reposLeft -= dt;
      e.aimT -= dt; e.burstT -= dt; e.reposT -= dt;   // the tell, the burst and the search for cover
      if (e.act > 0) e.act -= dt;
      e.retarget -= dt;
      if (e.retarget <= 0 || !e.target || e.target.state !== 'alive' || !e.target.online || !e.target.joined || this.isHidden(e.target)) {
        e.retarget = 1; e.target = null; let bd = Infinity;
        for (const p of ps) {
          if (this.isHidden(p)) continue; // cloaked & not shooting: the horde does not know where you are
          const d = Math.hypot(p.x - e.x, p.z - e.z) + (e.route && buildingAt(p.x, p.z)?.id === e.route.bid ? -6 : 0); if (d < bd) { bd = d; e.target = p; }
        }
      }
      const tg = e.target;
      const onSalsa = this.inSalsa(e);
      e.salsaOn = onSalsa;
      let spd = e.spd * (e.haste > t ? (st.bless ? 1 : ENEMIES.padre.bless.haste) : 1) * (e.stunUntil > t ? 0.35 : 1) * (onSalsa ? L.SALSA.slow : 1);
      if (onSalsa && e.tackle > 0) e.tackle = 0;
      if (st.shift) { e.shiftT -= dt; if (e.shiftT <= 0) { e.wolf = !e.wolf; e.shiftT = st.shift.every * (0.7 + this.rnd() * 0.6); this.ev('nh', e.id, e.wolf ? 1 : 0); } spd *= e.wolf ? st.shift.wolf : st.shift.man; }
      e.state = 'walk';
      if (!tg) { e.state = 'idle'; this.stepEnemy(e, 0, 0, 0, dt); continue; }
      if (e.leapS) { this.leapStep(e, dt, ps); continue; }
      if (e.recover > 0) { e.recover -= dt; e.state = 'slam'; this.stepEnemy(e, 0, 0, 0, dt, tg); continue; } // picking itself up: the moment to punish it
      if (e.grabT > 0) { this.grabStep(e, tg, dt); continue; }
      if (st.fly) { this.flyer(e, tg, spd, dt); continue; }
      if (st.etereo) { this.etereo(e, tg, spd, dt, ps); continue; }
      if (st.role === 'ranged') { this.aiRanged(e, tg, spd, dt); continue; }
      const roofB = onBuildingRoof(tg.x, tg.z, tg.y);
      if (roofB && st.proj) { this.aiRoofRanged(e, tg, spd, dt); continue; }
      const eStair = onFortStair(e.x, e.z, e.y) || onTowerStair(e.x, e.z, e.y);
      const goal = this.goalFor(e, tg, dt);
      let dx = goal.x - e.x, dz = goal.z - e.z; const gd = Math.hypot(dx, dz) || 1; dx /= gd; dz /= gd;
      const tdx = tg.x - e.x, tdz = tg.z - e.z, d = Math.hypot(tdx, tdz) || 1;
      const direct = goal.direct;
      this.updateLos(e, tg, dt);
      const close = d < st.reach && Math.abs(tg.y - e.y) < 1.6;
      let vx = 0, vz = 0;
      if (st.leap && e.lcool <= 0 && direct && e.los && d >= st.leap.min && d <= st.leap.range && Math.abs(tg.y - e.y) < (st.leap.dy || 3.5) && this.leapOk(e, tg)) {
        e.leapS = { ph: 'wind', t: st.leap.windup }; e.state = 'windup'; e.yaw = Math.atan2(-tdx, -tdz); this.ev('ag', e.id); this.stepEnemy(e, 0, 0, 0, dt, tg); continue;
      }
      if (st.grab && close && e.cool <= 0 && e.gcool <= 0) { e.grabT = st.grab.windup; e.state = 'grab'; this.ev('gb', e.id); this.stepEnemy(e, 0, 0, 0, dt, tg); continue; }
      if (e.tackle > 0) { // the tackle / pounce
        e.tackle -= dt; e.state = 'tackle';
        vx = e.tdir.x; vz = e.tdir.z; spd = e.spd * st.tackle.speed;
        for (const p of ps) if (Math.hypot(p.x - e.x, p.z - e.z) < st.reach + 0.3 && Math.abs(p.y - e.y) < 1.6) { this.hurtPlayer(p, st.tackle.damage * e.dmg, e, null, 'tackle'); e.tackle = 0; e.cool = st.every; break; }
      } else if (close) {
        e.state = 'hit';
        if (e.cool <= 0 && st.hit > 0) {
          e.cool = st.every; e.act = 0.3;
          // 'hit' can last several seconds. Cue each swing, even against a shield.
          if (e.type === 'luchador' || e.type === 'volador') this.ev('cl',e.id,r2(e.x),r2(e.z));
          this.hurtPlayer(tg, st.hit * e.dmg, e, null, e.type);
        }
      } else if (st.tackle && direct && e.los && !eStair && Math.abs(tg.y - e.y) < 1.1 && d < st.tackle.range && d > 2.2 && e.tcool <= 0 && (!st.shift || e.wolf)
        && wallDist({ x: e.x, y: e.y + 0.55, z: e.z }, { x: tdx / d, y: 0, z: tdz / d }, Math.min(d, 3.2), true) >= Math.min(d, 3.2) - 0.15) {
        e.tackle = st.tackle.time; e.tcool = st.tackle.cool; e.tdir = { x: tdx / d, z: tdz / d }; e.state = 'tackle'; this.ev('tk', e.id);
        vx = e.tdir.x; vz = e.tdir.z; spd = e.spd * st.tackle.speed;
      } else { vx = dx; vz = dz; }
      // they come round you instead of piling into the same spot: the horde spreads out and closes in
      const deckHere = onFortDeck(e.x, e.z, e.y) || onTowerDeck(e.x, e.z, e.y) || (overRidgeFace(e.x, e.z, e.y) ? RIDGE_TOP : null); // spread out, but not off the edge
      if (d < 8 && direct && !eStair && e.state !== 'hit' && e.state !== 'tackle') {
        // the closer they get the less they push off, so they still arrive: they spread out, they do not orbit
        let ring = Math.max(0, Math.min(1, (d - st.reach) / 5));
        let tan = { x: -tdz / d * e.side, z: tdx / d * e.side };
        if (deckHere) {
          const sx = e.x + tan.x * 1.1, sz = e.z + tan.z * 1.1;
          if (sx < deckHere.x0 + 0.9 || sx > deckHere.x1 - 0.9 || sz < deckHere.z0 + 0.9 || sz > deckHere.z1 - 0.9) {
            e.side = -e.side;
            tan = { x: -tan.x, z: -tan.z };
            ring *= 0.45;
          }
        }
        vx = vx * (1 - 0.5 * ring) + tan.x * 0.5 * ring; vz = vz * (1 - 0.5 * ring) + tan.z * 0.5 * ring;
      }
      // a farmer throws his pitchfork on the way in and a chupacabra spits: they still keep coming
      const lob = this.projOf(e);
      if (lob) this.fireProjectile(e, tg, lob, !e.hold && e.los && d > st.reach + 0.8 && d < lob.range);
      // the chupacabra never moves in a straight line for long: little sideways jerks (only in the open, never on stairs)
      if (st.jitter && direct && !eStair && e.state === 'walk') { e.jit -= dt; if (e.jit <= 0) { e.jit = 0.2 + this.rnd() * 0.45; const a = (this.rnd() - 0.5) * 1.6; e.jx = -vz * a; e.jz = vx * a; } vx += e.jx; vz += e.jz; }
      this.blessFoes(e);
      const xBefore = e.x, zBefore = e.z;
      this.stepEnemy(e, vx, vz, spd, dt, tg);
      if (e.tackle > 0 && Math.hypot(e.x - xBefore, e.z - zBefore) < spd * dt * 0.25) e.tackle = 0;
    }
  }
  // What it throws or fires, if it throws or fires anything at all.
  projOf(e) { return e.st.proj || e.st.note || null; }

  // The padre blesses the ones around him: they heal up and hurry along.
  blessFoes(e) {
    if (e.type !== 'padre' || e.bcool > 0) return;
    const t = this.t, st = e.st;
    e.bcool = st.bless.every; let n = 0;
    for (const o of this.enemies) { if (o.dead || Math.hypot(o.x - e.x, o.z - e.z) > st.bless.radius) continue; o.hp = Math.min(o.maxHp, o.hp + o.maxHp * st.bless.heal); if (o !== e) { o.haste = t + st.bless.time; n++; } }
    if (n) { e.state = 'bless'; e.act = 0.6; this.ev('bl', e.id); }
  }

  // The horde is not a firing squad. Only so many of them may press an attack at the same time, per player:
  // the rest still stalk, flank and close in until a slot opens.
  assignTokens(ps) {
    const cap = this.shooters;
    const per = new Map(ps.map((p) => [p.id, 0]));
    const cands = [];
    for (const e of this.enemies) {
      if (e.dead) continue;
      const p = e.target;
      if (!p || p.state !== 'alive' || !p.joined) { e.hold = false; continue; }
      const d = Math.hypot(e.x - p.x, e.z - p.z);
      if (d > 48) { e.hold = false; continue; }
      const pr = this.projOf(e);
      if (!pr) { e.hold = false; continue; }
      const active = e.aiming || e.burstLeft > 0 ? 1 : 0;
      const ready = e.los && d < (pr.range || 40) ? 1 : 0;
      cands.push({ e, p, d, active, ready });
    }
    // active/LOS shooters get tokens first; blocked or distant shooters don't hog firing slots
    cands.sort((a, b) => (b.active - a.active) || (b.ready - a.ready) || (a.d - b.d));
    for (const c of cands) {
      const n = per.get(c.p.id) || 0;
      if (n >= cap) { c.e.hold = true; continue; }
      per.set(c.p.id, n + 1);
      c.e.hold = false;
    }
  }
  // Does the straight line from a to b run into a wall or the rock? A thing moving faster than the tick
  // would otherwise step straight through a thin wall.
  segBlocked(a, b) {
    if (insideSolid(b)) return true;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz);
    if (l <= 1e-6) return false;
    return this.shotDistance(a, { x: dx / l, y: dy / l, z: dz / l }, l, true) < l - 1e-6;
  }
  // Does it have a clear line on the player? Checked a few times a second, not every frame.
  updateLos(e, tg, dt) {
    if (e.losT > 0) { e.losT -= dt; return e.los; }
    e.losT = 0.4;
    const st = e.st;
    const o = { x: e.x, y: e.y + st.height * 0.85, z: e.z };
    const to = { x: tg.x - o.x, y: tg.y + 1.2 - o.y, z: tg.z - o.z };
    const l = Math.hypot(to.x, to.y, to.z) || 1;
    e.los = this.shotDistance(o, { x: to.x / l, y: to.y / l, z: to.z / l }, l) >= l - 0.4;
    return e.los;
  }
  // A shooter holds an aggressive vantage, exits under-fort blind spots, stalks while waiting its turn,
  // flanks to new open sightlines, and fires in bursts with a clear tell.
  aiRanged(e, tg, spd, dt) {
    const pr = this.projOf(e);
    const dx = tg.x - e.x, dz = tg.z - e.z, d = Math.hypot(dx, dz) || 1;
    this.updateLos(e, tg, dt);
    const eb = buildingAt(e.x, e.z), tb = onBuildingRoof(tg.x, tg.z, tg.y) ? null : buildingAt(tg.x, tg.z);
    if (onBuildingRoof(tg.x, tg.z, tg.y)) { this.aiRoofRanged(e, tg, spd, dt, true); return; }
    const needRoute = eb !== tb
      || !!fortAt(e.x, e.z, e.y)
      || !!onFortStair(e.x, e.z, e.y)
      || !!onTowerStair(e.x, e.z, e.y)
      || (!!onFortDeck(e.x, e.z, e.y) && !onFortDeck(tg.x, tg.z, tg.y))
      || (!!onTowerDeck(e.x, e.z, e.y) && !onTowerDeck(tg.x, tg.z, tg.y));
    let vx = 0, vz = 0;
    if (needRoute || !e.los) {
      // under a fort, across a doorway, or blocked by cover: route around/up to get a real attack angle
      e.repos = null;
      const g = this.goalFor(e, tg, dt);
      vx = g.x - e.x; vz = g.z - e.z;
      e.state = 'walk';
    } else if (e.hold) {
      // token queue full: still stalk, flank, and melee up close — never go idle
      if (d < e.st.reach && Math.abs(tg.y - e.y) < 1.6) {
        e.state = 'hit';
        if (e.cool <= 0 && e.st.hit > 0) { e.cool = e.st.every; e.act = 0.3; this.hurtPlayer(tg, e.st.hit * e.dmg, e, null, e.type); }
      } else {
        e.state = 'walk';
        if (d > pr.keep * 1.15) {
          const g = this.around(e, tg, null);
          vx = g.x - e.x; vz = g.z - e.z;
        } else if (d < pr.keep * 0.65) {
          const g = this.around(e, { x: tg.x - (dx / d) * pr.keep, z: tg.z - (dz / d) * pr.keep }, null);
          vx = g.x - e.x; vz = g.z - e.z;
        } else {
          if (e.strafeT <= 0) { e.strafe = -e.strafe; e.strafeT = 1.1 + this.rnd() * 1.6; }
          const sx = (-dz / d) * e.strafe + (dx / d) * 0.25, sz = (dx / d) * e.strafe + (dz / d) * 0.25;
          const g = this.around(e, { x: e.x + sx * 3, z: e.z + sz * 3 }, null);
          vx = g.x - e.x; vz = g.z - e.z;
        }
      }
    } else if (e.repos && e.reposLeft > 0) {
      const g = this.around(e, e.repos, null);
      vx = g.x - e.x; vz = g.z - e.z;
      if (Math.hypot(e.repos.x - e.x, e.repos.z - e.z) < 1.2) e.repos = null;
      e.state = 'walk';
    } else if (d < pr.keep * 0.7) { vx = -dx / d; vz = -dz / d; e.state = 'walk'; }     // too close: back off
    else if (d > pr.keep * 1.25) { vx = dx / d; vz = dz / d; e.state = 'walk'; }          // too far: come in
    else {
      if (e.strafeT <= 0) { e.strafe = -e.strafe; e.strafeT = 1.1 + this.rnd() * 1.7; }
      vx = -dz / d * e.strafe; vz = dx / d * e.strafe;
      e.state = 'walk';
    }
    if (e.repos && e.reposLeft <= 0) e.repos = null;
    // every so often pick an open flanking vantage with line of sight (never hiding behind walls or under forts)
    if (e.reposT <= 0) { e.reposT = 6 + this.rnd() * 5; e.repos = this.pickCover(e, tg, pr); if (e.repos) e.reposLeft = 2.5; }
    e.yaw = Math.atan2(-dx, -dz);   // it always faces you, so the tell reads
    this.blessFoes(e);
    this.fireProjectile(e, tg, pr, !e.hold && e.los && d < pr.range);
    this.stepEnemy(e, vx, vz, spd, dt, tg);
  }
  // When a target stands on a building roof, ranged-capable foes stay outdoors (or exit via doors) at an open
  // sightline and keep firing up instead of crowding beneath the building ceiling.
  aiRoofRanged(e, tg, spd, dt, bless = false) {
    const pr = this.projOf(e);
    const dx = tg.x - e.x, dz = tg.z - e.z, d = Math.hypot(dx, dz) || 1;
    this.updateLos(e, tg, dt);
    const eb = buildingAt(e.x, e.z);
    const moved = e.repos && Math.hypot((e.repos.tx ?? tg.x) - tg.x, (e.repos.tz ?? tg.z) - tg.z) > 5;
    if (!e.repos || moved || (!e.los && e.reposT <= 0 && Math.hypot(e.repos.x - e.x, e.repos.z - e.z) < 1.5)) {
      e.repos = this.pickRoofVantage(e, tg, pr) || e.repos;
      e.reposT = e.repos ? 6 : 0.8;
    }
    let vx = 0, vz = 0;
    if (eb || fortAt(e.x, e.z, e.y) || onFortStair(e.x, e.z, e.y) || onTowerStair(e.x, e.z, e.y)) {
      const dest = e.repos || { x: 0, z: 0 };
      const g = this.goalFor(e, { x: dest.x, y: this.ground(dest.x, dest.z, 50), z: dest.z }, dt);
      vx = g.x - e.x; vz = g.z - e.z;
    } else if (!e.los || d > pr.range * 0.92) {
      if (e.repos) {
        const g = this.around(e, e.repos, null);
        vx = g.x - e.x; vz = g.z - e.z;
        if (Math.hypot(e.repos.x - e.x, e.repos.z - e.z) < 1.0) e.repos = null;
      } else {
        vx = -dx / d; vz = -dz / d; // step away from the wall so roof angle opens up
      }
    } else if (d < Math.max(8, pr.keep * 0.8)) {
      vx = -dx / d; vz = -dz / d;
    } else {
      if (e.strafeT <= 0) { e.strafe = -e.strafe; e.strafeT = 1.2 + this.rnd() * 1.4; }
      vx = -dz / d * e.strafe; vz = dx / d * e.strafe;
    }
    e.yaw = Math.atan2(-dx, -dz);
    if (bless) this.blessFoes(e);
    this.fireProjectile(e, tg, pr, !e.hold && e.los && d < pr.range);
    this.stepEnemy(e, vx, vz, spd, dt, tg);
  }
  pickRoofVantage(e, tg, pr) {
    const rb = buildingAt(tg.x, tg.z);
    const maxR = Math.max(10, (pr.range || 24) - 1.5);
    const baseR = Math.min(maxR, Math.max(11, (pr.keep || 10) + 3));
    let best = null, score = -Infinity;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      for (const rr of [baseR, Math.min(maxR, baseR + 5), Math.max(8.5, baseR - 3)]) {
        const x = tg.x + Math.cos(a) * rr, z = tg.z + Math.sin(a) * rr;
        if (!inCanyon(x, z, 1.0) || buildingAt(x, z) || fortAt(x, z)) continue;
        if (rb && x > rb.x0 - 3 && x < rb.x1 + 3 && z > rb.z0 - 3 && z < rb.z1 + 3) continue;
        const gy = this.ground(x, z, 50);
        if (!outdoorClear(x, z, gy, e.st.radius, Math.min(e.st.height, 2.2))) continue;
        const o = { x, y: gy + e.st.height * 0.85, z };
        const to = { x: tg.x - o.x, y: tg.y + 1.2 - o.y, z: tg.z - o.z };
        const l = Math.hypot(to.x, to.y, to.z) || 1;
        if (l > maxR) continue;
        const clear = this.shotDistance(o, { x: to.x / l, y: to.y / l, z: to.z / l }, l) >= l - 0.5;
        if (!clear) continue;
        const sc = 5 - Math.hypot(x - e.x, z - e.z) / 8;
        if (sc > score) { score = sc; best = { x, z, tx: tg.x, tz: tg.z }; }
      }
    }
    return best;
  }
  // Open flanking vantage with clear LOS onto the player (never inside solids, buildings, or under forts).
  pickCover(e, tg, pr) {
    const dx = tg.x - e.x, dz = tg.z - e.z, d = Math.hypot(dx, dz) || 1;
    const px = -dz / d, pz = dx / d;
    const R = pr.keep * (0.85 + this.rnd() * 0.45);
    let best = null, score = -Infinity;
    for (const s of [-1, 1]) for (const rr of [R, R * 1.25]) {
      const x = tg.x + px * s * rr, z = tg.z + pz * s * rr;
      if (!inCanyon(x, z, 1.0) || buildingAt(x, z) || fortAt(x, z)) continue;
      const gy = this.ground(x, z, 50);
      if (!outdoorClear(x, z, gy, e.st.radius, Math.min(e.st.height, 2.2))) continue;
      const o = { x, y: gy + e.st.height * 0.85, z };
      const to = { x: tg.x - o.x, y: tg.y + 1.2 - o.y, z: tg.z - o.z };
      const l = Math.hypot(to.x, to.y, to.z) || 1;
      const clearShot = this.shotDistance(o, { x: to.x / l, y: to.y / l, z: to.z / l }, l) >= l - 0.5;
      if (!clearShot) continue;
      const sc = 2 - Math.hypot(x - e.x, z - e.z) / 50;
      if (sc > score) { score = sc; best = { x, z }; }
    }
    return best;
  }
  // A volley, with a tell: it stops and lines you up, then fires. A hit in the middle of the aim spoils it.
  fireProjectile(e, tg, pr, allow) {
    if (e.burstLeft > 0) {
      if (e.burstT <= 0) { this.shootAt(e, tg, pr); e.burstLeft--; e.burstT = pr.burstGap || 0.18; }
      return;
    }
    if (e.aiming) {
      e.state = 'shoot'; e.act = 0.25;
      if (e.aimT <= 0) { e.aiming = false; e.burstLeft = Math.max(1, pr.burst || 1); e.burstT = 0; }
      return;
    }
    if (!allow || e.ncool > 0) return;
    e.aiming = true;
    e.aimT = Math.max(0.15, pr.aim || 0.4);   // the tell
    e.ncool = pr.every * (0.85 + this.rnd() * 0.4);
  }
  // One shot. The spread grows with the distance: the first of a volley is the wildest.
  shootAt(e, tg, pr) {
    const o = { x: e.x, y: this.lift(e) + e.st.height * 0.8, z: e.z };
    const dx = tg.x - o.x, dz = tg.z - o.z;
    let vx = dx, vy = tg.y + 1.0 - o.y, vz = dz;
    if (pr.grav) {
      // lobbed: the low arc that lands on you
      const L = Math.hypot(dx, dz) || 0.001, H = (tg.y + 1.0) - o.y, g = pr.grav, v = pr.speed, v2 = v * v;
      const disc = v2 * v2 - g * (g * L * L + 2 * H * v2);
      if (disc > 0) {
        const ang = Math.atan2(v2 - Math.sqrt(disc), g * L);
        vx = Math.cos(ang) * v * (dx / L); vz = Math.cos(ang) * v * (dz / L); vy = Math.sin(ang) * v;
      }
    }
    const l = Math.hypot(vx, vy, vz) || 1;
    const sp = (pr.spread || 0.04) * (1 + l / 35);
    vx = vx / l + (this.rnd() - 0.5) * sp; vy = vy / l + (this.rnd() - 0.5) * sp * 0.7; vz = vz / l + (this.rnd() - 0.5) * sp;
    const n = Math.hypot(vx, vy, vz) || 1;
    this.notes.push({ id: this.nextId++, x: o.x, y: o.y, z: o.z, vx: vx / n * pr.speed, vy: vy / n * pr.speed, vz: vz / n * pr.speed,
      life: 3.4, dmg: pr.damage * e.dmg, fx: e.x, fz: e.z, kind: pr.kind || 0, grav: pr.grav || 0, spin: (this.rnd() - 0.5) * 9 });
    this.ev('nt', e.id);
  }
  // ---- the big jumps: the luchador volador's eagle dive (long and high) and the gordo's belly flop (short and heavy).
  // Telegraphed: a crouch and a shout first ('ag'), then the landing spot is fixed where the target stood at take-off and
  // sent to everyone ('lp') so it can be marked on the ground. Step out of the ring before it lands and it whiffs.
  leapOk(e, tg) { // same side of every wall, and never jumping onto/off a fort deck or bell tower belfry (stairs only)
    const eb = buildingAt(e.x, e.z), tb = buildingAt(tg.x, tg.z);
    if (eb !== tb) return false;
    const ed = onFortDeck(e.x, e.z, e.y), td = onFortDeck(tg.x, tg.z, tg.y);
    if (ed !== td) return false;
    const etd = onTowerDeck(e.x, e.z, e.y), ttd = onTowerDeck(tg.x, tg.z, tg.y);
    if (etd !== ttd) return false;
    const ef = fortAt(e.x, e.z, e.y), tf = fortAt(tg.x, tg.z, tg.y);
    if (ef !== tf) return false;
    if (!eb && BUILDINGS.some((b) => segHitsRect(e, tg, b, 0.4))) return false;
    if (!ed && !ef && fortRects.some((f) => segHitsRect(e, tg, f, 0.4))) return false;
    if (!etd && !ttd && segHitsRect(e, tg, TOWER, 0.4)) return false;
    if (Math.abs(tg.y - e.y) > 1 && segHitsRect(e, tg, RIDGE_FACE, 0.4)) return false; // El Paso Alto: up or down by the ramps
    if (insideSolid({ x: tg.x, y: tg.y + 0.6, z: tg.z })) return false;
    if ((mansionZone(e.x, e.z, e.y) || 'ground') !== (mansionZone(tg.x, tg.z, tg.y) || 'ground')) return false; // never through a floor
    return true;
  }
  leapStep(e, dt, ps) {
    const st = e.st, Lp = st.leap, s = e.leapS, tg = e.target;
    if (s.ph === 'wind') {
      e.state = 'windup'; s.t -= dt;
      if (tg && tg.state === 'alive') e.yaw = Math.atan2(-(tg.x - e.x), -(tg.z - e.z));
      if (s.t > 0) return;
      if (!tg || tg.state !== 'alive' || !this.leapOk(e, tg)) { e.leapS = null; e.lcool = 1.5; return; }
      // take off: the landing spot is wherever the target is right now (capped at the leap's range)
      let dx = tg.x - e.x, dz = tg.z - e.z; const d = Math.hypot(dx, dz) || 1, far = Math.min(d, Lp.range + 1.5);
      const to = { x: e.x + dx / d * far, z: e.z + dz / d * far }; boundsCollide(to, st.radius, tg.y); to.y = this.ground(to.x, to.z, tg.y + 0.5);
      const inside = buildingAt(e.x, e.z), apex = inside ? Math.min(Lp.apex, Math.max(0.6, inside.h - st.height - 0.5)) : Lp.apex;
      e.leapS = { ph: 'air', t: 0, dur: Lp.air, from: { x: e.x, y: e.y, z: e.z }, to, apex };
      e.state = 'leap'; this.ev('lp', e.id, r2(to.x), r2(to.y), r2(to.z), Lp.air, r2(Lp.radius), r2(apex), r2(e.x), r2(e.y), r2(e.z));
      return;
    }
    // in the air: a server-side arc, everyone sees the same flight
    s.t += dt; const k = Math.min(1, s.t / s.dur);
    e.x = s.from.x + (s.to.x - s.from.x) * k; e.z = s.from.z + (s.to.z - s.from.z) * k;
    e.y = s.from.y + (s.to.y - s.from.y) * k + s.apex * 4 * k * (1 - k);
    e.yaw = Math.atan2(-(s.to.x - s.from.x), -(s.to.z - s.from.z)); e.state = 'leap';
    if (k < 1) return;
    // landing: the shockwave. Full damage near the middle, fading to a third at the edge; knocked back out of it.
    e.x = s.to.x; e.z = s.to.z; e.y = s.to.y; e.leapS = null; e.lcool = Lp.cool; e.recover = Lp.recover; e.state = 'slam';
    collide(e, st.radius, e.y, st.height, true); e.y = this.ground(e.x, e.z, e.y + 0.3);
    this.ev('lx', r2(e.x), r2(e.y), r2(e.z), r2(Lp.radius), e.type === 'gordo' ? 1 : 0, e.id);
    for (const p of ps) {
      if (p.seat || p.state !== 'alive' || behindShutter(p)) continue;
      const dd = Math.hypot(p.x - e.x, p.z - e.z); if (dd > Lp.radius || Math.abs(p.y - e.y) > 1.8) continue;
      const f = dd <= Lp.radius * 0.4 ? 1 : 1 - 0.67 * (dd - Lp.radius * 0.4) / (Lp.radius * 0.6);
      this.hurtPlayer(p, Lp.damage * f * e.dmg, e, null, e.type === 'gordo' ? 'flop' : 'aguila');
      if (p.state === 'alive') { // thrown back, stopped at walls/parapets
        const ux = dd > 0.05 ? (p.x - e.x) / dd : -Math.sin(e.yaw), uz = dd > 0.05 ? (p.z - e.z) / dd : -Math.cos(e.yaw);
        const q = { x: p.x, z: p.z };
        stepBody(q, ux * Lp.push, uz * Lp.push, P_RADIUS, p.y, 1.8);
        if (p.power?.id === 'gigante') sealIndoors(q, P_RADIUS * L.CHILE.giganteRadius, p.y, L.CHILE.giganteHeight);
        fortStairOnly(q, p.x, p.z, p.y, P_RADIUS, p.y);
        if (!insideSolid({ x: q.x, y: p.y + 0.6, z: q.z })) { p.x = q.x; p.z = q.z; p.y = this.ground(q.x, q.z, p.y + 0.5); p.groundY = p.y; p.airT = 0; p.hist = []; p.corr = [r2(p.x), r2(p.y), r2(p.z)]; }
        this.ev('kb', p.id);
      }
    }
  }
  // the gordo's bear hug: arms out, a beat to get away, then it squeezes whoever is still in reach
  grabStep(e, tg, dt) {
    const g = e.st.grab; e.state = 'grab'; e.grabT -= dt;
    if (tg) e.yaw = Math.atan2(-(tg.x - e.x), -(tg.z - e.z));
    this.stepEnemy(e, 0, 0, 0, dt, tg);
    if (e.grabT > 0) return;
    e.grabT = 0; e.gcool = g.cool; e.cool = e.st.every; e.act = 0.5;
    const hit = tg && tg.state === 'alive' && !tg.seat && Math.hypot(tg.x - e.x, tg.z - e.z) < g.reach && Math.abs(tg.y - e.y) < 1.6;
    if (hit) this.hurtPlayer(tg, g.damage * e.dmg, e, null, 'abrazo');
    this.ev('gs', e.id, hit ? 1 : 0);
  }
  // La Llorona drifts straight at you through walls, rises up to wherever you're standing, wails, and
  // every so often simply isn't where she was any more.
  etereo(e, tg, spd, dt, ps) {
    const st = e.st, dx = tg.x - e.x, dz = tg.z - e.z, d = Math.hypot(dx, dz) || 1;
    e.wailT -= dt; e.blinkT -= dt;
    if (e.wailT <= 0) {
      e.wailT = st.wail.every * (0.8 + this.rnd() * 0.4); e.state = 'wail'; e.act = 1.2; this.ev('wl', e.id);
      for (const p of ps) if (Math.hypot(p.x - e.x, p.z - e.z) < st.wail.radius) this.hurtPlayer(p, st.wail.damage * e.dmg, e, null, 'wail');
    }
    if (e.blinkT <= 0 && d > st.blink.min) { // appear behind the target
      e.blinkT = st.blink.every * (0.8 + this.rnd() * 0.5);
      const f = fwdOf(tg.yaw), nx = tg.x - f.x * st.blink.dist, nz = tg.z - f.z * st.blink.dist;
      if (inCanyon(nx, nz, e.st.radius)) { e.x = nx; e.z = nz; e.y = Math.max(terrain(nx, nz), tg.y - 0.2); this.ev('bk', e.id); }
    }
    const close = d < st.reach && Math.abs(tg.y - e.y) < 1.8;
    if (close) { e.state = 'hit'; if (e.cool <= 0) { e.cool = st.every; e.act = 0.4; this.hurtPlayer(tg, st.hit * e.dmg, e, null, 'llorona'); } }
    else { e.x += dx / d * spd * dt; e.z += dz / d * spd * dt; if (e.act <= 0) e.state = 'walk'; }
    canyonCollide(e, e.st.radius);
    const floor = terrain(e.x, e.z), want = Math.max(floor, tg.y - 0.1);
    e.y += Math.max(-2 * dt, Math.min(1.6 * dt, want - e.y)); if (e.y < floor) e.y = floor;
    e.yaw = Math.atan2(-dx, -dz);
  }
  // La Lechuza circles high, dives at open targets, and swoops down to doorways when players camp indoors
  flyer(e, tg, spd, dt) {
    const st = e.st, dx = tg.x - e.x, dz = tg.z - e.z, d = Math.hypot(dx, dz) || 1;
    const ground = terrain(e.x, e.z);
    const tb = buildingAt(tg.x, tg.z), tf = fortAt(tg.x, tg.z, tg.y);
    const onRoof = tb && tg.y >= (OPENINGS.find((o) => o.b === tb.id)?.y ?? 0) + tb.h - 0.1;
    const indoors = (!!tb && !onRoof) || !!tf;
    let cruise = Math.max(ground, tg.y) + st.fly.cruise;
    let vx = dx / d, vz = dz / d, vy = 0;
    if (e.swoop > 0) {
      e.swoop -= dt; e.state = 'swoop';
      const to = { x: tg.x - e.x, y: tg.y + 1.3 - e.y, z: tg.z - e.z }, l = Math.hypot(to.x, to.y, to.z) || 1;
      vx = to.x / l; vz = to.z / l; vy = to.y / l; spd = st.fly.swoop;
      if (l < st.reach) { if (e.cool <= 0) { e.cool = st.every; this.hurtPlayer(tg, st.hit * e.dmg, e, null, 'lechuza'); } e.swoop = 0; e.rise = 1.8; }
      const nx = e.x + vx * spd * dt, ny = e.y + vy * spd * dt, nz = e.z + vz * spd * dt;
      if (insideSolid({ x: nx, y: ny, z: nz })) { e.swoop = 0; e.rise = 1.2; } else { e.x = nx; e.y = ny; e.z = nz; }
    } else if (e.swoopWind > 0) {
      e.swoopWind -= dt; e.state = 'windup';
      e.x += (dx / d) * spd * 0.25 * dt; e.z += (dz / d) * spd * 0.25 * dt;
      e.y += Math.max(-2 * dt, Math.min(2 * dt, Math.max(ground + 2.2, tg.y + 3.2) - e.y));
      if (e.swoopWind <= 0) e.swoop = 1.5;
    } else {
      if (e.rise > 0) e.rise -= dt;
      if (d < st.fly.near && e.rise <= 0 && e.cool <= 0) {
        if (!indoors) { e.swoopWind = st.fly.windup || 0.45; e.state = 'windup'; this.ev('sh', e.id); }
        else {
          const ops = tb ? OPENINGS.filter((o) => o.b === tb.id && o.door) : (tf?.doors || []);
          const door = ops.slice().sort((a, b) => Math.hypot(a.out.x - e.x, a.out.z - e.z) - Math.hypot(b.out.x - e.x, b.out.z - e.z))[0];
          if (door) {
            const tx = door.out.x, tz = door.out.z, dd = Math.hypot(tx - e.x, tz - e.z) || 1;
            vx = (tx - e.x) / dd; vz = (tz - e.z) / dd;
            cruise = tg.y + 1.25;
            if (Math.hypot(door.out.x - e.x, door.out.z - e.z) < 3.5 && Math.abs(e.y - cruise) < 1.8) { e.swoopWind = st.fly.windup || 0.45; e.state = 'windup'; this.ev('sh', e.id); }
          }
        }
      }
      if (d < 5 && !indoors && e.swoop <= 0) { vx = -dz / d; vz = dx / d; } // circle overhead
      e.x += vx * spd * dt; e.z += vz * spd * dt;
      e.y += Math.max(-4 * dt, Math.min(5 * dt, cruise - e.y));
    }
    canyonCollide(e, e.st.radius);
    if (e.y < ground + 0.4) e.y = ground + 0.4;
    e.yaw = Math.atan2(-vx, -vz);
  }
  stepEnemy(e, vx, vz, spd, dt, tg) {
    const st = e.st;
    if (e.detour && (vx || vz)) { e.detour.t -= dt; vx = e.detour.x; vz = e.detour.z; if (e.detour.t <= 0) e.detour = null; }
    const vl = Math.hypot(vx, vz); if (vl > 1) { vx /= vl; vz /= vl; }
    const px = e.x, pz = e.z, py = e.y;
    const onStairBefore = onFortStair(px, pz, py) || onTowerStair(px, pz, py);
    e.x += vx * spd * dt; e.z += vz * spd * dt;
    for (const o of this.enemies) {
      if (o === e || o.dead || o.st.fly || o.st.etereo) continue;
      const ox = e.x - o.x, oz = e.z - o.z, od = Math.hypot(ox, oz), mm = (st.radius + o.st.radius) * 0.9;
      if (od < mm && od > 1e-4 && Math.abs(o.y - e.y) < 1.5) {
        const pushK = onStairBefore ? 0.15 : 0.5;
        const pushX = onStairBefore && o.st.heavy ? 0 : ox / od * (mm - od) * pushK;
        e.x += pushX; e.z += oz / od * (mm - od) * pushK;
      }
    }
    for (const p of this.players.values()) { if (!p.joined || !p.online || p.state === 'dead' || p.seat) continue; const ox = e.x - p.x, oz = e.z - p.z, od = Math.hypot(ox, oz), mm = st.radius + P_RADIUS * 0.9; if (od < mm && od > 1e-4 && Math.abs(p.y - e.y) < 1.5) { e.x = p.x + ox / od * mm; e.z = p.z + oz / od * mm; } }
    const dx = e.x - px, dz = e.z - pz;
    e.x = px; e.z = pz;
    stepBody(e, dx, dz, st.radius, py, st.height, true);
    const nextY = this.ground(e.x, e.z, py);
    fortStairOnly(e, px, pz, py, st.radius, nextY);
    e.y = this.ground(e.x, e.z, py);
    const face = tg && (e.state !== 'walk' || Math.hypot(tg.x - e.x, tg.z - e.z) < 12) ? { x: tg.x - e.x, z: tg.z - e.z } : vl > 0.1 ? { x: vx, z: vz } : null;
    if (face && !['windup', 'grab', 'slam'].includes(e.state)) e.yaw = Math.atan2(-face.x, -face.z);
    e.chk.t += dt;
    if (e.chk.t > 0.8) {
      const moved = Math.hypot(e.x - e.chk.x, e.z - e.chk.z);
      if (moved < 0.35 && vl > 0.3 && !e.detour && e.state === 'walk') {
        const stairNow = onFortStair(e.x, e.z, e.y), tStair = stairNow ? null : onTowerStair(e.x, e.z, e.y);
        if (stairNow) {
          const cx = stairNow.id === 'norte' ? 7.0 : -7.0;
          const nudge = Math.sign(cx - e.x) || 1;
          e.detour = { x: nudge * 0.35, z: vz >= 0 ? 0.9 : -0.9, t: 0.45 };
        } else if (tStair) {
          e.detour = { x: vx, z: vz, t: 0.35 };
        } else {
          const org = { x: e.x, y: e.y + 0.55, z: e.z };
          const lFree = wallDist(org, { x: -vz, y: 0, z: vx }, 2.2, true);
          const rFree = wallDist(org, { x: vz, y: 0, z: -vx }, 2.2, true);
          const sgn = lFree > rFree + 0.1 ? 1 : rFree > lFree + 0.1 ? -1 : (this.rnd() < 0.5 ? 1 : -1);
          e.detour = { x: -vz * sgn, z: vx * sgn, t: 0.9 };
        }
        e.stuck = (e.stuck || 0) + 1;
        if (e.stuck >= 2) { e.route = null; e.door = null; e.repos = null; e.side = -e.side; e.strafe = -e.strafe; }
        if (e.stuck >= 4 && !buildingAt(e.x, e.z) && !fortAt(e.x, e.z, e.y)) {
          const esc = nearestOutdoor(e.x, e.z, e.y, st.radius, Math.min(st.height, 2.2));
          if (esc.moved) { e.x = esc.x; e.y = esc.y; e.z = esc.z; e.fortRoute = null; e.detour = null; }
          e.stuck = 0;
        }
      } else if (moved > 1) e.stuck = 0;
      e.chk = { x: e.x, z: e.z, t: 0 };
    }
  }

  // The interior flights connect the nave to the west arch. Turn through
  // the south arch before heading across the roof (or reverse when leaving).
  missionGoal(e, tg) {
    const level = p => {
      if (onTowerDeck(p.x,p.z,p.y)) return 2.5;
      if (onTowerStair(p.x,p.z,p.y)) return p.x > TOWER_STAIR.turn ? 1.5 : .5;
      return onBuildingRoof(p.x,p.z,p.y)?.id === 'mision' ? 4.5 : -.5;
    };
    const from = level(e), to = level(tg);
    if (from === to) {
      e.towerPath = null;
      return from > 0 ? { x:tg.x, z:tg.z, direct:true } : null;
    }
    const dir = Math.sign(to-from);
    if (e.towerPath?.dir !== dir) e.towerPath = { dir, i:dir > 0 ? Math.ceil(from) : Math.floor(from) };
    const path = e.towerPath;
    let pt = TOWER_ROUTE[path.i];
    if (pt && Math.hypot(e.x-pt.x,e.z-pt.z) < .35) {
      path.i += dir;
      pt = TOWER_ROUTE[path.i];
    }
    if (!pt || (path.i-to)*dir > 0) return { x:tg.x, z:tg.z, direct:true };
    return { ...pt, direct:false };
  }

  // Both ends of the north gallery lead back through the house. Follow the
  // open balcony corner when moving between the bridge and the east porch.
  mansionGoal(e,tg) {
    const AT = { ground:-.5, stair:.5, up:2.5, balcony:4.5, northBalcony:5.5, bridge:6.5 };
    const ez=mansionZone(e.x,e.z,e.y), tz=mansionZone(tg.x,tg.z,tg.y)||'ground';
    const outside = z => z==='northBalcony' || z==='bridge';
    const z=(MANSION_BRIDGE.z0+MANSION_BRIDGE.z1)/2;
    if (!ez && outside(tz) && overRidgeFace(e.x,e.z,e.y)) {
      return Math.abs(e.z-z)>.4 ? this.around(e,{x:-33.5,z},null) : {x:-19,z};
    }
    if (outside(ez) || (ez==='balcony' && outside(tz))) {
      e.mRoute=null;
      if(outside(ez) && outside(tz)) return {x:tg.x,z:tg.z,direct:true};
      if(ez==='balcony') return {x:-7.2,z};
      return Math.abs(e.x+7.2)<.42 ? MANSION_ROUTE.at(-1) : {x:-7.2,z};
    }
    if (!ez || ez === tz) { e.mRoute = null; return ez && ez !== 'ground' ? { x: tg.x, z: tg.z, direct: true } : null; }
    const dir = AT[tz] > AT[ez] ? 1 : -1;
    if (!e.mRoute || e.mRoute.dir !== dir) e.mRoute = { dir, k: dir > 0 ? Math.ceil(AT[ez]) : Math.floor(AT[ez]) };
    const r = e.mRoute; // square up to the foot of the stair (k 0) closely: the big ones only just fit up it
    if (Math.hypot(MANSION_ROUTE[r.k].x - e.x, MANSION_ROUTE[r.k].z - e.z) < (r.k === 0 ? 0.3 : 0.8)) r.k = Math.max(0, Math.min(MANSION_ROUTE.length - 1, r.k + dir));
    return { x: MANSION_ROUTE[r.k].x, z: MANSION_ROUTE[r.k].z, direct: false };
  }

  // Where should e head for to reach tg? Returns a point ({x,z,direct}).
  // Ground enemies only enter and leave buildings through doorways (never windows), and climb forts via their single staircase.
  goalFor(e, tg, dt) {
    const bunker=bunkerGoal(e,tg,SECRET.doors);
    let approach=bunker?.approach;
    if (bunker) e.leavingBunker=!!bunker.leaving;
    if (approach) {
      const {x,z}=approach;
      tg={x,z,y:terrain(x,z)};
    } else if (bunker) return bunker;
    const mine=VOIDS[0], below=p=>p.y<CREST.y-.001 && p.x<-6 &&
      (p.x<MINE_CRATES.x0 || p.z<-74) && passageIndex(p,mine)>=0;
    const inMine=below(e), intoMine=below(tg);
    if (inMine || intoMine || SECRET.crack || inWorks(e) || inWorks(tg) || e.y>=CREST.y-.25 || tg.y>=CREST.y-.25) {
      // With the crates intact the only approach to the mine is over the
      // crest. Switch staircases there instead of steering into the rock.
      const west=inMine || (intoMine && (e.y>=CREST.y-.25 || (SECRET.crack && !inWorks(e))));
      const passage = west || (SECRET.crack && !inWorks(e) && !inWorks(tg)) ? mine : PLANT;
      const leave = passage===PLANT ? {x:38,z:-48,direct:false} : {x:-31,z:-4,direct:false};
      const from=passageIndex(e,passage), top=passage.segs.length;
      const viaTop=passage===PLANT ? intoMine : inWorks(tg) || (!SECRET.crack && !intoMine);
      const to=viaTop ? top : passageIndex(tg,passage);
      if (from < 0 && to >= 0) {
        const [x,z,y] = passage.nodes[0];
        approach={x,z,y};
        tg=approach;
      }
      if (from >= 0) {
        if (passage===mine) {
          const next=mineRoomGoal(e,tg,from,to);
          if (next) return next;
        }
        if (from === top) {
          if (to === top) return crestGoal(e,tg);
          const [x,z] = passage.nodes[top];
          if (Math.hypot(e.x-x,e.z-z) >= .55) return crestGoal(e,{x,z});
        }
        if (to < 0 && from === 0) return leave;
        const step = to > from ? 1 : -1;
        let i = step > 0 ? Math.floor(from)+1 : Math.ceil(from)-1;
        if (i >= 0 && i <= top && Math.hypot(e.x-passage.nodes[i][0],e.z-passage.nodes[i][1]) < .55) i += step;
        if (i < 0) return leave;
        if (!viaTop && to>=0 && (i-to)*step > 0) return { x:tg.x, z:tg.z, direct:true };
        // Complete the last half-step before handing off to the other
        // hatch. The waypoint look-ahead may already be past the top.
        const [x,z] = passage.nodes[Math.min(i,top)];
        return { x,z,direct:false };
      }
    }
    const eb = buildingAt(e.x, e.z), tb = buildingAt(tg.x, tg.z) || (['balcony','northBalcony','bridge'].includes(mansionZone(tg.x,tg.z,tg.y)) ? BUILDINGS[2] : null);
    const ef = fortAt(e.x, e.z, e.y), tf = fortAt(tg.x, tg.z, tg.y + 0.01);
    const eStair = onFortStair(e.x, e.z, e.y), tgStair = onFortStair(tg.x, tg.z, tg.y);
    const fort = fortRects.find((f) => (tg.y > f.y + 2.4 && tg.x > f.x0 - 0.5 && tg.x < f.x1 + 0.5 && tg.z > f.z0 - 0.5 && tg.z < f.z1 + 0.5) || tgStair?.id === f.id);
    const near = (pt, r) => Math.hypot(pt.x - e.x, pt.z - e.z) < r;
    // Descend before routing into a different building.
    const onHighFort = fortRects.find((f) => e.y > f.y + 0.6 && e.x > f.x0 - 2.6 && e.x < f.x1 + 2.6 && e.z > f.z0 - 0.6 && e.z < f.z1 + 0.6);
    if (onHighFort?.id === 'sur' && e.y > RADIO.y-.65) {
      const inside = inRadio(e.x,e.y,e.z), visit = inRadio(tg.x,tg.y,tg.z);
      if (inside !== visit) {
        const door = (RADIO.door0 + RADIO.door1)/2;
        if (e.x > RADIO.x0 && e.z > RADIO.z1) return { x: -1, z: RADIO.z1+1.15, via:true };
        if (Math.abs(e.z-door) > .42 || Math.abs(e.x-RADIO.x0) > 1.3)
          return { x: RADIO.x0 + (inside ? 1.1 : -1.1), z:door, via:true };
        return { x: RADIO.x0 + (inside ? -1.1 : 1.1), z:door, via:true };
      }
    }
    if (onHighFort && (!fort || fort.id !== onHighFort.id)) {
      e.route = null; e.door = null; e.fortRoute = null;
      const down = [...FORT_ROUTES[onHighFort.id][0]].reverse();
      if (!e.fortDown || e.fortDown.f !== onHighFort.id) {
        const onStair = Math.abs(e.x) > 5.8;
        const step = onStair ? (e.y > onHighFort.y + 2.8 ? 1 : 2) : 0;
        e.fortDown = { f: onHighFort.id, down, step };
      }
      const fd = e.fortDown;
      if (fd.step < down.length - 1 && near(down[fd.step], 0.9)) fd.step++;
      return { x: down[fd.step].x, z: down[fd.step].z, direct: false };
    } else e.fortDown = null;
    if (eb?.id === 'mision') {
      const next = this.missionGoal(e,tg);
      if (next) return next;
    } else e.towerPath = null;
    const upstairs = this.mansionGoal(e, tg);
    if (upstairs) return upstairs;
    const pickOp = (bid) => {
      const ops = OPENINGS.filter((o) => o.b === bid && o.door).map((o) => ({ o, d: Math.hypot(o.out.x - e.x, o.out.z - e.z) })).sort((a, b) => a.d - b.d);
      return ops[Math.min(ops.length - 1, this.rnd() < 0.7 ? 0 : 1)].o;
    };
    // already inside the target's building, or both outside: no route through a doorway needed
    if (e.route && ((e.route.dir === 'in' && eb && eb.id === e.route.bid) || (e.route.dir === 'out' && !eb) || (e.route.dir === 'in' && tb?.id !== e.route.bid) || (e.route.dir === 'out' && eb && eb.id !== e.route.bid))) e.route = null;
    if (eb && eb !== tb) { // get out first
      if (!e.route || e.route.dir !== 'out') { const op = pickOp(eb.id); e.route = { dir: 'out', bid: eb.id, op: op.i, stage: 0 }; }
    } else if (tb && eb !== tb) {
      if (!e.route || e.route.dir !== 'in' || e.route.bid !== tb.id) { const op = pickOp(tb.id); e.route = { dir: 'in', bid: tb.id, op: op.i, stage: 0 }; }
    } else e.route = null;
    if (e.route) {
      const op = OPENINGS[e.route.op], from = e.route.dir === 'in' ? op.out : op.in, to = e.route.dir === 'in' ? op.in : op.out;
      if (e.route.stage === 1 && !near(from, 1.8)) e.route.stage = 0;
      if (e.route.stage === 0) {
        if (!near(from, 0.9)) return westApproach(e,from) || this.around(e, from, e.route.dir === 'in' ? null : eb.id);
        e.route.stage = 1;
      }
      return to;
    }
    const doorStep = (f, out) => {
      const dest = out ? (fort?.id && FORT_ROUTES[fort.id] ? FORT_ROUTES[fort.id][0][0] : tg) : null;
      if (!e.door || e.door.f !== f.id || e.door.out !== out) {
        const dd = f.doors.map((d) => ({
          d,
          k: Math.hypot((out ? d.in : d.out).x - e.x, (out ? d.in : d.out).z - e.z)
            + (out && dest ? 0.85 * Math.hypot(dest.x - d.out.x, dest.z - d.out.z) : 0),
        })).sort((a, b) => a.k - b.k)[0].d;
        e.door = { f: f.id, out, d: dd, stage: 0 };
      }
      const a = out ? e.door.d.in : e.door.d.out, b = out ? e.door.d.out : e.door.d.in;
      if (e.door.stage === 1 && !near(a, 1.8)) e.door.stage = 0;
      if (e.door.stage === 0 && near(a, 0.9)) e.door.stage = 1;
      if (e.door.stage === 0) return out ? a : this.around(e, a, null);
      return b;
    };
    // inside a fort's ground floor and target isn't in that same ground floor: step out through the nearest useful doorway first
    if (ef && ef !== tf) { e.fortRoute = null; e.fortDown = null; return doorStep(ef, true); }
    // both on the same fort staircase: chase straight up or down the tread
    if (tgStair && eStair?.id === tgStair.id) {
      e.door = null; e.fortDown = null;
      return { x: tgStair.id === 'norte' ? 7.0 : -7.0, z: tg.z, direct: false };
    }
    // Ground enemies take the stairs. The crate jumps are for players.
    const clearX = e.fortRoute?.f === fort?.id ? 5.05 : 5.55;
    const upTop = fort && e.y > fort.y + 2.5 && Math.abs(e.x) < clearX && e.z > fort.z0 && e.z < fort.z1;
    if (fort && !upTop) {
      e.door = null; e.fortDown = null;
      const way = FORT_ROUTES[fort.id][0];
      if (!e.fortRoute || e.fortRoute.f !== fort.id) {
        const hi = e.y - fort.y;
        const onTopLanding = hi > 2.75 && (fort.id === 'norte' ? e.z <= -55.85 : e.z >= 55.85);
        const step = onTopLanding ? 2 : hi > 0.3 ? 1 : 0;
        e.fortRoute = { f: fort.id, way, step };
      }
      const fr = e.fortRoute;
      if (fr.step === 0) {
        const alignTol = Math.max(0.45, 0.85 - Math.max(0, e.st.radius - 0.45));
        if (near(way[0], 1.0) && Math.abs(e.x - way[0].x) <= alignTol) fr.step = 1;
      } else if (fr.step < way.length && near(way[fr.step], 0.9)) {
        fr.step++;
      }
      if (fr.step >= way.length) fr.step = way.length - 1;
      if (fr.step === 1 && e.y < fort.y + 0.3 && !near(way[0], 2.5)) fr.step = 0;
      if (fr.step < way.length) {
        if (fr.step === 0) { const g = this.around(e, way[0], null); g.direct = false; return g; }
        return { x: way[fr.step].x, z: way[fr.step].z, direct: false };
      }
    } else e.fortRoute = null;
    // target inside a fort's ground floor: go round to one of its doorways rather than into the wall
    if (tf && ef !== tf) return doorStep(tf, false);
    e.door = null;
    if (approach || e.leavingBunker) {
      const next=canyonGoal(e,approach || tg,!!approach);
      // Keep following the escape route until clear of the cave bends.
      if (approach || !next) e.leavingBunker=false;
      if (next) return next;
    }
    const g = this.around(e, tg, eb?.id); g.direct = !g.via; return g;
  }
  // Head for p, walking round any building or fort in the way (except the one we are in or heading into).
  around(e, p, skip) {
    // Aim at the end opening from the forecourt. A direct line to the
    // far alcove threads between a boulder and the solid west cave wall.
    if(p.x>30.6 && Math.abs(p.z)>33 && Math.abs(p.z)<54 &&
       e.x>12 && e.x<25.8 && Math.sign(p.z)===Math.sign(e.z) && Math.abs(e.z)>30)
      p={x:31.8,z:Math.sign(p.z)*51};
    // Follow the clear strip behind the cover rocks. Cut toward the
    // destination only after clearing the last projection along the way.
    if(e.x<-28.75 && p.x<-28.75 && Math.abs(e.z-p.z)>3 && Math.abs(p.z)<51) {
      if(Math.abs(e.x+33.5)>.4 && !OBSTACLES.some(b=>b.id==='outcrop' && segHitsRect(e,{x:-33.5,z:e.z},b,e.st.radius)))
        return {x:-33.5,z:e.z,via:true};
      if(Math.abs(e.x+33.5)<=.4) return {x:-33.5,z:p.z,via:true};
    }
    const to = p; if (p.y !== undefined && overRidgeFace(p.x, p.z, p.y)) p = { x: Math.min(p.x, RIDGE_FACE.x0 - 0.9), z: p.z }; // on El Paso Alto's lip: up top, just behind it
    const rad = e.st?.radius || 0.5, pad = rad + 0.15;
    const hitObs = (pt, self) => OBSTACLES.some((o) => o !== self && o.id !== skip && pt.x > o.x0 - rad && pt.x < o.x1 + rad && pt.z > o.z0 - rad && pt.z < o.z1 + rad);
    const segHitObs = (a, b) => OBSTACLES.some((o) => o.id !== skip && segHitsRect(a, b, o, rad * 0.9));
    // Find the nearest intersecting obstacle without allocating or sorting every tick.
    const hits = [];
    for (let i = 0; i < AROUND_OBS.length; i++) {
      const r = AROUND_OBS[i];
      if (r.id && r.id === skip) continue;
      if (r.id === 'paso_alto' && overRidgeFace(e.x, e.z, e.y)) continue; // up top: just drop off the face
      if (p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1) continue;
      if (e.x > r.x0 && e.x < r.x1 && e.z > r.z0 && e.z < r.z1) continue; // standing in it (a stair, a deck): no detour
      if (!segHitsRect(e, p, r, r.rock ? rad : 0.5)) continue;
      const dx = Math.max(r.x0 - e.x, 0, e.x - r.x1), dz = Math.max(r.z0 - e.z, 0, e.z - r.z1);
      hits.push({ r, d2: dx * dx + dz * dz });
    }
    if (hits.length > 1) hits.sort((a, b) => a.d2 - b.d2);
    for (let hi = 0; hi < hits.length; hi++) {
      const r = hits[hi].r;
      const m = r.rock ? pad + 0.35 : 1.5, cs = [
        { x: r.x0 - m, z: r.z0 - m }, { x: r.x1 + m, z: r.z0 - m },
        { x: r.x0 - m, z: r.z1 + m }, { x: r.x1 + m, z: r.z1 + m },
      ].map((c) => clampInCanyon({ ...c }, pad));
      let best = null, bd = Infinity;
      for (const c of cs) {
        if (Math.hypot(c.x - e.x, c.z - e.z) < 0.6) continue;
        const blockedCorner = insideSolid({ x: c.x, y: this.ground(c.x, c.z, 50) + 0.6, z: c.z });
        const cost = Math.hypot(c.x - e.x, c.z - e.z) + Math.hypot(p.x - c.x, p.z - c.z)
          + (segHitsRect(e, c, r, r.rock ? 0.05 : 0.3) ? 40 : 0) + (segHitsRect(c, p, r, 0.3) ? 20 : 0)
          + (hitObs(c, r) || (r.rock && segHitObs(e, c)) || blockedCorner ? 80 : 0);
        if (cost < bd) { bd = cost; best = c; }
      }
      if (best) return { x: best.x, z: best.z, via: true };
    }
    return { x: to.x, z: to.z };
  }

  projectiles(dt) {
    const ps = this.alive();
    const crossesBubble = (a, b) => {
      const r = L.EQUIP.burbuja.radius;
      return this.equips.some((f) => f.kind === 'burbuja'
        && (Math.hypot(a.x - f.x, a.y - (f.y + 0.6), a.z - f.z) < r) !== (Math.hypot(b.x - f.x, b.y - (f.y + 0.6), b.z - f.z) < r));
    };
    for (let i = this.notes.length - 1; i >= 0; i--) {
      const n = this.notes[i]; n.life -= dt; let gone = n.life <= 0;
      for (let s = 0; s < 3 && !gone; s++) {
        if (n.grav) n.vy -= n.grav * (dt / 3);
        const was = { x: n.x, y: n.y, z: n.z };
        n.x += n.vx * dt / 3; n.y += n.vy * dt / 3; n.z += n.vz * dt / 3;
        if (n.y < (voidFloor(n.x,n.z,n.y) ?? terrain(n.x, n.z)) || this.segBlocked(was, n)) { gone = true; break; }
        const hit = ps.find((p) => Math.hypot(n.x - p.x, (n.y - p.y - 1.0) * 0.8, n.z - p.z) < 0.65);
        if (hit) { this.hurtPlayer(hit, n.dmg, { x: n.fx, z: n.fz }, null, 'note'); gone = true; }
        else if (crossesBubble(was, n)) { this.ev('blk', null); gone = true; }
      }
      if (gone) this.notes.splice(i, 1);
    }
    // projectiles: rockets, needles, plasma orbs, grenade launcher rounds, acid globs, and bolts
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i], w = WEAPONS[s.w], by = this.players.get(s.by); s.life -= dt; s.age += dt;
      let gone = s.life <= 0;
      if (gone && (s.kind === 'grenade_shot' || s.kind === 'fuel_rod')) {
        this.blast(s, w.radius, w.damage, by, s.kind, 'grenade', 0.45, L.SHOVE[s.kind] || 2);
      }
      // Keep the faster rounds from skipping narrow targets between samples.
      const fast = s.kind === 'plasma_orb' || s.kind === 'grenade_shot' || s.kind === 'fuel_rod';
      const steps = fast ? Math.max(4, Math.ceil(Math.hypot(s.vx,s.vy,s.vz)*dt/.25)) : 4;
      for (let k = 0; k < steps && !gone; k++) {
        const h = dt / steps;
        if (s.grav) s.vy -= s.grav * h;
        if (s.kind === 'needle' && s.tgt && s.age >= 0.09) { // steer smoothly after leaving the gun barrel straight
          const T = s.tgt.e && !s.tgt.e.dead ? { x: s.tgt.e.x, y: this.lift(s.tgt.e) + s.tgt.e.st.height * 0.55, z: s.tgt.e.z } : s.tgt.q && s.tgt.q.state === 'alive' ? { x: s.tgt.q.x, y: s.tgt.q.y + 1, z: s.tgt.q.z } : null;
          if (T) { const v = { x: T.x - s.x, y: T.y - s.y, z: T.z - s.z }, l = Math.hypot(v.x, v.y, v.z) || 1, sp = Math.hypot(s.vx, s.vy, s.vz), a = Math.min(1, h * 7); s.vx += (v.x / l * sp - s.vx) * a; s.vy += (v.y / l * sp - s.vy) * a; s.vz += (v.z / l * sp - s.vz) * a; }
        }
        const wasS = { x: s.x, y: s.y, z: s.z };
        const nx = s.x + s.vx * h, ny = s.y + s.vy * h, nz = s.z + s.vz * h;
        const next = { x:nx, y:ny, z:nz };
        if (crossesArmor(wasS,next)) {
          if (s.kind === 'rocket') this.blast(s, w.radius, w.damage, by, 'rocket', 'grenade', .38, L.SHOVE.rocket);
          else if (s.kind === 'plasma_orb') this.blast(s, w.chargeRadius || 4.2, w.chargeDamage || 120, by, 'plasma_orb', 'grenade', 0.3, L.SHOVE.plasma_orb, { stun: w.chargeStun || 2.5, shieldStrip: !!w.chargeShieldStrip });
          else if (s.kind === 'grenade_shot' || s.kind === 'fuel_rod') this.blast(s, w.radius, w.damage, by, s.kind, 'grenade', 0.45, L.SHOVE[s.kind] || 2);
          gone = true;
          break;
        }
        const railHit = trainCover(this.truckBody,wasS,{x:nx-wasS.x,y:ny-wasS.y,z:nz-wasS.z})<=1;
        const domeHit = crossesBubble(wasS, next);
        let hitE = null, hitQ = null, head = false;
        if (!domeHit && !railHit) {
          for (const e of this.enemies) {
            if (e.dead) continue; const cy = this.lift(e) + e.st.height * 0.5;
            if (Math.hypot(nx - e.x, (ny - cy) * (e.st.height > 1.5 ? 0.6 : 1), nz - e.z) < e.st.radius + 0.3) { hitE = e; const hd = L.headOf(e.type, e.x, this.lift(e), e.z, e.yaw); head = Math.hypot(nx - hd.x, ny - hd.y, nz - hd.z) < hd.r + 0.15; break; }
          }
          if (!hitE) for (const q of ps) { if (q.id === s.by && s.age < 0.4) continue; if (q.id === s.by && (s.kind === 'needle' || s.kind === 'bolt')) continue; if (Math.hypot(nx - q.x, (ny - q.y - 1) * 0.7, nz - q.z) < 0.6) { hitQ = q; head = ny > q.y + 1.4; break; } }
        }
        const fl = voidFloor(nx,nz,ny) ?? terrain(nx,nz);
        const hitJeep = s.kind !== 'needle' && !domeHit && !hitE && !hitQ && this.jeepAt(nx, ny, nz);
        const wall = railHit || insideSolid(next) || ny < fl || !!hitJeep;
        if ((s.kind === 'grenade_shot' || s.kind === 'fuel_rod') && !hitE && !hitQ && !hitJeep && !domeHit && wall && s.bounces > 0) {
          if (s.kind === 'fuel_rod') this.spillAcid(wasS, s.by);
          s.bounces--;
          if (ny < fl + 0.05) { s.vy = Math.abs(s.vy) * 0.62; s.vx *= 0.85; s.vz *= 0.85; s.y = fl + 0.14; }
          else { s.vx = -s.vx * 0.65; s.vz = -s.vz * 0.65; s.vy *= 0.75; }
          continue;
        }
        // Detonate on the exposed face so residue cannot land inside a wall.
        if (!(fast && wall)) { s.x = nx; s.y = ny; s.z = nz; }
        if (s.kind === 'rocket' && (domeHit || hitE || hitQ || wall)) { this.blast(s, w.radius, w.damage, by, 'rocket', 'grenade', 0.38, L.SHOVE.rocket); gone = true; }
        else if (s.kind === 'plasma_orb' && (domeHit || hitE || hitQ || wall)) { this.blast(s, w.chargeRadius || 4.2, w.chargeDamage || 120, by, 'plasma_orb', 'grenade', 0.3, L.SHOVE.plasma_orb, { stun: w.chargeStun || 2.5, shieldStrip: !!w.chargeShieldStrip }); gone = true; }
        else if ((s.kind === 'grenade_shot' || s.kind === 'fuel_rod') && (domeHit || hitE || hitQ || wall)) { this.blast(s, w.radius, w.damage, by, s.kind, 'grenade', 0.45, L.SHOVE[s.kind] || 2); gone = true; }
        else if (s.kind === 'bolt' && hitJeep) {
          const hit = {};
          this.rayJeep(hitJeep, wasS, { x:nx-wasS.x, y:ny-wasS.y, z:nz-wasS.z }, hit);
          this.hurtJeep(hitJeep, w.damage, by, 'gun', wasS, hit.tire, s.w);
          gone = true;
        } else if (s.kind === 'bolt' && (domeHit || wall)) gone = true;
        else if (s.kind === 'bolt' && (hitE || hitQ)) {
          const dmg = w.damage * (head ? w.head : 1);
          if (hitE) this.hurtEnemy(hitE, dmg, head ? 'head' : 'gun', by, wasS, { head, stun: w.stun, push: L.SHOVE[s.w] });
          else this.hurtPlayer(hitQ, dmg, { x: wasS.x, z: wasS.z }, by, head ? 'head' : 'gun', head, false, s.w);
          gone = true;
        } else if (s.kind === 'needle' && domeHit) gone = true;
        else if (s.kind === 'needle' && (hitE || hitQ)) {
          const tgt = hitE || hitQ, dmg = w.damage * (head ? w.head : 1);
          if (hitE) {
            this.hurtEnemy(hitE, dmg, head ? 'head' : 'gun', by, null, { head });
            this.trackNeedle(tgt, true, by, w);
          } else if (this.hurtPlayer(hitQ, dmg, { x: s.x, z: s.z }, by, head ? 'head' : 'gun', head, false, s.w)) {
            this.trackNeedle(tgt, false, by, w);
          }
          gone = true;
        } else if (wall) gone = true;
      }
      if (gone && s.w === 'plasma' && s.life > 0)
        this.ev('ion', r2(s.x), r2(s.y), r2(s.z));
      if (gone) this.shots.splice(i, 1);
    }
    // grenades. Does the straight line a to b run into a wall, rock, or bubble dome?
    const B = L.BOUNCE, blocked = (a, b) => { if (insideSolid(b) || crossesBubble(a, b)) return true; const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz); return l > 1e-6 && this.shotDistance(a, { x: dx / l, y: dy / l, z: dz / l }, l, true) < l - 1e-6; };
    for (let i = this.nades.length - 1; i >= 0; i--) {
      const g = this.nades[i]; g.fuse -= dt; g.age += dt;
      if (g.on) { // stuck to something: ride along with it
        if (g.on.e) { if (!g.on.e.dead) { g.x = g.on.e.x + g.on.dx; g.y = this.lift(g.on.e) + g.on.dy; g.z = g.on.e.z + g.on.dz; } }
        else if (g.on.q) { if (g.on.q.state !== 'dead') { g.x = g.on.q.x + g.on.dx; g.y = g.on.q.y + g.on.dy; g.z = g.on.q.z + g.on.dz; } }
      } else for (let s = 0; s < 4; s++) { // four short steps a tick: a throw covers 40 cm in one, a thin wall is not much more
        const h = dt / 4, was = { x: g.x, y: g.y, z: g.z };
        g.vy -= 18 * h; g.x += g.vx * h; g.y += g.vy * h; g.z += g.vz * h;
        // Sample at grenade substeps so a fast skip across the water counts.
        // Keep the grenade's fuse and never restart an active warning or jet.
        if (this.bfPh === 'idle' && g.vy <= 0 &&
            Math.hypot(g.x - BUFADORA.x, g.z - BUFADORA.z) <= BUFADORA.r &&
            g.y <= (surfaceAt(g.x,g.z,this.flood ? this.t-this.flood.at : -1) ?? creekWaterY(BUFADORA.z)) + .15) {
          this.bufNext = Math.min(this.bufNext ?? Infinity, this.t + BF.warn);
          this.bfPh = 'warn';
          this.ev('bfw');
        }
        if (g.kind === 'sticky') {
          const e = this.enemies.find((q) => !q.dead && Math.hypot(g.x - q.x, (g.y - this.lift(q) - q.st.height * 0.55) * 0.7, g.z - q.z) < q.st.radius + L.STICKY.grab);
          const pl = !e && ps.find((q) => (q.id !== g.by || g.age > 0.5) && Math.hypot(g.x - q.x, (g.y - q.y - 1) * 0.7, g.z - q.z) < 0.7);
          if (e || pl) { const o = e || pl, oy = e ? this.lift(e) : pl.y; g.on = { e, q: pl, dx: (g.x - o.x) * 0.5, dy: Math.max(0.4, g.y - oy), dz: (g.z - o.z) * 0.5 }; g.fuse = Math.min(g.fuse, L.STICKY.stuckFuse); this.ev('st', g.id, e ? 1 : pl ? 2 : 0); break; }
        }
        const floor = this.ground(g.x, g.z, was.y) + 0.12;
        const solid = blocked(was, g);
        if (g.kind === 'sticky' && (g.y < floor || solid)) { if (solid) { g.x = was.x; g.y = was.y; g.z = was.z; } else g.y = floor; g.on = { wall: true }; g.vx = g.vy = g.vz = 0; g.fuse = Math.min(g.fuse, L.STICKY.stuckFuse); this.ev('st', g.id, 0); break; }
        const hitFloor = g.y < floor;
        if (hitFloor) { // the ground, a roof, a crate: a real drop bounces (and says so), a slow one just rolls to a stop
          const drop = -g.vy; g.y = floor;
          if (drop > B.min) { g.vy = drop * B.up; g.vx *= B.keep; g.vz *= B.keep; if (drop > 3) this.ev('bn', g.id, r1(Math.min(1, drop / 12))); }
          else { g.vy = 0; const k = Math.exp(-B.roll * h); g.vx *= k; g.vz *= k; }
        }
        if (hitFloor ? blocked(was, g) : solid) { // a wall or a rock: step back and come off whichever face it met, keeping most of what ran along it
          const sx = blocked(was, { x: g.x, y: was.y, z: was.z }), sz = blocked(was, { x: was.x, y: was.y, z: g.z }), sy = !sx && !sz && blocked(was, { x: was.x, y: g.y, z: was.z });
          const pace = Math.hypot(g.vx, g.vz);
          g.x = was.x; g.y = was.y; g.z = was.z;
          // Loose stone absorbs a direct hit on either face. Let a frag
          // drop at the crates and run down its normal fuse.
          const b=MINE_CRATES;
          const crateHit = sx && !SECRET.crack && g.x>=b.x0-.6 && g.x<=b.x1+.6 &&
            g.z>b.z0 && g.z<b.z1 && g.y>b.y0 && g.y<b.y1;
          if (sx || sz) { g.vx *= sx ? (crateHit ? -.06 : -B.wall) : B.slide; g.vz *= sz ? -B.wall : B.slide; }
          else if (sy) { g.vy *= -B.wall; g.vx *= B.slide; g.vz *= B.slide; }
          else { g.vx *= -B.wall; g.vz *= -B.wall; } // clipped a corner: straight back
          if (pace > 4) this.ev('bn', g.id, r1(Math.min(1, pace / 15)));
        }
        // Projectiles inside a carved passage must stay in that passage.
        if (!inVoid(g.x,g.z,g.y-.12)) clampInCanyon(g,.12);
      }
      if (g.fuse <= 0) { this.explode(g); this.nades.splice(i, 1); }
    }
  }
  // ---- La Presa's secrets (map.js SECRET): opened in a match, shut again for the next one
  rollOrbitalCode() {
    let code = '';
    while (!code || /^(\d)\1{3}$/.test(code)) {
      code = '';
      for (let i = 0; i < 4; i++) code += Math.floor(this.rnd() * 10);
    }
    return code;
  }
  shutSecrets(keepCode = false) {
    for (const p of this.players.values()) if (p.seat === 'c' || p.seat === 'm') this.exitJeep(p, true);
    this.doorReady = BLAST_DOORS.map(() => 0);
    Object.assign(SECRET, { crack: false, doors: 0, flood: 0, orbital: 0, radioOpen: true, parked: parkedCart(CART.top) });
    this.cart = { d: CART.top, dir: 0, at: 0, rider: null, hit: new Set() };
    this.flood = null;
    this.orbital = null;
    if (!keepCode) this.orbitalCode = this.rollOrbitalCode();
    this.refillWave = 0;
    this.refillAt = 0;
    this.abuela = null;
    this.keys = KEY_HOOKS.map(hook => ({ ...hook }));
    this.gunReady = POWER_GUNS.map(() => 0);
  }
  openSecret(k, by) {
    if (k !== 'crack' || SECRET[k]) return false;
    SECRET[k] = true;
    this.ev('sc', k, by?.id ?? null);
    return true;
  }
  // The only radio is inside Sur's fort. Leave it available for practice.
  radioOffline() {
    return this.mode === 'teams' && this.pvpLive();
  }
  tryCode(p, code, target) {
    if (p.state !== 'alive') return false;
    if (target === 'orbital') {
      if (this.radioOffline() || (this.phase === 'lobby' && !p.ready) || !inRadio(p.x,p.y,p.z) || SECRET.orbital || Math.hypot(p.x - ORBITAL_CONSOLE.x, p.z - ORBITAL_CONSOLE.z) > ORBITAL_CONSOLE.range + 0.6 || Math.abs(p.y - ORBITAL_CONSOLE.y) > 1.8) return false;
      if (this.t < (p.codeAt || 0)) return false;
      p.codeAt = this.t + 1;
      if (code === this.orbitalCode) return this.startOrbital(p);
      this.ev('cx', p.id); return false;
    }
    return false;
  }
  // A key occupies exactly one hook, carrier, dropped location or refill slot.
  carriedKey(p) {
    return this.keys.find(k => k.owner === p.id);
  }
  dropKey(p) {
    const k = this.carriedKey(p);
    if (!k) return;
    const { x,z } = p;
    const y = this.ground(x,z,p.y);
    Object.assign(k,{ x,y,z,owner:null,homeAt:this.t+60 });
  }
  canReachPickup(p,k,r) {
    if (Math.abs(k.y-p.y)>1.6 || Math.hypot(k.x-p.x,k.z-p.z)>r) return false;
    return !this.segBlocked({x:p.x,y:p.y+1,z:p.z},{x:k.x,y:k.y+.9,z:k.z});
  }
  keyAction(p,edge) {
    if (this.carriedKey(p)) return false;
    let nearest=null, range=1.55;
    for (const k of this.keys) {
      if (k.spent || k.owner!=null || !this.canReachPickup(p,k,range)) continue;
      nearest=k;
      range=Math.hypot(k.x-p.x,k.z-p.z);
    }
    if (!nearest) return false;
    if (edge) {
      nearest.owner=p.id;
      delete nearest.homeAt;
      this.ev('sc','key',p.id);
    } else p.prompt={ k:'key', label:'TOMAR LLAVE' };
    return true;
  }
  doorAction(p, edge) {
    for (const [i, door] of BLAST_DOORS.entries()) {
      const dx = Math.abs(p.x-door.x), dz = Math.abs(p.z-door.z);
      if (Math.abs(p.y-door.floor)>1.5 || (door.south ? dx : dz)>door.hw+.12 ||
          (door.south ? dz : dx)>(door.id==='mine' ? 1.42 : 2.25)) continue;
      const open = !!(SECRET.doors & door.bit);
      const inWay = (q,r) => q.y < door.y1 && q.y+2 > door.y0 &&
        q.x>door.x0-r && q.x<door.x1+r && q.z>door.z0-r && q.z<door.z1+r;
      const blocked = open && (this.alive().some(q=>inWay(q,P_RADIUS*(q.power?.id==='gigante' ? L.CHILE.giganteRadius : 1))) ||
        this.enemies.some(e=>!e.dead && inWay(e,e.st.radius)));
      const ready = !blocked && this.t>=this.doorReady[i];
      if (edge && ready) {
        SECRET.doors ^= door.bit;
        this.doorReady[i] = this.t+.6;
      }
      p.prompt = { k:'blastDoor', ready:ready && !edge, label:blocked ? 'DESPEJAR PUERTA' :
        (SECRET.doors & door.bit) ? 'CERRAR PUERTA' : 'ABRIR PUERTA' };
      return true;
    }
    return false;
  }
  armoryAction(p,edge) {
    const key = this.carriedKey(p);
    const g=GATEHOUSE;
    if (p.x>g.x0+g.wall && p.x<g.x1-g.wall && p.z>g.z0+g.wall && p.z<g.z1-g.wall &&
        Math.abs(p.y-LEVER.y)<1.6 && Math.hypot(p.x-LEVER.x,p.z-LEVER.z)<LEVER.range) {
      if (edge && key && this.startFlood(p)) {
        key.owner = null;
        key.spent = true;
      }
      p.prompt = { k: 'lever', ready: !!key && !SECRET.flood,
        label: SECRET.flood ? this.floodWaitLabel() : key ? 'INSERTAR LLAVE' : 'FALTA LLAVE · BÚNKER SUR' };
      return true;
    }
    if (!this.fixedWeapons()) return false;
    for(const [i,gun] of POWER_GUNS.entries()) {
      if(this.t<this.gunReady[i] || !this.canReachPickup(p,gun,1.8)) continue;
      const {w,reserve,delay}=gun, mag=WEAPONS[w].mag;
      const held=p.P.weapons[w];
      if(held && held.mag+held.reserve>=mag+reserve) continue;
      if(edge) {
        const ammo=held ? {mag:mag+reserve-held.mag-held.reserve,reserve:0} : {mag,reserve};
        if(this.takeWeapon(p,w,ammo)) {
          this.gunReady[i]=this.t+delay;
          this.ev('pk',-1-i,p.id,'weapon',w);
        }
      } else p.prompt={ k:held || p.slots.length<2?'pickup':'swap', w,label:WEAPONS[w].name };
      return true;
    }
    return false;
  }
  startOrbital(p) {
    if (SECRET.orbital) return false;
    SECRET.orbital = Math.max(0.001, this.t);
    SECRET.radioOpen = false;
    // Settle a player straddling the threshold on the nearer side, even
    // if they aren't sending movement. Never push them into a jamb.
    const d = RADIO_DOOR;
    for (const q of this.players.values()) {
      if (!q.joined || q.y+1.8<=d.y0 || q.y>=d.y1 || q.z<d.z0 || q.z>d.z1 ||
          q.x<=d.x0-P_RADIUS || q.x>=d.x1+P_RADIUS) continue;
      q.x = q.x<(d.x0+d.x1)/2 ? d.x0-P_RADIUS : d.x1+P_RADIUS;
      q.hist = [];
      q.corr = [r2(q.x),r2(q.y),r2(q.z)];
    }
    const strikes = [];
    // Sweep four lanes in a serpentine pattern. The last quarter of the
    // pass doubles back and corrects for survivors as the shells land.
    const count = ORBITAL.impacts, rows = count / 4;
    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / 4), lane = row % 2 ? 3 - i % 4 : i % 4;
      const mop = row >= rows - 4;
      const z = (mop ? 54 - (row - rows + 4)*36 : -68 + row*136/(rows-5)) + (this.rnd()-.5)*5;
      const [left,right] = canyonSpanX(z);
      const x = left + (lane + .5 + (this.rnd()-.5)*.36)*(right-left)/4;
      strikes.push({ at: ORBITAL.warn + i*ORBITAL.barrage/count, x, y:this.dropAt(x,z), z, big:i%5===0 || mop ? 1 : 0, mop });
    }
    strikes.push({ at: ORBITAL.warn + ORBITAL.barrage, x:0, y:this.dropAt(0,0), z:0, big:1 });
    this.orbital = { at: this.t, by: p?.id ?? null, strikes, next: 0 };
    this.ev('ob', p?.id ?? null);
    return true;
  }
  dropAt(x,z) {
    return 75 - wallDist({ x, y:75, z }, { x:0, y:-1, z:0 }, 85);
  }
  orbitalSplash(st, by) {
    const rad = ORBITAL.blastRadius * (st.big ? 1.3 : 1);
    const dmgMax = st.big ? ORBITAL.bigDamage : ORBITAL.damage;
    const o = { x: st.x, y: st.y + 0.65, z: st.z };
    const losDmg = (tx, ty, tz) => {
      const dx = tx - o.x, dy = ty - o.y, dz = tz - o.z, dist = Math.hypot(dx, dy, dz);
      if (dist > rad) return 0;
      if (dist > 0.35 && wallDist(o, { x: dx / dist, y: dy / dist, z: dz / dist }, dist, true) < dist - 0.25) return 0;
      return L.splash(dist, rad, dmgMax);
    };
    for (const j of this.jeeps) this.hurtJeep(j, losDmg(j.x, j.y+.7, j.z), by, 'pilar');
    for (const br of this.barrels) if (br.ready && losDmg(br.x, br.y + 0.5, br.z) > 0) { br.ready = false; this.ev('brx', r2(br.x), r2(br.y), r2(br.z)); }
    for (const e of this.enemies) {
      if (e.dead) continue;
      const dmg = losDmg(e.x, this.lift(e) + e.st.height * 0.5, e.z);
      if (dmg > 0) this.hurtEnemy(e, dmg, 'pilar', by, o, { quietHit: true, push: dmg >= e.hp ? 0 : st.big ? 4.2 : 3.0 });
    }
    for (const p of this.alive()) {
      if (inOrbitalShelter(p.x, p.y, p.z)) continue;
      const dmg = losDmg(p.x, p.y + 1.0, p.z);
      if (dmg > 0) {
        if (dmg >= p.P.shield + p.P.health && p.seat) this.exitJeep(p, true);
        this.hurtPlayer(p, dmg, o, this.phase === 'pvp' ? by : null, 'pilar'); // PvP: whoever called it gets the kills
      }
    }
  }
  tickOrbital() {
    const ob = this.orbital;
    if (!ob) return;
    const since = this.t - ob.at;
    const by = this.players.get(ob.by) || null;
    while (ob.next < ob.strikes.length && ob.strikes[ob.next].at <= since) {
      const st = ob.strikes[ob.next++];
      if (st.mop) {
        // Retarget live enemies only under open sky. Aim at the surface
        // below a flier, never teleport an explosion through a roof.
        for (const e of this.enemies) {
          if (e.dead || !pointInPoly(e.x,e.z)) continue;
          const y = this.dropAt(e.x,e.z);
          if (y > this.lift(e)+.45) continue;
          st.x = e.x; st.z = e.z; st.y = y;
          break;
        }
      }
      this.ev('bi', r2(st.x), r2(st.y), r2(st.z), st.big);
      this.orbitalSplash(st, by);
    }
    if (since >= ORBITAL.duration) {
      SECRET.radioOpen = true;
      this.orbital = null;
    }
  }
  fixedWeapons() {
    // Team/FFA matches use a PvP phase. The arenas run a single, non-advancing wave.
    return this.phase === 'pvp' || (this.phase === 'wave' && (this.mode === 'canyon' || this.mode === 'mercado'));
  }
  floodSecondsLeft() {
    // Fractional ticks can leave a few picoseconds at the deadline.
    return Math.max(0, Math.ceil(this.refillAt - this.t - 1e-7));
  }
  floodWaitLabel() {
    if (this.refillAt) {
      const left = this.floodSecondsLeft();
      return 'DISPONIBLE EN ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0');
    }
    return this.wave < this.refillWave ? 'DISPONIBLE EN OLEADA ' + this.refillWave : 'VACIANDO PRESA';
  }
  startFlood(p) {
    if (SECRET.flood) return false;
    const timed = this.phase === 'lobby' || this.fixedWeapons();
    this.refillAt = timed ? this.t + FLOOD.pvpCooldown : 0;
    this.refillWave = timed ? 0 : Math.max(1, this.wave) + 3;
    SECRET.flood = Math.max(0.001, this.t);
    this.flood = { at: this.t, by: p?.id ?? null, hit: new Set(), submerged: new Map() };
    this.ev('fl', p?.id ?? null); return true;
  }
  shoveDownstream(p) {
    if (p.seat) this.exitJeep(p, true);
    const giant = p.power?.id === 'gigante';
    const r = P_RADIUS * (giant ? L.CHILE.giganteRadius : 1);
    const height = giant ? L.CHILE.giganteHeight : 1.8;
    const q = stepBody({ x: p.x, z: p.z }, 0, FLOOD.shove, r, p.y, height);
    if (giant) sealIndoors(q, r, p.y, height);
    fortStairOnly(q, p.x, p.z, p.y, r, p.y);
    boundsCollide(q, r, p.y);
    p.x = q.x; p.z = q.z; p.y = this.ground(q.x, q.z, p.y);
    p.groundY = p.y; p.airT = 0; p.hist = [];
    p.corr = [r2(p.x), r2(p.y), r2(p.z)];
    this.breakShield(p);
    this.ev('sw8', p.id);
  }
  tickFlood() {
    if (!SECRET.flood) return;
    // A rapid wave change must never cancel a surge in progress.
    if (this.flood && this.t - this.flood.at >= FLOOD.duration) this.flood = null;
    if (!this.flood) {
      if (this.refillAt ? this.floodSecondsLeft() > 0 : this.wave < this.refillWave) return;
      SECRET.flood = 0;
      for (const [i, k] of this.keys.entries()) if (k.spent) this.keys[i] = { ...KEY_HOOKS[i] };
      this.refillWave = 0;
      this.refillAt = 0;
      return;
    }
    const since = this.t - this.flood.at;
    if (since < FLOOD.delay) return;
    const by = this.players.get(this.flood.by) || null;
    // The breaking surge sweeps the horde away. Water behind it can still drown players.
    const under = (q) => {
      if (!pointInPoly(q.x,q.z)) return false;
      const at = arrival(q.x,q.z);
      return since > at && since < at+3 && q.y < floodHeight(q.x,q.z,since,at);
    };
    const swept = q => tunnelFlow(q,since)?.depth > .22;
    for (const e of this.enemies) if (!e.dead && (swept(e) || (!e.st.fly && under(e)))) {
      this.hurtEnemy(e, e.hp + 1e6, 'agua', by, null, { quietHit: true });
    }
    const { hit, submerged } = this.flood;
    const blame = this.phase === 'pvp' ? by : null; // PvP: whoever pulled the lever gets the drownings
    for (const p of this.alive()) {
      // The tunnel has its own travelling surge, outside the canyon flood grid.
      const inSurge = swept(p);
      if (!inSurge && !hit.has(p.id) && under(p) && (p.seat || p.y <= this.ground(p.x, p.z, p.y) + .25)) {
        hit.add(p.id);
        this.shoveDownstream(p);
      }
      // Test the new location after the shove. A jump, stairs or receding water can give air back.
      const eye = (p.crouched && !p.seat ? L.CROUCH_EYE : EYE) * (p.power?.id === 'gigante' ? L.CHILE.giganteScale : 1);
      const at = arrival(p.x, p.z);
      if (!inSurge && (since <= at || !pointInPoly(p.x, p.z) || p.y + eye >= floodHeight(p.x, p.z, since, at))) {
        submerged.delete(p.id);
        continue;
      }
      this.breakShield(p);
      const air = submerged.get(p.id);
      if (!air) {
        submerged.set(p.id, { until: this.t + FLOOD.drownSecs, left: FLOOD.drownSecs });
        continue;
      }
      // Drain the remaining health over the remaining time, even for a wounded or healed player.
      const left = Math.max(0, air.until - this.t);
      const fraction = left < 1e-6 ? 1 : 1 - left / air.left;
      air.left = left;
      if (fraction > 0) this.hurtPlayer(p, p.P.health * fraction, null, blame, 'agua');
    }
  }
  dispatchCart(p = null) {
    const c = this.cart;
    if (c.dir) return;
    c.rider = p?.id ?? null; c.at = this.t; c.dir = c.d === CART.top ? -1 : 1;
    c.hit.clear();
    SECRET.parked = null;
    if (!p) {
      this.ev('cartCall', c.dir);
      return;
    }
    p.seat = 'c'; p.hist = []; p.launched = false; p.airT = 0;
    const q = railAt(c.d);
    p.x = q.x; p.z = q.z; p.y = q.y + .2;
    p.yaw = Math.atan2(-q.tx*c.dir, -q.tz*c.dir);
    p.corr = [r2(p.x), r2(p.y), r2(p.z), r2(p.yaw)];
  }
  tickCart() {
    const c = this.cart;
    if (!c.dir) return;
    const rider = this.players.get(c.rider), down = c.dir < 0;
    const d = cartDistance(c.dir, this.t - c.at);
    // Sweep along the bends even when the whole cart travels more than its own length in one tick.
    const steps = Math.max(1, Math.ceil(Math.abs(d-c.d)/.45));
    for (let i=1; i<=steps; i++) {
      const q = railAt(c.d + (d-c.d)*i/steps);
      for (const e of this.enemies) {
        if (e.dead || c.hit.has(e.id) || e.y > q.y+1.2 || e.y+e.st.height < q.y) continue;
        const dx=e.x-q.x, dz=e.z-q.z, side=dx*q.tz-dz*q.tx;
        if (Math.abs(side) > CART.halfWidth+e.st.radius || Math.abs(dx*q.tx+dz*q.tz) > CART.halfLength+e.st.radius) continue;
        c.hit.add(e.id);
        if (down) this.hurtEnemy(e, e.hp, 'cart', rider, null);
        else {
          const shift = (side < 0 ? -1 : 1)*(CART.halfWidth+e.st.radius+.12) - side;
          stepBody(e, q.tz*shift, -q.tx*shift, e.st.radius, e.y, e.st.height, true);
          e.y = this.ground(e.x, e.z, e.y);
          this.hurtEnemy(e, 8, 'cart', rider, null, { stun: .55 });
        }
      }
      // PvP: a cart coming down is a kill for whoever's riding it ("atropellado por un carrito"); going up it just hurts
      if (this.phase === 'pvp') for (const pl of this.alive()) {
        if (pl === rider || pl.seat || c.hit.has(pl.id) || pl.y > q.y+1.2 || pl.y+1.8 < q.y) continue;
        const dx=pl.x-q.x, dz=pl.z-q.z;
        if (Math.abs(dx*q.tz-dz*q.tx) > CART.halfWidth+P_RADIUS || Math.abs(dx*q.tx+dz*q.tz) > CART.halfLength+P_RADIUS) continue;
        c.hit.add(pl.id);
        this.hurtPlayer(pl, down ? pl.P.shield + pl.P.health : 30, { x: q.x, z: q.z }, rider, 'cart');
      }
    }
    c.d = d;
    if (rider) {
      const q = railAt(d);
      rider.x = q.x; rider.y = q.y+.2; rider.z = q.z;
    }
    if (down ? d <= CART.bottom+.001 : d >= CART.top-.001) {
      c.d = down ? CART.bottom : CART.top;
      c.dir = 0;
      SECRET.parked = parkedCart(c.d);
      if (rider) this.exitJeep(rider);
      this.ev('cartStop', c.d);
    }
  }
  secretAction(p, edge) {
    const near = (q, r) => Math.hypot(q.x - p.x, q.z - p.z) < r && Math.abs(q.y - p.y) < 1.6;
    if (!this.cart.dir && near(railAt(this.cart.d), 1.65)) {
      if (edge) this.dispatchCart(p);
      else p.prompt = { k: 'cart', label: this.cart.d === CART.top ? 'BAJAR EN VAGONETA' : 'SUBIR EN VAGONETA' };
      return true;
    }
    for (const box of CALL_BOXES) {
      if (Math.hypot(box.x-p.x, box.z-p.z) > 1.94 || Math.abs(box.y-p.y-EYE) > 1.4) continue;
      const state = stationState(box.stop, this.cart.d, this.cart.dir);
      if (state === 'parked') continue;
      if (edge && state === 'call') this.dispatchCart();
      else p.prompt = { k:'cartCall', ready:state === 'call', label:state === 'call' ? 'LLAMAR VAGONETA'
        : state === 'arriving' ? 'VAGONETA EN CAMINO' : 'VAGONETA EN USO' };
      return true;
    }
    if (!this.abuela && near({ x: MINIGUN.sx, y: MINIGUN.y, z: MINIGUN.sz }, MINIGUN.range)) {
      if (edge) { this.abuela = p.id; p.seat = 'm'; p.w = 'torreta'; p.P.weapons.torreta = L.loadout('torreta'); p.x = MINIGUN.sx; p.y = MINIGUN.y; p.z = MINIGUN.sz; p.hist = []; this.ev('je', p.id, 'm'); }
      else p.prompt = { k: 'minigun', label: 'LA ABUELA' };
      return true;
    }
    if (inRadio(p.x,p.y,p.z) && near(ORBITAL_CONSOLE, ORBITAL_CONSOLE.range)) {
      const off = this.radioOffline();
      p.prompt = { k: 'orbital', label: off ? 'RADIO SIN SEÑAL' : SECRET.orbital ? 'SIN MUNICIÓN ORBITAL' : 'RADIO ORBITAL · CÓDIGO', ready: !off && !SECRET.orbital };
      return true;
    }
    return false;
  }
  trainImpact(j, train) {
    const q = { x: j.x, z: j.z };
    if (!trainPushJeep(train, q, j.yaw, j.y)) return;
    collideJeep(q, j.y);
    const impact = Math.max(train.speed || 0, j.spd);
    j.x = q.x; j.z = q.z; j.spd = 0;
    if (j.blowVy == null) j.y = this.jeepFloor(q.x, q.z, j.y + .6);
    if (j.driver) j.corr = [r2(j.x), r2(j.y), r2(j.z), r2(j.yaw)];
    if (impact > 4 && this.t >= (j.trainHitAt ?? 0)) {
      j.trainHitAt = this.t + 1;
      this.hurtJeep(j, impact * 32, null, 'train');
    }
  }
  vehicles(dt = 0.1) {
    if (this.phase !== 'pvp' && this.toroAt[0] != null) this.tickToros();
    for (const j of this.jeeps) this.vehicle(j, dt);
  }
  vehicle(j, dt) {
    if (j.blowVy != null) {
      j.y += (j.blowVy - 8*dt)*dt;
      j.blowVy -= 16*dt;
      if (j.y <= j.landY) {
        j.y = j.landY; j.blowVy = null;
        if (j.driver) j.corr = [r2(j.x), r2(j.y), r2(j.z), r2(j.yaw)];
      }
    }
    for (const id of [j.driver, j.gunner, j.passenger]) {
      const p = id && this.players.get(id);
      if (!p || !p.joined || !p.online || p.state !== 'alive' || !p.seat || (p.jid && p.jid !== j.id)) {
        if (j.driver === id) { j.driver = null; j.spd = 0; }
        if (j.gunner === id) j.gunner = null;
        if (j.passenger === id) j.passenger = null;
        if (p && (!p.jid || p.jid === j.id)) { p.seat = null; p.jid = null; }
      } else Object.assign(p, this.seatPos(p.seat, j));
    }
    if (!j.driver) j.spd *= 0.5;
    if (j.dead) return;
    if (j.spd > 3 && j.driver) { // run them over
      const drv = this.players.get(j.driver);
      for (const e of this.enemies) if (!e.dead && !e.st.fly && Math.hypot(e.x - j.x, e.z - j.z) < 1.9 + e.st.radius && Math.abs(e.y - j.y) < 1.6) this.hurtEnemy(e, MATCH.jeep.runOver, 'jeep', drv, j, { push: 2.5 });
      if (this.phase === 'pvp' && j.spd > 4) for (const q of this.alive()) {
        if (q.seat || this.t < (q.roadT || 0) || Math.hypot(q.x - j.x, q.z - j.z) >= 1.9 + P_RADIUS || Math.abs(q.y - j.y) >= 1.6) continue;
        q.roadT = this.t + L.PVP.toro.hitEvery;
        this.hurtPlayer(q, L.PVP.toro.runOver, j, drv, 'jeep');
      }
    }
    // PvP: a Toro left empty away from its spot gets towed home after a while
    if (this.phase === 'pvp') {
      const away = Math.hypot(j.x - j.home.x, j.z - j.home.z) > 6;
      if (j.driver || j.gunner || j.passenger || !away) j.idleT = 0;
      else if ((j.idleT += dt) >= L.PVP.toro.tow) {
        j.idleT = 0; j.x = j.home.x; j.z = j.home.z; j.yaw = j.home.yaw; j.y = this.ground(j.x, j.z, 50); j.spd = 0;
        this.ev('tt', j.id);
      }
    }
  }
  // ammo crates and grenades turn up around the canyon now and then
  spots(dt) {
    if (this.phase !== 'wave' && this.phase !== 'truck' && this.phase !== 'break' && this.phase !== 'pvp') return;
    this.ammoT -= dt; this.nadeT -= dt;
    const free = (list, kinds) => list.filter(([x, z]) => !this.pickups.some((k) => kinds.includes(k.kind) && k.spot && Math.hypot(k.x - x, k.z - z) < 0.5));
    if (this.ammoT <= 0) {
      this.ammoT = MATCH.spots.ammoEvery;
      const open = free(AMMO_SPOTS, ['ammo']);
      if (open.length && this.pickups.filter((k) => k.spot && k.kind === 'ammo').length < MATCH.spots.maxAmmo) { const [x, z, py] = open[Math.floor(this.rnd() * open.length)]; this.pickups.push({ id: this.nextId++, kind: 'ammo', spot: true, x, z, y: py ?? this.ground(x, z, 50), life: 90 }); }
    }
    if (this.nadeT <= 0) {
      this.nadeT = MATCH.spots.nadeEvery;
      const open = free(NADE_SPOTS, ['frag', 'sticky']);
      if (open.length && this.pickups.filter((k) => k.spot && k.kind !== 'ammo').length < MATCH.spots.maxNades) { const [x, z, py] = open[Math.floor(this.rnd() * open.length)]; this.pickups.push({ id: this.nextId++, kind: this.rnd() < 0.55 ? 'frag' : 'sticky', spot: true, x, z, y: py ?? this.ground(x, z, 50), life: 90 }); }
    }
  }

  // ---- ACTION: leave the jeep > get in the jeep > grab from the truck > revive a downed friend > an elote > buy
  action(p, dt) {
    p.prompt = null;
    const edge = p.actTap || (p.act && !p.actWas);
    p.actTap = false;
    if (p.state !== 'alive') { p.actWas = p.act; return; }
    if (p.seat === 'c') { p.actWas = p.act; return; }
    if (!p.seat && this.doorAction(p,edge)) { p.actWas = p.act; return; }
    if (this.phase === 'lobby' && !p.seat) {
      const atBell = Math.hypot(START_BELL.x - p.x, START_BELL.z - p.z) < START_BELL.range && Math.abs(p.y - START_BELL.deck) < 1.8;
      if (atBell) {
        if (edge) { this.ev('bel', p.id); this.countdown(); }
        else p.prompt = { k: 'start', label: 'TOCAR CAMPANA · EMPEZAR' };
        p.actWas = p.act; return;
      }
    }
    if (p.seat) { if (edge) this.exitJeep(p); else p.prompt = { k: 'exit', next:this.availableSeat(p), label: p.seat === 'd' ? 'CONDUCIENDO' : p.seat === 'g' ? 'EN LA TORRETA' : p.seat === 'm' ? 'EN LA ABUELA' : 'DE COPILOTO' }; p.actWas = p.act; return; }
    // A tap takes a fallen player's key. Holding ACTION can still revive them.
    if (this.keyAction(p,edge)) { p.actWas=p.act; return; }
    if (this.secretAction(p, edge)) { p.actWas = p.act; return; }
    const j = this.nearJeep(p);
    if (j) {
      if (edge) this.enterJeep(p, j); else p.prompt = { k:'jeep', label:({d:'CONDUCIR',g:'TORRETA',p:'COPILOTO'})[this.availableSeat(p,j)] };
      p.actWas = p.act; return;
    }
    if (this.truck?.weapon && p.truckGot !== this.truck.n) {
      const tk = truckAt(this.truck.t, this.truck.plan!==TRUCK, this.truck.plan);
      const anchor = this.weaponAnchor(this.truckBody, tk);
      if (Math.hypot(anchor.x - p.x, anchor.z - p.z) < MATCH.truck.reach) { if (edge) this.gift(p); else p.prompt = { k: 'truck', label: WEAPONS[this.truck.weapon].name }; p.actWas = p.act; return; }
    }
    const downed = [...this.players.values()].find((q) => q !== p && q.joined && q.online && q.state === 'downed' && Math.hypot(q.x - p.x, q.z - p.z) < MATCH.reviveRange);
    if (downed) {
      if (p.act) {
        if (p.revOf !== downed.id) { p.revOf = downed.id; p.rev = 0; }
        p.rev += dt;
        if (p.rev >= MATCH.reviveSecs) {
          downed.state = 'alive'; downed.P.dead = false; downed.P.health = 50; downed.P.shield = 0; downed.P.lastHit = this.t; downed.until = 0;
          p.pts += MATCH.points.revive; p.score += MATCH.points.revive; p.revives = (p.revives || 0) + 1; p.wvRevives = (p.wvRevives || 0) + 1; downed.revived = (downed.revived || 0) + 1; p.rev = 0; p.revOf = null; this.ev('rv', downed.id, p.id);
        }
      } else { p.rev = 0; p.revOf = null; }
      p.prompt = { k: 'revive', label: downed.name, p: p.rev / MATCH.reviveSecs };
      p.actWas = p.act; return;
    }
    p.rev = 0; p.revOf = null;
    if (this.armoryAction(p,edge)) { p.actWas=p.act; return; }
    // a ground gun: press ACTION to swap with your held gun (or pick up into open slot)
    let wpk = null, wpkDist = Infinity;
    for (const k of this.pickups) {
      if (k.kind !== 'weapon' || !k.w || p.slots.includes(k.w)) continue;
      const d = Math.hypot(k.x - p.x, k.z - p.z);
      if (d < 2.1 && Math.abs(k.y - p.y) < 1.8 && d < wpkDist) { wpk = k; wpkDist = d; }
    }
    // the elote man: a heal plus a full refill of the gun in hand, once per wave per player (server-authoritative)
    const atElote = Math.hypot(ELOTE.x - p.x, ELOTE.z - p.z) < ELOTE.range && Math.abs(p.y - terrain(ELOTE.x, ELOTE.z)) < 1.6;
    const pvp = this.phase === 'pvp'; // PvP: no shop, no salsa, no buying barrels back (they come back by themselves)
    const stn = !pvp && STATIONS.find((s) => Math.hypot(s.x - p.x, s.z - p.z) < MATCH.buyRange && Math.abs(p.y - s.y) < 1.6 &&
      (p.x-s.mx)*Math.sin(s.yaw)+(p.z-s.mz)*Math.cos(s.yaw)>0);
    const br = this.barrels.find((b) => Math.hypot(b.x - p.x, b.z - p.z) < L.BARREL.range && Math.abs(b.y - p.y) < 1.35);
    const activeBr = br && !this.rollingBarrels.some((r) => r.f === br.f) && (br.ready || !pvp) ? br : null;
    if (wpk && (wpkDist < 1.25 || (!atElote && !stn && !activeBr))) {
      if (edge) this.pickupOrSwapGround(p, wpk);
      else p.prompt = { k: p.slots.length < 2 ? 'pickup' : 'swap', label: WEAPONS[wpk.w].name, w: wpk.w };
      p.actWas = p.act; return;
    }
    if (atElote) {
      // PvP: one elote every so often, and no piñatas in it
      const used = pvp ? this.t - (p.eloteAt ?? -Infinity) < L.PVP.elote : this.phase !== 'lobby' && p.eloteWave === this.wave, hpMax = p.hpMax || L.HEALTH.max, full = p.P.health >= hpMax;
      if (edge && !used) {
        const hp0 = p.P.health;
        if (!full) L.heal(p.P, this.phase === 'lobby' ? hpMax : MATCH.elote.heal, hpMax);
        L.refillWeapon(p.P, p.w);
        const extraNade = L.streakTier(p.streak)?.extraNade || 0;
        const gotN = pvp ? 0 : L.addGrenade(p.P, MATCH.elote.grenades || 2, 'frag', extraNade);
        const s = p.P.weapons[p.w];
        p.eloteWave = this.wave; p.eloteAt = this.t;
        this.ev('el', p.id, 1, p.w, s ? s.mag : 0, s ? s.reserve : 0, gotN, Math.round(p.P.health - hp0));
      }
      p.prompt = { k: 'elote', label: used ? (pvp ? 'TODAVÍA NO HAY ELOTE' : 'Ya comiste este round') : (pvp ? 'ELOTE Y BALAS' : 'ELOTE Y BALAS +2 PIÑATAS'), ready: !used };
      p.actWas = p.act; return;
    }
    if (stn) {
      if (stn.kind === 'salsa') {
        const full = (p.salsa || 0) >= L.SALSA.max;
        if (edge && !full) {
          if (p.pts >= stn.cost) {
            p.pts -= stn.cost;
            p.salsa = Math.min(L.SALSA.max, (p.salsa || 0) + L.SALSA.pack);
            this.ev('buy', p.id, 'salsa');
          } else this.ev('broke', p.id);
        }
        p.prompt = full ? { k: 'elote', label: 'SALSA LLENA', ready: false } : { k: 'buy', label: stn.label, cost: stn.cost };
        p.actWas = p.act; return;
      }
      if (edge) {
        if (p.pts >= stn.cost) {
          p.pts -= stn.cost;
          if (stn.kind === 'ammo') { p.ammo++; for (const wid of Object.keys(p.P.weapons)) L.addAmmo(p.P, wid, L.ammoPack(wid)); }
          else L.addGrenade(p.P, 2, 'frag', L.streakTier(p.streak)?.extraNade || 0);
          this.ev('buy', p.id, stn.kind);
        } else this.ev('broke', p.id);
      }
      p.prompt = { k: 'buy', label: stn.label, cost: stn.cost };
      p.actWas = p.act; return;
    }
    if (activeBr) {
      if (activeBr.ready) {
        if (edge) this.kickBarrel(p, activeBr);
        p.prompt = { k: 'barrel', label: 'PATEAR BARRIL', ready: true };
      } else {
        if (edge) {
          if (p.pts >= L.BARREL.cost) { p.pts -= L.BARREL.cost; activeBr.ready = true; this.ev('buy', p.id, 'barrel'); }
          else this.ev('broke', p.id);
        }
        p.prompt = { k: 'buy', label: 'OTRO BARRIL', cost: L.BARREL.cost };
      }
      p.actWas = p.act; return;
    }
    if ((p.salsa || 0) > 0 && !pvp) {
      let best = null, bd = Infinity;
      for (const sp of CHOKE_SPOTS) {
        const d = Math.hypot(sp.x - p.x, sp.z - p.z);
        if (d >= L.SALSA.placeRange || Math.abs(sp.y - p.y) >= 1.5) continue;
        if (this.salsas.some((q) => Math.hypot(q.x - sp.x, q.z - sp.z) < 1.4)) continue;
        if (d < bd) { bd = d; best = sp; }
      }
      if (best) {
        if (edge) this.pourSalsa(p, best);
        if ((p.salsa || 0) > 0) p.prompt = { k: 'salsa', label: `TIRAR SALSA (${p.salsa})`, ready: true };
      }
    }
    p.actWas = p.act;
  }

  // ---- Fort tepache barrels & choke-point Salsa Brava traps
  kickBarrel(p, br) {
    if (!br.ready) return false;
    br.ready = false;
    if (this.phase === 'pvp') br.backAt = this.t + L.PVP.barrel;
    p.traps = (p.traps || 0) + 1; p.wvTraps = (p.wvTraps || 0) + 1;
    this.rollingBarrels.push({ id: this.nextId++, f: br.f, s: br.s, by: p.id, at: this.t, x: br.startX, y: br.startY, z: br.startZ, endZ: br.endZ, hits: new Set() });
    this.ev('brk', p.id, br.i, r2(br.startX), r2(br.startY), r2(br.startZ));
    return true;
  }
  tickBarrels(dt) {
    for (let i = this.rollingBarrels.length - 1; i >= 0; i--) {
      const b = this.rollingBarrels[i], by = this.players.get(b.by) || null;
      let boom = false;
      for (let sub = 0; sub < 3 && !boom; sub++) {
        const h = dt / 3;
        b.z += L.BARREL.speed * b.s * h;
        b.y = this.ground(b.x, b.z, b.y + 0.6);
        for (const e of this.enemies) {
          if (e.dead || e.st.fly || b.hits.has(e.id)) continue;
          if (Math.hypot(e.x - b.x, e.z - b.z) < L.BARREL.radius + e.st.radius && Math.abs(this.lift(e) - b.y) < 2.2) {
            b.hits.add(e.id);
            e.leapS = null; e.grabT = 0; e.tackle = 0; e.fortRoute = null; e.detour = null;
            this.hurtEnemy(e, L.BARREL.damage, 'barrel', by, null, { stun: L.BARREL.stun, push: 0 });
            if (!e.dead && !e.st.etereo) {
              const px = e.x, pz = e.z, pushDist = e.st.heavy ? L.BARREL.heavyPush : L.BARREL.push;
              stepBody(e, (e.x - b.x) * 0.25, b.s * pushDist, e.st.radius, e.y, e.st.height, true);
              fortStairOnly(e, px, pz, e.y, e.st.radius, this.ground(e.x, e.z, e.y));
              e.y = this.ground(e.x, e.z, e.y);
            }
          }
        }
        const reachedEnd = b.s > 0 ? b.z >= b.endZ : b.z <= b.endZ;
        // PvP: the barrel flattens whoever is in its lane too (its kicker gets a moment to step aside)
        if (this.phase === 'pvp') for (const q of this.alive()) {
          if (q.seat || b.hits.has(q.id) || (q.id === b.by && this.t - (b.at ?? 0) < 0.6)) continue;
          if (Math.hypot(q.x - b.x, q.z - b.z) < L.BARREL.radius + P_RADIUS && Math.abs(q.y - b.y) < 2) { b.hits.add(q.id); this.hurtPlayer(q, L.BARREL.damage, { x: b.x, z: b.z }, by, 'barrel'); }
        }
        const hitWall = Math.abs(b.z) < 48 && insideSolid({ x: b.x, y: b.y + 0.5, z: b.z });
        if (reachedEnd || hitWall) boom = true;
      }
      if (boom) {
        this.ev('brx', r2(b.x), r2(b.y), r2(b.z));
        for (const j of this.jeeps) {
          const dmg = L.splash(Math.hypot(j.x-b.x,j.y+.7-b.y,j.z-b.z), L.BARREL.splashRadius+1, L.BARREL.splashDamage);
          this.hurtJeep(j,dmg,by,'barrel');
        }
        for (const e of this.enemies) {
          if (e.dead || e.st.fly) continue;
          const dist = Math.hypot(e.x - b.x, this.lift(e) + e.st.height * 0.5 - b.y, e.z - b.z);
          const dmg = L.splash(dist, L.BARREL.splashRadius, L.BARREL.splashDamage);
          if (dmg > 0) this.hurtEnemy(e, dmg, 'barrel', by, { x: b.x, z: b.z }, { push: 2.2, stun: 0.8 });
        }
        if (this.phase === 'pvp') for (const q of this.alive()) {
          const dmg = L.splash(Math.hypot(q.x - b.x, q.y + 1 - b.y, q.z - b.z), L.BARREL.splashRadius, L.BARREL.splashDamage);
          if (dmg > 0) this.hurtPlayer(q, q === by ? dmg * 0.5 : dmg, { x: b.x, z: b.z }, by, 'barrel');
        }
        this.rollingBarrels.splice(i, 1);
      }
    }
  }
  pourSalsa(p, spot) {
    if ((p.salsa || 0) <= 0) return false;
    p.salsa -= 1;
    p.traps = (p.traps || 0) + 1; p.wvTraps = (p.wvTraps || 0) + 1;
    while (this.salsas.length >= L.SALSA.maxActive) this.salsas.shift();
    this.salsas.push({ id: this.nextId++, spot: spot.id, by: p.id, x: spot.x, y: spot.y, z: spot.z, until: this.t + L.SALSA.duration, tickT: 0.25 });
    this.ev('sa', p.id, r2(spot.x), r2(spot.y), r2(spot.z));
    return true;
  }
  inSalsa(e) {
    if (e.st.fly || e.st.etereo || !this.salsas.length) return false;
    return this.salsas.some((s) => Math.hypot(e.x - s.x, e.z - s.z) < L.SALSA.radius + e.st.radius * 0.4 && Math.abs(e.y - s.y) < 1.6);
  }
  ignite(e, by) {
    const w = WEAPONS.lanzallamas;
    // Contact extends the burn without restarting the damage timer each frame.
    const next = e.burn?.until > this.t ? e.burn.next : this.t + .35;
    e.burn = { dps: w.burnDmg, until: this.t + w.burnSecs, next, by };
  }
  surfaceWet(q, age) {
    if (q.y <= (surfaceAt(q.x,q.z,age) ?? -Infinity) + .06) return true;
    const flow=tunnelFlow(q,age);
    return flow?.depth>0 && q.y<=flow.surface+.06;
  }
  lightSurface(by, o, d) {
    const w = WEAPONS.lanzallamas, age = this.flood ? this.t-this.flood.at : -1;
    const dist = wallDist(o,d,w.range + .01);
    if (dist > w.range || this.surfaceWet(o,age) || surfaceHit(o,d,dist,age)) return;
    // Keep the anchor on the exposed side of a wall. Terrain rays advance in
    // half-metre steps, so refine the last step to avoid burying the flame.
    const at = s => ({ x:o.x+d.x*s, y:o.y+d.y*s, z:o.z+d.z*s });
    let q = at(dist);
    if (q.y < this.ground(q.x,q.z,q.y,[])) {
      let lo = Math.max(0,dist-.5), hi = dist;
      for (let i=0; i<6; i++) {
        const mid = (lo+hi)/2, a = at(mid);
        if (a.y < this.ground(a.x,a.z,a.y,[])) hi=mid;
        else lo=mid;
      }
      q = at(lo);
      q.y += .04;
    } else q = at(Math.max(0,dist-.06));
    if (this.surfaceWet(q,age) || crossesArmor(o,q)) return;
    const old = this.fires.findIndex(a => Math.hypot(a.x-q.x,a.y-q.y,a.z-q.z) < .85 &&
      !this.surfaceBlocked(a,q));
    if (old >= 0) [q] = this.fires.splice(old,1);
    if (this.fires.length >= w.maxPatches) this.fires.shift();
    this.fires.push({ ...q, by, until:this.t+w.patchSecs });
  }
  surfaceBlocked(a,b) {
    const x=b.x-a.x, y=b.y-a.y, z=b.z-a.z, l=Math.hypot(x,y,z);
    return l > .01 && (crossesArmor(a,b) ||
      wallDist(a,{ x:x/l, y:y/l, z:z/l },l) < l-.01);
  }
  spillAcid(at, by) {
    const w = WEAPONS.acido;
    // Find the first floor or roof below the burst, including in the mine.
    const down = { x:0, y:-1, z:0 };
    const dist = wallDist(at, down, 14);
    if (dist >= 14) return;
    const { x, z } = at;
    const floor = groundAt(x,z,at.y);
    const y = Math.max(at.y-dist, Math.min(at.y, floor));
    const age = this.flood ? this.t-this.flood.at : -1;
    const pool = { x,y,z,by,until:this.t+w.poolSecs };
    if (this.surfaceWet(pool,age) || surfaceHit(at,down,at.y-y,age)) return;
    const old = this.acidPools.findIndex(a => Math.hypot(a.x-x,a.y-y,a.z-z)<.9 && !this.surfaceBlocked(a,pool));
    if (old >= 0) this.acidPools.splice(old,1);
    if (this.acidPools.length >= 16) this.acidPools.shift();
    this.acidPools.push({ ...pool, id:this.nextId++ });
  }
  tickAcid() {
    const w = WEAPONS.acido, age = this.flood ? this.t-this.flood.at : -1;
    if (this.acidPools.length) this.acidPools = this.acidPools.filter(a => a.until>this.t && !this.surfaceWet(a,age));
    for (const e of this.enemies) {
      if (e.dead) continue;
      const y = this.lift(e);
      for (let i=this.acidPools.length-1; i>=0; i--) {
        const a = this.acidPools[i];
        if (Math.abs(a.y-y)>.65 || Math.hypot(a.x-e.x,a.z-e.z)>w.poolRadius ||
            this.surfaceBlocked({ x:a.x,y:a.y+.15,z:a.z },{ x:e.x,y:y+.35,z:e.z })) continue;
        // Overlaps refresh one timer, never multiply damage or delay a tick.
        e.acid = { by:a.by, until:this.t+w.corrosionSecs, next:e.acid?.until>this.t ? e.acid.next : this.t };
        break;
      }
      if (e.acid && e.acid.until>this.t && this.t>=e.acid.next) {
        e.acid.next = this.t+.5;
        this.hurtEnemy(e,w.corrosionDamage,'salsa',this.players.get(e.acid.by) || null,null,{ quietHit:true });
      }
    }
  }
  tickFires() {
    if (!this.fires.length) return;
    const age = this.flood ? this.t-this.flood.at : -1;
    this.fires = this.fires.filter(q => q.until > this.t && !this.surfaceWet(q,age));
    for (const e of this.enemies) {
      if (e.dead) continue;
      const bottom = this.lift(e), r = WEAPONS.lanzallamas.patchRadius + e.st.radius*.5;
      for (let i=this.fires.length-1; i>=0; i--) {
        const q = this.fires[i];
        if (Math.abs(q.x-e.x)>r || Math.hypot(q.x-e.x,q.z-e.z)>r ||
            bottom > q.y+1 || bottom+e.st.height < q.y-.25) continue;
        if (this.surfaceBlocked(q,{ x:e.x, y:bottom+e.st.height*.5, z:e.z })) continue;
        this.ignite(e,q.by);
        break;
      }
    }
  }
  tickSalsas(dt) {
    for (let i = this.salsas.length - 1; i >= 0; i--) {
      const s = this.salsas[i];
      if (this.t >= s.until) { this.salsas.splice(i, 1); continue; }
      s.tickT -= dt;
      if (s.tickT > 0) continue;
      s.tickT = L.SALSA.tickSecs;
      const by = this.players.get(s.by) || null;
      for (const e of this.enemies) {
        if (e.dead || e.st.fly || e.st.etereo) continue;
        if (Math.hypot(e.x - s.x, e.z - s.z) < L.SALSA.radius + e.st.radius * 0.4 && Math.abs(e.y - s.y) < 1.6) {
          const dmg = L.SALSA.tickDamage * (e.type === 'gordo' ? L.SALSA.donaMult : 1);
          this.hurtEnemy(e, dmg, 'salsa', by, null, { push: 0, quietHit: true });
        }
      }
    }
  }

  // ---- what every client sees (built once a tick) and the bit only you see

  // ---- La Bufadora: a shared blowhole. Everyone hears the same rumble, then the same geyser.
  ventSpeed(actor, speed) {
    // The lip gets less lift. Arrivals in the last surge get the remaining
    // pressure, and each body can only catch the jet once per eruption.
    if (actor.blastUntil === this.bfUntil) return 0;
    const d = Math.hypot(actor.x - BUFADORA.x, actor.z - BUFADORA.z) / (BUFADORA.r + .15);
    if (d > 1 || actor.y >= this.ground(BUFADORA.x, BUFADORA.z, 50) + 5) return 0;
    actor.blastUntil = this.bfUntil;
    const pressure = this.bfPh === 'blow' ? Math.min(1, (this.bfUntil - this.t) / BF.fade) : 1;
    return r2(speed * (1 - .36 * d * d) * Math.sqrt(pressure));
  }
  tickBufadora() {
    if (this.phase === 'idle' || this.phase === 'over' || (this.phase === 'lobby' && !this.online().some((p) => p.ready))) {
      if (this.bfPh !== 'idle') this.bfPh = 'idle';
      return;
    }
    if (this.bufNext == null) this.bufNext = this.t + BF.period;
    const warnAt = this.bufNext - BF.warn;
    if (this.bfPh === 'blow' && this.t >= this.bfUntil) this.bfPh = 'idle';
    if (this.t >= this.bufNext) {
      this.bfPh = 'blow';
      this.bfUntil = this.t + BF.blast;
      this.ev('bfb');
      this.bufNext += BF.period;
    } else if (this.t >= warnAt && this.bfPh !== 'warn' && this.bfPh !== 'blow') {
      this.bfPh = 'warn';
      this.ev('bfw');
    }
    if (this.bfPh === 'blow') this.launchBufadora();
  }
  launchBufadora() {
    for (const j of this.jeeps) {
      if (j.dead || j.blowVy != null) continue;
      const lift = this.ventSpeed(j, BF.enemyVy);
      if (lift) { j.blowVy = lift; j.landY = j.y; j.spd = 0; }
    }
    for (const p of this.alive()) {
      if (p.seat) continue; // riding EL TORO: stay in the jeep
      const lift = this.ventSpeed(p, BF.launchVy);
      if (!lift) continue;
      p.launchAt = this.t;
      p.launched = true; p.airT = 0; p.launches = (p.launches || 0) + 1;
      this.ev('bfl', p.id, lift);
    }
    for (const e of this.enemies) {
      if (e.dead || e.st.fly) continue;
      const lift = this.ventSpeed(e, BF.enemyVy);
      if (!lift) continue;
      e.blowVy = lift;
      this.ev('bfe', e.id, lift);
    }
  }
  // dev / e2e: start the warning now so the blast lands in `warn` seconds (same path as the timer).
  triggerBufadora() {
    if (['idle', 'lobby'].includes(this.phase)) {
      if (this.phase === 'idle') this.phase = 'break';
      else this.countdown();
    }
    this.bufNext = this.t + BF.warn;
    this.bfPh = 'warn';
    this.bfUntil = 0;
    this.ev('bfw');
    return { ok: true, in: BF.warn };
  }


  // ---- La Michoacana chili peppers (one per wave, first eater takes it)
  scheduleChile() {
    this.chileWave = this.wave;
    if (this.emptyWave) { this.chileAt = null; return; } // quiet test waves stay empty unless a hook plants one
    this.clearChile(false);
    this.chileAt = this.t + L.pickChileAt(this.rnd);
  }
  spawnChile(power, x, z) {
    const id = typeof power === 'string' && L.isChilePower(power) ? power : L.pickChilePower(this.rnd);
    const sx = x !== undefined ? +x : L.CHILE_SPOT.x;
    const sz = z !== undefined ? +z : L.CHILE_SPOT.z;
    this.chile = { id: this.nextId++, power: id, x: sx, z: sz, y: floorAt(sx, sz) };
    this.chileAt = null;
    this.ev('chile', id, r2(this.chile.x), r2(this.chile.y), r2(this.chile.z));
    return this.chile;
  }
  clearChile(stripPowers = false) {
    if (this.chile) { this.ev('ch0', this.chile.id); this.chile = null; }
    this.chileAt = null;
    if (stripPowers) for (const p of this.players.values()) if (p.power) this.clearPower(p);
  }
  tickChile(dt) {
    if (this.chileAt != null && this.phase === 'wave' && this.t >= this.chileAt && !this.chile && this.chileWave === this.wave) {
      this.spawnChile();
    }
    const k = this.chile;
    if (!k) return;
    // if the wave already moved on, the leftover pepper leaves with it
    if (this.phase !== 'wave' && this.phase !== 'truck' && this.phase !== 'break' && this.phase !== 'pvp') { this.clearChile(false); return; }
    const who = this.alive().find((p) => !p.seat && Math.hypot(p.x - k.x, p.z - k.z) < L.CHILE.eatRange && Math.abs(p.y - k.y) < L.CHILE.eatY);
    if (!who) return;
    const power = k.power;
    this.chile = null;
    this.grantPower(who, power);
  }
  evacGigante(p) {
    if (!p || p.seat) return false;
    const r = P_RADIUS * L.CHILE.giganteRadius, h = L.CHILE.giganteHeight;
    const spot = nearestOutdoor(p.x, p.z, p.y, r, h);
    if (!spot.moved) return false;
    const x0 = p.x, y0 = p.y, z0 = p.z;
    p.x = spot.x; p.y = spot.y; p.z = spot.z;
    p.groundY = p.y; p.airT = 0; p.hist = []; p.launched = false;
    p.corr = [r2(p.x), r2(p.y), r2(p.z)];
    this.ev('poof', p.id, r2(x0), r2(y0), r2(z0), r2(p.x), r2(p.y), r2(p.z));
    return true;
  }
  grantPower(p, id) {
    if (!p || !L.isChilePower(id)) return { error: 'bad power' };
    if (p.power) this.clearPower(p);
    if (id === 'gigante') this.evacGigante(p); // out of the building (or off a rock) first, then grow, so the body never overlaps
    p.camoReveal = 0;
    p.power = { id, until: this.t + L.CHILE.duration, swing: 0 };
    if (id === 'gigante') {
      p.hpMax = L.HEALTH.max * L.CHILE.giganteVitals;
      this.syncShieldMax(p);
      p.P.health = Math.min(p.hpMax, p.P.health * L.CHILE.giganteVitals);
      p.P.shield = Math.min(p.shMax, p.P.shield * L.CHILE.giganteVitals);
    }
    p.chiles = (p.chiles || 0) + 1;
    this.ev('eat', p.id, id);
    if (id === 'schnuttin') this.ev('schnuttin', p.id);
    if (id === 'caballos') this.washHorde(p);
    return { ok: true, id, until: p.power.until };
  }
  clearPower(p) {
    if (!p?.power) return;
    const id = p.power.id;
    p.power = null;
    if (id === 'gigante') {
      p.P.health = Math.min(L.HEALTH.max, p.P.health);
      p.hpMax = L.HEALTH.max;
      this.syncShieldMax(p);
      p.P.shield = Math.min(p.shMax, p.P.shield);
    }
    this.ev('pw0', p.id, id);
  }
  revealCamo(p) {
    if (!p) return;
    p.protectUntil = 0; // every attack comes through here: firing ends your spawn protection too
    if (p.power?.id === 'invis') p.camoReveal = this.t + L.CHILE.reveal;
  }
  isHidden(p) {
    return !!p && (behindShutter(p) || (p.power?.id === 'invis' && this.t >= (p.camoReveal || 0)));
  }
  tickFixedChiles(players) {
    // Retain the cm/os location keys for clients. The wave pepper and its
    // cleanup never own either of these two pickups.
    const check = (spot, power, event) => {
      if (!spot.up) {
        if (this.t < spot.at) return;
        spot.up = true;
        this.ev(event, r2(spot.x), r2(spot.y), r2(spot.z));
      }
      const who = players.find(p => p.state === 'alive' && !p.seat &&
        Math.hypot(p.x - spot.x, p.z - spot.z) < L.CHILE.eatRange && Math.abs(p.y - spot.y) < L.CHILE.eatY);
      if (!who) return;
      spot.up = false;
      spot.at = this.t + L.CHILE.respawn;
      this.grantPower(who, power);
    };
    check(this.camo, L.FIXED_CHILES.cm, 'camoUp');
    check(this.overshield, L.FIXED_CHILES.os, 'osUp');
  }
  useEquip(p, dir = []) {
    const kind = p.equip;
    const eq = kind && L.EQUIP[kind];
    if (!eq || p.state !== 'alive' || p.seat === 'd') return false;
    p.equip = null;
    this.revealCamo(p);
    let vx = 0, vy = 0, vz = 0, grounded = true;
    const x = p.x, z = p.z;
    // The field lands on whatever the caster stands on: an upper floor or a roof, not the ground floor under them.
    let y = this.ground(x, z, p.y + 0.4);
    if (kind === 'drenaje') {
      const f = fwdOf(p.yaw);
      const dx = finite(dir[0]) ? dir[0] : f.x, dy = finite(dir[1]) ? dir[1] : 0.12, dz = finite(dir[2]) ? dir[2] : f.z;
      const dl = Math.hypot(dx, dy, dz) || 1;
      vx = (dx / dl) * eq.speed; vy = (dy / dl) * eq.speed + 2.2; vz = (dz / dl) * eq.speed;
      y = p.y + 1.25;
      grounded = false;
    }
    const f = { id: this.nextId++, kind, by: p.id, x, y, z, vx, vy, vz, grounded, until: this.t + eq.duration, tickT: 0.25 };
    this.equips.push(f);
    this.ev('eqd', f.id, p.id, kind, r2(x), r2(y), r2(z));
    return true;
  }
  tickEquips(dt) {
    for (let i = this.equips.length - 1; i >= 0; i--) {
      const f = this.equips[i], eq = L.EQUIP[f.kind];
      if (!eq) { this.equips.splice(i, 1); continue; }
      if (!f.grounded) {
        const was = { x: f.x, y: f.y, z: f.z };
        f.vy -= 18 * dt;
        f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
        const fl = this.ground(f.x, f.z, f.y + 0.4);
        if (this.segBlocked(was, f)) { f.x = was.x; f.z = was.z; f.y = this.ground(f.x, f.z, was.y + 0.5); f.vx = f.vy = f.vz = 0; f.grounded = true; }
        else if (f.y <= fl) { f.y = fl; f.vx = f.vy = f.vz = 0; f.grounded = true; }
      }
      f.tickT -= dt;
      if (f.tickT <= 0) {
        f.tickT = 0.25;
        if (f.kind === 'regenerador') {
          for (const p of this.alive()) {
            if (Math.hypot(p.x - f.x, p.z - f.z) > eq.radius || Math.abs(p.y - f.y) > 3.2) continue;
            L.heal(p.P, eq.heal * 0.25, p.hpMax || L.HEALTH.max);
            const shCap = Math.max(p.P.shield, p.shMax || L.SHIELD.max);
            p.P.shield = Math.min(shCap, p.P.shield + eq.shield * 0.25);
          }
        } else if (f.kind === 'drenaje') {
          const by = this.players.get(f.by) || null;
          for (const e of this.enemies) {
            if (e.dead || Math.hypot(e.x - f.x, e.z - f.z) > eq.radius || Math.abs(e.y - f.y) > 3.5) continue;
            e.stunUntil = Math.max(e.stunUntil || 0, this.t + 0.45);
            this.hurtEnemy(e, eq.dps * 0.25, 'gun', by, f, { quietHit: true });
          }
        }
      }
      if (this.t >= f.until) {
        if (f.kind === 'drenaje') {
          const by = this.players.get(f.by) || null;
          this.blast({ x: f.x, y: f.y + 0.4, z: f.z }, eq.radius, eq.blast, by, 'combine', 'grenade', 0.25, L.SHOVE.combine);
        }
        this.ev('eqx', f.id, r2(f.x), r2(f.y), r2(f.z), f.kind);
        this.equips.splice(i, 1);
      }
    }
  }
  tickDogGifts(dt) {
    if ((this.dogGiftT -= dt) > 0) return;
    const allDogs = dogsAt(this.t).slice(0, 4);
    let best = null, bestD = 12;
    for (let di = 0; di < allDogs.length; di++) {
      const dg = allDogs[di];
      for (const p of this.alive()) {
        if (p.seat) continue;
        const hpMax = p.hpMax || L.HEALTH.max;
        const needHp = p.P.health < hpMax - 5;
        const needAmmo = Object.entries(p.P.weapons).some(([id, s]) => WEAPONS[id]?.reserve && s.reserve < WEAPONS[id].reserve);
        if (!needHp && !needAmmo) continue;
        const d = Math.hypot(dg.x - p.x, dg.z - p.z);
        if (d < bestD && Math.abs(dogFloor(this.winter, dg.x, dg.z) - p.y) < 3.5) {
          bestD = d;
          best = { di, dg, p, needHp, needAmmo, hpMax };
        }
      }
    }
    if (!best) { this.dogGiftT = 3.5; return; }
    const kind = (best.needHp && (best.p.P.health < best.hpMax * 0.75 || !best.needAmmo)) ? 'health' : 'ammo';
    const dx = best.dg.x - best.p.x, dz = best.dg.z - best.p.z, l = Math.hypot(dx, dz) || 1;
    const q = { x: best.p.x, z: best.p.z };
    stepBody(q, (dx / l) * 1.35, (dz / l) * 1.35, 0.35, best.p.y, 1.4);
    const gy = winterFloor(this.winter, floorAt, q.x, q.z);
    if (this.pickups.filter((k) => k.kind !== 'weapon').length < 15) {
      this.pickups.push({ id: this.nextId++, kind, dog: true, x: q.x, z: q.z, y: gy, life: 35 });
    }
    this.dogGiftT = 34 + this.rnd() * 16;
    this.ev('dgf', best.di, best.p.id, kind, r2(q.x), r2(gy), r2(q.z));
  }
  tickPowers(dt) {
    for (const p of this.players.values()) {
      if (!p.power) continue;
      if (this.t >= p.power.until || p.state !== 'alive') { this.clearPower(p); continue; }
      if (p.power.id === 'gigante') { // if they somehow ended up indoors or wedged, pop them back into the open
        const r = P_RADIUS * L.CHILE.giganteRadius, h = L.CHILE.giganteHeight;
        if (!outdoorClear(p.x, p.z, p.y, r, h)) this.evacGigante(p);
      }
      if (p.power.id === 'caballos') this.tickStampede(p);
      if (p.power.id === 'mazo') this.tickMazo(p, dt);
    }
  }
  tickMazo(p, dt) {
    p.power.swing = (p.power.swing || 0) - dt;
    if (p.power.swing > 0) return;
    p.power.swing = L.CHILE.mazoPeriod;
    const fwd = fwdOf(p.yaw);
    this.ev('swing', p.id, r2(p.x), r2(p.y), r2(p.z), r2(p.yaw));
    for (const e of this.enemies) {
      if (e.dead || e.fling) continue;
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz);
      if (d > L.CHILE.mazoReach + (e.st.radius || 0) || Math.abs(e.y - p.y) > 3.2) continue;
      const along = d < 0.35 ? 1 : (dx * fwd.x + dz * fwd.z) / d;
      if (along < -0.15 && d > 1.6) continue; // mostly in front or very close
      this.flingEnemy(e, p, dx, dz, d);
    }
  }
  flingEnemy(e, by, dx, dz, d) {
    const n = d > 1e-4 ? 1 / d : 1;
    const ox = d > 1e-4 ? dx * n : -Math.sin(by.yaw);
    const oz = d > 1e-4 ? dz * n : -Math.cos(by.yaw);
    e.fling = { vx: ox * L.CHILE.mazoOut, vy: L.CHILE.mazoUp, vz: oz * L.CHILE.mazoOut, by: by.id };
    e.target = null;
    e.leapS = 0;
    e.climb = 0;
    this.ev('fling', e.id, r2(e.fling.vx), r2(e.fling.vy), r2(e.fling.vz), by.id);
  }
  tickFling(e, dt) {
    if (e.dead || !e.fling) return;
    const f = e.fling;
    f.vy -= 18 * dt;
    const nx = e.x + f.vx * dt, ny = e.y + f.vy * dt, nz = e.z + f.vz * dt;
    const floor = this.ground(nx, nz, ny);
    const dist = Math.hypot(nx - e.x, ny - e.y, nz - e.z);
    const dir = dist > 1e-5 ? { x: (nx - e.x) / dist, y: (ny - e.y) / dist, z: (nz - e.z) / dist } : { x: 0, y: -1, z: 0 };
    const wall = wallDist({ x: e.x, y: e.y + Math.max(0.4, (e.st.height || 1.6) * 0.5), z: e.z }, dir, dist + 0.2, true);
    const q = { x: nx, z: nz }; canyonCollide(q, e.st.radius || 0.4);
    const slammed = ny <= floor + 0.05;
    const rock = Math.hypot(q.x - nx, q.z - nz) > 0.04;
    const out = !inCanyon(nx, nz, 0.1);
    if (wall < dist - 0.02 || slammed || rock || out) {
      const by = this.players.get(f.by) || null;
      e.x = rock ? q.x : nx; e.z = rock ? q.z : nz; e.y = Math.max(floor, ny);
      e.fling = null;
      this.hurtEnemy(e, Math.max(e.hp, 9999), 'mazo', by, { x: e.x, z: e.z });
      return;
    }
    e.x = nx; e.y = ny; e.z = nz;
  }
  washHorde(by) {
    this.ev('caballos', by.id);
    for (const e of this.enemies) if (!e.dead) this.sweepAway(e, by);
  }
  tickStampede(p) {
    const herd = L.stampede(L.CHILE.duration - (p.power.until - this.t));
    if (!herd) return;
    for (const e of this.enemies) {
      if (e.dead || e.z > herd.front || e.z < herd.back) continue;
      const above = e.y - creekWaterY(e.z);
      if (above < -1.4 || above > 3.6 || Math.abs(e.x-creekX(e.z)) > 3.6+e.st.radius) continue;
      this.sweepAway(e, p);
    }
  }
  sweepAway(e, by) {
    e.fling = null;
    this.ev('wash', e.id, r2(e.x), r2(e.y), r2(e.z));
    this.hurtEnemy(e, e.hp, 'caballos', by, { x: e.x, z: e.z });
  }


  endMatch() {
    const pvp = this.phase === 'pvp';
    this.phase = 'over';
    this.phaseUntil = this.t + MATCH.overSecs;
    this.pendingFreight=null; this.truck = null; this.truckBody = null; this.truckUsed.clear();
    if (pvp) return this.endPvp();
    this.last = { wave: this.wave, diff: this.diff, board: L.buildEndBoard([...this.players.values()]) };
    this.ev('over', this.wave);
    return { ok: true, last: this.last };
  }
  // PvP's end: who won, the money (index.js pays it, a small amount, no bug XP) and the board
  endPvp() {
    const on = [...this.players.values()].filter((p) => p.joined);
    const win = L.pvpWinners(this.mode, on, this.teamScore);
    this.pvpWin = win;
    for (const p of on) if (p.seat) this.exitJeep(p, true);
    if (this.onPvpEnd) {
      // finishing counts if you were still here at the end with a kill, or a couple of minutes on your feet
      const results = on.filter((p) => p.online && ((p.pvp || 0) > 0 || (p.alive || 0) >= L.PVP.pay.minAlive)).map((p) => ({ id: p.id, won: win.ids.includes(p.id) }));
      let paid = [];
      try { paid = this.onPvpEnd(results, this.mode) || []; } catch (e) { console.error('[elhalo] pvp pay', e.message); }
      for (const r of paid) {
        const sp = this.players.get(r.pid); if (!sp) continue;
        sp.gains ||= { cash: 0, xp: 0, bugName: '', leveledUp: false, unlocked: [] };
        sp.gains.cash += Number(r.cash) || 0;
        this.ev('rw', r.pid, 0, r.cash || 0, 0, '', 0, '', r.already ? 1 : 0, this.mode);
      }
    }
    this.last = { mode: this.mode, wave: 0, diff: this.diff, kills: this.limits.kills, teams: this.mode === 'teams' ? this.teamScore.slice() : null,
      winTeam: win.team, winners: win.ids.slice(), board: L.buildPvpBoard(on, this.mode, win) };
    this.ev('over', 0);
    return { ok: true, last: this.last };
  }
  // Play again from the end board: back to the lobby, and the host (or a fully-ready room) starts the next one.
  again(id) {
    const p = this.players.get(id);
    if (!p || !p.joined) return { error: 'not in the match' };
    if (this.phase !== 'over') return { error: 'the match is still on', status: 409 };
    this.reset();
    this.pickHost();
    p.ready = true;
    this.ev('again', id);
    this.countdown();
    return { ok: true, phase: this.phase };
  }

  snapshot({ events = true } = {}) {
    const embedded = target => target.needles && this.t-target.needles.t <= 3 ? target.needles.n : 0;
    const pl = [];
    for (const p of this.players.values()) {
      const here = p.joined && p.online;
      pl.push([p.id, p.name, here ? r2(p.x) : 0, here ? r2(p.y) : 0, here ? r2(p.z) : 0, r2(p.yaw), r2(p.pitch),
        (p.moving ? 1 : 0) | (p.state === 'downed' ? 2 : 0) | (p.state === 'dead' ? 4 : 0) | (!here ? 8 : 0) | (p.firing ? 16 : 0) | (p.w === 'pistol' ? 32 : 0) | (p.P.shield <= 0.5 ? 64 : 0) | (p.id === this.host ? 128 : 0) | ((p.power?.id === 'invis') ? 256 : 0) | (((p.power?.id === 'invis') && this.t < (p.camoReveal || 0)) ? 512 : 0) | (p.crouched && !p.seat ? L.CROUCH_FLAG : 0) |
        (p.reloadStep && p.reloadGun===p.w && p.reloadVersion===p.wv && this.t<p.reloadExpiry &&
          !p.seat && p.state==='alive' ? p.reloadStep << L.RELOAD_SHIFT : 0),
        Math.round(p.P.shield), Math.round(p.P.health), p.kills, p.pvp, p.deaths, p.score, p.color,
        p.state === 'downed' ? 100 : 0, W_IDX[p.w] ?? 0, p.seat === 'd' ? 1 : p.seat === 'g' ? 2 : p.seat === 'p' ? 3 : p.seat === 'm' ? 4 : p.seat === 'c' ? 5 : 0, p.ready ? 1 : 0, L.lookStr(p.look), p.heads,
        // PvP (appended, the client reads rows by index): team (-1 none), assists, frags, spawn-protected, the Toro they're in
        p.team ?? -1, p.assists || 0, p.frags || 0, this.t < (p.protectUntil || 0) ? 1 : 0, p.jid || 0, here && p.state === 'alive' ? embedded(p) : 0]);
    }
    const en = this.enemies.filter((e) => !e.dead).map((e) => [e.id, TYPE_IDX[e.type], r2(e.x), r2(e.y), r2(e.z), r2(e.yaw), Math.max(1, Math.round(100 * e.hp / e.maxHp)), STATE_IDX[e.state] ?? 0, e.flash > 0.3 ? 1 : 0, e.haste > this.t ? 1 : 0,
      (e.wolf ? 1 : 0) | (e.stunUntil > this.t ? 4 : 0) | (e.salsaOn ? 8 : 0) | (e.burn && e.burn.until > this.t ? 16 : 0) | (e.acid?.until > this.t ? 32 : 0), embedded(e)]);
    const tk = this.truck ? truckAt(this.truck.t, this.truck.plan!==TRUCK, this.truck.plan) : null, j = this.jeep;
    const brMask = (this.barrels[0]?.ready ? 1 : 0) | (this.barrels[1]?.ready ? 2 : 0);
    const s = {
      winter: this.winter, trackReset: this.winter && !events, tracks: this.tracks?.sample(this, !events),
      t: r2(this.t), ph: this.phase, wv: this.wave, cd: ['break', 'over', 'truck'].includes(this.phase) ? Math.max(0, Math.ceil(this.phaseUntil - this.t)) : 0,
      left: this.queue.length + this.enemies.filter((e) => !e.dead).length, pl, en, host: this.host, nt: this.night ? 1 : 0,
      df: this.diff, ff: this.ff ? 1 : 0,
      cart: [this.cart.d, this.cart.dir, this.cart.at],
      dg: dogsAt(this.t).map((d) => [r2(d.x), r2(d.z), r2(d.yaw), d.gait]), el: eloteShout(this.t),
      pj: this.notes.map((n) => [n.id, r2(n.x), r2(n.y), r2(n.z), n.kind || 0]), gr: this.nades.map((g) => [g.id, r2(g.x), r2(g.y), r2(g.z), NADE_IDX[g.kind], g.on ? 1 : 0]),
      pr: this.shots.map((q) => [q.id, q.kind === 'rocket' ? 0 : q.kind === 'needle' ? 1 : q.kind === 'plasma_orb' ? 2 : q.kind === 'grenade_shot' ? 3 : q.kind === 'fuel_rod' ? 4 : q.kind === 'bolt' ? (q.color === 0x45d9ff ? 6 : 5) : 1, r2(q.x), r2(q.y), r2(q.z), r1(q.vx), r1(q.vy), r1(q.vz)]),
      doors: SECRET.doors,
      fk: this.keys.map(k=>k.owner!=null || k.spent ? null : [r2(k.x),r2(k.y),r2(k.z),k.homeAt ? 1 : 0]),
      pk: this.pickups.map((k) => [k.id, k.kind, r2(k.x), r2(k.y), r2(k.z), k.w || k.eq || 0, k.rack ? 1 : 0])
        .concat(this.fixedWeapons() ? POWER_GUNS.flatMap((g,i)=>this.t>=this.gunReady[i] ? [[-1-i,'weapon',g.x,g.y,g.z,g.w,0]] : []) : []),
      tk: tk ? [r2(tk.x), r2(tk.z), r2(tk.yaw), W_IDX[this.truck.weapon] ?? -1, tk.stopped ? 1 : 0, r2(this.truck.t), this.truck.plan?.code ?? null, this.truck.plan?.freight ?? null, this.truck.supply ? 1 : 0] : 0,
      jp: j ? [r2(j.x), r2(j.y), r2(j.z), r2(j.yaw), j.driver, j.gunner, r2(j.gunner ? j.ty : j.yaw), j.gunner ? r2(j.tp) : 0, j.passenger] : 0,
      // every Toro: id, the jp fields, health %, team, wrecked, flat tire mask, airborne
      js: this.jeeps.map((q) => [q.id, r2(q.x), r2(q.y), r2(q.z), r2(q.yaw), q.driver, q.gunner, r2(q.gunner?q.ty:q.yaw), q.gunner?r2(q.tp):0, q.passenger, Math.max(0, Math.round(100 * q.hp / L.PVP.toro.hp)), q.team ?? -1, q.dead ? 1 : 0, q.flats || 0, q.blowVy != null ? 1 : 0]),
      md: this.mode, lk: this.limits.kills, lm: this.limits.mins,
      tl: this.phase === 'pvp' ? Math.max(0, Math.ceil(this.endsAt - this.t)) : 0,
      ts: this.teamScore.slice(),
      pd: this.pads.map((q) => [L.PVP_PAD_IDX[q.d.id], q.pk ? 0 : Math.max(0, Math.ceil(q.at - this.t)), r2(q.y)]),
      br: [brMask, ...this.rollingBarrels.map((b) => [b.id, r2(b.x), r2(b.y), r2(b.z), b.s])],
      acid: this.acidPools.map(q => [q.id,r2(q.x),r2(q.y),r2(q.z),r2(q.until-this.t)]),
      fires: this.fires.map(q => [r2(q.x), r2(q.y), r2(q.z), r2(q.until - this.t)]),
      sa: this.salsas.map((q) => [q.id, r2(q.x), r2(q.y), r2(q.z), r1(Math.max(0, q.until - this.t))]),
      eq: this.equips.map((f) => [f.id, f.kind, r2(f.x), r2(f.y), r2(f.z), r1(Math.max(0, f.until - this.t))]),
      last: this.phase === 'over' ? this.last : undefined,
      ev: events ? this.events : [],
      bf: this.bfPh === 'idle' ? 0 : [this.bfPh === 'blow' ? 1 : 0, r2(this.bfPh === 'blow' ? Math.max(0, this.bfUntil - this.t) : Math.max(0, this.bufNext - this.t))],
      cm: this.camo?.up ? [r2(this.camo.x), r2(this.camo.y), r2(this.camo.z)] : 0,
      os: this.overshield?.up ? [r2(this.overshield.x), r2(this.overshield.y), r2(this.overshield.z)] : 0,
      cmAt: this.camo.up ? 0 : r2(this.camo.at),
      osAt: this.overshield.up ? 0 : r2(this.overshield.at),
      ch: this.chile ? [this.chile.id, this.chile.power, r2(this.chile.x), r2(this.chile.y), r2(this.chile.z)] : 0,
      pw: [...this.players.values()].filter((p) => p.power).map((p) => [p.id, p.power.id, r2(Math.max(0, p.power.until - this.t))]),
      sc: [SECRET.crack ? 1 : 0, 1, 1, SECRET.flood ? r2(Math.max(0, this.t - SECRET.flood)) : -1, this.abuela || 0, this.refillWave || 0, SECRET.orbital ? r2(Math.max(0, this.t - SECRET.orbital)) : -1, this.orbitalCode || '0000'],
    };
    if (events) this.events = [];
    return s;
  }
  personal(id) {
    const p = this.players.get(id);
    if (!p || !p.joined) return { id, in: false, look: p ? L.lookStr(p.look) : undefined };
    const me = { id, in: true, st: p.state, sh: Math.round(p.P.shield), hp: Math.round(p.P.health), nd: [p.P.nades.frag, p.P.nades.sticky], sl: p.salsa || 0, eq: p.equip || null, pts: p.pts, ag: p.ammo,
      hasKey: !!this.carriedKey(p), cd: 0, pr: p.prompt, ws: p.slots.slice(), wa: p.slots.map((s) => { const q = p.P.weapons[s]; return q ? [q.mag, q.reserve] : null; }), cw: p.w, wv: p.wv, seat: p.seat, ready: p.ready, host: this.host === id, look: L.lookStr(p.look),
      pw: p.power?.id || null, pwl: p.power ? r2(Math.max(0, p.power.until - this.t)) : 0,
      cmr: ((p.power?.id === 'invis') && this.t < (p.camoReveal || 0)) ? 1 : 0,
      hpMax: p.hpMax || L.HEALTH.max, shMax: p.shMax || L.SHIELD.max, sk: p.streak || 0, bw: p.bestWave || 0,
      team: p.team ?? -1, rs: p.state === 'dead' && this.phase === 'pvp' ? r1(Math.max(0, p.until - this.t)) : 0, kb: p.killedBy || null };
    const air = this.flood?.submerged.get(p.id);
    if (air) me.air = r2(air.left);
    if (p.corr) { me.corr = p.corr; p.corr = null; }
    const pj = this.jeepOf(p);
    if (pj) me.jid = pj.id;
    if (p.seat === 'd' && pj?.corr) { me.vc = pj.corr; pj.corr = null; }
    return me;
  }
}
