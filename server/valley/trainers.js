// Line-of-sight NPC bug trainers patrolling Shaft 13.
// Once a trainer locks eyes on an expedition miner, movement freezes and an
// inescapable turn-based bug battle begins using the Academy's bout engine.
import { randomUUID } from 'node:crypto';
import { mineDay } from '../engine/daily-maze.js';
import { LEVEL_CAP, givenName } from '../engine/creatures.js';
import { typeOf } from '../engine/bug-types.js';
import { battleFor, combatStats } from '../engine/bug-combat.js';
import { startBout, stepBout, moveStates, GRIT_MAX } from '../engine/bout.js';
import { blocked, clearLine, distance, inCamp, deepWater, regions } from './land.js';

export const AMBUSH_SECONDS = 2.1;
export const LOSS_GRACE_SECONDS = 25;

// Eight trainers — one guarding a key corridor in each Shaft 13 region.
// Inner-ring (regions 0–3) field a single high-level evolved signature bug.
// Outer-valley bosses (regions 4–7) field multi-bug championship squads.
export const TRAINERS = [
  {
    id: 'boot-marsh-voss',
    name: 'Scout Mara Voss',
    title: 'Marsh Wrangler',
    region: 0,
    x: 6,
    z: 115,
    baseYaw: 0,
    mode: 'scan',
    sweepArc: 1.15,
    sweepRate: 0.55,
    sightRange: 22,
    sightHalfAngle: 0.66,
    baseLevel: 14,
    levelBoost: 1,
    purse: 400,
    xp: 80,
    jar: 'jar',
    jarCount: 1,
    supplies: { resin: 2, fiber: 2 },
    colors: { skin: '#d8a47f', jacket: '#2f6f5e' },
    outfit: { helmet: '#d99b26', style: 'bun', hair: '#2c1e16', beard: 'none', glasses: 'none' },
    face: { gen: 11041 },
    challenge: 'Hold it right there! Nobody crosses Boot Marsh without testing their bug against mine.',
    defeatLine: 'Clean work—Kirkton barely got its tail up. Take the purse and watch the bog.',
    victoryLine: 'Too slow for the marsh. Patch up with Hikari and come back sharper.',
    stance: 'aggressive',
    squad: [
      { species: 'pulmonoscorpius', name: 'Kirkton', evo: 1, gear: 0.05, defense: 0.05 },
    ],
  },
  {
    id: 'amberwood-keller',
    name: 'Dr. Hollis Keller',
    title: 'Amber Archivist',
    region: 1,
    x: 125,
    z: 20,
    baseYaw: -Math.PI * 0.5,
    mode: 'patrol',
    patrolDx: 0,
    patrolDz: 12,
    patrolRate: 0.38,
    sightRange: 23,
    sightHalfAngle: 0.66,
    baseLevel: 16,
    levelBoost: 2,
    purse: 550,
    xp: 100,
    jar: 'jar-mayo',
    jarCount: 1,
    supplies: { resin: 3, fiber: 2 },
    colors: { skin: '#e8c1a0', jacket: '#9a5b1f' },
    outfit: { helmet: '#e7c14b', style: 'short', hair: '#4a3525', beard: 'goatee', glasses: 'round' },
    face: { gen: 22087 },
    challenge: 'Eyes met! Field protocol demands a live specimen comparison—no backing out now.',
    defeatLine: 'Remarkable mandible pressure. You earned every dollar of my grant stipend.',
    victoryLine: 'Textbook resin lock. Study your matchups and return when your bug is ready.',
    stance: 'balanced',
    squad: [
      { species: 'ceratomyrmex', name: 'Vicejaw', evo: 1, gear: 0.06, defense: 0.05 },
    ],
  },
  {
    id: 'dead-sea-briggs',
    name: 'Skipper Oren Briggs',
    title: 'Tide Runner',
    region: 2,
    x: -126,
    z: -18,
    baseYaw: Math.PI * 0.45,
    mode: 'scan',
    sweepArc: 1.25,
    sweepRate: 0.6,
    sightRange: 24,
    sightHalfAngle: 0.68,
    baseLevel: 18,
    levelBoost: 2,
    purse: 700,
    xp: 120,
    jar: 'jar-mayo',
    jarCount: 1,
    supplies: { resin: 3, fiber: 3 },
    colors: { skin: '#c68b63', jacket: '#234b76' },
    outfit: { helmet: '#7ec8e3', style: 'buzz', hair: '#1f2329', beard: 'full', glasses: 'none' },
    face: { gen: 33119 },
    challenge: 'Caught you on the flats! Out here, if I spot you, our bugs settle the right-of-way.',
    defeatLine: 'Cracked Slab’s shell right down the seam. Fair wind to you—take the stake.',
    victoryLine: 'The tide takes everyone who gets careless. Back to camp with you.',
    stance: 'defensive',
    squad: [
      { species: 'isotelus', name: 'Slab', evo: 1, gear: 0.06, defense: 0.06 },
    ],
  },
  {
    id: 'red-gorge-takahashi',
    name: 'Foreman Ren Takahashi',
    title: 'Gorge Enforcer',
    region: 3,
    x: 160,
    z: -155,
    baseYaw: -Math.PI * 0.5,
    mode: 'patrol',
    patrolDx: 10,
    patrolDz: 0,
    patrolRate: 0.42,
    sightRange: 25,
    sightHalfAngle: 0.68,
    baseLevel: 20,
    levelBoost: 3,
    purse: 900,
    xp: 150,
    jar: 'jar-mayo',
    jarCount: 1,
    supplies: { resin: 4, fiber: 3 },
    colors: { skin: '#e4b892', jacket: '#8f2626' },
    outfit: { helmet: '#f05a28', style: 'short', hair: '#151519', beard: 'none', glasses: 'shades' },
    face: { gen: 44193 },
    challenge: 'Red Gorge is my beat. You walked into my sightline—drop your pack and battle!',
    defeatLine: 'Alright, alright—you’ve got real grit. Here’s your cut from the gorge ledger.',
    victoryLine: 'Not even close. Red Gorge chews up soft partners.',
    stance: 'aggressive',
    squad: [
      { species: 'anomalocaris', name: 'Peytoia', evo: 1, gear: 0.06, defense: 0.06 },
    ],
  },
  {
    id: 'fern-hollow-calloway',
    name: 'Warden Cleo Calloway',
    title: 'Hollow Stalker',
    region: 4,
    x: 24,
    z: 479,
    baseYaw: Math.PI,
    mode: 'patrol',
    patrolDx: 12,
    patrolDz: 0,
    patrolRate: 0.44,
    sightRange: 26,
    sightHalfAngle: 0.7,
    baseLevel: 23,
    levelBoost: 3,
    purse: 1150,
    xp: 200,
    jar: 'jar-shopvac',
    jarCount: 1,
    supplies: { resin: 4, fiber: 4 },
    colors: { skin: '#8d5534', jacket: '#2d5a27' },
    outfit: { helmet: '#92c951', style: 'long', hair: '#1b1411', beard: 'none', glasses: 'none' },
    face: { gen: 55241 },
    challenge: 'You made it past the inner ring—impressive. Now face a two-bug Hollow squad!',
    defeatLine: 'Both of mine down. You’ve earned safe passage through Fern Hollow.',
    victoryLine: 'Outer-valley trainers don’t fight one-on-one. Train harder and try again.',
    stance: 'aggressive',
    squad: [
      { species: 'arthropleura', name: 'Howick', evo: 2, gear: 0.06, defense: 0.06 },
      { species: 'chimerarachne', name: 'Amberfang', evo: 1, gear: 0.06, defense: 0.06 },
    ],
  },
  {
    id: 'glasswood-mercer',
    name: 'Prospector Jude Mercer',
    title: 'Glasswood Ace',
    region: 5,
    x: 486,
    z: 78,
    baseYaw: -Math.PI * 0.6,
    mode: 'scan',
    sweepArc: 1.3,
    sweepRate: 0.65,
    sightRange: 27,
    sightHalfAngle: 0.7,
    baseLevel: 25,
    levelBoost: 4,
    purse: 1350,
    xp: 240,
    jar: 'jar-shopvac',
    jarCount: 1,
    supplies: { resin: 5, fiber: 4 },
    colors: { skin: '#f0ccb0', jacket: '#4d3b78' },
    outfit: { helmet: '#d6b4ff', style: 'short', hair: '#6b4e2e', beard: 'mustache', glasses: 'shades' },
    face: { gen: 66307 },
    challenge: 'I spotted your headlamp a ridge ago. My Glasswood duo never lets a challenger pass!',
    defeatLine: 'Shattered my ironclad wall—that was championship-caliber commanding.',
    victoryLine: 'Glasswood eats ambition for breakfast. Nurse Hikari’s waiting.',
    stance: 'balanced',
    squad: [
      { species: 'titanomyrma', name: 'Empress', evo: 2, gear: 0.06, defense: 0.06 },
      { species: 'phloeodes', name: 'Ironclad', evo: 2, gear: 0.06, defense: 0.06 },
    ],
  },
  {
    id: 'salt-flats-delgado',
    name: 'Captain Inez Delgado',
    title: 'Salt Flats Duelist',
    region: 6,
    x: -523,
    z: -73,
    baseYaw: Math.PI * 0.35,
    mode: 'patrol',
    patrolDx: 0,
    patrolDz: 12,
    patrolRate: 0.48,
    sightRange: 27,
    sightHalfAngle: 0.72,
    baseLevel: 27,
    levelBoost: 4,
    purse: 1600,
    xp: 280,
    jar: 'jar-shopvac',
    jarCount: 1,
    supplies: { resin: 5, fiber: 5 },
    colors: { skin: '#c98e6b', jacket: '#1c6b75' },
    outfit: { helmet: '#f4d35e', style: 'bun', hair: '#1d1816', beard: 'none', glasses: 'shades' },
    face: { gen: 77419 },
    challenge: 'Nowhere to hide on the Salt Flats! Our eyes met—send out your partner!',
    defeatLine: 'You outlasted Willwerath and Ball’s Pyramid both. Respect—take the bounty.',
    victoryLine: 'Outclassed on open salt. Regroup at camp and bring everything you’ve got.',
    stance: 'aggressive',
    squad: [
      { species: 'jaekelopterus', name: 'Willwerath', evo: 2, gear: 0.06, defense: 0.06 },
      { species: 'dryococelus', name: "Ball's Pyramid", evo: 2, gear: 0.06, defense: 0.06 },
    ],
  },
  {
    id: 'cinder-ridge-harlan',
    name: 'Chief Vance Harlan',
    title: 'Apex Surveyor',
    region: 7,
    x: 4,
    z: -480,
    baseYaw: 0,
    mode: 'scan',
    sweepArc: 1.4,
    sweepRate: 0.72,
    sightRange: 28,
    sightHalfAngle: 0.74,
    baseLevel: 29,
    levelBoost: 5,
    purse: 2200,
    xp: 360,
    jar: 'jar-shopvac',
    jarCount: 2,
    supplies: { resin: 6, fiber: 6 },
    colors: { skin: '#b37a52', jacket: '#22242a' },
    outfit: { helmet: '#ffb703', style: 'buzz', hair: '#8d9299', beard: 'full', glasses: 'shades' },
    face: { gen: 88513 },
    challenge: 'You climbed all the way to Cinder Ridge? Good. Survive my three-bug Apex team—no escape!',
    defeatLine: 'Unbelievable. You beat the strongest squad in Shaft 13. The apex purse is yours.',
    victoryLine: 'Cinder Ridge belongs to the best. Come back when your partner can weather the fire.',
    stance: 'aggressive',
    squad: [
      { species: 'anomalocaris', name: 'Apex', evo: 2, shiny: true, gear: 0.06, defense: 0.06 },
      { species: 'megachile', name: 'Bacan', evo: 2, gear: 0.06, defense: 0.06 },
      { species: 'jaekelopterus', name: 'Deepclaw', evo: 2, gear: 0.06, defense: 0.06 },
    ],
  },
];

export const TRAINER_BY_ID = Object.fromEntries(TRAINERS.map((t) => [t.id, t]));

export function validTrainers(h) {
  if (h?.trainers == null) return true;
  if (typeof h.trainers !== 'object' || Array.isArray(h.trainers)) return false;
  return Object.entries(h.trainers).every(
    ([id, day]) => Object.hasOwn(TRAINER_BY_ID, id) && typeof day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(day)
  );
}

export function validTrainerBattle(b) {
  if (b == null) return true;
  if (typeof b !== 'object' || Array.isArray(b)) return false;
  return (
    typeof b.id === 'string' &&
    b.id.length > 0 &&
    Object.hasOwn(TRAINER_BY_ID, b.trainerId) &&
    ['ambush', 'active', 'resolved'].includes(b.phase) &&
    typeof b.seed === 'string' &&
    Array.isArray(b.choices) &&
    b.choices.every((c) => typeof c === 'string') &&
    b.playerFighter != null &&
    typeof b.playerFighter === 'object' &&
    b.trainerFighter != null &&
    typeof b.trainerFighter === 'object'
  );
}

export function isTrainerDefeated(h, trainerId, nowMs) {
  if (!h?.trainers?.[trainerId]) return false;
  return h.trainers[trainerId] === mineDay(nowMs);
}

export function initTrainers() {
  return TRAINERS.map((def) => ({
    ...def,
    x: def.x,
    z: def.z,
    yaw: def.baseYaw,
    speed: 0,
    lockedOn: null,
  }));
}

function wrapAngle(a) {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

export function stepTrainers(list, t, sea, players = {}) {
  for (const tr of list) {
    // If any active player is currently locked in a battle with this trainer, face them and hold still.
    const engaged = Object.values(players).find(
      (p) => p?.trainerBattle?.trainerId === tr.id && p.trainerBattle.phase !== 'resolved'
    );
    if (engaged) {
      tr.yaw = Math.atan2(engaged.x - tr.x, tr.z - engaged.z);
      tr.speed = 0;
      tr.lockedOn = engaged.id;
      continue;
    }
    tr.lockedOn = null;
    if (tr.mode === 'patrol') {
      const phase = Math.sin(t * tr.patrolRate);
      const vel = Math.cos(t * tr.patrolRate) * tr.patrolRate;
      const nx = tr.x !== undefined ? TRAINER_BY_ID[tr.id].x + tr.patrolDx * phase : tr.x;
      const nz = tr.z !== undefined ? TRAINER_BY_ID[tr.id].z + tr.patrolDz * phase : tr.z;
      if (!blocked(nx, nz, false, sea) && !deepWater(nx, nz, sea) && !inCamp({ x: nx, z: nz })) {
        const dx = nx - tr.x;
        const dz = nz - tr.z;
        tr.x = nx;
        tr.z = nz;
        const vx = tr.patrolDx * vel;
        const vz = tr.patrolDz * vel;
        if (Math.hypot(vx, vz) > 0.05) {
          tr.yaw = Math.atan2(vx, -vz);
          tr.speed = Math.min(2.6, Math.hypot(dx, dz) / 0.05);
        } else {
          tr.speed = 0;
        }
      } else {
        tr.speed = 0;
      }
    } else {
      tr.yaw = tr.baseYaw + Math.sin(t * tr.sweepRate) * tr.sweepArc;
      tr.speed = 0;
    }
  }
}

/**
 * Server-authoritative line-of-sight check.
 * Obstacles (trees, rocks, terrain ridges) block sight via clearLine().
 * Never triggers inside camp, while swimming/diving, or when partner is fainted.
 */
export function trainerSees(tr, p, sea) {
  if (!p || p.safe || inCamp(p) || p.swimming || p.diving) return false;
  if (!p.hp || !p.partner?.hp) return false;
  if (p.trainerBattle || p.duel || p.drill) return false;
  const d = distance(tr, p);
  const maxRange = p.sneaking ? Math.max(12, tr.sightRange * 0.68) : tr.sightRange;
  if (d > maxRange) return false;
  if (!clearLine(tr, p, sea)) return false;
  // Close personal bubble: stepping right behind or beside a trainer still gets you spotted.
  if (d <= 5.5) return true;
  const bearing = Math.atan2(p.x - tr.x, tr.z - p.z);
  const diff = Math.abs(wrapAngle(bearing - tr.yaw));
  return diff <= tr.sightHalfAngle;
}

export function trainerLevelFor(def, playerLevel) {
  const pl = Number.isFinite(playerLevel) ? Math.floor(playerLevel) : 10;
  return Math.min(LEVEL_CAP, Math.max(def.baseLevel, pl + (def.levelBoost || 2)));
}

export function buildTrainerFighter(def, playerLevel) {
  const level = trainerLevelFor(def, playerLevel);
  const makeMember = (entry, idx) => {
    const lv = Math.min(LEVEL_CAP, Math.max(10, level - idx));
    const evo = entry.evo || 0;
    return {
      id: `${def.id}:${idx}`,
      species: entry.species,
      name: entry.name || givenName(entry.species),
      level: lv,
      health: 100,
      mood: 100,
      gear: entry.gear ?? 0.06,
      defense: entry.defense ?? 0.06,
      ...(entry.shiny ? { shiny: true } : {}),
      ...(evo ? { evo } : {}),
      battle: battleFor(entry.species, lv, 0, { stance: def.stance || 'aggressive' }, evo),
    };
  };
  const party = def.squad.map(makeMember);
  return { ...party[0], party };
}

export function normalizePlayerFighter(p) {
  const f = p.combatFighter || {};
  const species = f.species || p.partner.species;
  const level = Math.max(1, Math.min(LEVEL_CAP, Math.floor(f.level || p.partner.level || 1)));
  const evo = f.evo || p.partner.evo || 0;
  const healthPct = p.partner.maxHp > 0 ? Math.max(1, Math.min(100, Math.round((p.partner.hp / p.partner.maxHp) * 100))) : 100;
  return {
    species,
    name: f.name || p.partner.name || givenName(species),
    level,
    health: healthPct,
    mood: f.mood ?? 95,
    gear: f.gear || 0,
    defense: f.defense || 0,
    ...(f.mythril ? { mythril: true } : {}),
    ...(f.lifetimePartner ? { lifetimePartner: true } : {}),
    ...(f.style ? { style: f.style } : {}),
    ...(f.shiny || p.partner.shiny ? { shiny: true } : {}),
    ...(evo ? { evo } : {}),
    ...(f.donorSpecies ? { donorSpecies: f.donorSpecies } : {}),
    ...(f.botched ? { botched: f.botched } : {}),
    legacyAbilities: f.legacyAbilities || 0,
    battle: f.battle || battleFor(species, level, f.legacyAbilities || 0, null, evo),
    ...(f.gym ? { gym: f.gym } : {}),
    ...(f.gymBuff ? { gymBuff: f.gymBuff } : {}),
  };
}

export function startTrainerAmbush(p, tr, t, nowMs) {
  const def = TRAINER_BY_ID[tr.id] || tr;
  const playerFighter = normalizePlayerFighter(p);
  const trainerFighter = buildTrainerFighter(def, playerFighter.level);
  const seed = `s13-${def.id}-${p.id}-${Math.floor(nowMs)}`;
  return {
    id: randomUUID(),
    trainerId: def.id,
    phase: 'ambush',
    ambushUntil: t + AMBUSH_SECONDS,
    seed,
    playerFighter,
    trainerFighter,
    choices: [],
    outcome: null,
    rewards: null,
  };
}

/**
 * Smart tactical AI choice for NPC trainers: uses Grit Surge on high-impact
 * attacks when Grit is full, otherwise delegates to bout.js's pickFor AI.
 */
function pickTrainerChoice(S) {
  const s = S.side[1];
  if (s.grit >= GRIT_MAX) {
    const st = moveStates(S, 1);
    const moves = s.moves.filter((m) => m.unlocked && !st[m.id]?.blocked && !m.still);
    if (moves.length) {
      moves.sort((a, b) => (b.power || 0) - (a.power || 0));
      return 'surge:' + moves[0].id;
    }
  }
  return undefined; // bout.js pickFor picks optimal move for trainer's stance
}

export function replayTrainerBout(battle) {
  const S = startBout(battle.playerFighter, battle.trainerFighter, battle.seed);
  for (const choice0 of battle.choices || []) {
    if (S.over) break;
    const choice1 = pickTrainerChoice(S);
    stepBout(S, choice0, choice1);
  }
  return S;
}

export function stepTrainerMove(battle, rawMoveId) {
  if (!battle || battle.phase !== 'active') return null;
  const S = replayTrainerBout(battle);
  if (S.over) return { S, alreadyOver: true };
  const wantSurge = typeof rawMoveId === 'string' && rawMoveId.startsWith('surge:');
  const moveId = wantSurge ? rawMoveId.slice(6) : rawMoveId;
  const states = moveStates(S, 0);
  const picked = S.side[0].moves.find((m) => m.id === moveId && m.unlocked && !states[m.id]?.blocked);
  if (!picked) return { error: 'That move is not available right now.' };
  const choice0 = wantSurge && S.side[0].grit >= GRIT_MAX && !picked.still ? 'surge:' + picked.id : picked.id;
  const choice1 = pickTrainerChoice(S);
  const events = stepBout(S, choice0, choice1);
  battle.choices.push(choice0);
  if (S.over) {
    battle.phase = 'resolved';
    battle.outcome = S.winner === 0 ? 'win' : 'loss';
  }
  return { S, events, over: S.over, winner: S.winner };
}

/**
 * Failsafe view. A saved trainer battle that cannot be replayed (corrupt
 * fighter, unknown trainer, bad choices) must never freeze the miner forever
 * or throw inside the snapshot and pause the whole expedition. Such a battle
 * is reported as broken so the caller can release the miner.
 */
export function safeTrainerBattleView(battle, t) {
  if (!battle) return { view: null, broken: false };
  try {
    if (!validTrainerBattle(battle)) return { view: null, broken: true };
    const view = trainerBattleView(battle, t);
    if (!view || !view.trainer || !['ambush', 'active', 'resolved'].includes(view.phase)) return { view: null, broken: true };
    if (view.phase !== 'resolved' && (!view.player || !view.enemy || !Array.isArray(view.moves))) return { view: null, broken: true };
    if (view.phase === 'active' && !view.moves.some((m) => !m.blocked)) {
      // Every move blocked would leave the miner with nothing to press.
      return { view, broken: !view.moves.length };
    }
    return { view, broken: false };
  } catch {
    return { view: null, broken: true };
  }
}

export function trainerBattleView(battle, t) {
  if (!battle) return null;
  const def = TRAINER_BY_ID[battle.trainerId];
  if (!def) return null;
  const S = replayTrainerBout(battle);
  const pSide = S.side[0];
  const eSide = S.side[1];
  const enemySquad = (S.party?.[1] || []).map((slot, idx) => ({
    slot: idx,
    species: slot.fighter.species,
    name: slot.fighter.name,
    level: slot.fighter.level,
    hp: idx === S.active[1] ? S.hp[1] : slot.hp,
    maxHp: slot.maxHp,
    active: idx === S.active[1],
    fainted: (idx === S.active[1] ? S.hp[1] : slot.hp) <= 0,
  }));
  const recentLogs = S.rounds.slice(-4).map((r) => ({
    round: r.round,
    by: r.by,
    move: r.ability || r.moveId || '',
    damage: r.dmg || 0,
    heal: r.healed || 0,
    text: r.line || '',
  }));
  return {
    id: battle.id,
    trainerId: def.id,
    phase: battle.phase,
    ambushLeft: battle.phase === 'ambush' ? Math.max(0, +(battle.ambushUntil - t).toFixed(2)) : 0,
    canFlee: false,
    round: S.round,
    outcome: battle.outcome,
    rewards: battle.rewards || null,
    trainer: {
      id: def.id,
      name: def.name,
      title: def.title,
      region: regions[def.region] || 'Shaft 13',
      challenge: def.challenge,
      defeatLine: def.defeatLine,
      victoryLine: def.victoryLine,
      purse: def.purse,
      xp: def.xp,
    },
    player: {
      species: pSide.c.species,
      name: pSide.c.name,
      type: typeOf(pSide.c.species),
      level: pSide.c.level,
      hp: Math.max(0, S.hp[0]),
      maxHp: S.maxHp[0],
      grit: pSide.grit || 0,
      gritMax: GRIT_MAX,
      evo: pSide.c.evo || 0,
      shiny: !!pSide.c.shiny,
    },
    enemy: {
      species: eSide.c.species,
      name: eSide.c.name,
      type: typeOf(eSide.c.species),
      level: eSide.c.level,
      hp: Math.max(0, S.hp[1]),
      maxHp: S.maxHp[1],
      grit: eSide.grit || 0,
      gritMax: GRIT_MAX,
      evo: eSide.c.evo || 0,
      shiny: !!eSide.c.shiny,
      squad: enemySquad,
    },
    moves: battle.phase === 'active'
      ? (() => {
          const st = moveStates(S, 0);
          return pSide.moves.filter((m) => m.unlocked).map((m) => ({
            id: m.id,
            name: m.name,
            type: m.type || typeOf(pSide.c.species),
            power: m.power || 0,
            effect: m.effect || null,
            still: !!m.still,
            uses: m.uses || null,
            left: st[m.id]?.left ?? null,
            blocked: st[m.id]?.blocked || null,
            readyIn: st[m.id]?.readyIn || 0,
            summary: m.description || m.summary || '',
          }));
        })()
      : [],
    logs: recentLogs,
  };
}

export function trainersSnapshot(list, p, h, nowMs) {
  const out = [];
  for (const tr of list) {
    if (distance(tr, p) >= 110) continue;
    const defeated = isTrainerDefeated(h, tr.id, nowMs);
    const alert = p.trainerBattle?.trainerId === tr.id && p.trainerBattle.phase !== 'resolved';
    const lead = tr.squad[0];
    const level = trainerLevelFor(tr, p.partner?.level);
    // Position the trainer's signature bug right beside them on their right flank.
    const bugX = tr.x + Math.cos(tr.yaw) * 1.65 + Math.sin(tr.yaw) * 0.55;
    const bugZ = tr.z + Math.sin(tr.yaw) * 1.65 - Math.cos(tr.yaw) * 0.55;
    const hp = combatStats(level, lead.species, lead.evo || 0).maxHp;
    out.push({
      id: 'trainer-' + tr.id,
      trainerId: tr.id,
      name: tr.name,
      title: tr.title,
      region: regions[tr.region] || 'Shaft 13',
      x: tr.x,
      z: tr.z,
      yaw: tr.yaw,
      heading: tr.yaw,
      speed: tr.speed || 0,
      colors: tr.colors,
      outfit: tr.outfit,
      face: tr.face,
      sightRange: tr.sightRange,
      sightHalfAngle: tr.sightHalfAngle,
      defeated,
      alert,
      squadSize: tr.squad.length,
      level,
      purse: tr.purse,
      bug: {
        id: 'trainer-bug-' + tr.id,
        species: lead.species,
        name: lead.name,
        level,
        evo: lead.evo || 0,
        shiny: !!lead.shiny,
        x: bugX,
        z: bugZ,
        yaw: tr.yaw,
        hp: defeated ? 0 : hp,
        maxHp: hp,
      },
    });
  }
  return out;
}
