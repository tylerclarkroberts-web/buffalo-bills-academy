import { reportMissedTurn } from '../missedTurns.js';
// Colonia service: games in colonia.json, invite links (/colonia/CODE), 24-hour goes like Scum and Bichos.
// Free to play: no buy-in and no bets. A win pays a cash prize to the winner's bankroll and XP to their Barn bug.
// The server holds the whole map; a player is only ever sent the tiles they
// have explored (rules.js viewFor). A go is many small actions, each checked and applied here one at a time, then
// "end". Out of time: the go ends where it stands. Three timeouts in a row and the colony walks off.
import crypto from 'node:crypto';
import { GameError } from '../engine/game.js';
import { BY_ID, givenName, levelFor } from '../engine/creatures.js';
import { BUG_ITEMS } from '../catalog/bug.js';
import { shinyPal } from '../engine/shiny.js';
import { newGame, apply, forfeit, viewFor, sawEvent, scrubEvent, RuleError, TRIBES, SIZES, MAP_TYPES, WIN_MODES, assignPlayerColors } from './rules.js';
import { playTurn } from './ai.js';

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const TURN_SECS = 86400;
export const MAX_PLAYERS = 4;
export const MAX_MISSES = 3;
export const KEEP_LOG = 300;
export const LOBBY_DAYS = 14;
export const WIN_XP = 30;
export const CPU_WIN_XP_PER_DAY = 3;
export const FRIEND_WIN_XP_PER_DAY = 10;
export const WIN_CASH = { cpu: 200, friends: 600 };   // a won table pays this to the winner's bankroll
export const CPU_WIN_CASH_PER_DAY = 1;                 // anti-farming: vs-CPU wins that pay cash, per player per Denver day
export const FRIEND_WIN_CASH_PER_DAY = 3;             // backstop against two accounts trading wins
export const FRIEND_WIN_CASH_PER_FOE_PER_DAY = 1;     // at most one paid friend win per opponent set per day
export const MIN_RESIGN_TURNS = 6;                    // early friend walk-offs pay neither XP nor cash
export const WIN_CASH_TYPE = 'colonia_win';            // bankroll ledger reason
const TRIBE_IDS = Object.keys(TRIBES);
const clean = (v, n = 24) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const denverDay = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Denver' }).format(ms);

/** True when a Colonia game has at least two active human players (not solo vs CPU). */
export function coloniaHasFriends(t) {
  return (t?.seats || []).filter((s) => s && !s.bot && !s.left).length >= 2;
}

/** Who a Colonia game is waiting on (humans only, in 2+ human games), for turn lists and alerts. */
export function coloniaTurns(t, now) {
  if (!t || t.status !== 'playing' || !t.state || !t.deadline || !coloniaHasFriends(t)) return [];
  const seat = t.state.up, s = t.seats[seat];
  if (!s || s.bot || s.left) return [];
  return [{ game: 'colonia', code: t.code, table: t.name, playerId: s.id, seat, deadline: t.deadline, turnStart: t.turnAt ?? null, left: t.deadline - now, key: `${t.code}:${t.state.turn}:${seat}` }];
}

export class Colonia {
  constructor({ store, barn = null, accounts = null, now = () => Date.now(), tickMs = 30000, seedFn = () => crypto.randomInt(1, 2 ** 31 - 1) }) {
    Object.assign(this, { store, barn, accounts, now, seedFn });
    this.doc = store.loadDoc('colonia', { tables: {} }); this.doc.tables ||= {}; this.doc.xpDays ||= {}; this.doc.cashDays ||= {};
    this.onChange = null;
    this.reconcileXp();
    this.reconcileCash();
    if (tickMs) { this.timer = setInterval(() => { try { this.tick(); } catch (e) { console.error('[colonia] tick', e); } }, tickMs); this.timer.unref?.(); }
  }
  stop() { clearInterval(this.timer); }
  prune() {
    // a lobby holds only seats and settings (no money), so one nobody started in two weeks is just a dead invite link
    const stale = this.now() - LOBBY_DAYS * 86400e3;
    for (const [c, row] of Object.entries(this.doc.tables)) if (!row || row.status === 'closed' || (row.status === 'lobby' && row.createdAt < stale)) delete this.doc.tables[c];
    const overs = Object.entries(this.doc.tables).filter(([, row]) => row.status === 'over')
      .sort((a, b) => (b[1].endedAt || b[1].turnAt || 0) - (a[1].endedAt || a[1].turnAt || 0));
    for (const [c] of overs.slice(40)) delete this.doc.tables[c];
  }
  save() { this.store.saveDoc('colonia', this.doc); }
  changed(t, actorId = null) { try { this.onChange?.(t, actorId); } catch { /* alerts never break play */ } }
  table(code) { const t = this.doc.tables[String(code || '').toUpperCase()]; if (!t || t.status === 'closed') throw new GameError('No Colonia game with that code.', 404); return t; }
  seatOf(t, p) { return t.seats.findIndex((s) => s && !s.left && s.id === p.id); }
  humansLeft(t) { return t.seats.filter((s) => !s.bot && !s.left).length; }

  // ---------------------------------------------------------------- lobby
  heroOf(p) {
    if (!p?.id || !this.barn) return null;
    try {
      const pen = (this.barn.bugs?.(p.id) || []).find((b) => b?.species && BY_ID[b.species] && b.species !== 'steeze' && b.bornAt && b.stage === 'creature' && !b.diedAt);
      if (!pen) return null;
      let st = null;
      try { st = this.barn.looksOf?.(p.id, pen) || null; } catch { /* plain look */ }
      const skinPal = st?.bugskin ? BUG_ITEMS.find((it) => it.id === st.bugskin)?.pal : null;
      const rawPal = skinPal || BY_ID[pen.species]?.look?.pal || null;
      const pal = rawPal && st?.shiny ? shinyPal(rawPal, pen.species) : rawPal;
      const variety = st?.variety ? { hue: st.variety.hue || 0, tone: st.variety.tone || 0, morph: st.variety.morph || 'none' } : null;
      return { bornAt: pen.bornAt, name: clean(givenName(pen.species, pen.name), 18), sp: pen.species, level: levelFor(pen.xp || 0, pen.cap),
        pal, shiny: !!st?.shiny, bughat: st?.bughat || null, variety };
    } catch { return null; }
  }
  publicHero(h) {
    if (!h) return null;
    return {
      name: h.name,
      sp: h.sp,
      level: h.level,
      pal: h.pal || null,
      shiny: !!(h.shiny ?? h.style?.shiny),
      bughat: h.bughat ?? h.style?.bughat ?? null,
      variety: h.variety ?? h.style?.variety ?? null,
    };
  }
  list(p) {
    return Object.values(this.doc.tables).filter((t) => t.status !== 'closed' && this.seatOf(t, p) >= 0)
      .sort((a, b) => (b.turnAt || b.createdAt || 0) - (a.turnAt || a.createdAt || 0)).slice(0, 20)
      .map((t) => {
        const me = this.seatOf(t, p), up = t.state?.up, myTurn = t.status === 'playing' && up === me;
        const label = t.status === 'lobby' ? 'Waiting for players' : t.status === 'over' ? (t.result?.winner === me ? 'You won' : 'Over') : myTurn ? 'Your go' : `${t.seats[up]?.name || 'Someone'}'s go`;
        return { code: t.code, name: t.name, status: t.status, mode: t.mode, myTurn, label, deadline: myTurn ? t.deadline : null, turn: t.state?.turn || 0 };
      });
  }
  create(p, body = {}) {
    const mode = body.mode === 'friends' ? 'friends' : 'cpu';
    const cpu = Math.max(mode === 'cpu' ? 1 : 0, Math.min(MAX_PLAYERS - 1, Math.floor(Number(body.cpu) || 0)));
    const win = body.win === 'might' ? 'might' : 'score';
    // one quick CPU game at a time: an old one is closed
    if (mode === 'cpu') for (const t of Object.values(this.doc.tables)) if (t.mode === 'cpu' && t.hostId === p.id && t.status !== 'closed') t.status = 'closed';
    this.prune();
    let code; do { code = Array.from({ length: 6 }, () => ALPHA[crypto.randomInt(ALPHA.length)]).join(''); } while (this.doc.tables[code]);
    const sizeKey = SIZES[body.size] ? body.size : (body.size === 'medium' ? 'normal' : null);
    const mapType = MAP_TYPES[body.mapType] ? body.mapType : 'lakes';
    const t = { code, mode, name: clean(body.name, 32) || (mode === 'cpu' ? `${p.name} vs CPU` : `${p.name}'s Colonia`), hostId: p.id, hostName: p.name, createdAt: this.now(),
      status: 'lobby', settings: { cpu, mirror: !!body.mirror, size: sizeKey, mapType, win: WIN_MODES[win] ? win : 'score' }, seats: [], state: null, log: [], logN: 0, deadline: null, turnAt: null, result: null, seq: 0 };
    this.doc.tables[code] = t;
    this.sit(t, p, body.tribe);
    if (mode === 'cpu') return this.start(p, code);
    this.save();
    return this.viewOf(t, p.id);
  }
  /** The tribe you asked for (mirror picks allowed), else the first (or a random) free one. */
  freeTribe(t, want, random = false) {
    if (TRIBES[want]) return want;
    const used = new Set(t.seats.map((s) => s.tribe));
    const free = TRIBE_IDS.filter((k) => !used.has(k));
    const pool = free.length ? free : TRIBE_IDS;
    return random ? pool[Math.abs(this.seedFn()) % pool.length] : pool[0];
  }
  sit(t, p, tribe) {
    if (this.seatOf(t, p) >= 0) return;
    if (t.seats.length >= MAX_PLAYERS) throw new GameError('Four colonies is the max.', 409);
    t.seats.push({ id: p.id, name: clean(p.name, 24) || 'Player', tribe: this.freeTribe(t, tribe), hero: this.heroOf(p), skips: 0, seen: 0 });
  }
  join(p, code, body = {}) {
    const t = this.table(code);
    if (t.status !== 'lobby') throw new GameError(this.seatOf(t, p) >= 0 ? 'You are already in.' : 'That game already started.', 409);
    this.sit(t, p, body.tribe); t.seq++; this.save(); this.changed(t, p.id);
    return this.viewOf(t, p.id);
  }
  start(p, code, body = {}) {
    const t = this.table(code);
    if (t.hostId !== p.id) throw new GameError('Only the host can start.', 403);
    if (t.status !== 'lobby') throw new GameError('Already started.', 409);
    if (body.cpu !== undefined) t.settings.cpu = Math.max(0, Math.min(MAX_PLAYERS - 1, Math.floor(Number(body.cpu) || 0)));
    if (body.mirror !== undefined) t.settings.mirror = !!body.mirror;
    for (const s of t.seats) if (!s.bot) s.hero = this.heroOf({ id: s.id }) || s.hero || null;
    const mirrorTribe = t.settings.mirror && TRIBES[t.seats[0]?.tribe] ? t.seats[0].tribe : null;
    for (let k = 0; k < t.settings.cpu && t.seats.length < MAX_PLAYERS; k++) {
      const tribe = mirrorTribe || this.freeTribe(t, null, true);
      const dupes = t.seats.filter((s) => s.tribe === tribe).length;
      const name = dupes ? `CPU ${TRIBES[tribe].short} ${dupes + 1}` : `CPU ${TRIBES[tribe].name}`;
      t.seats.push({ id: `coloniabot-${k}`, name, bot: true, tribe, skips: 0, seen: 0 });
    }
    if (t.seats.length < 2) throw new GameError('Colonia needs two colonies. Add a CPU or wait for a friend.', 409);
    const sizeVal = SIZES[t.settings.size] || (t.settings.size === 'medium' ? SIZES.normal : undefined);
    const mapType = MAP_TYPES[t.settings.mapType] ? t.settings.mapType : 'lakes';
    t.state = newGame({ seed: this.seedFn(), tribes: t.seats.map((s) => s.tribe), size: sizeVal, win: t.settings.win || 'score', mapType });
    t.state.nameSeed = this.seedFn();
    t.status = 'playing'; t.startedAt = this.now();
    this.afterTurn(t);
    this.save(); this.changed(t, p.id);
    return this.viewOf(t, p.id);
  }
  leave(p, code) {
    const t = this.table(code), i = this.seatOf(t, p);
    if (i < 0) throw new GameError('You are not in this game.', 409);
    if (t.status === 'lobby') { if (t.hostId === p.id) t.status = 'closed'; else t.seats.splice(i, 1); }
    else if (t.status === 'playing') { t.seats[i].left = true; this.walkOff(t, i); if (this.humansLeft(t) === 0) t.status = 'closed'; }
    else if (t.mode === 'cpu') t.status = 'closed';
    t.seq++; this.prune(); this.save(); this.changed(t, p.id);
    return { ok: true };
  }

  // ---------------------------------------------------------------- turns
  record(t, events) {
    const rows = events.map((e) => ({ n: ++t.logN, ...e }));
    t.log.push(...rows);
    if (t.log.length > KEEP_LOG) t.log.splice(0, t.log.length - KEEP_LOG);
    return rows;
  }
  walkOff(t, seat) { forfeit(t.state, seat); this.record(t, [{ k: 'left', p: seat }]); this.afterTurn(t); }
  dailyRow(pid, day = denverDay(this.now())) {
    const days = (this.doc.xpDays ||= {});
    days[pid] = days[pid]?.day === day ? days[pid] : { day, cpu: 0, friends: 0 };
    return days[pid];
  }
  isEarlyResign(t, winnerSeat) {
    if (t.seats.some((s) => s.bot)) return false;
    const someoneLeft = t.seats.some((s, idx) => idx !== winnerSeat && s.left);
    return someoneLeft && (t.state?.turn || 0) < MIN_RESIGN_TURNS;
  }
  prepareWinXp(t) {
    const w = t.result?.winner;
    if (!(w >= 0) || t.result.xp || t.result.xpPending) return;
    const seat = t.seats[w];
    if (!seat || seat.bot || !seat.played || !seat.hero?.bornAt || typeof this.barn?.grantXp !== 'function') return;
    if (this.isEarlyResign(t, w)) return;
    const vsCpu = t.seats.some((s) => s.bot), kind = vsCpu ? 'cpu' : 'friends', cap = vsCpu ? CPU_WIN_XP_PER_DAY : FRIEND_WIN_XP_PER_DAY;
    const day = denverDay(this.now()), row = this.dailyRow(seat.id, day);
    if (row[kind] >= cap) { t.result.xp = { name: seat.hero.name, sp: seat.hero.sp, xp: 0, capped: true, cap, kind }; return; }
    t.result.xpPending = { pid: seat.id, bornAt: seat.hero.bornAt, name: seat.hero.name, sp: seat.hero.sp, kind, day };
  }
  settlePendingXp(t) {
    const p = t?.result?.xpPending;
    if (!p || typeof this.barn?.grantXp !== 'function') return false;
    let got;
    try {
      got = this.barn.grantXp(p.pid, p.bornAt, WIN_XP, `colonia:${t.code}`);
    } catch (e) {
      console.error('[colonia] win xp', t.code, e.message);
      return false;
    }
    if (!got) {
      delete t.result.xpPending;
      this.save();
      return true;
    }
    if (!got.repeat) {
      const row = this.dailyRow(p.pid, p.day);
      row[p.kind] = (row[p.kind] || 0) + 1;
    }
    t.result.xp = { name: p.name, sp: p.sp, xp: WIN_XP, levelBefore: got.levelBefore, levelAfter: got.levelAfter };
    delete t.result.xpPending;
    this.save();
    return true;
  }
  reconcileXp() {
    for (const t of Object.values(this.doc.tables)) {
      if (t?.status === 'over' && t.result?.xpPending) this.settlePendingXp(t);
    }
  }
  dailyCashRow(pid, day = denverDay(this.now())) {
    const days = (this.doc.cashDays ||= {});
    days[pid] = days[pid]?.day === day ? days[pid] : { day, cpu: 0, friends: 0, foes: {} };
    days[pid].foes ||= {};
    return days[pid];
  }
  /**
   * A win also pays cash to the winner's bankroll, on top of the Barn XP above: $200 against the CPU (once a day per
   * player) or $600 against friends (three a day, once per opponent set), by Denver day. The winner must have played a go,
   * and so must somebody else at the table, so a table somebody walked out of pays nothing. Early resignations pay nothing.
   * The intent is written to the table before any money moves, so a crash can only underpay; settlePendingCash finishes it exactly once.
   */
  prepareWinCash(t) {
    const w = t.result?.winner;
    if (!(w >= 0) || t.result.cash || t.result.cashPending) return;
    const seat = t.seats[w];
    if (!seat || seat.bot || !seat.played || typeof this.accounts?.change !== 'function') return;
    if (!t.seats.some((s) => s !== seat && (s.bot || s.played))) return; // a walkover pays nothing
    if (this.isEarlyResign(t, w)) return;
    if (!this.store.players?.[seat.id]) return; // no wallet, no prize
    const vsCpu = t.seats.some((s) => s.bot), kind = vsCpu ? 'cpu' : 'friends', cap = vsCpu ? CPU_WIN_CASH_PER_DAY : FRIEND_WIN_CASH_PER_DAY;
    const day = denverDay(this.now()), row = this.dailyCashRow(seat.id, day);
    if (row[kind] >= cap) { t.result.cash = { name: seat.name, cash: 0, capped: true, cap, kind }; return; }
    const foeKey = kind === 'friends' ? t.seats.filter((s, idx) => idx !== w && !s.bot).map((s) => s.id).sort().join('|') : null;
    if (foeKey && (row.foes[foeKey] || 0) >= FRIEND_WIN_CASH_PER_FOE_PER_DAY) {
      t.result.cash = { name: seat.name, cash: 0, capped: true, cap: FRIEND_WIN_CASH_PER_FOE_PER_DAY, kind };
      return;
    }
    t.result.cashPending = { pid: seat.id, name: seat.name, kind, day, cash: WIN_CASH[kind], ...(foeKey ? { foeKey } : {}) };
  }
  settlePendingCash(t) {
    const p = t?.result?.cashPending;
    if (!p || typeof this.accounts?.change !== 'function') return false;
    const player = this.store.players?.[p.pid];
    if (!player) { delete t.result.cashPending; this.save(); return true; }
    try {
      // the ledger line is the receipt: if it is already there (a crash between paying and saving) do not pay again
      if (!(player.txns || []).some((x) => x.type === WIN_CASH_TYPE && String(x.note).includes(`[${t.code}]`))) {
        this.accounts.change(player, p.cash, WIN_CASH_TYPE, `Colonia: won a table [${t.code}]`);
      }
    } catch (e) {
      console.error('[colonia] win cash', t.code, e.message);
      return false;
    }
    const row = this.dailyCashRow(p.pid, p.day); // the cap was already checked when the intent was written
    row[p.kind] = (row[p.kind] || 0) + 1;
    if (p.foeKey) row.foes[p.foeKey] = (row.foes[p.foeKey] || 0) + 1;
    t.result.cash = { name: p.name, cash: p.cash, kind: p.kind };
    delete t.result.cashPending;
    this.save();
    return true;
  }
  reconcileCash() {
    for (const t of Object.values(this.doc.tables)) {
      if (t?.status === 'over' && t.result?.cashPending) this.settlePendingCash(t);
    }
  }
  /** Whoever is up next: CPU colonies play at once; a human gets a fresh day. */
  afterTurn(t) {
    const s = t.state;
    for (let guard = 0; !s.over && t.seats[s.up].bot && guard < 400; guard++) this.record(t, playTurn(s, s.up));
    t.turnAt = this.now(); t.seq++;
    if (s.over) {
      t.status = 'over'; t.deadline = null; t.endedAt = this.now();
      t.result = { ...s.over, at: this.now() };
      this.prepareWinXp(t);
      this.prepareWinCash(t);
      this.save();
      this.settlePendingXp(t);
      this.settlePendingCash(t);
    } else t.deadline = this.now() + TURN_SECS * 1000;
  }
  /** One action from the player whose go it is. "end" passes the go. */
  act(p, code, action = {}) {
    const t = this.table(code), i = this.seatOf(t, p);
    if (t.status !== 'playing') throw new GameError('The game is not running.', 409);
    if (i < 0) throw new GameError('You are not in this game.', 403);
    const seat = t.seats[i], before = t.logN;
    let events;
    try { events = apply(t.state, i, action); } catch (e) { if (e instanceof RuleError) throw new GameError(e.message, 409); throw e; }
    seat.skips = 0; seat.seen = before; // what happened before your move, you have now seen
    if (action?.k && action.k !== 'end') seat.played = true;
    const did = this.record(t, events);
    const passed = t.state.up !== i || !!t.state.over;
    if (passed) this.afterTurn(t); else t.seq++;
    this.save(); if (passed) this.changed(t, p.id);
    const cleanDid = t.state.over ? did : did.map((e) => scrubEvent(t.state, i, e)).filter(Boolean);
    return { ...this.viewOf(t, p.id), did: cleanDid }; // `did`: what your action just caused, for the board to act out
  }
  seen(p, code, { n } = {}) {
    const t = this.table(code), i = this.seatOf(t, p);
    if (i < 0) return { ok: true };
    const v = Math.max(t.seats[i].seen || 0, Math.min(Number(n) || 0, t.logN || 0));
    if (v !== t.seats[i].seen) { t.seats[i].seen = v; this.save(); }
    return { ok: true };
  }
  /** The clock: a go that runs out of its day ends where it stands. */
  tick() {
    const now = this.now(); let dirty = false;
    for (const t of Object.values(this.doc.tables)) {
      if (t.status !== 'playing' || !t.deadline || now < t.deadline) continue;
      const i = t.state.up, seat = t.seats[i];
      reportMissedTurn(this, t, seat, 'colonia', now);
      seat.skips = (seat.skips || 0) + 1;
      if (seat.skips >= MAX_MISSES) { seat.left = true; this.walkOff(t, i); }
      else { this.record(t, apply(t.state, i, { k: 'end' }).map((e) => ({ ...e, timeout: true }))); this.afterTurn(t); }
      if (this.humansLeft(t) === 0 && t.status === 'playing') t.status = 'closed';
      dirty = true; this.changed(t, null);
    }
    if (dirty) { this.prune(); this.save(); }
  }

  // ---------------------------------------------------------------- views
  view(p, code) {
    const t = this.table(code);
    if (t.result?.xpPending) this.settlePendingXp(t);
    if (t.result?.cashPending) this.settlePendingCash(t);
    return this.viewOf(t, p.id);
  }
  viewOf(t, pid) {
    const me = t.seats.findIndex((s) => s && s.id === pid); // a colony that walked off can still watch its own fog
    const lobbyColors = assignPlayerColors(t.seats.map((s) => s.tribe));
    const base = { code: t.code, name: t.name, mode: t.mode, status: t.status, isHost: t.hostId === pid, settings: t.settings, seq: t.seq, me, now: this.now(),
      seats: t.seats.map((s, i) => ({
        name: s.name, bot: !!s.bot, left: !!s.left, tribe: s.tribe,
        color: t.state?.players?.[i]?.color || lobbyColors[i]?.color || TRIBES[s.tribe]?.color,
        altColor: !!(t.state?.players?.[i]?.altColor ?? lobbyColors[i]?.altColor),
        hero: this.publicHero(s.hero),
      })) };
    if (!t.state || me < 0) return base;
    const seen = t.seats[me].seen || 0;
    const result = t.result ? (({ xpPending: _xpPending, cashPending: _cashPending, ...rest }) => rest)(t.result) : t.result;
    return { ...base, game: viewFor(t.state, me), myTurn: t.status === 'playing' && t.state.up === me && !t.seats[me].left, deadline: t.deadline, turnAt: t.turnAt, result,
      news: t.log.filter((e) => e.n > seen && e.p !== me && (t.state.over || sawEvent(t.state, me, e)))
        .map((e) => (t.state.over ? e : scrubEvent(t.state, me, e))).filter(Boolean).slice(-40) };
  }

  mount(api, needPlayer, wrap) {
    api.get('/colonia', needPlayer, wrap((req) => ({ tables: this.list(req.player), hero: this.publicHero(this.heroOf(req.player)) })));
    api.post('/colonia/tables', needPlayer, wrap((req) => this.create(req.player, req.body || {})));
    api.get('/colonia/tables/:code', needPlayer, wrap((req) => this.view(req.player, req.params.code), 'colonia'));
    api.post('/colonia/tables/:code/join', needPlayer, wrap((req) => this.join(req.player, req.params.code, req.body || {})));
    api.post('/colonia/tables/:code/start', needPlayer, wrap((req) => this.start(req.player, req.params.code, req.body || {})));
    api.post('/colonia/tables/:code/leave', needPlayer, wrap((req) => this.leave(req.player, req.params.code)));
    api.post('/colonia/tables/:code/act', needPlayer, wrap((req) => this.act(req.player, req.params.code, req.body || {})));
    api.post('/colonia/tables/:code/seen', needPlayer, wrap((req) => this.seen(req.player, req.params.code, req.body || {})));
  }
}
