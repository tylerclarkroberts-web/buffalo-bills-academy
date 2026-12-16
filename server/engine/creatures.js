// The Barn: the roster. Since v33 the residents are real, little-known bugs (server/engine/bugs.js); the v30
// cryptid x historical-figure hybrids are retired; server/barn.js migrates any barn row whose species is not on the roster.
import { BUGS, BUG_BY_ID, givenName } from './bugs.js';
export { givenName };

// A spared guide's bond belongs to that bug. Its teammates never inherit it.
export const lifetimeRate = (bug) => bug?.lifetimePartner === true ? 1.2 : 1;

export const ROSTER = BUGS;
export const BY_ID = BUG_BY_ID;
export const ABILITY_LEVELS = [1, 1, 4, 10]; // basic, technique, coverage and capstone
export const MAX_LEVEL = 10; // full size, and the level the last move unlocks at
export const LEVEL_CAP = 30; // as far as any bug goes
export const LEGACY_LEVEL_CAP = 9; // fallback for historical records without a stamped cap
export const EVOLVE_FROM = 10, EVOLVE_BY = 13;
export const MECH_FROM = 23, MECH_BY = 26;
/** All stages can reach LEVEL_CAP; evolution is a build choice, not a level gate. */
export const STAGE_CAPS = [LEVEL_CAP, LEVEL_CAP, LEVEL_CAP];
export const rawLevel = (xp) => 1 + Math.floor(Math.sqrt(Math.max(0, xp) / 40));
export const levelFor = (xp, cap = LEGACY_LEVEL_CAP) => Math.min(Math.max(LEGACY_LEVEL_CAP, Math.min(LEVEL_CAP, cap || 0)), rawLevel(xp));
export const xpFor = (level) => 40 * (level - 1) ** 2;
/** A Bugdex entry: a species as hatched (`evo` 0), or evolved once or twice. Each form is met on its own. */
export const formOf = (species, evo = 0) => (evo ? `${species}:${evo}` : species);
