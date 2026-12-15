import { MAX_TEAMS } from './bichos/index.js';
import { MAX_PLAYERS } from './colonia/index.js';
import { MAX_SEATS } from './party/index.js';

const PATHS = { holdem: '/t/', bj: '/bj/', scum: '/scum/', bichos: '/bichos/', colonia: '/colonia/', party: '/party/' };
const KEEP_INVITES = 24;
const tablePath = (game, table) => PATHS[game] + table.code;
const activeSeat = (seat) => seat && !seat.left;
// A pruned table's code can be reused, so keep each remembered link tied to that table's creation.
const inviteKey = (game, table) => tablePath(game, table) + ':' + (table.createdAt ?? 0);

function acceptsPlayers(game, table, service) {
  if (game === 'bichos' || game === 'colonia') {
    return table.status === 'lobby' && table.mode !== 'cpu' && table.mode !== 'tutorial';
  }
  if (game === 'holdem' && table.tourney) return false; // always-open house tables: listed on /tourney, not here
  if (game === 'holdem' && ((table.bots && !table.bots.friends)
    || (table.status === 'lobby' && !service.getPlayer(table.hostId)))) return false;
  return table.status === 'lobby' || table.status === 'playing';
}

function openSeats(game, table) {
  if (game === 'bichos') return MAX_TEAMS - table.seats.filter(activeSeat).length;
  if (game === 'colonia') return MAX_PLAYERS - table.seats.length;
  if (game === 'holdem') return table.seats.filter((seat) => !seat).length;
  if (game === 'scum') {
    return table.seats.filter((seat, i) => !seat || (seat.left && !table.round?.order?.includes(i))).length;
  }
  return table.seats.filter((seat) => !activeSeat(seat)).length;
}

function isSeated(game, table, player) {
  if (game === 'holdem') return table.seats.some((seat) => seat?.playerId === player.id);
  return (game === 'bj' && table.house.id === player.id)
    || table.seats.some((seat) => activeSeat(seat) && seat.id === player.id);
}

function alreadyKnown(game, table, player, seated) {
  return seated || table.hostId === player.id || (game === 'holdem' && !!table.ledger?.[player.id]);
}

function isPublic(game, table) {
  return game === 'holdem' && table.visibility === 'public' && !table.bots && !table.tourney;
}

export function tableOpenGames({ player, service, bj, scum, bichos, colonia, party, partyOk }) {
  const invites = new Set(player.openGameInvites);
  const rows = [];
  const add = (game, table) => {
    if (!acceptsPlayers(game, table, service)) return;
    const seats = openSeats(game, table);
    if (seats <= 0) return;
    const path = tablePath(game, table);
    const seated = isSeated(game, table, player);
    const privateTable = !isPublic(game, table);
    if (privateTable && !alreadyKnown(game, table, player, seated) && !invites.has(inviteKey(game, table))) return;
    rows.push({ game, code: table.code, name: table.name, path, seats, private: privateTable, seated, createdAt: table.createdAt ?? 0 });
  };
  for (const table of service.store.allTables()) add('holdem', table);
  for (const [game, source] of Object.entries({ bj, scum, bichos, colonia })) {
    for (const table of Object.values(source.doc.tables)) add(game, table);
  }
  if (partyOk.can(player)) {
    for (const table of Object.values(party.doc.tables)) {
      if (table.status !== 'lobby') continue;
      const seats = MAX_SEATS - table.seats.filter((seat) => !seat.bot).length;
      if (seats <= 0) continue;
      rows.push({ game: 'party', code: table.code, name: table.name, path: tablePath('party', table), seats,
        private: true, seated: party.seatOf(table, player.id) >= 0, createdAt: table.createdAt ?? 0 });
    }
  }
  return rows;
}

export function rememberOpenGameInvite({ player, service, bj, scum, bichos, colonia, game, code }) {
  const owner = player && service.getPlayer(player.id);
  if (!owner) return;
  const table = game === 'holdem' ? service.store.getTable(code) : { bj, scum, bichos, colonia }[game].doc.tables[code];
  if (!table || !acceptsPlayers(game, table, service) || isPublic(game, table)
    || alreadyKnown(game, table, owner, isSeated(game, table, owner))) return;

  const key = inviteKey(game, table);
  const saved = owner.openGameInvites;
  if (saved?.includes(key)) return;
  owner.openGameInvites = [key, ...(saved || [])].slice(0, KEEP_INVITES);
  try {
    service.store.savePlayers();
  } catch (error) {
    if (saved) owner.openGameInvites = saved;
    else delete owner.openGameInvites;
    console.error('Remembering open game invite:', error.message);
  }
}
