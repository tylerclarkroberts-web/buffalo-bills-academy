// Calhoun the Cowboy Cricket (server side). He sits in his chair at every Hold'em table. Hand him a cigarette from
// the Smoke Shop and he reads your hand: real equity, outs, pot odds and what each option is worth (engine/calhoun.js).
// Payment: one cigarette (a Hand-Rolled or a Filtered one; you hold them in the General Store bag) buys his counsel
// for the street you're on. Asking again on the same street (somebody raised in front of you, you want a re-read)
// is free while that one is still burning; a new street needs a new cigarette. No money moves here: buying a
// cigarette is the ordinary General Store purchase (/api/shop/buy). The advice is computed from YOUR table view only.
// He'll also take the smokes you bummed off the old-timers in the Acid Mines (server/npcMiners.js, a count in
// npcs.json): those go first, since they cost you nothing but a knockdown, then the cheapest Smoke Shop one.
import { GameError, viewFor } from './engine/game.js';
import { holdemAdvice } from './engine/calhoun.js';
import { ITEM } from './catalog/index.js';

/** What he'll smoke, cheapest first. The pipes and cigars stay yours: a $20,000 cigar is not a tip. */
export const CALHOUN_CIGS = ['tob-rollie', 'tob-filtered'];
export const CALHOUN = { gapMs: 2500, perMin: 8 };
/** The smokes pocketed from the old-timers down the mine (not a Smoke Shop item: a count in npcs.json). */
export const BUMMED = 'mine-bummed';
export const BUMMED_NAME = 'Bummed Smoke';

export class Calhoun {
  constructor({ shop, now, npcs = null }) {
    this.shop = shop; this.now = now; this.npcs = npcs; // npcs: the mine's old-timers (wired in app.js), for bummed smokes
    this.shop.doc.calhoun ||= {}; // player id -> { code, hand, street }: the street they've paid for
    this.log = new Map();          // player id -> recent ask times (memory only)
  }
  bummed(pid) { return Math.max(0, this.npcs?.smokes(pid) || 0); }
  /** Cigarettes this player could hand him right now: bummed mine smokes first, then the Smoke Shop's, cheapest first. */
  cigsOf(pid) {
    const own = this.shop.doc.inv[pid]?.own || {};
    const n = this.bummed(pid);
    return [...(n ? [{ id: BUMMED, name: BUMMED_NAME, price: 0, count: n, from: 'mines' }] : []),
      ...CALHOUN_CIGS.filter((id) => own[id]).map((id) => ({ id, name: ITEM[id].name, price: ITEM[id].price, count: 1, from: 'shop' }))];
  }
  paidFor(pid, t) {
    const r = this.shop.doc.calhoun[pid];
    return !!(r && t.hand && r.code === t.code && r.hand === t.hand.number && r.street === t.hand.street);
  }
  /** What the table view needs about him for this viewer. */
  info(t, pid) {
    return { cigs: pid ? this.cigsOf(pid) : [], paid: !!pid && this.paidFor(pid, t), cheapest: { id: CALHOUN_CIGS[0], name: ITEM[CALHOUN_CIGS[0]].name, price: ITEM[CALHOUN_CIGS[0]].price } };
  }
  /**
   * Ask for a read. Every check runs and the advice is worked out before a cigarette is spent, so a refused or
   * failed ask keeps it. Returns { advice, spent, free, cigs, pocketed }.
   */
  ask(t, p, { item = null } = {}) {
    const now = this.now();
    const seat = t.seats.findIndex((s) => s && s.playerId === p.id);
    if (seat < 0) throw new GameError('Calhoun only reads hands for folks sitting at the table.', 403);
    if (t.status === 'closed') throw new GameError('This table is closed.', 409);
    const recent = (this.log.get(p.id) || []).filter((at) => now - at < 60e3);
    if (recent.length && now - recent[recent.length - 1] < CALHOUN.gapMs) throw new GameError('Let the man finish his drag.', 429);
    if (recent.length >= CALHOUN.perMin) throw new GameError('Calhoun\'s coughing. Give him a minute.', 429);
    const view = viewFor(t, p.id, now); // only this player's own cards are in here
    const advice = holdemAdvice(view);
    if (!advice) throw new GameError('You need a live hand for Calhoun to read. Wait for the next deal.', 409);
    this.log.set(p.id, [...recent, now]);
    const free = this.paidFor(p.id, t);
    let spent = null;
    if (!free) {
      const mine = this.cigsOf(p.id).map((c) => c.id);
      if (!mine.length) { const e = new GameError('Calhoun wants a cigarette first.', 402); e.code = 'needCig'; throw e; }
      spent = item && mine.includes(item) ? item : mine[0];
      if (spent === BUMMED) { if (!this.npcs?.spendSmoke(p.id)) { const e = new GameError('Calhoun wants a cigarette first.', 402); e.code = 'needCig'; throw e; } }
      else delete this.shop.doc.inv[p.id].own[spent]; // one-time use, like every Smoke Shop item
      this.shop.doc.calhoun[p.id] = { code: t.code, hand: t.hand.number, street: t.hand.street };
      this.shop.save();
    }
    return { advice, spent, free, cigs: this.cigsOf(p.id), pocketed: !!spent && !!this.shop.doc.smokeOff[t.code] };
  }
  forget(pid) { delete this.shop.doc.calhoun[pid]; this.log.delete(pid); }
}
