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

import { TRAINER_DUELS_LIVE, DUEL_TRICK_CARDS, TRAINERS, TRAINER_BY_ID } from './trainerRoster.js';
export { TRAINER_DUELS_LIVE, DUEL_TRICK_CARDS, TRAINERS, TRAINER_BY_ID };

export function isTrainerDuelsLive() {
  return TRAINER_DUELS_LIVE || process.env.BBA_FORCE_TRAINER_DUELS === '1';
}

const TRICK_ID_SET = new Set(DUEL_TRICK_CARDS.map((c) => c.id));

function attachDuelTricks(S) {
  const s0 = S?.side?.[0];
  if (!s0 || !Array.isArray(s0.moves)) return S;
  for (const card of DUEL_TRICK_CARDS) {
    if (!s0.moves.some((m) => m.id === card.id)) {
      s0.moves.push({ ...card });
    }
  }
  return S;
}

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
  if (!p || p.safe || inCamp(p) || p.swimming || p.diving || p.burned) return false;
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
  const S = attachDuelTricks(startBout(battle.playerFighter, battle.trainerFighter, battle.seed));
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
  const mapLog = (r) => ({
    round: r.round,
    by: r.by,
    move: r.ability || r.moveId || '',
    moveId: r.moveId || '',
    moveType: r.moveType || null,
    effect: r.effect || null,
    damage: r.dmg || 0,
    heal: r.healed || 0,
    back: r.back || 0,
    hit: r.hit !== false,
    critical: !!r.critical,
    parried: !!r.parried,
    shattered: !!r.shattered,
    surged: !!r.surged,
    swapTo: r.swapTo ?? null,
    hp: Array.isArray(r.hp) ? [...r.hp] : null,
    text: r.line || '',
  });
  const recentLogs = S.rounds.slice(-4).map(mapLog);
  const lastRoundEvents = S.round > 0 ? S.rounds.filter((r) => r.round === S.round).map(mapLog) : [];
  const cardStatsOf = (side) => {
    const scale = side.stats?.statScale || 1;
    return {
      atk: Math.round((side.st?.atk || 5) * scale * 100),
      def: Math.round((side.st?.def || 5) * scale * 100),
      spd: Math.round((side.st?.spd || 5) * scale * 100),
    };
  };
  const pCardStats = cardStatsOf(pSide);
  const eCardStats = cardStatsOf(eSide);
  const st0 = battle.phase === 'active' ? moveStates(S, 0) : null;
  const formatMove = (m) => ({
    id: m.id,
    name: m.name,
    kind: m.kind || (m.still ? 'skill' : 'attack'),
    type: m.moveType || m.type || typeOf(pSide.c.species),
    power: m.power || 0,
    effect: m.effect || null,
    still: !!m.still,
    uses: m.uses || null,
    left: st0?.[m.id]?.left ?? null,
    blocked: st0?.[m.id]?.blocked || null,
    readyIn: st0?.[m.id]?.readyIn || 0,
    summary: m.description || m.summary || '',
  });
  return {
    id: battle.id,
    trainerId: def.id,
    duelMode: isTrainerDuelsLive(),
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
      colors: def.colors,
      outfit: def.outfit,
      face: def.face,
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
      style: pSide.c.style || null,
      donorSpecies: pSide.c.donorSpecies || null,
      ...pCardStats,
      status: {
        guard: pSide.guard > 0,
        parry: pSide.parry > 0,
        venom: !!pSide.venom,
        weaken: pSide.weaken < 1,
      },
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
      style: eSide.c.style || null,
      ...eCardStats,
      status: {
        guard: eSide.guard > 0,
        parry: eSide.parry > 0,
        venom: !!eSide.venom,
        weaken: eSide.weaken < 1,
      },
      squad: enemySquad,
    },
    moves: battle.phase === 'active'
      ? pSide.moves.filter((m) => m.unlocked && !TRICK_ID_SET.has(m.id)).map(formatMove)
      : [],
    tricks: battle.phase === 'active'
      ? pSide.moves.filter((m) => m.unlocked && TRICK_ID_SET.has(m.id)).map(formatMove)
      : [],
    logs: recentLogs,
    lastRoundEvents,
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
