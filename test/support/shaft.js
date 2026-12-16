import { GUIDE_TRIPS } from '../../server/valley/offering.js';

export function guideTrips(barn, id, ...bugs) {
  const player = barn.store.players[id];
  const guideTrips = { ...player.mining?.guideTrips };
  for (const bug of bugs) guideTrips[bug] = GUIDE_TRIPS;
  barn.store.commitPlayerDrafts([{ ...player, mining: { ...player.mining, guideTrips } }]);
}

// Disposable accounts only. Exercise the same one-time Barn transaction as the pyramid.
export function earnShaft(barn, id) {
  if (barn.shaftPaid(id)) return;
  const bug = barn.adopt(id, { wildId: 'altar-' + id, battleId: 'altar-' + id, species: 'brachinus', level: 10 });
  guideTrips(barn, id, bug.eggAt);
  const { token } = barn.shaftOffering(id);
  return barn.offerShaft(id, { token, scout: bug.eggAt, bugs: [bug.eggAt] });
}
