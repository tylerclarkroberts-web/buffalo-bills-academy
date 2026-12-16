// The back office's Usage tab. Two halves:
//  - UsageLog: first-party page views and foreground time from the browser (POST /api/usage/beat), rolled up per
//    Denver day and player into monthly files usage-YYYY-MM.json next to players.json. New files only; nothing else
//    on disk is read-modified-written. A whole month is a few hundred KB at most, saved at most once a minute, and
//    months older than USAGE_KEEP_MONTHS are deleted (only these files).
//  - buildUsage() / usagePlayer(): every number on the tab, from that plus what the game already keeps (players'
//    createdAt, the admin ledger and events, access.json visits, sign-in sessions, bug battles, poker table logs).
// Read-only against money and games: it only reads their files.
import fs from 'node:fs';
import path from 'node:path';
import { denverDay, denverHour } from './report.js';
import { deviceOf, mobileDevice } from './telemetry.js';

const DAY = 86400e3;
export const USAGE_KEEP_MONTHS = 6; // this month and the five before: within the privacy page's 180 days
export const MAX_BEAT_MS = 5 * 60e3; // the most foreground time one beat can claim
export const FIRST_BEAT_MS = 90e3; // a tab's first beat (no previous beat to measure from)
const MAX_SESSIONS = 60, MAX_ROUTES = 40, MAX_ITEMS = 20, MAX_SIDS = 5000;
const FILE_RE = /^usage-(\d{4}-\d{2})\.json$/;

/** A page's route key: its first path segment ("/t/ABCD" -> "/t"). null for the back office or junk. */
export function routeOf(p) {
  const seg = String(p ?? '').split(/[?#]/)[0].split('/')[1] ?? '';
  const s = seg.toLowerCase();
  if (!/^[a-z0-9-]{0,20}$/.test(s) || s === 'admin' || s === 'api' || s === 'auth') return null;
  return '/' + s;
}
const ROUTE_AREA = {
  '/': 'lobby', '/t': 'poker', '/new': 'poker', '/multi': 'poker', '/bj': 'blackjack', '/mines': 'mines', '/barn': 'barn', '/slots': 'slots',
  '/scum': 'scum', '/foff': 'golf', '/elhalo': 'elhalo', '/colonia': 'colonia', '/throwdown': 'throwdown', '/party': 'party', '/bichos': 'bichos',
  '/conquest': 'risk', '/room': 'room', '/rooms': 'room', '/profile': 'profile', '/welcome': 'profile', '/players': 'profile', '/leaderboard': 'profile',
  '/invest': 'invest', '/briefcase': 'invest', '/store': 'store', '/tourney': 'tourney',
};
export const routeArea = (r) => ROUTE_AREA[r] || 'other';

// ---------- Denver-day arithmetic on 'YYYY-MM-DD' strings (no DST surprises) ----------
export function shiftDay(day, n) { const d = new Date(day + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
export function dayDiff(a, b) { return Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / DAY); }
export function daysBetween(first, last) { const out = []; for (let d = first; d <= last; d = shiftDay(d, 1)) out.push(d); return out; }
const DOWS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const dowOf = (day) => DOWS[new Date(day + 'T12:00:00Z').getUTCDay()];
/** Monday of the day's week. */
export function weekOf(day) { const i = new Date(day + 'T12:00:00Z').getUTCDay(); return shiftDay(day, -((i + 6) % 7)); }

// ---------- small math ----------
export const sum = (a) => a.reduce((x, y) => x + (Number(y) || 0), 0);
export function median(a) { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }
export const mean = (a) => (a.length ? sum(a) / a.length : 0);
const pct = (n, d) => (d ? Math.round((1000 * n) / d) / 10 : null);
const r1 = (x) => Math.round((Number(x) || 0) * 10) / 10;

/** Split [s, e] into Denver clock hours: [{ day, hour, ms }]. Denver's offsets are whole hours, so UTC hour edges line up. */
export function splitHours(s, e) {
  const out = [];
  if (!(e > s)) { const h = denverHour(s); out.push({ day: denverDay(s), hour: h.hour, ms: 0 }); return out; }
  let t = s;
  while (t < e) {
    const next = Math.min(e, (Math.floor(t / 3600e3) + 1) * 3600e3);
    out.push({ day: denverDay(t), hour: denverHour(t).hour, ms: next - t });
    t = next;
  }
  return out;
}

// =====================================================================================================
// UsageLog: what the browser reports. Memory first, saved every minute, one file per month.
// =====================================================================================================
export class UsageLog {
  constructor({ store, now = () => Date.now(), keepMonths = USAGE_KEEP_MONTHS, saveMs = 60e3 }) {
    this.store = store; this.now = now; this.keepMonths = keepMonths;
    this.months = new Map(); this.dirty = new Set(); this.sids = new Map(); this.buckets = new Map();
    for (const f of this.files()) { const m = f.match(FILE_RE)[1]; const doc = store.loadDoc('usage-' + m, null); if (doc && doc.days) this.months.set(m, doc); }
    this.timer = setInterval(() => this.flush(), saveMs); this.timer.unref?.();
    this.trim();
  }
  files() { try { return fs.readdirSync(this.store.dir).filter((f) => FILE_RE.test(f)).sort(); } catch { return []; } }
  month(m) {
    let doc = this.months.get(m);
    if (!doc) { doc = { v: 1, since: this.now(), days: {} }; this.months.set(m, doc); }
    return doc;
  }
  get since() { let s = null; for (const d of this.months.values()) if (d.since && (!s || d.since < s)) s = d.since; return s; }
  /** Every tracked day: { 'YYYY-MM-DD': { playerId: rec } }. */
  days() { const out = {}; for (const d of this.months.values()) Object.assign(out, d.days); return out; }
  flush() {
    for (const m of this.dirty) { try { this.store.saveDoc('usage-' + m, this.months.get(m)); } catch (e) { console.error('[usage] save', e.message); } }
    this.dirty.clear();
    if (this.now() - (this.trimmedAt || 0) > DAY) this.trim();
  }
  /** Forget months past the window. Only ever touches this module's own usage-YYYY-MM.json files. */
  trim() {
    this.trimmedAt = this.now();
    const cut = denverDay(this.now()).slice(0, 7);
    const d = new Date(cut + '-15T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - (this.keepMonths - 1));
    const oldest = d.toISOString().slice(0, 7);
    for (const f of this.files()) {
      const m = f.match(FILE_RE)[1];
      if (m >= oldest) continue;
      this.months.delete(m); this.dirty.delete(m);
      try { fs.unlinkSync(path.join(this.store.dir, f)); } catch { /* already gone */ }
    }
    for (const m of [...this.months.keys()]) if (m < oldest) this.months.delete(m);
  }
  shutdown() { clearInterval(this.timer); this.flush(); }

  /**
   * One beat from a tab: { sid, items: [{ r: path, v: page views, ms: foreground ms }] }.
   * Time is capped by the wall clock since the tab's previous beat, so a forged or replayed beat can't add hours.
   */
  beat(player, body, ua = '') {
    if (!player?.id || !body || typeof body !== 'object') return false;
    const sid = typeof body.sid === 'string' && /^[A-Za-z0-9_-]{6,40}$/.test(body.sid) ? body.sid : null;
    if (!sid || !Array.isArray(body.items)) return false;
    const items = [];
    for (const it of body.items.slice(0, MAX_ITEMS)) {
      const r = routeOf(it?.r); if (!r) continue;
      const v = Math.max(0, Math.min(20, Math.floor(Number(it.v) || 0)));
      const ms = Math.max(0, Math.min(MAX_BEAT_MS, Math.floor(Number(it.ms) || 0)));
      if (v || ms) items.push({ r, v, ms });
    }
    if (!items.length) return false;
    const now = this.now(), key = player.id + '|' + sid, last = this.sids.get(key);
    let budget = last ? Math.max(0, Math.min(MAX_BEAT_MS, now - last + 10e3)) : FIRST_BEAT_MS;
    this.sids.set(key, now);
    // and per player across all their tabs: credit refills at twice real time (two tabs side by side), so a
    // pile of made-up tab ids can't mint hours either
    const b = this.buckets.get(player.id) || { at: now, credit: FIRST_BEAT_MS };
    b.credit = Math.min(MAX_BEAT_MS, b.credit + 2 * Math.max(0, now - b.at)); b.at = now;
    budget = Math.min(budget, b.credit);
    this.buckets.set(player.id, b);
    if (this.buckets.size > MAX_SIDS) for (const [k, x] of this.buckets) if (now - x.at > 3600e3) this.buckets.delete(k);
    if (this.sids.size > MAX_SIDS) for (const [k, t] of this.sids) if (now - t > 3600e3 || this.sids.size > MAX_SIDS) this.sids.delete(k);
    const total = sum(items.map((x) => x.ms)), scale = total > budget ? budget / total : 1;
    b.credit -= Math.min(total, budget);
    const day = denverDay(now), hour = denverHour(now).hour, mobile = mobileDevice(deviceOf(ua));
    const doc = this.month(day.slice(0, 7));
    const rec = ((doc.days[day] ||= {})[player.id] ||= { ms: 0, v: 0, mm: 0, r: {}, h: {}, s: [] });
    let s = rec.s.find((x) => x.id === sid);
    if (!s && rec.s.length < MAX_SESSIONS) { s = { id: sid, a: now, b: now, in: items[0].r, out: items[0].r, v: 0, ms: 0, m: mobile ? 1 : 0 }; rec.s.push(s); }
    for (const it of items) {
      const ms = Math.round(it.ms * scale);
      if (!rec.r[it.r] && Object.keys(rec.r).length >= MAX_ROUTES) continue;
      const row = (rec.r[it.r] ||= [0, 0]);
      row[0] += ms; row[1] += it.v;
      rec.ms += ms; rec.v += it.v; if (mobile) rec.mm += ms;
      rec.h[hour] = (rec.h[hour] || 0) + ms;
      if (s) { s.ms += ms; s.v += it.v; s.out = it.r; }
    }
    if (s) s.b = now;
    this.dirty.add(day.slice(0, 7));
    return true;
  }
}

// =====================================================================================================
// buildUsage: the whole tab, from plain data (tests feed fixtures straight in).
// ctx: { now, players, ledger, events, access, sessions, battles, tables, tracked, trackedSince }
// opts: { range: 7 | 30 | 90 | 'all', exclude: Set(ids) }
// =====================================================================================================
const AREA_KEYS = ['poker', 'blackjack', 'mines', 'barn', 'slots', 'store', 'golf', 'faun', 'risk', 'invest', 'room', 'lobby'];
export const RANGES = { 7: 7, 30: 30, 90: 90, all: null };

/** Per player, the set of Denver days with any sign of life, plus which signals said so. */
export function activityIndex(ctx, keep) {
  const act = new Map(); // id -> Map(day -> count)
  const actsByDay = {}; // day -> count of recorded actions (for the action heatmap)
  const heatActs = Array.from({ length: 7 }, () => Array(24).fill(0));
  const mark = (t, id, { count = true } = {}) => {
    if (!id || !Number.isFinite(t) || !keep(id)) return;
    const d = denverDay(t);
    let m = act.get(id); if (!m) { m = new Map(); act.set(id, m); }
    m.set(d, (m.get(d) || 0) + (count ? 1 : 0));
    if (count) { actsByDay[d] = (actsByDay[d] || 0) + 1; const h = denverHour(t); heatActs[DOWS.indexOf(h.dow)][h.hour] += 1; }
  };
  for (const x of ctx.ledger || []) if (x && x.type !== 'start') mark(x.t, x.p);
  for (const e of ctx.events || []) if (e && e.p && e.k !== 'shift-end') mark(e.t, e.p);
  const evShiftFrom = firstShiftEvent(ctx.events);
  for (const p of Object.values(ctx.players || {})) for (const h of p.mining?.history || []) if (h && h.t < evShiftFrom) mark(h.t, p.id);
  for (const s of Object.values(ctx.sessions || {})) mark(s.created, s.playerId, { count: false });
  for (const b of ctx.battles || []) for (const side of b.sides || []) mark(b.at, side.pid);
  for (const t of ctx.tables || []) for (const x of t.log || []) if (x?.ev?.k === 'act') mark(x.t, pokerActor(x));
  for (const [id, a] of Object.entries(ctx.access?.players || {})) for (const v of a.visits || []) { mark(v.s, id, { count: false }); mark(v.e, id, { count: false }); }
  for (const [day, recs] of Object.entries(ctx.tracked || {})) for (const id of Object.keys(recs)) if (keep(id)) { let m = act.get(id); if (!m) { m = new Map(); act.set(id, m); } if (!m.has(day)) m.set(day, 0); }
  return { act, actsByDay, heatActs };
}
/** When mine shifts started being logged as events (older shifts come from players' own mining history). */
function firstShiftEvent(events) { let m = Infinity; for (const e of events || []) if (e && e.k === 'shift-start' && e.t < m) m = e.t; return m; }
function pokerActor(x) { const seat = x.frame?.seats?.find((s) => s && s.seat === x.ev.seat); return seat && !seat.bot ? seat.playerId : null; }

export function buildUsage(ctx, opts = {}) {
  const now = ctx.now ?? Date.now();
  const today = denverDay(now);
  const exclude = opts.exclude || new Set();
  const keep = (id) => !!id && !exclude.has(id);
  const players = Object.values(ctx.players || {}).filter((p) => keep(p.id));
  const byId = Object.fromEntries(players.map((p) => [p.id, p]));
  const nameOf = (id) => byId[id]?.name || ('#' + String(id).slice(0, 6));
  const { act, actsByDay, heatActs } = activityIndex(ctx, (id) => keep(id) && !!byId[id]);

  // first day for each player: their account's birthday, or the first day we saw them if that's earlier
  const firstDay = {}, lastDay = {};
  for (const p of players) {
    const days = [...(act.get(p.id)?.keys() || [])].sort();
    const created = p.createdAt ? denverDay(p.createdAt) : null;
    firstDay[p.id] = [created, days[0]].filter(Boolean).sort()[0] || null;
    lastDay[p.id] = days[days.length - 1] || null;
  }
  const earliest = Object.values(firstDay).filter(Boolean).sort()[0] || today;
  const n = RANGES[opts.range] === undefined ? 30 : RANGES[opts.range];
  const from = n ? [shiftDay(today, -(n - 1)), earliest].sort()[1] : earliest; // never before the first sign of anyone
  const days = daysBetween(from, today);
  const prevFrom = n ? shiftDay(from, -n) : null, prevTo = n ? shiftDay(from, -1) : null;
  const inRange = (d) => d >= from && d <= today;

  // ---------- active users ----------
  const activeOn = {}; // day -> Set
  for (const [id, m] of act) for (const d of m.keys()) (activeOn[d] ||= new Set()).add(id);
  const windowUsers = (d, w) => { const s = new Set(); for (let i = 0; i < w; i++) for (const id of activeOn[shiftDay(d, -i)] || []) s.add(id); return s.size; };
  const signupsOn = {}; for (const p of players) if (p.createdAt) { const d = denverDay(p.createdAt); signupsOn[d] = (signupsOn[d] || 0) + 1; }
  let cum = players.filter((p) => !p.createdAt || denverDay(p.createdAt) < from).length;
  const daily = days.map((d) => {
    const ids = activeOn[d] || new Set();
    let fresh = 0; for (const id of ids) if (firstDay[id] === d) fresh++;
    cum += signupsOn[d] || 0;
    const dau = ids.size, wau = windowUsers(d, 7), mau = windowUsers(d, 30);
    return { day: d, dow: dowOf(d), dau, wau, mau, stickiness: mau ? r1((100 * dau) / mau) : 0, new: fresh, returning: dau - fresh, signups: signupsOn[d] || 0, totalUsers: cum, actions: actsByDay[d] || 0 };
  });
  const avgDau = mean(daily.map((x) => x.dau));
  const prevDau = n ? mean(daysBetween(prevFrom, prevTo).map((d) => activeOn[d]?.size || 0)) : null;
  const uniqueInRange = new Set(); for (const d of days) for (const id of activeOn[d] || []) uniqueInRange.add(id);

  // ---------- visits (server-observed sessions, since access.json began) ----------
  const visits = [];
  for (const [id, a] of Object.entries(ctx.access?.players || {})) {
    if (!keep(id) || !byId[id]) continue;
    for (const v of a.visits || []) {
      const areaMs = sum(Object.values(v.areas || {}));
      visits.push({ p: id, s: v.s, e: v.e, day: denverDay(v.s), len: Math.max(0, (v.e || v.s) - v.s), ms: areaMs, n: v.n || 0, dev: v.dev || 'Unknown', mobile: mobileDevice(v.dev), areas: v.areas || {} });
    }
  }
  visits.sort((a, b) => a.s - b.s);
  const vr = visits.filter((v) => inRange(v.day)); // counted by the day they started
  // Time is spread over the clock hours a visit spanned, so a tab left open overnight lands on both days.
  const vparts = [];
  for (const v of visits) {
    const parts = splitHours(v.s, v.e || v.s), span = sum(parts.map((x) => x.ms));
    for (const part of parts) {
      if (!inRange(part.day)) continue;
      const w = span ? part.ms / span : 1 / parts.length;
      vparts.push({ p: v.p, day: part.day, hour: part.hour, ms: v.ms * w, w, mobile: v.mobile, dev: v.dev, areas: v.areas });
    }
  }
  const userDay = {}; // 'id|day' -> { ms, visits, mobileMs }
  for (const x of vparts) { const k = x.p + '|' + x.day; const o = (userDay[k] ||= { ms: 0, visits: 0, mobileMs: 0 }); o.ms = Math.min(DAY, o.ms + x.ms); if (x.mobile) o.mobileMs += x.ms; }
  for (const v of vr) { const o = userDay[v.p + '|' + v.day]; if (o) o.visits += 1; }
  const udVals = Object.values(userDay);

  // ---------- tracked foreground time (from the deploy on) ----------
  const tracked = ctx.tracked || {};
  const tUserDay = [], tSessions = [], routes = {}, entries = {}, exits = {};
  const heatTracked = Array.from({ length: 7 }, () => Array(24).fill(0));
  const trackedByDay = {};
  for (const [d, recs] of Object.entries(tracked)) {
    if (!inRange(d)) continue;
    const dow = DOWS.indexOf(dowOf(d));
    for (const [id, rec] of Object.entries(recs)) {
      if (!keep(id) || !byId[id]) continue;
      tUserDay.push({ p: id, day: d, ms: rec.ms || 0, v: rec.v || 0, mm: rec.mm || 0 });
      const td = (trackedByDay[d] ||= { ms: 0, users: 0, views: 0, mobileMs: 0 }); td.ms += rec.ms || 0; td.users += 1; td.views += rec.v || 0; td.mobileMs += rec.mm || 0;
      for (const [h, ms] of Object.entries(rec.h || {})) heatTracked[dow][Number(h)] += ms;
      for (const [r, [ms, v]] of Object.entries(rec.r || {})) { const o = (routes[r] ||= { route: r, area: routeArea(r), ms: 0, views: 0, users: new Set() }); o.ms += ms; o.views += v; o.users.add(id); }
      for (const s of rec.s || []) { tSessions.push({ ...s, p: id, day: d }); if (s.in) entries[s.in] = (entries[s.in] || 0) + 1; if (s.out) exits[s.out] = (exits[s.out] || 0) + 1; }
    }
  }

  // ---------- where the time goes (areas from visits, per day) ----------
  const areaTotals = {}, areaUsers = {}, areaVisits = {}, areaByDay = {};
  for (const x of vparts) for (const [k, raw] of Object.entries(x.areas)) {
    const ms = raw * x.w;
    areaTotals[k] = (areaTotals[k] || 0) + ms; (areaUsers[k] ||= new Set()).add(x.p);
    const o = (areaByDay[x.day] ||= {}); o[k] = (o[k] || 0) + ms;
  }
  for (const v of vr) for (const k of Object.keys(v.areas)) areaVisits[k] = (areaVisits[k] || 0) + 1;
  const areaTotal = sum(Object.values(areaTotals));

  // ---------- heatmap (time from visits, split by the hour) and devices ----------
  const heatTime = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const x of vparts) heatTime[DOWS.indexOf(dowOf(x.day))][x.hour] += x.ms;
  const devs = {};
  for (const v of vr) { const o = (devs[v.dev] ||= { device: v.dev, mobile: v.mobile, visits: 0, ms: 0, users: new Set() }); o.visits += 1; o.users.add(v.p); }
  for (const x of vparts) if (devs[x.dev]) devs[x.dev].ms += x.ms;
  const rangeMs = sum(vparts.map((x) => x.ms));
  const mobileMs = sum(vparts.filter((x) => x.mobile).map((x) => x.ms));

  // ---------- per-day time & sessions ----------
  const vByDay = {}; for (const v of vr) (vByDay[v.day] ||= []).push(v);
  const pByDay = {}; for (const x of vparts) (pByDay[x.day] ||= []).push(x);
  const timeDaily = days.map((d) => {
    const list = vByDay[d] || [], parts = pByDay[d] || [], users = new Set(parts.map((x) => x.p)), ms = Math.round(sum(parts.map((x) => x.ms))), t = trackedByDay[d];
    return { day: d, ms, users: users.size, visits: list.length, perUser: users.size ? Math.round(ms / users.size) : 0, avgVisit: list.length ? Math.round(mean(list.map((v) => v.len))) : 0,
      mobileMs: Math.round(sum(parts.filter((x) => x.mobile).map((x) => x.ms))), trackedMs: t?.ms || 0, trackedUsers: t?.users || 0, views: t?.views || 0, areas: areaByDay[d] || {} };
  });

  // ---------- game engagement per day ----------
  const engagement = engagementByDay(ctx, { keep: (id) => keep(id) && !!byId[id], days, inRange });

  // ---------- retention cohorts ----------
  const activeSet = (id) => act.get(id) || new Map();
  const cohorts = {};
  const overall = { size: 0, d1: [0, 0], d7: [0, 0], d30: [0, 0], w1: [0, 0] };
  for (const p of players) {
    const f = firstDay[p.id]; if (!f) continue;
    const wk = weekOf(f), c = (cohorts[wk] ||= { week: wk, size: 0, d1: [0, 0], d7: [0, 0], d30: [0, 0], w1: [0, 0], users: [] });
    const a = activeSet(p.id);
    const test = (k, dd) => { const day = shiftDay(f, dd); if (day > today) return; c[k][1]++; overall[k][1]++; if (a.has(day)) { c[k][0]++; overall[k][0]++; } };
    c.size++; overall.size++; c.users.push(p.id);
    test('d1', 1); test('d7', 7); test('d30', 30);
    const w1day = shiftDay(f, 7);
    if (w1day <= today) { c.w1[1]++; overall.w1[1]++; let any = false; for (let i = 1; i <= 7; i++) if (a.has(shiftDay(f, i))) any = true; if (any) { c.w1[0]++; overall.w1[0]++; } }
  }
  const rate = ([a, b]) => ({ n: a, of: b, pct: pct(a, b) });
  const cohortRows = Object.values(cohorts).sort((a, b) => b.week.localeCompare(a.week)).map((c) => ({ week: c.week, size: c.size, d1: rate(c.d1), d7: rate(c.d7), d30: rate(c.d30), w1: rate(c.w1), names: c.users.map(nameOf) }));

  // ---------- people ----------
  // current streak: consecutive active days ending today (or yesterday, if today hasn't started yet)
  const streaks = (id) => {
    const a = activeSet(id);
    let cur = 0, d = a.has(today) ? today : shiftDay(today, -1);
    while (a.has(d)) { cur++; d = shiftDay(d, -1); }
    let best = 0, run = 0, prev = null;
    for (const x of [...a.keys()].sort()) { run = prev && dayDiff(prev, x) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = x; }
    return { cur, best };
  };
  const people = players.map((p) => {
    const a = activeSet(p.id), mine = vr.filter((v) => v.p === p.id), ud = Object.entries(userDay).filter(([k]) => k.startsWith(p.id + '|')).map(([, v]) => v);
    const tud = tUserDay.filter((x) => x.p === p.id), areas = {};
    const myParts = vparts.filter((x) => x.p === p.id);
    for (const x of myParts) for (const [k, ms] of Object.entries(x.areas)) areas[k] = (areas[k] || 0) + ms * x.w;
    const top = Object.entries(areas).sort((x, y) => y[1] - x[1])[0];
    const rangeDays = days.filter((d) => a.has(d)).length;
    const lastSeen = Math.max(0, ...(mine.length ? [mine[mine.length - 1].e] : []), ...((ctx.access?.players?.[p.id]?.last) ? [ctx.access.players[p.id].last] : []));
    const st = streaks(p.id);
    return {
      id: p.id, name: p.name, kind: p.kind || 'guest', createdAt: p.createdAt || null, firstDay: firstDay[p.id], lastDay: lastDay[p.id], lastSeen: lastSeen || null,
      daysSince: lastDay[p.id] ? dayDiff(lastDay[p.id], today) : null, activeDays: rangeDays, activeDaysAll: a.size, visits: mine.length,
      ms: Math.round(sum(myParts.map((x) => x.ms))), perDay: ud.length ? mean(ud.map((x) => x.ms)) : 0, perVisit: mine.length ? mean(mine.map((v) => v.ms)) : 0,
      trackedMs: sum(tud.map((x) => x.ms)), trackedPerDay: tud.length ? mean(tud.map((x) => x.ms)) : 0, views: sum(tud.map((x) => x.v)),
      mobileShare: pct(sum(myParts.filter((x) => x.mobile).map((x) => x.ms)), sum(myParts.map((x) => x.ms))), topArea: top ? top[0] : null, areas,
      streak: st.cur, bestStreak: st.best,
    };
  }).sort((a, b) => (b.lastDay || '').localeCompare(a.lastDay || '') || b.ms - a.ms);
  const quiet = people.filter((x) => x.daysSince !== null && x.daysSince >= 14 && x.activeDaysAll >= 2).sort((a, b) => a.daysSince - b.daysSince);

  // ---------- headline numbers ----------
  const sessionsPerUserDay = udVals.length ? mean(udVals.map((x) => x.visits)) : 0;
  const tSessLens = tSessions.map((s) => s.ms);
  const kpis = {
    totalUsers: players.length, signedIn: players.filter((p) => p.google || p.login).length, guests: players.filter((p) => !(p.google || p.login)).length,
    dauToday: activeOn[today]?.size || 0, wau: windowUsers(today, 7), mau: windowUsers(today, 30),
    stickiness: windowUsers(today, 30) ? r1((100 * (activeOn[today]?.size || 0)) / windowUsers(today, 30)) : 0,
    avgStickiness: r1(mean(daily.filter((x) => x.mau).map((x) => x.stickiness))),
    avgDau: r1(avgDau), prevAvgDau: prevDau === null ? null : r1(prevDau), uniqueActive: uniqueInRange.size,
    newUsers: sum(daily.map((x) => x.signups)), prevNewUsers: n ? sum(daysBetween(prevFrom, prevTo).map((d) => signupsOn[d] || 0)) : null,
    visits: vr.length, sessionsPerUserDay: r1(sessionsPerUserDay), avgVisitMs: Math.round(mean(vr.map((v) => v.len))), medianVisitMs: Math.round(median(vr.map((v) => v.len))),
    avgVisitActiveMs: Math.round(mean(vr.map((v) => v.ms))), medianVisitActiveMs: Math.round(median(vr.map((v) => v.ms))),
    avgPerUserDayMs: Math.round(mean(udVals.map((x) => x.ms))), medianPerUserDayMs: Math.round(median(udVals.map((x) => x.ms))),
    totalMs: Math.round(rangeMs), avgDailyMs: Math.round(rangeMs / Math.max(1, days.length)),
    prevTotalMs: n ? Math.round(sum(visits.filter((v) => v.day >= prevFrom && v.day <= prevTo).map((v) => v.ms))) : null,
    mobileShare: pct(mobileMs, rangeMs),
    trackedMs: sum(tUserDay.map((x) => x.ms)), trackedPerUserDayMs: Math.round(mean(tUserDay.map((x) => x.ms))), trackedMedianPerUserDayMs: Math.round(median(tUserDay.map((x) => x.ms))),
    trackedSessions: tSessions.length, trackedAvgSessionMs: Math.round(mean(tSessLens)), trackedMedianSessionMs: Math.round(median(tSessLens)), pageViews: sum(tUserDay.map((x) => x.v)),
    quiet: quiet.length,
  };

  return {
    now, today, range: opts.range ?? 30, from, to: today, excluded: exclude.size,
    coverage: {
      activitySince: Object.values(firstDay).length ? earliest : null,
      visitsSince: ctx.access?.since || null,
      trackedSince: ctx.trackedSince || null,
      pokerLogSince: (ctx.tables || []).reduce((m, t) => (t.log?.[0]?.t && (!m || t.log[0].t < m) ? t.log[0].t : m), null),
    },
    kpis, daily, timeDaily,
    areas: Object.entries(areaTotals).map(([area, ms]) => ({ area, ms: Math.round(ms), share: pct(ms, areaTotal), users: areaUsers[area].size, visits: areaVisits[area] })).sort((a, b) => b.ms - a.ms),
    areaKeys: AREA_KEYS,
    routes: Object.values(routes).map((r) => ({ route: r.route, area: r.area, ms: r.ms, views: r.views, users: r.users.size, entries: entries[r.route] || 0, exits: exits[r.route] || 0 })).sort((a, b) => b.ms - a.ms || b.views - a.views),
    heat: { time: heatTime.map((row) => row.map((x) => Math.round(x))), acts: heatActs, tracked: heatTracked, dows: DOWS },
    devices: Object.values(devs).map((d) => ({ device: d.device, mobile: d.mobile, visits: d.visits, ms: Math.round(d.ms), users: d.users.size })).sort((a, b) => b.ms - a.ms),
    engagement,
    retention: { overall: { size: overall.size, d1: rate(overall.d1), d7: rate(overall.d7), d30: rate(overall.d30), w1: rate(overall.w1) }, cohorts: cohortRows },
    people, quiet: quiet.map((x) => ({ id: x.id, name: x.name, lastDay: x.lastDay, daysSince: x.daysSince, activeDaysAll: x.activeDaysAll, topArea: x.topArea })),
    recentSessions: tSessions.sort((a, b) => b.b - a.b).slice(0, 60).map((s) => ({ p: s.p, name: nameOf(s.p), a: s.a, b: s.b, in: s.in, out: s.out, v: s.v, ms: s.ms, m: !!s.m })),
  };
}

/** Counts per day of the things people actually do, from the games' own records. */
export function engagementByDay(ctx, { keep, days, inRange }) {
  const series = {};
  const add = (key, label, t, id, note) => {
    if (!Number.isFinite(t)) return;
    const d = denverDay(t); if (!inRange(d)) return;
    const s = (series[key] ||= { key, label, note: note || null, total: 0, byDay: {}, users: new Set(), usersByDay: {} });
    s.total++; s.byDay[d] = (s.byDay[d] || 0) + 1;
    if (id) { s.users.add(id); (s.usersByDay[d] ||= new Set()).add(id); }
  };
  const hands = new Set();
  for (const t of ctx.tables || []) for (const x of t.log || []) {
    if (!x || !Number.isFinite(x.t)) continue;
    if (x.ev?.k === 'act') { const id = pokerActor(x); if (id && keep(id)) add('poker-actions', 'Poker actions', x.t, id, 'last 300 log lines per table'); }
    if (x.hand && !hands.has(t.code + '|' + x.hand)) { hands.add(t.code + '|' + x.hand); add('poker-hands', 'Poker hands dealt', x.t, null, 'last 300 log lines per table'); }
  }
  for (const e of ctx.events || []) {
    if (!e) continue;
    if (e.k === 'bj-hand' && (!e.p || keep(e.p))) add('bj-hands', 'Blackjack hands', e.t, e.p && keep(e.p) ? e.p : null);
    else if ((e.k === 'bj-side' || e.k === 'bj-sneak') && keep(e.p)) add('bj-side', 'Blackjack side & Kash bets', e.t, e.p);
    else if (e.k === 'shift-start' && keep(e.p)) add('mine-shifts', 'Mine shifts', e.t, e.p);
    else if (e.k === 'login' && keep(e.p)) add('logins', 'Sign-ins', e.t, e.p);
  }
  const evShiftFrom = firstShiftEvent(ctx.events);
  for (const p of Object.values(ctx.players || {})) if (keep(p.id)) for (const h of p.mining?.history || []) if (h && h.t < evShiftFrom) add('mine-shifts', 'Mine shifts', h.t, p.id);
  const BT = { bout: 'Barn bouts', raid: 'Mine raids', wild: 'Wild bug fights', circuit: 'Bug Circuit fights' };
  for (const b of ctx.battles || []) { const ids = (b.sides || []).map((s) => s.pid).filter((id) => id && keep(id)); if (!ids.length) continue; add('battle-' + (BT[b.type] ? b.type : 'other'), BT[b.type] || 'Other bug fights', b.at, ids[0]); for (const id of ids.slice(1)) series['battle-' + (BT[b.type] ? b.type : 'other')]?.users.add(id); }
  const LT = { buyin: 'Poker buy-ins', slots: 'Slot spins', shop: 'Store purchases', 'invest-buy': 'Stock trades', 'invest-sell': 'Stock trades', scum: 'SCUM payouts', foff: 'Foff golf payouts',
    elhalo: 'El Halo wave bonuses', fawn: 'Faun gifts opened', circuit: 'Circuit purses & errands', pvp: 'Mine PvP results', guntrad: 'Guntrad fights' };
  for (const x of ctx.ledger || []) {
    if (!x || !keep(x.p)) continue;
    const label = LT[x.type] || (String(x.type || '').startsWith('barn-') ? 'Barn money moves' : String(x.type || '').startsWith('risk') || x.type === 'conquest' ? 'Risk bets' : null);
    if (label) add('ledger-' + label.toLowerCase().replace(/[^a-z]+/g, '-'), label, x.t, x.p);
  }
  return Object.values(series).map((s) => ({ key: s.key, label: s.label, note: s.note, total: s.total, users: s.users.size,
    byDay: days.map((d) => s.byDay[d] || 0), usersByDay: days.map((d) => s.usersByDay[d]?.size || 0) })).sort((a, b) => b.total - a.total);
}

/** One player's usage, for the drill-down. */
export function usagePlayer(ctx, id, opts = {}) {
  const rep = buildUsage(ctx, { ...opts, exclude: new Set() });
  const person = rep.people.find((x) => x.id === id);
  if (!person) return null;
  const today = rep.today, from = rep.from, days = daysBetween(from, today);
  const { act } = activityIndex(ctx, (x) => x === id);
  const a = act.get(id) || new Map();
  const visits = (ctx.access?.players?.[id]?.visits || []).filter((v) => denverDay(v.s) >= from);
  const byDay = {}; for (const v of visits) { const d = denverDay(v.s); const o = (byDay[d] ||= { ms: 0, visits: 0 }); o.ms += sum(Object.values(v.areas || {})); o.visits++; }
  const heat = Array.from({ length: 7 }, () => Array(24).fill(0));
  for (const v of visits) { const ms = sum(Object.values(v.areas || {})); const parts = splitHours(v.s, v.e || v.s), span = sum(parts.map((x) => x.ms)); for (const part of parts) heat[DOWS.indexOf(dowOf(part.day))][part.hour] += ms * (span ? part.ms / span : 1 / parts.length); }
  const routes = {}, sessions = [];
  for (const [d, recs] of Object.entries(ctx.tracked || {})) {
    if (d < from || !recs[id]) continue;
    const rec = recs[id];
    for (const [r, [ms, v]] of Object.entries(rec.r || {})) { const o = (routes[r] ||= { route: r, area: routeArea(r), ms: 0, views: 0 }); o.ms += ms; o.views += v; }
    for (const s of rec.s || []) sessions.push({ ...s, day: d });
    (byDay[d] ||= { ms: 0, visits: 0 }).tracked = rec.ms || 0;
  }
  const devices = Object.entries(ctx.access?.players?.[id]?.devices || {}).map(([device, v]) => ({ device, mobile: mobileDevice(device), n: v.n, last: v.last })).sort((x, y) => y.last - x.last);
  const engagement = engagementByDay(ctx, { keep: (x) => x === id, days, inRange: (d) => d >= from && d <= today }).filter((s) => s.total);
  return {
    person, from, to: today,
    daily: days.map((d) => ({ day: d, active: a.has(d), actions: a.get(d) || 0, ms: Math.round(byDay[d]?.ms || 0), visits: byDay[d]?.visits || 0, trackedMs: byDay[d]?.tracked || 0 })),
    heat: heat.map((row) => row.map((x) => Math.round(x))), dows: DOWS,
    routes: Object.values(routes).sort((x, y) => y.ms - x.ms), devices, engagement,
    visits: visits.slice(-40).reverse().map((v) => ({ s: v.s, e: v.e, dev: v.dev, n: v.n, ms: sum(Object.values(v.areas || {})), areas: v.areas || {} })),
    sessions: sessions.sort((x, y) => y.b - x.b).slice(0, 40),
  };
}
