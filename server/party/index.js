import { reportMissedTurn } from '../missedTurns.js';
// Hoedown: Buffalo Bill's party board. 2–4 seats (friends, topped up with CPU cousins if you like), a board of
// spaces around Dead Bug Gulch, and a mini game every round. Async like every other table here: each move has a clock
// (2 minutes for a live party up to a day), the browser animates whatever happened since you last looked, and turn
// alerts (email/push only, never Slack) tell you when the board is waiting on you.
//
// Money (play money, see money.js): an optional buy-in pot paid out by final standing, and optional side bets on each
// mini game's winner (pari-mutuel among the players who bet; the house takes nothing). Both are held from the bankroll
// when placed and always come back: refunds on leaving the lobby, a cancel, or a table everyone walked away from.
// None of this uses the ConquestK `canBet` switch; that gates house-priced Risk bets only (server/conquest.js).
// Bugs appear as cosmetics only: the browser borrows your partner's species and look. Nothing here touches the Barn.
import crypto from 'node:crypto';
import { GameError } from '../engine/game.js';
import { BY_ID, ROSTER, givenName } from '../engine/creatures.js';
import * as R from './rules.js';
import { MG, MINIGAMES } from './minigames.js';
import { BOARD } from './board.js';
import { loadCast, roleOf } from './cast.js';
import { RateLimiter } from '../passwords.js';
import { PartyMoney, TYPES, BUY_INS, BET_SIZES, SHARES, splitPot, splitBets, toC, fromC } from './money.js';
import { requireGraduatedForTransfer } from '../greenhorn.js';

const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const MAX_SEATS = 4;
export const ROUNDS = [6, 10, 15];
export const TURN_SECS = 86400;                             // every move gets a day, like the other table games
export const CLOCKS = [TURN_SECS];
export const REMIND_BEFORE_MS = 4 * 3600e3;                // one reminder (email/push) when 4 hours are left
export const MAX_MISSES = 3;                                // timeouts in a row before autopilot takes your seat
export const RESTARTS = 1;                                  // fresh starts on a mini game run (a dropped connection), then it counts as 0
export const ONLINE_MS = 30e3;
// Live mini games: a lobby that waits up to 48 hours for the whole table, then starts by itself.
export const LIVE_WAIT_MS = 48 * 3600e3;                   // after this the round turns into a play-anytime run (24h clock)
export const PRESENT_MS = 12e3;                              // a lobby heartbeat older than this means you are not there
export const COUNTDOWN_MS = 4e3;                             // 3-2-1 once everyone is in; anyone dropping cancels it
export const LIVE_GRACE_MS = 60e3;                           // after the run's own length, how long a live score may still arrive
export const CPU_NAMES = ['Cousin Earwig', 'Pecos Pill Bug', 'Ma Mantis', 'Doc Weevil', 'Lil Cicada'];
export const KEEP_ENDED_MS = 30 * 86400e3;                  // a finished game is forgotten a month after it ended
const OPEN = ['lobby', 'playing', 'settling'];             // statuses whose pools may still hold someone's money
const clean = (v, n = 28) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const human = (s) => s && !s.bot;

export function cleanSettings(s = {}) {
  const buyIn = BUY_INS.includes(Number(s.buyIn)) ? Number(s.buyIn) : 0;
  return {
    rounds: ROUNDS.includes(Number(s.rounds)) ? Number(s.rounds) : 10,
    buyIn,
    bets: s.bets === undefined ? true : !!s.bets,
    clock: TURN_SECS,
    cpu: Math.max(0, Math.min(3, Math.floor(Number(s.cpu) || 0))),
  };
}

/** Who a Hoedown table is waiting on (people only), for turn alerts and the turn list. */
export function partyTurns(t, now) {
  if (!t || t.status !== 'playing' || !t.g) return [];
  if (t.seats.filter(human).length < 2) return []; // you vs CPUs: the CPUs move at once; nothing to alert
  const g = t.g, out = [];
  const left = t.deadline ? t.deadline - now : null;
  const remind = left != null && left > 0 && left <= REMIND_BEFORE_MS; // the late reminder is its own alert (its own key)
  const tail = remind ? ':remind' : '';
  const base = { game: 'party', code: t.code, table: t.name, deadline: t.deadline, turnStart: t.turnAt ?? null, left, ...(remind ? { remind: true } : {}) };
  if (g.phase === 'turn') {
    const seat = R.turnSeat(g), s = t.seats[seat];
    if (human(s) && !s.left && !s.away) out.push({ ...base, playerId: s.id, seat, phase: 'turn', round: g.round, key: `${t.code}:r${g.round}:${seat}${tail}` });
  } else if (g.phase === 'minigame' && g.mg && t.live?.n === g.mg.n && t.live.state !== 'async') {
    // A live lobby: nudge whoever is not in it yet, again each time someone else walks in (the count is in the key).
    if (t.live.state !== 'gathering') return out;
    const people = t.seats.map((s, i) => [s, i]).filter(([s]) => human(s) && !s.left && !s.away);
    const here = people.filter(([, i]) => now - (t.live.seen[i] || 0) < PRESENT_MS);
    people.forEach(([s, seat]) => {
      if (here.some(([, i]) => i === seat)) return;
      out.push({ ...base, playerId: s.id, seat, phase: 'lobby', mg: MG[g.mg.id]?.name, round: g.round, here: here.length, of: people.length, hereNames: here.map(([x]) => x.name), key: `${t.code}:mg${g.mg.n}:lobby${here.length}:${seat}${tail}` });
    });
  } else if (g.phase === 'minigame' && g.mg) {
    t.seats.forEach((s, seat) => {
      if (human(s) && !s.left && !s.away && g.mg.scores[seat] === undefined) out.push({ ...base, playerId: s.id, seat, phase: 'minigame', mg: MG[g.mg.id]?.name, round: g.round, ...(t.live?.n === g.mg.n ? { fallback: true } : {}), key: `${t.code}:mg${g.mg.n}${t.live?.n === g.mg.n ? ':async' : ''}:${seat}${tail}` });
    });
  }
  return out;
}

/**
 * GFR Party mini games waiting on this player, for the floating "Mini game is ready" banner (read-only).
 * Live lobby still gathering: ready = players in the lobby right now, of = everyone still in the game.
 * Play-anytime round (or a live lobby that fell back): ready = players who have finished their run.
 * Nothing once the live game is counting down or running, or once you have played your own run.
 */
export function partyMinigameFor(t, playerId, now) {
  if (!t || t.status !== 'playing' || !t.g || t.g.phase !== 'minigame' || !t.g.mg) return null;
  const g = t.g, seat = t.seats.findIndex((s) => human(s) && !s.left && s.id === playerId);
  if (seat < 0 || t.seats[seat].away || g.mg.scores[seat] !== undefined) return null;
  const people = t.seats.map((s, i) => [s, i]).filter(([s]) => human(s) && !s.left && !s.away).map(([, i]) => i);
  const L = t.live?.n === g.mg.n ? t.live : null;
  let mode, ready;
  if (L && L.state !== 'async') {
    if (L.state !== 'gathering') return null;
    mode = 'live';
    ready = people.filter((i) => now - (L.seen[i] || 0) < PRESENT_MS).length;
  } else {
    mode = 'anytime';
    ready = people.filter((i) => g.mg.scores[i] !== undefined).length;
  }
  return { code: t.code, name: t.name, path: '/party/' + t.code, mg: MG[g.mg.id]?.name || 'Mini game', n: g.mg.n, mode,
    ready, of: people.length, here: mode === 'live' && people.some((i) => i === seat && now - (L.seen[i] || 0) < PRESENT_MS),
    since: t.turnAt ?? null, key: `${t.code}:mg${g.mg.n}` };
}

export class Party {
  constructor({ store, accounts, barn = null, avatars = null, now = () => Date.now(), tickMs = 5000, seedFn = () => crypto.randomInt(1, 2 ** 31 - 1), cast = loadCast() }) {
    Object.assign(this, { store, accounts, barn, avatars, now, seedFn, cast });
    this.doc = store.loadDoc('party', { tables: {} }); this.doc.tables ||= {};
    this.money = new PartyMoney({ store, accounts, save: () => this.save() });
    this.onChange = null;
    try { this.reconcile(); } catch (e) { console.error('[party] reconcile', e.message); }
    if (tickMs) { this.timer = setInterval(() => { try { this.tick(); } catch (e) { console.error('[party] tick', e); } }, tickMs); this.timer.unref?.(); }
  }
  stop() { clearInterval(this.timer); }
  save() { this.store.saveDoc('party', this.doc); }
  changed(t, actorId = null) { try { this.onChange?.(t, actorId); } catch { /* alerts never break play */ } }
  table(code) { const t = this.doc.tables[String(code || '').toUpperCase()]; if (!t) throw new GameError('No GFR Party with that code.', 404); return t; }
  /**
   * What a player who is NOT on the allowlist may do: only the party they were invited to. Called for every /api/party
   * request from such a player. Returns null to let it through, or { status, error } to refuse it. They can look at a
   * party that is still in its lobby (or one they already sit at) and join it; once seated they can play it. They cannot
   * list parties, make one, or look at anyone else's started game. Wrong codes are rationed so codes can't be guessed.
   */
  guestAccess(p, code, action = null, method = 'GET') {
    if (!p) return { status: 401, error: 'Please sign in first' };
    const t = this.doc.tables[String(code || '').toUpperCase()];
    if (!t) {
      this.misses ||= new RateLimiter({ max: 20, windowMs: 10 * 60e3 });
      if (!this.misses.hit(p.id).ok) return { status: 429, error: 'Too many tries. Check the link and try again in a few minutes.' };
      return { status: 404, error: 'No GFR Party with that code.' };
    }
    const seated = this.seatOf(t, p.id) >= 0;
    if (!action && method === 'GET') {
      if (seated || t.status === 'lobby') return null;
      return { status: 409, error: t.status === 'cancelled' ? 'That GFR Party was called off.' : t.status === 'playing' ? 'That GFR Party already started.' : 'That GFR Party is over.' };
    }
    if (method === 'POST' && action === 'join') return null; // the handler refuses a party that already started or is full
    if (method === 'POST' && seated) return null;           // seated guests play it like anyone else
    return { status: 404, error: 'Not found' };
  }
  seatOf(t, pid) { return t.seats.findIndex((s) => human(s) && !s.left && s.id === pid); }
  player(pid) { const p = this.store.players[pid]; if (!p) throw new GameError('Who are you?', 404); return p; }
  humansAtStart(t) { return t.startHumans ?? t.seats.filter(human).length; }

  /** Your partner bug, as a costume only (species, name, look). Read from the Barn; nothing is ever written back. */
  bugOf(pid) {
    try {
      const pen = (this.barn?.bugs?.(pid) || []).find((b) => b?.species && BY_ID[b.species] && b.species !== 'steeze' && b.bornAt && b.stage === 'creature' && !b.diedAt);
      if (!pen) return null;
      let style = null; try { style = this.barn.looksOf?.(pid, pen) || null; } catch { /* plain */ }
      return { name: clean(givenName(pen.species, pen.name), 18), sp: pen.species, style: style ? { evo: style.evo || 0, botched: !!style.botched, variety: style.variety || null } : null };
    } catch { return null; }
  }
  strayBug(seed) { const pool = ROSTER.filter((b) => b.id !== 'steeze'); let h = 0; for (const c of String(seed)) h = (h * 31 + c.charCodeAt(0)) >>> 0; const sp = pool[h % pool.length]; return { name: givenName(sp.id), sp: sp.id, style: null, stray: true }; }

  // ------------------------------------------------------------------ lobby
  newCode() { let c; do { c = Array.from({ length: 5 }, () => ALPHA[crypto.randomInt(ALPHA.length)]).join(''); } while (this.doc.tables[c]); return c; }

  create(p, body = {}) {
    const settings = cleanSettings(body);
    if (settings.buyIn > 0 || settings.bets) requireGraduatedForTransfer(p, this.now(), 'playing money GFR Parties');
    const code = this.newCode();
    const t = { code, name: clean(body.name, 32) || `${clean(p.name, 18) || 'Somebody'}'s GFR Party`, hostId: p.id, status: 'lobby', createdAt: this.now(), settings, seats: [], g: null, deadline: null, money: { moves: [] } };
    this.doc.tables[code] = t;
    try { this.sit(t, p); } catch (e) { delete this.doc.tables[code]; this.save(); throw e; }
    for (let i = 0; i < settings.cpu && t.seats.length < MAX_SEATS; i++) t.seats.push(this.cpuSeat(t)); // the host sits first
    if (settings.cpu) this.save();
    return this.viewOf(t, p.id);
  }
  cpuSeat(t) {
    const used = new Set(t.seats.map((s) => s.name)); const k = t.code.charCodeAt(0);
    const name = CPU_NAMES.map((n, i) => CPU_NAMES[(i + k) % CPU_NAMES.length]).find((n) => !used.has(n)) || 'Cousin Earwig';
    t.cpuN = (t.cpuN || 0) + 1;
    return { id: `partybot-${t.code}-${t.cpuN}`, name, bot: true, bug: this.strayBug(name), avatar: { kind: 'gen', seed: name } };
  }

  sit(t, p) {
    if (t.status !== 'lobby') throw new GameError('That GFR Party already started.', 409);
    if (this.seatOf(t, p.id) >= 0) return;
    if (t.seats.length >= MAX_SEATS) {
      const bot = t.seats.findIndex((s) => s.bot);
      if (bot < 0) throw new GameError('That GFR Party is full.', 409);
      t.seats.splice(bot, 1); // a person bumps a CPU
    }
    const { buyIn } = t.settings;
    if (buyIn > 0 || t.settings.bets) requireGraduatedForTransfer(p, this.now(), 'playing money GFR Parties');
    if (buyIn > 0) {
      this.accounts.requireFunds(p, buyIn, 'the buy-in');
      const k = this.money.moves(t).filter((m) => m.pid === p.id && m.type === TYPES.buyin).length;
      this.money.move(t, { key: `HD:${t.code}:buyin:${p.id}:${k}`, pid: p.id, amount: -buyIn, type: TYPES.buyin, note: `GFR Party buy-in (${t.code})`, pool: 'pot' });
    }
    t.seats.push({ id: p.id, name: clean(p.name, 18) || 'Somebody', bot: false, left: false, misses: 0, away: false, seen: this.now(), bug: this.bugOf(p.id) });
    this.save();
  }
  join(p, code) { const t = this.table(code); this.sit(t, p); this.changed(t, p.id); return this.viewOf(t, p.id); }

  leave(p, code) {
    const t = this.table(code), i = this.seatOf(t, p.id);
    if (i < 0) throw new GameError('You are not at that GFR Party.', 409);
    if (t.status === 'lobby') {
      this.money.refundOne(t, 'pot', p.id, `GFR Party: left the lobby, buy-in returned (${t.code})`, `HD:${t.code}:leave:${p.id}:${this.money.moves(t).filter((m) => m.pid === p.id && m.type === TYPES.refund).length}`);
      t.seats.splice(i, 1);
      if (!t.seats.some(human)) { t.status = 'cancelled'; t.endedAt = this.now(); }
      else if (t.hostId === p.id) t.hostId = t.seats.find(human).id;
      this.save(); this.changed(t, p.id);
      return { ok: true };
    }
    if (t.status !== 'playing') throw new GameError('That GFR Party is over.', 409);
    t.seats[i].left = true; t.seats[i].leftAt = this.now();
    if (t.g?.players[i]) delete t.g.players[i].cast;
    this.afterSeatChange(t);
    this.save(); this.changed(t, p.id);
    return { ok: true };
  }
  cancel(p, code) {
    const t = this.table(code);
    if (t.hostId !== p.id) throw new GameError('Only the host can call it off.', 403);
    if (t.status !== 'lobby') throw new GameError('It already started; leave instead.', 409);
    this.money.refundPool(t, 'pot', `GFR Party called off (${t.code})`, (pid) => `HD:${t.code}:cancel:${pid}`);
    t.status = 'cancelled'; t.endedAt = this.now(); this.save(); this.changed(t, p.id);
    return { ok: true };
  }
  /** Host only, in the lobby: add or remove a CPU cousin. */
  cpu(p, code, { add }) {
    const t = this.table(code);
    if (t.hostId !== p.id) throw new GameError('Only the host can seat CPUs.', 403);
    if (t.status !== 'lobby') throw new GameError('Too late for that.', 409);
    if (add) { if (t.seats.length >= MAX_SEATS) throw new GameError('Four seats is the most.', 409); t.seats.push(this.cpuSeat(t)); }
    else { const i = t.seats.map((s) => s.bot).lastIndexOf(true); if (i >= 0) t.seats.splice(i, 1); }
    this.save(); this.changed(t, p.id);
    return this.viewOf(t, p.id);
  }

  start(p, code) {
    const t = this.table(code);
    if (t.hostId !== p.id) throw new GameError('Only the host can start it.', 403);
    if (t.status !== 'lobby') throw new GameError('Already going.', 409);
    if (t.seats.length < 2) throw new GameError('Needs at least two seats: invite a friend or add a CPU.', 409);
    const humans = t.seats.filter(human).length;
    if (t.settings.buyIn > 0 && humans < 2) throw new GameError('A buy-in needs at least two people. Take the buy-in off or invite someone.', 409);
    t.startHumans = humans;
    if (humans < 2) t.settings.bets = false;
    t.g = R.newGame({ seats: t.seats.length, rounds: t.settings.rounds, seed: this.seedFn() });
    // Breiden and Connor, by account (see cast.js): a CPU is never either of them.
    t.seats.forEach((s, i) => { const role = human(s) ? roleOf(this.cast, s.id) : null; if (role) t.g.players[i].cast = role; });
    t.status = 'playing'; t.startedAt = this.now(); t.plays = {};
    this.clockOn(t);
    this.advance(t);
    this.save(); this.changed(t, p.id);
    return this.viewOf(t, p.id);
  }

  // ------------------------------------------------------------------ play
  mine(p, code) {
    const t = this.table(code), seat = this.seatOf(t, p.id);
    if (t.status !== 'playing') throw new GameError('This GFR Party is not running.', 409);
    if (seat < 0) throw new GameError('You are not playing at this GFR Party.', 403);
    const s = t.seats[seat]; s.seen = this.now();
    if (s.away) { s.away = false; s.misses = 0; }
    return { t, seat, s };
  }
  act(p, code, fn) {
    const { t, seat } = this.mine(p, code);
    try { fn(t, seat); } catch (e) { if (e instanceof R.RuleError) throw new GameError(e.message, 409); throw e; }
    t.seats[seat].misses = 0;
    this.afterMove(t);
    this.save(); this.changed(t, p.id);
    return this.viewOf(t, p.id);
  }
  item(p, code, body = {}) { return this.act(p, code, (t, seat) => R.useItem(t.g, seat, String(body.item || ''), body.arg)); }
  roll(p, code) { return this.act(p, code, (t, seat) => R.roll(t.g, seat)); }
  decide(p, code, body = {}) { return this.act(p, code, (t, seat) => R.decide(t.g, seat, body.choice)); }
  back(p, code) { const { t } = this.mine(p, code); this.save(); return this.viewOf(t, p.id); }

  /** Start your run of this round's mini game: stamps the time and hands over the course seed. Bets close for you here. */
  play(p, code, body = {}) {
    const { t, seat } = this.mine(p, code), g = t.g;
    if (g.phase !== 'minigame' || !g.mg || Number(body.n) !== g.mg.n) throw new GameError('That mini game is over.', 409);
    if (g.mg.scores[seat] !== undefined) throw new GameError('You already played this one.', 409);
    if (MG[g.mg.id].live && t.live?.n === g.mg.n && t.live.state !== 'async') throw new GameError('This one is live: it starts by itself once everyone is in the lobby.', 409);
    const runs = (t.plays[g.mg.n] ||= {}), tries = ((t.tries ||= {})[g.mg.n] ||= {});
    // A dropped connection gets one fresh start (on a new course, so peeking does not help). After that the run counts as 0.
    if (runs[seat]) {
      tries[seat] = (tries[seat] || 0) + 1;
      if (tries[seat] > RESTARTS) {
        R.submitScore(g, seat, 0); t.seats[seat].misses = 0;
        this.afterMove(t); this.save(); this.changed(t, p.id);
        return { n: g.mg.n, id: g.mg.id, forfeit: true };
      }
    }
    runs[seat] = this.now();
    this.save();
    return { n: g.mg.n, id: g.mg.id, seed: (g.mg.seed + (tries[seat] || 0) * 7919) >>> 0, mode: g.mg.mode, teams: g.mg.teams, startedAt: runs[seat], restarts: RESTARTS - (tries[seat] || 0) };
  }
  score(p, code, body = {}) {
    const { t, seat } = this.mine(p, code), g = t.g;
    if (g.phase !== 'minigame' || !g.mg || Number(body.n) !== g.mg.n) throw new GameError('That mini game is over.', 409);
    const started = t.plays?.[g.mg.n]?.[seat];
    if (!started) throw new GameError('Start the game first.', 409);
    if (this.now() - started < MG[g.mg.id].minMs) throw new GameError('That was quick. Suspiciously quick.', 409);
    if (t.live?.n === g.mg.n && t.live.state === 'running' && this.now() > t.live.runEnds) throw new GameError('The live run is over.', 409);
    try { R.submitScore(g, seat, body.score); } catch (e) { if (e instanceof R.RuleError) throw new GameError(e.message, 409); throw e; }
    t.seats[seat].misses = 0;
    this.afterMove(t);
    this.save(); this.changed(t, p.id);
    return this.viewOf(t, p.id);
  }

  /** A side bet on this round's mini game. One per player per game, before you start your own run. */
  bet(p, code, body = {}) {
    const { t, seat } = this.mine(p, code), g = t.g;
    if (!t.settings.bets) throw new GameError('Side bets are off at this GFR Party.', 409);
    if (g.phase !== 'minigame' || !g.mg) throw new GameError('Bets open when the mini game is picked.', 409);
    if (MG[g.mg.id].noBets) throw new GameError('No bets on this one.', 409);
    const n = g.mg.n, pool = `bet:${n}`;
    if (t.plays?.[n]?.[seat]) throw new GameError('Bets close once you start your run.', 409);
    if (t.live?.n === n && ['countdown', 'running', 'done'].includes(t.live.state)) throw new GameError('Bets locked: the live game is starting.', 409);
    if (this.money.poolMoves(t, pool).some((m) => m.pid === p.id && m.type === TYPES.bet)) throw new GameError('One bet per mini game.', 409);
    const amount = Number(body.amount), pick = Math.floor(Number(body.pick));
    if (!BET_SIZES.includes(amount)) throw new GameError(`Bet $${BET_SIZES.join(', $')}.`, 400);
    const picks = this.picksOf(t);
    if (!(pick >= 0 && pick < picks.length)) throw new GameError('Pick who you are backing.', 400);
    requireGraduatedForTransfer(p, this.now(), 'playing money GFR Parties');
    this.accounts.requireFunds(p, amount, 'that bet');
    const who = picks[pick].label;
    this.money.move(t, { key: `HD:${t.code}:bet:${n}:${p.id}`, pid: p.id, amount: -amount, type: TYPES.bet, note: `GFR Party side bet: ${MG[g.mg.id].name} on ${who} (${t.code})`, pool, meta: { n, pick } });
    this.changed(t, p.id);
    return this.viewOf(t, p.id);
  }

  /** Connor's look for Keetch Ball when he's the CPU boss (his own account's avatar, as everyone sees it in the Academy). */
  bossLook() {
    const id = (this.cast.connor || [])[0], pl = id && this.store.players[id];
    let avatar = null; try { avatar = pl ? this.avatars?.info?.(pl) || null : null; } catch { avatar = null; }
    return { id: pl ? id : 'connor-boss', name: 'Connor', avatar: avatar || { kind: 'gen', seed: 'connor-keetch' } };
  }
  /** What you can back on the bet slip: a player (free-for-all), a team, or for Keetch Ball the posse vs Connor. */
  picksOf(t) {
    const g = t.g, mg = g?.mg; if (!mg) return [];
    const first = (s) => String(t.seats[s]?.name || 'Somebody').split(' ')[0];
    if (mg.mode === 'boss') return [{ label: 'The posse', seats: mg.teams[0] }, { label: 'Connor', seats: mg.bossCpu ? [] : mg.teams[1], boss: true }];
    if (mg.mode === 'ffa') return mg.teams.map((tm) => ({ label: t.seats[tm[0]].name, seats: tm }));
    return mg.teams.map((tm) => ({ label: tm.map(first).join(' & '), seats: tm }));
  }

  // ------------------------------------------------------------------ the engine room
  clockOn(t) {
    const g = t.g;
    t.turnAt = this.now();
    t.deadline = g.phase === 'done' ? null : this.now() + t.settings.clock * 1000;
  }
  /** After any move: let CPUs and absent seats play, settle mini games, and restart the clock if the board moved on. */
  afterMove(t) {
    const before = `${t.g.phase}:${t.g.round}:${t.g.turnIdx}`;
    this.advance(t);
    if (`${t.g.phase}:${t.g.round}:${t.g.turnIdx}` !== before) this.clockOn(t);
    this.syncLive(t);
  }

  // ------------------------------------------------------------------ live mini games
  /**
   * Move a live mini game's lobby along. gathering (up to 48h, waiting for every active person) → countdown (4s; anyone
   * dropping sends it back) → running (everyone's run is stamped at the same start; scores close a minute after the
   * game's own length; a missing score is 0) → done. If the table never gathers, the round becomes 'async': the usual
   * play-anytime score attack on a fresh 24-hour clock, so the board never stalls. Returns true if anything changed.
   */
  syncLive(t) {
    const g = t.g, now = this.now();
    if (t.status !== 'playing' || g?.phase !== 'minigame' || !g.mg || !MG[g.mg.id]?.live) { if (t.live && t.live.n !== g?.mg?.n) t.live = null; return false; }
    let L = t.live?.n === g.mg.n ? t.live : null;
    if (!L) {
      L = t.live = { n: g.mg.n, state: 'gathering', opened: now, until: now + LIVE_WAIT_MS, seen: {}, startAt: null, runEnds: null, rivals: {} };
      t.turnAt = now; t.deadline = L.until; t.remindedFor = null;
      return true;
    }
    const people = this.active(t).filter((i) => g.mg.scores[i] === undefined || L.state === 'running');
    const here = people.filter((i) => now - (L.seen[i] || 0) < PRESENT_MS);
    if (L.state === 'gathering') {
      if (now >= L.until) { L.state = 'async'; L.fellBack = now; t.turnAt = now; t.deadline = now + t.settings.clock * 1000; return true; }
      if (people.length && here.length === people.length) { L.state = 'countdown'; L.startAt = now + COUNTDOWN_MS; return true; }
      return false;
    }
    if (L.state === 'countdown') {
      if (here.length < people.length) { L.state = 'gathering'; L.startAt = null; L.cancelled = (L.cancelled || 0) + 1; return true; }
      if (now < L.startAt) return false;
      const runs = (t.plays[g.mg.n] ||= {});
      for (const i of people) runs[i] = L.startAt;
      L.state = 'running'; L.players = people; L.runEnds = L.startAt + MG[g.mg.id].secs * 1000 + LIVE_GRACE_MS; t.deadline = L.runEnds;
      return true;
    }
    if (L.state === 'running' && now >= L.runEnds) {
      for (const i of L.players || []) if (g.mg.scores[i] === undefined) R.submitScore(g, i, 0); // dropped mid-run: 0, not a missed turn
      L.state = 'done';
      this.advance(t); this.clockOn(t);
      return true;
    }
    return false;
  }
  /** Lobby heartbeat (and, while running, your live score for the others to watch). `gone`: you closed the page. */
  here(p, code, body = {}) {
    const { t, seat } = this.mine(p, code);
    let changed = this.syncLive(t);
    const L = t.live, g = t.g;
    if (L && L.n === g.mg?.n) {
      const was = this.now() - (L.seen[seat] || 0) < PRESENT_MS;
      if (body.gone) L.seen[seat] = 0; else L.seen[seat] = this.now();
      if (L.state === 'running' && body.score != null) L.rivals[seat] = { score: Math.max(0, Math.floor(Number(body.score) || 0)), progress: Math.max(0, Math.min(1, Number(body.progress) || 0)), at: this.now() };
      if (this.syncLive(t)) changed = true;
      if (!was && !body.gone && L.state === 'gathering') changed = true; // someone walked in: the others may get a nudge
    }
    if (changed) { this.save(); this.changed(t, p.id); }
    return this.liveView(t, seat);
  }
  liveView(t, seat) {
    const L = t.live, g = t.g, now = this.now();
    if (!L || L.n !== g?.mg?.n) return { state: null, now };
    const people = this.active(t);
    const out = { n: L.n, id: g.mg.id, state: L.state, until: L.until, startAt: L.startAt, runEnds: L.runEnds, now, present: people.filter((i) => now - (L.seen[i] || 0) < PRESENT_MS), waitingOn: people, cancelled: L.cancelled || 0 };
    if ((L.state === 'countdown' || L.state === 'running') && people.includes(seat)) out.seed = g.mg.seed;
    if (L.state === 'running') out.rivals = L.rivals;
    return out;
  }
  /** Everyone who still counts: a person in their seat who has not gone missing. */
  active(t) { return t.seats.map((s, i) => [s, i]).filter(([s]) => human(s) && !s.left && !s.away).map(([, i]) => i); }

  advance(t) {
    let guard = 0;
    while (t.status === 'playing' && guard++ < 400) {
      const g = t.g;
      if (g.phase === 'turn') {
        const seat = R.turnSeat(g), s = t.seats[seat];
        if (human(s) && !s.left && !s.away) break;
        R.autoTurn(g, seat, { plain: human(s) });
        continue;
      }
      if (g.phase === 'minigame') {
        const waiting = this.active(t).filter((i) => g.mg.scores[i] === undefined);
        if (waiting.length) break;
        this.finishMinigame(t);
        continue;
      }
      if (g.phase === 'done') { this.settle(t); break; }
      break;
    }
  }

  finishMinigame(t) {
    const g = t.g, fill = {};
    t.seats.forEach((s, i) => { if (s.bot) fill[i] = R.cpuScore(g, i); });
    const n = g.mg.n;
    const res = R.finishMinigame(g, fill);
    this.settleBets(t, n, res);
  }
  settleBets(t, n, res) {
    const pool = `bet:${n}`;
    const bets = this.money.poolMoves(t, pool).filter((m) => m.type === TYPES.bet).map((m) => ({ pid: m.pid, amount: -m.amount, pick: m.meta.pick }));
    if (!bets.length) return;
    const winners = res.mode === 'ffa' ? res.teams.map((tm, i) => i).filter((i) => res.winners.includes(res.teams[i][0])) : res.winTeams;
    const split = splitBets(bets, winners);
    const name = MG[res.id]?.name || 'mini game';
    if (!split) { this.money.refundPool(t, pool, `GFR Party: nobody backed the winner of ${name}, bet returned (${t.code})`, (pid) => `HD:${t.code}:betback:${n}:${pid}`); return; }
    for (const [pid, c] of split) if (c > 0) this.money.move(t, { key: `HD:${t.code}:betwin:${n}:${pid}`, pid, amount: fromC(c), type: TYPES.betWin, note: `GFR Party: won the side bet on ${name} (${t.code})`, pool });
  }

  /** The game is over: pay the pot by standing among the people still seated. Safe to call again. */
  settle(t) {
    if (t.status === 'done') return;
    t.status = 'settling'; this.save();
    const potC = toC(this.money.balance(t, 'pot'));
    const standings = t.g.result?.standings || R.ranking(t.g);
    const eligible = standings.filter((r) => human(t.seats[r.seat]) && !t.seats[r.seat].left);
    const payouts = [];
    if (potC > 0 && eligible.length) {
      const groups = []; for (const r of eligible) { const last = groups[groups.length - 1]; if (last && last.place === r.place) last.ids.push(t.seats[r.seat].id); else groups.push({ place: r.place, ids: [t.seats[r.seat].id] }); }
      const shares = SHARES[Math.min(4, eligible.length)];
      const split = splitPot(potC, groups.map((x) => x.ids), shares);
      for (const [pid, c] of split) {
        if (c <= 0) continue;
        this.money.move(t, { key: `HD:${t.code}:win:${pid}`, pid, amount: fromC(c), type: TYPES.win, note: `GFR Party: ${ordinal(eligible.find((r) => t.seats[r.seat].id === pid).place)} place, pot share (${t.code})`, pool: 'pot' });
        payouts.push({ pid, amount: fromC(c) });
      }
    } else if (potC > 0) {
      this.money.refundPool(t, 'pot', `GFR Party: nobody left to win, buy-in returned (${t.code})`, (pid) => `HD:${t.code}:back:${pid}`);
    }
    t.status = 'done'; t.endedAt = this.now(); t.deadline = null; t.payouts = payouts;
    this.save();
  }

  /** Nobody is playing any more: every dollar goes back where it came from. */
  abandon(t, why) {
    if (t.g?.mg) this.money.refundPool(t, `bet:${t.g.mg.n}`, `GFR Party: game abandoned, bet returned (${t.code})`, (pid) => `HD:${t.code}:betback:${t.g.mg.n}:${pid}`);
    this.money.refundPool(t, 'pot', `GFR Party: game abandoned, buy-in returned (${t.code})`, (pid) => `HD:${t.code}:back:${pid}`);
    t.status = 'abandoned'; t.endedAt = this.now(); t.deadline = null; t.abandoned = why;
    this.save();
  }

  /** Someone left or went missing: end early if one person is left, give the money back if nobody is. */
  afterSeatChange(t) {
    if (t.status !== 'playing') return;
    const seated = t.seats.filter((s) => human(s) && !s.left);
    if (!seated.length || !this.active(t).length) return this.abandon(t, seated.length ? 'everyone went missing' : 'everyone left');
    if (this.humansAtStart(t) >= 2 && seated.length === 1) {
      if (t.g.phase === 'minigame') this.finishMinigame(t);
      if (t.g.phase !== 'done') R.finale(t.g);
      this.settle(t);
      return;
    }
    this.afterMove(t);
  }

  tick() {
    const now = this.now();
    if (now - (this.prunedAt || 0) >= 3600e3) this.prune(); // hourly is plenty for month-old games
    for (const t of Object.values(this.doc.tables)) {
      if (t.status === 'playing' && this.syncLive(t)) { this.save(); this.changed(t, null); }
      if (t.status === 'playing' && t.deadline && now < t.deadline && now >= t.deadline - REMIND_BEFORE_MS && t.remindedFor !== t.deadline) {
        t.remindedFor = t.deadline; this.save(); this.changed(t, null); // turn alerts see the ':remind' facts and send once
      }
      if (t.status === 'settling') { try { this.settle(t); } catch (e) { console.error('[party] settle', t.code, e.message); } continue; }
      if (t.status !== 'playing' || !t.deadline || now < t.deadline) continue;
      const g = t.g;
      const miss = (i) => { const s = t.seats[i]; s.misses = (s.misses || 0) + 1; if (s.misses >= MAX_MISSES) s.away = true; };
      if (g.phase === 'turn') { const seat = R.turnSeat(g); miss(seat); reportMissedTurn(this, t, t.seats[seat], 'party', now); R.autoTurn(g, seat, { plain: true }); }
      else if (g.phase === 'minigame') { for (const i of this.active(t)) if (g.mg.scores[i] === undefined) { miss(i); reportMissedTurn(this, t, t.seats[i], 'party', now); } this.finishMinigame(t); }
      this.clockOn(t);
      if (!this.active(t).length && t.seats.some((s) => human(s) && !s.left)) this.abandon(t, 'everyone went missing');
      else this.afterMove(t);
      this.save(); this.changed(t, null);
    }
  }

  /** Boot: finish any half-done money moves and any settlement a crash interrupted. */
  reconcile() {
    for (const t of Object.values(this.doc.tables)) {
      this.money.reconcile(t);
      if (t.status === 'lobby') { // a buy-in with no seat behind it (crash between the two) goes back
        for (const m of this.money.poolMoves(t, 'pot')) if (m.type === TYPES.buyin && !t.seats.some((s) => s.id === m.pid) && this.money.heldBy(t, 'pot', m.pid) > 0) this.money.refundPool(t, 'pot', `GFR Party: buy-in returned (${t.code})`, (pid) => `HD:${t.code}:orphan:${pid}`);
      }
      if (t.status === 'settling') this.settle(t);
    }
    this.prune();
  }

  /** Finished games a month old go, but only once every money move on them has landed (a pending one is boot's to finish). */
  prune() {
    const cut = this.now() - KEEP_ENDED_MS; let n = 0;
    this.prunedAt = this.now();
    for (const [code, t] of Object.entries(this.doc.tables)) {
      if (!['done', 'cancelled', 'abandoned'].includes(t.status) || !(t.endedAt < cut) || !(t.money?.moves || []).every((m) => m.state === 'done')) continue;
      delete this.doc.tables[code]; n++;
    }
    if (n) this.save();
    return n;
  }

  // ------------------------------------------------------------------ money views
  /** Money of yours a Hoedown is holding (buy-ins of unfinished games, open bets). Counts toward net worth. */
  escrow(p) { if (!p) return 0; let c = 0; for (const t of Object.values(this.doc.tables)) if (OPEN.includes(t.status) && t.money?.moves?.some((m) => m.pid === p.id)) c += toC(this.heldFor(t, p.id)); return fromC(c); }
  /** Open pools only: a finished game's pools are settled (winners' gains are already in their bankroll). */
  heldFor(t, pid) {
    if (!OPEN.includes(t.status)) return 0;
    return this.money.escrow(t, pid, ['pot', ...(t.g?.mg ? [`bet:${t.g.mg.n}`] : [])]);
  }

  // ------------------------------------------------------------------ views
  list(p) {
    const mineOrOpen = Object.values(this.doc.tables).filter((t) => (t.seats.some((s) => s.id === p.id) && ['lobby', 'playing'].includes(t.status)) || (t.status === 'lobby' && t.seats.length < MAX_SEATS))
      .sort((a, b) => (b.startedAt || b.createdAt) - (a.startedAt || a.createdAt)).slice(0, 20);
    return mineOrOpen.map((t) => ({ code: t.code, name: t.name, status: t.status, seats: t.seats.map((s) => ({ name: s.name, bot: !!s.bot })), settings: t.settings, mine: this.seatOf(t, p.id) >= 0,
      myTurn: partyTurns(t, this.now()).some((f) => f.playerId === p.id), round: t.g?.round || 0 }));
  }
  view(p, code) { const t = this.table(code); const i = this.seatOf(t, p.id); if (i >= 0) t.seats[i].seen = this.now(); if (this.syncLive(t)) { this.save(); this.changed(t, null); } return this.viewOf(t, p.id); }
  viewOf(t, pid) {
    const now = this.now(), me = this.seatOf(t, pid), g = t.g;
    const avatarOf = (s) => { if (s.bot) return s.avatar; try { return this.avatars?.info?.(this.store.players[s.id]) || null; } catch { return null; } };
    const seats = t.seats.map((s) => ({ id: s.id, name: s.name, bot: !!s.bot, left: !!s.left, away: !!s.away, online: !!s.bot || now - (s.seen || 0) < ONLINE_MS, avatar: avatarOf(s), bug: s.bug || this.strayBug(s.id) }));
    const out = { code: t.code, name: t.name, status: t.status, hostId: t.hostId, isHost: t.hostId === pid, me, settings: t.settings, seats, now, deadline: t.deadline, turnAt: t.turnAt, board: BOARD.id,
      boss: this.bossLook(),
      pot: this.money.balance(t, 'pot'), bankroll: this.store.players[pid]?.bankroll ?? null, betSizes: BET_SIZES, shares: SHARES[Math.min(4, Math.max(1, seats.filter((s) => !s.bot && !s.left).length))] };
    if (g) {
      const mg = g.mg ? { n: g.mg.n, id: g.mg.id, mode: g.mg.mode, teams: g.mg.teams, played: Object.keys(g.mg.scores).map(Number), started: Object.keys(t.plays?.[g.mg.n] || {}).map(Number), bday: g.mg.bday, breiden: g.mg.breiden, connor: g.mg.connor, bossCpu: g.mg.bossCpu, vroles: g.mg.vroles, noBets: !!MG[g.mg.id].noBets } : null;
      if (mg) {
        const pool = `bet:${mg.n}`, bets = this.money.poolMoves(t, pool).filter((m) => m.type === TYPES.bet);
        mg.picks = this.picksOf(t).map(({ label, seats, boss }) => ({ label, seats, ...(boss ? { boss } : {}) }));
        if (g.mg.id === 'keetch' && g.mg.bossCpu) mg.boss = this.bossLook();
        if (g.mg.id === 'keetch') mg.odds = { posse: R.keetchOdds('keetch', []), note: 'The posse beats Connor 60% of the time when both sides play an average game; better play moves it, from 45% to 75%.' };
        mg.bets = { total: fromC(bets.reduce((a, m) => a - toC(m.amount), 0)), byPick: mg.picks.map((pk, i) => fromC(bets.filter((m) => m.meta.pick === i).reduce((a, m) => a - toC(m.amount), 0))), count: bets.length,
          mine: (() => { const b = bets.find((m) => m.pid === pid); return b ? { pick: b.meta.pick, amount: -b.amount } : null; })() };
        if (me >= 0) mg.myScore = g.mg.scores[me] ?? null;
      }
      out.game = { round: g.round, rounds: g.rounds, phase: g.phase, order: g.order, turnSeat: R.turnSeat(g), turn: g.turn, pending: g.pending, bucklePos: g.bucklePos, traps: g.traps, gates: { bridge: true, ...g.gates }, lastCall: g.lastCall,
        players: g.players, seq: g.seq, feed: g.feed, mg, mgDone: g.mgDone.slice(-6), result: g.result };
      // Bet results for the finished mini games, from the ledger moves (what you staked and what came back).
      out.betResults = g.mgDone.slice(-6).map((r) => { const pool = `bet:${r.n}`, ms = this.money.poolMoves(t, pool); const mineIn = ms.filter((m) => m.pid === pid && m.type === TYPES.bet).reduce((a, m) => a - m.amount, 0); const mineOut = ms.filter((m) => m.pid === pid && m.amount > 0).reduce((a, m) => a + m.amount, 0); return { n: r.n, staked: mineIn, back: mineOut, pool: fromC(ms.filter((m) => m.type === TYPES.bet).reduce((a, m) => a - toC(m.amount), 0)) }; });
      out.myTurn = t.status === 'playing' && me >= 0 && ((g.phase === 'turn' && R.turnSeat(g) === me) || (g.phase === 'minigame' && g.mg?.scores[me] === undefined));
    }
    if (g?.mg && t.live?.n === g.mg.n) out.live = this.liveView(t, me);
    if (t.payouts) out.payouts = t.payouts.map((x) => ({ seat: t.seats.findIndex((s) => s.id === x.pid), amount: x.amount }));
    if (t.status === 'abandoned') out.abandoned = t.abandoned;
    if (me >= 0) out.myEscrow = this.heldFor(t, pid);
    return out;
  }

  mount(api, needPlayer, wrap) {
    const P = (req) => this.accounts.ensure(req.player);
    api.get('/party', needPlayer, wrap((req) => ({ tables: this.list(req.player), bug: this.bugOf(req.player.id), role: roleOf(this.cast, req.player.id), boss: this.bossLook(), bankroll: P(req).bankroll, options: { rounds: ROUNDS, buyIns: BUY_INS, clocks: CLOCKS, betSizes: BET_SIZES, maxSeats: MAX_SEATS }, minigames: MINIGAMES.map(({ id, name, tag }) => ({ id, name, tag })) })));
    api.post('/party/tables', needPlayer, wrap((req) => this.create(P(req), req.body || {})));
    api.get('/party/tables/:code', needPlayer, wrap((req) => this.view(req.player, req.params.code)));
    const post = (path, fn) => api.post(`/party/tables/:code/${path}`, needPlayer, wrap((req) => fn(P(req), req.params.code, req.body || {})));
    post('join', (p, c) => this.join(p, c));
    post('leave', (p, c) => this.leave(p, c));
    post('cancel', (p, c) => this.cancel(p, c));
    post('cpu', (p, c, b) => this.cpu(p, c, b));
    post('start', (p, c) => this.start(p, c));
    post('item', (p, c, b) => this.item(p, c, b));
    post('roll', (p, c) => this.roll(p, c));
    post('decide', (p, c, b) => this.decide(p, c, b));
    post('bet', (p, c, b) => this.bet(p, c, b));
    post('play', (p, c, b) => this.play(p, c, b));
    post('score', (p, c, b) => this.score(p, c, b));
    post('back', (p, c) => this.back(p, c));
    post('here', (p, c, b) => this.here(p, c, b));
  }
}
const ordinal = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
