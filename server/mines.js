// The Acid Mines: the only faucet in the closed economy. The server decides every payout.
import crypto from 'node:crypto';
import { GameError } from './engine/game.js';
import { bucketChain, rng, farthest, RUBBLE, eggSpot, fossilSpot } from './engine/maze.js';
import { shiftMaze, tierInfo } from './engine/mine-tiers.js';
import { TRAINING_TRIPS, TRAINING_CELLS, TRAINING_POOL_ROLL, trainingMaze, trainingTripOf } from './engine/training-shaft.js';
import { ROSTER, LEVEL_CAP, levelFor, xpFor, givenName, lifetimeRate } from './engine/creatures.js';
import { MINE_ITEMS, SHAFTS, PART_ITEMS, PLUNGER, DRILL, MINER_HP, HARM, SHAFT_13_SEALED_TAG } from './catalog/mine.js';
import { HEAL_ITEMS } from './catalog/bug.js';
import { dayKey } from './fawn.js';
import { mineDay, daySeed, dailyLayout, MINE_TZ } from './engine/daily-maze.js';
import { inHorrorWindow, lightsOutMs } from './engine/horror.js';
import { HAZARDS, HIT_GAP_MS, bunkmanjiSpot7, curseDamage } from './engine/bunkmanji.js';
import { roamRoute } from './engine/wild-roam.js';
import { rarityOf, WILD_ODDS, RARE_TIER, LEGENDARY, EXTINCT_IDS, fossilKindOf, isValleySpecies, isWheelExclusive } from './engine/bug-types.js';
import { HEESHEE_RETURN } from './foreman.js';
import { heesheeAfraidLine, idOf } from './barn.js';
import { GUIDE_TRIPS } from './valley/offering.js';
import { rollTamperer } from './engine/tamperer.js';
import { STEEZE_ID, STEEZE_LEVEL, STEEZE_DAYS, isSteeze } from './engine/steeze.js';
import { isShinySeed } from './engine/shiny.js';
import { TURKEY_LOUSE_ID, TURKEY_LOUSE_LEVEL, TURKEY_LOUSE_DATE, isTurkeyLouse, turkeyLouseLive, turkeyLouseOnDay, louseWildId, turkeyLouseGeneration } from './engine/turkey-louse.js';
export { TURKEY_LOUSE_ID, TURKEY_LOUSE_LEVEL, TURKEY_LOUSE_DATE, turkeyLouseLive, turkeyLouseOnDay, louseWildId, turkeyLouseGeneration };
import { CHIMERA_MINE_MULT, chimeraPublic } from './engine/chimera.js';
import { WormSwarm, suckUnits, wormPublic, WORM_SUCK_MAX_GAP_MS, WORM_SUCK_PER_SEC, WORM_TILE, WORM_MINE_REACH } from './engine/worms.js';
export const LEMBAS_LEVEL = 10; // Lembas bread (deep Moria great hall) lifts your bug straight to level 10, once per player

// INTERNAL: never shown to players (the odds are a secret; there is no API that exposes them).
// Probabilities are out of 100,000 so 0.01% is exact. The three rare finds are each worth the same on average:
// the bigger the envelope, the rarer it is.
export const OUTCOMES = [
  { id: 'motherlode', odds: 50, amount: 10000, title: 'THE MOTHERLODE',
    text: 'Your pick goes through the wall and the whole tunnel glows. Fifty tons of premium acid. Payroll does not believe you. Payroll pays anyway.' },
  { id: 'aliens', odds: 20, amount: 25000, title: 'ALIEN SKELETONS',
    text: 'Three long skulls, one tiny saucer, zero explanation. Two agents in black suits appear behind you, hand you an envelope of cash and say you saw nothing. You saw nothing.' },
  { id: 'diamonds', odds: 10, amount: 50000, title: 'A DIAMOND WELL',
    text: 'An old wishing well at the bottom of a shaft, packed with uncut diamonds and a hand-drawn treasure map. Some kids got here first in the 80s. They left you plenty.' },
  { id: 'dud', odds: 10000, amount: 10, title: 'MOSTLY MUD',
    text: 'It was a puddle. The foreman pays you $10 out of pity and tells you to get back in there.' },
  { id: 'normal', odds: 89920, min: 80, max: 120, title: 'SHIFT COMPLETE',
    text: null },
];
const NORMAL_LINES = [
  'You mined acid. It was exactly as fun as last time.',
  'Another bucket of glowing goo for the company store. Again.',
  'Your helmet light flickers. Your soul flickers. You get paid.',
  'Level 1 acid deposit cleared. Only about 4,000 more to go.',
  'The foreman nods. That is the most emotion he has ever shown.',
  'You hum the mine song. Nobody else knows the mine song.',
  'You found acid where acid usually is. Groundbreaking.',
  'The hole is empty. Payroll considers this an improvement.',
];
const TOTAL = OUTCOMES.reduce((a, o) => a + o.odds, 0); // 100000

/** Roll one shift. `randInt(n)` returns an integer in [0, n). */
export function rollOutcome(randInt = (n) => crypto.randomInt(n)) {
  let r = randInt(TOTAL);
  for (const o of OUTCOMES) {
    if (r < o.odds) {
      const amount = o.amount ?? o.min + randInt(o.max - o.min + 1);
      const text = o.text ?? NORMAL_LINES[randInt(NORMAL_LINES.length)];
      return { outcome: o.id, amount, title: o.title, text };
    }
    r -= o.odds;
  }
  throw new Error('unreachable');
}

const TRAINING_LINES = [
  'You found the acid. It was where the sign said. Payroll is cautiously impressed.',
  'Training bucket filled. The foreman pretends he did not watch the whole thing.',
  'One bucket, zero wrong turns. Nobody has ever said that about Shaft 7.',
  'The practice tunnel thanks you for your service. It was not a big tunnel.',
  'You filled a bucket in the training shaft. Your mother would be proud, probably.',
];
/**
 * A training shift's hidden result: always the ordinary $80-$120 full-bucket roll. No mud (and so no Foreman quiz) and
 * no rare finds while someone is learning which end of the pick to hold. Its expected pay is a little under an
 * ordinary Shaft 7 roll's, so the short walk is never a better job than the real shaft.
 */
export function trainingOutcome(randInt = (n) => crypto.randomInt(n)) {
  const o = OUTCOMES.find((x) => x.id === 'normal');
  const amount = o.min + randInt(o.max - o.min + 1);
  return { outcome: 'normal', amount, title: o.title, text: TRAINING_LINES[randInt(TRAINING_LINES.length)] };
}


// Encounters (internal, not shown to players), decided by the server when the shift starts, from its own random
// source, never the payout one. One roll, at most one figure: about 28% of shifts get the visitor (Nosferatu),
// 20% the faun, 20% the Heeshee Mazode, and the rest none. The visitor's 28% and the faun's 20% are unchanged;
// the Heeshee takes the next 20,000 of the remaining 52,000, so they never share a shift and nothing is squeezed.
// The visitor can't show up before SCARE_AFTER_MS, and then only when the player takes a corner fast
// (client/src/mines/stalker.js). The faun trots in after clock-in (faunFollower.js). The Heeshee bumbles the
// tunnels and, if you brought a hatched bug guide, may snatch it (heeshee.js); pay and acid timing ignore it.
export const SCARE_CHANCE = 28000; // out of 100,000
export const FAUN_CHANCE = 20000; // out of 100,000: overall 20% of shifts, never with the visitor or the Heeshee
export const HEESHEE_CHANCE = 20000; // out of 100,000: overall 20% of shifts, never with the visitor or the faun
export const DEEP_SCARE_CHANCE = 40000; // Shaft 13: 40% visitor, 35% Heeshee, no friendly faun, 25% quiet
export const DEEP_HEESHEE_CHANCE = 35000;
export const SCARE_AFTER_MS = 30000;
export const HEESHEE_SHAKEN_MS = 90_000; // purely cosmetic twitch after the Foreman returns the bug
/** Shown in the HUD and on any recall (BUG / V / COME HERE) while the guide is away. */
export const HEESHEE_GONE = 'Your bug is nowhere to be found. The Heeshee Mazode took it.';
/** Barn and clock-in, once a leftover hold remains: other bugs will not come down. */
export { heesheeAfraidLine };
export const PURPLE_AFTER_MS = [45000, 90000]; // a purple shift's backstop: the bug wanders off and finds the pool by then, wherever the miner is
/** Where the day's purple pool lies: about halfway along the shortest walk from the lift to the first acid pool, so every miner passes it. */
export function purpleSpot(maze, first) {
  let p = { x: first.x, y: first.y }; const at = (q) => maze.dist[q.y]?.[q.x] ?? -1, stop = Math.max(3, Math.round(at(p) / 2));
  while (at(p) > stop) {
    const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy]) => ({ x: p.x + dx, y: p.y + dy })).find((q) => at(q) === at(p) - 1);
    if (!next) break;
    p = next;
  }
  return at(p) >= 3 && at(p) < at(first) ? p : null;
}
export const EGG_WINDOW_MS = 30000; // an egg (when there is one) lies near the start for the first 30 s of the shift
// One roll, mutually exclusive encounters.
// Shaft 7: 0..27999 visitor (28%), 28000..47999 faun (20%), 48000..67999 Heeshee (20%), else none (32%).
// Shaft 13: 0..39999 visitor (40%), 40000..74999 Heeshee (35%), never the faun, else none (25%).
export function rollScare(randInt = (n) => crypto.randomInt(n), shaft = '7') {
  const r = randInt(100000);
  if (String(shaft || '7') !== '7') {
    if (r < DEEP_SCARE_CHANCE) return { scare: true, faun: false, heeshee: false };
    if (r < DEEP_SCARE_CHANCE + DEEP_HEESHEE_CHANCE) return { scare: false, faun: false, heeshee: true };
    return { scare: false, faun: false, heeshee: false };
  }
  if (r < SCARE_CHANCE) return { scare: true, faun: false, heeshee: false };
  if (r < SCARE_CHANCE + FAUN_CHANCE) return { scare: false, faun: true, heeshee: false };
  if (r < SCARE_CHANCE + FAUN_CHANCE + HEESHEE_CHANCE) return { scare: false, faun: false, heeshee: true };
  return { scare: false, faun: false, heeshee: false };
}
/**
 * Quiet shifts: half of all ordinary Shaft 7 shifts have nobody down there but other miners and the old-timers. The
 * roll is made once at clock-in, from the shift's own id (the same seeded style as the cave-ambush roll, so it never
 * touches the payout, pool, scare or tamperer sources) and is saved on the shift, so a resume keeps it. A quiet shift
 * has no visitor, faun, Heeshee Mazode, tamperers, Horror Night scares, wild bugs (or the stick insect, STEEZE and
 * Turkey Louse among them) and no cave-in ambushes. Items and hazards stay: pools, the first egg, the purple pool and
 * the specialist's evolution roll, cave-ins and the day's acid worms.
 */
export const QUIET_CHANCE = 0.5;
export const quietRoll = (shiftId) => rng(daySeed(`quiet:${shiftId}`))() < QUIET_CHANCE;
export const MAX_SHIFT_MS = 30 * 60 * 1000;
/** A cave-in in a permit shaft knocks this share of what is in the bucket onto the floor. */
export const CAVE_IN_SPILL = 0.25;
/** The other faun waits at the elevator of a permit shaft and helps himself to this share of the cheque. */
export const TWIN_CUT = 1 / 3;
/** Acid is richer the deeper the shaft (its `quality`) and the farther its pool is from the lift. The first RICH_FREE
 *  tiles of walk pay the shaft's rate; past that, ordinary acid pays that rate again for every RICH_STEPS tiles (so about 140 tiles out is double, 200 triple). Mud and the rare
 *  finds are what they are anywhere. Tuned with scripts/mine-timing.mjs so Shaft 7 pays about what it did per minute
 *  before the shafts grew, and each deeper shaft a little more. */
export const RICH_FREE = 80, RICH_STEPS = 62;
export const richAt = (steps, quality = 1) => Math.round(quality * (1000 + 1000 * Math.max(0, steps - RICH_FREE) / RICH_STEPS)); // thousandths, like every quantity here
/** What the bucket is worth as plain acid: units weighted by how rich each pool was. Shifts dug before richness count plain. */
const worthOf = (s) => s.worth ?? s.collected;
export const MAX_SHIFTS_PER_HOUR = 20;
export const MAX_SHIFTS_PER_DAY = 30;
export const POOL_REACH_TILES = 3.25;
const GUIDE_MEDICINE = 500, VIGIL_MS = 18_000;
export const BUCKET_CAPACITY = 100;
export const EXTRACTION_RATE = 5;
export const PULSE_GAP_MS = 1000;
export const AUTO_DRILL_MAX_GAP_MS = 1500; // Drill Arm: a late heartbeat bills at most this much bug drilling
const CAPACITY = BUCKET_CAPACITY * 1000; // Integer thousandths keep pulse frequency from changing the yield.
// Gear is fixed on the shift at clock-in; shifts started before gear existed fall back to the plain bucket.
const cap = (s) => s.capacity ?? CAPACITY;
const rate = (s) => s.rate ?? EXTRACTION_RATE;
/** Nothing left to do but settle: already settling, blacked out (see hurt), full, or out of time. */
const spent = (s, now) => !!s.settlement || s.hp === 0 || s.collected >= cap(s) || now - s.startedAt >= MAX_SHIFT_MS;
/** Miner health: take `points` off a draft shift's miner. At zero they black out: settle() pays nothing and hands them to the Foreman. */
function hurt(s, points, by) {
  if (!(points > 0)) return;
  s.hp = Math.max(0, (s.hp ?? MINER_HP) - points); s.hurtBy = by;
}

// The nephew (a General Store hire) works one shift a day by himself and brings back about what a real one pays,
// once he has some days behind him: a $1 raise for each day worked, up to `raiseCap`. Each line adds to his record.
export const NEPHEW_PAY = { min: 40, max: 90, raiseCap: 30 };
const NEPHEW_LINES = [
  ['HE FOUND A FROG. HE WOULD NOT STOP TALKING ABOUT THE FROG.', 'FROGS'],
  ['HE SPILLED MOST OF IT ON THE WAY UP. HE SAYS THE BUCKET DID IT.', 'SPILLS'],
  ['HE MINED FOR ELEVEN MINUTES AND ATE LUNCH FOR THE REST.', 'LUNCHES'],
  ['HE ASKED THE ACID A LOT OF QUESTIONS. THE ACID DID NOT ANSWER.', 'QUESTIONS'],
  ['HE CAME BACK WITH ONE SHOE. THE PAY IS FOR THE ACID, NOT THE SHOE.', 'SHOES LOST'],
  ['THE FOREMAN IS PROUD OF HIM. THE FOREMAN IS THE ONLY ONE.', 'PROUD UNCLES'],
];

/**
 * How much of the bucket an acid deposit fills, from that pool's stored roll (0..99999).
 * 5% of rolls fill 1% of capacity, 25% fill the bucket entirely, 50% fill it halfway,
 * and 20% fill a uniform random 1–100%. The amount is clamped to remaining space.
 * Clock-in stores the roll, so a later probe cannot be rerolled or client-supplied.
 */
export function acidFillAmount(capacity, roll, remaining = capacity) {
  const r = Math.max(0, Math.min(99999, Number(roll) | 0));
  let pct;
  if (r < 5000) pct = 1;
  else if (r < 30000) pct = 100;
  else if (r < 80000) pct = 50;
  else pct = Math.floor((r - 80000) / 200) + 1; // 80000..99999 → 1..100 evenly
  const amount = (capacity * pct) / 100;
  return Math.max(0, Math.min(amount, remaining));
}

function reloadRequired() {
  const error = new GameError('The mine has changed. Reload before starting or continuing this shift.', 409);
  error.code = 'mine_reload'; return error;
}

export const VELVET_FIND_RATE = { '7': 0.004, '13': 0.02 };
export const AMBUSH_SHIFT_CHANCE = { '7': 0.35, '13': 0.65 };
export const FOSSIL_CHANCE = { 1: 0.06, 2: 0.09, 3: 0.13, 4: 0.18, 5: 0.25 };

/** Shaft 13's worms never take a Greenhorn day off: tier 1–2 crawl at tier 3 pace, and rougher days step up one tier (capped at 5). Tier-less test digs stay null. */
export const wormTierOf = (shift) => (!shift?.tier ? null : String(shift.shaft || '7') !== '7' ? Math.min(5, Math.max(3, Number(shift.tier) + 1)) : Number(shift.tier));

/** Isolated seed-only roll for hidden cave-in / alcove ambushes; never touches payout, pool, cave-in, or scare RNG. */
export function rollCaveAmbushes(shift, maze) {
  const shaft = String(shift?.shaft || '7');
  const rand = rng(daySeed(`ambush:${shift.id}:${shift.seed}`));
  const pick = (n) => Math.floor(rand() * n);
  const chance = AMBUSH_SHIFT_CHANCE[shaft] ?? 0.35;
  if (rand() >= chance) return [];
  const pool = (p) => (shift.pools || []).some((q) => q.x === p.x && q.y === p.y);
  const rubbleAdj = [], alcoves = [];
  for (let y = 1; y < maze.size - 1; y++) for (let x = 1; x < maze.size - 1; x++) {
    if (maze.grid[y][x] !== 0 || maze.dist[y][x] < 5 || pool({ x, y })) continue;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    if (dirs.some(([dx, dy]) => maze.grid[y + dy]?.[x + dx] === RUBBLE)) rubbleAdj.push({ x, y });
    else if (maze.dist[y][x] >= 6 && dirs.filter(([dx, dy]) => maze.grid[y + dy]?.[x + dx] === 0).length === 1) alcoves.push({ x, y });
  }
  const spots = rubbleAdj.length ? rubbleAdj : alcoves;
  if (!spots.length) return [];
  const count = shaft !== '7' && spots.length > 1 && rand() < 0.25 ? 2 : 1;
  const tier = Math.min(5, (shift.tier || 1) + depthOf(shaft) + 1);
  const odds = wildOdds(tier);
  const out = [];
  for (let k = 0; k < count && spots.length; k++) {
    const pos = spots.splice(pick(spots.length), 1)[0];
    const open = [1, 2, 3].filter((r) => odds[r] > 0 && ROSTER.some((b) => rarityOf(b.id) === r && b.id !== STEEZE_ID && b.id !== TURKEY_LOUSE_ID && !isValleySpecies(b.id) && !isWheelExclusive(b.id)));
    let roll = rand() * open.reduce((s, r) => s + odds[r], 0);
    const rarity = open.find((r) => (roll -= odds[r]) < 0) ?? open[0];
    const poolSp = ROSTER.filter((b) => rarityOf(b.id) === rarity && b.id !== STEEZE_ID && b.id !== TURKEY_LOUSE_ID && !isValleySpecies(b.id) && !isWheelExclusive(b.id));
    const sp = poolSp[pick(poolSp.length)].id;
    const level = wildLevel(Math.max(1, tier - 1), pick);
    const shiny = pick(32) === 0;
    out.push({ id: `ambush:${shift.id}:${k}`, x: pos.x, y: pos.y, species: sp, level, ...(shiny ? { shiny: true } : {}), sprung: false, done: false });
  }
  return out;
}

export class Mines {
  constructor({ store, accounts, now, randInt, scareInt, poolInt, caveInt, twinInt, wormInt, tamperInt, vein, barn, shop, foreman, owned, layout, fossilInt = null, forceFossil = false, shaft13Open = true, training = false, quiet = false }) {
    this.quiet = !!quiet; // half of ordinary Shaft 7 shifts are quiet (see quietRoll); off for direct construction, on in createApp
    this.training = !!training; // a new miner's first TRAINING_TRIPS clock-ins go to the training shaft (engine/training-shaft.js)
    this.owned = owned || (() => ({})); // player id -> General Store items they own (wired to the shop in app.js)
    this.shop = shop || null;
    this.foreman = foreman || null; // v45
    this.store = store; this.accounts = accounts; this.now = now; this.randInt = randInt;
    this.barn = barn || null; // v30: eggs (its own random source; see barn.js)
    // Separate random source for scares, so a scare can never influence what a shift pays.
    this.scareInt = scareInt || ((n) => crypto.randomInt(n));
    this.vein = vein; // Existing test fixtures can pin the maze size and tier.
    this.poolInt = poolInt || ((n) => crypto.randomInt(n));
    this.caveInt = caveInt || ((n) => crypto.randomInt(n)); // cave-ins have their own source too: they never see the payout roll
    this.twinInt = twinInt || ((n) => crypto.randomInt(n)); // ...and so does the other faun
    // The day's tunnels (engine/daily-maze.js): every miner who clocks in on the same Mountain-time day gets the same
    // maze and the same acid spots. A test that pins `vein` keeps the maze size it asked for; the seed is still the day's.
    const dug = new Map(); // a big shaft takes a moment to dig: once per day and shaft is plenty
    this.layout = layout || ((now, shaft = null) => {
      const day = mineDay(now), key = day + '/' + (shaft?.id || '');
      if (!dug.has(key)) { if (dug.size > 8) dug.clear(); dug.set(key, dailyLayout(day, null, shaft)); }
      return dug.get(key);
    });
    this.wildRosters = new Map();
    this.busy = () => false; // set by the PvP module: no mining while your bug is mid-battle
    this.pose = null; // (playerId, shiftId) -> { x, y } in tiles from the checked PvP heartbeat (wired in app.js)
    this.doc = store.loadDoc('mines', { active: {} });
    this.holds = new Map(); // Never resume a held button after a disconnect or restart.
    this.autoDrills = new Map(); // Drill Arm: the bug keeps working the pool after the miner lets go.
    this.autoDrillEnded = new Set();
    this.wormInt = wormInt || ((n) => crypto.randomInt(n)); // worms have their own source: they never see the payout roll
    this.fossilInt = fossilInt;
    this.forceFossil = forceFossil;
    this.shaft13Open = shaft13Open;
    this.swarms = new Map(); // in-memory only: a restart starts with a clean visor, same as before
    // Horror Night (engine/horror.js): the clock decides. horrorForce (true/false) overrides it; only the dev-login
    // test route in app.js ever sets it, and that route is never mounted in production.
    this.horrorForce = null;
    this.heesheeForce = null;
    // The tamperers (engine/tamperer.js) roll from their own source. tampererForce: 1 or 2 always sends that one, false
    // never; only the dev-login test hooks in app.js set it.
    this.tamperInt = tamperInt || ((n) => crypto.randomInt(n));
    this.tampererForce = null;
    this.purpleForce = null; // dev-login test route only (app.js): purple acid on every shift whose partner is due, this many ms in
    // Per-player only: a forced stick insect never joins the shared daily roster.
    this.stickForce = new Map();
    this.steezeForce = new Map();
  }
  /** Is it Horror Night right now? Cosmetic only: nothing that pays, times or rolls a shift reads it. */
  horrorOn(now = this.now()) { return this.horrorForce ?? inHorrorWindow(now); }
  save() { this.store.saveDoc('mines', this.doc); }
  commit(playerId, shift, completed) {
    const next = { ...this.doc, active: { ...this.doc.active } };
    if (shift) next.active[playerId] = shift; else delete next.active[playerId];
    if (completed) next.completed = { ...this.doc.completed, [playerId]: completed };
    this.store.saveDoc('mines', next); this.doc = next;
  }
  /** What a player's mine gear adds up to: the fastest filler, the lamp, and the shafts they hold permits for. */
  gear(playerId) {
    const own = this.owned(playerId) || {}; const has = MINE_ITEMS.filter((x) => own[x.id]);
    return { rate: Math.max(1, ...has.map((x) => x.rate || 0)),
      lamp: has.some((x) => x.lamp), nephew: has.some((x) => x.nephew),
      pickaxeBonus: Math.max(0, ...has.map((x) => x.pickaxeBonus || 0)),
      pickaxe: has.find((x) => x.pickaxeBonus)?.name || null,
      shafts: SHAFTS.filter((s) => !(s.id === '13' && !this.shaft13Open) && (!s.permit || own[s.permit])) };
  }
  // ---------- Bunkmanji (server/bunkmanji.js): the buried board game, and what follows you once you dig it up ----------
  /** The hold-to-dig finished. You must be on a real Shaft 7 shift, standing at the face it is buried in. */
  bunkmanjiFound(player, { shiftId, x, y } = {}) {
    const cur = this.current(player, shiftId);
    if (String(cur.shaft || '7') !== '7' || trainingTripOf(cur) || cur.settlement || cur.hp === 0) throw new GameError('There is nothing to dig up here.', 409);
    if (!this.bunkmanji.record(player.id)?.foundAt) {
      const spot = bunkmanjiSpot7(shiftMaze(cur), [...(cur.pools || []), cur.purplePool]);
      if (!spot || !(Math.hypot(Number(x) - spot.x, Number(y) - spot.y) <= 1.6)) throw new GameError('You are digging the wrong wall.', 409);
    }
    return { bunkmanji: this.bunkmanji.discover(player.id, '7') };
  }
  /** A haunting landed. Once per `eventId`, never faster than HIT_GAP_MS, and never during Horror Night or the chase. */
  bunkmanjiHit(player, { shiftId, eventId, kind } = {}) {
    if (typeof eventId !== 'string' || !/^[\w:-]{1,64}$/.test(eventId) || !Object.hasOwn(HAZARDS, kind)) throw new GameError('Nothing hit you.', 400);
    const done = this.completed(player, shiftId, { rulesVersion: 2 });
    if (done) return done; // that hit was the one that ended the shift
    const cur = this.current(player, shiftId);
    const seen = cur.bunk?.hits?.find((h) => h.id === eventId);
    if (seen) return { ...this.publicShift(cur, true, player.id), bunkmanjiHit: { ...seen.result, repeat: true } };
    if (!this.bunkmanji.cursed(player.id)) throw new GameError('The curse is lifted.', 409);
    if (String(cur.shaft || '7') !== '7' || cur.rulesVersion !== 2 || trainingTripOf(cur) || cur.horror || cur.chase?.phase === 'chase' || cur.chase?.phase === 'caught' || spent(cur, this.now()))
      throw new GameError('The curse holds its breath.', 409);
    if (cur.bunk && this.now() - cur.bunk.at < HIT_GAP_MS) throw new GameError('The curse holds its breath.', 429);
    const guide = cur.solo || cur.heesheeStolen ? null : this.guideBug(player.id);
    const result = curseDamage(cur.hp ?? MINER_HP, kind, this.livingGuide(player.id, guide));
    const next = { ...cur, hp: result.hpAfter, hurtBy: 'bunkmanji', bunk: { at: this.now(), hits: [...(cur.bunk?.hits || []), { id: eventId, result }].slice(-12) } };
    this.commit(player.id, next);
    this.bunkmanji.noteEvent(player.id, kind);
    if (next.hp === 0) return { ...this.settle(player, next), bunkmanjiHit: result };
    return { ...this.publicShift(next, true, player.id), bunkmanjiHit: result };
  }
  /** The mech part on the partner, if it is evolved and fit to come down: 'lamp', 'plunger', 'hoist' or 'drill' (catalog/mine.js). */
  part(playerId) {
    try { return this.barn?.fit?.(playerId) && this.barn.doc.pens[playerId].evo ? PART_ITEMS.find((x) => x.id === this.barn.styleOf?.(playerId)?.part)?.part || null : null; } catch { return null; }
  }
  /**
   * A leftover Heeshee hold on any of this player's bugs, including one later benched after a partner swap.
   * Partner-only `heesheeHoldOf` is still used where only the current guide matters (purple sickness, specialist
   * collect, recalling the guide).
   */
  anyHeesheeHold(playerId) {
    const holds = typeof this.barn?.heesheeHolds === 'function' ? this.barn.heesheeHolds(playerId) : null;
    if (holds?.length) return holds[0];
    return this.barn?.heesheeHoldOf?.(playerId) || null;
  }
  /**
   * Has the Heeshee Mazode ever taken one of this player's bugs? The stamp (doc.heesheeLost) is written at every steal from
   * now on; older losses still show: a bug it is holding now, one it took this shift, a Foreman return (doc.shaken), the
   * last receipt, or a partner that grew into the pick on a Heeshee shift.
   */
  lostBugToHeeshee(playerId) {
    if (this.doc.heesheeLost?.[playerId] || this.doc.shaken?.[playerId]) return true;
    if (this.anyHeesheeHold(playerId)) return true;
    const cur = this.doc.active?.[playerId];
    if (cur?.heesheeStolen || this.doc.completed?.[playerId]?.heeshee) return true;
    try { if (this.barn?.chimeraOf?.(playerId)) return true; } catch { /* no barn row */ }
    return false;
  }
  /** Stamp a Heeshee loss so the odds remember it after the bug comes home. Idempotent. */
  markHeesheeLoss(playerId, at = this.now()) {
    if (this.doc.heesheeLost?.[playerId]) return;
    const next = { ...this.doc, heesheeLost: { ...this.doc.heesheeLost, [playerId]: at } };
    this.store.saveDoc('mines', next); this.doc = next;
  }
  /** The tamperers got to this shift's geiger counter (the browser reports it once; it stays wrecked on a reload). */
  tamper(player, shiftId) {
    const cur = this.current(player, shiftId);
    if (cur.settlement) throw new GameError('That shift has already ended.', 409);
    if (!cur.tamperer) throw new GameError('Nobody touched your geiger counter.', 409);
    if (!cur.tamperer.at) this.commit(player.id, { ...cur, tamperer: { ...cur.tamperer, at: this.now() } });
    return { ok: true, tampered: true };
  }
  /** The Chimera Pickaxe (server/engine/chimera.js): the bug that grew into this miner's pick, or null. */
  chimera(playerId) { try { return chimeraPublic(this.barn?.chimeraOf?.(playerId)); } catch { return null; } }
  /** Partner readiness summary shown on the clock-in screen (safely omitted for minimal barn mocks). */
  partnerView(playerId) {
    try {
      const pen = typeof this.barn?.petView === 'function' ? this.barn.petView(playerId)?.pen : null;
      if (pen?.stage !== 'creature') return null;
      const own = this.owned(playerId) || {};
      return {
        id: pen.id, name: pen.name, species: pen.species, speciesName: pen.speciesName, level: pen.level,
        hp: pen.hp, maxHp: pen.maxHp, health: pen.health, hurt: !!pen.hurt, fainted: !!pen.fainted,
        sick: !!pen.sick, taken: !!pen.taken, heesheeHeld: !!pen.heesheeHeld,
        ...(pen.lifetimePartner ? { lifetimePartner: true } : {}),
        evo: pen.evo || 0, part: this.part(playerId), lunch: pen.lunch || null,
        rage: pen.gym?.rage || 0, mineSpeed: pen.gym?.mineSpeed ?? 1,
        jars: this.shop?.jars?.(playerId) ?? (own.jar || 0), heals: HEAL_ITEMS.reduce((n, [id]) => n + (own[`heal-${id}`] || 0), 0),
      };
    } catch { return null; }
  }
  /** The shift office: what you would clock in with, and every shaft with whether your permit opens it. */
  office(player) {
    const g = this.gear(player.id);
    const today = this.layout(this.now(), SHAFTS[0]), t = tierInfo(today.tier);
    const hold = this.anyHeesheeHold(player.id);
    const alone = !!(hold && this.bringingLivingGuide(player.id));
    const partner = this.partnerView(player.id), chimera = this.chimera(player.id);
    const trip = this.trainingTrip(player);
    return { capacity: BUCKET_CAPACITY, ...(this.bunkmanji ? { bunkmanji: this.bunkmanji.view(player.id) } : {}), extractionRate: EXTRACTION_RATE * g.rate * (chimera ? CHIMERA_MINE_MULT : 1), lamp: g.lamp, nephew: this.nephew(player.id), ...(chimera ? { chimera } : {}),
      ...(trip ? { training: { trip, of: TRAINING_TRIPS } } : {}),
      ...(t ? { today: { day: today.day, tier: t.tier, cells: today.cells, pay: t.pay } } : {}),
      shafts: SHAFTS.map((s) => {
        if (s.id === '13' && this.valley?.canEnter(player.id)) return { id:'13', name:s.name, open:true, fare:0, expedition:true };
        const sealed = s.id === '13' && !this.shaft13Open;
        return { id: s.id, name: s.name, fare: s.fare, quality: s.quality, open: !sealed && g.shafts.includes(s), ...(sealed ? { sealed: true, status: SHAFT_13_SEALED_TAG } : {}) };
      }),
      ...(partner ? { partner } : {}),
      ...(hold ? { heesheeHold: { name: hold.name, line: heesheeAfraidLine(hold.name), ...(alone ? { alone: true } : {}) } } : {}), ...this.evolveReadyOf(player.id) };
  }
  /** Clock-in's warning: the partner has the XP to evolve, so this shift may be the one (server/barn.js, evolveNotes). */
  evolveReadyOf(playerId) {
    const pen = this.barn?.doc?.pens?.[playerId];
    const ready = pen && typeof this.barn?.evolveNotes === 'function' ? this.barn.evolveNotes(playerId, pen).evolveReady : null;
    return ready?.partner ? { evolveReady: { name: pen.name, ...ready } } : {};
  }
  /** Null unless hired; otherwise whether he can still go down today (the faun's UTC day), what he brought back, and
   *  his record: days worked, total and best day, the raise he has earned, and a tally of what he did instead of mining. */
  nephew(playerId) {
    if (!this.gear(playerId).nephew) return null;
    const row = this.doc.nephew?.[playerId], days = row?.days || 0, worked = row?.day === dayKey(this.now());
    return { ready: !worked, today: worked ? { amount: row.amount, line: row.line } : null,
      days, total: row?.total || 0, best: row?.best || 0, raise: Math.min(NEPHEW_PAY.raiseCap, days), tally: { ...row?.tally } };
  }
  /** One small payout a day, fixed by player and day so it cannot be re-rolled. */
  sendNephew(player) {
    const state = this.nephew(player.id);
    if (!state) throw new GameError('The nephew does not work for you. The General Store handles hiring.', 403);
    if (!state.ready) throw new GameError('The nephew has done his shift for today.', 409);
    const day = dayKey(this.now()), h = crypto.createHash('sha256').update(`${player.id}:${day}:nephew-v1`).digest();
    const [line, stat] = NEPHEW_LINES[h[2] % NEPHEW_LINES.length];
    const amount = NEPHEW_PAY.min + h.readUInt16BE(0) % (NEPHEW_PAY.max - NEPHEW_PAY.min + 1) + state.raise;
    const row = { day, amount, line, days: state.days + 1, total: state.total + amount, best: Math.max(state.best, amount), tally: { ...state.tally, [stat]: (state.tally[stat] || 0) + 1 } };
    // Mark the day worked on disk before paying, so a crash can never pay the same day twice.
    const next = { ...this.doc, nephew: { ...this.doc.nephew, [player.id]: row } };
    this.store.saveDoc('mines', next); this.doc = next;
    this.accounts.change(player, row.amount, 'mine', 'Acid Mines: the nephew\'s shift');
    return { nephew: this.nephew(player.id), bankroll: player.bankroll };
  }
  /**
   * The training trip a player's next Shaft 7 clock-in would be (1..TRAINING_TRIPS), or null once they have graduated.
   * The count is the number of training shifts started, kept in players.json (mining.training.trips) and written in
   * the same commit as the clock-in, so a reload, a resume or a restart never adds or loses one. Anyone with any mine
   * history from before the training shaft existed (a finished or unfinished shift, mine earnings, a cart shipment) is
   * treated as already graduated and never sees it.
   */
  trainingTrip(player) {
    if (!this.training || !player) return null;
    const m = player.mining || {}, done = m.training?.trips;
    if (Number.isInteger(done)) return done < TRAINING_TRIPS ? done + 1 : null;
    const veteran = (m.shifts || 0) > 0 || (m.earned || 0) > 0 || m.history?.length > 0 || m.recentStarts?.length > 0 || (m.timedShifts || 0) > 0
      || !!m.lastSettlement || !!m.lastAcidShipment || !!m.shaft13Refund || !!this.doc.active?.[player.id] || !!this.doc.completed?.[player.id];
    return veteran ? null : 1;
  }
  /** Clock in to the training shaft: one hand-dug tunnel, one pool that fills the bucket, nobody else down there. */
  startTraining(player, { now, recent, trip, gear, alone }) {
    const maze = trainingMaze(trip), p = maze.pool;
    const chimera = this.chimera(player.id);
    const shift = { id: crypto.randomBytes(12).toString('base64url'), startedAt: now, scare: false, faun: false, heeshee: false,
      // Its own seed, so no other miner (PvP, the old-timers, the day's wild bugs) ever shares these tunnels.
      seed: crypto.randomInt(2 ** 31), day: mineDay(now), wildWindow: wildWindow(now), cells: TRAINING_CELLS, tier: 1, training: trip,
      rulesVersion: 2, shaft: '7', capacity: CAPACITY, rate: EXTRACTION_RATE * gear.rate * (chimera ? CHIMERA_MINE_MULT : 1),
      ...(gear.lamp ? { lamp: true } : {}), ...(chimera ? { chimera } : {}),
      collected: 0, worth: 0, index: 0, outcome: trainingOutcome(this.randInt),
      pools: [{ id: 'p0', x: p.x, y: p.y, rich: richAt(maze.dist[p.y][p.x], 1), roll: TRAINING_POOL_ROLL, quantity: null, remaining: null }] };
    if (this.barn?.rollEgg(player.id)) shift.egg = true; // a brand-new miner still finds the first egg, just past the pool
    // The clock-in and the trip count are one players.json write.
    const draft = { ...player, mining: { ...player.mining, recentStarts: [...recent, now], training: { ...player.mining?.training, trips: trip, ...(trip === TRAINING_TRIPS ? { done: now } : {}) } } };
    this.store.commitPlayerDrafts([draft]);
    const guide = this.clockInGuide(player.id, shift, alone);
    this.commit(player.id, shift); this.holds.delete(player.id);
    try { this.onShiftStart?.(player.id, shift, 0); } catch { /* admin stats only */ }
    return this.publicShift(shift, false, player.id, guide);
  }
  requireVersion(request) { if (request?.rulesVersion !== 2) throw reloadRequired(); }
  current(player, shiftId) {
    const cur = this.doc.active[player.id];
    if (typeof shiftId !== 'string' || !cur || cur.id !== shiftId) throw new GameError('That shift is not yours or already ended. Start a new shift.', 409);
    return cur;
  }
  completed(player, shiftId, request) {
    const receipt = this.doc.completed?.[player.id];
    if (!receipt || receipt.shiftId !== shiftId) return null;
    this.requireVersion(request);
    return this.completionView(player, receipt);
  }
  completionView(player, receipt) {
    const pending = this.foreman?.doc.lastMineShift?.[player.id] === receipt.shiftId ? this.foreman.view(player.id).pending : null;
    const gone = { ...(receipt.sick ? { sick: receipt.sick } : {}), ...(receipt.taken ? { taken: receipt.taken } : {}), ...(receipt.chimera ? { chimera: receipt.chimera } : {}), ...(receipt.fossilLost ? { fossilLost: receipt.fossilLost } : {}) };
    if (!receipt.result) return { pending, ...gone };
    const story = this.barn?.shaftStory?.(player.id);
    const heeshee = receipt.heeshee ? { id: `heeshee-${receipt.shiftId}`, reason: 'heeshee', lines: story?.mood === 'cold'
      ? ['Got your bug back. It’s shaken up. Take it home.'] : HEESHEE_RETURN } : null;
    const foreman = heeshee || (receipt.reason === 'mud' && pending ? pending : null);
    // Only the miner needs the artwork. The accounting receipt keeps its
    // original credit fields even when this result is replayed after a restart.
    const result = { ...receipt.result, ...(story ? { shaftStory: story } : {}), bankroll: player.bankroll, ...(foreman ? { foreman } : {}), ...(receipt.heeshee ? { bugReturned: true, bugShaken: true } : {}) };
    if (result.guideTrip && receipt.guideLook?.id === result.guideTrip.id) {
      const { species, style } = receipt.guideLook;
      result.guideTrip = { ...structuredClone(result.guideTrip), species, style: structuredClone(style) };
    }
    return { ...gone, result };
  }

  start(player, request = {}) {
    if (this.barn?.onExpedition?.(player.id)) throw new GameError('Return from Shaft 13 first.', 409);
    if (this.valley && String(request.shaft) === '13') {
      this.valley.requireAccess(player.id);
      throw new GameError('Choose Shaft 13 in the Foreman’s office.', 409);
    }
    const now = this.now();
    const cur = this.doc.active[player.id];
    if (cur?.rulesVersion === 2) {
      this.requireVersion(request);
      if (spent(cur, now)) return this.settle(player, cur);
    }
    const last = this.doc.completed?.[player.id];
    if (!cur && last?.result && request?.afterShiftId !== last.shiftId) {
      this.requireVersion(request); return this.completionView(player, last);
    }
    if (this.foreman?.pending(player.id)) { const e = new GameError('The foreman is waiting on an answer before you clock in again.', 409); e.code = 'foreman'; throw e; }
    if (cur && now - cur.startedAt < MAX_SHIFT_MS) { this.holds.delete(player.id); const live = this.noteHeesheeAppearance(cur, player.id); return this.publicShift(live, true, player.id, this.guideBug(player.id)); }
    this.requireVersion(request);
    const hold = this.anyHeesheeHold(player.id);
    const care = this.guideCare(player);
    const alone = !!((hold || care) && request.alone === true);
    if (care && (!alone || care.stage === 'vigil')) {
      const e = new GameError(care.name + ' needs you at the Bug Center.', 409);
      e.code = 'guide_care';
      throw e;
    }
    if (hold && this.bringingLivingGuide(player.id) && !alone) {
      const e = new GameError(heesheeAfraidLine(hold.name), 409);
      e.code = 'heeshee_afraid';
      throw e;
    }
    const recentDay = (player.mining?.recentStarts || []).filter((t) => now - t < 24 * 3600e3);
    const recentHour = recentDay.filter((t) => now - t < 3600e3);
    if (recentHour.length >= MAX_SHIFTS_PER_HOUR) throw new GameError('Foreman says you are burning through elevator cable. Take a breather before clocking back in.', 429);
    if (recentDay.length >= MAX_SHIFTS_PER_DAY) throw new GameError('Foreman: “You’ve worked enough shifts today, partner — come back tomorrow.”', 429);
    const recent = recentDay;
    const gear = this.gear(player.id);
    if (String(request.shaft) === '13' && !this.shaft13Open) throw new GameError('Shaft 13 is closed "for safety." Payroll taped over the elevator button.', 403);
    const shaft = request.shaft == null ? SHAFTS[0] : gear.shafts.find((s) => s.id === String(request.shaft));
    if (!shaft) throw new GameError('The elevator operator wants to see a permit for that shaft.', 403);
    if (shaft.fare) this.accounts.requireFunds(player, shaft.fare, `the elevator to ${shaft.name}`);
    const trip = shaft.id === '7' ? this.trainingTrip(player) : null; // new miners go to the training shaft instead
    if (trip) return this.startTraining(player, { now, recent, trip, gear, alone });
    const day = this.layout(now, shaft); // each shaft digs its own tunnels, bigger the deeper it is
    const pinned = this.vein?.(); // a test that pins the size gets plain tunnels unless it pins a tier too
    // Dev/e2e hooks that force a character or the horror night keep their shift as it was: never quiet.
    const forced = this.heesheeForce != null || this.tampererForce != null || this.horrorForce != null || this.stickForce.has(player.id) || this.steezeForce.has(player.id);
    const id = crypto.randomBytes(12).toString('base64url');
    const quiet = this.quiet && shaft.id === '7' && !forced && quietRoll(id); // Shaft 13 is the valley's own wildlife, not this roll
    let encounter = quiet ? { scare: false, faun: false, heeshee: false } : rollScare(this.scareInt, shaft.id);
    if (this.heesheeForce === true) encounter = { scare: false, faun: false, heeshee: true };
    else if (this.heesheeForce === false) encounter = { ...encounter, heeshee: false };
    // The tamperers: their own roll, on top of whatever else is down there. 1 in 3, or 1 in 2 after a Heeshee loss.
    const lostBug = this.lostBugToHeeshee(player.id);
    if (lostBug) this.markHeesheeLoss(player.id);
    const tamperer = quiet || this.tampererForce === false ? null : this.tampererForce ? { who: this.tampererForce, afterTiles: 3 } : rollTamperer(this.tamperInt, lostBug);
    const shift = { id, startedAt: now, ...(quiet ? { quiet: true } : {}), ...encounter, ...(tamperer ? { tamperer } : {}), seed: day.seed, day: day.day, wildWindow: wildWindow(now), cells: pinned?.cells || day.cells };
    const tier = tierInfo(pinned?.cells ? pinned.tier : day.tier); // The shift keeps its tier (and hazard pay) past midnight.
    if (tier) Object.assign(shift, { tier: tier.tier, ...(tier.pay !== 1 ? { hazard: tier.pay } : {}) });
    const maze = shiftMaze(shift);
    const chain = bucketChain(maze, shift.seed, pinned?.cells ? 8 : day.pools || 8), far = farthest(maze), out = (p) => maze.dist[p.y][p.x];
    const chimera = this.chimera(player.id); // the pick with a bug in it digs three times as fast; stamped now, so the shift keeps its rate
    if (chimera) shift.chimera = chimera;
    Object.assign(shift, { rulesVersion: 2, shaft: shaft.id, capacity: CAPACITY, rate: EXTRACTION_RATE * gear.rate * (chimera ? CHIMERA_MINE_MULT : 1),
      ...(gear.lamp ? { lamp: true } : {}), ...(!alone && this.part(player.id) ? { part: this.part(player.id) } : {}),
      ...(shaft.twin && this.twinInt(100) < shaft.twin ? { twin: true } : {}), collected: 0, worth: 0, index: 0, outcome: rollOutcome(this.randInt),
      // The roof is looser the farther out a pool is: nothing at the lift, the shaft's rate halfway, double it at the far end.
      ...(gear.pickaxe ? { pickaxe: gear.pickaxe } : {}),
      pools: chain.map((p, i) => ({ id: `p${i}`, x: p.x, y: p.y, rich: gear.pickaxeBonus ? +(richAt(out(p), shaft.quality) * (1 + gear.pickaxeBonus)).toFixed(4) : richAt(out(p), shaft.quality), roll: this.poolInt(100000), quantity: null, remaining: null,
        ...(shaft.caveIn && this.caveInt(100) < shaft.caveIn * 2 * out(p) / far ? { cave: true } : {}) })) }); // decided now, sprung on arrival
    const purplePool = purpleSpot(maze, chain[0]); if (purplePool) shift.purplePool = purplePool; // the same tile for everyone in this shaft today
    if (!quiet && this.horrorOn(now)) shift.horror = { lightsOutMs: lightsOutMs(shift.id) }; // stamped at clock-in: the whole shift is one kind of night
    if (this.barn?.rollEgg(player.id)) shift.egg = true; // rolled last and from the barn's own source: pay and visitor never see it
    // Everyone sees the purple pool. Only a partner due to evolve (server/barn.js), on a shift that rolled for it, drinks: when its miner
    // walks past, or PURPLE_AFTER_MS in at the latest. The shift ends there.
    if (!alone && shift.purplePool && this.purpleForce > 0 && this.barn?.due?.(player.id)) shift.purple = { afterMs: this.purpleForce };
    else if (!alone && shift.purplePool && this.barn?.rollPurple?.(player.id)) shift.purple = { afterMs: PURPLE_AFTER_MS[0] + this.scareInt(PURPLE_AFTER_MS[1] - PURPLE_AFTER_MS[0]) };
    if (!alone && !shift.purple && this.barn?.rollCollect?.(player.id)) shift.collect = true; // the second evolution: he is waiting at the lift when this shift ends
    if (String(shaft.id) === '13') { // fossils and amber belong only in deep Shaft 13, rolled from their own isolated source
      let roll01, pick;
      if (this.fossilInt) { roll01 = () => this.fossilInt(100000) / 100000; pick = (n) => this.fossilInt(n); }
      else { const fr = rng(daySeed(`fossil:${shift.id}`)); roll01 = fr; pick = (n) => Math.floor(fr() * n); }
      const chance = FOSSIL_CHANCE[shift.tier || 1] ?? FOSSIL_CHANCE[1];
      if (this.forceFossil || roll01() < chance) {
        const spot = fossilSpot(maze, shift.seed, [...shift.pools, shift.purplePool, shift.egg ? eggSpot(maze, shift.seed) : null]);
        if (spot) {
          const species = EXTINCT_IDS[pick(EXTINCT_IDS.length)];
          const kind = fossilKindOf(species);
          const shiny = isShinySeed(`fossil:${player.id}:${shift.id}:${species}`);
          shift.fossil = { species, kind, ...(shiny ? { shiny: true } : {}), x: spot.x, y: spot.y, ox: spot.ox, oy: spot.oy, carried: false };
        }
      }
    }
    // The fare and the clock-in are one write; it is never refunded (a crash right here costs the fare, not a payout).
    const draft = { ...player, mining: { ...player.mining, recentStarts: [...recent, now] } };
    if (shaft.fare) this.accounts.change(draft, -shaft.fare, 'mine', `Acid Mines: elevator fare, ${shaft.name.toLowerCase()}`, { save: false });
    this.store.commitPlayerDrafts([draft]);
    if (this.wildsFor(shift).some((w) => w.species === STICK_ID)) shift.stick = true;
    const ambushes = quiet ? [] : rollCaveAmbushes(shift, maze);
    if (ambushes.length) shift.caveAmbushes = ambushes;
    const guide = this.clockInGuide(player.id, shift, alone); // it walks this shift as it came in; the next one feels it
    if (shift.heeshee && this.livingGuide(player.id, guide)) shift.heesheeHadBug = true;
    this.commit(player.id, shift); this.holds.delete(player.id);
    try { this.onShiftStart?.(player.id, shift, shaft.fare || 0); } catch { /* admin stats only */ }
    return this.publicShift(shift, false, player.id, guide);
  }
  // Only a new clock-in can stamp the guide. Resuming a shift (including
  // one from before these records existed) never changes who took it down.
  clockInGuide(playerId, shift, alone) {
    // Solo work to pay the nurse stays solo after reconnecting.
    if (alone) shift.solo = true;
    const guide = alone ? null : this.guideBug(playerId);
    if (this.livingGuide(playerId, guide)) {
      if (guide.lifetimePartner && Number.isSafeInteger(guide.id)) shift.guideId = guide.id;
      const duty = this.tripGuide(playerId, shift, guide.id);
      if (duty) {
        shift.guideId = guide.id;
        shift.guideHome = duty.home;
        // Keep the exact sprite that walked down, never the guide's health or gym data.
        if ((this.store.players[playerId]?.mining?.guideTrips?.[guide.id] || 0) < GUIDE_TRIPS)
          shift.guideLook = { id: guide.id, species: guide.species, style: structuredClone(guide.style) };
      }
      try { this.barn.tireGuide?.(playerId); } catch { /* the walk goes ahead either way */ }
    }
    return guide;
  }
  // Independent of office duty or whether the shaft was later opened.
  // Swapping a partner back in just before payday never earns a bonus.
  lifetimeGuide(playerId, shift) {
    if (shift.guideId == null || shift.heesheeStolen || shift.settlement) return null;
    const pen = this.barn?.doc?.pens?.[playerId];
    if (!pen?.lifetimePartner || idOf(pen) !== shift.guideId || pen.guideSwappedOn === shift.id) return null;
    return this.barn.standing(pen) ? pen : null;
  }
  tripGuide(playerId, shift, id) {
    if (shift.rulesVersion !== 2 || shift.shaft !== '7' || !Number.isSafeInteger(id) || this.barn?.shaftPaid?.(playerId)) return null;
    if (!(this.valley?.canEnter(playerId) ?? this.shaft13Open)) return null;
    // The office assigns a specific pair. A regular Barn partner can still
    // guide the miner but cannot earn a trip before that choice is made.
    const duty = this.barn?.doc?.guideDuty?.[playerId];
    if (duty?.guide !== id || !Number.isSafeInteger(duty.home) || duty.home === id || !this.barn.whereIs(playerId, duty.home)) return null;
    const pen = this.barn.penOf(playerId);
    if (!pen || idOf(pen) !== id || !this.barn.standing(pen) || levelFor(pen.xp, pen.cap) < 10) return null;
    if (isValleySpecies(pen.species) || rarityOf(pen.species) === LEGENDARY) return null;
    return { pen, home: duty.home };
  }
  // The live hint and payday share the same checks, including an interrupted
  // trip where the original partner has since been switched back in.
  nextGuideTrip(playerId, shift) {
    if (shift.settlement || shift.heesheeStolen || shift.guideId == null) return null;
    const id = shift.guideId, duty = this.tripGuide(playerId, shift, id);
    if (!duty || duty.home !== shift.guideHome || duty.pen.guideSwappedOn === shift.id) return null;
    const { pen } = duty;
    const trips = this.store.players[playerId]?.mining?.guideTrips?.[id] || 0;
    if (!Number.isInteger(trips) || trips < 0 || trips >= GUIDE_TRIPS) return null;
    return { id, name: givenName(pen.species, pen.name), trips: trips + 1, goal: GUIDE_TRIPS };
  }
  // A partner swap does not cure the wound. Only charge for a living bug
  // still owned by this miner, including a patient moved to GFR Farms.
  guideCare(player) {
    const care = player.mining?.guideCare;
    if (!Number.isSafeInteger(care?.id) || !(this.valley?.canEnter(player.id) ?? this.shaft13Open)) return null;
    const { id, startedAt } = care, now = this.now();
    const pen = this.barn.penOf(player.id, id) || this.barn.farmBugs(player.id).find(b => idOf(b) === id);
    if (pen?.stage !== 'creature' || (!pen.farmedAt && now >= this.barn.deathAt(pen))) return null;
    const paid = Number.isFinite(startedAt);
    return { id, name: givenName(pen.species, pen.name), species: pen.species, style: this.barn.looksOf(player.id, pen) || null,
      price: GUIDE_MEDICINE, stage: paid ? 'vigil' : 'infected', solo: !!this.doc.active[player.id]?.solo,
      remainingMs: paid ? Math.max(0, startedAt + VIGIL_MS - now) : 0 };
  }
  treatGuide(player, body) {
    this.valley?.requireAccess(player.id);
    const care = this.guideCare(player);
    // A lost discharge response can be retried without starting another visit.
    if (!player.mining?.guideCare && body?.action === 'home' && Number.isSafeInteger(body.id) && player.mining?.guideTrips?.[body.id] >= 3)
      return { care: null, bankroll: player.bankroll };
    if (!care || body?.id !== care.id) throw new GameError('Check back with the nurse.', 409);
    if (this.doc.active[player.id]) throw new GameError('Finish your shift first.', 409);
    this.accounts.ensure(player);
    const mining = { ...player.mining }, draft = { ...player, mining };
    if (body.action === 'medicine') {
      // The bill and the start of the vigil share one durable write. If
      // the response is lost, the same request resumes the paid vigil.
      if (care.stage === 'infected') {
        const patient = this.barn.penOf(player.id, care.id);
        if (patient && this.barn.deathAt(patient) <= this.now() + VIGIL_MS)
          throw new GameError('Feed ' + care.name + ' in the Barn first. He needs to eat before the medicine.', 422);
        this.accounts.requireFunds(player, care.price, 'the medicine');
        mining.guideCare = { id: care.id, startedAt: this.now() };
        this.accounts.change(draft, -care.price, 'barn-heal', 'Bug Center: guide medicine', { save: false, notify: false });
        this.store.commitPlayerDrafts([draft]);
        this.accounts.publish(player, draft.txns.at(-1));
      }
    } else if (body.action === 'home') {
      if (care.stage !== 'vigil' || care.remainingMs > 0) throw new GameError('Stay a little longer. The nurse is still watching.', 409);
      delete mining.guideCare;
      this.store.commitPlayerDrafts([draft]);
    } else throw new GameError('Choose a care option.');
    return { care: this.guideCare(player), bankroll: player.bankroll };
  }
  /** Living hatched Barn bug the player can bring into the tunnels as a guide (v64). */
  guideBug(playerId) {
    if (!this.barn || this.doc.active[playerId]?.solo) return null;
    try {
      // Prefer the partner's view (hatches eggs, applies style). Fall back to the raw pen if view throws on a corrupt row.
      let pen = null, style = null;
      try {
        const v = this.barn.petView(playerId); // the partner alone: view() also sweeps fights and prices every open bout
        pen = v?.pen || null;
        style = pen?.style || null;
      } catch {
        const raw = this.barn.doc?.pens?.[playerId];
        if (raw?.stage === 'creature') pen = { stage: 'creature', species: raw.species, name: raw.name, speciesName: raw.species };
      }
      if (!pen || pen.stage !== 'creature') return null;
      if (pen.fainted) return { fainted: true, name: pen.name, species: pen.species }; // v75: it stays home until the Bug Center heals it
      // Held after a steal (this shift, or leftover from a quit): still in the barn, just not a guide.
      if (pen.heesheeHeld || this.barn.isHeesheeHeld?.(pen) || this.barn.heesheeHoldOf?.(playerId)) {
        return { held: true, name: pen.name, species: pen.species, speciesName: pen.speciesName || pen.species, style };
      }
      // the Bug Gym: a tired guide walks slower; a juiced one balks and may go into a roid rage on a knocked-out wild bug
      const g = pen.gym, gym = g && (g.mineSpeed < 1 || g.balk > 0 || g.rage > 0) ? { mineSpeed: g.mineSpeed, balk: g.balk, rage: g.rage, roid: g.roid, energy: g.energy } : null;
      const hp = Number.isFinite(pen.hp) ? { health: pen.health, hp: pen.hp, maxHp: pen.maxHp } : {}; // what the HUD's heal button shows
      const mood = this.barn.shaftStory?.(playerId)?.mood;
      return { id: pen.id, species: pen.species, name: pen.name, speciesName: pen.speciesName || pen.species, style,
        ...(mood === 'warm' || (mood === 'cold' && pen.remembersShaft) ? { shaftMood: mood } : {}),
        ...(pen.remembersShaft ? { remembersShaft: true } : {}), ...(pen.lifetimePartner ? { lifetimePartner: true } : {}),
        ...(gym ? { gym } : {}), ...hp };
    } catch { return null; }
  }
  /** The partner (the guide) is knocked out right now: at clock-in or since. It helps with nothing until it is healed. */
  guideDown(playerId) {
    const pen = this.barn?.doc?.pens?.[playerId];
    return !this.doc.active[playerId]?.solo && !!(pen?.stage === 'creature' && pen.faintedAt);
  }
  /** The mech part the shift came down with, while the bug wearing it is still standing. */
  livePart(s, playerId) { return s?.part && !this.guideDown(playerId) ? s.part : null; }
  shakenUntil(playerId) { return (this.doc.shaken?.[playerId] || 0) > this.now(); }
  livingGuide(playerId, guide = this.guideBug(playerId)) {
    return !!(guide && !guide.fainted && !guide.held);
  }
  /** A hatched, standing partner that would actually walk the tunnels (not held, not fainted). */
  bringingLivingGuide(playerId) { return this.livingGuide(playerId); }
  /**
   * Stamp that the miner saw or heard the Heeshee on this shift. Only `force` (the client
   * reporting that it came within sight or hearing) stamps it: time passing after the spawn
   * delay is not an encounter, so a miner who wanders a Heeshee shift without ever seeing or
   * hearing it is not treated as bailing. Once stamped, later polls keep `heesheeHadBug` fresh.
   */
  noteHeesheeAppearance(cur, playerId, { force = false } = {}) {
    if (!cur?.heeshee || cur.settlement) return cur;
    if (!force && !cur.heesheeSeen) return cur;
    const had = cur.heesheeHadBug || this.livingGuide(playerId);
    if (cur.heesheeSeen && !!cur.heesheeHadBug === !!had) return cur;
    const next = { ...cur, heesheeSeen: true, heesheeSeenAt: cur.heesheeSeenAt || this.now(), ...(had ? { heesheeHadBug: true } : {}) };
    this.commit(playerId, next);
    return next;
  }
  seeHeeshee(player, shiftId) {
    const cur = this.current(player, shiftId);
    if (cur.settlement) throw new GameError('That shift has already ended.', 409);
    if (!cur.heeshee) throw new GameError('There is no Heeshee Mazode on this shift.', 409);
    const next = this.noteHeesheeAppearance(cur, player.id, { force: true });
    return this.publicShift(next, true, player.id, this.guideBug(player.id));
  }
  /** Clocked out empty after seeing or hearing the Heeshee, before a steal or timeout. */
  shouldTypingTest(cur, receipt) {
    if (!receipt.manualQuit || receipt.ms >= MAX_SHIFT_MS) return false;
    if (!this.foreman?.scoldTyping || !cur?.heeshee || cur.heesheeStolen || cur.heesheeFreed || cur.hp === 0) return false; // a blackout is not bailing
    if (receipt.result || receipt.heeshee) return false;
    // The shift ended on the bug, not the miner: it drank the purple acid (sick, or fused into the pick), he collected it
    // at the lift, or a fossil came up. None of that is bailing on the Heeshee, whoever pressed the button.
    if (receipt.sick || receipt.taken || receipt.chimera || receipt.fossilLost || receipt.result?.fossil || receipt.reason === 'fossil') return false;
    // Only a client-reported sighting or hearing counts; the clock alone never does.
    return !!(cur.heesheeSeen && cur.heesheeHadBug);
  }

  /**
   * The Heeshee grabbed the guide. The barn row is never deleted: a hold is stamped so a quit or disconnect
   * cannot hand the bug back free. Finding acid on this same shift (or a later completed acid shift) releases
   * it and the Foreman brings it back. Or chase it down, hit it and answer its three riddles (server/mazodeChase.js). Idempotent.
   */
  /** Active Shaft 7 shift inside Moria (verified via pvp.inMoria when wired in app.js). */
  requireInMoria(player, shift = null) {
    const cur = shift || this.doc.active[player.id];
    if (!cur || cur.settlement || String(cur.shaft || '7') !== '7') {
      throw new GameError('The great hall of Moria is only reached from Shaft 7.', 409);
    }
    if (typeof this.inMoria === 'function' && !this.inMoria(player.id, cur.id)) {
      throw new GameError('Step through the Doors of Durin first.', 409);
    }
    return cur;
  }
  /** When the server tracks checked miner positions (app.js), pickups require standing near the spot. */
  requireNearSpot(player, shift, spot, label) {
    if (typeof this.pose !== 'function' || !spot) return;
    const here = this.pose(player.id, shift.id);
    if (!here || Math.hypot(here.x - spot.x, here.y - spot.y) > POOL_REACH_TILES) {
      throw new GameError(`Walk up to the ${label} first.`, 409);
    }
  }
  /**
   * The Chamber of Mazarbul: the goblins dragged the bug you brought down the well. The partner is archived in the
   * barn (barn.takeByGoblins) and this shift remembers it, so it stays gone after waking up and after a reload.
   * Touches no bucket, pay or balance. Idempotent: a second call changes nothing.
   */
  moriaBugTaken(player, shiftId) {
    const cur = this.current(player, shiftId);
    if (cur.settlement) throw new GameError('That shift has already ended.', 409);
    if (String(cur.shaft || '7') !== '7') throw new GameError('There is no Chamber of Mazarbul down here.', 409);
    if (cur.moriaBugTaken) return { ...this.publicShift(cur, true, player.id, this.guideBug(player.id)), moriaBug: { taken: true, name: cur.moriaBugTaken.name } };
    this.requireInMoria(player, cur);
    const guide = this.guideBug(player.id);
    if (!guide || guide.fainted || guide.held || cur.heesheeStolen || cur.solo) return { ...this.publicShift(cur, true, player.id, guide), moriaBug: { taken: false } };
    const rec = this.barn?.takeByGoblins?.(player.id, { shiftId: cur.id, at: this.now() });
    if (!rec) return { ...this.publicShift(cur, true, player.id, guide), moriaBug: { taken: false } };
    const next = { ...cur, moriaBugTaken: { name: rec.pen.name || 'Your bug', id: idOf(rec.pen), at: rec.takenByGoblinsAt } };
    this.commit(player.id, next);
    return { ...this.publicShift(next, true, player.id, this.guideBug(player.id)), moriaBug: { taken: true, name: next.moriaBugTaken.name } };
  }
  /** Deep Moria: the player reached their lost bug in the great vaulted hall. Stamps moriaHallFoundAt on the barn's
   *  goblin-taken record so the hidden Mythril Coat in the hall corner can be claimed. Idempotent, touches no money. */
  moriaBugFound(player) {
    this.requireInMoria(player);
    const barn = this.barn;
    const list = barn?.doc?.goblinTaken?.[player.id] || [];
    if (!list.length && barn) {
      // No lost bug down there (never taken, or already rescued on an earlier visit): reaching the hall's bug spot
      // still counts as "found", so the Mythril Coat in the corner can be picked up. Players who reached their lost
      // bug and then escaped with it keep the old rule (their stamped record left with them).
      if (!barn.doc.moriaHallFoundNoBug?.[player.id]) {
        barn.commitDoc({ moriaHallFoundNoBug: { ...(barn.doc.moriaHallFoundNoBug || {}), [player.id]: this.now() } });
      }
      return this.moriaMythrilState(player);
    }
    if (list.length && !list[list.length - 1].moriaHallFoundAt) {
      const next = list.map((rec, i) => (i === list.length - 1 ? { ...rec, moriaHallFoundAt: this.now() } : rec));
      barn.commitDoc({ goblinTaken: { ...(barn.doc.goblinTaken || {}), [player.id]: next } });
    }
    return this.moriaMythrilState(player);
  }
  moriaMythrilState(player) {
    const claimed = !!this.shop?.doc?.inv?.[player.id]?.own?.['gear-mythril'];
    const list = this.barn?.doc?.goblinTaken?.[player.id] || [];
    const found = list.some((rec) => rec?.moriaHallFoundAt) || (list.length === 0 && !!this.barn?.doc?.moriaHallFoundNoBug?.[player.id]);
    return { claimed, found, eligible: !claimed && found };
  }
  /**
   * Claim the Mythril Coat hidden in the corner of the great vaulted hall of Moria. Only once the player has found
   * their lost bug in the hall (and it is still down there, i.e. before they escaped across the bridge with it).
   * Granted once: a second claim returns alreadyClaimed and changes nothing. Touches no money.
   */
  moriaMythrilClaim(player) {
    const shop = this.shop;
    if (!shop) throw new GameError('The tack room is closed.', 503);
    const state = this.moriaMythrilState(player);
    if (state.claimed) return { ...state, granted: false, alreadyClaimed: true, item: { id: 'gear-mythril', name: 'Mythril Coat' } };
    const list = this.barn?.doc?.goblinTaken?.[player.id] || [];
    if (!state.found) throw new GameError(list.length ? 'Find your lost bug in the great hall first.' : 'The Mythril Coat is only found in the great hall of Moria.', 409);
    this.requireInMoria(player);
    const res = shop.grantWheelItem(player.id, 'gear-mythril');
    const own = shop.doc.inv[player.id]?.own || {};
    return { ...this.moriaMythrilState(player), granted: !!res.granted, alreadyClaimed: !res.granted, item: { id: 'gear-mythril', name: 'Mythril Coat' }, gear: { own: own['gear-mythril'] || 0 } };
  }
  /** Lembas bread (deep Moria, north-east corner of the great hall): once per player, ever. Kept in the barn doc
   *  (`lembasEaten[playerId]`) so it survives reloads, leaving Moria, rescues and bug trades. */
  moriaLembasState(player) {
    const barn = this.barn;
    const eaten = barn?.doc?.lembasEaten?.[player.id] || null;
    const list = barn?.doc?.goblinTaken?.[player.id] || [];
    const lost = list.length > 0;
    const partner = barn?.doc?.pens?.[player.id] || null;
    const target = lost ? list[list.length - 1]?.pen : partner && partner.stage === 'creature' ? partner : null;
    const level = target ? levelFor(target.xp || 0, target.cap) : null;
    return {
      used: !!eaten,
      eatenAt: eaten?.at || null,
      bug: target ? { id: idOf(target), name: givenName(target.species, target.name), level, lost } : null,
      eligible: !eaten && !!target && level < LEMBAS_LEVEL,
    };
  }
  /**
   * Eat the Lembas bread hidden in the north-east corner of the great vaulted hall: the bug you are down there with
   * (your goblin-taken lost bug while it is still in the hall, otherwise your partner) jumps straight to level 10, with
   * exactly the XP level 10 starts at. Once per player. Not consumed when there is no bug, or when the bug is already
   * level 10 or higher. Touches no money.
   */
  moriaLembasEat(player) {
    const barn = this.barn;
    if (!barn) throw new GameError('The barn is closed.', 503);
    const state = this.moriaLembasState(player);
    if (state.used) return { ...state, eaten: false, reason: 'used', message: 'You already ate the Lembas bread. One piece per miner.' };
    const list = barn.doc.goblinTaken?.[player.id] || [];
    const lost = list.length > 0;
    let pen = null;
    if (lost) pen = list[list.length - 1]?.pen || null;
    else {
      const partner = barn.doc.pens[player.id];
      if (partner && partner.stage === 'creature') { barn.refresh(player.id); pen = barn.doc.pens[player.id]; if (pen?.stage !== 'creature') pen = null; }
    }
    if (!pen) {
      return { ...this.moriaLembasState(player), eaten: false, reason: 'no-bug', message: 'Lembas bread is for bugs. Bring one down and it will keep.' };
    }
    const levelBefore = levelFor(pen.xp || 0, pen.cap);
    const name = givenName(pen.species, pen.name);
    if (levelBefore >= LEMBAS_LEVEL) {
      return { ...this.moriaLembasState(player), eaten: false, reason: 'already-strong', message: name + ' is already level ' + levelBefore + '. The Lembas bread keeps for a bug that needs it.' };
    }
    this.requireInMoria(player);
    const next = { ...structuredClone(pen), xp: Math.max(Number(pen.xp) || 0, xpFor(LEMBAS_LEVEL)) };
    const changes = {};
    if (lost) {
      const recs = list.map((rec, i) => (i === list.length - 1 ? { ...rec, pen: next } : rec));
      changes.goblinTaken = { ...(barn.doc.goblinTaken || {}), [player.id]: recs };
    } else {
      Object.assign(changes, barn.slot(player.id, next));
    }
    changes.lembasEaten = { ...(barn.doc.lembasEaten || {}), [player.id]: { at: this.now(), bugId: idOf(next), levelBefore } };
    barn.commitDoc(changes);
    const levelAfter = levelFor(next.xp, next.cap);
    return {
      ...this.moriaLembasState(player),
      eaten: true,
      reason: null,
      bug: { id: idOf(next), name, level: levelAfter, lost },
      levelBefore,
      levelAfter,
      xp: next.xp,
      message: name + ' ate the Lembas bread and grew to level ' + levelAfter + '!',
    };
  }
  /** The player's most recently goblin-taken bug, so the deep Moria hall can render their actual lost bug. */
  moriaLostBug(player) {
    return { bug: this.barn?.latestGoblinTaken?.(player.id) || null };
  }
  /**
   * Escaped across the Bridge of Khazad-dûm with the lost bug: restores it from goblinTaken back into the barn
   * (partner slot if free, otherwise bench), preserving every field. Idempotent and touches no money.
   */
  moriaBugRescued(player, shiftId, { bugId = null } = {}) {
    let cur = null;
    if (shiftId) {
      cur = this.current(player, shiftId);
      if (cur.settlement) throw new GameError('That shift has already ended.', 409);
      if (String(cur.shaft || '7') !== '7') throw new GameError('There is no Bridge of Khazad-dûm down here.', 409);
    }
    if (this.barn?.goblinTakenOf?.(player.id)?.length) {
      cur = this.requireInMoria(player, cur);
    }
    const res = this.barn?.rescueFromGoblins?.(player.id, { bugId, at: this.now() }) || null;
    if (!res) {
      const baseView = cur ? this.publicShift(cur, true, player.id, this.guideBug(player.id)) : {};
      return { ...baseView, rescued: false, bug: null };
    }
    const summary = {
      id: idOf(res.pen),
      name: res.pen.name || null,
      species: res.pen.species,
      style: res.pen.style || null,
      level: res.pen.level || 1,
    };
    let next = cur;
    if (cur) {
      next = { ...cur };
      delete next.moriaBugTaken;
      next.moriaBugRescued = { id: summary.id, name: summary.name || 'Your bug', at: res.rescuedAt, where: res.where };
      this.commit(player.id, next);
    }
    const baseView = next ? this.publicShift(next, true, player.id, this.guideBug(player.id)) : {};
    return { ...baseView, rescued: true, where: res.where, bug: summary };
  }
  stealBug(player, shiftId) {
    const cur = this.current(player, shiftId);
    if (cur.settlement) throw new GameError('That shift has already ended.', 409);
    if (!cur.heeshee) throw new GameError('There is no Heeshee Mazode on this shift.', 409);
    const guide = this.guideBug(player.id);
    if (!guide || guide.fainted || (guide.held && !cur.heesheeStolen)) throw new GameError('You have no bug for it to take.', 409);
    if (cur.heesheeStolen) {
      try { this.barn?.holdHeeshee?.(player.id, { shiftId: cur.id, at: cur.heesheeStolenAt || this.now() }); } catch { /* hold is best-effort */ }
      return this.publicShift(this.chase?.current(player.id, cur.id) || cur, true, player.id, this.guideBug(player.id) || guide);
    }
    // Won back off it already (server/mazodeChase.js): it is sulking somewhere and does not come back this shift.
    if (cur.heesheeFreed) throw new GameError('It already gave your bug back. It is sulking somewhere.', 409);
    const next = { ...cur, heesheeStolen: true, heesheeStolenAt: this.now() };
    const chase = this.chase?.begin(player.id, cur); if (chase) next.chase = chase; // it bolts, and you can go after it
    this.commit(player.id, next);
    try { this.barn?.holdHeeshee?.(player.id, { shiftId: cur.id, at: next.heesheeStolenAt }); } catch { /* the shift flag is enough until migrate */ }
    this.markHeesheeLoss(player.id, next.heesheeStolenAt);
    return this.publicShift(next, true, player.id, this.guideBug(player.id) || { ...guide, held: true });
  }
  /**
   * Any recall (BUG / V / COME HERE / an order) while the guide is stolen or held. The guide path is
   * client-side, but the server refuses the order so a patched client cannot officially call it back.
   */
  orderBug(player, shiftId, request = {}) {
    this.requireVersion(request);
    const cur = this.doc.active?.[player.id];
    const stolenHere = !!(cur && cur.id === shiftId && cur.heesheeStolen);
    const held = !!this.barn?.heesheeHoldOf?.(player.id);
    if (stolenHere || held) throw new GameError(HEESHEE_GONE, 409);
    return { ok: true, order: request.order || null };
  }
  /** Read-only: live mid-shift steals that would have been restored for free under the old quit path. */
  auditHeesheeSteals() {
    const ids = Object.entries(this.doc.active || {}).filter(([, s]) => s?.heesheeStolen && !s.settlement).map(([id]) => id);
    const held = this.barn?.doc?.pens
      ? Object.values(this.barn.doc.pens).flatMap((row) => {
          const pens = row && typeof row === 'object' && !row.stage ? Object.values(row) : [row];
          return pens.filter((p) => p && (p.heesheeHeld || p.heesheeHeldAt));
        }).length
      : 0;
    return { activeStolen: ids.length, ids, barnHeld: held };
  }
  /** Stamp a barn hold on any in-progress steal so a restart plus quit cannot restore the bug free. */
  migrateHeesheeSteals() {
    const audit = this.auditHeesheeSteals();
    let stamped = 0;
    for (const playerId of audit.ids) {
      const shift = this.doc.active[playerId];
      if (this.barn?.heesheeHoldOf?.(playerId)) continue;
      try {
        if (this.barn?.holdHeeshee?.(playerId, { shiftId: shift.id, at: shift.heesheeStolenAt || this.now() })) stamped++;
      } catch { /* leave the shift flag; settle still knows */ }
    }
    return { ...audit, stamped };
  }
  eggAvailable(s, playerId) { return !!(s?.egg && !s.eggTaken && this.barn && !this.barn.has(playerId)); }

  publicShift(s, resumed, playerId, guide = null) {
    const taken = !!(s.heesheeStolen || guide?.held);
    const down = !!guide?.fainted || (s.rulesVersion === 2 && !!playerId && this.guideDown(playerId)); // knocked out at clock-in, or since
    const bug = s.solo || down || taken ? null : (guide ? { ...guide, ...(this.shakenUntil(playerId) ? { shaken: true } : {}) } : guide);
    const trip = bug && bug.id === s.guideId && this.nextGuideTrip(playerId, s);
    if (trip && s.guideLook?.id === bug.id) bug.style = structuredClone(s.guideLook.style);
    if (s.shaft === '7' && bug?.lifetimePartner && bug.id === s.guideId && this.lifetimeGuide(playerId, s)) {
      // Each visitor gets its own roll. Reconnecting cannot reroll either.
      const guards = kind => daySeed(`guard:${s.id}:${bug.id}:${kind}`) % 5 === 0;
      bug.guards = { heeshee: guards('heeshee'), tamperer: guards('tamperer') };
    }
    const part = this.livePart(s, playerId);
    const drillAuto = playerId && this.autoDrills?.get(playerId)?.shiftId === s.id ? { poolId: this.autoDrills.get(playerId).poolId } : null;

    const wilds = this.wildsFor(s, playerId);
    const egg = this.eggAvailable(s, playerId);
    return { shiftId: s.id, seed: s.seed, ...(s.day ? { day: s.day } : {}), startedAt: s.startedAt, minMs: 0, cells: s.cells || 7, ...(s.tier ? { tier: s.tier } : {}), ...(trainingTripOf(s) ? { training: s.training, trainingOf: TRAINING_TRIPS } : {}), resumed, serverNow: this.now(), scare: s.scare || s.scareAt ? { afterMs: SCARE_AFTER_MS } : null, ...(s.faun ? { faun: true } : {}), ...(s.heeshee ? { heeshee: true } : {}), ...(s.tamperer ? { tamperer: { who: s.tamperer.who, afterTiles: s.tamperer.afterTiles, ...(s.tamperer.at ? { tampered: true } : {}) } } : {}), ...(taken ? { bugStolen: { name: guide?.name || 'Your bug', line: HEESHEE_GONE } } : {}), ...(s.horror ? { horror: { lightsOutMs: s.horror.lightsOutMs } } : {}), ...(egg ? { egg: true } : {}), ...(s.fossil ? { fossil: { kind: s.fossil.kind, x: s.fossil.x, y: s.fossil.y, ox: s.fossil.ox, oy: s.fossil.oy, carried: !!s.fossil.carried } } : {}), ...(s.purplePool ? { purplePool: s.purplePool, ...(this.barn?.due?.(playerId, 0) ? { purpleCalls: true } : {}) } : {}), ...(s.purple ? { purple: { afterMs: s.purple.afterMs } } : {}), wilds, ...(wilds.length ? { wild: wilds[0] } : {}), ...(s.chase && this.chase ? { mazode: this.chase.view({ ...s, chase: this.chase.advance(playerId, s.chase) }, playerId, { route: true }) } : {}), ...(bug ? { bug } : {}), ...(down ? { bugFainted: { name: guide?.name || this.barn?.doc?.pens?.[playerId]?.name || 'Your bug' } } : {}),
      ...(trip ? { guideTripNumber: trip.trips } : {}),
      ...(this.bunkmanji ? { bunkmanji: this.bunkmanji.view(playerId) } : {}),
      ...(s.rulesVersion === 2 ? { rulesVersion: 2, capacity: cap(s) / 1000, extractionRate: rate(s), shaft: s.shaft || '7', lamp: !!s.lamp, ...(s.chimera ? { chimera: s.chimera } : {}), ...(part ? { part } : {}), ...(drillAuto ? { drillAuto } : {}), ...(s.plunged ? { plunged: s.plunged } : {}), ...(s.caught ? { caught: s.caught } : {}), ...(s.velvetFound ? { velvetFound: s.velvetFound } : {}), ...(s.hp != null ? { hp: s.hp, hurtBy: s.hurtBy } : {}),
        ...(part === 'lamp' && s.pools[s.index].quantity === null ? { peek: acidFillAmount(cap(s), s.pools[s.index].roll, cap(s) - s.collected) / 1000 } : {}), ...(s.spill ? { spill: { poolId: s.spill.poolId, lost: s.spill.lost / 1000 } } : {}), collected: s.collected / 1000, rich: s.collected > 0 ? Math.round(100 * worthOf(s) / s.collected) / 100 : 1, currentPoolId: s.pools[s.index].id, readyAt: s.startedAt,
        pools: s.pools.map(({ id, x, y, quantity, remaining, rich }) => ({ id, x, y, quantity: quantity === null ? null : quantity / 1000, remaining: remaining === null ? null : remaining / 1000, ...(quantity !== null && rich > 1000 ? { rich: rich / 1000 } : {}) })), ...this.wormFields(s),
        ...(this.npcs ? { npcs: this.npcs.view(s, playerId), smokes: this.npcs.smokes(playerId) } : {}) } : {}) }; // the old-timers (server/npcMiners.js)
  }

  target(s, poolId) {
    const i = s.pools.findIndex((p) => p.id === poolId);
    if (i < 0 || i > s.index) throw new GameError('Follow the current pool. This one is not ready to mine.', 409);
    return i;
  }
  advance(s) {
    if (s.pools[s.index].remaining === 0 && s.index < s.pools.length - 1) {
      s.index++;
    }
  }

  /** When the server tracks checked miner positions (app.js), pool actions require standing near the pool. */
  requireNearPool(player, shift, pool) {
    if (typeof this.pose !== 'function') return;
    const here = this.pose(player.id, shift.id);
    if (!here || Math.hypot(here.x - pool.x, here.y - pool.y) > POOL_REACH_TILES) {
      throw new GameError('Walk up to the acid pool first.', 409);
    }
  }

  /** Resolve a v2 deposit once; legacy probes retain their response shape with acid always available. */
  probe(player, shiftId, request = {}) {
    const completed = this.completed(player, shiftId, request); if (completed) return completed;
    const cur = this.current(player, shiftId);
    if (cur.rulesVersion === 2) {
      this.requireVersion(request);
      if (spent(cur, this.now())) return this.settle(player, cur);
      const i = this.target(cur, request.poolId);
      if (i < cur.index || cur.pools[i].quantity !== null) return this.publicShift(cur, true, player.id);
      this.requireNearPool(player, cur, cur.pools[i]);
      const next = structuredClone(cur), pool = next.pools[i];
      const part = this.livePart(next, player.id); // a fainted guide holds nothing up and plunges nothing
      if (pool.cave) hurt(next, HARM.cave, 'cave'); // the roof lands on the miner too, with or without anything in the bucket
      if (pool.cave && next.collected > 0 && part === 'hoist') next.caught = pool.id; // the roof comes down and the bug holds the bucket out of it
      else if (pool.cave && next.collected > 0) { // the roof comes down as you arrive; the fill roll is then clamped to what's left
        const lost = Math.floor(next.collected * CAVE_IN_SPILL);
        next.worth = worthOf(next) * (next.collected - lost) / next.collected; next.collected -= lost; next.spill = { poolId: pool.id, lost };
      }
      // Acid fill is a share of this shift's bucket, not the old time-based sizes or shaft scale.
      pool.quantity = pool.remaining = acidFillAmount(cap(next), pool.roll, cap(next) - next.collected);
      // The plunger, once a shift: a pool that rolled nearly dry gives half a bucket (or whatever room is left).
      if (part === 'plunger' && !next.plunged && acidFillAmount(cap(next), pool.roll) < cap(next) * PLUNGER.under) {
        const more = Math.min(cap(next) * PLUNGER.gives, cap(next) - next.collected);
        if (more > pool.quantity) { pool.quantity = pool.remaining = more; next.plunged = pool.id; }
      }
      if (!next.velvetFound && !next.training && this.shop?.grantItem && rng(daySeed(`velvet:${next.id}:${pool.id}`))() < (VELVET_FIND_RATE[next.shaft || '7'] ?? 0.02)) {
        if (this.shop.grantItem(player.id, 'jar-velvet', 1) > 0) next.velvetFound = pool.id;
      }
      let ambushBug = null;
      if (pool.cave && next.hp > 0 && this.barn?.bugs?.(player.id)?.some((p) => p.stage === 'creature' && !p.faintedAt) && rng(daySeed(`poolcave:${next.id}:${pool.id}`))() < 0.25) {
        const tier = Math.min(5, (next.tier || 1) + depthOf(next.shaft || '7') + 1);
        const r = rng(daySeed(`poolcavebug:${next.id}:${pool.id}`)), pick = (n) => Math.floor(r() * n);
        const odds = wildOdds(tier), open = [1, 2, 3].filter((x) => odds[x] > 0 && ROSTER.some((b) => rarityOf(b.id) === x && b.id !== STEEZE_ID && b.id !== TURKEY_LOUSE_ID && !isValleySpecies(b.id) && !isWheelExclusive(b.id)));
        let roll = r() * open.reduce((s, x) => s + odds[x], 0);
        const rarity = open.find((x) => (roll -= odds[x]) < 0) ?? open[0];
        const poolSp = ROSTER.filter((b) => rarityOf(b.id) === rarity && b.id !== STEEZE_ID && b.id !== TURKEY_LOUSE_ID && !isValleySpecies(b.id) && !isWheelExclusive(b.id));
        const sp = poolSp[pick(poolSp.length)].id;
        const refLevel = this.barn?.mineLevel?.(player.id) ?? null;
        const baseLvl = wildLevel(Math.max(1, tier - 1), pick);
        const level = refLevel != null ? (wildLevelFor({ id: `ambush:${next.id}:${pool.id}`, species: sp, refLevel }) ?? baseLvl) : baseLvl;
        ambushBug = { id: `ambush:${next.id}:${pool.id}`, x: pool.x, y: pool.y, species: sp, level, ...(pick(32) === 0 ? { shiny: true } : {}), ambush: true, sprung: true, done: false };
        next.caveAmbushes = [...(next.caveAmbushes || []), ambushBug];
      }
      this.advance(next); this.commit(player.id, next);
      if (next.hp === 0) return this.settle(player, next);
      // the shift is already saved, so a barn hiccup costs the bug 2 XP, not the miner a pool
      if (pool.quantity > 0) try { this.barn?.foundAcid?.(player.id); } catch { /* XP only */ }
      return { ...this.publicShift(next, true, player.id), ...(ambushBug ? { ambushBug } : {}) };
    }
    return { flowing: true, seeping: false };
  }

  extract(player, shiftId, request = {}) {
    this.requireVersion(request);
    if (!['start', 'continue', 'stop'].includes(request.action)) throw new GameError('Choose a valid mining action.', 400);
    const completed = this.completed(player, shiftId, request); if (completed) return completed;
    this.tickWorms(player, { hold: true }); // already-latched worms keep drinking while you mine; new ones still wait
    // Drill Arm: whatever the bug drilled alone since the last beat is in the bucket before this pulse is judged.
    const drilled = this.advanceAutoDrill(player);
    if (drilled && (drilled.result || Object.hasOwn(drilled, 'pending'))) return drilled;
    const cur = this.current(player, shiftId);
    if (cur.rulesVersion !== 2) throw reloadRequired();
    const now = this.now();
    if (spent(cur, now)) return this.settle(player, cur);
    const i = this.target(cur, request.poolId);
    if (i < cur.index) return this.publicShift(cur, true, player.id);
    if (cur.pools[i].remaining === null) throw new GameError('Inspect the pool before mining.', 425);
    if (request.action === 'start' || request.action === 'continue') {
      try { this.requireNearPool(player, cur, cur.pools[i]); }
      catch (e) {
        // Walked off while still holding: the Drill Arm bug stays and keeps drilling this pool.
        if (request.action === 'continue') this.beginAutoDrill(player, cur, request.poolId);
        throw e;
      }
    }
    if (this.busy(player.id)) { this.holds.delete(player.id); throw new GameError('Your bug is mid-battle. Mining can wait.', 409); }
    const hold = this.holds.get(player.id);
    const live = hold?.shiftId === shiftId && hold.poolId === request.poolId && now >= hold.at && now - hold.at <= PULSE_GAP_MS;
    if (request.action === 'start') {
      // Taking the pick back up: the bug hands the pool back to you (its work so far is already counted).
      this.autoDrills.delete(player.id);
      if (!live) this.holds.set(player.id, { shiftId, poolId: request.poolId, at: now });
      return this.publicShift(cur, true, player.id);
    }
    if (!live) {
      this.holds.delete(player.id);
      if (request.action === 'continue') throw new GameError('Mining stopped. Hold Mine again.', 409);
      return { ...this.publicShift(cur, true, player.id), ...this.autoDrillField(player.id) };
    }
    let next = cur;
    if (now > hold.at) {
      next = structuredClone(cur);
      const amount = Math.min((now - hold.at) * rate(next), next.pools[i].remaining, cap(next) - next.collected);
      next.worth = worthOf(next) + amount * (next.pools[i].rich || 1000) / 1000 * (this.livePart(next, player.id) === 'drill' ? 1 + DRILL : 1); next.collected += amount; next.pools[i].remaining -= amount;
      this.advance(next); this.commit(player.id, next);
    }
    if (request.action === 'stop' || next.index !== i || next.collected >= cap(next)) this.holds.delete(player.id);
    else this.holds.set(player.id, { shiftId, poolId: request.poolId, at: now });
    if (next.collected >= cap(next)) return this.settle(player, next, { wormsBilled: true });
    // Drill Arm: "It does not stop when you do." Letting go hands the pool to the bug.
    if (request.action === 'stop' && next.index === i) this.beginAutoDrill(player, next, request.poolId);
    return { ...this.publicShift(next, true, player.id), ...this.autoDrillField(player.id) };
  }

  /** Drill Arm on a standing guide that came down with the shift. */
  drillArmLive(s, playerId) { return this.livePart(s, playerId) === 'drill'; }

  beginAutoDrill(player, shift, poolId) {
    if (!shift || shift.rulesVersion !== 2 || !this.drillArmLive(shift, player.id)) return false;
    if (this.busy(player.id) || spent(shift, this.now())) return false;
    const i = shift.pools.findIndex((q) => q.id === poolId);
    if (i < 0 || i !== shift.index) return false;
    const pool = shift.pools[i];
    // Only a pool the miner has already opened and started on; the bug never opens a pool by itself.
    if (pool.remaining === null || !(pool.remaining > 0) || shift.collected >= cap(shift)) return false;
    if (!(pool.quantity > pool.remaining)) return false;
    this.holds.delete(player.id);
    const now = this.now();
    this.autoDrills.set(player.id, { shiftId: shift.id, poolId, at: now, startedAt: now });
    return true;
  }

  autoDrillField(playerId) {
    const a = this.autoDrills.get(playerId);
    return a ? { drillAuto: { poolId: a.poolId } } : {};
  }

  /**
   * Drill Arm, Shaft 7: while the miner is still in the shift (heartbeats arriving), the bug keeps drilling the pool
   * the miner started, at the shift's own rate, until that pool runs dry or the bucket is full. Each beat bills at most
   * AUTO_DRILL_MAX_GAP_MS, so time away from the game (tab hidden, offline) is never credited.
   */
  advanceAutoDrill(player) {
    const a = this.autoDrills.get(player.id);
    if (!a) return null;
    const cur = this.doc.active[player.id];
    const now = this.now();
    if (!cur || cur.id !== a.shiftId || cur.rulesVersion !== 2 || spent(cur, now) || !this.drillArmLive(cur, player.id) || this.busy(player.id)) {
      this.autoDrills.delete(player.id);
      if (cur && cur.id === a.shiftId) this.autoDrillEnded.add(player.id);
      return null;
    }
    const i = cur.pools.findIndex((q) => q.id === a.poolId);
    if (i < 0 || i !== cur.index || cur.pools[i].remaining === null || cur.pools[i].remaining <= 0) {
      this.autoDrills.delete(player.id);
      return null;
    }
    const gap = now - a.at;
    if (gap <= 0) return null;
    a.at = now;
    const ms = Math.min(gap, AUTO_DRILL_MAX_GAP_MS);
    const next = structuredClone(cur);
    const amount = Math.min(ms * rate(next), next.pools[i].remaining, cap(next) - next.collected);
    if (!(amount > 0)) return null;
    next.worth = worthOf(next) + amount * (next.pools[i].rich || 1000) / 1000 * (1 + DRILL);
    next.collected += amount;
    next.pools[i].remaining -= amount;
    this.advance(next);
    this.commit(player.id, next);
    if (next.index !== i || next.pools[i].remaining <= 0) { this.autoDrills.delete(player.id); this.autoDrillEnded.add(player.id); }
    if (next.collected >= cap(next)) { this.autoDrills.delete(player.id); return this.settle(player, next); }
    return null;
  }

  /** Called by the mine heartbeat (server/pvp.js): advance the bug's drilling and report the bucket. */
  autoDrillTick(player) {
    if (!this.autoDrills.has(player.id)) {
      // One last report after the bug stops on its own, so the bucket and the label catch up.
      if (this.autoDrillEnded?.delete(player.id)) {
        const cur = this.doc.active[player.id];
        if (!cur || cur.rulesVersion !== 2) return null;
        const view = this.publicShift(cur, true, player.id);
        return { collected: view.collected, rich: view.rich, pools: view.pools, currentPoolId: view.currentPoolId, ended: true };
      }
      return null;
    }
    const done = this.advanceAutoDrill(player);
    if (done) return { drillDone: done };
    const cur = this.doc.active[player.id];
    if (!cur || cur.rulesVersion !== 2) { this.autoDrills.delete(player.id); return null; }
    const view = this.publicShift(cur, true, player.id);
    return { collected: view.collected, rich: view.rich, pools: view.pools, currentPoolId: view.currentPoolId, ...this.autoDrillField(player.id) };
  }

  /** All shafts share the roster of the day's 6-hour window (WILD_WINDOW_HOURS). Catches retire a bug for everyone; other encounters end for this shift. */
  wildsFor(shift, playerId = null) {
    if (shift?.rulesVersion !== 2 || trainingTripOf(shift)) return []; // the training shaft has no wildlife
    if (shift.quiet) return []; // nor does a quiet shift
    const day = shift.day || mineDay(shift.startedAt), win = shift.wildWindow ?? wildWindow(shift.startedAt);
    const key = `${day}:${win}:${shift.seed}:${shift.cells}:${shift.tier || 0}:${shift.shaft || '7'}`;
    if (!this.wildRosters.has(key)) {
      this.wildRosters.set(key, dailyWilds(day, shift, this.barn?.strays?.() || [], (species) => !!this.barn?.holds?.(species), win));
      if (this.wildRosters.size > 8) this.wildRosters.delete(this.wildRosters.keys().next().value);
    }
    // Every one of the day's bugs is down here at once. A catch retires one for everyone; a fight that ends any other way ends it for this shift.
    let list = this.wildRosters.get(key).filter(({ id }) => !this.barn?.wildCaught?.(id) && !shift.wildsGone?.includes(id));
    if (playerId && this.stickForce.get(playerId) === true && !list.some((w) => w.species === STICK_ID)) {
      const forced = placeStick(shift, `legend:${STICK_ID}:force:${playerId}`);
      list = [...list, { ...forced, force: true }];
    }
    if (playerId && this.stickForce.get(playerId) === false) list = list.filter((w) => w.species !== STICK_ID);
    // STEEZE is not unique: each miner can catch their own. Hide him from a miner who already has one,
    // and give each viewer their own wild id so one catch does not retire him for everyone.
    if (playerId && this.barn?.ownerHolds?.(playerId, STEEZE_ID)) list = list.filter((w) => w.species !== STEEZE_ID);
    else if (playerId) list = list.map((w) => isSteeze(w.species) && !w.force ? { ...w, id: `${w.id}:${playerId}` } : w);
    if (playerId && this.steezeForce.get(playerId) === true && !this.barn?.ownerHolds?.(playerId, STEEZE_ID) && !list.some((w) => w.species === STEEZE_ID)) {
      list = [...list, placeSteeze(shift, `steeze:force:${playerId}`)];
    }
    if (playerId && this.steezeForce.get(playerId) === false) list = list.filter((w) => w.species !== STEEZE_ID);
    // Turkey Louse: Thanksgiving only (America/Phoenix). A shared instance is out near the lift; a catch is atomic
    // (wildCaught on that id) and does not retire the species. The next generation appears at once for every miner,
    // including the catcher, unlimited today. After the day it leaves, even mid-shift.
    list = list.filter((w) => !isTurkeyLouse(w.species));
    if (turkeyLouseOnDay(day) && turkeyLouseLive(this.now())) {
      const gen = turkeyLouseGeneration(this.barn?.doc?.wildCatches, day);
      const id = louseWildId(day, gen);
      if (!this.barn?.wildCaught?.(id) && !shift.wildsGone?.includes(id) && !list.some((w) => w.id === id)) {
        list = [...list, placeTurkeyLouse({ ...shift, day }, id)];
      }
    }
    const refLevel = playerId ? (this.barn?.mineLevel?.(playerId) ?? null) : null;
    if (refLevel != null) {
      list = list.map((w) => (w.stray ? w : { ...w, level: wildLevelFor({ id: w.id, species: w.species, refLevel }) ?? w.level }));
    }
    return list;
  }
  /** Dev/admin screenshot hook: only this miner sees STEEZE. Unlike the stick, he can still be jarred. */
  forceSteeze(playerId, on) {
    if (on === true || on === false) this.steezeForce.set(playerId, on);
    else this.steezeForce.delete(playerId);
    return { force: this.steezeForce.has(playerId) ? this.steezeForce.get(playerId) : null };
  }
  /** Today's stick-insect roll: hard days only, 50%, its own seed. Does not look at a per-player force. */
  stickDayInfo(today = null) {
    const day = today || this.layout(this.now(), SHAFTS[0]);
    const t = tierInfo(day.tier), hard = isHardTier(day.tier), rolled = stickToday(day.day, day.tier);
    const held = !!this.barn?.holds?.(STICK_ID);
    return { hard, rolled, present: rolled && !held, held, stickName: 'Lord Howe Island Stick Insect',
      tierName: t?.name || null, tier: day.tier, day: day.day };
  }
  /** Dev/admin screenshot hook: only this miner sees the insect. It cannot be jarred, and it never writes the shared roster. */
  forceStick(playerId, on) {
    if (on === true || on === false) this.stickForce.set(playerId, on);
    else this.stickForce.delete(playerId);
    return { force: this.stickForce.has(playerId) ? this.stickForce.get(playerId) : null, ...this.stickDayInfo() };
  }
  /** Spring an un-triggered cave-in / alcove ambush when the miner steps within reach after elevator grace. */
  checkCaveAmbush(playerId, shiftId, x, y, now = this.now()) {
    const cur = this.doc.active[playerId];
    if (!cur || cur.id !== shiftId || cur.settlement || !cur.caveAmbushes?.length) return null;
    if (now - cur.startedAt < 15000) return null;
    const hit = cur.caveAmbushes.find((a) => !a.sprung && !a.done && !this.barn?.wildCaught?.(a.id) && Math.hypot(x - a.x, y - a.y) <= 1.75);
    if (!hit) return null;
    const next = { ...cur, caveAmbushes: cur.caveAmbushes.map((a) => (a.id === hit.id ? { ...a, sprung: true } : a)) };
    this.commit(playerId, next);
    const refLevel = this.barn?.mineLevel?.(playerId) ?? null;
    const level = refLevel != null ? (wildLevelFor({ id: hit.id, species: hit.species, refLevel }) ?? hit.level) : hit.level;
    return { id: hit.id, species: hit.species, level, ...(hit.shiny ? { shiny: true } : {}), x: hit.x, y: hit.y, ambush: true };
  }
  ambushWild(shift, wildId, playerId = null) {
    const found = (shift?.caveAmbushes || []).find((a) => a.id === wildId && !a.done && !this.barn?.wildCaught?.(a.id));
    if (!found) return null;
    const refLevel = playerId ? (this.barn?.mineLevel?.(playerId) ?? null) : null;
    const level = refLevel != null ? (wildLevelFor({ id: found.id, species: found.species, refLevel }) ?? found.level) : found.level;
    return { ...found, level, ambush: true };
  }
  /** Furious wild bug breaks out of a jar and nicks the miner's knuckles (never fatal so catches stay fair). */
  jarSmack(playerId, shiftId, wildName, escaped = false) {
    const cur = this.doc.active[playerId];
    let dmg = 0, hpAfter = null;
    if (cur && cur.id === shiftId && cur.rulesVersion === 2 && !cur.settlement) {
      const prev = cur.hp ?? MINER_HP;
      const nextHp = Math.max(5, prev - 5);
      dmg = prev - nextHp;
      hpAfter = nextHp;
      if (dmg > 0) this.commit(playerId, { ...cur, hp: nextHp, hurtBy: 'bug' });
    }
    return {
      dmg,
      ...(hpAfter != null ? { hpAfter } : {}),
      line: escaped
        ? `The lid rockets into the ceiling! Furious, ${wildName} cracks your knuckles and bolts into the dark!`
        : `The lid shoots into the ceiling! Furious, ${wildName} gets a free swing at you before slumping back dazed!`,
    };
  }
  wildGone(playerId, shiftId, wildId) {
    const cur = this.doc.active[playerId];
    if (!cur || cur.id !== shiftId) return;
    if (cur.caveAmbushes?.some((a) => a.id === wildId)) {
      this.commit(playerId, { ...cur, caveAmbushes: cur.caveAmbushes.map((a) => (a.id === wildId ? { ...a, done: true } : a)) });
      return;
    }
    if (this.wildsFor(cur).some(({ id }) => id === wildId)) {
      this.commit(playerId, { ...cur, wildsGone: [...(cur.wildsGone || []), wildId] });
    }
  }
  /** v30: pick up the egg lying in this shift's tunnels. Touches nothing about the shift itself (clock, vein, pay). */
  takeEgg(player, shiftId) {
    const cur = this.current(player, shiftId);
    if (cur.settlement) throw new GameError('That shift has already ended.', 409);
    if (!cur.egg || cur.eggTaken || !this.barn) throw new GameError('There is nothing here to pick up.', 409);
    if (this.now() - cur.startedAt > EGG_WINDOW_MS + 3000) throw new GameError('It rolled into a crack. Gone.', 409); // allow a little extra for the network
    this.requireNearSpot(player, cur, eggSpot(shiftMaze(cur), cur.seed), 'egg');
    const r = this.barn.layEgg(player.id);
    this.commit(player.id, { ...cur, eggTaken: true });
    return r;
  }
  /** Pry loose a Shaft 13 fossil or amber lump into your satchel. It reaches the Barn only if you reach the lift alive. */
  takeFossil(player, shiftId, request = {}) {
    const cur = this.current(player, shiftId);
    if (cur.rulesVersion === 2 && request?.rulesVersion !== undefined) this.requireVersion(request);
    if (cur.settlement) throw new GameError('That shift has already ended.', 409);
    if (!cur.fossil || cur.fossil.carried) throw new GameError('There is nothing here to pry loose.', 409);
    this.requireNearSpot(player, cur, cur.fossil, 'fossil');
    const next = { ...cur, fossil: { ...cur.fossil, carried: true, pickedAt: this.now() } };
    this.commit(player.id, next);
    return this.publicShift(next, true, player.id, this.guideBug(player.id));
  }

  /** Cash out confirmed v2 material; empty and legacy quits keep the Foreman's lecture. */
  quit(player, shiftId, request = {}) {
    const completed = this.completed(player, shiftId, request); if (completed) return completed;
    const cur = this.current(player, shiftId);
    if (cur.rulesVersion === 2) { this.requireVersion(request); return this.settle(player, cur, { manualQuit: true }); }
    this.commit(player.id, null);
    return this.foreman ? this.foreman.scold(player.id, 'quit') : { pending: null };
  }

  finish(player, shiftId, request = {}) {
    const completed = this.completed(player, shiftId, request); if (completed) return completed;
    const now = this.now();
    const cur = this.current(player, shiftId);
    if (cur.rulesVersion === 2) {
      this.requireVersion(request);
      if (spent(cur, now)) return this.settle(player, cur);
      throw new GameError('Fill the bucket or clock out with what you have.', 409);
    }
    const elapsed = now - cur.startedAt;
    if (elapsed > MAX_SHIFT_MS) { delete this.doc.active[player.id]; this.save(); throw new GameError('Your shift timed out. Start a new one.', 410); }
    // Close the shift on disk *before* paying, so a crash can never let the same shift pay twice.
    delete this.doc.active[player.id];
    this.save();
    const r = rollOutcome(this.randInt);
    this.accounts.recordShift(player, { ...r, at: now, ms: elapsed });
    const foreman = r.outcome === 'dud' && this.foreman ? this.foreman.scold(player.id, 'mud').pending : null; // v45: mud is not acid
    return { ...r, bankroll: player.bankroll, ...(foreman ? { foreman } : {}) };
  }

  settle(player, shift, { manualQuit = false, wormsBilled = false } = {}) {
    this.holds.delete(player.id);
    this.autoDrills.delete(player.id);
    // A full extraction already billed this pulse. A second bite while
    // saving that pulse could turn an automatic 100/100 into a partial.
    if (!wormsBilled) this.tickWorms(player, { hold: true });
    this.dropSwarm(player.id);
    let cur = this.doc.active[player.id] || shift;
    if (!cur.settlement) {
      const at = this.now();
      const r = cur.outcome, full = cap(cur);
      // A miner who blacked out (hp 0, see hurt) is paid nothing: the haul stayed down there.
      // Everything pays by the share of the bucket filled. (`per` only differs for a shift dug when buckets came in sizes.)
      const per = r.amount >= 10000 ? full : CAPACITY;
      // v79: hazard pay on ordinary acid for a rough day (tier 2 up). Mud stays pity money; the rare finds are fixed.
      const hazard = r.outcome === 'normal' && cur.hazard > 1 ? cur.hazard : 1;
      // Better acid (a deeper shaft, a pool far from the lift) counts for more, on ordinary acid only: the same rule as hazard pay.
      // Mud is pity money and a rare find is one find, wherever they turn up.
      const rich = r.outcome === 'normal' && cur.collected > 0 ? worthOf(cur) / cur.collected : 1;
      const paidAcid = cur.collected > 0 && cur.hp !== 0;
      let result = paidAcid ? { ...r, shiftId: cur.id, collected: cur.collected / 1000, capacity: full / 1000,
        amount: Math.round(r.amount * hazard * rich * 100 * cur.collected / per) / 100, ...(hazard > 1 ? { hazard } : {}), ...(rich > 1.004 ? { rich: Math.round(rich * 100) / 100 } : {}),
        ...(cur.sucked > 0 ? { sucked: cur.sucked / 1000 } : {}),
        ...(r.outcome === 'dud' && cur.collected < full ? { text: 'Mostly mud. The foreman pays for what you brought and questions your judgment.' } : {}) } : null;
      if (result && trainingTripOf(cur)) result.training = { trip: trainingTripOf(cur), of: TRAINING_TRIPS };
      // Check who returned before a lift event can take the guide away.
      const partner = result?.outcome === 'normal' && this.lifetimeGuide(player.id, cur);
      // Paid Shaft 13 vapors steep any fossils already warming in Barn stalls before depositing a newly carried find.
      let steeped = 0;
      if (String(cur.shaft) === '13' && paidAcid) {
        try { steeped = this.barn?.steepFossils?.(player.id) || 0; } catch { /* pay must not wait on the barn */ }
      }
      let fossilSaved = null, fossilLost = null;
      if (cur.fossil?.carried && cur.hp !== 0 && this.barn?.layFossil) {
        try {
          const landed = this.barn.layFossil(player.id, cur.fossil);
          fossilSaved = { kind: cur.fossil.kind, where: landed.where, id: landed.id };
        } catch { /* pay must not wait on the barn */ }
      } else if (cur.fossil?.carried && cur.hp === 0) {
        fossilLost = cur.fossil.kind;
      }
      if (!result && fossilSaved) {
        result = {
          outcome: 'fossil', shiftId: cur.id, collected: 0, capacity: full / 1000, amount: 0,
          title: fossilSaved.kind === 'amber' ? 'SOMETHING IN THE AMBER' : 'SOMETHING IN THE SHALE',
          text: fossilSaved.where === 'farm'
            ? 'No acid in the bucket, one heavy lump in your coat. Your Barn stalls were full, so GFR Farms put it on ice.'
            : 'No acid in the bucket, one heavy lump in your coat. Payroll pays nothing for rocks. It is under a heat lamp in the Barn.',
        };
      }
      if (result && fossilSaved) result.fossil = fossilSaved;
      if (result && steeped > 0) result.fossilsSteeped = steeped;
      // However a purple shift ends, the bug drank: it goes home sick. The acid already in the bucket is paid as usual.
      // A held bug was not in the tunnels to drink; skip sickness so the hold is not also a health penalty.
      // On a Heeshee Mazode shift, with the partner walking the tunnels, it does not come home sick: it grows into the pick
      // (the Chimera Pickaxe, server/engine/chimera.js) and never comes out. No Bug Center, no bill.
      let sick = null, chimera = null;
      if (cur.purple && !cur.heesheeStolen && !this.barn?.heesheeHoldOf?.(player.id)) {
        if (cur.heeshee && cur.heesheeHadBug && !cur.chimera && this.barn?.fuseChimera) try { chimera = this.barn.fuseChimera(player.id, { shiftId: cur.id, at }); } catch { /* the pay must not wait on the barn */ }
        if (chimera) this.markHeesheeLoss(player.id, at);
        if (!chimera) try { sick = this.barn?.fallSick?.(player.id) || null; } catch { /* the pay must not wait on the barn */ }
      }
      // A stage two bug that was due leaves with him at the lift, whatever the shift made. Not one the Heeshee has.
      let taken = null; if (cur.collect && !sick && !chimera && !cur.heesheeStolen && !this.barn?.heesheeHoldOf?.(player.id)) try { taken = this.barn?.collect?.(player.id) || null; } catch { /* the pay must not wait on the barn */ }
      // Freeze this decision in the settlement. A restart between saving it
      // and paying the miner must not re-check a newly selected partner.
      // A raid may top off the bucket, but it cannot substitute for digging.
      // Pool records persist across reconnects and count refills after spills.
      const trip = paidAcid && result.amount > 0 && cur.collected >= full && cur.guideHome != null &&
        cur.pools.reduce((sum, pool) => sum + (pool.quantity - pool.remaining), 0) >= CAPACITY &&
        this.nextGuideTrip(player.id, cur);
      if (trip) {
        // A separate vial at the ordinary $1 per unit, after bucket bonuses
        // and deductions. Its value goes on the same idempotent pay cheque.
        const gift = { acid: 5, amount: 5 };
        result.guideTrip = { ...trip, gift, ...(cur.twin ? { stoppedTwin: true } : {}) };
        result.amount = Math.round((result.amount + gift.amount) * 100) / 100;
      } else if (paidAcid && cur.twin) { // decided at clock-in, met only on the way out
        const took = Math.floor(result.amount * 100 * TWIN_CUT) / 100;
        result.amount = Math.round((result.amount - took) * 100) / 100; result.twin = { took };
      }
      // Apply to ordinary acid the miner brought home, after the twin's
      // cut. Gifts, pity mud and fixed rare prizes retain their face value.
      if (partner && !trip && result.amount > 0) {
        const total = Math.round(result.amount * lifetimeRate(partner) * 100) / 100;
        const amount = Math.round((total - result.amount) * 100) / 100;
        if (amount) result.partnerBonus = { id: idOf(partner), name: givenName(partner.species, partner.name), amount };
        result.amount = total;
      }
      // A shift started before portraits were saved may still have a guide ID.
      // Recover its look only from that same guide, never from a later receipt.
      const look = trip && (cur.guideLook || this.guideBug(player.id));
      // Return the bug only after a successful acid find (this steal shift, or a later one that still has a leftover
      // hold — including a stolen bug the player benched after picking a new partner). Quitting, disconnecting, or
      // settling empty must not hand it back free.
      const leftover = !!this.anyHeesheeHold(player.id);
      const shouldReturn = paidAcid && !!(cur.heesheeStolen || leftover);
      const reason = sick || taken || chimera || fossilSaved ? null : paidAcid ? (r.outcome === 'dud' ? 'mud' : null) : cur.hp === 0 ? 'blackout' : 'quit';
      cur = { ...cur, settlement: {
        shiftId: cur.id, result, reason, at, ms: at - cur.startedAt,
        ...(look && look.id === trip.id ? { guideLook: { id: look.id, species: look.species, style: structuredClone(look.style) } } : {}),
        ...(manualQuit ? { manualQuit: true } : {}),
        ...(sick ? { sick } : {}), ...(taken ? { taken } : {}), ...(chimera ? { chimera } : {}),
        ...(shouldReturn ? { heeshee: true } : {}), ...(fossilLost ? { fossilLost } : {}),
      } };
      this.commit(player.id, cur);
      if (shouldReturn) {
        try { this.barn?.releaseHeeshee?.(player.id); } catch { /* the receipt still returns it visually */ }
        const next = { ...this.doc, shaken: { ...this.doc.shaken, [player.id]: this.now() + HEESHEE_SHAKEN_MS } };
        this.store.saveDoc('mines', next); this.doc = next;
      } else if (cur.heesheeStolen) {
        try { this.barn?.holdHeeshee?.(player.id, { shiftId: cur.id, at: cur.heesheeStolenAt || this.now() }); } catch { /* already held, or no barn */ }
      }
      try { this.onShiftEnd?.(player.id, cur, cur.settlement); } catch { /* admin stats only */ }
    }
    const receipt = cur.settlement;
    if (receipt.result && receipt.result.outcome !== 'fossil') this.accounts.recordShift(player, { ...receipt.result, at: receipt.at, ms: receipt.ms });
    if (this.shouldTypingTest(cur, receipt)) this.foreman.scoldTyping(player.id, cur.id);
    else if (receipt.reason) this.foreman?.scold(player.id, receipt.reason, cur.id);
    this.commit(player.id, null, receipt);
    return this.completionView(player, receipt);
  }

  /** The live shift for a player as the browser sees it, settling a full or expired bucket first. */
  stateFor(player) {
    const cur = this.doc.active[player.id];
    if (!cur || cur.rulesVersion !== 2) return null;
    if (spent(cur, this.now())) return this.settle(player, cur);
    const live = this.noteHeesheeAppearance(cur, player.id);
    return this.publicShift(live, true, player.id, this.guideBug(player.id));
  }

  /**
   * PvP (server/pvp.js): the loser's shift ends with a receipt that pays nothing and the winner's bucket takes the
   * loser's acid (capped by the winner's space; the rest spills). One mines.json write, recorded under the raid's id
   * so a retry after a crash cannot apply it twice. Money and tobacco are moved by their own owners.
   */
  applyRaid(rec) {
    if (this.doc.raids?.[rec.id]) return this.doc.raids[rec.id];
    if (this.doc.active[rec.loser]) this.tickWorms({ id: rec.loser }, { hold: true });
    if (this.doc.active[rec.winner]) this.tickWorms({ id: rec.winner }, { hold: true });
    this.dropSwarm(rec.loser);
    const next = { ...this.doc, active: { ...this.doc.active }, completed: { ...this.doc.completed }, raids: { ...this.doc.raids } };
    const lost = next.active[rec.loser], won = next.active[rec.winner];
    let taken = 0, gained = 0, fossilLost = null, fossilStolen = null;
    if (lost && lost.id === rec.loserShift && lost.rulesVersion === 2 && !lost.settlement) {
      taken = lost.collected;
      if (lost.fossil?.carried) fossilLost = lost.fossil.kind;
      delete next.active[rec.loser];
      const battle = rec.kind === 'battle';
      next.completed[rec.loser] = { shiftId: lost.id, reason: null, at: rec.at, ms: rec.at - lost.startedAt, pvp: rec.id,
        ...(fossilLost ? { fossilLost } : {}),
        result: { outcome: battle ? 'defeated' : 'ambushed', shiftId: lost.id, amount: 0, collected: 0, capacity: cap(lost) / 1000,
          ...(fossilLost ? { fossilLost } : {}),
          title: battle ? 'YOUR BUG LOST' : 'AMBUSHED',
          text: battle ? `${rec.winnerName}'s bug beat yours fair and square. They took your bucket${rec.tobacco?.length ? ' and your smokes' : ''}. Your bug will live. Your pride is on a feeding tube.`
            : `${rec.winnerName} crept up behind you in the dark. You never saw them. Payroll does not cover this.`,
          pvp: { kind: rec.kind, by: rec.winnerName, cash: rec.cash, acid: taken / 1000, tobacco: rec.tobaccoNames || [], ...(rec.bugs?.loser && rec.bugs.loser.fainted !== false ? { fainted: rec.bugs.loserBug || true } : {}) } } };
    }
    if (won && won.id === rec.winnerShift && won.rulesVersion === 2 && !won.settlement) {
      gained = Math.max(0, Math.min(taken, cap(won) - won.collected));
      const takeFossil = lost?.fossil?.carried && !won.fossil?.carried ? { ...lost.fossil, carried: true, stolenFrom: rec.loser } : null;
      if (takeFossil) fossilStolen = takeFossil.kind;
      if (gained || takeFossil) {
        next.active[rec.winner] = {
          ...won,
          ...(gained ? { collected: won.collected + gained, worth: worthOf(won) + worthOf(lost) * gained / taken } : {}),
          ...(takeFossil ? { fossil: takeFossil } : {}),
        };
      }
    }
    const out = { acid: taken / 1000, gained: gained / 1000, spilled: (taken - gained) / 1000, ...(fossilLost ? { fossilLost } : {}), ...(fossilStolen ? { fossilStolen } : {}) };
    next.raids[rec.id] = out;
    const ids = Object.keys(next.raids); if (ids.length > 300) for (const id of ids.slice(0, ids.length - 300)) delete next.raids[id];
    this.store.saveDoc('mines', next); this.doc = next;
    this.holds.delete(rec.loser);
    if (lost && next.completed[rec.loser]?.pvp === rec.id) { try { this.onShiftEnd?.(rec.loser, lost, next.completed[rec.loser]); } catch { /* admin stats only */ } }
    return out;
  }

  forget(playerId) {
    const next = { ...this.doc, active: { ...this.doc.active }, completed: { ...this.doc.completed }, nephew: { ...this.doc.nephew } };
    delete next.active[playerId]; delete next.completed[playerId]; delete next.nephew[playerId];
    this.store.saveDoc('mines', next); this.doc = next; this.holds.delete(playerId);
    this.dropSwarm(playerId);
  }

  dropSwarm(playerId) { this.swarms.delete(playerId); }

  /** In-reach of the current pool, same 1.9 m the MINE button uses (pose is in tiles). */
  acidInReach(shift, pose, reach = WORM_MINE_REACH) {
    if (!pose || !Number.isFinite(pose.x) || !Number.isFinite(pose.y) || shift?.rulesVersion !== 2) return false;
    const pool = shift.pools?.[shift.index];
    if (!pool || pool.remaining === 0) return false;
    return Math.hypot((pose.x - pool.x) * WORM_TILE, (pose.y - pool.y) * WORM_TILE) <= reach;
  }

  wormRow(playerId, shift) {
    let row = this.swarms.get(playerId);
    if (!row || row.shiftId !== shift.id) {
      const swarm = new WormSwarm(tierInfo(wormTierOf(shift)), () => this.wormInt(1_000_000) / 1_000_000);
      const elapsed = Math.max(0, this.now() - shift.startedAt);
      swarm.clock = elapsed; // grace is from clock-in, not from this process's first heartbeat
      row = { shiftId: shift.id, swarm, lastAt: this.now(), frac: 0 };
      this.swarms.set(playerId, row);
    }
    return row;
  }

  /** Fields the browser draws: the live worms and whether they are drinking. */
  wormFields(shift) {
    if (!shift) return {};
    let found = null;
    for (const r of this.swarms.values()) if (r.shiftId === shift.id) { found = r; break; }
    const worms = found ? found.swarm.worms.map((w) => wormPublic(w, found.swarm.clock)) : [];
    const sucking = worms.some((w) => w.sucking) && shift.collected > 0;
    return { worms, sucking, sucked: (shift.sucked || 0) / 1000 };
  }

  /**
   * Advance this miner's worms and drain the bucket they are carrying.
   * `pose` is in tiles (the PvP heartbeat). `slash` is one worm id or a list, applied before the drain.
   * `hold`, an empty bucket, acid in reach, or a bug battle stops new landings; already-latched worms keep drinking.
   * A full bucket is never drained: it settles at 100%.
   * A late or skipped heartbeat is billed for at most WORM_SUCK_MAX_GAP_MS.
   * Below Shaft 7 the same beat bills the miner's health: a worm that is drinking also bites, and standing in the pool burns.
   */
  tickWorms(player, { pose = null, slash = null, hold = false, spawn = false } = {}) {
    const cur = this.doc.active[player.id];
    if (!cur || cur.rulesVersion !== 2 || cur.settlement) { this.dropSwarm(player.id); return { worms: [] }; }
    const now = this.now();
    const row = this.wormRow(player.id, cur);
    const swarm = row.swarm;
    const t0 = swarm.clock;
    const gap = Math.min(WORM_SUCK_MAX_GAP_MS, Math.max(0, now - row.lastAt));
    // Bill first, including a worm you just cut: it was on you for this beat. Then slash, then maybe land a new one.
    const units = suckUnits(swarm.worms, t0, t0 + gap);
    if (slash != null) {
      const ids = Array.isArray(slash) ? slash : [slash];
      for (const id of ids) swarm.slash(Number(id) || 0);
    }
    const maze = shiftMaze(cur);
    const far = farthest(maze);
    const tx = pose && Number.isFinite(pose.x) ? Math.round(pose.x) : null;
    const ty = pose && Number.isFinite(pose.y) ? Math.round(pose.y) : null;
    const out = tx != null && ty != null ? maze.dist[ty]?.[tx] : undefined;
    const scale = out >= 0 ? 2 * out / far : 1;
    const noLand = hold || !cur.collected || this.acidInReach(cur, pose);
    if (gap > 0) swarm.tick(gap, { hold: noLand || spawn, scale });
    if (spawn) swarm.spawn();
    row.lastAt = now;
    // A full bucket is paid at 100%: no worm drinks from one. A bucket topped off by a raid, or left behind by a crash
    // between the commit and the settle, used to be billed down to a partial before it was settled.
    const full = cur.collected >= cap(cur);
    row.frac = full ? 0 : (row.frac || 0) + units * 1000;
    const take = full ? 0 : Math.min(cur.collected, Math.floor(row.frac));
    // Only the sub-thousandth remainder carries to the next beat. A worm that drinks more than the bucket holds (an empty
    // or nearly empty bucket) gets nothing for the rest: it must not run up a tab that eats the next acid you mine.
    row.frac = take < Math.floor(row.frac) ? 0 : row.frac - take;
    // Health, in whole points. Mining and clocking out tick too, with no pose: the miner is where they last said. Pool acid burn pauses during a bug battle.
    if (pose) row.pose = pose;
    const burning = this.acidInReach(cur, row.pose, HARM.acidReach);
    if ((cur.shaft || '7') !== '7') row.pain = (row.pain || 0) + HARM.worm * units / WORM_SUCK_PER_SEC + (burning && !this.busy(player.id) ? HARM.acid * gap / 1000 : 0);
    const pain = Math.floor(row.pain || 0); row.pain = (row.pain || 0) - pain;
    let suckedJust = 0;
    if (take > 0 || pain > 0) {
      const next = structuredClone(cur);
      if (take > 0) {
        next.worth = worthOf(next) * (next.collected - take) / next.collected;
        next.collected -= take;
        next.sucked = (next.sucked || 0) + take;
      }
      hurt(next, pain, burning ? 'acid' : 'worm');
      this.commit(player.id, next);
      suckedJust = take;
    }
    const live = this.doc.active[player.id] || cur;
    const worms = swarm.worms.map((w) => wormPublic(w, swarm.clock));
    const sucking = worms.some((w) => w.sucking) && live.collected > 0;
    return { worms, collected: live.collected / 1000, rich: live.collected > 0 ? Math.round(100 * worthOf(live) / live.collected) / 100 : 1,
      sucked: (live.sucked || 0) / 1000, suckedJust: suckedJust / 1000, sucking, ...(live.hp != null ? { hp: live.hp, hurtBy: live.hurtBy } : {}) };
  }

  /** Dev/e2e only (app.js mounts this behind DEV_LOGIN): fill the bucket, stick a worm on the visor and/or take `hurt` points off the miner. */
  debugWorm(player, body = {}) {
    const cur = this.doc.active[player.id];
    if (!cur || cur.rulesVersion !== 2 || cur.settlement) throw new GameError('Clock in first.', 409);
    if (body.fill) {
      const next = structuredClone(cur);
      const add = Math.min(cap(next) - next.collected, Math.round(Number(body.fill) * 1000));
      if (add > 0) { next.collected += add; next.worth += add; this.commit(player.id, next); }
    }
    if (body.hurt) { const next = structuredClone(this.doc.active[player.id]); hurt(next, Number(body.hurt), 'cave'); this.commit(player.id, next); }
    const pose = body.pose && Number.isFinite(body.pose.x) ? body.pose : { x: 0, y: 0 };
    const drained = this.tickWorms(player, { pose, spawn: !!body.spawn, hold: !!body.hold });
    return { ...this.publicShift(this.doc.active[player.id], true, player.id, this.guideBug(player.id)), ...drained };
  }
}

export const WILD_STRONG = 8; // one wild bug in this many is a strong one
/** A wild bug's level on a day of tier `at` (deeper shafts count as rougher days). Most are low: 1 to 3 on a calm day, 3 to 5 on the
 *  roughest. A strong one is `at` + 3 to 5, so a level past 5 is a lucky find, not the usual. */
export const WILD_LEVEL_CAP = 9;
export const wildLevel = (at, pick) => Math.min(WILD_LEVEL_CAP, pick(WILD_STRONG) === 0 ? at + 3 + pick(3) : 1 + Math.floor((at - 1) / 2) + pick(3));
/**
 * Rarity-based wild encounter level relative to the miner's active squad (`refLevel`):
 * - Common (1): at your level or lower (-3..0)
 * - Uncommon (2): slightly below to slightly above (-1..+2)
 * - Rare (3): rarely at your level (1-in-6), usually above (+1..+4)
 * - Legendary (4): Stick Insect stays Lv 30; roaming legendaries scale at +4 (min LEGEND_LEVEL)
 */
export function wildLevelFor({ id, species, refLevel }) {
  if (!Number.isFinite(refLevel) || refLevel < 1) return null;
  const lvl = Math.max(1, Math.min(LEVEL_CAP, Math.floor(refLevel)));
  if (species === STICK_ID) return STICK_LEVEL;
  if (isSteeze(species)) return STEEZE_LEVEL;
  if (isTurkeyLouse(species)) return TURKEY_LOUSE_LEVEL;
  const rarity = rarityOf(species);
  if (rarity === LEGENDARY) return Math.max(LEGEND_LEVEL, Math.min(LEVEL_CAP, lvl + 4));
  const roll = rng(daySeed(`wlevel:${id}:${species}`)), pick = (n) => Math.floor(roll() * n);
  if (rarity === 1) return Math.max(1, Math.min(LEVEL_CAP, lvl - pick(4)));
  if (rarity === 2) return Math.max(1, Math.min(LEVEL_CAP, lvl - 1 + pick(4)));
  return Math.max(1, Math.min(LEVEL_CAP, lvl + (pick(6) === 0 ? 0 : 1 + pick(4))));
}
export const WILDS_A_DAY = [3, 5]; // fewest and most ordinary wilds in a window, all of them out at once
// One window in five (WILD_EMPTY) has no ordinary wilds, including the extra a deeper permit shaft would usually add.
// Specials (strays, legendaries, the stick insect, STEEZE, the Turkey Louse) still appear on their own rolls.
export const WILD_EMPTY = 0.2;
export const emptyWindow = (day, win = 0) => rng(daySeed(`wild:${day}${win ? `:w${win}` : ''}:empty`))() < WILD_EMPTY;
// A fresh set of ordinary wild bugs every WILD_WINDOW_HOURS of the Mountain-time mine day: midnight, 6 AM, noon and
// 6 PM in Denver. Window 0 keeps the old daily seed and ids. The same set for every miner in a window; a shift keeps the
// window it clocked in under. Strays, legendaries, the stick insect, STEEZE and the Turkey Louse stay on their day.
export const WILD_WINDOW_HOURS = 6;
const denverHour = new Intl.DateTimeFormat('en-US', { timeZone: MINE_TZ, hour: 'numeric', hourCycle: 'h23' });
export const wildWindow = (now) => Math.floor((Number(denverHour.format(new Date(now))) % 24) / WILD_WINDOW_HOURS);
// A released bug (a stray, Barn.release) is down here about one day in STRAY_DAYS, the same day for every miner, at most
// STRAYS_A_DAY of them at once. It keeps its name and level and says whose it was; jarring it ends it for everyone.
export const STRAY_DAYS = 3, STRAYS_A_DAY = 3;
// A legendary is down the mine on one day in LEGEND_DAYS at its easiest: Shaft 7 on a tier 1 day. Every tier the day is
// rougher and Shaft 13 (`depth = 2`) multiplies that by LEGEND_GROWTH, so Shaft 13 on a tier 5 day has one
// about one day in ten. One roll decides the day for everybody, so a legendary in Shaft 7 is in Shaft 13 too.
// It is at level LEGEND_LEVEL, and only a species nobody in the Academy holds: jarred, it is gone until its
// holder parts with it.
export const LEGEND_DAYS = 120, LEGEND_GROWTH = 1.5, LEGEND_LEVEL = 10;
// The Lord Howe Island stick insect is not on that shared roll. It only appears on hard mining days — The Badlands
// (tier 4) and Dead Man's Dig (tier 5) — and then only if a 50% roll for that Mountain-time date comes up. The roll
// has its own seed, so it never touches payouts, scares or the other two legendaries. When the day has it, it is in
// every shaft, at level STICK_LEVEL, the same insect for every miner, until someone jars it.
export { STEEZE_ID, STEEZE_LEVEL, STEEZE_DAYS } from './engine/steeze.js';
export const STICK_ID = 'dryococelus', STICK_LEVEL = 30, STICK_DAY_CHANCE = 0.5, HARD_TIERS = [4, 5];
export const isHardTier = (tier) => HARD_TIERS.includes(Number(tier));
export const stickToday = (day, tier = 1) => isHardTier(tier) && rng(daySeed(`legend:stick:${day}`))() < STICK_DAY_CHANCE;
/** One day in STEEZE_DAYS, any tier, its own seed. */
export const steezeToday = (day) => Math.floor(rng(daySeed(`steeze:${day}`))() * STEEZE_DAYS) === 0;
/** Shaft 13 acts two tiers deeper than Shaft 7: two extra stronger wild bugs and 1.5²× legendary odds. */
export const depthOf = (shaft) => (String(shaft || '7') === '7' ? 0 : 2);
export const legendChance = (tier = 1, depth = 0) => Math.min(1, LEGEND_GROWTH ** (Math.max(1, tier) - 1 + depth) / LEGEND_DAYS);
export const legendToday = (day, tier = 1, depth = 0) => rng(daySeed(`legend:${day}`))() < legendChance(tier, depth);
// How rare a wild bug is, by how rough its day or shaft is (`tier`): commons hold steady, uncommons gain a share every
// tier, and rares start at RARE_TIER and gain one every tier after.
export const wildOdds = (tier) => ({ 1: WILD_ODDS[1], 2: WILD_ODDS[2] + tier - 1, 3: tier >= RARE_TIER ? WILD_ODDS[3] * (tier - RARE_TIER + 1) : 0 });
function dailyWilds(day, shift, strays = [], held = () => false, win = 0) {
  const maze = shiftMaze(shift), spots = [], pool = (p) => shift.pools.some((q) => q.x === p.x && q.y === p.y);
  const depth = (p) => maze.dist[p.y]?.[p.x] ?? -1;
  for (let y = 0; y < maze.size; y++) for (let x = 0; x < maze.size; x++) {
    if (maze.dist[y][x] >= 6 && !pool({ x, y })) spots.push({ x, y });
  }
  spots.sort((a, b) => depth(a) - depth(b));
  const tag = win ? `:w${win}` : ''; // window 0 keeps the old daily seed and unsuffixed ids
  const empty = emptyWindow(day, win);
  const random = rng(daySeed(`wild:${day}${tag}`)), pick = (n) => Math.floor(random() * n);
  // The empty roll uses its own seed, so a window that does have bugs still rolls the same [3, 5] roster as before.
  const count = empty ? 0 : Math.min(WILDS_A_DAY[0] + pick(WILDS_A_DAY[1] - WILDS_A_DAY[0] + 1), spots.length), tier = shift.tier || 1;
  // First how rare (WILD_ODDS; a rare only on a day rough enough), then a species of that rarity not yet out today.
  const left = Object.fromEntries([1, 2, 3].map((rarity) => [rarity, ROSTER.filter((bug) => rarityOf(bug.id) === rarity && bug.id !== STEEZE_ID && bug.id !== TURKEY_LOUSE_ID && !isValleySpecies(bug.id))]));
  const species = (at = tier, roll01 = random, choose = pick) => {
    const odds = wildOdds(at), open = [1, 2, 3].filter((rarity) => left[rarity].length && odds[rarity] > 0);
    let roll = roll01() * open.reduce((sum, rarity) => sum + odds[rarity], 0);
    const rarity = open.find((r) => (roll -= odds[r]) < 0) ?? open.at(-1);
    return left[rarity].splice(choose(left[rarity].length), 1)[0].id;
  };
  // Its level sets how far in it lives: level 1 in the tunnels nearest the lift, level 6 and up in the deepest fifth.
  const spotFor = (level) => {
    const n = spots.length, lo = Math.floor(Math.min(1, (level - 1) / 5) * 0.8 * n), band = Math.min(n - lo, Math.ceil(n / 5));
    return spots.splice(lo + pick(band), 1)[0];
  };
  // it starts on its spot and roams 6 to 12 tiles from there, out of the acid and never more than 3 tiles nearer the lift
  const route = (wild) => ({ ...wild, path: roamRoute(wild, 6 + pick(7), (p) => depth(p) >= Math.max(3, depth(wild) - 3) && !pool(p), pick) });
  const out = Array.from({ length: count }, (_, i) => {
    const level = wildLevel(tier, pick);
    return { id: `${day}${tag}:${i + 1}`, species: species(), level };
  }).map((wild) => route({ ...wild, ...spotFor(wild.level) })); // who is out today is rolled before any spot, so every shaft's tunnels hold the same bugs
  // Strays roll from their own seed, so letting one go never reshuffles the day's wild bugs.
  const today = strays.filter((stray) => !isValleySpecies(stray.species) && Math.floor(rng(daySeed(`${stray.id}:${day}`))() * STRAY_DAYS) === 0).slice(0, STRAYS_A_DAY);
  const loose = [];
  for (const stray of today) {
    if (!spots.length) break;
    loose.push(route({ id: stray.id, species: stray.species, level: stray.level, stray: { name: stray.name, owner: stray.owner }, ...(stray.shiny ? { shiny: true } : {}), ...spotFor(stray.level) }));
  }
  // The deeper shafts: one more bug for each permit shaft down to this one, rolled as if the day were that many tiers
  // rougher. Each has its own seed, so the bugs every shaft shares are the same whoever looks.
  // An empty window has no ordinary extras in deeper shafts either; specials below still appear.
  const deep = [];
  if (!empty) {
    for (let k = 1; k <= depthOf(shift.shaft) && spots.length; k++) {
      const roll = rng(daySeed(`wild:${day}:deep:${k}${tag}`)), choose = (n) => Math.floor(roll() * n), at = tier + k;
      const level = wildLevel(at, choose);
      deep.push(route({ id: `${day}:deep${k}${tag}`, species: species(at, roll, choose), level, ...spotFor(level) }));
    }
  }
  // Which of the other two legendaries: one of those nobody holds, picked by the day. The stick insect has its own roll.
  const free = ROSTER.filter((bug) => rarityOf(bug.id) === LEGENDARY && bug.id !== STICK_ID && !held(bug.id)), legends = [];
  if (free.length && spots.length && legendToday(day, tier, depthOf(shift.shaft))) {
    const bug = free[Math.floor(rng(daySeed(`legend:which:${day}`))() * free.length)];
    legends.push(route({ id: `legend:${bug.id}:${day}`, species: bug.id, level: LEGEND_LEVEL, ...spotFor(LEGEND_LEVEL) }));
  }
  if (!held(STICK_ID) && stickToday(day, tier)) {
    const at = spots.length ? spotFor(STICK_LEVEL) : { x: 1, y: 1 };
    legends.push(route({ id: `legend:${STICK_ID}:${day}`, species: STICK_ID, level: STICK_LEVEL, ...at }));
  }
  if (steezeToday(day) && spots.length) {
    legends.push(route({ id: `steeze:${day}`, species: STEEZE_ID, level: STEEZE_LEVEL, ...spotFor(STEEZE_LEVEL) }));
  }
  // The Turkey Louse is not on the ordinary daily roster. wildsFor places the live generation near the lift.
  return [...loose, ...out, ...deep, ...legends].map((w) => (!w.stray && !isSteeze(w.species) && isShinySeed(`wild:${w.id}:${w.species}`) ? { ...w, shiny: true } : w));
}

/** A per-player forced stick: deepest open tile, its own path, never the day's shared id. */
function placeStick(shift, id) {
  const maze = shiftMaze(shift), spots = [];
  const pool = (p) => (shift.pools || []).some((q) => q.x === p.x && q.y === p.y);
  const depth = (p) => maze.dist[p.y]?.[p.x] ?? -1;
  for (let y = 0; y < maze.size; y++) for (let x = 0; x < maze.size; x++) {
    if (depth({ x, y }) >= 6 && !pool({ x, y })) spots.push({ x, y });
  }
  spots.sort((a, b) => depth(b) - depth(a));
  const start = spots[0] || { x: Math.max(1, (maze.size >> 1)), y: Math.max(1, (maze.size >> 1)) };
  const pick = (n) => Math.floor(rng(daySeed(id))() * n);
  return { id, species: STICK_ID, level: STICK_LEVEL, ...start, path: roamRoute({ ...start }, 8, (p) => depth(p) >= Math.max(3, depth(start) - 3) && !pool(p), pick) };
}

/** Mid-tunnel, feet on the floor, a short roam so he stays findable. */
function placeSteeze(shift, id) {
  const maze = shiftMaze(shift), spots = [];
  const pool = (p) => (shift.pools || []).some((q) => q.x === p.x && q.y === p.y);
  const depth = (p) => maze.dist[p.y]?.[p.x] ?? -1;
  for (let y = 0; y < maze.size; y++) for (let x = 0; x < maze.size; x++) {
    if (depth({ x, y }) >= 4 && !pool({ x, y })) spots.push({ x, y });
  }
  spots.sort((a, b) => depth(a) - depth(b));
  const start = spots[Math.floor(spots.length * 0.35)] || spots[0] || { x: Math.max(1, (maze.size >> 1)), y: Math.max(1, (maze.size >> 1)) };
  const pick = (n) => Math.floor(rng(daySeed(id))() * n);
  return { id, species: STEEZE_ID, level: STEEZE_LEVEL, ...start, path: roamRoute({ ...start }, 6, (p) => depth(p) >= Math.max(3, depth(start) - 3) && !pool(p), pick) };
}

/** Just down the first tunnel from the lift, on a short loop, so it is in view in the first seconds of a shift. */
export const LOUSE_NEAR = 5, LOUSE_ROAM = 4;
function placeTurkeyLouse(shift, id) {
  const maze = shiftMaze(shift), start = maze.start || { x: 1, y: 1 };
  const pool = (p) => (shift.pools || []).some((q) => q.x === p.x && q.y === p.y);
  const walkable = (p) => (maze.dist[p.y]?.[p.x] ?? -1) >= 0 && !pool(p);
  const near = (p) => Math.abs(p.x - start.x) + Math.abs(p.y - start.y);
  const spots = [];
  for (let y = 0; y < maze.size; y++) for (let x = 0; x < maze.size; x++) {
    const p = { x, y }, d = near(p);
    if (d >= 2 && d <= 4 && walkable(p)) spots.push(p);
  }
  spots.sort((a, b) => near(a) - near(b));
  const at = spots[0] || { x: start.x + (maze.grid[start.y]?.[start.x + 1] === 0 ? 2 : 0), y: start.y + (maze.grid[start.y]?.[start.x + 1] === 0 ? 0 : 2) };
  const pick = (n) => Math.floor(rng(daySeed(id))() * n);
  return { id, species: TURKEY_LOUSE_ID, level: TURKEY_LOUSE_LEVEL, ...at, ...(isShinySeed(`wild:${id}:${TURKEY_LOUSE_ID}`) ? { shiny: true } : {}), path: roamRoute({ ...at }, LOUSE_ROAM, (p) => walkable(p) && near(p) >= 1 && near(p) <= LOUSE_NEAR, pick) };
}
