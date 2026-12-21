import { reportMissedTurn } from '../missedTurns.js';
// Bichos service: matches in bichos.json, invite links (/bichos/CODE), 24-hour turns like every other table game.
// Free to play: no buy-in, no bets, no bankroll or ledger. The server owns the truth. A turn arrives as its list of
// inputs; the server re-runs it from the saved start state with the same deterministic sim the browser used and
// keeps its own result. Each finished turn is kept (start state + inputs) so anyone can watch what happened since
// their last go. Out of time: the clock ends your go where it stands (shots already fired still land). Three
// timeouts in a row and your team packs up and leaves. CPU teams play the moment it is their go.
import crypto from 'node:crypto';
import { GameError } from '../engine/game.js';
import { BY_ID, ROSTER, givenName, levelFor } from '../engine/creatures.js';
import { build, carve, THEMES } from './terrain.js';
import { newMatch, World, clone, digest, TEAM_COLORS, MAX_TURN_F } from './sim.js';
import { planTurn, LEVELS } from './ai.js';
import { tutorialMap, tutorialMatch, TUTOR_FOE_HP, TUTOR_WIND, TUTOR_SEED } from './tutorial.js';

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const TURN_SECS = 86400;            // a go waits a day, like Hold'em and SCUM
export const MAX_TEAMS = 4;
export const KEEP_TURNS = 40;              // turns kept for catch-up replays
export const MAX_MISSES = 3;               // timeouts in a row before a team leaves
export const WIN_XP = 30;                  // a won match is worth this much XP to the bug you played with
export const CPU_WIN_XP_PER_DAY = 3;       // anti-farming: vs-CPU wins that pay XP, per player per Denver day
export const FRIEND_WIN_XP_PER_DAY = 10;   // backstop against two accounts trading wins
export const TUTORIAL_CASH = 500, TUTORIAL_XP = 100;       // finishing the tutorial, once per player ever
export const FIRST_WIN_CASH = 1000, FIRST_WIN_XP = 100;    // the first real (non-tutorial) win, once per player ever
export const TUTORIAL_TYPE = 'bichos_tutorial', FIRST_WIN_TYPE = 'bichos_first_win';   // bankroll ledger reasons
export const BOT_TEAMS = ['Los Cucarachos', 'Grillos Locos', 'Barn Rats FC', 'Las Polillas'];
const BOT_BUGS = [['Chapulín', 'Pancho', 'Lupita', 'El Flaco'], ['Torito', 'Mosca', 'Chuy', 'La Güera'], ['Gordo', 'Nacho', 'Pelusa', 'Tito'], ['Beto', 'Rosita', 'Chato', 'Memo']];
const GENERIC = ['Bicho', 'Bichito', 'Don Bicho', 'Bichote'];
const clean = (v, n = 24) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const denverDay = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver' }).format(ms);

export function cleanSettings(s = {}) {
  return {
    theme: THEMES.includes(s.theme) ? s.theme : 'granero',
    water: !!s.water,
    level: LEVELS[s.level] ? s.level : 'normal',
    cpu: Math.max(0, Math.min(3, Math.floor(Number(s.cpu) || 0))),
  };
}

/** Who a Bichos table is waiting on (humans only), for turn lists and alerts. */
export function bichosTurns(t, now) {
  if (!t || t.status !== 'playing' || !t.state) return [];
  const seat = t.state.team, s = t.seats[seat];
  if (!s || s.bot || s.left || !t.deadline) return [];
  return [{ game: 'bichos', code: t.code, table: t.name, playerId: s.id, seat, deadline: t.deadline, turnStart: t.turnAt ?? null, left: t.deadline - now, key: `${t.code}:${t.state.turn}:${seat}` }];
}

export class Bichos {
  constructor({ store, now = () => Date.now(), barn = null, accounts = null, tickMs = 30000, rnd = Math.random, seedFn = () => crypto.randomInt(1, 2 ** 31 - 1) }) {
    Object.assign(this, { store, now, barn, accounts, rnd, seedFn });
    this.doc = store.loadDoc('bichos', { tables: {} }); this.doc.tables ||= {}; this.doc.bonus ||= {};
    try { this.reconcile(); } catch (e) { console.error('[bichos] bonus reconcile', e.message); }
    this.maps = new Map(); // code -> { m, n } terrain carved up to n craters (memory only; rebuilt from seed + craters)
    if (this.prune()) this.save(); // then hourly from tick()
    this.onChange = null;
    if (tickMs) { this.timer = setInterval(() => { try { this.tick(); } catch (e) { console.error('[bichos] tick', e); } }, tickMs); this.timer.unref?.(); }
  }
  stop() { clearInterval(this.timer); }
  save() { this.store.saveDoc('bichos', this.doc); }
  changed(t, actorId = null) { try { this.onChange?.(t, actorId); } catch { /* alerts never break play */ } }
  table(code) { const t = this.doc.tables[String(code || '').toUpperCase()]; if (!t || t.status === 'closed') throw new GameError('No Bichos match with that code.', 404); return t; }
  seatOf(t, p) { return t.seats.findIndex((s) => s && !s.left && s.id === p.id); }
  terrain(t) {
    let c = this.maps.get(t.code);
    if (!c || c.n > t.carves.length) { c = { m: build(t.seed, t.settings.theme, t.carves), n: t.carves.length }; this.maps.set(t.code, c); }
    while (c.n < t.carves.length) { const [x, y, r] = t.carves[c.n++]; carve(c.m, x, y, r); }
    if (this.maps.size > 64) this.maps.delete(this.maps.keys().next().value);
    return c.m;
  }

  // ---------------------------------------------------------------- teams
  /** Your squad: your own barn bugs (partner first), topped up with stray bichos. Species is only the costume. */
  squad(p) {
    const out = [];
    try {
      const pens = [...(this.barn?.bugs?.(p.id) || []), ...(this.barn?.farmBugs?.(p.id) || [])];
      for (const pen of pens) {
        if (out.length >= 4) break;
        if (!pen?.species || !BY_ID[pen.species] || pen.species === 'steeze' || !pen.bornAt || pen.diedAt || pen.stage === 'dead' || pen.stage === 'egg') continue;
        let style = null; try { style = this.barn.looksOf?.(p.id, pen) || null; } catch { /* plain look */ }
        out.push({ name: clean(givenName(pen.species, pen.name), 18), sp: pen.species, style: style ? { evo: style.evo || 0, botched: !!style.botched, variety: style.variety || null, bugskin: style.bugskin || null } : null, own: true, level: levelFor(pen.xp || 0, pen.cap) });
      }
    } catch { /* no barn: strays */ }
    const pool = ROSTER.filter((b) => b.id !== 'steeze');
    let k = 0;
    while (out.length < 4) { const sp = pool[(hashStr(p.id) + k * 7) % pool.length].id; out.push({ name: GENERIC[k % 4], sp, style: null, own: false }); k++; }
    return out;
  }
  /** The bug that earns the win XP: your partner (the first bug the barn lists), else your first barn bug; none when you came with strays. */
  leadBug(p) {
    try {
      const pen = (this.barn?.bugs?.(p.id) || []).find((b) => b?.species && BY_ID[b.species] && b.species !== 'steeze' && b.bornAt && b.stage === 'creature' && !b.diedAt);
      return pen ? { bornAt: pen.bornAt, name: clean(givenName(pen.species, pen.name), 18), sp: pen.species } : null;
    } catch { return null; }
  }
  botTeam(k) {
    const pool = ROSTER.filter((b) => b.id !== 'steeze');
    return { name: BOT_TEAMS[k % BOT_TEAMS.length], bugs: BOT_BUGS[k % BOT_BUGS.length].map((name, i) => ({ name, sp: pool[(k * 11 + i * 5 + 3) % pool.length].id, style: null })) };
  }

  // ---------------------------------------------------------------- bonuses (once per player, ever)
  /** What this player can still earn, for the lobby, the games list and the tutorial: nothing here moves money. */
  bonusOf(p) {
    const row = this.doc.bonus[p.id] || {};
    const open = Object.values(this.doc.tables).find((t) => t.mode === 'tutorial' && t.hostId === p.id && t.status === 'playing');
    return {
      tutorial: row.tutorial ? (row.tutorial.skipped ? 'skipped' : 'done') : 'new',
      firstWin: row.firstWin ? 'claimed' : 'open',
      activeTutorial: open?.code || null,
      hasBug: !!this.leadBug(p),
      rewards: { tutorial: { cash: TUTORIAL_CASH, xp: TUTORIAL_XP }, firstWin: { cash: FIRST_WIN_CASH, xp: FIRST_WIN_XP }, winXp: WIN_XP },
    };
  }
  /**
   * Pay a once-ever bonus: `key` is 'tutorial' or 'firstWin'. The claim is written to disk BEFORE any money or XP moves,
   * so a crash can only ever underpay, never pay twice; asking again (reload, replay, a race, a restart) finds the claim
   * and returns null. Money goes through the bankroll's own ledger path (accounts.change: txns plus the BBA ledger line).
   * Returns { cash, xp } with xp = { name, sp, xp, levelBefore, levelAfter } or null.
   */
  claim(pid, key, { cash, xp, bug, type, note, code }) {
    const row = (this.doc.bonus[pid] ||= {});
    if (row[key]) return null;
    const c = row[key] = { at: this.now(), code, cash, xp, cashDone: false };
    this.save();
    const out = { cash: 0, xp: null };
    const player = this.store.players[pid];
    if (cash && this.accounts && player) {
      try { this.accounts.change(player, cash, type, `${note} [${code}]`); c.cashDone = true; out.cash = cash; } catch (e) { console.error('[bichos] bonus cash', code, e.message); }
    }
    if (xp && bug && typeof this.barn?.grantXp === 'function') {
      try {
        const got = this.barn.grantXp(pid, bug.bornAt, xp);
        if (got) out.xp = { name: bug.name, sp: bug.sp, xp, levelBefore: got.levelBefore, levelAfter: got.levelAfter };
      } catch (e) { console.error('[bichos] bonus xp', code, e.message); }
    }
    this.save();
    return out;
  }
  /** On boot: a claim that was written but whose money never landed (a crash in between) is paid now, once. */
  reconcile() {
    if (!this.accounts) return;
    let dirty = false;
    for (const [pid, row] of Object.entries(this.doc.bonus)) for (const [key, c] of Object.entries(row)) {
      if (!c?.cash || c.cashDone) continue;
      const type = key === 'tutorial' ? TUTORIAL_TYPE : FIRST_WIN_TYPE, player = this.store.players[pid];
      if (!player) continue;
      if ((player.txns || []).some((x) => x.type === type && String(x.note).includes(`[${c.code}]`))) { c.cashDone = true; dirty = true; continue; }
      this.accounts.change(player, c.cash, type, `${key === 'tutorial' ? 'Bichos: finished the tutorial' : 'Bichos: first win'} [${c.code}]`);
      c.cashDone = true; dirty = true;
    }
    if (dirty) this.save();
  }

  // ---------------------------------------------------------------- the tutorial
  /** Your guided first match: one of your bugs against one gentle CPU bug, instant. Starts over only when none is open. */
  createTutorial(p) {
    const open = Object.values(this.doc.tables).find((t) => t.mode === 'tutorial' && t.hostId === p.id && t.status === 'playing');
    if (open) return this.viewOf(open, p.id);
    for (const t of Object.values(this.doc.tables)) if (t.mode === 'tutorial' && t.hostId === p.id && t.status !== 'closed') { t.status = 'closed'; t.closedAt = this.now(); }
    let code; do { code = Array.from({ length: 6 }, () => ALPHA[crypto.randomInt(ALPHA.length)]).join(''); } while (this.doc.tables[code]);
    const pays = !this.doc.bonus[p.id]?.tutorial;
    const mine = this.squad(p)[0], foe = this.botTeam(0).bugs[0];
    const t = { code, mode: 'tutorial', name: 'Tutorial', hostId: p.id, hostName: p.name, createdAt: this.now(), status: 'playing', startedAt: this.now(),
      settings: { theme: 'granero', water: false, level: 'tutor', cpu: 1 }, seats: [], seed: 0, carves: [], state: null, turns: [], deadline: null, turnAt: null, pending: null, result: null, seq: 0,
      tut: { pays } };
    t.seats.push({ id: p.id, name: clean(p.name, 24) || 'Player', team: { name: `Team ${clean(p.name, 18)}`, bugs: [mine] }, xpBug: this.leadBug(p), skips: 0, seen: 0, color: TEAM_COLORS[0] });
    t.seats.push({ id: 'bichobot-0', name: BOT_TEAMS[0], bot: true, team: { name: BOT_TEAMS[0], bugs: [{ ...foe, hp: TUTOR_FOE_HP }] }, skips: 0, seen: 0, color: TEAM_COLORS[1] });
    this.doc.tables[code] = t;
    const m = tutorialMap();
    t.seed = TUTOR_SEED;
    t.state = tutorialMatch(m, t.seats.map((x) => ({ name: x.team.name, color: x.color, bugs: x.team.bugs })));
    this.maps.set(code, { m, n: 0 });
    new World(m, t.state).beginTurn();
    t.state.wind = TUTOR_WIND;
    this.afterTurn(t);
    this.save();
    return this.viewOf(t, p.id);
  }
  /** "Skip": the tutorial's pay is forfeited for good (it stays open for practice). Closes the match in progress. */
  skipTutorial(p) {
    const row = (this.doc.bonus[p.id] ||= {});
    if (!row.tutorial) { row.tutorial = { at: this.now(), skipped: true }; }
    for (const t of Object.values(this.doc.tables)) if (t.mode === 'tutorial' && t.hostId === p.id && t.status === 'playing') { t.status = 'closed'; t.closedAt = this.now(); }
    this.save();
    return this.bonusOf(p);
  }
  /** The tutorial ended. Win it (and have played a go) and the pay lands, once per player ever; a practice run pays nothing. */
  awardTutorial(t) {
    const seat = t.seats[0], won = t.result.winner === 0;
    t.result.tutorial = { won, paid: false, practice: !t.tut?.pays };
    if (!won || !seat || seat.bot || !t.turns.some((r) => r.team === 0 && !r.timeout)) return;
    if (t.tut?.pays) {
      const got = this.claim(seat.id, 'tutorial', { cash: TUTORIAL_CASH, xp: TUTORIAL_XP, bug: seat.xpBug, type: TUTORIAL_TYPE, note: 'Bichos: finished the tutorial', code: t.code });
      if (got) Object.assign(t.result.tutorial, { paid: true, cash: got.cash, xp: got.xp, noBug: !seat.xpBug });
      else t.result.tutorial.practice = true; // already claimed (or skipped) some other way
    }
  }

  isVsCpu(t) {
    if (!t || t.mode === 'tutorial') return false;
    if (t.mode === 'cpu') return true;
    return t.seats.some((s) => s?.bot) && this.humansLeft(t) <= 1;
  }

  // ---------------------------------------------------------------- lobby
  list(p) {
    return Object.values(this.doc.tables).filter((t) => t.status !== 'closed' && this.seatOf(t, p) >= 0 && !(t.mode === 'tutorial' && t.status !== 'playing'))
      .sort((a, b) => (b.turnAt || b.createdAt || 0) - (a.turnAt || a.createdAt || 0)).slice(0, 20)
      .map((t) => {
        const me = this.seatOf(t, p), up = t.state?.team;
        const myTurn = t.status === 'playing' && up === me;
        const label = t.status === 'lobby' ? 'Waiting for players' : t.status === 'over' ? (t.result?.winner === me ? '¡Ganaste!' : 'Over') : myTurn ? 'Your go' : `${t.seats[up]?.name || 'Someone'}'s go`;
        return { code: t.code, name: t.name, status: t.status, mode: t.mode, vsCpu: this.isVsCpu(t), myTurn, label, deadline: myTurn ? t.deadline : null, isHost: t.hostId === p.id,
          teams: t.seats.map((s) => s && { name: s.team?.name || s.name, color: s.color }), turn: t.state?.turn || 0 };
      });
  }
  create(p, body = {}) {
    const mode = body.mode === 'friends' ? 'friends' : 'cpu';
    const st = cleanSettings(body);
    if (mode === 'cpu') st.cpu = Math.max(1, st.cpu || 1);
    // one quick CPU match at a time: an old unfinished one is closed
    if (mode === 'cpu') for (const t of Object.values(this.doc.tables)) if (t.mode === 'cpu' && t.hostId === p.id && t.status !== 'closed') { t.status = 'closed'; t.closedAt = this.now(); }
    let code; do { code = Array.from({ length: 6 }, () => ALPHA[crypto.randomInt(ALPHA.length)]).join(''); } while (this.doc.tables[code]);
    const t = { code, mode, name: clean(body.name, 32) || (mode === 'cpu' ? `${p.name} vs CPU` : `${p.name}'s Bichos`), hostId: p.id, hostName: p.name, createdAt: this.now(),
      status: 'lobby', settings: st, seats: [], seed: 0, carves: [], state: null, turns: [], deadline: null, turnAt: null, pending: null, result: null, seq: 0 };
    this.doc.tables[code] = t;
    this.sit(t, p, body.teamName);
    if (mode === 'cpu') return this.start(p, code);
    this.save();
    return this.viewOf(t, p.id);
  }
  sit(t, p, teamName) {
    if (this.seatOf(t, p) >= 0) return;
    if (t.seats.filter((s) => s && !s.left).length >= MAX_TEAMS) throw new GameError('Four teams is the max.', 409);
    t.seats.push({ id: p.id, name: clean(p.name, 24) || 'Player', team: { name: clean(teamName, 24) || `Team ${clean(p.name, 18)}`, bugs: this.squad(p) }, xpBug: this.leadBug(p), skips: 0, seen: 0 });
  }
  join(p, code, body = {}) {
    const t = this.table(code);
    if (t.status !== 'lobby') throw new GameError(this.seatOf(t, p) >= 0 ? 'You are already in.' : 'That match already started.', 409);
    this.sit(t, p, body.teamName); t.seq++; this.save(); this.changed(t, p.id);
    return this.viewOf(t, p.id);
  }
  start(p, code, body = {}) {
    const t = this.table(code);
    if (t.hostId !== p.id) throw new GameError('Only the host can start.', 403);
    if (t.status !== 'lobby') throw new GameError('Already started.', 409);
    if (body.cpu !== undefined) t.settings.cpu = Math.max(0, Math.min(3, Math.floor(Number(body.cpu) || 0)));
    const humans = t.seats.filter((s) => s && !s.left);
    const room = MAX_TEAMS - humans.length;
    for (let k = 0; k < Math.min(room, t.settings.cpu); k++) { const bt = this.botTeam(k); t.seats.push({ id: `bichobot-${k}`, name: bt.name, bot: true, team: bt, skips: 0, seen: 0 }); }
    t.seats = t.seats.filter((s) => s && !s.left);
    if (t.seats.length < 2) throw new GameError('Bichos needs two teams. Add a CPU team or wait for a friend.', 409);
    t.seats.forEach((s, i) => { s.color = TEAM_COLORS[i]; });
    t.seed = this.seedFn() >>> 0;
    const m = build(t.seed, t.settings.theme, []);
    t.state = newMatch(m, { seed: t.seed, theme: t.settings.theme, water: t.settings.water, teams: t.seats.map((s) => ({ name: s.team.name, color: s.color, bugs: s.team.bugs })) });
    this.maps.set(t.code, { m, n: 0 });
    t.status = 'playing'; t.startedAt = this.now();
    new World(m, t.state).beginTurn();
    this.afterTurn(t);
    this.save(); this.changed(t, p.id);
    return this.viewOf(t, p.id);
  }
  leave(p, code) {
    const raw = this.doc.tables[String(code || '').toUpperCase()];
    if (raw && raw.status === 'closed' && raw.seats.some((s) => s && s.id === p.id)) return { ok: true, closed: true };
    const t = this.table(code), i = this.seatOf(t, p);
    if (i < 0) throw new GameError('You are not in this match.', 409);
    const wasVsCpu = this.isVsCpu(t);
    if (t.status === 'lobby') { if (t.hostId === p.id) t.status = 'closed'; else t.seats.splice(i, 1); }
    else if (t.status === 'playing') {
      t.seats[i].left = true;
      if (this.humansLeft(t) === 0) {
        t.status = 'closed';
      } else if (t.state.team === i) {
        this.runTurn(t, [{ f: 0, k: 'end' }], { leave: i });
      } else {
        const m = this.terrain(t), w = new World(m, t.state);
        w.forfeit(i);
      }
    } else if (wasVsCpu || t.mode === 'tutorial') {
      t.status = 'closed';
    }
    if (t.status === 'closed') {
      t.closedAt = this.now();
      t.deadline = null;
      t.pending = null;
      this.maps.delete(t.code);
    }
    t.seq++; this.save(); this.changed(t, p.id);
    return { ok: true, closed: t.status === 'closed' };
  }
  humansLeft(t) { return t.seats.filter((s) => !s.bot && !s.left).length; }

  // ---------------------------------------------------------------- turns
  /** Run one turn's inputs on the saved state, keep the result, start the next go (CPU goes run right away). */
  runTurn(t, events, { timeout = false, leave = null } = {}) {
    const m = this.terrain(t);
    const start = t.state, carveFrom = t.carves.length;
    const s = clone(start), w = new World(m, s);
    try { w.runTurn(events); } catch (e) { this.maps.delete(t.code); throw e; }
    t.carves.push(...w.carves); this.maps.get(t.code).n = t.carves.length;
    const seat = start.team;
    t.turns.push({ n: start.turn, team: seat, bug: start.bug, start, carveFrom, events, end: digest(s), at: this.now(), ...(timeout ? { timeout: true } : {}) });
    if (t.turns.length > KEEP_TURNS) t.turns.splice(0, t.turns.length - KEEP_TURNS);
    if (leave != null || (timeout && t.seats[seat].skips >= MAX_MISSES)) { w.forfeit(seat); if (leave == null) t.seats[seat].left = true; }
    w.beginTurn();
    t.state = s; t.pending = null;
    this.afterTurn(t);
  }
  afterTurn(t) {
    let guard = 0;
    while (t.state.phase !== 'over' && guard++ < 40) {
      const seat = t.seats[t.state.team];
      if (seat.left) { this.runTurn(t, [{ f: 0, k: 'end' }], { leave: t.state.team }); return; }
      if (!seat.bot) break;
      const ev = planTurn(this.terrain(t), t.state, { level: t.settings.level, rnd: this.rnd });
      const m = this.terrain(t), start = t.state, carveFrom = t.carves.length, s = clone(start), w = new World(m, s);
      w.runTurn(ev);
      t.carves.push(...w.carves); this.maps.get(t.code).n = t.carves.length;
      t.turns.push({ n: start.turn, team: start.team, bug: start.bug, start, carveFrom, events: ev, end: digest(s), at: this.now() });
      if (t.turns.length > KEEP_TURNS) t.turns.splice(0, t.turns.length - KEEP_TURNS);
      w.beginTurn(); t.state = s;
    }
    t.turnAt = this.now(); t.seq++;
    if (t.state.phase === 'over') {
      t.status = 'over'; t.deadline = null; t.endedAt = this.now();
      t.result = { winner: t.state.over.winner, at: this.now() };
      this.awardWin(t);
    } else t.deadline = t.mode === 'tutorial' ? null : this.now() + TURN_SECS * 1000;
  }
  /**
   * What a finished match pays, once per match (t.result.settled), server-side. Never runs again for that match.
   *  - Tutorial: its own reward (awardTutorial) and nothing else: it is not a real win.
   *  - +30 XP to the winner's lead bug, through the barn's own XP, so levels and evolution work as everywhere. Vs-CPU wins
   *    pay 3 times a day per player (Denver days), friends' matches 10, so the XP can't be farmed.
   *  - First real win, once per player ever (any non-tutorial win with a go played, vs CPU or friends): $1,000 and +100 XP
   *    to the same bug, stacked on the 30. Not capped by the daily limit. The cash goes through the bankroll ledger.
   * A walkover pays nothing. A win with no barn bug on your side pays the cash and no XP.
   */
  awardWin(t) {
    if (!t.result || t.result.settled) return;
    t.result.settled = true;
    if (t.mode === 'tutorial') return this.awardTutorial(t);
    const w = t.result.winner, seat = t.seats[w];
    if (!(w >= 0) || !seat || seat.bot || seat.left) return;
    if (!t.turns.some((r) => r.team === w && !r.timeout)) return; // you have to have played a go
    const kind = t.seats.filter((x) => x && !x.bot).length < 2 ? 'cpu' : 'friends', cap = kind === 'cpu' ? CPU_WIN_XP_PER_DAY : FRIEND_WIN_XP_PER_DAY;
    const days = (this.doc.xpDays ||= {}), day = denverDay(this.now());
    const row = days[seat.id] = days[seat.id]?.day === day ? days[seat.id] : { day, cpu: 0, friends: 0 };
    const out = { seat: w, name: seat.xpBug?.name, sp: seat.xpBug?.sp, xp: 0, kind };
    let paidXp = false;
    if (seat.xpBug && typeof this.barn?.grantXp === 'function') {
      if (row[kind] >= cap) { out.capped = true; out.cap = cap; paidXp = true; }
      else {
        let got = null;
        try { got = this.barn.grantXp(seat.id, seat.xpBug.bornAt, WIN_XP); } catch (e) { console.error('[bichos] win xp', t.code, e.message); }
        if (got) { row[kind]++; Object.assign(out, { xp: WIN_XP, levelBefore: got.levelBefore, levelAfter: got.levelAfter }); paidXp = true; }
      }
    }
    if (paidXp) t.result.xp = out;
    const first = this.claim(seat.id, 'firstWin', { cash: FIRST_WIN_CASH, xp: FIRST_WIN_XP, bug: seat.xpBug, type: FIRST_WIN_TYPE, note: 'Bichos: first win', code: t.code });
    if (first) {
      t.result.first = { cash: first.cash, xp: first.xp, name: seat.xpBug?.name || null, noBug: !seat.xpBug };
      if (first.xp && out.xp) t.result.first.xp.levelBefore = out.levelBefore; // the 30 and the 100 land together: one "level a → b"
    }
  }
  myGo(t, p, n) {
    if (t.status !== 'playing') throw new GameError('The match is not running.', 409);
    const i = this.seatOf(t, p);
    if (i < 0) throw new GameError('You are not in this match.', 403);
    if (t.state.team !== i) throw new GameError('Not your go.', 409);
    if (Number(n) !== t.state.turn) throw new GameError('That go already finished.', 409);
    return i;
  }
  /** Inputs so far (sent when you fire), so a reload picks the turn up where it was instead of rerolling it. */
  progress(p, code, { n, events } = {}) {
    const t = this.table(code); this.myGo(t, p, n);
    const ev = cleanList(events);
    if (t.pending && t.pending.n === t.state.turn && !isPrefix(t.pending.events, ev)) throw new GameError('That go already has shots in it.', 409);
    t.pending = { n: t.state.turn, events: ev };
    this.save();
    return { ok: true };
  }
  turn(p, code, { n, events } = {}) {
    const t = this.table(code), i = this.myGo(t, p, n);
    const ev = cleanList(events);
    if (t.pending && t.pending.n === t.state.turn && !isPrefix(t.pending.events, ev)) throw new GameError('That go already has shots in it.', 409);
    t.seats[i].skips = 0;
    const n0 = t.state.turn;
    this.runTurn(t, ev);
    t.seats[i].seen = Math.max(t.seats[i].seen || 0, n0);
    this.save(); this.changed(t, p.id);
    return this.viewOf(t, p.id);
  }
  seen(p, code, { n } = {}) {
    const t = this.table(code), i = this.seatOf(t, p);
    if (i < 0) return { ok: true };
    const v = Math.max(t.seats[i].seen || 0, Math.min(Number(n) || 0, t.state?.turn || 0));
    if (v !== t.seats[i].seen) { t.seats[i].seen = v; this.save(); }
    return { ok: true };
  }
  /** The clock: a go that runs out of its day ends where it stands. */
  tick() {
    const now = this.now(); let dirty = false;
    for (const t of Object.values(this.doc.tables)) {
      if (t.status !== 'playing' || !t.deadline || now < t.deadline) continue;
      const seat = t.seats[t.state.team];
      reportMissedTurn(this, t, seat, 'bichos', now);
      seat.skips = (seat.skips || 0) + 1;
      const pend = t.pending?.n === t.state.turn ? t.pending.events : [];
      const last = pend.length ? pend[pend.length - 1].f : -1;
      try { this.runTurn(t, [...pend, { f: last + 1, k: 'end' }], { timeout: true }); } catch (e) { console.error('[bichos] timeout', t.code, e.message); t.deadline = now + 3600e3; }
      if (this.humansLeft(t) === 0 && t.status === 'playing') { t.status = 'closed'; t.closedAt = now; }
      dirty = true; this.changed(t, null);
    }
    if (now - this.prunedAt >= 3600e3 && this.prune()) dirty = true;
    if (dirty) this.save();
  }
  /**
   * The whole file is rewritten on every save, so old matches go: a closed one a day after closing, a finished tutorial
   * a day after it ended, any other finished match after 30 days. Lobbies and live matches are never touched.
   * Not called from leave() or save(): a second "leave" on a just-closed match still has to find it.
   */
  prune() {
    const now = this.now(), DAY = 86400e3; let gone = 0;
    for (const [code, t] of Object.entries(this.doc.tables)) {
      const keep = t.status === 'closed' || (t.status === 'over' && t.mode === 'tutorial') ? DAY : t.status === 'over' ? 30 * DAY : Infinity;
      const at = (t.status === 'closed' ? t.closedAt : t.endedAt) || t.turnAt || t.createdAt || 0; // older saves have no closedAt
      if (now - at > keep) { delete this.doc.tables[code]; this.maps.delete(code); gone++; }
    }
    this.prunedAt = now;
    return gone;
  }

  // ---------------------------------------------------------------- views
  view(p, code) { return this.viewOf(this.table(code), p.id); }
  viewOf(t, pid) {
    const me = t.seats.findIndex((s) => s && !s.left && s.id === pid);
    const base = { code: t.code, name: t.name, mode: t.mode, vsCpu: me >= 0 && this.isVsCpu(t), status: t.status, hostId: t.hostId, isHost: t.hostId === pid, settings: t.settings, seq: t.seq,
      seats: t.seats.map((s) => s && { name: s.name, bot: !!s.bot, left: !!s.left, color: s.color || null, teamName: s.team?.name, bugs: s.team?.bugs?.map((b) => ({ name: b.name, sp: b.sp, own: !!b.own })) || [] }),
      me, now: this.now(), firstWinOpen: me >= 0 && !this.doc.bonus[pid]?.firstWin };
    if (!t.state) return base;
    const seen = me >= 0 ? t.seats[me].seen || 0 : 0;
    return { ...base, ...(t.mode === 'tutorial' ? { tut: { pays: !!t.tut?.pays, hasBug: !!t.seats[0]?.xpBug, rewards: { cash: TUTORIAL_CASH, xp: TUTORIAL_XP }, next: { cash: FIRST_WIN_CASH, xp: FIRST_WIN_XP } } } : {}), seed: t.seed, carves: t.carves, state: t.state, deadline: t.deadline, turnAt: t.turnAt, result: t.result,
      myTurn: t.status === 'playing' && me >= 0 && t.state.team === me, seen,
      pending: t.pending?.n === t.state.turn && me === t.state.team ? t.pending.events : null,
      turns: t.turns.filter((r) => r.n > seen).slice(-12) };
  }

  mount(api, needPlayer, wrap) {
    api.get('/bichos', needPlayer, wrap((req) => ({ tables: this.list(req.player), squad: this.squad(req.player), themes: THEMES, levels: Object.keys(LEVELS), bonus: this.bonusOf(req.player) })));
    api.get('/bichos/bonus', needPlayer, wrap((req) => this.bonusOf(req.player)));
    api.post('/bichos/tutorial', needPlayer, wrap((req) => this.createTutorial(req.player)));
    api.post('/bichos/tutorial/skip', needPlayer, wrap((req) => this.skipTutorial(req.player)));
    api.post('/bichos/tables', needPlayer, wrap((req) => this.create(req.player, req.body || {})));
    api.get('/bichos/tables/:code', needPlayer, wrap((req) => this.view(req.player, req.params.code), 'bichos'));
    api.post('/bichos/tables/:code/join', needPlayer, wrap((req) => this.join(req.player, req.params.code, req.body || {})));
    api.post('/bichos/tables/:code/start', needPlayer, wrap((req) => this.start(req.player, req.params.code, req.body || {})));
    api.post('/bichos/tables/:code/leave', needPlayer, wrap((req) => this.leave(req.player, req.params.code)));
    api.post('/bichos/tables/:code/turn', needPlayer, wrap((req) => this.turn(req.player, req.params.code, req.body || {})));
    api.post('/bichos/tables/:code/progress', needPlayer, wrap((req) => this.progress(req.player, req.params.code, req.body || {})));
    api.post('/bichos/tables/:code/seen', needPlayer, wrap((req) => this.seen(req.player, req.params.code, req.body || {})));
  }
}

function hashStr(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
function cleanList(events) {
  if (!Array.isArray(events)) return [];
  return events.slice(0, 5000).filter((e) => e && typeof e === 'object' && Number(e.f) >= 0 && Number(e.f) < MAX_TURN_F)
    .map((e) => { const c = {}; for (const k of ['f', 'k', 'd', 'a', 'face', 'p', 'fu', 'tx', 'ty', 'w']) if (e[k] !== undefined) c[k] = typeof e[k] === 'string' ? e[k].slice(0, 16) : Number(e[k]); return c; });
}
const isPrefix = (a, b) => a.length <= b.length && a.every((e, i) => JSON.stringify(e) === JSON.stringify(b[i]));
