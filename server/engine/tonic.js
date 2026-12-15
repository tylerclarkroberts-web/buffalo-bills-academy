import { levelFor, LEVEL_CAP } from './creatures.js';
import { TYPES, LEGENDARY, rarityOf, typeOf, isValleySpecies } from './bug-types.js';
import { isSteeze } from './steeze.js';
import { collectionRarity } from '../valley/catalog.js';

export const TONIC_DAILY_MAX = 3;
export const TONIC_BASE_XP = { 1: 55, 2: 110, 3: 300 };
export const TONIC_VALLEY_XP = { 1: 60, 2: 115, 3: 200 };
export const TONIC_LEVEL_XP = 10;
export const TONIC_EARNED_REFUND = 0.25;
export const TONIC_EVO_XP = { 0: 0, 1: 100, 2: 250 };
export const TONIC_SAME_MOOD = -10;

/** XP a spare bug earned after being caught (or since hatching for egg-raised bugs). */
export function donorEarnedXp(donor) {
  const xp = Math.max(0, Number(donor?.xp) || 0);
  const base = Number.isFinite(donor?.caughtXp) ? donor.caughtXp : (donor?.caughtAt || donor?.valley ? xp : 0);
  return Math.max(0, xp - base);
}

/** Multiplier when feeding a bug of the same species (+50%) or matching combat type (+25%). */
export function tonicAffinity(targetSpecies, donorSpecies) {
  if (targetSpecies && donorSpecies && targetSpecies === donorSpecies) {
    return { kind: 'same', mult: 1.5, label: 'Same species · +50% XP' };
  }
  const tt = typeOf(targetSpecies);
  const dt = typeOf(donorSpecies);
  if (tt && dt && tt === dt) {
    return { kind: 'type', mult: 1.25, label: `${TYPES[tt].name} match · +25% XP` };
  }
  return { kind: null, mult: 1, label: null };
}

/** Why a bug cannot be handed over for Tonic extraction, or null if eligible. */
export function cannotTonicDonor(donor) {
  if (!donor || donor.stage !== 'creature') return 'Pick a hatched, living bug.';
  if (rarityOf(donor.species) === LEGENDARY) return 'A legendary is not for the mortar.';
  if (isSteeze(donor.species)) return 'The specialist takes one look at STEEZE and closes the curtain.';
  if (donor.heesheeHeld || donor.heesheeHeldAt) return 'With the Heeshee Mazode right now.';
  if (donor.taken) return 'With the specialist right now.';
  if (donor.sick) return 'Needs the Bug Center first.';
  if (donor.inValley) return 'In Shaft 13 right now.';
  if (donor.openBout) return 'Posted on the bout board.';
  return null;
}

/** Why an active Barn bug cannot drink a Tonic dish right now, or null if ready. */
export function cannotTonicTarget(target) {
  if (!target || target.stage !== 'creature') return 'Bring an active bug to drink it.';
  if (target.fainted || target.faintedAt) return 'Wake it up first.';
  if (target.sick || target.taken) return 'Needs the specialist first.';
  if (target.heesheeHeld || target.heesheeHeldAt) return 'With the Heeshee Mazode right now.';
  if (target.inValley) return 'In Shaft 13 right now.';
  const cap = target.cap || LEVEL_CAP;
  const level = target.level ?? levelFor(target.xp || 0, cap);
  if (level >= cap) return 'Already at level cap.';
  const max = target.tonicMax || TONIC_DAILY_MAX;
  if ((target.tonicsToday || 0) >= max) return `Full for today (${max}/${max}).`;
  return null;
}

/** Preview exact XP, affinity, mood change, and level jump from feeding `donor` to `target`. */
export function tonicPreview(target, donor) {
  if (!target || !donor) return null;
  const sp = donor.species;
  const base = isValleySpecies(sp)
    ? TONIC_VALLEY_XP[Math.min(3, Math.max(1, collectionRarity(sp)))]
    : TONIC_BASE_XP[Math.min(3, Math.max(1, rarityOf(sp)))];
  const level = donor.level ?? levelFor(donor.xp || 0, donor.cap || LEVEL_CAP);
  const levelBonus = Math.max(0, level) * TONIC_LEVEL_XP;
  const earnedBonus = Math.round(donorEarnedXp(donor) * TONIC_EARNED_REFUND);
  const evoBonus = TONIC_EVO_XP[Math.min(2, Math.max(0, donor.evo || 0))] || 0;
  const affinity = tonicAffinity(target.species, sp);
  const sameSpecies = affinity.kind === 'same';
  const xp = Math.max(1, Math.round((base + levelBonus + earnedBonus + evoBonus) * affinity.mult));
  const moodDelta = sameSpecies ? TONIC_SAME_MOOD : 0;
  const cap = target.cap || LEVEL_CAP;
  const targetXp = Math.max(0, Number(target.xp) || 0);
  const levelBefore = target.level ?? levelFor(targetXp, cap);
  const levelAfter = levelFor(targetXp + xp, cap);
  return { xp, base, levelBonus, earnedBonus, evoBonus, mult: affinity.mult, affinity, sameSpecies, moodDelta, levelBefore, levelAfter };
}
