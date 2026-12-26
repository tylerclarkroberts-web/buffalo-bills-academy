// Turn alerts by email and web push: when it becomes a player's move at a table (Hold'em, Blackjack, Async Scum, Bichos)
// or a Barn challenge lands, tell them, once, with a link straight to the table. Sits beside the Slack alerts
// (server/slack.js) and reuses its turn-fact functions, so "whose turn" means exactly one thing everywhere.
//
// The rules that keep it from being annoying:
//  - Debounced: nothing goes out for a while after the turn starts (3 min email, 15 s push); at the end of the wait the
//    turn is re-read from the live table, and if it moved on, passed or timed out, nothing is sent.
//  - Not if they are here: anyone with a table page open, or any request in the last 3 minutes, is looking at it.
//  - Not for fast clocks: a turn shorter than 15 min (email) or 2 min (push) is over before a message could help.
//  - Throttled: at most one message per player per table per 20 minutes, and a daily cap per channel.
//  - Opt-out is easy and respected: email, push and each game are separate switches; every email carries a one-click
//    unsubscribe (and the List-Unsubscribe header). Tables with bots never send, same as Slack.
//  - Public facts only: never cards, begs or anything private.
// Both channels are no-ops without their keys (RESEND_API_KEY / POSTMARK_SERVER_TOKEN / SENDGRID_API_KEY for email,
// VAPID_PUBLIC_KEY + VAPID_PRIVATE_KEY for push), and nothing here ever blocks a game: every send is async and caught.
import crypto from 'node:crypto';
import { GameError } from './engine/game.js';
import { turnFacts, bjTurns, scumTurns, tableHasBots } from './slack.js';
import { bichosTurns } from './bichos/index.js';
import { coloniaTurns } from './colonia/index.js';
import { partyTurns } from './party/index.js';
import { describeTurn, GAMES } from './turnCopy.js';
import { turnEmail, confirmEmail, testEmail } from './emailTemplate.js';
import { cleanSubscription, endpointId, MAX_SUBS } from './push.js';

export const GRACE_MS = { email: 3 * 60e3, push: 15e3 };
export const MIN_WINDOW_MS = { email: 15 * 60e3, push: 2 * 60e3 };
export const GAP_MS = 20 * 60e3;
export const DAILY_CAP = { email: 12, push: 40 };
export const ONLINE_MS = 3 * 60e3;
const DAY = 24 * 3600e3;
const MAX_TIMER = 2 ** 31 - 1;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normEmail = (e) => (e ? String(e).trim().toLowerCase() : '');
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');

const SOURCES = {
  holdem: (t, now) => (tableHasBots(t) ? [] : [turnFacts(t, now)].filter(Boolean)),
  bj: (t, now) => bjTurns(t, now),
  scum: (t, now) => scumTurns(t, now),
  bichos: (t, now) => (tableHasBots(t) ? [] : bichosTurns(t, now)),
  colonia: (t, now) => coloniaTurns(t, now),
  party: (t, now) => partyTurns(t, now), // CPU cousins are fine; a table with fewer than two people never alerts
};
export const factsOf = (game, t, now) => { try { return (SOURCES[game](t, now) || []).map((f) => ({ ...f, game })); } catch { return []; } };

export class TurnAlerts {
  constructor({ service, mailer, pusher, bonus = null, allowGame = null, tables = {}, publicUrl = 'https://buffalobillsacademy.com', log = console, grace = GRACE_MS }) {
    this.allowGame = allowGame || (() => true);
    this.service = service; this.mailer = mailer; this.pusher = pusher; this.bonus = bonus; this.log = log; this.grace = grace;
    this.publicUrl = String(publicUrl || 'https://buffalobillsacademy.com').replace(/\/+$/, '');
    this.tables = { holdem: () => [...service.store.tables.values()], ...tables };
    this.state = service.store.loadDoc('turn-alerts', {});
    for (const k of ['pinged', 'queue', 'last']) this.state[k] ||= {};
    this.state.sent ||= {};
    if (!this.state.secret) { this.state.secret = crypto.randomBytes(32).toString('hex'); this.save(); }
    this.seen = new Map(); this.inflight = new Set(); this.timer = null; this.tries = new Map(); this.welcomed = new Map();
    this.closed = false;
    this.schedule();
  }
  now() { return this.service.now(); }
  save() { this.service.store.saveDoc('turn-alerts', this.state); }
  close() { this.closed = true; clearTimeout(this.timer); }
  /** Resolves when every send in flight has finished (tests, shutdown). */
  async idle() { while (this.inflight.size) await Promise.allSettled([...this.inflight]); }
  track(promise) { const x = promise.catch((e) => this.log.warn?.(`[turn-alerts] ${e?.message || e}`)).finally(() => this.inflight.delete(x)); this.inflight.add(x); return x; }

  // ------------------------------------------------------------------ tokens (unsubscribe, confirm)
  sign(payload) { const body = b64(payload); return `${body}.${crypto.createHmac('sha256', this.state.secret).update(body).digest('base64url').slice(0, 22)}`; }
  verify(token, kind) {
    try {
      const [body, mac] = String(token || '').split('.');
      const want = crypto.createHmac('sha256', this.state.secret).update(body).digest('base64url').slice(0, 22);
      if (!mac || mac.length !== want.length || !crypto.timingSafeEqual(Buffer.from(mac), Buffer.from(want))) return null;
      const d = JSON.parse(Buffer.from(body, 'base64url').toString());
      if (d.k !== kind || (d.x && d.x < this.now())) return null;
      return d;
    } catch { return null; }
  }
  unsubUrl(p) { return `${this.publicUrl}/email/unsubscribe?t=${this.sign({ k: 'u', p: p.id })}`; }
  manageUrl() { return `${this.publicUrl}/profile?tab=notify`; }

  // ------------------------------------------------------------------ who, where, and what they chose
  /** Where this player's turn emails go, or null. Google emails are verified; a password account's email, or any
   *  address typed in settings, is used only after the owner confirmed it from that inbox. Dev sign-ins are never trusted. */
  emailTarget(p) {
    const n = p?.notify || {};
    if (n.address) return { address: n.address, source: 'custom' };
    const g = normEmail(p?.google?.email);
    if (g && p.kind !== 'dev' && !String(p.google.sub || '').startsWith('dev:')) return { address: g, source: 'google' };
    const l = normEmail(p?.login?.email);
    if (l && (n.verified || []).includes(l)) return { address: l, source: 'account' };
    return null;
  }
  /** The address we could use if the player confirms it (an unconfirmed password-account email). */
  candidate(p) {
    if (this.emailTarget(p)) return null;
    const e = normEmail(p?.login?.email) || (p?.kind === 'dev' ? normEmail(p?.google?.email) : '');
    return e || null;
  }
  subs(p) { return p?.notify?.subs || []; }
  gameOn(p, game) { return p?.notify?.games?.[game] !== false; }
  wants(p, channel, game) {
    if (!p || p.hidden || !this.allowGame(p, game) || !this.gameOn(p, game)) return false;
    if (channel === 'email') return p.notify?.email !== false && this.mailer.enabled && !!this.emailTarget(p);
    return p.notify?.push !== false && this.pusher.enabled && this.subs(p).length > 0;
  }
  touch(pid) { this.seen.set(pid, this.now()); }
  online(pid) {
    if (this.now() - (this.seen.get(pid) || 0) < ONLINE_MS) return true;
    for (const m of this.service.here?.values?.() || []) if (m?.get?.(pid) > 0) return true;
    return false;
  }

  // ------------------------------------------------------------------ observing the games
  /** After any table change. `game` is holdem | bj | scum | bichos. Never throws, never awaits. */
  observe(game, t, actorId = null) {
    try {
      if (this.closed || (!this.mailer.enabled && !this.pusher.enabled)) return;
      const now = this.now(); let dirty = false;
      for (const f of factsOf(game, t, now)) {
        const scope = `${game}:${t.code}:${f.seat}`;
        if (this.state.pinged[scope]?.k === f.key) continue;
        this.state.pinged[scope] = { k: f.key, at: now }; dirty = true;
        if (f.playerId === actorId) continue; // their own click put it back on them: they are looking at the table
        if (this.enqueue(f)) dirty = true;
      }
      if (dirty) this.save();
      this.schedule();
    } catch (e) { this.log.warn?.(`[turn-alerts] ${e.message}`); }
  }
  /** A Barn challenge (the facts barn.onChallenge hands over). */
  challenged(f) {
    try {
      if (this.closed || (!this.mailer.enabled && !this.pusher.enabled)) return;
      if (this.enqueue({ ...f, game: 'barn', playerId: f.toId, key: `barn:${f.id}`, deadline: null, left: null })) { this.save(); this.schedule(); }
    } catch (e) { this.log.warn?.(`[turn-alerts] ${e.message}`); }
  }
  /** A player challenge was accepted: round one is waiting on the challenger (barn.onAccepted). Push only: an email would land after the wait. */
  accepted(f) {
    try {
      if (this.closed || !this.pusher.enabled) return;
      const now = this.now();
      if (this.enqueue({ ...f, game: 'barn', go: true, playerId: f.toId, key: `barn-go:${f.id}`, turnStart: now, deadline: now + f.holdMs, left: null })) { this.save(); this.schedule(); }
    } catch (e) { this.log.warn?.(`[turn-alerts] ${e.message}`); }
  }
  /** A friend has picked and the round is waiting on this player, who is not looking (barn.onWaiting, already delayed and checked). Push only, now: the pick clock is minutes. */
  waiting(f) {
    try {
      if (this.closed || !this.pusher.enabled) return;
      const p = this.service.store.players[f.toId], now = this.now(), fact = { ...f, game: 'barn', pick: true };
      if (!p || !this.wants(p, 'push', 'barn') || !this.allow(p, 'push', fact, now)) return;
      this.mark(p, 'push', fact, now); this.save();
      this.track(this.sendPush(p, fact));
    } catch (e) { this.log.warn?.(`[turn-alerts] ${e.message}`); }
  }
  enqueue(f) {
    const p = this.service.store.players[f.playerId]; const now = this.now(); const due = {};
    const window = f.deadline && f.turnStart ? f.deadline - f.turnStart : Infinity;
    for (const ch of ['email', 'push']) if (window >= MIN_WINDOW_MS[ch] && this.wants(p, ch, f.game)) due[ch] = now + this.grace[ch];
    if (!Object.keys(due).length) return false;
    const keep = { game: f.game, code: f.code, seat: f.seat, key: f.key, playerId: f.playerId, id: f.id, from: f.from, bug: f.bug, yours: f.yours, stake: f.stake, ...(f.squad ? { squad: f.squad } : {}), ...(f.go ? { go: true } : {}) };
    this.state.queue[`${f.playerId}|${f.key}`] = { f: keep, due };
    return true;
  }
  /** Re-read the live table: the fact if that exact turn is still waiting on that player, else null. */
  still(f) {
    const now = this.now();
    if (f.game === 'barn' && f.go) return this.fightHeld?.(f.id) ? { ...f, left: null } : null;
    if (f.game === 'barn') return this.challengeOpen?.(f.id) ? { ...f, left: null } : null;
    for (const t of this.tables[f.game]?.() || []) if (t.code === f.code) return factsOf(f.game, t, now).find((x) => x.key === f.key && x.playerId === f.playerId) || null;
    return null;
  }

  schedule() {
    clearTimeout(this.timer); this.timer = null;
    if (this.closed) return;
    let next = Infinity;
    for (const e of Object.values(this.state.queue)) for (const at of Object.values(e.due)) next = Math.min(next, at);
    if (next === Infinity) return;
    this.timer = setTimeout(() => { this.drain(); }, Math.min(MAX_TIMER, Math.max(250, next - this.now())));
    this.timer.unref?.();
  }
  /** Send what is due (tests call this after moving the clock). Resolves when those sends finish. */
  async drain() {
    if (this.closed) return;
    const now = this.now(); let dirty = false;
    for (const [qk, e] of Object.entries(this.state.queue)) {
      for (const ch of Object.keys(e.due)) {
        if (e.due[ch] > now) continue;
        delete e.due[ch]; dirty = true;
        const p = this.service.store.players[e.f.playerId]; const live = this.still(e.f);
        if (!live || !this.wants(p, ch, e.f.game) || this.online(p.id) || !this.allow(p, ch, e.f, now)) continue;
        this.mark(p, ch, e.f, now);
        this.track(ch === 'email' ? this.sendEmail(p, live) : this.sendPush(p, live));
      }
      if (!Object.keys(e.due).length) delete this.state.queue[qk];
    }
    if (dirty) { this.prune(now); this.save(); }
    this.schedule();
    await this.idle();
  }
  // throttle: one per player per table per GAP, and a daily cap per channel
  allow(p, ch, f, now) {
    const tag = describeTurn(f).tag;
    if (now - (this.state.last[`${p.id}|${ch}|${tag}`] || 0) < GAP_MS) return false;
    return (this.state.sent[`${p.id}|${ch}`] || []).filter((t) => now - t < DAY).length < DAILY_CAP[ch];
  }
  mark(p, ch, f, now) {
    this.state.last[`${p.id}|${ch}|${describeTurn(f).tag}`] = now;
    const k = `${p.id}|${ch}`; this.state.sent[k] = [...(this.state.sent[k] || []).filter((t) => now - t < DAY), now];
  }
  prune(now) {
    for (const [k, t] of Object.entries(this.state.last)) if (now - t > 2 * DAY) delete this.state.last[k];
    for (const [k, v] of Object.entries(this.state.pinged)) if (now - v.at > 30 * DAY) delete this.state.pinged[k];
    for (const [k, v] of Object.entries(this.state.sent)) { const keep = v.filter((t) => now - t < DAY); if (keep.length) this.state.sent[k] = keep; else delete this.state.sent[k]; }
  }

  // ------------------------------------------------------------------ delivery
  mailHeaders(p) { return { 'List-Unsubscribe': `<${this.unsubUrl(p)}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' }; }
  /** Educational promptness line for Hold'em and Scum turn reminders only; empty otherwise. */
  promptnessLine(p, f) {
    try {
      if (!this.promptnessNote || (f.game !== 'holdem' && f.game !== 'scum')) return '';
      return this.promptnessNote(p.id) || '';
    } catch { return ''; }
  }
  async sendEmail(p, f) {
    const to = this.emailTarget(p)?.address; if (!to) return { ok: false };
    const m = turnEmail(f, { publicUrl: this.publicUrl, unsubUrl: this.unsubUrl(p), manageUrl: this.manageUrl() });
    const note = this.promptnessLine(p, f);
    return this.mailer.send({ to, subject: m.subject, html: note ? m.html + '<p style="color:#6b5a45;font-size:13px">' + note + '</p>' : m.html, text: note ? m.text + '\n\n' + note : m.text, headers: this.mailHeaders(p) });
  }
  async sendPush(p, f) {
    const d = describeTurn(f);
    const note = this.promptnessLine(p, f);
    return this.pushTo(p, { title: d.title, body: [d.lines.join(' · '), note].filter(Boolean).join(' · '), url: d.path, tag: d.tag, game: d.game });
  }
  /** Push to all of a player's devices; devices whose subscription the browser says is gone are dropped. */
  /** The recipient's open-turn count for the Home Screen icon badge (a non-negative integer), or null when it can't be
   *  worked out, in which case the push carries no `badge` and the device keeps the number it already shows. */
  badgeFor(p) {
    if (!p || typeof this.openTurnCount !== 'function') return null;
    try {
      const n = this.openTurnCount(p);
      return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : null;
    } catch { return null; }
  }
  /** A payload with the player's current open-turn count attached as `badge` (unchanged when unknown). */
  withBadge(p, payload) {
    const badge = this.badgeFor(p);
    return badge == null ? payload : { ...payload, badge };
  }
  /** Push to all of a player's devices; devices whose subscription the browser says is gone are dropped.
   *  Every push to a known player carries `badge`, their open-turn count, so the Home Screen icon stays right. */
  async pushTo(p, payload, perDevice = null) {
    let ok = false; const gone = [];
    payload = this.withBadge(p, payload);
    for (const s of [...this.subs(p)]) {
      const r = await this.pusher.send(s, perDevice ? { ...payload, ...perDevice(s) } : payload);
      if (r.ok) ok = true; else if (r.gone) gone.push(s.id);
    }
    if (gone.length) { p.notify.subs = this.subs(p).filter((s) => !gone.includes(s.id)); this.service.store.savePlayers(); }
    return { ok };
  }

  // ------------------------------------------------------------------ settings (the player's own)
  notify(p) { return (p.notify ||= {}); }
  status(p) {
    const n = p.notify || {}; const t = this.emailTarget(p); const subs = this.subs(p);
    return {
      email: { available: this.mailer.enabled, on: n.email !== false, address: t?.address || null, source: t?.source || null, pending: n.pending?.email || null, candidate: this.candidate(p) },
      push: { available: this.pusher.enabled, key: this.pusher.publicKey, on: n.push !== false, devices: subs.length, standalone: subs.some((s) => s.standalone) },
      games: Object.fromEntries(Object.entries(GAMES).filter(([k]) => this.allowGame(p, k)).map(([k, label]) => [k, { label, on: this.gameOn(p, k) }])),
      bonus: this.bonus ? { state: this.bonus.status(p), cash: 1000, smokes: 10 } : null,
    };
  }
  setPrefs(p, body = {}) {
    const n = this.notify(p);
    for (const ch of ['email', 'push']) if (typeof body[ch] === 'boolean') { if (body[ch]) delete n[ch]; else n[ch] = false; }
    if (body.games && typeof body.games === 'object') {
      n.games ||= {};
      for (const k of Object.keys(GAMES)) if (typeof body.games[k] === 'boolean') { if (body.games[k]) delete n.games[k]; else n.games[k] = false; }
      if (!Object.keys(n.games).length) delete n.games;
    }
    this.service.store.savePlayers();
    return this.status(p);
  }
  throttle(p, what, max) {
    const now = this.now(); const k = `${what}|${p.id}`; const list = (this.tries.get(k) || []).filter((x) => now - x < 3600e3);
    if (list.length >= max) throw new GameError('Too many tries. Wait a bit and try again.', 429);
    list.push(now); this.tries.set(k, list);
  }
  /** "Send my turn emails here": a typed address is only used once its owner taps the confirm link we mail to it. */
  async setEmail(p, raw) {
    if (!this.mailer.enabled) throw new GameError('Email alerts are not switched on yet.', 503);
    const email = normEmail(raw);
    if (!EMAIL_RE.test(email) || email.length > 200) throw new GameError('Enter a valid email address.');
    if (this.emailTarget(p)?.address === email) return this.status(p);
    this.throttle(p, 'confirm', 5);
    const n = this.notify(p); n.pending = { email, at: this.now() };
    this.service.store.savePlayers();
    const m = confirmEmail({ name: p.name, address: email, confirmUrl: `${this.publicUrl}/email/confirm?t=${this.sign({ k: 'c', p: p.id, e: email, x: this.now() + 7 * DAY })}`, unsubUrl: `${this.publicUrl}/email/stop?t=${this.sign({ k: 's', e: email })}` });
    const r = await this.mailer.send({ to: email, ...m });
    if (!r.ok) throw new GameError("Couldn't send the confirmation just now. Try again in a minute.", 502);
    return this.status(p);
  }
  /** The link in the confirmation email. Returns the player or null. */
  confirm(token) {
    const d = this.verify(token, 'c'); const p = d && this.service.store.players[d.p]; if (!p) return null;
    if (this.stopped(d.e)) return null;
    const n = this.notify(p); delete n.pending; delete n.email;
    if (normEmail(p.login?.email) === d.e) n.verified = [...new Set([...(n.verified || []), d.e])]; else n.address = d.e;
    this.service.store.savePlayers();
    return p;
  }
  /** "Never email this address" from a confirmation mail somebody did not ask for: remembered by address. */
  stop(token) { const d = this.verify(token, 's'); if (!d) return false; (this.state.stopped ||= {})[d.e] = this.now(); this.save(); return true; }
  stopped(email) { return !!this.state.stopped?.[email]; }
  clearEmail(p) { const n = this.notify(p); delete n.address; delete n.pending; this.service.store.savePlayers(); return this.status(p); }
  /** One-click unsubscribe. Returns the player (or null for a bad link). */
  unsubscribe(token, on = false) {
    const d = this.verify(token, 'u'); const p = d && this.service.store.players[d.p]; if (!p) return null;
    const n = this.notify(p); if (on) delete n.email; else n.email = false;
    this.service.store.savePlayers();
    return p;
  }
  async test(p, channel) {
    if (channel === 'push') {
      if (!this.pusher.enabled) throw new GameError('Push alerts are not switched on yet.', 503);
      if (!this.subs(p).length) throw new GameError('Tap Notify me on this device first.');
      this.throttle(p, 'test', 6);
      const r = await this.pushTo(p, { title: 'Calhoun here', body: 'Push is working. I\u2019ll tip you off when it\u2019s your turn.', url: '/', tag: 'test' });
      if (!r.ok) throw new GameError("Couldn't reach your device just now.", 502);
      return { sent: true };
    }
    if (!this.mailer.enabled) throw new GameError('Email alerts are not switched on yet.', 503);
    const to = this.emailTarget(p)?.address; if (!to) throw new GameError('Confirm an email address first.');
    this.throttle(p, 'test', 6);
    const m = testEmail({ name: p.name, publicUrl: this.publicUrl, unsubUrl: this.unsubUrl(p), manageUrl: this.manageUrl() });
    const r = await this.mailer.send({ to, ...m, headers: this.mailHeaders(p) });
    if (!r.ok) throw new GameError("Couldn't send just now. Try again in a minute.", 502);
    return { sent: true };
  }

  // ------------------------------------------------------------------ push subscriptions and the first-push bonus
  /** The installed app (or a tab) subscribed. Stores the device, switches push on, sends the welcome push that carries
   *  the bonus nonce when the app says it is running installed. Returns the new status. */
  async subscribe(p, { subscription, standalone }) {
    if (!this.pusher.enabled) throw new GameError('Push alerts are not switched on yet.', 503);
    const sub = cleanSubscription(subscription);
    if (!sub) throw new GameError("That device can't take push alerts.", 400);
    const n = this.notify(p); const id = endpointId(sub.endpoint); const now = this.now();
    const rest = (n.subs || []).filter((s) => s.id !== id);
    const mine = { id, ...sub, at: now, standalone: standalone === true };
    n.subs = [...rest, mine].slice(-MAX_SUBS); delete n.push;
    this.service.store.savePlayers();
    const wk = `${p.id}|${id}`; const last = this.welcomed.get(wk) || 0; // at most one welcome a minute per device
    if (now - last > 60e3) {
      this.welcomed.set(wk, now);
      const nonce = this.bonus?.issue(p, id, mine.standalone) || null;
      const payload = { title: 'Calhoun here', body: nonce ? 'You\u2019re on the list, partner. Hang on, something\u2019s coming your way.' : 'Push is live, partner. I\u2019ll tip you off when it\u2019s your turn.', url: '/', tag: 'welcome', ...(nonce ? { ack: nonce } : {}) };
      await this.pusher.send(mine, this.withBadge(p, payload)).then((r) => { if (r.gone) { n.subs = n.subs.filter((s) => s.id !== id); this.service.store.savePlayers(); } });
    }
    return this.status(p);
  }
  unsubscribePush(p, endpoint) {
    const id = endpoint ? endpointId(String(endpoint)) : null; const n = this.notify(p);
    n.subs = id ? this.subs(p).filter((s) => s.id !== id) : [];
    this.service.store.savePlayers();
    return this.status(p);
  }
  /** The service worker's ack of a delivered push (no session needed: the nonce itself is the proof of delivery). */
  ack(nonce, standalone) { return this.bonus ? this.bonus.ack(nonce, standalone) : { granted: false, reason: 'off' }; }
}
