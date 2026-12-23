// EL HALO horde over HTTP: one live match for everyone in the Hall of Doors.
//   GET  /api/elhalo/stream  Server-Sent Events: the whole match ~10 times a second, plus your own bits ("me")
//   POST /api/elhalo/join    drop into the canyon (late joiners get the current wave as it stands)
//   POST /api/elhalo/input   where you are and what you did since last time (~10 a second)
//   POST /api/elhalo/leave   step out (your score stays on the board until the match resets)
//   GET  /api/elhalo/look    your saved look (poncho, sombrero, mustache...); POST it to change and save it
//   POST /api/elhalo/ready   in the lobby: ready or not; POST /api/elhalo/begin  the host starts the countdown
//   POST /api/elhalo/mode    the host picks HORDA, TODOS CONTRA TODOS or NORTE VS SUR (with a kill limit and a clock)
//   POST /api/elhalo/team    NORTE VS SUR: pick a side in the lobby
// The sim only runs while someone has the stream open. Free to play (no buy-in): looks and daily wave bonuses are saved per player;
// PvP pays a small amount for the first few matches of a day (no bug XP).
import { Match } from './match.js';
import { MATCH, PVP, cleanLook, DEFAULT_LOOK, waveCash, waveBugXp, MILESTONE_NAMES, diffOf } from './rules.js';
import { groundAt, floorAt } from './map.js';
import { dogsAt } from './critters.js';
import { BY_ID, givenName } from '../engine/creatures.js';

const clean = (v, n = 18) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const denverDay = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(ms));

export class ElHalo {
  constructor({ tickMs = 1000 / MATCH.tickHz, now = () => Date.now(), rnd, testHooks = false, store = null, accounts = null, barn = null } = {}) {
    // looks and daily wave progress live in their own docs on disk (keyed by player id), so they survive deploys and new matches
    this.store = store; this.accounts = accounts; this.barn = barn;
    this.lookDoc = store ? store.loadDoc('elhalo-looks', {}) : {};
    this.progDoc = store ? store.loadDoc('elhalo-rewards', { days: {}, best: {}, bestByDiff: {}, pending: {} }) : { days: {}, best: {}, bestByDiff: {}, pending: {} };
    this.progDoc.days ||= {}; this.progDoc.best ||= {}; this.progDoc.bestByDiff ||= {}; this.progDoc.pending ||= {}; this.progDoc.pvpDays ||= {};
    this.tickMs = tickMs; this.now = now; this.testHooks = testHooks;
    try { this.reconcile(); } catch (e) { console.error('[elhalo] reconcile', e.message); }
    this.match = new Match({
      rnd, december: () => denverDay(this.now()).slice(5, 7) === '12',
      looks: (id) => cleanLook(this.lookDoc[id] || DEFAULT_LOOK, this.bestWaveOf(id)),
      bestWave: (id) => this.bestWaveOf(id),
      onWaveClear: (wave, survivors, diff) => this.awardWave(wave, survivors, diff),
      onPvpEnd: (results, mode) => this.awardPvp(results, mode),
    });
    this.streams = new Map(); // connection id -> { res, pid }
    this.current = new Map(); // player id -> connection id
    this.timer = null; this.stoppedAt = 0; this.lastTick = 0; this.nextConn = 1;
  }
  saveProg() { if (this.store) this.store.saveDoc('elhalo-rewards', this.progDoc); }
  bestWaveOf(pid) { return this.progDoc.best?.[pid] || 0; }
  bestRecordOf(pid) {
    const bd = this.progDoc.bestByDiff?.[pid] || {};
    let normal = Number(bd.normal) || 0;
    let heroico = Number(bd.heroico) || 0;
    const waves = this.progDoc.days?.[pid]?.waves || {};
    for (const [wk, row] of Object.entries(waves)) {
      const wn = Number(wk) || 0;
      const ds = Array.isArray(row?.diffs) ? row.diffs : [row?.diff || 'normal'];
      if (ds.includes('heroico')) heroico = Math.max(heroico, wn);
      if (ds.includes('normal')) normal = Math.max(normal, wn);
    }
    const legacy = Number(this.progDoc.best?.[pid]) || 0;
    const wave = Math.max(legacy, normal, heroico);
    if (!wave) return { wave: 0, diff: null, byDiff: { normal: 0, heroico: 0 } };
    const diff = heroico >= Math.max(legacy, normal) && heroico > 0 ? 'heroico' : 'normal';
    return { wave, diff, byDiff: { normal: Math.max(normal, diff === 'normal' ? legacy : 0), heroico } };
  }
  leaderboard(eligiblePlayers = [], limit = 5) {
    const out = [];
    for (const p of eligiblePlayers) {
      if (!p?.id) continue;
      const rec = this.bestRecordOf(p.id);
      if (rec.wave <= 0) continue;
      out.push({
        id: p.id,
        name: p.name,
        picture: p.picture ?? p.google?.picture ?? null,
        avatar: p.avatar || null,
        wave: rec.wave,
        difficulty: rec.diff,
        difficultyLabel: rec.diff === 'heroico' ? 'Heroic' : 'Normal',
        bestByDiff: rec.byDiff,
      });
    }
    out.sort((a, b) => (b.wave - a.wave)
      || ((b.difficulty === 'heroico' ? 1 : 0) - (a.difficulty === 'heroico' ? 1 : 0))
      || String(a.name).localeCompare(String(b.name)));
    return out.slice(0, Math.max(1, limit)).map((r, i) => ({ ...r, rank: i + 1 }));
  }
  todayWavesOf(pid) {
    const day = denverDay(this.now()), row = this.progDoc.days?.[pid];
    return row?.day === day ? Object.keys(row.waves || {}).map(Number).sort((a, b) => a - b) : [];
  }
  leadBug(pid) {
    try {
      const pen = (this.barn?.bugs?.(pid) || []).find((b) => b?.species && BY_ID[b.species] && b.species !== 'steeze' && b.bornAt && b.stage === 'creature' && !b.diedAt);
      return pen ? { bornAt: pen.bornAt, name: clean(givenName(pen.species, pen.name), 18), sp: pen.species } : null;
    } catch { return null; }
  }
  // Claim a cleared wave once per Denver day per player and difficulty: higher cash by wave and difficulty, modest XP to their
  // Barn partner bug. The hardest difficulty you cleared that wave on today pays in full, every other one half, in any order;
  // replaying a difficulty you already cleared it on pays nothing.
  claimWave(pid, wave, diff = 'normal') {
    const w = Math.max(1, Math.floor(Number(wave) || 1));
    const d = diffOf(diff).id;
    const prevBest = this.progDoc.best[pid] || 0;
    const nextBest = Math.max(prevBest, w);
    this.progDoc.best[pid] = nextBest;
    const diffRec = (this.progDoc.bestByDiff[pid] ||= {});
    const prevDiffBest = diffRec[d] || 0;
    diffRec[d] = Math.max(prevDiffBest, w);
    const unlocked = [5, 10, 15].filter((m) => prevBest < m && nextBest >= m).map((m) => MILESTONE_NAMES[m]).join(' · ');
    const day = denverDay(this.now());
    const row = this.progDoc.days[pid] = this.progDoc.days[pid]?.day === day ? this.progDoc.days[pid] : { day, waves: {} };
    const prev = row.waves[w];
    const had = prev ? (prev.diffs || [prev.diff || 'normal']) : [], diffs = had.includes(d) ? had : [...had, d];
    const worth = (fn) => { const all = diffs.map((q) => fn(w, q)), top = Math.max(...all); return top + Math.round((all.reduce((a, b) => a + b, 0) - top) / 2); };
    const wantCash = worth(waveCash), wantXp = worth(waveBugXp);
    const prevClaimedCash = prev ? (prev.targetCash ?? prev.cash ?? 0) : 0;
    const prevClaimedXp = prev ? (prev.targetXp ?? prev.xp ?? 0) : 0;
    const cash = Math.max(0, wantCash - prevClaimedCash);
    const xp = Math.max(0, wantXp - prevClaimedXp);
    if (prev && cash === 0 && xp === 0) {
      if (nextBest > prevBest || diffRec[d] > prevDiffBest) this.saveProg();
      return { pid, wave: w, diff: d, already: true, cash: 0, xp: 0, bugName: '', leveledUp: 0, bestWave: nextBest, unlocked };
    }
    const noteTag = prev ? `${day}:w${w}:${d}` : `${day}:w${w}`, pendKey = `${pid}:${noteTag}`;
    const player = this.store?.players?.[pid];
    row.waves[w] = {
      at: this.now(),
      cash: prev?.cash || 0,
      xp: prev?.xp || 0,
      targetCash: Math.max(prevClaimedCash, wantCash),
      // XP is not claimed until it is granted: a grant that fails (no lead bug, or no Barn) leaves it for the next
      // claim today. The receipt below stops a retry after a crash paying it twice.
      targetXp: prevClaimedXp,
      diff: d, diffs,
    };
    if (cash && this.accounts && player) this.progDoc.pending[pendKey] = { pid, wave: w, diff: d, cash, tag: noteTag, at: this.now() };
    this.saveProg(); // write the claim before paying out so a crash never pays twice
    let paidCash = 0;
    if (cash && this.accounts && player) {
      try {
        this.accounts.change(player, cash, 'elhalo', `El Halo: wave ${w}${d === 'normal' ? '' : ` (${d})`} [${noteTag}]`);
        delete this.progDoc.pending[pendKey];
        paidCash = cash;
      } catch (e) { console.error('[elhalo] wave cash', pid, w, e.message); }
    }
    let paidXp = 0, bugName = '', leveledUp = 0;
    const bug = this.leadBug(pid);
    if (xp && bug && typeof this.barn?.grantXp === 'function') {
      try {
        const got = this.barn.grantXp(pid, bug.bornAt, xp, `elhalo:${day}:w${w}:${d}:${bug.bornAt}`);
        if (got) { paidXp = xp; bugName = bug.name; if (got.levelAfter > got.levelBefore) leveledUp = got.levelAfter; }
      } catch (e) { console.error('[elhalo] wave xp', pid, w, e.message); }
    }
    row.waves[w] = {
      at: this.now(),
      cash: (prev?.cash || 0) + paidCash,
      xp: (prev?.xp || 0) + paidXp,
      targetCash: Math.max(prevClaimedCash, wantCash),
      targetXp: Math.max(prevClaimedXp, (prev?.xp || 0) + paidXp),
      diff: d, diffs,
    };
    this.saveProg();
    return { pid, wave: w, diff: d, already: false, cash: paidCash, xp: paidXp, bugName, leveledUp, bestWave: nextBest, unlocked };
  }
  awardWave(wave, survivors, diff = 'normal') {
    const list = survivors || [];
    if (!list.length) return [];
    if (list.length === 1) return [this.claimWave(list[0].id, wave, diff)];
    // Batch multi-player wave clears into O(1) disk writes instead of O(N) atomic renames:
    // 1x saveProg (pending claims) -> credit cash + 1x accounts.save -> grant XP + 1x barn.save -> 1x saveProg (cleared pending).
    const w = Math.max(1, Math.floor(Number(wave) || 1));
    const d = diffOf(diff).id;
    const day = denverDay(this.now());
    const now = this.now();
    const staged = [];
    let progDirty = false;
    for (const surv of list) {
      const pid = surv.id;
      const prevBest = this.progDoc.best[pid] || 0;
      const nextBest = Math.max(prevBest, w);
      this.progDoc.best[pid] = nextBest;
      const diffRec = (this.progDoc.bestByDiff[pid] ||= {});
      const prevDiffBest = diffRec[d] || 0;
      diffRec[d] = Math.max(prevDiffBest, w);
      const unlocked = [5, 10, 15].filter((m) => prevBest < m && nextBest >= m).map((m) => MILESTONE_NAMES[m]).join(' · ');
      const row = this.progDoc.days[pid] = this.progDoc.days[pid]?.day === day ? this.progDoc.days[pid] : { day, waves: {} };
      const prev = row.waves[w];
      const had = prev ? (prev.diffs || [prev.diff || 'normal']) : [], diffs = had.includes(d) ? had : [...had, d];
      const worth = (fn) => { const all = diffs.map((q) => fn(w, q)), top = Math.max(...all); return top + Math.round((all.reduce((a, b) => a + b, 0) - top) / 2); };
      const wantCash = worth(waveCash), wantXp = worth(waveBugXp);
      const prevClaimedCash = prev ? (prev.targetCash ?? prev.cash ?? 0) : 0;
      const prevClaimedXp = prev ? (prev.targetXp ?? prev.xp ?? 0) : 0;
      const cash = Math.max(0, wantCash - prevClaimedCash);
      const xp = Math.max(0, wantXp - prevClaimedXp);
      if (prev && cash === 0 && xp === 0) {
        if (nextBest > prevBest || diffRec[d] > prevDiffBest) progDirty = true;
        staged.push({ done: true, result: { pid, wave: w, diff: d, already: true, cash: 0, xp: 0, bugName: '', leveledUp: 0, bestWave: nextBest, unlocked } });
        continue;
      }
      const noteTag = prev ? `${day}:w${w}:${d}` : `${day}:w${w}`, pendKey = `${pid}:${noteTag}`;
      const player = this.store?.players?.[pid];
      row.waves[w] = {
        at: now,
        cash: prev?.cash || 0,
        xp: prev?.xp || 0,
        targetCash: Math.max(prevClaimedCash, wantCash),
        targetXp: prevClaimedXp,
        diff: d, diffs,
      };
      if (cash && this.accounts && player) this.progDoc.pending[pendKey] = { pid, wave: w, diff: d, cash, tag: noteTag, at: now };
      progDirty = true;
      staged.push({ done: false, pid, row, prev, diffs, wantCash, prevClaimedCash, prevClaimedXp, cash, xp, noteTag, pendKey, player, nextBest, unlocked });
    }
    if (!staged.some((s) => !s.done)) {
      if (progDirty) this.saveProg();
      return staged.map((s) => s.result);
    }
    this.saveProg();
    let cashDirty = false, xpDirty = false;
    for (const s of staged) {
      if (s.done) continue;
      let paidCash = 0;
      if (s.cash && this.accounts && s.player) {
        try {
          this.accounts.change(s.player, s.cash, 'elhalo', `El Halo: wave ${w}${d === 'normal' ? '' : ` (${d})`} [${s.noteTag}]`, { save: false });
          delete this.progDoc.pending[s.pendKey];
          paidCash = s.cash;
          cashDirty = true;
        } catch (e) { console.error('[elhalo] wave cash', s.pid, w, e.message); }
      }
      let paidXp = 0, bugName = '', leveledUp = 0;
      const bug = this.leadBug(s.pid);
      if (s.xp && bug && typeof this.barn?.grantXp === 'function') {
        try {
          const got = this.barn.grantXp(s.pid, bug.bornAt, s.xp, `elhalo:${day}:w${w}:${d}:${bug.bornAt}`, { save: false });
          if (got) { paidXp = s.xp; bugName = bug.name; if (got.levelAfter > got.levelBefore) leveledUp = got.levelAfter; if (!got.repeat) xpDirty = true; }
        } catch (e) { console.error('[elhalo] wave xp', s.pid, w, e.message); }
      }
      s.row.waves[w] = {
        at: now,
        cash: (s.prev?.cash || 0) + paidCash,
        xp: (s.prev?.xp || 0) + paidXp,
        targetCash: Math.max(s.prevClaimedCash, s.wantCash),
        targetXp: Math.max(s.prevClaimedXp, (s.prev?.xp || 0) + paidXp),
        diff: d, diffs: s.diffs,
      };
      s.result = { pid: s.pid, wave: w, diff: d, already: false, cash: paidCash, xp: paidXp, bugName, leveledUp, bestWave: s.nextBest, unlocked: s.unlocked };
    }
    if (cashDirty) this.accounts.save?.();
    if (xpDirty) this.barn.save?.();
    this.saveProg();
    return staged.map((s) => s.result);
  }
  awardPvp(results, mode = 'ffa') {
    const list = results || [];
    if (!list.length) return [];
    if (list.length === 1) return [this.claimPvp(list[0].id, list[0].won, mode)];
    const day = denverDay(this.now()), now = this.now();
    const staged = [];
    for (const r of list) {
      const pid = r.id, won = !!r.won;
      const row = this.progDoc.pvpDays[pid] = this.progDoc.pvpDays[pid]?.day === day ? this.progDoc.pvpDays[pid] : { day, n: 0 };
      if (row.n >= PVP.pay.daily) { staged.push({ done: true, result: { pid, cash: 0, already: true } }); continue; }
      row.n += 1;
      const cash = PVP.pay.finish + (won ? PVP.pay.win : 0), tag = `${day}:pvp${row.n}`, pendKey = `${pid}:${tag}`;
      const player = this.store?.players?.[pid];
      if (this.accounts && player) this.progDoc.pending[pendKey] = { pid, wave: 0, diff: mode, cash, tag, at: now, pvp: true };
      staged.push({ done: false, pid, won, cash, tag, pendKey, player, match: row.n });
    }
    if (!staged.some((s) => !s.done)) return staged.map((s) => s.result);
    this.saveProg();
    let cashDirty = false;
    for (const s of staged) {
      if (s.done) continue;
      let paid = 0;
      if (this.accounts && s.player) {
        try {
          this.accounts.change(s.player, s.cash, 'elhalo', `El Halo PvP: ${s.won ? 'won' : 'finished'} ${mode === 'teams' ? 'Norte vs Sur' : 'free-for-all'} [${s.tag}]`, { save: false });
          delete this.progDoc.pending[s.pendKey];
          paid = s.cash;
          cashDirty = true;
        } catch (e) { console.error('[elhalo] pvp cash', s.pid, e.message); }
      }
      s.result = { pid: s.pid, cash: paid, won: s.won, already: false, match: s.match };
    }
    if (cashDirty) this.accounts.save?.();
    this.saveProg();
    return staged.map((s) => s.result);
  }
  // PvP pays a little money for finishing a match and a little more for winning it, for the first few matches of a
  // Denver day. No bug XP and no wave progress. The claim is written before the payout, like the waves.
  claimPvp(pid, won = false, mode = 'ffa') {
    const day = denverDay(this.now());
    const row = this.progDoc.pvpDays[pid] = this.progDoc.pvpDays[pid]?.day === day ? this.progDoc.pvpDays[pid] : { day, n: 0 };
    if (row.n >= PVP.pay.daily) return { pid, cash: 0, already: true };
    row.n += 1;
    const cash = PVP.pay.finish + (won ? PVP.pay.win : 0), tag = `${day}:pvp${row.n}`, pendKey = `${pid}:${tag}`;
    const player = this.store?.players?.[pid];
    if (this.accounts && player) this.progDoc.pending[pendKey] = { pid, wave: 0, diff: mode, cash, tag, at: this.now(), pvp: true };
    this.saveProg();
    let paid = 0;
    if (this.accounts && player) {
      try {
        this.accounts.change(player, cash, 'elhalo', `El Halo PvP: ${won ? 'won' : 'finished'} ${mode === 'teams' ? 'Norte vs Sur' : 'free-for-all'} [${tag}]`);
        delete this.progDoc.pending[pendKey];
        paid = cash;
      } catch (e) { console.error('[elhalo] pvp cash', pid, e.message); }
    }
    this.saveProg();
    return { pid, cash: paid, won, already: false, match: row.n };
  }
  reconcile() {
    if (!this.accounts || !this.store?.players) return;
    let dirty = false;
    for (const [pendKey, item] of Object.entries(this.progDoc.pending || {})) {
      const player = this.store.players[item.pid];
      if (!player || !item?.cash) continue;
      const tag = item.tag || pendKey;
      if (!(player.txns || []).some((x) => x.type === 'elhalo' && String(x.note).includes(`[${tag}]`))) {
        this.accounts.change(player, item.cash, 'elhalo', item.pvp ? `El Halo PvP [${tag}]` : `El Halo: wave ${item.wave} [${tag}]`);
      }
      delete this.progDoc.pending[pendKey];
      dirty = true;
    }
    if (dirty) this.saveProg();
  }
  start() {
    if (this.timer || !this.tickMs) return;
    if (this.stoppedAt && this.now() - this.stoppedAt > MATCH.emptyResetSecs * 1000) this.match.reset(true);
    this.lastTick = this.now();
    this.timer = setInterval(() => { try { this.step(); } catch (e) { console.error('[elhalo] tick', e); } }, this.tickMs);
    this.timer.unref?.();
  }
  stop() { if (this.timer) { clearInterval(this.timer); this.timer = null; this.stoppedAt = this.now(); } }
  step() {
    const now = this.now(), dt = Math.min(0.25, Math.max(0, (now - this.lastTick) / 1000)); this.lastTick = now;
    this.match.tick(dt);
    this.broadcast();
  }
  broadcast() {
    const s = JSON.stringify(this.match.snapshot());
    for (const [cid, c] of this.streams) {
      if (c.res.destroyed || c.res.writableEnded || c.res.writableLength > 512 * 1024) {
        try { c.res.end(); } catch { /* closing */ }
        this.drop(cid);
        continue;
      }
      try {
        c.res.write(`data: {"s":${s},"me":${JSON.stringify(this.match.personal(c.pid))}}\n\n`);
      } catch {
        this.drop(cid);
      }
    }
  }
  drop(cid) {
    const c = this.streams.get(cid); if (!c) return;
    this.streams.delete(cid);
    if (this.current.get(c.pid) === cid) { this.current.delete(c.pid); this.match.setOnline(c.pid, false); }
    if (!this.streams.size) this.stop();
  }
  shutdown() { for (const c of this.streams.values()) c.res.end(); this.streams.clear(); this.stop(); }

  mount(api, needPlayer) {
    const who = (req) => ({ id: req.player.id, name: String(req.player.name || 'Miner') });
    api.get('/elhalo/stream', needPlayer, (req, res) => {
      const { id } = who(req);
      res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.flushHeaders();
      const old = this.current.get(id);
      if (old) { const c = this.streams.get(old); this.streams.delete(old); this.current.delete(id); c?.res.write('event: bye\ndata: {}\n\n'); c?.res.end(); }
      const cid = this.nextConn++;
      this.streams.set(cid, { res, pid: id }); this.current.set(id, cid);
      this.match.setOnline(id, true);
      this.start();
      res.write(`retry: 1500\ndata: {"s":${JSON.stringify(this.match.snapshot({ events: false }))},"me":${JSON.stringify(this.match.personal(id))}}\n\n`);
      const ping = setInterval(() => {
        if (res.destroyed || res.writableEnded) { clearInterval(ping); this.drop(cid); return; }
        try { res.write(': ping\n\n'); } catch { clearInterval(ping); this.drop(cid); }
      }, 20000);
      ping.unref?.();
      req.on('close', () => { clearInterval(ping); this.drop(cid); });
    });
    api.post('/elhalo/join', needPlayer, (req, res) => {
      const { id, name } = who(req);
      const r = this.match.join(id, { name, nowMs: this.now() });
      if (r.error) return res.status(409).json({ error: r.error === 'full' ? `The canyon is full (${MATCH.maxPlayers} players). Watch for a bit.` : r.error });
      if (!this.current.has(id)) this.match.setOnline(id, false); // joined without a stream: shows up once it connects
      res.json({ ok: true, me: this.match.personal(id) });
    });
    api.get('/elhalo/look', needPlayer, (req, res) => {
      const pid = req.player.id, rec = this.bestRecordOf(pid);
      res.json({ look: cleanLook(this.lookDoc[pid] || DEFAULT_LOOK, rec.wave), bestWave: rec.wave, bestDiff: rec.diff, bestByDiff: rec.byDiff, todayWaves: this.todayWavesOf(pid) });
    });
    api.post('/elhalo/look', needPlayer, (req, res) => {
      const pid = req.player.id, rec = this.bestRecordOf(pid);
      const look = cleanLook(req.body?.look, rec.wave);
      this.lookDoc[pid] = look;
      if (this.store) this.store.saveDoc('elhalo-looks', this.lookDoc);
      this.match.setLook(pid, look);
      res.json({ ok: true, look, bestWave: rec.wave, bestDiff: rec.diff });
    });
    api.post('/elhalo/ready', needPlayer, (req, res) => { const r = this.match.setReady(req.player.id, !!req.body?.ready); if (r.error) return res.status(r.status || 409).json({ error: r.error }); res.json(r); });
    api.post('/elhalo/difficulty', needPlayer, (req, res) => { const r = this.match.setDifficulty(req.player.id, req.body?.difficulty); if (r.error) return res.status(r.status || 409).json({ error: r.error }); res.json(r); });
    api.post('/elhalo/ff', needPlayer, (req, res) => { const r = this.match.setFriendlyFire(req.player.id, !!req.body?.on); if (r.error) return res.status(r.status || 409).json({ error: r.error }); res.json(r); });
    api.post('/elhalo/mode', needPlayer, (req, res) => { const b = req.body || {}; const r = this.match.setMode(req.player.id, { mode: b.mode, kills: b.kills, mins: b.mins }); if (r.error) return res.status(r.status || 409).json({ error: r.error }); res.json(r); });
    api.post('/elhalo/team', needPlayer, (req, res) => { const r = this.match.setTeam(req.player.id, Number(req.body?.team)); if (r.error) return res.status(r.status || 409).json({ error: r.error }); res.json(r); });
    api.post('/elhalo/begin', needPlayer, (req, res) => { const r = this.match.begin(req.player.id); if (r.error) return res.status(r.status || 409).json({ error: r.error }); res.json(r); });
    api.post('/elhalo/leave', needPlayer, (req, res) => { this.match.leave(req.player.id); res.json({ ok: true }); });
    api.post('/elhalo/again', needPlayer, (req, res) => { const r = this.match.again(req.player.id); if (r.error) return res.status(r.status || 409).json({ error: r.error }); res.json(r); });
    api.post('/elhalo/input', needPlayer, (req, res) => {
      const r = this.match.input(req.player.id, req.body, this.now());
      if (r.error) return res.status(r.status || 409).json({ error: r.error });
      res.json({ ok: true });
    });
    // La Bufadora test hook: only on the local dev server (DEV_LOGIN). Production always 404s.
    api.post('/elhalo/dev/bufadora', (req, res, next) => {
      if (!this.testHooks) return res.status(404).end();
      needPlayer(req, res, next);
    }, (req, res) => res.json(this.match.triggerBufadora()));
    if (!this.testHooks) return;
    // Local dev server only (DEV_LOGIN): put people and things where the browser checks and screenshots need them.
    const m = this.match;
    api.post('/elhalo/test', needPlayer, (req, res) => {
      const b = req.body || {}, p = m.players.get(req.player.id);
      if (b.place && p) { if (p.seat) m.exitJeep(p, true); p.x = +b.place.x; p.z = +b.place.z; p.y = b.place.y !== undefined ? +b.place.y : floorAt(p.x, p.z); p.groundY = p.y; p.airT = 0; if (b.place.yaw !== undefined) p.yaw = +b.place.yaw; p.corr = [p.x, p.y, p.z, p.yaw]; p.hist = []; }
      if (b.wave) { if (m.phase === 'lobby' || m.phase === 'idle') m.countdown(); m.truck = null; m.wave = (b.wave | 0) - 1; m.phase = 'break'; m.phaseUntil = m.t; m.queue = []; for (const e of m.enemies) e.dead = true; if (b.keepQueue === false) m.queue = []; }
      if (b.empty !== undefined) m.emptyWave = !!b.empty; // (with wave) the wave's queue is dropped on the next tick, for quiet checks
      if (b.clear) { m.queue = []; for (const e of m.enemies) e.dead = true; }
      if (b.truck) { if (m.phase === 'lobby') m.countdown(); if (!m.wave) m.wave = Math.max(1, b.truck | 0); else if (typeof b.truck === 'number') m.wave = b.truck; m.startTruck({ skipExternal: true }); }
      if (b.truckT !== undefined && m.truck) { m.truck.t = +b.truckT; m.truck.at = m.t; }
      if (b.spawn) for (const s of [].concat(b.spawn)) { const e = m.spawn(s.type || 'luchador'); e.x = +s.x; e.z = +s.z; e.y = floorAt(e.x, e.z) + (e.st.fly ? (s.fly ?? e.st.fly.cruise) : 0); if (s.y !== undefined) e.y = +s.y; if (s.still) e.spd = 0; if (s.lcool !== undefined) e.lcool = +s.lcool; if (s.hp) { e.hp = +s.hp; e.maxHp = Math.max(e.maxHp, e.hp); } if (s.yaw !== undefined) e.yaw = +s.yaw; e.hist = []; }
      if (b.calm !== undefined) m.calm = !!b.calm;
      if (b.night !== undefined) { m.forceNight = b.night === null ? null : !!b.night; m.night = m.forceNight ?? m.wave >= MATCH.nightWave; }
      if (b.give && p) { p.truckGot = -1; m.truck = m.truck || null; const save = m.truck; m.truck = { weapon: b.give, n: -99 }; m.gift(p); m.truck = save; }
      if (b.secrets?.crack) m.openSecret('crack', p);
      if (b.flood && p) m.startFlood(p);
      if (b.orbital && p) m.startOrbital(p);
      if (b.nades && p) { p.P.nades.frag = b.nades[0] | 0; p.P.nades.sticky = b.nades[1] | 0; }
      if (b.salsa !== undefined && p) p.salsa = +b.salsa;
      if (b.jeep) { if (!m.jeep) m.spawnJeep(); if (b.jeep.x !== undefined) { m.jeep.x = +b.jeep.x; m.jeep.z = +b.jeep.z; m.jeep.y = floorAt(m.jeep.x, m.jeep.z); m.jeep.yaw = +(b.jeep.yaw || 0); } }
      if (b.enter && p) m.enterJeep(p);
      if (b.down && p) { p.P.shield = 0; m.hurtPlayer(p, 999, null, { id: 'test' }, 'test'); }
      if (b.pickup) m.pickups.push({ id: m.nextId++, kind: b.pickup.kind, x: +b.pickup.x, z: +b.pickup.z, y: floorAt(+b.pickup.x, +b.pickup.z), life: 60 });
      if (b.hp && p) { p.P.health = +b.hp; p.P.shield = 0; }
      if (b.bufadora) m.triggerBufadora();
      if (b.chile) {
        const spec = typeof b.chile === 'string' ? { power: b.chile } : (b.chile === true ? {} : b.chile);
        m.spawnChile(spec.power, spec.x, spec.z);
      }
      if (b.grant && p) m.grantPower(p, b.grant);
      if (b.clearChile) m.clearChile(!!b.strip);
      if (b.reset) m.reset(!!b.hard);
      if (b.stats) for (const [id, st] of Object.entries(b.stats)) { const q = m.players.get(id) || (id === req.player.id ? p : null); if (q) Object.assign(q, st); }
      if (b.over) {
        if (m.phase === 'lobby' || m.phase === 'idle') { m.countdown(); m.phase = 'wave'; m.wave = Math.max(1, b.wave || m.wave || 1); }
        m.queue = []; for (const e of m.enemies) e.dead = true; m.enemies = [];
        for (const q of m.online()) if (q.state === 'alive') { q.state = 'downed'; q.until = m.t + 99; }
        m.endMatch();
      }
      res.json({ ok: true, list: b.peek ? m.enemies.filter((e) => !e.dead).map((e) => ({ id: e.id, type: e.type, hp: Math.round(e.hp), maxHp: e.maxHp, state: e.state, leap: e.leapS ? e.leapS.ph : null, x: +e.x.toFixed(2), y: +e.y.toFixed(2), z: +e.z.toFixed(2) })) : undefined, wave: m.wave, phase: m.phase, t: m.t, dogs: b.dogs ? dogsAt(m.t) : undefined, enemies: m.enemies.length, truck: m.truck ? { t: m.truck.t, weapon: m.truck.weapon } : null, jeep: m.jeep ? { x: m.jeep.x, z: m.jeep.z, driver: m.jeep.driver, gunner: m.jeep.gunner } : null, last: m.last || null, salsas: m.salsas.length, barrels: m.barrels.map((q) => q.ready), me: p ? { id: p.id, x: p.x, y: p.y, z: p.z, st: p.state, slots: p.slots, seat: p.seat, nades: p.P.nades, salsa: p.salsa || 0, hp: p.P.health, sh: p.P.shield, pw: p.power?.id || null, pwl: p.power ? Math.max(0, p.power.until - m.t) : 0 } : null, chile: m.chile ? { id: m.chile.id, power: m.chile.power, x: m.chile.x, y: m.chile.y, z: m.chile.z } : null });
    });
  }
}
