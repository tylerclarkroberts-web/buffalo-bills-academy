import { reportMissedTurn } from '../missedTurns.js';
// v44 Blackjack service: persistence, bankroll moves, timers. Play money only.
// Bankroll rule: you buy in for the table's buy-in (chips come out of your bankroll) and cash out what is left when
// you leave or the game ends. A human house stakes a bank from their bankroll at the start and gets back whatever is
// left. Guntrad's bank is unlimited (it never touches anyone's bankroll).
import crypto from 'node:crypto';
import { cents, debtError } from '../accounts.js';
import { GameError } from '../engine/game.js';
import { newTable, viewFor, royalInfo, RULE_TEXT, cleanSettings, tableEdge } from './table.js';
import { edgeReport, ruleOptions, royalMaxPay, guntradProblems, MAIN_FLOOR, ROYAL_FLOOR, ACK, MIX, EDGE_TABLE } from './edge.js';
import * as G from './game.js';
import * as C from './continuous.js';
import { GUNTRAD_RULES, VEGAS_RULES, RULE_CHOICES, LIMITS, ROYAL } from './rules.js';
import { attachSeatBugs, tableBugOf } from '../tableBug.js';
import * as Kash from './kash.js';
import { dealerPrompt } from './pace.js';
import * as Tips from './tips.js';
import * as Pit from './pitboss.js';
import { isPovDisabled, setPovEnabled } from './povFlag.js';
import { requireGraduatedForTransfer } from '../greenhorn.js';

const edgeSummary = (t) => { const e = tableEdge(t); return { main: { edge: e.main.edge, tone: e.main.tone }, side: Object.fromEntries(Object.entries(e.side).map(([k, v]) => [k, { edge: v.edge, tone: v.tone }])), needsAck: e.needsAck, grandfathered: !!e.grandfathered }; };
export const cryptoRng = (n) => crypto.randomInt(n);
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const stats0 = () => ({ rounds: 0, wagered: 0, won: 0, lost: 0, bj: 0, biggest: 0 });
const HOUR = 3600e3, PRUNE_AFTER = 30 * 24 * HOUR;
export const GUNTRAD_PACE_MS = 1200; // between new Guntrad rounds, per player
export const GUNTRAD_ACTION_MS = 300; // between hit/stand/double/split/insurance calls
export const GUNTRAD_MAX_ROUNDS_PER_HOUR = 300;
const SEAT_STATS = ['rounds', 'wagered', 'won', 'lost', 'bj']; // what the admin report sums per player

export class Blackjack {
  constructor({ store, accounts, getPlayer, now, rng = cryptoRng, tickMs = 1000, paceMs, actionMs, maxGuntradPerHour = GUNTRAD_MAX_ROUNDS_PER_HOUR, avatars = null, barn = null }) {
    Object.assign(this, { store, accounts, getPlayer, now, rng, avatars, barn });
    this.paceMs = paceMs ?? (tickMs > 0 ? GUNTRAD_PACE_MS : 0);
    this.actionMs = actionMs ?? (tickMs > 0 ? GUNTRAD_ACTION_MS : 0);
    this.lastActAt = new Map();
    this.maxGuntradPerHour = maxGuntradPerHour;
    this.guntradPace = new Map();
    this.doc = store.loadDoc('blackjack', { tables: {} }); this.doc.tables ||= {}; this.doc.seatTotals ||= {};
    // Guntrad tables opened under the old rules move to his current dealer rules: with a fresh deck every round they would favor the player.
    for (const t of Object.values(this.doc.tables)) if (t.house?.mode === 'guntrad' && t.status !== 'closed' && t.status !== 'over' && t.rules) t.rules = { ...t.rules, s17: false, das: false };
    if (!this.doc.earnings) {
      this.doc.earnings = {};
      // Older tables reused seats without a ledger, so only their surviving cash-outs can be recovered.
      this.doc.earningsSince = Object.keys(this.doc.tables).length ? now() : null;
      for (const t of Object.values(this.doc.tables)) {
        for (const s of t.seats) if (s?.left && !s.bot && Number.isFinite(s.cashedOut) && Number.isFinite(s.startChips)) this.recordEarnings(s.id, s.cashedOut - s.startChips);
        if (t.paidOut && t.house.mode === 'player' && t.house.id && !t.house.staked && t.house.startBank > 0) this.recordEarnings(t.house.id, t.house.bank - t.house.startBank);
      }
      if (this.doc.earningsSince != null) this.save();
    }
    if (tickMs) { this.timer = setInterval(() => this.tick(), tickMs); this.timer.unref?.(); }
  }
  recordEarnings(pid, net) { this.doc.earnings[pid] = cents((this.doc.earnings[pid] || 0) + net); }
  earnings(pid) { return { net: this.doc.earnings[pid] || 0, partial: this.doc.earningsSince != null && !(this.getPlayer(pid)?.createdAt > this.doc.earningsSince) }; }
  save() {
    this.store.saveDoc('blackjack', this.doc);
    for (const t of Object.values(this.doc.tables || {})) this.drainMissed(t);
  }
  /** Promptness: report seats whose clock ran out (bet, insurance or play) since the last save. */
  drainMissed(t) {
    const list = t?.missedTurns;
    if (!Array.isArray(list) || !list.length) return;
    t.missedTurns = [];
    for (const seat of list) reportMissedTurn(this, t, t.seats?.[seat], 'blackjack', this.now());
  }
  table(code) { const t = this.doc.tables[String(code || '').toUpperCase()]; if (!t) throw new GameError('No blackjack table with that code.', 404); return t; }
  mutate(t, actorId, fn) { const r = fn(); this.settleMoney(t); this.save(); this.changed(t, actorId); return r; }
  /** v48: after a saved change, tell listeners (Slack turn DMs). Never throws into the game. */
  changed(t, actorId = null) { try { this.onChange?.(t, actorId); } catch { /* alerts must never break play */ } }
  tick() {
    const now = this.now(); let dirty = false;
    for (const t of Object.values(this.doc.tables)) {
      if (t.status !== 'playing') continue;
      const seq = t.seq, visit = t.pit?.visit || null; try { if (C.isContinuous(t)) C.advanceAll(t, now, this.rng); else G.advance(t, now, this.rng); } catch { /* keep ticking */ }
      try { Pit.tickPit(t, now, this.rng, { lastViews: t.watchers }); } catch { /* flavor must never break play */ }
      // Brisk's visit is served from memory (pitView); save when he arrives or leaves, not every second he stands there.
      if (t.seq !== seq || (t.pit?.visit || null) !== visit) { this.settleMoney(t); dirty = true; (this._tickChanged ||= []).push(t); }
    }
    if (dirty) this.save();
    for (const t of this._tickChanged || []) this.changed(t, null); this._tickChanged = null;
    if (now - (this.prunedAt || 0) >= HOUR) this.prune();
  }
  /** blackjack.json is rewritten whole on every change, so finished tables go 30 days after their last move (the
   *  table page polls closed tables, hence the wait). Earnings already live in doc.earnings; seat stats fold into
   *  doc.seatTotals so the admin numbers never drop. A table still holding anyone's money is never touched.
   *  onPrune(code) runs right after each delete: telemetry forgets the code before it can be reused. */
  prune() {
    const now = this.now(); this.prunedAt = now; let n = 0;
    for (const [code, t] of Object.entries(this.doc.tables)) {
      if (t.status !== 'closed' && !(t.status === 'over' && t.paidOut)) continue;
      if (t.house?.staked || t.seats.some((s) => s && !s.bot && !s.left && s.chips > 0)) continue;
      if (now - (t.log?.at(-1)?.t ?? t.startedAt ?? t.createdAt ?? 0) <= PRUNE_AFTER) continue;
      const counted = new Set();
      for (const s of t.seats) {
        if (!s || s.bot || !s.id) continue;
        const o = (this.doc.seatTotals[s.id] ||= { tables: 0, rounds: 0, wagered: 0, won: 0, lost: 0, bj: 0, biggest: 0 });
        if (!counted.has(s.id)) { counted.add(s.id); o.tables += 1; }
        for (const k of SEAT_STATS) o[k] = cents(o[k] + (s.stats?.[k] || 0));
        o.biggest = Math.max(o.biggest || 0, cents(s.stats?.biggest || 0));
      }
      delete this.doc.tables[code]; n++;
      try { this.onPrune?.(code); } catch { /* admin stats only */ }
    }
    if (n) this.save();
    return n;
  }
  /** When a game ends, every chip goes back to its owner's bankroll, once. */
  settleMoney(t) {
    if (t.status !== 'over' || t.paidOut) return;
    t.paidOut = true;
    for (const s of t.seats) if (s && !s.left && !s.bot) this.cashOut(t, s);
    if (t.house.mode === 'player' && t.house.id && t.house.staked) {
      const p = this.getPlayer(t.house.id);
      if (p && t.house.bank > 0) this.accounts.change(p, t.house.bank, 'blackjack', `Blackjack: house bank back (${t.code})`);
      this.recordEarnings(t.house.id, t.house.bank - t.house.startBank);
      t.house.staked = false;
    }
  }
  cashOut(t, s) {
    if (s.left) return;
    const p = this.getPlayer(s.id); s.left = true;
    if (p && s.chips > 0) this.accounts.change(p, s.chips, 'blackjack', `Blackjack cash-out (${t.code})`);
    this.recordEarnings(s.id, s.chips - s.startChips);
    s.cashedOut = s.chips; s.chips = 0;
  }

  /** Attach seat avatars (same Bust pipeline as poker). Bots get a stable gen seed.
   *  BJ view nulls bot ids (privacy); hang the avatar on the seat and also key avatars by seat index. */
  viewOf(t, viewerId) {
    const v = C.isContinuous(t) ? this.continuousView(t, viewerId) : viewFor(t, viewerId, this.now());
    if (!C.isContinuous(t) && v.round && v.mySeat >= 0) v.round.sneak = G.sneakable(t, v.mySeat);
    const avatars = {};
    v.seats = v.seats.map((seat, i) => {
      if (!seat) return null;
      const raw = t.seats[i];
      let avatar;
      if (raw.bot) avatar = { kind: 'gen', seed: `bjbot:${raw.name}`, bot: true };
      else {
        const p = this.getPlayer(raw.id);
        avatar = this.avatars && p ? this.avatars.info(p) : { kind: 'gen', seed: raw.id };
        avatars[raw.id] = avatar;
      }
      avatars[`seat:${i}`] = avatar;
      return { ...seat, avatar };
    });
    v.avatars = avatars;
    attachSeatBugs(v.seats, this.barn, (s) => s.id);
    // A player dealer stands behind the felt where Guntrad would: their avatar (photo or generated) and hatched bug.
    if (v.house && t.house.mode === 'player' && t.house.id) {
      const hp = this.getPlayer(t.house.id);
      v.house.avatar = this.avatars && hp ? this.avatars.info(hp) : { kind: 'gen', seed: t.house.id };
      const bug = tableBugOf(this.barn, t.house.id);
      if (bug) v.house.bug = bug;
      v.house.present = Kash.housePresent(t, this.now());
    }
    Object.assign(v, Kash.kashView(t, viewerId, this.now()));
    if (v.kashRoom && t.kashRoom) {
      const cid = t.kashRoom.cheaterId;
      const cp = this.getPlayer(cid);
      v.kashRoom.avatar = this.avatars && cp ? this.avatars.info(cp) : { kind: 'gen', seed: cid };
    }
    if (v.house && t.house.mode === 'player') {
      v.house.autopilot = t.house.autopilot !== false; // default on, so existing tables keep automatic dealing
      v.house.pov = t.house.id === viewerId && t.status === 'playing' && !isPovDisabled(this.store?.dir);
      if (t.house.id === viewerId) {
        v.dealer = dealerPrompt(t);
        // Presentation only, and only on the house view: a stale / hidden tab reads as away.
        const now = this.now();
        v.seats = v.seats.map((s) => {
          if (!s || s.bot) return s;
          if (!Pit.isPhoneStale(t, s.id, now, t.watchers)) return s;
          return { ...s, away: true };
        });
      }
    }
    v.canTip = Tips.canTip(t, viewerId);
    v.tip = Tips.tipView(t, this.now());
    v.pit = Pit.pitView(t, this.now());
    v.chat = (t.chat || []).slice(-8);
    return v;
  }
  /** Continuous play: you see your own game (deck, round, last hand) and a card-free line for everyone else's. */
  continuousView(t, viewerId) {
    const i = t.seats.findIndex((s) => s && !s.left && s.id === viewerId);
    const lane = i >= 0 ? t.lanes?.[i] : null;
    const mine = lane ? { ...t, round: lane.round, deck: lane.deck, last: lane.last, shuffles: lane.shuffles } : { ...t, round: null, last: null };
    const v = viewFor(mine, viewerId, this.now());
    v.continuous = true;
    v.lanes = C.laneSummary(t);
    v.log = t.log.filter((e) => e.lane == null || e.lane === i).slice(-60);
    v.limits.maxNow = i >= 0 && t.lanes?.[i] ? C.laneMaxBet(t, i) : v.limits.maxNow;
    v.house.free = t.house.mode === 'guntrad' ? null : C.freeBank(t);
    if (lane) { v.laneOver = lane.status === 'over' ? lane.overReason : null; if (v.round) v.round.sneak = G.sneakable(C.laneView(t, i), i); }
    // A present player-dealer should see every lane's cards (hole still hidden until the reveal) so they can
    // watch deals live and catch a Kash Bet. Seated players still get the card-free line for everyone else.
    if (t.house.mode === 'player' && t.house.id === viewerId) v.houseWatch = C.houseWatch(t, this.now());
    return v;
  }
  info() {
    return { defaults: GUNTRAD_RULES, playerDefaults: VEGAS_RULES, choices: RULE_CHOICES, limits: LIMITS, royal: ROYAL, royalEv: royalInfo(cleanSettings({}).royal), ruleText: RULE_TEXT(GUNTRAD_RULES, 'guntrad'),
      floors: { main: MAIN_FLOOR, royal: ROYAL_FLOOR, ack: ACK, mix: MIX }, edgeBase: { base: EDGE_TABLE.base, se: EDGE_TABLE.baseSe } };
  }
  /** v46: live house edge for the setup screen, plus which choices Guntrad refuses (and the royal payout caps). */
  preview(settings) {
    const s = cleanSettings(settings); const g = s.house === 'guntrad';
    const caps = {}; for (const [bet, def] of Object.entries(ROYAL)) caps[bet] = Object.fromEntries(def.tiers.map((t) => [t.k, g ? royalMaxPay(bet, t.k, s.royal[bet]) : t.max]));
    return { settings: s, royal: royalInfo(s.royal), ruleText: RULE_TEXT(s.rules, s.house), edge: edgeReport(s), options: ruleOptions(s.rules, g), caps, problems: g ? guntradProblems(s) : [] };
  }
  list(p) {
    return Object.values(this.doc.tables).filter((t) => t.status !== 'closed' && (t.hostId === p.id || t.house.id === p.id || t.seats.some((s) => s && (!s.left || t.status === 'over') && s.id === p.id)))
      .map((t) => {
        const seat = t.seats.findIndex((s) => s && (!s.left || t.status === 'over') && s.id === p.id);
        const me = seat >= 0 && !t.seats[seat].left ? seat : -1;
        const continuous = C.isContinuous(t), lane = seat >= 0 ? t.lanes?.[seat] : null;
        const r = continuous ? lane?.round : t.round;
        const playing = t.status === 'playing' && (!continuous || lane?.status === 'playing');
        const hand = r?.phase === 'play' ? r.hands[r.turn] : null;
        const betting = playing && r?.phase === 'betting' && me >= 0 && !r.bets[me] && t.seats[me].chips >= t.limits.min
          && (continuous ? C.laneMaxBet(t, me) : G.maxBetNow(t)) >= t.limits.min;
        const insurance = playing && r?.phase === 'insurance' && me >= 0 && r.hands.some((h) => h.seat === me) && !(me in r.insurance);
        const myTurn = !!(betting || insurance || (playing && me >= 0 && hand?.seat === me && !hand.done));
        const actor = playing && hand && !hand.done ? t.seats[hand.seat] : null;
        const turnLabel = t.status === 'over' ? 'Over'
          : t.status === 'lobby' ? t.hostId === p.id && t.seats.some((s) => s && !s.left) && (t.house.mode === 'guntrad' || t.house.id) ? 'Ready to start' : 'Not started'
          : t.status === 'playing' && !G.seatedHumans(t) ? 'Waiting for players'
          : t.house.id === p.id && t.status === 'playing'
            ? (Kash.housePresent(t, this.now()) ? "You're dealing" : 'Jump in to deal')
          : lane?.status === 'over' ? 'Cash out'
          : betting ? 'Place your bet' : insurance ? 'Insurance?' : myTurn ? 'Your turn'
          : r?.phase === 'betting' ? r.bets[me]?.out ? 'Sitting out' : me >= 0 && t.seats[me].chips < t.limits.min && !r.bets[me] ? 'Out of chips'
            : continuous && me >= 0 && !r.bets[me] ? 'Waiting for house bank' : 'Waiting for bets'
          : r?.phase === 'insurance' ? 'Waiting for insurance' : 'Playing';
        const deadline = playing ? r?.deadline || null : null;
        const turnMs = (t.turnSec || 0) * 1000;
        const waitingSince = myTurn ? (deadline != null && turnMs > 0 ? deadline - turnMs : (t.createdAt || 0)) : null;
        return { edge: edgeSummary(t), code: t.code, name: t.name, status: t.status, house: t.house.name,
          players: t.seats.filter((s) => s && (!s.left || t.status === 'over')).length, maxSeats: t.maxSeats,
          minBet: t.limits?.min ?? null, turnSec: t.turnSec || 0, waitingSince,
          isHost: t.hostId === p.id, isHouse: t.house.id === p.id, seated: me >= 0, round: r?.no || 0,
          canDeal: t.house.id === p.id && t.status === 'playing',
          myTurn, turnLabel, actorName: actor?.name || null, deadline };
      });
  }
  create(p, { name, settings }) {
    this.accounts.ensure(p);
    let code; do { code = Array.from({ length: 6 }, () => ALPHA[crypto.randomInt(ALPHA.length)]).join(''); } while (this.doc.tables[code]);
    const t = newTable({ code, name, host: { id: p.id, name: p.name }, settings });
    if (t.house.mode === 'player') requireGraduatedForTransfer(p, this.now(), 'playing player-banked blackjack');
    t.createdAt = this.now();
    this.doc.tables[code] = t;
    if (t.house.id !== p.id) this.seat(t, p);
    G.log(t, this.now(), `${p.name} opened the table. House: ${t.house.mode === 'guntrad' ? 'Guntrad (unlimited bank)' : t.house.name || 'to be picked'}.`, { k: 'open' });
    this.save();
    return this.viewOf(t, p.id);
  }
  seat(t, p) {
    if (t.seats.some((s) => s && !s.left && s.id === p.id)) return;
    const i = t.seats.findIndex((s) => !s || s.left);
    if (i < 0) throw new GameError('The table is full.', 409);
    this.accounts.requireFunds(p, t.settings.buyIn, 'the blackjack buy-in');
    this.accounts.change(p, -t.settings.buyIn, 'blackjack', `Blackjack buy-in (${t.code})`);
    t.seats[i] = { id: p.id, name: p.name, chips: t.settings.buyIn, startChips: t.settings.buyIn, stats: stats0() };
    G.log(t, this.now(), `${p.name} sits down with $${t.settings.buyIn}.`, { k: 'sit', seat: i });
    if (C.isContinuous(t) && t.status === 'playing') C.openLane(t, i, this.now(), this.rng);
    else if (!C.isContinuous(t) && t.status === 'playing' && (!t.round || ['done', 'over'].includes(t.round.phase))) {
      G.startRound(t, this.now(), this.rng);
    }
  }
  join(p, code, ack) {
    const t = this.table(code);
    const ed = tableEdge(t);
    if (ed.needsAck && ack !== true) { const e = new GameError(`High house edge: ${ed.ackReasons.join('; ')}. Tap "I understand" to sit down.`, 409); e.code = 'edge-ack'; throw e; }
    if (t.status === 'over' || t.status === 'closed') throw new GameError('That game is over.', 409);
    if (t.house.mode === 'player') requireGraduatedForTransfer(p, this.now(), 'playing player-banked blackjack');
    if (t.house.id === p.id) throw new GameError("You're the house at this table.", 409);
    return this.mutate(t, p.id, () => { this.seat(t, p); if (!C.isContinuous(t)) G.advance(t, this.now(), this.rng); return this.viewOf(t, p.id); });
  }
  setHouse(p, code, playerId) {
    const t = this.table(code);
    if (t.hostId !== p.id) throw new GameError('Only the host picks the house.', 403);
    if (t.status !== 'lobby' || t.house.mode !== 'player') throw new GameError('The house is set.', 409);
    const s = t.seats.find((x) => x && !x.left && x.id === playerId);
    if (!s && playerId !== p.id) throw new GameError('Pick someone sitting at the table.', 400);
    return this.mutate(t, p.id, () => {
      if (t.house.id && t.house.id !== playerId) { const back = this.getPlayer(t.house.id); if (back) this.seat(t, back); }
      if (s) { this.cashOut(t, s); const i = t.seats.indexOf(s); t.seats[i] = null; }
      const hp = this.getPlayer(playerId);
      if (hp) requireGraduatedForTransfer(hp, this.now(), 'playing player-banked blackjack');
      t.house.id = playerId; t.house.name = hp?.name || 'House';
      G.log(t, this.now(), `${t.house.name} will be the house.`, { k: 'house' });
      return this.viewOf(t, p.id);
    });
  }
  start(p, code) {
    const t = this.table(code);
    if (t.hostId !== p.id) throw new GameError('Only the host can start.', 403);
    if (t.status !== 'lobby') throw new GameError('Already started.', 409);
    if (t.house.mode === 'player' && !t.house.id) throw new GameError('Pick the house first.', 409);
    if (!t.seats.some((s) => s && !s.left)) throw new GameError('Nobody is sitting down yet.', 409);
    return this.mutate(t, p.id, () => {
      if (t.house.mode === 'player') {
        const hp = this.getPlayer(t.house.id);
        this.accounts.requireFunds(hp, t.settings.houseBank, 'the house bank');
        this.accounts.change(hp, -t.settings.houseBank, 'blackjack', `Blackjack: house bank (${t.code})`);
        t.house.bank = t.house.startBank = t.settings.houseBank; t.house.staked = true;
      }
      for (let b = 0; b < t.settings.bots; b++) {
        const i = t.seats.findIndex((s) => !s || s.left); if (i < 0) break;
        t.seats[i] = { id: `bot-${b}`, name: ['Dusty', 'Slim', 'Ma Barker'][b], bot: true, chips: t.settings.buyIn, startChips: t.settings.buyIn, stats: stats0() };
      }
      t.status = 'playing'; t.startedAt = this.now();
      if (t.house.mode === 'player') {
        if (t.house.autopilot == null) t.house.autopilot = true;
        Pit.schedulePit(t, this.now(), this.rng);
      }
      if (C.isContinuous(t)) { t.lanes = {}; t.seats.forEach((s, i) => { if (s && !s.left && !s.bot) C.openLane(t, i, this.now(), this.rng); }); }
      else G.startRound(t, this.now(), this.rng);
      return this.viewOf(t, p.id);
    });
  }
  mySeat(t, p) { const i = t.seats.findIndex((s) => s && !s.left && s.id === p.id); if (i < 0) throw new GameError('Take a seat first.', 409); return i; }
  play(p, code, fn) {
    const t = this.table(code);
    if (t.status !== 'playing') throw new GameError('The game is not running.', 409);
    if (C.isContinuous(t)) return this.mutate(t, p.id, () => { const i = this.mySeat(t, p); C.laneOp(t, i, this.now(), this.rng, (lane) => fn(lane, i, true)); return this.viewOf(t, p.id); });
    return this.mutate(t, p.id, () => { G.advance(t, this.now(), this.rng); fn(t, this.mySeat(t, p)); return this.viewOf(t, p.id); });
  }
  /** Chips this player has sitting at blackjack tables (they pay a Foreman's debt before a worksheet can). */
  chipsOf(pid) {
    let total = 0;
    for (const t of Object.values(this.doc.tables)) for (const s of t.seats || []) if (s && s.id === pid && !s.left) total += s.chips || 0;
    return total;
  }
  requireSolvent(p) { if (this.accounts.store.players[p.id]?.bankroll < 0) throw debtError(); }
  /** Guntrad only: hit/stand/insurance calls can't arrive faster than a hand can be read. */
  paceAction(p, t, run) {
    if (t.house?.mode !== 'guntrad' || !(this.actionMs > 0)) return run();
    const now = this.now();
    if (now - (this.lastActAt.get(p.id) ?? -Infinity) < this.actionMs) throw new GameError('Easy there — one move at a time.', 429);
    const res = run(); this.lastActAt.set(p.id, now); return res;
  }
  bet(p, code, body) {
    this.requireSolvent(p);
    const t = this.table(code); const b = { bet: body?.bet, royal: body?.royal || {} };
    if (t.house?.mode === 'guntrad' && t.status === 'playing') {
      const now = this.now();
      const seat = this.mySeat(t, p);
      const cont = C.isContinuous(t);
      const cur = cont ? t.lanes?.[seat] : t;
      const roundKey = `${t.code}:${cur?.roundNo || 0}`;
      const rec = this.guntradPace.get(p.id) || { lastBetAt: -Infinity, lastRoundKey: null, recent: [] };
      rec.recent = rec.recent.filter((ts) => now - ts < HOUR);
      if (rec.lastRoundKey !== roundKey) {
        if (this.paceMs > 0 && now - rec.lastBetAt < this.paceMs) throw new GameError('Easy there — Guntrad is still shuffling the cards.', 429);
        if (this.maxGuntradPerHour > 0 && rec.recent.length >= this.maxGuntradPerHour) throw new GameError('Guntrad needs a smoke break. Give his wrists a rest and try again later.', 429);
      }
      const res = cont
        ? this.mutate(t, p.id, () => { C.placeBet(t, seat, b, now, this.rng); return this.viewOf(t, p.id); })
        : this.play(p, code, (tb, i) => G.placeBet(tb, i, b, now, this.rng));
      if (rec.lastRoundKey !== roundKey) { rec.lastBetAt = now; rec.lastRoundKey = roundKey; rec.recent.push(now); this.guntradPace.set(p.id, rec); }
      return res;
    }
    if (C.isContinuous(t) && t.status === 'playing') return this.mutate(t, p.id, () => { C.placeBet(t, this.mySeat(t, p), b, this.now(), this.rng); return this.viewOf(t, p.id); });
    return this.play(p, code, (t, i) => G.placeBet(t, i, b, this.now(), this.rng));
  }
  sitOut(p, code) {
    if (C.isContinuous(this.table(code))) throw new GameError("Nobody's waiting on you here: just bet when you're ready.", 409);
    return this.play(p, code, (t, i) => G.sitOut(t, i, this.now(), this.rng));
  }
  insure(p, code, yes) { return this.paceAction(p, this.table(code), () => this.play(p, code, (t, i) => G.insure(t, i, !!yes, this.now(), this.rng))); }
  act(p, code, action) {
    if (action === 'double' || action === 'split') this.requireSolvent(p);
    return this.paceAction(p, this.table(code), () => this.play(p, code, (t, i) => G.act(t, i, String(action || ''), this.now(), this.rng)));
  }
  /** Kash Bet: a late royal bet against a player dealer (see G.sneakBet and ./kash.js). */
  sneak(p, code, body) {
    this.requireSolvent(p);
    const t = this.table(code);
    return this.mutate(t, p.id, () => {
      const i = this.mySeat(t, p);
      const now = this.now();
      let result;
      if (C.isContinuous(t)) C.laneOp(t, i, now, this.rng, (lane) => { result = G.sneakBet(lane, i, body?.royal || {}, now); });
      else { G.advance(t, now, this.rng); result = G.sneakBet(t, i, body?.royal || {}, now); }
      const s = t.seats[i];
      Kash.recordKash(t, { seat: i, id: s.id, name: s.name, stake: result.stake, net: result.net, kinds: result.kinds }, now);
      return this.viewOf(t, p.id);
    });
  }
  /** Poll: this is the only place a player is marked as watching the table. */
  view(p, code) { const t = this.table(code); Kash.noteView(t, p.id, this.now()); return this.viewOf(t, p.id); }
  kashCatch(p, code) {
    const t = this.table(code);
    return this.mutate(t, p.id, () => {
      const room = Kash.callSecurity(t, p.id, this.now());
      G.log(t, this.now(), `${t.house.name} calls security on ${room.cheaterName}.`, { k: 'kash-catch', seat: room.seat, id: room.cheaterId });
      return this.viewOf(t, p.id);
    });
  }
  kashHit(p, code, body) {
    const t = this.table(code);
    return this.mutate(t, p.id, () => { Kash.recordHit(t, p.id, body || {}, this.now()); return this.viewOf(t, p.id); });
  }
  kashFinish(p, code, body) {
    const t = this.table(code);
    return this.mutate(t, p.id, () => {
      const room = t.kashRoom;
      if (!room || room.status === 'done') throw new GameError('Nobody is in the room.', 409);
      if (room.dealerId !== p.id) throw new GameError('Only the dealer can collect.', 403);
      const s = t.seats[room.seat];
      const cheater = this.getPlayer(room.cheaterId);
      const dealer = this.getPlayer(p.id);
      const chips = s && !s.left ? s.chips : 0;
      const bankroll = cheater && typeof cheater.bankroll === 'number' ? cheater.bankroll : 0;
      const plan = Kash.planCollect({ won: room.won, extra: body?.extra, chips, bankroll });
      if (plan.fromChips && s && !s.left) s.chips = Math.round((s.chips - plan.fromChips) * 100) / 100;
      if (plan.fromBankroll && cheater) this.accounts.change(cheater, -plan.fromBankroll, 'blackjack', `Kash Bet: security collected $${plan.take} at ${t.code}`, { save: false });
      if (plan.take && dealer) this.accounts.change(dealer, plan.take, 'blackjack', `Kash Bet: recovered $${plan.take} from ${room.cheaterName} (${t.code})`, { save: false });
      if (plan.take) this.accounts.save();
      room.status = 'done'; room.collect = plan; room.doneAt = this.now();
      G.log(t, this.now(), `Security collected $${plan.take} from ${room.cheaterName} (Kash Bet $${plan.won} + $${plan.extra} extra).`, { k: 'kash-collect', seat: room.seat, id: room.cheaterId, take: plan.take, won: plan.won, extra: plan.extra, fromChips: plan.fromChips, fromBankroll: plan.fromBankroll });
      t.kashNotice ||= {};
      const notice = { take: plan.take, won: plan.won, extra: plan.extra, from: room.cheaterName, by: t.house.name, hits: (room.hits || []).length };
      t.kashNotice[room.cheaterId] = { kind: 'caught', ...notice };
      t.kashNotice[p.id] = { kind: 'collected', ...notice };
      t.kashRoom = { ...room }; // keep a moment so the client can close the toy, then view hides it (status done)
      return this.viewOf(t, p.id);
    });
  }
  kashDismiss(p, code) {
    const t = this.table(code);
    return this.mutate(t, p.id, () => { Kash.clearNotice(t, p.id); return this.viewOf(t, p.id); });
  }
  leave(p, code) {
    const t = this.table(code);
    return this.mutate(t, p.id, () => {
      if (t.house.id === p.id) { if (t.status === 'playing') this.endTable(t, `${t.house.name} closed the bank.`); else if (t.status === 'lobby') { t.house.id = null; t.house.name = null; } return this.viewOf(t, p.id); }
      const i = this.mySeat(t, p); const r = t.round;
      if (C.isContinuous(t)) C.closeLane(t, i, this.now());
      if (t.status === 'playing' && r && r.phase !== 'betting' && r.hands.some((h) => h.seat === i)) throw new GameError('Finish this round first.', 409);
      if (r?.bets[i] && !r.bets[i].out) { t.seats[i].chips += r.bets[i].bet + (r.bets[i].side.match || 0) + (r.bets[i].side.pairs || 0); delete r.bets[i]; }
      const s = t.seats[i]; this.cashOut(t, s);
      G.log(t, this.now(), `${s.name} cashes out $${s.cashedOut}.`, { k: 'leave', seat: i });
      if (t.status === 'playing' && !G.seatedHumans(t)) {
        // A player-dealt table stays open while the house can still cover the min, so a new player can sit.
        // Guntrad (or a broke human house) still ends when everyone leaves.
        if (t.house.mode === 'player' && t.house.id && !G.houseBroke(t)) {
          G.log(t, this.now(), 'The table stays open, waiting for someone to sit down.', { k: 'wait' });
          if (C.isContinuous(t)) C.check(t, this.now());
          else G.advance(t, this.now(), this.rng);
        } else this.endTable(t, 'Everyone left.');
      }
      else if (C.isContinuous(t)) C.check(t, this.now());
      else G.advance(t, this.now(), this.rng);
      return this.viewOf(t, p.id);
    });
  }
  close(p, code) {
    const t = this.table(code);
    if (t.hostId !== p.id) throw new GameError('Only the host can close the table.', 403);
    return this.mutate(t, p.id, () => { if (t.status !== 'over') this.endTable(t, 'The host closed the table.'); this.settleMoney(t); t.status = 'closed'; return this.viewOf(t, p.id); });
  }
  endTable(t, why) { if (C.isContinuous(t) && t.status === 'playing') C.endTable(t, this.now(), why); else G.endGame(t, this.now(), why); }
  seatedOpen(pid) { return Object.values(this.doc.tables).some((t) => (t.status === 'playing' || t.status === 'lobby') && (t.house.id === pid || t.seats.some((s) => s && !s.left && s.id === pid))); }

  setAutopilot(p, code, on) {
    const t = this.table(code);
    if (t.house.mode !== 'player' || t.house.id !== p.id) throw new GameError('Only the dealer can set autopilot.', 403);
    return this.mutate(t, p.id, () => { G.setAutopilot(t, on !== false, this.now(), this.rng); return this.viewOf(t, p.id); });
  }
  dealerAct(p, code, action) {
    const t = this.table(code);
    if (t.house.mode !== 'player' || t.house.id !== p.id) throw new GameError('Only the dealer can deal.', 403);
    return this.mutate(t, p.id, () => { G.advance(t, this.now(), this.rng); G.dealerAct(t, action, this.now(), this.rng); return this.viewOf(t, p.id); });
  }
  tip(p, code, body = {}) {
    const t = this.table(code);
    this.accounts.ensure(p);
    return this.mutate(t, p.id, () => {
      const rec = Tips.tip(t, { from: p, accounts: this.accounts, getPlayer: this.getPlayer, amount: body.amount, id: body.id, now: this.now() });
      if (rec.amount >= Tips.BIG_TIP && !rec.replay) try { Pit.remarkBigTip(t, this.now()); } catch { /* flavor */ }
      return this.viewOf(t, p.id);
    });
  }
  povDisabled() { return isPovDisabled(this.store?.dir); }
  setPovEnabled(on) { return setPovEnabled(this.store.dir, on !== false); }

    /** iOS Safari fires pagehide / visibilitychange on an app switch. Mark the player paused so
   *  the pit boss does not treat that lag as a phone, then clear it when they come back. */
  presence(p, code, body = {}) {
    const t = this.table(code);
    if (!p?.id) return this.viewOf(t, p?.id);
    t.backgrounded ||= {};
    const state = String(body.state || '');
    if (state === 'paused' || state === 'hidden') {
      if (!t.backgrounded[p.id]) t.backgrounded[p.id] = this.now();
    } else {
      delete t.backgrounded[p.id];
    }
    return this.viewOf(t, p.id);
  }
  forcePit(p, code, body = {}) {

    const t = this.table(code);
    if (t.hostId !== p.id && t.house.id !== p.id) throw new GameError('no', 403);
    return this.mutate(t, p.id, () => {
      t.pit ||= { name: Pit.PIT_NAME, visits: 0, max: 4, nextAt: 0, visit: null, lastPhone: {} };
      t.pit.nextAt = 0;
      t.pit.visit = null;
      t.pit.visits = Math.min(t.pit.visits || 0, Math.max(0, (t.pit.max || 4) - 1));
      if (body.hiddenId && t.watchers) {
        t.watchers[body.hiddenId] = this.now() - Pit.PHONE_MS - 1;
        if (t.backgrounded) delete t.backgrounded[body.hiddenId];
      }
      Pit.tickPit(t, this.now(), () => 0, { lastViews: t.watchers });
      if (body.line && t.pit.visit) t.pit.visit.line = String(body.line);
      if (body.loom && t.pit.visit) {
        const now = this.now();
        t.pit.visit.approachUntil = now - 1;
        t.pit.visit.loomUntil = now + 4000;
        t.pit.visit.until = now + 6000;
      }
      return this.viewOf(t, p.id);
    });
  }
  say(p, code, text) {
    const t = this.table(code);
    if (t.status === 'closed') throw new GameError('This table is closed.', 409);
    const seated = t.seats.some((s) => s && !s.left && s.id === p.id) || (t.house.mode === 'player' && t.house.id === p.id);
    if (!seated) throw new GameError('Take a seat to talk at this table.', 403);
    return this.mutate(t, p.id, () => {
      const heard = Pit.hearSay(t, p, text, this.now());
      t.chat = [...(t.chat || []), { id: p.id, name: p.name, text: heard.text, at: this.now(), swear: heard.warned }].slice(-20);
      G.log(t, this.now(), `${p.name}: ${heard.text}`, { k: 'say', from: p.id, text: heard.text });
      return this.viewOf(t, p.id);
    });
  }
}
