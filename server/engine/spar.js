// Shared client/server Tutorial & Practice Spar engine: zero risk, zero real damage, zero imports from `node:*`.
import { BY_ID, ROSTER, LEVEL_CAP } from './creatures.js';
import { battleFor, evoPerkFor, traitFor } from './bug-combat.js';
import {
  TYPES,
  EDGE,
  edge,
  moveTypeEdge,
  typeOf,
  rarityOf,
  matchupTag,
} from './bug-types.js';
import {
  GRIT_MAX,
  GEAR_CAP,
  LUNCH_CAP,
  startBout,
  stepBout,
  nextMove,
  cooldowns,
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
    battle: battleFor('pyrops', 7, 0, { stance: 'aggressive', moves: ['basic', 'technique', 'coverage', 'parry'] }, 0),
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
    battle: battleFor('odontomachus', 7, 0, { stance: 'balanced', moves: ['basic', 'technique', 'coverage', 'interrupt'] }, 0),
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
    battle: battleFor('phloeodes', 8, 0, { stance: 'defensive', moves: ['basic', 'technique', 'coverage', 'parry'] }, 0),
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
    battle: battleFor('melanophila', 7, 0, { stance: 'aggressive', moves: ['basic', 'technique', 'coverage', 'interrupt'] }, 0),
    evo: 0,
  },
];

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

export function pickDummyFor(youSpecies, relation = 'even', level = 6) {
  const lvl = Math.max(1, Math.min(LEVEL_CAP, Number(level) || 6));
  const youType = typeOf(youSpecies);
  const pool = ROSTER.filter((b) => b.id !== 'steeze' && rarityOf(b.id) <= 2);
  let pick = pool.find((b) => b.id !== youSpecies) || BY_ID[youSpecies] || ROSTER[0];
  if (relation === 'mirror') pick = BY_ID[youSpecies] || pick;
  else if (relation === 'strong') pick = pool.find((b) => edge(typeOf(b.id), youType) > 0) || pick;
  else if (relation === 'weak') pick = pool.find((b) => edge(youType, typeOf(b.id)) > 0) || pick;
  else pick = pool.find((b) => b.id !== youSpecies && edge(youType, typeOf(b.id)) === 0 && edge(typeOf(b.id), youType) === 0) || pick;
  return {
    species: pick.id,
    name: `Sparring ${pick.name.split(' ').pop()}`,
    owner: 'Coach Deb Pugh',
    level: lvl,
    health: 100,
    mood: 85,
    gear: 0,
    defense: 0,
    battle: battleFor(pick.id, lvl, 0, { stance: 'balanced' }, 0),
  };
}

const pctStr = (x) => `${Math.round(x * 100)}%`;

/** Explain every visible number behind `favoured %` and the highlighted move `%` / damage range. */
export function explainSparMath(S, sideIdx = 0, moveId = 'basic', { surge = false } = {}) {
  const s = S.side[sideIdx], target = S.side[1 - sideIdx];
  const allMoves = [...s.moves.filter((m) => m.unlocked), ...s.coachMoves];
  const move = allMoves.find((m) => m.id === moveId) || s.moves[0];
  const pierce = move.effect === 'pierce';
  const mt = move.moveType || s.ty;
  const offType = mt && mt !== s.ty;
  const edgeMult = moveTypeEdge(mt, target.ty, { attSpecies: s.t, defSpecies: target.t });
  const atkRating = (12 + s.st.atk * 2.2) * s.stats.statScale;
  const effDef = pierce && target.t !== 'pachyrhynchus' ? Math.min(3, target.st.def) : target.st.def;
  const defRating = (12 + effDef * 2.2) * target.stats.statScale;

  const atkGearPct = Math.round(Math.max(0, Math.min(GEAR_CAP, Number(s.c.gear) || 0)) * 1000) / 10;
  const defGearPct = Math.round(Math.max(0, Math.min(GEAR_CAP, Number(s.c.defense) || 0)) * 1000) / 10;
  const gymDmgPct = Math.round((Number(s.c.gym) || 0) * 1000) / 10;
  const gymBulkPct = Math.round((Number(s.c.bulk) || 0) * 1000) / 10;
  const moodPct = Math.round(Math.max(0, Math.min(100, s.c.mood ?? 60))) / 10;

  const chanceMap = odds(S, sideIdx, { surge: surge && s.grit >= GRIT_MAX, coach: true });
  const moveOdds = chanceMap[move.id] || {};
  const trait = traitFor(s.t, s.lvl);
  const evoPerk = evoPerkFor({ evo: s.evo, donorSpecies: s.c.donorSpecies, species: s.t });

  const bonuses = [
    `Condition ${Math.round(s.c.mood ?? 60)}/100 (+${moodPct}% dmg)`,
    atkGearPct || defGearPct
      ? `Store gear: ${atkGearPct ? `+${atkGearPct}% atk` : ''}${atkGearPct && defGearPct ? ', ' : ''}${defGearPct ? `−${defGearPct}% incoming` : ''}`
      : 'Store gear: none',
    gymDmgPct || gymBulkPct ? `Gym: +${gymDmgPct}% dmg${gymBulkPct ? `, +${gymBulkPct}% HP` : ''}` : null,
    s.lunch ? `Lunch: ${s.lunch.name} (+${s.lunch.heal}% HP below 50%)` : null,
    `Stance: ${s.stance.name}`,
    trait ? `Trait: ${trait.name}` : null,
    evoPerk ? `Stage: ${evoPerk.name}` : null,
    surge && s.grit >= GRIT_MAX ? '⚡ Grit Surge active: 100% hit, +45% dmg' : null,
    move.criticalChance ? `Crit: ${pctStr(move.criticalChance)} for 1.5× dmg` : null,
  ].filter(Boolean);

  return {
    moveId: move.id,
    moveName: move.name,
    moveOdds,
    favouredIncludes: 'Visible Stats, Move Powers, Type Matchups (2× / ½×), Level Curve, Condition, Gear, Gym, Stance & Lunch.',
    levelLine: `Lv ${s.lvl} (${S.maxHp[sideIdx]} HP, ×${s.stats.damageMultiplier.toFixed(2)}) vs Lv ${target.lvl} (${S.maxHp[1 - sideIdx]} HP, ×${target.stats.damageMultiplier.toFixed(2)}) · ATK ${s.st.atk} (${atkRating.toFixed(1)}) vs ${pierce && target.t !== 'pachyrhynchus' ? `pierced DEF ${effDef} (${defRating.toFixed(1)})` : `DEF ${target.st.def} (${defRating.toFixed(1)})`}`,
    dodgeLine: pierce && target.t !== 'pachyrhynchus'
      ? `${move.name} pierces Def (${target.st.def}→capped ${effDef}), shatters Guard/Counter, and tests SPD (${s.st.spd} vs ${target.st.spd}) for aim`
      : `DEF (${target.st.def}) cuts damage; SPD (${s.st.spd} vs ${target.st.spd}) sets hit chance & Priority-0 order`,
    edgeLine: `${TYPES[mt]?.name || mt}${offType ? ' (off-type coverage)' : ''} vs ${TYPES[target.ty]?.name || target.ty}: ×${edgeMult.toFixed(edgeMult === EDGE.weak ? 1 : 0)} dmg`,
    bonuses,
  };
}

const firstWithEffect = (s, eff, fallback = 'technique') => s.moves.find((m) => m.unlocked && m.effect === eff)?.id || fallback;

export const SPAR_LESSONS = [
  {
    id: 'parry',
    title: '1. Priority +2 · Duck & Counter',
    tagline: 'Priority +2 ducks first, cuts 75%, and snaps back.',
    setup: () => {
      const a = fighterFromPen(LOANERS[0], {
        name: 'Lantern',
        level: 10,
        evo: 1,
        battle: { stance: 'balanced', moves: ['basic', 'technique', 'coverage', 'parry'] },
      });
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
        battle: battleFor('photuris', 10, 0, { stance: 'aggressive', moves: ['capstone'] }, 1),
      };
      const S = startBout(a, b, 'spar:lesson:parry');
      S.queued[1] = 'technique'; // non-pierce Dive technique
      return {
        S,
        you: a,
        them: b,
        openingLine: 'Coach Pugh taps the rail: "Both bugs pick together. That firefly is about to throw a heavy Dive — duck under it!"',
        targetDummyMove: 'technique',
      };
    },
    prompt: (session) => {
      if (session.done) return { text: 'Clean Priority +2 read! You ducked before it swung, cut 75%, snapped back, and banked +2 ⚡ Grit.', target: null, done: true };
      if (session.S.over) return { text: 'Bout wrapped early — hit Reset drill to practice Duck & Counter.', target: null, done: false };
      return { text: 'Tap Duck & Counter (🛡️ +2 Counter) to cut a non-pierce swing by 75% and counter.', target: 'parry', done: false };
    },
    check: (session) => session.history.some((r) => r.by === 1 && r.parried),
  },
  {
    id: 'interrupt',
    title: '2. Priority +1 · Cheap Shot Punish',
    tagline: 'Strike first to break a slower special or heal.',
    setup: () => {
      const a = fighterFromPen(LOANERS[1], {
        name: 'Trap-jaw',
        level: 7,
        battle: { stance: 'balanced', moves: ['basic', 'technique', 'coverage', 'interrupt'] },
      });
      const b = {
        species: 'trachelophorus',
        name: 'Slow Weevil',
        owner: 'Coach Deb Pugh',
        level: 8,
        health: 100,
        mood: 85,
        gear: 0,
        defense: 0,
        battle: battleFor('trachelophorus', 8, 0, { stance: 'aggressive', moves: ['basic', 'coverage', 'capstone'] }, 0),
      };
      const S = startBout(a, b, 'spar:lesson:interrupt');
      S.queued[1] = 'coverage'; // priority 0 pierce special
      return {
        S,
        you: a,
        them: b,
        openingLine: 'Coach Pugh whistles: "Cheap Shot moves at Priority +1. Catch that weevil winding up a special!"',
        targetDummyMove: 'coverage',
      };
    },
    prompt: (session) => {
      if (session.done) return { text: 'Punished! Priority +1 hit 65% harder before its special came out, weakened it 30%, and banked +1 ⚡ Grit.', target: null, done: true };
      if (session.S.over) return { text: 'Bout wrapped early — hit Reset drill to practice Cheap Shot.', target: null, done: false };
      return { text: 'Hit Cheap Shot (⚡ +1 First) to strike first and break its special.', target: 'interrupt', done: false };
    },
    check: (session) => session.history.some((r) => r.by === 0 && r.interrupted),
  },
  {
    id: 'coverage',
    title: '3. Off-Type Coverage (2× CRUSHES)',
    tagline: 'Flip a bad ½× matchup into 2× with Lv 4 coverage.',
    setup: () => {
      const a = fighterFromPen(LOANERS[1], {
        name: 'Trap-jaw', // Brawler; coverage is Sonic (beats Flier & Water!)
        level: 7,
        battle: { stance: 'balanced', moves: ['basic', 'technique', 'coverage', 'interrupt'] },
      });
      const b = {
        species: 'phrictus', // Flier (resists Brawler, weak to Sonic!)
        name: 'Sparring Dragonfly',
        owner: 'Coach Deb Pugh',
        level: 7,
        health: 100,
        mood: 85,
        gear: 0,
        defense: 0,
        battle: battleFor('phrictus', 7, 0, { stance: 'balanced', moves: ['basic', 'technique'] }, 0),
      };
      const S = startBout(a, b, 'spar:lesson:coverage');
      S.queued[1] = 'basic';
      return {
        S,
        you: a,
        them: b,
        openingLine: 'Coach Pugh points to your move badges: "Brawler hits are ½× WEAK on Flier — click your Sonic coverage move!"',
        targetDummyMove: 'basic',
      };
    },
    prompt: (session) => {
      if (session.done) return { text: '2× CRUSHES! Off-type coverage moves hit their own type on the chart instead of your bug\'s native type.', target: null, done: true };
      if (session.S.over) return { text: 'Bout wrapped early — hit Reset drill to test Coverage.', target: null, done: false };
      return { text: 'Click Bouncer Defence (labeled Sonic · 2× CRUSHES) to flip the matchup!', target: 'coverage', done: false };
    },
    check: (session) => session.history.some((r) => r.by === 0 && r.moveId === 'coverage' && r.eff > 0),
  },
  {
    id: 'pierce',
    title: '4. High Defense & Pierce Shatter',
    tagline: 'DEF mitigates damage; Pierce cuts straight through DEF and guards.',
    setup: () => {
      const a = fighterFromPen(LOANERS[1], {
        name: 'Trap-jaw',
        level: 7,
        battle: { stance: 'aggressive', moves: ['basic', 'technique', 'coverage', 'interrupt'] },
      });
      const b = {
        species: 'eupholus',
        name: 'Armoured Weevil',
        owner: 'Coach Deb Pugh',
        level: 7,
        health: 100,
        mood: 85,
        gear: 0,
        defense: 0,
        battle: battleFor('eupholus', 7, 0, { stance: 'defensive', moves: ['basic', 'technique', 'parry'] }, 0),
      };
      const S = startBout(a, b, 'spar:lesson:pierce');
      S.queued[1] = 'technique'; // Eupholus raises guard at same priority 0 (Trap-jaw is SPD 6 vs 2!) or use parry
      return {
        S,
        you: a,
        them: b,
        openingLine: 'Coach Pugh taps the weevil\'s shell: "DEF lowers damage rather than causing misses. Punch straight through with Pierce!"',
        targetDummyMove: 'parry',
      };
    },
    prompt: (session) => {
      const pierceId = firstWithEffect(session.S.side[0], 'pierce', 'technique');
      if (session.done) return { text: 'Right through the carapace — Pierce capped its high DEF, ignored half any guard, and popped double crit odds.', target: null, done: true };
      if (session.S.over) return { text: 'Bout wrapped early — hit Reset drill to test Pierce.', target: null, done: false };
      return { text: 'Hit your Pierce special (130 Microseconds) and open Math to see DEF reduced from 6 down to 3.', target: pierceId, done: false };
    },
    check: (session) => session.history.some((r) => r.by === 0 && r.hit && r.effect === 'pierce'),
  },
  {
    id: 'surge',
    title: '5. ⚡ Grit Bar & Grit Surge',
    tagline: 'Bank 3 ⚡ Grit, then fire a 100%-hit, 1.45× Surge.',
    setup: () => {
      const a = fighterFromPen(LOANERS[1], {
        name: 'Trap-jaw',
        level: 7,
        health: 75,
        battle: { stance: 'balanced', moves: ['basic', 'technique', 'coverage', 'interrupt'] },
      });
      const b = {
        species: 'trachelophorus',
        name: 'Sparring Weevil',
        owner: 'Coach Deb Pugh',
        level: 7,
        health: 100,
        mood: 85,
        gear: 0,
        defense: 0,
        battle: battleFor('trachelophorus', 7, 0, { stance: 'aggressive', moves: ['basic', 'coverage'] }, 0),
      };
      const S = startBout(a, b, 'spar:lesson:surge');
      S.side[0].grit = 2; // ⚡ ●●○
      S.queued[1] = 'coverage';
      return {
        S,
        you: a,
        them: b,
        openingLine: 'Coach Pugh points to ⚡ ●●○: "One pip shy. Catch its special with Cheap Shot, then fire Grit Surge!"',
        targetDummyMove: 'coverage',
      };
    },
    prompt: (session) => {
      if (session.done) return { text: '⚡ Surged! 100% hit rate and 1.45× power with weaken cleared.', target: null, done: true };
      if (session.S.over) return { text: 'Bout wrapped early — hit Reset drill to fire Grit Surge.', target: null, done: false };
      if ((session.S.side[0].grit || 0) < GRIT_MAX) {
        return { text: `You're at ${session.S.side[0].grit}/3 ⚡ Grit. Tap Cheap Shot to snag pip #3.`, target: 'interrupt', done: false };
      }
      return { text: '3/3 ⚡ Grit! Toggle ⚡ Grit Surge and tap any move to spend all 3 pips.', target: 'surge', done: false };
    },
    check: (session) => session.history.some((r) => r.by === 0 && r.surged),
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
    built = {
      S,
      you: a,
      them: b,
      openingLine: `Practice spar — ${a.name} vs ${b.name}. Simultaneous rounds, zero risk.`,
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
    selectedMove: built.you.battle?.moves?.[0] || 'basic',
    done: false,
  };
}

/** Resolve one simultaneous spar round with player's `choice` + dummy's locked/AI pick. */
export function stepSparSession(session, choice = null) {
  const { S, lesson } = session;
  if (!S || S.over) return session;
  const raw = typeof choice === 'string' ? choice : session.queue?.[0] || null;
  if (typeof choice === 'string') session.selectedMove = choice.startsWith('surge:') ? choice.slice(6) : choice;
  session.queue = [];
  const foeChoice = S.queued?.[1] || session.targetDummyMove || undefined;
  S.queued[1] = null;
  const before = S.rounds.length;
  stepBout(S, raw || undefined, foeChoice);
  session.history.push(...S.rounds.slice(before));
  session.surge = false;

  if (!S.over && lesson) {
    if (lesson.id === 'parry') {
      S.queued[1] = (S.side[1].readyAt.capstone || 0) <= S.side[1].turn + 1 ? 'capstone' : 'basic';
    } else if (lesson.id === 'interrupt' || lesson.id === 'surge') {
      const heavy = 'coverage';
      S.queued[1] = (S.side[1].readyAt[heavy] || 0) <= S.side[1].turn + 1 ? heavy : 'basic';
    } else if (lesson.id === 'pierce') {
      S.queued[1] = (S.side[1].readyAt.parry || 0) <= S.side[1].turn + 1 ? 'parry' : 'technique';
    } else {
      S.queued[1] = 'basic';
    }
  }
  if (lesson && !session.done) session.done = !!lesson.check(session);
  return session;
}

export function buildSparBoutView(session) {
  const { S, lesson } = session;
  const ready = cooldowns(S, 0);
  const foePick = S.queued?.[1] || session.targetDummyMove || null;
  const chance = !S.over ? odds(S, 0, { coach: true, foeMoveId: foePick }) : {};
  const surgeChance = !S.over && (S.side[0].grit || 0) >= GRIT_MAX ? odds(S, 0, { surge: true, coach: true, foeMoveId: foePick }) : null;
  const jam = S.side[0].jam, jammed = jam && S.side[0].turn + 1 < jam.until ? jam.id : null;
  const s = S.side[0], mySp = session.you.species, foeSp = session.them.species;
  const allMoveObjs = [...s.moves.filter((m) => m.unlocked), ...s.coachMoves];
  const activeIds = s.battle?.moves?.length ? s.battle.moves : allMoveObjs.map((m) => m.id).slice(0, 4);
  const activeMoves = activeIds.map((id) => allMoveObjs.find((m) => m.id === id)).filter(Boolean);

  const coach = lesson ? lesson.prompt(session) : null;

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
    round: (S.round || 0) + 1,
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
      yourTurn: true,
      foeWatched: false,
      locked: false,
      trait: traitFor(S.side[0].t, S.side[0].lvl),
      moves: activeMoves.map((m) => ({
        id: m.id, name: m.name, moveType: m.moveType || mySp, anim: m.anim, priority: m.priority || 0,
        effect: m.effect, power: m.power, description: m.description, cooldown: m.cooldown,
        readyIn: ready[m.id], ...(m.coach ? { coach: true } : {}),
        matchup: matchupTag(m.moveType || mySp, foeSp, m.effect, mySp),
        ...(m.id === jammed ? { jammed: true } : {}),
        ...chance[m.id],
      })),
      ...(surgeChance ? { surge: surgeChance } : {}),
    } : {}),
  };
}
