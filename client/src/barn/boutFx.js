// Barn bouts: the Stadium show. Stored rounds become staged per-move choreographies with dynamic 2D
// Stadium camera pans/zooms, hit-stop freeze frames, ranged beams/waves/flames, jaws/horns/shadow ambushes,
// and status props. planBout() and locate() are pure (and tested); drawBout() paints one frame at time t.
import { BY_ID } from '../../../server/engine/creatures.js';
import { TYPES, MOVE_TYPES, isExtinct, typeOf } from '../../../server/engine/bug-types.js';
import { spriteCanvas, bugScale, fineFor, SPRITE } from './sprite.js';
import { beatOf } from './botchedArt.js';

export const INTRO_MS = 2600, FINISH_MS = 1800;
const RECOVER = 440;
const BREATH = 860; // reading breath after recovery so dur - impactAt - stop >= 1300

export const STYLES = {
  flyer:    { name: 'Flier',    approach: 540, sound: 'buzz' },
  hopper:   { name: 'Hopper',   approach: 500, sound: 'hop' },
  charger:  { name: 'Charger',  approach: 580, sound: 'dash' },
  striker:  { name: 'Striker',  approach: 460, sound: 'snap' },
  sprayer:  { name: 'Sprayer',  approach: 580, sound: 'spray' },
  roller:   { name: 'Roller',   approach: 540, sound: 'roll' },
  wriggler: { name: 'Wriggler', approach: 560, sound: 'wriggle' },
  showman:  { name: 'Showman',  approach: 720, sound: 'dash' },
};
const BY_STYLE = {
  flyer:    ['phrictus', 'pyrops', 'nemoptera', 'chrysochroa', 'mantispa', 'polyphylla', 'melanophila', 'brevisana', 'bertholdia', 'photuris', 'ampulex', 'megachile', 'meganeura', 'titanomyrma', 'kalligramma', 'mazothairos', 'cascoplecia', 'jeholopsyche', 'sirenobethylus', 'meganeuropsis', 'clatrotitan', 'coxoplectoptera'],
  hopper:   ['bocydium', 'umbonia', 'graphocephala', 'sagra', 'halobates', 'micronecta', 'pseudopulex', 'callichimaera', 'archaboilus', 'rhyniella', 'acidpulex'],
  charger:  ['ceroplophana', 'phanaeus', 'lamprima', 'macrodontia', 'onymacris', 'trachelophorus', 'pyrrhocoris', 'gromphadorhina', 'gryllotalpa', 'dytiscus', 'phloeodes', 'dasymutilla', 'mesophyletis', 'aegirocassis', 'hibbertopterus', 'dynastes'],
  striker:  ['pseudocreobotra', 'deroplatys', 'empusa', 'platymeris', 'acanthaspis', 'manticora', 'lethocerus', 'notonecta', 'solenopsis', 'myrmeleon', 'odontomachus', 'colobopsis', 'jaekelopterus', 'pulmonoscorpius', 'chimerarachne', 'anomalocaris', 'ceratomyrmex', 'secondhand', 'eophyllium', 'aethiocarenus', 'tokummia', 'mongolarachne', 'gigatitan', 'archaea', 'megamonodontium', 'pterygotus', 'brontoscorpio', 'sanctacaris', 'goliathscorpio'],
  sprayer:  ['brachinus', 'pheropsophus', 'peruphasma', 'darwinylus'],
  roller:   ['eupholus', 'pachyrhynchus', 'sphaerocoris', 'helicopsyche', 'gyrinus', 'isotelus', 'uniontick', 'wiwaxia', 'douglassarachne', 'deinocroton', 'chrysomallon', 'polymita', 'conus', 'janthina', 'cypraea', 'papustyla'],
  wriggler: ['phrixothrix', 'heteropteryx', 'arachnocampa', 'dryococelus', 'menacanthus', 'arthropleura', 'hallucigenia', 'hallucinochrysa', 'opabinia', 'euphoberia', 'marrella', 'mazoscolopendra', 'pambdelurion', 'hurdia'],
  showman:  ['steeze'],
};
export const STYLE_OF = Object.fromEntries(Object.entries(BY_STYLE).flatMap(([style, ids]) => ids.map((id) => [id, style])));
export const styleOf = (species) => STYLE_OF[species] || 'charger';
export const EFFECT_COLOR = {
  strike: '#ffe27a', pierce: '#9ff3ff', guard: '#ffcf5a', venom: '#8cff5a', heal: '#7dffb0', weaken: '#c58bff', flourish: '#ffd24a',
  drain: '#ff7a9a', bounce: '#e8f0ff', spines: '#ffb040', egg: '#f4e8b0', jam: '#9fb4ff', parry: '#7de8ff', interrupt: '#ff9f5a',
  clam: '#7de8ff', dead: '#c9b8a0', jump: '#ff9f5a', lurk: '#ff6a6a', startle: '#fff27a', heckle: '#ff8ad8', dash: '#8affd0', haymaker: '#ffb36a', burst: '#d6ff4a',
  tackle: '#d8cfb8', quick: '#ece4d0', cleave: '#e8dcc2', headbutt: '#d4bfa0', swift: '#f4ecd8', takedown: '#d8b890',
};
const RANGED_ANIMS = new Set(['flame', 'wave', 'sonic', 'beam', 'spray']);
const ANIM_APPROACH = {
  flame: 520, wave: 540, sonic: 480, beam: 460, spray: 540,
  horn: 560, jaws: 460, lance: 440, slash: 440, dive: 620, shadow: 540, shell: 540, feint: 380,
};
const DEFAULT_ANIM = {
  strike: 'shell', pierce: 'lance', guard: 'shell', venom: 'spray', weaken: 'beam',
  heal: 'mend', bounce: 'brace', parry: 'parry', spines: 'spines', egg: 'egg', drain: 'drain', jam: 'jam',
  interrupt: 'feint', flourish: 'flourish', clam: 'parry', dead: 'parry', jump: 'feint', lurk: 'jaws', startle: 'feint', heckle: 'sonic', dash: 'dive', haymaker: 'horn', burst: 'spray',
  tackle: 'shell', quick: 'feint', cleave: 'slash', headbutt: 'horn', swift: 'beam', takedown: 'horn',
};
export const animOf = (r, style) => r?.anim || DEFAULT_ANIM[r?.effect] || (style === 'flyer' ? 'dive' : style === 'striker' ? 'slash' : style === 'sprayer' ? 'spray' : 'shell');

const hash = (s) => { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
export function rng(seed) {
  let a = hash(seed);
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const fill = (line, bout) => line.replaceAll('{a}', bout.you.name).replaceAll('{b}', bout.them.name);
const pick = (list, seed) => list[hash(seed) % list.length];
const INTROS = ['{a} squares up to {b}.', '{a} and {b} circle the bottle caps.', 'Someone in the rafters bangs a spoon on a jar.',
  '{b} has said something about {a}\'s antennae.', 'The barn goes quiet. A chicken leaves.', '{a} touches the twine for luck. The twine does nothing.'];
const EXTINCT_INTROS = [...INTROS, 'Something 63 million years old steps into four bottle caps.',
  'Payroll maintains {a} and {b} are both ordinary beetles.', 'The barn floorboards creak under the Carboniferous corner.'];
const VERDICTS = {
  won: ['{a} wins! A ribbon for the stall.', '{a} wins and takes a slow lap of the bottle caps.', '{a} wins. {b} is suddenly very interested in the ceiling.'],
  lost: ['{b} wins. {a} will sulk about it.', '{b} wins. {a} says it slipped on some straw.', '{b} wins. {a} demands a rematch from the floor.'],
  draw: ['A draw. Both of them claim victory.', 'A draw. Nobody is happy. Someone is writing to the Foreman.'],
};
const VERDICTS_FORFEIT = {
  won: ['{b}\'s corner throws in the towel. {a} wins!', '{a} wins by towel. {b} walks back to the stall in one piece.'],
  lost: ['Towel in. {b} takes it, and {a} walks out standing.', 'Your corner throws the towel. {a} lives to sulk about it.'],
};
const MINE_SIGNS = ['DO NOT LICK THE WALLS', 'FOREMAN NOT LIABLE', 'ACID IS NOT A SNACK', 'NO REFUNDS UNDERGROUND', 'RING: 4 BOTTLE CAPS, BORROWED'];
const SIGNS = ['NO REFUNDS', 'DO NOT FEED THE FIGHTERS', 'NOT LIABLE FOR STINGS', 'NO FLYING OVER THE ROPES', 'RING: 4 BOTTLE CAPS'];
const seedOf = (bout) => bout.id || bout.seed || bout.at || 'bout';
export const introLine = (bout) => fill(pick(isExtinct(bout.you?.species) || isExtinct(bout.them?.species) ? EXTINCT_INTROS : INTROS, `${seedOf(bout)}:intro`), bout);
export const verdictLine = (bout) => {
  const forfeited = bout.reason === 'forfeit' || bout.over?.reason === 'forfeit';
  const list = forfeited && VERDICTS_FORFEIT[bout.result] ? VERDICTS_FORFEIT[bout.result] : VERDICTS[bout.result] || VERDICTS.draw;
  return fill(pick(list, `${seedOf(bout)}:end`), bout);
};

const DRINK = 620;

export function planBout(bout) {
  const startF = bout.startFighters || [bout.you, bout.them], rounds = bout.rounds || [];
  const curF = [startF[0], startF[1]], curMaxHp = [...(bout.maxHp || [100, 100])];
  const status = [0, 1].map(() => ({ guard: false, poison: 0, weak: false, brace: false, parry: false, spines: false, egg: 0, jam: 0 }));
  const copy = () => status.map((s) => ({ ...s }));
  const clocks = { egg: [null, null], jam: [null, null] };
  const beats = []; let at = INTRO_MS;
  rounds.forEach((r, i) => {
    const special = r.type === 'move' && !!r.moveId && r.moveId !== 'basic' && r.moveId !== 'swap' && r.moveId !== 'snack';
    const kind = r.type === 'venom' ? (r.effect === 'egg' ? 'hatch' : 'tick') : r.skipped ? 'skip' : (r.type === 'swap' || r.effect === 'swap') ? 'swap' : r.effect === 'heal' ? 'heal' : r.effect === 'bounce' ? 'brace' : ['parry', 'clam', 'dead'].includes(r.effect) ? 'parry' : r.effect === 'flourish' ? 'flourish' : 'attack';
    let prevFighter = null;
    if (kind === 'swap') {
      prevFighter = curF[r.by];
      if (r.fighter) curF[r.by] = r.fighter;
      if (r.maxHp) { curMaxHp[0] = r.maxHp[0]; curMaxHp[1] = r.maxHp[1]; }
    }
    const still = kind === 'tick' || kind === 'skip' || kind === 'hatch' || kind === 'swap';
    const anim = animOf(r, styleOf(curF[r.by]?.species));
    const charge = still ? 0 : special ? (r.tier >= 3 || r.surged ? 880 : 620) : r.surged ? 680 : 0;
    const approach = ANIM_APPROACH[anim] || STYLES[styleOf(curF[r.by]?.species)].approach;
    const impactAt = kind === 'swap' ? 260 : kind === 'hatch' ? 420 : still ? 220 : charge + (kind === 'heal' ? 320 : kind === 'parry' ? 420 : kind === 'brace' ? 460 : kind === 'flourish' ? 480 : approach);
    const stop = kind === 'swap' ? 60 : kind !== 'attack' || !r.hit || !(r.dmg > 0) ? 0
      : (r.critical ? 240 : r.effect === 'drain' ? DRINK : special ? 160 : 100) + (r.eff > 0 ? 50 : 0) + (r.shattered || r.interrupted || r.startled ? 50 : 0);
    const dur = impactAt + stop + (kind === 'swap' ? 1320 : still ? 520 : kind === 'flourish' ? 1100 : RECOVER + 160) + (r.critical ? 520 : 0) + BREATH;
    const before = copy(), me = r.by, foe = 1 - r.by;
    if (kind === 'swap') {
      status[me].guard = false; status[me].brace = false; status[me].parry = false; status[me].spines = false; status[me].weak = false;
    } else if (kind === 'hatch') clocks.egg[foe] = null;
    else if (kind === 'tick') { if (!r.pop) status[foe].poison = Math.max(0, status[foe].poison - 1); }
    else if (r.type === 'move' && !r.skipped) {
      status[foe].brace = false; status[foe].parry = false;
      if (r.effect === 'bounce') status[me].brace = true;
      if (r.effect === 'parry' || (r.effect === 'clam' && r.hit)) status[me].parry = true;
      if (kind === 'attack') {
        status[foe].guard = false; status[foe].spines = false; status[me].weak = false;
        if (r.effect === 'guard') status[me].guard = true;
        if (r.effect === 'spines') status[me].spines = true;
        const landed = r.hit && !r.bounced;
        if (landed && (r.effect === 'venom' || r.poisons)) status[foe].poison = 2;
        if (landed && r.effect === 'weaken') status[foe].weak = true;
        if (r.laid) clocks.egg[foe] = [r.laid, r.turn];
        if (r.jammed) clocks.jam[foe] = [r.jammed, r.turn];
      }
    }
    for (const s of [0, 1]) for (const what of ['egg', 'jam']) {
      const [n, since] = clocks[what][s] || [0, 0], left = Number.isFinite(r.turn) ? n - Math.ceil((r.turn - since) / 2) : n;
      status[s][what] = !n ? 0 : what === 'egg' ? Math.max(1, left) : Math.max(0, left);
    }
    beats.push({ i, at, dur, charge, impactAt, stop, special, anim, kind, r, before, after: copy(), fighters: [curF[0], curF[1]], maxHp: [curMaxHp[0], curMaxHp[1]], ...(prevFighter ? { prevFighter } : {}) });
    at += dur;
  });
  const last = rounds[rounds.length - 1];
  return { beats, open: !!bout.live, intro: INTRO_MS, end: at, total: at + FINISH_MS, seed: seedOf(bout), ending: bout.reason === 'forfeit' || bout.over?.reason === 'forfeit' || last?.forfeit ? 'forfeit' : last && last.hp.some((h) => h <= 0) ? 'ko' : 'time' };
}

/** The index of the first blow in the same round as blow `k` (a blow without a round number stands alone). */
export function roundStart(beats, k) {
  const n = beats[k]?.r.round;
  if (n == null) return k;
  while (k > 0 && beats[k - 1].r.round === n) k--;
  return k;
}

export function boutPlayhead(plan, elapsed, watchedLive) {
  if (!plan.open && !watchedLive) return elapsed; // play a finished replay from the beginning
  const t = plan.open ? Math.min(plan.end, elapsed) : elapsed;
  const start = roundStart(plan.beats, plan.beats.length - 1);
  if (start <= 0) return t;
  // When more than a round behind, catch up to the newest full round even if it ended the fight.
  const prev = roundStart(plan.beats, start - 1);
  return t < plan.beats[prev].at ? plan.beats[start].at : t;
}

export function locate(plan, t) {
  if (t < plan.intro) return { i: -1, phase: 'intro', lt: t };
  for (const b of plan.beats) if (t < b.at + b.dur) { const lt = t - b.at; return { i: b.i, phase: lt < b.charge ? 'charge' : lt < b.impactAt ? 'act' : 'land', lt }; }
  if (plan.open) return { i: plan.beats.length, phase: 'wait', lt: 0 };
  const lt = t - plan.end;
  return { i: plan.beats.length, phase: lt < FINISH_MS ? 'finish' : 'done', lt };
}

// ---------- drawing ----------
const ease = { in: (k) => k * k, out: (k) => 1 - (1 - k) ** 2, inOut: (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2), expo: (k) => (k >= 1 ? 1 : 1 - 2 ** (-10 * k)) };
const clamp01 = (k) => Math.max(0, Math.min(1, k));
const lerp = (a, b, k) => a + (b - a) * k;
const makeCanvas = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));
const tints = new WeakMap();
function tinted(img, color) {
  let m = tints.get(img); if (!m) tints.set(img, (m = new Map()));
  if (!m.has(color)) { const c = makeCanvas(img.width, img.height), g = c.getContext('2d'); g.drawImage(img, 0, 0); g.globalCompositeOperation = 'source-atop'; g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); m.set(color, c); }
  return m.get(color);
}

export function layout(W, H) {
  const tall = H > W * 1.1;
  return {
    tall,
    home: tall ? [[W * 0.28, H * 0.73], [W * 0.72, H * 0.29]] : [[W * 0.25, H * 0.71], [W * 0.74, H * 0.34]],
    scale: tall ? [1.14, 0.9] : [1.15, 0.9],
    size: tall ? Math.min(W * 0.56, H * 0.32) : Math.min(H * 0.58, W * 0.28),
  };
}

function idle(p, style, t, size, still) {
  if (style === 'flyer') { p.alt = size * (0.2 + (still ? 0 : Math.sin(t / 140) * 0.025)); return; }
  if (still) return;
  if (style === 'hopper') { const k = (t % 1700) / 1700; if (k < 0.16) p.alt = Math.sin((k / 0.16) * Math.PI) * size * 0.07; }
  else if (style === 'wriggler') p.rot += Math.sin(t / 300) * 0.07;
  else if (style === 'striker') p.rot += Math.sin(t / 650) * 0.05;
  else p.sy *= 1 + Math.sin(t / 420) * 0.018;
}

function enter(p, style, k, dx, dy, size) {
  const e = clamp01(k / 850), off = 1 - ease.out(e);
  p.x -= dx * off; p.y -= dy * off;
  if (style === 'flyer') p.alt += off * size * 0.5;
  else if (style === 'hopper') p.alt += Math.abs(Math.sin(e * Math.PI * 3)) * off * size * 0.35;
  else if (style === 'roller') p.spin = off * Math.PI * 4;
  else p.rot += Math.sin(e * Math.PI * 9) * 0.14 * off;
}

/** Per-move Stadium attacker motion path; contact freezes cleanly during hit-stop `[I, R]`. */
function motionFor(anim, style, lt, A, I, R) {
  const app = lt < I ? clamp01((lt - A) / Math.max(1, I - A)) : 1;
  const held = lt >= I && lt < R;
  const back = clamp01((lt - R) / RECOVER), out = lt >= R;
  switch (anim) {
    case 'flame':
    case 'spray':
      return out ? { f: -0.08 * (1 - ease.out(back)), sy: 1 + 0.05 * (1 - back) }
        : held ? { f: -0.08, sy: 1.08 }
          : app < 0.35 ? { f: -0.14 * (app / 0.35), sy: 0.9, alt: 0.06 * (app / 0.35) }
            : { f: -0.14 + 0.22 * ease.out((app - 0.35) / 0.65), sy: 1.1 };
    case 'wave':
      return out ? { f: 0.22 * (1 - ease.out(back)) } : { f: 0.22 * Math.sin(Math.PI * app * 0.65), alt: 0.12 * Math.sin(Math.PI * app) };
    case 'sonic':
      return out ? { f: 0 } : { f: 0.04 * Math.sin(app * Math.PI), sx: 1 + 0.08 * Math.sin(lt / 25), sy: 1 - 0.06 * Math.sin(lt / 25), wig: Math.sin(lt / 16) * 0.08 };
    case 'beam':
      return out ? { f: 0, alt: 0.16 * (1 - ease.out(back)) } : { f: -0.05 * ease.out(app), alt: 0.16 * ease.out(clamp01(app * 1.4)), sy: 1.06 };
    case 'horn':
      return out ? { f: 1 - ease.out(back), wig: 0.28 * (1 - back) }
        : held ? { f: 1, sy: 1.08, wig: 0.32 }
          : app < 0.35 ? { f: -0.18 * ease.out(app / 0.35), sy: 0.88, wig: -0.22 }
            : { f: -0.18 + 1.18 * ease.in((app - 0.35) / 0.65), sy: 1.12, wig: 0.24 * ((app - 0.35) / 0.65) };
    case 'jaws':
    case 'slash':
      return out ? { f: 1 - ease.inOut(back) } : held ? { f: 1, sy: 1.15 } : app < 0.48 ? { f: -0.09 * (app / 0.48), sy: 0.88 } : { f: ease.expo((app - 0.48) / 0.52), sy: 1.18 };
    case 'lance':
      return out ? { f: 1 - ease.out(back) } : held ? { f: 1.05, sx: 1.18, sy: 0.86 } : app < 0.42 ? { f: -0.22 * (app / 0.42), sx: 0.88, sy: 1.08 } : { f: -0.22 + 1.27 * ease.expo((app - 0.42) / 0.58), sx: 1.16, sy: 0.86 };
    case 'dive': {
      const h = (k) => (k < 0.55 ? 0.86 * ease.out(k / 0.55) : 0.86 * (1 - ease.in((k - 0.55) / 0.45)));
      return out ? { f: 1 - ease.out(back), alt: 0.18 * Math.sin(Math.PI * back) }
        : held ? { f: 1, alt: 0.02, sx: 1.14, sy: 0.84 }
          : { f: app < 0.45 ? -0.1 * (app / 0.45) : -0.1 + 1.1 * ease.in((app - 0.45) / 0.55), alt: h(app) };
    }
    case 'shadow':
      return out ? { f: (1 - ease.inOut(back)) * 1.04, alpha: 0.55 + 0.45 * back }
        : held ? { f: 1.04, alpha: 1, sy: 1.1 }
          : app < 0.4 ? { f: 0.12 * (app / 0.4), alpha: 1 - app / 0.4 }
            : app < 0.7 ? { f: 0.75, alpha: 0.08 }
              : { f: 0.82 + 0.22 * ease.out((app - 0.7) / 0.3), alpha: ease.out((app - 0.7) / 0.3) };
    case 'shell':
      return out ? { f: 1 - ease.out(back), spin: Math.PI * (4 + 2 * back), sx: 0.88 + 0.12 * back, sy: 0.88 + 0.12 * back }
        : held ? { f: 1, sx: 0.9, sy: 0.9 }
          : { f: ease.in(app), spin: app * Math.PI * 4, sx: 0.86, sy: 0.86 };
    case 'feint':
      return out ? { f: 1 - ease.out(back), sy: 0.76 + 0.24 * back }
        : held ? { f: 0.98, sy: 0.74, alt: 0 }
          : { f: ease.expo(app), sy: 0.74, alt: 0 };
    default: {
      if (style === 'flyer') {
        const h = (k) => (0.2 + 0.34 * Math.sin(Math.PI * k * 0.65)) * (1 - 0.85 * k);
        return out ? { f: 1 - ease.out(back), alt: h(1) + (0.2 - h(1)) * ease.out(back) } : { f: ease.in(app), alt: h(app) };
      }
      if (style === 'hopper') return out ? { f: 1 - back, alt: 0.18 * Math.sin(Math.PI * back) } : { f: app, alt: 0.42 * Math.sin(Math.PI * app), sy: app > 0.92 ? 0.84 : 1 };
      if (style === 'wriggler') return out ? { f: 1 - ease.inOut(back), wig: Math.sin(back * Math.PI * 3) * 0.1 * (1 - back) } : { f: ease.inOut(app), sy: 1 + 0.28 * Math.sin(Math.PI * app), wig: Math.sin(app * Math.PI * 5) * 0.2 };
      return out ? { f: 1 - ease.inOut(back) } : app < 0.5 ? { f: -0.07 * (app / 0.5), sy: 0.9 } : { f: ease.expo((app - 0.5) / 0.5), sy: 1.15 };
    }
  }
}

function flung(style, k) {
  const spray = style === 'sprayer', from = spray ? 0 : 1, e = ease.out(clamp01(k / 0.7));
  return {
    f: k < 0.45 ? from - (from + 0.3) * ease.out(k / 0.45) : -0.3 * (1 - ease.inOut((k - 0.45) / 0.55)),
    alt: (style === 'flyer' ? 0.08 + 0.12 * k : 0) + 0.3 * Math.sin(Math.PI * clamp01(k / 0.6)),
    spin: spray ? Math.PI * (1 + 3 * e) : Math.PI * 4 * e,
  };
}

function spawn(fx, n, make) { for (let k = 0; k < n; k++) fx.parts.push({ age: 0, vx: 0, vy: 0, g: 0, drag: 1, ...make(k) }); }
const R = Math.random;
const snap = (v, u) => Math.round(v / u) * u;
const EGG_AT = [0.03, -0.05];
const STEAM = ['#ffffff', '#fff4d0', '#ffd9a0'];

/** Virtual Stadium camera framing (charge zoom on attacker, impact whip-pan & punch). Disabled under reduced motion. */
function computeCamera(W, H, home, size, loc, beat, reduced) {
  if (reduced || !beat) return { zoom: 1, cx: W / 2, cy: H / 2 };
  const a = beat.r.by, d = 1 - a, lt = loc.lt, A = beat.charge, I = beat.impactAt, Rr = I + beat.stop;
  const srcX = home[a][0], srcY = home[a][1] - size * 0.12;
  const tgtX = home[d][0], tgtY = home[d][1] - size * 0.12;
  const bigMove = beat.special || beat.r.critical || beat.r.surged || beat.r.shattered;
  if (lt < A && A > 0) {
    const k = ease.out(clamp01(lt / Math.min(260, A)));
    const z = (beat.r.tier >= 3 || beat.r.surged ? 1.22 : 1.13) - 1;
    return { zoom: 1 + z * k, cx: lerp(W / 2, srcX, 0.34 * k), cy: lerp(H / 2, srcY, 0.34 * k) };
  }
  if (lt < I) {
    const k = clamp01((lt - A) / Math.max(1, I - A));
    const z = bigMove ? 0.1 : 0.05;
    return { zoom: 1 + z, cx: lerp(lerp(W / 2, srcX, 0.25), lerp(W / 2, tgtX, 0.28), ease.inOut(k)), cy: lerp(lerp(H / 2, srcY, 0.25), lerp(H / 2, tgtY, 0.28), ease.inOut(k)) };
  }
  if (lt < Rr + 360) {
    const since = lt - I, settle = clamp01((lt - Rr) / 360), decay = 1 - ease.inOut(settle);
    const punch = (beat.r.critical || beat.r.shattered || beat.r.eff > 0 ? 0.2 : bigMove ? 0.13 : 0.08) * (since < beat.stop ? 1 : decay);
    return { zoom: 1 + punch, cx: lerp(W / 2, tgtX, 0.32 * decay), cy: lerp(H / 2, tgtY, 0.32 * decay) };
  }
  return { zoom: 1, cx: W / 2, cy: H / 2 };
}

/** Pre-impact projectile/beam/wave launcher spawned once during the `act` phase for ranged moves. */
function launchTravelFx(fx, beat, P, size, u, tx, ty) {
  const r = beat.r, a = r.by, d = 1 - a, src = P[a], tgt = P[d], anim = beat.anim;
  const col = (r.moveType && MOVE_TYPES[r.moveType]?.color) || EFFECT_COLOR[r.effect] || '#ffe27a';
  const sy = src.y - src.alt, ty0 = tgt.y - tgt.alt;
  const travel = Math.max(180, beat.impactAt - beat.charge);
  if (anim === 'flame') {
    spawn(fx, 6, (k) => ({ kind: 'flame', age: -(k * 45), x: src.x + tx * size * 0.25, y: sy + ty * size * 0.15, x1: tgt.x, y1: ty0, amp: (R() - 0.5) * size * 0.22, life: Math.max(240, travel - k * 35), size: u * (5 + (k % 2) * 2), color: k % 2 ? '#ff7a2a' : '#fff090' }));
  } else if (anim === 'wave') {
    const ang = Math.atan2(ty0 - sy, tgt.x - src.x);
    spawn(fx, 3, (k) => ({ kind: 'wave', age: -(k * 70), x: src.x + tx * size * 0.2, y: sy + ty * size * 0.2, x1: tgt.x, y1: ty0, rot: ang, life: Math.max(260, travel - k * 50), size: size * (0.48 + k * 0.1), color: k === 0 ? '#e8ffff' : '#3fd0c0' }));
  } else if (anim === 'sonic') {
    const ang = Math.atan2(ty0 - sy, tgt.x - src.x);
    spawn(fx, 4, (k) => ({ kind: 'sonic', age: -(k * 65), x: src.x + tx * size * 0.2, y: sy + ty * size * 0.2, x1: tgt.x, y1: ty0, rot: ang, life: Math.max(240, travel - k * 40), size: size * 0.44, color: k % 2 ? col : '#ffffff' }));
  } else if (anim === 'beam') {
    spawn(fx, 1, () => ({ kind: 'beam', age: -90, x: src.x + tx * size * 0.25, y: sy - size * 0.08, x1: tgt.x, y1: ty0, life: travel + 140, size: u * 4.5, color: col }));
    spawn(fx, 1, () => ({ kind: 'star', color: '#ffffff', x: src.x + tx * size * 0.25, y: sy - size * 0.08, life: travel, size: size * 0.26 }));
  } else if (anim === 'spray') {
    spawn(fx, 5, (k) => ({ kind: 'glob', age: -(k * 45), x: src.x + tx * size * 0.2, y: sy + ty * size * 0.1, x1: tgt.x + (R() - 0.5) * size * 0.25, y1: ty0 + (R() - 0.5) * size * 0.16, amp: size * (0.28 + (k % 3) * 0.1), life: Math.max(240, travel - k * 35), size: u * (3 + (k % 2)), color: k % 2 ? '#8cff5a' : col }));
  }
}

function impact(fx, beat, P, ST, F, size, u, tx, ty) {
  const r = beat.r, a = r.by, d = 1 - a, src = P[a], tgt = P[d], anim = beat.anim;
  const color = (r.moveType && MOVE_TYPES[r.moveType]?.color) || EFFECT_COLOR[r.effect] || EFFECT_COLOR.strike;
  const font = Math.round(size * (r.critical ? 0.24 : 0.16)), word = Math.round(size * 0.14);
  const text = (txt, c, at, big = font, wait = 0, up = 0) => spawn(fx, 1, () => ({ kind: 'text', text: txt, color: c, x: at.x, y: at.y - at.alt - size * (0.32 + up * 0.17), vy: -size * 0.5, life: 1000, size: big, age: -wait }));
  if (r.surged) {
    spawn(fx, 1, () => ({ kind: 'ring', color: '#ffd84a', x: src.x, y: src.y - src.alt, life: 560, size: size * 0.85 }));
    spawn(fx, 1, () => ({ kind: 'ring', age: -90, color: '#ffffff', x: src.x, y: src.y - src.alt, life: 480, size: size * 0.65 }));
    spawn(fx, 18, () => ({ kind: 'px', color: R() < 0.6 ? '#ffd84a' : '#ffffff', x: src.x + (R() - 0.5) * size * 0.6, y: src.y - src.alt + (R() - 0.3) * size * 0.3, vx: (R() - 0.5) * size * 0.9, vy: -size * (0.8 + R() * 1.1), drag: 0.92, life: 620 + R() * 260, size: u * (2 + (R() * 2 | 0)) }));
    text('SURGE!', '#ffd84a', src, word, 0, 1);
  }
  if (beat.kind === 'swap') {
    spawn(fx, 1, () => ({ kind: 'ring', color: '#7af6ff', x: src.x, y: src.y - src.alt, life: 520, size: size * 0.72 }));
    spawn(fx, 12, (k) => { const ang = (k / 12) * Math.PI * 2; return { kind: 'px', color: k % 2 ? '#7af6ff' : '#ffd84a', x: src.x, y: src.y - src.alt, vx: Math.cos(ang) * size * 1.1, vy: Math.sin(ang) * size * 0.7 - size * 0.3, drag: 0.9, life: 540, size: u * 2 }; });
    text('GO!', '#7af6ff', src, word); return;
  }
  if (beat.kind === 'parry') {
    spawn(fx, 1, () => ({ kind: 'ring', color: EFFECT_COLOR.parry, x: src.x, y: src.y - src.alt, life: 480, size: size * 0.56 }));
    spawn(fx, 8, () => ({ kind: 'px', color: R() < 0.6 ? EFFECT_COLOR.parry : '#ffffff', x: src.x + (R() - 0.5) * size * 0.5, y: src.y - src.alt, vx: (R() - 0.5) * size * 0.8, vy: -size * (0.2 + R() * 0.4), drag: 0.9, life: 420, size: u * 2 }));
    text(beat.r?.effect === 'dead' ? 'PLAYING DEAD' : beat.r?.effect === 'clam' ? (beat.r.hit ? 'CLAMMED UP' : 'FUMBLED') : 'DUCKING', EFFECT_COLOR.parry, src, word); return;
  }
  if (beat.kind === 'hatch') {
    const ex = tgt.x + size * EGG_AT[0], ey = tgt.y - tgt.alt + size * EGG_AT[1];
    spawn(fx, 20, (k) => ({ kind: 'px', color: R() < 0.7 ? '#f4e8b0' : '#ffffff', x: ex, y: ey, vx: (R() - 0.5) * size * 2, vy: -size * (0.5 + R() * 1.2), g: size * 3.4, life: 760, size: u * (k < 4 ? 5 : 2 + (R() * 2 | 0)) }));
    spawn(fx, 1, () => ({ kind: 'star', color: '#fff4d0', x: ex, y: ey, life: 300, size: size * 0.2 }));
    spawn(fx, 1, () => ({ kind: 'ring', color: EFFECT_COLOR.egg, x: ex, y: ey, life: 420, size: size * 0.42 }));
    spawn(fx, 1, () => ({ kind: 'grub', x: ex, y: ey, life: 1050, size: u * 3 }));
    text(`-${r.dmg}`, EFFECT_COLOR.egg, tgt); return;
  }
  if (beat.kind === 'brace') {
    const bx = src.x + tx * size * 0.3, by = src.y - src.alt + ty * size * 0.3;
    spawn(fx, 10, () => ({ kind: 'puff', color: STEAM[R() * 3 | 0], x: bx, y: by, vx: (R() - 0.5) * size * 0.9, vy: -size * (0.2 + R() * 0.7), drag: 0.92, life: 500 + R() * 300, size: u * (2 + (R() * 2 | 0)) }));
    spawn(fx, 1, () => ({ kind: 'ring', color, x: src.x, y: src.y - src.alt, life: 520, size: size * 0.6 }));
    text('BRACED', color, src, word); return;
  }
  if (beat.kind === 'tick') {
    spawn(fx, 12, () => ({ kind: 'px', color: R() < 0.5 ? '#8cff5a' : '#3c9a2a', x: tgt.x + (R() - 0.5) * size * 0.4, y: tgt.y - tgt.alt, vx: (R() - 0.5) * size, vy: -size * (0.6 + R()), g: size * 2.4, life: 600, size: u * 2 }));
    text(`-${r.dmg}`, '#8cff5a', tgt); return;
  }
  if (beat.kind === 'heal') {
    spawn(fx, 14, () => ({ kind: 'plus', color: R() < 0.6 ? '#7dffb0' : '#ffffff', x: src.x + (R() - 0.5) * size * 0.6, y: src.y - src.alt + (R() - 0.2) * size * 0.3, vy: -size * (0.4 + R() * 0.4), life: 900 + R() * 300, size: u * (1 + (R() * 2 | 0)) }));
    spawn(fx, 1, () => ({ kind: 'ring', color: '#7dffb0', x: src.x, y: src.y - src.alt, life: 600, size: size * 0.6 }));
    text(`+${r.healed}`, '#7dffb0', src); return;
  }
  if (r.bounced) {
    const bx = tgt.x - tx * size * 0.3, by = tgt.y - tgt.alt - ty * size * 0.3;
    for (let pop = 0; pop < 3; pop++) spawn(fx, 16, () => { const v = size * (2.2 + R() * 3.4), turn = (R() - 0.5) * 0.8, c = Math.cos(turn), s = Math.sin(turn);
      return { kind: 'puff', age: -pop * 85, color: STEAM[R() * 3 | 0], x: bx, y: by, vx: (-tx * c + ty * s) * v, vy: (-ty * c - tx * s) * v, drag: 0.93, life: 460 + R() * 320, size: u * (4 + (R() * 4 | 0)) }; });
    spawn(fx, 1, () => ({ kind: 'star', color: '#fff4d0', x: bx, y: by, life: 380, size: size * 0.3 }));
    text('BOUNCED', EFFECT_COLOR.bounce, tgt, word); text(`-${r.back}`, '#ff8a5a', src); return;
  }
  if (!r.hit) {
    text('MISS', '#d8d0c8', tgt, word);
    spawn(fx, 8, () => ({ kind: 'px', color: '#a08060', x: tgt.x, y: tgt.y, vx: (R() - 0.5) * size * 1.2, vy: -R() * size * 0.3, drag: 0.9, life: 450, size: u * 2 }));
    return;
  }

  const ranged = RANGED_ANIMS.has(anim);
  const hx = ranged ? tgt.x : tgt.x - tx * size * 0.22;
  const hy = (ranged ? tgt.y : tgt.y - ty * size * 0.22) - tgt.alt;
  const n = 12 + r.tier * 5 + (r.critical ? 18 : 0);
  spawn(fx, n, () => {
    const ang = R() * Math.PI * 2, v = size * (0.9 + R() * 1.9) * (r.critical ? 1.5 : 1);
    return { kind: 'px', color: R() < 0.35 ? '#ffffff' : r.critical ? (R() < 0.5 ? '#ff5a3a' : '#ffd040') : color, x: hx, y: hy, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v, drag: 0.86, life: 360 + R() * 340, size: u * (1 + (R() * 2 | 0)) };
  });

  // Per-move Stadium signature impact
  if (anim === 'jaws') {
    spawn(fx, 1, () => ({ kind: 'jaw', color: '#f8f0dc', x: tgt.x, y: tgt.y - tgt.alt, life: 440, size: size * 0.68 }));
    spawn(fx, 1, () => ({ kind: 'ring', color, x: tgt.x, y: tgt.y - tgt.alt, life: 380, size: size * 0.5 }));
  } else if (anim === 'horn') {
    spawn(fx, 1, () => ({ kind: 'horn', color, x: hx, y: hy + size * 0.1, life: 440, size: size * 0.65 }));
    spawn(fx, 10, () => ({ kind: 'px', color: R() < 0.5 ? '#fff4d0' : '#d8b060', x: tgt.x, y: tgt.y, vx: (R() - 0.5) * size * 1.6, vy: -size * (1 + R() * 1.4), g: size * 3, life: 600, size: u * 2 }));
  } else if (anim === 'slash' || anim === 'shadow') {
    const baseRot = Math.atan2(ty, tx) + 0.82;
    spawn(fx, 1, () => ({ kind: 'slash', color: anim === 'shadow' ? '#c58bff' : color, x: hx, y: hy, rot: baseRot, life: 380, size: size * 0.58 }));
    spawn(fx, 1, () => ({ kind: 'slash', age: -65, color: '#ffffff', x: hx, y: hy, rot: baseRot - 1.64, life: 380, size: size * 0.52 }));
  } else if (anim === 'lance' || r.effect === 'pierce') {
    spawn(fx, 1, () => ({ kind: 'lance', color, x: hx - tx * size * 0.95, y: hy - ty * size * 0.95, x1: hx + tx * size * 1.35, y1: hy + ty * size * 1.35, life: 400, size: u * 4.5 }));
    spawn(fx, 1, () => ({ kind: 'ring', color: '#ffffff', x: hx + tx * size * 0.5, y: hy + ty * size * 0.5, life: 340, size: size * 0.42 }));
  } else if (anim === 'dive') {
    spawn(fx, 1, () => ({ kind: 'ring', color, x: tgt.x, y: tgt.y, life: 520, size: size * 0.85 }));
    spawn(fx, 1, () => ({ kind: 'star', color: '#ffffff', x: hx, y: hy, life: 360, size: size * 0.3 }));
  } else if (anim === 'shell') {
    spawn(fx, 1, () => ({ kind: 'hex', color, x: hx, y: hy, life: 420, size: size * 0.52 }));
    spawn(fx, 1, () => ({ kind: 'star', color, x: hx, y: hy, life: 380, size: size * 0.22 }));
  } else if (anim === 'flame') {
    spawn(fx, 18, () => ({ kind: 'px', color: R() < 0.4 ? '#fff4b0' : R() < 0.7 ? '#ff7a2a' : '#d82010', x: tgt.x + (R() - 0.5) * size * 0.3, y: tgt.y - tgt.alt, vx: (R() - 0.5) * size * 1.6, vy: -size * (0.7 + R() * 1.3), drag: 0.9, life: 580 + R() * 240, size: u * (2 + (R() * 2 | 0)) }));
    spawn(fx, 1, () => ({ kind: 'ring', color: '#ff7a2a', x: tgt.x, y: tgt.y - tgt.alt, life: 460, size: size * 0.65 }));
  } else if (anim === 'wave') {
    spawn(fx, 16, () => ({ kind: 'px', color: R() < 0.5 ? '#e8ffff' : '#3fd0c0', x: tgt.x, y: tgt.y - tgt.alt, vx: (R() - 0.5) * size * 2.1, vy: -size * (0.6 + R() * 1.1), g: size * 3.2, life: 600, size: u * 2 }));
    spawn(fx, 1, () => ({ kind: 'ring', color: '#3fd0c0', x: tgt.x, y: tgt.y - tgt.alt, life: 480, size: size * 0.68 }));
  } else if (anim === 'sonic') {
    spawn(fx, 2, (k) => ({ kind: 'ring', age: -(k * 80), color: k ? '#ffffff' : '#ffe27a', x: tgt.x, y: tgt.y - tgt.alt, life: 460, size: size * (0.58 + k * 0.18) }));
  } else if (anim === 'beam') {
    spawn(fx, 1, () => ({ kind: 'star', color: '#f0a8ff', x: tgt.x, y: tgt.y - tgt.alt, life: 440, size: size * 0.36 }));
    spawn(fx, 1, () => ({ kind: 'ring', color: '#ffffff', x: tgt.x, y: tgt.y - tgt.alt, life: 420, size: size * 0.6 }));
  } else if (anim === 'spray') {
    spawn(fx, 16, () => ({ kind: 'px', color: R() < 0.5 ? '#8cff5a' : '#2a8a1a', x: tgt.x, y: tgt.y - tgt.alt, vx: (R() - 0.5) * size * 1.5, vy: -size * (0.4 + R()), g: size * 3, life: 680, size: u * 2 }));
  } else {
    spawn(fx, 1, () => ({ kind: 'star', color, x: hx, y: hy, life: 420, size: size * (0.18 + r.tier * 0.05) * (r.critical ? 1.6 : 1) }));
  }

  if (r.shattered) {
    spawn(fx, 16, () => { const ang = R() * Math.PI * 2, v = size * (1.1 + R() * 1.6);
      return { kind: 'px', color: R() < 0.55 ? EFFECT_COLOR.pierce : '#ffd84a', x: hx, y: hy, vx: Math.cos(ang) * v, vy: Math.sin(ang) * v - size * 0.5, g: size * 3.2, life: 640, size: u * (2 + (R() * 2 | 0)) }; });
    text('SHATTER!', EFFECT_COLOR.pierce, tgt, word, 40, 1);
  }
  if (r.startled) {
    spawn(fx, 1, () => ({ kind: 'star', color: EFFECT_COLOR.startle, x: hx, y: hy, life: 360, size: size * 0.3 }));
    text('FLINCH!', EFFECT_COLOR.startle, tgt, word, 60, 1);
  }
  if (r.interrupted) {
    spawn(fx, 1, () => ({ kind: 'star', color: EFFECT_COLOR.interrupt, x: hx, y: hy, life: 360, size: size * 0.3 }));
    text('INTERRUPTED!', EFFECT_COLOR.interrupt, tgt, word, 60, 1);
  }
  if (r.clank) {
    spawn(fx, 10, () => ({ kind: 'px', color: R() < 0.6 ? '#d8e4f0' : '#ffffff', x: hx, y: hy, vx: (R() - 0.5) * size * 1.5, vy: -size * (0.3 + R() * 0.9), g: size * 2.5, life: 440, size: u * 2 }));
  }
  if (r.eff > 0) text('2× CRUSHES!', '#ffd84a', tgt, Math.round(word * 0.98), 60, 1);
  else if (r.eff < 0) text('½× CLANK!', '#b8c8dc', tgt, Math.round(word * 0.9), 60, 1);
  else if (r.clank) text('CLANK!', '#b8c8dc', tgt, Math.round(word * 0.86), 60, 1);

  if (r.effect === 'venom') spawn(fx, 12, () => ({ kind: 'px', color: R() < 0.5 ? '#8cff5a' : '#3c9a2a', x: hx, y: hy, vx: (R() - 0.5) * size * 1.4, vy: -size * (0.4 + R()), g: size * 3, life: 700, size: u * 2 }));
  if (r.effect === 'weaken') spawn(fx, 1, () => ({ kind: 'spiral', color, x: tgt.x, y: tgt.y - tgt.alt - size * 0.1, life: 900, size: size * 0.32 }));
  if (r.effect === 'guard') spawn(fx, 1, () => ({ kind: 'ring', color, x: src.x, y: src.y - src.alt, life: 520, size: size * 0.65 }));
  text(r.critical ? `${r.dmg}!` : String(r.dmg), r.critical ? '#ff5a3a' : r.eff > 0 ? '#ffd84a' : '#fff4c8', tgt);

  const sy = src.y - src.alt, ty0 = tgt.y - tgt.alt;
  if (r.effect === 'drain') {
    const pal = BY_ID[F[d]?.species]?.look?.pal || [], tones = [pal[3], pal[4], pal[2], '#ff7a9a'].filter(Boolean);
    const count = Math.max(8, Math.min(18, 6 + (r.healed || 0)));
    spawn(fx, count, (k) => ({ kind: 'bead', age: -(k / count) * (DRINK - 330), color: tones[k % tones.length], x: tgt.x + tx * size * 0.1 + (R() - 0.5) * size * 0.34, y: ty0 + ty * size * 0.1 + (R() - 0.5) * size * 0.34,
      x1: src.x + (R() - 0.5) * size * 0.1, y1: sy + (R() - 0.5) * size * 0.1, amp: (R() - 0.5) * size * 0.36, life: 280 + R() * 50, size: u * 3 }));
    if (r.healed) text(`+${r.healed}`, color, src, font, DRINK - 160);
  }
  if (r.effect === 'jam') {
    for (let click = 0; click < 3; click++) spawn(fx, 1, () => ({ kind: 'static', age: -click * 120, color, x: tgt.x, y: ty0, life: 560, size: size * 0.7, seed: click * 7 + beat.i }));
    if (r.jammed) text('JAMMED', color, tgt, word, 120, 1);
  }
  if (r.laid) spawn(fx, 1, () => ({ kind: 'egg', x: src.x, y: sy, x1: tgt.x + size * EGG_AT[0], y1: ty0 + size * EGG_AT[1], amp: size * 0.34, life: LAY, size: u }));
  if (r.back) {
    if (r.parried) {
      const cx = src.x + tx * size * 0.18, cy = sy + ty * size * 0.18;
      spawn(fx, 1, () => ({ kind: 'slash', color: EFFECT_COLOR.parry, x: cx, y: cy, rot: Math.atan2(ty, tx) - 0.75, life: 420, size: size * 0.58 }));
      spawn(fx, 10, () => ({ kind: 'px', color: R() < 0.6 ? EFFECT_COLOR.parry : '#ffffff', x: cx, y: cy, vx: -tx * size * (0.5 + R() * 1.1) + (R() - 0.5) * size * 0.8, vy: -size * (0.3 + R() * 0.8), g: size * 2.8, life: 580, size: u * (1 + (R() * 2 | 0)) }));
      text('COUNTER!', EFFECT_COLOR.parry, tgt, word, 40, 1);
      text(`-${r.back}`, EFFECT_COLOR.parry, src, font, 110);
    } else {
      const nx = src.x + tx * size * 0.2, ny = sy + ty * size * 0.2;
      spawn(fx, 1, () => ({ kind: 'star', color: EFFECT_COLOR.spines, x: nx, y: ny, life: 320, size: size * 0.14 }));
      spawn(fx, 9, () => ({ kind: 'px', color: R() < 0.6 ? '#ff5a3a' : '#c8202a', x: nx, y: ny, vx: -tx * size * (0.3 + R() * 0.9) + (R() - 0.5) * size * 0.6, vy: -size * (0.3 + R() * 0.8), g: size * 3, life: 620, size: u * (1 + (R() * 2 | 0)) }));
      text(`-${r.back}`, EFFECT_COLOR.spines, src, font, 120);
    }
  }
}

const LAY = 380;
function drawThorns(x, p, size, u, t, k) {
  const n = 14, cy = p.y - p.alt;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + 0.22, c = Math.cos(ang), s = Math.sin(ang);
    const r0 = size * 0.22, len = size * (0.17 + 0.025 * Math.sin(t / 170 + i * 2.4)) * k, steps = Math.max(2, Math.round(len / u));
    for (let j = 0; j <= steps; j++) {
      const q = j / steps, w = u * (q < 0.45 ? 3 : q < 0.8 ? 2 : 1), rr = r0 + len * q;
      x.fillStyle = q >= 0.8 ? '#fff4c8' : q >= 0.45 ? '#ffb040' : '#9a5a16';
      x.fillRect(snap(p.x + c * rr * 0.9 - w / 2, u), snap(cy + s * rr - w / 2, u), w, w);
    }
  }
}
const EGG = ['..###..', '.#####.', '.#####.', '#######', '#######', '#######', '#######', '.#####.', '..###..'];
const CRACKS = [[], [[3, 3], [2, 4], [3, 5]], [[3, 1], [4, 2], [3, 3], [2, 4], [3, 5], [4, 6], [5, 3], [1, 5]]];
function drawEgg(x, cx, cy, u, t, stage) {
  const e = u * 2, w = 7 * e, h = 9 * e;
  const fit = (every, on) => Math.max(0, 1 - (t % every) / on);
  const rock = stage >= 4 ? Math.sin(t / 20) * 0.5 : stage === 3 ? Math.sin(t / 42) * 0.3 : stage === 2 ? Math.sin(t / 60) * 0.3 * fit(1000, 560) : stage === 1 ? Math.sin(t / 90) * 0.2 * fit(2100, 620) : 0;
  x.save(); x.translate(Math.round(cx), Math.round(cy + h / 2)); x.rotate(rock); x.translate(-w / 2, -h);
  const cells = (paint) => EGG.forEach((row, rw) => [...row].forEach((ch, c) => { if (ch === '#') paint(c, rw); }));
  x.fillStyle = '#2a1c08'; cells((c, rw) => x.fillRect(c * e - e / 2, rw * e - e / 2, e * 2, e * 2));
  cells((c, rw) => { x.fillStyle = c >= 5 || rw >= 7 ? '#cdb878' : '#f4e8b0'; x.fillRect(c * e, rw * e, e, e); });
  x.fillStyle = '#ffffff'; for (const [c, rw] of [[3, 1], [2, 2], [2, 3]]) x.fillRect(c * e, rw * e, e, e);
  x.fillStyle = '#4a3410'; for (const [c, rw] of CRACKS[Math.max(0, Math.min(2, stage - 1))]) x.fillRect(c * e, rw * e, e, e);
  x.restore();
}
function drawPressure(x, bx, by, size, t) {
  const rr = size * (0.2 + 0.035 * Math.sin(t / 70)), gl = x.createRadialGradient(bx, by, rr * 0.1, bx, by, rr);
  gl.addColorStop(0, 'rgba(255,246,214,.9)'); gl.addColorStop(0.45, 'rgba(255,150,60,.5)'); gl.addColorStop(1, 'rgba(255,120,40,0)');
  x.fillStyle = gl; x.beginPath(); x.arc(bx, by, rr, 0, Math.PI * 2); x.fill();
}
function drawStatic(x, p, size, u, t, s) {
  const rand = rng(`${Math.floor(t / 70)}:${s}`);
  for (let i = 0; i < 14; i++) {
    const ang = rand() * Math.PI * 2, rr = size * (0.24 + rand() * 0.2);
    x.globalAlpha = 0.5 + rand() * 0.5; x.fillStyle = rand() < 0.5 ? '#9fb4ff' : '#ffffff';
    x.fillRect(snap(p.x + Math.cos(ang) * rr, u), snap(p.y - p.alt + Math.sin(ang) * rr * 0.9, u), u * (2 + (rand() * 4 | 0)), u * (rand() < 0.3 ? 2 : 1));
  }
  x.globalAlpha = 1;
}

function drawParts(x, fx, dt, u) {
  fx.parts = fx.parts.filter((p) => (p.age += dt) < p.life);
  for (const p of fx.parts) {
    if (p.age < 0) continue;
    const k = p.age / p.life, damp = p.drag ** (dt / 16);
    p.vy += (p.g * dt) / 1000; p.vx *= damp; p.vy *= damp; p.x += (p.vx * dt) / 1000; p.y += (p.vy * dt) / 1000;
    x.globalAlpha = p.kind === 'text' ? clamp01((1 - k) * 2.5) : 1 - k; x.fillStyle = x.strokeStyle = p.color;
    switch (p.kind) {
      case 'px': x.fillRect(Math.round(p.x / u) * u, Math.round(p.y / u) * u, p.size, p.size); break;
      case 'plus': { const s = p.size, cx = Math.round(p.x / u) * u, cy = Math.round(p.y / u) * u; x.fillRect(cx - s, cy - s * 3, s * 2, s * 6); x.fillRect(cx - s * 3, cy - s, s * 6, s * 2); break; }
      case 'text': { const pop = k < 0.12 ? 1 + (1 - k / 0.12) * 0.7 : 1; x.font = `${Math.round(p.size * pop)}px Rye, Georgia, serif`; x.textAlign = 'center'; x.lineJoin = 'round';
        x.lineWidth = Math.max(3, p.size * 0.16); x.strokeStyle = '#1a0a00'; x.strokeText(p.text, p.x, p.y); x.fillText(p.text, p.x, p.y); p.vy *= 0.9; break; }
      case 'ring': x.lineWidth = u * 2; x.beginPath(); x.arc(p.x, p.y, p.size * (0.3 + ease.out(k) * 0.9), 0, Math.PI * 2); x.stroke(); break;
      case 'hex': {
        const rr = p.size * (0.35 + ease.out(k) * 0.75);
        x.lineWidth = u * 2.2;
        x.beginPath();
        for (let i = 0; i <= 6; i++) { const ang = (i / 6) * Math.PI * 2; x.lineTo(p.x + Math.cos(ang) * rr, p.y + Math.sin(ang) * rr); }
        x.stroke();
        break;
      }
      case 'star': { const rr = p.size * (0.7 + (1 - k) * 0.5); x.beginPath(); for (let i = 0; i < 16; i++) { const ang = (i / 16) * Math.PI * 2 + k * 0.6, q = i % 2 ? rr * 0.45 : rr; x.lineTo(p.x + Math.cos(ang) * q, p.y + Math.sin(ang) * q); }
        x.closePath(); x.fill(); x.lineWidth = u; x.strokeStyle = '#3a1a00'; x.stroke(); break; }
      case 'slash': x.lineCap = 'round'; for (let i = -1; i <= 1; i++) { const o = i * p.size * 0.28, c = Math.cos(p.rot), s = Math.sin(p.rot), len = p.size * (0.4 + ease.out(clamp01(k * 3)) * 0.8);
        x.lineWidth = u * (i ? 2 : 3); x.strokeStyle = i ? p.color : '#ffffff'; x.beginPath(); x.moveTo(p.x - c * len / 2 - s * o, p.y - s * len / 2 + c * o); x.lineTo(p.x + c * len / 2 - s * o, p.y + s * len / 2 + c * o); x.stroke(); } break;
      case 'lance': x.lineCap = 'round'; x.lineWidth = p.size * (1 - k) + 1; x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(p.x1, p.y1); x.stroke(); x.strokeStyle = '#ffffff'; x.lineWidth = Math.max(1, p.size * 0.4 * (1 - k)); x.stroke(); break;
      case 'horn': {
        x.lineCap = 'round';
        x.lineWidth = u * 3.5 * (1 - k * 0.6);
        x.beginPath();
        x.arc(p.x, p.y, p.size * (0.35 + k * 0.45), Math.PI * 1.1, Math.PI * 1.9);
        x.stroke();
        break;
      }
      case 'jaw': {
        const s = p.size, gap = s * 0.42 * Math.max(0, 1 - ease.expo(clamp01(k * 2.2)));
        x.globalAlpha = clamp01((1 - k) * 2);
        x.fillStyle = '#1a0a00';
        for (const dir of [-1, 1]) {
          const y0 = p.y + dir * (gap + u * 2);
          x.fillRect(p.x - s * 0.34, y0 - u * 2, s * 0.68, u * 4);
          x.fillStyle = p.color;
          for (let i = -2; i <= 2; i++) x.fillRect(p.x + i * s * 0.13 - u, y0 - dir * u * 3, u * 2.5, u * 4);
          x.fillStyle = '#1a0a00';
        }
        break;
      }
      case 'flame': {
        const q = ease.inOut(k), fx0 = lerp(p.x, p.x1, q), fy0 = lerp(p.y, p.y1, q) + Math.sin(Math.PI * q) * (p.amp || 0);
        const s = Math.max(u * 2, snap(p.size * (0.8 + Math.sin(Math.PI * k) * 0.5), u));
        x.globalAlpha = 0.95; x.fillStyle = '#c82010'; x.fillRect(snap(fx0 - s, u), snap(fy0 - s, u), s * 2, s * 2);
        x.fillStyle = p.color; x.fillRect(snap(fx0 - s * 0.65, u), snap(fy0 - s * 0.65, u), s * 1.3, s * 1.3);
        x.fillStyle = '#ffffff'; x.fillRect(snap(fx0 - u, u), snap(fy0 - u, u), u * 2, u * 2);
        break;
      }
      case 'wave': {
        const q = ease.out(k), wx = lerp(p.x, p.x1, q), wy = lerp(p.y, p.y1, q);
        x.save(); x.translate(wx, wy); x.rotate(p.rot);
        x.lineWidth = u * 3.5; x.beginPath(); x.arc(0, 0, p.size * (0.5 + q * 0.5), -0.9, 0.9); x.stroke();
        x.restore();
        break;
      }
      case 'sonic': {
        const q = ease.out(k), sx0 = lerp(p.x, p.x1, q), sy0 = lerp(p.y, p.y1, q);
        x.save(); x.translate(sx0, sy0); x.rotate(p.rot);
        x.lineWidth = u * 2.5; x.beginPath(); x.arc(-p.size * 0.2, 0, p.size * (0.35 + q * 0.6), -0.8, 0.8); x.stroke();
        x.restore();
        break;
      }
      case 'beam': {
        const reach = clamp01(k * 3.2), bx1 = lerp(p.x, p.x1, reach), by1 = lerp(p.y, p.y1, reach);
        x.lineCap = 'round';
        x.lineWidth = p.size * 2.2 * (1 - k * 0.5); x.strokeStyle = p.color;
        x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(bx1, by1); x.stroke();
        x.lineWidth = p.size * 0.9 * (1 - k * 0.5); x.strokeStyle = '#ffffff';
        x.beginPath(); x.moveTo(p.x, p.y); x.lineTo(bx1, by1); x.stroke();
        break;
      }
      case 'glob': {
        const q = k, gx = lerp(p.x, p.x1, q), gy = lerp(p.y, p.y1, q) - Math.sin(Math.PI * q) * p.amp;
        x.fillStyle = '#183a10'; x.fillRect(snap(gx - u, u), snap(gy - u, u), p.size + u * 2, p.size + u * 2);
        x.fillStyle = p.color; x.fillRect(snap(gx, u), snap(gy, u), p.size, p.size);
        break;
      }
      case 'spiral': x.lineWidth = u * 1.5; x.beginPath(); for (let i = 0; i < 40; i++) { const ang = i * 0.45 + k * 8, rr = (i / 40) * p.size; x.lineTo(p.x + Math.cos(ang) * rr, p.y + Math.sin(ang) * rr * 0.5); } x.stroke(); break;
      case 'puff': { const s = Math.max(u, snap(p.size * (0.7 + k * 1.4), u)); x.globalAlpha = (1 - k) * 0.9; x.fillRect(snap(p.x - s / 2, u), snap(p.y - s / 2, u), s, s); break; }
      case 'bead': {
        const q = ease.in(k), len = Math.hypot(p.x1 - p.x, p.y1 - p.y) || 1, bow = Math.sin(Math.PI * q) * p.amp;
        const bx = snap(p.x + (p.x1 - p.x) * q - ((p.y1 - p.y) / len) * bow, u), by = snap(p.y + (p.y1 - p.y) * q + ((p.x1 - p.x) / len) * bow, u);
        x.globalAlpha = 1; x.fillStyle = '#1a0a00'; x.fillRect(bx - u, by - u, p.size + u * 2, p.size + u * 2); x.fillStyle = p.color; x.fillRect(bx, by, p.size, p.size); x.fillStyle = '#ffffff'; x.fillRect(bx, by, u, u); break; }
      case 'static': {
        const rr = p.size * (0.2 + 0.8 * ease.out(k)), step = Math.floor(p.age / 45); x.globalAlpha = Math.min(1, (1 - k) * 1.8);
        for (let i = 0; i < 44; i++) { const h = (Math.imul(step * 31 + i * 17 + p.seed * 101 + 7, 2654435761) >>> 9) % 60; if (h % 4 === 0) continue;
          const ang = (i / 44) * Math.PI * 2; x.fillStyle = h % 3 ? p.color : '#ffffff'; x.fillRect(snap(p.x + Math.cos(ang) * rr, u), snap(p.y + Math.sin(ang) * rr * 0.82, u), u * (2 + (h % 3)), u * 2); }
        break; }
      case 'egg': { const q = k, ex = p.x + (p.x1 - p.x) * q, ey = p.y + (p.y1 - p.y) * q - Math.sin(Math.PI * q) * p.amp; x.globalAlpha = 1; drawEgg(x, ex, ey, p.size, 0, 0); break; }
      case 'grub': {
        const s = p.size, down = clamp01((k - 0.4) / 0.6); x.globalAlpha = 1;
        for (let pass = 0; pass < 2; pass++) for (let i = 0; i < 5; i++) { if ((i + 1) / 5 <= down) continue;
          const gx = snap(p.x + (i - 2) * s + Math.sin(k * 30 + i * 1.2) * s * 0.5, u), gy = snap(p.y - s * 2 * Math.sin(Math.PI * clamp01(k / 0.4)) * (1 - i / 6) + down * s * 2, u);
          if (!pass) { x.fillStyle = '#2a1c08'; x.fillRect(gx - u, gy - u, s + u * 2, s + u * 2); } else { x.fillStyle = i ? (i % 2 ? '#fff8e0' : '#e8d8a8') : '#7a4a1a'; x.fillRect(gx, gy, s, s); } }
        break; }
      default: break;
    }
  }
  x.globalAlpha = 1;
}

function arena(fx, W, H, seed, kind) {
  if (fx.arena && fx.arena.W === W && fx.arena.H === H && fx.arena.kind === kind) return fx.arena.c;
  const mine = kind === 'mine';
  const c = makeCanvas(W, H), g = c.getContext('2d'), rand = rng(`${seed}:arena`), u = Math.max(2, Math.round(Math.min(W, H) / 110));
  const plank = u * 13;
  for (let y = 0, k = 0; y < H; y += plank, k++) {
    g.fillStyle = (mine ? ['#3b3f44', '#43474c', '#35393d'] : ['#5e3d22', '#664429', '#59391f'])[k % 3]; g.fillRect(0, y, W, plank);
    g.fillStyle = 'rgba(0,0,0,.14)'; for (let i = 0; i < W / (u * 18); i++) g.fillRect(rand() * W, y + u * (2 + Math.floor(rand() * 9)), u * (4 + rand() * 12), u);
    g.fillStyle = mine ? '#1d2023' : '#2e1c0e'; g.fillRect(0, y, W, u);
    if (mine) continue;
    for (let xx = rand() * W * 0.5; xx < W; xx += W * (0.3 + rand() * 0.45)) { g.fillStyle = '#2e1c0e'; g.fillRect(xx | 0, y, u, plank); g.fillStyle = '#20140a'; g.fillRect((xx | 0) + u * 3, y + u * 3, u, u); g.fillRect((xx | 0) - u * 3, y + plank - u * 4, u, u); }
  }
  for (let i = 0; i < 90; i++) { const sx = rand() * W, sy = rand() * H, len = u * (3 + rand() * 7), ang = rand() * Math.PI;
    g.strokeStyle = mine ? (rand() < 0.3 ? '#8cff5a' : '#2a2d30') : rand() < 0.5 ? '#d8b860' : '#a8843a'; g.lineWidth = u; g.beginPath(); g.moveTo(sx, sy); g.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len); g.stroke(); }
  const ix = W * 0.05, top = H * 0.09, bot = H * 0.95, caps = [[ix, top], [W - ix, top], [W - ix, bot], [ix, bot]], cr = u * 7;
  const twine = (a, b, sag) => { for (const [off, col] of [[u, '#3a2410'], [0, '#c8a870']]) { g.strokeStyle = col; g.lineWidth = u * 1.5; g.beginPath(); g.moveTo(a[0], a[1] + off); g.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + sag + off, b[0], b[1] + off); g.stroke(); } };
  twine(caps[0], caps[1], u * 4); twine(caps[1], caps[2], 0); twine(caps[3], caps[0], 0); twine(caps[3], caps[2], u * 4);
  const capColors = ['#c8202a', '#2a5ac8', '#d8d8d8', '#2a9a4a', '#e0b030'], dress = rng(`${seed}:dress`);
  caps.forEach(([px, py]) => {
    const col = capColors[Math.floor(dress() * capColors.length)];
    g.fillStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.ellipse(px + u * 2, py + u * 3, cr * 1.15, cr * 0.9, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = col; g.beginPath(); for (let i = 0; i < 42; i++) { const ang = (i / 42) * Math.PI * 2, q = i % 2 ? cr : cr * 1.16; g.lineTo(px + Math.cos(ang) * q, py + Math.sin(ang) * q); } g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.28)'; g.beginPath(); g.arc(px, py, cr * 0.72, 0, Math.PI * 2); g.fill();
    g.fillStyle = col; g.beginPath(); g.arc(px + u * 0.6, py + u * 0.6, cr * 0.62, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.6)'; g.fillRect(px - cr * 0.4, py - cr * 0.45, u * 1.5, u * 1.5);
  });
  const sign = (mine ? MINE_SIGNS : SIGNS)[Math.floor(dress() * SIGNS.length)], fs = Math.max(9, u * 4.2);
  g.font = `${fs}px Rye, Georgia, serif`; const sw = g.measureText(sign).width + u * 6, sx = W / 2 - sw / 2, sy = top + u * 3;
  g.save(); g.translate(W / 2, sy); g.rotate((dress() - 0.5) * 0.06); g.translate(-W / 2, -sy);
  g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(sx + u, sy + u, sw, fs + u * 4); g.fillStyle = '#efe2c0'; g.fillRect(sx, sy, sw, fs + u * 4);
  g.fillStyle = '#7a2a1a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(sign, W / 2, sy + (fs + u * 4) / 2 + u * 0.4); g.restore();
  const v = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
  v.addColorStop(0, mine ? 'rgba(120,255,90,.05)' : 'rgba(0,0,0,0)'); v.addColorStop(1, mine ? 'rgba(0,8,0,.72)' : 'rgba(0,0,0,.55)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  fx.arena = { W, H, c, kind };
  return c;
}

const steezePhotos = { base: { img: null, tried: false }, evo: { img: null, tried: false } };
function steezePhoto(evo = 0) {
  if (typeof Image === 'undefined') return null;
  const slot = Number(evo) >= 1 ? steezePhotos.evo : steezePhotos.base;
  if (!slot.tried) {
    slot.tried = true;
    const im = new Image();
    im.onload = () => { slot.img = im; };
    im.onerror = () => { slot.img = null; };
    im.src = Number(evo) >= 1 ? '/api/steeze-evo.png' : '/api/steeze.png';
  }
  return slot.img;
}
function drawFighter(x, f, p, size, sideIdx, t = 0) {
  const bug = BY_ID[f?.species]; if (!bug) return;
  const inward = (sideIdx === 0 ? -1 : 1) * (p.turn ? (Math.cos(p.turn) < 0 ? -1 : 1) : 1);
  if (bug.id === 'steeze') {
    const photo = steezePhoto(f?.evo || f?.style?.evo || 0);
    const s = size * (1 + (p.alt / size) * 0.12);
    x.save();
    if (p.alpha != null) x.globalAlpha = p.alpha;
    x.translate(p.x, p.y);
    x.scale((p.sx || 1) * (sideIdx === 0 ? 1 : -1), p.sy || 1);
    const h = Math.min(s * 1.02, Math.max(48, p.y - 10));
    const aspect = photo ? (photo.width / photo.height) : 0.48;
    const w = h * aspect;
    x.fillStyle = 'rgba(0,0,0,.5)';
    x.beginPath(); x.ellipse(0, 2, w * 0.42, Math.max(6, h * 0.06), 0, 0, Math.PI * 2); x.fill();
    if (photo) {
      x.filter = 'brightness(0.86) sepia(0.2) saturate(0.9)';
      x.drawImage(photo, -w / 2, -h - p.alt, w, h);
      x.filter = 'none';
    } else {
      x.fillStyle = '#c9a050'; x.font = `bold ${Math.max(12, h * 0.12)}px sans-serif`; x.textAlign = 'center';
      x.fillText('STEEZE', 0, -h * 0.5);
    }
    x.restore();
    return;
  }
  const px = Math.max(1, Math.floor(size / SPRITE)), grown = px * SPRITE * bugScale(f.level, f.species), img = spriteCanvas(bug, f.style, f.level, fineFor(grown), beatOf(f.style?.botched, t) << 1);
  const s = grown * (1 + (p.alt / size) * 0.25);
  x.save();
  if (p.alpha != null) x.globalAlpha = p.alpha;
  x.translate(p.x, p.y - p.alt); x.rotate((p.rot || 0) + (p.spin || 0)); x.scale((p.sx || 1) * inward, p.sy || 1); x.imageSmoothingEnabled = false;
  if (bug.id === 'dryococelus') {
    const glow = x.createRadialGradient(0, 0, s * 0.18, 0, 0, s * 0.62);
    glow.addColorStop(0, 'rgba(232, 196, 96, 0.28)'); glow.addColorStop(0.55, 'rgba(200, 150, 50, 0.1)'); glow.addColorStop(1, 'rgba(200, 150, 50, 0)');
    x.fillStyle = glow; x.beginPath(); x.ellipse(0, 0, s * 0.38, s * 0.58, 0, 0, Math.PI * 2); x.fill();
  }
  if (p.glitch) { x.globalAlpha = 0.6; x.drawImage(tinted(img, '#58e0ff'), -s / 2 - p.glitch, -s / 2, s, s); x.drawImage(tinted(img, '#ff58d0'), -s / 2 + p.glitch, -s / 2, s, s); x.globalAlpha = 1; }
  x.drawImage(p.flash ? tinted(img, p.flash) : img, -s / 2, -s / 2, s, s);
  if (p.tint) { x.globalAlpha = (p.alpha ?? 1) * p.tint[1]; x.drawImage(tinted(img, p.tint[0]), -s / 2, -s / 2, s, s); }
  x.restore();
}

function drawJar(x, p, size, u, k) {
  const w = size * 0.6, h = size * 0.72, left = p.x - w / 2, top = p.y - h * 0.56 - (1 - k) * size * 1.1;
  x.save(); x.globalAlpha = Math.min(1, k * 2.5);
  x.fillStyle = 'rgba(190, 235, 255, .16)'; x.fillRect(left, top + u * 4, w, h - u * 4);
  x.strokeStyle = 'rgba(225, 247, 255, .9)'; x.lineWidth = u; x.strokeRect(left + u / 2, top + u * 4 + u / 2, w - u, h - u * 5);
  x.fillStyle = 'rgba(255, 255, 255, .55)'; x.fillRect(left + u * 3, top + u * 8, u * 2, h * 0.4); x.fillRect(left + u * 3, top + u * 9 + h * 0.4, u * 2, u * 2);
  x.fillStyle = '#b08a4a'; x.fillRect(left - u, top, w + u * 2, u * 4);
  x.fillStyle = '#7a5a2a'; x.fillRect(left - u, top + u * 3, w + u * 2, u);
  x.fillStyle = '#2a1608'; for (let i = -1; i <= 1; i++) x.fillRect(p.x + i * u * 5 - u / 2, top + u, u, u);
  x.restore();
}

function drawTowel(x, home, forfeiter, [tx, ty], size, u, k) {
  const sx = home[forfeiter][0] - tx * size * 0.45, sy = home[forfeiter][1] - ty * size * 0.45;
  const ex = home[forfeiter][0] + tx * size * 0.42, ey = home[forfeiter][1] + ty * size * 0.42;
  const cx = sx + (ex - sx) * k, cy = sy + (ey - sy) * k - Math.sin(Math.PI * k) * size * 0.68;
  const w = Math.max(u * 8, size * 0.42), h = Math.max(u * 6, size * 0.28);
  const rot = (1 - k) * 4.2 * (forfeiter === 0 ? 1 : -1) + (forfeiter === 0 ? 0.14 : -0.14);
  x.save(); x.globalAlpha = Math.min(1, k * 3);
  x.fillStyle = 'rgba(0,0,0,.32)';
  x.beginPath(); x.ellipse(cx, cy + Math.sin(Math.PI * k) * size * 0.35 + h * 0.45, w * 0.45, h * 0.22, 0, 0, Math.PI * 2); x.fill();
  x.translate(cx, cy); x.rotate(rot);
  x.fillStyle = '#2a1c0e'; x.fillRect(-w / 2 - u, -h / 2 - u, w + u * 2, h + u * 2);
  x.fillStyle = '#f7f3e8'; x.fillRect(-w / 2, -h / 2, w, h);
  x.fillStyle = '#cfc5ae'; x.fillRect(-w / 2, h * 0.18, w, h * 0.32);
  x.fillStyle = '#c8322a'; x.fillRect(-w / 2, -h * 0.26, w, Math.max(u, h * 0.14)); x.fillRect(-w / 2, h * 0.04, w, Math.max(u, h * 0.12));
  x.restore();
}

export function drawBout(x, { W, H, bout, plan, t: playhead, waitTime = 0, reduced, fx }) {
  const L = layout(W, H), size = L.size, home = L.home, scale = L.scale || [1, 1], u = Math.max(1, Math.floor(size / SPRITE));
  const loc = locate(plan, playhead), beat = loc.i >= 0 && loc.i < plan.beats.length ? plan.beats[loc.i] : null, lt = loc.lt;
  const t = playhead + waitTime;
  const baseF = loc.phase === 'intro' ? (bout.startFighters || [bout.you, bout.them])
    : beat ? beat.fighters
      : plan.beats.length ? plan.beats[plan.beats.length - 1].fighters : [bout.you, bout.them];
  const F = [baseF[0], baseF[1]];
  const ST = F.map((f) => styleOf(f?.species));
  const dt = fx.last == null || t < fx.last ? 16 : Math.min(80, t - fx.last); fx.last = t;
  const vx = home[1][0] - home[0][0], vy = home[1][1] - home[0][1], dist = Math.hypot(vx, vy), ux = vx / dist, uy = vy / dist;
  const toward = (s) => (s === 0 ? [ux, uy] : [-ux, -uy]);
  const P = [0, 1].map((s) => ({ x: home[s][0], y: home[s][1], alt: 0, rot: 0, sx: 1, sy: 1, flash: null, tint: null, aura: 0, alpha: null }));
  P.forEach((p, s) => idle(p, ST[s], t + s * 640, size, reduced));
  if (loc.phase === 'intro' && !reduced) P.forEach((p, s) => { const [tx, ty] = toward(s); enter(p, ST[s], lt - 300 - s * 350, tx * dist, ty * dist, size); });
  if (beat?.kind === 'swap' && !reduced) {
    const s = beat.r.by, I = beat.impactAt;
    if (lt < I && beat.prevFighter) {
      F[s] = beat.prevFighter;
      const k = 1 - ease.in(clamp01(lt / I));
      P[s].sx *= Math.max(0.15, k); P[s].sy *= Math.max(0.15, k); P[s].alt += (1 - k) * size * 0.14;
    } else if (lt >= I) {
      const k = ease.out(clamp01((lt - I) / 320));
      P[s].sx *= 0.25 + 0.75 * k; P[s].sy *= 0.25 + 0.75 * k; P[s].alt += Math.sin(Math.PI * k) * size * 0.14;
    }
  }
  if (loc.phase === 'intro' && !reduced && lt >= 750 && !fx.shinyFired) {
    fx.shinyFired = true;
    F.forEach((f, s) => {
      if (!f?.style?.shiny) return;
      const [cx, cy] = home[s];
      for (let k = 0; k < 8; k++) {
        const ang = (k / 8) * Math.PI * 2;
        spawn(fx, 1, () => ({ kind: 'star', color: k % 2 ? '#7af6ff' : '#fff6a0', x: cx + Math.cos(ang) * size * 0.2, y: cy + Math.sin(ang) * size * 0.2, vx: Math.cos(ang) * size * 0.75, vy: Math.sin(ang) * size * 0.75 - size * 0.2, drag: 0.92, life: 780, size: size * 0.16, age: -(k * 35) }));
      }
    });
  }

  let shake = 0, shakeDir = null, flash = 0, dim = 0, attacker = -1;
  if (beat && !reduced) {
    const r = beat.r, A = beat.charge, I = beat.impactAt, Rr = I + beat.stop;
    if (beat.kind === 'tick') { const q = P[1 - r.by]; if (lt < 420) { q.x += Math.sin(lt / 18) * size * 0.02; q.flash = lt < 260 && Math.floor(lt / 60) % 2 ? (r.pop ? '#ffb040' : '#8cff5a') : null; } }
    else if (beat.kind === 'hatch') { const q = P[1 - r.by], since = lt - I;
      if (since >= 0 && since < 460) { q.x += Math.sin(since / 16) * size * 0.03; q.flash = since < 300 && Math.floor(since / 60) % 2 ? EFFECT_COLOR.egg : null; shake = 5 * (u / 3) * (1 - since / 460); } }
    else if (beat.kind === 'skip') { if (lt < 520) P[r.by].rot += Math.sin(lt / 70) * 0.16 * (1 - lt / 520); }
    else {
      const a = r.by, d = 1 - a, p = P[a], q = P[d], [tx, ty] = toward(a); attacker = a;
      shakeDir = [tx, ty];
      if (lt < A) { p.sy *= 0.92; p.x += (R() - 0.5) * size * 0.012; p.aura = clamp01(lt / 220); dim = 0.52 * clamp01(lt / 160) * clamp01((A - lt) / 160 + 0.2); }
      else if (beat.kind === 'heal' || beat.kind === 'flourish') {
        const k = clamp01((lt - A) / (I - A + 380)); p.alt += Math.sin(Math.PI * k) * size * 0.08;
        if (lt >= I && lt < I + 320) p.flash = Math.floor((lt - I) / 70) % 2 ? null : (beat.kind === 'flourish' ? '#ffd24a' : '#7dffb0');
        if (r.surged && lt >= I && lt - I < 200) flash = Math.max(flash, 0.35 * (1 - (lt - I) / 200));
      }
      else if (beat.kind === 'brace') { if (lt >= I && lt < I + 300) p.flash = Math.floor((lt - I) / 70) % 2 ? null : '#ffd9a0'; }
      else if (beat.kind === 'parry') { p.sy *= 0.76; p.sx *= 1.08; p.alt = 0; if (lt >= I && lt < I + 260) p.flash = Math.floor((lt - I) / 65) % 2 ? null : EFFECT_COLOR.parry; }
      else {
        const thrown = r.bounced && lt >= I ? clamp01((lt - I) / 760) : -1;
        const m = thrown >= 0 ? flung(ST[a], thrown) : motionFor(beat.anim, ST[a], lt, A, I, Rr);
        const reach = Math.max(0, dist - size * 0.62);
        p.x += tx * reach * m.f; p.y += ty * reach * m.f;
        if (m.alt != null) p.alt = m.alt * size;
        if (m.alpha != null) p.alpha = m.alpha;
        p.spin = m.spin || 0; p.turn = m.turn || 0; p.sx *= m.sx || 1; p.sy *= m.sy || 1; p.rot += m.wig || 0;
        if (lt >= A && lt < I) {
          if (!(fx.travel ||= new Set()).has(beat.i)) {
            fx.travel.add(beat.i);
            launchTravelFx(fx, beat, P, size, u, tx, ty);
          }
          const app = (lt - A) / Math.max(1, I - A);
          if ((beat.anim === 'horn' || ST[a] === 'charger') && app > 0.3 && !RANGED_ANIMS.has(beat.anim)) {
            spawn(fx, 1, () => ({ kind: 'px', color: '#b89868', x: p.x - tx * size * 0.3, y: p.y + (R() - 0.5) * size * 0.3, vx: -tx * size * 0.4, vy: -size * 0.2 * R(), drag: 0.9, life: 400, size: u * 2 }));
          }
          if ((beat.anim === 'dive' || beat.anim === 'lance') && R() < dt / 45) {
            spawn(fx, 1, () => ({ kind: 'px', color: 'rgba(255,255,255,.6)', x: p.x, y: p.y - p.alt, life: 220, size: u }));
          }
          if (beat.anim === 'shadow' && app < 0.6 && R() < dt / 55) {
            spawn(fx, 1, () => ({ kind: 'px', color: '#4a2868', x: p.x + (R() - 0.5) * size * 0.2, y: p.y - p.alt, life: 260, size: u * 2 }));
          }
        }
        if (!r.hit) {
          const k = clamp01((lt - (I - 180)) / 460), side = beat.i % 2 ? 1 : -1, o = Math.sin(Math.PI * k) * size * 0.42 * side;
          q.x += -ty * o; q.y += tx * o;
        } else if (thrown >= 0) {
          const since = lt - I, kick = size * 0.05 * Math.max(0, 1 - since / 200);
          if (since < 300) p.flash = Math.floor(since / 55) % 2 ? '#ff8a5a' : '#ffffff'; else p.tint = ['#ff5a3a', 0.4 * (1 - thrown)];
          q.x += tx * kick; q.y += ty * kick;
          if (since < 380) shake = 9 * (u / 3) * (1 - since / 380);
          if (since < 120) flash = 0.3 * (1 - since / 120);
        } else if (r.dmg > 0 && lt >= I) {
          if (lt < Rr + 140) q.flash = Math.floor((lt - I) / 55) % 2 ? null : (r.eff > 0 ? '#ffd84a' : '#ffffff');
          if (r.effect === 'drain') {
            const sip = clamp01((lt - I) / DRINK), full = 1 + 0.16 * ease.out(sip) * (1 - ease.inOut(clamp01((lt - Rr) / 500))), wring = 1 - 0.09 * Math.sin(Math.PI * sip);
            p.sx *= full; p.sy *= full; q.sx *= wring; q.sy *= wring;
            if (lt < Rr) { q.flash = null; q.tint = ['#ffffff', 0.35 * Math.sin(Math.PI * sip)]; p.tint = [EFFECT_COLOR.drain, 0.3 * sip]; q.x += (R() - 0.5) * size * 0.012; } else p.tint = [EFFECT_COLOR.drain, 0.3 * (1 - clamp01((lt - Rr) / 400))];
          } else if (lt < Rr) q.x += (R() - 0.5) * size * 0.03;
          if (beat.anim === 'horn' && lt >= I && lt < Rr + 340) q.alt += Math.sin(Math.PI * clamp01((lt - I) / (beat.stop + 340))) * size * 0.28;
          if (r.jammed && lt < I + 640) { const fade = 1 - (lt - I) / 640; q.glitch = u * 4 * fade * (Math.floor(lt / 50) % 3 ? 1 : 0.3); q.x += (Math.floor(lt / 40) % 2 ? 1 : -1) * u * 1.5 * fade; }
          if (r.parried && lt < I + 320) {
            const sinceP = lt - I, jab = Math.sin(Math.PI * clamp01(sinceP / 260)) * size * 0.22;
            q.x += -tx * jab; q.y += -ty * jab;
            p.flash = Math.floor(sinceP / 55) % 2 ? EFFECT_COLOR.parry : '#ffffff';
          } else if (r.back) {
            const since = lt - I; if (since < 320) { p.flash = Math.floor(since / 60) % 2 ? null : EFFECT_COLOR.spines; p.x += (R() - 0.5) * size * 0.04; }
            p.alt += Math.sin(Math.PI * clamp01((lt - Rr) / 320)) * size * 0.14;
          }
          const k = clamp01((lt - Rr) / 520), push = size * (0.08 + r.tier * 0.025) * (r.critical ? 2 : 1) * (r.eff > 0 ? 1.3 : 1) * ease.out(clamp01(k * 4)) * (1 - ease.inOut(k));
          q.x += tx * push; q.y += ty * push;
          const since = lt - I; if (since < beat.stop + 320) shake = (r.critical ? 22 : r.eff > 0 ? 14 : beat.special ? 8 + r.tier * 2 : 5) * (u / 3) * (1 - since / (beat.stop + 320));
          if (r.surged && since < 200) flash = Math.max(flash, 0.4 * (1 - since / 200));
          if (r.critical && since < 220) flash = 0.75 * (1 - since / 220); else if (r.tier >= 3 && since < 160) flash = Math.max(flash, 0.26 * (1 - since / 160));
        }
      }
    }
    if (beat.kind !== 'skip' && lt >= I && !fx.fired.has(beat.i)) { fx.fired.add(beat.i); impact(fx, beat, P, ST, F, size, u, ...toward(beat.r.by)); }
  }

  const ended = loc.phase === 'finish' || loc.phase === 'done';
  const endHp = ended ? bout.rounds.at(-1)?.hp : null;
  let jar = 0, towel = 0, forfeiter = 0;
  if (ended) {
    const q = reduced ? 1 : ease.out(clamp01((loc.phase === 'done' ? FINISH_MS : lt) / 700)), tt = reduced ? 0 : t;
    if (bout.over?.reason === 'jarred') { jar = q; const p = P[1]; p.alt = 0; p.sx *= 1 - 0.42 * q; p.sy *= 1 - 0.42 * q; if (!reduced && q === 1) p.rot += Math.sin(t / 90) * 0.12; }
    if (plan.ending === 'forfeit') { towel = q; const fr = bout.rounds.at(-1); forfeiter = fr?.forfeit ? fr.by : bout.result === 'won' ? 1 : 0; }
    P.forEach((p, s) => {
      const [tx, ty] = toward(s);
      if (endHp?.[s] === 0) { p.rot += Math.PI * 0.85 * q; p.x -= tx * size * 0.16 * q; p.y -= ty * size * 0.16 * q; p.alt = 0; p.tint = ['#000000', 0.35 * q]; }
      else if (bout.result === (s === 0 ? 'won' : 'lost') && !reduced) { if (ST[s] === 'flyer') { p.x += Math.cos(tt / 280) * size * 0.14; p.y += Math.sin(tt / 280) * size * 0.07; p.alt = size * 0.3; } else p.alt += Math.abs(Math.sin(tt / 170)) * size * 0.08; }
    });
  }

  const status = loc.phase === 'intro' || ended ? null : beat ? (lt >= beat.impactAt ? beat.after : beat.before) : plan.beats.length ? plan.beats[plan.beats.length - 1].after : null;
  if (status && !reduced) P.forEach((p, s) => { if (status[s].poison) { p.tint ||= ['#5aff3a', 0.22 + 0.12 * Math.sin(t / 180)]; if (R() < dt / 260) spawn(fx, 1, () => ({ kind: 'px', color: '#8cff5a', x: p.x + (R() - 0.5) * size * 0.4, y: p.y - p.alt, vy: -size * 0.35, life: 700, size: u * 2 })); } });
  const worn = [0, 1].map(() => ({ thorns: 0, egg: 0, steam: 0, static: 0, parry: false }));
  if (status && !reduced) P.forEach((p, s) => {
    const [tx, ty] = toward(s), was = beat ? beat.before[s] : status[s], since = beat ? lt - beat.impactAt : 0, landed = !!beat && since >= 0, w = worn[s];
    if (status[s].parry) { w.parry = true; p.sy *= 0.8; p.sx *= 1.06; }
    const turn = beat?.kind === 'brace' && beat.r.by === s && !landed ? ease.inOut(clamp01((lt - beat.charge) / (beat.impactAt - beat.charge)))
      : status[s].brace ? 1 : was.brace && landed ? 1 - ease.inOut(clamp01((since - 380) / 420)) : 0;
    if (turn) { p.turn = (p.turn || 0) + Math.PI * turn; p.sy *= 1 - 0.08 * turn; }
    if (status[s].brace) { w.steam = 1; p.x += (R() - 0.5) * u; if (R() < dt / 130) spawn(fx, 1, () => ({ kind: 'puff', color: STEAM[R() * 3 | 0], x: p.x + tx * size * 0.3 + (R() - 0.5) * size * 0.1, y: p.y - p.alt + ty * size * 0.3, vx: (R() - 0.5) * size * 0.2, vy: -size * (0.25 + R() * 0.3), life: 600, size: u * 2 })); }
    if (status[s].spines) w.thorns = !was.spines && landed ? ease.out(clamp01(since / 150)) * (1 + 0.45 * Math.max(0, 1 - since / 340)) : 1;
    else if (was.spines && landed) {
      w.thorns = beat.r.back ? (since < 130 ? 1.7 : 1.7 * (1 - clamp01((since - 130) / 260))) : 1 - clamp01(since / 220);
      if (beat.r.back && !fx.shed?.has(beat.i) && since >= 130) { (fx.shed ||= new Set()).add(beat.i); spawn(fx, 12, () => { const ang = R() * Math.PI * 2; return { kind: 'px', color: R() < 0.5 ? '#ffb040' : '#9a5a16', x: p.x + Math.cos(ang) * size * 0.34, y: p.y - p.alt + Math.sin(ang) * size * 0.34, vx: Math.cos(ang) * size * 0.5, vy: Math.sin(ang) * size * 0.5 - size * 0.3, g: size * 2.6, life: 600, size: u * 2 }; }); }
    }
    if (status[s].egg && !(beat?.r.laid && !was.egg && since < LAY)) w.egg = beat?.kind === 'hatch' && beat.r.by !== s ? 4 : Math.max(1, Math.min(3, 4 - status[s].egg));
    if (status[s].jam && !(landed && beat.r.jammed && !was.jam && since < 640)) { w.static = 1; if (t % 1900 < 140) p.glitch = u * 3; }
  });

  const cam = computeCamera(W, H, home, size, loc, beat, reduced);
  x.save();
  x.fillStyle = '#20120a'; x.fillRect(-40, -40, W + 80, H + 80);
  if (shake) {
    const sx0 = (R() - 0.5) * shake * 2 + (shakeDir ? shakeDir[0] * shake * 0.35 : 0);
    const sy0 = (R() - 0.5) * shake * 2 + (shakeDir ? shakeDir[1] * shake * 0.35 : 0);
    x.translate(sx0, sy0);
  }
  if (cam.zoom !== 1) { x.translate(W / 2, H / 2); x.scale(cam.zoom, cam.zoom); x.translate(-cam.cx, -cam.cy); }
  x.drawImage(arena(fx, W, H, plan.seed, bout.kind), 0, 0);
  P.forEach((p, s) => {
    const f = F[s];
    if (!f || f.species === 'steeze') return;
    const fs = size * scale[s];
    const px = Math.max(1, Math.floor(fs / SPRITE));
    const grown = px * SPRITE * bugScale(f.level, f.species);
    const k = clamp01(p.alt / fs);
    const rx = grown * 0.36 * (1 - k * 0.35);
    const ry = grown * 0.09 * (1 - k * 0.35);
    const a = 0.4 * (1 - k * 0.6) * (p.alpha ?? 1);
    if (a <= 0.01 || rx <= 1 || ry <= 0.5) return;
    x.save();
    x.translate(p.x, p.y + grown * 0.42);
    x.scale(1, ry / rx);
    const sh = x.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
    sh.addColorStop(0, `rgba(0,0,0,${a})`);
    sh.addColorStop(0.6, `rgba(0,0,0,${a * 0.5})`);
    sh.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = sh;
    x.beginPath();
    x.arc(0, 0, rx, 0, Math.PI * 2);
    x.fill();
    x.restore();
  });
  const order = [0, 1].sort((s0, s1) => (s0 === attacker ? 1 : s1 === attacker ? -1 : P[s0].y - P[s1].y));
  order.forEach((s) => {
    if (s === attacker && dim) { x.fillStyle = `rgba(8,4,2,${dim})`; x.fillRect(-40, -40, W + 80, H + 80); }
    const p = P[s];
    if (p.aura) {
      const col = (beat.r.moveType && MOVE_TYPES[beat.r.moveType]?.color) || EFFECT_COLOR[beat.r.effect] || '#ffe27a';
      const rr = size * (0.62 + 0.06 * Math.sin(t / 60)), gl = x.createRadialGradient(p.x, p.y - p.alt, rr * 0.2, p.x, p.y - p.alt, rr);
      gl.addColorStop(0, `${col}aa`); gl.addColorStop(1, `${col}00`); x.globalAlpha = p.aura; x.fillStyle = gl; x.beginPath(); x.arc(p.x, p.y - p.alt, rr, 0, Math.PI * 2); x.fill(); x.globalAlpha = 1;
      if (R() < dt / 22) { const ang = R() * Math.PI * 2, d0 = size * 0.85; spawn(fx, 1, () => ({ kind: 'px', color: R() < 0.5 ? col : '#ffffff', x: p.x + Math.cos(ang) * d0, y: p.y - p.alt + Math.sin(ang) * d0, vx: -Math.cos(ang) * d0 * 3, vy: -Math.sin(ang) * d0 * 3, life: 300, size: u * 2 })); }
    }
    const w = worn[s], [tx, ty] = toward(s);
    if (w.thorns) drawThorns(x, p, size * scale[s], u, t, w.thorns);
    if (!reduced && !ended && isExtinct(F[s]?.species) && R() < dt / 190) {
      const tName = typeOf(F[s].species);
      const col = tName === 'amber' ? '#ffb830' : tName === 'abyss' ? '#38b6d6' : '#e06848';
      spawn(fx, 1, () => ({ kind: 'px', color: col, x: p.x + (R() - 0.5) * size * 0.56, y: p.y - p.alt - size * (0.1 + R() * 0.25), vx: (R() - 0.5) * size * 0.08, vy: -size * (0.28 + R() * 0.16), life: 680, size: u * 2 }));
    }
    drawFighter(x, F[s], p, size * scale[s], s, t);
    if (w.steam) drawPressure(x, p.x + tx * size * 0.28, p.y - p.alt + ty * size * 0.28, size, t);
    if (w.parry) { const a0 = Math.atan2(ty, tx); x.strokeStyle = EFFECT_COLOR.parry; x.globalAlpha = 0.65 + 0.25 * Math.sin(t / 110); x.lineWidth = u * 2; x.beginPath(); x.arc(p.x, p.y - p.alt, size * 0.46, a0 - 0.75, a0 + 0.75); x.stroke(); x.globalAlpha = 1; }
    if (w.egg) drawEgg(x, p.x + size * EGG_AT[0], p.y - p.alt + size * EGG_AT[1], u, t, w.egg);
    if (w.static) drawStatic(x, p, size, u, t, s);
    if (s === 1 && jar) drawJar(x, p, size, u, jar);
    if (status?.[s].guard && !reduced) { const rr = size * 0.5, a0 = t / 900; x.strokeStyle = '#ffcf5a'; x.globalAlpha = 0.55 + 0.2 * Math.sin(t / 150); x.lineWidth = u * 2; x.beginPath();
      for (let i = 0; i <= 6; i++) { const ang = a0 + (i / 6) * Math.PI * 2; x.lineTo(p.x + Math.cos(ang) * rr, p.y - p.alt + Math.sin(ang) * rr); } x.stroke(); x.globalAlpha = 0.08; x.fillStyle = '#ffcf5a'; x.fill(); x.globalAlpha = 1; }
    if (status?.[s].weak && !reduced) { const by = p.y - p.alt - size * 0.48 + Math.sin(t / 220) * u * 2; x.fillStyle = '#c58bff';
      for (let k = 0; k < 2; k++) for (let i = 0; i < 4; i++) { x.fillRect(p.x - u * (4 - i) - u, by + k * u * 4 + i * u, u * 2, u); x.fillRect(p.x + u * (4 - i) - u, by + k * u * 4 + i * u, u * 2, u); } }
    if (endHp?.[s] === 0) { const cx = p.x, cy = p.y - size * 0.32; for (let i = 0; i < 3; i++) { const ang = (reduced ? 0 : t / 260) + (i / 3) * Math.PI * 2, sx = cx + Math.cos(ang) * size * 0.22, sy = cy + Math.sin(ang) * size * 0.08;
      x.fillStyle = '#ffe27a'; x.fillRect(sx - u, sy - u * 3, u * 2, u * 6); x.fillRect(sx - u * 3, sy - u, u * 6, u * 2); } }
  });
  if (towel) drawTowel(x, home, forfeiter, toward(forfeiter), size, u, towel);
  if (!reduced) drawParts(x, fx, dt, u);
  x.restore();
  if (flash) { x.fillStyle = `rgba(255,250,235,${flash})`; x.fillRect(0, 0, W, H); }
}
