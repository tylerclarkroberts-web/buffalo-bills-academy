// Hoedown money: every dollar a party table holds or pays goes through accounts.change (the bankroll, its txns and
// the append-only BBA ledger), as one keyed "move". Play money only.
//
//   party-buyin    a seat's buy-in, held in the table's pot             (negative)
//   party-bet      a side bet on a mini game, held in that game's pool  (negative)
//   party-win      the pot, paid by final standing                      (positive)
//   party-bet-win  a side-bet pool, paid to whoever backed the winner   (positive)
//   party-refund   money handed back: left the lobby, cancelled, abandoned, or nobody backed the winner (positive)
//
// The rules that keep it safe:
//  - Never negative: debits are never forced; accounts.change refuses a debit the bankroll cannot cover.
//  - Idempotent: each move has a unique key, written to the table (state 'pending') BEFORE money moves and marked
//    'done' after. Asking twice finds the key and does nothing. The key is also stamped in the txn note as [key].
//  - Crash-safe: on boot, a pending move whose [key] is in the player's txns is marked done; a pending credit that
//    never landed is paid once; a pending debit that never landed is dropped (nobody was charged).
//  - Conserved: a pool only pays out what was put in. Shares are whole cents; the leftover cents go one each to the
//    best-placed (or biggest) winner, so payouts always sum to exactly the pool.
import { cents } from '../accounts.js';

export const TYPES = { buyin: 'party-buyin', bet: 'party-bet', win: 'party-win', betWin: 'party-bet-win', refund: 'party-refund' };
export const BUY_INS = [0, 50, 100, 250, 500, 1000];
export const BET_SIZES = [10, 25, 50, 100];
/** How the pot splits by the number of players still in it at the end. */
export const SHARES = { 1: [1], 2: [1], 3: [0.7, 0.3], 4: [0.6, 0.3, 0.1] };

const toC = (x) => Math.round(x * 100);
const fromC = (c) => c / 100;

export class PartyMoney {
  constructor({ store, accounts, save }) { this.store = store; this.accounts = accounts; this.save = save; }

  moves(t) { return (t.money ||= { moves: [] }).moves; }
  find(t, key) { return this.moves(t).find((m) => m.key === key); }
  /** Done moves for a pool ('pot' or 'bet:N'). */
  poolMoves(t, pool) { return this.moves(t).filter((m) => m.state === 'done' && m.pool === pool); }
  /** What a pool still holds (whole cents, as dollars). */
  balance(t, pool) { return fromC(-this.poolMoves(t, pool).reduce((a, m) => a + toC(m.amount), 0)) + 0; }
  /** What this player has in this pool right now (paid in minus paid back). */
  heldBy(t, pool, pid) { return fromC(Math.max(0, -this.poolMoves(t, pool).filter((m) => m.pid === pid).reduce((a, m) => a + toC(m.amount), 0))); }
  /** What the table still holds for a player in the pools that are open (the pot, and the bet pool of the game in play). */
  escrow(t, pid, openPools) {
    let c = 0; for (const pool of openPools) c += toC(this.heldBy(t, pool, pid));
    return fromC(c);
  }

  /**
   * One keyed move. Returns true if money moved now, false if this key already happened. A debit the player cannot
   * cover throws (accounts' own 402) and leaves no trace.
   */
  move(t, { key, pid, amount, type, note, pool, meta }) {
    amount = cents(amount);
    if (!amount) return false;
    const had = this.find(t, key);
    if (had) return false;
    const p = this.store.players[pid];
    if (!p) throw new Error(`party: no player ${pid}`);
    const m = { key, pid, amount, type, pool, note, state: 'pending', ...(meta ? { meta } : {}) };
    this.moves(t).push(m);
    this.save();
    try {
      this.accounts.change(p, amount, type, `${note} [${key}]`);
    } catch (e) {
      this.moves(t).splice(this.moves(t).indexOf(m), 1); this.save();
      throw e;
    }
    m.state = 'done'; m.at = this.accounts.now?.() ?? Date.now();
    this.save();
    return true;
  }

  /** Boot: finish or drop moves a crash left half-done. Returns how many it touched. */
  reconcile(t) {
    let n = 0;
    for (const m of [...this.moves(t)]) {
      if (m.state !== 'pending') continue;
      const p = this.store.players[m.pid];
      const landed = p && (p.txns || []).some((x) => x.type === m.type && String(x.note || '').includes(`[${m.key}]`));
      if (landed) m.state = 'done';
      else if (m.amount < 0 || !p) this.moves(t).splice(this.moves(t).indexOf(m), 1);
      else { this.accounts.change(p, m.amount, m.type, `${m.note} [${m.key}]`); m.state = 'done'; }
      n++;
    }
    if (n) this.save();
    return n;
  }

  /** Hand back what one player still has in a pool. */
  refundOne(t, pool, pid, why, key) {
    const held = this.heldBy(t, pool, pid);
    if (held > 0) this.move(t, { key, pid, amount: held, type: TYPES.refund, note: why, pool });
  }
  /** Hand back everything a pool still holds, to whoever put it in. */
  refundPool(t, pool, why, keyOf) {
    const by = new Map();
    for (const m of this.poolMoves(t, pool)) by.set(m.pid, (by.get(m.pid) || 0) + toC(m.amount));
    for (const [pid, c] of by) if (c < 0) this.move(t, { key: keyOf(pid), pid, amount: fromC(-c), type: TYPES.refund, note: why, pool });
  }
}

/**
 * Split `totalC` cents among `groups` (best place first). Each group is a list of ids that share the places they
 * cover; `shares` says what each place is worth. Leftover cents go one each to the best-placed ids. Pure.
 */
export function splitPot(totalC, groups, shares) {
  const out = new Map(); let place = 0;
  for (const ids of groups) {
    const worth = shares.slice(place, place + ids.length).reduce((a, b) => a + b, 0);
    for (const id of ids) out.set(id, Math.floor((totalC * worth) / ids.length));
    place += ids.length;
  }
  const paid = [...out.values()].reduce((a, b) => a + b, 0);
  let left = totalC - paid; const order = groups.flat().filter((id) => out.get(id) > 0 || groups.flat().length === 1);
  for (let i = 0; left > 0 && order.length; i = (i + 1) % order.length, left--) out.set(order[i], out.get(order[i]) + 1);
  return out;
}

/** Pari-mutuel: the whole pool goes to whoever backed a winner, in proportion to stake. No winner backed: null. */
export function splitBets(bets, winners) {
  const poolC = bets.reduce((a, b) => a + toC(b.amount), 0);
  const won = bets.filter((b) => winners.includes(b.pick));
  const wC = won.reduce((a, b) => a + toC(b.amount), 0);
  if (!won.length || !wC) return null;
  const out = new Map(won.map((b) => [b.pid, Math.floor((poolC * toC(b.amount)) / wC)]));
  let left = poolC - [...out.values()].reduce((a, b) => a + b, 0);
  const order = [...won].sort((a, b) => b.amount - a.amount || String(a.pid).localeCompare(String(b.pid)));
  for (let i = 0; left > 0; i = (i + 1) % order.length, left--) out.set(order[i].pid, out.get(order[i].pid) + 1);
  return out;
}
export { toC, fromC };
