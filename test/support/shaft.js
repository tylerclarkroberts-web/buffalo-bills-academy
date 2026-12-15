// Disposable accounts only. Exercise the same one-time Barn transaction as the pyramid.
export function earnShaft(barn, id) {
  if (barn.shaftPaid(id)) return;
  const bug = barn.adopt(id, { wildId: 'altar-' + id, battleId: 'altar-' + id, species: 'brachinus', level: 10 });
  const { token } = barn.shaftOffering(id);
  return barn.offerShaft(id, { token, bugs: [bug.eggAt] });
}
