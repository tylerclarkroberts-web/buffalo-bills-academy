// Player money in the closed economy: bankroll, transaction log, poker/mining stats.
// Money is play money in whole cents (stored as dollars rounded to 2 decimals).
import { GameError } from './engine/game.js';
import { addMoney } from './moneyTotals.js';

export const STARTING_BANKROLL = 1000;
const MAX_TXNS = 200;
const MAX_SHIFT_HISTORY = 50;
export const cents = (x) => Math.round(x * 100) / 100;
/** A negative bankroll is Foreman's debt: nothing may be bought, bet or bought into until it is cleared. */
export function debtError() {
  const e = new GameError('Foreman\u2019s debt: you\u2019re in the negative. Finish his math worksheet (or win it back) before you spend or bet.', 402);
  e.code = 'foreman_debt';
  return e;
}

export class Accounts {
  constructor({ store, now }) { this.store = store; this.now = now; }

  /** Lazily give any player (new or from before the economy existed) a wallet. */
  ensure(p) {
    if (!p) return p;
    if (typeof p.bankroll !== 'number') {
      p.bankroll = STARTING_BANKROLL;
      p.txns = [{ t: this.now(), type: 'start', amount: STARTING_BANKROLL, note: 'Starting bankroll', balance: STARTING_BANKROLL }];
      p.stats ||= { handsPlayed: 0, handsWon: 0, biggestPot: 0, chipsWon: 0 };
      p.mining ||= { shifts: 0, earned: 0, jackpots: 0, best: 0, history: [], recentStarts: [], totalMs: 0, timedShifts: 0 };
      p.holdings ||= {};
      p.invest ||= { realized: 0 };
      this.store.savePlayers();
    }
    p.stats ||= { handsPlayed: 0, handsWon: 0, biggestPot: 0, chipsWon: 0 };
    p.mining ||= { shifts: 0, earned: 0, jackpots: 0, best: 0, history: [], recentStarts: [], totalMs: 0, timedShifts: 0 };
    p.holdings ||= {};
    p.invest ||= { realized: 0 };
    return p;
  }
  save() { this.store.savePlayers(); }

  log(p, type, amount, note, notify = true) {
    const entry = { t: this.now(), type, amount: cents(amount), note, balance: p.bankroll };
    p.txns = [...(p.txns || []), entry].slice(-MAX_TXNS);
    addMoney(p, type, entry.amount); // lifetime totals by type; txns keep only the last 200
    if (notify) this.publish(p, entry);
  }
  publish(p, entry) {
    if (this.onLog) { try { this.onLog(p, entry); } catch { /* the admin ledger must never break a payout */ } }
  }
  requireFunds(p, amount, what = 'that') {
    this.ensure(p);
    if (p.bankroll < 0) throw debtError();
    if (p.bankroll + 1e-9 < amount) {
      throw new GameError(`You need $${fmt(amount)} for ${what} but have $${fmt(p.bankroll)}. Sell some investments or work a shift in the Acid Mines.`, 402);
    }
  }
  /** Move money. `force` lets the poker hook record a buy-in that was already checked. */
  change(p, amount, type, note, { force = false, save = true, notify = true } = {}) {
    this.ensure(p);
    if (amount < 0 && p.bankroll < 0 && !force) throw debtError();
    const next = cents(p.bankroll + amount);
    // only spending can be refused: a player in debt still gets paid
    if (amount < 0 && next < -1e-9 && !force) throw new GameError(`Not enough money: you have $${fmt(p.bankroll)}.`, 402);
    p.bankroll = next;
    this.log(p, type, amount, note, notify);
    if (save) this.save();
    return p.bankroll;
  }

  recordShift(p, r) {
    this.ensure(p);
    if (r.shiftId && p.mining.lastSettlement?.shiftId === r.shiftId) return p.mining.lastSettlement;
    const draft = { ...p, mining: { ...p.mining } };
    const m = draft.mining;
    // A guide earns its trip in the same idempotent players.json write as the haul.
    if (r.shiftId && r.guideTrip) {
      const { id, trips } = r.guideTrip;
      m.guideTrips = { ...m.guideTrips, [id]: trips };
      // The rescue wound belongs to this bug, even if the miner changes partners.
      // Never infer it from old trip counts or charge an earlier visitor retroactively.
      if (trips === 3 && r.collected === r.capacity) m.guideCare = { id };
    }
    m.shifts += 1; m.earned = cents(m.earned + r.amount); m.best = Math.max(m.best, r.amount);
    if (['motherlode', 'aliens', 'diamonds'].includes(r.outcome) || r.amount >= 10000) m.jackpots += 1;
    // v38: how long each finished shift took (clock-in to payout, ms), plus a running total. Stored only, not shown yet.
    const ms = Number.isFinite(r.ms) && r.ms > 0 ? Math.round(r.ms) : 0;
    m.totalMs = (m.totalMs || 0) + ms; m.timedShifts = (m.timedShifts || 0) + (ms ? 1 : 0);
    m.history = [...m.history, { t: r.at, outcome: r.outcome, amount: r.amount, ...(ms ? { ms } : {}) }].slice(-MAX_SHIFT_HISTORY);
    this.change(draft, r.amount, 'mine', `Acid Mines: ${r.title.toLowerCase()}`, { save: false });
    if (r.shiftId) m.lastSettlement = { ...r, bankroll: draft.bankroll };
    this.store.commitPlayerDrafts([draft]);
    return m.lastSettlement;
  }
  // Cart freight contributes to mine earnings without settling a normal shift.
  // The receipt must outlive the rolling transaction log.
  recordAcidShipment(p, id, value) {
    this.ensure(p);
    if (p.mining.lastAcidShipment?.id === id) return p.mining.lastAcidShipment;
    const receipt = { id, at: this.now() / 1000, value };
    const mining = { ...p.mining, earned: cents(p.mining.earned + value), lastAcidShipment: receipt };
    const draft = { ...p, mining };
    this.change(draft, value, 'mine', 'Acid Mines: Shaft 13 First Acid shipment', { save: false, notify: false });
    this.store.commitPlayerDrafts([draft]);
    this.publish(p, draft.txns.at(-1));
    return receipt;
  }
  recordHand(p, { won, amount, pot }) {
    this.ensure(p);
    const s = p.stats;
    s.handsPlayed += 1;
    if (won) { s.handsWon += 1; s.chipsWon += amount; s.biggestPot = Math.max(s.biggestPot, pot); }
  }
}
export const fmt = (x) => Number(x).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(x) ? 0 : 2, maximumFractionDigits: 2 });
