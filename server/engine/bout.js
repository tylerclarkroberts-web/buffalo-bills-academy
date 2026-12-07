// Server-decided fights, one action at a time. The Barn and the mine both run this: each bug acts in turn, using the
// move its owner lined up or, with nothing lined up, the one it picks for itself. Stored events replay without
// running the fight or awarding XP again.
import { LEVEL_CAP } from './creatures.js';
import { battleFor, combatStats, effectiveStats, movesFor, coachMovesFor, STANCES, TRAIT } from './bug-combat.js';
import { typeEdge, typeOf, rarityOf, edge, PERK, evadeStatOf, typeAimEdge, typeVenomEdge } from './bug-types.js';
import { POWER_CAP } from './gym.js';
import { rng as mulberry32 } from './maze.js';
import { seedOf as hash } from './fight.js';

export const GRIT_MAX = 3;

export const MAX_ROUNDS = 32; // actions; venom and a bombardier's pop can add events around an action
export const GEAR_CAP = 0.06;
export const LEVEL_DELTA = {
  initPerLevel: 0.01, initCap: 0.08,
  aimUp: 0.008, aimUpCap: 0.08,
  aimDown: 0.015, aimDownFloor: -0.15,
  dmgUp: 0.01, dmgUpCap: 10,
  dmgDown: 0.018, dmgDownFloor: 0.65,
};
// A bug whose evolution went wrong (server/barn.js, evolve) carries one of these as `botched`, for good. Lazy: now and
// then it does not take its turn. Berserk: it hits harder, is hit harder, and will not stop to heal. Haywire: its hits
// land anywhere from a tap to a wallop, and now and then the arm goes for its owner instead.
export const QUIRKS = ['lazy', 'berserk', 'haywire'];
// A second rebuild that goes wrong leaves the bug sure it is a man. Polite: half the time it lets the other one go
// first. Salaried: after six turns it is on overtime, unpaid, and hits like it. Squeamish: it pulls its punches on anything already losing.
export const MAN_QUIRKS = ['polite', 'salaried', 'squeamish'];
export const QUIRK = { lazy: { skip: 0.08 }, berserk: { power: 0.3, open: 0.18 }, haywire: { low: 0.4, span: 1.5, self: 0.06, hp: 0.06 },
  polite: { chance: 0.5 }, salaried: { after: 6, power: 0.9 }, squeamish: { below: 0.5, pull: 0.5 } };
// Percent of max HP: the most a packed lunch (store food) gives back, once a fight. Scales smoothly with level.
export const LUNCH_CAP = 15;
const scaleHp = (base, mult) => Math.max(1, Math.round(base * mult));
// A circuit leader's house rule, carried on their bug (`c.rule`). Dodgeball: every third own turn its attack cannot
// miss and lands harder, and the leader's tell (Fights.view) warns the owner a turn ahead so they can line up a guard.
// Cough: before any action, either bug may lose its turn to a coughing fit. Flood: from overall turn `from` the water
// is up, and every bug that is not a Water type loses `hp` at the start of each of its own turns.
// Flicker: every third overall turn the porch light is off, and an attack from anything but a Dazzle bug is likelier
// to miss. Grill: its bug's Fire flare-up is always on, and every fourth own turn is an order up, which hits harder.
// Linger: poison its bug puts on never wears off. Dark: nothing in the fight itself; the page hides its bug's health.
// Rage: below half health its bug hits harder. Mulligan: its bug takes up to `tries` missed attacks again.
// Rewind: once, the first time its bug is left standing under `at` of its health, the reel goes back and it is at `to`.
// The Fair Board. Encore: the other bug's move does less if it is the move it used last. Inspect: the other bug's hits
// go by its condition, from `low` at mood 0 to `low + span` at 100. Best in show: the other bug takes `bare` more for
// each gear slot it left empty. Pull: its own hits do `power` more and are `aim` likelier to miss.
// Retake: a mulligan by another name, `tries` a fight; the Retake prize gives the player's bug one.
export const RULES = { dodgeball: { every: 3, power: 0.25 }, cough: { chance: 0.12 }, flood: { from: 9, hp: 3 },
  flicker: { every: 3, aim: 0.22 }, grill: { every: 4, power: 0.3 }, rage: { power: 0.25 }, mulligan: { tries: 3 }, rewind: { at: 0.25, to: 0.45 }, retake: { tries: 2 },
  encore: { power: 0.2 }, inspect: { low: 0.85, span: 0.2 }, bestinshow: { bare: 0.08 }, pull: { power: 0.5, aim: 0.18 },
  // Feature-presentation bosses. Web: a word written over the other bug, whose hits do less and land less often.
  // Conscience: it heals whenever the other bug uses a dirty move (poison or a pierce). Sing: it heals a little at the
  // start of every turn of its own. Telepod: once, when it drops under `at` of its health, the two bugs swap how hurt they are.
  web: { power: 0.12, aim: 0.05 }, conscience: { heal: 7 }, sing: { heal: 3 }, telepod: { at: 0.35 } };
const ruled = (S, rule) => S.side.some((q) => q.c.rule === rule);
// Circuit prizes ride on the player's bug (`c.prizes`), in circuit fights only. Whistle: its first attack cannot miss.
// Floaties: the flood and the porch light do nothing to it. Mitt: Fire bugs' hits on it do less. Antidote: poison does
// half damage to it and always wears off. Night eyes: an Ambush bug's first strike can miss it. (Night light is the page's.)
export const PRIZE = { mitt: 0.1, popcorn: 2 };
const has = (q, prize) => !!q.c.prizes?.includes(prize);
/** A circuit trainer's bug is drilled (`c.trained`): that share more health and damage than a barn bug of its level. */
const trainedOf = (c) => Math.max(0, Math.min(0.5, Number(c.trained) || 0));
/** The Bug Gym (engine/gym.js): `c.gym` more damage (clean work and roids), `c.bulk` more health (roids), `c.slow` less likely to go first (unruly). */
const gymOf = (c) => Math.max(0, Math.min(POWER_CAP, Number(c.gym) || 0));
const bulkOf = (c) => Math.max(0, Math.min(0.2, Number(c.bulk) || 0));
const slowOf = (c) => Math.max(0, Math.min(0.15, Number(c.slow) || 0));
const ball = (s, turnNo) => s.c.rule === 'dodgeball' && turnNo % RULES.dodgeball.every === 0;
/** Whether side `i`'s next own turn is its leader's big one: what the tell is for. */
export const tellDue = (S, i) => { const q = S.side[i], rule = q.c.rule;
  return ball(q, q.turn + 1) || (rule === 'flood' && S.turn + 1 >= RULES.flood.from - 2 && S.turn + 1 <= RULES.flood.from)
    || (rule === 'flicker' && (S.turn + 1) % RULES.flicker.every === 0) || (rule === 'grill' && (q.turn + 1) % RULES.grill.every === 0)
    || (rule === 'linger' && !S.side[1 - i].venom) || (rule === 'telepod' && !q.podded && S.hp[i] / S.maxHp[i] < RULES.telepod.at + 0.15) || (rule === 'rewind' && !q.rewound && S.hp[i] / S.maxHp[i] < RULES.rewind.at + 0.15) || (rule === 'dark' && S.by === i && nextMove(S, i).effect === 'pierce'); };

const PRIORITY = { aggressive: ['pierce', 'venom', 'egg', 'drain', 'jam', 'weaken', 'spines', 'guard', 'bounce', 'heal'], defensive: ['heal', 'bounce', 'guard', 'spines', 'drain', 'weaken', 'jam', 'egg', 'venom', 'pierce'] };
/** Moves that throw nothing at the other bug, so there is nothing to miss, guard against or send back. */
const STILL = ['heal', 'bounce', 'parry'];

const findMove = (s, id) => s.moves.find(move => move.id === id) || s.coachMoves.find(move => move.id === id);
const hasChem = (s, target, move) => !s.c.plain && !target.c.plain && move.id !== 'basic' && !move.coach && !STILL.includes(move.effect) && edge(s.ty, target.ty) > 0 && !raftNeutral(s, target);
const healBonus = (s, move) => (s.rarity === 2 && !move.coach && move.id !== 'basic' ? 1.08 : 1) * (s.rarity === 3 && move.id === 'capstone' ? 1.12 : 1);
const gainGrit = (S, i, n = 1) => {
  const s = S.side[i];
  if (!s || s.t === 'steeze' || s.c.species === 'steeze') return 0;
  const before = s.grit || 0;
  s.grit = Math.min(GRIT_MAX, before + n);
  return s.grit - before;
};

function initCombatant(c, foe) {
  const lvl = Math.max(1, Math.min(LEVEL_CAP, Number.isFinite(c.level) ? Math.floor(c.level) : 3));
  const evo = Number(c.evo) || 0;
  const rarity = c.plain ? 0 : rarityOf(c.species);
  const gearMult = rarity === 1 ? 1.25 : 1;
  const battle = battleFor(c.species, lvl, c.legacyAbilities, c.battle, evo), stats = combatStats(lvl, c.species, c.plain ? 0 : evo), stance = STANCES[battle.stance];
  const startGrit = !c.plain && rarity > 0 && rarity < 4 && rarityOf(foe.species) === 4 && c.species !== 'steeze' ? 1 : 0;
  // `plain` (tests, balance runs) fights without the species trait, rarity perks or stage perks
  const state = { c, lvl, t: c.plain ? null : c.species, ty: c.plain ? null : typeOf(c.species), rarity, evo: c.plain ? -1 : evo,
    donorTy: !c.plain && evo === 2 && c.donorSpecies ? typeOf(c.donorSpecies) : null,
    st: effectiveStats(c.species, c.plain ? 0 : evo), battle, stats, stance, moves: movesFor(c.species, lvl, c.legacyAbilities, evo), coachMoves: coachMovesFor(c.species),
    boost: (1 + trainedOf(c)) * (1 + gymOf(c)) * stats.damageMultiplier * (1 + Math.max(0, Math.min(100, c.mood ?? 60)) / 1000) * (1 + Math.max(0, Math.min(GEAR_CAP, Number(c.gear) || 0)) * gearMult) * stance.damage * (c.botched === 'berserk' ? 1 + QUIRK.berserk.power : 1),
    ward: 1 - Math.max(0, Math.min(GEAR_CAP, Number(c.defense) || 0)) * gearMult, // defense gear: what is left of each hit it takes
    lunch: Number(c.lunch?.heal) > 0 ? { name: String(c.lunch.name || 'packed lunch'), heal: Math.min(LUNCH_CAP, Math.round(Number(c.lunch.heal))) } : null, ate: false,
    turn: 0, readyAt: {}, usedAt: {}, guard: 0, guardLeft: 0, weaken: 1, venom: null, lastSpecial: null,
    bounce: 0, parry: 0, spines: 0, egg: null, jam: null, updraft: 0, dazed: 0, grit: startGrit, halfGrit: false, bluffUsed: false, bluffArmed: false, // a brace, parry and raised spines, an egg laid on it, jammed move, chemistry, grit & bluff
    attacks: 0, streak: 0, kick: false, blind: false, skip: false, damaged: false, mask: true, still: true, popped: false, flashed: false, spots: 0, regen: 0,
    met: false, grip: false, sung: false, under: false, moulted: false, again: false, jumped: false, landed: 0, sprays: 0, burst: false };
  const mHp = Math.round(stats.maxHp * (1 + trainedOf(c)) * (1 + bulkOf(c)) * (state.t === 'heteropteryx' ? 1 + TRAIT.heavy : 1));
  const h = Number(c.health);
  const curHp = Number.isFinite(h) && h < 100 ? Math.max(1, Math.ceil((mHp * Math.max(0, h)) / 100)) : mHp;
  return { state, maxHp: mHp, hp: curHp };
}

/** Inputs include species, level, needs' minimum as mood, attack gear (`gear`), defense gear (`defense`), a packed `lunch` ({ name, heal }) and the saved stance. The state lives in memory only. */
export function startBout(a, b, seed) {
  const R = mulberry32(hash(`${seed}`) ^ hash(a.species) ^ (hash(b.species) << 1));
  const init = [a, b].map((c, idx) => initCombatant(c, idx === 0 ? b : a));
  const side = init.map((x) => x.state);
  for (const s of side) if (s.t === 'bocydium') { const k = ['atk', 'def', 'spd'][Math.floor(R() * 3)]; s.st = { ...s.st, [k]: s.st[k] + 1 }; s.globes = k; }
  // Fighter snapshots can specify a starting health percentage; otherwise they enter at full HP.
  const maxHp = init.map((x) => x.maxHp);
  const hp = init.map((x) => x.hp);
  const initLv = Math.max(-LEVEL_DELTA.initCap, Math.min(LEVEL_DELTA.initCap, (side[0].lvl - side[1].lvl) * LEVEL_DELTA.initPerLevel));
  let by = R() < 0.5 + (side[0].st.spd - side[1].st.spd) * 0.03 + initLv - slowOf(a) + slowOf(b) ? 0 : 1;
  const quick = side.map(s => s.t === 'mantispa'); if (quick[0] !== quick[1]) by = quick[0] ? 0 : 1;
  // Initialize any extra squad members after lead RNG draws so 1v1 bouts stay identical bit-for-bit.
  const party = [a, b].map((c, idx) => {
    const rawList = Array.isArray(c.party) && c.party.length ? c.party.slice(0, 3) : [c];
    const leadEntry = { slot: 0, state: side[idx], maxHp: maxHp[idx], hp: hp[idx], bornAt: rawList[0]?.bornAt ?? c.bornAt ?? null, id: rawList[0]?.id ?? c.id ?? null, fighter: { ...c, party: undefined }, entered: true };
    const extras = rawList.slice(1).map((m, j) => {
      const foe = idx === 0 ? b : a;
      const built = initCombatant(m, foe);
      if (built.state.t === 'bocydium') { const k = ['atk', 'def', 'spd'][Math.floor(R() * 3)]; built.state.st = { ...built.state.st, [k]: built.state.st[k] + 1 }; built.state.globes = k; }
      return { slot: j + 1, state: built.state, maxHp: built.maxHp, hp: built.hp, bornAt: m.bornAt ?? null, id: m.id ?? null, fighter: { ...m, party: undefined }, entered: false };
    });
    return [leadEntry, ...extras];
  });
  return { R, side, hp, maxHp, startHp: [...hp], party, active: [0, 0], allowKoSwap: [false, false],
    startFighters: [a, b].map((c) => ({ ...c, party: undefined })), by, turn: 0, queued: [null, null], rounds: [], over: false, winner: null };
}

/** Whether side `sideIdx` can swap in squad member `toSlot`. */
export function canSwap(S, sideIdx, toSlot) {
  const squad = S?.party?.[sideIdx];
  if (!squad || !Number.isInteger(toSlot) || toSlot === S.active?.[sideIdx]) return false;
  return !!(squad[toSlot] && squad[toSlot].hp > 0);
}

function performSwap(S, sideIdx, toSlot) {
  const squad = S.party[sideIdx], cur = squad[S.active[sideIdx]], next = squad[toSlot];
  cur.hp = Math.max(0, S.hp[sideIdx]);
  Object.assign(cur.state, { guard: 0, guardLeft: 0, bounce: 0, parry: 0, spines: 0, weaken: 1, spots: 0, bluffArmed: false });
  next.entered = true;
  S.active[sideIdx] = toSlot;
  S.side[sideIdx] = next.state;
  S.hp[sideIdx] = next.hp;
  S.maxHp[sideIdx] = next.maxHp;
}

const usable = (s, move, turnNo) => move.unlocked && (move.id === 'basic' || turnNo >= (s.readyAt[move.id] || 0));
function pickFor(S, i, turnNo) {
  const s = S.side[i], target = S.side[1 - i];
  let available = s.battle.specials.map(id => s.moves.find(move => move.id === id)).filter(move =>
    move && usable(s, move, turnNo) && (move.effect !== 'heal' || S.hp[i] <= S.maxHp[i] * 0.65) &&
    (move.effect !== 'venom' || !target.venom) && (move.effect !== 'guard' || !s.guard) && (move.effect !== 'weaken' || target.weaken === 1) &&
    (move.effect !== 'spines' || !s.spines) && (move.effect !== 'egg' || !target.egg) && (move.effect !== 'jam' || !!target.lastSpecial));
  if (PRIORITY[s.battle.stance]) available.sort((x, y) => PRIORITY[s.battle.stance].indexOf(x.effect) - PRIORITY[s.battle.stance].indexOf(y.effect));
  else { // balanced: mend when hurt, otherwise take the specials in turn
    const heal = available.find(move => move.effect === 'heal'); if (heal) return heal;
    available.sort((x, y) => (s.usedAt[x.id] || 0) - (s.usedAt[y.id] || 0)); // the one it has gone longest without
  }
  return available[0] || s.moves[0];
}
/** What side `i` would do on its next action: its owner's move if that one will be ready, otherwise its own pick. */
export function nextMove(S, i, wanted) {
  const s = S.side[i], turnNo = s.turn + 1;
  const raw = typeof wanted === 'string' && wanted.startsWith('surge:') ? wanted.slice(6) : wanted;
  const m = raw ? findMove(s, raw) : null;
  return (m && usable(s, m, turnNo)) ? m : pickFor(S, i, turnNo);
}
/** Uncommon (Specialist) bugs can Bluff once per fight: fakes a heavy wind-up to live opponents and makes the next incoming swing likelier to miss (+1 Grit). */
export function armBluff(S, i) {
  const s = S?.side?.[i];
  if (!s || S.over || s.c.plain || s.t === 'steeze' || s.rarity !== 2 || s.bluffUsed || s.bluffArmed) return false;
  s.bluffUsed = true;
  s.bluffArmed = true;
  return true;
}

/** Telegraphed intent for side `i`'s next action, used by the opposing corner to read and counter. */
export function intentOf(S, i, { maskQueue = false, bluffed = false } = {}) {
  const s = S.side[i];
  if (bluffed) {
    const fake = s.moves.find((m) => m.unlocked && (m.effect === 'pierce' || m.id === 'capstone'))
      || s.moves.find((m) => m.unlocked && m.id !== 'basic')
      || s.moves[0];
    return { kind: 'heavy', icon: '⚡', label: 'Winding up', moveId: fake.id, moveName: fake.name, effect: 'pierce', counters: ['parry', 'interrupt'] };
  }
  const raw = maskQueue ? undefined : S.queued?.[i];
  const m = nextMove(S, i, raw);
  if (m.effect === 'flourish') return { kind: 'show', icon: '✨', label: 'Showing off', moveId: m.id, moveName: m.name, effect: m.effect, counters: [] };
  if (m.effect === 'heal') return { kind: 'mend', icon: '🩹', label: 'Stopping to mend', moveId: m.id, moveName: m.name, effect: m.effect, counters: ['interrupt'] };
  if (['guard', 'bounce', 'spines', 'parry'].includes(m.effect)) {
    return { kind: 'defense', icon: '🛡️', label: m.effect === 'bounce' || m.effect === 'parry' ? 'Bracing' : 'Raising guard', moveId: m.id, moveName: m.name, effect: m.effect, counters: ['pierce', 'interrupt'] };
  }
  if (m.effect === 'pierce' || m.effect === 'egg' || m.effect === 'jam' || m.id === 'capstone') {
    return { kind: 'heavy', icon: '⚡', label: 'Winding up', moveId: m.id, moveName: m.name, effect: m.effect, counters: ['parry', 'interrupt'] };
  }
  if (['venom', 'weaken', 'drain'].includes(m.effect)) {
    return { kind: 'special', icon: '✦', label: 'Coiling', moveId: m.id, moveName: m.name, effect: m.effect, counters: ['interrupt', 'parry'] };
  }
  return { kind: 'strike', icon: '👊', label: 'Ready to strike', moveId: m.id, moveName: m.name, effect: m.effect, counters: ['parry'] };
}
/** Own turns until each of side `i`'s moves can be used again (0 = ready on its next action). */
export function cooldowns(S, i) {
  const s = S.side[i];
  return Object.fromEntries([...s.moves, ...s.coachMoves].map(move => [move.id, move.id === 'basic' ? 0 : Math.max(0, (s.readyAt[move.id] || 0) - (s.turn + 1))]));
}

// The three sums below only read the fight. stepBout rolls against them; odds() shows them to the owner first.
/** Fire ants raft, so Water has no edge on them either way. */
const raftNeutral = (s, target) => (s.t === 'solenopsis' && target.ty === 'water') || (target.t === 'solenopsis' && s.ty === 'water');
const interruptCaught = (S, foe) => {
  const fi = intentOf(S, foe);
  return fi.moveId !== 'basic' && fi.effect !== 'flourish' && fi.effect !== 'parry';
};

/** The chance side `by`'s attack lands, as things stand, on its `attacks`-th attack. */
function aim(S, by, move, attacks, turnNo = S.turn, opts = {}) {
  const foe = 1 - by, s = S.side[by], target = S.side[foe];
  if (opts.surge) return 1;
  const pierce = move.effect === 'pierce', shell = target.t === 'pachyrhynchus';
  let evade = (evadeStatOf(target.ty, target.st, pierce && !shell) - 3) * 0.032;
  if (s.t === 'polyphylla') evade = Math.min(0, evade) - TRAIT.fan;
  const precision = (s.st.spd - 3) * 0.014 + (s.st.atk - 3) * 0.004;
  const rawDLv = s.lvl - target.lvl;
  const dLv = move.effect === 'interrupt' && interruptCaught(S, foe) ? Math.max(0, rawDLv) : rawDLv;
  const lvAim = dLv >= 0 ? Math.min(LEVEL_DELTA.aimUpCap, dLv * LEVEL_DELTA.aimUp) : Math.max(LEVEL_DELTA.aimDownFloor, dLv * LEVEL_DELTA.aimDown);
  const edgeAim = raftNeutral(s, target) ? 0 : typeAimEdge(s.ty, target.ty);
  let acc = move.accuracy - evade + precision + lvAim + edgeAim;
  if (target.t === 'nemoptera' && !target.damaged) acc -= TRAIT.calm;
  if (s.blind) acc -= TRAIT.blind;
  if (s.dazed) acc -= s.dazed;
  if (target.updraft) acc -= target.updraft;
  if (target.bluffArmed && !opts.ignoreBluff) acc -= 0.15;
  if (target.evo === 0 && s.evo > 0) acc -= 0.08;
  if (ruled(S, 'flicker') && turnNo % RULES.flicker.every === 0 && s.ty !== 'dazzle' && !has(s, 'floaties')) acc -= RULES.flicker.aim; // the porch light is off
  if (target.ty === 'flier') acc -= PERK.quick;
  if (target.under) acc -= PERK.dive; // a Water bug that was just hit has gone under
  if (target.t === 'micronecta') acc -= TRAIT.tiny;
  if (s.c.rule === 'pull') acc -= RULES.pull.aim; // it went 310. Into what, nobody could say
  if (target.c.rule === 'web') acc -= RULES.web.aim; // hard to concentrate with that written over you
  if (target.t === 'meganeura') acc -= TRAIT.griffinDodge;
  if (target.t === 'halobates' && S.hp[foe] > S.maxHp[foe] / 2) acc -= TRAIT.skate;
  if (target.t === 'notonecta' && !target.met) acc -= TRAIT.upside;
  if (target.t === 'bertholdia' && attacks % 2 === 0) acc -= TRAIT.jam; // it clicks in bursts: every other attack
  if (s.t === 'gyrinus') acc += TRAIT.eyes;
  if (s.t === 'melanophila' && S.hp[foe] < S.maxHp[foe] / 2) acc += TRAIT.heat;
  if (s.t === 'dytiscus' && s.grip) acc += TRAIT.grip;
  if (s.t === 'myrmeleon' && target.attacks >= 3) acc += TRAIT.pit; // three attacks in, the opponent has slid into the pit
  if (target.t === 'ceroplophana' && S.hp[foe] < S.maxHp[foe] / 4) acc *= 1 - TRAIT.vanish;
  return (s.ty === 'ambush' && attacks === 1 && !has(target, 'nighteyes')) || (attacks === 1 && has(s, 'whistle')) || ball(s, s.turn) ? 1 : Math.max(0.2, Math.min(0.98, acc)); // an Ambush bug's first strike cannot miss; nor can a dodgeball
}
/**
 * What side `by`'s attack does at a given roll (0.8 up to 1.25), on its `attacks`-th attack and `turnNo`-th turn.
 * `whole`: not stopped at the health the target has left, for a blow that is on its way back to whoever threw it.
 */
function blow(S, by, move, roll, attacks, turnNo, whole = false, opts = {}) {
  const { side, hp, maxHp } = S, foe = 1 - by, s = side[by], target = side[foe];
  const pierce = move.effect === 'pierce', shell = target.t === 'pachyrhynchus';
  const rawDLv = s.lvl - target.lvl;
  const caught = move.effect === 'interrupt' && interruptCaught(S, foe);
  const punchUp = !!(opts.surge || opts.ignoreLvPenalty || caught);
  const atkRating = (20 + (s.st.atk - 3) * 1.15) * s.stats.statScale;
  const defStat = pierce && !shell ? Math.min(3, target.st.def) : target.st.def;
  const effDefScale = punchUp && target.lvl > s.lvl ? s.stats.statScale : target.stats.statScale;
  const defRating = (20 + (defStat - 3) * 1.15) * effDefScale;
  const dLv = opts.ignoreLvUp ? Math.min(0, rawDLv)
    : punchUp ? Math.max(0, rawDLv)
    : rawDLv;
  const lvMult = dLv >= 0 ? 1 + Math.min(LEVEL_DELTA.dmgUpCap, dLv) * LEVEL_DELTA.dmgUp : Math.max(LEVEL_DELTA.dmgDownFloor, 1 + dLv * LEVEL_DELTA.dmgDown);
  const guard = 1 - target.guard * (!pierce || shell ? 1 : s.t === 'pyrops' ? 0 : 0.5) * (s.ty === 'sonic' ? 1 - PERK.loud : 1); // a guard does not block sound
  const mine = hp[by] / maxHp[by], theirs = hp[foe] / maxHp[foe];
  let mult = 1;
  if (punchUp && target.lvl > s.lvl) mult *= Math.sqrt(target.stats.damageMultiplier / s.stats.damageMultiplier);
  if (s.rarity === 1 && target.lvl >= s.lvl + 2) mult *= 1.08;
  if (s.rarity === 2 && !move.coach && move.id !== 'basic') mult *= 1.08;
  if (s.rarity === 3 && move.id === 'capstone') mult *= 1.12;
  if (s.rarity === 3 && !move.coach && move.id !== 'basic' && mine < 0.35) mult *= 1.10;
  if (target.rarity === 4 && theirs > 0.5) mult *= 0.92;
  if (s.evo === 0 && target.evo > 0 && !move.coach && move.id !== 'basic') mult *= 1.10;
  if (s.evo === 1 && !move.coach && move.id !== 'basic') mult *= 1.06;
  if (target.evo === 2) {
    if (target.donorTy && target.donorTy !== target.ty && edge(target.donorTy, s.ty) > 0) mult *= 0.90;
    else if (!target.donorTy || target.donorTy === target.ty) mult *= 0.94;
  }
  if (s.evo === 2 && s.donorTy && s.donorTy !== s.ty && edge(s.donorTy, target.ty) > 0) mult *= 1.10;
  if (caught) mult *= 1.70;
  if (!s.c.plain && pierce && !shell && (target.bounce > 0 || target.spines > 0 || target.parry > 0)) mult *= 1.25;
  if (hasChem(s, target, move)) {
    if (s.ty === 'sonic') mult *= 1.10;
    if (s.ty === 'ambush' && theirs < 0.75) mult *= 1.12;
  }
  if (opts.surge) mult *= 1.45;
  if (s.t === 'macrodontia' && turnNo <= 3) mult *= 1 + TRAIT.front;
  if (s.t === 'phrictus' && attacks % 5 === 0) mult *= 1 + TRAIT.fifth;
  if (s.t === 'phanaeus') mult *= 1 + TRAIT.streak * Math.min(5, s.streak);
  if (s.t === 'manticora' && theirs < 0.3) mult *= 1 + TRAIT.maneater;
  if (s.t === 'lamprima' && mine > theirs) mult *= 1 + TRAIT.log;
  if (s.t === 'lethocerus' && theirs > mine) mult *= 1 + TRAIT.turtles;
  if (s.t === 'empusa') mult *= 1 + TRAIT.prey * target.st.spd;
  if (s.kick) mult *= 1 + TRAIT.kick;
  if (s.c.rule === 'grill') mult *= (s.ty === 'fire' && mine >= 0.5 ? 1 + PERK.flare : 1) * (turnNo % RULES.grill.every === 0 ? 1 + RULES.grill.power : 1); // the grill is always lit, and every fourth is an order up
  if (s.c.rule === 'rage' && mine < 0.5) mult *= 1 + RULES.rage.power;
  if (target.c.botched === 'berserk') mult *= 1 + QUIRK.berserk.open; // it does not look where it is going
  if (s.c.botched === 'squeamish' && theirs < QUIRK.squeamish.below) mult *= QUIRK.squeamish.pull; // it cannot watch
  if (s.c.botched === 'salaried' && turnNo > QUIRK.salaried.after) mult *= QUIRK.salaried.power;
  if (target.c.rule === 'web') mult *= 1 - RULES.web.power;
  if (target.c.rule === 'encore' && s.prev === move.id) mult *= 1 - RULES.encore.power; // the judge has seen that one
  if (target.c.rule === 'inspect') mult *= RULES.inspect.low + RULES.inspect.span * Math.max(0, Math.min(100, s.c.mood ?? 60)) / 100;
  if (s.c.rule === 'bestinshow') mult *= 1 + RULES.bestinshow.bare * (!(Number(target.c.gear) > 0) + !(Number(target.c.defense) > 0));
  if (s.c.rule === 'pull') mult *= 1 + RULES.pull.power;
  if (s.ty === 'fire' && has(target, 'mitt')) mult *= 1 - PRIZE.mitt;
  if (s.t === 'phrixothrix' && move.id !== 'basic') mult *= 1 + TRAIT.lights;
  if (target.t === 'acanthaspis' && target.mask) mult *= 1 - TRAIT.mask;
  if (shell && pierce) mult *= 1 - TRAIT.shell;
  // its type beats the target's, or the other way round: hits only, like gear. A fire ant's raft floats: Water has no edge on it
  if (!raftNeutral(s, target)) mult *= typeEdge(s.t, target.t);
  if (s.ty === 'fire' && mine < 0.5) mult *= 1 + PERK.flare;
  if (s.t === 'gryllotalpa' && move.id !== 'basic' && !s.sung) mult *= 1 + TRAIT.horn;
  if (target.t === 'gromphadorhina' && attacks <= 3) mult *= 1 - TRAIT.hiss; // one hiss each
  if (target.t === 'solenopsis' && theirs > 0.5) mult *= 1 - TRAIT.raft;
  if (target.t === 'arachnocampa') mult *= 1 - TRAIT.thread * Math.min(30, attacks - 1); // one more thread for every attack so far
  if (target.t === 'odontomachus' && !target.jumped && theirs < 0.5) mult *= 1 - TRAIT.jump; // it flings itself clear, once
  if (target.t === 'dasymutilla' && s.venom) mult *= 1 - TRAIT.pain;
  if (s.t === 'colobopsis') mult *= 1 - TRAIT.minor; // a minor worker: built to burst, not to bite
  if (target.t === 'ampulex' && target.landed >= 2) mult *= 1 - TRAIT.sting * (s.t === 'gromphadorhina' ? 2 : 1); // stung twice, it stops trying; a cockroach more so
  if (s.ty === 'brawler') mult *= 1 + PERK.heavy;
  if (s.t === 'megachile') mult *= 1 + TRAIT.giant;
  if (s.t === 'meganeura') mult *= 1 + TRAIT.griffin;
  if (target.t === 'dryococelus') mult *= 1 - TRAIT.lobster; // a tree lobster: hard to finish off
  if (ball(s, turnNo)) mult *= 1 + RULES.dodgeball.power;
  if (s.ty === 'ambush' && attacks === 1) mult *= 1 + PERK.strike;
  if (target.ty === 'shell' && !pierce) mult *= 1 - PERK.armour;
  mult *= 1 - s.spots; // a Dazzle bug flashed at it: its next attack is off
  const dmg = Math.max(1, Math.round(move.power * roll * s.boost * (atkRating / defRating) * lvMult * target.stance.taken * target.ward * guard * (opts.surge ? 1 : s.weaken) * mult));
  return Math.min(whole ? Infinity : hp[foe], dmg, target.t === 'phloeodes' ? Math.round(maxHp[foe] * TRAIT.iron) : Infinity); // an ironclad beetle: no single hit gets more than a share of its health
}
const scalesOf = (target) => (target.t === 'eupholus' ? 1 - TRAIT.scales : 1) * (target.evo === 1 ? 0.75 : 1); // venom and weaken half flake off; Acid Carapace resists them
/** Any hit a Toxic bug lands poisons a target that is not poisoned already (its venom moves do their own, stronger). */
const taints = (s, target, move) => s.ty === 'toxic' && move.effect !== 'venom' && move.effect !== 'heal' && !target.venom;
const TAINT = { venom: PERK.toxin, duration: 2 };
const venomOf = (S, by, target, move) => {
  const s = S.side[by], foe = 1 - by;
  const venomEdge = raftNeutral(s, target) ? 1 : typeVenomEdge(s.ty, target.ty);
  const base = Math.max(1, Math.round(move.venom * s.stats.damageMultiplier * scalesOf(target) * venomEdge * (s.t === 'graphocephala' ? 1 + TRAIT.xylella : 1)));
  if (!s.c.plain && !target.c.plain && s.ty === 'toxic' && edge(s.ty, target.ty) > 0 && !raftNeutral(s, target)) {
    return Math.max(base, Math.round(S.maxHp[foe] * 0.035));
  }
  return base;
};
const eggOf = (s, move) => Math.max(1, Math.round(move.egg * s.stats.damageMultiplier));
/**
 * For the move panel: how each of side `i`'s unlocked moves would go if used on its next action, as things stand
 * now. Nothing is rolled. `hit` is a chance, `dmg` the least and most a hit does, `venom` [damage a turn, turns],
 * `weaken` and `guard` the share taken off the next attack, `heal` the HP it would give back. The stranger ones:
 * `bounce` and `spines` the share of a hit that goes back, `drain` the least and most HP it would drink (none at full
 * health), `egg` [damage, the opponent's turns until it hatches] or null when one is on the opponent already, and
 * `jam` [turns, the name of the move it would jam or null when the opponent has used no special yet].
 */
export function odds(S, i, { surge = false, coach = false, maskFoeQueue = false, foeBluffed = false } = {}) {
  const s = S.side[i], target = S.side[1 - i], foe = 1 - i;
  const list = coach ? [...s.moves.filter(move => move.unlocked), ...s.coachMoves] : s.moves.filter(move => move.unlocked);
  const foeIntent = intentOf(S, foe, { maskQueue: maskFoeQueue, bluffed: foeBluffed }), caught = foeIntent.moveId !== 'basic' && foeIntent.effect !== 'flourish' && foeIntent.effect !== 'parry';
  return Object.fromEntries(list.map(move => {
    const canSurge = surge && !['parry', 'bounce', 'flourish'].includes(move.effect);
    const surgeExtra = canSurge ? Math.min(S.maxHp[i] - S.hp[i], Math.max(0, Math.round(S.maxHp[i] * 0.20))) : 0;
    if (move.effect === 'heal') {
      const h = Math.round(move.heal * s.stats.damageMultiplier * healBonus(s, move) * (canSurge ? 1.5 : 1));
      return [move.id, { heal: Math.min(S.maxHp[i] - S.hp[i], h + surgeExtra) }];
    }
    if (move.effect === 'flourish') return [move.id, { hit: 1, dmg: [0, 0], flourish: move.flourish }];
    if (move.effect === 'bounce') return [move.id, { bounce: move.bounce }];
    if (move.effect === 'parry') {
      const snap = blow(S, i, s.moves[0], 1.0, s.attacks + 1, s.turn + 1, true, { ignoreLvPenalty: true });
      const incoming = blow(S, foe, nextMove(S, foe, maskFoeQueue ? undefined : S.queued?.[foe]), 1.0, target.attacks + 1, target.turn + 1, true);
      return [move.id, { parry: move.parry, counter: Math.max(3, Math.round(snap * 0.82 + incoming * 0.42)) }];
    }
    const dmg = [0.8, 1.25].map(roll => blow(S, i, move, roll, s.attacks + 1, s.turn + 1, false, { surge: canSurge }));
    return [move.id, { hit: Math.max(0, Math.min(1, aim(S, i, move, s.attacks + 1, S.turn + 1, { surge: canSurge, ignoreBluff: maskFoeQueue }))), dmg,
      ...(canSurge ? { surgeHeal: surgeExtra } : {}),
      ...(move.criticalChance ? { crit: move.criticalChance } : {}),
      ...(move.effect === 'venom' ? { venom: [venomOf(S, i, target, move), move.duration] } : taints(s, target, move) ? { venom: [venomOf(S, i, target, TAINT), TAINT.duration] } : {}),
      ...(move.effect === 'weaken' ? { weaken: (1 - move.weaken) * scalesOf(target) } : {}),
      ...(move.effect === 'guard' ? { guard: move.guard } : {}),
      ...(move.effect === 'drain' ? { drain: dmg.map(d => Math.min(S.maxHp[i] - S.hp[i], Math.round(d * move.drain * healBonus(s, move)) + surgeExtra)) } : {}),
      ...(move.effect === 'spines' ? { spines: move.spines } : {}),
      ...(move.effect === 'egg' ? { egg: target.egg ? null : [eggOf(s, move), move.hatch] } : {}),
      ...(move.effect === 'jam' ? { jam: [move.jam, target.moves.find(m => m.id === target.lastSpecial)?.name || null] } : {}),
      ...(move.effect === 'interrupt' ? { interrupts: caught ? foeIntent.moveName : null } : {}) }];
  }));
}

/** One action by whoever's turn it is. `choice` is a move id its owner lined up; anything unusable falls back to the bug's own pick. */
export function stepBout(S, choice) {
  if (S.over) return [];
  const { side, hp, maxHp, R, rounds } = S, from = rounds.length, by = S.by, foe = 1 - by, s = side[by], target = side[foe];
  const turn = ++S.turn; s.turn++;
  let stood = '', flash = -1; // `stood`: how a bug that should have gone down is still there, for the line
  const hurt = (i, n) => {
    const was = hp[i];
    let d = Math.min(hp[i], n);
    if (d >= hp[i] && side[i].t === 'deroplatys' && side[i].still && hp[i] > maxHp[i] * TRAIT.still) { d = hp[i] - 1; side[i].still = false; stood = 'lies still'; }
    if (d >= hp[i] && side[i].t === 'menacanthus' && side[i].still && hp[i] > maxHp[i] * TRAIT.cling) { d = hp[i] - 1; side[i].still = false; stood = 'clings tight'; }
    if (d >= hp[i] && side[i].t === 'pheropsophus' && side[i].still) { side[i].still = false; if (R() < TRAIT.vomit) { d = hp[i] - 1; stood = 'comes back up'; } } // the first knockout blow only
    if (d >= hp[i] && side[i].t === 'colobopsis' && !side[i].burst) { d = hp[i] - 1; side[i].burst = 'due'; stood = 'hangs on'; } // an exploding ant goes off before it goes down: see burst
    hp[i] -= d; if (d > 0) side[i].damaged = true;
    if (was >= maxHp[i] / 2 && hp[i] > 0 && hp[i] < maxHp[i] / 2 && !side[i].halfGrit) {
      side[i].halfGrit = true; gainGrit(S, i, side[i].rarity === 1 ? 2 : 1);
    }
    // a Dazzle bug's startle: the first time it is left standing below half, the other bug's next attack is off
    if (side[i].ty === 'dazzle' && !side[i].flashed && hp[i] > 0 && hp[i] < maxHp[i] / 2) { side[i].flashed = true; side[1 - i].spots = PERK.startle; flash = i; }
    else if (side[i].t === 'photuris' && side[i].flashed && !side[i].again && hp[i] > 0 && hp[i] < maxHp[i] / 4) { side[i].again = true; side[1 - i].spots = TRAIT.encore; flash = i; } // a Photuris has a second signal
    return d;
  };
  /** For the line of whatever just hurt it: said once. */
  const spots = () => { if (flash < 0) return ''; const i = flash; flash = -1; return ` ${side[i].c.name} flashes its colours and ${side[1 - i].c.name} is left seeing spots.`; };
  const pop = (i) => {
    const q = side[i];
    if (q.t !== 'brachinus' || q.popped || hp[i] <= 0 || hp[i] >= maxHp[i] / 2) return;
    q.popped = true; const dmg = hurt(1 - i, scaleHp(TRAIT.pop, q.stats.damageMultiplier));
    rounds.push({ by: i, type: 'venom', pop: true, effect: 'pierce', moveId: 'trait', ability: 'Firing Chamber', tier: 2, hit: true, dmg, hp: [...hp], turn,
      line: `${q.c.name} is below half and fires its chamber: ${dmg} damage.${spots()}` });
  };
  // An exploding ant's last act, once a fight: the blow that would have knocked it out sets it off instead (hurt, above, holds it at 1 HP until this
  // runs). If the burst finishes the opponent the ant stays standing on that 1 HP; if not, it goes down after all.
  const burst = (i) => {
    const q = side[i];
    if (q.burst !== 'due') return;
    q.burst = true;
    if (hp[1 - i] <= 0) return; // nothing left to burst at
    const dmg = hurt(1 - i, scaleHp(TRAIT.goo, q.stats.damageMultiplier)), won = hp[1 - i] <= 0;
    if (!won) hp[i] = 0;
    rounds.push({ by: i, type: 'venom', pop: true, effect: 'pierce', moveId: 'trait', ability: 'Yellow Goo', tier: 2, hit: true, dmg, hp: [...hp], turn,
      line: `${q.c.name} bursts instead of going down: ${dmg} damage. ${won ? `That finishes ${side[1 - i].c.name}.` : 'It was not enough.'}${spots()}` });
  };
  const bursts = () => { for (const i of [foe, by, foe]) burst(i); }; // either corner, and an ant set off by the other ant's burst
  // A packed lunch is eaten once, the first time its bug is left standing below half health. It costs no turn.
  const snack = (i) => {
    const q = side[i];
    if (!q.lunch || q.ate || hp[i] <= 0 || hp[i] >= maxHp[i] / 2) return;
    q.ate = true; const healed = Math.min(maxHp[i] - hp[i], Math.max(1, Math.round((maxHp[i] * q.lunch.heal) / 100))); hp[i] += healed;
    if (q.rarity === 1) gainGrit(S, i, 1);
    rounds.push({ by: i, type: 'snack', effect: 'heal', moveId: 'lunch', ability: q.lunch.name, tier: 0, hit: true, dmg: 0, healed, hp: [...hp], turn,
      line: `${q.c.name} is below half and stops to eat its ${q.lunch.name}: ${healed} HP back.` });
  };
  // A firebug's extra moult: once, the first time it is left standing below a third of its health. It costs no turn.
  const moult = (i) => {
    const q = side[i];
    if (q.t !== 'pyrrhocoris' || q.moulted || hp[i] <= 0 || hp[i] >= maxHp[i] / 3) return;
    q.moulted = true; const healed = Math.min(maxHp[i] - hp[i], scaleHp(TRAIT.moult, q.stats.damageMultiplier)); hp[i] += healed;
    rounds.push({ by: i, type: 'snack', effect: 'heal', moveId: 'trait', ability: 'Extra Moult', tier: 0, hit: true, dmg: 0, healed, hp: [...hp], turn,
      line: `${q.c.name} is below a third and moults: ${healed} HP back.` });
  };
  // Dr. Brindle's telepod: once, the first time his bug is left standing under a share of its health, the two bugs trade how hurt they are.
  const telepod = (i) => {
    const q = side[i];
    if (q.c.rule !== 'telepod' || q.podded || hp[i] <= 0 || hp[1 - i] <= 0 || hp[i] / maxHp[i] >= RULES.telepod.at) return;
    q.podded = true;
    const mine = hp[i] / maxHp[i], theirs = hp[1 - i] / maxHp[1 - i], before = hp[i];
    hp[i] = Math.max(1, Math.round(maxHp[i] * theirs)); hp[1 - i] = Math.max(1, Math.round(maxHp[1 - i] * mine));
    rounds.push({ by: i, type: 'snack', effect: 'heal', moveId: 'rule', ability: 'Telepod', tier: 0, hit: true, dmg: 0, healed: Math.max(0, hp[i] - before), hp: [...hp], turn,
      line: `${q.c.name} steps into the telepod with ${side[1 - i].c.name}. They come out having traded how hurt they are.` });
  };
  // Reel Ray's rewind: once, the first time his bug is left standing under a share of its health, the last few minutes did not happen.
  const rewind = (i) => {
    const q = side[i];
    if (q.c.rule !== 'rewind' || q.rewound || hp[i] <= 0 || hp[1 - i] <= 0 || hp[i] / maxHp[i] >= RULES.rewind.at) return;
    q.rewound = true;
    const before = hp[i]; hp[i] = Math.round(maxHp[i] * RULES.rewind.to);
    rounds.push({ by: i, type: 'snack', effect: 'heal', moveId: 'rule', ability: 'Rewind', tier: 0, hit: true, dmg: 0, healed: hp[i] - before, hp: [...hp], turn,
      line: `The reel runs backwards. ${q.c.name} is back where it was a few minutes ago.` });
  };
  const rest = () => { for (const i of [by, foe]) { snack(i); moult(i); telepod(i); rewind(i); } };
  const done = () => {
    rest();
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
            hp: [...hp], maxHp: [...maxHp], turn, ownTurn: ns.turn, line: `${downName} went down! ${ns.c.name} scrambles in from the stalls!` });
        }
      }
    }
    S.by = foe;
    if (hp[0] <= 0 || hp[1] <= 0 || S.turn >= MAX_ROUNDS) { const score = hp[0] * maxHp[1] - hp[1] * maxHp[0]; S.over = true; S.winner = score === 0 ? null : score > 0 ? 0 : 1; }
    return rounds.slice(from);
  };

  if (s.venom) {
    const dmg = hurt(by, has(s, 'antidote') ? Math.ceil(s.venom.damage / 2) : s.venom.damage);
    rounds.push({ by: foe, type: 'venom', effect: 'venom', moveId: s.venom.moveId, ability: s.venom.name, tier: s.venom.tier, hit: true, dmg, hp: [...hp], turn,
      line: `${s.c.name} takes ${dmg} venom damage${stood ? ` and ${stood} at 1 HP` : ''}.${spots()}` });
    if ((target.c.rule !== 'linger' || has(s, 'antidote')) && --s.venom.left === 0) s.venom = null; // a retired exterminator's poison does not wear off
    pop(by); bursts(); rest();
    if (hp[0] <= 0 || hp[1] <= 0) return done();
  }
  if (s.egg && --s.egg.left <= 0) { // a wasp's egg, laid a few of its turns back: through armour and guard, like venom
    const egg = s.egg; s.egg = null; stood = '';
    const dmg = hurt(by, egg.damage);
    rounds.push({ by: foe, type: 'venom', pop: true, effect: 'egg', moveId: egg.moveId, ability: egg.name, tier: egg.tier, hit: true, dmg, hp: [...hp], turn,
      line: `The egg on ${s.c.name} hatches: ${dmg} damage${stood ? ` and it ${stood} at 1 HP` : ''}.${spots()}` });
    stood = '';
    pop(by); bursts(); rest();
    if (hp[0] <= 0 || hp[1] <= 0) return done();
  }
  if (ruled(S, 'flood') && S.turn >= RULES.flood.from && s.ty !== 'water' && !has(s, 'floaties')) { // the water is up: anything that cannot swim is struggling
    const dmg = hurt(by, scaleHp(RULES.flood.hp, target.stats.damageMultiplier));
    rounds.push({ by: foe, type: 'venom', effect: 'weaken', moveId: 'rule', ability: 'Rising Water', tier: 0, hit: true, dmg, hp: [...hp], turn,
      line: `The water is up to ${s.c.name}'s knees: ${dmg} damage.${spots()}` });
    pop(by); bursts(); rest();
    if (hp[0] <= 0 || hp[1] <= 0) return done();
  }
  if (ruled(S, 'cough') && R() < RULES.cough.chance) { // it is going round
    rounds.push({ by, type: 'move', skipped: true, effect: 'strike', moveId: 'basic', ability: s.moves[0].name, tier: 0, hit: false, critical: false, dmg: 0, healed: 0, hp: [...hp], turn, ownTurn: s.turn,
      line: `${s.c.name} *coughs* and loses the turn.` });
    return done();
  }
  if (s.c.rule === 'sing') hp[by] = Math.min(maxHp[by], hp[by] + scaleHp(RULES.sing.heal, s.stats.damageMultiplier)); // the chorus picks it back up
  if (has(s, 'popcorn')) hp[by] = Math.min(maxHp[by], hp[by] + scaleHp(PRIZE.popcorn, s.stats.damageMultiplier)); // it never runs out
  if (s.t === 'onymacris') { s.regen += TRAIT.regen * s.stats.damageMultiplier; const n = Math.floor(s.regen); s.regen -= n; hp[by] = Math.min(maxHp[by], hp[by] + n); }
  if (s.skip) {
    const why = s.skip === 'din' ? 'cannot hear a thing' : 'is still climbing back onto the leaf'; s.skip = false;
    rounds.push({ by, type: 'move', skipped: true, effect: 'strike', moveId: 'basic', ability: s.moves[0].name, tier: 0, hit: false, critical: false, dmg: 0, healed: 0, hp: [...hp], turn, ownTurn: s.turn,
      line: `${s.c.name} ${why} and loses the turn.` });
    return done();
  }
  // The quirks roll only for a botched bug, so every other fight draws the same numbers it always did.
  if (s.c.botched === 'lazy' && R() < QUIRK.lazy.skip) {
    rounds.push({ by, type: 'move', skipped: true, effect: 'strike', moveId: 'basic', ability: s.moves[0].name, tier: 0, hit: false, critical: false, dmg: 0, healed: 0, hp: [...hp], turn, ownTurn: s.turn,
      line: `${s.c.name} cannot be bothered and loses the turn.` });
    return done();
  }
  const off = s.c.botched === 'polite' && s.turn === 1 && R() < QUIRK.polite.chance && 'holds the door. After you.';
  if (off) {
    rounds.push({ by, type: 'move', skipped: true, effect: 'strike', moveId: 'basic', ability: s.moves[0].name, tier: 0, hit: false, critical: false, dmg: 0, healed: 0, hp: [...hp], turn, ownTurn: s.turn,
      line: `${s.c.name} ${off}` });
    return done();
  }
  if (s.c.botched === 'haywire' && R() < QUIRK.haywire.self) {
    const dmg = hurt(by, Math.max(1, Math.round(maxHp[by] * QUIRK.haywire.hp)));
    rounds.push({ by: foe, type: 'venom', effect: 'weaken', moveId: 'rule', ability: 'Loose Wiring', tier: 0, hit: true, dmg, hp: [...hp], turn,
      line: `${s.c.name}'s arm goes for ${s.c.name} instead: ${dmg} damage, and the turn is gone.${spots()}` });
    pop(by); bursts(); rest();
    return done();
  }

  if (typeof choice === 'string' && choice.startsWith('swap:')) {
    const toSlot = Number(choice.slice(5));
    if (canSwap(S, by, toSlot)) {
      target.bounce = 0; target.parry = 0;
      const oldName = s.c.name;
      performSwap(S, by, toSlot);
      const ns = S.side[by];
      rounds.push({ by, type: 'move', effect: 'swap', moveId: 'swap', ability: 'Tag In', tier: 0, hit: true, critical: false, dmg: 0, healed: 0, swapTo: toSlot,
        fighter: { species: ns.c.species, name: ns.c.name, level: ns.lvl, evo: ns.c.evo || 0, style: ns.c.style || null },
        hp: [...hp], maxHp: [...maxHp], turn, ownTurn: ns.turn, line: `Get back in the jar, ${oldName} — go, ${ns.c.name}!` });
      return done();
    }
  }
  if (choice === 'snack' && s.lunch && !s.ate && hp[by] > 0 && hp[by] < maxHp[by]) {
    target.bounce = 0; target.parry = 0;
    s.ate = true;
    const healed = Math.min(maxHp[by] - hp[by], Math.max(1, Math.round((maxHp[by] * s.lunch.heal) / 100)));
    hp[by] += healed;
    if (s.rarity === 1) gainGrit(S, by, 1);
    rounds.push({ by, type: 'move', effect: 'heal', moveId: 'snack', ability: s.lunch.name, tier: 0, hit: true, critical: false, dmg: 0, healed, hp: [...hp], turn, ownTurn: s.turn,
      line: `${s.c.name} digs into its ${s.lunch.name}: ${healed} HP back.` });
    return done();
  }
  const wantSurge = typeof choice === 'string' && choice.startsWith('surge:');
  const rawChoice = wantSurge ? choice.slice(6) : choice;
  const picked = rawChoice ? findMove(s, rawChoice) : null;
  let move = (picked && usable(s, picked, s.turn)) ? picked : pickFor(S, by, s.turn);
  if (s.c.botched === 'berserk' && move.effect === 'heal') move = s.moves[0]; // it will not stop to heal, whoever asks
  const thrown = ball(s, s.turn);
  if (thrown && STILL.includes(move.effect)) move = s.moves[0]; // the tell promised a ball: it throws one
  const surged = !!(wantSurge && !thrown && !['parry', 'bounce', 'flourish'].includes(move.effect) && s.grit >= GRIT_MAX);
  if (move.id !== 'basic') {
    s.readyAt[move.id] = s.turn + move.cooldown;
    if (!move.coach) { s.usedAt[move.id] = s.turn; s.lastSpecial = move.id; }
  }
  let dmg = 0, healed = 0, hit = true, critical = false, detail = '', poisons = false, mulligan = false;
  let back = 0, bounced = false, parried = false, shattered = false, bluffed = false, laid = 0, jammed = 0, interrupted = null; // `back`: HP its own attack cost it (a brace, parry, spines)
  const wasBluffed = !!target.bluffArmed;
  if (surged) {
    s.grit = 0;
    const surgeHeal = Math.min(maxHp[by] - hp[by], Math.max(0, Math.round(maxHp[by] * 0.20)));
    if (surgeHeal > 0) { hp[by] += surgeHeal; healed += surgeHeal; }
    s.weaken = 1; s.spots = 0;
  }
  const encore = target.c.rule === 'encore' && s.prev === move.id && !STILL.includes(move.effect);
  const rollOf = () => { let roll = 0.8 + R() * 0.45; if (s.t === 'chrysochroa') roll = Math.max(roll, 0.8 + R() * 0.45); return s.c.botched === 'haywire' ? QUIRK.haywire.low + R() * QUIRK.haywire.span : roll; };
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
    const moveHeal = Math.min(maxHp[by] - hp[by], Math.round(move.heal * s.stats.damageMultiplier * healBonus(s, move) * (surged ? 1.5 : 1)));
    hp[by] += moveHeal; healed += moveHeal;
    detail = `recovers ${healed} HP${surged ? ' in a Grit Surge' : ''}`;
    if (s.t === 'helicopsyche') { s.guard = TRAIT.caseGuard; s.guardLeft = 1; detail += ' and coils into its case'; }
  } else if (move.effect === 'bounce') {
    s.bounce = move.bounce; detail = 'braces. Whatever is thrown at it next is coming straight back';
  } else if (move.effect === 'parry') {
    s.parry = 1; detail = 'ducks low, watching for a swing';
  } else {
    s.attacks++;
    hit = R() < aim(S, by, move, s.attacks, S.turn, { surge: surged });
    if (!hit && (s.taken || 0) < (s.c.rule === 'mulligan' ? RULES.mulligan.tries : s.c.rule === 'retake' ? RULES.retake.tries : has(s, 'retake') ? 1 : 0)) { s.taken = (s.taken || 0) + 1; hit = R() < aim(S, by, move, s.attacks, S.turn, { surge: surged }); mulligan = true; }
    s.blind = false; target.met = true; s.grip = hit;
    if (target.ty === 'water') target.under = hit;
    const shell = target.t === 'pachyrhynchus';
    const shatters = !!(hit && move.effect === 'pierce' && !s.c.plain && !shell && (target.bounce > 0 || target.spines > 0 || target.parry > 0));
    if (hit && target.bounce && !shatters) { // braced: the whole blow comes back, and nothing that rides on a hit gets through
      bounced = true; stood = '';
      back = hurt(by, Math.max(1, Math.round(blow(S, by, move, rollOf(), s.attacks, s.turn, true, { surge: surged }) * target.bounce)));
      if (stood) { detail = `; ${s.c.name} ${stood} at 1 HP`; stood = ''; }
      s.kick = false; s.streak = 0; s.grip = false;
    } else if (hit) {
      const masked = target.t === 'acanthaspis' && target.mask;
      const roll = rollOf();
      const leaps = target.t === 'odontomachus' && !target.jumped && hp[foe] < maxHp[foe] / 2;
      const foeIntent = move.effect === 'interrupt' ? intentOf(S, foe) : null;
      const caught = !!(foeIntent && foeIntent.moveId !== 'basic' && foeIntent.effect !== 'flourish' && foeIntent.effect !== 'parry');
      const parriedNow = !!(target.parry && !shatters);
      dmg = parriedNow
        ? Math.max(1, Math.round(blow(S, by, move, roll, s.attacks, s.turn, true, { surge: surged, ignoreLvUp: true }) * (1 - (target.parry === 1 ? 0.75 : target.parry))))
        : blow(S, by, move, roll, s.attacks, s.turn, false, { surge: surged });
      if (shatters) { shattered = true; target.bounce = 0; target.spines = 0; target.parry = 0; gainGrit(S, by, 1); detail += `; shatters ${target.c.name}'s defense`; }
      if (!s.c.plain && move.effect === 'pierce' && target.guard > 0) gainGrit(S, by, 1);
      s.kick = false; if (masked) target.mask = false;
      if (move.criticalChance && !parriedNow && dmg < hp[foe] && target.t !== 'phloeodes' && R() < move.criticalChance) {
        critical = true; dmg = hp[foe] - 1;
        detail = `; critical hit leaves ${target.c.name} at 1 HP`;
      }
      dmg = hurt(foe, dmg); s.streak++; s.landed++;
      if (hp[foe] > 0 && (dmg >= maxHp[foe] * 0.18 || s.lvl > target.lvl)) gainGrit(S, foe, 1);
      if (parriedNow && hp[foe] > 0) {
        parried = true;
        const snap = blow(S, foe, target.moves[0], 1.0, target.attacks + 1, target.turn + 1, true, { ignoreLvPenalty: true });
        const incomingWhole = blow(S, by, move, roll, s.attacks, s.turn, true, { surge: surged });
        const counterCost = hurt(by, Math.max(3, Math.round(snap * 0.82 + incomingWhole * 0.42)));
        back += counterCost;
        gainGrit(S, foe, 2);
        detail += `; ${target.c.name} ducks under most of it and snaps back for ${counterCost}`;
      }
      if (caught && hp[foe] > 0) {
        target.readyAt[foeIntent.moveId] = Math.max(target.readyAt[foeIntent.moveId] || 0, target.turn + 3);
        if (S.queued?.[foe] && S.queued[foe].replace(/^surge:/, '') === foeIntent.moveId) S.queued[foe] = null;
        target.weaken = Math.min(target.weaken, 0.70);
        interrupted = foeIntent.moveName;
        gainGrit(S, by, s.rarity === 2 ? 2 : 1);
        detail += `; breaks ${target.c.name}'s ${foeIntent.moveName} wind-up`;
      }
      if (move.effect === 'drain' && dmg > 0) { const dh = Math.min(maxHp[by] - hp[by], Math.round(dmg * move.drain * healBonus(s, move))); hp[by] += dh; healed += dh; if (dh) detail += ` and drinks ${dh} HP back`; }
      if (masked) detail += `; ${target.c.name}'s corpse mask takes some of it`;
      if (stood) detail += `; ${target.c.name} ${stood} at 1 HP`;
      if (leaps) { target.jumped = true; detail += `; ${target.c.name} flings itself clear of most of it`; }
      if (target.t === 'peruphasma' && target.sprays < 2 && hp[foe] > 0) { target.sprays++; detail += `; ${target.c.name} sprays it in the eyes for ${hurt(by, scaleHp(TRAIT.spray, target.stats.damageMultiplier))}`; }
      if (move.effect === 'venom') {
        target.venom = { damage: venomOf(S, by, target, move), left: move.duration, name: move.name, moveId: move.id, tier: move.tier };
        detail += ' and poisons for two turns';
        if (s.t === 'platymeris') target.blind = true;
      } else if (move.effect === 'weaken') { target.weaken = 1 - (1 - move.weaken) * scalesOf(target); detail += ' and weakens the next attack'; }
      else if (move.effect === 'egg' && !target.egg && hp[foe] > 0) { target.egg = { damage: eggOf(s, move), left: move.hatch, name: move.name, moveId: move.id, tier: move.tier }; laid = move.hatch; detail += ' and leaves an egg behind'; }
      else if (move.effect === 'jam' && target.lastSpecial && hp[foe] > 0) { // the special it used last: out of reach for the next few of its turns
        const lost = target.moves.find(m => m.id === target.lastSpecial), until = target.turn + 1 + move.jam;
        target.readyAt[lost.id] = Math.max(target.readyAt[lost.id] || 0, until); target.jam = { id: lost.id, until }; jammed = move.jam;
        detail += `; ${target.c.name} cannot find its ${lost.name}`;
      }
      if (taints(s, target, move) && hp[foe] > 0) { target.venom = { damage: venomOf(S, by, target, TAINT), left: TAINT.duration, name: move.name, moveId: move.id, tier: move.tier }; poisons = true; detail += ' and poisons for two turns'; }
      if (hasChem(s, target, move) && hp[foe] > 0) {
        if (s.ty === 'fire') {
          target.guard = 0; target.guardLeft = 0;
          const scorchDmg = Math.max(3, Math.round(maxHp[foe] * 0.035));
          if (!target.venom || target.venom.damage < scorchDmg) target.venom = { damage: scorchDmg, left: 2, name: 'Superheat', moveId: move.id, tier: move.tier };
          detail += '; scorches the shell';
        } else if (s.ty === 'water') {
          s.venom = null; s.weaken = 1; target.dazed = Math.max(target.dazed || 0, 0.08);
          detail += '; washes clean';
        } else if (s.ty === 'sonic') {
          if (target.lastSpecial) target.readyAt[target.lastSpecial] = Math.max(target.readyAt[target.lastSpecial] || target.turn + 1, target.turn + 1) + 1;
          detail += `; echoes off ${target.c.name}`;
        } else if (s.ty === 'brawler') {
          target.guard = 0; target.guardLeft = 0; target.spines = 0; target.weaken = Math.min(target.weaken, 0.82);
          detail += '; cracks its guard';
        } else if (s.ty === 'dazzle') {
          target.dazed = Math.max(target.dazed || 0, 0.10);
          detail += `; dazzles ${target.c.name}`;
        }
      }
      if (s.t === 'trachelophorus' && hp[foe] > 0 && R() < TRAIT.stun) { target.skip = true; detail += `; ${target.c.name} is knocked off the leaf`; }
      if (s.t === 'brevisana' && hp[foe] > 0 && R() < TRAIT.din) { target.skip = 'din'; detail += `; ${target.c.name} is deafened`; }
      if (s.t === 'pseudocreobotra') hp[by] = Math.min(maxHp[by], hp[by] + scaleHp(TRAIT.lure, s.stats.damageMultiplier));
      if (target.c.rule === 'conscience' && (move.effect === 'venom' || move.effect === 'pierce') && hp[foe] > 0) { hp[foe] = Math.min(maxHp[foe], hp[foe] + scaleHp(RULES.conscience.heal, target.stats.damageMultiplier)); detail += `; ${target.c.name} tuts, and feels better about itself`; }
      // raised spines: the hit lands, and costs its thrower a share of what it did (never from a bug the hit put down: no double knockouts)
      if (target.spines && !shatters && dmg > 0 && hp[foe] > 0) { stood = ''; const cost = hurt(by, Math.max(1, Math.round(dmg * target.spines))); back += cost; detail += `; ${target.c.name}'s spines cost it ${cost}${stood ? ` and it ${stood} at 1 HP` : ''}`; stood = ''; }
    } else { s.streak = 0; if (target.t === 'sagra') target.kick = true; }
    if (flash !== foe) s.spots = 0; // the spots clear with this attack, hit or miss, unless this is the blow that set the flash off
    s.dazed = 0; target.updraft = 0;
    if (move.id !== 'basic') s.sung = true; // a mole cricket's tuned burrow carries its first special only
    // protection/debuff is spent on the next attack, including a miss (a thorn bug's guard lingers for one more)
    if (target.guard) target.guard = --target.guardLeft <= 0 ? 0 : TRAIT.linger;
    target.spines = 0; // spines are spent the same way
    s.weaken = 1;
    if (hit && move.id !== 'basic' && target.t === 'sphaerocoris') s.weaken = 1 - TRAIT.smell;
    if (move.effect === 'guard') { s.guard = move.guard; s.guardLeft = s.t === 'umbonia' ? 2 : 1; detail += ' and raises a guard'; }
    if (move.effect === 'spines') { s.spines = move.spines; detail += ' and raises its spines'; }
    if (hit && !bounced && hasChem(s, target, move) && hp[foe] > 0) {
      if (s.ty === 'shell' && !s.guard) { s.guard = 0.25; s.guardLeft = 1; detail += '; bunkers down'; }
      else if (s.ty === 'flier') { s.updraft = 0.10; detail += '; rides the updraft'; }
    }
    detail = bounced ? `bounces off ${target.c.name} and comes straight back for ${back}${detail}`
      : hit ? `deals ${dmg} damage${detail}` : `misses${move.effect === 'guard' ? ' but raises a guard' : move.effect === 'spines' ? ' but raises its spines' : ''}`;
  }
  if (wasBluffed) {
    target.bluffArmed = false;
    bluffed = true;
    gainGrit(S, foe, 1);
    if (!STILL.includes(move.effect) && move.effect !== 'flourish' && !hit) detail += ` (${target.c.name} sold the bluff)`;
  }
  target.bounce = 0; target.parry = 0; // a brace or parry covers the other bug's very next action, whatever that was
  s.prev = move.id;
  if (encore && hit) detail += '; the judge has seen that one';
  const eff = hit && !bounced && dmg > 0 && !s.c.plain && !target.c.plain && !raftNeutral(s, target) ? edge(s.ty, target.ty) : 0;
  rounds.push({ by, type: 'move', effect: move.effect, moveId: move.id, ability: move.name, tier: move.tier, hit, critical, dmg, healed, hp: [...hp], turn, ownTurn: s.turn, ...(move.flourish ? { flourish: move.flourish } : {}), ...(eff ? { eff } : {}), ...(poisons ? { poisons } : {}),
    ...(back ? { back } : {}), ...(bounced ? { bounced } : {}), ...(parried ? { parried } : {}), ...(shattered ? { shattered } : {}), ...(bluffed ? { bluffed } : {}), ...(surged ? { surged } : {}), ...(interrupted ? { interrupted } : {}), ...(laid ? { laid } : {}), ...(jammed ? { jammed } : {}),
    line: `${s.c.name} ${surged ? 'SURGES with' : thrown ? 'throws a DODGEBALL with' : mulligan ? (s.c.rule === 'mulligan' ? 'takes a mulligan and uses' : 'says that one did not count, and retakes') : 'uses'} ${move.name}: ${detail}.${spots()}` });
  pop(foe); if (back) pop(by); bursts(); // (its own attack cost it health: a bombardier can pop on that too)
  return done();
}

/** The whole fight with both bugs left to themselves. */
export function simulateBout(a, b, seed) {
  const S = startBout(a, b, seed);
  while (!S.over) stepBout(S);
  return { rounds: S.rounds, winner: S.winner, maxHp: S.maxHp, startHp: S.startHp };
}

export const LINE = { fights: 200, min: 10, max: 90, step: 5 }; // percent
const lines = new Map();
// What the line is worked out at: health to 5 points, mood to 10 and the gym's fading boost to 0.01. Each moves the odds
// by less than their 5% steps, and without it every point of drift (mood decays, health creeps back) is 400 new fights.
const step = (v, by) => Math.round(v / by) * by;
const settled = (c) => {
  const h = Number(c.health), out = { ...c, health: Number.isFinite(h) && h < 100 ? Math.max(1, step(Math.max(0, h), 5)) : 100, mood: step(Math.max(0, Math.min(100, c.mood ?? 60)), 10) };
  for (const k of ['gym', 'bulk', 'slow']) if (Number(c[k])) out[k] = step(Number(c[k]), 0.01);
  return out;
};
const lineKey = (c) => JSON.stringify([c.botched || 0, Number(c.evo) || 0, c.donorSpecies || null, c.species, c.level, c.legacyAbilities || 0, c.battle || null, c.mood ?? 60, c.gear || 0, c.defense || 0, c.lunch?.heal || 0, c.health ?? 100, !!c.plain, c.rule || null, c.trained || 0, (c.prizes || []).join(), c.gym || 0, c.bulk || 0, c.slow || 0]);
/**
 * The line: how often `a` beats `b` with both bugs left to themselves, as they stand (level, health, mood, attack and
 * defense gear, packed lunch, stance). Each seed is fought both ways round, so a mirror match is exactly even and line(a, b) + line(b, a) is
 * exactly 1. To the nearest 5%, kept between 10% and 90%: 400 fights say no more than that, and an owner who picks
 * the moves can beat it. Stakes and win XP follow this number (riskFor, upsetXp).
 */
export function line(a, b) {
  a = settled(a); b = settled(b);
  const ka = lineKey(a), kb = lineKey(b);
  if (ka > kb) return (100 - Math.round(line(b, a) * 100)) / 100;
  const key = `${ka}|${kb}`;
  if (!lines.has(key)) {
    if (lines.size >= 5000) lines.clear(); // ponytail: the whole cache at once; a line costs about 25 ms, so evict properly only if that ever shows
    let won = 0;
    for (let k = 0; k < LINE.fights; k++) {
      const x = simulateBout(a, b, `line:${k}`).winner, y = simulateBout(b, a, `line:${k}`).winner;
      won += (x === 0 ? 1 : x === null ? 0.5 : 0) + (y === 1 ? 1 : y === null ? 0.5 : 0);
    }
    lines.set(key, Math.min(LINE.max, Math.max(LINE.min, Math.round((won / (2 * LINE.fights)) * (100 / LINE.step)) * LINE.step)) / 100);
  }
  return lines.get(key);
}
