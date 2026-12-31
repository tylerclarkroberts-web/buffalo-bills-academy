// Bot Detention. Security only comes for proof: missed human checks on top of automation evidence (engine/detention.js).
// While detained, every play write answers 423 until the Back Room's escape puzzle is solved. Nothing here ever reads
// or writes a balance, a stack or a ledger. State: DATA_DIR/detention.json.
import crypto from 'node:crypto';
import { Resvg } from '@resvg/resvg-js';
import { GameError } from './engine/game.js';
import { RULES, SCRIPT_AGENT, STAGES, BREAKERS, robotic, proven, evidenceSummary, puzzle, stageArt, checkArt } from './engine/detention.js';

const png = (svg) => `data:image/png;base64,${new Resvg(svg).render().asPng().toString('base64')}`;
const newId = () => crypto.randomBytes(12).toString('base64url');
const code = () => String(crypto.randomInt(10_000)).padStart(4, '0');
const PASSIVE = /^\/(detention|admin|usage)(\/|$)/; // never locked
const TAPS = /^\/(bj\/tables\/[^/]+\/(bet|action)|tables\/[^/]+\/action|slots(\/(hobbit-hole|kyle-the-lamanite))?\/spin)\/?$/; // one person, one tap
const HISTORY_MAX = 200;

export class Detention {
  /** `exempt(player)` = admins: never checked, never auto-detained. `automation` off for local dev and e2e browsers. */
  constructor({ store, now = () => Date.now(), exempt = () => false, automation = true, rules = RULES }) {
    Object.assign(this, { store, now, exempt, automation, rules });
    this.doc = store.loadDoc('detention', {});
    this.doc.active ||= {}; this.doc.evidence ||= {}; this.doc.history ||= [];
    this.counts = new Map(); // in memory only: recent trips and tap times
    this.art = new Map();
    this.onDetain = null;
  }
  save() { this.store.saveDoc('detention', this.doc); }
  incident(id) { return this.doc.active[id] || null; }
  isDetained(id) { return !!this.doc.active[id]; }

  // ---------------- evidence ----------------
  record(id) {
    const e = (this.doc.evidence[id] ||= { signals: [], fails: [], streak: 0, check: null, passedAt: 0 });
    const t = this.now();
    e.signals = e.signals.filter((s) => t - s.at < this.rules.signalMs);
    e.fails = e.fails.filter((s) => t - s.at < this.rules.failMs);
    if (!e.fails.length) e.streak = 0;
    return e;
  }
  trip(key, windowMs) {
    const t = this.now();
    const list = (this.counts.get(key) || []).filter((x) => t - x < windowMs);
    list.push(t); this.counts.set(key, list.slice(-100));
    return list.length;
  }
  signal(player, kind, detail = '') {
    if (!player || this.exempt(player) || this.isDetained(player.id)) return;
    const e = this.record(player.id);
    const have = e.signals.find((s) => s.kind === kind);
    if (have) {
      if (this.now() - have.at < 60_000) return; // already on file; no need to rewrite it on every request
      Object.assign(have, { at: this.now(), detail });
    } else e.signals.push({ kind, at: this.now(), detail });
    this.maybeCheck(e);
    this.save();
  }
  /** The API's write bucket ran dry. */
  flood(player) {
    if (player && this.trip(`flood:${player.id}`, this.rules.floodMs) >= this.rules.floodTrips) this.signal(player, 'flood', `${this.rules.floodTrips}+ rejected writes in a minute`);
  }
  /** A game's own "one at a time" refusal. */
  paceTrip(player) {
    if (player && this.trip(`pace:${player.id}`, this.rules.paceMs) >= this.rules.paceTrips) this.signal(player, 'pacing', `${this.rules.paceTrips}+ in five minutes`);
  }
  /** The Foreman's sum, answered correctly `ms` after it was written. */
  answered(player, ms) {
    if (ms > 0 && ms < this.rules.fastAnswerMs && this.trip(`fast:${player.id}`, this.rules.signalMs) >= this.rules.fastAnswers) this.signal(player, 'reaction', `sums solved in ${Math.max(0, Math.round(ms))} ms`);
  }
  pasted(player) {
    if (this.trip(`paste:${player.id}`, this.rules.signalMs) >= this.rules.pasteTrips) this.signal(player, 'paste');
  }

  // ---------------- the human check ----------------
  maybeCheck(e) {
    if (e.check || !e.signals.length || this.now() - e.passedAt < this.rules.passGraceMs) return;
    e.check = { id: newId(), code: code(), issuedAt: this.now(), shownAt: 0, blocked: 0, refreshes: 0 };
  }
  /** Settles a check whose time ran out. Only a check that was shown, or hammered past, counts as missed. */
  settle(player) {
    const e = this.doc.evidence[player.id], c = e?.check;
    if (!c) return;
    const t = this.now(), r = this.rules;
    if (c.shownAt) { if (t > c.shownAt + r.checkMs) this.miss(player, 'expired'); return; }
    if (c.blocked >= r.ignoredAttempts && t - c.issuedAt >= r.ignoredAfterMs) this.miss(player, 'ignored');
    else if (t - c.issuedAt > r.unseenMs) { e.check = null; this.save(); }
  }
  miss(player, how) {
    const e = this.record(player.id);
    e.check = null; e.fails.push({ at: this.now(), how }); e.streak += 1;
    if (!this.exempt(player) && proven(e, this.rules)) this.detain(player, { summary: evidenceSummary(e), by: 'auto' });
    else { this.maybeCheck(e); this.save(); }
  }
  checkView(id) {
    const c = this.doc.evidence[id]?.check;
    if (!c) return null;
    const key = `check:${c.id}:${c.code}`;
    if (!this.art.has(key)) this.art.set(key, png(checkArt(c.code, c.id + c.code)));
    return { id: c.id, image: this.art.get(key), msLeft: c.shownAt ? Math.max(0, c.shownAt + this.rules.checkMs - this.now()) : this.rules.checkMs, refreshes: this.rules.refreshes - c.refreshes };
  }
  liveCheck(player, id) {
    this.settle(player);
    const c = this.doc.evidence[player.id]?.check;
    if (!c || c.id !== id) throw new GameError('That check is over.', 409);
    return c;
  }
  seenCheck(player, id) { const c = this.liveCheck(player, id); if (!c.shownAt) { c.shownAt = this.now(); this.save(); } return this.status(player); }
  refreshCheck(player, id) {
    const c = this.liveCheck(player, id);
    if (c.refreshes >= this.rules.refreshes) throw new GameError('No more new pictures.', 429);
    c.refreshes += 1; c.code = code(); this.save();
    return this.status(player);
  }
  answerCheck(player, id, answer) {
    const c = this.liveCheck(player, id);
    if (String(answer ?? '').replace(/\s/g, '') !== c.code) {
      this.miss(player, 'wrong');
      return { passed: false, ...this.status(player) };
    }
    Object.assign(this.doc.evidence[player.id], { signals: [], fails: [], streak: 0, check: null, passedAt: this.now() }); // a person: wipe the slate
    this.forgetCounts(player.id); this.save();
    return { passed: true, ...this.status(player) };
  }
  forgetCounts(id) { for (const k of this.counts.keys()) if (k.endsWith(`:${id}`)) this.counts.delete(k); }

  // ---------------- detain / release ----------------
  detain(player, { summary, by, preview = false }) {
    if (this.doc.active[player.id]) return this.doc.active[player.id];
    const inc = { id: newId(), playerId: player.id, name: player.name, summary, by, preview, seed: crypto.randomBytes(16).toString('hex'), at: this.now(),
      escortSeen: false, roomAt: 0, stepAt: 0, done: [], gen: {}, wrong: 0, retryAt: 0, lockedUntil: 0 };
    this.doc.active[player.id] = inc;
    const e = this.doc.evidence[player.id]; if (e) e.check = null;
    this.log('detained', inc);
    this.save();
    this.onDetain?.(player.id);
    return inc;
  }
  release(id, how) {
    const inc = this.doc.active[id];
    if (!inc) throw new GameError('That player is not detained.', 404);
    delete this.doc.active[id];
    if (!inc.preview) this.doc.evidence[id] = { signals: [], fails: [], streak: 0, check: null, passedAt: this.now() };
    this.forgetCounts(id);
    this.log(how, inc);
    this.save();
  }
  log(type, inc) {
    this.doc.history.push({ type, at: this.now(), playerId: inc.playerId, name: inc.name, incidentId: inc.id, summary: inc.summary, preview: inc.preview });
    this.doc.history = this.doc.history.slice(-HISTORY_MAX);
  }

  // ---------------- the Back Room ----------------
  picture(inc, kind, p) {
    const key = `${inc.id}:${kind}:${JSON.stringify(inc.gen)}`;
    if (!this.art.has(key)) { if (this.art.size > 200) this.art.clear(); this.art.set(key, png(stageArt(kind, inc.seed, inc.gen, p))); }
    return this.art.get(key);
  }
  /** What the detained player may see: pictures only, and only for the locks already opened. Never an answer. */
  view(id) {
    const inc = this.doc.active[id];
    if (!inc) return null;
    const p = puzzle(inc.seed, inc.gen), has = (s) => inc.done.includes(s);
    const images = { monitor: this.picture(inc, 'monitor', p) };
    if (has('cabinet')) Object.assign(images, { memo: this.picture(inc, 'memo', p), diagram: this.picture(inc, 'diagram', p) });
    if (has('breakers')) images.stickers = this.picture(inc, 'stickers', p);
    return { id: inc.id, detainedAt: inc.at, summary: inc.summary, preview: inc.preview, escortSeen: inc.escortSeen, done: [...inc.done],
      breakers: BREAKERS, lockedMs: Math.max(0, inc.lockedUntil - this.now()), images };
  }
  status(player) {
    this.settle(player);
    return { detention: this.view(player.id), check: this.isDetained(player.id) ? null : this.checkView(player.id) };
  }
  mine(player, incidentId) {
    const inc = this.doc.active[player.id];
    if (!inc || inc.id !== incidentId) throw new GameError('There is no open incident with that number.', 409);
    return inc;
  }
  escortSeen(player, incidentId) {
    const inc = this.mine(player, incidentId);
    if (!inc.escortSeen) { inc.escortSeen = true; inc.roomAt = this.now(); this.save(); }
    return this.status(player);
  }
  stage(player, incidentId, stage, answer) {
    const inc = this.mine(player, incidentId), t = this.now(), r = this.rules;
    const next = STAGES[inc.done.length];
    if (!next || stage !== next) throw new GameError('That lock will not budge yet.', 409);
    if (t < inc.lockedUntil) throw new GameError('The lock is jammed. Give it a moment.', 429);
    if (t < inc.retryAt || t - (inc.stepAt || inc.roomAt || inc.at) < r.stageMs) throw new GameError('Slow down. The camera is watching.', 429);
    const p = puzzle(inc.seed, inc.gen);
    const right = stage === 'breakers' ? Array.isArray(answer) && answer.join() === p.breakers.join() : String(answer ?? '') === p[stage];
    if (!right) {
      inc.wrong += 1; inc.retryAt = t + r.retryMs;
      if (inc.wrong >= r.wrongLimit) { inc.wrong = 0; inc.lockedUntil = t + r.lockoutMs; inc.gen[stage] = (inc.gen[stage] || 0) + 1; } // re-keyed: guessing never converges
      this.save();
      return { correct: false, ...this.status(player) };
    }
    inc.done.push(stage); inc.wrong = 0; inc.retryAt = 0; inc.stepAt = t; this.save();
    return { correct: true, ...this.status(player) };
  }
  escape(player, incidentId) {
    const inc = this.mine(player, incidentId);
    if (!STAGES.every((s) => inc.done.includes(s))) throw new GameError('The door is still locked.', 409);
    this.release(player.id, 'escaped');
    return { released: true };
  }

  // ---------------- middleware ----------------
  /** Sits in front of every API route: detained players cannot play, and a pending check holds play until answered. */
  guard = (req, res, next) => {
    const p = req.player;
    if (!p || req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') return next();
    const path = req.path.toLowerCase();
    if (PASSIVE.test(path)) return next();
    if (this.isDetained(p.id)) return res.status(423).json({ error: 'detained', detention: this.view(p.id) });
    if (this.exempt(p) || path === '/auth/claim-legacy') return next(); // a held claim would make the browser forget its old player
    if (this.automation && SCRIPT_AGENT.test(req.get('user-agent') || '')) this.signal(p, 'automation', 'scripted browser');
    // Built-in auto-spin is intentionally regular and uses a stricter server interval.
    // All other security checks still apply to these requests.
    const slotAuto = req.body?.auto === true && /^\/slots(\/(hobbit-hole|kyle-the-lamanite))?\/spin\/?$/.test(path);
    if (TAPS.test(path) && !slotAuto) {
      const key = `taps:${p.id}`, times = [...(this.counts.get(key) || []), this.now()].slice(-this.rules.cadenceSamples - 1);
      this.counts.set(key, times);
      const c = robotic(times, this.rules);
      if (c) this.signal(p, 'cadence', `${c.n} taps ${c.ms} ms apart`);
    }
    this.settle(p);
    if (this.isDetained(p.id)) return res.status(423).json({ error: 'detained', detention: this.view(p.id) });
    const check = this.doc.evidence[p.id]?.check;
    if (!check) return next();
    check.blocked += 1;
    res.status(428).json({ error: 'Security check first. Reload the app if you do not see it.', code: 'human_check' });
  };
}

/** Player endpoints under /api/detention and the back office's under /api/admin/detention. */
export function mountDetention({ api, wrap, needPlayer, detention: d, isAdmin, players }) {
  const post = (path, fn) => api.post(`/detention/${path}`, needPlayer, wrap((req) => fn(req.player, req.body || {}, req)));
  post('beacon', (p, b) => { if (b.webdriver === true && d.automation) d.signal(p, 'automation', 'remote-controlled browser'); return d.status(p); });
  post('check/seen', (p, b) => d.seenCheck(p, String(b.id || '')));
  post('check/refresh', (p, b) => d.refreshCheck(p, String(b.id || '')));
  post('check/answer', (p, b) => d.answerCheck(p, String(b.id || ''), b.answer));
  post('escort-seen', (p, b) => d.escortSeen(p, String(b.incidentId || '')));
  post('stage', (p, b) => d.stage(p, String(b.incidentId || ''), String(b.stage || ''), b.answer));
  post('escape', (p, b) => d.escape(p, String(b.incidentId || '')));
  post('preview/exit', (p, b, req) => {
    if (!isAdmin(req)) throw new GameError('Not found', 403);
    if (d.incident(p.id)?.preview) d.release(p.id, 'preview ended');
    return d.status(p);
  });

  const admin = (req, res, next) => (isAdmin(req) ? (res.set('Cache-Control', 'no-store'), next()) : res.status(403).json({ error: 'Not found' }));
  const overview = () => ({
    detained: Object.values(d.doc.active).map((i) => ({ playerId: i.playerId, name: i.name, summary: i.summary, detainedAt: i.at, preview: i.preview, by: i.by, done: i.done.length, stages: STAGES.length })),
    history: d.doc.history.slice(-40).reverse(),
    players: Object.values(players()).filter((p) => (p.google || p.login) && !d.exempt(p)).map((p) => ({ id: p.id, name: p.name })).sort((a, b) => String(a.name).localeCompare(String(b.name))),
  });
  const target = (id) => { const p = players()[String(id || '')]; if (!p) throw new GameError('No such player', 404); return p; };
  api.get('/admin/detention', admin, wrap(overview));
  api.post('/admin/detention/detain', admin, wrap((req) => {
    const p = target(req.body?.playerId), reason = String(req.body?.reason || '').trim().slice(0, 200);
    if (d.exempt(p)) throw new GameError('Admins cannot be detained. Use the self-test.', 400);
    if (!reason) throw new GameError('Give a reason for the file.', 400);
    d.detain(p, { summary: reason, by: req.player.id });
    return overview();
  }));
  api.post('/admin/detention/release', admin, wrap((req) => { d.release(target(req.body?.playerId).id, 'released by management'); return overview(); }));
  api.post('/admin/detention/preview', admin, wrap((req) => {
    d.detain(req.player, { summary: 'Self-test: 2 missed verification checks + sustained robotic action cadence (60 taps 180 ms apart)', by: req.player.id, preview: true });
    return { detention: d.view(req.player.id) };
  }));
}
