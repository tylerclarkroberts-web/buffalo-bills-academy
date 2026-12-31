// Slots engagement bundle (play money only; no dark patterns, no faked odds):
//   1. Daily free spin + streak bonus (America/Denver calendar day, anti-Sybil, idempotent, concurrency-safe)
//   2. Big-hit Slack posts to the Academy channel (reuses SlackClient, rate-limited per player + globally)
//   3. Rare symbol collections with cosmetic title/badge rewards (no cash)
//   4. Weekly slots leaderboard ranked by biggest single-spin multiplier (resets Monday 00:00 America/Denver)
//   5. Rare secret symbol (~1 per 400 paid spins, $25 fixed play-money prize, collection entry + celebration)
import { GameError } from '../engine/game.js';
import { isPasswordGreenhorn } from '../greenhorn.js';
import { cents } from '../accounts.js';
import { DEFAULT_ACADEMY_CHANNEL, DEFAULT_PUBLIC_URL } from '../wanted.js';
import { isBotPlayerId, SLACK_ALLOWED_POSTS } from '../slack.js';
import crypto from 'node:crypto';
const cryptoRng = (n) => crypto.randomInt(n);

/** Feature gate for the entire slots engagement bundle. Safe to ship on; kill-switchable via env SLOTS_ENGAGEMENT_LIVE=0. */
export const SLOTS_ENGAGEMENT_LIVE = true;

export const MACHINES = {
  'tootin-weenies': { id: 'tootin-weenies', name: "Three Lil' Squatches", short: 'Squatches', path: '/slots/tootin-weenies' },
  'hobbit-hole': { id: 'hobbit-hole', name: 'The Hobbit Hole', short: 'Hobbit Hole', path: '/slots/hobbit-hole' },
  'kyle-the-lamanite': { id: 'kyle-the-lamanite', name: 'Kyle the Lamanite', short: 'Kyle', path: '/slots/kyle-the-lamanite' },
};

/** Daily free spin effective bet ($) by consecutive America/Denver day streak. */
export const DAILY_STREAK_TIERS = [
  { minDay: 1, bet: 1, label: 'Days 1–2' },
  { minDay: 3, bet: 2, label: 'Days 3–4' },
  { minDay: 5, bet: 3, label: 'Days 5–6' },
  { minDay: 7, bet: 5, label: 'Day 7+' },
];

export function streakBetFor(streakDay) {
  let bet = DAILY_STREAK_TIERS[0].bet;
  for (const tier of DAILY_STREAK_TIERS) {
    if (streakDay >= tier.minDay) bet = tier.bet;
  }
  return bet;
}

/** Slack auto-post thresholds for big slot hits. */
export const SLACK_POST_THRESHOLDS = {
  bigWinX: 25,
  bigWinMinCash: 50,
  bonusWinX: 15,
  bonusMinCash: 25,
  alwaysPostJackpot: true,
  alwaysPostSecret: true,
};

/** Slack auto-post rate limits so the Academy channel is never spammed. */
export const SLACK_RATE_LIMITS = {
  playerCooldownMs: 10 * 60 * 1000, // max 1 post per player per 10 minutes
  globalGapMs: 2 * 60 * 1000,       // at least 2 minutes between any two slot posts
  globalWindowMs: 60 * 60 * 1000,   // rolling 1-hour window
  globalMaxPosts: 6,                // max 6 slot posts per hour globally
};

/**
 * Rare secret symbol probability and prize:
 * - 1 in 400 paid spins (0.25% per spin) -> ~1 hit per week for an active player (~400 spins/week).
 * - Fixed $25 play-money prize (independent of bet size so high-stakes bets cannot amplify it).
 * - EV = $25 / 400 = $0.0625/spin (~$25/week at 400 spins/week).
 */
export const SECRET_SYMBOL_ODDS = 400;
export const SECRET_SYMBOL_PRIZE = 25;

export const SECRET_SYMBOLS = {
  'tootin-weenies': {
    id: 'golden_rat',
    name: 'The Gilded Rat',
    desc: 'A solid-gold King Rat spotted roughly once a week.',
    prize: SECRET_SYMBOL_PRIZE,
    machine: 'tootin-weenies',
  },
  'hobbit-hole': {
    id: 'lease_waiver',
    name: 'The Free Lease',
    desc: 'The landlord tore up the rent check. A mythical basement find.',
    prize: SECRET_SYMBOL_PRIZE,
    machine: 'hobbit-hole',
  },
  'kyle-the-lamanite': {
    id: 'golden_cimeter',
    name: 'The Golden Cimeter',
    desc: 'A legendary blade uncovered by the sea. Spotted roughly once a week.',
    prize: SECRET_SYMBOL_PRIZE,
    machine: 'kyle-the-lamanite',
  },
};

export const COLLECTION_SETS = [
  {
    id: 'squatches',
    name: "Three Lil' Squatches",
    machine: 'tootin-weenies',
    symbols: ['boulder', 'bramble', 'W', 'S', 'G'],
    reward: { id: 'king_rats_landlord', title: "King Rat's Landlord", badge: '👑' },
  },
  {
    id: 'hobbit-hole',
    name: 'The Hobbit Hole',
    machine: 'hobbit-hole',
    symbols: ['great_parking', 'creepy_roommate', 'french_toast', 'bunk_bed', 'door_tie'],
    reward: { id: 'five_in_a_bed_legend', title: 'Five-in-a-Bed Legend', badge: '🛏️' },
  },
  {
    id: 'kyle-the-lamanite',
    name: 'Kyle the Lamanite',
    machine: 'kyle-the-lamanite',
    symbols: ['kyle_shades', 'kyle_buzz', 'kyle_wild', 'kyle_rebuke', 'kyle_coin'],
    reward: { id: 'chief_lamanite', title: 'Chief Lamanite', badge: '🏹' },
  },
  {
    id: 'secrets',
    name: 'Parlor Myths',
    machine: 'any',
    symbols: ['golden_rat', 'lease_waiver', 'golden_cimeter'],
    reward: { id: 'parlor_myth', title: 'Parlor Myth', badge: '✦' },
  },
];

export const COLLECTION_META = {
  boulder: { id: 'boulder', name: 'Boulder', machine: 'tootin-weenies' },
  bramble: { id: 'bramble', name: 'Bramble', machine: 'tootin-weenies' },
  W: { id: 'W', name: 'Wild Squatch', machine: 'tootin-weenies' },
  S: { id: 'S', name: 'Mansion Deed', machine: 'tootin-weenies' },
  G: { id: 'G', name: 'Golden Acorn', machine: 'tootin-weenies' },
  great_parking: { id: 'great_parking', name: 'Great Parking', machine: 'hobbit-hole' },
  creepy_roommate: { id: 'creepy_roommate', name: 'Creepy Roommate', machine: 'hobbit-hole' },
  french_toast: { id: 'french_toast', name: 'French Toast', machine: 'hobbit-hole' },
  bunk_bed: { id: 'bunk_bed', name: 'Bunk Bed Wild', machine: 'hobbit-hole' },
  door_tie: { id: 'door_tie', name: 'Door Tie', machine: 'hobbit-hole' },
  kyle_shades: { id: 'kyle_shades', name: 'Red-Shades Kyle', machine: 'kyle-the-lamanite' },
  kyle_buzz: { id: 'kyle_buzz', name: "Murmurin' Kyle", machine: 'kyle-the-lamanite' },
  kyle_wild: { id: 'kyle_wild', name: 'Wild-Eyed Kyle', machine: 'kyle-the-lamanite' },
  kyle_rebuke: { id: 'kyle_rebuke', name: 'The Rebuke', machine: 'kyle-the-lamanite' },
  kyle_coin: { id: 'kyle_coin', name: 'Upside-Down Kyle', machine: 'kyle-the-lamanite' },
  golden_rat: { id: 'golden_rat', name: 'The Gilded Rat', machine: 'tootin-weenies', secret: true },
  lease_waiver: { id: 'lease_waiver', name: 'The Free Lease', machine: 'hobbit-hole', secret: true },
  golden_cimeter: { id: 'golden_cimeter', name: 'The Golden Cimeter', machine: 'kyle-the-lamanite', secret: true },
};

const COLLECTIBLE_SET = new Set(Object.keys(COLLECTION_META));
const REWARD_BY_ID = Object.fromEntries(COLLECTION_SETS.map((s) => [s.reward.id, s.reward]));

const DENVER_DAY_FMT = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit' });
const DENVER_DOW_FMT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', weekday: 'short' });
const DENVER_PARTS_FMT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/Denver',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
});
const DOW_INDEX = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 };

/** YYYY-MM-DD in America/Denver. */
export function denverDay(ms) {
  return DENVER_DAY_FMT.format(ms);
}

/** Shift a YYYY-MM-DD calendar string by deltaDays (DST-safe via UTC noon). */
export function shiftDay(dayStr, deltaDays) {
  const [y, m, d] = dayStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0) + deltaDays * 86400e3);
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function denverPrevDay(dayStr) {
  return shiftDay(dayStr, -1);
}

/** YYYY-MM-DD of the Monday that started the current America/Denver week (Monday 00:00 reset). */
export function denverWeekKey(ms) {
  const day = denverDay(ms);
  const dow = DOW_INDEX[DENVER_DOW_FMT.format(ms)] ?? 0;
  return shiftDay(day, -dow);
}

/** Convert a wall-clock YYYY-MM-DD 00:00:00 in America/Denver to UTC epoch ms (DST-safe). */
export function denverMidnightMs(dayStr) {
  const [y, m, d] = dayStr.split('-').map(Number);
  // Start with MST (UTC-7) guess and refine once using actual Denver wall-clock parts.
  let guess = Date.UTC(y, m - 1, d, 7, 0, 0);
  for (let i = 0; i < 2; i++) {
    const parts = Object.fromEntries(DENVER_PARTS_FMT.formatToParts(guess).map((p) => [p.type, p.value]));
    const wallAsUtc = Date.UTC(
      Number(parts.year), Number(parts.month) - 1, Number(parts.day),
      Number(parts.hour), Number(parts.minute), Number(parts.second),
    );
    const targetAsUtc = Date.UTC(y, m - 1, d, 0, 0, 0);
    const diff = targetAsUtc - wallAsUtc;
    if (diff === 0) break;
    guess += diff;
  }
  return guess;
}

/** Next Monday 00:00 America/Denver in epoch ms. */
export function nextMondayDenverMs(ms) {
  const monday = denverWeekKey(ms);
  const nextMonday = shiftDay(monday, 7);
  return denverMidnightMs(nextMonday);
}

export function envEngagementEnabled(env = process.env) {
  if (!SLOTS_ENGAGEMENT_LIVE) return false;
  const raw = String(env.SLOTS_ENGAGEMENT_LIVE ?? '1').trim().toLowerCase();
  return raw !== '0' && raw !== 'false' && raw !== 'off' && raw !== 'no';
}

function fmtMoney(n) {
  const v = Number(n) || 0;
  return `$${v.toLocaleString('en-US', { minimumFractionDigits: v % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
}

function isRealPlayer(p) {
  if (!p || !p.id) return false;
  if (p.hidden || p.kind === 'guest' || isBotPlayerId(p.id)) return false;
  return true;
}

const FEATURE_LABELS = {
  toot: 'The Great Toot',
  stash: 'Acorn Stash',
  free: 'Mansion Upgrade Free Spins',
  cheapRent: 'Cheap Rent Free Spins',
  fiveInOneBed: '5 People in One Bed',
  wildCharge: 'Wild-Eyed Kyle Charge',
  rebukeMystery: 'Rebuke! Mystery Transform',
  hoardPick: 'Lamanite Hoard Pick Bonus',
  holdSpin: 'Upside-Down Kyle Hold & Spin',
  freeSpins: 'The Great Rebuke Free Spins',
};

export class SlotsEngagement {
  constructor({
    store,
    now,
    rng = cryptoRng,
    slackClient = null,
    channel = null,
    publicUrl = DEFAULT_PUBLIC_URL,
    env = process.env,
    enabled,
    forceSecret = false,
  }) {
    this.store = store;
    this.now = now;
    this.rng = rng;
    this.slackClient = slackClient;
    this.channel = String(channel || env?.SLACK_ACADEMY_CHANNEL || DEFAULT_ACADEMY_CHANNEL).trim() || DEFAULT_ACADEMY_CHANNEL;
    this.publicUrl = String(publicUrl || DEFAULT_PUBLIC_URL).replace(/\/$/, '');
    this.enabled = enabled !== undefined ? !!enabled : envEngagementEnabled(env);
    this.forceSecret = forceSecret === true ? 'on' : (forceSecret === 'on' || forceSecret === 'off') ? forceSecret : null; // dev/test only, never in production
    this.claiming = new Set(); // synchronous per-player lock against concurrent daily-spin double-credit

    this.doc = store.loadDoc('slots-engagement', {
      players: {},
      leaderboard: { week: null, entries: {}, lastWeek: null },
      slack: { playerLastAt: {}, recentPosts: [] },
    });
    this.doc.players ||= {};
    this.doc.leaderboard ||= { week: null, entries: {}, lastWeek: null };
    this.doc.leaderboard.entries ||= {};
    this.doc.slack ||= { playerLastAt: {}, recentPosts: [] };
    this.doc.slack.playerLastAt ||= {};
    this.doc.slack.recentPosts ||= [];
  }

  save() {
    this.store.saveDoc('slots-engagement', this.doc);
  }

  forget(pid) {
    delete this.doc.players[pid];
    if (this.doc.leaderboard?.entries) delete this.doc.leaderboard.entries[pid];
    if (this.doc.slack?.playerLastAt) delete this.doc.slack.playerLastAt[pid];
    this.claiming.delete(pid);
    this.save();
  }

  rec(pid) {
    const r = (this.doc.players[pid] ||= {
      daily: { lastDay: null, streak: 0, lastAt: 0, totalClaimed: 0 },
      collections: {},
      unlockedTitles: [],
      equippedTitle: null,
    });
    r.daily ||= { lastDay: null, streak: 0, lastAt: 0, totalClaimed: 0 };
    r.collections ||= {};
    r.unlockedTitles ||= [];
    if (r.equippedTitle === undefined) r.equippedTitle = null;
    return r;
  }

  /** Rotate the weekly leaderboard if America/Denver has crossed Monday 00:00. */
  ensureLeaderboardWeek(t = this.now()) {
    const week = denverWeekKey(t);
    const lb = this.doc.leaderboard;
    if (lb.week === week) return false;
    if (lb.week && lb.entries && Object.keys(lb.entries).length > 0) {
      const sorted = this.sortedEntries(lb.entries);
      lb.lastWeek = {
        week: lb.week,
        top: sorted.slice(0, 3),
      };
    }
    lb.week = week;
    lb.entries = {};
    return true;
  }

  sortedEntries(entries) {
    return Object.values(entries || {}).sort((a, b) =>
      (b.bestX - a.bestX) || (b.bestWin - a.bestWin) || ((a.at || 0) - (b.at || 0)),
    );
  }

  equippedRewardFor(pid) {
    const r = this.doc.players[pid];
    if (!r?.equippedTitle) return null;
    return REWARD_BY_ID[r.equippedTitle] || null;
  }

  /** Check whether a player may claim daily free spins (anti-Sybil: blocks guests, bots, and password greenhorns). */
  dailyEligibility(player, t = this.now()) {
    if (!this.enabled) return { eligible: false, reason: 'Slots engagement features are currently paused.' };
    if (!isRealPlayer(player)) return { eligible: false, reason: 'Sign in with a full account to claim daily free spins.' };
    if (isPasswordGreenhorn(player, t)) {
      return {
        eligible: false,
        reason: 'Fresh password accounts need 3 mine shifts and 24 hours in the Academy (or Google sign-in) before claiming daily free spins.',
      };
    }
    return { eligible: true, reason: null };
  }

  dailyStatus(player, t = this.now()) {
    const today = denverDay(t);
    const yesterday = denverPrevDay(today);
    const r = this.rec(player.id);
    const { eligible, reason } = this.dailyEligibility(player, t);
    const claimedToday = r.daily.lastDay === today;
    // Active streak is preserved if they claimed today or yesterday; otherwise it resets to 0 until next claim.
    const activeStreak = claimedToday || r.daily.lastDay === yesterday ? (r.daily.streak || 0) : 0;
    const nextStreak = claimedToday ? activeStreak : activeStreak + 1;
    const effectiveBet = streakBetFor(nextStreak);
    const tomorrowStreak = claimedToday ? activeStreak + 1 : nextStreak + 1;
    return {
      available: eligible && !claimedToday,
      claimedToday,
      eligible,
      reason,
      today,
      streak: activeStreak,
      nextStreak,
      effectiveBet,
      tomorrowBet: streakBetFor(tomorrowStreak),
      lastDay: r.daily.lastDay,
      totalClaimed: r.daily.totalClaimed || 0,
      tiers: DAILY_STREAK_TIERS,
      resetsAt: denverMidnightMs(shiftDay(today, 1)),
    };
  }

  /**
   * Claim today's daily free spin on the chosen machine.
   * Server-authoritative, idempotent, and concurrency-safe:
   * - Acquires synchronous per-player lock
   * - Persists claimed state to disk BEFORE running/crediting the spin
   */
  claimDailySpin(player, machine, runFreeSpin) {
    if (!this.enabled) throw new GameError('Daily free spins are currently off.', 403);
    if (!MACHINES[machine]) throw new GameError('Pick a valid slot machine.', 400);
    const t = this.now();
    const elig = this.dailyEligibility(player, t);
    if (!elig.eligible) throw new GameError(elig.reason, 403);
    if (this.claiming.has(player.id)) {
      throw Object.assign(new GameError('Your daily free spin is already being claimed.', 409), { code: 'daily_spin_in_progress' });
    }

    const r = this.rec(player.id);
    const today = denverDay(t);
    if (r.daily.lastDay === today) {
      throw Object.assign(new GameError('You already claimed today’s free spin. Come back tomorrow!', 409), { code: 'daily_spin_claimed' });
    }

    this.claiming.add(player.id);
    const prevDaily = { ...r.daily };
    let credited = false;
    try {
      const newStreak = r.daily.lastDay === denverPrevDay(today) ? (r.daily.streak || 0) + 1 : 1;
      const effectiveBet = streakBetFor(newStreak);
      // Mark claimed on disk BEFORE moving any money so crashes or concurrent requests can never double-credit.
      r.daily.lastDay = today;
      r.daily.streak = newStreak;
      r.daily.lastAt = t;
      r.daily.totalClaimed = (r.daily.totalClaimed || 0) + 1;
      this.save();

      const out = runFreeSpin(effectiveBet, { streak: newStreak, day: today });
      credited = true;
      return {
        ...out,
        dailyFree: {
          day: today,
          streak: newStreak,
          effectiveBet,
        },
      };
    } catch (err) {
      if (!credited) {
        r.daily = prevDaily;
        this.save();
      }
      throw err;
    } finally {
      this.claiming.delete(player.id);
    }
  }

  /** Roll for the rare secret symbol on a paid spin (~1/400 spins, $25 fixed play-money prize). */
  rollSecretSymbol(machine, { paid = true } = {}) {
    if (!this.enabled || !paid) return null;
    const spec = SECRET_SYMBOLS[machine];
    if (!spec) return null;
    if (this.forceSecret === 'off') return null;
    if (this.forceSecret !== 'on' && this.rng(SECRET_SYMBOL_ODDS) !== 0) return null;
    return { ...spec, cell: this.rng(15) };
  }

  /** Record a completed spin into collections, weekly leaderboard, and Slack big-hit alerts. */
  recordSpin(player, {
    machine,
    bet,
    win,
    x,
    grid = [],
    finalGrid = null,
    feature = null,
    progressiveWin = null,
    secretSymbol = null,
    freeSpin = false,
  }) {
    if (!this.enabled) return null;
    const t = this.now();
    const r = this.rec(player.id);
    const seen = new Set();
    for (const s of grid || []) if (COLLECTIBLE_SET.has(s)) seen.add(s);
    for (const s of finalGrid || []) if (COLLECTIBLE_SET.has(s)) seen.add(s);
    if (secretSymbol?.id && COLLECTIBLE_SET.has(secretSymbol.id)) seen.add(secretSymbol.id);

    const newFinds = [];
    for (const sym of seen) {
      const prev = r.collections[sym];
      if (!prev) {
        r.collections[sym] = { count: 1, firstAt: t };
        newFinds.push({ id: sym, ...COLLECTION_META[sym] });
      } else {
        prev.count = (prev.count || 0) + 1;
      }
    }

    const newTitles = [];
    for (const set of COLLECTION_SETS) {
      if (r.unlockedTitles.includes(set.reward.id)) continue;
      if (set.symbols.every((s) => !!r.collections[s])) {
        r.unlockedTitles.push(set.reward.id);
        if (!r.equippedTitle) r.equippedTitle = set.reward.id;
        newTitles.push(set.reward);
      }
    }

    // Weekly leaderboard (resets Monday 00:00 America/Denver)
    this.ensureLeaderboardWeek(t);
    const roundedX = Math.round((Number(x) || 0) * 100) / 100;
    const roundedWin = cents(Number(win) || 0);
    if (isRealPlayer(player) && !isPasswordGreenhorn(player, t)) {
      const entries = this.doc.leaderboard.entries;
      const cur = entries[player.id] || {
        playerId: player.id,
        name: player.name,
        bestX: 0,
        bestWin: 0,
        bestBet: 0,
        machine,
        feature: null,
        bonusHits: 0,
        spins: 0,
        at: t,
      };
      cur.name = player.name;
      cur.spins = (cur.spins || 0) + 1;
      if (feature) cur.bonusHits = (cur.bonusHits || 0) + 1;
      if (roundedX > cur.bestX || (roundedX === cur.bestX && roundedWin > cur.bestWin)) {
        cur.bestX = roundedX;
        cur.bestWin = roundedWin;
        cur.bestBet = Number(bet) || 0;
        cur.machine = machine;
        cur.feature = feature || (progressiveWin ? `${progressiveWin.tier} jackpot` : secretSymbol ? secretSymbol.name : null);
        cur.at = t;
      }
      if (cur.bestX > 0) entries[player.id] = cur;
    }

    // Slack big-hit post (non-blocking, rate-limited)
    const slackPosted = this.maybePostSlack(player, {
      machine,
      bet,
      win: roundedWin,
      x: roundedX,
      feature,
      progressiveWin,
      secretSymbol,
      freeSpin,
      t,
    });

    this.save();

    return {
      newFinds,
      newTitles,
      slackPosted,
      daily: this.dailyStatus(player, t),
      equippedTitle: this.equippedRewardFor(player.id),
    };
  }

  shouldPostSlack({ win, x, feature, progressiveWin, secretSymbol }) {
    if (SLACK_POST_THRESHOLDS.alwaysPostJackpot && progressiveWin) return 'jackpot';
    if (SLACK_POST_THRESHOLDS.alwaysPostSecret && secretSymbol) return 'secret';
    if (feature && x >= SLACK_POST_THRESHOLDS.bonusWinX && win >= SLACK_POST_THRESHOLDS.bonusMinCash) return 'bonus';
    if (x >= SLACK_POST_THRESHOLDS.bigWinX && win >= SLACK_POST_THRESHOLDS.bigWinMinCash) return 'big_win';
    return null;
  }

  maybePostSlack(player, { machine, bet, win, x, feature, progressiveWin, secretSymbol, freeSpin, t }) {
    if (!SLACK_ALLOWED_POSTS.has('slots')) return false;
    if (!this.enabled || !this.slackClient) return false;
    if (!isRealPlayer(player) || isPasswordGreenhorn(player, t)) return false;

    const kind = this.shouldPostSlack({ win, x, feature, progressiveWin, secretSymbol });
    if (!kind) return false;

    // Rate limits: per-player cooldown + global gap + global hourly cap
    const sl = this.doc.slack;
    const playerLast = sl.playerLastAt[player.id] || 0;
    if (t - playerLast < SLACK_RATE_LIMITS.playerCooldownMs) return false;

    sl.recentPosts = (sl.recentPosts || []).filter((ts) => t - ts < SLACK_RATE_LIMITS.globalWindowMs);
    if (sl.recentPosts.length >= SLACK_RATE_LIMITS.globalMaxPosts) return false;
    const lastGlobal = sl.recentPosts[sl.recentPosts.length - 1] || 0;
    if (lastGlobal && t - lastGlobal < SLACK_RATE_LIMITS.globalGapMs) return false;

    sl.playerLastAt[player.id] = t;
    sl.recentPosts.push(t);

    const mInfo = MACHINES[machine] || { name: machine, path: '/slots' };
    const url = `${this.publicUrl}${mInfo.path}`;
    let headline;
    if (kind === 'jackpot') {
      headline = `🎰 *${player.name}* just hit the *${progressiveWin.tier.toUpperCase()} PROGRESSIVE JACKPOT* (${fmtMoney(progressiveWin.amount)}) on *${mInfo.name}*!`;
    } else if (kind === 'secret') {
      headline = `✦ *${player.name}* spotted the ultra-rare *${secretSymbol.name}* on *${mInfo.name}* (+${fmtMoney(secretSymbol.prize)}${win > secretSymbol.prize ? `, ${fmtMoney(win)} total` : ''})!`;
    } else if (kind === 'bonus') {
      const fName = FEATURE_LABELS[feature] || feature;
      headline = `🎰 *${player.name}* triggered *${fName}* on *${mInfo.name}* and banked *${fmtMoney(win)}* (${x}×${freeSpin ? ' on a daily free spin' : ` on a ${fmtMoney(bet)} spin`})!`;
    } else {
      headline = `🎰 *${player.name}* smashed a *${x}×* hit for *${fmtMoney(win)}* on *${mInfo.name}*${freeSpin ? ' (daily free spin!)' : ` (${fmtMoney(bet)} bet)`}!`;
    }
    const text = `${headline} <${url}|Play Slots>`;

    // Fire and forget: Slack errors must never affect game settlement.
    Promise.resolve(this.slackClient.postChannel(this.channel, { text })).catch((err) => {
      console.error('[slots-slack] post failed:', err?.message || err);
    });
    return true;
  }

  collectionsView(player) {
    const r = this.rec(player.id);
    const sets = COLLECTION_SETS.map((set) => {
      const items = set.symbols.map((sym) => {
        const found = r.collections[sym] || null;
        return {
          ...COLLECTION_META[sym],
          found: !!found,
          count: found?.count || 0,
          firstAt: found?.firstAt || null,
        };
      });
      const collected = items.filter((i) => i.found).length;
      return {
        id: set.id,
        name: set.name,
        machine: set.machine,
        collected,
        total: items.length,
        completed: collected === items.length,
        reward: set.reward,
        items,
      };
    });
    const totalCollected = sets.reduce((acc, s) => acc + s.collected, 0);
    const totalItems = sets.reduce((acc, s) => acc + s.total, 0);
    return {
      sets,
      totalCollected,
      totalItems,
      unlockedTitles: r.unlockedTitles.map((id) => REWARD_BY_ID[id]).filter(Boolean),
      equippedTitle: this.equippedRewardFor(player.id),
    };
  }

  setTitle(player, titleId) {
    if (!this.enabled) throw new GameError('Slots engagement features are currently paused.', 403);
    const r = this.rec(player.id);
    if (!titleId) {
      r.equippedTitle = null;
      this.save();
      return { equippedTitle: null };
    }
    if (!r.unlockedTitles.includes(titleId)) {
      throw new GameError('Finish that collection set to unlock its title.', 403);
    }
    r.equippedTitle = titleId;
    this.save();
    return { equippedTitle: this.equippedRewardFor(player.id) };
  }

  leaderboardView(player, t = this.now()) {
    const rotated = this.ensureLeaderboardWeek(t);
    if (rotated) this.save();
    const sorted = this.sortedEntries(this.doc.leaderboard.entries).map((e, idx) => ({
      rank: idx + 1,
      playerId: e.playerId,
      name: e.name,
      title: this.equippedRewardFor(e.playerId),
      bestX: e.bestX,
      bestWin: e.bestWin,
      machine: e.machine,
      machineShort: MACHINES[e.machine]?.short || e.machine,
      feature: e.feature,
      bonusHits: e.bonusHits || 0,
      spins: e.spins || 0,
      at: e.at,
    }));
    const me = sorted.find((e) => e.playerId === player.id) || null;
    const lastWeek = this.doc.leaderboard.lastWeek
      ? {
          week: this.doc.leaderboard.lastWeek.week,
          top: (this.doc.leaderboard.lastWeek.top || []).map((e, idx) => ({
            rank: idx + 1,
            name: e.name,
            bestX: e.bestX,
            bestWin: e.bestWin,
            machineShort: MACHINES[e.machine]?.short || e.machine,
          })),
        }
      : null;
    return {
      week: this.doc.leaderboard.week,
      resetsAt: nextMondayDenverMs(t),
      metric: 'bestX',
      top: sorted.slice(0, 8),
      me,
      totalPlayers: sorted.length,
      lastWeek,
    };
  }

  /** Compact engagement summary attached to each slot machine's /view response. */
  machineView(player, t = this.now()) {
    if (!this.enabled) return { enabled: false };
    const col = this.collectionsView(player);
    const lb = this.leaderboardView(player, t);
    return {
      enabled: true,
      daily: this.dailyStatus(player, t),
      collections: {
        totalCollected: col.totalCollected,
        totalItems: col.totalItems,
        unlockedCount: col.unlockedTitles.length,
      },
      equippedTitle: col.equippedTitle,
      leaderboard: {
        week: lb.week,
        resetsAt: lb.resetsAt,
        myRank: lb.me?.rank || null,
        myBestX: lb.me?.bestX || 0,
        leader: lb.top[0] ? { name: lb.top[0].name, bestX: lb.top[0].bestX } : null,
      },
    };
  }

  /** Full engagement view for GET /api/slots/engagement. */
  fullView(player, t = this.now()) {
    if (!this.enabled) return { enabled: false };
    return {
      enabled: true,
      daily: this.dailyStatus(player, t),
      collections: this.collectionsView(player),
      leaderboard: this.leaderboardView(player, t),
      serverNow: t,
    };
  }
}
