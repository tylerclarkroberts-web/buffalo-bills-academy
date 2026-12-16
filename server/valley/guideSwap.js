import { idOf } from '../barn.js';
import { isRarePlus } from '../engine/bug-types.js';
import { GameError } from '../engine/game.js';

// The office shows both names. Only switch that exact pair, and record the way
// home in the same Barn write. The expedition checks the offering separately.
export function changeGuide(barn, playerId, pair) {
  const { bug, partner } = pair || {};
  if (!Number.isSafeInteger(bug) || !Number.isSafeInteger(partner) || bug === partner)
    throw new GameError('Choose a different bug and check your current partner.');
  if (barn.mines?.doc.active[playerId]) throw new GameError('Finish your shift first.', 409);
  if (barn.onExpedition?.(playerId)) throw new GameError('Return from Shaft 13 first.', 409);
  if (barn.fights.fightOf(playerId) || barn.store.players[playerId]?.barnBouts?.open)
    throw new GameError('Finish your bout or cancel the posting first.', 409);
  if (barn.heesheeHolds(playerId).length)
    throw new GameError('Bring your missing bug home from the Heeshee Mazode first.', 409);

  const current = barn.refresh(playerId);
  if (!current || idOf(current) !== partner) throw new GameError('Your partner changed. Check the office again.', 409);
  const farm = barn.farmBugs(playerId);
  const owned = [...barn.bugs(playerId), ...farm];
  if ([partner, bug].some(id => owned.filter(p => idOf(p) === id).length !== 1))
    throw new GameError('Check both bugs in the Barn before switching partners.', 409);

  const now = barn.now();
  const offered = barn.doc.trades?.some(t => t.from === playerId && t.status === 'open' && t.expiresAt > now &&
    t.give.some(b => b.id === partner || b.id === bug));
  if (offered) throw new GameError('Withdraw the trade posting for that bug first.', 409);

  const frozen = farm.find(p => idOf(p) === bug);
  // A frozen bug may have spent years on the farm. Check its resumed clock.
  const incoming = frozen ? barn.thaw(frozen, false, now) : barn.refresh(playerId, bug);
  if (!barn.standing(current) || !barn.standing(incoming))
    throw new GameError('Both partners need to be healthy and ready. Check the Bug Center.', 409);

  const guideDuty = { ...barn.doc.guideDuty }, duty = guideDuty[playerId];
  if (duty?.guide === partner && duty.home === bug) delete guideDuty[playerId];
  else guideDuty[playerId] = { guide: bug, home: partner };
  if (!frozen) {
    barn.setPartner(playerId, bug, { guideDuty });
    return;
  }

  // Ignore the departing partner when checking duplicates. Also check the
  // reverse trip, so an old double stall cannot strand the original partner.
  for (const species of new Set([incoming.species, current.species])) {
    const other = barn.activeSpeciesPen(playerId, species, { pens: {} });
    if (other) throw new GameError(`${other.name} already has a stall for that species. Manage the swap in the Barn first.`, 409);
  }

  const { doc } = barn;
  const changes = {
    guideDuty,
    pens: { ...doc.pens, [playerId]: incoming },
    farm: { ...doc.farm, [playerId]: [...farm.filter(p => p !== frozen), barn.freeze(current, now)] },
  };
  if (doc.parties[playerId]?.length) {
    const picks = barn.validPartyPicks(playerId).filter(id =>
      !isRarePlus(incoming.species) || !isRarePlus(barn.penOf(playerId, id).species));
    changes.parties = { ...doc.parties, [playerId]: picks };
  }
  // Named challenges cannot follow a bug into frozen storage.
  const frozenPartner = (owner, id) => owner === playerId && (id == null || Number(id) === partner);
  changes.challenges = doc.challenges.filter(c =>
    !frozenPartner(c.from, c.fromBug) && !frozenPartner(c.to, c.toBug));
  changes.playerChallenges = doc.playerChallenges.filter(c => !(c.from === playerId && c.bugs.includes(partner)));
  barn.commitDoc(changes);
}
