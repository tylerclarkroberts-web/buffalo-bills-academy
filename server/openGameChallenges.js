import { MATCH } from './elhalo/rules.js';

const RING = '/barn?room=ring';

export function openGameChallenges({ player, barn, elhalo, now }) {
  if (!player) return [];

  const rows = [];
  const { players } = barn.store;
  const barnRow = { game: 'barn', path: RING, seats: 1, seated: false };
  for (const challenge of [...barn.doc.challenges, ...barn.doc.playerChallenges]) {
    const sender = players[challenge.from];
    if (challenge.to !== player.id || !sender || now >= challenge.expiresAt) continue;
    rows.push({ ...barnRow, code: challenge.id, name: `Challenge from ${sender.name}`,
      private: true, invite: true, createdAt: challenge.at });
  }

  if (!player.barnBouts?.open && !barn.fights.fightOf(player.id) && barn.bugs(player.id).some((bug) => barn.standing(bug))) {
    for (const host of Object.values(players)) {
      const bout = host.barnBouts?.open;
      if (host.id === player.id || !bout || now >= bout.expiresAt || barn.fights.fightOf(host.id)) continue;
      const bug = barn.bugs(host.id).find((candidate) => candidate.bornAt === bout.petBornAt);
      if (!barn.standing(bug)) continue;
      rows.push({ ...barnRow, code: bout.id, name: `${host.name}'s open bout`, private: false, createdAt: bout.openedAt });
    }
  }

  const online = elhalo.match.online();
  if (online.length > 0 && online.length < MATCH.maxPlayers && !elhalo.match.players.get(player.id)?.joined) {
    rows.push({ game: 'elhalo', code: 'canyon', name: 'The canyon', path: '/elhalo',
      seats: MATCH.maxPlayers - online.length, private: false, seated: false, createdAt: 0 });
  }

  return rows;
}
