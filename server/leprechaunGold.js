// Leprechaun Gold: a one-night event run by Guntrad. $15,000 of play money for anyone with push notifications on,
// gone at 9:00 AM MT on December 23, 2026: the chip leader keeps it, second keeps half, everyone else gives it back,
// even into a negative bankroll. A negative bankroll is Foreman's debt, cleared by his math worksheet.
//
// MONEY: each player's event state is p.leprechaun, saved in the SAME players.json write as the bankroll change, so a
// restart can never grant or claw back twice. /data/leprechaun-gold.json keeps the device map, the worksheets and the
// settlement stamp. Only players who actually received the gold are ever clawed back.
import crypto from 'node:crypto';
import { GameError } from './engine/game.js';
import { cents, fmt } from './accounts.js';
import { buildWorksheet, isRight, QUESTION_COUNT } from './foremanMath.js';

export const GOLD = 15000;
export const KEEP = [GOLD, GOLD / 2];                                // first place, second place; everyone after keeps nothing
export const ENDS_AT = Date.parse('2026-12-23T09:00:00-07:00');      // 9:00 AM Mountain
const ICON = '/icons/guntrad-192.png';
const RETRY_MS = 10 * 60e3;
const MAX_TIMER = 2 ** 31 - 1;

export const GRANT_PUSH = {
  title: 'Guntrad: $15,000 in Leprechaun Gold',
  body: 'It\u2019s on your bankroll. Gone 9:00 AM MT tomorrow. Chip leader keeps it, 2nd keeps $7,500, the rest is smoke. Go negative and the Foreman gives you 5 minutes of 9th grade math.',
  url: '/?gold=1', tag: 'leprechaun-gold', icon: ICON,
};

export function vanishPush({ rank, clawback, bankroll }) {
  const base = { title: 'Guntrad: the gold is gone', url: '/?gold=1', tag: 'leprechaun-vanish', icon: ICON };
  if (bankroll < 0) return { ...base, url: '/worksheet', body: `9:00 sharp. I took back $${fmt(clawback)} and you\u2019re $${fmt(-bankroll)} in the hole. The Foreman has a math worksheet with your name on it.` };
  if (rank === 1) return { ...base, body: 'Chip leader. The whole $15,000 stays with you. Don\u2019t make it weird.' };
  if (rank === 2) return { ...base, body: 'Second place. You keep $7,500. I kept the other half. House rules.' };
  return { ...base, body: `Poof. $${fmt(clawback)} of Leprechaun Gold went back where it came from. You\u2019re still in the black. Barely noir.` };
}

export class LeprechaunGold {
  constructor({ service, accounts, pusher, enabled = true, endsAt = ENDS_AT, sweepDelayMs = 3000, log = console }) {
    this.service = service; this.store = service.store; this.accounts = accounts; this.pusher = pusher; this.log = log;
    this.enabled = !!enabled && !!pusher?.enabled; this.endsAt = endsAt;
    this.doc = this.store.loadDoc('leprechaun-gold', {});
    this.doc.devices ||= {}; this.doc.worksheets ||= {};
    this.claiming = new Map(); this.inflight = new Set(); this.timers = []; this.quiet = false; this.closed = false;
    this.schedule();
    // On boot: settle if 9:00 passed while we were down, otherwise pay everyone who already has notifications on.
    if (this.now() >= this.endsAt) this.later(() => this.tick(), 0);
    else if (this.enabled) this.later(() => this.sweep(), sweepDelayMs);
  }
  now() { return this.service.now(); }
  live() { return this.enabled && this.now() < this.endsAt; }
  save() { this.store.saveDoc('leprechaun-gold', this.doc); }
  later(fn, ms) {
    const t = setTimeout(() => { if (!this.closed) this.track(Promise.resolve().then(fn)); }, Math.min(MAX_TIMER, Math.max(0, ms)));
    t.unref?.(); this.timers.push(t); return t;
  }
  track(promise) { const x = promise.catch((e) => this.log.warn?.(`[leprechaun] ${e?.message || e}`)).finally(() => this.inflight.delete(x)); this.inflight.add(x); return x; }
  async idle() { while (this.inflight.size) await Promise.allSettled([...this.inflight]); }
  close() { this.closed = true; this.timers.forEach(clearTimeout); }
  schedule() {
    const wait = this.endsAt - this.now();
    if (wait <= 0) return;
    // a timer can fire a hair early: tick() checks the clock, and we re-arm until it has really passed
    this.later(() => { this.tick(); this.schedule(); }, Math.max(250, wait));
  }

  // ------------------------------------------------------------------ claiming
  eligible(p) { return !!p && !!(p.google || p.login) && !p.hidden && !p.bot; }
  subs(p) { return p?.notify?.push === false ? [] : p?.notify?.subs || []; }
  freeSubs(p) { return this.subs(p).filter((s) => !this.doc.devices[s.id] || this.doc.devices[s.id] === p.id); }
  claimed(p) { return !!p?.leprechaun?.claimedAt; }

  /** Pay one player if they qualify. Safe to call any number of times. { granted, reason? } */
  claim(p) {
    if (!p) return Promise.resolve({ granted: false, reason: 'sign_in' });
    const running = this.claiming.get(p.id);
    if (running) return running;
    const job = this.tryClaim(p.id).finally(() => this.claiming.delete(p.id));
    this.claiming.set(p.id, job);
    return job;
  }
  async tryClaim(pid) {
    const no = (reason) => ({ granted: false, reason });
    const p = this.store.players[pid];
    if (!this.enabled) return no('off');
    if (this.now() >= this.endsAt) return no('over');
    if (!this.eligible(p)) return no('sign_in');
    if (this.claimed(p)) return no('claimed');
    if (!this.subs(p).length) return no('no_push');
    const devices = this.freeSubs(p);
    if (!devices.length) return no('device'); // this phone already collected under another name
    // Guntrad's push goes first: a subscription the push service rejects is not "notifications on", and earns nothing.
    const reached = []; const dead = [];
    for (const s of devices) {
      const r = await this.pusher.send(s, GRANT_PUSH);
      if (r.ok) reached.push(s.id); else if (r.gone) dead.push(s.id);
    }
    const now = this.store.players[pid]; // the record may have been replaced while we waited
    if (!now) return no('sign_in');
    if (dead.length && now.notify?.subs) { now.notify.subs = now.notify.subs.filter((s) => !dead.includes(s.id)); this.store.savePlayers(); }
    if (this.claimed(now)) return no('claimed');
    if (this.now() >= this.endsAt) return no('over');
    const ids = reached.filter((id) => !this.doc.devices[id] || this.doc.devices[id] === pid);
    if (!ids.length) return no('push_failed');
    for (const id of ids) this.doc.devices[id] = pid;
    this.save();
    this.accounts.ensure(now);
    now.leprechaun = { claimedAt: this.now(), amount: GOLD };
    this.accounts.change(now, GOLD, 'leprechaun-gold', 'Leprechaun Gold from Guntrad (vanishes Dec 23, 9:00 AM MT)', { save: false, notify: false });
    this.store.savePlayers();
    this.accounts.publish(now, now.txns.at(-1));
    return { granted: true };
  }
  /** Everyone who already has notifications on, one at a time. Retries later for any push that did not go through. */
  async sweep() {
    if (!this.live()) return;
    for (const p of Object.values(this.store.players)) {
      if (this.closed || !this.live()) return;
      if (this.eligible(p) && !this.claimed(p) && this.subs(p).length) await this.claim(p);
    }
    this.later(() => this.sweep(), RETRY_MS);
  }

  // ------------------------------------------------------------------ 9:00 AM
  chips(p) { return cents(p.bankroll + this.service.chipsInPlay(p.id)); } // bankroll plus poker stacks and chips in the pot
  tick() {
    if (this.quiet || this.doc.settledAt || this.now() < this.endsAt) return;
    this.settle();
  }
  settle() {
    if (this.doc.settledAt || this.now() < this.endsAt) return;
    const claimants = Object.values(this.store.players).filter((p) => this.claimed(p));
    if (!claimants.length) { this.quiet = true; return; } // nobody ever had gold: nothing to take, nothing to write
    const due = claimants.filter((p) => !p.leprechaun.settledAt)
      .map((p) => ({ p, total: this.chips(this.accounts.ensure(p)) }))
      .sort((a, b) => b.total - a.total || a.p.leprechaun.claimedAt - b.p.leprechaun.claimedAt || a.p.id.localeCompare(b.p.id));
    const at = this.now(); const posted = [];
    due.forEach(({ p, total }, i) => {
      const clawback = GOLD - (KEEP[i] || 0);
      p.leprechaun = { ...p.leprechaun, settledAt: at, rank: i + 1, total, clawback };
      if (!clawback) return;
      // force: this is the one debit allowed to take a bankroll below zero
      this.accounts.change(p, -clawback, 'leprechaun-vanish', `Leprechaun Gold vanished (${i === 1 ? '2nd place keeps half' : 'not in the top two'})`, { force: true, save: false, notify: false });
      posted.push([p, p.txns.at(-1)]);
    });
    this.store.savePlayers(); // every clawback and every marker in one atomic write
    for (const [p, entry] of posted) this.accounts.publish(p, entry);
    this.doc.settledAt = at;
    this.save();
    this.track(this.tell());
  }
  /** One 9:00 push per claimant, marked before it is sent so a restart never repeats it. */
  async tell() {
    if (!this.pusher?.enabled) return;
    for (const p of Object.values(this.store.players)) {
      const g = p.leprechaun;
      if (!g?.settledAt || g.toldAt) continue;
      g.toldAt = this.now(); this.store.savePlayers();
      const payload = vanishPush({ rank: g.rank, clawback: g.clawback, bankroll: p.bankroll });
      for (const s of this.subs(p)) await this.pusher.send(s, payload);
    }
  }

  // ------------------------------------------------------------------ what the page shows
  summary(p) {
    this.tick();
    const g = p?.leprechaun;
    const state = g?.settledAt || (this.now() >= this.endsAt && g) ? 'over' : this.live() ? 'live' : 'off';
    return {
      state, endsAt: this.endsAt, amount: GOLD, claimed: !!g?.claimedAt,
      result: g?.settledAt ? { rank: g.rank, clawback: g.clawback, kept: GOLD - g.clawback } : null,
      debt: p && p.bankroll < 0 ? cents(-p.bankroll) : 0,
    };
  }
  view(p) {
    return { ...this.summary(p), now: this.now(), pushKey: this.live() ? this.pusher.publicKey : null, signedIn: this.eligible(p), hasPush: !!p && this.subs(p).length > 0 };
  }

  // ------------------------------------------------------------------ the Foreman's worksheet
  tableChips(p) { return cents(this.service.chipsInPlay(p.id) + (this.service.bj?.chipsOf(p.id) || 0)); }
  sheetFor(p) {
    let w = this.doc.worksheets[p.id];
    if (!w || w.paidAt) {
      const seed = crypto.randomBytes(4).readUInt32BE(0);
      w = this.doc.worksheets[p.id] = { seed, createdAt: this.now(), problems: buildWorksheet(seed), tries: 0 };
      this.save();
    }
    return w;
  }
  /** Questions only: the answers stay here. */
  worksheet(p) {
    this.tick();
    this.accounts.ensure(p);
    const paid = this.doc.worksheets[p.id]?.paidAt || null;
    if (p.bankroll >= 0) return { debt: 0, paidAt: paid, questions: [] };
    const w = this.sheetFor(p);
    return { debt: cents(-p.bankroll), paidAt: null, tableChips: this.tableChips(p), questions: w.problems.map((q, i) => ({ id: i, topic: q.topic, text: q.text })) };
  }
  submit(p, answers) {
    this.tick();
    this.accounts.ensure(p);
    if (p.bankroll >= 0) return { debt: 0, passed: false, paidAt: this.doc.worksheets[p.id]?.paidAt || null, results: [] };
    if (!Array.isArray(answers) || answers.length !== QUESTION_COUNT) throw new GameError('Send all twelve answers.', 400);
    const w = this.sheetFor(p);
    const results = w.problems.map((q, i) => isRight(answers[i], q.answer));
    w.tries = (w.tries || 0) + 1;
    const owed = cents(-p.bankroll);
    if (!results.every(Boolean)) { this.save(); return { debt: owed, passed: false, results }; }
    // chips still on a table are this player's own money: they pay first, or the debt would be forgiven around them
    const chips = this.tableChips(p);
    if (chips > 0) { this.save(); return { debt: owed, passed: false, results, tableChips: chips }; }
    this.accounts.change(p, owed, 'foreman-math', 'Foreman\u2019s math worksheet: PAID IN FULL');
    w.paidAt = this.now(); w.paid = owed; this.save();
    return { debt: 0, passed: true, paidAt: w.paidAt, paid: owed, results };
  }
}
