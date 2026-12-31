// The Barn: a few stalls of eggs and bugs per account, raised in real time. One of them is the partner (doc.pens):
// the bug beside its owner in the mine and the terrarium. The rest wait in stalls (doc.bench), on the same clock as
// the partner: only GFR Farms stops it. The server decides everything:
// whether a mine shift has an egg (mines.js), which creature is inside (rolled at pickup, hidden until it hatches),
// when it hatches, how its needs decay, and its level. Bouts stake play money; bugs change hands only at the trading post (server/trades.js).
// v33: residents are real bugs (engine/bugs.js); old hybrid rows are migrated once, quietly, on load.
// v33: bugs can die of neglect, tamagotchi-style, but only slowly: STARVE_MS (21 days) after the last feed (or the
// end of an automatic feeder's run). Warnings start at 7 days. Death is computed from stored times, never a timer,
// so a server restart can't cause or skip one. A dead bug occupies its stall until its gravestone is laid to rest.
import crypto from 'node:crypto';
import { GameError } from './engine/game.js';
import { ROSTER, BY_ID, givenName, levelFor, rawLevel, xpFor, formOf, STAGE_CAPS, LEVEL_CAP, EVOLVE_FROM, EVOLVE_BY, MECH_FROM, MECH_BY } from './engine/creatures.js';
import { Fights, FIGHT } from './fights.js';
import { movesFor, battleFor, LOADOUT_MAX, combatStats, effectiveStats, archetypeOf, traitFor, STANCES, riskFor, fadedXp, fightXp } from './engine/bug-combat.js';
import { QUIRKS, MAN_QUIRKS } from './engine/bout.js';
import { line } from './engine/bout.js';
import { rarityOf, typeOf, LEGENDARY, RARE_RARITY, LIVE_TYPES, BOUNTY_TYPES, isValleySpecies, fossilKindOf, EXTINCT_IDS, isRarePlus } from './engine/bug-types.js';
import { mineDay } from './engine/daily-maze.js';
import { isSteeze, isSteezeEvolved, STEEZE_EVO_LEVEL, STEEZE_EVO_NAME, STEEZE_STUCK } from './engine/steeze.js';
import { cents } from './accounts.js';
import { PATHS, GEAR, CREATINE_MS, GUIDE_ENERGY, gymAt, gymEffects, gymView, gymFighter, trainStep, workoutXp, gymReadyAt, gearOn } from './engine/gym.js';
import { varietyFor, cleanVariety } from './engine/variety.js';
import { SHINY_ODDS, isShinySeed } from './engine/shiny.js';
import { BUG_NICKNAMES } from './engine/bug-nicknames.js';
import { PRE_NICKNAME_NAMES, isCuratedNickname } from './engine/bug-scientific-names.js';
import { TAUNTS } from './engine/taunts.js';
import { chimeraTint, chimeraPublic } from './engine/chimera.js';
import { TONIC_DAILY_MAX, cannotTonicDonor, cannotTonicTarget, tonicPreview } from './engine/tonic.js';
import { shaftQuote, checkOffering, checkRefusal } from './valley/offering.js';
import { requireGraduatedForTransfer } from './greenhorn.js';
import { denverDay } from './admin/report.js';

export const MAX_RATED_PAIR_BOUTS_PER_DAY = 5;

export const EGG_CHANCE = 100000; // out of 100,000 shifts (100%) with an empty barn
export const STALLS = 3;                        // every barn starts with room for three
export const STALL_COSTS = [1500, 2000, 2000]; // the fourth, fifth and sixth stall (v149: the last two were $4,000 and $10,000)
export const ACTIVE_MAX = 6;                    // never more than six bugs in the barn's stalls (STALLS + every STALL_COSTS)
// GFR Farms: as many bugs as you like, out past the tailings pond. A bug there is frozen in time: no XP, no hunger,
// mood or cleanliness lost, no sickness, no death, and no fights, gym or mine shifts until it comes back to a stall.
// Anything a barn gains with every stall full goes there (placeNewBug); the barn swaps bugs in and out (farm.js routes).
export const FARM_NAME = 'GFR Farms';
export const FARM_SPECIES_CAP = 3;
export { TONIC_DAILY_MAX };
/** The line the mine and the circuit show after a jar holds. `farm`: the catch itself went to the farm. `bumped`: the name of the stall bug STEEZE sent there instead. */
export function jarCatchLine(caught, { farm = false, bumped = null, replaced = null, duplicate = false } = {}) {
  if (replaced) {
    return farm
      ? `In the jar. ${caught} is off to ${FARM_NAME}, and ${replaced} was let go.`
      : `In the jar. ${caught} takes a stall, and ${replaced} was let go.`;
  }
  if (farm && duplicate) return `In the jar. You already keep one in the barn, so ${caught} is off to ${FARM_NAME}.`;
  if (farm) return `In the jar. Every stall is taken, so ${caught} is off to ${FARM_NAME}.`;
  if (bumped) return `In the jar. ${caught} has a stall waiting. ${bumped} is off to ${FARM_NAME}.`;
  return `In the jar. ${caught} has a stall waiting.`;
}
export const isHeesheeHeld = (pen) => !!(pen && (pen.heesheeHeld || pen.heesheeHeldAt)); // taken by the Heeshee; still in the barn, just away
/** Shown whenever a lost bug would start or join a fight. */
export const HEESHEE_NO_BATTLE = "You can't battle a bug, your bug is lost.";
/** Barn and clock-in: the other bugs will not go down until this one is back. */
export function heesheeAfraidLine(name, { short = false } = {}) {
  const head = `Your bugs won't go near the mines. ${name || 'Your bug'} is still missing down there.`;
  return short ? head : `${head} Go down alone and finish the shift with acid to bring it home.`;
}
/** Stolen on the live shift, or held on the barn row. Either flag is enough. */
export function bugLostToHeeshee(barn, playerId, mines = barn?.mines) {
  if (!playerId || !barn) return false;
  if (typeof barn.heesheeHoldOf === 'function' ? barn.heesheeHoldOf(playerId) : null) return true;
  if ((typeof barn.heesheeHolds === 'function' ? barn.heesheeHolds(playerId) : [])?.length) return true;
  const cur = mines?.doc?.active?.[playerId];
  return !!(cur && !cur.settlement && cur.heesheeStolen);
}

// The Foreman's bounty: he wants one type of bug each mine day (Mountain time), the same for everyone and every type in
// turn, and buys one daily bonus bug a player a day, a little over Tupperware cost ($250 at 60% a throw). He also keeps
// an always-open standing buyout for any spare modern Common, Uncommon, or Rare. Legendaries are never for sale.
export const BOUNTY = { 1: 300, 2: 400, 3: 550 };
export const STANDING_BOUNTY = { 1: 150, 2: 250, 3: 5000 };
export const RARE_BOUNTY = STANDING_BOUNTY[3];
export const bountyType = (now) => BOUNTY_TYPES[(Date.parse(mineDay(now)) / (24 * 3600e3)) % BOUNTY_TYPES.length];
const STRAYS_KEPT = 50;                         // released bugs loose in the mines at once; the oldest wander off for good
/** What names one bug among its owner's: when its egg was picked up (rows from before stalls: when it hatched). */
export const idOf = (pen) => pen.eggAt || pen.bornAt;
/** The Bugdex entries a kept bug stands for: itself as hatched and every stage it has evolved through. An egg is still a secret. */
const formsOf = (pen) => (pen.stage === 'egg' ? [] : isSteeze(pen.species) ? Array.from({ length: Math.min(2, (pen.evo || 0) + 1) }, (_, evo) => formOf(pen.species, evo)) : Array.from({ length: (pen.evo || 0) + 1 }, (_, evo) => formOf(pen.species, evo)));
export const KILL_PROMPT_TTL_MS = 5 * 60e3;
const idOk = (v) => v === undefined || Number.isFinite(v);
export const DEFAULT_INCUBATE_MS = 3 * 24 * 3600e3;
export const AMBER_INCUBATE_MS = 5 * 24 * 3600e3;
export const STONE_INCUBATE_MS = 6 * 24 * 3600e3;
export const FOSSIL_WARM_SHAVE_MS = 2 * 3600e3;
export const FOSSIL_ACID_SHAVE_MS = 4 * 3600e3;
// Needs decay gently: from full to empty in about a week (hunger, v33: was 2 days) and 2.5 days (mood).
// Hunger is only the gauge; what kills is time since the last feed (STARVE_MS), not the gauge at zero.
export const DECAY_PER_HOUR = { hunger: 0.6, mood: 1.6 };
const DAY = 24 * 3600e3;
export const STARVE_MS = 21 * DAY;     // no food at all for three weeks
export const WARN_MS = [7 * DAY, 14 * DAY, 18 * DAY]; // hungry, weak, critical
export const MIN_LIFE_MS = 7 * DAY;    // belt and braces: never dies in its first week, whatever the clocks say
const STEEZE_POLITICS_COOL_MS = 40 * 60e3;
export const CARE = {
  feed: { stat: 'hunger', gain: 35, cooldownMs: 20 * 60e3, word: 'fed' },
  play: { stat: 'mood', gain: 30, cooldownMs: 20 * 60e3, word: 'played with' },
};
export const CARE_XP = 14;  // per care action (raised from 9 when Clean was retired so Feed + Play pay ~the same total XP)
export const DAY_XP = 8;    // per full day since hatching, while it's not neglected
export const BOOST_XP = 5;   // a mister or heat lamp (no longer sold; ones already held still work): half a care action
export const FEEDER_DAY_XP = 9; // per full day an automatic feeder covers: one feed's worth, so paying for it still levels the bug
export const BOUT_LEVEL = 1; // any hatched bug: they could already fight in the mine
export const BOUT_XP = 15;
export const BOUT_WIN_XP = 8; // on top, for the winner of an even fight; an underdog's win pays up to 18, a favourite's as little as 2 (upsetXp)
export const FIND_XP = 1;      // each acid pool a guide bug leads its miner to. ponytail: uncapped (pool travel time is the brake); cap it if someone farms shifts
export const BOUT_OPEN_MS = 60 * 60e3;
export const MAX_BOUT_STAKE = 10000;
export const BOUT_STAKE_STEP = 10; // a named stake is $0, $10, $20…: never cents
// Both mine bugs that fight to a verdict earn BATTLE_XP; the winner gets a bonus scaled by the line.
export const BATTLE_XP = 15;
export const WIN_BONUS_XP = 22;
export const RECOVER_MS = 60 * 60e3;
export const FAST_HEAL_COST = 50;
export const RARE_FAST_HEAL_COST = 100;
export const RARE_HUNGER_MULT = 2;
export const PARTY_RARE_MAX = 1;
export const healCostOf = (species) => (isRarePlus(species) ? RARE_FAST_HEAL_COST : FAST_HEAL_COST);
export const hungerMultOf = (species) => (!isSteeze(species) && isRarePlus(species) ? RARE_HUNGER_MULT : 1);
function capPartyRares(pens, maxCount = SQUAD_MAX) {
  const out = [], seen = new Set();
  let rares = 0;
  for (const pen of pens) {
    if (!pen || seen.has(pen)) continue;
    if (isRarePlus(pen.species)) {
      if (rares >= PARTY_RARE_MAX) continue;
      rares++;
    }
    seen.add(pen);
    out.push(pen);
    if (out.length >= maxCount) break;
  }
  return out;
}
export const STALL_HEAL_PER_HOUR = 10; // % max HP recovered per real hour while resting in a stall
export const STALL_HEAL_FED_BONUS = 2; // double speed (20%/hr) while Fed >= STALL_HEAL_FED_MIN
export const STALL_HEAL_FED_MIN = 70;  // matches moodWord's 'thriving' threshold
export { EVOLVE_FROM, EVOLVE_BY, MECH_FROM, MECH_BY };
// Evolution. A partner whose XP has reached EVOLVE_FROM may find purple acid on a mine shift: one shift in four at
// first, certain by EVOLVE_BY. It comes home sick, and the Bug Center visit that follows rebuilds it for BILL_SHARE of
// its owner's cash. One rebuild in BOTCH_ODDS goes wrong: the bug still evolves, with one of the QUIRKS (engine/bout.js) for good.
export const BILL_SHARE = 0.5, BOTCH_ODDS = 15;
// The second evolution. A stage two partner with the XP for MECH_FROM may leave a mine shift with the specialist:
// one shift in four at first, certain by MECH_BY. It is gone until its owner claims it at the Bug Center, where the
// rebuild costs one of their other bugs for parts (or BILL_SHARE of their cash if they keep no other). Same odds of a botch.
const RANGES = [[EVOLVE_FROM, EVOLVE_BY], [MECH_FROM, MECH_BY]];
const capOf = (pen) => isSteeze(pen.species) ? LEVEL_CAP : (STAGE_CAPS[pen.evo || 0] ?? STAGE_CAPS[0]);
// A one-time recap for the first Stage II rebuild, which ran from a stale heal tab and skipped the specialist's
// panels. Matched only on this Empusa: no barn.json edit is required on deploy, and nobody else is offered the news.
export const EVO_NEWS_PLAYER = '9dbf29cf-9704-44e7-bdf3-b6d5cd241853';
export const EVO_NEWS_AT = 1795475094187;
export const EVO_NEWS_BILL = { had: 10853.56, took: 5426.78, left: 5426.78 };
const EVO_NEWS_LEVELS = { levelBefore: 9, levelAfter: 10 };
// Any evolution since this moment that its owner has not seen through to the reveal gets a one-time note:
// "X evolved! New form added to your Bugdex." (Nov 30 00:00 MST, so last night's rebuilds are announced too.)
export const EVO_NEWS_SINCE = Date.parse('2026-11-30T07:00:00Z');
/** What the specialist would take from this much cash: BILL_SHARE, rounded down to the cent. evolve() and rebuild() bill exactly this. */
export const billOf = (bankroll) => { const had = cents(bankroll); const took = Math.floor(had * 100 * BILL_SHARE) / 100; return { had, took, left: cents(had - took) }; };
export const purpleChance = (xp, stage = 0, species) => {
  if (isSteeze(species)) return 0;
  return Math.max(0, Math.min(1, (rawLevel(xp) - RANGES[stage][0] + 1) / (RANGES[stage][1] - RANGES[stage][0] + 1)));
};
/** Health in percent. A fight's damage stays on the bug (`pen.healthLeft`, kept by Barn.keepHealth) until the Bug Center
 *  or a heal item (catalog/bug.js) puts it back; a knockout is 0. Nothing saved is full. The old `health` field some
 *  standing bugs still carry from before is ignored on purpose: that damage was forgiven long ago. */
export function healthOf(pen) {
  if (!pen || pen.faintedAt) return 0;
  const h = Number(pen.healthLeft);
  return Number.isFinite(h) && h < 100 ? Math.max(1, Math.round(h)) : 100;
}
export const SNUB_MS = 7 * 86400e3; // a lapsed Grudge Match is brought up for a week
export const HERE_MS = 20e3; // the Barn page looks every 5 s while it is open
export const CHALLENGE_OPEN_MS = 24 * 3600e3; // a challenge waits a day: nothing is held, so it can afford to
export const NUDGE_MS = 20e3; // a friend has picked: this long to notice before "Ada is waiting on your pick" goes out
export const CHALLENGE_HOLD_MS = 5 * 60e3; // an accepted player challenge waits this long for the challenger before the AI takes their corner
export const SQUAD_MAX = 3; // bugs a side for a player challenge

/** Whole-dollar stakes as $100, otherwise two decimals. */
export const stakeText = (n) => {
  const v = cents(n);
  return `$${v % 1 ? v.toFixed(2) : String(Math.round(v))}`;
};

/**
 * Turn a ready() error about `rival` into a third-person line for the player who is accepting.
 * Never uses "your" to mean the other owner.
 */
export function rivalBusyMessage(rival, error, { opponent } = {}) {
  const name = rival?.name || 'Someone';
  const msg = error?.message || '';
  if (msg === 'One of your bugs is in the ring right now.') {
    return opponent ? `${name} is already in a fight with ${opponent}.` : `${name} is already in a fight.`;
  }
  const fainted = /^(.+) fainted\./.exec(msg);
  if (fainted) return `${name}'s ${fainted[1]} fainted — they need the Bug Center first.`;
  if (msg === HEESHEE_NO_BATTLE) return `${name}'s bug is with the Heeshee Mazode.`;
  if (msg.includes('It is resting. For good')) return `${name}'s bug is gone.`;
  if (msg.includes('Eggs do not fight')) return `${name}'s bug has not hatched yet.`;
  if (msg.includes('Bouts open at level') || msg.includes('too young')) return `${name}'s bug is too young to fight.`;
  if (msg.includes('barn is empty')) return `${name} has no bug to fight.`;
  return `${name}'s bug is not ready.`;
}

export const FIGHT_LOG = 20;                  // recent fights anyone can watch
const RING_KINDS = ['barn', 'circuit'];        // fights the Barn page follows live (the circuit's are played from its tab)
const STATS = ['hunger', 'mood'];
const LEGACY_ORDINALS = ['', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const roman = (n) => (n <= 10 ? LEGACY_ORDINALS[n - 1] : String(n));

function isLegacyBugName(bug, name, count) {
  const genus = bug.sci.split(' ')[0];
  if (name === genus) return count >= 1;
  if (!name.startsWith(genus + ' ')) return false;

  const [, suffix = '', collision] = name.slice(genus.length + 1).match(/^([IVX]+|[1-9]\d*)(?:-(0|[1-9]\d{0,2}))?$/) || [];
  const romanIndex = LEGACY_ORDINALS.indexOf(suffix);
  const ordinal = romanIndex > 0 ? romanIndex + 1 : Number(suffix);
  const canonical = ordinal <= LEGACY_ORDINALS.length ? LEGACY_ORDINALS[ordinal - 1] : String(ordinal);
  return suffix === canonical && ordinal >= 2 && ordinal <= count + Number(collision !== undefined);
}

function reserveNickname(playerId, bug, names) {
  const choices = BUG_NICKNAMES[bug.id] || [bug.sci.split(' ')[0]];
  const available = (name) => !Object.hasOwn(names, name.toLowerCase());
  let name = choices.find(available);
  for (let n = 2; !name; n++) {
    const numbered = choices[0] + ' ' + n;
    if (available(numbered)) name = numbered;
  }
  names[name.toLowerCase()] = playerId;
  return name;
}

/** How many trainers the leaderboard highlight names (the champion, plus up to two runners-up). */
export const BUG_TRAINER_TOP = 3;

/** A living hatched bug's standing: displayed level first (the same level combat uses), then XP, then wins. */
export function strengthOf(pen) {
  if (!pen || pen.stage !== 'creature') return null;
  const xp = Math.max(0, Number(pen.xp) || 0);
  const rec = pen.record || {};
  return {
    name: givenName(pen.species, pen.name, pen.evo),
    species: pen.species || '',
    speciesName: BY_ID[pen.species]?.name || pen.species || '',
    level: levelFor(xp, pen.cap),
    xp,
    record: { w: Math.max(0, Number(rec.w) || 0), l: Math.max(0, Number(rec.l) || 0), d: Math.max(0, Number(rec.d) || 0) },
  };
}

export function compareTrainerBugs(a, b) {
  if (!a || !b) return 0;
  return (b.level - a.level) || (b.xp - a.xp) || (b.record.w - a.record.w)
    || (a.name || '').localeCompare(b.name || '') || (a.species || '').localeCompare(b.species || '');
}

/** Strongest living hatched bug per eligible trainer, best first. Eggs, graves and hidden players do not count. */
export function strongestTrainers(barn, { players = barn?.store?.players, limit = BUG_TRAINER_TOP, eligible } = {}) {
  const rows = [];
  for (const p of Object.values(players || {})) {
    if (!p || p.hidden) continue;
    if (eligible && !eligible(p)) continue;
    let best = null;
    for (const pen of (barn?.bugs?.(p.id) || [])) {
      const s = strengthOf(pen);
      if (s && (!best || compareTrainerBugs(best, s) > 0)) best = s;
    }
    if (best) rows.push({ id: p.id, name: p.name, picture: p.google?.picture || null, player: p, bug: best });
  }
  rows.sort((a, b) => compareTrainerBugs(a.bug, b.bug) || (a.name || '').localeCompare(b.name || '') || String(a.id).localeCompare(String(b.id)));
  return rows.slice(0, Math.max(0, Number(limit) || 0));
}

export class Barn {
  constructor({ store, accounts, now, incubateMs, eggInt, evoInt, gymInt, shinyInt = null, forceEgg = false, startXp = 0, starveMs, fights } = {}) {
    // starveMs: dev/e2e only (BARN_TEST_STARVE_MS), shrinks the whole neglect timeline proportionally
    this.starveMs = Number(starveMs) > 0 ? Number(starveMs) : STARVE_MS; this.k = this.starveMs / STARVE_MS;
    this.seenAt = new Map(); // playerId -> when their Barn page last looked (GET /api/barn?seen=1). Memory only, never saved.
    this.store = store; this.accounts = accounts; this.now = now; this.forceEgg = !!forceEgg; this.startXp = Math.max(0, Number(startXp) || 0);
    this.incubateMs = Number(incubateMs) > 0 ? Number(incubateMs) : DEFAULT_INCUBATE_MS;
    this.eggInt = eggInt || ((n) => crypto.randomInt(n)); // its own random source: never the mine's pay or vein ones
    this.evoInt = evoInt || ((n) => crypto.randomInt(n)); // evolution's own source, for the same reason
    this.gymInt = gymInt || ((n) => crypto.randomInt(n)); // the sparring pit's
    this.shinyInt = shinyInt;
    this.doc = store.loadDoc('barn', { pens: {}, names: {}, count: {} });
    this.doc.pens ||= {}; this.doc.names ||= {}; this.doc.count ||= {}; this.doc.graves ||= {};
    this.doc.challenges ||= []; this.doc.playerChallenges ||= []; this.doc.snubs ||= []; this.doc.parties ||= {}; this.doc.fights ||= []; this.doc.bench ||= {}; this.doc.stalls ||= {}; this.doc.dex ||= {}; this.doc.farm ||= {}; this.doc.bounty ||= {}; this.doc.chimera ||= {}; this.doc.pendingKills ||= {}; this.doc.killNotices ||= {};
    this.fights = fights || new Fights({ now }); // the mine shares this one (server/app.js)
    this.fights.onWaiting = (fight, side) => this.waitingOn(fight, side);
    let dirty = this.migrate() > 0;
    // The Bugdex. Every fight anywhere starts in `fights`, so that is where bugs are met, each in the form it fought in
    // (an evolved bug's stage is in its style); what the barn already knows (bugs kept, graves, the fights still on
    // the board) counts from before it existed.
    const fought = (fighters) => fighters.map((f) => formOf(f.species, f.style?.evo));
    this.fights.onStart = ({ players, fighters }) => { this.saw(players, fought(fighters)); };
    this.fights.onEnd = (fight) => this.keepHealth(fight); // winning no longer tops a bug back up
    for (const pid of new Set([...Object.keys(this.doc.pens), ...Object.keys(this.doc.bench), ...Object.keys(this.doc.graves), ...Object.keys(this.doc.farm)])) {
      dirty = this.saw(pid, [...this.bugs(pid).flatMap(formsOf), ...this.farmBugs(pid).flatMap(formsOf), ...(this.doc.graves[pid] || []).map((grave) => grave.species)]) || dirty;
    }
    for (const { sides } of this.doc.fights) dirty = this.saw(sides.map((side) => side.ownerId).filter((id) => store.players?.[id]), fought(sides.map((side) => side.fighter))) || dirty; // not an account since deleted
    if (dirty) this.save();
  }
  /**
   * These players have met these forms (`formOf`): kept one, been in a fight with one, or spotted one down the mine.
   * A species as hatched and each of its evolved stages are met separately. True when it is news. It only marks: a
   * fight's start is in the middle of committing its stakes, so the write is the caller's, or the fight's own ending.
   * ponytail: a restart before the barn is next saved forgets a meeting; the next boot gets it back if the fight
   * made the board.
   */
  saw(players, species) {
    let news = false; const now = this.now();
    for (const pid of [players].flat()) {
      if (!pid) continue;
      for (const id of [species].flat()) if (BY_ID[String(id).replace(/:[12]$/, '')] && !this.doc.dex[pid]?.[id]) { (this.doc.dex[pid] ||= {})[id] = now; news = true; }
    }
    return news;
  }
  /** v33: hybrid eggs and creatures become randomly chosen bugs. Level, XP, needs, record and cooldowns are kept;
   * the name follows the new species; the feeding clock restarts so nobody's bug is suddenly starving. */
  migrate() {
    let n = 0; const now = this.now();
    for (const [id, pen] of Object.entries(this.doc.pens)) {
      if (pen.stage === 'creature' && !pen.combatVersion) {
        pen.legacyAbilities = [1, 3, 5].filter((level) => levelFor(pen.xp, pen.cap) >= level).length;
        pen.combatVersion = 1; n++;
      }
      if (pen.stage === 'creature' && BY_ID[pen.species]?.fixedName && pen.name !== BY_ID[pen.species].name) {
        pen.name = BY_ID[pen.species].name; n++;
      }
      if (BY_ID[pen.species]) continue;
      const available = ROSTER.filter((b) => !isValleySpecies(b.id));
      const bug = available[this.eggInt(available.length)];
      pen.oldSpecies = pen.species; pen.species = bug.id; pen.migratedAt = now; n++;
      if (pen.stage === 'creature') {
        pen.name = this.newName(id, bug);
        pen.fedAt = Math.max(pen.fedAt || 0, now);
        delete pen.lastBout; // its replay names a species that no longer exists
      }
    }
    // Variety (engine/variety.js): every bug and egg gets its own look once, from its id, and keeps it from then on.
    // Nothing else on the pen changes, and the look is the one it would have been given anyway.
    for (const pen of [...Object.values(this.doc.pens), ...Object.values(this.doc.bench).flat()]) {
      if (!pen || !['egg', 'creature'].includes(pen.stage) || !BY_ID[pen.species] || !idOf(pen) || cleanVariety(pen.variety)) continue;
      pen.variety = varietyFor(idOf(pen), pen.species); n++;
    }
    // Update the cap before live bugs are read outside the Barn. Backfill Stage III donor species from the graveyard.
    for (const pid of new Set([...Object.keys(this.doc.pens), ...Object.keys(this.doc.bench), ...Object.keys(this.doc.farm || {})])) {
      const graves = this.doc.graves[pid] || [];
      for (const pen of [...(this.doc.pens[pid] ? [this.doc.pens[pid]] : []), ...(this.doc.bench[pid] || []), ...(this.doc.farm?.[pid] || [])]) {
        if (!pen || pen.stage !== 'creature') continue;
        const cap = capOf(pen);
        if (pen.cap !== cap) { pen.cap = cap; n++; }
        if (pen.evo !== 2 || !pen.parts || pen.donorSpecies) continue;
        const g = graves.find((entry) => entry.name === pen.parts && entry.parts === pen.name && entry.species);
        if (g) { pen.donorSpecies = g.species; n++; }
      }
    }
    if (!this.doc.curatedNamesMigrated) {
      // Old saves never marked player edits. Check the former generator's spelling, count, and registered owner.
      const { pens, bench, farm, names, count } = this.doc;
      const owners = new Set([...Object.keys(pens), ...Object.keys(bench), ...Object.keys(farm)]);
      for (const pid of owners) {
        for (const pen of [...this.bugs(pid), ...this.farmBugs(pid)]) {
          if (pen?.stage !== 'creature' || typeof pen.name !== 'string') continue;
          const bug = BY_ID[pen.species];
          const oldKey = pen.name.toLowerCase();
          if (!bug || bug.fixedName || names[oldKey] !== pid || !isLegacyBugName(bug, pen.name, Number(count[bug.id] || 0))) continue;
          pen.name = reserveNickname(pid, bug, names);
          delete names[oldKey];
        }
      }
      this.doc.curatedNamesMigrated = true;
      if (owners.size) n++;
    }
    if (!this.doc.scientificNamesMigrated) {
      // Undo #385's nicknames: every bug still answering to a curated nickname gets a scientific name again.
      // Bugs #385 renamed get back the exact scientific name they had before (while they still carry that nickname);
      // bugs named by #385 afterwards, or whose nickname was swapped, take the next free scientific name.
      // Names a player chose, fixed-name species, dead bugs and strays are left alone, and so is `count`.
      const { pens, bench, farm, names } = this.doc;
      const owners = new Set([...Object.keys(pens), ...Object.keys(bench), ...Object.keys(farm)]);
      const todo = [];
      for (const pid of owners) {
        for (const pen of [...this.bugs(pid), ...this.farmBugs(pid)]) {
          if (pen?.stage !== 'creature' || typeof pen.name !== 'string') continue;
          const bug = BY_ID[pen.species];
          if (!bug || bug.fixedName || names[pen.name.toLowerCase()] !== pid || !isCuratedNickname(bug, pen.name, BUG_NICKNAMES)) continue;
          todo.push({ pid, pen, bug });
        }
      }
      const free = (name) => !Object.hasOwn(names, name.toLowerCase());
      const later = [];
      for (const item of todo) { // pass 1: exact old names, so a fallback never takes a name another bug is owed
        const saved = PRE_NICKNAME_NAMES[`${item.pen.species}:${idOf(item.pen)}`];
        if (saved && saved[0].toLowerCase() === item.pen.name.toLowerCase() && free(saved[1])) this.restoreName(item, saved[1], names);
        else later.push(item);
      }
      for (const { pid, pen, bug } of later) { // pass 2: the lowest free "Genus", "Genus II", "Genus III", ...
        const genus = bug.sci.split(' ')[0];
        let n = 1, name = genus;
        while (!free(name)) name = `${genus} ${roman(++n)}`;
        this.restoreName({ pid, pen }, name, names);
      }
      this.doc.scientificNamesMigrated = true;
      if (todo.length) n++;
    }
    // Stalls once ran a bug's clock five times slower. Settle each stall bug's needs, feeds and day XP onto the wall
    // clock once, so it carries on from where it was and from now on drains as fast as the partner.
    if (!this.doc.stallClockMigrated) {
      const OLD_SLOW = 5;
      for (const pen of Object.values(this.doc.bench).flat()) {
        if (!pen?.benchedAt || pen.stage !== 'creature' || pen.diedAt) continue;
        const mult = hungerMultOf(pen.species);
        let starves = Math.max(pen.fedAt || pen.bornAt || 0, pen.feederUntil || 0) + this.starveMs / mult;
        if (starves > pen.benchedAt) starves = pen.benchedAt + (starves - pen.benchedAt) * OLD_SLOW;
        if (!isSteeze(pen.species) && now >= Math.max(starves, (pen.bornAt || 0) + MIN_LIFE_MS * this.k, (pen.migratedAt || 0) + MIN_LIFE_MS * this.k)) continue; // already dead
        const late = Math.max(0, now - pen.benchedAt) * (1 - 1 / OLD_SLOW);
        if (!late) continue;
        for (const st of STATS) if (pen.stats?.[st]) pen.stats[st].at += late;
        if (pen.fedAt) pen.fedAt += late;
        if (pen.dayXpAt) pen.dayXpAt += late;
        n++;
      }
      this.doc.stallClockMigrated = true;
      if (Object.keys(this.doc.bench).length) n++;
    }
    if (!this.doc.rareAppetiteMigrated) {
      const owners = new Set([...Object.keys(this.doc.pens), ...Object.keys(this.doc.bench)]);
      for (const pid of owners) {
        for (const pen of this.bugs(pid)) {
          if (!pen || pen.stage !== 'creature' || hungerMultOf(pen.species) <= 1) continue;
          const fed = Math.max(pen.fedAt || pen.bornAt || 0, pen.feederUntil || 0);
          let oldStarves = fed + this.starveMs;
          oldStarves = Math.max(oldStarves, (pen.bornAt || 0) + MIN_LIFE_MS * this.k, (pen.migratedAt || 0) + MIN_LIFE_MS * this.k);
          if (now >= oldStarves) continue;
          const minFed = now - (WARN_MS[0] * this.k) / hungerMultOf(pen.species);
          if (fed < minFed) { pen.fedAt = minFed; n++; }
        }
      }
      this.doc.rareAppetiteMigrated = true;
      if (owners.size) n++;
    }
    // GFR Farms: a barn with more bugs than stalls (never more than ACTIVE_MAX) keeps its partner and its best, the
    // rest go to the farm. Only bugs that can travel go (not an egg, a grave, a bug away or sick); nothing else changes.
    for (const pid of Object.keys(this.doc.bench)) {
      const over = this.bugs(pid).length - Math.min(ACTIVE_MAX, this.stalls(pid));
      if (over <= 0) continue;
      const now = this.now(), best = (pen) => [levelFor(pen.xp || 0, pen.cap), Math.max(pen.fedAt || 0, ...STATS.map((st) => pen.stats?.[st]?.at || 0))];
      const out = this.doc.bench[pid].filter((pen) => this.canTravel(pid, pen, { boot: true }))
        .sort((a, b) => { const [la, ca] = best(a), [lb, cb] = best(b); return la - lb || ca - cb; }).slice(0, over);
      if (!out.length) continue;
      this.doc.bench[pid] = this.doc.bench[pid].filter((pen) => !out.includes(pen));
      this.doc.farm[pid] = [...(this.doc.farm[pid] || []), ...out.map((pen) => this.freeze(pen, now))]; n += out.length;
    }
    return n;
  }
  /** The scientific-name migration's rename: swap the name-table entry, then the bug's name. */
  restoreName({ pid, pen }, name, names) {
    const oldKey = pen.name.toLowerCase();
    if (names[oldKey] === pid) delete names[oldKey];
    names[name.toLowerCase()] = pid;
    pen.name = name;
  }
  newName(playerId, bug, records = this.doc) {
    if (bug?.fixedName) {
      records.count[bug.id] = (records.count[bug.id] || 0) + 1;
      return bug.name;
    }
    const nick = bug.sci.split(' ')[0];
    const n = (records.count[bug.id] || 0) + 1;
    let name = `${nick} ${roman(n)}`.trim();
    while (records.names[name.toLowerCase()]) name = `${nick} ${roman(n + 1)}-${crypto.randomInt(1000)}`; // belt and braces
    records.count[bug.id] = n;
    records.names[name.toLowerCase()] = playerId;
    return name;
  }
  /** When it dies if nobody feeds it (ms epoch). Automatic feeder time counts as fed. STEEZE never does. Rares eat twice as fast. */
  deathAt(pen) {
    if (isSteeze(pen?.species)) return Number.POSITIVE_INFINITY;
    const mult = hungerMultOf(pen?.species);
    const fed = Math.max(pen.fedAt || pen.bornAt || 0, pen.feederUntil || 0);
    return Math.max(fed + this.starveMs / mult, (pen.bornAt || 0) + MIN_LIFE_MS * this.k, (pen.migratedAt || 0) + MIN_LIFE_MS * this.k);
  }
  starving(pen, now) { // 0 fine, 1 hungry, 2 weak, 3 critical
    if (isSteeze(pen?.species)) return 0;
    const mult = hungerMultOf(pen?.species);
    const since = now - Math.max(pen.fedAt || pen.bornAt || 0, pen.feederUntil || 0);
    return WARN_MS.filter((w) => since >= (w * this.k) / mult).length;
  }
  /** Wall-clock feeder duration for this bug (Rares eat twice as fast). */
  feederMsFor(pen, ms) { return Math.round(ms / hungerMultOf(pen?.species)); }
  /** Leaving a stall: its stall marks go; its needs carry on as they are. */
  unstall(pen) {
    if (!pen.benchedAt) return pen;
    const { benchedAt: _benchedAt, healthAt: _healthAt, ...out } = structuredClone(pen);
    return out;
  }
  save() { this.store.saveDoc('barn', this.doc); }
  /** Every bug a player keeps, partner first. */
  bugs(playerId) { const partner = this.doc.pens[playerId]; return [...(partner ? [partner] : []), ...(this.doc.bench[playerId] || [])]; }
  /** The bugs it keeps at GFR Farms, oldest arrival first. Frozen: never refreshed, never in a fight. */
  farmBugs(playerId) { return this.doc.farm?.[playerId] || []; }
  /** Off to the farm: its stall clock settled, then stopped where it is (`farmedAt`). */
  freeze(pen, now = this.now()) { const { benchedAt: _b, ...rest } = pen.benchedAt ? this.unstall(pen) : pen; return { ...rest, farmedAt: now }; }
  /** Back from the farm: every clock it has moves on by the time it was away, so it is exactly as it left. `stalled`: to a stall, not the partner's place. */
  thaw(pen, stalled, now = this.now()) {
    const late = Math.max(0, now - (pen.farmedAt || now)), { farmedAt: _f, healthAt: _ha, ...out } = structuredClone(pen);
    if (out.stage === 'egg') {
      out.hatchAt += late;
      if (out.hatchFloorAt) out.hatchFloorAt += late;
      if (out.warmedAt) out.warmedAt += late;
      return out;
    }
    for (const st of STATS) if (out.stats?.[st]) out.stats[st].at += late;
    for (const k of ['fedAt', 'dayXpAt', 'feederFrom', 'feederUntil']) if (out[k]) out[k] += late;
    if (out.gym?.fitAt) out.gym.fitAt += late; // Training does not fade at the farm
    return stalled ? { ...out, benchedAt: now, ...(Number(out.healthLeft) < 100 && !out.faintedAt ? { healthAt: now } : {}) } : out;
  }
  /** Whether this stall bug can go to the farm now: hatched and living, not the partner, not away, sick, fainted or in a bout. */
  canTravel(playerId, pen, { boot = false } = {}) {
    if (!pen || pen.stage !== 'creature' || pen === this.doc.pens[playerId] || isHeesheeHeld(pen) || pen.taken || pen.sick || pen.faintedAt) return false;
    if (this.now() >= this.deathAt(pen)) return false;
    if (boot) return true;
    return !this.fights.fightOf(playerId) && this.store.players?.[playerId]?.barnBouts?.open?.petBornAt !== pen.bornAt;
  }
  /**
   * Whether this stall bug can make way for STEEZE: hatched and living, not the partner, not away, sick or fainted,
   * and not itself in a fight or posting an open bout. Unlike canTravel, a different bug of theirs being in a fight
   * (the wild STEEZE fight, say) does not block the move.
   */
  canBumpForSteeze(playerId, pen, partner) {
    if (!pen || pen === partner || pen.stage !== 'creature' || isHeesheeHeld(pen) || pen.taken || pen.sick || pen.faintedAt) return false;
    if (this.now() >= this.deathAt(pen)) return false;
    if (this.store.players?.[playerId]?.barnBouts?.open?.petBornAt === pen.bornAt) return false;
    const fight = this.fights?.fightOf?.(playerId);
    if (fight) {
      const i = this.fights.sideOf(fight, playerId);
      const fighter = i >= 0 ? fight.fighters?.[i] : null;
      if (fighter && fighter.species === pen.species && (fighter.name === pen.name || fighter.name === givenName(pen.species, pen.name))) return false;
    }
    return true;
  }
  /**
   * Which stall STEEZE takes when every stall is full, as the barn UI orders them (partner first, then the bench).
   * Stall 4 is the fourth slot; a barn with fewer than four stalls uses its last one. A bug that cannot travel is
   * skipped (later stalls, then earlier, never the partner). Null if he should go to the farm himself.
   */
  steezeTarget(playerId, base = {}) {
    const pens = base.pens ?? this.doc.pens, bench = base.bench ?? this.doc.bench;
    const cap = STALLS + ((base.stalls ?? this.doc.stalls ?? {})[playerId] || 0);
    const partner = pens[playerId] || null, list = bench[playerId] || [];
    const occupied = [...(partner ? [partner] : []), ...list];
    if (occupied.length < cap) return null;
    const prefer = Math.min(3, Math.max(0, cap - 1)); // stall 4, or the last stall if the barn is smaller
    const order = [];
    for (let i = prefer; i < occupied.length; i++) order.push(i);
    for (let i = prefer - 1; i >= 0; i--) order.push(i);
    for (const i of order) {
      const pen = occupied[i];
      if (partner && pen === partner) continue;
      if (!this.canBumpForSteeze(playerId, pen, partner)) continue;
      return { slot: i, stall: i + 1, pen, benchIndex: partner ? i - 1 : i };
    }
    return null;
  }
  /** Living bug of `species` currently in the active Barn (partner or stall), or null. */
  activeSpeciesPen(playerId, species, base = null) {
    const now = this.now();
    const pens = base?.pens ?? this.doc.pens, bench = base?.bench ?? this.doc.bench;
    const partner = pens?.[playerId];
    if (partner?.species === species && partner.stage === 'creature' && now < this.deathAt(partner)) {
      return { pen: partner, where: 'partner', id: idOf(partner), name: givenName(partner.species, partner.name), level: levelFor(partner.xp, partner.cap), evo: partner.evo || 0 };
    }
    for (const pen of bench?.[playerId] || []) {
      if (pen?.species === species && pen.stage === 'creature' && now < this.deathAt(pen)) {
        return { pen, where: 'stall', id: idOf(pen), name: givenName(pen.species, pen.name), level: levelFor(pen.xp, pen.cap), evo: pen.evo || 0 };
      }
    }
    return null;
  }
  /** Spare creatures of `species` stored at GFR Farms. */
  farmSpeciesPens(playerId, species, base = null) {
    const farm = base?.farm ?? this.doc.farm ?? {};
    return (farm?.[playerId] || []).filter((pen) => pen?.species === species && pen.stage === 'creature');
  }
  /** True when a catch of this species would itself go to GFR Farms (no free stall, active duplicate, and STEEZE has nobody to bump). */
  catchGoesToFarm(playerId, species, { replace = false, routeDuplicates = false } = {}) {
    if (routeDuplicates) {
      if (this.activeSpeciesPen(playerId, species)) return true;
      if (this.room(playerId)) return false;
      return !(isSteeze(species) && this.steezeTarget(playerId));
    }
    if (this.room(playerId)) return false;
    if (replace) {
      const old = this.replaceCandidate(playerId, species);
      if (old && !old.blocked && old.where !== 'farm') return false;
    }
    return !(isSteeze(species) && this.steezeTarget(playerId));
  }
  /**
   * Where a new bug goes (a catch, a trade, a gift): the partner's place if empty, a free stall, or GFR Farms. STEEZE
   * is the exception: with every stall taken he claims stall 4 (or the last stall, if the barn has fewer than four) and
   * that bug goes to the farm, frozen the same way as a catch that lands there. Returns the changes to commit (with
   * `base`, any other changes of the same write), where it went: 'partner', 'stall' or 'farm', and `bumped` when a
   * stall bug was sent out for him.
   */
  placement(playerId, pen, base = {}, { routeDuplicates = false } = {}) {
    // Every acquisition, including a trade, starts fresh with this miner.
    // Moving between a player's own stalls and farm uses freeze/thaw instead.
    const now = this.now(), { benchedAt: _b, farmedAt: _f, healthAt: _ha, remembersShaft: _memory, lifetimePartner: _bond, ...bug } = pen;
    const stallMeta = bug.stage === 'egg' ? {} : Number(bug.healthLeft) < 100 && !bug.faintedAt ? { benchedAt: now, healthAt: now } : { benchedAt: now };
    // `base` is the in-progress barn write (trades accept both sides in one commit). Count room against it, not the last saved doc.
    const pens = base.pens ?? this.doc.pens, bench = base.bench ?? this.doc.bench, farm = base.farm ?? this.doc.farm ?? {};
    const cap = STALLS + ((base.stalls ?? this.doc.stalls ?? {})[playerId] || 0);
    const active = (pens[playerId] ? 1 : 0) + (bench[playerId] || []).length;
    const changes = { ...base };
    if (routeDuplicates && bug.stage === 'creature' && this.activeSpeciesPen(playerId, bug.species, base)) {
      changes.farm = { ...farm, [playerId]: [...(farm[playerId] || []), { ...bug, farmedAt: now }] };
      return { changes, where: 'farm', duplicate: true };
    }
    if (active >= cap) {
      if (isSteeze(bug.species)) {
        const target = this.steezeTarget(playerId, { pens, bench, farm, stalls: base.stalls ?? this.doc.stalls });
        if (target) {
          // An existing stall bug keeps its clocks settled (`freeze`); a brand-new catch on the farm only needs farmedAt.
          const frozen = this.freeze(target.pen, now);
          const nextBench = [...(bench[playerId] || [])];
          nextBench.splice(target.benchIndex, 1, { ...bug, ...stallMeta });
          changes.bench = { ...bench, [playerId]: nextBench };
          changes.farm = { ...farm, [playerId]: [...(farm[playerId] || []), frozen] };
          return { changes, where: 'stall', bumped: frozen };
        }
      }
      changes.farm = { ...farm, [playerId]: [...(farm[playerId] || []), { ...bug, farmedAt: now }] };
      return { changes, where: 'farm' };
    }
    if (!pens[playerId]) { changes.pens = { ...pens, [playerId]: bug }; return { changes, where: 'partner' }; }
    changes.bench = { ...bench, [playerId]: [...(bench[playerId] || []), { ...bug, ...stallMeta }] };
    return { changes, where: 'stall' };
  }
  /** For trades and gifts: put a ready-made bug (stage 'creature', its own eggAt/bornAt) in this barn, routed as placement does, and write it. */
  placeNewBug(playerId, pen) {
    if (!pen || pen.stage !== 'creature' || !BY_ID[pen.species] || !idOf(pen)) throw new GameError('That is not a bug.', 400);
    if ([...this.bugs(playerId), ...this.farmBugs(playerId)].some((kept) => idOf(kept) === idOf(pen))) throw new GameError('That bug is already here.', 409);
    const placed = this.placement(playerId, pen);
    this.commitDoc(placed.changes); if (placed.bumped) this.expireBouts(); if (this.saw(playerId, formsOf(pen))) this.save();
    return { where: placed.where, pen: placed.where === 'farm' ? this.farmBugs(playerId).at(-1) : this.penOf(playerId, idOf(pen)), ...(placed.bumped ? { bumped: placed.bumped } : {}) };
  }
  /** Where one of its bugs is: 'partner', 'stall', 'farm', or null. */
  whereIs(playerId, bug) {
    const id = typeof bug === 'object' && bug ? idOf(bug) : Number(bug);
    if (this.doc.pens[playerId] && idOf(this.doc.pens[playerId]) === id) return 'partner';
    if ((this.doc.bench[playerId] || []).some((pen) => idOf(pen) === id)) return 'stall';
    return this.farmBugs(playerId).some((pen) => idOf(pen) === id) ? 'farm' : null;
  }
  /** Send a stall bug to the farm. */
  toFarm(playerId, bug) {
    const pen = this.refresh(playerId, bug);
    if (!this.canTravel(playerId, pen)) throw new GameError(this.whyNot(playerId, pen), 409);
    this.commitDoc({ bench: { ...this.doc.bench, [playerId]: this.doc.bench[playerId].filter((kept) => kept !== pen) }, farm: { ...this.doc.farm, [playerId]: [...this.farmBugs(playerId), this.freeze(pen)] } });
    this.expireBouts(); // a challenge naming it can never start now
    return this.view(playerId);
  }
  /** Bring a farm bug back: to a free stall, or in place of `swap`, a stall bug (or matching-species partner) that goes to the farm instead. */
  fromFarm(playerId, bug, swap = null) {
    this.refresh(playerId);
    const farmed = this.farmBugs(playerId).find((pen) => idOf(pen) === Number(bug));
    if (!farmed) throw new GameError(`That bug is not at ${FARM_NAME}.`, 404);
    if (this.fights.fightOf(playerId)) throw new GameError('Not while one of your bugs is in a fight.', 409);
    const sameActive = farmed.stage === 'creature' ? this.activeSpeciesPen(playerId, farmed.species) : null;
    if (sameActive) {
      if (swap != null && Number(swap) !== sameActive.id) {
        throw new GameError(`${sameActive.name} is already in your barn. Swap ${sameActive.name} out to bring another ${BY_ID[farmed.species]?.name || farmed.species} in.`, 409);
      }
      if (sameActive.where === 'partner') {
        const partner = this.doc.pens[playerId];
        if (isHeesheeHeld(partner) || partner.taken) throw new GameError(`${sameActive.name} is not here to swap.`, 409);
        if (partner.sick) throw new GameError(`${sameActive.name} needs the Bug Center first.`, 409);
        if (partner.faintedAt) throw new GameError(`Let ${sameActive.name} come round first.`, 409);
        if (this.onExpedition?.(playerId)) throw new GameError(`${sameActive.name} is in Shaft 13 with you.`, 409);
        if (this.store.players?.[playerId]?.barnBouts?.open?.petBornAt === partner.bornAt) throw new GameError(`${sameActive.name} has an open bout posted. Cancel it first.`, 409);
        const now = this.now(), back = this.thaw(farmed, false, now);
        const farm = this.farmBugs(playerId).filter((kept) => kept !== farmed);
        const changes = {
          pens: { ...this.doc.pens, [playerId]: back },
          farm: { ...this.doc.farm, [playerId]: [...farm, this.freeze(partner, now)] },
        };
        if (this.doc.parties[playerId]?.includes(sameActive.id)) {
          changes.parties = { ...this.doc.parties, [playerId]: this.doc.parties[playerId].filter((id) => id !== sameActive.id) };
        }
        this.commitDoc(changes);
        this.expireBouts();
        return this.view(playerId);
      }
      swap = sameActive.id;
    }
    let out = null;
    if (swap != null) { out = this.refresh(playerId, swap); if (!this.canTravel(playerId, out)) throw new GameError(this.whyNot(playerId, out), 409); }
    else if (!this.room(playerId)) throw new GameError('Every stall is taken. Pick a bug to swap out.', 409);
    const now = this.now(), back = this.thaw(farmed, !!this.doc.pens[playerId], now);
    const bench = (this.doc.bench[playerId] || []).filter((kept) => kept !== out), farm = this.farmBugs(playerId).filter((kept) => kept !== farmed);
    const changes = { farm: { ...this.doc.farm, [playerId]: out ? [...farm, this.freeze(out, now)] : farm } };
    if (this.doc.pens[playerId]) changes.bench = { ...this.doc.bench, [playerId]: [...bench, back] };
    else changes.pens = { ...this.doc.pens, [playerId]: back };
    this.commitDoc(changes);
    if (out) this.expireBouts();
    return this.view(playerId);
  }
  whyNot(playerId, pen) {
    if (!pen) return 'That bug is not in your barn.';
    if (pen === this.doc.pens[playerId]) return 'Your partner stays with you. Pick another partner first.';
    if (pen.stage !== 'creature') return pen.stage === 'egg' ? (pen.fossil ? 'Fossils stay in the barn under the heat lamp.' : 'Eggs stay in the barn, where it is warm.') : 'It is past travelling now.';
    if (isHeesheeHeld(pen) || pen.taken) return `${pen.name} is not here to send.`;
    if (pen.sick) return `${pen.name} needs the Bug Center first.`;
    if (pen.faintedAt) return `Let ${pen.name} come round first.`;
    if (this.fights.fightOf(playerId)) return 'Not while one of your bugs is in a fight.';
    if (this.store.players?.[playerId]?.barnBouts?.open?.petBornAt === pen.bornAt) return `${pen.name} has an open bout posted. Cancel it first.`;
    return 'It cannot go right now.';
  }
  /** What the Foreman wants today (plus standing prices for Common/Uncommon/Rare), which spare bugs fit, and today's receipt. */
  bounty(playerId) {
    const now = this.now(), type = bountyType(now), row = this.doc.bounty[playerId];
    const sold = row?.day === mineDay(now) ? { name: row.name, paid: row.paid } : null;
    const spare = [...(this.doc.bench[playerId] || []).filter((pen) => this.canTravel(playerId, pen)), ...this.farmBugs(playerId)];
    const card = (pen, pay) => { const level = levelFor(pen.xp, pen.cap); return { id: idOf(pen), name: givenName(pen.species, pen.name), species: pen.species, level, style: this.looksOf(playerId, pen) || null, pay, ...this.hpOf(pen, level), gym: this.gymStatus(pen, now) }; };
    const eligible = (pen) => pen.stage === 'creature' && !isValleySpecies(pen.species) && !pen.evo && !isSteeze(pen.species) && STANDING_BOUNTY[rarityOf(pen.species)];
    const daily = (pen) => !sold && typeOf(pen.species) === type && rarityOf(pen.species) < 3 && BOUNTY[rarityOf(pen.species)];
    const pool = spare.filter(eligible);
    const bugs = pool.filter(daily).map((pen) => card(pen, BOUNTY[rarityOf(pen.species)])).sort((a, b) => a.level - b.level);
    const standingBugs = pool.filter((pen) => !daily(pen))
      .map((pen) => card(pen, STANDING_BOUNTY[rarityOf(pen.species)]))
      .sort((a, b) => b.pay - a.pay || a.level - b.level);
    return {
      type, next: bountyType(now + DAY), pays: BOUNTY, standingPays: STANDING_BOUNTY, sold, bugs, standingBugs,
      rarePay: RARE_BOUNTY, rareBugs: standingBugs.filter((x) => rarityOf(x.species) === 3),
    };
  }
  /** Sell him one. It does not come back. The bug (and daily stamp if using the rotating ask) is written before the money. */
  sellBounty(playerId, bug) {
    this.refresh(playerId);
    const { sold, bugs, standingBugs = [] } = this.bounty(playerId), id = Number(bug);
    const rest = (list, dropId) => (list || []).filter((pen) => idOf(pen) !== dropId), player = this.accounts.ensure(this.store.players[playerId]);
    const standing = standingBugs.find((x) => x.id === id);
    if (standing) {
      this.commitDoc({ bench: { ...this.doc.bench, [playerId]: rest(this.doc.bench[playerId], standing.id) }, farm: { ...this.doc.farm, [playerId]: rest(this.farmBugs(playerId), standing.id) } });
      this.accounts.change(player, standing.pay, 'barn-bounty', `Foreman's buyout: ${standing.name}`);
      this.expireBouts();
      return;
    }
    const it = bugs.find((x) => x.id === id);
    if (sold) throw new GameError('The Foreman has had his bug for today.', 409);
    if (!it) throw new GameError('That is not what the Foreman asked for.', 409);
    this.commitDoc({ bench: { ...this.doc.bench, [playerId]: rest(this.doc.bench[playerId], it.id) }, farm: { ...this.doc.farm, [playerId]: rest(this.farmBugs(playerId), it.id) },
      bounty: { ...this.doc.bounty, [playerId]: { day: mineDay(this.now()), name: it.name, paid: it.pay } } });
    this.accounts.change(player, it.pay, 'barn-bounty', `Foreman's bounty: ${it.name}`);
    this.expireBouts(); // a challenge naming it can never start now
  }
  /** Champion plus runners-up for the leaderboard, from this barn's live pens and stalls. */
  strongestTrainers(opts) { return strongestTrainers(this, opts); }
  /** One of them by id; with no id, the partner. */
  penOf(playerId, bug) { return bug == null ? this.doc.pens[playerId] || null : this.bugs(playerId).find((pen) => idOf(pen) === Number(bug)) || null; }
  /** The change that puts `pen` back where it lives: its stall, or the partner's place. */
  slot(playerId, pen) {
    const partner = this.doc.pens[playerId], bench = this.doc.bench[playerId] || [], same = (other) => idOf(other) === idOf(pen);
    if (bench.some(same) && !(partner && same(partner))) return { bench: { ...this.doc.bench, [playerId]: bench.map((other) => (same(other) ? pen : other)) } };
    return { pens: { ...this.doc.pens, [playerId]: pen } };
  }
  evolveSteezePen(pen, now = this.now()) {
    if (!pen || pen.stage !== 'creature' || !isSteeze(pen.species) || (pen.evo || 0) >= 1) return { pen, evolved: false };
    if (levelFor(pen.xp || 0, pen.cap || LEVEL_CAP) < STEEZE_EVO_LEVEL) return { pen, evolved: false };
    const { sick: _s, taken: _t, holdForm: _hf, ...rest } = pen;
    return { evolved: true, pen: { ...rest, evo: 1, name: STEEZE_EVO_NAME, evolvedAt: now, evoLevelBefore: STEEZE_EVO_LEVEL - 1 } };
  }
  commitPen(playerId, pen) {
    const { pen: next, evolved } = this.evolveSteezePen(pen);
    this.commitDoc(this.slot(playerId, next));
    if (evolved && this.saw(playerId, formsOf(next))) this.save();
  }
  /**
   * The goblins in the Chamber of Mazarbul dragged this player's partner bug down the well. It leaves the barn and
   * the mine, and the whole record is kept in goblinTaken (additive; nothing else in the barn changes) so it can be
   * brought back later. Returns the archived record, or null if there was no hatched partner to take.
   */
  takeByGoblins(playerId, { shiftId = null, at = this.now() } = {}) {
    const pen = this.doc.pens[playerId];
    if (!pen || pen.stage !== 'creature') return null;
    const record = { pen: structuredClone(pen), takenByGoblinsAt: at, shiftId, where: 'partner' };
    const pens = { ...this.doc.pens }; delete pens[playerId];
    const goblinTaken = { ...(this.doc.goblinTaken || {}), [playerId]: [...(this.doc.goblinTaken?.[playerId] || []), record] };
    this.commitDoc({ pens, goblinTaken });
    return record;
  }
  /** The bugs the goblins have taken from this player, oldest first (kept for bringing them back later). */
  goblinTakenOf(playerId) { return this.doc.goblinTaken?.[playerId] || []; }
  /** Most recently taken goblin bug summary for rendering in the deep hall of Moria, or null if none. */
  latestGoblinTaken(playerId) {
    const list = this.doc.goblinTaken?.[playerId] || [];
    if (!list.length) return null;
    const rec = list[list.length - 1];
    if (!rec?.pen) return null;
    return {
      id: idOf(rec.pen),
      name: rec.pen.name || null,
      species: rec.pen.species,
      style: rec.pen.style || null,
      level: rec.pen.level || 1,
      takenByGoblinsAt: rec.takenByGoblinsAt || null,
    };
  }
  /**
   * Rescued a lost bug from the deep vaulted hall of Moria and escaped across the Bridge of Khazad-dûm.
   * Moves the archived pen back from goblinTaken into the player's partner slot (if empty) or bench (if partner slot
   * is occupied), preserving every field intact. Idempotent and never touches balances.
   */
  rescueFromGoblins(playerId, { bugId = null, at = this.now() } = {}) {
    const list = this.doc.goblinTaken?.[playerId] || [];
    if (!list.length) return null;
    let idx = -1;
    if (bugId != null) {
      idx = list.findIndex((rec) => rec?.pen && idOf(rec.pen) === Number(bugId));
    } else {
      idx = list.length - 1;
    }
    if (idx < 0 || !list[idx]?.pen) return null;
    const rec = list[idx];
    const restored = structuredClone(rec.pen);
    const remaining = list.filter((_, i) => i !== idx);
    const goblinTaken = { ...(this.doc.goblinTaken || {}), [playerId]: remaining };
    const partnerOccupied = !!this.doc.pens[playerId];
    if (!partnerOccupied) {
      const pens = { ...this.doc.pens, [playerId]: restored };
      this.commitDoc({ pens, goblinTaken });
      return { pen: structuredClone(restored), where: 'partner', rescuedAt: at };
    }
    const benchList = [...(this.doc.bench?.[playerId] || []), restored];
    const bench = { ...(this.doc.bench || {}), [playerId]: benchList };
    this.commitDoc({ bench, goblinTaken });
    return { pen: structuredClone(restored), where: 'bench', rescuedAt: at };
  }
  /** Written before it replaces what is in memory, so a failed write leaves the last saved barn in place. */
  commitDoc(changes) {
    const next = { ...this.doc, ...changes };
    // A manual Barn change ends this assignment. Selecting the same guide
    // later must not bring back an old instruction to switch partners.
    if (changes.pens && !changes.guideDuty && this.doc.guideDuty) {
      for (const [owner, duty] of Object.entries(this.doc.guideDuty)) {
        const old = this.doc.pens[owner], pen = next.pens[owner];
        if (!old || idOf(old) !== duty.guide || (pen && idOf(pen) === duty.guide)) continue;
        if (next.guideDuty === this.doc.guideDuty) next.guideDuty = { ...this.doc.guideDuty };
        delete next.guideDuty[owner];
      }
    }
    // Putting the original guide back just before clock-out cannot undo a
    // mid-shift swap. Keep that fact in the same write as the switch.
    if (changes.pens) for (const [owner, shift] of Object.entries(this.mines?.doc?.active || {})) {
      const pen = next.pens[owner], old = this.doc.pens[owner];
      if (shift?.guideId != null && pen && idOf(pen) === shift.guideId && (!old || idOf(old) !== shift.guideId)) {
        next.pens[owner] = { ...pen, guideSwappedOn: shift.id };
      }
    }
    this.store.saveDoc('barn', next);
    this.doc = next;
  }
  has(playerId) { return this.bugs(playerId).length > 0; }
  stalls(playerId) { return STALLS + (this.doc.stalls[playerId] || 0); }
  /** A stall is free. An egg, a bug and a grave not yet laid to rest each take one. */
  room(playerId) { return this.bugs(playerId).length < this.stalls(playerId); }

  rollEgg(playerId) { return !this.has(playerId) && !this.farmBugs(playerId).length && (this.forceEgg || this.eggInt(100000) < EGG_CHANCE); }

  /** Picking the egg up in the mine. Which creature is inside is decided now and kept secret until it hatches. */
  layEgg(playerId) {
    if (this.has(playerId) || this.farmBugs(playerId).length) throw new GameError('Mine eggs only turn up for an empty barn.', 409);
    const now = this.now();
    const commons = ROSTER.filter((bug) => rarityOf(bug.id) === 1); // an egg is always a common: the rest are met down the mine
    const species = commons[this.eggInt(commons.length)].id;
    const shiny = !isSteeze(species) && (this.shinyInt ? this.shinyInt(SHINY_ODDS) === 0 : isShinySeed(`egg:${playerId}:${now}:${species}`));
    const egg = { stage: 'egg', species, eggAt: now, hatchAt: now + this.incubateMs, warmedAt: 0, variety: varietyFor(now, species), ...(shiny ? { shiny: true } : {}) };
    this.commitPen(playerId, egg);
    return this.view(playerId);
  }
  fossilIncubateMs(kind) {
    return Math.max(1, Math.round(this.incubateMs * (kind === 'amber' ? AMBER_INCUBATE_MS : STONE_INCUBATE_MS) / DEFAULT_INCUBATE_MS));
  }
  /** The inspector's tailings box. Its receipt and egg must land in one Barn write. */
  siftTailings(playerId) {
    const now = this.now(), next = this.doc.tailings?.[playerId];
    if (next > now) return { next, text: 'The box is empty.' };
    const species = EXTINCT_IDS[this.eggInt(EXTINCT_IDS.length)];
    const shiny = isShinySeed(`tailings:${playerId}:${now}:${species}`);
    const ready = now + 7 * 86400000;
    const { where, fossil } = this.layFossil(playerId, { species, shiny, tailings: ready });
    const destination = where === 'farm' ? 'Frozen at GFR Farms.' : 'Warming in the Barn.';
    return { next: ready, text: (fossil === 'amber' ? 'Amber. ' : 'Fossil slab. ') + destination };
  }
  /** A fossil or amber lump takes a free stall, or GFR Farms cold storage if stalls are full. */
  layFossil(playerId, { species, kind = fossilKindOf(species), shiny = false, tailings = null } = {}) {
    if (!BY_ID[species] || !fossilKindOf(species)) throw new GameError('Unknown extinct species.', 400);
    if (kind !== 'amber' && kind !== 'stone') throw new GameError('Unknown fossil kind.', 400);
    const now = this.now();
    let at = now;
    while ([...this.bugs(playerId), ...this.farmBugs(playerId)].some((pen) => idOf(pen) === at || pen.bornAt === at)) at++;
    const totalMs = this.fossilIncubateMs(kind);
    const floorMs = Math.max(1, this.incubateMs);
    const pen = {
      stage: 'egg', fossil: kind, species, eggAt: at, ...(tailings ? { tailings: true } : {}),
      hatchAt: now + totalMs, hatchFloorAt: now + floorMs, totalMs, warmedAt: 0,
      variety: varietyFor(at, species), ...(shiny ? { shiny: true } : {}),
    };
    const base = tailings ? { tailings: { ...this.doc.tailings, [playerId]: tailings } } : {};
    const { changes, where } = this.placement(playerId, pen, base);
    this.commitDoc(changes);
    return { where, id: at, fossil: kind };
  }
  /** Paid Shaft 13 shifts steep any fossils currently warming in active Barn stalls, down to the 3-day floor. */
  steepFossils(playerId) {
    const now = this.now();
    const shave = Math.max(1, Math.round(FOSSIL_ACID_SHAVE_MS * (this.incubateMs / DEFAULT_INCUBATE_MS)));
    let count = 0;
    for (const pen of this.bugs(playerId)) {
      if (pen.stage !== 'egg' || !pen.fossil || now >= pen.hatchAt) continue;
      const floor = Math.max(now, pen.hatchFloorAt || (pen.eggAt + this.incubateMs));
      const nextHatch = Math.max(floor, pen.hatchAt - shave);
      if (nextHatch < pen.hatchAt) { pen.hatchAt = nextHatch; count++; }
    }
    if (count > 0) this.save();
    return count;
  }
  wildCaught(id, battleId) {
    const caught = this.doc.wildCatches?.[id];
    return battleId === undefined ? !!caught : caught === battleId;
  }
  /** Why an owned bug cannot be replaced right now, or null if it can be let go for a new catch. */
  cannotReplaceWhy(playerId, pen) {
    const name = givenName(pen.species, pen.name);
    if (rarityOf(pen.species) === LEGENDARY) return 'A legendary cannot be let go. There is only the one.';
    if (isSteeze(pen.species)) return STEEZE_STUCK;
    if (isHeesheeHeld(pen)) return `${name} is with the Heeshee Mazode.`;
    if (pen.taken) return `${name} is with the specialist.`;
    if (pen.sick) return `${name} needs the Bug Center first.`;
    const partner = this.doc.pens?.[playerId];
    if (this.onExpedition?.(playerId) && partner && idOf(pen) === idOf(partner)) return `${name} is in Shaft 13 with you.`;
    if (this.store.players?.[playerId]?.barnBouts?.open?.petBornAt === pen.bornAt) return `${name} has an open bout posted. Cancel it first.`;
    return null;
  }
  /** The existing living bug of `species` to replace on a new catch. With `farmCapOnly`, triggers only once GFR Farms holds `FARM_SPECIES_CAP` spares (or for unique species). */
  replaceCandidate(playerId, species, base = null, { farmCapOnly = false } = {}) {
    const now = this.now();
    const pens = base?.pens ?? this.doc.pens, bench = base?.bench ?? this.doc.bench, farm = base?.farm ?? this.doc.farm ?? {};
    if (farmCapOnly && rarityOf(species) !== LEGENDARY && !isSteeze(species)) {
      const farmEntries = this.farmSpeciesPens(playerId, species, { farm }).map((pen) => ({ pen, where: 'farm' }));
      if (farmEntries.length < FARM_SPECIES_CAP) return null;
      const ranked = farmEntries.map((e) => ({ ...e, blocked: this.cannotReplaceWhy(playerId, e.pen) }))
        .sort((a, b) => Number(!!a.blocked) - Number(!!b.blocked)
          || (a.pen.evo || 0) - (b.pen.evo || 0)
          || (a.pen.xp || 0) - (b.pen.xp || 0));
      const pick = ranked[0];
      return {
        pen: pick.pen,
        where: 'farm',
        id: idOf(pick.pen),
        name: givenName(pick.pen.species, pick.pen.name),
        level: levelFor(pick.pen.xp, pick.pen.cap),
        evo: pick.pen.evo || 0,
        farm: true,
        ...(pick.blocked ? { blocked: pick.blocked } : {}),
      };
    }
    const entries = [];
    const partner = pens?.[playerId];
    if (partner?.species === species && partner.stage === 'creature' && now < this.deathAt(partner)) {
      entries.push({ pen: partner, where: 'partner' });
    }
    for (const pen of bench?.[playerId] || []) {
      if (pen?.species === species && pen.stage === 'creature' && now < this.deathAt(pen)) {
        entries.push({ pen, where: 'stall' });
      }
    }
    for (const pen of farm?.[playerId] || []) {
      if (pen?.species === species && pen.stage === 'creature') {
        entries.push({ pen, where: 'farm' });
      }
    }
    if (!entries.length) return null;
    const locOrder = { farm: 0, stall: 1, partner: 2 };
    const ranked = entries.map((e) => ({ ...e, blocked: this.cannotReplaceWhy(playerId, e.pen) }))
      .sort((a, b) => Number(!!a.blocked) - Number(!!b.blocked)
        || locOrder[a.where] - locOrder[b.where]
        || (a.pen.evo || 0) - (b.pen.evo || 0)
        || (a.pen.xp || 0) - (b.pen.xp || 0));
    const pick = ranked[0];
    return {
      pen: pick.pen,
      where: pick.where,
      id: idOf(pick.pen),
      name: givenName(pick.pen.species, pick.pen.name),
      level: levelFor(pick.pen.xp, pick.pen.cap),
      evo: pick.pen.evo || 0,
      ...(pick.where === 'farm' ? { farm: true } : {}),
      ...(pick.blocked ? { blocked: pick.blocked } : {}),
    };
  }
  /** Remove `old` from `changes` in one atomic write, optionally turning it into a mine stray, returning true if an open trade was voided. */
  removeOwnedBug(playerId, old, changes, { makeStray = false, now = this.now() } = {}) {
    if (old.where === 'partner') {
      changes.pens = { ...(changes.pens ?? this.doc.pens) };
      delete changes.pens[playerId];
    } else if (old.where === 'stall') {
      const all = changes.bench ?? this.doc.bench;
      changes.bench = { ...all, [playerId]: (all[playerId] || []).filter((p) => idOf(p) !== old.id) };
    } else if (old.where === 'farm') {
      const all = changes.farm ?? this.doc.farm;
      changes.farm = { ...all, [playerId]: (all[playerId] || []).filter((p) => idOf(p) !== old.id) };
    }
    if (makeStray && !isValleySpecies(old.pen.species)) {
      const stray = {
        id: `stray:${playerId}:${old.pen.bornAt}`,
        species: old.pen.species,
        name: old.name,
        level: old.level,
        owner: this.store.players?.[playerId]?.name || 'Somebody',
        at: now,
        ...(old.pen.shiny ? { shiny: true } : {}),
      };
      changes.strays = [...(changes.strays ?? this.doc.strays ?? []), stray].slice(-STRAYS_KEPT);
    }
    const parties = changes.parties ?? this.doc.parties;
    if (parties?.[playerId]?.includes(old.id)) {
      changes.parties = { ...parties, [playerId]: parties[playerId].filter((id) => id !== old.id) };
    }
    const challenges = changes.challenges ?? this.doc.challenges;
    if (challenges?.length) {
      changes.challenges = challenges.filter((c) => !(
        (c.from === playerId && (c.fromBug == null ? old.where === 'partner' : Number(c.fromBug) === old.id)) ||
        (c.to === playerId && (c.toBug == null ? old.where === 'partner' : Number(c.toBug) === old.id))
      ));
    }
    const playerChallenges = changes.playerChallenges ?? this.doc.playerChallenges;
    if (playerChallenges?.length) {
      changes.playerChallenges = playerChallenges.filter((c) => !(c.from === playerId && Array.isArray(c.bugs) && c.bugs.includes(old.id)));
    }
    let voidedTrade = false;
    const trades = changes.trades ?? this.doc.trades;
    if (trades?.length) {
      changes.trades = trades.map((t) => {
        if (t.status === 'open' && ((t.from === playerId && t.give?.some((b) => b.id === old.id)) || (t.to === playerId && t.want?.some((b) => b.id === old.id)))) {
          voidedTrade = true;
          return { ...t, status: 'void', closedAt: now, reason: 'A bug in it was let go.' };
        }
        return t;
      });
    }
    return voidedTrade;
  }
  /** Remove `old` from `changes` in the same atomic write as placing its replacement, returning true if an open trade was voided. */
  removeReplacedBug(playerId, old, changes, now = this.now()) {
    return this.removeOwnedBug(playerId, old, changes, { makeStray: true, now });
  }
  /** A wild bug jarred in the mine takes a free stall at the level it was caught, at full health (or GFR Farms if an active duplicate exists). */
  adopt(playerId, { wildId, battleId, species, level, name = null, shiny = false, replace = false, routeDuplicates = false }) { // `name`: a released stray keeps the one it had
    if (!wildId || !battleId || this.wildCaught(wildId)) throw new GameError('There is nothing wild here.', 409);
    const old = routeDuplicates ? this.replaceCandidate(playerId, species, null, { farmCapOnly: true }) : replace ? this.replaceCandidate(playerId, species) : null;
    if (old?.blocked) throw new GameError(old.blocked, 409);
    const now = this.now();
    let at = now; while ([...this.bugs(playerId), ...this.farmBugs(playerId)].some((pen) => idOf(pen) === at || pen.bornAt === at)) at++; // its id, and the bornAt its fight receipts go by
    const changes = { names: { ...this.doc.names }, count: { ...this.doc.count }, wildCatches: { ...this.doc.wildCatches, [wildId]: battleId } };
    let voidedTrade = false;
    if (old) voidedTrade = this.removeReplacedBug(playerId, old, changes, now);
    if (name) changes.names[name.toLowerCase()] = playerId;
    const baseXp = xpFor(level);
    const pen = { stage: 'creature', species, name: givenName(species, name || this.newName(playerId, BY_ID[species], changes)), eggAt: at, bornAt: at, caughtAt: now, caughtXp: baseXp, fedAt: now, xp: baseXp, dayXpAt: now, cool: {}, combatVersion: 1,
      stats: Object.fromEntries(STATS.map((s) => [s, { v: 60, at: now }])), variety: varietyFor(at, species), ...(shiny && !isSteeze(species) ? { shiny: true } : {}) };
    pen.cap = capOf(pen);
    const placed = this.placement(playerId, pen, changes, { routeDuplicates }); // a free stall, GFR Farms when every stall is taken or active duplicate, or STEEZE bumping stall 4
    const replaced = old ? { id: old.id, name: old.name, level: old.level, evo: old.evo, where: old.where } : null;
    this.lastPlacement = { ...placed, ...(placed.duplicate ? { duplicate: true } : {}), ...(replaced ? { replaced } : {}) };
    this.commitDoc(placed.changes); // ownership and removal from the mine survive a restart together
    if (voidedTrade) { try { this.trades?.reconcile(); } catch { /* next settle returns held cash */ } }
    if (placed.bumped || old) this.expireBouts();
    const kept = placed.where === 'farm' ? this.farmBugs(playerId).at(-1) : this.penOf(playerId, at);
    if (placed.where === 'farm' && this.saw(playerId, formsOf(kept))) this.save(); // the Bugdex: met it, though it never sees a stall
    return kept;
  }
  // Read the saved decision, never the current partner or a browser flag.
  shaftStory(playerId) {
    const receipt = this.doc.shaftOfferings?.[playerId];
    if (receipt?.betrayed) return { mood: 'cold' };
    if (receipt) {
      const shifts = this.store.players[playerId]?.mining?.history?.filter(row => row.t > receipt.at).length || 0;
      const guide = receipt.bugs.find(b => b.id === receipt.scout);
      return guide && shifts <= 6 ? { mood: 'sad', name: guide.name, shifts } : null;
    }
    // Older saves recorded the bond only on the bug. A trade clears that
    // bond, so never ask after a guide who has since left the Barn.
    const saved = this.doc.shaftRescues?.[playerId];
    const guide = [...this.bugs(playerId), ...this.farmBugs(playerId)].find(p =>
      p.lifetimePartner && p.stage === 'creature' && (saved == null || idOf(p) === saved));
    if (guide) return { mood: 'warm', name: givenName(guide.species, guide.name) };
    return saved != null ? { mood: 'warm' } : null;
  }

  shaftPaid(playerId) { return this.doc.shaftOfferings?.[playerId]?.version === 1; }

  shaftOffering(playerId) {
    if (this.shaftPaid(playerId)) {
      return { paid: true, count: 0, eligible: 0, bugs: [], reason: '', token: '', receipt: this.doc.shaftOfferings[playerId] };
    }
    const partner = this.refresh(playerId);
    for (const pen of this.doc.bench[playerId] || []) this.refresh(playerId, idOf(pen));

    let reason = '';
    if (!this.standing(partner)) reason = 'Choose a healthy, battle-ready Barn partner.';
    else if (this.fights.fightOf(playerId) || this.store.players[playerId]?.barnBouts?.open) reason = 'Finish your bout or cancel the posting first.';
    else if (this.onExpedition?.(playerId)) reason = 'Return from Shaft 13 first.';

    const offered = new Set();
    for (const trade of this.doc.trades || []) {
      if (trade.from === playerId && trade.status === 'open' && trade.expiresAt > this.now()) {
        for (const bug of trade.give) offered.add(bug.id);
      }
    }
    // Farm pens are frozen. Only refresh the active Barn, but count both
    // locations, including the partner and any temporarily unavailable bugs.
    const bugs = [], seen = new Set(), spared = new Set();
    const add = (pen, where) => {
      const id = idOf(pen);
      if (!Number.isSafeInteger(id) || seen.has(id)) reason ||= 'Two Barn records overlap. The pyramid will wait.';
      seen.add(id);
      const { species } = pen;
      if (pen.stage !== 'creature' || isValleySpecies(species) || isSteeze(species) || rarityOf(species) === LEGENDARY) return;
      const level = levelFor(pen.xp, pen.cap);
      if (level < 10) return;
      if (pen.lifetimePartner) spared.add(id);
      const name = givenName(species, pen.name), style = this.looksOf(playerId, pen) || null;
      let blocked = this.cannotReplaceWhy(playerId, pen) || '';
      if (where === 'partner') blocked = 'Your active partner stays.';
      else if (pen.faintedAt) blocked ||= `Revive ${name} at the Bug Center first.`;
      else if (offered.has(id)) blocked ||= `Withdraw the trade posting for ${name} first.`;
      bugs.push({ id, species, name, level, where, blocked, trips: this.store.players[playerId]?.mining?.guideTrips?.[id] || 0, rare: rarityOf(species) === RARE_RARITY,
        shiny: !!pen.shiny, evo: pen.evo || 0, style, variety: style?.variety || null, botched: pen.botched || null, specimen: pen.specimen || null });
    };
    for (const pen of this.bugs(playerId)) add(pen, pen === partner ? 'partner' : 'stall');
    for (const pen of this.farmBugs(playerId)) add(pen, 'farm');
    const quote = shaftQuote(playerId, partner && idOf(partner), bugs, reason);
    // The bond never changes the price or eligibility. Keep it out of the
    // roster fingerprint so retrying a lost refusal response is harmless.
    for (const bug of bugs) if (spared.has(bug.id)) bug.spared = true;
    return quote;
  }

  refuseShaft(playerId, body) {
    const scout = checkRefusal(this.shaftOffering(playerId), body);
    if (!scout.spared) {
      const spare = pen => idOf(pen) === scout.id ? { ...pen, lifetimePartner: true } : pen;
      const key = scout.where === 'farm' ? 'farm' : 'bench';
      const rows = this.doc[key];
      this.commitDoc({ [key]: { ...rows, [playerId]: rows[playerId].map(spare) },
        shaftRescues: { ...this.doc.shaftRescues, [playerId]: scout.id } });
    }
    return { scout: scout.id, spared: true, lifetimePartner: true };
  }

  offerShaft(playerId, body) {
    const quote = this.shaftOffering(playerId);
    if (quote.paid) return quote.receipt;
    const chosen = checkOffering(quote, body), now = this.now();
    const receipt = { version: 1, at: now, scout: body.scout, ...(chosen.some(b => b.spared) ? { betrayed: true } : {}),
      bugs: chosen.map(({ id, name, species, level, rare, spared }) => ({ id, name, species, level, rare, ...(spared ? { spared: true } : {}) })) };
    const changes = { shaftOfferings: { ...this.doc.shaftOfferings, [playerId]: receipt } };
    if (this.doc.guideDuty?.[playerId]) {
      changes.guideDuty = { ...this.doc.guideDuty };
      delete changes.guideDuty[playerId];
    }
    const graves = [...(this.doc.graves[playerId] || [])];
    let voidedTrade = false;
    for (const bug of chosen) {
      const pen = bug.where === 'farm' ? this.farmBugs(playerId).find((p) => idOf(p) === bug.id) : this.penOf(playerId, bug.id);
      if (this.removeOwnedBug(playerId, { ...bug, pen }, changes, { makeStray: false, now })) voidedTrade = true;
      graves.push({ name: bug.name, species: bug.species, bornAt: pen.bornAt, diedAt: now, level: bug.level, shaft13: true });
    }
    changes.graves = { ...this.doc.graves, [playerId]: graves.slice(-10) };
    // Mark only living, hatched survivors at payment, even the ones too young
    // to be chosen. Copy the pens so a failed write leaves no memory behind.
    const remember = pen => pen.stage === 'creature' && !pen.diedAt ? { ...pen, remembersShaft: true } : pen;
    changes.pens = { ...this.doc.pens, [playerId]: remember(this.doc.pens[playerId]) }; // the partner always stays
    for (const key of ['bench', 'farm']) {
      const rows = changes[key] ?? this.doc[key];
      if (rows?.[playerId]?.length) changes[key] = { ...rows, [playerId]: rows[playerId].map(remember) };
    }
    this.commitDoc(changes); // the receipt, memories and every removal survive together
    if (voidedTrade) { try { this.trades?.reconcile(); } catch { /* next settle returns held cash */ } }
    return receipt;
  }

  /** One receipt for the whole pack. A restart between the Barn and valley saves replays this safely. */
  depositValley(playerId, run, haul) {
    const last = this.doc.valleyReceipts?.[playerId];
    if (last?.run === run) return last.text;
    const now = this.now(), dex = { ...this.doc.dex[playerId] };
    let at = now, farm = 0, replaced = 0, voidedTrade = false;
    const used = new Set([...this.bugs(playerId), ...this.farmBugs(playerId)].flatMap(b => [idOf(b), b.bornAt]));
    let changes = { names: { ...this.doc.names }, count: { ...this.doc.count } };
    let issued = false;
    for (const { species, shiny, level, specimen, county } of haul) {
      if (!isValleySpecies(species)) throw new GameError('Unknown valley specimen.', 409);
      // The one-time county specimen has its own signed-off place in the collection.
      const isCounty = Boolean(county && species === 'arthropleura');
      // The inspector's lesson starts over with the pyramid. The numbered
      // specimen can already live in another miner's Barn after a trade.
      if (isCounty && specimen?.code && Object.keys(this.store.players).some(id =>
        [...this.bugs(id), ...this.farmBugs(id)].some(b => b.species === species && b.specimen?.code === specimen.code))) {
        issued = true;
        continue;
      }
      const old = isCounty ? null : this.replaceCandidate(playerId, species, changes, { farmCapOnly: true });
      if (old && !old.blocked) {
        voidedTrade = this.removeReplacedBug(playerId, old, changes, now) || voidedTrade;
        replaced++;
      }
      while (used.has(at)) at++;
      const baseXp = xpFor(Math.min(STAGE_CAPS[0], level));
      const pen = { stage: 'creature', species, name: givenName(species, this.newName(playerId, BY_ID[species], changes)),
        caughtAt: now, caughtXp: baseXp, valley: true, ...(specimen ? { specimen } : {}), eggAt: at, bornAt: at, fedAt: now, dayXpAt: now, cool: {}, combatVersion: 1,
        stats: Object.fromEntries(STATS.map(k => [k, { v:60, at:now }])), variety: varietyFor(at,species),
        xp: baseXp, cap: STAGE_CAPS[0], ...(shiny ? { shiny:true } : {}) };
      const placed = this.placement(playerId, pen, changes, { routeDuplicates: !isCounty });
      changes = placed.changes;
      if (placed.where === 'farm') farm++;
      dex[species] ||= now;
      at++;
    }
    const text = issued && haul.length === 1 ? 'County specimen already issued.' :
      (haul.length - farm - Number(issued)) + ' to Barn · ' + farm + ' to GFR Farms' + (replaced ? ' · ' + replaced + ' replaced' : '') + ' · supplies banked';
    this.commitDoc({ ...changes, dex: { ...this.doc.dex, [playerId]: dex },
      valleyReceipts: { ...this.doc.valleyReceipts, [playerId]: { run, text } } });
    if (voidedTrade) { try { this.trades?.reconcile(); } catch { /* next settle returns held cash */ } }
    if (replaced) this.expireBouts();
    return text;
  }

  /** Grant one wheel-exclusive rare bug (Promptness Wheel). Idempotent by receiptId; places in Barn or GFR Farms. */
  grantWheelBug(playerId, species, receiptId) {
    const prev = receiptId ? this.doc.wheelReceipts?.[receiptId] : null;
    if (prev) return prev;
    const spec = BY_ID[species];
    if (!spec) throw new GameError('Unknown bug species.', 409);
    const now = this.now();
    const dex = { ...this.doc.dex[playerId] };
    const used = new Set([...this.bugs(playerId), ...this.farmBugs(playerId)].flatMap((b) => [idOf(b), b.bornAt]));
    let at = now;
    while (used.has(at)) at++;
    const changes = { names: { ...this.doc.names }, count: { ...this.doc.count } };
    const name = givenName(species, this.newName(playerId, spec, changes));
    const pen = {
      stage: 'creature', species, name,
      caughtAt: now, caughtXp: 0, wheelExclusive: true,
      eggAt: at, bornAt: at, fedAt: now, dayXpAt: now, cool: {}, combatVersion: 1,
      stats: Object.fromEntries(STATS.map((k) => [k, { v: 70, at: now }])),
      variety: varietyFor(at, species),
      xp: 0, cap: STAGE_CAPS[0],
    };
    const placed = this.placement(playerId, pen, changes, { routeDuplicates: false });
    dex[species] ||= now;
    const result = { species, speciesName: spec.name, name, where: placed.where, bugId: at };
    this.commitDoc({
      ...placed.changes,
      dex: { ...this.doc.dex, [playerId]: dex },
      ...(receiptId ? { wheelReceipts: { ...this.doc.wheelReceipts, [receiptId]: result } } : {}),
    });
    return result;
  }
  /** Another stall, paid for on the spot. */
  buildStall(playerId) {
    const built = this.doc.stalls[playerId] || 0, cost = STALL_COSTS[built];
    if (cost === undefined) throw new GameError('The barn has no room for another stall.', 409);
    const player = this.accounts.ensure(this.store.players[playerId]);
    this.accounts.requireFunds(player, cost, 'a new stall');
    this.accounts.change(player, -cost, 'barn-stall', 'Barn: built a stall');
    this.commitDoc({ stalls: { ...this.doc.stalls, [playerId]: built + 1 } });
    return this.view(playerId);
  }
  /** Choose the bug that comes with you. The old partner takes its stall, and keeps the partner's clock. */
  setPartner(playerId, bug, { guideDuty } = {}) {
    this.refresh(playerId);
    const pen = this.refresh(playerId, bug), partner = this.doc.pens[playerId];
    if (!pen || pen.stage !== 'creature') throw new GameError('Only a hatched, living bug can be your partner.', 409);
    if (pen === partner) return this.view(playerId);
    if (this.fights.fightOf(playerId)) throw new GameError('Not while one of your bugs is in a fight.', 409);
    const now = this.now();
    const stalled = partner.stage === 'creature' ? { ...partner, benchedAt: now, ...(Number(partner.healthLeft) < 100 && !partner.faintedAt ? { healthAt: now } : {}) } : partner;
    const changes = { pens: { ...this.doc.pens, [playerId]: this.unstall(pen) }, bench: { ...this.doc.bench, [playerId]: this.doc.bench[playerId].map((other) => (other === pen ? stalled : other)) } };
    if (this.doc.parties[playerId]?.length) {
      const promoteId = idOf(pen);
      const nextParty = this.doc.parties[playerId].filter((id) => {
        if (id === promoteId) return false;
        if (!isRarePlus(pen.species)) return true;
        const picked = this.penOf(playerId, id);
        return picked && !isRarePlus(picked.species);
      });
      if (nextParty.length !== this.doc.parties[playerId].length) changes.parties = { ...this.doc.parties, [playerId]: nextParty };
    }
    if (guideDuty) changes.guideDuty = guideDuty;
    this.commitDoc(changes);
    return this.view(playerId);
  }
  /** The partner's place is never left empty while a stall has someone in it: the first living bug steps up. */
  promote(playerId) {
    const bench = this.doc.bench[playerId];
    if (this.doc.pens[playerId] || !bench?.length) return;
    const next = bench.find((pen) => pen.stage === 'creature') || bench[0];
    this.commitDoc({ pens: { ...this.doc.pens, [playerId]: this.unstall(next) }, bench: { ...this.doc.bench, [playerId]: bench.filter((pen) => pen !== next) } });
  }

  /** Needs right now, from the last stored value and how long it's been (computed, never ticked on a timer). */
  needs(pen, now) { return this.needsAt(pen, now); }
  /** The same at any moment. */
  needsAt(pen, now) {
    // STEEZE's gauges do not decay from time or missed care; they stay where care or the gym last left them.
    if (isSteeze(pen?.species)) {
      const out = {};
      for (const s of STATS) {
        const v = pen.stats?.[s];
        out[s] = Math.max(0, Math.min(100, v?.v ?? 100));
      }
      return out;
    }
    const out = {};
    for (const s of STATS) {
      const v = pen.stats?.[s] || { v: 80, at: now };
      let dt = Math.max(0, now - v.at);
      if (pen.feederUntil) dt -= Math.max(0, Math.min(now, pen.feederUntil) - Math.max(v.at, pen.feederFrom || 0)); // the feeder keeps needs where they were
      const rate = s === 'hunger' ? DECAY_PER_HOUR.hunger * hungerMultOf(pen.species) : DECAY_PER_HOUR[s];
      out[s] = Math.max(0, Math.min(100, v.v - (rate * Math.max(0, dt)) / 3600e3));
    }
    return out;
  }
  hatchIfDue(playerId, pen, now, stalled = false) {
    if (pen.stage !== 'egg' || now < pen.hatchAt) return false;
    const at = pen.hatchAt;
    const name = this.newName(playerId, BY_ID[pen.species]);
    if (pen.fossil) pen.hatchedFrom = pen.fossil;
    delete pen.fossil; delete pen.hatchFloorAt; delete pen.totalMs;
    Object.assign(pen, { stage: 'creature', name, bornAt: at, fedAt: at, xp: this.startXp, dayXpAt: at, cool: {}, combatVersion: 1,
      stats: Object.fromEntries(STATS.map((s) => [s, { v: 80, at }])), ...(stalled ? { benchedAt: at } : {}) });
    return true;
  }
  /** Day bonus: every full day alive adds DAY_XP, if its needs averaged at least 25 at the end of that day, and `toyXp` for the toy it is left with. */
  accrue(pen, now, toyXp = 0) {
    now = Math.min(now, pen.diedAt || Infinity);
    while (now - pen.dayXpAt >= 24 * 3600e3) {
      pen.dayXpAt += 24 * 3600e3;
      const n = this.needsAt(pen, pen.dayXpAt);
      const level = levelFor(pen.xp, pen.cap); // each day's XP fades by the level it had that day
      if ((n.hunger + n.mood) / 2 >= 25) pen.xp += fadedXp(DAY_XP, level);
      pen.xp += fadedXp(toyXp, level);
      if ((pen.feederUntil || 0) >= pen.dayXpAt && (pen.feederFrom || 0) < pen.dayXpAt) pen.xp += fadedXp(FEEDER_DAY_XP, level);
    }
  }
  isBusyInBout(playerId, pen) {
    if (!pen?.bornAt) return false;
    const fight = this.fights?.fightOf?.(playerId);
    if (fight?.bugs?.includes(pen.bornAt)) return true;
    return this.store.players?.[playerId]?.barnBouts?.open?.petBornAt === pen.bornAt;
  }
  /** Wall-clock ms spent in a stall at >= STALL_HEAL_FED_MIN hunger (`fedMs`) vs below it while > 0 (`baseMs`). */
  stallRecoverySegments(pen, from, until) {
    if (until <= from) return { baseMs: 0, fedMs: 0 };
    if (isSteeze(pen?.species)) {
      const h = pen.stats?.hunger?.v ?? 100;
      if (h <= 0) return { baseMs: 0, fedMs: 0 };
      const ms = until - from;
      return h >= STALL_HEAL_FED_MIN ? { baseMs: 0, fedMs: ms } : { baseMs: ms, fedMs: 0 };
    }
    const cuts = [from, until];
    const f0 = pen.feederFrom || 0, f1 = pen.feederUntil || 0;
    if (f1 > f0) {
      if (f0 > from && f0 < until) cuts.push(f0);
      if (f1 > from && f1 < until) cuts.push(f1);
    }
    cuts.sort((a, b) => a - b);
    let baseMs = 0, fedMs = 0;
    for (let i = 0; i < cuts.length - 1; i++) {
      const a = cuts[i], b = cuts[i + 1];
      if (b <= a) continue;
      const wallMs = b - a;
      const hA = this.needsAt(pen, a).hunger;
      if (hA <= 0) continue;
      if (f1 > f0 && a >= f0 && b <= f1) {
        if (hA >= STALL_HEAL_FED_MIN) fedMs += wallMs;
        else baseMs += wallMs;
        continue;
      }
      const drop = ((b - a) * DECAY_PER_HOUR.hunger * hungerMultOf(pen.species)) / 3600e3;
      if (drop <= 0) {
        if (hA >= STALL_HEAL_FED_MIN) fedMs += wallMs;
        else baseMs += wallMs;
      } else {
        const fracFed = Math.max(0, Math.min(1, (hA - STALL_HEAL_FED_MIN) / drop));
        const fracAlive = Math.max(0, Math.min(1, hA / drop));
        fedMs += wallMs * fracFed;
        baseMs += wallMs * Math.max(0, fracAlive - fracFed);
      }
    }
    return { baseMs, fedMs };
  }
  /** Injured bugs resting in a stall slowly recover HP (double speed when Fed >= STALL_HEAL_FED_MIN, paused at 0% Fed or in a bout). */
  recoverInStall(playerId, pen, now) {
    if (!pen.benchedAt || pen.stage !== 'creature' || pen.faintedAt || pen.sick || pen.taken || isHeesheeHeld(pen)) return false;
    const h = Number(pen.healthLeft);
    if (!Number.isFinite(h) || h >= 100) {
      if (pen.healthAt == null) return false;
      delete pen.healthAt;
      return true;
    }
    const until = Math.min(now, pen.diedAt || Infinity);
    const from = pen.healthAt ?? pen.benchedAt;
    if (until <= from) {
      if (pen.healthAt == null) { pen.healthAt = from; return true; }
      return false;
    }
    if (this.isBusyInBout(playerId, pen)) {
      if (pen.healthAt === until) return false;
      pen.healthAt = until;
      return true;
    }
    const { baseMs, fedMs } = this.stallRecoverySegments(pen, from, until);
    const gain = (fedMs / 3600e3) * STALL_HEAL_PER_HOUR * STALL_HEAL_FED_BONUS + (baseMs / 3600e3) * STALL_HEAL_PER_HOUR;
    const next = Math.min(100, h + gain);
    if (next >= 100) {
      delete pen.healthLeft;
      delete pen.healthAt;
      return true;
    }
    if (gain <= 0 && pen.healthAt === until) return false;
    pen.healthLeft = next;
    pen.healthAt = until;
    return true;
  }
  /**
   * The partner as a seat at a table shows it, read straight off the pen: no Barn view, no refresh and no save. Null
   * unless it is hatched, alive and not held by the Heeshee. An egg that is due hatches first, as the Barn would.
   */
  seatBug(playerId) {
    let pen = this.doc.pens[playerId];
    if (pen?.stage === 'egg' && this.now() >= pen.hatchAt) pen = this.refresh(playerId);
    if (!pen || pen.stage !== 'creature' || isHeesheeHeld(pen) || this.now() >= this.deathAt(pen) || !BY_ID[pen.species]) return null;
    return { stage: 'creature', species: pen.species, speciesName: BY_ID[pen.species].name, name: givenName(pen.species, pen.name, pen.evo),
      level: levelFor(pen.xp, pen.cap), style: this.looksOf(playerId, pen) || null, fainted: !!pen.faintedAt };
  }
  /** Bring one bug up to date (the partner, or the one named) and hand it back. */
  refresh(playerId, bug) {
    this.applyBoutReward(playerId);
    this.promote(playerId);
    const pen = this.penOf(playerId, bug);
    if (!pen) { if (bug != null) throw new GameError('That bug is not in your barn.', 404); return null; }
    const now = this.now();
    let dirty = this.hatchIfDue(playerId, pen, now, pen !== this.doc.pens[playerId]);
    dirty = this.saw(playerId, formsOf(pen)) || dirty; // the Bugdex: hatched, caught or evolved, its owner has met it
    const cap = capOf(pen);
    if (pen.stage === 'creature' && pen.cap !== cap) { pen.cap = cap; dirty = true; }
    // Training earned before it could fade starts its clock the first time the bug is looked at, not at its last workout
    if (pen.gym?.fit > 0 && !pen.gym.fitAt) { pen.gym = { ...pen.gym, fitAt: now, fitBest: Math.max(Number(pen.gym.fitBest) || 0, pen.gym.fit) }; dirty = true; }
    if (pen.stage === 'creature' && !isHeesheeHeld(pen)) {
      const before = pen.xp; const dies = this.deathAt(pen);
      if (!isSteeze(pen.species) && now >= dies) { pen.diedAt = dies; }
      this.accrue(pen, now, this.styleOf?.(playerId, idOf(pen)).toyXp || 0); dirty ||= pen.xp !== before;
      // Stall healing is brought up to date in memory on every look but saved with the next real change: from the stored
      // healthAt it works out the same after a restart, and a read no longer rewrites barn.json while a bug heals.
      this.recoverInStall(playerId, pen, now);
      if (isSteeze(pen.species) && !(pen.evo >= 1) && levelFor(pen.xp || 0, pen.cap || LEVEL_CAP) >= STEEZE_EVO_LEVEL) {
        pen.evo = 1; pen.name = STEEZE_EVO_NAME; pen.evolvedAt = now; pen.evoLevelBefore = STEEZE_EVO_LEVEL - 1;
        delete pen.sick; delete pen.taken; delete pen.holdForm;
        this.saw(playerId, formsOf(pen));
        dirty = true;
      }
      if (pen.diedAt && !isSteeze(pen.species)) { pen.stage = 'dead'; dirty = true; }
    }
    if (dirty) this.save();
    return pen;
  }

  /** `seen` is the Barn page itself asking: it clears the "decided while you were away" flag and reports it once. */
  view(playerId, { seen = false } = {}) {
    if (seen) this.seenAt.set(playerId, this.now()); // "in the barn now" for 20 s
    this.fights.sweep();
    this.expireBouts();
    try { this.trades?.settle(); } catch (error) { console.error('Trade settle failed:', error.message); } // expired offers' cash goes home
    const player = this.store.players?.[playerId], unseenBout = seen && !!player?.barnBouts?.unseen;
    if (unseenBout) this.store.commitPlayerDrafts([{ ...player, barnBouts: { ...player.barnBouts, unseen: null } }]);
    const stable = this.stable(playerId);
    const mood = this.shaftStory(playerId)?.mood;
    for (const bug of stable.bugs) {
      if (mood === 'warm' || (mood === 'cold' && bug.remembersShaft)) bug.shaftMood = mood;
    }
    // `pen` is the partner, as every page that knows one bug expects; `lastBout` the newest fight of any of them.
    const evoNews = this.evoNewsOf(playerId);
    const heesheeHold = this.heesheeHolds(playerId)[0] || null;
    return { pen: stable.bugs.find((bug) => bug.partner) || null, serverNow: this.now(), stable, lastBout: stable.bugs.map((bug) => bug.lastBout).filter(Boolean).sort((a, b) => b.at - a.at)[0] || null,
      ...this.board(playerId), ...this.ring(playerId), unseenBout, live: this.fights.fightOf(playerId)?.id || null, dex: Object.keys(this.doc.dex[playerId] || {}), tradeWaiting: this.trades?.count(playerId) || 0, ...(evoNews ? { evoNews } : {}), ...(this.foreman?.noteOf?.(playerId) ? { foremanNote: this.foreman.noteOf(playerId) } : {}),
      ...(heesheeHold ? { heesheeHold: { name: heesheeHold.name, line: heesheeAfraidLine(heesheeHold.name, { short: true }) } } : {}),
      ...(this.chimeraOf(playerId) ? { chimera: chimeraPublic(this.chimeraOf(playerId)) } : {}),
      ...(this.pendingKillOf(playerId) ? { pendingKill: this.pendingKillOf(playerId) } : {}),
      ...(this.killNoticeOf(playerId) ? { killNotice: this.killNoticeOf(playerId) } : {}) };
  }
  guideHistory(playerId, pen) {
    const trips = this.store.players?.[playerId]?.mining?.guideTrips?.[idOf(pen)];
    return { ...(trips ? { guideTrips: trips } : {}), ...(pen.lifetimePartner ? { lifetimePartner: true } : {}),
      ...(pen.remembersShaft ? { remembersShaft: true } : {}) };
  }
  /** The stalls: how many, what the next one costs, and every bug in them as its owner sees it, partner first. */
  stable(playerId) {
    this.refresh(playerId);
    const now = this.now();
    // Their stalls may be empty now. Keep only the names and trip numbers
    // needed to display their gifts, without exposing the payment record.
    const trips = this.store.players?.[playerId]?.mining?.guideTrips;
    const keepsakes = (this.doc.shaftOfferings?.[playerId]?.bugs || [])
      .filter(({ id }) => trips?.[id] > 0)
      .map(({ id, name }) => ({ id, name, guideTrips: trips[id] }));
    return { keepsakes, stalls: this.stalls(playerId), nextStall: STALL_COSTS[this.doc.stalls[playerId] || 0] ?? null, room: this.room(playerId),
      party: this.party(playerId).map(idOf), partyPicks: this.validPartyPicks(playerId), // who walks into the mine, as it stands now, and the two saved
      bugs: this.bugs(playerId).map((pen) => idOf(pen)).map((id) => ({ ...this.petView(playerId, id).pen, farmable: this.canTravel(playerId, this.penOf(playerId, id)) })),
      farm: this.farmBugs(playerId).map((pen) => {
        if (pen.stage === 'egg') {
          const at = pen.farmedAt || now;
          return {
            id: idOf(pen), stage: 'egg', fossil: pen.fossil || null,
            name: pen.fossil === 'amber' ? 'Shaft 13 Amber' : pen.fossil ? 'Shaft 13 Fossil' : 'Mine Egg',
            farmedAt: pen.farmedAt, hatchLeftMs: Math.max(0, pen.hatchAt - at),
            totalMs: pen.totalMs || Math.max(1, pen.hatchAt - pen.eggAt),
          };
        }
        const lvl = levelFor(pen.xp, pen.cap);
        return { id: idOf(pen), name: givenName(pen.species, pen.name, pen.evo), species: pen.species, speciesName: BY_ID[pen.species]?.name, level: lvl,
          ...this.guideHistory(playerId, pen),
          xp: pen.xp || 0, ...(pen.caughtXp != null ? { caughtXp: pen.caughtXp } : {}), ...(pen.caughtAt ? { caughtAt: pen.caughtAt } : {}), ...(pen.valley ? { valley: true } : {}),
          ...(pen.donorSpecies ? { donorSpecies: pen.donorSpecies } : {}),
          evo: pen.evo || 0, ...(pen.shiny ? { shiny: true } : {}), style: this.looksOf(playerId, pen) || null, farmedAt: pen.farmedAt, record: pen.record || { w: 0, l: 0, d: 0 }, ...this.hpOf(pen, lvl),
          gym: this.gymStatus(pen, now) }; // its daily lock stands as it was when it rode out
      }) };
  }

  /**
   * The ring: every living bug, the caller's challenges and the recent fights. The same for a player with no bug.
   * No odds here: a line is 400 simulated fights, so the ring asks `odds` for the one bug it has picked, when it is open.
   */
  ring(playerId) {
    const now = this.now(), players = this.store.players || {};
    const roster = Object.keys(this.doc.pens).flatMap((ownerId) => this.bugs(ownerId).flatMap((pen) => {
      const owner = players[ownerId];
      if (!owner || owner.hidden || pen.stage !== 'creature' || now >= this.deathAt(pen)) return [];
      const level = levelFor(pen.xp, pen.cap);
      // What a visitor to the owner's room could already see, plus the record: never needs, XP or care history.
      return [{ id: idOf(pen), ownerId, owner: owner.name, name: pen.name, species: pen.species, level, style: this.looksOf(ownerId, pen) || null,
        record: pen.record || { w: 0, l: 0, d: 0 }, fights: level >= BOUT_LEVEL && !isHeesheeHeld(pen), ...this.hpOf(pen, level), fainted: !!pen.faintedAt, ...(isHeesheeHeld(pen) ? { heesheeHeld: true } : {}),
        ...(this.fights.fightOf(ownerId) ? { inRing: true } : {}) }];
    })).sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
    // A challenge names both bugs (one sent before stalls means each owner's partner).
    const named = c => { const mine = this.penOf(c.from, c.fromBug), theirs = this.penOf(c.to, c.toBug);
      // `line` is the challenger's chance once both are fit to fight (a fainted bug must heal to 100% at the Bug Center first)
      const fullIfFainted = (pid, pen) => { const f = this.fighter(pid, pen); return pen.faintedAt || !(f.health > 0) ? { ...f, health: 100 } : f; };
      const p = mine?.stage === 'creature' && theirs?.stage === 'creature' ? line(fullIfFainted(c.from, mine), fullIfFainted(c.to, theirs)) : null;
      const wait = this.challengeWait(c);
      return { ...c, fromName: players[c.from]?.name || 'Someone', toName: players[c.to]?.name || 'Someone', fromBug: mine ? idOf(mine) : null, toBug: theirs ? idOf(theirs) : null, fromBugName: mine?.name || 'A bug', toBugName: theirs?.name || 'a bug',
        ...(mine?.stage === 'creature' ? { fromHp: this.hpOf(mine) } : {}), ...(theirs?.stage === 'creature' ? { toHp: this.hpOf(theirs) } : {}),
        ...(p ? { line: p, risk: riskFor(c.stake, p) } : {}), ...(wait ? { wait } : {}) }; };
    // Each owner's record against other people (Barn bouts, Grudge Matches and miner-on-miner mine fights), as the leaderboard counts it.
    const vsPeople = Object.fromEntries([...new Set(roster.map((bug) => bug.ownerId))].map((id) => {
      const by = this.battleLog?.statsOf(id)?.by;
      return [id, by ? { w: by.bout.w + by.raid.w, l: by.bout.l + by.raid.l, d: by.bout.d + by.raid.d } : { w: 0, l: 0, d: 0 }];
    }));
    // For each owner, as this viewer sees them: their face (as on the leaderboard) and your record against each other.
    const pairs = this.battleLog?.pairs?.()?.[playerId] || {};
    const face = (p) => { try { return this.avatarOf?.(p) || null; } catch { return null; } }; // a broken face loses the face, not the Barn
    const now2 = this.now(), recent = (this.doc.snubs || []).filter(s => now2 - s.at < SNUB_MS);
    const rotWith = (id) => { const s = recent.find(x => (x.by === id && x.on === playerId) || (x.by === playerId && x.on === id)); return s ? { by: s.by === id ? 'them' : 'you', at: s.at } : null; };
    const rivals = Object.fromEntries(Object.keys(vsPeople).map((id) => [id, { avatar: face(players[id]), h2h: pairs[id] || null,
      ...(now2 - (this.seenAt.get(id) ?? -Infinity) < HERE_MS ? { here: true } : {}), ...(rotWith(id) ? { rot: rotWith(id) } : {}) }]));
    const rots = recent.filter(s => now2 - s.at < 86400e3 && players[s.by] && players[s.on]).map(s => ({ by: players[s.by].name, on: players[s.on].name, at: s.at }));
    return { roster, vsPeople, rivals, rots,
      challenges: { incoming: this.doc.challenges.filter(c => c.to === playerId).map(named), outgoing: this.doc.challenges.filter(c => c.from === playerId).map(named) },
      playerChallenges: { incoming: this.doc.playerChallenges.filter(c => c.to === playerId).map(c => this.playerChallengeView(c)), outgoing: this.doc.playerChallenges.filter(c => c.from === playerId).map(c => this.playerChallengeView(c)) },
      fights: this.doc.fights.map(({ id, at, stake, pot, winner, sides, format }) => ({ id, at, pot: pot ?? cents(stake * 2), winner, ...(format ? { format } : {}), sides: sides.map(({ ownerId, owner, fighter }) => ({ ownerId, owner, name: fighter.name, species: fighter.species, level: fighter.level })) })) };
  }

  /** The Barn button's count: challenges to this player, a fight decided while they were away, and (with a bug fit to fight) bouts anyone else has open. */
  challengeCount(playerId) {
    const now = this.now(), players = this.store.players || {};
    const canFight = this.bugs(playerId).some((pen) => pen.stage === 'creature' && !pen.faintedAt && !isHeesheeHeld(pen) && levelFor(pen.xp, pen.cap) >= BOUT_LEVEL && now < this.deathAt(pen));
    return this.doc.challenges.filter(c => c.to === playerId && now < c.expiresAt).length + this.doc.playerChallenges.filter(c => c.to === playerId && now < c.expiresAt).length + (players[playerId]?.barnBouts?.unseen ? 1 : 0) + (this.fights.fightOf(playerId) ? 1 : 0)
      + (canFight ? Object.values(players).filter(p => p.id !== playerId && p.barnBouts?.open && now < p.barnBouts.open.expiresAt).length : 0)
      + (this.trades?.count(playerId) || 0); // trade offers waiting on them, and answers to theirs
  }

  /** A recent fight as anyone may watch it: the bugs as drawn and the blows, without setups, condition or wallets. */
  fight(id) {
    const found = this.doc.fights.find(fight => fight.id === id);
    if (!found) throw new GameError('That fight has left the record.', 404);
    const [you, them] = found.sides.map(({ owner, fighter }) => ({ owner, name: fighter.name, species: fighter.species, level: fighter.level, style: fighter.style }));
    return { id: found.id, at: found.at, you, them, rounds: found.rounds, maxHp: found.maxHp, ...(found.startHp ? { startHp: found.startHp } : {}), pot: found.pot ?? cents(found.stake * 2),
      result: found.winner === null ? 'draw' : found.winner === 0 ? 'won' : 'lost' };
  }

  petView(playerId, bug) {
    const pen = this.refresh(playerId, bug);
    const now = this.now();
    if (!pen) return { pen: null, serverNow: now };
    const which = { id: idOf(pen), partner: pen === this.doc.pens[playerId] };
    if (pen.stage === 'egg') return { pen: { ...which, stage: 'egg', eggAt: pen.eggAt, hatchAt: pen.hatchAt, warmCoolMs: Math.max(0, (pen.warmedAt || 0) + CARE.play.cooldownMs - now), ...(pen.fossil ? { fossil: pen.fossil, totalMs: pen.totalMs || Math.max(1, pen.hatchAt - pen.eggAt), atFloor: !!(pen.hatchFloorAt && pen.hatchAt <= pen.hatchFloorAt) } : {}) }, serverNow: now };
    const c = BY_ID[pen.species];
    if (pen.stage === 'dead') return { pen: { ...which, stage: 'dead', species: c.id, speciesName: c.name, sci: c.sci, name: givenName(pen.species, pen.name, pen.evo), bornAt: pen.bornAt, diedAt: pen.diedAt, ...(pen.killedBy ? { killedBy: pen.killedBy } : {}), level: levelFor(pen.xp, pen.cap), record: pen.record || { w: 0, l: 0, d: 0 } }, serverNow: now };
    const level = levelFor(pen.xp, pen.cap);
    const needs = this.needs(pen, now);
    const cool = {
      ...Object.fromEntries(Object.entries(CARE).map(([k, a]) => [k, Math.max(0, (pen.cool[k] || 0) + a.cooldownMs - now)])),
      ...(isSteeze(pen.species) ? { clean: Math.max(0, (pen.cool.clean || 0) + STEEZE_POLITICS_COOL_MS - now) } : {}),
    };
    const dies = this.deathAt(pen); const warn = this.starving(pen, now);
    const kitInfo = this.styleOf?.(playerId, idOf(pen)) || {};
    return { pen: { ...which, stage: 'creature', species: c.id, speciesName: c.name, sci: c.sci, name: givenName(pen.species, pen.name, pen.evo), bornAt: pen.bornAt,
      ...this.guideHistory(playerId, pen),
      ...(pen.specimen ? { specimen: pen.specimen } : {}),
      fedAt: pen.fedAt, feederUntil: pen.feederUntil || 0, lunch: pen.lunch || null, style: this.looksOf(playerId, pen) || null, gearBonus: kitInfo.gearBonus || 0, defenseBonus: kitInfo.defenseBonus || 0, ...(kitInfo.mythril ? { mythril: true } : {}), toyMood: kitInfo.toyMood || 0, toyXp: kitInfo.toyXp || 0, condition: Math.min(...Object.values(needs).map((v) => Math.round(v))), ...(kitInfo.kit ? { kit: kitInfo.kit } : {}), starving: warn, diesInMs: warn ? Math.max(0, dies - now) : null,
      level, xp: pen.xp, xpThis: xpFor(level), xpNext: level >= pen.cap ? null : xpFor(level + 1), cap: pen.cap,
      ...(pen.caughtXp != null ? { caughtXp: pen.caughtXp } : {}), ...(pen.caughtAt ? { caughtAt: pen.caughtAt } : {}), ...(pen.valley ? { valley: true } : {}),
      ...(this.onExpedition?.(playerId) && pen === this.doc.pens[playerId] ? { inValley: true } : {}),
      tonicsToday: pen.tonic?.day === mineDay(now) ? (Number(pen.tonic.count) || 0) : 0, tonicMax: TONIC_DAILY_MAX,
      evo: pen.evo || 0, ...(pen.shiny ? { shiny: true } : {}), ...(pen.evolvedAt ? { evolvedAt: pen.evolvedAt } : {}), ...this.evolveNotes(playerId, pen), ...(pen.botched ? { botched: pen.botched } : {}), ...(pen.parts ? { parts: pen.parts } : {}), ...(pen.donorSpecies ? { donorSpecies: pen.donorSpecies } : {}), ...(pen.sick ? { sick: true } : {}), ...(pen.taken ? { taken: true, donors: this.donors(playerId, pen).map((d) => ({ id: idOf(d), name: d.name, species: d.species, level: levelFor(d.xp, d.cap) })) } : {}),
      needs: Object.fromEntries(Object.entries(needs).map(([k, v]) => [k, Math.round(v)])), cool,
      abilities: movesFor(c.id, level, pen.legacyAbilities || 0, pen.evo || 0), trait: traitFor(c.id, level),
      battle: battleFor(c.id, level, pen.legacyAbilities || 0, pen.battle, pen.evo || 0),
      combat: { ...combatStats(level, c.id, pen.evo || 0), stats: effectiveStats(c.id, pen.evo || 0), archetype: archetypeOf(c.id, pen.evo || 0), lateBloomer: !!c.lateBloomer },
      arena: level >= BOUT_LEVEL, arenaLevel: BOUT_LEVEL, careXp: fadedXp(CARE_XP, level), mood: moodWord(needs), record: pen.record || { w: 0, l: 0, d: 0 },
      title: pen.record?.w >= 5 ? 'Barn Menace' : null,
      fainted: !!pen.faintedAt, ...(pen.faintedAt ? { recoverMs: Math.max(0, pen.faintedAt + RECOVER_MS - now), healCost: healCostOf(c.id), faintedAt: pen.faintedAt, faintedBy: pen.faintedBy || null, faintedIn: pen.faintedIn || 'mines' } : {}),
      ...(isHeesheeHeld(pen) ? { heesheeHeld: true, heesheeHeldAt: pen.heesheeHeldAt || null } : (this.heesheeHolds(playerId).length ? { heesheeAfraid: true } : {})),
      ...this.hpOf(pen, level),
      ...(pen !== this.doc.pens[playerId] && !pen.faintedAt && !pen.sick && !pen.taken && !isHeesheeHeld(pen) && healthOf(pen) < 100 && !this.isBusyInBout(playerId, pen)
        ? { stallHeal: { rate: needs.hunger <= 0 ? 0 : needs.hunger >= STALL_HEAL_FED_MIN ? STALL_HEAL_PER_HOUR * STALL_HEAL_FED_BONUS : STALL_HEAL_PER_HOUR,
            wellFed: needs.hunger >= STALL_HEAL_FED_MIN, paused: needs.hunger <= 0 } }
        : {}),
      mineRecord: pen.mineRecord || { w: 0, l: 0 },
      gym: { ...gymView(pen.gym, now), ...this.gymStatus(pen, now),
        creatine: !!pen.gymCreatine, short: !!pen.gymShort && gymReadyAt(pen.gymLastAt, true) > now },
      gymReadyAt: gymReadyAt(pen.gymLastAt, pen.gymShort),
      lastBout: pen.lastBout || null }, serverNow: now };
  }

  /** Where a bug stands with the gym's one-workout-a-day lock, for a chip: `readyIn` ms until it may train again (0 = it may). */
  gymStatus(pen, now = this.now()) {
    const readyAt = gymReadyAt(pen.gymLastAt, pen.gymShort);
    return { readyAt, readyIn: Math.max(0, readyAt - now) };
  }
  /** HP for display: percent, points out of the level's max, and whether a nurse visit would help. */
  hpOf(pen, level = levelFor(pen.xp, pen.cap)) {
    const health = healthOf(pen), maxHp = combatStats(level, pen?.species, pen?.evo || 0).maxHp;
    return { health, hp: health === 0 ? 0 : Math.max(1, Math.ceil((maxHp * health) / 100)), maxHp, hurt: health > 0 && health < 100 };
  }
  /**
   * A fight is over: each owner's bug keeps the health it finished on, win or lose. A knockout is left to the fight's own
   * settle (battleResult, applyBoutReward), which marks it fainted; a fainted bug is not touched here.
   */
  keepHealth(fight) {
    const S = fight?.S; if (!S) return;
    let changes = null; // both corners in one barn write
    const now = this.now(), foeName = (i) => fight.fighters?.[1 - i]?.name || null;
    for (const i of [0, 1]) {
      const pid = fight.players?.[i];
      if (!pid) continue;
      const party = S.party?.[i], activeSlot = S.active?.[i] ?? 0;
      if (party?.[activeSlot]) party[activeSlot].hp = Math.max(0, S.hp[i]);
      const targets = party?.length
        ? party.filter((entry) => entry.entered).map((entry) => ({
            ...entry,
            bornAt: entry.bornAt ?? (entry.slot === activeSlot ? fight.bugs?.[i] : null),
          })).filter((entry) => entry.bornAt != null)
        : fight.bugs?.[i] != null ? [{ slot: 0, bornAt: fight.bugs[i], hp: S.hp[i], maxHp: S.maxHp[i] }] : [];
      for (const entry of targets) {
        const pen = this.bugs(pid).find((kept) => kept.stage === 'creature' && kept.bornAt === entry.bornAt);
        if (!pen || pen.faintedAt) continue;
        if (entry.hp <= 0) {
          if (fight.over?.reason === 'forfeit' || (fight.kind === 'barn' ? entry.slot === 0 : entry.bornAt === fight.bugs?.[i])) continue; // a ring fight's lead is settled with its receipt
          const { healthLeft: _h, healthAt: _ha, ...rest } = pen;
          const next = { ...rest, faintedAt: now, ...(foeName(i) ? { faintedBy: foeName(i) } : {}), faintedIn: fight.kind === 'circuit' ? 'circuit' : fight.kind === 'barn' ? 'ring' : 'mines' };
          const partner = (changes?.pens || this.doc.pens)[pid], same = (other) => other && idOf(other) === idOf(pen);
          if (same(partner)) changes = { ...changes, pens: { ...(changes?.pens || this.doc.pens), [pid]: next } };
          else { const all = changes?.bench || this.doc.bench; changes = { ...changes, bench: { ...all, [pid]: (all[pid] || []).map((other) => (same(other) ? next : other)) } }; }
          continue;
        }
        const pct = Math.max(1, Math.min(100, Math.round((entry.hp / entry.maxHp) * 100)));
        if (pct === healthOf(pen) && (pct < 100 || pen.healthLeft == null)) continue; // nothing to write
        const { healthLeft: _h, healthAt: _ha, ...rest } = pen, next = pct >= 100 ? rest : { ...rest, healthLeft: pct, ...(pen.benchedAt ? { healthAt: now } : {}) };
        const partner = (changes?.pens || this.doc.pens)[pid], same = (other) => other && idOf(other) === idOf(pen);
        if (same(partner)) changes = { ...changes, pens: { ...(changes?.pens || this.doc.pens), [pid]: next } };
        else { const all = changes?.bench || this.doc.bench; changes = { ...changes, bench: { ...all, [pid]: (all[pid] || []).map((other) => (same(other) ? next : other)) } }; }
      }
    }
    if (changes) this.commitDoc(changes);
  }
  /**
   * A heal item (catalog/bug.js `use: 'heal'`): `amount` percent of its health back, up to full. It cannot wake a
   * fainted bug (that is the Bug Center's job), nor reach one mid-fight or with the Heeshee. Throws before anything is spent.
   */
  healBy(playerId, bug, amount) {
    const pen = this.refresh(playerId, bug);
    if (!pen || pen.stage !== 'creature') throw new GameError('You need a hatched bug for that.', 409);
    if (pen.faintedAt) throw new GameError(`${pen.name} fainted. Only the Bug Center can wake it.`, 409);
    if (isHeesheeHeld(pen)) throw new GameError(`${pen.name} is not here to take it.`, 409);
    if (this.now() >= this.deathAt(pen)) throw new GameError('It is too late for that.', 409);
    if (this.fights.fightOf(playerId)) throw new GameError('Not mid-fight. After.', 409);
    const before = healthOf(pen);
    if (before >= 100) throw new GameError(`${pen.name} is already at full health.`, 409);
    const health = Math.min(100, before + Math.max(0, Math.round(amount)));
    const { healthLeft: _h, healthAt: _ha, ...rest } = pen;
    this.commitPen(playerId, health >= 100 ? rest : { ...rest, healthLeft: health, ...(pen.benchedAt ? { healthAt: this.now() } : {}) });
    const after = this.penOf(playerId, idOf(pen));
    return { id: idOf(after), name: after.name, before, ...this.hpOf(after) };
  }

  /** Feed or play (plus STEEZE's "Discuss politics" gag on action `'clean'`). Free, on a cooldown. */
  care(playerId, action, bug) {
    const a = CARE[action];
    if (!a && action !== 'clean') throw new GameError('The barn does not know how to do that.', 400);
    const pen = this.refresh(playerId, bug);
    if (!pen) throw new GameError('Your barn is empty. Keep an eye out in the mines.', 404);
    const now = this.now();
    if (pen.stage === 'egg') {
      // Starter eggs keep a fixed hatch time; Shaft 13 fossils shave time under the heat lamp down to the 3-day floor.
      if (action !== 'play') throw new GameError(pen.fossil ? 'It is a fossil. Keep it under the heat lamp.' : 'It is an egg. Maybe just keep it warm.', 409);
      if (now - (pen.warmedAt || 0) < a.cooldownMs) throw new GameError(pen.fossil ? 'The lamp is already hot. Give it a minute.' : 'The egg is toasty. Give it a minute.', 429);
      if (pen.fossil) {
        const shave = Math.max(1, Math.round(FOSSIL_WARM_SHAVE_MS * (this.incubateMs / DEFAULT_INCUBATE_MS)));
        const floor = Math.max(now, pen.hatchFloorAt || (pen.eggAt + this.incubateMs));
        pen.hatchAt = Math.max(floor, pen.hatchAt - shave);
      }
      pen.warmedAt = now; this.save();
      return this.view(playerId);
    }
    if (action === 'clean' && !isSteeze(pen.species)) throw new GameError('The barn does not know how to do that.', 400);
    if (pen.stage === 'dead') throw new GameError('It is past caring now.', 409);
    if (isHeesheeHeld(pen)) throw new GameError(`Your bug is nowhere to be found. The Heeshee Mazode took it.`, 409);
    if (pen.sick) throw new GameError(`${pen.name} is not well. The Bug Center, now.`, 409);
    if (pen.taken) throw new GameError(`${pen.name} is not here. There is a ticket. The Bug Center has the rest.`, 409);
    if (action === 'clean') {
      if (now - (pen.cool.clean || 0) < STEEZE_POLITICS_COOL_MS) throw new GameError('You just talked politics with him. Give it a minute.', 429);
      pen.cool.clean = now;
      pen.xp += fadedXp(CARE_XP, levelFor(pen.xp, pen.cap));
      this.save();
      return this.view(playerId);
    }
    if (now - (pen.cool[action] || 0) < a.cooldownMs) throw new GameError(`You just ${a.word} it. Give it a minute.`, 429);
    const n = this.needs(pen, now);
    for (const s of STATS) pen.stats[s] = { v: n[s], at: now }; // re-base all needs, then bump one
    const toy = action === 'play' ? (this.styleOf?.(playerId, idOf(pen)).toyMood || 0) : 0; // store toy: capped at +20
    pen.stats[a.stat].v = Math.min(100, n[a.stat] + a.gain + toy);
    pen.cool[action] = now;
    if (action === 'feed') pen.fedAt = now;
    pen.xp += fadedXp(CARE_XP, levelFor(pen.xp, pen.cap));
    this.save();
    return this.view(playerId);
  }

  /** One bug's gym loads and what they do, now (all zeros for a bug that never trained). Pvp reads `rage` from here. */
  gymOf(pen) { return gymEffects(gymAt(pen?.gym, this.now())); }
  /** A mine shift as the guide takes a little Energy from the partner (engine/gym.js GUIDE_ENERGY). It is never refused: a tired guide still walks, slowly. */
  tireGuide(playerId, cost = GUIDE_ENERGY) {
    const pen = this.penOf(playerId);
    if (!pen || pen.stage !== 'creature' || pen.faintedAt) return;
    const now = this.now(), at = gymAt(pen.gym, now), next = structuredClone(pen);
    next.gym = { ...(pen.gym || {}), roid: at.roid, energy: Math.max(0, at.energy - cost), at: now }; // Training keeps its own clock
    this.commitPen(playerId, next);
  }
  /**
   * The Bug Gym (engine/gym.js): one session on one path for a living, standing bug. Needs move by the path's deltas
   * (re-based now, as care does), XP fades by level, and the vial costs cash. Returns the barn view
   * plus `gym`: the session's outcome with before/after numbers, for the page's result card.
   */
  train(playerId, path, bug) {
    const p = PATHS[path];
    if (!p) throw new GameError('The gym does not have that machine.', 400);
    const pen = this.refresh(playerId, bug);
    if (!pen) throw new GameError('Your barn is empty. Keep an eye out in the mines.', 404);
    if (pen.stage === 'egg') throw new GameError('Eggs do not lift. Mostly.', 409);
    if (pen.stage === 'dead') throw new GameError('It is past training now.', 409);
    if (isHeesheeHeld(pen) || (pen === this.doc.pens[playerId] && bugLostToHeeshee(this, playerId))) throw new GameError('Your bug is nowhere to be found. The Heeshee Mazode took it.', 409);
    if (pen.sick) throw new GameError(`${pen.name} is not well. The Bug Center, now.`, 409);
    if (pen.taken) throw new GameError(`${pen.name} is not here. There is a ticket. The Bug Center has the rest.`, 409);
    if (pen.faintedAt) throw new GameError(`${pen.name} fainted. Take it to the Bug Center first.`, 409);
    if (this.fights.fightOf(playerId)) throw new GameError('Not while one of your bugs is in a fight.', 409);
    const now = this.now(), n = this.needs(pen, now), level = levelFor(pen.xp, pen.cap);
    // one workout per bug per Pacific calendar day, any path (Cool Down & Stretch included). A blocked try costs nothing.
    const readyAt = gymReadyAt(pen.gymLastAt, pen.gymShort);
    if (readyAt > now) {
      const left = readyAt - now, h = Math.floor(left / 3600e3), m = Math.ceil((left % 3600e3) / 60e3);
      throw Object.assign(new GameError(`${pen.name} already trained today. Next workout in ${m === 60 ? `${h + 1}h 00m` : `${h}h ${String(m).padStart(2, '0')}m`}.`, 409), { code: 'gym_cooldown', data: { readyAt, readyIn: left } });
    }
    let step;
    try { step = trainStep(path, { gym: pen.gym, needs: n, now, roll: (k) => this.gymInt(k) }); } catch (e) { throw new GameError(e.message, e.status || 409); }
    const player = step.cost ? this.accounts.ensure(this.store.players[playerId]) : null;
    if (player) this.accounts.requireFunds(player, step.cost, p.name.toLowerCase());
    const before = { needs: Object.fromEntries(STATS.map((s) => [s, Math.round(n[s])])), ...gymView(pen.gym, now) };
    const next = structuredClone(pen);
    for (const s of STATS) next.stats[s] = { v: step.needs[s], at: now };
    next.gym = step.gym;
    next.gymLastAt = now;
    // a creatine dose waiting in it goes into this workout: unlock at +12h or midnight PT, whichever is sooner
    const creatine = !!pen.gymCreatine;
    if (creatine) next.gymShort = true; else delete next.gymShort;
    delete next.gymCreatine;
    const shortAt = gymReadyAt(now, true), left = shortAt - now;
    const creatineWhat = left <= 0 ? 'ready now'
      : shortAt === now + CREATINE_MS ? 'next workout in 12h'
      : `next workout in ${(() => { const h = Math.floor(left / 3600e3), m = Math.ceil((left % 3600e3) / 60e3); return m === 60 ? `${h + 1}h 00m` : `${h}h ${String(m).padStart(2, '0')}m`; })()} (midnight PT)`;
    const helped = [...(step.helped || []), ...(creatine ? [{ id: 'creatine', name: 'Creatine', emoji: '🥛', what: creatineWhat }] : [])];
    // the same number the Gym's workout card lists for this bug (engine/gym.js workoutXp: mask, then the level fade)
    const listed = workoutXp(path, level, !!gearOn(pen.gym, now).mask);
    const xp = path === 'spar' ? listed[step.outcome] : listed;
    next.xp += xp;
    if (player) this.accounts.change(player, -step.cost, 'barn-gym', `Bug Gym: ${p.name}`);
    this.commitPen(playerId, next);
    const after = { needs: Object.fromEntries(STATS.map((s) => [s, Math.round(step.needs[s])])), ...gymView(next.gym, now) };
    return { ...this.view(playerId), gym: { path, name: p.name, bug: idOf(next), bugName: next.name, outcome: step.outcome, xp, cost: step.cost, delta: step.delta, change: step.change, before, after, helped } };
  }

  /**
   * Gym gear from the General Store (engine/gym.js GEAR, plus creatine). `gymGearFor` checks a purchase before any
   * money moves; `fitGymGear` puts it on. Gear on a bug runs `days` and cannot be doubled up: a second one waits
   * until the first runs out. Creatine is one dose: bought while the bug is locked, it shortens that lock to 12 hours
   * from the workout's start or to midnight PT, whichever is sooner (and is used up); otherwise the bug carries it into its next workout.
   */
  gymGearFor(playerId, bug, gear) {
    const pen = this.penOf(playerId, bug);
    if (!pen) throw new GameError(bug == null ? 'Your barn is empty.' : 'That bug is not in your barn.', 404);
    if (pen.stage !== 'creature') throw new GameError(pen.stage === 'dead' ? 'It is past training now.' : 'Eggs do not lift. Mostly.', 409);
    const now = this.now();
    if (gear === 'creatine') {
      if (pen.gymCreatine) throw new GameError(`${pen.name} already has a scoop waiting for its next workout.`, 409);
      if (pen.gymShort && gymReadyAt(pen.gymLastAt, true) > now) throw new GameError(`${pen.name} is already on the 12 hour clock. One scoop at a time.`, 409);
      return pen;
    }
    if (!GEAR[gear]) throw new GameError('The gym does not stock that.', 404);
    const left = gearOn(pen.gym, now)[gear];
    if (left) throw new GameError(`${pen.name} already has ${GEAR[gear].name}: ${Math.ceil(left / 86400e3)} days left. One at a time.`, 409);
    return pen;
  }
  fitGymGear(playerId, pen, gear) {
    const now = this.now(), next = structuredClone(pen);
    let note;
    if (gear === 'creatine') {
      if (!next.gymShort && gymReadyAt(next.gymLastAt) > now) { next.gymShort = true; note = gymReadyAt(next.gymLastAt, true) > now ? 'locked' : 'ready'; } // in it now: this lock is 12h
      else { next.gymCreatine = now; note = 'held'; }
    } else {
      // settle Juice and Energy first, so the gear only counts from now (GLP-1's faster fade never runs backwards).
      // Training keeps its own clock (fitAt), so it is left as stored.
      const at = gymAt(pen.gym, now), gearNow = Object.fromEntries(Object.entries(pen.gym?.gear || {}).filter(([, until]) => Number(until) > now));
      next.gym = { ...(pen.gym || {}), ...(pen.gym ? { roid: at.roid, energy: at.energy } : {}), at: now, gear: { ...gearNow, [gear]: now + GEAR[gear].days * 86400e3 } };
      note = 'on';
    }
    this.commitPen(playerId, next);
    return { bug: idOf(next), name: next.name, note };
  }

  /** Save an owned bug's stance and up to 6 equipped active moves (`moves`). */
  setBattle(playerId, settings) {
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)
      || Object.keys(settings).some((key) => !['stance', 'bug', 'moves'].includes(key)) || !idOk(settings.bug)
      || typeof settings.stance !== 'string' || !Object.hasOwn(STANCES, settings.stance)) {
      throw new GameError('Choose a stance: balanced, aggressive or defensive.', 400);
    }
    const pen = this.refresh(playerId, settings.bug);
    if (!pen || pen.stage !== 'creature') throw new GameError('You need a hatched bug for that.', 409);
    const level = levelFor(pen.xp, pen.cap);
    let nextMoves = pen.battle?.moves;
    if (settings.moves !== undefined) {
      const allowed = new Set(movesFor(pen.species, level, pen.legacyAbilities || 0, pen.evo || 0).filter((m) => m.unlocked).map((m) => m.id));
      if (!Array.isArray(settings.moves) || settings.moves.length < 1 || settings.moves.length > LOADOUT_MAX
        || settings.moves.some((id) => typeof id !== 'string' || !allowed.has(id))
        || new Set(settings.moves).size !== settings.moves.length) {
        throw new GameError(`Choose 1 to ${LOADOUT_MAX} unlocked moves.`, 400);
      }
      nextMoves = [...settings.moves];
    }
    this.expireBouts();
    if (this.store.players?.[playerId]?.barnBouts?.open) throw new GameError('Cancel your open bout before changing its setup.', 409);
    this.commitPen(playerId, { ...pen, battle: { stance: settings.stance, ...(nextMoves ? { moves: nextMoves } : {}) } });
    return this.view(playerId);
  }

  bout() {
    throw new GameError('Choose an open bout or post your own on the bout board.', 409);
  }

  fighter(playerId, pen) {
    const level = levelFor(pen.xp, pen.cap), evo = pen.evo || 0;
    return { species: pen.species, name: givenName(pen.species, pen.name, evo), level, health: healthOf(pen),
      ...(pen.lifetimePartner ? { lifetimePartner: true } : {}),
      mood: Math.round(Math.min(...Object.values(this.needs(pen, this.now())))),
      gear: this.styleOf?.(playerId, idOf(pen)).gearBonus || 0, defense: this.styleOf?.(playerId, idOf(pen)).defenseBonus || 0, ...(this.styleOf?.(playerId, idOf(pen)).mythril ? { mythril: true } : {}), lunch: pen.lunch || null, style: this.looksOf(playerId, pen),
      legacyAbilities: pen.legacyAbilities || 0, ...(evo ? { evo } : {}), ...(pen.donorSpecies ? { donorSpecies: pen.donorSpecies } : {}), battle: battleFor(pen.species, level, pen.legacyAbilities || 0, pen.battle, evo), ...(pen.botched ? { botched: pen.botched } : {}),
      ...gymFighter(pen.gym, this.now()) };
  }

  /** Build up to `maxCount` (default 3) standing stall bugs for squad switching, lead bug first, at most one Rare. */
  squadFighters(playerId, leadPen, { maxCount = 3, owner } = {}) {
    const ordered = capPartyRares([leadPen, ...this.bugs(playerId).filter((pen) => pen && idOf(pen) !== idOf(leadPen) && this.standing(pen))], maxCount);
    return this.squadOf(playerId, ordered, owner);
  }
  /** A saved expedition has its own HP. Fresh trips and Barn fights require a standing bug. */
  standing(pen, { allowFainted = false } = {}) {
    return !!pen && pen.stage === 'creature' && (allowFainted || !pen.faintedAt) && !pen.sick && !pen.taken && !isHeesheeHeld(pen) && levelFor(pen.xp, pen.cap) >= BOUT_LEVEL && this.now() < this.deathAt(pen) && !isSteeze(pen.species);
  }
  /** These pens, in this order, as one squad: the lead fighter carries the rest as its `party`. */
  squadOf(playerId, ordered, owner) {
    const list = ordered.map((pen) => ({ ...this.fighter(playerId, pen), id: idOf(pen), bornAt: pen.bornAt, ...(owner ? { owner } : {}) }));
    return { lead: { ...list[0], ...(list.length > 1 ? { party: list } : {}) }, list };
  }

  /** Saved mine reserve picks filtered to living stall bugs and at most one Rare alongside the partner. */
  validPartyPicks(playerId) {
    const partner = this.doc.pens[playerId], partnerId = partner && idOf(partner);
    let rares = partner?.stage === 'creature' && isRarePlus(partner.species) ? 1 : 0;
    const out = [];
    for (const id of (this.doc.parties[playerId] || [])) {
      const pen = this.penOf(playerId, id);
      if (!pen || id === partnerId || pen.stage !== 'creature') continue;
      if (isRarePlus(pen.species)) {
        if (rares >= PARTY_RARE_MAX) continue;
        rares++;
      }
      out.push(id);
    }
    return out;
  }
  /**
   * The mine party: the partner, then the two picked to come along (`doc.parties`), three at most, and at most one
   * rare/legendary bug. A pick that has fainted, gone or become the partner makes way for the next fit bug in stall
   * order, so an old party never blocks a fight. With nothing saved it is the partner and the next two, as it always was.
   */
  party(playerId) {
    const all = this.bugs(playerId), partner = this.doc.pens[playerId], picks = this.validPartyPicks(playerId).map((id) => all.find((pen) => idOf(pen) === id));
    const lead = partner?.stage === 'creature' && !partner.faintedAt && !isHeesheeHeld(partner) && this.now() < this.deathAt(partner) ? [partner] : [];
    return capPartyRares([...lead, ...[...picks, ...all].filter((pen) => pen !== partner && this.standing(pen))], SQUAD_MAX);
  }
  /** The party as one squad behind `leadPen`: whichever of them the miner sent in first, the rest in party order (at most one Rare). */
  partyFighters(playerId, leadPen, { owner } = {}) {
    return this.squadOf(playerId, capPartyRares([leadPen, ...this.party(playerId).filter((pen) => !leadPen || idOf(pen) !== idOf(leadPen))], SQUAD_MAX), owner);
  }
  /** Save who comes along besides the partner: up to two of your hatched, living stall bugs (at most one Rare in the party). */
  setParty(playerId, { bugs } = {}) {
    this.refresh(playerId);
    const partner = this.doc.pens[playerId], ids = [...new Set((Array.isArray(bugs) ? bugs : []).map(Number))].filter((id) => !partner || id !== idOf(partner));
    if (ids.length > SQUAD_MAX - 1) throw new GameError('Two come along. The partner makes three.', 409);
    const picked = ids.map((id) => this.penOf(playerId, id));
    if (picked.some((pen) => pen?.stage !== 'creature')) throw new GameError('Only a hatched, living bug of yours can come along.', 409);
    const partyRares = (partner?.stage === 'creature' && isRarePlus(partner.species) ? 1 : 0) + picked.filter((pen) => isRarePlus(pen.species)).length;
    if (partyRares > PARTY_RARE_MAX) throw new GameError('Only one rare bug can ride in the mine party.', 409);
    this.commitDoc({ parties: { ...this.doc.parties, [playerId]: ids } });
    return this.view(playerId);
  }
  /** The one of this species the miner already keeps, in a stall or at the farm, furthest along first. Null if none. An egg does not count: nobody knows what is in it. */
  keeps(playerId, species) {
    const now = this.now();
    const mine = [...this.bugs(playerId).map((pen) => ({ pen })), ...this.farmBugs(playerId).map((pen) => ({ pen, farm: true }))]
      .filter(({ pen, farm }) => pen?.species === species && pen.stage === 'creature' && (farm || now < this.deathAt(pen)))
      .map(({ pen, farm }) => ({ name: givenName(pen.species, pen.name), level: levelFor(pen.xp, pen.cap), evo: pen.evo || 0, ...(farm ? { farm: true } : {}) }));
    return mine.sort((x, y) => y.evo - x.evo || y.level - x.level)[0] || null;
  }

  /**
   * Highest level among the active mine squad (partner + up to two mine party bugs), or active stalls if none are fit.
   * Bugs stored at GFR Farms are ignored so parking veterans lets a young squad hunt low-level tunnels.
   */
  mineLevel(playerId) {
    const now = this.now();
    const party = this.party(playerId);
    if (party.length) return Math.max(...party.map((p) => levelFor(p.xp, p.cap)));
    const living = this.bugs(playerId).filter((p) => p?.stage === 'creature' && now < this.deathAt(p));
    return living.length ? Math.max(...living.map((p) => levelFor(p.xp, p.cap))) : null;
  }

  /** Alive, standing and old enough to fight: the partner, or the bug named. One fight at a time per owner. */
  ready(playerId, bug) {
    // The expedition uses a separate snapshot, so even the traveling partner can fight here.
    if (bugLostToHeeshee(this, playerId)) throw new GameError(HEESHEE_NO_BATTLE, 409);
    const pen = this.refresh(playerId, bug);
    if (!pen) throw new GameError('Your barn is empty. Keep an eye out in the mines.', 404);
    if (pen.stage === 'dead') throw new GameError('It is resting. For good.', 409);
    if (pen.stage !== 'creature') throw new GameError('Eggs do not fight. Mostly.', 409);
    const level = levelFor(pen.xp, pen.cap);
    if (isHeesheeHeld(pen) || bugLostToHeeshee(this, playerId)) throw new GameError(HEESHEE_NO_BATTLE, 409);
    if (pen.faintedAt) throw new GameError(`${pen.name} fainted. Take it to the Bug Center first.`, 409);
    if (this.fights.fightOf(playerId)) throw new GameError('One of your bugs is in the ring right now.', 409);
    if (level < BOUT_LEVEL) throw new GameError(`Bouts open at level ${BOUT_LEVEL}.`, 409);
    return pen;
  }

  /** Money of theirs the barn is holding: bout stakes, and cash offered in open bug trades. Counts toward net worth. */
  escrow(player) { return cents((player?.barnBouts?.open?.stake || 0) + (player?.barnBouts?.live?.stake || 0) + (this.trades?.escrow(player) || 0)); }

  /** The caller's bugs that could step into the ring now, as the ring would take them: what each line on the board is worked out against. */
  /**
   * The ring's odds for one of the caller's bugs: its line against every other owner's bug it could call out, keyed
   * `ownerId:bugId`. Empty when that bug cannot fight.
   */
  odds(playerId, bug, owner = null) {
    const now = this.now(), players = this.store.players || {};
    const [id, mine] = this.corner(playerId).find(([own]) => String(own) === String(bug)) || [];
    if (!mine) return { bug: null, lines: {} };
    const lines = {};
    for (const ownerId of Object.keys(this.doc.pens)) {
      if (ownerId === playerId || !players[ownerId] || players[ownerId].hidden || (owner && ownerId !== owner)) continue; // a friend's sheet prices only their bugs
      for (const pen of this.bugs(ownerId)) {
        if (pen.stage !== 'creature' || pen.faintedAt || isHeesheeHeld(pen) || now >= this.deathAt(pen) || levelFor(pen.xp, pen.cap) < BOUT_LEVEL) continue;
        lines[`${ownerId}:${idOf(pen)}`] = line(mine, this.fighter(ownerId, pen));
      }
    }
    return { bug: id, lines };
  }
  corner(playerId) {
    const now = this.now();
    return this.bugs(playerId).filter((pen) => pen.stage === 'creature' && !pen.faintedAt && !isHeesheeHeld(pen) && levelFor(pen.xp, pen.cap) >= BOUT_LEVEL && now < this.deathAt(pen)).map((pen) => [idOf(pen), this.fighter(playerId, pen)]);
  }
  /**
   * Both stakes for a fight: side 0 named `stake`, side 1's follows the line as the two bugs stand now. When the
   * page says what its owner `agreed` to put up, it must still be that.
   */
  terms(stake, fighters, agreed) {
    const risk = riskFor(stake, line(...fighters));
    if (agreed !== undefined && agreed !== risk) throw new GameError(`The line moved: your stake is now $${risk.toFixed(2)}. Look again.`, 409);
    return [stake, risk];
  }

  board(playerId) {
    const player = this.store.players?.[playerId], corner = this.corner(playerId);
    const bouts = Object.values(this.store.players || {}).flatMap(p => {
      const open = p.barnBouts?.open;
      if (!open) return [];
      const { petBornAt, ...shown } = open;
      const posted = this.bugs(p.id).find((kept) => kept.bornAt === petBornAt);
      const hpMeta = posted ? this.hpOf(posted, open.fighter.level) : { health: open.fighter.health ?? 100, hp: combatStats(open.fighter.level, open.fighter.species, open.fighter.evo || 0).maxHp, maxHp: combatStats(open.fighter.level, open.fighter.species, open.fighter.evo || 0).maxHp, hurt: false };
      const fighter = { ...open.fighter, ...hpMeta };
      // for someone else's bout: each of your bugs' chance against it, and what joining with that bug would cost
      const host = p.id !== playerId && corner.length && posted && { ...fighter, ...(posted.faintedAt || !(fighter.health > 0) ? { health: 100 } : {}), lunch: posted.lunch || null };
      return [{ ...shown, fighter, hostName: p.name, ...(host ? { terms: Object.fromEntries(corner.map(([id, mine]) => { const q = line(host, mine); return [id, { win: (100 - Math.round(q * 100)) / 100, risk: riskFor(open.stake, q) }]; })) } : {}) }];
    }).sort((a, b) => a.openedAt - b.openedAt);
    return { bouts, openBout: bouts.find(bout => bout.hostId === playerId) || null,
      bankroll: player?.bankroll ?? null, maxStake: MAX_BOUT_STAKE, stakeStep: BOUT_STAKE_STEP };
  }

  /** The wallet receipt commits with the payout; the pet catches up once even after a restart. */
  applyBoutReward(playerId) {
    const receipt = this.store.players?.[playerId]?.barnBouts?.lastBout;
    const pen = receipt && this.bugs(playerId).find((kept) => kept.bornAt === receipt.petBornAt); // whichever of them fought
    if (!pen || pen.settledBoutId === receipt.id) return;
    const { petBornAt: _petBornAt, ...replay } = receipt;
    const next = structuredClone(pen);
    next.xp += receipt.xpEarned;
    next.record ||= { w: 0, l: 0, d: 0 };
    next.record[receipt.result === 'won' ? 'w' : receipt.result === 'lost' ? 'l' : 'd']++;
    if (receipt.healthAfter === 0) {
      next.faintedAt = receipt.at;
      next.faintedBy = receipt.owners?.[1]?.name || receipt.them?.name || null;
      next.faintedIn = 'ring';
    }
    next.lastBout = replay;
    next.settledBoutId = receipt.id;
    // The ring's public record rides on the first pet reward, so it needs no write of its own and survives the
    // same failures: whichever participant catches up first records the fight, as seen from their corner.
    const logged = !receipt.owners || this.doc.fights.some(fight => fight.id === receipt.id);
    const fights = logged ? this.doc.fights : [{ id: receipt.id, at: receipt.at, ...(receipt.format ? { format: receipt.format } : {}), pot: cents(receipt.stake + (receipt.against ?? receipt.stake)), maxHp: receipt.maxHp, ...(receipt.startHp ? { startHp: receipt.startHp } : {}), rounds: receipt.rounds,
      winner: receipt.result === 'won' ? 0 : receipt.result === 'lost' ? 1 : null,
      sides: [receipt.you, receipt.them].map((fighter, i) => ({ ownerId: receipt.owners[i].id, owner: receipt.owners[i].name, fighter })) }, ...this.doc.fights].slice(0, FIGHT_LOG);
    const extraPairs = this._pendingBoutPairs;
    this._pendingBoutPairs = null;
    this.commitDoc({ ...this.slot(playerId, next), fights, ...(extraPairs ? { boutPairs: extraPairs } : {}) });
  }

  refundOpen(player) {
    const open = player.barnBouts.open;
    const draft = { ...player, barnBouts: { ...player.barnBouts, open: null, closedId: open.id } };
    if (open.stake) this.accounts.change(draft, open.stake, 'barn-refund', 'Barn bout: stake returned', { save: false });
    this.store.commitPlayerDrafts([draft]);
  }

  /** The other owner in this player's unfinished fight, if they have a name. */
  fightOpponentName(playerId) {
    const fight = this.fights.fightOf(playerId);
    if (!fight) return null;
    const otherId = (fight.players || []).find((id) => id && id !== playerId);
    return (otherId && this.store.players[otherId]?.name) || null;
  }

  /**
   * Why an incoming challenge cannot be accepted right now, as a short chip, or null if it can.
   * A temporary block (already in a fight, a posted bout, a faint, a short bankroll) is only a wait: the challenge stays.
   */
  challengeWait(c) {
    const from = this.store.players?.[c.from], name = from?.name || 'Someone';
    const mine = this.penOf(c.from, c.fromBug);
    if (!from || !mine || mine.stage !== 'creature' || this.now() >= this.deathAt(mine)) return 'That challenge has expired.';
    if (this.fights.fightOf(c.from)) return `Waiting — ${name} is in a fight`;
    if (from.barnBouts?.open) return `Waiting — ${name} has a bout posted`;
    if (mine.faintedAt) return `Waiting — ${name}'s ${mine.name} needs the Bug Center`;
    if (isHeesheeHeld(mine) || bugLostToHeeshee(this, c.from)) return `Waiting — ${name}'s bug is with the Heeshee`;
    if ((from.bankroll ?? 0) + 1e-9 < (c.stake || 0)) return `Waiting — ${name} can't cover ${stakeText(c.stake)}`;
    return null;
  }

  expireBouts() {
    for (const player of Object.values(this.store.players || {})) {
      const live = player.barnBouts?.live;
      if (live && !this.fights.get(live.id)) this.refundLive(player);
      const open = player.barnBouts?.open;
      if (!open) continue;
      const pen = this.bugs(player.id).find((kept) => kept.bornAt === open.petBornAt);
      if (this.now() >= open.expiresAt || !pen || pen.stage !== 'creature' || pen.faintedAt || this.now() >= this.deathAt(pen)) this.refundOpen(player);
    }
    // Challenges hold no money. Drop only what can never start: past its day, or either bug gone or dead.
    // A fight, a faint or a short bankroll is temporary, so those challenges stay and the ring shows a wait instead.
    const alive = (id, bug) => { const pen = this.penOf(id, bug); return !!this.store.players?.[id] && pen?.stage === 'creature' && this.now() < this.deathAt(pen); };
    const kept = this.doc.challenges.filter(c => this.now() < c.expiresAt && alive(c.from, c.fromBug) && alive(c.to, c.toBug));
    if (kept.length !== this.doc.challenges.length) this.commitDoc({ challenges: kept });
    // A player challenge needs every named bug in the sender's barn for the agreed lineup, with at most one Rare.
    const squadOk = (c) => c.bugs.filter((bug) => isRarePlus(this.penOf(c.from, bug)?.species)).length <= PARTY_RARE_MAX;
    const open = this.doc.playerChallenges.filter(c => this.now() < c.expiresAt && this.store.players?.[c.to] && c.bugs.every(bug => alive(c.from, bug)) && squadOk(c));
    if (open.length !== this.doc.playerChallenges.length) {
      // One that ran its day out while it could have been taken is a snub: the Ring brings it up for a week. A decline,
      // a withdrawal, or one held up on the challenger's side (a fight, no bug standing, short of cash) never counts.
      const rotted = this.doc.playerChallenges.filter(c => !open.includes(c) && this.now() >= c.expiresAt && this.store.players?.[c.to] && squadOk(c) && !this.playerChallengeView(c).wait);
      const snubs = rotted.length ? [...rotted.map(c => ({ by: c.to, on: c.from, at: c.expiresAt })), ...this.doc.snubs].filter(s => this.now() - s.at < SNUB_MS).slice(0, 20) : this.doc.snubs;
      this.commitDoc({ playerChallenges: open, ...(rotted.length ? { snubs } : {}) });
    }
  }

  /** A player challenge as either owner's ring shows it: who, how many, which bugs the challenger named, and any wait. */
  playerChallengeView(c) {
    const players = this.store.players || {}, from = players[c.from];
    const bugs = c.bugs.map(bug => this.penOf(c.from, bug)).filter(pen => pen?.stage === 'creature').map(pen => ({ id: idOf(pen), name: pen.name, species: pen.species, level: levelFor(pen.xp, pen.cap), style: this.looksOf(c.from, pen) || null, ...this.hpOf(pen), fainted: !!pen.faintedAt }));
    const fit = c.bugs.map(bug => this.penOf(c.from, bug)).filter(pen => this.standing(pen)).length;
    const wait = !from ? 'That challenge has expired.' : this.fights.fightOf(c.from) ? `Waiting — ${from.name} is in a fight` : from.barnBouts?.open ? `Waiting — ${from.name} has a bout posted`
      : !fit ? `Waiting — ${from.name} has no bug standing` : fit < c.bugs.length ? `Waiting — ${from.name} needs all ${c.bugs.length} bugs fit`
        : (from.bankroll ?? 0) + 1e-9 < c.stake ? `Waiting — ${from.name} can't cover ${stakeText(c.stake)}` : null;
    return { id: c.id, from: c.from, to: c.to, fromName: from?.name || 'Someone', toName: players[c.to]?.name || 'Someone', stake: c.stake, at: c.at, expiresAt: c.expiresAt, bugs, fit, ...(TAUNTS[c.taunt] ? { taunt: TAUNTS[c.taunt] } : {}), ...(wait ? { wait } : {}) };
  }

  /**
   * Call out a player with one to three standing bugs, in the order they walk in. They pick the same number when
   * they accept. Both stakes are equal and nothing is held until then.
   */
  challengePlayer(playerId, body) {
    const ids = body?.bugs;
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !['to', 'stake', 'bugs', 'taunt'].includes(key)) || typeof body.to !== 'string'
      || (body.taunt !== undefined && body.taunt !== null && !(Number.isInteger(body.taunt) && body.taunt >= 0 && body.taunt < TAUNTS.length))
      || !Array.isArray(ids) || !ids.length || ids.length > SQUAD_MAX || !ids.every(idOk) || new Set(ids.map(Number)).size !== ids.length
      || typeof body.stake !== 'number' || !Number.isFinite(body.stake) || body.stake < 0 || body.stake > MAX_BOUT_STAKE || body.stake % BOUT_STAKE_STEP !== 0) {
      throw new GameError(`Name a player, one to ${SQUAD_MAX} of your bugs, and a stake from $0 to $${MAX_BOUT_STAKE} in steps of $${BOUT_STAKE_STEP}.`, 400);
    }
    this.expireBouts();
    const player = this.accounts.ensure(this.store.players[playerId]), target = this.store.players[body.to];
    if (body.to === playerId) throw new GameError('You cannot challenge yourself. You would lose.', 409);
    if (!target || target.hidden) throw new GameError('There is nobody there to challenge.', 404);
    if (!this.bugs(body.to).some(pen => pen.stage === 'creature' && levelFor(pen.xp, pen.cap) >= BOUT_LEVEL)) throw new GameError(`${target.name} has no bug old enough to fight.`, 409);
    const pens = this.squadPens(playerId, ids);
    const same = this.doc.playerChallenges.find(c => c.from === playerId && c.to === body.to);
    if (same) {
      if (same.stake !== body.stake || same.bugs.join() !== pens.map(idOf).join()) throw new GameError(`Withdraw your Grudge Match with ${target.name} before changing it.`, 409);
      return this.view(playerId);
    }
    this.accounts.requireFunds(player, body.stake, 'this challenge');
    if (body.stake > 0) requireGraduatedForTransfer(player, this.now(), 'wagering cash on bouts');
    const now = this.now(), made = { id: crypto.randomUUID(), from: playerId, to: body.to, bugs: pens.map(idOf), stake: body.stake, at: now, expiresAt: now + CHALLENGE_OPEN_MS, ...(Number.isInteger(body.taunt) ? { taunt: body.taunt } : {}) };
    this.commitDoc({ playerChallenges: [...this.doc.playerChallenges, made] });
    try { this.onChallenge?.({ id: made.id, toId: body.to, from: player.name, squad: pens.length, bug: pens[0].name, stake: made.stake, risk: made.stake, ...(made.taunt !== undefined ? { taunt: TAUNTS[made.taunt] } : {}) }); } catch { /* an alert must never undo or fail a challenge */ }
    return this.view(playerId);
  }
  /** The bugs an owner named for a player challenge, in walking order. */
  squadPens(playerId, ids) {
    const lead = this.ready(playerId, ids[0]);
    if (!this.standing(lead)) throw new GameError(`${lead.name} is in no state to fight.`, 409);
    const pens = [lead, ...ids.slice(1).map((bug) => {
      const pen = this.penOf(playerId, bug);
      if (!pen) throw new GameError('One of those bugs is not in your barn.', 404);
      if (!this.standing(pen)) throw new GameError(`${pen.name} is in no state to fight.`, 409);
      return pen;
    })];
    if (pens.filter((pen) => isRarePlus(pen.species)).length > PARTY_RARE_MAX) throw new GameError('Only one rare bug per squad.', 409);
    return pens;
  }
  dropPlayerChallenge(playerId, id) {
    const found = this.doc.playerChallenges.find(c => c.id === id);
    if (found && found.from !== playerId && found.to !== playerId) throw new GameError('That is not your challenge.', 404);
    if (found) this.commitDoc({ playerChallenges: this.doc.playerChallenges.filter(c => c.id !== id) });
    return this.view(playerId);
  }
  /**
   * The challenged player picks as many bugs as the challenger named. Round one waits up to five minutes for
   * the challenger, then the AI has their corner.
   */
  acceptPlayerChallenge(playerId, id, body = {}) {
    const ids = body?.bugs;
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => key !== 'bugs') || !Array.isArray(ids) || !ids.length || ids.length > SQUAD_MAX || !ids.every(idOk) || new Set(ids.map(Number)).size !== ids.length) {
      throw new GameError(`Pick one to ${SQUAD_MAX} of your bugs.`, 400);
    }
    this.expireBouts();
    const player = this.accounts.ensure(this.store.players[playerId]);
    if (this.fights.fightOf(playerId)?.id === id) return this.view(playerId); // a second tap while it is on
    const found = this.doc.playerChallenges.find(c => c.id === id);
    if (!found || found.to !== playerId) {
      if (player.barnBouts?.lastBout?.id === id) return this.view(playerId); // a retry after the fight was paid
      throw new GameError('That challenge has expired or been withdrawn.', 409);
    }
    const count = found.bugs.length;
    if (ids.length !== count) throw new GameError(`Pick exactly ${count} ${count === 1 ? 'bug' : 'bugs'} for this challenge.`, 409);
    const rival = this.accounts.ensure(this.store.players[found.from]);
    if (player.barnBouts?.open) throw new GameError('Cancel your open bout before taking a challenge.', 409);
    if (rival.barnBouts?.open) throw new GameError(`${rival.name} has a bout posted and cannot take this one yet.`, 409);
    const theirs = found.bugs.map(bug => this.penOf(found.from, bug));
    const fit = theirs.filter(pen => this.standing(pen)).length;
    if (!fit) throw new GameError(`${rival.name} has no bug standing right now.`, 409);
    if (fit < count) throw new GameError(`${rival.name} needs all ${count} bugs fit for this challenge.`, 409);
    try { theirs[0] = this.ready(found.from, idOf(theirs[0])); } catch (error) {
      if (!(error instanceof GameError)) throw error;
      throw new GameError(rivalBusyMessage(rival, error, { opponent: this.fightOpponentName(found.from) }), error.status);
    }
    const mine = this.squadPens(playerId, ids);
    if (found.stake > 0) requireGraduatedForTransfer(player, this.now(), 'wagering cash on bouts');
    this.accounts.requireFunds(player, found.stake, 'this challenge');
    if (rival.bankroll + 1e-9 < found.stake) throw new GameError(`${rival.name} can't cover ${stakeText(found.stake)} right now.`, 409);
    const side = (p, pens) => { const squad = this.squadOf(p.id, pens); return { player: p, pen: pens[0], fighter: squad.lead }; };
    this.startFight(id, [side(rival, theirs), side(player, mine)], [found.stake, found.stake], false, playerId, { challenge: true });
    try { this.onAccepted?.({ id, toId: rival.id, from: player.name, count, stake: found.stake, holdMs: CHALLENGE_HOLD_MS }); } catch { /* an alert must never undo a fight */ }
    return this.view(playerId);
  }

  /** Call out another player's bug. Nothing is held: both stakes are checked and taken only if the owner accepts. */
  challenge(playerId, body) {
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => !['to', 'stake', 'bug', 'their'].includes(key)) || typeof body.to !== 'string' || !idOk(body.bug) || !idOk(body.their)
      || typeof body.stake !== 'number' || !Number.isFinite(body.stake) || body.stake < 0 || body.stake > MAX_BOUT_STAKE || body.stake % BOUT_STAKE_STEP !== 0) {
      throw new GameError(`Name a bug's owner and a stake from $0 to $${MAX_BOUT_STAKE}, in steps of $${BOUT_STAKE_STEP}.`, 400);
    }
    this.expireBouts();
    const player = this.accounts.ensure(this.store.players[playerId]), target = this.store.players[body.to];
    if (body.to === playerId) throw new GameError('Your bug cannot fight itself. It has tried.', 409);
    const theirs = target && !target.hidden ? this.penOf(body.to, body.their) : null;
    if (!theirs || theirs.stage !== 'creature' || this.now() >= this.deathAt(theirs)) throw new GameError('There is no bug there to challenge.', 404);
    if (theirs.faintedAt) throw new GameError(`${theirs.name} fainted. They need the Bug Center first.`, 409);
    if (isHeesheeHeld(theirs)) throw new GameError('That bug is with the Heeshee Mazode.', 409);
    if (levelFor(theirs.xp, theirs.cap) < BOUT_LEVEL) throw new GameError(`That bug is too young. Bouts open at level ${BOUT_LEVEL}.`, 409);
    const pen = this.ready(playerId, body.bug);
    const mine = this.doc.challenges.filter(c => c.from === playerId), same = mine.find(c => c.to === body.to && this.penOf(c.to, c.toBug) === theirs);
    if (same) {
      if (same.stake !== body.stake) throw new GameError('Withdraw your challenge to that bug before changing it.', 409);
      return this.view(playerId);
    }
    this.accounts.requireFunds(player, body.stake, 'this challenge');
    if (body.stake > 0) requireGraduatedForTransfer(player, this.now(), 'wagering cash on bouts');
    const now = this.now(), made = { id: crypto.randomUUID(), from: playerId, to: body.to, fromBug: idOf(pen), toBug: idOf(theirs), stake: body.stake, at: now, expiresAt: now + CHALLENGE_OPEN_MS };
    this.commitDoc({ challenges: [...this.doc.challenges, made] });
    // Tell the owner, if they have alerts on. The challenge is already saved, so a failed alert changes nothing.
    try {
      this.onChallenge?.({ id: made.id, toId: body.to, from: player.name, bug: pen.name, species: BY_ID[pen.species].name, level: levelFor(pen.xp, pen.cap), yours: theirs.name, stake: made.stake,
        risk: riskFor(made.stake, line(this.fighter(playerId, pen), this.fighter(body.to, theirs))) });
    } catch { /* an alert must never undo or fail a challenge */ }
    return this.view(playerId);
  }

  /** Withdraw a challenge you sent or decline one you were sent. Asking twice is harmless. */
  dropChallenge(playerId, id) {
    const found = this.doc.challenges.find(c => c.id === id);
    if (found && found.from !== playerId && found.to !== playerId) throw new GameError('That is not your challenge.', 404);
    if (found) this.commitDoc({ challenges: this.doc.challenges.filter(c => c.id !== id) });
    return this.view(playerId);
  }

  /** The challenged owner takes it: both stakes are checked now and the fight is decided at once. */
  acceptChallenge(playerId, id, body = {}) {
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => key !== 'risk') || (body.risk !== undefined && typeof body.risk !== 'number')) throw new GameError('Accept the stake as shown.', 400);
    this.expireBouts();
    const player = this.accounts.ensure(this.store.players[playerId]);
    const found = this.doc.challenges.find(c => c.id === id);
    if (this.fights.fightOf(playerId)?.id === id) return this.view(playerId); // a second tap while it is on
    if (player.barnBouts?.lastBout?.id === id) { // a retry after the fight was paid
      if (found) this.commitDoc({ challenges: this.doc.challenges.filter(c => c.id !== id) });
      return this.view(playerId);
    }
    if (!found || found.to !== playerId) throw new GameError('That challenge has expired or been withdrawn.', 409);
    const rival = this.accounts.ensure(this.store.players[found.from]);
    if (player.barnBouts?.open) throw new GameError('Cancel your open bout before taking a challenge.', 409);
    if (rival.barnBouts?.open) throw new GameError(`${rival.name} has a bout posted and cannot take this one yet.`, 409);
    let rivalPen;
    try { rivalPen = this.ready(found.from, found.fromBug); } catch (error) {
      if (!(error instanceof GameError)) throw error;
      throw new GameError(rivalBusyMessage(rival, error, { opponent: this.fightOpponentName(found.from) }), error.status);
    }
    const pen = this.ready(playerId, found.toBug);
    const fighters = [this.fighter(found.from, rivalPen), this.fighter(playerId, pen)], stakes = this.terms(found.stake, fighters, body.risk);
    if (stakes[1] > 0) requireGraduatedForTransfer(player, this.now(), 'wagering cash on bouts');
    this.accounts.requireFunds(player, stakes[1], 'this bout');
    if (rival.bankroll + 1e-9 < found.stake) throw new GameError(`${rival.name} can't cover ${stakeText(found.stake)} right now.`, 409);
    this.startFight(id, [{ player: rival, pen: rivalPen, fighter: fighters[0] }, { player, pen, fighter: fighters[1] }], stakes, false, playerId);
    return this.view(playerId);
  }

  /**
   * Both bugs go to the ring. Every stake is held now, in one players.json write, so nobody can spend theirs while
   * the fight is on. Side 0 posted the bout or sent the challenge and named `stakes[0]`; `held` says that is already
   * in escrow. `stakes[1]` is what the line asked of the other corner (terms).
   * `watcher` took the fight and is looking at it; the other owner's bug fights on its own until they turn up.
   * A bug bout is one bug each and nobody subs. A player challenge (`challenge`) brings each fighter's `party`: the next
   * standing bug walks in after a knockout on either side, and round one waits for the challenger (side 0).
   */
  startFight(id, sides, stakes, held, watcher, { challenge = false } = {}) {
    const now = this.now(), seed = `${now}:${this.eggInt(1e9)}`;
    const drafts = sides.map(({ player: p }, side) => {
      const stake = stakes[side], draft = { ...p, barnBouts: { ...p.barnBouts, open: null, live: { id, stake, at: now } } };
      if (stake && (side === 1 || !held)) this.accounts.change(draft, -stake, 'barn-stake', 'Barn bout: stake held', { save: false });
      return draft;
    });
    this.store.commitPlayerDrafts(drafts);
    if (this.doc.challenges.some(c => c.id === id)) this.commitDoc({ challenges: this.doc.challenges.filter(c => c.id !== id) });
    if (this.doc.playerChallenges.some(c => c.id === id)) this.commitDoc({ playerChallenges: this.doc.playerChallenges.filter(c => c.id !== id) });
    const entrants = sides.map(({ player, pen, fighter }) => {
      const { party, ...solo } = fighter;
      return { id: player.id, bornAt: pen.bornAt, fighter: challenge && party ? fighter : solo };
    });
    const squads = entrants.map(e => !!e.fighter.party);
    this.fights.start({ id, kind: 'barn', players: entrants.map(e => e.id), fighters: entrants.map(e => e.fighter), bugs: entrants.map(e => e.bornAt), seed, watching: [watcher],
      squadEnabled: squads, autoSub: challenge, ...(challenge ? { format: 'challenge', hold: { side: 0, ms: CHALLENGE_HOLD_MS, name: sides[0].player.name } } : {}),
      onFinish: (fight) => this.settle(fight, entrants, stakes, seed) });
  }

  /**
   * The fight is over: pay the pot and write both reward receipts in one players.json write, then let each pet catch
   * up. An owner who was not watching at the end gets the result flagged until they open the Barn.
   */
  settle(fight, entrants, stakes, seed) {
    const now = this.now(), id = fight.id, winner = fight.over.winner, { rounds, maxHp, startHp, hp: endHp } = fight.S;
    const forfeited = fight.over?.reason === 'forfeit';
    const realMoves = rounds.filter((r) => !r.forfeit).length;
    const untouched = endHp[0] >= startHp[0] && endHp[1] >= startHp[1];
    const earlyForfeit = forfeited && realMoves < 2 && (stakes[0] + stakes[1] === 0 || untouched);
    let ratedBout = false;
    let nextBoutPairs = null;
    if (!earlyForfeit && entrants.length === 2 && entrants[0].id && entrants[1].id) {
      const today = denverDay(now);
      const pk = entrants[0].id < entrants[1].id ? `${entrants[0].id}|${entrants[1].id}` : `${entrants[1].id}|${entrants[0].id}`;
      const bp = (this.doc.boutPairs && this.doc.boutPairs.day === today) ? this.doc.boutPairs : { day: today, pairs: {} };
      if ((bp.pairs[pk] || 0) < MAX_RATED_PAIR_BOUTS_PER_DAY) {
        ratedBout = true;
        nextBoutPairs = { day: bp.day, pairs: { ...bp.pairs, [pk]: (bp.pairs[pk] || 0) + 1 } };
      }
    }
    const fighters = entrants.map(e => { const { party: _party, ...lead } = e.fighter; return lead; }); // receipts name the lead only
    entrants.forEach((e, side) => {
      const party = fight.S.party?.[side] || [], activeSlot = fight.S.active?.[side] ?? 0;
      for (const entry of party) {
        const born = entry.bornAt ?? (entry.slot === activeSlot ? e.bornAt : null);
        if (entry.entered && entry.state?.ate && born != null) this.lunchEaten(e.id, born);
      }
      if (!party.length && fight.S.side[side].ate) this.lunchEaten(e.id, e.bornAt);
    });
    const drafts = entrants.flatMap((e, side) => {
      const p = this.store.players[e.id];
      if (!p) return []; // the account was deleted mid-fight
      const kept = this.bugs(e.id).find((bug) => bug.bornAt === e.bornAt), xp = kept?.xp || 0, cap = kept?.cap;
      const stake = stakes[side], against = stakes[1 - side], odds = this.fights.lineOf(fight, side); // this bug's chance as it walked in
      const skipXp = !ratedBout || (forfeited && winner !== side) || earlyForfeit;
      const xpEarned = skipXp ? 0 : fightXp({ won: winner === side, base: BOUT_XP, bonus: BOUT_WIN_XP, odds, level: levelFor(xp, cap), foeLevel: fighters[1 - side].level });
      const payout = winner === null ? stake : winner === side ? cents(stake + against) : 0;
      // what the lead walks out with (keepHealth saves it); in a squad the lead may be on the bench, standing or not
      const lead = fight.S.party?.[side]?.length > 1 ? fight.S.party[side][0] : { hp: endHp[side], maxHp: maxHp[side] };
      const healthAfter = lead.hp > 0 ? Math.max(1, Math.min(100, Math.round((lead.hp / lead.maxHp) * 100))) : 0;
      const receipt = { version: 5, id, at: now, seed, petBornAt: e.bornAt, healthAfter, ...(fight.format ? { format: fight.format } : {}),
        ...(forfeited ? { reason: 'forfeit', verdict: winner === side ? `${fighters[1 - side].name}'s corner threw in the towel.` : `You threw in the towel. ${fighters[side].name} walks out on ${endHp[side]}/${maxHp[side]} HP.` } : {}),
        startHp: side === 0 ? startHp : [...startHp].reverse(),
        you: fighters[side], them: fighters[1 - side],
        rounds: side === 0 ? rounds : rounds.map(round => ({ ...round, by: 1 - round.by, hp: [...round.hp].reverse() })),
        maxHp: side === 0 ? maxHp : [...maxHp].reverse(), xpEarned,
        levelBefore: levelFor(xp, cap), levelAfter: levelFor(xp + xpEarned, cap),
        result: winner === null ? 'draw' : winner === side ? 'won' : 'lost', line: odds, stake, against, payout, net: cents(payout - stake),
        owners: [side, 1 - side].map(i => ({ id: entrants[i].id, name: this.store.players[entrants[i].id]?.name || 'A former member' })) };
      const draft = { ...this.accounts.ensure(p), barnBouts: { ...p.barnBouts, live: null, lastBout: receipt, ...(fight.over.watched[side] ? {} : { unseen: id }) } };
      if (payout) this.accounts.change(draft, payout, winner === null ? 'barn-refund' : 'barn-win', winner === null ? 'Barn bout: draw, stake returned' : 'Barn bout: won the pot', { save: false });
      return [draft];
    });
    // Both wallets and their reward receipts must land in the same atomic players.json write.
    this.store.commitPlayerDrafts(drafts);
    if (nextBoutPairs) this._pendingBoutPairs = nextBoutPairs;
    for (const e of entrants) this.applyBoutReward(e.id);
    // the leaderboard's battle record (server/battles.js): both corners, the pot, and what each side took home
    const receipt = (pid) => drafts.find((d) => d.id === pid)?.barnBouts?.lastBout;
    if (ratedBout) {
      this.battleLog?.record({ id, type: 'bout', at: now, winner, pot: cents(stakes[0] + stakes[1]), ...(forfeited ? { reason: 'forfeit' } : {}),
        sides: entrants.map((e, side) => ({ pid: e.id, name: this.store.players[e.id]?.name || 'A former member', bug: { name: fighters[side].name, species: fighters[side].species, level: fighters[side].level },
          ...(receipt(e.id) ? { xp: receipt(e.id).xpEarned, cash: receipt(e.id).net } : {}) })) });
    }
    if (!earlyForfeit && (winner === 0 || winner === 1) && entrants.length === 2) {
      const killer = entrants[winner], victim = entrants[1 - winner];
      const killerFighter = fight.fighters?.[winner] || fighters[winner];
      const victimBornAt = fight.bugs?.[1 - winner] ?? victim.bornAt;
      this.offerKillPrompt({ fightId: id, kind: 'barn', killerId: killer.id, victimId: victim.id, killerFighter, victimBornAt });
    }
  }

  /** Lazily expire any overdue pending STEEZE kill prompts as Spare. */
  expirePendingKills(now = this.now()) {
    const map = this.doc.pendingKills;
    if (!map) return;
    let changed = false;
    const next = { ...map };
    for (const [fid, p] of Object.entries(next)) {
      if (p?.status === 'pending' && now >= p.expiresAt) {
        next[fid] = { ...p, status: 'expired', decidedAt: now };
        changed = true;
      }
    }
    if (changed) this.commitDoc({ pendingKills: next });
  }

  /** Offer a server-authoritative one-time Kill/Spare prompt when a Lv 11+ STEEZE defeats another player's bug in PvP. */
  offerKillPrompt({ fightId, kind, killerId, victimId, killerFighter, victimBornAt }) {
    if (!fightId || !killerId || !victimId || killerId === victimId) return null;
    if (!this.store.players?.[killerId] || !this.store.players?.[victimId]) return null;
    if (!isSteezeEvolved(killerFighter)) return null;
    const existing = this.doc.pendingKills?.[fightId];
    if (existing) return existing;
    const allVictimBugs = [...this.bugs(victimId), ...this.farmBugs(victimId)];
    const victimPen = allVictimBugs.find((b) => b && b.stage === 'creature' && !b.diedAt && b.bornAt === victimBornAt);
    if (!victimPen) return null;
    const now = this.now();
    const prompt = {
      id: fightId,
      fightId,
      kind: kind || 'barn',
      killerId,
      killerName: this.store.players[killerId]?.name || 'A member',
      killerBugName: givenName(killerFighter.species, killerFighter.name, killerFighter.evo ?? killerFighter.style?.evo ?? 1),
      victimId,
      victimName: this.store.players[victimId]?.name || 'A member',
      victimBugBornAt: victimPen.bornAt,
      victimBugId: idOf(victimPen),
      victimBugName: givenName(victimPen.species, victimPen.name, victimPen.evo),
      victimBugSpecies: victimPen.species,
      createdAt: now,
      expiresAt: now + KILL_PROMPT_TTL_MS,
      status: 'pending',
      decidedAt: null,
    };
    this.commitDoc({ pendingKills: { ...(this.doc.pendingKills || {}), [fightId]: prompt } });
    return prompt;
  }

  pendingKillOf(playerId) {
    this.expirePendingKills();
    const all = Object.values(this.doc.pendingKills || {})
      .filter((p) => p && p.killerId === playerId && p.status === 'pending')
      .sort((a, b) => b.createdAt - a.createdAt);
    return all[0] || null;
  }

  killPromptFor(fightId, playerId) {
    if (!fightId || !playerId) return null;
    this.expirePendingKills();
    const p = this.doc.pendingKills?.[fightId];
    if (!p || p.killerId !== playerId) return null;
    return p;
  }

  /** Execute Kill or Spare for a pending STEEZE PvP kill prompt. Idempotent, server-authoritative, zero money moves. */
  decideKill(playerId, { fightId, decision } = {}) {
    if (decision !== 'kill' && decision !== 'spare') throw new GameError('Choose kill or spare.', 400);
    const fid = String(fightId || '');
    const prompt = this.doc.pendingKills?.[fid];
    if (!prompt) throw new GameError('No kill decision found for that fight.', 404);
    if (prompt.killerId !== playerId) throw new GameError('Only the STEEZE owner can make that call.', 403);
    const now = this.now();
    if (prompt.status !== 'pending') {
      return { ok: true, fightId: fid, decision: prompt.status, alreadyDecided: true, victimBugName: prompt.victimBugName };
    }
    if (now >= prompt.expiresAt) {
      const updated = { ...prompt, status: 'expired', decidedAt: now };
      this.commitDoc({ pendingKills: { ...this.doc.pendingKills, [fid]: updated } });
      return { ok: true, fightId: fid, decision: 'expired', expired: true, victimBugName: prompt.victimBugName };
    }
    if (decision === 'spare') {
      const updated = { ...prompt, status: 'spared', decidedAt: now };
      this.commitDoc({ pendingKills: { ...this.doc.pendingKills, [fid]: updated } });
      return { ok: true, fightId: fid, decision: 'spared', victimBugName: prompt.victimBugName };
    }
    // Kill: mark the victim's bug dead through the existing stage='dead' + diedAt death state and notify its owner.
    const vid = prompt.victimId;
    const match = (b) => b && b.bornAt === prompt.victimBugBornAt;
    const partner = this.doc.pens[vid];
    const bench = this.doc.bench[vid] || [];
    const farm = this.doc.farm[vid] || [];
    const killPen = (pen) => {
      if (!pen || pen.stage === 'dead' || pen.diedAt) return pen;
      const { faintedAt: _f, faintedBy: _fb, faintedIn: _fi, sick: _s, taken: _t, ...rest } = pen;
      return {
        ...rest,
        stage: 'dead',
        diedAt: now,
        killedBy: { playerId: prompt.killerId, playerName: prompt.killerName, bugName: prompt.killerBugName, fightId: fid, at: now },
      };
    };
    const changes = { pendingKills: { ...this.doc.pendingKills, [fid]: { ...prompt, status: 'killed', decidedAt: now } } };
    let killed = false;
    if (match(partner)) {
      const next = killPen(partner);
      killed = next !== partner;
      changes.pens = { ...this.doc.pens, [vid]: next };
    } else if (bench.some(match)) {
      changes.bench = { ...this.doc.bench, [vid]: bench.map((b) => { if (!match(b)) return b; const next = killPen(b); killed = next !== b; return next; }) };
    } else if (farm.some(match)) {
      changes.farm = { ...this.doc.farm, [vid]: farm.map((b) => { if (!match(b)) return b; const next = killPen(b); killed = next !== b; return next; }) };
    }
    if (killed) {
      const notice = {
        id: fid,
        at: now,
        killerName: prompt.killerName,
        killerBugName: prompt.killerBugName,
        bugName: prompt.victimBugName,
        bugSpecies: prompt.victimBugSpecies,
        bugId: prompt.victimBugId,
        seen: false,
      };
      const prev = Array.isArray(this.doc.killNotices?.[vid]) ? this.doc.killNotices[vid] : [];
      changes.killNotices = { ...(this.doc.killNotices || {}), [vid]: [...prev, notice].slice(-10) };
    }
    this.commitDoc(changes);
    if (killed) {
      this.expireBouts();
      try { this.trades?.reconcile(); } catch { /* best effort */ }
    }
    return { ok: true, fightId: fid, decision: 'killed', killed, victimBugName: prompt.victimBugName };
  }

  killNoticeOf(playerId) {
    const list = this.doc.killNotices?.[playerId];
    if (!Array.isArray(list)) return null;
    const unseen = list.filter((n) => n && !n.seen).sort((a, b) => b.at - a.at);
    return unseen[0] || null;
  }

  ackKillNotice(playerId, id = null) {
    const list = this.doc.killNotices?.[playerId];
    if (!Array.isArray(list) || !list.length) return this.view(playerId);
    const targetId = id ? String(id) : this.killNoticeOf(playerId)?.id;
    if (!targetId) return this.view(playerId);
    const next = list.map((n) => (n && n.id === targetId ? { ...n, seen: true } : n));
    this.commitDoc({ killNotices: { ...this.doc.killNotices, [playerId]: next } });
    return this.view(playerId);
  }

  /** A held stake whose fight is gone (the server restarted mid-fight): nobody won, so it goes back. */
  refundLive(player) {
    const live = player.barnBouts.live;
    const draft = { ...player, barnBouts: { ...player.barnBouts, live: null } };
    if (live.stake) this.accounts.change(draft, live.stake, 'barn-refund', 'Barn bout: called off, stake returned', { save: false });
    this.store.commitPlayerDrafts([draft]);
  }

  /** The fight your bug is in (or just finished), from your corner. `have` is how many blows the page already holds. */
  liveFight(playerId, id, have, opts = {}) {
    this.fights.sweep();
    const fight = this.fights.get(String(id || '')) || this.fights.fightOf(playerId);
    if (!fight || !RING_KINDS.includes(fight.kind) || this.fights.sideOf(fight, playerId) < 0) return { fight: null };
    return { fight: this.ringView(fight, playerId, have, opts) };
  }
  /** The fight from your corner, plus the name of whoever is steering the other one ("Waiting for Ada"). */
  ringView(fight, playerId, have, opts) {
    const view = this.fights.view(fight, playerId, have, opts), other = fight.players[1 - this.fights.sideOf(fight, playerId)];
    const killPrompt = fight.over ? this.killPromptFor(fight.id, playerId) : null;
    return { ...view, ...(other && this.store.players[other] ? { foeOwner: this.store.players[other].name } : {}), ...(killPrompt ? { killPrompt } : {}) };
  }
  /** Line up your bug's next moves, swap squad members, or eat a snack. It picks for itself whenever the list is empty or a move is not ready. */
  lineUp(playerId, id, body) {
    this.fights.sweep();
    const fight = this.fights.get(String(id || ''));
    if (!fight || fight.over || !RING_KINDS.includes(fight.kind) || this.fights.sideOf(fight, playerId) < 0) throw new GameError('That fight is over.', 409);
    if (!body || typeof body !== 'object' || !this.fights.line(fight, playerId, body.moves, { bluff: !!body.bluff, act: !!body.act, swap: body.swap, snack: !!body.snack })) throw new GameError('That move or switch is not available.', 400);
    return { fight: this.ringView(fight, playerId, body.have, { turnMode: !!body.act || body.swap !== undefined || !!body.snack }) };
  }
  /** A friend has picked and the round now waits on `side`: after NUDGE_MS, nudge that owner (onWaiting) if they still have not. */
  waitingOn(fight, side) {
    if (fight.kind !== 'barn' || !this.onWaiting) return;
    const t = setTimeout(() => { try { const f = this.pickNudge(fight.id, side); if (f) this.onWaiting(f); } catch { /* an alert never touches the fight */ } }, NUDGE_MS);
    t.unref?.();
  }
  /** "Ada is waiting on your pick": the facts, or null when that owner has picked, has the fight open in front of them, or was nudged within the pick clock. */
  pickNudge(id, side) {
    const fight = this.fights.get(id), F = this.fights, now = this.now();
    if (!fight || fight.over || fight.kind !== 'barn' || !F.steering(fight, side) || fight.picked[side] || !fight.picked[1 - side] || F.watchedBy(fight, side, now)) return null;
    if (now - (fight.nudgedAt?.[side] || 0) < FIGHT.pickMs) return null;
    (fight.nudgedAt ||= [0, 0])[side] = now;
    return { id, toId: fight.players[side], from: this.store.players[fight.players[1 - side]]?.name || 'Your opponent', yours: fight.fighters[side].name, bug: fight.fighters[1 - side].name, leftMs: Math.max(0, fight.nextAt - now) };
  }
  /** "Leave it to <bug>": walk away and let it pick its own moves until you pick one again. */
  leaveFight(playerId, id) {
    this.fights.sweep();
    const fight = this.fights.get(String(id || ''));
    if (fight && RING_KINDS.includes(fight.kind)) this.fights.leave(fight, playerId);
    return { ok: true };
  }
  /** Throw in the towel mid-fight: counts as a loss (loses stake if any), but saves your bug on its remaining HP instead of fainting. */
  forfeitFight(playerId, id, body = {}) {
    this.fights.sweep();
    const fight = this.fights.get(String(id || '')) || this.fights.fightOf(playerId);
    const side = fight ? this.fights.sideOf(fight, playerId) : -1;
    if (!fight || fight.over || !RING_KINDS.includes(fight.kind) || side < 0) throw new GameError('That fight is over.', 409);
    const S = fight.S, s = S.side[side];
    S.rounds.push({ by: side, type: 'move', skipped: true, forfeit: true, effect: 'strike', moveId: 'basic', ability: 'Towel', tier: 0, hit: false, critical: false, dmg: 0, healed: 0, hp: [...S.hp], turn: ++S.turn, ownTurn: ++s.turn, line: `${s.c.name}'s corner throws in the towel.` });
    this.fights.finish(fight, 1 - side, 'forfeit');
    return { fight: this.fights.view(fight, playerId, body?.have) };
  }

  openBout(playerId, body) {
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => key !== 'stake' && key !== 'bug') || !idOk(body.bug)
      || typeof body.stake !== 'number' || !Number.isFinite(body.stake) || body.stake < 0 || body.stake > MAX_BOUT_STAKE || body.stake % BOUT_STAKE_STEP !== 0) {
      throw new GameError(`Choose a stake from $0 to $${MAX_BOUT_STAKE}, in steps of $${BOUT_STAKE_STEP}.`, 400);
    }
    this.expireBouts();
    const player = this.accounts.ensure(this.store.players[playerId]);
    if (player.barnBouts?.open) {
      if (player.barnBouts.open.stake !== body.stake) throw new GameError('Cancel your open bout before posting another.', 409);
      return this.view(playerId);
    }
    const pen = this.ready(playerId, body.bug);
    if (body.stake > 0) requireGraduatedForTransfer(player, this.now(), 'wagering cash on bouts');
    this.accounts.requireFunds(player, body.stake, 'this bout');
    const now = this.now();
    const open = { id: crypto.randomUUID(), hostId: playerId, fighter: this.fighter(playerId, pen),
      petBornAt: pen.bornAt, stake: body.stake, openedAt: now, expiresAt: now + BOUT_OPEN_MS };
    const draft = { ...player, barnBouts: { ...player.barnBouts, open } };
    if (open.stake) this.accounts.change(draft, -open.stake, 'barn-stake', 'Barn bout: stake held', { save: false });
    this.store.commitPlayerDrafts([draft]);
    return this.view(playerId);
  }

  cancelBout(playerId, id) {
    this.expireBouts();
    const player = this.store.players[playerId];
    if (player.barnBouts?.closedId === id) return this.view(playerId);
    if (player.barnBouts?.open?.id !== id) throw new GameError('That is not your open bout.', 404);
    this.refundOpen(player);
    return this.view(playerId);
  }

  joinBout(playerId, id, body = {}) {
    if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some(key => key !== 'bug' && key !== 'risk') || !idOk(body.bug) || (body.risk !== undefined && typeof body.risk !== 'number')) throw new GameError('Join the posted stake as shown.', 400);
    this.expireBouts();
    const player = this.accounts.ensure(this.store.players[playerId]);
    if (player.barnBouts?.lastBout?.id === id || this.fights.fightOf(playerId)?.id === id) return this.view(playerId);
    const host = Object.values(this.store.players).find(p => p.barnBouts?.open?.id === id);
    if (!host) throw new GameError('That bout has already filled, expired or been cancelled.', 409);
    if (host.id === playerId) throw new GameError('Your bug cannot fight itself. It has tried.', 409);
    if (player.barnBouts?.open) throw new GameError('Cancel your open bout before joining another.', 409);
    const open = host.barnBouts.open, posted = this.bugs(host.id).find((kept) => kept.bornAt === open.petBornAt);
    const hostPen = this.ready(host.id, posted && idOf(posted)), guestPen = this.ready(playerId, body.bug);
    const fighters = [{ ...open.fighter, health: healthOf(hostPen), lunch: hostPen.lunch || null }, this.fighter(playerId, guestPen)], stakes = this.terms(open.stake, fighters, body.risk);
    if (stakes[1] > 0) requireGraduatedForTransfer(player, this.now(), 'wagering cash on bouts');
    this.accounts.requireFunds(player, stakes[1], 'this bout');
    this.startFight(id, [{ player: host, pen: hostPen, fighter: fighters[0] }, { player, pen: guestPen, fighter: fighters[1] }], stakes, true, playerId);
    return this.view(playerId);
  }

  /** Can this bug fight or guide right now? (hatched, alive, not fainted, not held by the Heeshee) */
  fit(playerId) {
    const pen = this.doc.pens[playerId];
    return pen?.stage === 'creature' && !pen.faintedAt && !isHeesheeHeld(pen) && !(this.now() >= this.deathAt(pen));
  }

  /** Public view of a hold: the bug is still in the barn, just away with the Heeshee Mazode. */
  heesheeHoldOf(playerId, bug) {
    const pen = this.penOf(playerId, bug);
    if (!isHeesheeHeld(pen) || pen.stage !== 'creature') return null;
    return { name: pen.name, species: pen.species, id: idOf(pen), fromShift: pen.heesheeHeldFromShift || null, at: pen.heesheeHeldAt || null };
  }
  heesheeHolds(playerId) { return this.bugs(playerId).filter(isHeesheeHeld).map((pen) => this.heesheeHoldOf(playerId, idOf(pen))).filter(Boolean); }
  /**
   * Mark the partner as taken. The row is never deleted. Idempotent if it is already held.
   * Returns the hold, or null if there is no living partner to take.
   */
  holdHeeshee(playerId, { shiftId, at } = {}) {
    const pen = this.doc.pens[playerId];
    if (!pen || pen.stage !== 'creature') return null;
    if (isHeesheeHeld(pen)) return this.heesheeHoldOf(playerId);
    this.commitPen(playerId, { ...pen, heesheeHeld: true, heesheeHeldAt: at || this.now(), heesheeHeldFromShift: shiftId || null });
    return this.heesheeHoldOf(playerId);
  }
  /**
   * The Foreman brought them back. Clocks resume from now so the absence is not a hunger or XP penalty.
   * `exceptFromShift` (optional) leaves a hold from that shift in place; `onlyFromShift` (optional) lets go of that
   * shift's hold and nothing else (you won it back off the Heeshee itself: server/mazodeChase.js).
   */
  releaseHeeshee(playerId, { exceptFromShift, onlyFromShift } = {}) {
    const now = this.now(), released = [];
    for (const pen of this.bugs(playerId).filter((p) => isHeesheeHeld(p) && p.heesheeHeldFromShift !== exceptFromShift && (onlyFromShift === undefined || p.heesheeHeldFromShift === onlyFromShift))) {
      const { heesheeHeld: _h, heesheeHeldAt: _a, heesheeHeldFromShift: _s, ...rest } = pen;
      const stats = rest.stats && typeof rest.stats === 'object'
        ? Object.fromEntries(Object.entries(rest.stats).map(([k, v]) => [k, v && typeof v === 'object' ? { ...v, at: now } : v]))
        : rest.stats;
      this.commitPen(playerId, { ...rest, stats, ...(rest.fedAt != null ? { fedAt: now } : {}) });
      released.push({ name: pen.name, species: pen.species, id: idOf(pen) });
    }
    return released;
  }
  /**
   * What its owner should know before and at an evolution, as the Barn, the mine office and the Bug Center show it.
   * `evolveReady`: XP for the next stage is in, so as the partner each mine shift may end it (purple acid at Stage I,
   * the specialist at the lift at Stage II), `chance` a shift, and what the specialist would take today.
   * `specialist`: it is sick or collected, and this is the exact bill the consent screen quotes before anything is taken.
   */
  evolveNotes(playerId, pen) {
    if (!pen || pen.stage !== 'creature' || isSteeze(pen.species)) return {};
    const stage = pen.evo || 0, bankroll = this.store.players?.[playerId]?.bankroll || 0;
    const donors = stage === 1 ? this.donors(playerId, pen).length : 0, money = !donors ? billOf(bankroll) : null;
    if (pen.sick || pen.taken) return { specialist: { from: stage, to: stage + 1, capBefore: STAGE_CAPS[stage], capAfter: STAGE_CAPS[stage + 1], ...(money ? { bill: money } : { parts: true }) } };
    if (pen.holdForm && stage <= 1) return { holdForm: true };
    if (pen.faintedAt || isHeesheeHeld(pen) || stage > 1 || rawLevel(pen.xp || 0) < RANGES[stage][0]) return {};
    return { evolveReady: { from: stage, to: stage + 1, chance: purpleChance(pen.xp, stage, pen.species), partner: pen === this.doc.pens[playerId], capBefore: STAGE_CAPS[stage], capAfter: STAGE_CAPS[stage + 1],
      ...(money ? { bill: money.took } : { parts: true }) } };
  }
  /** Is the partner due an evolution out of `stage`? Hatched, well, at that stage, not held as-is, with the XP for the range's first level. */
  due(playerId, stage = 0) {
    const pen = this.doc.pens[playerId];
    if (!pen || isSteeze(pen.species)) return null;
    return this.fit(playerId) && (pen.evo || 0) === stage && !pen.holdForm && !pen.sick && !pen.taken && rawLevel(pen.xp || 0) >= RANGES[stage][0] ? pen : null;
  }
  /** Keep a bug off the purple acid / lift specialist (or let it off the leash). */
  setHoldForm(playerId, { bug, hold = true } = {}) {
    const pen = this.refresh(playerId, bug);
    if (!pen || pen.stage !== 'creature') throw new GameError('Only a hatched, living bug can be kept on a leash.', 409);
    if (isSteeze(pen.species)) throw new GameError('STEEZE goes where he likes.', 409);
    if ((pen.evo || 0) >= 2) throw new GameError(`${pen.name} has already gone as far as it goes.`, 409);
    if (this.fights.fightOf(playerId)) throw new GameError('Not while one of your bugs is in a fight.', 409);
    if (pen.sick || pen.taken || isHeesheeHeld(pen)) throw new GameError(`${pen.name} is not in a state for that right now.`, 409);
    const { holdForm: _hf, ...rest } = pen;
    this.commitPen(playerId, hold ? { ...rest, holdForm: true } : rest);
    return this.view(playerId);
  }
  /** Rolled at clock-in, from evolution's own source: does the specialist come for the partner at the end of this shift? */
  rollCollect(playerId) {
    const pen = this.due(playerId, 1);
    return !!pen && this.evoInt(1000) < Math.round(1000 * purpleChance(pen.xp, 1, pen.species));
  }
  /** It left with him. Out like a knockout, with a ticket in its stall, until the Bug Center. Returns its name, or null if it was never due. */
  collect(playerId) {
    const pen = this.due(playerId, 1);
    if (!pen) return null;
    this.commitPen(playerId, { ...pen, taken: this.now(), faintedAt: this.now(), faintedBy: null, faintedIn: 'collected' });
    return pen.name;
  }
  /** The bugs he would take for parts: the owner's other living, hatched bugs that are home. Never a legendary, and never STEEZE. */
  donors(playerId, pen) {
    return this.bugs(playerId).filter((d) => d !== pen && d.stage === 'creature' && !d.taken && !d.sick && !isHeesheeHeld(d) && rarityOf(d.species) !== LEGENDARY && !isSteeze(d.species));
  }
  /**
   * The Bug Center visit for a collected bug: stage three. He is paid in parts, one of the owner's other bugs, which does
   * not come back. An owner with no other bug pays BILL_SHARE of their cash. No refusing, no refund.
   */
  rebuild(playerId, pen, donorId) {
    if (isSteeze(pen?.species)) throw new GameError('The specialist takes one look and sits back down.', 409);
    if (this.fights.fightOf(playerId)) throw new GameError('Not while one of your bugs is in a fight.', 409);
    const donors = this.donors(playerId, pen), donor = donors.find((d) => idOf(d) === Number(donorId)) || null;
    if (donors.length && !donor) throw new GameError('He does not want money. He wants parts. Pick one of your other bugs.', 409);
    const player = this.accounts.ensure(this.store.players[playerId]);
    const { had } = billOf(player.bankroll), took = donor ? 0 : billOf(player.bankroll).took;
    const botched = this.evoInt(BOTCH_ODDS) === 0 ? MAN_QUIRKS[this.evoInt(MAN_QUIRKS.length)] : null;
    const levelBefore = levelFor(pen.xp, pen.cap);
    const { taken: _t, faintedAt: _f, faintedBy: _b, faintedIn: _i, health: _h, healthLeft: _hl, holdForm: _hf, ...rest } = pen;
    const next = { ...rest, evo: 2, evolvedAt: this.now(), evoLevelBefore: levelBefore, ...(botched ? { botched } : {}), ...(donor ? { parts: donor.name, donorSpecies: donor.species } : {}) };
    // The rebuilt bug and the missing donor are one write, and the cash (if any) is taken after it: a crash costs the house.
    const changes = { ...this.slot(playerId, next) };
    if (donor) {
      changes.bench = { ...(changes.bench || this.doc.bench), [playerId]: (changes.bench || this.doc.bench)[playerId].filter((kept) => idOf(kept) !== idOf(donor)) };
      const grave = { name: donor.name, species: donor.species, bornAt: donor.bornAt, diedAt: this.now(), level: levelFor(donor.xp, donor.cap), parts: pen.name };
      changes.graves = { ...this.doc.graves, [playerId]: [...(this.doc.graves[playerId] || []), grave].slice(-10) };
    }
    this.commitDoc(changes);
    if (took > 0) this.accounts.change(player, -took, 'barn-evolve', 'Bug Center: the specialist');
    const view = this.view(playerId), now = view.stable.bugs.find((bug) => bug.id === idOf(pen));
    return { ...view, healed: true, cost: took, evolved: { id: idOf(pen), stage: 2, name: pen.name, species: pen.species, botched, levelBefore, levelAfter: now?.level ?? levelBefore,
      donor: donor ? { name: donor.name, species: donor.species } : null, bill: { had, took, left: cents(had - took) } } };
  }
  /** Rolled at clock-in, from evolution's own source: does this shift have purple acid in it? */
  rollPurple(playerId) {
    const pen = this.due(playerId);
    return !!pen && this.evoInt(1000) < Math.round(1000 * purpleChance(pen.xp, 0, pen.species));
  }
  /** The partner drank it. It is out, like a knockout, until the Bug Center sees it. Returns its name, or null if it was never due. */
  fallSick(playerId) {
    const pen = this.due(playerId);
    if (!pen) return null;
    this.commitPen(playerId, { ...pen, sick: this.now(), faintedAt: this.now(), faintedBy: null, faintedIn: 'purple' });
    return pen.name;
  }
  /**
   * The specialist's tonic behind the Bug Center curtain: reduces a spare bug (`donor`) into flat XP for an active Barn
   * bug (`bug`), refills Fed to 100%, applies any same-species mood shock, records a grave, and frees the donor slot.
   */
  extractTonic(playerId, { bug, donor } = {}) {
    const bugId = Number(bug), donorId = Number(donor);
    if (!Number.isInteger(bugId) || bugId <= 0 || !Number.isInteger(donorId) || donorId <= 0) {
      throw new GameError('Pick which bug drinks it and which bug to hand over.', 400);
    }
    if (bugId === donorId) throw new GameError('A bug cannot be reduced for itself.', 409);
    if (this.fights.fightOf(playerId)) throw new GameError('Not while one of your bugs is in a fight.', 409);
    if (!this.penOf(playerId, bugId) && this.farmBugs(playerId).some((p) => idOf(p) === bugId)) {
      throw new GameError('Bring it back from GFR Farms first.', 409);
    }
    const target = this.refresh(playerId, bugId);
    const now = this.now();
    const day = mineDay(now), tonicsToday = target.tonic?.day === day ? (Number(target.tonic.count) || 0) : 0;
    const targetInValley = !!this.onExpedition?.(playerId) && target === this.doc.pens[playerId];
    const targetWhy = cannotTonicTarget({
      ...target,
      level: levelFor(target.xp, target.cap),
      fainted: !!target.faintedAt,
      heesheeHeld: isHeesheeHeld(target),
      inValley: targetInValley,
      tonicsToday,
      tonicMax: TONIC_DAILY_MAX,
    });
    if (targetWhy) throw new GameError(targetWhy, 409);

    let donorWhere = 'farm';
    let donorPen = this.farmBugs(playerId).find((p) => idOf(p) === donorId) || null;
    if (!donorPen) {
      donorPen = this.bugs(playerId).find((p) => idOf(p) === donorId) ? this.refresh(playerId, donorId) : null;
      if (!donorPen) throw new GameError('That bug is not in your barn or GFR Farms.', 404);
      donorWhere = donorPen === this.doc.pens[playerId] ? 'partner' : 'stall';
    }
    const freshTarget = this.penOf(playerId, bugId);
    const donorInValley = !!this.onExpedition?.(playerId) && donorWhere === 'partner';
    const donorOpenBout = this.store.players?.[playerId]?.barnBouts?.open?.petBornAt === donorPen.bornAt;
    if (donorPen.stage === 'dead' || (donorWhere !== 'farm' && now >= this.deathAt(donorPen))) {
      throw new GameError('That bug has passed on.', 409);
    }
    const donorWhy = cannotTonicDonor({
      ...donorPen,
      heesheeHeld: isHeesheeHeld(donorPen),
      inValley: donorInValley,
      openBout: donorOpenBout,
    });
    if (donorWhy) throw new GameError(donorWhy, 409);

    const targetLevel = levelFor(freshTarget.xp, freshTarget.cap);
    const donorLevel = levelFor(donorPen.xp, donorPen.cap);
    const preview = tonicPreview({ ...freshTarget, level: targetLevel }, { ...donorPen, level: donorLevel });

    const n = this.needs(freshTarget, now);
    const nextTarget = structuredClone(freshTarget);
    nextTarget.stats = {
      hunger: { v: 100, at: now },
      mood: { v: Math.max(0, Math.min(100, n.mood + preview.moodDelta)), at: now },
    };
    nextTarget.fedAt = now;
    nextTarget.xp = (nextTarget.xp || 0) + preview.xp;
    nextTarget.tonic = { day, count: tonicsToday + 1 };

    const targetName = givenName(nextTarget.species, nextTarget.name);
    const donorName = givenName(donorPen.species, donorPen.name);
    const changes = this.slot(playerId, nextTarget);
    const voidedTrade = this.removeOwnedBug(playerId, { pen: donorPen, where: donorWhere, id: donorId, name: donorName, level: donorLevel }, changes, { makeStray: false, now });
    const grave = { name: donorName, species: donorPen.species, bornAt: donorPen.bornAt, diedAt: now, level: donorLevel, tonic: targetName };
    changes.graves = { ...this.doc.graves, [playerId]: [...(this.doc.graves[playerId] || []), grave].slice(-10) };

    this.commitDoc(changes);
    if (donorWhere === 'partner') this.promote(playerId);
    if (voidedTrade) { try { this.trades?.reconcile(); } catch { /* next settle returns held cash */ } }
    this.expireBouts();

    const levelAfter = levelFor(nextTarget.xp, nextTarget.cap);
    return {
      ...this.view(playerId),
      tonic: {
        id: idOf(nextTarget),
        name: targetName,
        species: nextTarget.species,
        xp: preview.xp,
        base: preview.base,
        levelBonus: preview.levelBonus,
        earnedBonus: preview.earnedBonus,
        evoBonus: preview.evoBonus,
        mult: preview.mult,
        affinity: preview.affinity,
        sameSpecies: preview.sameSpecies,
        moodDelta: preview.moodDelta,
        fed: 100,
        levelBefore: preview.levelBefore,
        levelAfter,
        tonicsToday: tonicsToday + 1,
        tonicMax: TONIC_DAILY_MAX,
        donor: {
          id: donorId,
          name: donorName,
          species: donorPen.species,
          speciesName: BY_ID[donorPen.species]?.name || donorPen.species,
          level: donorLevel,
          evo: donorPen.evo || 0,
          ...(donorPen.shiny ? { shiny: true } : {}),
          where: donorWhere,
        },
      },
    };
  }
  /** The Bug Center visit for a sick bug: it evolves, clean or botched, and its owner pays BILL_SHARE of their cash. No refusing, no refund. */
  evolve(playerId, pen) {
    if (isSteeze(pen?.species)) throw new GameError('The specialist takes one look and sits back down.', 409);
    const player = this.accounts.ensure(this.store.players[playerId]);
    const { had, took } = billOf(player.bankroll);
    const botched = this.evoInt(BOTCH_ODDS) === 0 ? QUIRKS[this.evoInt(QUIRKS.length)] : null; // which way it went wrong is its own roll
    const levelBefore = levelFor(pen.xp, pen.cap);
    const { sick: _s, faintedAt: _f, faintedBy: _b, faintedIn: _i, health: _h, healthLeft: _hl, holdForm: _hf, ...rest } = pen;
    // The bug is saved evolved before the bill is taken, so a crash between the two costs the house, never the bug.
    this.commitPen(playerId, { ...rest, evo: 1, evolvedAt: this.now(), evoLevelBefore: levelBefore, ...(botched ? { botched } : {}) });
    if (took > 0) this.accounts.change(player, -took, 'barn-evolve', 'Bug Center: the specialist');
    const view = this.view(playerId), now = view.stable.bugs.find((bug) => bug.id === idOf(pen));
    return { ...view, healed: true, cost: took, evolved: { id: idOf(pen), name: pen.name, species: pen.species, botched, levelBefore, levelAfter: now?.level ?? levelBefore, bill: { had, took, left: cents(had - took) } } };
  }
  /** A guide bug led its miner to a pool with acid in it: a little XP. */
  foundAcid(playerId) {
    if (!this.fit(playerId)) return;
    const pen = this.doc.pens[playerId];
    this.commitPen(playerId, { ...pen, xp: (pen.xp || 0) + FIND_XP });
  }
  /**
   * A mine bug battle's result for one bug (pvp.js calls this while settling the raid). Idempotent per battle id, and
   * only for the same bug that fought (`bornAt`): a bug laid to rest and replaced since gets nothing. The winner gains
   * a win bonus; a loser that fought to the end gains BATTLE_XP even if it was knocked out.
   */
  battleResult(playerId, { battleId, bornAt, won, fought = true, fainted = false, foeName = null, odds = 0.5, place = 'mines', foeLevel, noXp = false }) {
    const pen = this.bugs(playerId).find((kept) => kept.stage === 'creature' && kept.bornAt === bornAt); // the partner, or the stalled bug its owner sent in
    if (!pen) return { xp: 0, fainted: false, skipped: true };
    if ((pen.mineBattles || []).includes(battleId)) return { xp: pen.lastMineBattle?.xp || 0, fainted, levelBefore: pen.lastMineBattle?.levelBefore, levelAfter: pen.lastMineBattle?.levelAfter, repeat: true };
    const next = structuredClone(pen);
    const levelBefore = levelFor(next.xp || 0, next.cap);
    // a win pays by the line (`odds`: this bug's chance) and the level it beat; a loss fought to the end pays less the higher its own level
    const xp = !noXp && (won || fought) ? fightXp({ won, base: BATTLE_XP, bonus: WIN_BONUS_XP, odds, level: levelBefore, foeLevel: foeLevel ?? levelBefore }) : 0, bonus = won && !noXp ? Math.max(0, xp - BATTLE_XP) : 0;
    next.xp = (next.xp || 0) + xp;
    if (place === 'mines') next.mineRecord = { w: (next.mineRecord?.w || 0) + (won ? 1 : 0), l: (next.mineRecord?.l || 0) + (won ? 0 : 1) };
    if (fainted) { next.faintedAt = this.now(); next.faintedBy = foeName; next.faintedIn = place; }
    next.mineBattles = [...(next.mineBattles || []), battleId].slice(-20);
    next.lastMineBattle = { id: battleId, won, xp, levelBefore, levelAfter: levelFor(next.xp, next.cap), at: this.now() };
    this.commitPen(playerId, next);
    return { xp, bonus, fainted, levelBefore, levelAfter: levelFor(next.xp, next.cap) };
  }
  /** XP for one living bug (`bornAt`), outside a fight: a circuit ribbon or Colonia match (`receiptId` prevents double-grants). */
  grantXp(playerId, bornAt, xp, receiptId = null, { save = true } = {}) {
    const pen = this.bugs(playerId).find((kept) => kept.stage === 'creature' && kept.bornAt === bornAt);
    if (!pen) return null;
    const receipts = Array.isArray(pen.xpReceipts) ? pen.xpReceipts : [];
    const levelBefore = levelFor(pen.xp || 0, pen.cap);
    if (receiptId && receipts.includes(receiptId)) return { levelBefore, levelAfter: levelBefore, repeat: true };
    const nextXp = (pen.xp || 0) + xp;
    const nextReceipts = receiptId ? [...receipts, receiptId].slice(-50) : pen.xpReceipts;
    const nextPen = { ...structuredClone(pen), xp: nextXp, ...(nextReceipts ? { xpReceipts: nextReceipts } : {}) };
    if (save) this.commitPen(playerId, nextPen);
    else this.doc = { ...this.doc, ...this.slot(playerId, nextPen) };
    return { levelBefore, levelAfter: levelFor(nextXp, pen.cap) };
  }
  /**
   * Pending one-time recap of a Stage II rebuild the owner missed. Built from the live pen plus the historical bill;
   * nothing is written until ackEvoNews stamps evoNewsSeen.
   */
  evoNewsOf(playerId) {
    const special = this.specialEvoNews(playerId);
    if (special) return special;
    // Any other evolution since EVO_NEWS_SINCE whose reveal its owner never saw: newest first, one at a time.
    const pen = this.bugs(playerId).filter((bug) => bug.stage === 'creature' && (bug.evo || 0) > 0 && bug.evolvedAt >= EVO_NEWS_SINCE && !bug.evoNewsSeen)
      .sort((x, y) => y.evolvedAt - x.evolvedAt)[0];
    if (!pen) return null;
    return { id: idOf(pen), name: pen.name, species: pen.species, botched: pen.botched || null, stage: pen.evo, form: formOf(pen.species, pen.evo), generic: true };
  }
  /** A bug that drank the purple acid and has not been to the specialist yet: the app-wide "it is dying" banner. Says nothing about what the surgery does. */
  dyingOf(playerId) {
    const pen = this.bugs(playerId).find((bug) => bug.stage === 'creature' && bug.sick && !bug.taken);
    return pen ? { id: idOf(pen), name: pen.name } : null;
  }
  /** Breiden's Empusa: the one recap that replays the specialist's panels and receipt from a historical bill. */
  specialEvoNews(playerId) {
    if (playerId !== EVO_NEWS_PLAYER) return null;
    const pen = this.bugs(playerId).find((bug) => bug.species === 'empusa' && (bug.evo || 0) === 1 && bug.evolvedAt === EVO_NEWS_AT);
    if (!pen || pen.evoNewsSeen) return null;
    return {
      id: idOf(pen), name: pen.name, species: pen.species, botched: pen.botched || null, stage: 1, copy: true,
      levelBefore: EVO_NEWS_LEVELS.levelBefore, levelAfter: EVO_NEWS_LEVELS.levelAfter, bill: { ...EVO_NEWS_BILL },
    };
  }
  /**
   * The owner has seen it: the recap, the reveal, or the note. Stamps evoNewsSeen only: no bill, no ledger, no XP, no
   * stage change. `bug` names an evolved bug (the Bug Center's reveal); without it, whatever news is pending.
   * Idempotent if the news is already gone or was never pending.
   */
  ackEvoNews(playerId, bug = null) {
    const id = bug != null && Number.isInteger(Number(bug)) ? Number(bug) : this.evoNewsOf(playerId)?.id;
    if (id == null) return this.view(playerId);
    const pen = this.bugs(playerId).find((kept) => idOf(kept) === id);
    if (!pen || !(pen.evo > 0) || pen.evoNewsSeen) return this.view(playerId);
    this.commitPen(playerId, { ...pen, evoNewsSeen: this.now() });
    return this.view(playerId);
  }
  /** The nurse treats a knockout for free after RECOVER_MS or immediately for FAST_HEAL_COST. */
  heal(playerId, { pay = false, bug, donor, mode, confirmEvolve, declineEvolve, specialist, quote } = {}) {
    const pen = this.refresh(playerId, bug);
    if (!pen) throw new GameError('Your barn is empty. The nurse has nobody to heal.', 404);
    if (pen.stage === 'egg') throw new GameError('Eggs do not faint. The nurse pats it anyway.', 409);
    if (pen.stage === 'dead') throw new GameError('The Bug Center cannot help with that one. Lay it to rest.', 409);
    // Ordinary treatment only affects Barn HP. A rebuild can replace the traveling partner.
    if ((pen.sick || pen.taken) && this.onExpedition?.(playerId)) throw new GameError('Return from Shaft 13 first.', 409);
    if (declineEvolve === true && !isSteeze(pen.species)) {
      if (!pen.sick && !pen.taken) throw new GameError('Nothing to call off.', 409);
      if (this.fights.fightOf(playerId)) throw new GameError('Not while one of your bugs is in a fight.', 409);
      const { sick: _s, taken: _t, faintedAt: _f, faintedBy: _b, faintedIn: _i, health: _h, healthLeft: _hl, ...rest } = pen;
      this.commitPen(playerId, { ...rest, holdForm: true, healedAt: this.now(), heals: (pen.heals || 0) + 1 });
      return { ...this.view(playerId), healed: true, cost: 0, declinedEvolve: true };
    }
    // The specialist's rebuild bills half the owner's cash, so it runs only on the owner's explicit yes: the Bug Center's
    // consent screen sends confirmEvolve with the `quote` it showed. Anything else (the ordinary heal button, a stale
    // tab, a bare /barn/heal) is refused before a cent moves.
    const fromSpecialist = confirmEvolve === true || specialist === true || mode === 'specialist';
    if ((pen.sick || pen.taken) && !fromSpecialist && !isSteeze(pen.species)) {
      const err = new GameError(`${pen.name} needs the specialist. Talk to Nurse Hikari first.`, 409);
      err.code = 'specialist_required';
      throw err;
    }
    // The bill on the consent screen is the bill: if the cash moved since (another tab, a payout), show the new one first.
    if ((pen.sick || (pen.taken && !this.donors(playerId, pen).length)) && !isSteeze(pen.species) && quote !== undefined && quote !== null) {
      const now = billOf(this.accounts.ensure(this.store.players[playerId]).bankroll).took;
      if (typeof quote !== 'number' || !Number.isFinite(quote) || Math.abs(quote - now) > 0.004) {
        const err = new GameError(`The bill changed: it is now $${now.toFixed(2)}. Look again.`, 409);
        err.code = 'bill_changed';
        throw err;
      }
    }
    // STEEZE does not evolve: a purple or collected flag on him is treated as an ordinary faint, not a rebuild.
    if (!isSteeze(pen.species)) {
      if (pen.sick) return this.evolve(playerId, pen);
      if (pen.taken) return this.rebuild(playerId, pen, donor);
    }
    // a standing bug carrying a fight's damage is patched up free, the same as a rested knockout
    const was = !!pen.faintedAt || (isSteeze(pen.species) && !!(pen.sick || pen.taken)) || healthOf(pen) < 100;
    const waitMs = pen.faintedAt ? pen.faintedAt + RECOVER_MS - this.now() : 0;
    const fee = healCostOf(pen.species);
    let cost = 0;
    if (waitMs > 0) {
      if (!pay) throw new GameError(`${pen.name} needs ${Math.ceil(waitMs / 60e3)} more minutes of rest. Or $${fee} gets it up now.`, 409);
      const player = this.accounts.ensure(this.store.players[playerId]);
      this.accounts.requireFunds(player, fee, 'expedited recovery');
      this.accounts.change(player, -fee, 'barn-heal', 'Bug Center: expedited recovery');
      cost = fee;
    }
    if (was) {
      const { faintedAt: _f, faintedBy: _b, faintedIn: _i, health: _h, healthLeft: _hl, sick, taken, ...rest } = pen;
      const next = isSteeze(pen.species) ? rest : { ...rest, ...(sick ? { sick } : {}), ...(taken ? { taken } : {}) };
      this.commitPen(playerId, { ...next, healedAt: this.now(), heals: (pen.heals || 0) + 1 });
    }
    return { ...this.view(playerId), healed: was, cost };
  }
  /**
   * The Bug Center's waiting room: every knocked-out bug this owner keeps in a stall, as the nurse sees it. `free` ones
   * have rested RECOVER_MS; the rest cost FAST_HEAL_COST each to treat now. Sick or collected bugs need the specialist
   * and a bug in a live fight is not here, so neither is listed.
   */
  waitingRoom(playerId) {
    const now = this.now(), fight = this.fights.fightOf(playerId), side = fight ? this.fights.sideOf(fight, playerId) : -1;
    const fighting = side >= 0 ? fight.fighters?.[side] || null : null;
    return this.bugs(playerId).map((bug) => this.refresh(playerId, idOf(bug))).filter((pen) => pen?.stage === 'creature' && pen.faintedAt && !pen.sick && !pen.taken && !isHeesheeHeld(pen)
      && !(fighting && fighting.species === pen.species && fighting.name === givenName(pen.species, pen.name)))
      .map((pen) => { const waitMs = Math.max(0, pen.faintedAt + RECOVER_MS - now); return { pen, id: idOf(pen), name: pen.name, free: waitMs <= 0, waitMs, cost: waitMs > 0 ? healCostOf(pen.species) : 0 }; });
  }

  /**
   * Heal every knocked-out bug at once. Rested ones are free; `pay` names the not-yet-rested bugs the owner agreed to
   * pay each bug's heal fee for, and `total` is the sum they were shown. One barn write heals them all and one
   * `barn-heal` ledger line takes the money; if the money cannot be written the barn is put back. Asking again once
   * they are up heals and charges nothing.
   */
  healAll(playerId, { pay = [], total } = {}) {
    if (!Array.isArray(pay) || pay.some((id) => !Number.isInteger(id)) || (total !== undefined && (typeof total !== 'number' || !Number.isFinite(total) || total < 0))) throw new GameError('Ask the nurse again.', 400);
    const room = this.waitingRoom(playerId), wanted = new Set(pay);
    const healing = room.filter((w) => w.free || wanted.has(w.id)), paid = healing.filter((w) => !w.free);
    const cost = cents(paid.reduce((sum, w) => sum + w.cost, 0));
    if (total !== undefined && cost > total + 1e-9) throw new GameError(`The bill changed: it is now $${cost}. Look again.`, 409);
    if (!healing.length) return { ...this.view(playerId), healedAll: [], cost: 0, waiting: room.map(({ id, name, waitMs, cost: c }) => ({ id, name, waitMs, cost: c })) };
    const player = this.accounts.ensure(this.store.players[playerId]);
    if (cost) this.accounts.requireFunds(player, cost, 'expedited recovery');
    const now = this.now(), before = { pens: this.doc.pens, bench: this.doc.bench };
    let changes = {};
    for (const { pen } of healing) {
      const { faintedAt: _f, faintedBy: _b, faintedIn: _i, health: _h, healthLeft: _hl, ...rest } = pen;
      const healed = { ...rest, healedAt: now, heals: (pen.heals || 0) + 1 };
      const partner = this.doc.pens[playerId], same = (other) => other && idOf(other) === idOf(pen);
      if (same(partner)) changes.pens = { ...(changes.pens || this.doc.pens), [playerId]: healed };
      else { const bench = (changes.bench || this.doc.bench)[playerId] || []; changes.bench = { ...(changes.bench || this.doc.bench), [playerId]: bench.map((other) => (same(other) ? healed : other)) }; }
    }
    this.commitDoc(changes); // every bug up in one write
    if (cost) {
      try {
        const draft = { ...player };
        this.accounts.change(draft, -cost, 'barn-heal', `Bug Center: expedited recovery × ${paid.length} (${paid.map((w) => w.name).join(', ')})`, { save: false });
        this.store.commitPlayerDrafts([draft]);
      } catch (error) { this.commitDoc(before); throw error; } // no money taken, nobody healed
    }
    const left = this.waitingRoom(playerId);
    return { ...this.view(playerId), healedAll: healing.map(({ id, name, free }) => ({ id, name, paid: !free })), cost, waiting: left.map(({ id, name, waitMs, cost: c }) => ({ id, name, waitMs, cost: c })) };
  }
  /** What one bug wears from the store (skin palette, hat, accessory, battle gear), for drawing only. With no bug, the partner. */
  looksOf(playerId, pen) {
    const st = this.styleOf?.(playerId, pen ? idOf(pen) : undefined) || {};
    const o = {}; for (const k of ['bugskin', 'bughat', 'bugacc']) if (st[k]) o[k] = st[k];
    for (const k of ['gear', 'defense']) if (typeof st[k] === 'string' && st[k].startsWith('gear-')) o[k] = { id: st[k], shape: st[k].slice(5) };
    const evolved = pen || this.doc?.pens?.[playerId]; // an evolved bug's arm is part of how it looks, everywhere it is drawn
    if (evolved?.evo) { o.evo = evolved.evo; if (evolved.botched) o.botched = evolved.botched; }
    if (evolved?.shiny && !isSteeze(evolved.species)) o.shiny = true;
    // its own base, ailments, faint fruit and colouring (engine/variety.js): stored, or what it would be given
    const variety = evolved && (cleanVariety(evolved.variety) || (idOf(evolved) && BY_ID[evolved.species] ? varietyFor(idOf(evolved), evolved.species) : null));
    if (variety) o.variety = variety;
    return Object.keys(o).length ? o : undefined;
  }
  /** After a death: lay it to rest. The stall empties (a new egg can turn up in the mines); a small grave record stays. */
  bury(playerId, bug) {
    const pen = this.refresh(playerId, bug);
    if (!pen || pen.stage !== 'dead') throw new GameError('There is nothing to bury. Good.', 409);
    (this.doc.graves[playerId] ||= []).push({ name: pen.name, species: pen.species, bornAt: pen.bornAt, diedAt: pen.diedAt, level: levelFor(pen.xp, pen.cap) });
    this.doc.graves[playerId] = this.doc.graves[playerId].slice(-10);
    if (pen === this.doc.pens[playerId]) delete this.doc.pens[playerId]; else this.doc.bench[playerId] = this.doc.bench[playerId].filter((kept) => kept !== pen);
    this.save();
    return { ...this.view(playerId), graves: this.doc.graves[playerId] };
  }
  /**
   * Let a living bug go. It leaves the barn for the mines as a stray: some days it turns up among the wild bugs under
   * its own name and level, and anyone can jar it, its old owner included. The stall it leaves is empty at once.
   */
  release(playerId, bug) {
    const pen = this.refresh(playerId, bug);
    if (!pen || pen.stage !== 'creature') throw new GameError('Only a hatched, living bug can be let go.', 409);
    if (this.fights.fightOf(playerId)) throw new GameError('Not while one of your bugs is in a fight.', 409);
    if (pen.taken) throw new GameError(`${pen.name} is not here to let go.`, 409);
    if (rarityOf(pen.species) === LEGENDARY) throw new GameError('A legendary cannot be let go. There is only the one.', 409);
    if (isSteeze(pen.species)) throw new GameError(STEEZE_STUCK, 409);
    const stray = { id: `stray:${playerId}:${pen.bornAt}`, species: pen.species, name: pen.name, level: levelFor(pen.xp, pen.cap), owner: this.store.players[playerId]?.name || 'Somebody', at: this.now(), ...(pen.shiny ? { shiny: true } : {}) };
    const changes = isValleySpecies(pen.species) ? {} : { strays: [...(this.doc.strays || []), stray].slice(-STRAYS_KEPT) };
    if (pen === this.doc.pens[playerId]) { changes.pens = { ...this.doc.pens }; delete changes.pens[playerId]; }
    else changes.bench = { ...this.doc.bench, [playerId]: this.doc.bench[playerId].filter((kept) => kept !== pen) };
    this.commitDoc(changes); // gone from the barn and loose in the mines in one write
    this.promote(playerId);
    return this.view(playerId);
  }
  /** The bug living in this miner's pickaxe (server/engine/chimera.js), or null. */
  chimeraOf(playerId) { return this.doc.chimera?.[playerId] || null; }
  /**
   * The partner drank the purple acid on a Heeshee shift: it fuses into the pick. It leaves the partner's place (and so
   * the barn, the farm, every fight and the walk) in the same write that puts it in the pick, and the first living stall
   * bug steps up. Nothing else about the barn changes and no money moves. Returns the pick's public view, or null when
   * there is nothing to fuse (no hatched partner, one already in a pick, a fight on, or a bug the Heeshee has).
   */
  fuseChimera(playerId, { shiftId = null, at = this.now(), bug = null } = {}) {
    // `bug` (a Barn id) is only for a one-time fix-up (server/chimeraMigration.js): the bug may be in a stall or at the farm by now
    const partner = this.doc.pens[playerId];
    const pen = bug == null ? partner : this.bugs(playerId).find((p) => idOf(p) === Number(bug)) || this.farmBugs(playerId).find((p) => idOf(p) === Number(bug));
    if (!pen || pen.stage !== 'creature' || this.chimeraOf(playerId) || isHeesheeHeld(pen) || pen.taken) return null;
    if (this.fights.fightOf(playerId)) return null;
    const { sick: _s, faintedAt: _f, faintedBy: _b, faintedIn: _i, ...kept } = pen; // it never got as far as sick
    const row = { name: pen.name, species: pen.species, speciesName: BY_ID[pen.species]?.name || pen.species, bornAt: pen.bornAt, fusedAt: at,
      ...(shiftId ? { shiftId } : {}), ...(pen.shiny ? { shiny: true } : {}), ...(pen.variety ? { variety: pen.variety } : {}), tint: chimeraTint(pen.species, pen.variety), bug: kept };
    const changes = { chimera: { ...this.doc.chimera, [playerId]: row } };
    if (pen === partner) { changes.pens = { ...this.doc.pens }; delete changes.pens[playerId]; }
    else if ((this.doc.bench[playerId] || []).includes(pen)) changes.bench = { ...this.doc.bench, [playerId]: this.doc.bench[playerId].filter((other) => other !== pen) };
    else changes.farm = { ...this.doc.farm, [playerId]: this.doc.farm[playerId].filter((other) => other !== pen) };
    changes.parties = { ...this.doc.parties, ...(this.doc.parties[playerId] ? { [playerId]: this.doc.parties[playerId].filter((id) => id !== idOf(pen)) } : {}) };
    this.commitDoc(changes); // out of the barn and into the pick in one write
    this.promote(playerId);
    return chimeraPublic(row);
  }
  /** Whether any living bug of this species is in somebody's barn, or loose as a stray: a legendary is one of a kind. */
  holds(species) {
    const kept = (pen) => pen?.species === species && pen.stage !== 'dead';
    return Object.values(this.doc.pens).some(kept) || Object.values(this.doc.bench || {}).some((bench) => bench.some(kept)) || Object.values(this.doc.farm || {}).some((farm) => farm.some(kept)) || this.strays().some((stray) => stray.species === species);
  }
  /** Whether this miner already has a living STEEZE (or any named species) in a stall or at the farm. Others can still catch their own. */
  ownerHolds(playerId, species) {
    return [...this.bugs(playerId), ...this.farmBugs(playerId)].some((pen) => pen?.species === species && pen.stage !== 'dead');
  }
  /** Released bugs nobody has caught yet. */
  strays() { return (this.doc.strays || []).filter((stray) => !this.wildCaught(stray.id)); }
  /** A fight is over and this bug ate its packed lunch in it: the lunch is gone. Only for the bug that fought. */
  lunchEaten(playerId, bornAt) {
    const pen = this.bugs(playerId).find((kept) => kept.bornAt === bornAt); // a stalled bug can step into a Barn bout
    if (!pen?.lunch) return;
    const { lunch: _lunch, ...rest } = pen;
    this.commitPen(playerId, rest);
  }
  /**
   * A store consumable: bump one need and earn `xp` care XP (food also counts as a feed). Food leaves a `lunch`
   * ({ name, heal }) for the bug's next fight; it carries one, and keeps the bigger. Works on the partner or named stall bug.
   * `unfade` skips the level fade, so paid store food always gives the full 14 XP (free Feed/Play still fade).
   */
  boost(playerId, { stat, gain, fed = false, xp = fed ? CARE_XP : 0, lunch = null, unfade = false }, bug) {
    const pen = this.refresh(playerId, bug);
    if (!pen || pen.stage !== 'creature') throw new GameError('You need a hatched bug for that.', 409);
    if (isHeesheeHeld(pen) || pen.taken) throw new GameError(`${pen.name} is not here to take it.`, 409);
    if (pen.sick) throw new GameError(`${pen.name} is not well. The Bug Center, now.`, 409);
    const now = this.now(), n = this.needs(pen, now);
    for (const st of STATS) pen.stats[st] = { v: n[st], at: now };
    pen.stats[stat].v = Math.min(100, n[stat] + Math.max(0, Math.min(100, gain)));
    if (fed) pen.fedAt = now;
    // Paid store food (`unfade`) pays its full care XP at every level; the retired mister and heat lamp still fade.
    if (xp > 0) pen.xp += unfade ? xp : fadedXp(xp, levelFor(pen.xp, pen.cap));
    if (lunch?.heal > 0 && lunch.heal >= (pen.lunch?.heal || 0)) pen.lunch = { name: lunch.name, heal: lunch.heal };
    this.save();
    return this.view(playerId);
  }
  /** Automatic feeder (bought in the General Store): fills Fed, Mood and Clean, keeps them full and pauses the starvation clock for `ms`. */
  addFeeder(playerId, ms, bug) {
    const pen = this.refresh(playerId, bug);
    if (!pen || pen.stage !== 'creature') throw new GameError('The feeder needs a hatched bug to feed.', 409);
    if (isHeesheeHeld(pen) || pen.taken) throw new GameError(`${pen.name} is not here right now.`, 409);
    if (pen.sick) throw new GameError(`${pen.name} is not well. The Bug Center, now.`, 409);
    const now = this.now();
    for (const st of STATS) pen.stats[st] = { v: 100, at: now };
    if (!pen.feederUntil || pen.feederUntil < now) { pen.feederFrom = now; pen.feederUntil = now; }
    pen.feederUntil += ms; this.save();
    return this.view(playerId);
  }
  /** Rename one kept bug (partner, stall, or GFR Farms). Unique across the Academy; fixedName species cannot be renamed. */
  rename(playerId, { bug, name } = {}) {
    const farmMatch = bug != null ? this.farmBugs(playerId).find((p) => idOf(p) === Number(bug)) : null;
    const pen = (bug != null ? this.penOf(playerId, bug) : this.doc.pens[playerId]) || farmMatch;
    if (!pen || pen.stage !== 'creature') throw new GameError('That bug is not in your barn.', 404);
    if (BY_ID[pen.species]?.fixedName) throw new GameError('That name is set in stone.', 409);
    const clean = String(name ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().replace(/\s+/g, ' ');
    if (clean.length < 1 || clean.length > 24) throw new GameError('Pick a nickname from 1 to 24 characters.', 400);
    const key = clean.toLowerCase(), oldKey = String(pen.name || '').toLowerCase();
    if (key !== oldKey && this.doc.names[key]) throw new GameError('Another bug in the Academy already answers to that name.', 409);
    const nextName = givenName(pen.species, clean);
    const names = { ...this.doc.names };
    if (oldKey && names[oldKey] === playerId) delete names[oldKey];
    names[key] = playerId;
    const next = { ...pen, name: nextName };
    if (farmMatch) {
      const same = (other) => idOf(other) === idOf(pen);
      this.commitDoc({ names, farm: { ...this.doc.farm, [playerId]: this.farmBugs(playerId).map((other) => (same(other) ? next : other)) } });
    } else {
      this.commitDoc({ names, ...this.slot(playerId, next) });
    }
    return { ok: true, bug: idOf(next), name: nextName };
  }
  forget(playerId) { // account deleted: the barn goes with it; its name stays retired so it's never reused
    // A former miner can still have a camp receipt or fossil cooldown after emptying the Barn.
    const changes = {};
    for (const key of ['pens', 'bench', 'farm', 'stalls', 'graves', 'dex', 'bounty', 'parties', 'chimera', 'tailings', 'valleyReceipts', 'shaftOfferings', 'shaftRescues', 'guideDuty']) {
      if (!Object.hasOwn(this.doc[key] || {}, playerId)) continue;
      changes[key] = { ...this.doc[key] };
      delete changes[key][playerId];
    }
    if (Object.keys(changes).length) this.commitDoc(changes);
    this.seenAt.delete(playerId);
  }
}
function moodWord(n) {
  const low = Math.min(n.hunger, n.mood);
  if (low >= 70) return 'thriving';
  if (low >= 40) return 'content';
  if (low >= 15) return n.hunger === low ? 'peckish' : 'bored';
  return 'sulking';
}
