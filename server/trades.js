// The Trading Post: bugs change hands between players. A trade names bugs on either side and, optionally, cash from
// the one proposing it; a plain cash offer is a trade with no bugs on the proposer's side. The recipient accepts or
// declines, the proposer can cancel, and an offer nobody answers expires after TRADE_OPEN_MS.
//
// Money safety. Cash offered is taken from the proposer's bankroll the moment the offer is made and held on their
// player record (`barnTrades.held[tradeId]`), in the same players.json write as the ledger debit, so it is counted
// in their net worth (Barn.escrow) and can't be spent twice. It leaves escrow exactly once, in one players.json write:
// to the recipient when the trade is accepted, back to the proposer otherwise. Bugs move in one barn.json write, with
// the trade's status flipped in that same write. If the server dies between the two writes, `settle()` finishes the
// job on the next look: a held amount whose trade was accepted is paid to the recipient, any other held amount whose
// trade is no longer open (or has vanished) goes back to its owner. The presence of the held entry is the marker, so
// a retry can never pay twice. Everything here is synchronous: one request runs to the end before the next starts,
// so a double tap or two players racing to accept see the first one's result.
//
// Ownership is checked when the offer is made and again at accept: bugs in a fight, posted on the bout board, down the
// mine with their owner, taken by the Heeshee, sick, collected by the specialist, fainted, dead, eggs and STEEZE can't
// go. A legendary can be traded: it moves, so there is still only the one.
//
// The board. A player can post one of their bugs with an asking price (`doc.listings`). Anyone else can buy it at that
// price straight away (a cash trade the owner has agreed to in advance, accepted in the same request) or send an offer
// on it, which is an ordinary trade carrying `listing` so the owner sees what it answers. A posting lives until its
// owner takes it down or the bug leaves their barn; a bug that can't go right now stays posted but can't be bought.
import crypto from 'node:crypto';
import { GameError } from './engine/game.js';
import { levelFor, formOf } from './engine/creatures.js';
import { isSteeze, STEEZE_STUCK } from './engine/steeze.js';
import { cents } from './accounts.js';
import { idOf, isHeesheeHeld } from './barn.js';
import { gymAt } from './engine/gym.js';
import { MAX_SHIFT_MS } from './mines.js';
import { requireGraduatedForTransfer } from './greenhorn.js';

export const TRADE_OPEN_MS = 48 * 3600e3;   // an unanswered offer expires after two days
export const TRADE_KEEP_MS = 14 * 24 * 3600e3; // closed trades stay in the history this long
export const TRADE_HISTORY = 200;          // and at most this many closed ones are kept in all
export const MAX_SIDE = 6;                  // bugs on one side of one trade
export const MAX_OPEN = 8;                  // open offers one player can have out at once
export const MAX_TRADE_CASH = 1_000_000;
export const MAX_POSTED = 6;                // bugs one player can have up on the board at once
const OPEN = 'open', ACCEPTED = 'accepted';
const DONE_WORD = { accepted: 'Accepted', declined: 'Declined', cancelled: 'Cancelled', expired: 'Expired', void: 'Called off' };

const asIds = (list) => {
  if (list == null) return [];
  if (!Array.isArray(list)) throw new GameError('Pick bugs from the list.', 400);
  const ids = list.map(Number);
  if (ids.some((n) => !Number.isFinite(n))) throw new GameError('Pick bugs from the list.', 400);
  if (new Set(ids).size !== ids.length) throw new GameError('The same bug is in there twice.', 400);
  return ids;
};
const asCash = (v) => {
  if (v === undefined || v === null || v === '') return 0;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) throw new GameError('Offer a real amount of money.', 400);
  if (Math.abs(cents(n) - n) > 1e-9) throw new GameError('Money comes in whole cents.', 400);
  if (n > MAX_TRADE_CASH) throw new GameError(`The most one trade can carry is $${MAX_TRADE_CASH.toLocaleString('en-US')}.`, 400);
  return cents(n);
};
const formsOf = (pen) => (pen.stage === 'egg' ? [] : Array.from({ length: (pen.evo || 0) + 1 }, (_, evo) => formOf(pen.species, evo)));
const heldOf = (p) => p?.barnTrades?.held || {};

export class Trades {
  constructor({ barn, store, accounts, now }) {
    this.barn = barn; this.store = store; this.accounts = accounts; this.now = now;
    barn.doc.trades ||= []; barn.doc.listings ||= [];
    barn.trades = this; // the Barn button's count and the net-worth escrow read from here
    try { this.settle(); } catch (error) { console.error('Trade settle at boot failed:', error.message); }
  }
  get doc() { return this.barn.doc; }
  list() { return this.doc.trades || []; }
  find(id) { return this.list().find((t) => t.id === id) || null; }
  /** Find one owned bug across the partner slot, stalls, and GFR Farms. */
  findPen(ownerId, id) {
    const active = this.barn.penOf(ownerId, id);
    if (active) return { pen: active, farm: false };
    const farmed = this.barn.farmBugs(ownerId).find((pen) => idOf(pen) === Number(id)) || null;
    return farmed ? { pen: farmed, farm: true } : { pen: null, farm: false };
  }
  /** Every hatched bug this player owns, active stalls first then GFR Farms. */
  ownedBugs(ownerId) {
    return [
      ...this.barn.bugs(ownerId).filter((pen) => pen.stage === 'creature').map((pen) => ({ pen, farm: false })),
      ...this.barn.farmBugs(ownerId).filter((pen) => pen.stage === 'creature').map((pen) => ({ pen, farm: true })),
    ];
  }
  /** Postings whose bug is still in its owner's barn or GFR Farms, hatched, and whose owner is still around. */
  listings() {
    return (this.doc.listings || []).filter((l) => {
      const p = this.store.players?.[l.owner];
      if (!p || p.hidden) return false;
      const { pen } = this.findPen(l.owner, l.bug);
      return pen?.stage === 'creature';
    });
  }
  listing(id) { return this.listings().find((l) => l.id === id) || null; }
  player(id) { const p = this.store.players?.[id]; return p ? this.accounts.ensure(p) : null; }
  /** Cash this player has tied up in their own open offers. */
  escrow(p) { return cents(Object.values(heldOf(p)).reduce((sum, n) => sum + (Number(n) || 0), 0)); }

  /** Why this bug can't be traded right now, or null when it can. */
  why(ownerId, pen, { farm = false } = {}) {
    const barn = this.barn, now = this.now();
    if (!pen) return 'That bug is not in the barn any more.';
    if (!farm && barn.onExpedition?.(ownerId) && pen === barn.doc.pens[ownerId]) return 'That partner is in Shaft 13.';
    if (pen.stage === 'egg') return 'Eggs stay put until they hatch.';
    if (pen.stage === 'dead' || (!farm && now >= barn.deathAt(pen))) return 'It is resting. For good.';
    if (isSteeze(pen.species)) return STEEZE_STUCK;
    if (isHeesheeHeld(pen)) return 'The Heeshee Mazode has it.';
    if (pen.sick) return `${pen.name} is sick. The Bug Center first.`;
    if (pen.taken) return `${pen.name} is with the specialist.`;
    if (pen.faintedAt) return `${pen.name} fainted. The Bug Center first.`;
    if (barn.fights.fightOf(ownerId)) return 'Not while a bug from that barn is in a fight.';
    const open = this.store.players?.[ownerId]?.barnBouts?.open;
    if (!farm && open && open.petBornAt === pen.bornAt) return `${pen.name} is posted on the bout board.`;
    const shift = barn.mines?.doc?.active?.[ownerId];
    if (!farm && pen === barn.doc.pens[ownerId] && shift && !shift.settlement && now - shift.startedAt < MAX_SHIFT_MS) return `${pen.name} is down the mine right now.`;
    return null;
  }
  /** One bug as both sides see it in a trade: what it is (and botch/permanent gym fit), never its needs, roids or care history.
   *  `mine`: the viewer's own bug, which also says whether it has trained today. */
  card(ownerId, pen, mine = false, { farm = false } = {}) {
    const level = levelFor(pen.xp, pen.cap);
    const fitAt = farm ? (pen.farmedAt || this.now()) : this.now();
    const fit = Math.round(gymAt(pen.gym, fitAt).fit * 100);
    return { id: idOf(pen), species: pen.species, name: pen.name, level, evo: pen.evo || 0,
      ...this.barn.hpOf(pen, level),
      ...(farm ? { farm: true } : {}),
      ...(pen.botched ? { botched: pen.botched } : {}), ...(fit > 0 ? { fit } : {}),
      ...(mine ? { gym: this.barn.gymStatus(pen) } : {}),
      style: this.barn.looksOf(ownerId, pen) || null };
  }
  /** Look up and check every bug one side puts in. */
  pick(ownerId, ids, whose) {
    return ids.map((id) => {
      const { pen, farm } = this.findPen(ownerId, id);
      if (!pen) throw new GameError(`${whose === 'yours' ? 'One of your bugs' : 'One of their bugs'} has left the barn. Look again.`, 409);
      const why = this.why(ownerId, pen, { farm });
      if (why) throw new GameError(why, 409);
      return { pen, farm };
    });
  }
  /**
   * Room for what comes in. ONE place decides: with GFR Farms (barn.placeNewBug) the overflow goes to the farm
   * instead of refusing; without it, the receiver's stalls are the limit.
   */
  roomFor(playerId, incoming, outgoing) {
    if (typeof this.barn.placeNewBug === 'function') return true; // GFR Farms takes the overflow
    return this.barn.bugs(playerId).length - outgoing + incoming <= this.barn.stalls(playerId);
  }
  /**
   * Put one received bug into `changes` (a barn.json change set built for the accept write): the partner's place if
   * it is empty, otherwise a free stall, otherwise GFR Farms. Uses barn.placement — the same helper placeNewBug uses —
   * so the accept stays one write (placeNewBug itself would commit mid-accept).
   */
  place(changes, playerId, pen) {
    if (typeof this.barn.placement === 'function') {
      const { changes: next } = this.barn.placement(playerId, pen, changes);
      Object.assign(changes, next);
      return;
    }
    const now = this.now();
    if (!changes.pens[playerId]) changes.pens[playerId] = pen;
    else changes.bench[playerId] = [...(changes.bench[playerId] || []), { ...pen, benchedAt: now }];
  }

  /** Expire old offers, then make sure every held amount is where its trade says. Safe to call any time. */
  settle() {
    const now = this.now();
    const stale = this.list().filter((t) => t.status === OPEN && now >= t.expiresAt);
    if (stale.length) this.close(stale.map((t) => t.id), 'expired');
    this.reconcile();
  }
  /** Money still held for trades that are no longer open: paid on, or returned. One players.json write. */
  reconcile() {
    const drafts = new Map(), draft = (id) => { if (!drafts.has(id)) { const p = this.player(id); drafts.set(id, p ? { ...p, barnTrades: { ...p.barnTrades, held: { ...heldOf(p) } } } : null); } return drafts.get(id); };
    for (const p of Object.values(this.store.players || {})) {
      for (const [id, amount] of Object.entries(heldOf(p))) {
        const t = this.find(id);
        if (t && t.status === OPEN) continue;
        const from = draft(p.id); delete from.barnTrades.held[id];
        const to = t?.status === ACCEPTED && t.from === p.id ? draft(t.to) : null;
        const toName = this.store.players?.[t?.to]?.name || 'someone', fromName = p.name || 'someone';
        if (to) this.accounts.change(to, amount, 'barn-trade', `Bug trade: paid by ${fromName}`, { save: false });
        else if (amount > 0) this.accounts.change(from, amount, 'barn-trade', `Bug trade: offer to ${toName} returned`, { save: false });
      }
    }
    const list = [...drafts.values()].filter(Boolean);
    if (list.length) this.store.commitPlayerDrafts(list);
  }
  /** Close open trades (declined, cancelled, expired, void) in one barn write, then hand back their held cash. */
  close(ids, status, extra = {}) {
    const now = this.now(), set = new Set(ids);
    const trades = this.list().map((t) => (set.has(t.id) && t.status === OPEN ? { ...t, status, closedAt: now, ...extra } : t));
    this.barn.commitDoc({ trades: this.prune(trades) });
    this.reconcile();
  }
  /** Open trades, plus closed ones from the last TRADE_KEEP_MS (newest TRADE_HISTORY). One whose cash is still held is never dropped. */
  prune(trades) {
    const now = this.now(), held = (t) => Object.hasOwn(heldOf(this.store.players?.[t.from]), t.id);
    const keep = trades.filter((t) => t.status === OPEN || held(t) || now - (t.closedAt || t.at) < TRADE_KEEP_MS);
    const closed = keep.filter((t) => t.status !== OPEN && !held(t)), drop = new Set(closed.slice(0, Math.max(0, closed.length - TRADE_HISTORY)).map((t) => t.id));
    return keep.filter((t) => !drop.has(t.id));
  }

  /** Offer a trade. `give`: your bug ids; `want`: theirs; `money`: cash from you on top. `listing`: an offer on a posted
   *  bug, which names the owner and the bug itself. */
  propose(playerId, body = {}) {
    this.settle();
    const posted = body.listing ? this.listing(String(body.listing)) : null;
    if (body.listing && !posted) throw new GameError('That bug is not up on the board any more.', 409);
    if (posted && posted.owner === playerId) throw new GameError('That one is yours.', 400);
    this.open(playerId, posted ? { give: body.give, money: body.money, to: posted.owner, want: [posted.bug], listing: posted.id } : body);
    return this.view(playerId);
  }
  /** Make and hold one open offer. `bought`: a buy at the asking price, which skips the open-offer limit (it closes at once). */
  open(playerId, body, { bought = false } = {}) {
    const to = String(body.to || ''), me = this.player(playerId), them = this.player(to);
    if (!me) throw new GameError('Sign in first.', 401);
    if (!them || them.hidden || to === playerId) throw new GameError('Pick another player to trade with.', 400);
    const give = asIds(body.give), want = asIds(body.want), money = asCash(body.money);
    if (!give.length && !want.length) throw new GameError('A trade needs at least one bug in it.', 400);
    if (!want.length && money > 0) throw new GameError('Ask for one of their bugs to go with the money.', 400);
    if (body.listing && !give.length && !money) throw new GameError('Offer some cash or a bug of yours.', 400);
    if (give.length > MAX_SIDE || want.length > MAX_SIDE) throw new GameError(`At most ${MAX_SIDE} bugs on each side.`, 400);
    if (!bought && this.list().filter((t) => t.status === OPEN && t.from === playerId).length >= MAX_OPEN) throw new GameError(`You have ${MAX_OPEN} offers out already. Cancel one first.`, 409);
    const mine = this.pick(playerId, give, 'yours'), theirs = this.pick(to, want, 'theirs');
    if (!this.roomFor(to, mine.length, theirs.filter((x) => !x.farm).length)) throw new GameError(`${them.name} has no free stall for that many bugs.`, 409);
    if (!this.roomFor(playerId, theirs.length, mine.filter((x) => !x.farm).length)) throw new GameError('You have no free stall for that many bugs. Build one, or put one of yours in.', 409);
    if (money > 0) {
      requireGraduatedForTransfer(me, this.now(), 'sending cash in bug trades');
      this.accounts.requireFunds(me, money, 'that offer');
    }
    const now = this.now(), id = crypto.randomUUID();
    const trade = { id, from: playerId, to, at: now, expiresAt: now + TRADE_OPEN_MS, status: OPEN, money,
      give: mine.map(({ pen, farm }) => this.card(playerId, pen, false, { farm })), want: theirs.map(({ pen, farm }) => this.card(to, pen, false, { farm })),
      ...(body.listing ? { listing: body.listing } : {}), ...(bought ? { bought: true } : {}) };
    // Money first, in one write with its escrow entry. If the barn write after it fails, settle() sees a held amount
    // with no trade and returns it.
    if (money > 0) {
      const d = { ...me, barnTrades: { ...me.barnTrades, held: { ...heldOf(me), [id]: money } } };
      this.accounts.change(d, -money, 'barn-trade', `Bug trade: offer to ${them.name} held`, { save: false });
      this.store.commitPlayerDrafts([d]);
    }
    try { this.barn.commitDoc({ trades: this.prune([...this.list(), trade]) }); } catch (error) { try { this.reconcile(); } catch { /* the next settle returns it */ } throw error; }
    return trade;
  }

  /** Put one of your bugs up on the board at `ask`. Posting a bug that is already up changes its price. */
  post(playerId, body = {}) {
    this.settle();
    if (!this.player(playerId)) throw new GameError('Sign in first.', 401);
    const [bug] = asIds([body.bug]), ask = asCash(body.ask);
    if (!(ask > 0)) throw new GameError('Name a price.', 400);
    const [{ pen }] = this.pick(playerId, [bug], 'yours'), live = this.listings();
    const same = live.find((l) => l.owner === playerId && l.bug === idOf(pen));
    if (!same && live.filter((l) => l.owner === playerId).length >= MAX_POSTED) throw new GameError(`You have ${MAX_POSTED} bugs up already. Take one down first.`, 409);
    const listing = same ? { ...same, ask } : { id: crypto.randomUUID(), owner: playerId, bug: idOf(pen), ask, at: this.now() };
    this.barn.commitDoc({ listings: [...live.filter((l) => l !== same), listing] });
    return this.view(playerId);
  }
  /** Take a posting down. Offers already sent on it stay open: they are ordinary offers for that bug. */
  unpost(playerId, id) {
    const all = this.doc.listings || [], l = all.find((x) => x.id === id);
    if (!l) return this.view(playerId); // already gone: a second tap
    if (l.owner !== playerId) throw new GameError('That posting is not yours.', 404);
    this.barn.commitDoc({ listings: this.listings().filter((x) => x.id !== id) });
    return this.view(playerId);
  }
  /** Pay the asking price: the owner agreed to it when they posted, so the bug moves now. */
  buy(playerId, id, confirmedAsk) {
    this.settle();
    const l = this.listing(String(id));
    if (!l) throw new GameError('That bug is not up on the board any more.', 409);
    if (l.owner === playerId) throw new GameError('That one is yours.', 400);
    if (confirmedAsk !== l.ask) throw new GameError('The asking price changed. Check the new price before buying.', 409);
    const trade = this.open(playerId, { to: l.owner, want: [l.bug], money: l.ask, listing: l.id }, { bought: true });
    try { this.accept(l.owner, trade.id); } catch (error) {
      try { this.close([trade.id], 'void', { reason: 'The sale fell through.' }); } catch { /* the next settle returns the cash */ }
      throw error;
    }
    const got = this.find(trade.id)?.want?.[0]?.name || 'It';
    return { ...this.view(playerId), bought: { name: got, money: l.ask } };
  }

  cancel(playerId, id) {
    this.settle();
    const t = this.find(id);
    if (!t || t.from !== playerId) throw new GameError('That offer is not yours to cancel.', 404);
    if (t.status !== OPEN) return this.view(playerId); // already closed: a second tap
    this.close([id], 'cancelled');
    return this.view(playerId);
  }
  decline(playerId, id) {
    this.settle();
    const t = this.find(id);
    if (!t || t.to !== playerId) throw new GameError('That offer is not for you.', 404);
    if (t.status !== OPEN) return this.view(playerId);
    this.close([id], 'declined');
    return this.view(playerId);
  }

  /** The recipient says yes: every bug and every cent moves, or nothing does. */
  accept(playerId, id) {
    this.settle();
    const t = this.find(id);
    if (!t || t.to !== playerId) throw new GameError('That offer is not for you.', 404);
    if (t.status === ACCEPTED) return this.view(playerId); // a double tap: the first one did it
    if (t.status !== OPEN) throw new GameError(`That offer was ${t.status}.`, 409);
    const from = this.player(t.from), to = this.player(playerId);
    if (!from) { this.close([id], 'void', { reason: 'Their account is gone.' }); throw new GameError('That player has left the Academy.', 409); }
    const giveIds = t.give.map((b) => b.id), wantIds = t.want.map((b) => b.id);
    let mine, theirs;
    try { theirs = this.pick(t.from, giveIds, 'theirs'); mine = this.pick(playerId, wantIds, 'yours'); } catch (error) {
      if (error instanceof GameError && /left the barn/.test(error.message)) this.close([id], 'void', { reason: 'A bug in it changed hands.' });
      throw error;
    }
    if (t.money > 0 && cents(heldOf(from)[id] || 0) !== cents(t.money)) { // never pay out money that isn't held
      this.close([id], 'void', { reason: 'The money was not held.' });
      throw new GameError('That offer fell through. Nothing moved.', 409);
    }
    if (!this.roomFor(playerId, theirs.length, mine.filter((x) => !x.farm).length)) throw new GameError('No free stall for that. Build one, or let a bug go first.', 409);
    if (!this.roomFor(t.from, mine.length, theirs.filter((x) => !x.farm).length)) throw new GameError(`${from.name} has no free stall for that right now.`, 409);

    // One barn.json write: both sides' bugs out, both sides' bugs in, names, Bugdex, stale challenges, the trade's status.
    const now = this.now(), barn = this.barn, doc = barn.doc;
    const changes = { pens: { ...doc.pens }, bench: { ...doc.bench }, names: { ...doc.names }, farm: { ...(doc.farm || {}) } };
    const out = { [t.from]: new Set(theirs.map(({ pen }) => idOf(pen))), [playerId]: new Set(mine.map(({ pen }) => idOf(pen))) };
    const partnerMoved = {};
    for (const [owner, ids] of Object.entries(out)) {
      if (changes.pens[owner] && ids.has(idOf(changes.pens[owner]))) { delete changes.pens[owner]; partnerMoved[owner] = true; }
      changes.bench[owner] = (changes.bench[owner] || []).filter((pen) => !ids.has(idOf(pen)));
      if (changes.farm[owner]?.length) changes.farm[owner] = changes.farm[owner].filter((pen) => !ids.has(idOf(pen)));
    }
    const arrive = (entries, toId, fromId) => {
      const used = new Set([
        ...(changes.pens[toId] ? [changes.pens[toId]] : []),
        ...(changes.bench[toId] || []),
        ...(changes.farm[toId] || []),
      ].flatMap((pen) => [idOf(pen), pen.bornAt]));
      for (const { pen, farm } of entries) {
        let next = farm ? barn.thaw(pen, false, now) : barn.unstall(pen); // farm bugs thaw to now; stall marks come off
        next = structuredClone(next);
        delete next.lastBout; // fight receipts belong to the old owner's ledger
        while (used.has(idOf(next)) || used.has(next.bornAt)) { next.bornAt += 1; if (next.eggAt) next.eggAt += 1; } // ids are per owner
        used.add(idOf(next)); used.add(next.bornAt);
        next.tradedAt = now; next.tradedFrom = this.store.players[fromId]?.name || 'someone';
        if (next.name) changes.names[next.name.toLowerCase()] = toId;
        barn.saw(toId, formsOf(next)); // the Bugdex: the receiver has met it
        this.place(changes, toId, next);
      }
    };
    arrive(theirs, playerId, t.from);
    arrive(mine, t.from, playerId);
    for (const owner of Object.keys(out)) { // the partner's place is never left empty while a stall has someone
      if (!changes.pens[owner] && changes.bench[owner]?.length) {
        const next = changes.bench[owner].find((pen) => pen.stage === 'creature') || changes.bench[owner][0];
        changes.pens[owner] = barn.unstall(next); changes.bench[owner] = changes.bench[owner].filter((pen) => pen !== next);
      }
    }
    const gone = (owner, bug) => out[owner] && (bug == null ? partnerMoved[owner] : out[owner].has(Number(bug)));
    changes.challenges = (doc.challenges || []).filter((c) => !gone(c.from, c.fromBug) && !gone(c.to, c.toBug));
    // other open offers that named a bug that just moved can't happen now: called off in this same write
    const moved = (owner, cards) => cards.some((b) => out[owner]?.has(b.id));
    const trades = this.list().map((x) => {
      if (x.id === id) return { ...x, status: ACCEPTED, closedAt: now };
      if (x.status === OPEN && (moved(x.from, x.give) || moved(x.to, x.want))) { return { ...x, status: 'void', closedAt: now, reason: 'A bug in it changed hands.' }; }
      return x;
    });
    changes.trades = this.prune(trades);
    changes.listings = this.listings().filter((l) => !out[l.owner]?.has(l.bug)); // a bug that moved comes off the board
    barn.commitDoc(changes);
    // One players.json write: the held cash to the recipient (and any voided offers' cash back). If this write fails,
    // the next settle() does it: the held entries are still there.
    this.reconcile();
    return { ...this.view(playerId), accepted: { id, got: theirs.map(({ pen }) => pen.name), gave: mine.map(({ pen }) => pen.name), money: t.money } };
  }

  /** Account deleted: every open offer to or from them is called off, and their held cash is settled first. */
  forget(playerId) {
    const ids = this.list().filter((t) => t.status === OPEN && (t.from === playerId || t.to === playerId)).map((t) => t.id);
    if (ids.length) this.close(ids, 'void', { reason: 'An account was deleted.' });
    if ((this.doc.listings || []).some((l) => l.owner === playerId)) this.barn.commitDoc({ listings: this.doc.listings.filter((l) => l.owner !== playerId) });
  }

  /** Something here the player has not looked at: an offer waiting on them, an answer to theirs, a posted bug sold. */
  unseen(playerId, t) {
    return (t.from === playerId && t.status !== OPEN && !t.seen && !t.bought) || (t.to === playerId && t.bought && t.status === ACCEPTED && !t.soldSeen);
  }
  /** The Barn button: offers waiting on you, plus news you have not looked at. */
  count(playerId) {
    const now = this.now();
    return this.list().filter((t) => (t.status === OPEN && t.to === playerId && now < t.expiresAt) || this.unseen(playerId, t)).length;
  }

  /** The trading post as this player sees it. `seen` marks their answered offers as read. */
  view(playerId, { seen = false } = {}) {
    this.settle();
    const players = this.store.players || {}, now = this.now(), name = (id) => players[id]?.name || 'A former member';
    const fresh = new Set(this.list().filter((t) => this.unseen(playerId, t)).map((t) => t.id)); // still fresh on this look
    if (seen && fresh.size) {
      this.barn.commitDoc({ trades: this.list().map((t) => (!fresh.has(t.id) ? t : t.bought ? { ...t, soldSeen: true } : { ...t, seen: true })) });
    }
    const board = this.listings(), askOf = new Map(board.map((l) => [l.id, l.ask]));
    const show = (t) => ({ id: t.id, from: t.from, to: t.to, fromName: name(t.from), toName: name(t.to), at: t.at, expiresAt: t.expiresAt, money: t.money, give: t.give, want: t.want,
      status: t.status, word: (t.bought && t.status === ACCEPTED ? (t.to === playerId ? 'Sold' : 'Bought') : DONE_WORD[t.status]) || null, closedAt: t.closedAt || null, ...(t.reason ? { reason: t.reason } : {}), ...(fresh.has(t.id) ? { fresh: true } : {}),
      ...(t.listing ? { listing: t.listing, ...(askOf.has(t.listing) ? { ask: askOf.get(t.listing) } : {}) } : {}), ...(t.bought ? { bought: true } : {}),
      ...(t.status === OPEN ? { expiresIn: Math.max(0, t.expiresAt - now) } : {}) });
    const mineAll = this.list().filter((t) => t.from === playerId || t.to === playerId);
    const yours = (ownerId, mine = false) => this.ownedBugs(ownerId).map(({ pen, farm }) => {
      const why = this.why(ownerId, pen, { farm });
      return { ...this.card(ownerId, pen, mine, { farm }), ...(why ? { why } : {}) };
    });
    const others = Object.values(players).filter((p) => p.id !== playerId && !p.hidden && this.ownedBugs(p.id).length > 0)
      .map((p) => ({ id: p.id, name: p.name, bugs: yours(p.id), room: this.barn.stalls(p.id) - this.barn.bugs(p.id).length }))
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    const me = players[playerId], openOn = (l, who) => this.list().filter((t) => t.status === OPEN && t.listing === l.id && (who ? t.from === who : true));
    // The board: newest first. Your own postings carry how many offers they have; others' carry your offer, if any.
    const listings = [...board].sort((a, b) => b.at - a.at).map((l) => {
      const { pen, farm } = this.findPen(l.owner, l.bug), why = this.why(l.owner, pen, { farm }), mine = l.owner === playerId;
      const sent = mine ? null : openOn(l, playerId)[0];
      return { id: l.id, owner: l.owner, ownerName: name(l.owner), ask: l.ask, at: l.at, mine, bug: this.card(l.owner, pen, mine, { farm }), ...(why ? { why } : {}),
        ...(mine ? { offers: openOn(l).length } : sent ? { sent: { id: sent.id, money: sent.money, bugs: sent.give.length } } : {}) };
    });
    return { serverNow: now, bankroll: me?.bankroll ?? null, held: this.escrow(me), maxSide: MAX_SIDE, maxOpen: MAX_OPEN, maxPosted: MAX_POSTED, openMs: TRADE_OPEN_MS,
      bounty: this.barn.bounty(playerId), mine: yours(playerId, true), room: this.barn.stalls(playerId) - this.barn.bugs(playerId).length, players: others, listings,
      incoming: mineAll.filter((t) => t.status === OPEN && t.to === playerId).map(show),
      outgoing: mineAll.filter((t) => t.status === OPEN && t.from === playerId).map(show),
      history: mineAll.filter((t) => t.status !== OPEN).sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0)).slice(0, 20).map(show) };
  }
}
