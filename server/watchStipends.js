// Watch stipends: the poker leaderboard's three watches pay their holder.
//   Roly Polyex (1st)   $200 a day, $1,000 for every full week held
//   Casi-roach (last)   $100 a day,   $500 for every full week held
//   Grand Cicada (2nd)   $30 a day,   $100 for every full week held
//
// The watches are not items: nobody can buy, sell or trade one. Each is a single leaderboard spot (server/pokerBoard.js),
// so a player holds at most one, and there is never more than one copy. Ownership is read from the board on every tick.
//
// Daily: once per Mountain-time day, each watch pays whoever holds it at the payout, if they have held it for at least
// 24 hours and since before that Mountain day began. One payout per watch per day, keyed watch-stipend:<watch>:<day>.
// Weekly: at 7, 14, 21 ... days of one continuous hold, keyed watch-weekly:<watch>:<player>:<heldSince>:week-<n>.
// Losing the watch ends the hold; getting it back starts a new one.
// Catch-up after downtime: at most the previous day, and at most the latest completed week of a hold.
// Every payout is written to the ledger with its key as the note, so a restart or retry never pays twice.
// State: DATA_DIR/watch-stipends.json. Payouts also queue a Guntrad delivery for the holder (display only).
import fs from 'node:fs';
import path from 'node:path';

/** Code gate. false: no payouts, no notes, no deliveries. */
export const WATCH_STIPENDS_LIVE = true;

export const WATCHES = {
  roly: { name: 'Roly Polyex', daily: 200, weekly: 1000, holder: 'holder', since: 'since' },
  cicada: { name: 'Grand Cicada', daily: 30, weekly: 100, holder: 'second', since: 'secondSince' },
  roach: { name: 'Casi-roach', daily: 100, weekly: 500, holder: 'last', since: 'lastSince' },
};
export const WATCH_IDS = Object.keys(WATCHES);
export const STIPEND_TYPE = 'watch-stipend';
export const WEEKLY_TYPE = 'watch-weekly';
export const MIN_HOLD_MS = 24 * 3600e3;
export const WEEK_MS = 7 * 24 * 3600e3;
const TZ = 'America/Denver';
const KEEP_DELIVERIES = 20;
const KEEP_PAID_DAYS = 60;

const cents = (n) => Math.round(n * 100) / 100;
const dayFmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
export const denverDay = (ms) => dayFmt.format(ms);
export function prevDay(day) {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d) - 86400e3).toISOString().slice(0, 10);
}
/** The instant a Mountain-time calendar day begins. */
export function denverDayStart(day) {
  const [y, m, d] = day.split('-').map(Number);
  let t = Date.UTC(y, m - 1, d, 7); // 00:00 MST
  for (let i = 0; i < 3 && denverDay(t) !== day; i++) t += 3600e3;
  while (denverDay(t - 3600e3) === day) t -= 3600e3;
  return t;
}
const money = (n) => '$' + Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

export class WatchStipends {
  constructor({ store, accounts, board, now = () => Date.now(), live = WATCH_STIPENDS_LIVE, tickMs = 60_000, log = console }) {
    Object.assign(this, { store, accounts, board, now, live, tickMs, log });
    this.doc = store.loadDoc('watch-stipends', null) || { v: 1, startedAt: null, startedDay: null, holds: {}, spells: [], paid: {}, deliveries: {}, seq: 0 };
    const d = this.doc;
    d.holds ||= {}; d.spells ||= []; d.paid ||= {}; d.deliveries ||= {}; d.seq ||= 0;
    this.ledgerNotes = null; // notes already in ledger.jsonl, read once, for crash recovery
    this.timer = null;
  }
  save() { this.store.saveDoc('watch-stipends', this.doc); }

  start() {
    if (!this.live) return;
    try { this.tick(); } catch (e) { this.log.error?.('[watch-stipends] boot tick', e?.message || e); }
    this.timer = setInterval(() => { try { this.tick(); } catch (e) { this.log.error?.('[watch-stipends] tick', e?.message || e); } }, this.tickMs);
    this.timer.unref?.();
  }
  stop() { if (this.timer) clearInterval(this.timer); this.timer = null; }

  /** Who holds each watch right now, from the leaderboard. */
  holders() {
    const out = {};
    for (const w of WATCH_IDS) {
      const id = this.board.doc[WATCHES[w].holder] || null;
      const since = this.board.doc[WATCHES[w].since] || null;
      out[w] = id ? { playerId: id, since: since || null } : null;
    }
    return out;
  }

  /** Follow the board: a changed holder closes the old spell and opens a new one. */
  syncHolds(now) {
    const cur = this.holders();
    const d = this.doc;
    if (d.startedAt == null) {
      // First run: take each hold as the board recorded it, and never pay for days before today.
      for (const w of WATCH_IDS) {
        const c = cur[w];
        d.holds[w] = c ? { playerId: c.playerId, since: c.since ?? now } : null;
        if (c) d.spells.push({ watch: w, playerId: c.playerId, since: c.since ?? now, from: c.since ?? now, to: null });
      }
      d.startedAt = now;
      d.startedDay = denverDay(now);
      return true;
    }
    let changed = false;
    for (const w of WATCH_IDS) {
      const h = d.holds[w] || null, c = cur[w];
      const same = (h?.playerId || null) === (c?.playerId || null) && (!h || !c || (c.since ?? h.since) === h.since);
      if (same) continue;
      const open = [...d.spells].reverse().find((s) => s.watch === w && s.to == null);
      if (open) open.to = now;
      if (c) {
        const since = c.since ?? now;
        d.holds[w] = { playerId: c.playerId, since };
        d.spells.push({ watch: w, playerId: c.playerId, since, from: now, to: null });
      } else d.holds[w] = null;
      changed = true;
    }
    return changed;
  }

  /** The spell of `watch` covering instant t, if any. */
  spellAt(watch, t) {
    return this.doc.spells.find((s) => s.watch === watch && s.from <= t && (s.to == null || t < s.to)) || null;
  }

  eligible(p) {
    return !!p && !p.hidden && typeof p.bankroll === 'number';
  }

  ledgerHas(note) {
    if (!this.ledgerNotes) {
      this.ledgerNotes = new Set();
      try {
        const f = path.join(this.store.dir, 'ledger.jsonl');
        if (fs.existsSync(f)) for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
          if (!line.includes('watch-')) continue;
          try { const r = JSON.parse(line); if (r?.note) this.ledgerNotes.add(r.note); } catch { /* torn line */ }
        }
      } catch { /* no ledger yet */ }
    }
    return this.ledgerNotes;
  }

  /** Pay once for `key`. Returns true only when money moved now. */
  payOnce(p, key, amount, type, label, meta) {
    const rec = this.doc.paid[key];
    if (rec?.paid) return false;
    const seen = (p.txns || []).some((x) => x.note === key) || this.ledgerHas().has(key);
    if (seen) { this.doc.paid[key] = { ...(rec || {}), ...meta, playerId: p.id, amount, paid: true, recovered: true }; this.save(); return false; }
    this.doc.paid[key] = { ...meta, playerId: p.id, amount, paid: false, at: this.now() };
    this.save();
    this.accounts.change(p, amount, type, key);
    this.ledgerHas().add(key);
    this.doc.paid[key].paid = true;
    this.queueDelivery(p.id, { id: key, watch: meta.watch, kind: meta.kind, amount, week: meta.week || null, label, at: this.now() });
    this.save();
    return true;
  }

  queueDelivery(pid, item) {
    const list = (this.doc.deliveries[pid] ||= []);
    let batch = list.find((b) => !b.delivered);
    if (!batch) { batch = { id: `wd-${++this.doc.seq}`, items: [], total: 0, delivered: false, at: item.at }; list.push(batch); }
    if (!batch.items.some((x) => x.id === item.id)) { batch.items.push(item); batch.total = cents(batch.total + item.amount); }
    if (list.length > KEEP_DELIVERIES) this.doc.deliveries[pid] = list.slice(-KEEP_DELIVERIES);
  }

  /**
   * Settle. Daily stipends for today (and yesterday, if yesterday was missed and is not before the start day).
   * Weekly bonuses for each hold's latest completed week.
   */
  tick(now = this.now()) {
    if (!this.live) return { paid: [] };
    this.syncHolds(now);
    const paid = [];
    const today = denverDay(now);
    const yesterday = prevDay(today);
    const days = [today];
    if (yesterday >= this.doc.startedDay && (!this.doc.lastDailyDay || this.doc.lastDailyDay < yesterday)) days.unshift(yesterday);

    for (const day of days) {
      const isToday = day === today;
      // Payout moment: now for today; the last instant of the day for a missed day.
      const at = isToday ? now : denverDayStart(today) - 1;
      const dayStart = denverDayStart(day);
      if (day < this.doc.startedDay) continue;
      for (const w of WATCH_IDS) {
        const key = `watch-stipend:${w}:${day}`;
        if (this.doc.paid[key]?.paid) continue;
        const spell = isToday ? this.currentSpell(w) : this.spellAt(w, at);
        if (!spell) continue;
        if (!(spell.since < dayStart)) continue;           // owned since before this Mountain day began
        if (at - spell.since < MIN_HOLD_MS) continue;       // and held at least 24 hours
        const p = this.store.players[spell.playerId];
        if (!this.eligible(p)) continue;
        const label = `${WATCHES[w].name} stipend`;
        if (this.payOnce(p, key, WATCHES[w].daily, STIPEND_TYPE, label, { watch: w, kind: 'daily', day })) paid.push({ key, playerId: p.id, amount: WATCHES[w].daily });
      }
    }
    if (this.doc.lastDailyDay !== today) this.doc.lastDailyDay = today;

    // Weekly hold bonus, per current continuous hold.
    for (const w of WATCH_IDS) {
      const spell = this.currentSpell(w);
      if (!spell) continue;
      const n = Math.floor((now - spell.since) / WEEK_MS);
      if (n < 1) continue;
      const p = this.store.players[spell.playerId];
      if (!this.eligible(p)) continue;
      const keyOf = (k) => `watch-weekly:${w}:${spell.playerId}:${spell.since}:week-${k}`;
      // Weeks that finished before the feature started are never paid (no back pay).
      for (let k = 1; k < n; k++) {
        const done = spell.since + k * WEEK_MS;
        if (done < this.doc.startedAt && !this.doc.paid[keyOf(k)]) this.doc.paid[keyOf(k)] = { watch: w, kind: 'weekly', week: k, playerId: p.id, amount: 0, paid: true, skipped: 'before-start' };
      }
      const latestDone = spell.since + n * WEEK_MS;
      if (latestDone < this.doc.startedAt) { if (!this.doc.paid[keyOf(n)]) this.doc.paid[keyOf(n)] = { watch: w, kind: 'weekly', week: n, playerId: p.id, amount: 0, paid: true, skipped: 'before-start' }; continue; }
      // Older missed weeks of this hold are not caught up: only the latest completed week pays.
      for (let k = 1; k < n; k++) if (!this.doc.paid[keyOf(k)]) this.doc.paid[keyOf(k)] = { watch: w, kind: 'weekly', week: k, playerId: p.id, amount: 0, paid: true, skipped: 'missed' };
      const key = keyOf(n);
      if (this.doc.paid[key]?.paid) continue;
      const label = n === 1 ? `A full week with the ${WATCHES[w].name}` : `${n} weeks with the ${WATCHES[w].name}`;
      if (this.payOnce(p, key, WATCHES[w].weekly, WEEKLY_TYPE, label, { watch: w, kind: 'weekly', week: n })) paid.push({ key, playerId: p.id, amount: WATCHES[w].weekly });
    }
    this.prune(today);
    this.save();
    return { paid };
  }

  currentSpell(w) {
    const h = this.doc.holds[w];
    if (!h) return null;
    const s = [...this.doc.spells].reverse().find((x) => x.watch === w && x.playerId === h.playerId && x.to == null);
    return s || { watch: w, playerId: h.playerId, since: h.since, from: h.from, to: null };
  }

  prune(today) {
    const cut = denverDay(denverDayStart(today) - KEEP_PAID_DAYS * 86400e3);
    for (const [k, r] of Object.entries(this.doc.paid)) if (r?.kind === 'daily' && r.day && r.day < cut) delete this.doc.paid[k];
    const old = this.now() - 90 * 86400e3;
    this.doc.spells = this.doc.spells.filter((s) => s.to == null || s.to > old);
  }

  /** What /me carries: the Guntrad delivery waiting for this player, if any. */
  pendingFor(pid) {
    if (!this.live || !pid) return null;
    const b = (this.doc.deliveries[pid] || []).find((x) => !x.delivered);
    if (!b) return null;
    return { id: b.id, total: b.total, items: b.items.map(({ id, watch, kind, amount, week, label }) => ({ id, watch, kind, amount, week, label, name: WATCHES[watch]?.name })) };
  }
  /** Seen it. Display only: never touches money. */
  ack(pid, id) {
    const b = (this.doc.deliveries[pid] || []).find((x) => x.id === id);
    if (b) { b.delivered = true; b.deliveredAt = this.now(); this.save(); }
    return this.pendingFor(pid);
  }
  /** Public rates for the watch notes. */
  info() {
    if (!this.live) return null;
    return Object.fromEntries(WATCH_IDS.map((w) => [w, { daily: WATCHES[w].daily, weekly: WATCHES[w].weekly, note: `Pays ${money(WATCHES[w].daily)}/day · ${money(WATCHES[w].weekly)} every week held` }]));
  }
}
