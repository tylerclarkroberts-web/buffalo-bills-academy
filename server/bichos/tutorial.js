// The Bichos tutorial: a fixed little island (the long flat ridge of seed 76), one of your bugs on the left, one gentle
// CPU bug on the right, a good stiff wind on the first go. Everything else is the real engine: the same sim, the same
// server re-run, the same replays. The CPU bug is a feather lighter (TUTOR_FOE_HP) so a first-timer's first good
// bugzooka hit ends it, and the CPU (ai.js 'tutor') stands still and fires well wide.
import { build, solidAt, W } from './terrain.js';
import { newMatch } from './sim.js';

export const TUTOR_SEED = 76;
export const TUTOR_THEME = 'granero';
export const TUTOR_FOE_HP = 20;
export const TUTOR_WIND = 6;       // go 1 only, so there is a wind to read
const SPOTS = [175, 440];          // where each team stands (x); y is wherever the ground is

/** Ground-level spot at x: the first surface with headroom, one bug-height up. */
function surfaceAt(m, x) {
  for (let y = 30; y < 600; y++) if (solidAt(m, x, y) && !solidAt(m, x, y - 1)) return { x, y: y - 8 };
  return { x, y: 200 };
}
export function tutorialMap() { return build(TUTOR_SEED, TUTOR_THEME, []); }
export function tutorialMatch(m, teams) {
  const s = newMatch(m, { seed: TUTOR_SEED, theme: TUTOR_THEME, water: false, teams });
  const [a, b] = SPOTS.map((x) => surfaceAt(m, x));
  Object.assign(s.bugs[0], { x: a.x, y: a.y, face: 1 });
  Object.assign(s.bugs[1], { x: b.x, y: b.y, face: -1 });
  s.objs = [];                       // no mines, no drums: nothing to explain but the five basics
  s.team = -1;                       // you go first
  for (const id of Object.keys(s.teams[1].ammo)) if (id !== 'bugzooka') s.teams[1].ammo[id] = 0;
  return s;
}
export const tutorialSpotsOk = (m) => SPOTS.every((x) => x > 0 && x < W && surfaceAt(m, x).y < 600);
