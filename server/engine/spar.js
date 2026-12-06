// Shared client/server Tutorial & Practice Spar engine: zero risk, zero real damage, zero imports from `node:*`.
import { BY_ID, ROSTER, LEVEL_CAP } from './creatures.js';
import { COACH_MOVES, battleFor, combatStats, evoPerkFor, traitFor } from './bug-combat.js';
import {
  TYPES,
  TYPE_EDGE,
  EVADE_DEF_WEIGHT,
  PERK,
  edge,
  evadeStatOf,
  typeOf,
  rarityOf,
  perkFor,
  rarityPerkFor,
  chemistryFor,
  typeEdge,
  typeAimEdge,
} from './bug-types.js';
import {
  GRIT_MAX,
  GEAR_CAP,
  LUNCH_CAP,
  LEVEL_DELTA,
  startBout,
  stepBout,
  nextMove,
  cooldowns,
  intentOf,
  armBluff,
  odds,
  line as fightLine,
} from './bout.js';

export const LOANERS = [
  {
    id: 'loan:pyrops',
    species: 'pyrops',
    name: 'Lantern (Loaner)',
    level: 7,
    health: 100,
    condition: 90,
    gearBonus: 0.04,
    defenseBonus: 0.03,
    lunch: { name: 'Sugarcane Nub', heal: 12 },
    battle: battleFor('pyrops', 7, 0, { stance: 'aggressive' }, 0),
    evo: 0,
  },
  {
    id: 'loan:odontomachus',
    species: 'odontomachus',
    name: 'Trap-jaw (Loaner)',
    level: 7,
    health: 100,
    condition: 90,
    gearBonus: 0.04,
    defenseBonus: 0.04,
    battle: battleFor('odontomachus', 7, 0, { stance: 'steady' }, 0),
    evo: 0,
  },
  {
    id: 'loan:phloeodes',
    species: 'phloeodes',
    name: 'Ironclad (Loaner)',
    level: 8,
    health: 100,
    condition: 90,
    gearBonus: 0.03,
    defenseBonus: 0.05,
    battle: battleFor('phloeodes', 8, 0, { stance: 'guarded' }, 0),
    evo: 0,
  },
  {
    id: 'loan:melanophila',
    species: 'melanophila',
    name: 'Cinder (Loaner)',
    level: 7,
    health: 100,
    condition: 90,
    gearBonus: 0.04,
    defenseBonus: 0.03,
    lunch: { name: 'Charred Fig', heal: 12 },
    battle: battleFor('melanophila', 7, 0, { stance: 'aggressive' }, 0),
    evo: 0,
  },
];

/** Build a zero-risk combat snapshot from a Barn pen view or loaner object (defaults to 100% HP, ignoring fainted state). */
export function fighterFromPen(pen, overrides = {}) {
  const species = overrides.species || pen?.species || 'pyrops';
  const evo = Number(overrides.evo ?? pen?.evo ?? pen?.style?.evo ?? 0) || 0;
  const level = Math.max(1, Math.min(LEVEL_CAP, Number(overrides.level ?? pen?.level ?? 6) || 6));
  const moodRaw = overrides.mood ?? (typeof pen?.condition === 'number'
    ? pen.condition
    : typeof pen?.mood === 'number'
      ? pen.mood
      : pen?.needs?.mood ?? 85);
  const mood = Math.max(0, Math.min(100, Math.round(Number(moodRaw) || 0)));
  const gear = Math.max(0, Math.min(GEAR_CAP, Number(overrides.gear ?? pen?.gearBonus ?? pen?.gear ?? 0) || 0));
  const defense = Math.max(0, Math.min(GEAR_CAP, Number(overrides.defense ?? pen?.defenseBonus ?? pen?.defense ?? 0) || 0));
  const rawLunch = overrides.lunch !== undefined ? overrides.lunch : pen?.lunch;
  const lunch = rawLunch && Number(rawLunch.heal) > 0
    ? { name: String(rawLunch.name || 'Packed lunch'), heal: Math.min(LUNCH_CAP, Math.round(Number(rawLunch.heal))) }
    : null;
  const donorSpecies = overrides.donorSpecies !== undefined ? overrides.donorSpecies : (pen?.donorSpecies || null);
  const gym = Number(overrides.gym ?? pen?.gym?.power ?? (typeof pen?.gym === 'number' ? pen.gym : 0)) || 0;
  const bulk = Number(overrides.bulk ?? pen?.gym?.bulk ?? pen?.bulk ?? 0) || 0;
  const slow = Number(overrides.slow ?? pen?.gym?.slow ?? pen?.slow ?? 0) || 0;
  const legacyAbilities = Number(pen?.legacyAbilities || 0) || 0;
  return {
    species,
    name: overrides.name || pen?.name || BY_ID[species]?.name || 'Bug',
    owner: overrides.owner ?? pen?.owner ?? null,
    level,
    health: overrides.health ?? 100,
    mood,
    gear,
    defense,
    lunch,
    style: pen?.style || null,
    legacyAbilities,
    ...(evo ? { evo } : {}),
    ...(donorSpecies ? { donorSpecies } : {}),
    ...(overrides.botched ?? pen?.botched ? { botched: overrides.botched ?? pen.botched } : {}),
    ...(gym ? { gym } : {}),
    ...(bulk ? { bulk } : {}),
    ...(slow ? { slow } : {}),
    battle: battleFor(species, level, legacyAbilities, overrides.battle || pen?.battle, evo),
  };
}

/** Choose a Coach Pugh sparring dummy for a matchup (`strong`, `even`, `weak`, `mirror`). */
export function pickDummyFor(youSpecies, relation = 'even', level = 6) {
  const lvl = Math.max(1, Math.min(LEVEL_CAP, Number(level) || 6));
  const youType = typeOf(youSpecies);
  const pool = ROSTER.filter((b) => b.id !== 'steeze' && rarityOf(b.id) <= 2);
  let pick = pool.find((b) => b.id !== youSpecies) || BY_ID[youSpecies] || ROSTER[0];
  if (relation === 'mirror') {
    pick = BY_ID[youSpecies] || pick;
  } else if (relation === 'strong') {
    pick = pool.find((b) => edge(typeOf(b.id), youType) > 0) || pick;
  } else if (relation === 'weak') {
    pick = pool.find((b) => edge(youType, typeOf(b.id)) > 0) || pick;
  } else {
    pick = pool.find((b) => b.id !== youSpecies && edge(youType, typeOf(b.id)) === 0 && edge(typeOf(b.id), youType) === 0) || pick;
  }
  return {
    species: pick.id,
    name: `Sparring ${pick.name.split(' ').pop()}`,
    owner: 'Coach Deb Pugh',
    level: lvl,
    health: 100,
    mood: 85,
    gear: 0,
    defense: 0,
    battle: battleFor(pick.id, lvl, 0, { stance: 'steady' }, 0),
  };
}

const pctStr = (x) => `${Math.round(x * 100)}%`;

/** Explain every active number behind `favoured %` and the highlighted move `%` / damage range. */
export function explainSparMath(S, sideIdx = 0, moveId = 'basic', { surge = false } = {}) {
  const s = S.side[sideIdx], target = S.side[1 - sideIdx];
  const allMoves = [...s.moves.filter((m) => m.unlocked), ...s.coachMoves];
  const move = allMoves.find((m) => m.id === moveId) || s.moves[0];
  const pierce = move.effect === 'pierce';
  const foeIntent = intentOf(S, 1 - sideIdx);
  const caught = move.effect === 'interrupt' && foeIntent.moveId !== 'basic' && foeIntent.effect !== 'flourish' && foeIntent.effect !== 'parry';
  const rawDLv = s.lvl - target.lvl;
  const effDLv = caught || surge ? Math.max(0, rawDLv) : rawDLv;
  const dScale = (target.stats.damageMultiplier / s.stats.damageMultiplier);

  const edgeMult = typeEdge(s.t, target.t);
  const edgeAim = typeAimEdge(s.ty, target.ty);
  const defWeight = EVADE_DEF_WEIGHT[target.ty] ?? 0;
  const shellImmune = target.t === 'pachyrhynchus';
  const usingAgiOnly = pierce && !shellImmune;
  const targetEvade = evadeStatOf(target.ty, target.st, usingAgiOnly);

  const gearMult = s.rarity === 1 ? 1.25 : 1;
  const atkGearPct = Math.round(Math.max(0, Math.min(GEAR_CAP, Number(s.c.gear) || 0)) * gearMult * 1000) / 10;
  const defGearPct = Math.round(Math.max(0, Math.min(GEAR_CAP, Number(s.c.defense) || 0)) * gearMult * 1000) / 10;
  const gymDmgPct = Math.round((Number(s.c.gym) || 0) * 1000) / 10;
  const gymBulkPct = Math.round((Number(s.c.bulk) || 0) * 1000) / 10;
  const moodPct = Math.round(Math.max(0, Math.min(100, s.c.mood ?? 60))) / 10;

  const chanceMap = odds(S, sideIdx, { surge: surge && s.grit >= GRIT_MAX, coach: true });
  const moveOdds = chanceMap[move.id] || {};
  const rar = rarityPerkFor(s.rarity);
  const typePerk = perkFor(s.ty);
  const chem = edge(s.ty, target.ty) > 0 ? chemistryFor(s.ty) : null;
  const evoPerk = evoPerkFor({ evo: s.evo, donorSpecies: s.c.donorSpecies, species: s.t });

  const bonuses = [
    `Condition ${Math.round(s.c.mood ?? 60)}/100 (+${moodPct}% dmg)`,
    atkGearPct || defGearPct
      ? `Store gear: ${atkGearPct ? `+${atkGearPct}% atk` : ''}${atkGearPct && defGearPct ? ', ' : ''}${defGearPct ? `−${defGearPct}% incoming` : ''}${s.rarity === 1 ? ' (incl. Barn Scrapper ×1.25)' : ''}`
      : 'Store gear: none',
    gymDmgPct || gymBulkPct ? `Gym: +${gymDmgPct}% dmg${gymBulkPct ? `, +${gymBulkPct}% HP` : ''}` : null,
    s.lunch ? `Lunch: ${s.lunch.name} (+${s.lunch.heal}% HP below 50%${s.rarity === 1 ? ', +1 Grit' : ''})` : null,
    `Rarity (${rar.name}) · Stance (${s.stance.name})`,
    typePerk ? `Type perk (${typePerk.name})` : null,
    chem ? `Chemistry (${chem.name})` : null,
    evoPerk ? `Stage perk (${evoPerk.name})` : null,
    surge && s.grit >= GRIT_MAX ? '⚡ Grit Surge active: 100% hit, +45% dmg, +20% HP' : null,
    caught ? '⚡ Wind-up break: ignores level gap & +70% dmg' : null,
  ].filter(Boolean);

  return {
    moveId: move.id,
    moveName: move.name,
    moveOdds,
    favouredIncludes: 'Level curve, Stats, Type Edge & Chemistry, Condition, Gear, Gym, Stance & Lunch (not manual Coach timing).',
    levelLine: `Lv ${s.lvl} (${S.maxHp[sideIdx]} HP, ×${s.stats.damageMultiplier.toFixed(2)} curve) vs Lv ${target.lvl} (${S.maxHp[1 - sideIdx]} HP, ×${target.stats.damageMultiplier.toFixed(2)}) · gap ${rawDLv >= 0 ? `+${rawDLv}` : rawDLv}${effDLv !== rawDLv ? ` (counts as ${effDLv})` : rawDLv < 0 ? ` (×${(1 / dScale).toFixed(2)} curve ratio + delta penalty)` : ''}`,
    dodgeLine: usingAgiOnly
      ? `${move.name} pierces Def → tests ${TYPES[target.ty]?.name || target.ty} Agility (${target.st.spd}/5)`
      : `${TYPES[target.ty]?.name || target.ty} dodges with ${Math.round(defWeight * 100)}% Def (${target.st.def}/5) + ${Math.round((1 - defWeight) * 100)}% Agi (${target.st.spd}/5) = ${targetEvade.toFixed(2)}`,
    edgeLine: `${TYPES[s.ty]?.name || s.ty} vs ${TYPES[target.ty]?.name || target.ty}: ×${edgeMult.toFixed(2)} dmg${edgeAim ? `, ${edgeAim > 0 ? '+' : ''}${pctStr(edgeAim)} aim` : ''}`,
    bonuses,
  };
}

const firstWithEffect = (s, eff, fallback = 'signature') => s.moves.find((m) => m.unlocked && m.effect === eff)?.id || fallback;

export const SPAR_LESSONS = [
  {
    id: 'parry',
    title: '1. ⚡ Winding up & Duck & Counter',
    tagline: 'Read the telegraph chip and bounce a non-pierce heavy swing back.',
    setup: () => {
      const a = fighterFromPen(LOANERS[0], { name: 'Lantern', level: 10, evo: 1 });
      const b = {
        species: 'photuris',
        name: 'Sparring Firefly',
        owner: 'Coach Deb Pugh',
        level: 10,
        evo: 1,
        health: 100,
        mood: 85,
        gear: 0,
        defense: 0,
        battle: battleFor('photuris', 10, 0, { stance: 'aggressive' }, 1),
      };
      const S = startBout(a, b, 'spar:lesson:parry');
      S.by = 0;
      S.queued[1] = 'capstone'; // Photuris capstone is drain (non-pierce heavy wind-up)
      return {
        S,
        you: a,
        them: b,
        openingLine: 'Coach Pugh taps the rail: "Look top-right — ⚡ Winding up (non-pierce). Put the bug in a crouch."',
        targetDummyMove: 'capstone',
      };
    },
    prompt: (session) => {
      if (session.done) return { text: 'Clean read! Duck & Counter cuts 75% off non-pierce attacks, snaps back, and banks +2 ⚡ Grit. (Use Cheap Shot against Pierce.)', target: null, done: true };
      if (session.S.over) return { text: 'Bout wrapped early — hit Reset drill to practice Duck & Counter.', target: null, done: false };
      return { text: 'Dummy is ⚡ Winding up a non-pierce capstone. Tap Duck & Counter — blocks 75%, counters, and gains +2 ⚡ Grit.', target: 'parry', done: false };
    },
    check: (session) => session.history.some((r) => r.by === 1 && r.parried),
  },
  {
    id: 'interrupt',
    title: '2. Cheap Shot & Level Scaling',
    tagline: 'Interrupt a telegraph to cancel cooldowns and ignore level penalties.',
    setup: () => {
      const a = fighterFromPen(LOANERS[1], { name: 'Trap-jaw', level: 6 });
      const b = {
        species: 'trachelophorus',
        name: 'Bulky Weevil',
        owner: 'Coach Deb Pugh',
        level: 8,
        health: 100,
        mood: 85,
        gear: 0,
        defense: 0,
        battle: battleFor('trachelophorus', 8, 0, { stance: 'aggressive' }, 0),
      };
      const S = startBout(a, b, 'spar:lesson:interrupt');
      S.by = 0;
      S.queued[1] = firstWithEffect(S.side[1], 'pierce', 'signature');
      return {
        S,
        you: a,
        them: b,
        openingLine: 'Coach Pugh points up two levels: "Lv 6 vs Lv 8 hits softer unless you catch its wind-up."',
        targetDummyMove: S.queued[1],
      };
    },
    prompt: (session) => {
      if (session.done) return { text: 'Wind-up broken! Ignored the Lv 8 penalty, hit +70% harder, locked that move 3 turns, and gained +2 ⚡ Grit.', target: null, done: true };
      if (session.S.over) return { text: 'Bout wrapped early — hit Reset drill to practice Cheap Shot.', target: null, done: false };
      return { text: 'Dummy is Lv 8 and ⚡ Winding up. Hit Cheap Shot to break the wind-up and ignore level penalties.', target: 'interrupt', done: false };
    },
    check: (session) => session.history.some((r) => r.by === 0 && r.interrupted),
  },
  {
    id: 'surge',
    title: '3. ⚡ Grit Bar & Grit Surge',
    tagline: 'Fill all three lightning pips and unleash a guaranteed Surge.',
    setup: () => {
      const a = fighterFromPen(LOANERS[0], { name: 'Lantern', level: 7, health: 72 });
      const b = {
        species: 'trachelophorus',
        name: 'Sparring Weevil',
        owner: 'Coach Deb Pugh',
        level: 8,
        health: 100,
        mood: 85,
        gear: 0,
        defense: 0,
        battle: battleFor('trachelophorus', 8, 0, { stance: 'aggressive' }, 0),
      };
      const S = startBout(a, b, 'spar:lesson:surge');
      S.by = 0;
      S.side[0].grit = 2; // ⚡ ●●○
      S.queued[1] = firstWithEffect(S.side[1], 'pierce', 'signature');
      return {
        S,
        you: a,
        them: b,
        openingLine: 'Coach Pugh points to ⚡ ●●○: "One pip shy. Crack its wind-up, then spend all 3."',
        targetDummyMove: S.queued[1],
      };
    },
    prompt: (session) => {
      if (session.done) return { text: '⚡ Surged! 100% accuracy, +45% hit power, weaken cleared, and +20% max HP back.', target: null, done: true };
      if (session.S.over) return { text: 'Bout wrapped early — hit Reset drill to fire Grit Surge.', target: null, done: false };
      if ((session.S.side[0].grit || 0) < GRIT_MAX) {
        return { text: `You're at ${session.S.side[0].grit}/3 ⚡ Grit. Tap Cheap Shot on its wind-up to fill pip #3.`, target: 'interrupt', done: false };
      }
      return { text: '3/3 ⚡ Grit! Toggle ⚡ Grit Surge, then click any attack or Heal to burn it.', target: 'surge', done: false };
    },
    check: (session) => session.history.some((r) => r.by === 0 && r.surged),
  },
  {
    id: 'pierce',
    title: '4. Type Edge, Dodge Stats & Pierce',
    tagline: 'See why Shell bugs dodge with Defense — until Pierce forces an Agility test.',
    setup: () => {
      const a = fighterFromPen(LOANERS[1], { name: 'Trap-jaw', level: 7 });
      const b = {
        species: 'eupholus',
        name: 'Armoured Weevil',
        owner: 'Coach Deb Pugh',
        level: 7,
        health: 100,
        mood: 85,
        gear: 0,
        defense: 0,
        battle: battleFor('eupholus', 7, 0, { stance: 'guarded' }, 0),
      };
      const S = startBout(a, b, 'spar:lesson:pierce');
      S.by = 0;
      S.queued[1] = firstWithEffect(S.side[1], 'guard', 'signature');
      return {
        S,
        you: a,
        them: b,
        openingLine: 'Coach Pugh: "Brawler > Shell gives TYPE EDGE, and Pierce ignores its 5/5 Defense evasion."',
        targetDummyMove: S.queued[1],
      };
    },
    prompt: (session) => {
      const pierceId = firstWithEffect(session.S.side[0], 'pierce', 'technique');
      if (session.done) return { text: 'Right through the carapace — Pierce tested its weak 2/5 Agility, beat Armour, and cut Guard.', target: null, done: true };
      if (session.S.over) return { text: 'Bout wrapped early — hit Reset drill to test Pierce.', target: null, done: false };
      return { text: 'TYPE EDGE vs a Shell bug raising 🛡️ Guard. Fire your Pierce move (and check Math below to see the Def→Agi switch).', target: pierceId, done: false };
    },
    check: (session) => session.history.some((r) => r.by === 0 && r.hit && r.effect === 'pierce'),
  },
  {
    id: 'bluff',
    title: '5. Uncommon Trick: 🃏 Bluff',
    tagline: 'Specialists can fake a wind-up once per bout for -15% foe aim and +1 Grit.',
    setup: () => {
      const a = fighterFromPen(LOANERS[1], { name: 'Trap-jaw', level: 7 });
      const b = pickDummyFor('odontomachus', 'even', 7);
      b.species = 'pyrops';
      b.name = 'Sparring Lanternfly';
      b.battle = battleFor('pyrops', 7, 0, { stance: 'aggressive' }, 0);
      const S = startBout(a, b, 'spar:lesson:bluff');
      S.by = 0;
      S.queued[1] = 'basic';
      return {
        S,
        you: a,
        them: b,
        openingLine: 'Coach Pugh taps a Specialist badge: "Uncommons get one Bluff a bout. Bait the swing."',
        targetDummyMove: 'basic',
      };
    },
    prompt: (session) => {
      if (session.done) return { text: 'Sold the fake! Cut their incoming aim by 15% and pocketed +1 ⚡ Grit.', target: null, done: true };
      if (session.S.over) return { text: 'Bout wrapped early — hit Reset drill to try 🃏 Bluff.', target: null, done: false };
      if (!session.S.side[0].bluffArmed && !session.S.side[0].bluffUsed) {
        return { text: 'Step 1: Click 🃏 Bluff above the moves to fake a heavy wind-up.', target: 'bluff', done: false };
      }
      return { text: 'Step 2: Bluff is armed — pick any attack and watch the dummy swing into -15% aim.', target: 'any', done: false };
    },
    check: (session) => session.history.some((r) => r.by === 1 && r.bluffed),
  },
];

let sessionSeq = 0;

export function createSparSession({ drill = null, you = null, them = null, startGrit = 0, autoClock = false, seed = 'spar:free' } = {}) {
  const lesson = drill ? SPAR_LESSONS.find((d) => d.id === drill) : null;
  let built;
  if (lesson) {
    built = lesson.setup();
  } else {
    const a = fighterFromPen(you || LOANERS[0]);
    const b = them ? fighterFromPen(them) : pickDummyFor(a.species, 'even', a.level);
    const S = startBout(a, b, seed);
    if (startGrit > 0) S.side[0].grit = Math.min(GRIT_MAX, Math.round(startGrit));
    // Wait-for-you Free Spar opens directly on your decision so the player isn't blocked on Dummy winning initiative.
    if (!autoClock && S.by === 1 && !S.over) stepBout(S);
    built = {
      S,
      you: a,
      them: b,
      openingLine: `Practice spar — ${a.name} vs ${b.name}. Zero risk, zero items used.`,
    };
  }
  const winLine = fightLine(built.you, built.them);
  return {
    id: `spar:${lesson?.id || 'free'}:${++sessionSeq}`,
    drill: lesson?.id || null,
    lesson,
    autoClock: !!autoClock,
    you: built.you,
    them: built.them,
    S: built.S,
    line: winLine,
    openingLine: built.openingLine,
    targetDummyMove: built.targetDummyMove || null,
    history: [...built.S.rounds],
    queue: [],
    surge: false,
    selectedMove: 'basic',
    done: false,
  };
}

/** Toggle/arm Bluff inside a local Spar session. */
export function armSparBluff(session) {
  if (!session || session.S.over) return false;
  return armBluff(session.S, 0);
}

function advanceDummy(session) {
  const { S, lesson } = session;
  while (!S.over && S.by === 1) {
    const before = S.rounds.length;
    const queued = S.queued[1];
    S.queued[1] = null;
    stepBout(S, queued || undefined);
    const added = S.rounds.slice(before);
    session.history.push(...added);
    // Keep guided drill dummies telegraphing predictable follow-ups while the drill is unfinished.
    if (!S.over && lesson) {
      if (lesson.id === 'parry') {
        if ((S.side[1].readyAt.capstone || 0) <= S.side[1].turn + 1) S.queued[1] = 'capstone';
      } else if (lesson.id === 'interrupt' || lesson.id === 'surge') {
        const heavy = firstWithEffect(S.side[1], 'pierce', 'signature');
        if ((S.side[1].readyAt[heavy] || 0) <= S.side[1].turn + 1) S.queued[1] = heavy;
      } else if (lesson.id === 'pierce') {
        const guard = firstWithEffect(S.side[1], 'guard', 'signature');
        if ((S.side[1].readyAt[guard] || 0) <= S.side[1].turn + 1) S.queued[1] = guard;
      }
    }
  }
}

/** Execute one player choice (or tick one beat in `autoClock` mode). */
export function stepSparSession(session, choice = null) {
  const { S, lesson } = session;
  if (!S || S.over) return session;
  if (session.autoClock && S.by === 1) {
    const before = S.rounds.length;
    stepBout(S);
    session.history.push(...S.rounds.slice(before));
  } else if (S.by === 0) {
    const raw = typeof choice === 'string' ? choice : session.queue?.[0] || null;
    if (typeof choice === 'string') session.selectedMove = choice.startsWith('surge:') ? choice.slice(6) : choice;
    session.queue = [];
    const before = S.rounds.length;
    stepBout(S, raw || undefined);
    session.history.push(...S.rounds.slice(before));
    session.surge = false;
    if (!session.autoClock && !S.over && S.by === 1) advanceDummy(session);
  }
  if (lesson && !session.done) session.done = !!lesson.check(session);
  return session;
}

/** Live `<Bout />`-compatible view of the Spar session. */
export function buildSparBoutView(session) {
  const { S, lesson } = session;
  const ready = cooldowns(S, 0);
  const foeBluffed = !!S.side[1].bluffArmed;
  const chance = !S.over ? odds(S, 0, { coach: true, foeBluffed }) : {};
  const surgeChance = !S.over && (S.side[0].grit || 0) >= GRIT_MAX ? odds(S, 0, { surge: true, coach: true, foeBluffed }) : null;
  const jam = S.side[0].jam, jammed = jam && S.side[0].turn + 1 < jam.until ? jam.id : null;
  const canBluff = !!(S.side[0].rarity === 2 && S.side[0].t !== 'steeze' && !S.side[0].c.plain);
  const coach = lesson
    ? lesson.prompt(session)
    : {
      text: S.over
        ? 'Free spar finished. Reset or swap bugs/levels above — zero HP or items spent.'
        : 'Pick any move to step one turn at a time, or open Math to inspect every multiplier.',
      target: null,
      done: false,
    };

  return {
    id: session.id,
    kind: 'spar',
    live: !S.over,
    spar: {
      drill: lesson?.id || null,
      title: lesson?.title || 'Free Spar',
      coach,
      autoClock: !!session.autoClock,
      math: !S.over ? explainSparMath(S, 0, session.selectedMove || nextMove(S, 0, session.queue?.[0]).id, { surge: !!session.surge }) : null,
      done: !!session.done,
    },
    you: session.you,
    them: session.them,
    line: session.line,
    openingLine: session.openingLine,
    maxHp: [...S.maxHp],
    startHp: [...S.startHp],
    hp: [...S.hp],
    grit: [S.side[0].grit || 0, S.side[1].grit || 0],
    gritMax: GRIT_MAX,
    rounds: [...S.rounds],
    result: !S.over ? null : S.winner === null ? 'draw' : S.winner === 0 ? 'won' : 'lost',
    verdict: S.over
      ? S.winner === 0
        ? `${session.you.name} takes the spar. Zero bruises carried back to the stall.`
        : S.winner === 1
          ? `${session.them.name} takes the spar. Zero bruises carried back to the stall.`
          : 'Spar ended in a draw. Nothing left in the ring.'
      : undefined,
    healthAfter: 100,
    ...(!S.over ? {
      queue: [...session.queue],
      next: nextMove(S, 0, session.queue?.[0]).id,
      yourTurn: S.by === 0,
      foeWatched: false,
      locked: false,
      ...(canBluff ? { bluff: { ready: !S.side[0].bluffUsed, active: !!S.side[0].bluffArmed } } : {}),
      intent: intentOf(S, 1, { bluffed: foeBluffed }),
      trait: traitFor(S.side[0].t),
      moves: S.side[0].moves.filter((m) => m.unlocked).map((m) => ({
        id: m.id,
        name: m.name,
        effect: m.effect,
        description: m.description,
        cooldown: m.cooldown,
        readyIn: ready[m.id],
        ...(m.id === jammed ? { jammed: true } : {}),
        ...chance[m.id],
      })),
      tactics: S.side[0].coachMoves.map((m) => ({
        id: m.id,
        name: m.name,
        effect: m.effect,
        description: m.description,
        cooldown: m.cooldown,
        readyIn: ready[m.id],
        coach: true,
        ...chance[m.id],
      })),
      ...(surgeChance ? { surge: surgeChance } : {}),
    } : {}),
  };
}
