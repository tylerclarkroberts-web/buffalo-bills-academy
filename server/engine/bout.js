// Server-decided simultaneous-round fights. Both bugs lock their moves for the round, then act in Priority
// (+3 swap, +2 brace / clam up / play dead / jump the gun, +1 lie in wait / startle, 0 standard) and effective Speed order.
// There are no cooldowns: moves are held back by uses a fight, hit chance, or extras that fade when repeated.
import { LEVEL_CAP, lifetimeRate } from './creatures.js';
import { battleFor, combatStats, effectiveStats, movesFor, STANCES, TRAIT, STILL_EFFECTS, REPEAT_FADE } from './bug-combat.js';
import { moveTypeEdge, typeOf, rarityOf, edge } from './bug-types.js';
import { POWER_CAP } from './gym.js';
import { rng as mulberry32 } from './maze.js';
import { seedOf as hash } from './fight.js';

export const GRIT_MAX = 3;
export const MAX_ROUNDS = 30; // move actions across up to 15 simultaneous rounds
export const POWER_SCALE = 0.5;
export const GEAR_CAP = 0.06;
export const DEFENSE_GEAR_CAP = 0.16; // Mythril Coat (secret Great Hall find) goes past the 6% store cap
export const MYTHRIL_PASSIVE = 0.10; // True-silver: a further 10% off every hit while the Mythril Coat is worn

export const QUIRKS = ['lazy', 'berserk', 'haywire'];
export const MAN_QUIRKS = ['polite', 'salaried', 'squeamish'];
export const QUIRK = {
  lazy: { skip: 0.08 }, berserk: { power: 0.2, open: 0.25 },
  haywire: { low: 0.4, span: 1.5, self: 0.06, hp: 0.06 },
  polite: { chance: 0.5 }, salaried: { after: 6, power: 0.9 }, squeamish: { below: 0.5, pull: 0.5 },
};
export const LUNCH_CAP = 15;
const scaleHp = (base, mult) => Math.max(1, Math.round(base * mult));

export const RULES = {
  dodgeball: { every: 3, power: 0.25 }, cough: { chance: 0.12 }, flood: { from: 7, hp: 3 }, // was 9; without cooldowns fights with Gil run about a third shorter
  flicker: { every: 3, aim: 0.22 }, grill: { every: 4, power: 0.3, flare: 0.1 }, rage: { power: 0.25 },
  mulligan: { tries: 3 }, rewind: { at: 0.25, to: 0.45 }, retake: { tries: 2 },
  encore: { power: 0.2 }, inspect: { low: 0.85, span: 0.2 }, bestinshow: { bare: 0.08 }, pull: { power: 0.5, aim: 0.18 },
  web: { power: 0.12, aim: 0.05 }, conscience: { heal: 7 }, sing: { heal: 3 }, telepod: { at: 0.35 },
};
const ruled = (S, rule) => S.side.some((q) => q.c.rule === rule);

export const PRIZE = { mitt: 0.1, popcorn: 2 };
const has = (q, prize) => !!q.c.prizes?.includes(prize);
const trainedOf = (c) => Math.max(0, Math.min(0.5, Number(c.trained) || 0));
const gymOf = (c) => Math.max(0, Math.min(POWER_CAP, Number(c.gym) || 0));
const bulkOf = (c) => Math.max(0, Math.min(0.2, Number(c.bulk) || 0));
const slowOf = (c) => Math.max(0, Math.min(0.15, Number(c.slow) || 0));
const flexOf = (c) => Math.max(0, Math.min(0.5, Number(c.flex) || 0)); // the Bug Gym: a juiced bug's chance to waste its turn flexing
const ball = (s, turnNo) => s.c.rule === 'dodgeball' && turnNo % RULES.dodgeball.every === 0;

/** Whether side `i`'s upcoming turn triggers its leader's house rule tell. */
export const tellDue = (S, i) => {
  const q = S.side[i], rule = q.c.rule;
  return ball(q, q.turn + 1)
    || (rule === 'flood' && S.turn + 2 >= RULES.flood.from - 2 && S.turn + 1 <= RULES.flood.from)
    || (rule === 'flicker' && ((S.turn + 1) % RULES.flicker.every === 0 || (S.turn + 2) % RULES.flicker.every === 0))
    || (rule === 'grill' && (q.turn + 1) % RULES.grill.every === 0)
    || (rule === 'linger' && !S.side[1 - i].venom)
    || (rule === 'telepod' && !q.podded && S.hp[i] / S.maxHp[i] < RULES.telepod.at + 0.15)
    || (rule === 'rewind' && !q.rewound && S.hp[i] / S.maxHp[i] < RULES.rewind.at + 0.15)
    || (rule === 'dark' && nextMove(S, i).effect === 'pierce');
};

const PRIORITY = {
  aggressive: ['pierce', 'venom', 'egg', 'drain', 'jam', 'weaken', 'spines', 'guard', 'bounce', 'heal'],
  defensive: ['heal', 'bounce', 'guard', 'spines', 'drain', 'weaken', 'jam', 'egg', 'venom', 'pierce'],
};
const STILL = STILL_EFFECTS;
const findMove = (s, id) => s.moves.find((move) => move.id === id);
const raftNeutral = (s, target, moveType = s.ty) => (s.t === 'solenopsis' && target.ty === 'water') || (target.t === 'solenopsis' && moveType === 'water');

const gainGrit = (S, i, n = 1) => {
  const s = S.side[i];
  if (!s || ((s.t === 'steeze' || s.c.species === 'steeze') && s.evo < 1)) return 0;
  const before = s.grit || 0;
  s.grit = Math.min(GRIT_MAX, before + n);
  return s.grit - before;
};

function initCombatant(c) {
  const lvl = Math.max(1, Math.min(LEVEL_CAP, Number.isFinite(c.level) ? Math.floor(c.level) : 3));
  const evo = Number(c.evo) || 0;
  const rarity = c.plain ? 0 : rarityOf(c.species);
  const battle = battleFor(c.species, lvl, c.legacyAbilities, c.battle, evo);
  const stats = combatStats(lvl, c.species, c.plain ? 0 : evo, Boolean(c.plain));
  const stance = STANCES[battle.stance];
  // Outgoing damage only. Healing, max HP and environmental effects keep
  // their own scales. Counter percentages feed both move odds and play.
  const rate = lifetimeRate(c);
  const moves = movesFor(c.species, lvl, c.legacyAbilities, evo);
  const damageScale = stats.damageMultiplier * rate;
  const state = {
    c, lvl, t: c.plain ? null : c.species, ty: c.plain ? null : typeOf(c.species), rarity, evo: c.plain ? -1 : evo,
    donorTy: !c.plain && evo === 2 && c.donorSpecies ? typeOf(c.donorSpecies) : null,
    st: effectiveStats(c.species, c.plain ? 0 : evo), battle, stats, stance,
    moves: rate === 1 ? moves : moves.map(move => {
      if (move.bounce) return { ...move, bounce: move.bounce * rate };
      if (move.back) return { ...move, back: move.back * rate };
      if (move.spines) return { ...move, spines: move.spines * rate };
      return move;
    }),
    damageScale,
    boost: (1 + trainedOf(c)) * (1 + gymOf(c)) * damageScale * (1 + Math.max(0, Math.min(100, c.mood ?? 60)) / 1000)
      * (1 + Math.max(0, Math.min(GEAR_CAP, Number(c.gear) || 0))) * stance.damage * (c.botched === 'berserk' ? 1 + QUIRK.berserk.power : 1),
    ward: (1 - Math.max(0, Math.min(c.mythril ? DEFENSE_GEAR_CAP : GEAR_CAP, Number(c.defense) || 0))) * (c.mythril ? 1 - MYTHRIL_PASSIVE : 1),
    lunch: Number(c.lunch?.heal) > 0 ? { name: String(c.lunch.name || 'packed lunch'), heal: Math.min(LUNCH_CAP, Math.round(Number(c.lunch.heal))) } : null,
    ate: false, turn: 0, readyAt: {}, usedAt: {}, used: {}, rep: 0, guard: 0, guardLeft: 0, weaken: 1, venom: null, lastSpecial: null,
    bounce: 0, parry: 0, parryBack: 0, dead: null, heckled: 0, spines: 0, egg: null, jam: null, grit: 0, halfGrit: false,
    attacks: 0, streak: 0, kick: false, blind: false, skip: false, damaged: false, mask: true, still: true,
    popped: false, spots: 0, regen: 0, flashed: false, again: false, met: false, grip: false, sung: false,
    moulted: false, jumped: false, landed: 0, sprays: 0, burst: false,
  };
  const mHp = Math.round(stats.maxHp * (1 + trainedOf(c)) * (1 + bulkOf(c))); // 65 Grams is already in stats.maxHp
  const h = Number(c.health);
  const curHp = Number.isFinite(h) && h < 100 ? Math.max(1, Math.ceil((mHp * Math.max(0, h)) / 100)) : mHp;
  return { state, maxHp: mHp, hp: curHp };
}

export function startBout(a, b, seed) {
  const R = mulberry32(hash(`${seed}`) ^ hash(a.species) ^ (hash(b.species) << 1));
  const init = [a, b].map((c) => initCombatant(c));
  const side = init.map((x) => x.state);
  for (const s of side) {
    if (s.t === 'bocydium') { const k = ['atk', 'def', 'spd'][Math.floor(R() * 3)]; s.st = { ...s.st, [k]: s.st[k] + 1 }; s.globes = k; }
  }
  const maxHp = init.map((x) => x.maxHp);
  const hp = init.map((x) => x.hp);
  const spd0 = side[0].st.spd * side[0].stats.statScale * (1 - slowOf(a));
  const spd1 = side[1].st.spd * side[1].stats.statScale * (1 - slowOf(b));
  let by = Math.abs(spd0 - spd1) > 1e-6 ? (spd0 > spd1 ? 0 : 1) : (R() < 0.5 ? 0 : 1);
  const quick = side.map((s) => s.t === 'mantispa');
  if (quick[0] !== quick[1]) by = quick[0] ? 0 : 1;
  // Initialize any extra squad members after lead RNG draws so 1v1 bouts stay identical bit-for-bit.
  const party = [a, b].map((c, idx) => {
    const rawList = Array.isArray(c.party) && c.party.length ? c.party.slice(0, 3) : [c];
    const leadEntry = { slot: 0, state: side[idx], maxHp: maxHp[idx], hp: hp[idx], bornAt: rawList[0]?.bornAt ?? c.bornAt ?? null, id: rawList[0]?.id ?? c.id ?? null, fighter: { ...c, party: undefined }, entered: true };
    const extras = rawList.slice(1).map((m, j) => {
      const built = initCombatant(m);
      if (built.state.t === 'bocydium') { const k = ['atk', 'def', 'spd'][Math.floor(R() * 3)]; built.state.st = { ...built.state.st, [k]: built.state.st[k] + 1 }; built.state.globes = k; }
      return { slot: j + 1, state: built.state, maxHp: built.maxHp, hp: built.hp, bornAt: m.bornAt ?? null, id: m.id ?? null, fighter: { ...m, party: undefined }, entered: false };
    });
    return [leadEntry, ...extras];
  });
  return {
    R, side, hp, maxHp, startHp: [...hp], party, active: [0, 0], allowKoSwap: [false, false],
    startFighters: [a, b].map((c) => ({ ...c, party: undefined })), by, round: 0, turn: 0, queued: [null, null], rounds: [], over: false, winner: null,
  };
}

export function canSwap(S, sideIdx, toSlot) {
  const squad = S?.party?.[sideIdx];
  if (!squad || !Number.isInteger(toSlot) || toSlot === S.active?.[sideIdx]) return false;
  return !!(squad[toSlot] && squad[toSlot].hp > 0);
}

function performSwap(S, sideIdx, toSlot) {
  const squad = S.party[sideIdx], cur = squad[S.active[sideIdx]], next = squad[toSlot];
  cur.hp = Math.max(0, S.hp[sideIdx]);
  Object.assign(cur.state, { guard: 0, guardLeft: 0, bounce: 0, parry: 0, dead: null, spines: 0, weaken: 1, spots: 0 });
  next.entered = true;
  S.active[sideIdx] = toSlot;
  S.side[sideIdx] = next.state;
  S.hp[sideIdx] = next.hp;
  S.maxHp[sideIdx] = next.maxHp;
}

/** Why a move cannot be used on the bug's coming turn, or null. Jam locks a move for some turns (`readyAt`). */
export function blockedWhy(s, move, turnNo) {
  if (!move.unlocked) return 'locked';
  if (move.id === 'basic') return null;
  if (turnNo < (s.readyAt[move.id] || 0)) return 'jammed';
  if (move.uses && (s.used[move.id] || 0) >= move.uses) return 'used up';
  if (move.effect === 'jump' && turnNo !== 1) return 'first turn only';
  if (s.heckled > 0 && move.still) return 'heckled';
  return null;
}
const usable = (s, move, turnNo) => !blockedWhy(s, move, turnNo);
/** The chance an extra still takes when the same move was used on the bug's last turn too: 100%, 50%, 25%. */
const fadeOf = (s, move) => (move.fades && s.prev === move.id ? REPEAT_FADE ** ((s.rep || 0) + 1) : 1);
const jumpOdds = (S, i, move) => {
  const [base, per, lo, hi] = move.jump, d = S.side[i].st.spd - S.side[1 - i].st.spd;
  return Math.max(lo, Math.min(hi, base + per * d));
};
const attacking = (m) => !!m && !m.still;
const benchEdge = (S, i) => {
  const squad = S.party?.[i], target = S.side[1 - i];
  if (!squad || target.c.plain) return null;
  const next = squad.find((e, idx) => idx !== S.active[i] && e.hp > 0);
  return next ? edge(typeOf(next.fighter.species), target.ty) - edge(S.side[i].ty, target.ty) : null;
};

/**
 * Left alone, a bug picks the move worth most as things stand: power × hit chance × type edge, a little more for an
 * extra that will take, its stance's favourites a little more again. It guesses the foe's move (`look`) to decide
 * whether to clam up, play dead, lie in wait or startle; the guess itself does not look back, so it never loops.
 */
function pickFor(S, i, turnNo, look = true) {
  const s = S.side[i], foe = 1 - i, target = S.side[foe];
  const hpPct = S.hp[i] / S.maxHp[i];
  const edgeOf = (m) => (s.c.plain || target.c.plain || m.still ? 1
    : moveTypeEdge(m.moveType || s.ty, target.ty, { attSpecies: s.t, defSpecies: target.ty ? target.t : null }));
  const pool = ['basic', ...s.battle.specials].map((id) => s.moves.find((m) => m.id === id)).filter((m) => m && usable(s, m, turnNo));
  const foeNext = look ? pickFor(S, foe, target.turn + 1, false) : null;
  const incoming = attacking(foeNext) ? blow(S, foe, foeNext, 1, target.attacks + 1, target.turn + 1, true) : 0;
  const fresh = (m) => fadeOf(s, m) === 1;
  const pref = PRIORITY[s.battle.stance];
  const value = (m) => {
    const e = m.effect, hit = m.power * m.accuracy * edgeOf(m);
    switch (e) {
      case 'heal': return hpPct <= (s.battle.stance === 'defensive' ? 0.65 : 0.55) ? 99 : -1;
      case 'flourish': return m.id === 'basic' ? 0.5 : 1; // Steeze cycles his shows
      case 'bounce': case 'clam': return fresh(m) && incoming >= S.hp[i] * 0.25 ? 30 : -1;
      case 'dead': return incoming >= S.hp[i] ? 98 : -1;
      case 'startle': return foeNext && !foeNext.still || foeNext?.effect === 'heal' ? hit + m.startle * fadeOf(s, m) * (foeNext.effect === 'heal' ? 25 : incoming) : hit;
      case 'jump': return attacking(foeNext) ? jumpOdds(S, i, m) * (m.power * edgeOf(m) + incoming) : -1;
      case 'lurk': return attacking(foeNext) ? hit : -1;
      case 'dash': return (benchEdge(S, i) ?? 0) > 0 ? hit + 20 : benchEdge(S, i) === null && attacking(foeNext) && s.st.spd > target.st.spd ? hit + incoming * 0.4 : -1;
      case 'burst': return blow(S, i, m, 0.8, s.attacks + 1, s.turn + 1, true) >= S.hp[foe] && (incoming >= S.hp[i] || hpPct < S.hp[foe] / S.maxHp[foe]) ? 97 : -1;
      case 'quick': {
        if (blow(S, i, m, 0.85, s.attacks + 1, s.turn + 1, false) >= S.hp[foe]) return hit + 28;
        if (incoming >= S.hp[i] && s.st.spd <= target.st.spd) return hit + 12;
        return hit;
      }
      case 'headbutt': {
        const canFlinch = foeNext && (foeNext.priority || 0) <= 0 && (!foeNext.still || foeNext.effect === 'heal') && s.st.spd >= target.st.spd;
        const spdChance = s.st.spd > target.st.spd ? 1 : 0.5;
        return canFlinch ? hit + m.startle * fadeOf(s, m) * spdChance * (foeNext.effect === 'heal' ? 20 : incoming * 0.8) : hit;
      }
      case 'takedown': {
        if (blow(S, i, m, 0.85, s.attacks + 1, s.turn + 1, false) >= S.hp[foe]) return hit + 6;
        return hpPct <= 0.28 ? hit * 0.55 : hit * (1 - m.recoil * 0.85);
      }
      default: break;
    }
    let extra = 0;
    if (e === 'cleave') extra = (m.criticalChance - 0.08) * hit * 0.5 + (target.guard > 0 ? 3 : 0);
    if (e === 'swift' && aim(S, i, s.moves[0], s.attacks + 1, S.turn + 1, { ownTurn: s.turn + 1 }) < 0.8) extra = 4;
    if (e === 'venom' && !target.venom) extra = 8;
    if (e === 'egg' && !target.egg) extra = 8;
    if (e === 'heckle' && !target.heckled && target.moves.some((x) => x.still && x.unlocked && usable(target, x, target.turn + 1))) extra = S.hp[foe] < S.maxHp[foe] * 0.7 ? 12 : 4;
    if (fresh(m)) {
      if (e === 'guard' && !s.guard) extra = 5;
      if (e === 'weaken' && target.weaken === 1) extra = 5;
      if (e === 'spines' && !s.spines) extra = 5;
      if (e === 'drain' && hpPct < 0.9) extra = 4;
      if (e === 'jam' && target.lastSpecial) extra = 5;
    }
    return (hit + extra) * (pref && pref.slice(0, 3).includes(e) ? 1.3 : 1);
  };
  const scored = pool.map((m) => [m, value(m)]).filter(([, v]) => v >= 0);
  scored.sort((x, y) => (y[1] - x[1]) || ((s.usedAt[x[0].id] || 0) - (s.usedAt[y[0].id] || 0)));
  return scored[0]?.[0] || s.moves[0];
}

export function nextMove(S, i, wanted) {
  const s = S.side[i], turnNo = s.turn + 1;
  const raw = typeof wanted === 'string' && wanted.startsWith('surge:') ? wanted.slice(6) : wanted;
  const m = raw ? findMove(s, raw) : null;
  return (m && usable(s, m, turnNo)) ? m : pickFor(S, i, turnNo);
}

/** Each move's state for the coming turn: why it is blocked (or null), turns of jam left, and uses left (null: no limit). */
export function moveStates(S, i) {
  const s = S.side[i], turnNo = s.turn + 1;
  return Object.fromEntries(s.moves.map((move) => [move.id, {
    blocked: blockedWhy(s, move, turnNo),
    readyIn: move.id === 'basic' ? 0 : Math.max(0, (s.readyAt[move.id] || 0) - turnNo),
    left: move.uses ? Math.max(0, move.uses - (s.used[move.id] || 0)) : null,
  }]));
}

/** Hit chance: move accuracy + SPD precision/evasion + traits + rules. Defense never causes misses. */
function aim(S, by, move, attacks, globalTurn = S.turn, opts = {}) {
  const foe = 1 - by, s = S.side[by], target = S.side[foe];
  if (opts.surge || move.sureHit) return 1;
  const ownTurn = opts.ownTurn ?? s.turn;
  let deltaSpd = (s.st.spd - target.st.spd) * 0.018;
  if (s.t === 'polyphylla') deltaSpd = Math.max(0, s.st.spd - 3) * 0.018 + TRAIT.fan;
  let acc = move.accuracy + deltaSpd;
  if (target.t === 'nemoptera' && !target.damaged) acc -= TRAIT.calm;
  if (s.blind) acc -= TRAIT.blind;
  if (attacks === 1 && s.ty === 'ambush' && has(target, 'nighteyes')) acc -= 0.15;
  if (ruled(S, 'flicker') && globalTurn % RULES.flicker.every === 0 && s.ty !== 'dazzle' && !has(s, 'floaties')) acc -= RULES.flicker.aim;
  if (target.t === 'micronecta') acc -= TRAIT.tiny;
  if (s.c.rule === 'pull') acc -= RULES.pull.aim;
  if (target.c.rule === 'web') acc -= RULES.web.aim;
  if (target.t === 'meganeura') acc -= TRAIT.griffinDodge;
  if (target.t === 'halobates' && S.hp[foe] > S.maxHp[foe] / 2) acc -= TRAIT.skate;
  if (target.t === 'notonecta' && !target.met) acc -= TRAIT.upside;
  if (target.t === 'bertholdia' && attacks % 2 === 0) acc -= TRAIT.jam;
  if (s.t === 'gyrinus') acc += TRAIT.eyes;
  if (s.t === 'melanophila' && S.hp[foe] < S.maxHp[foe] / 2) acc += TRAIT.heat;
  if (s.t === 'dytiscus' && s.grip) acc += TRAIT.grip;
  if (s.t === 'myrmeleon' && target.attacks >= 3) acc += TRAIT.pit;
  if (s.t === 'isotelus') acc += TRAIT.calcite;
  if (target.t === 'chimerarachne') acc -= TRAIT.flagellum;
  if (target.t === 'hallucinochrysa' && !target.damaged) acc -= TRAIT.debris;
  if (s.t === 'darwinylus' && s.landed > 0) acc += TRAIT.pollen;
  if (target.t === 'kalligramma' && S.hp[foe] > S.maxHp[foe] / 2) acc -= TRAIT.eyespots;
  if (s.t === 'opabinia') acc += TRAIT.fiveEyes;
  if (target.t === 'secondhand' && attacks % 3 === 0) acc -= TRAIT.rewind;
  if (s.t === 'mazothairos' && S.hp[by] > S.maxHp[by] / 2) acc += TRAIT.soar;
  if (target.t === 'eophyllium' && !target.damaged) acc -= TRAIT.leaf;
  if (s.t === 'cascoplecia') acc += TRAIT.perch;
  if (target.t === 'aethiocarenus' && S.hp[foe] < S.maxHp[foe] / 2) acc -= TRAIT.swivel;
  if (s.t === 'jeholopsyche' && S.hp[foe] < S.maxHp[foe] / 2) acc += TRAIT.straw;
  if (target.t === 'marrella' && attacks % 2 === 0) acc -= TRAIT.paddleTurn;
  if (s.t === 'mongolarachne' && target.attacks >= 2) acc += TRAIT.silk;
  if (target.t === 'rhyniella') acc -= TRAIT.spring;
  if (s.t === 'archaea' && target.landed) acc += TRAIT.dragline;
  if (target.t === 'megamonodontium' && attacks === 1) acc -= TRAIT.lid;
  if (s.t === 'meganeuropsis' && attacks <= 2) acc += TRAIT.sky;
  if (target.t === 'hurdia' && attacks <= 2) acc -= TRAIT.prow;
  if (s.t === 'sanctacaris' && s.landed) acc += TRAIT.clawCage;
  if (s.t === 'coxoplectoptera' && attacks <= 2) acc += TRAIT.hoverDrop;
  if (target.t === 'ceroplophana' && S.hp[foe] < S.maxHp[foe] / 4) acc *= 1 - TRAIT.vanish;
  return ((attacks === 1 && has(s, 'whistle')) || ball(s, ownTurn)) ? 1 : Math.max(0.55, Math.min(1, acc));
}

/** Damage calculation: visible stats, visible move power, 2x / 0.5x move-type edge, 1.5x crits, and active traits. */
function blow(S, by, move, roll, attacks, turnNo, whole = false, opts = {}) {
  const { side, hp, maxHp } = S, foe = 1 - by, s = side[by], target = side[foe];
  const pierce = move.effect === 'pierce', shell = target.t === 'pachyrhynchus';
  const atkRating = (12 + s.st.atk * 2.2) * s.stats.statScale;
  const defStat = pierce && !shell ? Math.min(3, target.st.def) : target.st.def;
  const defRating = (12 + defStat * 2.2) * target.stats.statScale;
  const guard = opts.crit ? 1 : 1 - target.guard * (!pierce || shell ? 1 : s.t === 'pyrops' ? 0 : 0.5);
  const mine = hp[by] / maxHp[by], theirs = hp[foe] / maxHp[foe];
  let mult = 1;
  if (target.evo === 2) {
    if (target.donorTy && target.donorTy !== target.ty && edge(target.donorTy, s.ty) > 0) mult *= 0.90;
    else if (!target.donorTy || target.donorTy === target.ty) mult *= 0.94;
  }
  if (s.evo === 2 && s.donorTy && s.donorTy !== s.ty && edge(s.donorTy, target.ty) > 0) mult *= 1.10;
  if (!s.c.plain && pierce && !shell && (target.bounce > 0 || target.spines > 0)) mult *= 1.25;
  if (opts.surge) mult *= 1.45;
  if (opts.crit) mult *= 1.5;
  // Move type effectiveness (honest 2.0x / 0.5x)
  const mt = move.moveType || s.ty;
  if (!s.c.plain && !target.c.plain && !raftNeutral(s, target, mt)) {
    mult *= moveTypeEdge(mt, target.ty, { attSpecies: s.t, defSpecies: target.t });
  }
  // Species Traits & Circuit Rules
  if (s.t === 'macrodontia' && turnNo <= 3) mult *= 1 + TRAIT.front;
  if (s.t === 'phrictus' && attacks % 5 === 0) mult *= 1 + TRAIT.fifth;
  if (s.t === 'phanaeus') mult *= 1 + TRAIT.streak * Math.min(5, s.streak);
  if (s.t === 'manticora' && theirs < 0.3) mult *= 1 + TRAIT.maneater;
  if (s.t === 'lamprima' && mine > theirs) mult *= 1 + TRAIT.log;
  if (s.t === 'lethocerus' && theirs > mine) mult *= 1 + TRAIT.turtles;
  if (s.t === 'empusa') mult *= 1 + TRAIT.prey * target.st.spd;
  if (s.kick) mult *= 1 + TRAIT.kick;
  if (s.c.rule === 'grill') mult *= (s.ty === 'fire' ? 1 + RULES.grill.flare : 1) * (turnNo % RULES.grill.every === 0 ? 1 + RULES.grill.power : 1);
  if (s.c.rule === 'rage' && mine < 0.5) mult *= 1 + RULES.rage.power;
  if (target.c.botched === 'berserk') mult *= 1 + QUIRK.berserk.open;
  if (s.c.botched === 'squeamish' && theirs < QUIRK.squeamish.below) mult *= QUIRK.squeamish.pull;
  if (s.c.botched === 'salaried' && turnNo > QUIRK.salaried.after) mult *= QUIRK.salaried.power;
  if (target.c.rule === 'web') mult *= 1 - RULES.web.power;
  if (target.c.rule === 'encore' && s.prev === move.id) mult *= 1 - RULES.encore.power;
  if (target.c.rule === 'inspect') mult *= RULES.inspect.low + RULES.inspect.span * Math.max(0, Math.min(100, s.c.mood ?? 60)) / 100;
  if (s.c.rule === 'bestinshow') mult *= 1 + RULES.bestinshow.bare * (!(Number(target.c.gear) > 0) + !(Number(target.c.defense) > 0));
  if (s.c.rule === 'pull') mult *= 1 + RULES.pull.power;
  if ((mt === 'fire' || s.ty === 'fire') && has(target, 'mitt')) mult *= 1 - PRIZE.mitt;
  if (s.t === 'phrixothrix' && move.id !== 'basic') mult *= 1 + TRAIT.lights;
  if (target.t === 'acanthaspis' && target.mask) mult *= 1 - TRAIT.mask;
  if (shell && pierce) mult *= 1 - TRAIT.shell;
  if (s.t === 'gryllotalpa' && move.id !== 'basic' && !s.sung) mult *= 1 + TRAIT.horn;
  if (target.t === 'gromphadorhina' && attacks <= 3) mult *= 1 - TRAIT.hiss;
  if (target.t === 'solenopsis' && theirs > 0.5) mult *= 1 - TRAIT.raft;
  if (target.t === 'arachnocampa') mult *= 1 - TRAIT.thread * Math.min(30, attacks - 1);
  if (target.t === 'odontomachus' && !target.jumped && theirs < 0.5) mult *= 1 - TRAIT.jump;
  if (target.t === 'arthropleura' && !target.jumped && theirs < 0.5) mult *= 1 - TRAIT.exuvium;
  if (s.t === 'titanomyrma' && mine > 0.5) mult *= 1 + TRAIT.queen;
  if (s.t === 'pseudopulex' && target.guard > 0) mult *= 1 + TRAIT.stylet;
  if (s.t === 'jaekelopterus' && s.landed === 0) mult *= 1 + TRAIT.chelicera;
  if (s.t === 'pulmonoscorpius' && target.venom) mult *= 1 + TRAIT.daylight;
  if (target.t === 'hallucigenia' && theirs > 0.5) mult *= 1 - TRAIT.coneSpines;
  if (s.t === 'anomalocaris' && !(target.guard > 0)) mult *= 1 + TRAIT.radiodont;
  if (s.t === 'ceratomyrmex' && s.landed === 0) mult *= 1 + TRAIT.hornTrap;
  if (target.t === 'callichimaera' && theirs < 0.5) mult *= 1 - TRAIT.paddle;
  if (s.t === 'uniontick' && theirs < 0.5) mult *= 1 + TRAIT.dues;
  if (target.t === 'euphoberia' && theirs > 0.5) mult *= 1 - TRAIT.fork;
  if (s.t === 'archaboilus' && s.landed > 0) mult *= 1 + TRAIT.pitch;
  if (s.t === 'mesophyletis' && target.guard > 0) mult *= 1 + TRAIT.bore;
  if (target.t === 'wiwaxia' && !target.damaged) mult *= 1 - TRAIT.tiles;
  if (s.t === 'aegirocassis' && mine < 0.5) mult *= 1 + TRAIT.fins;
  if (s.t === 'tokummia' && !(target.guard > 0)) mult *= 1 + TRAIT.catch;
  if (s.t === 'gigatitan' && !s.landed) mult *= 1 + TRAIT.vise;
  if (s.t === 'mazoscolopendra' && target.venom) mult *= 1 + TRAIT.sweep;
  if (target.t === 'douglassarachne' && theirs < 0.5) mult *= 1 - TRAIT.briar;
  if (s.t === 'sirenobethylus' && target.attacks >= 2) mult *= 1 + TRAIT.tailTrap;
  if (target.t === 'deinocroton' && target.landed >= 2) mult *= 1 - TRAIT.engorged;
  if (s.t === 'pambdelurion' && attacks % 3 === 0) mult *= 1 + TRAIT.grinder;
  if (s.t === 'pterygotus' && !(target.guard > 0)) mult *= 1 + TRAIT.scythe;
  if (s.t === 'brontoscorpio' && target.venom) mult *= 1 + TRAIT.thunderTail;
  if (target.t === 'hibbertopterus' && theirs >= 0.5) mult *= 1 - TRAIT.dredge;
  if (s.t === 'clatrotitan' && attacks % 2 === 0) mult *= 1 + TRAIT.wingDrum;
  if (target.t === 'dynastes' && theirs >= 0.5) mult *= 1 - TRAIT.titanHorn;
  if (s.t === 'goliathscorpio' && target.venom) mult *= 1 + TRAIT.dreadVenom;
  if (s.t === 'acidpulex' && attacks % 2 === 0) mult *= 1 + TRAIT.acidFrenzy;
  if (target.t === 'dasymutilla' && s.venom) mult *= 1 - TRAIT.pain;
  if (s.t === 'colobopsis') mult *= 1 - TRAIT.minor;
  if (target.t === 'ampulex' && target.landed >= 2) mult *= 1 - TRAIT.sting * (s.t === 'gromphadorhina' ? 2 : 1);
  if (s.t === 'megachile') mult *= 1 + TRAIT.giant;
  if (s.t === 'meganeura') mult *= 1 + TRAIT.griffin;
  if (target.t === 'dryococelus') mult *= 1 - TRAIT.lobster;
  if (ball(s, turnNo)) mult *= 1 + RULES.dodgeball.power;
  mult *= 1 - s.spots;
  const atkWeak = opts.surge || opts.crit ? 1 : s.weaken;
  const dmg = Math.max(1, Math.round(move.power * POWER_SCALE * roll * s.boost * (atkRating / defRating) * target.stance.taken * target.ward * guard * atkWeak * mult));
  return Math.min(whole ? Infinity : hp[foe], dmg, target.t === 'phloeodes' ? Math.round(maxHp[foe] * TRAIT.iron) : Infinity);
}

const scalesOf = (target) => (target.t === 'eupholus' ? 1 - TRAIT.scales : 1) * (target.evo === 1 ? 0.75 : 1);
const venomOf = (S, by, target, move) => {
  const s = S.side[by], mt = move.moveType || s.ty;
  const edgeMult = !s.c.plain && !target.c.plain && !raftNeutral(s, target, mt) ? (edge(mt, target.ty) > 0 ? 1.5 : edge(mt, target.ty) < 0 ? 0.75 : 1) : 1;
  return Math.max(1, Math.round(move.venom * s.damageScale * scalesOf(target) * edgeMult * (s.t === 'graphocephala' ? 1 + TRAIT.xylella : 1)));
};
const eggOf = (s, move) => Math.max(1, Math.round(move.egg * s.damageScale));


/** What each of a bug's moves would do on its coming turn, as things stand. `fade` is the chance its extra takes. */
export function odds(S, i, { surge = false } = {}) {
  const s = S.side[i], target = S.side[1 - i];
  const equippedIds = s.battle?.moves?.length ? new Set(s.battle.moves) : null;
  const list = s.moves.filter((m) => m.unlocked && (!equippedIds || equippedIds.has(m.id)));
  return Object.fromEntries(list.map((move) => {
    const canSurge = surge && !move.still;
    const fade = fadeOf(s, move), faded = fade < 1 ? { fade } : {};
    if (move.effect === 'heal') {
      const h = Math.round(move.heal * s.stats.damageMultiplier * (surge ? 1.5 : 1));
      return [move.id, { heal: Math.min(S.maxHp[i] - S.hp[i], h), ...(surge ? { surged: true } : {}) }];
    }
    if (move.effect === 'flourish') return [move.id, { hit: 1, dmg: [0, 0], flourish: move.flourish }];
    if (move.effect === 'bounce') return [move.id, { bounce: move.bounce, chance: fade, priority: move.priority }];
    if (move.effect === 'clam') return [move.id, { parry: move.parry, back: move.back, chance: fade, priority: move.priority }];
    if (move.effect === 'dead') return [move.id, { chance: move.fool, priority: move.priority }];
    const baseDmg = [0.8, 1.25].map((roll) => blow(S, i, move, roll, s.attacks + 1, s.turn + 1, false, { surge: canSurge }));
    const hit = move.effect === 'jump' ? jumpOdds(S, i, move)
      : Math.max(0, Math.min(1, aim(S, i, move, s.attacks + 1, S.turn + 1, { surge: canSurge, ownTurn: s.turn + 1 })));
    return [move.id, {
      hit, dmg: baseDmg, ...faded,
      ...(move.priority ? { priority: move.priority } : {}),
      ...(move.criticalChance ? { crit: move.criticalChance } : {}),
      ...(move.effect === 'venom' ? { venom: target.venom ? null : [venomOf(S, i, target, move), move.duration] } : {}),
      ...(move.effect === 'weaken' ? { weaken: (1 - move.weaken) * scalesOf(target) } : {}),
      ...(move.effect === 'guard' ? { guard: move.guard } : {}),
      ...(move.effect === 'drain' ? { drain: baseDmg.map((d) => Math.min(S.maxHp[i] - S.hp[i], Math.round(d * move.drain))) } : {}),
      ...(move.effect === 'spines' ? { spines: move.spines } : {}),
      ...(move.effect === 'egg' ? { egg: target.egg ? null : [eggOf(s, move), move.hatch] } : {}),
      ...(move.effect === 'jam' ? { jam: [move.jam, target.moves.find((m) => m.id === target.lastSpecial)?.name || null] } : {}),
      ...(move.effect === 'startle' || move.effect === 'headbutt' ? { startle: move.startle * fade } : {}),
      ...(move.sureHit ? { sureHit: true } : {}),
      ...(move.recoil ? { recoil: baseDmg.map((d) => Math.max(1, Math.round(d * move.recoil))) } : {}),
      ...(move.effect === 'heckle' ? { heckle: target.heckled ? 0 : move.heckle } : {}),
      ...(move.effect === 'dash' ? { dash: (benchEdge(S, i) ?? null) !== null } : {}),
      ...(canSurge ? { surged: true } : {}),
    }];
  }));
}

/** One simultaneous round: lock both choices, resolve Priority + SPD order, execute first then second. */
export function stepBout(S, choice0, choice1) {
  if (S.over) return [];
  const { side, hp, maxHp, R, rounds } = S, from = rounds.length;
  const roundNo = ++S.round;
  const rawChoices = [
    choice0 !== undefined ? choice0 : (S.queued?.[0] ?? undefined),
    choice1 !== undefined ? choice1 : (S.queued?.[1] ?? undefined),
  ];
  S.queued = [null, null];

  const planAction = (i, raw) => {
    const s = side[i], turnNext = s.turn + 1;
    if (typeof raw === 'string' && raw.startsWith('swap:')) {
      const slot = Number(raw.slice(5));
      if (canSwap(S, i, slot)) return { kind: 'swap', slot, priority: 3, traitBoost: false, flinched: false };
    }
    const wantSurge = typeof raw === 'string' && raw.startsWith('surge:');
    const rawId = wantSurge ? raw.slice(6) : raw;
    const picked = rawId ? findMove(s, rawId) : null;
    let move = (picked && usable(s, picked, turnNext)) ? picked : pickFor(S, i, turnNext);
    if (s.c.botched === 'berserk' && move.effect === 'heal') move = s.moves[0];
    const thrown = ball(s, turnNext);
    if (thrown && STILL.includes(move.effect)) move = s.moves[0];
    const basePrio = move.priority || 0;
    const quickFirst = s.t === 'mantispa' && roundNo === 1 && !s.c.plain && basePrio === 0;
    return { kind: 'move', move, wantSurge, thrown, priority: quickFirst ? 1 : basePrio, traitBoost: quickFirst, flinched: false };
  };

  const planned = [planAction(0, rawChoices[0]), planAction(1, rawChoices[1])];
  const effSpd = (i) => side[i].st.spd * side[i].stats.statScale * (1 - slowOf(side[i].c));
  let order, why = 'priority';
  if (planned[0].priority !== planned[1].priority) order = planned[0].priority > planned[1].priority ? [0, 1] : [1, 0];
  else {
    const dSpd = effSpd(0) - effSpd(1);
    why = Math.abs(dSpd) > 1e-6 ? 'speed' : 'coin';
    order = Math.abs(dSpd) > 1e-6 ? (dSpd > 0 ? [0, 1] : [1, 0]) : (R() < 0.5 ? [0, 1] : [1, 0]);
  }
  const [first, second] = order;

  for (const by of order) {
    if (S.over || hp[0] <= 0 || hp[1] <= 0) break;
    S.by = by;
    const foe = 1 - by, s = side[by], target = side[foe];
    const turn = ++S.turn;
    s.turn++;
    if (s.heckled > 0) s.heckled--;
    let stood = '', flash = -1;
    const eventTraits = [];
    const addTrait = (idx, name) => {
      if (!name || side[idx].c.plain) return;
      if (!eventTraits.some((t) => t.by === idx && t.name === name)) eventTraits.push({ by: idx, name });
    };
    const hurt = (i, n) => {
      const was = hp[i];
      let d = Math.min(hp[i], n);
      if (d >= hp[i] && side[i].t === 'deroplatys' && side[i].still && hp[i] > maxHp[i] * TRAIT.still) { d = hp[i] - 1; side[i].still = false; stood = 'lies still'; addTrait(i, 'Lies Still'); }
      if (d >= hp[i] && side[i].t === 'menacanthus' && side[i].still && hp[i] > maxHp[i] * TRAIT.cling) { d = hp[i] - 1; side[i].still = false; stood = 'clings tight'; addTrait(i, 'Clings Tight'); }
      if (d >= hp[i] && side[i].t === 'pheropsophus' && side[i].still) { side[i].still = false; if (R() < TRAIT.vomit) { d = hp[i] - 1; stood = 'comes back up'; addTrait(i, 'Comes Back Up'); } }
      if (d >= hp[i] && side[i].t === 'colobopsis' && !side[i].burst) { d = hp[i] - 1; side[i].burst = 'due'; stood = 'hangs on'; }
      hp[i] -= d;
      if (d > 0) side[i].damaged = true;
      if (was >= maxHp[i] / 2 && hp[i] > 0 && hp[i] < maxHp[i] / 2 && !side[i].halfGrit) {
        side[i].halfGrit = true; gainGrit(S, i, 1);
      }
      if (side[i].t === 'photuris' && !side[i].flashed && hp[i] > 0 && hp[i] < maxHp[i] / 4) {
        side[i].flashed = true; side[1 - i].spots = TRAIT.encore; flash = i; addTrait(i, 'Second Signal');
      }
      return d;
    };
    const spots = () => { if (flash < 0) return ''; const i = flash; flash = -1; return ` ${side[i].c.name} flashes its colours and ${side[1 - i].c.name} is left seeing spots.`; };
    const pop = (i) => {
      const q = side[i];
      if (q.t !== 'brachinus' || q.popped || hp[i] <= 0 || hp[i] >= maxHp[i] / 2) return;
      q.popped = true;
      const dmg = hurt(1 - i, scaleHp(TRAIT.pop, q.damageScale));
      rounds.push({ by: i, type: 'venom', pop: true, effect: 'pierce', moveType: 'fire', anim: 'flame', moveId: 'trait', ability: 'Firing Chamber', tier: 2, hit: true, dmg, hp: [...hp], turn, round: roundNo, traits: [{ by: i, name: 'Firing Chamber' }],
        line: `${q.c.name} is below half and fires its chamber: ${dmg} damage.${spots()}` });
    };
    const burst = (i) => {
      const q = side[i];
      if (q.burst !== 'due') return;
      q.burst = true;
      if (hp[1 - i] <= 0) return;
      const dmg = hurt(1 - i, scaleHp(TRAIT.goo, q.damageScale)), won = hp[1 - i] <= 0;
      if (!won) hp[i] = 0;
      rounds.push({ by: i, type: 'venom', pop: true, effect: 'pierce', moveType: 'toxic', anim: 'spray', moveId: 'trait', ability: 'Yellow Goo', tier: 2, hit: true, dmg, hp: [...hp], turn, round: roundNo, traits: [{ by: i, name: 'Yellow Goo' }],
        line: `${q.c.name} bursts instead of going down: ${dmg} damage. ${won ? `That finishes ${side[1 - i].c.name}.` : 'It was not enough.'}${spots()}` });
    };
    const bursts = () => { for (const i of [foe, by, foe]) burst(i); };
    const snack = (i) => {
      const q = side[i];
      if (!q.lunch || q.ate || hp[i] <= 0 || hp[i] >= maxHp[i] / 2) return;
      q.ate = true;
      const healed = Math.min(maxHp[i] - hp[i], Math.max(1, Math.round((maxHp[i] * q.lunch.heal) / 100)));
      hp[i] += healed;
      rounds.push({ by: i, type: 'snack', effect: 'heal', moveType: q.ty, anim: 'mend', moveId: 'lunch', ability: q.lunch.name, tier: 0, hit: true, dmg: 0, healed, hp: [...hp], turn, round: roundNo,
        line: `${q.c.name} is below half and stops to eat its ${q.lunch.name}: ${healed} HP back.` });
    };
    const moult = (i) => {
      const q = side[i];
      if (q.t !== 'pyrrhocoris' || q.moulted || hp[i] <= 0 || hp[i] >= maxHp[i] / 3) return;
      q.moulted = true;
      const healed = Math.min(maxHp[i] - hp[i], scaleHp(TRAIT.moult, q.stats.damageMultiplier));
      hp[i] += healed;
      rounds.push({ by: i, type: 'snack', effect: 'heal', moveType: q.ty, anim: 'mend', moveId: 'trait', ability: 'Extra Moult', tier: 0, hit: true, dmg: 0, healed, hp: [...hp], turn, round: roundNo, traits: [{ by: i, name: 'Extra Moult' }],
        line: `${q.c.name} is below a third and moults: ${healed} HP back.` });
    };
    const telepod = (i) => {
      const q = side[i];
      if (q.c.rule !== 'telepod' || q.podded || hp[i] <= 0 || hp[1 - i] <= 0 || hp[i] / maxHp[i] >= RULES.telepod.at) return;
      q.podded = true;
      const mine = hp[i] / maxHp[i], theirs = hp[1 - i] / maxHp[1 - i], before = hp[i];
      hp[i] = Math.max(1, Math.round(maxHp[i] * theirs)); hp[1 - i] = Math.max(1, Math.round(maxHp[1 - i] * mine));
      rounds.push({ by: i, type: 'snack', effect: 'heal', anim: 'jam', moveId: 'rule', ability: 'Telepod', tier: 0, hit: true, dmg: 0, healed: Math.max(0, hp[i] - before), hp: [...hp], turn, round: roundNo,
        line: `${q.c.name} steps into the telepod with ${side[1 - i].c.name}. They come out having traded how hurt they are.` });
    };
    const rewind = (i) => {
      const q = side[i];
      if (q.c.rule !== 'rewind' || q.rewound || hp[i] <= 0 || hp[1 - i] <= 0 || hp[i] / maxHp[i] >= RULES.rewind.at) return;
      q.rewound = true;
      const before = hp[i]; hp[i] = Math.round(maxHp[i] * RULES.rewind.to);
      rounds.push({ by: i, type: 'snack', effect: 'heal', anim: 'mend', moveId: 'rule', ability: 'Rewind', tier: 0, hit: true, dmg: 0, healed: hp[i] - before, hp: [...hp], turn, round: roundNo,
        line: `The reel runs backwards. ${q.c.name} is back where it was a few minutes ago.` });
    };
    const rest = () => { for (const i of [by, foe]) { snack(i); moult(i); telepod(i); rewind(i); } };

    // Start-of-turn checks for actor `by`
    if (s.venom) {
      const dmg = hurt(by, has(s, 'antidote') ? Math.ceil(s.venom.damage / 2) : s.venom.damage);
      rounds.push({ by: foe, type: 'venom', effect: 'venom', moveType: 'toxic', anim: 'spray', moveId: s.venom.moveId, ability: s.venom.name, tier: s.venom.tier, hit: true, dmg, hp: [...hp], turn, round: roundNo,
        ...(eventTraits.length ? { traits: [...eventTraits] } : {}),
        line: `${s.c.name} takes ${dmg} venom damage${stood ? ` and ${stood} at 1 HP` : ''}.${spots()}` });
      eventTraits.length = 0; stood = '';
      if ((target.c.rule !== 'linger' || has(s, 'antidote')) && --s.venom.left === 0) s.venom = null;
      pop(by); bursts(); rest();
      if (hp[0] <= 0 || hp[1] <= 0) break;
    }
    if (s.egg && --s.egg.left <= 0) {
      const egg = s.egg; s.egg = null; stood = '';
      const dmg = hurt(by, egg.damage);
      rounds.push({ by: foe, type: 'venom', pop: true, effect: 'egg', moveType: target.ty, anim: 'egg', moveId: egg.moveId, ability: egg.name, tier: egg.tier, hit: true, dmg, hp: [...hp], turn, round: roundNo,
        ...(eventTraits.length ? { traits: [...eventTraits] } : {}),
        line: `The egg on ${s.c.name} hatches: ${dmg} damage${stood ? ` and it ${stood} at 1 HP` : ''}.${spots()}` });
      eventTraits.length = 0; stood = '';
      pop(by); bursts(); rest();
      if (hp[0] <= 0 || hp[1] <= 0) break;
    }
    if (ruled(S, 'flood') && turn >= RULES.flood.from && s.ty !== 'water' && !has(s, 'floaties')) {
      const dmg = hurt(by, scaleHp(RULES.flood.hp, target.stats.damageMultiplier));
      rounds.push({ by: foe, type: 'venom', effect: 'weaken', moveType: 'water', anim: 'wave', moveId: 'rule', ability: 'Rising Water', tier: 0, hit: true, dmg, hp: [...hp], turn, round: roundNo,
        line: `The water is up to ${s.c.name}'s knees: ${dmg} damage.${spots()}` });
      pop(by); bursts(); rest();
      if (hp[0] <= 0 || hp[1] <= 0) break;
    }
    if (ruled(S, 'cough') && R() < RULES.cough.chance) {
      rounds.push({ by, type: 'move', skipped: true, effect: 'strike', moveType: s.ty, moveId: 'basic', ability: s.moves[0].name, tier: 0, hit: false, critical: false, dmg: 0, healed: 0, hp: [...hp], turn, ownTurn: s.turn, round: roundNo,
        line: `${s.c.name} *coughs* and loses the turn.` });
      continue;
    }
    if (s.c.rule === 'sing') hp[by] = Math.min(maxHp[by], hp[by] + scaleHp(RULES.sing.heal, s.stats.damageMultiplier));
    if (has(s, 'popcorn')) hp[by] = Math.min(maxHp[by], hp[by] + scaleHp(PRIZE.popcorn, s.stats.damageMultiplier));
    if (s.t === 'onymacris') { s.regen += TRAIT.regen * s.stats.damageMultiplier; const n = Math.floor(s.regen); s.regen -= n; hp[by] = Math.min(maxHp[by], hp[by] + n); }

    const actPlan = planned[by];
    if (s.skip) {
      const why = s.skip === 'din' ? 'cannot hear a thing' : 'is still climbing back onto the leaf'; s.skip = false;
      rounds.push({ by, type: 'move', skipped: true, effect: 'strike', moveType: s.ty, moveId: 'basic', ability: s.moves[0].name, tier: 0, hit: false, critical: false, dmg: 0, healed: 0, hp: [...hp], turn, ownTurn: s.turn, round: roundNo,
        line: `${s.c.name} ${why} and loses the turn.` });
      continue;
    }
    if (actPlan.flinched) {
      const lostMove = actPlan.move;
      rounds.push({ by, type: 'move', skipped: true, effect: lostMove.effect, moveType: lostMove.moveType || s.ty, moveId: lostMove.id, ability: lostMove.name, tier: lostMove.tier, hit: false, critical: false, dmg: 0, healed: 0, hp: [...hp], turn, ownTurn: s.turn, round: roundNo,
        line: `${s.c.name} ${actPlan.flinched === 'startled' ? 'jumps out of its skin and forgets its' : actPlan.flinched === 'rattled' ? 'flinches from the headbutt and loses its' : 'is caught flat-footed and loses its'} ${lostMove.name}!` });
      continue;
    }
    // Juiced: now and then it stops to flex and the turn is gone. Never rolled for a clean bug, so its fights are unchanged.
    if (flexOf(s.c) > 0 && R() < flexOf(s.c)) {
      rounds.push({ by, type: 'move', skipped: true, flexed: true, effect: 'strike', moveType: s.ty, moveId: 'basic', ability: s.moves[0].name, tier: 0, hit: false, critical: false, dmg: 0, healed: 0, hp: [...hp], turn, ownTurn: s.turn, round: roundNo,
        line: `${s.c.name} is not listening. It flexes at the crowd and loses the turn.` });
      continue;
    }
    if (s.c.botched === 'lazy' && R() < QUIRK.lazy.skip) {
      rounds.push({ by, type: 'move', skipped: true, effect: 'strike', moveType: s.ty, moveId: 'basic', ability: s.moves[0].name, tier: 0, hit: false, critical: false, dmg: 0, healed: 0, hp: [...hp], turn, ownTurn: s.turn, round: roundNo,
        line: `${s.c.name} cannot be bothered and loses the turn.` });
      continue;
    }
    const off = s.c.botched === 'polite' && s.turn === 1 && R() < QUIRK.polite.chance && 'holds the door. After you.';
    if (off) {
      rounds.push({ by, type: 'move', skipped: true, effect: 'strike', moveType: s.ty, moveId: 'basic', ability: s.moves[0].name, tier: 0, hit: false, critical: false, dmg: 0, healed: 0, hp: [...hp], turn, ownTurn: s.turn, round: roundNo,
        line: `${s.c.name} ${off}` });
      continue;
    }
    if (s.c.botched === 'haywire' && R() < QUIRK.haywire.self) {
      const dmg = hurt(by, Math.max(1, Math.round(maxHp[by] * QUIRK.haywire.hp)));
      rounds.push({ by: foe, type: 'venom', effect: 'weaken', moveType: s.ty, anim: 'feint', moveId: 'rule', ability: 'Loose Wiring', tier: 0, hit: true, dmg, hp: [...hp], turn, round: roundNo,
        line: `${s.c.name}'s arm goes for ${s.c.name} instead: ${dmg} damage, and the turn is gone.${spots()}` });
      pop(by); bursts(); rest();
      continue;
    }

    if (actPlan.kind === 'swap' && canSwap(S, by, actPlan.slot)) {
      target.bounce = 0; target.parry = 0;
      const oldName = s.c.name;
      performSwap(S, by, actPlan.slot);
      const ns = S.side[by];
      rounds.push({ by, type: 'move', effect: 'swap', moveId: 'swap', ability: 'Tag In', tier: 0, hit: true, critical: false, dmg: 0, healed: 0, swapTo: actPlan.slot,
        fighter: { species: ns.c.species, name: ns.c.name, level: ns.lvl, evo: ns.c.evo || 0, style: ns.c.style || null },
        hp: [...hp], maxHp: [...maxHp], turn, ownTurn: ns.turn, round: roundNo, line: `Get back in the jar, ${oldName} — go, ${ns.c.name}!` });
      continue;
    }

    let move = actPlan.move;
    if (!usable(s, move, s.turn)) move = pickFor(S, by, s.turn);
    if (s.c.botched === 'berserk' && move.effect === 'heal') move = s.moves[0];
    const thrown = actPlan.thrown;
    if (thrown && STILL.includes(move.effect)) move = s.moves[0];
    const surged = !!(actPlan.wantSurge && !thrown && (!move.still || move.effect === 'heal') && s.grit >= GRIT_MAX);
    if (actPlan.traitBoost) addTrait(by, '60 Milliseconds');
    if (move.id !== 'basic') { s.usedAt[move.id] = s.turn; s.lastSpecial = move.id; }
    s.used[move.id] = (s.used[move.id] || 0) + 1;
    // Its extra (a guard, a weaken, a brace...) takes for sure the first time, then 50%, 25% when used turn after turn.
    const fade = fadeOf(s, move);
    s.rep = s.prev === move.id ? (s.rep || 0) + 1 : 0;
    const takes = fade >= 1 || R() < fade;
    const foeAct = by === first ? planned[second] : null; // what the foe still has coming this round, if anything
    const foeComing = foeAct && !foeAct.flinched && hp[foe] > 0 ? foeAct : null;

    let dmg = 0, healed = 0, hit = true, critical = false, detail = '', mulligan = false, clank = false;
    let back = 0, bounced = false, parried = false, shattered = false, laid = 0, jammed = 0, faded = false, startled = false, dashTo = null;
    if (surged) {
      s.grit = 0; s.weaken = 1; s.spots = 0;
    }
    const encore = target.c.rule === 'encore' && s.prev === move.id && !STILL.includes(move.effect);
    const rollOf = () => {
      let roll = 0.8 + R() * 0.45;
      if (s.t === 'chrysochroa') roll = Math.max(roll, 0.8 + R() * 0.45);
      return s.c.botched === 'haywire' ? QUIRK.haywire.low + R() * QUIRK.haywire.span : roll;
    };

    if (move.effect === 'flourish') {
      hit = true; dmg = 0;
      detail = {
        pose: 'strikes a pose. Nobody is hurt',
        wealth: 'hoards wealth. Coins pile up. Nobody is hurt',
        golf: 'takes a swing. The ball flies. The other bug is only impressed',
        calves: 'flexes his big calves. The ring takes a moment',
        chicken: 'flags down a waiter and orders chicken fingers',
      }[move.flourish] || 'shows off. No damage';
    } else if (move.effect === 'heal') {
      if (surged) s.venom = null;
      const moveHeal = Math.min(maxHp[by] - hp[by], Math.round(move.heal * s.stats.damageMultiplier * (surged ? 1.5 : 1)));
      hp[by] += moveHeal; healed += moveHeal;
      detail = `recovers ${healed} HP${surged ? ' in a Grit Surge' : ''}`;
    } else if (move.effect === 'bounce') {
      if (takes) { s.bounce = move.bounce; detail = 'braces. Whatever is thrown at it next is coming straight back'; } else { hit = false; faded = true; detail = 'braces again, a moment too late'; }
    } else if (move.effect === 'clam') {
      if (takes) { s.parry = move.parry; s.parryBack = move.back; detail = 'clams up and waits for the swing'; } else { hit = false; faded = true; detail = 'tries to clam up again and fumbles it'; }
    } else if (move.effect === 'dead') {
      s.dead = R() < move.fool ? 'fooled' : 'poked'; detail = 'rolls over and plays dead';
    } else if (move.effect === 'lurk' && !(foeComing?.kind === 'move' && attacking(foeComing.move))) {
      hit = false; detail = 'waits for a swing that never comes';
    } else {
      s.attacks++;
      hit = move.effect === 'jump' ? R() < jumpOdds(S, by, move) : R() < aim(S, by, move, s.attacks, turn, { surge: surged, ownTurn: s.turn });
      if (!hit && move.effect !== 'jump' && (s.taken || 0) < (s.c.rule === 'mulligan' ? RULES.mulligan.tries : s.c.rule === 'retake' ? RULES.retake.tries : has(s, 'retake') ? 1 : 0)) {
        s.taken = (s.taken || 0) + 1; hit = R() < aim(S, by, move, s.attacks, turn, { surge: surged, ownTurn: s.turn }); mulligan = true;
      }
      if (hit && !move.sureHit && actPlan.dodge && R() < actPlan.dodge) { hit = false; detail = `swings at where ${target.c.name} was`; }
      s.blind = false; target.met = true; s.grip = hit;
      const shell = target.t === 'pachyrhynchus';
      const shatters = !!(hit && move.effect === 'pierce' && !s.c.plain && !shell && (target.bounce > 0 || target.spines > 0));
      if (hit && target.bounce && !shatters) {
        bounced = true; stood = '';
        back = hurt(by, Math.max(1, Math.round(blow(S, by, move, rollOf(), s.attacks, s.turn, true, { surge: surged }) * target.bounce)));
        if (stood) { detail = `; ${s.c.name} ${stood} at 1 HP`; stood = ''; }
        s.kick = false; s.streak = 0; s.grip = false;
      } else if (hit) {
        const masked = target.t === 'acanthaspis' && target.mask;
        const roll = rollOf();
        const leaps = target.t === 'odontomachus' && !target.jumped && hp[foe] < maxHp[foe] / 2;
        const sheds = target.t === 'arthropleura' && !target.jumped && hp[foe] < maxHp[foe] / 2;
        const parriedNow = !!(target.parry && !shatters);
        const canCrit = !!(move.criticalChance && !parriedNow && R() < move.criticalChance);
        if (canCrit) critical = true;
        dmg = parriedNow
          ? Math.max(1, Math.round(blow(S, by, move, roll, s.attacks, s.turn, true, { surge: surged }) * (1 - target.parry)))
          : blow(S, by, move, roll, s.attacks, s.turn, false, { surge: surged, crit: critical });
        if (target.dead === 'fooled') { dmg = Math.max(0, Math.min(hp[foe] - 1, Math.round(dmg / 2))); detail += `; ${target.c.name} plays dead and it takes the edge off`; }
        else if (target.dead === 'poked') { dmg = Math.min(hp[foe], Math.round(dmg * 1.25)); detail += `; ${s.c.name} pokes it with a stick first`; }
        target.dead = null;
        if (masked) { addTrait(foe, 'Corpse Mask'); target.mask = false; }
        if (shell && move.effect === 'pierce') addTrait(foe, 'Fused Shell');
        if (s.t === 'pyrops' && move.effect === 'pierce' && target.guard > 0) addTrait(by, 'Through the Bark');
        if (s.t === 'phrictus' && s.attacks % 5 === 0) addTrait(by, 'Five Points');
        if (s.t === 'gryllotalpa' && move.id !== 'basic' && !s.sung) addTrait(by, 'Tuned Burrow');
        if (target.t === 'phloeodes' && dmg >= Math.round(maxHp[foe] * TRAIT.iron)) addTrait(foe, '39,000 Times Its Weight');
        if (s.kick) addTrait(by, 'Frog Legs');
        if (shatters) {
          shattered = true; target.bounce = 0; target.spines = 0; target.parry = 0; gainGrit(S, by, 1);
          detail += `; shatters ${target.c.name}'s defense`;
        }
        if (!s.c.plain && move.effect === 'pierce' && target.guard > 0) gainGrit(S, by, 1);
        s.kick = false;
        const rawEff = !s.c.plain && !target.c.plain && !raftNeutral(s, target, move.moveType || s.ty) ? edge(move.moveType || s.ty, target.ty) : 0;
        clank = !parriedNow && !critical && dmg > 0 && move.effect !== 'pierce' && (rawEff < 0 || (target.st.def - s.st.atk >= 2));

        dmg = hurt(foe, dmg);
        s.streak++; s.landed++;
        if (hp[foe] > 0 && dmg >= maxHp[foe] * 0.18) gainGrit(S, foe, 1);
        if (parriedNow && hp[foe] > 0) {
          parried = true;
          const incomingWhole = blow(S, by, move, roll, s.attacks, s.turn, true, { surge: surged });
          const counterCost = hurt(by, Math.max(1, Math.round(incomingWhole * target.parryBack)));
          back += counterCost;
          detail += `; ${target.c.name} blocks ${Math.round(target.parry * 100)}% of it and sends ${counterCost} back`;
        }
        if (move.effect === 'jump' && foeComing?.kind === 'move' && hp[foe] > 0) { foeComing.flinched = 'jumped'; startled = true; }
        if ((move.effect === 'startle' || move.effect === 'headbutt') && takes && foeComing?.kind === 'move' && hp[foe] > 0 && R() < move.startle) {
          foeComing.flinched = move.effect === 'headbutt' ? 'rattled' : 'startled';
          startled = true;
          detail += move.effect === 'headbutt' ? `; ${target.c.name} flinches` : `; ${target.c.name} jumps`;
        }
        if (move.effect === 'dash' && hp[by] > 0) {
          const next = S.party?.[by]?.findIndex((e, idx) => idx !== S.active[by] && e.hp > 0) ?? -1;
          if (next >= 0) dashTo = next;
          else if (foeComing?.kind === 'move' && attacking(foeComing.move)) { foeComing.dodge = move.dodge; detail += '; it is already somewhere else'; }
        }
        if (!takes && move.fades) { faded = true; detail += '; the extra does not take this time'; }
        if (move.recoil && dmg > 0 && hp[by] > 0) {
          const rawRecoil = Math.max(1, Math.round(dmg * move.recoil));
          const capRecoil = hp[foe] <= 0 ? Math.max(0, hp[by] - 1) : rawRecoil;
          if (capRecoil > 0) {
            stood = '';
            const selfCost = hurt(by, capRecoil);
            back += selfCost;
            if (selfCost > 0) detail += `; takes ${selfCost} recoil${stood ? ` and ${stood} at 1 HP` : ''}`;
            stood = '';
          }
        }
        if (move.effect === 'drain' && dmg > 0 && takes) {
          const dh = Math.min(maxHp[by] - hp[by], Math.round(dmg * move.drain));
          hp[by] += dh; healed += dh;
          if (dh) detail += ` and drinks ${dh} HP back`;
        }
        if (masked) detail += `; ${target.c.name}'s corpse mask takes some of it`;
        if (stood) detail += `; ${target.c.name} ${stood} at 1 HP`;
        if (leaps) { target.jumped = true; addTrait(foe, 'Escape Jump'); detail += `; ${target.c.name} flings itself clear of most of it`; }
        if (sheds) { target.jumped = true; addTrait(foe, 'Segmented Exuvium'); detail += `; ${target.c.name} sheds a plate under the blow`; }
        if (target.t === 'peruphasma' && target.sprays < 2 && hp[foe] > 0) {
          target.sprays++; addTrait(foe, 'Sprays When Disturbed');
          detail += `; ${target.c.name} sprays it in the eyes for ${hurt(by, scaleHp(TRAIT.spray, target.damageScale))}`;
        }
        if (move.effect === 'venom' && target.venom) {
          detail += `; ${target.c.name} is already poisoned`;
        } else if (move.effect === 'venom') {
          target.venom = { damage: venomOf(S, by, target, move), left: move.duration, name: move.name, moveId: move.id, tier: move.tier };
          detail += ' and poisons for two turns';
          if (s.t === 'platymeris') { target.blind = true; addTrait(by, 'Spits'); }
        } else if (move.effect === 'heckle' && hp[foe] > 0) {
          if (!target.heckled) { target.heckled = move.heckle; detail += `; ${target.c.name} only wants to fight now`; }
        } else if (move.effect === 'weaken' && takes) {
          target.weaken = 1 - (1 - move.weaken) * scalesOf(target); detail += ' and weakens the next attack';
        } else if (move.effect === 'egg' && !target.egg && hp[foe] > 0) {
          target.egg = { damage: eggOf(s, move), left: move.hatch, name: move.name, moveId: move.id, tier: move.tier };
          laid = move.hatch; detail += ' and leaves an egg behind';
        } else if (move.effect === 'jam' && takes && target.lastSpecial && hp[foe] > 0) {
          const lost = target.moves.find((m) => m.id === target.lastSpecial), until = target.turn + 1 + move.jam;
          if (lost) {
            target.readyAt[lost.id] = Math.max(target.readyAt[lost.id] || 0, until);
            target.jam = { id: lost.id, until }; jammed = move.jam;
            detail += `; ${target.c.name} cannot find its ${lost.name}`;
          }
        }
        if (s.t === 'trachelophorus' && hp[foe] > 0 && R() < TRAIT.stun) { target.skip = true; addTrait(by, 'Off the Leaf'); detail += `; ${target.c.name} is knocked off the leaf`; }
        if (s.t === 'brevisana' && hp[foe] > 0 && R() < TRAIT.din) { target.skip = 'din'; addTrait(by, 'Loudest on Record'); detail += `; ${target.c.name} is deafened`; }
        if (s.t === 'pseudocreobotra') { hp[by] = Math.min(maxHp[by], hp[by] + scaleHp(TRAIT.lure, s.stats.damageMultiplier)); addTrait(by, 'Mistaken for a Flower'); }
        if (target.c.rule === 'conscience' && (move.effect === 'venom' || move.effect === 'pierce') && hp[foe] > 0) {
          hp[foe] = Math.min(maxHp[foe], hp[foe] + scaleHp(RULES.conscience.heal, target.stats.damageMultiplier));
          detail += `; ${target.c.name} tuts, and feels better about itself`;
        }
        if (target.spines && !shatters && dmg > 0 && hp[foe] > 0) {
          stood = '';
          const cost = hurt(by, Math.max(1, Math.round(dmg * target.spines)));
          back += cost;
          detail += `; ${target.c.name}'s spines cost it ${cost}${stood ? ` and it ${stood} at 1 HP` : ''}`;
          stood = '';
        }
      } else {
        s.streak = 0;
        if (target.t === 'sagra') { target.kick = true; addTrait(foe, 'Frog Legs'); }
      }
      if (flash !== foe) s.spots = 0;
      if (move.id !== 'basic') s.sung = true;
      if (target.guard) target.guard = --target.guardLeft <= 0 ? 0 : TRAIT.linger;
      target.spines = 0;
      s.weaken = 1;
      if (hit && move.id !== 'basic' && target.t === 'sphaerocoris') { s.weaken = 1 - TRAIT.smell; addTrait(foe, 'Nasty Smell'); }
      if (move.effect === 'guard' && takes) { const coiled = s.t === 'helicopsyche'; s.guard = coiled ? Math.max(move.guard, TRAIT.caseGuard) : move.guard; s.guardLeft = s.t === 'umbonia' ? 2 : 1; if (coiled) addTrait(by, 'Coiled Case'); detail += coiled ? ' and coils into its case' : ' and raises a guard'; }
      if (move.effect === 'spines' && takes) { s.spines = move.spines; detail += ' and raises its spines'; }
      detail = bounced ? `bounces off ${target.c.name} and comes straight back for ${back}${detail}`
        : hit ? `deals ${dmg} damage${critical ? ' (CRITICAL!)' : ''}${detail}`
          : move.effect === 'jump' ? 'jumps the gun. False start, and nothing happens'
            : detail && !detail.startsWith(' and') ? detail
            : `misses${move.effect === 'guard' && takes ? ' but raises a guard' : move.effect === 'spines' && takes ? ' but raises its spines' : ''}`;
    }

    target.bounce = 0; target.parry = 0;
    s.prev = move.id;
    if (move.effect === 'burst') { s.burst = true; hp[by] = hp[foe] > 0 ? 0 : 1; detail += hp[by] ? `. ${s.c.name} somehow hangs on at 1 HP` : `. ${s.c.name} is spent`; }
    if (encore && hit) detail += '; the judge has seen that one';
    const eff = hit && !bounced && dmg > 0 && !s.c.plain && !target.c.plain && !raftNeutral(s, target, move.moveType || s.ty) ? edge(move.moveType || s.ty, target.ty) : 0;
    rounds.push({
      by, type: 'move', effect: move.effect, moveType: move.moveType || s.ty, anim: move.anim, moveId: move.id, ability: move.name, tier: move.tier,
      hit, critical, dmg, healed, hp: [...hp], turn, ownTurn: s.turn, round: roundNo,
      ...(move.flourish ? { flourish: move.flourish } : {}),
      ...(eff ? { eff } : {}),
      ...(clank ? { clank: true } : {}),
      ...(back ? { back } : {}),
      ...(bounced ? { bounced } : {}),
      ...(parried ? { parried } : {}),
      ...(shattered ? { shattered } : {}),
      ...(surged ? { surged } : {}),
      ...(faded ? { faded } : {}),
      ...(startled ? { startled } : {}),
      ...(laid ? { laid } : {}),
      ...(jammed ? { jammed } : {}),
      ...(eventTraits.length ? { traits: [...eventTraits] } : {}),
      line: `${s.c.name} ${surged ? 'SURGES with' : thrown ? 'throws a DODGEBALL with' : mulligan ? (s.c.rule === 'mulligan' ? 'takes a mulligan and uses' : 'says that one did not count, and retakes') : 'uses'} ${move.name}: ${detail}.${spots()}`,
    });
    pop(foe); if (back) pop(by); bursts(); rest();
    if (dashTo !== null && hp[by] > 0 && canSwap(S, by, dashTo)) {
      const oldName = s.c.name;
      performSwap(S, by, dashTo);
      const ns = S.side[by];
      rounds.push({ by, type: 'move', effect: 'swap', moveId: 'swap', ability: move.name, tier: 0, hit: true, critical: false, dmg: 0, healed: 0, swapTo: dashTo,
        fighter: { species: ns.c.species, name: ns.c.name, level: ns.lvl, evo: ns.c.evo || 0, style: ns.c.style || null },
        hp: [...hp], maxHp: [...maxHp], turn, ownTurn: ns.turn, round: roundNo, line: `${oldName} hits and runs. In comes ${ns.c.name}!` });
    }
  }

  for (const q of side) Object.assign(q, { parry: 0, bounce: 0, dead: null });
  if (S.party) {
    for (const k of [0, 1]) if (S.party[k]?.[S.active[k]]) S.party[k][S.active[k]].hp = Math.max(0, hp[k]);
    for (const k of [0, 1]) if (hp[k] <= 0 && S.allowKoSwap?.[k]) {
      const nextSlot = S.party[k].findIndex((entry, idx) => idx !== S.active[k] && entry.hp > 0);
      if (nextSlot >= 0) {
        const downName = S.side[k].c.name;
        performSwap(S, k, nextSlot);
        const ns = S.side[k];
        rounds.push({ by: k, type: 'move', effect: 'swap', moveId: 'swap', ability: 'Next Up', koSwap: true, tier: 0, hit: true, critical: false, dmg: 0, healed: 0, swapTo: nextSlot,
          fighter: { species: ns.c.species, name: ns.c.name, level: ns.lvl, evo: ns.c.evo || 0, style: ns.c.style || null },
          hp: [...hp], maxHp: [...maxHp], turn: S.turn, ownTurn: ns.turn, round: roundNo, line: `${downName} went down! ${ns.c.name} scrambles in from the stalls!` });
      }
    }
  }
  S.by = effSpd(0) >= effSpd(1) ? 0 : 1;
  // Squad against squad gets the bell once per bug a side; one bug on either side (every bout, wild and Circuit fight) is the plain 30.
  const sizes = S.party ? S.party.map((p) => p.length) : [1, 1], bell = MAX_ROUNDS * Math.min(...sizes);
  if (hp[0] <= 0 || hp[1] <= 0 || S.turn >= bell) {
    // At the bell the side with more bugs standing has it; level on that, the bugs in the ring are compared as ever.
    const standing = [0, 1].map((k) => (sizes[k] > 1 ? S.party[k].filter((e) => e.hp > 0).length : hp[k] > 0 ? 1 : 0));
    const score = Math.min(...sizes) > 1 && standing[0] !== standing[1] ? standing[0] - standing[1] : hp[0] * maxHp[1] - hp[1] * maxHp[0];
    S.over = true; S.winner = score === 0 ? null : score > 0 ? 0 : 1;
  }
  // Why the first mover went first, for the ring's play-by-play: a quicker move, more Speed, or a coin flip.
  const lead = rounds.slice(from).find((r) => r.type === 'move' && r.by === first);
  if (lead) lead.first = why;
  return rounds.slice(from);
}

export function simulateBout(a, b, seed) {
  const S = startBout(a, b, seed);
  while (!S.over) stepBout(S);
  return { rounds: S.rounds, winner: S.winner, maxHp: S.maxHp, startHp: S.startHp };
}

export const LINE = { fights: 200, min: 10, max: 90, step: 5 };
const lines = new Map();
const step = (v, by) => Math.round(v / by) * by;
const settled = (c) => {
  const h = Number(c.health), out = { ...c, health: Number.isFinite(h) && h < 100 ? Math.max(1, step(Math.max(0, h), 5)) : 100, mood: step(Math.max(0, Math.min(100, c.mood ?? 60)), 10) };
  for (const k of ['gym', 'bulk', 'slow']) if (Number(c[k])) out[k] = step(Number(c[k]), 0.01);
  return out;
};
const lineKey = (c) => JSON.stringify([c.botched || 0, Number(c.evo) || 0, c.donorSpecies || null, c.species, c.level, c.legacyAbilities || 0, c.battle || null, c.mood ?? 60, c.gear || 0, c.defense || 0, c.lunch?.heal || 0, c.health ?? 100, !!c.plain, c.rule || null, c.trained || 0, (c.prizes || []).join(), c.gym || 0, c.bulk || 0, c.slow || 0, lifetimeRate(c)]);

export function line(a, b) {
  a = settled(a); b = settled(b);
  const ka = lineKey(a), kb = lineKey(b);
  if (ka > kb) return (100 - Math.round(line(b, a) * 100)) / 100;
  const key = `${ka}|${kb}`;
  if (!lines.has(key)) {
    if (lines.size >= 5000) lines.clear();
    let won = 0;
    for (let k = 0; k < LINE.fights; k++) {
      const x = simulateBout(a, b, `line:${k}`).winner, y = simulateBout(b, a, `line:${k}`).winner;
      won += (x === 0 ? 1 : x === null ? 0.5 : 0) + (y === 1 ? 1 : y === null ? 0.5 : 0);
    }
    lines.set(key, Math.min(LINE.max, Math.max(LINE.min, Math.round((won / (2 * LINE.fights)) * (100 / LINE.step)) * LINE.step)) / 100);
  }
  return lines.get(key);
}
