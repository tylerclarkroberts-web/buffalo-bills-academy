// Thorax Throwdown guest fighters: people (and the odd faun) from the Academy. Each entry is everything the game needs for
// one character, so adding the next one is one more object in GUESTS:
//   - id / name / blurb: what character select shows (ids are kebab-case and never clash with a Barn species id)
//   - arch: the body type label (see ARCHETYPE_LABEL in engine.js)
//   - spec: numbers that replace the species-derived ones in fighterSpec (weight, run, air, jumps, fall, dmgMul, w, h, ...)
//   - kit: moves that replace the shared MOVES entries (same shape: frames, hitboxes, damage, knockback). Anything
//     missing falls back to the shared move. A move can carry `armor: { from, to, max }`: hits up to `max` % taken in
//     those frames do their damage but don't flinch.
//   - names: what those moves are called (character select and the how-to list)
//   - look.sprite: a person drawn as a camera-facing billboard instead of a bug (client/src/throwdown/guestArt.js and
//     fighter3d.js): `base` is the URL folder holding one PNG per pose (idle, punch, jump, hurt, plus portrait.png),
//     `pxPerUnit` is how many pixels of the PNGs make one world unit, and `size` is each pose's pixel size (used for the
//     plain silhouette that stands in when the art is missing). The art of a real person is a PRIVATE OVERLAY: it
//     is never committed (client/public/throwdown/<name>/ is gitignored); see docs/throwdown-private-art.md.
//     A sprite can instead be ONE still image already in the repo (`src`, e.g. the lobby faun's photo): every pose
//     uses it, `faces` says which way it looks (1 right, -1 left), `lean` tilts it per pose (radians, + = toward where
//     he faces) and `portrait` is the select-screen crop [x, y, w, h] in its pixels.
//     A guest without `sprite` would need its own bug look.
//   - look.sprite.draw: a body drawn in the browser wearing a face from the game's own picture (`face` URL, `faceCrop`
//     [x, y, w, h] of it; placed unchanged), with `outfit` colours: Guntrad. Without the picture he gets a plain head.
//   - look.model: a character who is already a low-poly model in the mines (client/src/throwdown/guestModels.js):
//     `name` (foreman, visitor, heeshee), `height` in world units, `lean` per pose.
//   - cpu: how the computer plays them (multipliers on the level's grab / tech / aggression chances)
// Pure data: imported by the engine (Node and the browser) and by the 3D renderer.

export const GUESTS = [
  {
    id: 'joe-herkimer',
    name: 'Joe Herkimer',
    species: 'Joe Herkimer',
    blurb: 'Heavyweight brawler. Slow, heavy hands, strong throws.',
    arch: 'heavy',
    spec: { weight: 156, run: 0.086, air: 0.07, airAcc: 0.0064, jumps: 1, fall: 1.12, dmgMul: 1.22, w: 1.12, h: 0.9,
      jumpV: 0.25, shortV: 0.166, djV: 0.23, grabReach: 1.12, throwMul: 1.28, pummelCD: 20 },
    stats: { hp: 7, atk: 7, def: 6, spd: 2 },
    kit: {
      jab:    { st: 4, act: 3, end: 12, hb: [{ x: 0.78, y: 0.42, r: 0.46 }], dmg: 5, bkb: 0.09, kbg: 0.07, ang: 35 },
      ftilt:  { st: 7, act: 4, end: 17, hb: [{ x: 0.98, y: 0.42, r: 0.54 }], dmg: 12, bkb: 0.15, kbg: 0.26, ang: 32 },
      fsmash: { st: 17, act: 4, end: 32, hb: [{ x: 1.1, y: 0.45, r: 0.66 }], dmg: 21, bkb: 0.24, kbg: 0.38, ang: 36, smash: true },
      usmash: { st: 13, act: 6, end: 30, hb: [{ x: 0.12, y: 1.15, r: 0.78 }], dmg: 18, bkb: 0.23, kbg: 0.35, ang: 86, smash: true },
      dsmash: { st: 12, act: 5, end: 30, hb: [{ x: 0.92, y: 0.2, r: 0.6 }, { x: -0.92, y: 0.2, r: 0.6 }], dmg: 16, bkb: 0.22, kbg: 0.32, ang: 20, smash: true, both: true },
      fair:   { st: 11, act: 4, end: 20, land: 16, hb: [{ x: 0.92, y: 0.42, r: 0.6 }], dmg: 15, bkb: 0.18, kbg: 0.31, ang: 40, air: true },
      dair:   { st: 13, act: 4, end: 24, land: 22, hb: [{ x: 0, y: -0.15, r: 0.6 }], dmg: 16, bkb: 0.13, kbg: 0.28, ang: -78, air: true, spike: true },
      // Haymaker: his signature. A huge wind-up he can't be flinched out of, then the hardest hit in the game.
      nspec:  { st: 22, act: 4, end: 28, hb: [{ x: 1.08, y: 0.48, r: 0.66 }], dmg: 24, bkb: 0.27, kbg: 0.35, ang: 38, proj: false, armor: { from: 3, to: 22, max: 16 } },
      sspec:  { st: 8, act: 14, end: 18, land: 16, hb: [{ x: 0.78, y: 0.4, r: 0.6 }], dmg: 14, bkb: 0.22, kbg: 0.24, ang: 35, lunge: 0.28, armor: { from: 1, to: 12, max: 9 } },
      uspec:  { st: 5, act: 18, end: 0, hb: [{ x: 0.1, y: 0.9, r: 0.68 }], dmg: 12, bkb: 0.17, kbg: 0.2, ang: 82, rise: 0.3 },
      dspec:  { st: 8, act: 60, end: 20, land: 20, hb: [{ x: 0, y: 0.0, r: 0.62 }], dmg: 15, bkb: 0.14, kbg: 0.27, ang: -75, air: true, spike: true, stomp: true },
      quake:  { st: 9, act: 4, end: 20, hb: [{ x: 1.05, y: 0.15, r: 0.66 }, { x: -1.05, y: 0.15, r: 0.66 }], dmg: 13, bkb: 0.22, kbg: 0.22, ang: 70, both: true },
      pummel: { dmg: 3 },
      bthrow: { st: 14, dmg: 12, bkb: 0.24, kbg: 0.36, ang: 140 },
    },
    names: { jab: 'Knuckle jab', ftilt: 'Forearm', fsmash: 'Sledgehammer', usmash: 'Uppercut', dsmash: 'Boot sweep', fair: 'Clothesline', dair: 'Boot stomp',
      nspec: 'Haymaker', sspec: 'Shoulder barge', uspec: 'Rising uppercut', dspec: 'Boot drop', quake: 'Ground pound', pummel: 'Headbutt', bthrow: 'Suplex', fthrow: 'Heave' },
    look: {
      // Joe is drawn from painted poses of him (a private overlay; the public repo and CI show a plain silhouette)
      sprite: {
        base: '/throwdown/joe', pxPerUnit: 335, color: '#2c3556',
        size: { idle: [340, 495], punch: [422, 390], jump: [386, 471], hurt: [238, 507] },
      },
    },
    cpu: { grab: 1.8, tech: 1, aggro: 0.9 },
  },
  {
    id: 'ratjar',
    name: 'Ratjar',
    species: 'Ratjar the faun',
    blurb: 'The faun from the lobby. Light on his hooves, three jumps, and a parcel for you.',
    arch: 'hopper',
    spec: { weight: 82, run: 0.134, air: 0.095, airAcc: 0.0095, jumps: 2, fall: 0.94, dmgMul: 0.9, w: 0.8, h: 0.95,
      jumpV: 0.282, shortV: 0.184, djV: 0.252, grabReach: 0.95, throwMul: 0.95, pummelCD: 12, proj: 'parcel' },
    stats: { hp: 3, atk: 4, def: 2, spd: 8 },
    kit: {
      jab:    { st: 2, act: 2, end: 7, hb: [{ x: 0.7, y: 0.45, r: 0.4 }], dmg: 3, bkb: 0.06, kbg: 0.06, ang: 35 },
      ftilt:  { st: 4, act: 4, end: 12, hb: [{ x: 1.05, y: 0.5, r: 0.44 }], dmg: 8, bkb: 0.13, kbg: 0.22, ang: 30 },
      utilt:  { st: 3, act: 5, end: 11, hb: [{ x: 0.15, y: 1.15, r: 0.55 }], dmg: 7, bkb: 0.15, kbg: 0.23, ang: 88 },
      dash:   { st: 4, act: 7, end: 15, hb: [{ x: 0.65, y: 0.35, r: 0.5 }], dmg: 9, bkb: 0.18, kbg: 0.2, ang: 45, keepVx: 1 },
      fsmash: { st: 10, act: 4, end: 24, hb: [{ x: 1.2, y: 0.5, r: 0.5 }], dmg: 14, bkb: 0.21, kbg: 0.34, ang: 36, smash: true },
      usmash: { st: 8, act: 6, end: 23, hb: [{ x: 0.1, y: 1.25, r: 0.66 }], dmg: 13, bkb: 0.21, kbg: 0.33, ang: 86, smash: true },
      dsmash: { st: 7, act: 5, end: 22, hb: [{ x: 0.8, y: 0.15, r: 0.5 }, { x: -0.8, y: 0.15, r: 0.5 }], dmg: 11, bkb: 0.19, kbg: 0.29, ang: 22, smash: true, both: true },
      nair:   { st: 3, act: 14, end: 8, land: 6, hb: [{ x: 0, y: 0.45, r: 0.72 }], dmg: 8, bkb: 0.13, kbg: 0.18, ang: 40, air: true, both: true },
      fair:   { st: 6, act: 4, end: 15, land: 10, hb: [{ x: 0.82, y: 0.45, r: 0.52 }], dmg: 10, bkb: 0.16, kbg: 0.28, ang: 40, air: true },
      bair:   { st: 5, act: 4, end: 14, land: 10, hb: [{ x: -0.85, y: 0.35, r: 0.54 }], dmg: 13, bkb: 0.2, kbg: 0.31, ang: 140, air: true },
      dair:   { st: 8, act: 4, end: 20, land: 16, hb: [{ x: 0, y: -0.1, r: 0.5 }], dmg: 12, bkb: 0.12, kbg: 0.25, ang: -78, air: true, spike: true },
      // Parcel toss: his signature. A string-tied parcel that flies faster and further than any spit, and hits harder.
      nspec:  { st: 9, act: 1, end: 17, dmg: 9, bkb: 0.14, kbg: 0.16, ang: 32, proj: true, speed: 0.27, life: 62 },
      sspec:  { st: 4, act: 12, end: 12, land: 12, hb: [{ x: 0.7, y: 0.45, r: 0.52 }], dmg: 9, bkb: 0.17, kbg: 0.2, ang: 35, lunge: 0.4 },
      uspec:  { st: 3, act: 18, end: 0, hb: [{ x: 0, y: 0.8, r: 0.62 }], dmg: 7, bkb: 0.15, kbg: 0.15, ang: 80, rise: 0.37 },
      pummel: { dmg: 1.5 },
      bthrow: { st: 10, dmg: 9, bkb: 0.22, kbg: 0.33, ang: 140 },
    },
    names: { jab: 'Hoof flick', ftilt: 'Umbrella poke', utilt: 'Horn toss', dash: 'Caper', fsmash: 'Umbrella lunge', usmash: 'Horn hook', dsmash: 'Hoof stamp',
      nair: 'Scarf spin', fair: 'Hoof kick', bair: 'Goat buck', dair: 'Hoof drill',
      nspec: 'Parcel toss', sspec: 'Snowfall dash', uspec: 'Umbrella updraft', dspec: 'Hoof stomp', quake: 'Hoof stomp', pummel: 'Horn butt', bthrow: 'Over the shoulder', fthrow: 'Parcel shove' },
    look: {
      // the same photo the lobby faun peeks in with (client/public/fawn/tumnus.png, already in the repo), as a billboard
      sprite: {
        src: '/fawn/tumnus.png', pxPerUnit: 600, color: '#5b4632', faces: -1, portrait: [170, 0, 230, 230],
        size: { idle: [446, 910] }, lean: { punch: 0.2, jump: 0.1, hurt: -0.32 },
      },
    },
    cpu: { grab: 0.8, tech: 1.25, aggro: 1.15 },
  },
  {
    id: 'the-foreman',
    name: 'The Foreman',
    species: 'The Foreman of the Acid Mines',
    blurb: 'Top-heavy, slow and loud. His yell clears the whole platform.',
    arch: 'heavy',
    spec: { weight: 148, run: 0.082, air: 0.068, airAcc: 0.006, jumps: 1, fall: 1.15, dmgMul: 1.18, w: 1.2, h: 0.95,
      jumpV: 0.24, shortV: 0.16, djV: 0.22, grabReach: 1.05, throwMul: 1.2, pummelCD: 22 },
    stats: { hp: 8, atk: 7, def: 6, spd: 1 },
    kit: {
      jab:    { st: 4, act: 3, end: 13, hb: [{ x: 0.85, y: 0.5, r: 0.5 }], dmg: 5, bkb: 0.09, kbg: 0.07, ang: 35 },
      ftilt:  { st: 8, act: 4, end: 18, hb: [{ x: 1.0, y: 0.55, r: 0.6 }], dmg: 12, bkb: 0.15, kbg: 0.25, ang: 30 },
      fsmash: { st: 16, act: 4, end: 30, hb: [{ x: 1.0, y: 0.75, r: 0.62 }], dmg: 20, bkb: 0.24, kbg: 0.37, ang: 40, smash: true },
      usmash: { st: 12, act: 6, end: 28, hb: [{ x: 0, y: 1.3, r: 0.85 }], dmg: 17, bkb: 0.23, kbg: 0.34, ang: 88, smash: true },
      dsmash: { st: 11, act: 5, end: 28, hb: [{ x: 0.95, y: 0.15, r: 0.6 }, { x: -0.95, y: 0.15, r: 0.6 }], dmg: 15, bkb: 0.22, kbg: 0.31, ang: 22, smash: true, both: true },
      fair:   { st: 10, act: 5, end: 20, land: 16, hb: [{ x: 0.85, y: 0.45, r: 0.7 }], dmg: 14, bkb: 0.17, kbg: 0.3, ang: 40, air: true },
      dair:   { st: 12, act: 5, end: 24, land: 22, hb: [{ x: 0, y: -0.1, r: 0.7 }], dmg: 15, bkb: 0.14, kbg: 0.27, ang: -78, air: true, spike: true },
      // "YOU'RE FIRED!": his signature. A yell that hits both sides at once, hard, and he can't be flinched out of the wind-up.
      nspec:  { st: 18, act: 6, end: 26, hb: [{ x: 1.15, y: 0.6, r: 0.9 }, { x: -1.15, y: 0.6, r: 0.9 }], dmg: 16, bkb: 0.3, kbg: 0.28, ang: 45, proj: false, both: true, armor: { from: 4, to: 18, max: 12 } },
      sspec:  { st: 9, act: 14, end: 18, land: 16, hb: [{ x: 0.85, y: 0.5, r: 0.66 }], dmg: 13, bkb: 0.22, kbg: 0.24, ang: 35, lunge: 0.26, armor: { from: 1, to: 12, max: 8 } },
      uspec:  { st: 6, act: 18, end: 0, hb: [{ x: 0, y: 1.0, r: 0.7 }], dmg: 11, bkb: 0.17, kbg: 0.2, ang: 82, rise: 0.29 },
      pummel: { dmg: 3 },
      bthrow: { st: 14, dmg: 11, bkb: 0.24, kbg: 0.35, ang: 140 },
    },
    names: { jab: 'Clipboard slap', ftilt: 'Ham fist', fsmash: 'Hard-hat headbutt', usmash: 'Overhead clap', dsmash: 'Boot stomp', fair: 'Belly bump', dair: 'Seat drop',
      nspec: "You're fired!", sspec: 'Shoulder charge', uspec: 'Freight elevator', dspec: 'Boot drop', quake: 'Boot drop', pummel: 'Clipboard bonk', bthrow: 'Off the payroll', fthrow: 'Back to work' },
    look: { model: { name: 'foreman', height: 1.75, lean: { punch: 0.22, jump: 0.05, hurt: -0.3 } } },
    cpu: { grab: 1.4, tech: 0.9, aggro: 0.85 },
  },
  {
    id: 'nosferstu',
    name: 'Nosferstu',
    species: 'Nosferstu, the visitor in the tunnels',
    blurb: 'Too tall, too quiet, fingers too long. Floats, reaches far, and stares.',
    arch: 'winged',
    spec: { weight: 90, run: 0.1, air: 0.088, airAcc: 0.0078, jumps: 2, fall: 0.8, dmgMul: 0.98, w: 0.8, h: 1.0,
      jumpV: 0.25, shortV: 0.17, djV: 0.235, grabReach: 1.3, throwMul: 1, pummelCD: 16, proj: 'fog' },
    stats: { hp: 4, atk: 5, def: 3, spd: 5 },
    kit: {
      jab:    { st: 3, act: 3, end: 9, hb: [{ x: 0.95, y: 0.6, r: 0.38 }], dmg: 4, bkb: 0.07, kbg: 0.06, ang: 35 },
      ftilt:  { st: 6, act: 4, end: 15, hb: [{ x: 1.3, y: 0.6, r: 0.42 }], dmg: 9, bkb: 0.13, kbg: 0.24, ang: 30 },
      fsmash: { st: 13, act: 5, end: 26, hb: [{ x: 1.4, y: 0.55, r: 0.5 }], dmg: 15, bkb: 0.22, kbg: 0.35, ang: 36, smash: true },
      usmash: { st: 10, act: 6, end: 25, hb: [{ x: 0.1, y: 1.4, r: 0.6 }], dmg: 14, bkb: 0.22, kbg: 0.33, ang: 88, smash: true },
      fair:   { st: 7, act: 4, end: 17, land: 12, hb: [{ x: 1.05, y: 0.5, r: 0.5 }], dmg: 11, bkb: 0.16, kbg: 0.29, ang: 40, air: true },
      bair:   { st: 6, act: 5, end: 16, land: 12, hb: [{ x: -1.0, y: 0.5, r: 0.55 }], dmg: 12, bkb: 0.19, kbg: 0.3, ang: 140, air: true },
      // Hollow stare: his signature. A slow cloud of dread that drifts twice as far as a spit and lingers.
      nspec:  { st: 12, act: 1, end: 18, dmg: 8, bkb: 0.12, kbg: 0.13, ang: 30, proj: true, speed: 0.11, life: 120 },
      sspec:  { st: 5, act: 16, end: 14, land: 12, hb: [{ x: 0.8, y: 0.6, r: 0.5 }], dmg: 10, bkb: 0.17, kbg: 0.2, ang: 35, lunge: 0.3 },
      uspec:  { st: 4, act: 20, end: 0, hb: [{ x: 0, y: 1.0, r: 0.55 }], dmg: 8, bkb: 0.15, kbg: 0.15, ang: 80, rise: 0.38 },
      pummel: { dmg: 2 },
      bthrow: { st: 12, dmg: 10, bkb: 0.22, kbg: 0.33, ang: 140 },
    },
    names: { jab: 'Finger flick', ftilt: 'Long reach', fsmash: 'Claw sweep', usmash: 'Rising claws', dsmash: 'Coat sweep', fair: 'Talon swipe', bair: 'Coat lash', dair: 'Drop from the dark',
      nspec: 'Hollow stare', sspec: 'Glide', uspec: 'Coffin rise', dspec: 'Drop from the dark', quake: 'Coat sweep', pummel: 'Cold grip', bthrow: 'Into the dark', fthrow: 'Shove' },
    look: { model: { name: 'visitor', height: 1.8, lean: { punch: 0.18, jump: -0.05, hurt: -0.28 } } },
    cpu: { grab: 1.2, tech: 1, aggro: 0.8 },
  },
  {
    id: 'heeshee-mazode',
    name: 'Heeshee Mazode',
    species: 'The Heeshee Mazode',
    blurb: 'Hunched, long-armed, fast. Feathers for eyes, and it lunges to snatch.',
    arch: 'normal',
    spec: { weight: 116, run: 0.126, air: 0.082, airAcc: 0.008, jumps: 1, fall: 1.05, dmgMul: 1.05, w: 1.0, h: 0.95,
      jumpV: 0.262, shortV: 0.172, djV: 0.24, grabReach: 1.25, throwMul: 1.1, pummelCD: 16, proj: 'feather' },
    stats: { hp: 6, atk: 6, def: 4, spd: 6 },
    kit: {
      jab:    { st: 3, act: 3, end: 9, hb: [{ x: 0.9, y: 0.5, r: 0.42 }], dmg: 4, bkb: 0.08, kbg: 0.06, ang: 35 },
      ftilt:  { st: 6, act: 4, end: 15, hb: [{ x: 1.15, y: 0.45, r: 0.5 }], dmg: 10, bkb: 0.14, kbg: 0.24, ang: 30 },
      fsmash: { st: 13, act: 5, end: 27, hb: [{ x: 1.25, y: 0.5, r: 0.58 }], dmg: 17, bkb: 0.23, kbg: 0.35, ang: 36, smash: true },
      dsmash: { st: 9, act: 5, end: 25, hb: [{ x: 1.0, y: 0.15, r: 0.55 }, { x: -1.0, y: 0.15, r: 0.55 }], dmg: 14, bkb: 0.2, kbg: 0.31, ang: 22, smash: true, both: true },
      fair:   { st: 8, act: 4, end: 18, land: 14, hb: [{ x: 1.0, y: 0.45, r: 0.58 }], dmg: 12, bkb: 0.17, kbg: 0.3, ang: 40, air: true },
      nspec:  { st: 10, act: 1, end: 18, dmg: 6, bkb: 0.09, kbg: 0.1, ang: 28, proj: true, speed: 0.22, life: 50 },
      // Steal lunge: its signature. The long arms uncoil across half the platform, and nothing short of a big hit stops them.
      sspec:  { st: 7, act: 12, end: 20, land: 16, hb: [{ x: 1.25, y: 0.5, r: 0.6 }], dmg: 15, bkb: 0.22, kbg: 0.26, ang: 35, lunge: 0.42, armor: { from: 1, to: 10, max: 10 } },
      uspec:  { st: 5, act: 18, end: 0, hb: [{ x: 0, y: 0.9, r: 0.65 }], dmg: 9, bkb: 0.16, kbg: 0.17, ang: 80, rise: 0.34 },
      pummel: { dmg: 2.5 },
      fthrow: { st: 10, dmg: 10, bkb: 0.22, kbg: 0.31, ang: 40 },
    },
    names: { jab: 'Talon flick', ftilt: 'Long arm', fsmash: 'Uncoil', usmash: 'Feather crown', dsmash: 'Low sweep', fair: 'Swipe', dair: 'Drop',
      nspec: 'Feather flurry', sspec: 'Steal lunge', uspec: 'Climb', dspec: 'Pounce', quake: 'Pounce', pummel: 'Squeeze', fthrow: 'Carry off', bthrow: 'Back into the tunnel' },
    look: { model: { name: 'heeshee', height: 1.75, lean: { punch: 0.28, jump: 0.1, hurt: -0.3 } } },
    cpu: { grab: 1.5, tech: 1.1, aggro: 1.1 },
  },
  {
    id: 'pit-boss-guntrad',
    name: 'Pit Boss Guntrad',
    species: 'Guntrad, Pit Boss of the Academy',
    blurb: 'The house dealer in his vest and bow tie. Deals cards from range; the house always gets a cut.',
    arch: 'normal',
    spec: { weight: 112, run: 0.106, air: 0.08, airAcc: 0.0075, jumps: 1, fall: 1, dmgMul: 1.02, w: 0.95, h: 0.92,
      jumpV: 0.262, shortV: 0.172, djV: 0.24, grabReach: 1.05, throwMul: 1.05, pummelCD: 18, proj: 'card' },
    stats: { hp: 5, atk: 5, def: 5, spd: 4 },
    kit: {
      jab:    { st: 3, act: 3, end: 9, hb: [{ x: 0.75, y: 0.45, r: 0.42 }], dmg: 4, bkb: 0.08, kbg: 0.06, ang: 35 },
      ftilt:  { st: 5, act: 4, end: 14, hb: [{ x: 0.95, y: 0.45, r: 0.5 }], dmg: 10, bkb: 0.14, kbg: 0.24, ang: 32 },
      fsmash: { st: 12, act: 4, end: 26, hb: [{ x: 1.05, y: 0.5, r: 0.58 }], dmg: 17, bkb: 0.23, kbg: 0.36, ang: 38, smash: true },
      // Deal: his signature. A card thrown flat and fast across the table; two in the air at once.
      nspec:  { st: 8, act: 1, end: 16, dmg: 7, bkb: 0.1, kbg: 0.11, ang: 20, proj: true, speed: 0.31, life: 48 },
      sspec:  { st: 6, act: 12, end: 16, land: 14, hb: [{ x: 0.75, y: 0.45, r: 0.56 }], dmg: 12, bkb: 0.2, kbg: 0.23, ang: 35, lunge: 0.3 },
      uspec:  { st: 4, act: 18, end: 0, hb: [{ x: 0, y: 0.7, r: 0.6 }], dmg: 9, bkb: 0.16, kbg: 0.16, ang: 80, rise: 0.33 },
      pummel: { dmg: 2 },
      bthrow: { st: 12, dmg: 10, bkb: 0.23, kbg: 0.33, ang: 140 },
    },
    names: { jab: 'Bow-tie jab', ftilt: 'Cut the deck', fsmash: 'Pit boss slap', usmash: 'Shuffle up', dsmash: 'Double down', fair: 'Backhand', bair: 'Shoo', dair: 'Table slam',
      nspec: 'Deal', sspec: 'House edge', uspec: 'Raise', dspec: 'Table slam', quake: 'Double down', pummel: 'Ledger check', bthrow: 'Eighty-sixed', fthrow: 'Escort out' },
    look: { sprite: { draw: 'guntrad', face: '/api/dealer.png?v=guntrad', faceCrop: [140, 35, 160, 210], pxPerUnit: 385, color: '#7a1f37',
      size: { idle: [300, 620] }, portrait: [70, 5, 160, 160], lean: { punch: 0.16, jump: 0.08, hurt: -0.3 },
      outfit: {'legs':  '#1b1820', 'shoes':  '#0e0c10', 'sleeves':  '#9aa3b5', 'hands':  '#d2a07c', 'torso':  '#7a1f37', 'shirt':  '#f2efe8', 'bow':  '#e0457b'} } },
    cpu: { grab: 1, tech: 1, aggro: 1 },
  },
  {
    id: 'zero-suit-guntrad',
    name: 'Zero Suit Guntrad',
    species: 'Guntrad, out of the vest',
    blurb: 'Guntrad with nothing on but a big pixel blur. Lighter, much faster, and a plasma whip.',
    arch: 'slick',
    spec: { weight: 86, run: 0.142, air: 0.1, airAcc: 0.0098, jumps: 2, fall: 0.96, dmgMul: 0.88, w: 0.85, h: 0.92,
      jumpV: 0.285, shortV: 0.186, djV: 0.255, grabReach: 1.2, throwMul: 0.95, pummelCD: 11, proj: 'spark' },
    stats: { hp: 3, atk: 4, def: 2, spd: 9 },
    kit: {
      jab:    { st: 2, act: 2, end: 6, hb: [{ x: 0.72, y: 0.45, r: 0.4 }], dmg: 3, bkb: 0.06, kbg: 0.05, ang: 35 },
      ftilt:  { st: 4, act: 3, end: 11, hb: [{ x: 1.0, y: 0.4, r: 0.46 }], dmg: 8, bkb: 0.13, kbg: 0.22, ang: 30 },
      utilt:  { st: 3, act: 5, end: 11, hb: [{ x: 0.1, y: 1.15, r: 0.55 }], dmg: 7, bkb: 0.15, kbg: 0.23, ang: 88 },
      fsmash: { st: 10, act: 5, end: 24, hb: [{ x: 1.35, y: 0.45, r: 0.48 }], dmg: 14, bkb: 0.21, kbg: 0.34, ang: 36, smash: true },
      fair:   { st: 5, act: 4, end: 14, land: 9, hb: [{ x: 0.85, y: 0.45, r: 0.5 }], dmg: 9, bkb: 0.15, kbg: 0.27, ang: 40, air: true },
      bair:   { st: 5, act: 4, end: 13, land: 9, hb: [{ x: -0.88, y: 0.4, r: 0.52 }], dmg: 12, bkb: 0.2, kbg: 0.31, ang: 140, air: true },
      nspec:  { st: 7, act: 1, end: 14, dmg: 5, bkb: 0.06, kbg: 0.05, ang: 10, proj: true, speed: 0.33, life: 34 },
      // Plasma whip: his signature. The longest reach in the game, fast out, a clean sideways launch at the tip.
      sspec:  { st: 6, act: 6, end: 16, land: 12, hb: [{ x: 1.0, y: 0.5, r: 0.38 }, { x: 1.55, y: 0.5, r: 0.42 }], dmg: 12, bkb: 0.2, kbg: 0.28, ang: 30 },
      uspec:  { st: 3, act: 16, end: 0, hb: [{ x: 0, y: 0.8, r: 0.6 }], dmg: 9, bkb: 0.16, kbg: 0.17, ang: 82, rise: 0.39 },
      pummel: { dmg: 1.5 },
    },
    names: { jab: 'Quick jab', ftilt: 'Flip kick', utilt: 'Heel arc', fsmash: 'Whip crack', fair: 'Snap kick', bair: 'Back heel', dair: 'Flip stomp',
      nspec: 'Paralyzer', sspec: 'Plasma whip', uspec: 'Boost kick', dspec: 'Flip jump', quake: 'Flip jump', pummel: 'Knee', bthrow: 'Back flip toss', fthrow: 'Whip toss' },
    look: { sprite: { draw: 'guntrad', face: '/api/dealer.png?v=guntrad', faceCrop: [140, 35, 160, 210], pxPerUnit: 400, color: '#1d2f5c',
      size: { idle: [300, 620] }, portrait: [70, 5, 160, 160], lean: { punch: 0.2, jump: 0.14, hurt: -0.3 },
      outfit: {'legs':  '#d6a986', 'shoes':  '#d6a986', 'sleeves':  '#d6a986', 'hands':  '#d6a986', 'torso':  '#d6a986'},
      // a heavy pixel mosaic over the groin, fixed to the body (fractions of the image), covering plain skin only
      censor: { hip: [0.5, 0.6], w: 0.27, h: 0.14, block: 13 } } },
    cpu: { grab: 0.9, tech: 1.3, aggro: 1.2 },
  },
  {
    id: 'geoffs-kindle',
    name: "Geoff's Kindle",
    species: "Geoff's old Kindle",
    blurb: 'An old, janky Kindle on absurdly ripped, veiny legs. Bad at everything, but super floaty: it hangs in the air forever.',
    arch: 'normal',
    // super floaty: the lowest gravity / fall speed in the game (fall). Light and easy to launch (weight), slow on the
    // ground and in the air, weak hits (dmgMul), a short grab and feeble throws. One mid-air jump.
    spec: { weight: 68, run: 0.08, air: 0.056, airAcc: 0.0048, jumps: 1, fall: 0.5, dmgMul: 0.74, w: 0.9, h: 1.0,
      jumpV: 0.2, shortV: 0.14, djV: 0.185, grabReach: 0.8, throwMul: 0.72, pummelCD: 24, proj: 'eink' },
    stats: { hp: 2, atk: 2, def: 1, spd: 2 },
    kit: {
      jab:    { st: 5, act: 3, end: 12, hb: [{ x: 0.66, y: 0.55, r: 0.4 }], dmg: 2, bkb: 0.05, kbg: 0.04, ang: 35 },
      // Leg kick: its only half-decent move. Still slow to come out, but it hits about as hard as a normal tilt.
      ftilt:  { st: 8, act: 4, end: 17, hb: [{ x: 1.1, y: 0.35, r: 0.52 }], dmg: 12, bkb: 0.16, kbg: 0.27, ang: 32 },
      utilt:  { st: 7, act: 4, end: 15, hb: [{ x: 0.1, y: 1.05, r: 0.5 }], dmg: 5, bkb: 0.1, kbg: 0.15, ang: 88 },
      dtilt:  { st: 6, act: 3, end: 13, hb: [{ x: 0.8, y: 0.15, r: 0.42 }], dmg: 4, bkb: 0.08, kbg: 0.11, ang: 20 },
      dash:   { st: 8, act: 6, end: 20, hb: [{ x: 0.6, y: 0.35, r: 0.48 }], dmg: 5, bkb: 0.1, kbg: 0.12, ang: 45, keepVx: 0.8 },
      fsmash: { st: 18, act: 4, end: 32, hb: [{ x: 1.0, y: 0.5, r: 0.55 }], dmg: 11, bkb: 0.16, kbg: 0.25, ang: 38, smash: true },
      usmash: { st: 14, act: 5, end: 30, hb: [{ x: 0.1, y: 1.15, r: 0.62 }], dmg: 10, bkb: 0.16, kbg: 0.24, ang: 86, smash: true },
      dsmash: { st: 13, act: 4, end: 30, hb: [{ x: 0.82, y: 0.2, r: 0.5 }, { x: -0.82, y: 0.2, r: 0.5 }], dmg: 9, bkb: 0.15, kbg: 0.22, ang: 20, smash: true, both: true },
      nair:   { st: 6, act: 10, end: 12, land: 10, hb: [{ x: 0, y: 0.45, r: 0.66 }], dmg: 5, bkb: 0.09, kbg: 0.12, ang: 40, air: true, both: true },
      fair:   { st: 11, act: 4, end: 20, land: 16, hb: [{ x: 0.85, y: 0.42, r: 0.5 }], dmg: 7, bkb: 0.11, kbg: 0.19, ang: 40, air: true },
      bair:   { st: 9, act: 4, end: 18, land: 14, hb: [{ x: -0.85, y: 0.4, r: 0.5 }], dmg: 8, bkb: 0.13, kbg: 0.2, ang: 140, air: true },
      uair:   { st: 8, act: 4, end: 16, land: 12, hb: [{ x: 0, y: 1.0, r: 0.54 }], dmg: 6, bkb: 0.11, kbg: 0.17, ang: 85, air: true },
      dair:   { st: 14, act: 4, end: 26, land: 22, hb: [{ x: 0, y: -0.15, r: 0.5 }], dmg: 8, bkb: 0.09, kbg: 0.18, ang: -78, air: true, spike: true },
      // E-ink flash: its signature. The screen flashes white; the flash barely travels and barely tickles.
      nspec:  { st: 12, act: 1, end: 24, dmg: 2, bkb: 0.03, kbg: 0.03, ang: 25, proj: true, speed: 0.13, life: 26 },
      sspec:  { st: 9, act: 10, end: 20, land: 16, hb: [{ x: 0.7, y: 0.4, r: 0.5 }], dmg: 6, bkb: 0.12, kbg: 0.14, ang: 35, lunge: 0.18 },
      // Feeble flutter: a short rise. With its low gravity it still drifts a while, but it covers little ground.
      uspec:  { st: 6, act: 16, end: 0, hb: [{ x: 0, y: 0.7, r: 0.55 }], dmg: 4, bkb: 0.1, kbg: 0.1, ang: 80, rise: 0.2 },
      dspec:  { st: 10, act: 60, end: 22, land: 22, hb: [{ x: 0, y: 0.0, r: 0.52 }], dmg: 6, bkb: 0.08, kbg: 0.15, ang: -75, air: true, spike: true, stomp: true },
      quake:  { st: 11, act: 4, end: 22, hb: [{ x: 0.85, y: 0.15, r: 0.52 }, { x: -0.85, y: 0.15, r: 0.52 }], dmg: 5, bkb: 0.12, kbg: 0.12, ang: 70, both: true },
      grab:   { st: 9, act: 3, end: 28 },
      pummel: { dmg: 1 },
      fthrow: { st: 11, dmg: 5, bkb: 0.14, kbg: 0.2, ang: 40 },
      bthrow: { st: 14, dmg: 6, bkb: 0.15, kbg: 0.21, ang: 140 },
      uthrow: { st: 12, dmg: 4, bkb: 0.14, kbg: 0.18, ang: 88 },
      dthrow: { st: 12, dmg: 4, bkb: 0.1, kbg: 0.08, ang: 72 },
    },
    names: { jab: 'Page-turn slap', ftilt: 'Leg kick', utilt: 'Spine stretch', dtilt: 'Stubbed toe', dash: 'Stumble', fsmash: 'Hardcover slam', usmash: 'Screen glare', dsmash: 'Shin sweep',
      nair: 'Page flutter', fair: 'Weak kick', bair: 'Back heel', uair: 'Knee bump', dair: 'Dead drop', getup: 'Bookmark',
      nspec: 'E-ink flash', sspec: 'Charging cable', uspec: 'Feeble flutter', dspec: 'Low battery drop', quake: 'Low battery', pummel: 'Button mash',
      grab: 'Clinch', fthrow: 'Toss the manual', bthrow: 'Return to sender', uthrow: 'Overdue', dthrow: 'Dog-ear' },
    look: {
      // drawn in the browser (client/src/throwdown/kindleArt.js): the Kindle body and four leg poses, no picture of anyone
      sprite: { draw: 'kindle', pxPerUnit: 400, color: '#b3ada0', size: { idle: [400, 700] }, lean: { punch: 0.06, jump: 0, hurt: -0.1 } },
    },
    cpu: { grab: 0.5, tech: 0.8, aggro: 0.6 },
  },
];

export const GUEST_BY_ID = Object.fromEntries(GUESTS.map((g) => [g.id, g]));
export const isGuest = (id) => Object.prototype.hasOwnProperty.call(GUEST_BY_ID, id);
