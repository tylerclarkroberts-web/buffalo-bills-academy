// Thorax Throwdown guest fighters: people from the Academy, drawn as bugs. Each entry is everything the game needs for
// one character, so adding the next one is one more object in GUESTS:
//   - id / name / blurb: what character select shows (ids are kebab-case and never clash with a Barn species id)
//   - arch: the body type label (see ARCHETYPE_LABEL in engine.js)
//   - spec: numbers that replace the species-derived ones in fighterSpec (weight, run, air, jumps, fall, dmgMul, w, h, ...)
//   - kit: moves that replace the shared MOVES entries (same shape: frames, hitboxes, damage, knockback). Anything
//     missing falls back to the shared move. A move can carry `armor: { from, to, max }`: hits up to `max` % taken in
//     those frames do their damage but don't flinch.
//   - names: what those moves are called (character select and the how-to list)
//   - look: how the renderer builds the bug (client/src/throwdown/fighter3d.js, guestPaint): a baked Colonia bug model,
//     stretched by `scale`, cut on straight lines and painted: `boots` / `legs` low down, the `head` at the front (with
//     a darker `crown` on top), the rest in `bands` by height (`bandAxis: 'v'`) or tail to head (`'u'`), plus extra
//     low-poly pieces (`extras`: big fists). Same meshes, ink outline and lighting as every Barn bug.
//   - cpu: how the computer plays them (multipliers on the level's grab / tech / aggression chances)
// Pure data: imported by the engine (Node and the browser) and by the 3D renderer.

export const GUESTS = [
  {
    id: 'joe-herkimer',
    name: 'Joe Herkimer',
    species: 'Herkimer beetle',
    blurb: 'Burly brawler beetle. Slow, heavy hands, strong throws.',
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
      // a burly round beetle (the ladybird body, widened and squat), dressed as Joe: work boots, dark jeans, a brown
      // leather belt, a blue polo shell, a brown head with a darker buzzed crown, and two big fists out front
      model: 'bug_ladybird', scale: [1.14, 1.06, 0.92], puff: { 5: 1.03 },
      bandAxis: 'v',
      bands: [
        { to: 0.46, color: '#1d2a4f' }, // jeans
        { to: 0.53, color: '#6b4226' }, // belt
        { to: 1.1, color: '#2f6fd1' },  // polo
      ],
      legs: '#1d2a4f', boots: '#141414', legTop: 0.3, bootTop: 0.1,
      head: { from: 0.8, color: '#7a5233', crown: '#3e2817', crownFrom: 0.5 },
      extras: [ // fists, in the body's own units: x = share of half-width, y = share of height, z = share of length (1 = nose)
        { x: 0.78, y: 0.24, z: 0.99, r: 0.155, sx: 1.15, sy: 0.95, sz: 1.1, color: '#7a5233' },
        { x: -0.78, y: 0.24, z: 0.99, r: 0.155, sx: 1.15, sy: 0.95, sz: 1.1, color: '#7a5233' },
      ],
    },
    cpu: { grab: 1.8, tech: 1, aggro: 0.9 },
  },
];

export const GUEST_BY_ID = Object.fromEntries(GUESTS.map((g) => [g.id, g]));
export const isGuest = (id) => Object.prototype.hasOwnProperty.call(GUEST_BY_ID, id);
