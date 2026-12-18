// Daily poker promptness streak bonus.
// For every consecutive America/Denver calendar day a human player is actively seated in
// strictly more than 5 human Texas Hold'em poker games (>= 6) and had no wanted poster
// put up that day (and does not still have an active wanted poster at settlement):
//   Day 1: $10, Day 2: $20, Day 3: $40, Day 4: $80, Day 5: $160, Day 6: $320, Day 7+: $69/day.
//
// MONEY SAFETY:
//   - Persisted atomically in /data/promptness-bonus.json.
//   - First boot initializes currentDay without settling any prior day (zero retroactive payouts).
//   - Each payout row (`${day}:${playerId}`) is written to disk BEFORE accounts.change() runs,
//     and also checked against player.txns for `[promptness:${day}]` so restarts or repeated
//     ticks can never double-pay.
//   - Bots and hidden accounts are never paid.
import { cents } from './accounts.js';
import { isBotPlayerId, tableHasBots } from './slack.js';

export const PROMPTNESS_DOC = 'promptness-bonus';
export const PROMPTNESS_TYPE = 'promptness-bonus';
export const PROMPTNESS_TZ = 'America/Denver';
export const MIN_POKER_GAMES = 6; // strictly > 5 active poker games
export const PROMPTNESS_LADDER = Object.freeze([10, 20, 40, 80, 160, 320, 69]);
const KEEP_HISTORY_DAYS = 30;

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

/** Exact payout ladder: 10, 20, 40, 80, 160, 320, then 69 for day 7+. */
export function payoutForStreak(streakDay) {
  const n = Math.floor(Number(streakDay));
  if (!Number.isFinite(n) || n < 1) return 0;
  if (n <= 6) return 10 * (2 ** (n - 1));
  return 69;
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
  return { currentDay: null, lastSettledDay: null, dailyWanted: {}, players: {}, payouts: {} };
}

function payoutTag(day) {
  return `[promptness:${day}]`;
}

function hasTxnForDay(player, day) {
  const tag = payoutTag(day);
  return (player?.txns || []).some((x) => x && x.type === PROMPTNESS_TYPE && String(x.note || '').includes(tag));
}

function dayAgeCutoff(anchorDay, keepDays = KEEP_HISTORY_DAYS) {
  let d = anchorDay;
  for (let i = 0; i < keepDays; i++) d = prevDay(d) || d;
  return d;
}

export class PromptnessBonus {
  constructor({ store, accounts, wanted = null, now = () => Date.now(), tickMs = 60_000, log = console } = {}) {
    this.store = store;
    this.accounts = accounts;
    this.wanted = wanted;
    this.now = now;
    this.log = log;
    this.doc = store.loadDoc(PROMPTNESS_DOC, defaultDoc());
    this.doc.dailyWanted ||= {};
    this.doc.players ||= {};
    this.doc.payouts ||= {};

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

  /** Finish any crash-interrupted payout once, never doubling. */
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
      if (!hasTxnForDay(p, row.day)) {
        try {
          this.accounts.change(
            p,
            row.amount,
            PROMPTNESS_TYPE,
            `Promptness bonus: day ${row.streak} streak ${payoutTag(row.day)}`,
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
    if (existing) return existing;
    const rec = {
      streak: 0,
      lastQualifiedDay: null,
      lastPaidDay: null,
      lastPaidAmount: 0,
      totalEarned: 0,
      bestStreak: 0,
    };
    this.doc.players[playerId] = rec;
    return rec;
  }

  #payOnce(player, day, streak, amount, now) {
    const key = `${day}:${player.id}`;
    const existing = this.doc.payouts[key];
    if (existing?.paid) return false;
    if (hasTxnForDay(player, day)) {
      this.doc.payouts[key] = { day, playerId: player.id, streak, amount, paid: true, at: now };
      this.save();
      return false;
    }
    // Write pending payout record to disk BEFORE moving money.
    this.doc.payouts[key] = { day, playerId: player.id, streak, amount, paid: false, at: now };
    this.save();

    this.accounts.change(
      player,
      amount,
      PROMPTNESS_TYPE,
      `Promptness bonus: day ${streak} streak ${payoutTag(day)}`,
    );

    this.doc.payouts[key].paid = true;
    const rec = this.#ensurePlayer(player.id);
    rec.lastPaidDay = day;
    rec.lastPaidAmount = amount;
    rec.totalEarned = cents((rec.totalEarned || 0) + amount);
    this.save();
    return true;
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
      return { settled: false, day: null, paid: [] };
    }
    if (today <= this.doc.currentDay) {
      return { settled: false, day: null, paid: [] };
    }

    const day = this.doc.currentDay;
    if (this.doc.lastSettledDay === day) {
      this.doc.currentDay = today;
      this.save();
      return { settled: false, day: null, paid: [] };
    }

    const tables = this.store.allTables();
    const paid = [];
    const yesterday = prevDay(day);

    for (const p of Object.values(this.store.players || {})) {
      if (!this.eligible(p)) continue;
      const rec = this.#ensurePlayer(p.id);
      const games = activePokerGameCount(tables, p.id);
      const wanted = this.hadWantedPoster(p.id, day);

      if (games >= MIN_POKER_GAMES && !wanted) {
        const nextStreak = rec.lastQualifiedDay === yesterday ? (rec.streak || 0) + 1 : 1;
        const amount = payoutForStreak(nextStreak);
        rec.streak = nextStreak;
        rec.lastQualifiedDay = day;
        rec.bestStreak = Math.max(rec.bestStreak || 0, nextStreak);
        const credited = this.#payOnce(p, day, nextStreak, amount, now);
        if (credited) paid.push({ playerId: p.id, streak: nextStreak, amount });
      } else {
        rec.streak = 0;
      }
    }

    this.doc.lastSettledDay = day;
    this.doc.currentDay = today;
    this.#pruneHistory(today);
    this.save();
    return { settled: true, day, paid };
  }

  /** Read-only status view for a player (lobby / profile / API). */
  status(player, now = this.now()) {
    const day = denverDay(now);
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
        nextPayout: payoutForStreak(1),
        lastPaidDay: null,
        lastPaidAmount: 0,
        ladder: PROMPTNESS_LADDER,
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
    const nextPayout = wantedToday ? 0 : payoutForStreak(liveStreak + 1);

    return {
      day,
      streak: liveStreak,
      bestStreak: rec?.bestStreak || 0,
      totalEarned: rec?.totalEarned || 0,
      activePokerGames,
      minPokerGames: MIN_POKER_GAMES,
      wantedToday,
      qualifyingToday,
      nextPayout,
      lastPaidDay: rec?.lastPaidDay || null,
      lastPaidAmount: rec?.lastPaidAmount || 0,
      ladder: PROMPTNESS_LADDER,
    };
  }
}
