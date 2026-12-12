// The Bug Gym, behind the Barn. Five ways to make a bug stronger, from honest to illegal. Everything here is pure: the
// Barn (server/barn.js, train) stores the result on the bug as `pen.gym`, and bugs that never set foot in the gym have
// no `gym` at all, which reads as all zeros (old barn.json rows need nothing).
//
//   fit     0..FIT_CAP   Training: earned by real workouts. Kept while it keeps training; left alone for FIT_GRACE_DAYS
//                        it fades a point of damage a day, never below half the best it ever had (`fitBest`)
//   roid    0..100       Juice: what is still in it from the vial. Fades by the hour; cool-downs flush it faster
//   energy  0..100       full is good. Every workout spends some, it comes back by the hour, cool-downs give some back
//
// Juice is the dirty edge itself: its power comes and goes with the load, so working it off tapers the edge too.
// A tired bug (Energy under TIRED_BELOW) is slow: as a mine guide and off the mark in a fight. A juiced one misbehaves:
// it balks as a guide and is liable to roid rage, which in the mine means it finishes off a knocked-out wild bug before
// anyone can jar it (server/pvp.js). A bug saved before Energy existed has none stored, which reads as full.
import { fadedXp } from './bug-combat.js';
export const FIT_CAP = 0.2;             // clean work tops out at +20% damage
export const ROID_POWER = 0.003;        // damage per point of roid load: +30% at a full load
export const ROID_BULK = 0.001;         // and health: +10% at a full load
export const POWER_CAP = FIT_CAP + 100 * ROID_POWER;
export const DECAY_PER_HOUR = { roid: 0.75 }; // a full load is gone in about five and a half days
export const ENERGY_PER_HOUR = 1.25;    // 30 a day: Cardio every day gains on it, Sparring holds level, Double Shift runs it down
export const TIRED_BELOW = 30;          // under this it drags: slower in the mine and off the mark, worst at 0
export const TIRED_SLOW = 0.15;         // off the mark in a fight at 0 Energy: this much less Speed
export const BALK_PER_ROID = 0.006;     // a juiced guide's chance, each check, of stopping dead: 60% at a full load
export const RAGE_PER_ROID = 0.006;     // roid rage: 60% at a full load
export const FLEX_PER_ROID = 0.002;     // in a fight, a juiced bug's chance each turn of flexing instead: 8% a vial, 20% at a full load
export const GUIDE_ENERGY = 2;          // what one mine shift as the guide takes
export const FIT_GRACE_DAYS = 7;        // Training holds this long after the last real workout
export const FIT_FADE_PER_DAY = 0.01;   // then loses a point of damage a day
export const FIT_FLOOR = 0.5;           // down to this share of the best it ever had
export const HUNGER_FLOOR = 10;         // nor train at all on an empty stomach
export const RAGE_CAP = 0.85;
// One workout a day: each bug picks ONE of the five paths per America/Los_Angeles calendar day.
// The stamp lives on the bug (`pen.gymLastAt`); a bug that has none (every bug before this rule) may train right away.
// The daily lock lifts at the next Pacific midnight after that workout (DST-correct). Per-path cooldowns still apply
// and can outlast the daily lock when a bug trains close to midnight.
export const GYM_TZ = 'America/Los_Angeles';
export const CREATINE_MS = 12 * 3600e3; // creatine: unlock at lastAt+12h if that comes before midnight PT

/**
 * Gym gear (sold in the General Store, catalog/bug.js). Worn by one bug for `days`; stored on the bug as
 * `gym.gear = { id: untilMs }` and dead the moment `untilMs` passes. Every boost stays inside the existing caps:
 * clean conditioning still tops out at FIT_CAP (+20% damage) and the GLP-1 health bonus counts toward the same
 * +10% HP ceiling the roids share. Creatine is not here: it is one dose, kept on the bug (server/barn.js).
 */
export const GEAR = {
  salts: { name: 'Smelling Salts', emoji: '🧂', days: 14, sharpOdds: 85 },          // the Sparring Pit: 60% sharp bouts -> 85%
  prework: { name: 'Pre-Workout', emoji: '⚡', days: 21, fitMult: 1.5 },            // +50% power from Cardio, Sparring and Double Shift
  mask: { name: 'Breathing Mask', emoji: '😷', days: 21, xpMult: 1.5, cardioFit: 0.005 }, // +50% XP everywhere, Cardio +0.5% more power
  banana: { name: 'Banana', emoji: '🍌', days: 14, moodKeep: 0.5 },                   // mood losses halved (not the vial: nothing fixes that)
  brace: { name: 'Knee Brace', emoji: '🦵', days: 28, overworkEnergy: -30 },         // Double Shift costs 30 Energy, not 50
  glp1: { name: 'GLP-1', emoji: '🖊️', days: 28, fadeMult: 2, bulk: 0.05, sulk: -3 }, // Juice fades twice as fast, +5% HP; it sulks (-3 mood a workout)
  sweatband: { name: 'Sweatband', emoji: '🎽', days: 14, flush: 1.5 },     // Cool Down & Stretch flushes 50% more Juice and gives back 50% more Energy
};
/** The gear still working on this bug at `now`: { id: msLeft }. */
export function gearOn(gym, now) {
  const out = {};
  for (const [id, until] of Object.entries(gym?.gear || {})) if (GEAR[id] && Number(until) > now) out[id] = Number(until) - now;
  return out;
}
const gymDayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: GYM_TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const gymPartFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: GYM_TZ, year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const gymParts = (ms) => Object.fromEntries(gymPartFmt.formatToParts(new Date(ms)).map((x) => [x.type, x.value]));
const nextDate = (day) => {
  const [y, m, d] = day.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + 1));
  return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}-${String(t.getUTCDate()).padStart(2, '0')}`;
};

/** The gym's calendar day ('YYYY-MM-DD') in America/Los_Angeles. */
export function gymDay(now) { return gymDayFmt.format(new Date(now)); }

/** UTC instant of 00:00:00 America/Los_Angeles on the calendar day `YYYY-MM-DD`. Verified with Intl, so DST is exact. */
export function gymMidnight(day) {
  for (const off of ['-08:00', '-07:00']) {
    const ms = Date.parse(`${day}T00:00:00${off}`);
    if (!Number.isFinite(ms)) continue;
    const p = gymParts(ms);
    if (`${p.year}-${p.month}-${p.day}` === day && p.hour === '00' && p.minute === '00' && p.second === '00') return ms;
  }
  throw new Error(`no Pacific midnight for ${day}`);
}

/** The next Pacific midnight strictly after `now`. An instant that is itself midnight waits until the following one. */
export function nextGymMidnight(now) { return gymMidnight(nextDate(gymDay(now))); }

/** When a bug last stamped at `lastAt` may train again: 0 when it never has (or the stamp is junk). */
/** `short`: creatine was in it for that workout (or went in after), so it unlocks at lastAt+12h or midnight PT, whichever is sooner. */
export const gymReadyAt = (lastAt, short = false) => {
  const at = Number(lastAt);
  if (!Number.isFinite(at) || at <= 0) return 0;
  const midnight = nextGymMidnight(at);
  return short ? Math.min(at + CREATINE_MS, midnight) : midnight;
};
export const SLOWEST = 0.4;             // a mine guide never drops below this share of its pace

/**
 * The paths. Needs deltas apply to the bug's Fed / Mood meters; `fit` adds to Training, `roid` to Juice and `energy`
 * to Energy (a path that costs more than the bug has left is refused). XP is before fading by level (as care XP is). Cooldowns run per path, on the wall clock.
 */
export const PATHS = {
  clean: { name: 'Cardio & Drills', blurb: 'Laps of the water trough. Honest work.', cooldownMs: 30 * 60e3, cost: 0, xp: 9,
    fit: 0.01, needs: { mood: 6, hunger: -4 }, energy: -15 },
  spar: { name: 'Sparring Pit', blurb: 'Three rounds with a lesser bug from the woodpile.', cooldownMs: 45 * 60e3, cost: 0,
    needs: { hunger: -8 }, sharpOdds: 60, energy: -30,
    sharp: { xp: 14, fit: 0.02, needs: { mood: -2 } },  // a sharp bout
    rough: { xp: 8, fit: 0.01, needs: { mood: -6 } } }, // a rough scrap
  overwork: { name: 'Double Shift', blurb: 'Past the safe limit. The coach is not licensed.', cooldownMs: 15 * 60e3, cost: 0, xp: 12,
    fit: 0.035, needs: { mood: -20, hunger: -12 }, energy: -50 },
  roids: { name: 'Back-Alley Roids', blurb: 'A vial from a man behind the feed shed. Do not ask what is in it.', cooldownMs: 60 * 60e3, cost: 250, xp: 0,
    needs: { mood: -40 }, roid: 40 },
  cooldown: { name: 'Cool Down & Stretch', blurb: 'Ice bath, long stretch, a talk about feelings.', cooldownMs: 30 * 60e3, cost: 0, xp: 0,
    needs: { mood: 4 }, roid: -20, energy: 30 },
};
export const PATH_IDS = Object.keys(PATHS);

/**
 * The XP one path pays a bug of `level`, exactly as the Barn awards it (Barn.train): the path's XP, +50% with the
 * Breathing Mask on (rounded), then faded by level (`fadedXp`, whole through level 5, a sixth from level 10).
 * Sparring returns { rough, sharp }. The Gym's workout cards read this, so what they list is what the bug gets.
 */
export function workoutXp(path, level = 1, mask = false) {
  const p = PATHS[path];
  if (!p) return 0;
  const paid = (base) => {
    let xp = base || 0;
    if (mask && (xp > 0 || path === 'clean')) xp = Math.round(xp * GEAR.mask.xpMult);
    return xp > 0 ? fadedXp(xp, level) : 0;
  };
  if (path === 'spar') return { rough: paid(p.rough.xp), sharp: paid(p.sharp.xp) };
  return paid(p.xp);
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
/** Wall-clock ms until `path` can be used again: none for a path never used. */
const coolLeft = (gym, path, now) => { const at = Number(gym?.cool?.[path]); return Number.isFinite(at) && at > 0 ? Math.max(0, at + PATHS[path].cooldownMs - now) : 0; };

const DAY = 86400e3;
/** Training at `now`: what is stored, less a point a day once it has gone FIT_GRACE_DAYS without a real workout. No stamp, no fade. */
function fitAt(g, now) {
  const fit = clamp(num(g.fit), 0, FIT_CAP), last = num(g.fitAt);
  if (!(fit > 0) || !(last > 0)) return { fit, fadeIn: null, floor: fit };
  const floor = Math.min(fit, Math.max(fit, clamp(num(g.fitBest), 0, FIT_CAP)) * FIT_FLOOR);
  const idle = (num(now) - last) / DAY - FIT_GRACE_DAYS;
  return { fit: Math.max(floor, fit - Math.max(0, idle) * FIT_FADE_PER_DAY), fadeIn: idle < 0 ? Math.round(-idle * DAY) : 0, floor };
}

/** The bug's gym loads at `now`, with the hourly fade and refill applied. A bug with no `gym` is clean, untrained and rested. */
export function gymAt(gym, now) {
  const g = gym && typeof gym === 'object' ? gym : {};
  const from = num(g.at || now), plain = Math.max(0, (num(now) - from) / 3600e3);
  // GLP-1 doubles the Juice fade for the hours it was on the bug (from the last session to now, or to when it ran out)
  const glp = Math.max(0, Math.min(num(now), num(g.gear?.glp1)) - from) / 3600e3;
  return {
    fit: fitAt(g, now).fit,
    roid: clamp(num(g.roid) - DECAY_PER_HOUR.roid * (plain + glp * (GEAR.glp1.fadeMult - 1)), 0, 100),
    energy: clamp((g.energy == null ? 100 : num(g.energy)) + ENERGY_PER_HOUR * plain, 0, 100),
  };
}

/** What the loads add up to: combat power, how a tired bug drags, how a juiced one balks, and its roid rage chance. */
export function gymEffects({ fit = 0, roid = 0, energy = 100 } = {}, on = {}) {
  const power = clamp(fit + roid * ROID_POWER, 0, POWER_CAP);
  const bulk = clamp(roid * ROID_BULK + (on.glp1 ? GEAR.glp1.bulk : 0), 0, 100 * ROID_BULK);
  const tired = clamp((TIRED_BELOW - energy) / TIRED_BELOW, 0, 1); // 0 rested .. 1 spent
  const mineSpeed = Math.round((1 - tired * (1 - SLOWEST)) * 100) / 100;
  const slow = Math.round(tired * TIRED_SLOW * 1000) / 1000; // off the mark in a fight: this much less Speed
  const balk = Math.round(clamp(roid * BALK_PER_ROID, 0, 1) * 100) / 100; // a guide's chance, each check, of stopping dead
  const rage = Math.round(clamp(roid * RAGE_PER_ROID, 0, RAGE_CAP) * 100) / 100;
  const flex = Math.round(clamp(roid * FLEX_PER_ROID, 0, 1) * 1000) / 1000; // a wasted turn in a fight
  return { power: Math.round(power * 1000) / 1000, bulk: Math.round(bulk * 1000) / 1000, mineSpeed, rage, balk, flex, slow };
}

/** Everything a page shows about one bug's gym record. `fade`: when Training starts to slip (ms, 0 = slipping now) and where it stops. */
export function gymView(gym, now) {
  const on = gearOn(gym, now), at = gymAt(gym, now), fx = gymEffects(at, on), f = fitAt(gym && typeof gym === 'object' ? gym : {}, now);
  const cool = Object.fromEntries(PATH_IDS.map((id) => [id, coolLeft(gym, id, now)]));
  const r3 = (v) => Math.round(v * 1000) / 1000;
  return { fit: r3(at.fit), roid: Math.round(at.roid), energy: Math.round(at.energy), ...fx, juiced: at.roid >= 1, tired: at.energy < TIRED_BELOW, cool,
    ...(f.fadeIn != null && at.fit > f.floor ? { fade: { in: f.fadeIn, floor: r3(f.floor) } } : {}),
    sessions: num(gym?.sessions), last: gym?.last || null, gear: on };
}

/** What a fighter snapshot carries into the ring (engine/bout.js reads it): nothing at all for an untrained bug. */
export function gymFighter(gym, now) {
  if (!gym) return {};
  const fx = gymEffects(gymAt(gym, now), gearOn(gym, now));
  return { ...(fx.power ? { gym: fx.power } : {}), ...(fx.bulk ? { bulk: fx.bulk } : {}), ...(fx.slow ? { slow: fx.slow } : {}), ...(fx.flex ? { flex: fx.flex } : {}) };
}

/**
 * One session. `needs` are the bug's meters now; `roll(n)` picks 0..n-1 (sparring only). Returns the new `gym`, the
 * deltas for each meter, XP before fading, and how it went. Refusals throw `Error` with a player-facing message.
 */
export function trainStep(path, { gym, needs, now, roll = () => 0 }) {
  const p = PATHS[path];
  if (!p) throw new Error('The gym does not have that machine.');
  const at = gymAt(gym, now), on = gearOn(gym, now);
  const left = coolLeft(gym, path, now);
  if (left > 0) throw Object.assign(new Error(`${p.name} is still recovering. Give it ${Math.ceil(left / 60e3)} min.`), { status: 429 });
  if (path !== 'cooldown' && path !== 'roids' && needs.hunger < HUNGER_FLOOR) throw new Error('Too hungry to lift. Feed it first.');
  if (path === 'roids' && at.roid >= 100) throw new Error('There is no room left in it for more juice.');
  if (path === 'cooldown' && at.roid < 1 && at.energy >= 100) throw new Error('Nothing to cool down from. It is as calm as a bug gets.');
  const helped = [], help = (id, what) => helped.push({ id, name: GEAR[id].name, emoji: GEAR[id].emoji, what });
  let outcome = null, xp = p.xp, fit = p.fit || 0, needsDelta = { ...p.needs }, roid = p.roid || 0, energy = p.energy || 0;
  if (path === 'spar') {
    const odds = on.salts ? GEAR.salts.sharpOdds : p.sharpOdds;
    outcome = roll(100) < odds ? 'sharp' : 'rough';
    if (on.salts) help('salts', `${odds}% odds of a sharp bout`);
    const o = p[outcome]; xp = o.xp; fit = o.fit;
    for (const [k, v] of Object.entries(o.needs)) needsDelta[k] = (needsDelta[k] || 0) + v;
  }
  if (on.mask && path === 'clean') { fit += GEAR.mask.cardioFit; }
  if (on.prework && fit > 0) { fit *= GEAR.prework.fitMult; help('prework', `+${Math.round((GEAR.prework.fitMult - 1) * 100)}% power gain`); }
  if (on.mask && (xp > 0 || path === 'clean')) { xp = Math.round(xp * GEAR.mask.xpMult); help('mask', path === 'clean' ? `+50% XP, +${GEAR.mask.cardioFit * 100}% power` : '+50% XP'); }
  if (on.brace && path === 'overwork') { energy = GEAR.brace.overworkEnergy; help('brace', `${-energy} Energy, not ${-p.energy}`); }
  if (on.sweatband && path === 'cooldown') { roid = Math.round(roid * GEAR.sweatband.flush); energy = Math.round(energy * GEAR.sweatband.flush); help('sweatband', '+50% flush and Energy'); }
  if (energy < 0 && at.energy < -energy) throw new Error(`Too tired for ${p.name}: it takes ${-energy} Energy and it has ${Math.floor(at.energy)}. It is lying under the bench, staring at the ceiling.`);
  if (on.banana && path !== 'roids' && (needsDelta.mood || 0) < 0) { needsDelta.mood = Math.round(needsDelta.mood * GEAR.banana.moodKeep); help('banana', 'half the mood loss'); }
  if (on.glp1) { needsDelta.mood = (needsDelta.mood || 0) + GEAR.glp1.sulk; help('glp1', `sulks: ${GEAR.glp1.sulk} mood`); }
  const next = { fit: clamp(at.fit + fit, 0, FIT_CAP), roid: clamp(at.roid + roid, 0, 100), energy: clamp(at.energy + energy, 0, 100) };
  // A real workout banks Training as it stands and restarts its clock. The vial and the ice bath leave the stored
  // Training and its clock alone, so the fade is still counted once, from the last real workout.
  const kept = fit > 0 ? { fitAt: now, fitBest: Math.max(next.fit, clamp(num(gym?.fitBest), 0, FIT_CAP)) }
    : { fit: clamp(num(gym?.fit), 0, FIT_CAP), ...(gym?.fitAt ? { fitAt: gym.fitAt } : {}), ...(gym?.fitBest ? { fitBest: gym.fitBest } : {}) };
  const after = {}, delta = {};
  for (const k of ['hunger', 'mood']) { after[k] = clamp(num(needs[k]) + (needsDelta[k] || 0), 0, 100); delta[k] = Math.round(after[k] - num(needs[k])); }
  const before = gymEffects(at, on), now2 = gymEffects(next, on);
  return {
    gym: { ...next, ...kept, at: now, cool: { ...(gym?.cool || {}), [path]: now }, sessions: num(gym?.sessions) + 1, last: { path, at: now, ...(outcome ? { outcome } : {}) }, ...(gym?.gear ? { gear: gym.gear } : {}) },
    needs: after, delta: { ...delta, energy: Math.round(next.energy - at.energy) }, xp, cost: p.cost, outcome, helped,
    change: { power: Math.round((now2.power - before.power) * 1000) / 1000, rage: Math.round((now2.rage - before.rage) * 100) / 100, mineSpeed: Math.round((now2.mineSpeed - before.mineSpeed) * 100) / 100 },
  };
}
