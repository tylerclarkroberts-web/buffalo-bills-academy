// Tourney tables: six house-run Hold'em tables, always open, one per stakes level. Drop in at any level you can
// cover, cash out whenever. Each table is an ordinary economy table (t.econ), so buy-ins, cash-outs and leaving
// mid-hand all go through the same engine and PokerService.settleEconomy ledger diff as every other table:
//   sit   = service.join  -> requireFunds first (refused if short), then the ledger's buyIn grows and settleEconomy
//           debits the bankroll exactly once ("Buy-in at <level>").
//   leave = service.leave -> between hands the stack is cashed out at once; mid-hand the seat is marked leaving, the
//           player auto-checks/folds, chips already in the pot stay there, and the rest is cashed out when the hand ends.
// Nobody hosts these tables: hostId is the house, so nobody can close them, change their options or rig a deck.
import crypto from 'node:crypto';
import * as G from './engine/game.js';

export const TOURNEY_HOUSE = 'house:tourney';
export const TOURNEY_SEATS = 6;
export const TOURNEY_TURN_SECONDS = 4 * 3600; // drop-in tables: a stalled turn shouldn't freeze a table for a day

// Cheapest to richest. Blinds are 1/50 of the buy-in everywhere (50 big blinds deep), so every step up is a real step up.
export const TOURNEY_LEVELS = [
  { id: 'cellar', tier: 1, name: 'The Root Cellar', buyIn: 100, smallBlind: 1, bigBlind: 2,
    blurb: 'Bare bulb, wet concrete, felt nobody has washed since the silver strike.' },
  { id: 'saloon', tier: 2, name: 'Sore Saddle Saloon', buyIn: 500, smallBlind: 5, bigBlind: 10,
    blurb: 'Sawdust floor, lantern light, a table that only wobbles a little.' },
  { id: 'parlor', tier: 3, name: "Prospector's Parlor", buyIn: 1000, smallBlind: 10, bigBlind: 20,
    blurb: 'Clean green felt and brass lamps for miners who just struck color.' },
  { id: 'clubcar', tier: 4, name: 'Iron Horse Club Car', buyIn: 2500, smallBlind: 25, bigBlind: 50,
    blurb: 'A private rail car: walnut panels, brass fittings, coal money.' },
  { id: 'baron', tier: 5, name: "Cattle Baron's Lounge", buyIn: 5000, smallBlind: 50, bigBlind: 100,
    blurb: 'Oxblood leather, mahogany rail, cigar smoke you can\'t afford.' },
  { id: 'backroom', tier: 6, name: "Buffalo Bill's Back Room", buyIn: 10000, smallBlind: 100, bigBlind: 200,
    blurb: 'Velvet felt, gold trim, a chandelier and Bill\'s own deck.' },
];
const BY_ID = new Map(TOURNEY_LEVELS.map((l) => [l.id, l]));
export const tourneyLevel = (id) => BY_ID.get(id) || null;
/** What a table view carries about its level (for the room's look and the title). */
export const tourneyInfo = (t) => {
  const l = t?.tourney ? tourneyLevel(t.tourney) : null;
  return l ? { id: l.id, tier: l.tier, name: l.name, blurb: l.blurb } : null;
};

export class Tourney {
  constructor(service) { this.service = service; }

  /** The open table for a level, made on first use. Synchronous, so two requests can never make two of them. */
  table(levelId) {
    const l = tourneyLevel(levelId);
    if (!l) throw new G.GameError('No tourney table by that name', 404);
    const store = this.service.store;
    const open = store.allTables().find((t) => t.tourney === l.id && t.status !== 'closed');
    if (open) {
      // Tables keep their level by the internal id, so a renamed level keeps its table, seats and ledger. Only the
      // stored display name catches up, so later buy-in and cash-out notes use the current name too.
      if (open.name !== l.name) { open.name = l.name; store.saveTable(open); }
      return open;
    }
    const now = this.service.now();
    const settings = G.normalizeSettings({ maxPlayers: TOURNEY_SEATS, buyIn: l.buyIn, smallBlind: l.smallBlind, bigBlind: l.bigBlind, turnSeconds: TOURNEY_TURN_SECONDS });
    const t = {
      id: crypto.randomUUID(), code: this.service.newCode(), name: l.name, hostId: TOURNEY_HOUSE,
      settings, status: 'playing', createdAt: now, version: 0,
      seats: Array(settings.maxPlayers).fill(null), buttonSeat: null, handNumber: 0,
      hand: null, lastHand: null, nextHandAt: null, ledger: {}, log: [],
      visibility: 'public', tourney: l.id, econ: { debited: {}, credited: {} },
    };
    store.saveTable(t);
    return t;
  }
  ensureAll() { for (const l of TOURNEY_LEVELS) this.table(l.id); }

  lobby(player) {
    const bankroll = player ? this.service.ctx().bankrollOf(player.id) : null;
    return {
      bankroll,
      levels: TOURNEY_LEVELS.map((l) => {
        const t = this.table(l.id);
        const mine = player ? t.seats.find((s) => s && s.playerId === player.id) : null;
        return {
          id: l.id, tier: l.tier, name: l.name, blurb: l.blurb, code: t.code,
          buyIn: l.buyIn, smallBlind: l.smallBlind, bigBlind: l.bigBlind,
          seated: t.seats.filter(Boolean).length, maxPlayers: t.settings.maxPlayers,
          handLive: !!t.hand, me: mine ? { stack: mine.stack, leaving: !!mine.leaving } : null,
          canAfford: bankroll === null ? null : bankroll + 1e-9 >= l.buyIn,
        };
      }),
    };
  }

  /** Take a seat at a level: the buy-in check and debit are PokerService.join's, same as any economy table. */
  sit(player, levelId) {
    const t = this.table(levelId);
    if (t.seats.some((s) => s && s.playerId === player.id && !s.leaving)) return { code: t.code, already: true };
    this.service.join(t.code, player);
    return { code: t.code };
  }
}
