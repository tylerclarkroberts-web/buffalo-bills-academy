// Daily poker promptness streak bonus + Promptness Wheel.
// For every consecutive America/Denver calendar day a human player is actively seated in
// strictly more than 5 human Texas Hold'em poker games (>= 6) and had no wanted poster
// put up that day (and does not still have an active wanted poster at settlement):
//   Day 1: $10
//   Day 2: $20
//   Day 3: $40
//   Day 4: $69
//   Day 5+: 1 Promptness Wheel spin (persisted until claimed; $69 min cash up to $10,000 at 0.001%,
//           varied cash prizes, good tobacco products, mid-tier General Store items, and 4 rare
//           wheel-exclusive snail species — ~$130 expected value per spin).
//
// MONEY SAFETY:
//   - Persisted atomically in /data/promptness-bonus.json.
//   - First boot initializes currentDay without settling any prior day (zero retroactive payouts).
//   - Cash payouts write a pending row BEFORE accounts.change(), and check player.txns for the
//     unique day/spin tag so restarts or repeated ticks can never double-pay.
//   - Wheel spins lock synchronously per player and mark spunAt on disk BEFORE granting prizes,
//     preventing concurrent double-claims.
//   - Bots and hidden accounts are never paid.
import crypto from 'node:crypto';
import { cents } from './accounts.js';
import { GameError } from './engine/game.js';
import { isBotPlayerId, tableHasBots } from './slack.js';
import { ITEM } from './catalog/index.js';
import { BUG_BY_ID } from './engine/bugs.js';

export const PROMPTNESS_DOC = 'promptness-bonus';
export const PROMPTNESS_TYPE = 'promptness-bonus';
export const PROMPTNESS_TZ = 'America/Denver';
export const MIN_POKER_GAMES = 6; // strictly > 5 active poker games
export const WHEEL_START_DAY = 5;
export const CASH_LADDER = Object.freeze([10, 20, 40, 69]);
export const DUPLICATE_ITEM_FALLBACK_CASH = 130;
export const WHEEL_TOTAL_WEIGHT = 100_000;
const KEEP_HISTORY_DAYS = 30;
const MAX_SPIN_HISTORY = 25;

// Exact 100,000-weight prize table:
//   - 92.000% varied cash prizes ($69 min up to $10,000 at exact 1/100,000 = 0.001%)
//   -  3.000% tobacco products from server/catalog/tobacco.js
//   -  3.000% mid-tier items from server/catalog/*
//   -  2.000% wheel-exclusive rare snails ("occosnails", 0.5% each)
// Overall EV (cash + catalog item value) ≈ $129.84 (~$130), Conditional cash EV ≈ $112.38.
export const WHEEL_PRIZES = Object.freeze([
  // Cash prizes (92,000 / 100,000 = 92.000%)
  { id: 'cash-69',    kind: 'cash', amount: 69,    label: '$69',     short: '$69',    tier: 'common',   weight: 24000, slice: 'cash-69' },
  { id: 'cash-77',    kind: 'cash', amount: 77,    label: '$77',     short: '$77',    tier: 'common',   weight: 16500, slice: 'cash-low' },
  { id: 'cash-88',    kind: 'cash', amount: 88,    label: '$88',     short: '$88',    tier: 'common',   weight: 12500, slice: 'cash-low' },
  { id: 'cash-96',    kind: 'cash', amount: 96,    label: '$96',     short: '$96',    tier: 'common',   weight: 9500,  slice: 'cash-low' },
  { id: 'cash-105',   kind: 'cash', amount: 105,   label: '$105',    short: '$105',   tier: 'common',   weight: 7500,  slice: 'cash-mid' },
  { id: 'cash-120',   kind: 'cash', amount: 120,   label: '$120',    short: '$120',   tier: 'common',   weight: 5800,  slice: 'cash-mid' },
  { id: 'cash-142',   kind: 'cash', amount: 142,   label: '$142',    short: '$142',   tier: 'uncommon', weight: 4200,  slice: 'cash-mid' },
  { id: 'cash-169',   kind: 'cash', amount: 169,   label: '$169',    short: '$169',   tier: 'uncommon', weight: 3900,  slice: 'cash-169' },
  { id: 'cash-200',   kind: 'cash', amount: 200,   label: '$200',    short: '$200',   tier: 'uncommon', weight: 3000,  slice: 'cash-high' },
  { id: 'cash-250',   kind: 'cash', amount: 250,   label: '$250',    short: '$250',   tier: 'uncommon', weight: 2100,  slice: 'cash-high' },
  { id: 'cash-320',   kind: 'cash', amount: 320,   label: '$320',    short: '$320',   tier: 'rare',     weight: 1200,  slice: 'cash-high' },
  { id: 'cash-420',   kind: 'cash', amount: 420,   label: '$420',    short: '$420',   tier: 'rare',     weight: 750,   slice: 'cash-big' },
  { id: 'cash-500',   kind: 'cash', amount: 500,   label: '$500',    short: '$500',   tier: 'rare',     weight: 500,   slice: 'cash-big' },
  { id: 'cash-750',   kind: 'cash', amount: 750,   label: '$750',    short: '$750',   tier: 'epic',     weight: 300,   slice: 'cash-big' },
  { id: 'cash-1000',  kind: 'cash', amount: 1000,  label: '$1,000',  short: '$1K',    tier: 'epic',     weight: 180,   slice: 'cash-mega' },
  { id: 'cash-2500',  kind: 'cash', amount: 2500,  label: '$2,500',  short: '$2.5K',  tier: 'epic',     weight: 69,    slice: 'cash-mega' },
  { id: 'cash-10000', kind: 'cash', amount: 10000, label: '$10,000', short: '$10K',   tier: 'jackpot',  weight: 1,     slice: 'jackpot' },

  // Tobacco products (3,000 / 100,000 = 3.000%)
  { id: 'tob-cheroot',   kind: 'tobacco', itemId: 'tob-cheroot',   value: 350,  label: 'Cheroot',       short: 'Tobacco', tier: 'uncommon', weight: 1200, slice: 'tobacco' },
  { id: 'tob-cigarillo', kind: 'tobacco', itemId: 'tob-cigarillo', value: 500,  label: 'Cigarillo',     short: 'Tobacco', tier: 'uncommon', weight: 900,  slice: 'tobacco' },
  { id: 'tob-corncob',   kind: 'tobacco', itemId: 'tob-corncob',   value: 650,  label: 'Corncob Pipe',  short: 'Tobacco', tier: 'rare',     weight: 600,  slice: 'tobacco' },
  { id: 'tob-briar',     kind: 'tobacco', itemId: 'tob-briar',     value: 1000, label: 'Briar Pipe',    short: 'Tobacco', tier: 'epic',     weight: 300,  slice: 'tobacco' },

  // Mid-tier General Store items (3,000 / 100,000 = 3.000%)
  { id: 'item-pie',      kind: 'item', itemId: 'gag-pie',           value: 300, label: 'Cream Pie',            short: 'Store', tier: 'uncommon', weight: 700, slice: 'item' },
  { id: 'item-banquet',  kind: 'item', itemId: 'food-banquet',      value: 350, label: 'Bug Banquet',          short: 'Store', tier: 'uncommon', weight: 700, slice: 'item' },
  { id: 'item-vest',     kind: 'item', itemId: 'body-vest-0',       value: 300, label: "Gambler's Vest",       short: 'Store', tier: 'uncommon', weight: 600, slice: 'item' },
  { id: 'item-hat',      kind: 'item', itemId: 'hat-tengallon-tan', value: 450, label: 'Ten-Gallon Hat (Tan)', short: 'Store', tier: 'rare',     weight: 500, slice: 'item' },
  { id: 'item-shopvac',  kind: 'item', itemId: 'jar-shopvac',       value: 450, label: 'Shop-Vac Canister',    short: 'Store', tier: 'rare',     weight: 500, slice: 'item' },

  // Wheel-exclusive rare snails ("occosnails", 2,000 / 100,000 = 2.000%)
  { id: 'snail-chrysomallon', kind: 'snail', species: 'chrysomallon', label: 'Scaly-Foot Snail',         short: 'Snail ★', tier: 'rare-snail', weight: 500, slice: 'snail' },
  { id: 'snail-polymita',     kind: 'snail', species: 'polymita',     label: 'Painted Tree Snail',       short: 'Snail ★', tier: 'rare-snail', weight: 500, slice: 'snail' },
  { id: 'snail-conus',        kind: 'snail', species: 'conus',        label: 'Geography Cone Snail',     short: 'Snail ★', tier: 'rare-snail', weight: 500, slice: 'snail' },
  { id: 'snail-janthina',     kind: 'snail', species: 'janthina',     label: 'Violet Bubble-Raft Snail', short: 'Snail ★', tier: 'rare-snail', weight: 500, slice: 'snail' },
].map((p) => Object.freeze(p)));

export function wheelExpectedValue() {
  let totalW = 0, cashW = 0, cashSum = 0, itemSum = 0, jackpotW = 0;
  for (const p of WHEEL_PRIZES) {
    totalW += p.weight;
    if (p.kind === 'cash') {
      cashW += p.weight;
      cashSum += p.amount * p.weight;
      if (p.amount === 10000) jackpotW += p.weight;
    } else if (p.value) {
      itemSum += p.value * p.weight;
    }
  }
  return {
    totalWeight: totalW,
    cashConditionalEv: cents(cashSum / cashW),
    cashUnconditionalEv: cents(cashSum / totalW),
    itemCatalogEv: cents(itemSum / totalW),
    overallEv: cents((cashSum + itemSum) / totalW),
    jackpotProbability: jackpotW / totalW,
  };
}

export function rollWheelPrize(randInt = (n) => crypto.randomInt(n)) {
  const r = randInt(WHEEL_TOTAL_WEIGHT);
  let acc = 0;
  for (const prize of WHEEL_PRIZES) {
    acc += prize.weight;
    if (r < acc) return prize;
  }
  return WHEEL_PRIZES[0];
}

const DAY_FMT = new Intl.DateTimeFormat('en-CA', {
  timeZone: PROMPTNESS_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Calendar day ('YYYY-MM-DD') in America/Denver. */
export function denverDay(ms = Date.now()) {
  return DAY_FMT.format(new Date(ms));
}

/** Previous calendar day ('YYYY-MM-DD'), DST-safe via UTC noon arithmetic. */
export function prevDay(day) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(day || ''));
  if (!m) return null;
  const noonUtc = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12, 0, 0);
  const d = new Date(noonUtc - 86_400_000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

/**
 * Reward for streak day:
 *   Day 1: $10, Day 2: $20, Day 3: $40, Day 4: $69, Day 5+: Promptness Wheel spin.
 */
export function rewardForStreak(streakDay) {
  const n = Math.floor(Number(streakDay));
  if (!Number.isFinite(n) || n < 1) return { kind: 'none', amount: 0 };
  if (n <= CASH_LADDER.length) return { kind: 'cash', amount: CASH_LADDER[n - 1] };
  return { kind: 'wheel', amount: 0 };
}

/** Cash payout for days 1..4 (0 for day 5+ which awards a wheel spin instead). */
export function payoutForStreak(streakDay) {
  const r = rewardForStreak(streakDay);
  return r.kind === 'cash' ? r.amount : 0;
}

/** Count active human Texas Hold'em poker games this player is seated in (no closed, lobby, or bot tables). */
export function activePokerGameCount(tables, playerId) {
  if (!playerId || isBotPlayerId(playerId)) return 0;
  let count = 0;
  for (const t of tables || []) {
    if (!t || t.status !== 'playing') continue;
    if (tableHasBots(t)) continue;
    const seat = (t.seats || []).find((s) => s && s.playerId === playerId);
    if (!seat || seat.leaving || seat.sittingOut) continue;
    count += 1;
  }
  return count;
}

function defaultDoc() {
  return { currentDay: null, lastSettledDay: null, dailyWanted: {}, players: {}, payouts: {}, spins: {} };
}

function payoutTag(day) { return `[promptness:${day}]`; }
function spinTag(day) { return `[promptness-spin:${day}]`; }

function hasTxnWithTag(player, tag) {
  return (player?.txns || []).some((x) => x && x.type === PROMPTNESS_TYPE && String(x.note || '').includes(tag));
}

function dayAgeCutoff(anchorDay, keepDays = KEEP_HISTORY_DAYS) {
  let d = anchorDay;
  for (let i = 0; i < keepDays; i++) d = prevDay(d) || d;
  return d;
}

export class PromptnessBonus {
  constructor({ store, accounts, wanted = null, shop = null, barn = null, now = () => Date.now(), randInt = null, tickMs = 60_000, log = console } = {}) {
    this.store = store;
    this.accounts = accounts;
    this.wanted = wanted;
    this.shop = shop;
    this.barn = barn;
    this.now = now;
    this.randInt = randInt || ((n) => crypto.randomInt(n));
    this.log = log;
    this.spinning = new Set();
    this.doc = store.loadDoc(PROMPTNESS_DOC, defaultDoc());
    this.doc.dailyWanted ||= {};
    this.doc.players ||= {};
    this.doc.payouts ||= {};
    this.doc.spins ||= {};

    // First boot: initialize currentDay without paying anything retroactively.
    if (!this.doc.currentDay) {
      this.doc.currentDay = denverDay(this.now());
      this.save();
    }

    this.reconcile();

    this.timer = null;
    if (tickMs > 0) {
      this.timer = setInterval(() => {
        try { this.tick(); } catch (e) { this.log?.error?.('[promptness-bonus] tick:', e?.message || e); }
      }, tickMs);
      this.timer.unref?.();
    }
  }

  save() {
    this.store.saveDoc(PROMPTNESS_DOC, this.doc);
  }

  shutdown() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  eligible(p) {
    return !!p && !!p.id && !p.hidden && !p.bot && !isBotPlayerId(p.id);
  }

  /** Record that a wanted poster was put up for playerId on this calendar day. */
  recordWanted(playerId, at = this.now()) {
    if (!playerId || isBotPlayerId(playerId)) return;
    const day = denverDay(at);
    const list = (this.doc.dailyWanted[day] ||= []);
    if (!list.includes(playerId)) {
      list.push(playerId);
      this.save();
    }
  }

  /** True if playerId had a wanted poster put up during `day` or still has an active wanted poster. */
  hadWantedPoster(playerId, day = denverDay(this.now())) {
    if (!playerId) return false;
    if ((this.doc.dailyWanted[day] || []).includes(playerId)) return true;
    const wState = this.wanted?.state;
    if (!wState) return false;
    const rec = wState.players?.[playerId];
    if (rec?.streak === true) return true;
    if (rec?.lastAt && denverDay(rec.lastAt) === day) return true;
    for (const poster of Object.values(wState.posters || {})) {
      if (poster?.playerId === playerId && poster?.createdAt && denverDay(poster.createdAt) === day) return true;
    }
    return false;
  }

  pokerGameCount(playerId) {
    return activePokerGameCount(this.store.allTables(), playerId);
  }

  /** Finish any crash-interrupted cash payout once, never doubling. */
  reconcile() {
    let dirty = false;
    for (const [key, row] of Object.entries(this.doc.payouts || {})) {
      if (!row || row.paid) continue;
      const p = this.store.players?.[row.playerId];
      if (!this.eligible(p)) {
        row.paid = true;
        dirty = true;
        continue;
      }
      const tag = payoutTag(row.day);
      if (!hasTxnWithTag(p, tag)) {
        try {
          this.accounts.change(
            p,
            row.amount,
            PROMPTNESS_TYPE,
            `Promptness bonus: day ${row.streak} streak ${tag}`,
          );
        } catch (e) {
          this.log?.error?.('[promptness-bonus] reconcile:', e?.message || e);
          continue;
        }
      }
      row.paid = true;
      const rec = this.#ensurePlayer(row.playerId);
      if (rec.lastPaidDay !== row.day) {
        rec.lastPaidDay = row.day;
        rec.lastPaidAmount = row.amount;
        rec.totalEarned = cents((rec.totalEarned || 0) + row.amount);
      }
      this.doc.payouts[key] = row;
      dirty = true;
    }
    if (dirty) this.save();
  }

  #ensurePlayer(playerId) {
    const existing = this.doc.players[playerId];
    if (existing) {
      existing.history ||= [];
      return existing;
    }
    const rec = {
      streak: 0,
      lastQualifiedDay: null,
      lastPaidDay: null,
      lastPaidAmount: 0,
      totalEarned: 0,
      bestStreak: 0,
      spinsEarned: 0,
      spinsUsed: 0,
      history: [],
    };
    this.doc.players[playerId] = rec;
    return rec;
  }

  #payCashOnce(player, day, streak, amount, now) {
    const key = `${day}:${player.id}`;
    const existing = this.doc.payouts[key];
    if (existing?.paid) return false;
    const tag = payoutTag(day);
    if (hasTxnWithTag(player, tag)) {
      this.doc.payouts[key] = { day, playerId: player.id, streak, amount, paid: true, at: now };
      this.save();
      return false;
    }
    this.doc.payouts[key] = { day, playerId: player.id, streak, amount, paid: false, at: now };
    this.save();

    this.accounts.change(
      player,
      amount,
      PROMPTNESS_TYPE,
      `Promptness bonus: day ${streak} streak ${tag}`,
    );

    this.doc.payouts[key].paid = true;
    const rec = this.#ensurePlayer(player.id);
    rec.lastPaidDay = day;
    rec.lastPaidAmount = amount;
    rec.totalEarned = cents((rec.totalEarned || 0) + amount);
    this.save();
    return true;
  }

  #grantSpinOnce(player, day, streak, now) {
    const key = `${day}:${player.id}`;
    if (this.doc.spins[key]) return false;
    this.doc.spins[key] = {
      id: key,
      day,
      playerId: player.id,
      streak,
      grantedAt: now,
      spunAt: null,
      prize: null,
    };
    const rec = this.#ensurePlayer(player.id);
    rec.spinsEarned = (rec.spinsEarned || 0) + 1;
    this.save();
    return true;
  }

  unclaimedSpinsFor(playerId) {
    return Object.values(this.doc.spins || {})
      .filter((s) => s && s.playerId === playerId && !s.spunAt)
      .sort((a, b) => (a.grantedAt - b.grantedAt) || a.id.localeCompare(b.id));
  }

  /**
   * Claim and spin one unclaimed Promptness Wheel spin for `player`.
   * Concurrency-safe and strictly idempotent per day:playerId spin row.
   */
  spin(player) {
    if (!this.eligible(player)) throw new GameError('Not eligible for the Promptness Wheel.', 403);
    if (this.spinning.has(player.id)) throw new GameError('Spin already in progress.', 409);
    this.spinning.add(player.id);
    try {
      const pending = this.unclaimedSpinsFor(player.id);
      if (!pending.length) throw new GameError('No Promptness Wheel spins available right now.', 409);
      const row = pending[0];
      const now = this.now();
      const rolled = rollWheelPrize(this.randInt);

      // Mark claimed on disk BEFORE moving money or granting items/bugs.
      row.spunAt = now;
      this.doc.spins[row.id] = row;
      this.save();

      this.accounts.ensure(player);
      const rec = this.#ensurePlayer(player.id);
      const tag = spinTag(row.day);
      let outcome;

      if (rolled.kind === 'cash') {
        if (!hasTxnWithTag(player, tag)) {
          this.accounts.change(
            player,
            rolled.amount,
            PROMPTNESS_TYPE,
            `Promptness Wheel: $${rolled.amount} ${tag}`,
          );
        }
        rec.lastPaidDay = row.day;
        rec.lastPaidAmount = rolled.amount;
        rec.totalEarned = cents((rec.totalEarned || 0) + rolled.amount);
        outcome = {
          id: rolled.id,
          kind: 'cash',
          amount: rolled.amount,
          label: rolled.label,
          tier: rolled.tier,
          slice: rolled.slice,
          detail: `$${rolled.amount.toLocaleString('en-US')} added to your bankroll.`,
        };
      } else if (rolled.kind === 'tobacco' || rolled.kind === 'item') {
        const res = this.shop?.grantWheelItem?.(player.id, rolled.itemId);
        const item = res?.item || ITEM[rolled.itemId] || null;
        if (res?.granted) {
          outcome = {
            id: rolled.id,
            kind: rolled.kind,
            itemId: rolled.itemId,
            value: rolled.value,
            label: item?.name || rolled.label,
            emoji: item?.emoji || (rolled.kind === 'tobacco' ? '🚬' : '🎁'),
            tier: rolled.tier,
            slice: rolled.slice,
            detail: rolled.kind === 'tobacco'
              ? 'Added to your Smoke Shop stash — light it up at any poker table.'
              : 'Added to your General Store inventory.',
          };
        } else {
          const cash = DUPLICATE_ITEM_FALLBACK_CASH;
          if (!hasTxnWithTag(player, tag)) {
            this.accounts.change(
              player,
              cash,
              PROMPTNESS_TYPE,
              `Promptness Wheel: $${cash} (already owned ${item?.name || rolled.label}) ${tag}`,
            );
          }
          rec.lastPaidDay = row.day;
          rec.lastPaidAmount = cash;
          rec.totalEarned = cents((rec.totalEarned || 0) + cash);
          outcome = {
            id: rolled.id,
            kind: rolled.kind,
            itemId: rolled.itemId,
            label: item?.name || rolled.label,
            tier: rolled.tier,
            slice: rolled.slice,
            convertedToCash: cash,
            amount: cash,
            detail: `You already own ${item?.name || rolled.label}, so the house paid $${cash} cash instead.`,
          };
        }
      } else if (rolled.kind === 'snail') {
        const spec = BUG_BY_ID[rolled.species];
        const bugRes = this.barn?.grantWheelBug?.(player.id, rolled.species, `promptness-spin:${row.id}`);
        outcome = {
          id: rolled.id,
          kind: 'snail',
          species: rolled.species,
          label: spec?.name || rolled.label,
          sci: spec?.sci || '',
          archetype: spec?.archetype || 'Wheel-Exclusive Rare Snail',
          where: bugRes?.where || 'barn',
          tier: rolled.tier,
          slice: rolled.slice,
          detail: bugRes?.where === 'farm'
            ? 'Wheel-exclusive rare snail! Stalls were full, so it moved safely into GFR Farms & your Bugdex.'
            : 'Wheel-exclusive rare snail! Moved straight into your Barn & Bugdex.',
        };
      }

      row.prize = outcome;
      this.doc.spins[row.id] = row;
      rec.spinsUsed = (rec.spinsUsed || 0) + 1;
      rec.history = [{ day: row.day, streak: row.streak, at: now, ...outcome }, ...(rec.history || [])].slice(0, MAX_SPIN_HISTORY);
      this.save();

      return {
        spin: { id: row.id, day: row.day, streak: row.streak, spunAt: now },
        prize: outcome,
        bankroll: player.bankroll,
        status: this.status(player, now),
      };
    } finally {
      this.spinning.delete(player.id);
    }
  }

  #pruneHistory(anchorDay) {
    const cutoff = dayAgeCutoff(anchorDay, KEEP_HISTORY_DAYS);
    for (const d of Object.keys(this.doc.dailyWanted || {})) {
      if (d < cutoff) delete this.doc.dailyWanted[d];
    }
    for (const [key, row] of Object.entries(this.doc.payouts || {})) {
      const d = row?.day || key.split(':')[0];
      if (d && d < cutoff) delete this.doc.payouts[key];
    }
    for (const [key, row] of Object.entries(this.doc.spins || {})) {
      if (!row?.spunAt) continue;
      const d = row?.day || key.split(':')[0];
      if (d && d < cutoff) delete this.doc.spins[key];
    }
  }

  /**
   * Check for America/Denver day rollover. When the calendar day advances past currentDay,
   * settle currentDay once and advance currentDay to today. Idempotent across ticks/restarts.
   */
  tick(now = this.now()) {
    const today = denverDay(now);
    if (!this.doc.currentDay) {
      this.doc.currentDay = today;
      this.save();
      return { settled: false, day: null, paid: [], spinsGranted: [] };
    }
    if (today <= this.doc.currentDay) {
      return { settled: false, day: null, paid: [], spinsGranted: [] };
    }

    const day = this.doc.currentDay;
    if (this.doc.lastSettledDay === day) {
      this.doc.currentDay = today;
      this.save();
      return { settled: false, day: null, paid: [], spinsGranted: [] };
    }

    const tables = this.store.allTables();
    const paid = [];
    const spinsGranted = [];
    const yesterday = prevDay(day);

    for (const p of Object.values(this.store.players || {})) {
      if (!this.eligible(p)) continue;
      const rec = this.#ensurePlayer(p.id);
      const games = activePokerGameCount(tables, p.id);
      const wanted = this.hadWantedPoster(p.id, day);

      if (games >= MIN_POKER_GAMES && !wanted) {
        const nextStreak = rec.lastQualifiedDay === yesterday ? (rec.streak || 0) + 1 : 1;
        rec.streak = nextStreak;
        rec.lastQualifiedDay = day;
        rec.bestStreak = Math.max(rec.bestStreak || 0, nextStreak);
        const reward = rewardForStreak(nextStreak);
        if (reward.kind === 'cash') {
          const credited = this.#payCashOnce(p, day, nextStreak, reward.amount, now);
          if (credited) paid.push({ playerId: p.id, streak: nextStreak, amount: reward.amount });
        } else if (reward.kind === 'wheel') {
          const granted = this.#grantSpinOnce(p, day, nextStreak, now);
          if (granted) spinsGranted.push({ playerId: p.id, streak: nextStreak, day });
        }
      } else {
        rec.streak = 0;
      }
    }

    this.doc.lastSettledDay = day;
    this.doc.currentDay = today;
    this.#pruneHistory(today);
    this.save();
    return { settled: true, day, paid, spinsGranted };
  }

  /** Read-only status view for a player (lobby / profile / wheel modal / API). */
  status(player, now = this.now()) {
    const day = denverDay(now);
    const ev = wheelExpectedValue();
    if (!this.eligible(player)) {
      return {
        day,
        streak: 0,
        bestStreak: 0,
        totalEarned: 0,
        activePokerGames: 0,
        minPokerGames: MIN_POKER_GAMES,
        wantedToday: false,
        qualifyingToday: false,
        nextReward: { kind: 'cash', amount: CASH_LADDER[0] },
        nextPayout: CASH_LADDER[0],
        unclaimedSpins: 0,
        recentSpins: [],
        lastPaidDay: null,
        lastPaidAmount: 0,
        ladder: CASH_LADDER,
        wheelStartDay: WHEEL_START_DAY,
        wheelEv: ev,
      };
    }
    const rec = this.doc.players[player.id];
    const yesterday = prevDay(day);
    const liveStreak = rec && (rec.lastQualifiedDay === yesterday || rec.lastQualifiedDay === day)
      ? (rec.streak || 0)
      : 0;
    const activePokerGames = this.pokerGameCount(player.id);
    const wantedToday = this.hadWantedPoster(player.id, day);
    const qualifyingToday = activePokerGames >= MIN_POKER_GAMES && !wantedToday;
    const nextReward = wantedToday ? { kind: 'none', amount: 0 } : rewardForStreak(liveStreak + 1);
    const unclaimed = this.unclaimedSpinsFor(player.id);

    return {
      day,
      streak: liveStreak,
      bestStreak: rec?.bestStreak || 0,
      totalEarned: rec?.totalEarned || 0,
      activePokerGames,
      minPokerGames: MIN_POKER_GAMES,
      wantedToday,
      qualifyingToday,
      nextReward,
      nextPayout: nextReward.kind === 'cash' ? nextReward.amount : 0,
      unclaimedSpins: unclaimed.length,
      recentSpins: (rec?.history || []).slice(0, 10),
      lastPaidDay: rec?.lastPaidDay || null,
      lastPaidAmount: rec?.lastPaidAmount || 0,
      ladder: CASH_LADDER,
      wheelStartDay: WHEEL_START_DAY,
      wheelEv: ev,
    };
  }
}
