// The words a bug chip shows, worked out from the bug the server sent: the name it goes by, what the species is really
// called, where it stands with the gym, and its health. Plain data, so the tests can read it without a browser;
// BugChip.jsx draws it.
import { BY_ID } from '../../../server/engine/creatures.js';
import { evolutionName } from '../../../server/engine/bug-nicknames.js';

/** The name a bug goes by: its own, with "Deformed" in front when a rebuild went wrong. */
export const shownNameOf = (bug) => evolutionName(bug?.name || BY_ID[bug?.species]?.name || 'A bug', bug);

/** What the species is called in the world, unless the bug's own name already says it. */
export function realNameOf(bug) {
  const common = BY_ID[bug?.species]?.name;
  if (!common || !bug?.name) return '';
  const said = [bug.name, shownNameOf(bug)].some((name) => name.trim().toLowerCase() === common.toLowerCase());
  return said ? '' : common;
}

/** The gym mark: trained today (locked until the next Pacific midnight) or free to train. '' when the server sent no gym. */
export function gymTextOf(bug) {
  if (!bug?.gym) return '';
  return (bug.gym.readyIn || 0) > 0 ? '✓ Gym' : '○ Gym';
}

/** Health as points out of the level's max; a knocked-out bug says so. '' when the server sent no HP. */
export function hpTextOf(bug, hp = bug?.hp) {
  if (!(bug?.maxHp > 0)) return '';
  if (bug.fainted) return 'Fainted';
  if (!Number.isFinite(hp)) return '';
  return hp > 0 ? `${hp}/${bug.maxHp} HP` : 'Fainted';
}
