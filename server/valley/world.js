import { randomInt, randomUUID } from 'node:crypto';
import { fieldLook, lockerFor } from './locker.js';
import { mineDay } from '../engine/daily-maze.js';
import { traceAction, traceSites } from './traces.js';
import { campaignAction, campaignGuide, campaignView, stealthStats } from './campaign/index.js';
import { NuisanceDinosaurManager } from './campaign/nuisanceDinos.js';
import { typeOf, edge } from '../engine/bug-types.js';
import { effectiveStats } from '../engine/bug-combat.js';
import { lifetimeRate } from '../engine/creatures.js';
import { acidWork, pickRate, equipPick, dropPick, findAcid, nextAcid, acidMarker, leadToAcid, swingPick, lowerPick, stepCut, miningView, atCart, GUARD_THREAT_M } from './acid.js';
import { JAR_IDS, JAR_TIERS } from '../engine/jars.js';
import { isShinySeed } from '../engine/shiny.js';
import {
  species,
  originalBook,
  completed,
  undergrowth,
  deepStrata,
  legendaryTitans,
  isLegendaryTitan,
  isTunedAnomaly,
  powers,
  materials,
  acidCart,
  SEEP_COOLDOWN_S,
  ACID_HAUL_SPEED_MULT,
  CRAWL_SPEED,
  NURSE_REACH,
  NURSE_HEAL_SECONDS,
  SEEP_MIN_DIST_INNER,
  SEEP_MIN_DIST_OUTER,
  acidValueTier,
  firstAcidValue,
  drillArmValue,
  SEEP_REACH,
  medic,
  upgrades,
  missing,
  furniture,
  ability,
  available,
  capacity,
  conditions,
  cards,
} from './catalog.js';
import { seepGuard } from './dinosaurField.js';
import {
  region,
  regions,
  habitat,
  rimDistance,
  remoteness,
  plots,
  blocked,
  clearLine,
  randomStream,
  distance,
  inCamp,
  pond,
  height,
  waterDepth,
  MAX_WADE,
  deepWater,
  nearestGround,
} from './land.js';

import { anchors, surveySite, spots, observe, record, fileReports, nextSign, guideFor } from './fieldwork.js';
import { learning, issueClearance, requirement, signsNeeded, sealsNeeded, sealWidth, recipes, lureSeconds, openingSeconds, PULSE_PERIOD, PULSE_CENTER, resolveSealPhase } from './research.js';
import { sharkPass } from './swim.js';
import { diveAction, diveStep } from './diving.js';
import { NaturalHistory } from './naturalHistory.js';
import { Ecology } from './ecology.js';
import { herdSite } from './territories.js';
import { fieldGrass } from './dinosaurField.js';
import { contacts, hitsBody } from './dinosaurBodies.js';
import { DinosaurVisits } from './dinosaurs.js';
import { haunts } from './haunts.js';
import { lampSeconds, switchLamp, drainLamp, restoreSites, leaveSite, preyFor, carrion, TimeSlips } from './nightShift.js';
import { FaunVisit } from './visitor.js';
import { burnMiner, lavaDistance } from './lava.js';
import {
  climbDown,
  computeRockNoiseRadius,
  ensureRockState,
  inTree,
  pickupRockPile,
  rockView,
  startClimb,
  stepPlayerTree,
  throwRock,
  treeDescent,
  treeView,
} from './treeRocks.js';
import { Goats, takeGoat, throwMeat, meatView, ensureMeat, findGoats, stepGoatLead, goatMarker, leadToGoat, goatLead, dropGoatLead } from './goats.js';
import { isPredator } from './dinosaurField.js';
import { grappleView, startGrapple } from './grapple.js';
import { duration as sightingDuration } from './sightings.js';
import { advanceLeap, anchored, beginEncounter, encounterState, insideStrike } from './encounters.js';
import { advancePounce, burrows, instinct, tip, temperament, watching } from './instinct.js';
import { flightProfile, flyingPet, beforeFlight, wildFlight, partnerFlight, withinReach, patrol } from './flight.js';

import { VisitorDen, denSites, denBlocked } from './den.js';
import { caseSites, caseGuide, caseAction, inspector, burrow, countyGuide, CountyLessons } from './mystery.js';
import {
  individual,
  rememberSpecimen,
  appearance,
  provenance,
  exhibits,
  trophy,
  campAction,
  companion,
  logReturn,
  tally,
} from './expedition.js';

import { practiceAction, practiceView, endPractice, signal, trained, dressingAction } from './training.js';
import {
  TRAINER_BY_ID,
  LOSS_GRACE_SECONDS,
  initTrainers,
  stepTrainers,
  trainerSees,
  isTrainerDefeated,
  startTrainerAmbush,
  stepTrainerMove,
  trainerBattleView,
  safeTrainerBattleView,
  trainersSnapshot,
  replayTrainerBout,
} from './trainers.js';

import { DIG_REACH_13, HAZARD_MS, STRIKE_MS, bunkmanjiSpot13, curseBlocked, curseDamage, curseDelayMs, nextHazard } from '../engine/bunkmanji.js';
import { LEGENDARY_CONFIG, legendaryLevel, ensureLegendaryState, stepLegendaries, retireLegendary, activeLegendaryView } from './legendaries.js';
const STEP = 0.05;
// Drill Arm: while the bug drills a seep alone it stays at the seep's lip, facing it.
const bugDrillSpot = (p) => {
  const cut = acidWork(p)?.cut;
  if (!cut?.auto || !p.partner?.hp) return null;
  const side = Math.atan2(p.x - cut.x, p.z - cut.z);
  return { x: cut.x + 1.6 * Math.sin(side), z: cut.z + 1.6 * Math.cos(side), look: { x: cut.x, z: cut.z } };
};
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const face = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);
const inspectable = (p, w, sea) => distance(p, w) <= 18 && clearLine(p, w, sea);
const point = ({ x, z }) => ({ x, z });
const bag = () => Object.fromEntries(materials.map((kind) => [kind, 0]));

// Old worlds have metal pickups in the fourth material slot. Keep their
// positions, IDs and cooldowns. A pack in transit must stay separate from camp.
function recoverFiber(doc) {
  let changed = false;
  const convert = (stock) => {
    if (!stock || !Object.hasOwn(stock, 'scrap')) return;
    stock.fiber = (stock.fiber ?? 0) + stock.scrap;
    delete stock.scrap;
    changed = true;
  };
  const updateTally = (record, key) => {
    if (typeof record?.[key] === 'string' && /\bscrap\b/.test(record[key])) {
      record[key] = record[key].replace(/\bscrap\b/g, 'fiber');
      changed = true;
    }
  };
  for (const n of doc.nodes) {
    if (n.kind !== 'scrap') continue;
    n.kind = 'fiber';
    changed = true;
  }
  for (const h of Object.values(doc.profiles)) {
    convert(h.stock);
    updateTally(h.lastTrip, 'supplies');
  }
  for (const p of Object.values(doc.runs)) convert(p.items);
  for (const rescue of Object.values(doc.rescues)) updateTally(rescue?.lines, 2);
  return changed;
}
const addUnique = (list, v) => {
  if (!list.includes(v)) list.push(v);
};
export function home() {
  return {
    tier: 1,
    tagged: [],
    samples: [],
    reports: [],
    trails: {},
    pin: null,
    stock: bag(),
    book: [],
    seen: [],
    cards: [],
    areas: [],
    layout: [{ kind: 'tent', x: 0, z: 0, yaw: 0 }],
    display: null,
  };
}
export function enter(id, name, fighter, slot, time) {
  const { species: sp, level, evo = 0, style, shiny = false, bornAt } = fighter;
  const stats = effectiveStats(sp, evo),
    maxHp = Math.round(76 + stats.hp * 6 + Math.sqrt(level) * 6 + evo * 6);
  const type = typeOf(sp);
  // Two rows step off the lift. Leave a clear view of the north track.
  const campPoint = { x: [0, -2, 2, -4, 4, 0, -2, 2][slot], z: slot < 5 ? 8 : 11 };
  const partner = {
    type,
    power: powers[type]?.[0] || 'Charge',
    id: 'pet:' + id,
    name: fighter.name,
    trait: fighter.specimen?.trait || individual(sp, sp + bornAt).trait,
    ...(fighter.specimen ? { specimen: appearance(fighter.specimen) } : {}),
    species: sp,
    level,
    evo,
    style,
    shiny,
    maxHp,
    hp: maxHp,
    x: campPoint.x + 1.7,
    z: campPoint.z + 1,
    yaw: 0,
    guard: 0,
    hurt: 0,
    attack: 0,
    skill: 0,
    ability: ability(type),
    ...(fighter.lifetimePartner ? { lifetimePartner: true } : {}),
    damage: (8 + stats.atk + Math.sqrt(level) * 1.4 + evo * 1.25) * lifetimeRate(fighter),
    speed: 8 + stats.spd * 0.45,
    armor: stats.def,
  };
  return {
    id,
    name,
    slot,
    bornAt,
    partner,
    ...campPoint,
    hp: 100,
    yaw: 0,
    items: bag(),
    haul: [],
    dodge: 0,
    hurt: 0,
    timers: {},
    lamp: false,
    battery: lampSeconds,
    notice: 'Follow the rails past the camp ring.',
    noticeAt: time,
    run: randomUUID(),
    safe: true,
  };
}
function say(p, text, t) {
  p.notice = text;
  p.noticeAt = t;
}
// Check the whole path, including knockbacks, rushes and dodge rolls. Sliding along
// the tangent helps the miner follow a bank without hopping a narrow channel.
function move(a, dx, dz, sea, swim = false) {
  const bodies = contacts.get(a);
  const solid = (x, z) => blocked(x, z, swim, sea) || hitsBody(bodies, x, z);
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.28));
  dx /= steps;
  dz /= steps;
  for (let i = 0; i < steps; i++) {
    if (!solid(a.x + dx, a.z + dz)) {
      a.x += dx;
      a.z += dz;
      continue;
    }
    if (dx && !solid(a.x + dx, a.z)) a.x += dx;
    else if (dz && !solid(a.x, a.z + dz)) a.z += dz;
    else break;
  }
}
const graze = { acceleration: 4, turn: 3.6 };
const follow = { acceleration: 36, turn: 9 };
function walk(a, b, speed, stop = 0.1, sea, swim = false, gait = null) {
  const d = distance(a, b);
  if (d <= stop) {
    a.pace = 0;
    return;
  }
  let yaw = face(a, b);
  // Patrols brake into a stop and lean into a bend. Keep combat and long
  // catch-up runs responsive, including a recall across a flooded ford.
  if (gait) {
    const turn = yaw - (a.yaw ?? yaw);
    const delta = Math.atan2(Math.sin(turn), Math.cos(turn));
    const rate = gait.turn * STEP;
    const remaining = delta - clamp(delta, -rate, rate);
    yaw -= remaining;
    speed = Math.min(speed, (a.pace || 0) + gait.acceleration * STEP, Math.sqrt(2 * gait.acceleration * (d - stop)));
    speed *= Math.max(0.1, Math.cos(remaining));
  }
  a.pace = speed;
  const k = Math.min(speed * STEP, d - stop);
  // Probe both sides of obstacles, keeping the last successful side to avoid oscillating.
  const bend = a.bend || 1;
  for (const curve of [0, 0.52, -0.52, 1.05, -1.05, 1.55, -1.55]) {
    const angle = yaw + curve * bend;
    const dx = Math.sin(angle) * k,
      dz = -Math.cos(angle) * k;
    if (blocked(a.x + dx, a.z + dz, swim, sea)) continue;
    if (curve) a.bend = curve > 0 ? bend : -bend;
    a.yaw = angle;
    move(a, dx, dz, sea, swim);
    return;
  }
}
function ground(p, sea) {
  return nearestGround(p.x, p.z, sea);
}

// A closing ford nudges its occupants onto the bank, including loaded
// trips. No damage, free deposit, reroll or dropped catch on a tide change.
function beach(a, sea) {
  if (!deepWater(a.x, a.z, sea)) return false;
  Object.assign(a, ground(a, sea));
  return true;
}

// Input describes a direction and gait. The server decides distance, slope,
// acceleration and swimming speed, even when the client misses a few frames.
function stride(p, t, rough, sea, chased, sneakSpeedMult = 1) {
  const intent = p.input?.until >= t ? p.input : null;
  if (intent) p.yaw = intent.yaw;
  if (inTree(p)) {
    p.vx = p.vz = p.speed = 0;
    p.sneaking = false;
    p.running = false;
    p.dodge = 0;
    return;
  }
  const input = p.dodge > 0 ? p.dash : intent;
  const { x, z } = p;
  const depth = waterDepth(x, z, sea);
  const moving = input && Math.hypot(input.x, input.z) > 0.01;
  const dash = p.dodge > 0;
  const burned = !!p.burned;
  if (burned) p.dodge = 0;
  p.sneaking = !burned && !!(intent?.sneak && depth <= MAX_WADE && !dash && (p.partner.hp || chased) && !p.duel && !p.hunt && !p.target && !p.safe);
  if (p.sneaking) p.lastSneakedAt = t;
  const run = !burned && moving && !p.sneaking && !dash && input.run === true && depth <= MAX_WADE;
  let pace = burned ? CRAWL_SPEED : p.sneaking ? 2.1 * sneakSpeedMult : run ? (p.partner.hp ? 10.5 : 7.5) : 4.8;
  if (depth > MAX_WADE) pace = Math.min(burned ? CRAWL_SPEED * 0.85 : Infinity, (rough ? 3 : 3.6) * (p.partner.hp ? 1 : 0.83));
  else if (depth > 0 && run) pace = (9 - 3 * depth / MAX_WADE) * (rough ? 0.85 : 1) * (p.partner.hp ? 1 : 0.72);
  else if (depth > 0) pace = Math.min(pace, (rough ? 3.6 : 4.5) - (2.05 * depth) / MAX_WADE);
  if (moving && !dash && depth <= MAX_WADE) {
    const rise = height(x + input.x, z + input.z) - height(x, z);
    pace *= clamp(1 - 0.42 * rise, 0.64, burned ? 1 : 1.06);
  }
  if (p.acidSlow > t) pace *= .75;
  if (!burned && p.acid) pace *= ACID_HAUL_SPEED_MULT;
  if (dash && !burned) pace = (depth > 0.08 ? 8 : 18) * (p.acid ? 0.72 : 1);
  if (burned) pace = Math.min(pace, CRAWL_SPEED);
  const targetX = moving ? input.x * pace : 0,
    targetZ = moving ? input.z * pace : 0;
  const smooth = dash || !intent ? 1 : moving ? 0.48 : 0.74;
  p.vx = (p.vx || 0) * (1 - smooth) + targetX * smooth;
  p.vz = (p.vz || 0) * (1 - smooth) + targetZ * smooth;
  if (burned) {
    const vLen = Math.hypot(p.vx, p.vz);
    if (vLen > CRAWL_SPEED) {
      p.vx = (p.vx / vLen) * CRAWL_SPEED;
      p.vz = (p.vz / vLen) * CRAWL_SPEED;
    }
  }
  if (Math.hypot(p.vx, p.vz) < 0.08) p.vx = p.vz = 0;
  if (p.vx || p.vz) move(p, p.vx * STEP, p.vz * STEP, sea, true);
  if (burned) {
    const moved = Math.hypot(p.x - x, p.z - z);
    const maxStep = CRAWL_SPEED * STEP * 1.02;
    if (moved > maxStep) {
      p.x = x + ((p.x - x) / moved) * maxStep;
      p.z = z + ((p.z - z) / moved) * maxStep;
    }
  }
  if (dash) p.vx = p.vz = 0;
  p.speed = Math.hypot(p.x - x, p.z - z) / STEP;
  p.heading = p.speed > 0.15 ? Math.atan2(p.x - x, z - p.z) : (p.heading ?? p.yaw);
  p.depth = waterDepth(p.x, p.z, sea);
  p.swimming = p.depth > MAX_WADE;
  if (p.swimming) p.sneaking = false;
  p.running = !!run && p.speed > 0.15 && !p.swimming;
}
const row = (sp, i) => ({ id: sp + '-' + i, species: sp, cycle: 0, ...(isLegendaryTitan(sp) ? { hidden: true } : {}) });
function wildlife() {
  return Object.values(species).flatMap((s) => Array.from({ length: [6, 2, 1, 1][s.rank] }, (_, i) => row(s.id, i)));
}
const fixed = {
  'hallucinochrysa-0': [-14, -78],
  'darwinylus-0': [-76, 24],
  // A second beetle crosses the skyline beyond the abandoned survey site.
  'darwinylus-1': [-4, -98],
  'arthropleura-0': [-99, 67],
  'chimerarachne-0': [76, 30],
  'archaea-0': [99, 71],
  'deinocroton-0': [-491, -458],
  'deinocroton-1': [-498, -467],
  'pambdelurion-0': [-240, -591],
  'meganeuropsis-0': [524, 530],
  'douglassarachne-0': [552, -548],
  'megamonodontium-0': [-570, 540],
  // Overlapping feeding ranges give scavengers and hunters a trail.
  'hallucinochrysa-2': [-92, 89],
  'hallucinochrysa-3': [-85, 96],
  'callichimaera-2': [-106, -100],
  'isotelus-2': [-119, -241],
  'hallucigenia-2': [-114, -241],
  'pulmonoscorpius-1': [-105, 77],
  'isotelus-0': [-74, -51],
  'titanomyrma-0': [96, 98],
  'anomalocaris-0': [274, -301],
  'jaekelopterus-0': [352, -354],
  'secondhand-0': [307, -191],
  'uniontick-0': [132, -308],
};
// A single shared seep per region. Pick the next site at harvest time and
// save it with the cooldown so restarting the server can't move it or refill it.
const seepMinDist = (area) => (area < 4 ? SEEP_MIN_DIST_INNER : SEEP_MIN_DIST_OUTER);
const seepSites = regions.map((_, area) => {
  // Survey dry ground once, pushing seeps deep into each region so every trip
  // is a real expedition. Fall back to a slightly closer ring only if needed.
  const rng = randomStream(131994 + area);
  const minDist = seepMinDist(area);
  const fallbackMin = area < 4 ? 320 : 480;
  const sites = [];
  const fallback = [];
  for (let i = 0; i < 8192 && sites.length < 96; i++) {
    const site = spots(area, rng, 80);
    const dist = Math.hypot(site.x, site.z);
    if (dist < fallbackMin || height(site.x, site.z) < 1.15 || lavaDistance(site.x, site.z) < 2) continue;
    if (dist >= minDist) sites.push(site);
    else if (fallback.length < 96) fallback.push(site);
  }
  return sites.length >= 16 ? sites : [...sites, ...fallback];
});
function syncSeep(n) {
  const guard = seepGuard(n);
  n.dangerMult = guard.mult;
  n.value = firstAcidValue(null, n);
  n.tier = acidValueTier(n.value);
  return n;
}

function seep(area, nodes) {
  const sites = seepSites[area];
  // Favour the ribs without increasing the number of canisters or
  // disturbing a bottled seep's shared cooldown.
  const orchard = haunts.find((site) => site.id === 'orchard' && site.area === area);
  const start = randomInt(sites.length);
  if (orchard && randomInt(2)) {
    for (let i = 0; i < sites.length; i++) {
      const site = sites[(start + i) % sites.length];
      if (distance(site, orchard) < orchard.radius &&
          !nodes.some((n) => distance(n, site) < (n.kind === 'acid' ? 75 : 9))) return site;
    }
  }
  for (let i = 0; i < sites.length; i++) {
    const site = sites[(start + i) % sites.length];
    if (!nodes.some((n) => distance(n, site) < (n.kind === 'acid' ? 75 : 9))) return site;
  }
}
function nodes() {
  const out = [],
    rng = randomStream(1994);
  let nextId = 0;
  function node(kind, pos, area) {
    const site = ground(pos);
    out.push({ id: 'n' + nextId++, kind, ...site, area: materials.includes(kind) ? region(site.x, site.z) : area });
  }
  for (let a = 0; a < anchors.length; a++) {
    if (a === 4) node('chair', { x: 189, z: -137 }, 3);
    // Reserve the old arch ID so stale interactions miss and older worlds
    // can still add the outer regions without renumbering existing pickups.
    nextId++;
    const { x, z } = surveySite(a);
    node('card', { x, z }, a);
    node('relic', { x: x + 6, z: z - 4 }, a);
    const count = a < 4 ? 80 : 124;
    for (let j = 0; j < count; j++) node(materials[(j + a) % materials.length], spots(a, rng, a < 4 ? 15 : 22), a);
    if (a >= 4) continue;
    for (let j = 0; j < 12; j++) {
      const angle = ((a * 12 + j) * Math.PI) / 24;
      node(materials[j % materials.length], { x: Math.sin(angle) * (79 + j * 2), z: Math.cos(angle) * (79 + j * 2) }, a);
    }
  }
  return out.filter((n) => !inCamp(n));
}
export function newWorld(now) {
  const doc = { version: 8, opened: now, profiles: {}, runs: {}, rescues: {}, wilds: wildlife(), pairs: {}, nodes: nodes() };
  ensureLegendaryState(doc, now / 1000);
  return doc;
}

// The specimen's original roll stays on w.level. A hunt can outgrow it,
// but the extra levels never turn into free Barn XP.
const catchLevel = (w, partner) => Math.min(w.level, partner.level);
const fieldLevel = (w, partner) => Math.max(w.level, partner.level + species[w.species].rank);

// Share the distance curve with dinosaur visits. A den keeps its location,
// but each new resident gets its own roll before rounding to a whole level.
function habitatLevel(s, home, roll) {
  if (isLegendaryTitan(s.id)) return legendaryLevel(s.id, roll);
  return Math.min(13, 2 + s.rank + Math.floor(9 * remoteness(home) + 3 * roll));
}

// Keep the existing combat thresholds independent of where a specimen rolled.
// The same species at the same field level should fight equally hard.
const extraLevels = (s, level) => {
  const threshold = Math.min(13, 4 + (s.area % 4) * 2 + (s.area >= 4 ? 3 : 0) + s.rank * 2);
  return Math.max(0, level - threshold);
};

function wildHealth(w, level = w.level) {
  const s = species[w.species];
  const base = 65 + 12 * (s.area % 4) + (s.area >= 4 ? 25 : 0) + 40 * s.rank + (w.species === 'arthropleura' ? 34 : 0);
  // The flat part keeps an evolved special from skipping a fresh common's
  // defense. The percentage keeps the larger regional and apex health gaps.
  const raw = base + extraLevels(s, level) * (2 + base * 0.035);
  const leg = LEGENDARY_CONFIG[w.species];
  return Math.round(leg ? raw * leg.hpMult : raw);
}

function matchPartner(w, partner) {
  const maxHp = wildHealth(w, fieldLevel(w, partner));
  if (maxHp === w.maxHp) return;
  w.hp = Math.ceil((w.hp * maxHp) / w.maxHp);
  w.maxHp = maxHp;
}

function compassGuide(h, p, fieldGuide) {
  const c = h.campaign;
  const campaign = campaignGuide(h);
  // A quest or rune the miner explicitly picked still leads the compass.
  if (c?.trackedId && campaign) return campaign;
  const county = caseGuide(h) || countyGuide(h, p);
  const started = !!(
    c &&
    (c.act > 0 ||
      c.completedQuests?.length ||
      c.completedObjectives?.length ||
      c.runes?.length ||
      Object.keys(c.flags || {}).some((k) => k !== 'compassCleared'))
  );
  const untouched = !h.notebook && !h.book.length && !h.tagged.length && !h.reports.length;
  // The whole valley is Shaft 13. A new miner's Prologue replaces only the
  // initial, passive Inspector hint; active county and case guides still win.
  const freshPrologue = campaign?.id === 'mq-prologue' && untouched;
  if (county && !(freshPrologue && county.id === 'inspector')) return county;
  if (!campaign || !(freshPrologue || started)) return county || fieldGuide();
  const activeField =
    h.pin ||
    h.route != null ||
    h.clearance?.guiding ||
    (!untouched && learning(h));
  if (activeField) {
    const field = fieldGuide();
    if (field) return field;
  }
  return campaign;
}

export class World {
  constructor(doc, now, bank, sift, ship, shop, payMedic, rewardTrainer) {
    this.payMedic = payMedic;
    this.rewardTrainer = rewardTrainer;
    this.trainers = initTrainers();
    this.shop = shop;
    this.ship = ship;
    this.sift = sift;
    this.doc = doc;
    this.now = now;
    this.bank = bank;
    this.online = new Set();
    this.lessons = new CountyLessons();
    this.minerLooks = new WeakMap();
    this.geysers = [];
  this.thrownRocks = [];
  this.rockSerial = { value: 0 };
  this.goats = new Goats();
  this.meatSerial = { value: 0 };
  this.goatHuntAt = 0;
    this.geyserRng = null;
    this.dirty = false;
    this.epoch = '';
    this.frame = 0;
    this.ecology = new Ecology();
    this.history = new NaturalHistory();
    this.den = new VisitorDen();
    this.visitor = new FaunVisit();
    this.slips = new TimeSlips();
    this.dinosaurs = new DinosaurVisits();
    this.nuisanceDinos = new NuisanceDinosaurManager();
    this.swept = new Set();
    this.walk = (a, b, speed, stop) => walk(a, b, speed, stop, this.sky.sea);
    this.clock();
    restoreSites(doc, this.t);
    // Old shorelines may now be underwater. Rescue positions in place without
    // respawning a creature, rolling a new shiny, or banking someone's pack.
    if (doc.version < 3) {
      // Extend old saves in place. Preserve rare rolls, cooldowns, existing
      // pickups, contest ownership, and any trip already in progress.
      const known = new Set(doc.wilds.map((w) => w.id));
      doc.wilds.push(...wildlife().filter((w) => !known.has(w.id)));
      const placed = new Set(doc.nodes.map((n) => n.id));
      doc.nodes.push(...nodes().filter((n) => n.area >= 4 && !placed.has(n.id)));
      for (const h of Object.values(doc.profiles)) {
        h.tagged ??= [...h.book];
        h.trails ??= {};
        h.samples ??= [];
        h.reports ??= [];
        h.pin ??= null;
      }
      const restore = (a) => {
        if (a && blocked(a.x, a.z)) Object.assign(a, ground(a));
      };
      for (const n of doc.nodes) restore(n);
      for (const w of doc.wilds)
        if (w.home) {
          restore(w);
          restore(w.home);
          restore(w.dest);
          w.trail?.forEach(restore);
        }
      for (const p of Object.values(doc.runs)) {
        restore(p);
        restore(p.partner);
      }
      doc.version = 3;
      this.dirty = true;
    }
    if (doc.version < 4) {
      // Retire the meter without changing ownership, journal discoveries,
      // paid seals or anything the miner was already carrying.
      for (const h of Object.values(doc.profiles)) {
        delete h.charge;
        delete h.census;
        if (h.lastTrip) {
          delete h.lastTrip.award;
          if (typeof h.lastTrip.supplies === 'string') h.lastTrip.supplies = h.lastTrip.supplies.split(' · ').filter((s) => !s.endsWith(' charge')).join(' · ');
        }
      }
      for (const p of Object.values(doc.runs)) {
        delete p.charge;
        delete p.fresh;
        delete p.survey;
        for (const c of p.haul) delete c.cost;
      }
      doc.version = 4;
      this.dirty = true;
    }
    if (doc.version < 5) {
      doc.nodes = doc.nodes.filter((n) => n.kind !== 'gate');
      for (const h of Object.values(doc.profiles)) delete h.gates;
      for (const { partner } of Object.values(doc.runs)) {
        if (partner.ability === 'Clear') partner.ability = ability(typeOf(partner.species));
      }
      doc.version = 5;
      this.dirty = true;
    }
    if (doc.version < 6) {
      // Preserve existing claims, cooldowns and specimens, including partially
      // upgraded saves. Wildlife sightings never go into the hunt population.
      const known = new Set(doc.wilds.map((w) => w.id));
      doc.wilds.push(...wildlife().filter((w) => undergrowth.includes(w.species) && !known.has(w.id)));
      doc.version = 6;
      this.dirty = true;
    }
    if (doc.version < 7) {
      const known = new Set(doc.wilds.map((w) => w.id));
      doc.wilds.push(...wildlife().filter((w) => deepStrata.includes(w.species) && !known.has(w.id)));
      doc.version = 7;
      this.dirty = true;
    }
    if (doc.version < 8) {
      const known = new Set(doc.wilds.map((w) => w.id));
      doc.wilds.push(...wildlife().filter((w) => legendaryTitans.includes(w.species) && !known.has(w.id)));
      ensureLegendaryState(doc, this.t);
      doc.version = 8;
      this.dirty = true;
    }
    ensureLegendaryState(doc, this.t);
    if (recoverFiber(doc)) this.dirty = true;
    for (let area = 0; area < regions.length; area++) {
      const id = 'acid-' + area;
      if (doc.nodes.some((n) => n.id === id)) continue;
      const site = seep(area, doc.nodes);
      if (site) {
        doc.nodes.push(syncSeep({ id, kind: 'acid', area, ...site }));
        this.dirty = true;
      }
    }
    for (const w of doc.wilds) {
      // Earlier versions could leave a partially sealed animal without a paid jar.
      if (w.seals && !JAR_IDS.includes(w.jar)) w.seals = 0;
      if (!w.home) continue;
      const seed = w.epoch + w.id + w.cycle;
      w.specimen ??= individual(w.species, seed);
      // Recognize legacy residents without changing their measurements or markings.
      if (!w.specimen.code) {
        w.specimen.code = individual(w.species, seed).code;
        this.dirty = true;
      }
      // Upgrade existing claims once, retaining the fraction of health left.
      if (w.owner && doc.runs[w.owner]) matchPartner(w, doc.runs[w.owner].partner);
    }
    // Old trips and supplies may be behind the new rim or inside the den wall.
    // Keep valid swimmers in the water, and preserve IDs, claims and cooldowns.
    const unstick = (a, dry = false) => {
      if (!a) return;
      const stuck = dry ? blocked(a.x, a.z) : denBlocked(a.x, a.z) || rimDistance(a.x, a.z) < 0;
      if (!stuck) return;
      Object.assign(a, nearestGround(a.x, a.z));
      this.dirty = true;
    };
    for (const n of doc.nodes) {
      if (n.kind === 'acid' && (region(n.x, n.z) !== n.area || Math.hypot(n.x, n.z) < (n.area < 4 ? 320 : 480) || blocked(n.x, n.z, false, 1.04) || lavaDistance(n.x, n.z) < 2)) {
        Object.assign(n, seep(n.area, doc.nodes));
        this.dirty = true;
      }
      unstick(n, true);
      if (n.kind === 'acid') syncSeep(n);
      if (materials.includes(n.kind) && n.area !== region(n.x, n.z)) {
        n.area = region(n.x, n.z);
        this.dirty = true;
      }
    }
    for (const h of Object.values(doc.profiles)) unstick(h.waypoint);
    for (const w of doc.wilds) {
      unstick(w);
      unstick(w.home);
      unstick(w.dest);
      unstick(w.refuge);
    }
    this.sites = doc.nodes.filter((n) => n.kind === 'card');
    this.supplies = regions.map(() => []);
    for (const n of doc.nodes) if (materials.includes(n.kind)) this.supplies[n.area].push(n);
    for (const p of Object.values(doc.runs)) {
      unstick(p);
      unstick(p.partner);
      p.battery ??= lampSeconds;
      p.lamp ??= false;
      delete p.drill; // A restart cannot finish a timed exercise.
      p.input = p.observation = null;
      p.vx = p.vz = p.speed = 0;
      p.off ??= this.t + 20;
      p.partner.trait ??= individual(p.partner.species, p.partner.species + p.bornAt).trait;
      if (p.duel) this.endDuel(p, 'Duel interrupted.');
    }
  }
  // Share a front between all actors in the same habitat on this tick.
  // The meadow stays mild and the trees shelter the first stretch of trail.
  skyAt = ({ x, z }) => {
    const cover = habitat(x, z);
    if (cover.meadow >= .5) return this.campSky;
    const area = region(x, z);
    const sheltered = cover.jungle > .5;
    return this.fronts[area + (sheltered ? regions.length : 0)] ??= conditions(this.t, area, sheltered);
  };
  clock() {
    this.t = this.now() / 1000;
    this.sky = conditions(this.t);
    this.campSky = conditions(this.t, 'camp');
    this.fronts = [];
    const day = Math.floor(this.t / 30);
    if (this.checkDay !== day) {
      this.epoch = mineDay(this.t * 1000);
      this.checkDay = day;
      for (const [k, until] of Object.entries(this.doc.pairs)) if (until < this.t) delete this.doc.pairs[k];
    }
  }
  get players() {
    return this.doc.runs;
  }
  get wilds() {
    return this.doc.wilds;
  }
  profile(p) {
    return this.doc.profiles[p.id];
  }
  active(p) {
    return p && (this.online.has(p.id) || p.off > this.t);
  }
  dressMiner(p, locker) {
    this.minerLooks.set(p, fieldLook(locker, locker.saved));
  }
  connect(id, name, fighter, avatar, choices, equipment) {
    const d = this.doc;
    const occupied = Object.values(this.players).filter((p) => p.id !== id && this.active(p));
    const preferred = this.players[id]?.slot ?? d.profiles[id]?.site;
    const free = (_, i) => !occupied.some((p) => p.slot === i);
    const slot = plots[preferred] && free(null, preferred) ? preferred : plots.findIndex(free);
    if (slot < 0) return null;
    const p = (this.players[id] ??= enter(id, name, fighter, slot, this.t));
    p.combatFighter = fighter;
    this.dressMiner(p, lockerFor(id, avatar, choices));
    p.pickEquipment = equipment || p.pickEquipment || {};
    equipPick(p, p.pickEquipment);
    const h = (d.profiles[id] ??= home());
    // Restore the handoff for earlier journals that already filed three
    // reports but never brought an ordinary specimen across the ring.
    issueClearance(h, p);
    if (h.notebook && !h.countyCatch && !p.haul.some((c) => c.county)) p.guardian ??= this.countyHunt(p);
    if (h.burned) {
      p.burned = { at: h.burned.at, x: h.burned.x, z: h.burned.z };
      const spot = blocked(h.burned.x, h.burned.z, false, this.sky.sea) || deepWater(h.burned.x, h.burned.z, this.sky.sea)
        ? nearestGround(h.burned.x, h.burned.z, this.sky.sea)
        : { x: h.burned.x, z: h.burned.z };
      p.x = spot.x;
      p.z = spot.z;
      p.partner.x = spot.x;
      p.partner.z = spot.z;
      p.safe = inCamp(p);
      p.hp = Math.min(p.hp, 25);
      p.acid = null;
      p.running = false;
      p.sneaking = false;
      p.dodge = 0;
      p.healing = null;
      say(p, 'Still burned from the acid geyser. Crawl back to Nurse Hikari at camp to heal.', this.t);
    } else if (p.acid) say(p, 'First Acid in your pack. Take it to the Mine Cart by the lift to get paid.', this.t);
    else if (p.safe && h.acid) {
      say(p, 'First Acid at the cart ($' + drillArmValue(h.acid.value, h.acid.drill).toLocaleString('en-US') + '). Press E to load & send.', this.t);
    } else if (p.safe && !h.waypoint && !h.followCase && countyGuide(h, p)) {
      say(p, h.notebook ? 'The millipede is still guarding the survey stake.' : '63 million years earlier. The portal goes both ways. Follow the rails to the county lamp.', this.t);
    } else say(p, p.safe ? 'Back at camp.' : 'Your pack is still at risk.', this.t);
    h.site = p.slot = slot;
    p.off = null;
    p.input = null;
    this.lessons.disconnect(p);
    this.online.add(id);
    this.dirty = true;
    return p;
  }
  // Private quarry travels with the saved trip, never with the shared ecology.
  // Keep the same specimen through retreats, rescues and day changes.
  countyHunt(p) {
    const w = { id: 'county-' + p.id, species: 'arthropleura', cycle: 0, county: true };
    this.spawn(w);
    const a = individual(w.species, w.id);
    w.specimen = { ...a, scale: 140, cm: 409, grams: Math.round(a.grams * (409 / a.cm) ** 3), giant: false, mark: 'Ember rings' };
    w.level = 3;
    w.hp = w.maxHp = wildHealth(w);
    w.yaw = Math.PI;
    w.shiny = false;
    return w;
  }
  /** A trainer ambush drops the pick session; restore it so Find acid keeps working without rejoining. */
  ensurePick(p) {
    if (!acidWork(p)) equipPick(p, p.pickEquipment || {});
  }
  quarry(p, id) {
    return p.guardian && p.guardian.id === id ? p.guardian : this.wilds.find((a) => a.id === id);
  }
  disconnect(id) {
    this.online.delete(id);
    const p = this.players[id];
    if (!p) return;
    this.lessons.disconnect(p);
    dropPick(p);
    dropGoatLead(p);
    if (p.tree) {
      const spot = treeDescent(p, this.sky.sea);
      p.x = spot.x;
      p.z = spot.z;
      p.tree = null;
      p.altitude = 0;
    }
    p.input = p.observation = null;
    if (p.burned) {
      const h = this.profile(p);
      if (h) h.burned = { at: p.burned.at, x: p.x, z: p.z };
      p.healing = null;
    }
    p.off = this.t + 20;
    this.dirty = true;
    if (p.safe && !p.duel && !p.acid && !p.burned) this.leave(p);
  }
  leave(p, dead = false, cause = 'fall', attacker) {
    dropPick(p);
    if (p.tree) {
      p.tree = null;
      p.altitude = 0;
    }
    if (p.burned) {
      const h = this.profile(p);
      if (h) h.burned = { at: p.burned.at, x: p.x, z: p.z };
    }
    if (p.duel) this.endDuel(p, 'Duel interrupted.');
    this.drop(p, dead);
    if (dead && !p.safe) leaveSite(this.doc, p, 'miner', this.t, this.sky.sea);
    if (dead)
      this.doc.rescues[p.id] = {
        id: p.run,
        cause,
        attacker,
        lines: [
          'YOUR BUG DRAGGED YOU BACK THROUGH THE GATE. THANK IT.',
          {
            shark: 'THAT SHARK GOT YOUR BOOT. I TRUST YOU REMEMBER THE PRICE OF A BOOT.',
            lava: 'I CAN STILL SMELL YOUR SOLES MELTING.',
            venom: 'I ASKED WHAT BIT YOU. YOU SAID A COLOR.',
            bug: 'YOUR BUG BIT ME WHEN I TRIED TO BANDAGE YOU. GOOD BUG.',
          bunkmanji: 'A BOARD GAME DID THIS. I AM NOT WRITING THAT DOWN. FINISH IT.',
            dilophosaurus: 'YOU WERE SUPPOSED TO BRING IT BACK IN A CAN.',
            allosaurus: 'HE KNEW THE SHORTCUT. HE PUT IT IN.',
            herd: 'I HAVE RECEIVED A COMPLAINT FROM THE HERD.',
            rex: 'NEXT TIME YOU GET SPAT OUT, KEEP THE TOOTH.',
            raptor: 'THREE OF THEM SIGNED FOR ONE LUNCH. I’M LOOKING INTO IT.',
            spino: 'THEY PUMPED YOUR LUNGS. THE FISH MADE IT.',
          }[cause] || "I've had to fill this form out twice already.",
          p.haul.length || tally(p)
            ? 'Lost ' +
              [p.haul.map((c) => species[c.species].name).join(', '), tally(p)].filter(Boolean).join(' · ') +
              '. Your partner made it back.'
            : 'Your bug is fine. My desk ain’t.',
        ],
      };
    delete this.players[p.id];
    this.online.delete(p.id);
    this.dirty = true;
  }
  // Account deletion also applies to dormant trips and miners who left camp long ago.
  forget(id) {
    let changed = this.online.delete(id);
    if (this.players[id]) {
      this.leave(this.players[id]); // restore duel health or settle a contested claim
      changed = true;
    }
    for (const map of [this.doc.profiles, this.doc.rescues, this.doc.admissions]) {
      if (!map || !Object.hasOwn(map, id)) continue;
      delete map[id];
      changed = true;
    }
    for (const pair of Object.keys(this.doc.pairs)) {
      if (!pair.split(':').includes(id)) continue;
      delete this.doc.pairs[pair];
      changed = true;
    }
    // A pending invitation carries the sender's name even after a normal exit.
    for (const p of Object.values(this.players)) {
      if (p.invite?.id === id) {
        p.invite = null;
        changed = true;
      }
      if (p.partner.swing?.id === 'pet:' + id) {
        p.partner.swing = null;
        changed = true;
      }
    }
    for (const w of this.wilds) {
      if (w.aggro !== id) continue;
      w.aggro = w.aim = null;
      w.wind = 0;
      changed = true;
    }
    if (changed) this.dirty = true;
    return changed;
  }
  // Never expose a dead or absent creature as a new catch of the same identity.
  spawn(w) {
    const s = species[w.species];
    const seed = this.epoch + w.id + w.cycle;
    const rng = randomStream([...seed].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 16777619), 2166136261));
    // A new resident inherits an established den. Non-residents still
    // scatter around the region when their daily population turns over.
    const resident = w.home && (burrows(w.species) || temperament(w.species) === 'territorial');
    const at = w.county ? [burrow.x, burrow.z] : resident ? [w.home.x, w.home.z] : fixed[w.id] || herdSite(w);
    let home = at ? ground({ x: at[0], z: at[1] }) : spots(s.area, rng);
    // Keep marine creatures in the shallows and nest-builders on dry ground.
    if (!at) for (let i = 0; i < 30 && pond(home.x, home.z) !== (s.area % 4 === 2); i++) home = spots(s.area, rng);
    w.level = habitatLevel(s, home, rng());
    const hp = wildHealth(w);
    Object.assign(w, {
      ...home,
      home,
      refuge: null,
      hp,
      maxHp: hp,
      boot: w.id === 'hallucinochrysa-0',
      yaw: s.id === 'archaea' ? Math.PI : 0,
      epoch: this.epoch,
      shiny: isShinySeed(seed),
      specimen: individual(w.species, seed),
      seals: 0,
      jar: null,
      cooldown: this.t + 1,
      attack: 0,
      hurt: 0,
      wind: 0,
      ready: 0,
      exposed: 0,
      owner: null,
      contest: null,
      behavior: null,
      aim: null,
      aggro: null,
      spent: false,
      hidden: false,
      trail: [],
      dest: null,
      wanderAt: 0,
      restUntil: 0,
      rhythm: rng() * 30,
      ...(flightProfile(w.species) ? { altitude: flightProfile(w.species).cruise, bank: 0, climb: 0 } : {}),
      respawn: 0,
      phase: 0,
    });
  }
  retire(w) {
    this.reset(w);
    if (isLegendaryTitan(w.species)) {
      retireLegendary(this.doc, w, this.t);
      this.dirty = true;
      return;
    }
    const [lo, hi] = [
      [180, 360],
      [480, 900],
      [1200, 1800],
      [1200, 1800],
    ][species[w.species].rank];
    w.respawn = this.t + lo + Math.random() * (hi - lo);
    w.cycle++;
    w.hidden = true;
    this.dirty = true;
  }
  reset(w) {
    for (const p of Object.values(this.players))
      if (p.hunt === w.id) {
        p.hunt = null;
        p.target = null;
      }
    w.contest = null;
    w.owner = null;
    w.aggro = null;
    w.aim = null;
    w.wind = 0;
    w.hp = w.maxHp = wildHealth(w);
    w.ready = 0;
    w.seals = 0;
    w.jar = null;
    if (w.county || species[w.species].rank >= 2 || undergrowth.includes(w.species) || deepStrata.includes(w.species) || isLegendaryTitan(w.species)) {
      w.phase = w.exposed = w.attack = 0;
      if (w.species === 'gigatitan') w.altitude = undefined;
      w.trail = [];
    }
  }
  drop(p, dead = false) {
    const w = this.quarry(p, p.hunt);
    if (!w) return;
    // A partner attack resolves directly in stepMiner. A knockout here
    // was caused by wildlife, including venom from an earlier strike.
    if (w.contest) this.resolve(w, w.owner === p.id, dead || !p.partner.hp);
    else this.reset(w);
  }
  resolve(w, steal, wildlife = false) {
    const c = w.contest;
    if (!c) return;
    const winner = this.players[steal ? c.id : w.owner],
      loser = this.players[steal ? w.owner : c.id];
    // A dropped connection still has its ordinary exposure window. Expiry
    // isn't a voluntary retreat and gives the rival no credit for the hunt.
    if (steal && (wildlife || !loser || (loser.off != null && !this.active(loser)))) {
      const reason = wildlife ? 'Wildlife broke up the fight.' : 'The other miner disconnected.';
      if (winner) say(winner, reason + ' The bug is unclaimed.', this.t);
      this.reset(w);
      this.dirty = true;
      return;
    }
    if (loser) {
      loser.target = loser.hunt = null;
      say(loser, 'Lost the claim. Earlier catches are still yours.', this.t);
    }
    if (!this.active(winner) || !winner.partner.hp || !winner.hp || winner.safe || distance(winner, w) > 32) {
      this.reset(w);
      return;
    }
    addUnique(this.profile(winner).seen, w.species);
    if (steal) {
      const previousMax = w.maxHp;
      matchPartner(w, winner.partner);
      w.seals = 0;
      w.jar = null;
      // A stronger challenger cannot cash in a weaker partner's open seal.
      if (w.maxHp > previousMax && w.ready) {
        w.ready = w.exposed = 0;
        w.hp = Math.ceil(w.maxHp * 0.45);
        w.cooldown = this.t + 0.5;
      }
    }
    w.owner = winner.id;
    w.contest = null;
    w.aggro = winner.id;
    winner.target = w.id;
    say(winner, steal ? 'Claim stolen. Finish the hunt!' : 'Claim defended.', this.t);
    this.dirty = true;
  }
  contest(p, w) {
    const a = this.players[w.owner],
      t = this.t;
    if (isTunedAnomaly(w.species) && !this.profile(p).tuned) return;
    if (
      !a ||
      a === p ||
      w.spent ||
      p.hunt ||
      p.safe ||
      !this.online.has(a.id) ||
      !a.partner.hp ||
      distance(p, a) > 24 ||
      !clearLine(p, w, this.sky.sea)
    )
      return say(p, 'This hunt cannot be contested.', t);
    const pair = [a.id, p.id].sort().join(':');
    if (this.doc.pairs[pair] > t) return say(p, 'Give that miner ten minutes.', t);
    this.doc.pairs[pair] = t + 600;
    w.contest = { id: p.id, start: t + 3, end: t + 48 };
    w.spent = true;
    p.hunt = w.id;
    p.target = a.id;
    a.target = p.id;
    for (const q of [a, p]) say(q, 'Claim contested! Partners clash in 3 seconds.', t);
    this.dirty = true;
  }
  duel(p, q, accept) {
    if (
      !q ||
      q === p ||
      !this.online.has(q.id) ||
      ![p, q].every((a) => a.safe && !a.hunt && !a.duel && !a.drill && a.partner.hp > 0) ||
      distance(p, q) > 22
    )
      return;
    if (!accept) {
      if (p.timers.invite > this.t || q.invite) return say(p, 'Wait for a reply.', this.t);
      p.timers.invite = this.t + 20;
      q.invite = { id: p.id, name: p.name, until: this.t + 20 };
      say(p, 'Challenge sent.', this.t);
      return;
    }
    if (p.invite?.id !== q.id || p.invite.until < this.t) return;
    for (const a of [p, q]) {
      a.invite = null;
      a.duel = a.target = a === q ? p.id : q.id;
      a.end = this.t + 90;
      a.before = { hp: a.partner.hp, timers: a.timers };
      a.timers = {};
      a.partner.hp = a.partner.maxHp;
    }
  }
  endDuel(p, message) {
    const other = this.players[p.duel];
    for (const q of [p, other])
      if (q?.duel) {
        q.duel = q.target = null;
        q.partner.hp = q.before.hp;
        q.timers = q.before.timers;
        q.partner.guard = q.partner.skill = q.partner.attack = 0;
        q.before = null;
        say(q, message, this.t);
      }
  }
  jarStock(p) {
    const stock = { ...this.shop?.jarsByKind(p.id) };
    if (this.profile(p).clearance?.jar) stock.jar = (stock.jar || 0) + 1;
    // As in the mines, prefer Tupperware. Never auto-spend a trophy bag.
    const next = [p.jarChoice, 'jar', 'jar-mayo', 'jar-shopvac'].find((id) => stock[id] > 0);
    return { jarStock: stock, nextJar: next || null, jars: JAR_IDS.reduce((n, id) => n + (stock[id] || 0), 0) };
  }
  /** Drill Arm: a seep guard still posted within GUARD_THREAT_M of its seep threatens a bug drilling there alone. */
  seepGuarded(n) {
    for (const a of this.dinosaurs.visits.values()) {
      if (!a.guard || a.mode === 'leave') continue;
      for (const m of [a, ...(a.wings || a.herd || [])]) {
        if (m.dead || m.gone) continue;
        if (distance(m, n) <= GUARD_THREAT_M) return true;
      }
    }
    return false;
  }
  grappleMidBite(p) {
    for (const a of this.dinosaurs.visits.values()) {
      if (a.target === p && a.mode === 'bite') return true;
    }
    return false;
  }
  action(p, m) {
    if (!p || !m || typeof m !== 'object' || typeof m.act !== 'string') return;
    if ([m.id, m.kind, m.species].some((x) => x != null && typeof x !== 'string')) return;
    const t = this.t,
      b = p.partner,
      h = this.profile(p),
      timers = p.timers;
    const note = (text) => say(p, text, t);
    if (m.act === 'bunkmanjiHold') { // a menu is open in the browser: the curse waits
      (this.bunkMenus ??= new WeakMap()).set(p, t + 3);
      return;
    }
    if (p.trainerBattle) {
      const tb = p.trainerBattle;
      if (m.act === 'trainerBegin' && tb.phase === 'ambush') {
        tb.phase = 'active';
        this.dirty = true;
        return;
      }
      if (m.act === 'trainerMove' && tb.phase === 'active') {
        const res = stepTrainerMove(tb, m.moveId);
        if (!res) return;
        if (res.error) return note(res.error);
        const def = TRAINER_BY_ID[tb.trainerId];
        if (res.over) {
          if (res.winner === 0) {
            // Victory: mark defeated for the current Denver day, pay audited purse + un-faded XP + supplies.
            (h.trainers ??= {})[tb.trainerId] = mineDay(this.now());
            const remainRatio = res.S.maxHp[0] > 0 ? Math.max(0.05, res.S.hp[0] / res.S.maxHp[0]) : 1;
            p.partner.hp = Math.max(1, Math.min(p.partner.maxHp, Math.round(p.partner.maxHp * remainRatio)));
            const supplies = def.supplies || {};
            for (const [k, qty] of Object.entries(supplies)) {
              if (Object.hasOwn(h.stock, k)) h.stock[k] += qty;
            }
            const paid = this.rewardTrainer ? this.rewardTrainer(p.id, tb.id, def, p.bornAt) : {
              purse: def.purse,
              xp: def.xp,
              jars: def.jarCount || 0,
              jar: def.jar || null,
            };
            if (paid?.newLevel && paid.newLevel > p.partner.level) {
              p.partner.level = paid.newLevel;
              if (p.combatFighter) p.combatFighter.level = paid.newLevel;
            }
            tb.rewards = {
              purse: paid?.purse ?? def.purse,
              xp: paid?.xp ?? def.xp,
              jar: paid?.jar ?? def.jar ?? null,
              jars: paid?.jars ?? 0,
              supplies,
              newLevel: paid?.newLevel || p.partner.level,
            };
            note(`Defeated ${def.name}! +${tb.rewards.purse.toLocaleString('en-US')} · +${tb.rewards.xp} XP`);
          } else {
            // Defeat: partner faints, safely pull miner back to camp with grace cooldown so no soft-lock.
            p.partner.hp = 0;
            p.trainerGrace = { ...(p.trainerGrace || {}), [tb.trainerId]: t + LOSS_GRACE_SECONDS };
            this.drop(p);
            p.x = 0;
            p.z = 22;
            p.yaw = Math.PI;
            p.heading = Math.PI;
            p.speed = 0;
            p.safe = true;
            p.target = null;
            p.partner.x = 1.6;
            p.partner.z = 22;
            note(`Defeated by ${def.name}. Your partner fainted—pulled back to Camp.`);
          }
        }
        this.dirty = true;
        return;
      }
      if (m.act === 'trainerRelease' && safeTrainerBattleView(tb, t).broken) {
        p.trainerBattle = null;
        this.dirty = true;
        return;
      }
      if (m.act === 'trainerDone' && tb.phase === 'resolved') {
        p.trainerBattle = null;
        this.dirty = true;
        return;
      }
      // No fleeing, dodging, moving, or escaping while locked in a trainer battle!
      if (m.act === 'flee' || m.act === 'camp') note('Trainer battle—no escape!');
      return;
    }
    if (p.nuisanceEncounter) {
      if (m.act === 'campaignNuisanceResolve' && campaignAction(h, p, m, t, this.nuisanceDinos, note)) {
        this.dirty = true;
      }
      return;
    }
    if (
      (typeof m.act === 'string' && m.act.startsWith('campaign')) ||
      (m.act === 'use' && typeof m.id === 'string' && (m.id.startsWith('rune-') || m.id.startsWith('obj-')))
    ) {
      if (campaignAction(h, p, m, t, this.nuisanceDinos, note)) this.dirty = true;
      return;
    }
    if (m.act === 'bunkmanjiDig') {
      const { face } = bunkmanjiSpot13();
      if (!this.bunkmanji || p.safe || p.duel || !p.hp || distance(p, face) > DIG_REACH_13) return;
      const found = this.bunkmanji.view(p.id).found;
      this.bunkmanji.discover(p.id, '13');
      this.dirty = true;
      return found ? undefined : note('BUNKMANJI has appeared in your Games list. The curse has begun.');
    }
    if (m.act === 'lessons') {
      this.lessons.enable(p);
      this.lessons.check(p, h, t);
      return;
    }
    if (this.lessons.page(p) && m.act !== 'evacuate') {
      if (m.act === 'continue' && this.lessons.dismiss(p, h, m, t)) this.dirty = true;
      return;
    }
    if (this.lessons.clearing(h, p) && (
      ['scan', 'contest', 'bait'].includes(m.act) ||
      (['attack', 'inspect'].includes(m.act) && m.id !== p.guardian?.id)
    )) return;
    if (m.act === 'medic') {
      if (!p.safe || !inCamp(p) || p.duel || p.drill || p.hunt || p.target || !p.hp) return;
      if (p.burned) {
        if (distance(p, medic) > NURSE_REACH) return note('Crawl right up to Nurse Hikari’s tent to be treated.');
        if (!p.healing) {
          p.healing = { start: t, until: t + NURSE_HEAL_SECONDS };
          return note('Nurse Hikari is treating your acid burns…');
        }
        return;
      }
      if (p.hp === 100 && b.hp === b.maxHp) return note('Clean bill of health. No charge ♡');
      if (!h.campaign?.masterTimePunch && !this.payMedic?.(p.id)) return note('Treatment costs $' + medic.fee + '.');
      p.hp = 100;
      b.hp = b.maxHp;
      this.dirty = true;
      return note('Nurse Hikari · All patched up ♡');
    }
    if (m.act === 'lamp') {
      switchLamp(p, t, note);
      return;
    }
    if (m.act === 'move') {
      if (![m.x, m.z, m.yaw].every(Number.isFinite)) return;
      if (Math.hypot(m.x, m.z) > 0.05) p.inDialogueUntil = 0;
      const len = Math.max(1, Math.hypot(m.x, m.z));
      p.input = {
        sneak: m.sneak === true,
        run: m.run === true,
        x: m.x / len,
        z: m.z / len,
        yaw: m.yaw % (Math.PI * 2),
        until: t + 0.26,
      };
      return;
    }
    if (m.act === 'exit' && p.safe && p.acid) return note('Take your canister to the cart by the lift first.');
    if ((m.act === 'exit' && p.safe) || m.act === 'evacuate') return this.leave(p);
    if (p.burned) {
      if (m.act === 'climbTree') return note('Too burned to climb — crawl back to Nurse Hikari at camp.');
      if (m.act === 'throwRock') return note('Too burned to throw rocks — crawl back to Nurse Hikari at camp.');
      if (m.act === 'throwMeat' || m.act === 'takeGoat' || m.act === 'findGoats' || m.act === 'nextGoat') return note('Too burned to bother goats — crawl back to Nurse Hikari at camp.');
      if (m.act === 'grapple') return note('Too burned to grapple — crawl back to Nurse Hikari at camp.');
      if (m.act === 'mine' || m.act === 'findAcid' || m.act === 'nextAcid' || m.act === 'load' || m.act === 'ship' || m.act === 'use') {
        return note('You’re burned — crawl back to Nurse Hikari at camp first.');
      }
      return;
    }
    if (m.act === 'climbTree') {
      if (p.tree) return climbDown(p, t, this.sky.sea, note);
      dropPick(p);
      if (startClimb(p, t, this.sky.sea, note)) {
        delete acidWork(p)?.target; dropGoatLead(p);
        this.dirty = true;
      }
      return;
    }
    if (m.act === 'climbDown') {
      if (climbDown(p, t, this.sky.sea, note)) this.dirty = true;
      return;
    }
    if (m.act === 'grapple') {
      if (startGrapple(p, h, m, t, this.sky.sea, note, this.grappleMidBite(p))) {
        dropPick(p);
        delete acidWork(p)?.target; dropGoatLead(p);
        this.dirty = true;
      }
      return;
    }
    if (m.act === 'pickupRocks') {
      if (pickupRockPile(p, h, t, note)) this.dirty = true;
      return;
    }
    if (m.act === 'findGoats' || m.act === 'nextGoat') {
      // Asking the bug for goats calls off an acid search, and the other way round.
      if (m.act === 'findGoats' || goatLead(p)) delete acidWork(p)?.target;
      findGoats(p, this.goats, note, { next: m.act === 'nextGoat' });
      return;
    }
    if (m.act === 'takeGoat') {
      if (takeGoat(p, h, this.goats, t, note)) this.dirty = true;
      return;
    }
    if (m.act === 'throwMeat') {
      const piece = throwMeat(p, h, m, t, this.sky.sea, this.goats.meat, note, this.meatSerial);
      if (piece) {
        this.dirty = true;
      }
      return;
    }
    if (m.act === 'throwRock') {
      const rock = throwRock(p, h, m, t, this.sky.sea, stealthStats(h?.campaign), this.thrownRocks, note, this.rockSerial);
      if (rock) {
        if (typeof m._testRoll === 'number') rock._testRoll = m._testRoll;
        this.dirty = true;
      }
      return;
    }
    if (inTree(p)) {
      if (m.act === 'mine' || m.act === 'findAcid' || m.act === 'nextAcid' || m.act === 'use' || m.act === 'load' || m.act === 'ship') {
        return note('Climb down before mining or interacting.');
      }
      return;
    }
    if (m.act === 'findAcid' || m.act === 'nextAcid' || m.act === 'mine') this.ensurePick(p);
    if (m.act === 'findAcid') {
      dropGoatLead(p);
      return findAcid(p, h, this.doc.nodes, t, this.sky.sea, note);
    }
    if (m.act === 'nextAcid') {
      dropGoatLead(p);
      return nextAcid(p, h, this.doc.nodes, t, this.sky.sea, note);
    }
    if (m.act === 'acidLesson') {
      const next = m.skip === true ? 3 : Number.isInteger(m.step) ? Math.max(0, Math.min(3, m.step)) : null;
      if (next != null && next > (h.acidLessons || 0)) {
        h.acidLessons = next;
        this.dirty = true;
      }
      return;
    }
    if (m.act === 'mine') {
      if (this.dinosaurs.hunting(p)) return;
      const node = this.doc.nodes.find(n => n.id === m.id && n.kind === 'acid');
      return swingPick(p, h, node, t, this.sky.sea);
    }
    if (m.act === 'stopMining') return lowerPick(p, t);
    if (['waypoint', 'casefile', 'pin', 'survey', 'recall'].includes(m.act)) { delete acidWork(p)?.target; dropGoatLead(p); }
    // A second tap can arrive while the previous prompt is still on screen.
    if (m.cueAt != null && m.cueAt !== p.drill?.at) return;
    if (practiceAction(h, p, m, t, note) || dressingAction(h, p, m, t, note)) {
      this.dirty = true;
      return;
    }
    if (traceAction(h, p, m, this.sky, note) || caseAction(h, p, m, this.sky, note) || campAction(h, p, m, t, note)) {
      if (m.act === 'casefile' && m.follow) h.waypoint = null;
      this.dirty = true;
      return;
    }
    if (diveAction(p, h, m, note)) {
      this.dirty = true;
      return;
    }
    if (m.act === 'dodge' && !(timers.dodge > t)) {
      const threat = p.hunt && this.quarry(p, p.hunt);
      if (threat?.owner === p.id && threat.aim && insideStrike(threat.aim, p))
        p.evaded = { id: threat.id, at: threat.at };
      p.dodge = 0.32;
      timers.dodge = t + 1.45;
      if (p.input && p.input.until >= t && Math.hypot(p.input.x, p.input.z) > 0.1) p.dash = point(p.input);
      else {
        p.dash = { x: Math.sin(p.yaw), z: -Math.cos(p.yaw) };
        if (this.dinosaurs.hunting(p)) {
          for (const angle of [Math.PI / 2, -Math.PI / 2, Math.PI, 0]) {
            const x = Math.sin(p.yaw + angle),
              z = -Math.cos(p.yaw + angle);
            if (
              [1, 2, 3, 4, 5].some(
                (d) =>
                  hitsBody(contacts.get(p), p.x + x * d, p.z + z * d) ||
                  blocked(p.x + x * d, p.z + z * d, true, this.sky.sea)
              )
            )
              continue;
            p.dash = { x, z };
            break;
          }
        }
      }
      return;
    }
    if (m.act === 'chooseJar') {
      if (m.kind === '') delete p.jarChoice;
      else if (JAR_IDS.includes(m.kind) && this.jarStock(p).jarStock[m.kind]) p.jarChoice = m.kind;
      return;
    }
    if (m.act === 'inspect') {
      const wild = this.quarry(p, m.id);
      if (!wild || wild.hidden || !wild.hp || (isTunedAnomaly(wild.species) && !h.tuned) || !inspectable(p, wild, this.sky.sea)) return;
      if (rememberSpecimen(h, wild)) this.dirty = true;
      if (!h.seen.includes(wild.species)) {
        h.seen.push(wild.species);
        this.dirty = true;
      }
      return;
    }
    if (m.act === 'survey') {
      if (!Number.isInteger(m.area) || m.area < 0 || m.area >= regions.length || h.reports.includes(m.area)) return;
      h.followCase = false;
      h.waypoint = h.pin = null;
      h.route = h.route === m.area ? null : m.area;
      this.dirty = true;
      return note(h.route == null ? 'Survey paused.' : 'Survey · ' + regions[m.area]);
    }
    if (m.act === 'pin') {
      if (m.species !== '' && (!Object.hasOwn(species, m.species) || (isTunedAnomaly(m.species) && !h.tuned)))
        return;
      h.followCase = false;
      h.waypoint = h.route = null;
      h.pin = m.species || null;
      this.dirty = true;
      return note(h.pin ? 'Tracking ' + species[h.pin].name : 'Trail cleared.');
    }
    if (p.swimming && ['attack', 'contest', 'use', 'capture', 'tag', 'bait'].includes(m.act))
      return note('Swim to the shallows first.');
    if ((m.act === 'attack' || m.act === 'contest') && this.dinosaurs.hunting(p))
      return note('Lose the predator first!');
    if (!b.hp) return note('Carry your partner home.');
    if (timers.clamp > t && ['guard', 'recall', 'attack', 'skill'].includes(m.act))
      return note('Partner caught in the clamp · Keep moving!');
    const q = Object.hasOwn(this.players, m.id) ? this.players[m.id] : null;
    if (m.act === 'duel' || m.act === 'accept') return this.duel(p, q, m.act === 'accept');
    if (m.act === 'decline') {
      p.invite = null;
      return;
    }
    if (m.act === 'yield' && p.duel) return this.endDuel(p, p.name + ' yielded.');
    const w = this.quarry(p, p.hunt);
    if (m.act === 'bait') {
      if (p.safe || inCamp(p) || p.target || p.hunt || p.duel || blocked(p.x, p.z, false, this.sky.sea))
        return note('Place bait on open ground before a hunt.');
      if (p.lure?.until > t) return note('Your last bait is still out.');
      if (!Object.hasOwn(recipes, m.kind)) return;
      const ingredients = recipes[m.kind];
      if (ingredients.some((k) => !(p.items[k] >= 1))) return note('Gather both ingredients on this trip.');
      for (const k of ingredients) p.items[k]--;
      p.lure = { id: 'bait-' + randomUUID(), kind: 'bait', bait: m.kind, ...point(p), until: t + lureSeconds };
      this.dirty = true;
      return note('Bait set · Sneak back a few steps and watch.');
    }
    if (m.act === 'guard' && !(timers.guard > t)) {
      signal(b, 'guard');
      b.guard = 2;
      timers.guard = t + 7;
      return;
    }
    if (m.act === 'recall') {
      if (w?.owner === p.id && w.aim && insideStrike(w.aim, b))
        p.recalled = { id: w.id, at: w.at };
      signal(b, 'recall');
      b.called = t + 5;
      p.restAt = t;
      p.target = null;
      return;
    }
    if (m.act === 'attack') {
      if (p.duel) {
        signal(b, 'attack');
        p.target = p.duel;
        return;
      }
      if (w?.contest) {
        signal(b, 'attack');
        p.target = w.owner === p.id ? w.contest.id : w.owner;
        return;
      }
      const a = this.quarry(p, m.id);
      if (a && isTunedAnomaly(a.species) && !h.tuned) return;
      if (a?.altitude && deepWater(a.x, a.z, this.sky.sea)) return note('Wait for it to cross the bank.');
      if (!a || a.hidden || !a.hp || p.safe || distance(p, a) > 21 || !clearLine(p, a, this.sky.sea))
        return note('Move within 21 m with a clear path.');
      if (a.county && p.haul.length) return note('Bank your haul first.');
      if (w && w !== a) return note('Finish this hunt or walk away.');
      if (a.owner && a.owner !== p.id) return note('Already claimed. Choose Contest.');
      signal(b, 'attack');
      p.target = a.id;
      return;
    }
    if (m.act === 'contest' && !p.duel) {
      const a = this.wilds.find((a) => a.id === m.id && a.owner && !a.hidden);
      if (a && distance(p, a) <= 19) return this.contest(p, a);
      return note('Get closer to the hunt.');
    }
    if (m.act === 'skill' && p.target && !(timers.skill > t)) {
      signal(b, 'skill');
      b.skill = 3;
      timers.skill = t + 6;
      timers.hit = 0;
      return;
    }
    if (p.duel) return;
    if ((m.act === 'capture' || m.act === 'tag') && w && w.owner === p.id) {
      if (m.id != null && m.id !== w.id) return;
      const id = w.species;
      const tag = m.act === 'tag';
      if (w.county && (tag || !h.notebook || h.countyCatch || p.haul.length))
        return note(p.haul.length ? 'Bank your haul first.' : 'Use the county jar on green.');
      if (tag && w.seals) return note('Finish sealing or walk away.');
      if (!tag) {
        // A paid seal from an older journal can finish under its original terms.
        const reason = !w.county && !(w.seals && w.jar) && requirement(h, p, id);
        if (reason) return note(reason);
        if (p.haul.length >= capacity(h.tier)) return note('Pack full. Return to camp.');
      }
      if (w.contest && t >= w.contest.start) return note('Defend your claim first.');
      if (distance(p, w) > 7 || !clearLine(p, w, this.sky.sea)) return note('Get within 7 m with a clear path.');
      if (!w.ready) return note('Break its defense first.');
      if (w.altitude > 0.15) return note('Wait for it to land.');
      // An attempt begins at the first legal press, before timing is judged.
      // The same jar holds every band until this attempt breaks or succeeds.
      if (!tag && !w.county && !(w.seals && w.jar)) {
        const { nextJar, jars } = this.jarStock(p);
        if (!nextJar) return note(jars ? 'Choose the Velvet Bag in Log.' : 'No jars. Stock up at the General Store.');
        if (m.jar != null && m.jar !== nextJar) return note('Jar changed. Check the Log.');
        // Spend the complimentary Tupperware first. It checkpoints with
        // this attempt, without creating a second receipt in the shop.
        if (nextJar === 'jar' && h.clearance?.jar) h.clearance.jar = false;
        else {
          const receipt = randomUUID();
          if (!this.shop.takeJar(p.id, { valley: receipt }, nextJar)) return note('No jars. Stock up at the General Store.');
          h.lastJar = receipt;
        }
        w.jar = nextJar;
        if (JAR_TIERS[nextJar].master) delete p.jarChoice;
        this.dirty = true;
      }
      // Seal on the middle of the pulse. Allow bounded client phase so latency
      // doesn't turn an on-screen green hit into a miss.
      const phase = resolveSealPhase((w.window - w.ready) % PULSE_PERIOD, m.phase);
      if ((tag || !JAR_TIERS[w.jar]?.master) && Math.abs(phase - PULSE_CENTER) > sealWidth(id, h.tier, h, tag ? null : w.jar)) {
        this.dirty = true;
        w.seals = 0;
        w.jar = null;
        w.ready = 0;
        w.exposed = 0;
        w.hp = Math.ceil(w.maxHp * 0.45);
        w.cooldown = t + 0.5;
        const off = phase - PULSE_CENTER;
        const why = off < 0 ? ' Too early.' : ' Too late.';
        return note('Missed the seal.' + why + ' It’s getting up!');
      }
      if (tag) {
        const fresh = !h.tagged.includes(id);
        if (fresh) h.tagged.push(id);
        this.reset(w);
        w.cooldown = t + 5;
        this.dirty = true;
        return note((fresh ? 'Tagged ' + species[id].name : 'Already tagged') + ' · Released. No jar used.');
      }
      const total = sealsNeeded(id);
      w.seals = (w.seals || 0) + 1;
      if (w.seals < total) {
        // Each securing band enrages the animal. Survive another attack and
        // break its guard again. Repeated presses cannot add another band.
        w.ready = w.exposed = 0;
        w.hp = Math.ceil(w.maxHp * (w.jar === 'jar-shopvac' ? 0.32 : 0.47));
        w.cooldown = t + 0.32;
        this.dirty = true;
        return note('Seal ' + w.seals + '/' + total + ' · dodge the counter!');
      }
      b.joyUntil = t + 3;
      const caughtEntry = {
        specimen: provenance(w, p, t),
        species: w.species,
        shiny: w.shiny,
        level: catchLevel(w, b),
        id: randomUUID(),
      };
      if (w.county) {
        p.haul.push({ ...caughtEntry, county: true });
        this.reset(w);
        delete p.guardian;
        this.dirty = true;
        return note('County specimen sealed! Cross the gold ring to keep it.');
      }
      p.haul.push(caughtEntry);
      this.retire(w);
      return note('Caught ' + species[w.species].name + '! Walk it home. Running rattles the jar.');
    }
    if (m.act === 'scan' && !(timers.scan > t)) {
      const ash = this.skyAt(p).volcanic > 0.34;
      const rank = trained(h, p);
      signal(b, 'scan');
      p.scan = t + (b.ability === 'Glow' ? 22 : 13) + (ash ? 8 : 0) + (p.meal > t ? 6 : 0) + (rank >= 2 ? 3 : 0);
      timers.scan = t + (rank >= 3 ? 20 : 24);
      return note(ash ? 'Fresh ash holds the tracks for 8s longer.' : b.ability + ' · follow the tracks.');
    }
    if (m.act === 'use' && !p.safe && !p.hunt) {
      if (m.id === inspector.id) {
        if (h.notebook || p.target || this.dinosaurs.hunting(p) || distance(p, inspector) > 5 ||
            !clearLine(p, inspector, this.sky.sea)) return;
        h.notebook = true;
        if (h.waypoint && distance(h.waypoint, inspector) <= 8) h.waypoint = null;
        p.guardian = this.countyHunt(p);
        this.lessons.check(p, h, t);
        this.dirty = true;
        return note('Notebook saved · Log → Inspector’s notebook');
      }
      const keepsake = this.den.inspect(p, h, m.id, t);
      if (keepsake) {
        this.dirty = true;
        return note(keepsake);
      }
      const sign = nextSign(h, p, this.wilds, this.sky.sea);
      const n = sign && sign.id === m.id ? sign : this.doc.nodes.find((n) => n.id === m.id);
      if (!n || distance(p, n) > 5) return;
      if (deepWater(n.x, n.z, this.sky.sea)) return note('Underwater. Try again at low tide.');
      if (!clearLine(p, n, this.sky.sea)) return;
      if (n.kind === 'acid') {
        // A tap from an older client cannot instantly take a shared site.
        return note('Hold your pick on the seep to mine First Acid.');
      } else if (n.kind === 'sign') {
        const id = n.speciesId;
        h.trails[id] = (h.trails[id] || 0) + 1;
        note(species[id].name + ' · Sign ' + h.trails[id] + '/' + signsNeeded(id) + ' · ' + tip(id));
      } else if (n.kind === 'chair') {
        if (!completed(h.book, originalBook))
          return note('Reserved for the inspector. Bring home the original 33 first.');
        h.inspector = true;
        note('Report filed · 33 witnesses. Read the Inspector’s report in the log.');
      } else if (n.kind === 'card') {
        if (h.cards.includes(n.area)) return;
        addUnique(h.cards, n.area);
        note(cards[n.area]);
      } else if (n.kind === 'relic') {
        if (h.tier < 4) return note('Tune this crystal with a tier IV receiver.');
        h.tuned = true;
        note('Receiver tuned. Watch Red Gorge for an eclipse or a crystal flare.');
      } else if (materials.includes(n.kind) && !(n.until > t)) {
        n.until = t + 120;
        addUnique((p.samples ??= []), region(n.x, n.z));
        p.items[n.kind] += 2;
        note('+2 ' + n.kind + ' · unsecured');
      }
      this.dirty = true;
      return;
    }
    if (!p.safe) return;
    if (m.act === 'load' || m.act === 'ship' || (m.act === 'use' && m.id === acidCart.id)) {
      if (p.duel || p.hunt || !atCart(p)) return;
      if (!h.acid) return note('“Green seeps past camp. Don’t put the can on my desk.” — Foreman');
      if (m.act === 'load' && !h.acid.loaded) {
        h.acid.loaded = true;
        this.dirty = true;
        return note('Canister latched. Send the cart through the lift.');
      }
      if ((m.act === 'ship' || m.act === 'use') && this.ship) {
        h.acid.loaded = true;
        const paid = this.ship(p.id, h.acid);
        h.lastShipment = paid;
        delete h.acid;
        this.dirty = true;
        return note('+$' + paid.value.toLocaleString('en-US') + ' banked · First Acid sent');
      }
      return;
    }
    if (m.act === 'sift' && this.sift && !(p.fossilAt > t)) {
      const result = this.sift(p.id);
      p.fossilAt = result.next / 1000;
      return note(result.text);
    }
    if (m.act === 'upgrade') {
      const reason = missing(h);
      if (reason) return note(reason);
      const u = upgrades[h.tier++];
      materials.forEach((key, i) => (h.stock[key] -= u.cost[i]));
      note(u.name + ' built!');
      this.dirty = true;
    }
    if (m.act === 'display' && h.book.includes(m.species)) {
      h.display = m.species;
      this.dirty = true;
    }
    if (m.act === 'remove' && Number.isInteger(m.index) && m.index > 0 && m.index < h.layout.length) {
      const [piece] = h.layout.splice(m.index, 1);
      h.stock.wood += furniture[piece.kind][2];
      this.dirty = true;
    }
    if (m.act === 'build' && Object.hasOwn(furniture, m.kind) && [m.x, m.z, m.yaw].every(Number.isFinite)) {
      const [tier, r, cost] = furniture[m.kind];
      if (m.kind === 'pen' && !h.book.length && h.tier < 3) return note('Bring home a live catch first.');
      if (h.tier < tier || h.stock.wood < cost || m.kind === 'tent' || h.layout.length >= 32)
        return note('Check wood, tier and plot space.');
      if (
        Math.max(Math.abs(m.x), Math.abs(m.z)) + r > 14 ||
        h.layout.some((o) => distance(o, m) < r + furniture[o.kind][1])
      )
        return note('Leave some room between pieces.');
      h.stock.wood -= cost;
      h.layout.push({ kind: m.kind, x: m.x, z: m.z, yaw: m.yaw % (2 * Math.PI) });
      this.dirty = true;
    }
  }
  stepMiner(p) {
    const b = p.partner,
      t = this.t,
      h = this.profile(p);
    if (p.trainerBattle && safeTrainerBattleView(p.trainerBattle, this.t).broken) {
      // Unplayable saved battle: release the miner instead of freezing them.
      p.trainerBattle = null;
      this.dirty = true;
      say(p, 'The trainer lost interest and wandered off.', t);
    }
    if (p.nuisanceEncounter) {
      p.input = null;
      p.speed = 0;
      return;
    }
    if (p.trainerBattle) {
      p.input = null;
      p.speed = 0;
      p.running = false;
      p.dodge = 0;
      b.swing = null;
      if (p.trainerBattle.phase === 'ambush' && t >= p.trainerBattle.ambushUntil) {
        p.trainerBattle.phase = 'active';
        this.dirty = true;
      }
      return;
    }
    if (p.drill && (p.drill.until < t || !p.safe || p.speed > 0.1 || p.duel)) {
      endPractice(p, (text) => say(p, text, t), p.drill.until < t ? 'Too late. Try again at camp.' : 'Practice stopped.');
    }
    if (b.command && (b.commandLeft -= STEP) <= 0) {
      delete b.command;
      delete b.commandLeft;
    }
    if (p.lure && p.lure.until <= t) p.lure = null;
    if (p.safe) p.poison = 0;
    // A rising tide can still carry a stationary wader to safety. A miner
    // who has started swimming owns the crossing, including on reconnect.
    const swimming = p.swimming;
    if (!swimming && beach(p, this.sky.sea)) {
      this.swept.add(p);
      if (!(p.shoreHint > t)) say(p, 'Swept to the bank. Take the pale blue crossing.', t);
      p.shoreHint = t + 6;
    }
    if ((!swimming && !b.swimming) || p.target) beach(b, this.sky.sea);
    if (p.lure) beach(p.lure, this.sky.sea);
    const rough = this.sky.surge > 0 || this.skyAt(p).weather === 'storm';
    const chased = this.dinosaurs.hunting(p);
    ensureRockState(h, t);
    stride(p, t, rough, this.sky.sea, chased, stealthStats(h.campaign).sneakSpeedMult);
    stepPlayerTree(p, t, this.sky.sea, (text) => say(p, text, t));
    diveStep(p, h, STEP);
    burnMiner(p, t);
    if (!p.hp) return this.leave(p, true, 'lava');
    if (
      p.gesture &&
      (p.speed > 0.1 || p.duel || !inCamp(p) || p.dodge > 0 || (p.gesture === 'wave' && p.waveUntil <= t))
    )
      p.gesture = null;
    for (const a of [p, b])
      for (const k of ['hurt', 'attack', 'guard', 'skill', 'dodge']) if (a[k] > 0) a[k] = Math.max(0, a[k] - STEP);
    if (p.invite?.until < t) p.invite = null;
    if (p.duel) {
      const other = this.players[p.duel];
      if (!other || !this.active(other) || !inCamp(p) || distance(p, other) > 32 || p.end < t)
        this.endDuel(p, 'Duel ended.');
    }
    if (inCamp(p)) {
      if (!p.safe) {
        this.drop(p);
        let receipt = 'Back at camp.';
        if (p.haul.length || Object.values(p.items).some(Boolean)) {
          receipt = this.bank(p);
          if (p.haul.some((c) => c.county)) h.countyCatch = h.book.length ? 'extra' : 'first';
          if (h.clearance && p.haul.some((c) => !c.county)) h.clearance.guiding = false;
          // Catches and supplies still bank at camp. The canister stays
          // in the pack until the miner carries it up to the actual cart.
          logReturn(h, p.acid ? { ...p, acid: null } : p, t, receipt);
          if (p.acid) p.acid.suppliesAt = t;
          for (const catchOf of p.haul) {
            addUnique(h.book, catchOf.species);
            if (catchOf.species === h.pin) h.pin = null;
          }
          for (const key of materials) h.stock[key] += p.items[key];
          p.items = bag();
          p.haul = [];
          p.run = randomUUID();
        }
        if (p.acid) receipt += ' Take the canister to the Mine Cart by the lift to get paid.';
        const filed = fileReports(h, p);
        if (filed && h.lastTrip?.at === t) h.lastTrip.filed = filed;
        say(p, filed ? receipt.replace(/\.$/, '') + ' · ' + (filed === 1 ? 'Survey filed' : filed + ' surveys filed') : receipt, t);
        p.lure = null;
        p.safe = true;
        p.target = null;
        this.dirty = true;
      }
      if (p.acid && !h.acid && atCart(p)) {
        const { suppliesAt, ...cargo } = p.acid;
        const receipt = 'First Acid at the cart. Press E to load & send ($' + drillArmValue(cargo.value, cargo.drill).toLocaleString('en-US') + ').';
        if (suppliesAt != null && h.lastTrip?.at === suppliesAt) {
          h.lastTrip.supplies = [h.lastTrip.supplies, 'First Acid'].filter(Boolean).join(' · ');
          h.lastTrip.receipt += ' ' + receipt;
        } else logReturn(h, p, t, receipt);
        h.acid = { ...cargo, id: randomUUID(), loaded: false };
        delete p.acid;
        say(p, receipt, t);
        this.dirty = true;
      }
    } else {
      p.safe = false;
      const area = region(p.x, p.z);
      if (!h.areas.includes(area)) {
        h.areas.push(area);
        this.dirty = true;
      }
    }
    const lampNotice = drainLamp(p, STEP);
    if (lampNotice) say(p, lampNotice, t);
    if (p.swimming && (!swimming || p.hunt || p.target)) {
      // Choosing to swim is a retreat, just like running out of range.
      this.drop(p);
      p.target = b.swing = null;
      say(p, 'Swimming · Watch for fins. Dodge to surge ahead.', t);
    }
    if (sharkPass(p, t, this.sky.sea)) {
      this.dirty = true;
      if (!p.hp) return this.leave(p, true, 'shark');
      say(p, 'Cladoselache bite · −28 HP. Swim for the shallows!', t);
    }
    if (p.burned) {
      const moved = Math.hypot(p.x - p.burned.x, p.z - p.burned.z);
      p.burned.x = p.x;
      p.burned.z = p.z;
      h.burned = { at: p.burned.at, x: p.x, z: p.z };
      if (moved >= 1) this.dirty = true;
      if (inCamp(p) && distance(p, medic) <= NURSE_REACH) {
        if (!p.healing) {
          p.healing = { start: t, until: t + NURSE_HEAL_SECONDS };
          say(p, 'Nurse Hikari is treating your acid burns…', t);
        } else if (t >= p.healing.until) {
          delete p.burned;
          delete h.burned;
          delete p.healing;
          p.hp = 100;
          b.hp = b.maxHp;
          this.dirty = true;
          say(p, 'Nurse Hikari · Acid burns treated! Good as new ♡', t);
        }
      } else if (p.healing) {
        delete p.healing;
      }
    }
    const cutResult = stepCut(p, h, t, this.sky.sea, STEP, chased, text => say(p, text, t), this.geyserRng, (n) => this.seepGuarded(n));
    if (cutResult) {
      const { node: mined, geyser } = cutResult;
      const originX = mined.x, originZ = mined.z;
      // Relocate and bank the shared cooldown in the same save as the
      // miner's pack. Another cut here can no longer claim this canister.
      Object.assign(mined, seep(mined.area, this.doc.nodes), { until: t + SEEP_COOLDOWN_S });
      syncSeep(mined);
      this.dirty = true;
      if (geyser && cutResult.byBug && distance(p, { x: originX, z: originZ }) > SEEP_REACH + 2) {
        // The bug was drilling alone: the geyser catches the bug, not the miner who walked off.
        p.acid = null;
        b.hp = 0;
        say(p, 'ACID GEYSER! It blew while ' + b.name + ' was drilling alone. Your bug is knocked out — carry it back to camp.', t);
      } else if (geyser) {
        p.acid = null;
        p.burned = { at: t, x: p.x, z: p.z };
        h.burned = { at: t, x: p.x, z: p.z };
        p.hp = Math.min(p.hp, 25);
        p.hurt = 1.2;
        p.dodge = 0;
        p.running = false;
        p.sneaking = false;
        p.healing = null;
        this.geysers.push({ id: 'geyser-' + mined.id + '-' + Math.round(t * 10), x: originX, z: originZ, at: t, until: t + 5.5 });
        say(p, 'ACID GEYSER! You’re burned — crawl back to Nurse Hikari at camp to heal.', t);
      } else {
        if (cutResult.byBug) say(p, b.name + ' finished the seep! First Acid · $' + drillArmValue(p.acid.value, p.acid.drill).toLocaleString('en-US') + ' is in your pack. Heavy canister — predators will hear you.', t);
        else say(p, 'First Acid · $' + drillArmValue(p.acid.value, p.acid.drill).toLocaleString('en-US') + ' at risk. Heavy canister — predators will hear you.', t);
      }
    }
    if (!b.hp) {
      b.swimming = false;
      Object.assign(b, point(p));
      p.target = null;
      return;
    }
    const w = this.quarry(p, p.hunt);
    if (p.timers.clamp > t && w?.species === 'sirenobethylus' && !w.contest) {
      b.swing = null;
      return;
    }
    delete p.timers.clamp;
    const opponent = this.players[p.target];
    let target;
    if (p.duel || w?.contest) {
      if (p.target && (p.duel || t >= w.contest.start) && opponent?.partner.hp) target = opponent.partner;
    } else if (p.target) {
      const a = this.quarry(p, p.target);
      if (!a || a.hidden || (a.owner && a.owner !== p.id) || distance(a, p) > 27 || p.safe) p.target = null;
      else if (a.altitude && deepWater(a.x, a.z, this.sky.sea)) {
        p.target = null;
        say(p, 'Over deep water. Wait for it to cross the bank.', t);
      } else if (!a.ready) target = a;
    }
    b.behavior = undefined;
    if (inTree(p)) {
      // Partner tucks into the branches right beside the perched miner.
      const side = (p.yaw || 0) + Math.PI / 2;
      b.x = p.x + Math.sin(side) * 0.85;
      b.z = p.z - Math.cos(side) * 0.85;
      b.yaw = p.yaw;
      b.altitude = Math.max(0, (p.altitude || 0) - 0.35);
      b.swing = null;
      b.swimming = false;
      return;
    }
    if (b.altitude && b.type !== 'flier') b.altitude = 0;
    if (!target) {
      b.swing = null;
      const heading = p.heading ?? p.yaw;
      // Lead the follow point by a fraction of a stride. Otherwise proportional
      // steering leaves the partner several metres behind and off camera at a run.
      const behind = 0.54 - Math.min(10.5, p.speed) * 0.18;
      const dest = bugDrillSpot(p) || this.dinosaurs.companion(p, t, this.sky.sea) || (this.dinosaurs.hunting(p) ? {
        x: p.x + 0.97 * Math.cos(heading), z: p.z + 0.97 * Math.sin(heading),
      } : p.drill ? {
        x: p.x + 2.8 * Math.sin(p.yaw) + 1.2 * Math.cos(p.yaw),
        z: p.z - 2.8 * Math.cos(p.yaw) + 1.2 * Math.sin(p.yaw),
        look: p,
      } : leadToGoat(p, this.goats, this.sky.sea) || leadToAcid(p, this.sky.sea) || !p.swimming && !this.lessons.clearing(h, p) && companion(p, h, this.wilds, t, () => {
        const site = caseSites(h)[0];
        return site && distance(p, site) < 15 ? site : nextSign(h, p, this.wilds, this.sky.sea);
      }) || {
        x: p.x + 1.72 * Math.cos(heading) - behind * Math.sin(heading),
        z: p.z + 1.72 * Math.sin(heading) + behind * Math.cos(heading),
      });
      const goal = blocked(dest.x, dest.z, p.swimming, this.sky.sea) ? p : dest;
      const gap = distance(b, goal);
      const recall = !p.duel && !w?.contest && b.called > t && trained(h, p) > 0 ? 3 : 0;
      const speed = Math.min(Math.max(b.speed + 2 + recall, p.speed + 1.5), gap * 4.2);
      walk(b, goal, speed, goal === p ? 1.1 : 0.28, this.sky.sea, p.swimming || b.swimming, gap > 2.4 || p.running ? null : follow);
      if (gap < 0.35) b.yaw = dest.look ? face(b, dest.look) : b.behavior === 'joy' ? face(b, p) : heading;
      if (distance(p, b) > 15 && !bugDrillSpot(p)) Object.assign(b, point(p));
      // Visible drilling: the bug pecks at the seep while it works alone.
      if (bugDrillSpot(p) && !acidWork(p).cut.threatened && Math.floor(t * 2.5) !== Math.floor((t - STEP) * 2.5)) b.attack = 0.3;
      b.swimming = deepWater(b.x, b.z, this.sky.sea);
      return;
    }
    const dash = ['flier', 'water'].includes(b.type);
    // A slope can keep a low hover just out of reach at the usual spacing.
    const close = (b.altitude || target.altitude) && !withinReach(b, target, this.sky.sea);
    this.walk(b, target, b.speed + (b.skill ? (dash ? 10 : 4) : 0), close ? 1.2 : 1.95);
    if (!withinReach(b, target, this.sky.sea) || !clearLine(b, target, this.sky.sea) || p.timers.hit > t) {
      b.swing = null;
      return;
    }
    b.yaw = face(b, target);
    // Resolve contact after the visible wind-up. Leaving range or recalling cancels the blow.
    if (b.swing?.id !== target.id) {
      b.attack = 0.38;
      b.swing = { id: target.id, at: t + 0.15 };
      return;
    }
    if (t < b.swing.at) return;
    b.swing = null;
    const special = b.skill > 0;
    const power = ['fire', 'ambush', 'brawler'].includes(b.type) ? 2.25 : 1.8;
    const dmg = b.damage * (special ? power : 1) * (1 + 0.18 * edge(b.type, typeOf(target.species)));
    b.skill = 0;
    p.timers.hit = t + 0.8;
    if (special) {
      if (['shell', 'stone'].includes(b.type)) b.guard = 1.4;
      if (['abyss', 'toxic'].includes(b.type)) b.hp = Math.min(b.maxHp, b.hp + 9);
      if (['sonic', 'dazzle', 'amber'].includes(b.type)) {
        if (opponent) opponent.timers.hit = t + 0.9;
        else if (target.exposed > t) target.exposed += 1;
      }
    }
    if (opponent) {
      if (target.guard > 0) return;
      target.hurt = 0.3;
      target.hp = Math.max(0, target.hp - Math.ceil(dmg * (1 - target.armor * 0.035)));
      if (!target.hp) {
        if (p.duel) this.endDuel(p, p.name + ' wins!');
        else if (w?.contest) this.resolve(w, w.owner === opponent.id);
      }
    } else {
      if (!target.owner) {
        // A second miner cannot intercept a pounce to redirect its damage.
        if (target.aim?.pounce && target.aggro !== p.id) {
          target.aim = null;
          target.wind = 0;
        }
        matchPartner(target, b);
        target.owner = p.id;
        target.aggro = p.id;
        p.hunt = target.id;
        addUnique(h.seen, target.species);
        this.dirty = true;
      }
      target.hurt = 0.32;
      const exposed = target.exposed > t;
      target.hp = Math.max(
        exposed ? 1 : Math.ceil(target.maxHp * 0.22),
        target.hp - Math.ceil(dmg * (exposed ? 1.45 : 0.7))
      );
      if (exposed && target.hp <= Math.ceil(target.maxHp * 0.22)) {
        target.ready = target.window = 6.4 + (h.tier - 1) * 0.55;
        target.aim = null;
        target.wind = 0;
        say(p, target.seals ? 'Within 7 m · Keep sealing with the same jar' : 'Stay within 7 m with a clear path.', t);
      }
    }
  }
  strike(w, victims, s) {
    const t = this.t,
      aim = w.aim;
    if (!aim) return;
    w.attack = 0.42;
    w.wind = 0;
    w.aim = null;
    w.phase++;
    if (s.pattern === 'rush') {
      if (clearLine(w, aim, this.sky.sea) && !inCamp(aim)) {
        const d = distance(w, aim);
        if (d > 2.1) move(w, (aim.x - w.x) * (1 - 2.1 / d), (aim.z - w.z) * (1 - 2.1 / d), this.sky.sea);
      }
    }
    if (s.pattern === 'rewind' && w.trail.length) Object.assign(w, ground(aim.returnTo || w.trail[0], this.sky.sea));
    const leg = LEGENDARY_CONFIG[w.species];
    const hit = Math.round((14 + (s.area % 4) * 3 + s.rank * 4 + (s.area >= 4 ? 3 : 0) + (aim.pounce ? 5 : 0)) * (leg ? leg.dmgMult : 1));
    for (const p of victims) {
      // A miner always has 100 HP. Each partner faces its own difficulty,
      // even before contact or when two different levels contest a hunt.
      const partnerHit = hit * (1 + 0.025 * extraLevels(s, fieldLevel(w, p.partner)));
      for (const a of [p, p.partner]) {
        if (!a.hp || a.guard > 0 || a.dodge > 0 || !insideStrike(aim, a) || !clearLine(w, a, this.sky.sea)) continue;
        // Sealing an animal repeatedly makes the next counter more dangerous.
        // The rail-side lacewing retains its old damage cap.
        const counter = w.boot || !w.seals ? 0 : 4 * w.seals + (this.sky.night ? 4 : 0);
        const damage = a === p ? hit + counter : partnerHit * (1 - (a.armor || 0) * 0.04);
        a.hp = Math.max(0, a.hp - Math.round(damage));
        a.hurt = 0.36;
        if (s.pattern === 'venom') p.poison = t + (w.species === 'goliathscorpio' ? 6 : 3);
        if (w.species === 'acidpulex') {
          p.acidSlow = t + 4.5;
          p.poison = t + 5;
        }
        if ((aim.move === 'clamp' || aim.move === 'pincer_vice') && a !== p && a.hp && w.owner === p.id && !w.contest) {
          p.timers.clamp = t + 1.45;
          say(p, aim.move === 'pincer_vice' ? 'Partner caught in the pincer! Recall before the tail strike.' : 'Partner trapped! Recall before the next snap.', t);
        }
        if (s.pattern === 'drain') w.hp = Math.min(w.maxHp, w.hp + (w.species === 'acidpulex' ? 26 : 10));
        if (s.pattern === 'flash') p.target = null;
        if (s.pattern === 'pull') move(a, (w.x - a.x) * 0.55, (w.z - a.z) * 0.55, this.sky.sea);
      }
      if (!p.hp) {
        this.leave(p, true, 'bug', w.id);
        continue;
      }
      if (
        w.owner === p.id &&
        p.partner.hp &&
        this.online.has(p.id) &&
        !p.safe &&
        inspectable(p, w, this.sky.sea) &&
        ((p.dodge > 0 && insideStrike(aim, p)) ||
          (p.evaded?.id === w.id && p.evaded.at === w.at && !insideStrike(aim, p)) ||
          (p.recalled?.id === w.id && p.recalled.at === w.at && !insideStrike(aim, p.partner)) ||
          (p.partner.guard > 0 && insideStrike(aim, p.partner))) &&
        record(p, this.profile(p), w.species, 'strike')
      ) {
        this.dirty = true;
        say(p, 'Attack noted · Easier seal', t);
      }
      if (!p.partner.hp && p.hunt) {
        this.drop(p);
        say(p, 'Partner down. Run for camp!', t);
      }
    }
    const chain = leg ? w.phase % 3 !== 0 : (s.rank === 2 && w.phase % 2);
    w.cooldown = t + (leg ? (chain ? leg.chainCooldown : leg.restCooldown) : (chain ? 0.42 : 2.6 - 0.23 * (s.area % 4)));
    w.exposed = t + (chain ? 0 : openingSeconds(s));
    // If the wild bug is already at the 22% defense floor, let the partner strike
    // into the exposed opening immediately instead of stalling on attack cooldown.
    if (w.exposed > t && w.owner && w.hp <= Math.ceil(w.maxHp * 0.22)) {
      const owner = this.players[w.owner];
      if (owner?.timers) owner.timers.hit = 0;
    }
  }
  stepWild(w, players) {
    const t = this.t,
      s = species[w.species];
    if (isLegendaryTitan(w.species)) {
      if (!w.owner && this.doc.legendary?.activeId !== w.id) {
        w.hidden = true;
        return;
      }
      if (!w.home) this.spawn(w);
    }
    if (w.respawn > t) return;
    if (!w.owner && !available(w.species, this.sky)) {
      w.hidden = true;
      return;
    }
    if (!w.home || (w.hidden && w.respawn) || (!w.owner && w.epoch !== this.epoch)) this.spawn(w);
    else if (w.hidden) {
      // Weather dormancy is a retreat, not a new specimen roll.
      Object.assign(w, w.home, { hidden: false, aim: null, aggro: null, wind: 0, behavior: null, dest: null });
    }
    const profile = flightProfile(w.species);
    if (w.species === 'gigatitan') w.altitude = undefined;
    if (!profile || w.owner || !w.altitude) {
      if (beach(w, this.sky.sea)) {
        this.swept.add(w);
        w.dest = null;
        // Far from a submerged nest, keep a reachable centre for the
        // guard and bait radius. The original survey trail stays put.
        if (deepWater(w.home.x, w.home.z, this.sky.sea)) w.refuge = point(w);
      }
    }
    if (w.refuge && !deepWater(w.home.x, w.home.z, this.sky.sea) && distance(w, w.home) < 28) w.refuge = null;
    if (!profile) {
      const { x, z } = w;
      this.moveWild(w, players, s);
      if (w.x === x && w.z === z) w.pace = 0;
      return;
    }
    // Existing saves may contain a perched or already claimed animal.
    w.altitude ??= 0;
    // Simulate visible flights even for spectators on the safe side of the fence.
    if (!w.owner && !players.some((p) => distance(w, p) < 115)) return;
    const before = beforeFlight(w, this.sky.sea);
    if (!w.owner && deepWater(w.x, w.z, this.sky.sea)) {
      patrol(w, t, STEP, profile, false, this.sky.sea);
    } else this.moveWild(w, players, s, profile);
    wildFlight(w, t, STEP, before, profile);
  }
  moveWild(w, players, s, profile) {
    const t = this.t;
    const owner = this.players[w.owner];
    if (w.owner && (!this.active(owner) || distance(owner, w) > 32 || owner.safe)) {
      // A forced move out of range is never a voluntary concession.
      if (this.swept.has(owner) || this.swept.has(w)) {
        for (const p of [owner, this.players[w.contest?.id]])
          if (p) say(p, 'The tide separated you. The bug is unclaimed.', t);
        this.reset(w);
        this.dirty = true;
      } else if (w.contest) this.resolve(w, true);
      else this.reset(w);
      return;
    }
    if (w.county && !owner) {
      Object.assign(w, burrow, { yaw: face(w, players[0]), behavior: 'alert', aim: null, aggro: null });
      return;
    }
    if (w.contest) {
      const c = this.players[w.contest.id];
      if (!this.active(c) || distance(c, w) > 32 || t >= w.contest.end || c.safe) this.resolve(w, false);
    }
    if (w.hurt > 0) w.hurt -= STEP;
    if (w.attack > 0) w.attack -= STEP;
    if (w.species === 'uniontick' && w.exposed > t && !w.ready) {
      w.behavior = 'feed';
      return;
    }
    if (w.ready > 0) {
      if (w.altitude > 0.15) return;
      if (!w.contest || w.contest.start > t) w.ready = Math.max(0, w.ready - STEP);
      if (w.ready <= 0) {
        w.seals = 0;
        w.jar = null;
        w.hp = Math.ceil(w.maxHp * 0.45);
        w.cooldown = t + 0.6;
      } else if (!w.contest || w.contest.start > t) return;
    }
    const nearby = players.filter(
      (p) => !p.safe && !p.swimming && p.hp > 0 && distance(p, w) < 90 && (!isTunedAnomaly(w.species) || this.profile(p).tuned)
    );
    if (!nearby.length && !owner && !profile) {
      if (w.behavior === 'prowl') w.behavior = null;
      w.aim = null;
      w.wind = 0;
      w.aggro = null;
      return;
    }
    if (s.pattern === 'rewind') {
      w.trail.push(point(w));
      if (w.trail.length > 60) w.trail.shift();
    }
    const sky = this.skyAt(w);
    const participants = [owner, this.players[w.contest?.id]].filter(Boolean);
    let prey = this.players[w.aggro];
    w.behavior = null;
    if (owner) prey = participants[w.phase % participants.length];
    else if (w.aim) {
      // Home range limits pursuit. Resolve a committed strike at the marked
      // location as long as its target is still in the fight.
      if (!nearby.includes(prey) || distance(prey, w) > 21 || (w.aim.pounce && (prey.hunt || prey.duel || t > w.at + 0.35))) {
        w.aggro = null;
        prey = null;
      }
    } else {
      // A ground pet provokes a dive, but only actual contact awards a claim.
      const challenger =
        profile &&
        w.altitude > 0 &&
        nearby.find(
          (p) =>
            p.target === w.id &&
            p.partner.hp &&
            !flyingPet(p.partner) &&
            distance(p.partner, w) < 5 &&
            !withinReach(p.partner, w, this.sky.sea) &&
            clearLine(p.partner, w, this.sky.sea)
        );
      const reaction = challenger || instinct(w, nearby, t, this.walk, sky, this.ecology.feeding(w, t));
      if (reaction === true) return;
      prey = reaction;
      w.aggro = prey?.id;
    }
    if (!prey) {
      w.aim = null;
      w.wind = 0;
      const phase = (Math.floor((t + (w.rhythm || 0)) / 8) + w.id.charCodeAt(0) + Number(w.id.split('-')[1])) % 8;
      if (this.ecology.roam(w, t, sky, this.walk, profile)) return;
      const migration = this.sky.event === 'Migration' && s.rank === 0 && !w.boot;
      if (!migration && !w.boot) {
        // Even creatures that only emerge in daylight take an occasional nap.
        if (phase === 0 && (this.sky.night || Math.floor((t + (w.rhythm || 0)) / 64) % 4 === 0)) {
          w.behavior = 'sleep';
          return;
        }
        if (phase === 2) {
          w.behavior = 'feed';
          return;
        }
      }
      if (profile) return patrol(w, t, STEP, profile, migration, this.sky.sea);
      w.behavior = 'graze';
      // Avoid synchronized turns. Pause after arriving, then choose a new patch
      // in the same habitat. Marine animals prefer water and nesters stay on land.
      if (!migration && t < w.restUntil) {
        w.behavior = 'feed';
        return;
      }
      if (w.dest && distance(w, w.dest) < 0.55) {
        w.dest = null;
        if (!migration && !w.boot) {
          w.restUntil = t + 0.6 + Math.random() * 2.5;
          w.behavior = 'feed';
          return;
        }
      }
      if (!w.dest || !w.wanderAt || t >= w.wanderAt) {
        w.wanderAt = t + 5 + Math.random() * 6;
        const base = w.refuge && deepWater(w.home.x, w.home.z, this.sky.sea) ? w.refuge : w.home;
        const wet = s.area % 4 === 2 || pond(base.x, base.z, this.sky.sea);
        for (let i = 0; i < 7; i++) {
          const bearing = Math.random() * Math.PI * 2;
          const radius = w.boot ? 3 : migration ? 47 : 4 + Math.random() * 14;
          const x = base.x + Math.cos(bearing) * radius,
            z = base.z + Math.sin(bearing) * radius;
          if (
            blocked(x, z, false, this.sky.sea) ||
            inCamp({ x, z }) ||
            (!migration && !w.boot && pond(x, z, this.sky.sea) !== wet)
          )
            continue;
          if (!clearLine(w, { x, z }, this.sky.sea)) continue;
          w.dest = { x, z };
          break;
        }
        w.dest ??= point(base);
      }
      if (!inCamp(w.dest)) {
        const old = point(w);
        const breeze = 0.5 + 0.5 * Math.sin(t * 1.26 + (w.rhythm || 0));
        const pace =
          w.species === 'pseudopulex'
            ? 1.65 + breeze * 1.35
            : w.species === 'arthropleura'
              ? 0.84
              : 1.11 + 0.59 * breeze;
        walk(w, w.dest, migration ? 3.7 : pace, 0.5, this.sky.sea, false, graze);
        if (inCamp(w)) Object.assign(w, old);
      }
      return;
    }
    if (w.aim) {
      const previous = w.wind;
      w.wind = clamp((t - w.from) / (w.at - w.from), 0.001, 1);
      if (w.aim.move === 'leap' || w.aim.move === 'acid_lunge') advanceLeap(w, previous, move, this.sky.sea);
      if (w.aim.pounce) advancePounce(w, previous, move, this.sky.sea);
      if (t >= w.at) this.strike(w, owner ? participants : [prey], s);
      return;
    }
    if (w.exposed > t) return;
    const provoked = profile && !owner && prey.target === w.id;
    const baited = s.id === 'megamonodontium' && prey.target === w.id && distance(prey.partner, w) < 5;
    const a = (provoked || baited || w.phase % 2) && prey.partner.hp ? prey.partner : prey;
    const d = distance(w, a);
    if (!anchored(w) && (d > 7 || !clearLine(w, a, this.sky.sea))) {
      const old = point(w);
      this.walk(w, a, LEGENDARY_CONFIG[w.species]?.chaseSpeed || (4 + s.rank * 0.7));
      if (inCamp(w)) Object.assign(w, old);
    } else if (!(w.cooldown > t)) {
      w.yaw = face(w, a);
      w.from = t;
      if (beginEncounter(w, a, t, STEP)) return;
      w.at = t + 1.32 - 0.12 * (s.area % 4) - 0.07 * s.rank;
      w.aim = { ...point(a), r: s.pattern === 'cloud' ? 4.8 : 2.6 + s.rank * 0.35 };
    }
  }
  /** What holds the curse off a miner out here: camp, fights, chases, lessons, water, the den and open menus. */
  bunkmanjiGuards(p) {
    return {
      camp: p.safe || inCamp(p),
      away: !this.online.has(p.id),
      battle: !!(p.duel || p.hunt || p.target) || this.wilds.some((w) => w.aim && !w.hidden && (w.aggro === p.id || insideStrike(w.aim, p))),
      chase: !!this.dinosaurs.hunting(p),
      training: !!(p.drill || this.lessons.page(p) || this.lessons.clearing(this.profile(p), p)),
      busy: !!(p.swimming || p.diving || p.shark?.at > this.t - 2 || (this.den.view(p, this.profile(p))?.depth || 0) > 0),
      menu: (this.bunkMenus?.get(p) || 0) > this.t,
    };
  }
  /** The curse, server-run: a haunting is announced, lands STRIKE_MS later, and really hurts. */
  bunkmanjiStep(p) {
    if (!this.bunkmanji?.cursed(p.id)) {
      if (p.bunk) delete p.bunk;
      return;
    }
    const t = this.t, b = (p.bunk ??= { n: 0, nextAt: t + curseDelayMs(0) / 1000 });
    const blocked = curseBlocked(this.bunkmanjiGuards(p));
    const e = b.event;
    if (e) {
      if (!e.result && blocked) { delete b.event; b.nextAt = t + 8; return; }
      if (!e.result && t >= e.hitAt) {
        e.result = curseDamage(p.hp, e.kind, p.partner.hp > 0);
        p.hp = e.result.hpAfter;
        p.hurt = 0.4;
        b.n++;
        this.bunkmanji.noteEvent(p.id, e.kind);
        this.dirty = true;
        if (!p.hp) return this.leave(p, true, 'bunkmanji');
      }
      if (t >= e.at + HAZARD_MS / 1000) { delete b.event; b.nextAt = t + curseDelayMs(b.n) / 1000; }
      return;
    }
    if (blocked) { b.nextAt = Math.max(b.nextAt, t + 6); return; }
    if (t < b.nextAt) return;
    const kind = nextHazard(b.n, this.bunkmanji.record(p.id).foundAt % 0xffffffff);
    b.event = { id: p.run + ':' + b.n, kind, at: t, hitAt: t + STRIKE_MS / 1000 };
    this.dirty = true;
  }
  step() {
    this.frame++;
    this.swept.clear();
    this.clock();
    const players = Object.values(this.players).filter((p) => this.active(p));
    for (const p of players) {
      if (this.lessons.hold(p, this.t)) continue;
      if (p.poison > this.t && !p.safe && this.frame % 20 === 0) {
        p.hp -= 3;
        if (p.hp <= 0) {
          this.leave(p, true, 'venom');
          continue;
        }
      }
      const before = flyingPet(p.partner) && beforeFlight(p.partner, this.sky.sea);
      this.stepMiner(p);
      if (!this.players[p.id]) continue;
      this.bunkmanjiStep(p);
      if (!this.players[p.id]) continue;
      if (before) {
        const target = p.target && (this.players[p.target]?.partner || this.quarry(p, p.target));
        partnerFlight(p, before, target, this.t, STEP);
      }
    }
    this.nuisanceDinos.step(STEP, this.t, players.filter((pl) => !pl.burned), (pl) => this.profile(pl), (pl) => this.dinosaurs.hunting(pl));
    // Process thrown rocks: emit noise on landing and prune expired rocks.
    if (this.thrownRocks.length) {
      for (const rock of this.thrownRocks) {
        if (!rock.landed && this.t >= rock.landAt) {
          rock.landed = true;
          const radius = computeRockNoiseRadius(rock);
          const wildRes = this.dinosaurs.hearRock(rock, radius, this.t, this.sky.sea, rock._testRoll);
          const nuisanceRes = this.nuisanceDinos.hearRock(rock, radius, this.t);
          const allDistracted = [...wildRes.distracted, ...nuisanceRes];
          const owner = this.players[rock.owner];
          if (owner && this.active(owner)) {
            if (allDistracted.length) {
              say(owner, 'Rock distracted ' + allDistracted[0] + '!', this.t);
            } else if (wildRes.resisted.length) {
              say(owner, wildRes.resisted[0] + ' ignored the rock — rocks work best while sneaking.', this.t);
            }
          }
        }
      }
      this.thrownRocks = this.thrownRocks.filter((r) => this.t < r.expireAt);
    }
    // Goats: simulate nearby herds, land thrown Goat Meat and let predators smell it.
    {
      const predators = [];
      for (const a of this.dinosaurs.visits.values()) {
        if (isPredator(a.species) && a.mode !== 'leave') predators.push(a);
      }
      this.goats.step(players, predators, this.t, STEP, this.sky.sea);
      for (const p of players) stepGoatLead(p, this.goats, (text) => say(p, text, this.t));
      for (const piece of this.goats.meat) {
        // Keep sniffing while the meat is appetising so predators that wander into range later notice it;
        // each predator judges a given piece only once.
        if (piece.landed && this.t >= (piece.smellAt || 0)) {
          piece.smellAt = this.t + 0.5;
          const res = this.dinosaurs.smellMeat(piece, this.t, this.sky.sea, piece._testRoll);
          const owner = this.players[piece.owner];
          if (owner && this.active(owner)) {
            if (res.lured.length) {
              const first = res.lured[0];
              say(
                owner,
                first.guard
                  ? first.name + ' caught the scent of Goat Meat and left its seep!'
                  : first.name + ' caught the scent of Goat Meat!'
              , this.t);
            } else if (res.resisted.length) {
              say(owner, res.resisted[0] + ' ignored the Goat Meat.', this.t);
            }
          }
        }
      }
      // Ambient life: an idle predator occasionally hunts a nearby goat.
      if (this.t >= this.goatHuntAt) {
        this.goatHuntAt = this.t + 4;
        for (const a of predators) {
          if (a.target || a.meatBait || a.guard || a.mode === 'feed' || Math.random() > 0.12) continue;
          const goat = this.goats.all().find((g) => distance(g, a) < 26);
          if (!goat) continue;
          this.goats.removeGoat(goat, this.t, 'hunted');
          a.interest = { x: goat.x, z: goat.z, meat: true };
          a.mode = 'feed';
          a.until = this.t + 7;
          break;
        }
      }
      for (const p of players) {
        const h = this.profile(p);
        if (h && ensureMeat(h, this.t) < 0) say(p, 'Your Goat Meat spoiled.', this.t);
      }
    }
    if (this.carrionTick !== Math.floor(this.t)) {
      this.carrionTick = Math.floor(this.t);
      this.doc.sites = this.doc.sites.filter((s) => s.until > this.t);
      const epoch = Math.floor(this.t / 600);
      if (this.doc.grazerEpoch !== epoch) {
        this.doc.grazerEpoch = epoch;
        const body = carrion(this.t, this.sky.sea);
        if (body) leaveSite(this.doc, body, 'grazer', this.t, this.sky.sea);
      }
      this.ecology.scavenge(this.doc.sites, this.t);
    }
    stepTrainers(this.trainers, this.t, this.sky.sea, this.players);
    const nowMs = this.now();
    for (const p of players) {
      if (this.players[p.id] !== p || !this.online.has(p.id) || p.trainerBattle) continue;
      if (this.lessons.clearing(this.profile(p), p)) continue;
      const h = this.profile(p);
      for (const tr of this.trainers) {
        if (isTrainerDefeated(h, tr.id, nowMs)) continue;
        if (p.trainerGrace?.[tr.id] > this.t) continue;
        if (!trainerSees(tr, p, this.sky.sea)) continue;
        // Eyes met — freeze movement, drop any wild hunt, and start forced battle!
        this.drop(p);
        dropPick(p);
        p.input = null;
        p.speed = 0;
        p.running = false;
        p.target = null;
        p.yaw = face(p, tr);
        p.heading = p.yaw;
        tr.yaw = face(tr, p);
        tr.speed = 0;
        tr.lockedOn = p.id;
        p.trainerBattle = startTrainerAmbush(p, tr, this.t, nowMs);
        say(p, `${tr.name} locked eyes with you — no escape!`, this.t);
        this.dirty = true;
        break;
      }
    }
    const field = players.filter(p => this.players[p.id] === p && !p.trainerBattle && !this.lessons.clearing(this.profile(p), p));
    if (stepLegendaries(this.doc, this.wilds, field, this.t, (w) => this.spawn(w), (msg) => {
      for (const p of field) say(p, msg, this.t);
    })) this.dirty = true;
    this.ecology.survey(this.wilds, field, this.t, this.sky, this.skyAt);
    for (const w of this.wilds) this.stepWild(w, field);
    for (const p of players) {
      if (!p.guardian || this.players[p.id] !== p || this.lessons.page(p)) continue;
      this.moveWild(p.guardian, [p], species.arthropleura);
      if (this.online.has(p.id)) this.lessons.check(p, this.profile(p), this.t);
    }
    this.ecology.finish(this.t, field, this.sky.sea);
    this.dinosaurs.seeps(this.doc.nodes, field, this.t, this.sky.sea, (n, spot) => {
      // Borrow a roaming local stalker, never a den, a claimed specimen or a visible animal.
      if (blocked(spot.x, spot.z, false, this.sky.sea) || lavaDistance(spot.x, spot.z) < 3) return false;
      const wild = this.wilds.find(
        (w) =>
          w.home &&
          !w.hidden &&
          !w.owner &&
          !w.aggro &&
          !w.aim &&
          !w.ready &&
          !w.county &&
          !fixed[w.id] &&
          !burrows(w.species) &&
          !flightProfile(w.species) &&
          species[w.species].area === n.area &&
          species[w.species].rank < 3 &&
          temperament(w.species) === 'stalker' &&
          field.every((p) => distance(p, w) > 190 && p.target !== w.id)
      );
      if (!wild) return false;
      Object.assign(wild, spot, { home: point(spot), dest: null, refuge: null });
      return true;
    });
    this.dinosaurs.tick(
      field.filter((p) => this.players[p.id] === p), this.t, STEP, this.sky.sea,
      (p) => this.profile(p),
      (p, attacker, animal) => {
        const cause = animal === 'velociraptor' ? 'raptor' : animal === 'spinosaurus' ? 'spino' : animal === 'tyrannosaurus' ? 'rex' : animal;
        p.hp = 0;
        this.leave(p, true, cause, attacker);
      },
      (p, message) => {
        say(p, message, this.t);
        this.dirty = true;
      },
      this.sky.night,
      this.doc.sites,
      (animal) => {
        const prey = preyFor(animal, this.wilds, players, (miner) => this.profile(miner), this.sky.sea);
        if (!prey) return;
        const site = leaveSite(this.doc, prey, 'prey', this.t, this.sky.sea);
        this.retire(prey);
        return site;
      }
    );
    if (this.frame % 20 === 0) {
      for (const p of field) if (this.online.has(p.id))
        this.slips.step(p, this.t, this.skyAt(p), this.dinosaurs.view(p, this.t), this.doc.sites);
    }
    this.visitor.tick(field, this.t, this.sky, this.skyAt);
    for (const p of field) {
      if (!this.online.has(p.id)) continue;
      if (this.players[p.id] !== p) continue;
      const threatened = this.dinosaurs.hunting(p) || this.wilds.some((w) =>
        w.aim && !w.hidden && (w.aggro === p.id || insideStrike(w.aim, p) || insideStrike(w.aim, p.partner))
      );
      this.den.step(p, this.profile(p), this.t, threatened);
      const entry = this.history.step(p, this.profile(p), this.t, this.skyAt(p), threatened);
      const result = observe(p, this.profile(p), this.wilds, this.sky.sea) || entry;
      if (result) {
        this.dirty = true;
        say(p, result, this.t);
      }
    }
    for (const p of Object.values(this.players))
      if (!this.active(p)) {
        if (p.hunt) this.drop(p);
        if (p.safe && !p.acid && !p.burned) this.leave(p);
      }
    if (this.geysers.length) this.geysers = this.geysers.filter((g) => g.until > this.t);
  }
  snapshot(p) {
    const h = this.profile(p),
      near = (a) => distance(a, p) < 110;
    const players = [],
      layouts = [];
    for (const q of Object.values(this.players)) {
      if (!this.active(q)) continue;
      if (q === p || near(q)) {
        const { id, name, x, z, yaw, hp, dodge, hurt, partner, duel } = q;
        players.push({
          id,
          name,
          ...this.minerLooks.get(q),
          x,
          z,
          yaw,
          heading: q.heading,
          gesture: q.gesture || undefined,
          speed: q.speed,
          running: q.running,
          sneaking: q.sneaking,
          grass: q === p ? fieldGrass.get(q) : undefined,
          lamp: q.lamp || undefined,
          battery: q === p ? Math.ceil(q.battery ?? lampSeconds) : undefined,
          depth: q.depth,
          altitude: q.altitude || undefined,
          treeState: q.tree?.phase || undefined,
          swimming: q.swimming || undefined,
          diving: q.diving || undefined,
          dive: q.dive,
          air: p.id === q.id ? q.air : undefined,
          shark: q.shark,
          hp,
          dodge,
          hurt,
          partner,
          mining: q === p ? miningView(q, this.doc.nodes, this.t, this.sky.sea, this.dinosaurs.hunting(q)) : miningView(q),
          chimera: acidWork(q)?.chimera || undefined,
          hauling: q.acid ? true : undefined,
          burned: q.burned ? true : undefined,
          healing: q === p && q.healing
            ? {
                progress: clamp((this.t - q.healing.start) / Math.max(0.1, q.healing.until - q.healing.start), 0, 1),
                remaining: Math.max(0, q.healing.until - this.t),
              }
            : undefined,
          duel,
        });
      }
      const base = plots[q.slot],
        home = this.profile(q);
      if (p.safe || near(base))
        layouts.push({
          id: q.id,
          name: q.name,
          ...base,
          tier: home.tier,
          slot: q.slot,
          count: home.book.length,
          originalComplete: completed(home.book, originalBook),
          trophy: trophy(home),
          canvas: home.canvas,
          exhibits: exhibits(home),
          layout: home.layout.map((o) => ({ ...o, x: o.x + base.x, z: o.z + base.z })),
        });
    }
    const wilds = [],
      nodes = this.doc.nodes.filter(
        (n) =>
          near(n) &&
          !deepWater(n.x, n.z, this.sky.sea) &&
          !(n.until > this.t) &&
          !(n.kind === 'card' && h.cards.includes(n.area))
      );
    if (near(acidCart)) nodes.push(acidCart);
    const sign = nextSign(h, p, this.wilds, this.sky.sea);
    if (sign && near(sign)) nodes.push(sign);
    if (!h.notebook && near(inspector)) nodes.push(inspector);
    nodes.push(...caseSites(h).filter(near), ...traceSites(h, p), ...denSites(p));
    for (const q of Object.values(this.players))
      if (this.active(q) && q.lure?.until > this.t && near(q.lure)) nodes.push(q.lure);
    const habitats = this.ecology.remains(p, this.t);
    const alone = this.lessons.clearing(h, p);
    const slip = !alone && !p.safe && !p.hunt && !p.duel && !this.dinosaurs.hunting(p) && this.slips.view(p, this.t);
    const scanning = p.scan > this.t;
    const population = alone ? [] : this.wilds;
    for (const w of p.guardian ? [...population, p.guardian] : population) {
      if (!w.home || (isTunedAnomaly(w.species) && !h.tuned)) continue;
      const nest = w.home;
      if (burrows(w.species) && distance(nest, p) < 71 && !pond(nest.x, nest.z, this.sky.sea)) {
        habitats.push({ kind: 'den', ...point(nest), yaw: w.rhythm });
      }
      if (
        !w.county && temperament(w.species) === 'territorial' &&
        distance(nest, p) < 71 &&
        !deepWater(nest.x, nest.z, this.sky.sea)
      )
        nodes.push({ kind: 'nest', id: 'nest-' + w.id, ...point(nest) });
      if (w.hidden) continue;
      const d = distance(w, p);
      if (scanning && d < (h.tier > 1 ? 240 : 130) + (p.partner.ability === 'Echo' ? 60 : 0))
        nodes.push({
          id: 'track' + w.id,
          kind: 'track',
          x: w.x,
          z: w.z,
          species: h.tier > 1 || p.partner.ability === 'Scent' ? w.species : null,
        });
      if (!near(w)) continue;
      const {
        id,
        x,
        z,
        yaw,
        species: sp,
        hurt,
        attack,
        wind,
        aim,
        ready,
        window,
        owner,
        contest,
        spent,
        county,
        shiny,
        exposed,
      } = w;
      // Until the first hit, each miner sees their own prospective hunt.
      // Once claimed everyone sees the same health bar, even during a steal.
      const level = fieldLevel(w, this.players[owner]?.partner ?? p.partner);
      const maxHp = owner ? w.maxHp : wildHealth(w, level);
      wilds.push({
        id,
        x,
        z,
        yaw,
        specimen: d <= 18 ? w.specimen : appearance(w.specimen),
        seals: w.seals || 0,
        jar: owner === p.id && w.seals ? w.jar : undefined,
        encounter: encounterState(w, this.t, this.sky.night),
        interaction: this.ecology.sightings.view(w, this.t),
        watching: (!w.owner && watching(w, p)) || undefined,
        behavior: w.behavior,
        // Shared predation vignette. The fleeing spider is scenery and
        // cannot take another player's claim or become a second target.
        ambush: sp === 'archaea' && !w.owner && ['perch', 'feed'].includes(w.behavior)
          ? (this.t + w.rhythm) % 32 : undefined,
        altitude: w.altitude,
        overWater: (w.altitude > 0 && deepWater(w.x, w.z, this.sky.sea)) || undefined,
        bank: w.bank,
        climb: w.climb,
        wakesIn:
          w.behavior === 'sleep' && h.notes?.[sp]?.includes('sleep')
            ? Math.ceil(8 - ((this.t + (w.rhythm || 0)) % 8))
            : undefined,
        inspectable: inspectable(p, w, this.sky.sea),
        species: sp,
        level,
        catchLevel: catchLevel(w, p.partner),
        hp: owner ? w.hp : maxHp,
        maxHp,
        hurt,
        attack,
        wind,
        aim,
        ready,
        window,
        owner,
        contest,
        spent,
        county,
        shiny,
        exposed,
      });
    }
    const { haul, items, timers, hunt, target, safe, invite, scan, notice, noticeAt, slot } = p;
    const work = acidWork(p);
    return {
      fossilAt: p.fossilAt,
      drill: practiceView(p),
      lesson: this.lessons.page(p),
      clearing: alone || undefined,
      trained: trained(h, p),
      dressing: p.dressing,
      poisoned: p.poison > this.t || undefined,
      ...this.skyAt(p),
      me: p.id,
      ...(this.bunkmanji ? { bunkmanji: { ...this.bunkmanji.view(p.id), ...(p.bunk?.event ? { event: { ...p.bunk.event, age: this.t - p.bunk.event.at } } : {}) } } : {}),
      players,
      plots: layouts,
      faun: slip?.kind === 'ford'
        ? { ...slip, pace: 0, fade: Math.min(1, this.t - slip.at, slip.until - this.t), wave: null }
        : this.visitor.view(p, this.t),
      slip: slip || undefined,
      instinct: this.dinosaurs.instinct(p, this.t),
      remains: this.doc.sites.filter((v) => v.until > this.t && distance(v, p) < 75),
      dinosaurs: this.dinosaurs.view(p, this.t),
      spit: this.dinosaurs.effects(p,this.t),
      tree: treeView(p, this.t),
      rocks: rockView(p, h, this.t),
      goatMeat: meatView(p, h, this.goats, this.t),
      ...this.goats.view(p, this.t),
      grapple: grappleView(p, h, this.t, this.sky.sea, this.grappleMidBite(p)),
      thrownRocks: this.thrownRocks
        .filter((r) => distance({ x: r.toX, z: r.toZ }, p) < 95)
        .map(({ id, fromX, fromZ, fromY, toX, toZ, start, landAt, landed }) => ({
          id,
          fromX,
          fromZ,
          fromY,
          toX,
          toZ,
          flight: Math.max(0, Math.min(1, (this.t - start) / Math.max(0.1, landAt - start))),
          landed,
          sinceLand: landed ? Math.max(0, Number((this.t - landAt).toFixed(2))) : 0,
        })),
      habitats,
      broods: this.ecology.sightings.broods.filter(near).map(({ x, z, start }) => ({
        kind: 'eggs', x, z, progress: (this.t - start) / sightingDuration.eggs,
      })),
      nodes,
      wilds,
      legendary: alone ? null : activeLegendaryView(this.doc, this.wilds, this.t),
      trainers: alone ? [] : trainersSnapshot(this.trainers, p, h, this.now()),
      trainerBattle: safeTrainerBattleView(p.trainerBattle, this.t).view,
      campaign: campaignView(h, p, this.t, this.nuisanceDinos),
      home: h,
      history: this.history.view(p),
      den: this.den.view(p, h),
      ...this.jarStock(p),
      meal: p.meal > this.t ? p.meal : undefined,
      miningSeconds: work?.seconds,
      miningRate: pickRate(p),
      findingAcid: !!work?.target,
      findingGoats: !!goatLead(p),
      drillArm: p.drillArm ? true : undefined,
      guide: acidMarker(p, h) || goatMarker(p, this.goats) || h.waypoint || compassGuide(h, p, () => guideFor(h, p, population, this.sites, this.supplies, this.t, this.sky.sea)),
      acid: p.acid,
      burned: p.burned ? true : undefined,
      healing: p.healing
        ? {
            progress: clamp((this.t - p.healing.start) / Math.max(0.1, p.healing.until - p.healing.start), 0, 1),
            remaining: Math.max(0, p.healing.until - this.t),
          }
        : undefined,
      geysers: this.geysers
        .filter((g) => g.until > this.t && distance(g, p) < 130)
        .map((g) => ({ id: g.id, x: g.x, z: g.z, age: Math.max(0, this.t - g.at), duration: g.until - g.at })),
      observation: alone ? null : p.observation,
      lure: p.lure,
      samples: p.samples || [],
      haul,
      items,
      timers,
      hunt,
      target,
      safe,
      invite,
      scan,
      slot,
      notice: noticeAt + 5 > this.t ? notice : null,
    };
  }
}
