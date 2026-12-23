// "Join all open games": sits the signed-in player at every table game listed for them under Open games,
// through each game's own join method, so buy-ins, ledger lines, seat rules and the Foreman's debt gate all apply.
import { GameError } from './engine/game.js';
import { debtError } from './accounts.js';
import { tableEdge } from './blackjack/table.js';
import { tableOpenGames } from './openGames.js';

const JOINABLE = new Set(['holdem', 'bj', 'scum', 'bichos', 'colonia', 'party']);
const money = (n) => (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });

function tableOf(game, code, { service, bj, scum, bichos, colonia, party }) {
  return game === 'holdem' ? service.store.getTable(code) : { bj, scum, bichos, colonia, party }[game].doc.tables[code];
}

function costOf(game, table) {
  if (game === 'holdem') return table.econ ? table.settings.buyIn : 0;
  if (game === 'bj') return table.settings.buyIn;
  if (game === 'party') return table.settings.buyIn || 0;
  return 0; // Scum charges dues at the deal, Bichos and Colonia are free
}

/** The lobby's Open games rows (same filter and order as GET /open-games), minus Barn bouts and El Halo. */
export function openGameRows(player, deps) {
  const rows = tableOpenGames({ player, ...deps }).filter((g) => !g.seated);
  rows.sort((a, b) => b.createdAt - a.createdAt);
  return rows;
}

export function joinAllPlan(player, deps) {
  const games = [];
  for (const row of openGameRows(player, deps)) {
    if (!JOINABLE.has(row.game)) continue;
    const table = tableOf(row.game, row.code, deps);
    if (!table) continue;
    const needsAck = row.game === 'bj' && tableEdge(table).needsAck;
    games.push({ game: row.game, code: row.code, name: row.name, path: row.path, cost: costOf(row.game, table), needsAck });
  }
  const ready = games.filter((g) => !g.needsAck);
  return { games, count: ready.length, cost: ready.reduce((n, g) => n + g.cost, 0), needsAck: games.length - ready.length };
}

function joinOne(g, player, deps) {
  const { service, bj, scum, bichos, colonia, party } = deps;
  if (g.game === 'holdem') return service.join(g.code, deps.accounts.ensure(player));
  if (g.game === 'bj') return bj.join(player, g.code, false);
  if (g.game === 'scum') return scum.join(player, g.code);
  if (g.game === 'bichos') return bichos.join(player, g.code, {});
  if (g.game === 'colonia') return colonia.join(player, g.code, {});
  return party.join(player, g.code);
}

export function joinAllOpen(player, deps) {
  const me = () => deps.service.store.players[player.id] || player;
  const plan = joinAllPlan(player, deps);
  const bankrollBefore = me().bankroll ?? 0;
  const joined = [], skipped = [];
  for (const g of plan.games) {
    const info = { game: g.game, code: g.code, name: g.name, path: g.path };
    if (g.needsAck) { skipped.push({ ...info, reason: 'edge', error: 'High house edge: open the table and tap “I understand” to sit down.' }); continue; }
    const before = me().bankroll ?? 0;
    try {
      joinOne(g, player, deps);
      joined.push({ ...info, cost: Math.round((before - (me().bankroll ?? 0)) * 100) / 100 });
    } catch (e) {
      if (!(e instanceof GameError)) throw e;
      skipped.push({ ...info, reason: e.code === 'foreman_debt' ? 'debt' : e.status === 402 ? 'funds' : 'unavailable', error: e.message });
    }
  }
  if (!joined.length && skipped.length && skipped.every((x) => x.reason === 'debt')) throw debtError();
  if (!joined.length && skipped.length && skipped.every((x) => ['debt', 'funds'].includes(x.reason)) && skipped.some((x) => x.reason === 'funds')) {
    const e = new GameError(`Not enough money to join ${skipped.length === 1 ? 'the open game' : 'any of the open games'}. You have $${money(me().bankroll ?? 0)}.`, 402);
    throw e;
  }
  const spent = Math.round((bankrollBefore - (me().bankroll ?? 0)) * 100) / 100;
  return { joined, skipped, spent, bankroll: me().bankroll ?? 0, considered: plan.games.length };
}
