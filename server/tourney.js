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
import { TourneyChamps } from './tourneyChamps.js';

export const TOURNEY_HOUSE = 'house:tourney';
export const TOURNEY_SEATS = 6;
export const TOURNEY_TURN_SECONDS = G.DEFAULT_SETTINGS.turnSeconds; // the standard 24-hour turn clock, same as regular tables

// Cheapest to richest. Blinds are 1/50 of the buy-in everywhere (50 big blinds deep), so every step up is a real step up.
export const TOURNEY_LEVELS = [
  { id: 'cellar', tier: 1, name: 'Dirtbag Dungeon', buyIn: 100, smallBlind: 1, bigBlind: 2,
    blurb: 'Bare bulb, wet concrete, felt so stained it should be doing time.' },
  { id: 'saloon', tier: 2, name: 'Sore Saddle Saloon', buyIn: 500, smallBlind: 5, bigBlind: 10,
    blurb: 'Sawdust floor, lantern light, chairs that leave you walking funny.' },
  { id: 'parlor', tier: 3, name: "Gold Digger's Den", buyIn: 1000, smallBlind: 10, bigBlind: 20,
    blurb: 'Clean green felt, brass lamps, and gold diggers here to clean you out.' },
  { id: 'clubcar', tier: 4, name: "Loco's Loot Locomotive", buyIn: 2500, smallBlind: 25, bigBlind: 50,
    blurb: 'Walnut panels, brass fittings, full steam toward your loot.' },
  { id: 'baron', tier: 5, name: 'Whisky & Wagers Wigwam', buyIn: 5000, smallBlind: 50, bigBlind: 100,
    blurb: 'Oxblood leather, mahogany, whisky guts, reckless wagers.' },
  { id: 'backroom', tier: 6, name: "Big Bill's Back Room", buyIn: 10000, smallBlind: 100, bigBlind: 200,
    blurb: 'Velvet, gold trim, chandelier glow. Big Bill plays dirty.' },
];
const BY_ID = new Map(TOURNEY_LEVELS.map((l) => [l.id, l]));
export const tourneyLevel = (id) => BY_ID.get(id) || null;
/** What a table view carries about its level (for the room's look and the title). */
export const tourneyInfo = (t) => {
  const l = t?.tourney ? tourneyLevel(t.tourney) : null;
  return l ? { id: l.id, tier: l.tier, name: l.name, blurb: l.blurb } : null;
};

export class Tourney {
  constructor(service) {
    this.service = service;
    this.syncExisting();
    // The grand prize for a clean sweep at a table (server/tourneyChamps.js): a cup per level, cosmetic only, no money.
    this.champs = new TourneyChamps({ store: service.store, now: service.now, service });
    service.tourneyChamps = this.champs;
    service.onTourneySweep = (t) => this.champs.record(t);
  }

  /** Tables made earlier keep their code, seats and ledger; only the level's name and turn clock catch up to today's. */
  syncExisting() {
    const store = this.service.store;
    for (const t of store.allTables()) {
      const l = t.tourney && t.status !== 'closed' ? tourneyLevel(t.tourney) : null;
      if (!l) continue;
      if (t.name === l.name && t.settings.turnSeconds === TOURNEY_TURN_SECONDS) continue;
      t.name = l.name; t.settings.turnSeconds = TOURNEY_TURN_SECONDS; // a hand already in play keeps its running deadline; the next turn uses 24h
      store.saveTable(t);
    }
  }

  /** The open table for a level, made on first use. Synchronous, so two requests can never make two of them. */
  table(levelId) {
    const l = tourneyLevel(levelId);
    if (!l) throw new G.GameError('No tourney table by that name', 404);
    const store = this.service.store;
    const open = store.allTables().find((t) => t.tourney === l.id && t.status !== 'closed');
    if (open) {
      // Tables keep their level by the internal id, so a renamed level keeps its table, seats and ledger. The stored
      // name and turn clock catch up, so later buy-in and cash-out notes use the current name.
      if (open.name !== l.name || open.settings.turnSeconds !== TOURNEY_TURN_SECONDS) this.syncExisting();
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
      hall: this.champs.hall(),
      mine: player ? this.champs.forPlayer(player.id) : null,
      levels: TOURNEY_LEVELS.map((l) => {
        const t = this.table(l.id);
        const mine = player ? t.seats.find((s) => s && s.playerId === player.id) : null;
        return {
          id: l.id, tier: l.tier, name: l.name, blurb: l.blurb, code: t.code,
          buyIn: l.buyIn, smallBlind: l.smallBlind, bigBlind: l.bigBlind,
          seated: t.seats.filter(Boolean).length, maxPlayers: t.settings.maxPlayers,
          handLive: !!t.hand, me: mine ? { stack: mine.stack, leaving: !!mine.leaving } : null,
          canAfford: bankroll === null ? null : bankroll + 1e-9 >= l.buyIn,
          bustedOut: !!player && !mine && G.tourneyBustedOut(t, player.id), // busted here and left: no buying back in
        };
      }),
    };
  }

  /** Take a seat at a level: the buy-in check and debit are PokerService.join's, same as any economy table. */
  sit(player, levelId) {
    const t = this.table(levelId);
    if (t.seats.some((s) => s && s.playerId === player.id && !s.leaving)) return { code: t.code, already: true };
    if (G.tourneyBustedOut(t, player.id)) throw new G.GameError(G.TOURNEY_NO_REBUY, 400);
    this.service.join(t.code, player);
    return { code: t.code };
  }
}
