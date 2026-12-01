// The words around an evolution, shared by the Barn, the mine office and the app-wide note. Plain functions so the
// tests can read them. The odds and the bill come from the server (server/barn.js, evolveNotes); nothing is guessed here.
import { formOf } from '../../../server/engine/creatures.js';

const NEW_FORM_MS = 7 * 86400e3; // a fresh evolution stays pinned at the top of the Bugdex this long

/** "1 in 4", "2 in 4", "every" for the quarter steps purpleChance takes; a plain percent otherwise. */
export function oddsText(chance) {
  const q = Math.round(chance * 4);
  if (Math.abs(chance * 4 - q) < 1e-9 && q > 0) return q >= 4 ? 'every' : `${q} in 4`;
  return `${Math.round(chance * 100)}%`;
}
const dollars = (n) => `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The Barn card's warning for a bug with the XP to evolve (`ready` is the view's evolveReady). */
export function readyLine(name, ready) {
  if (!ready) return '';
  const odds = oddsText(ready.chance), each = odds === 'every' ? 'Every mine shift' : `Each mine shift, ${odds}`;
  const cost = ready.parts ? 'He is paid in one of your other bugs.' : `The specialist then takes half your cash (${dollars(ready.bill || 0)} today).`;
  const what = ready.from === 0 ? 'it drinks the purple acid' : 'the specialist takes it from the lift';
  const lead = ready.partner === false ? `${name} is ready to evolve. As your partner: ${each.toLowerCase()}` : `${name} is ready to evolve. ${each}`;
  return `${lead} ${what}. ${cost}`;
}

/** Clock-in's one line: the same facts, shorter. */
export function clockInLine(ready) {
  if (!ready) return '';
  const odds = oddsText(ready.chance);
  const what = ready.from === 0 ? 'drinks the purple acid' : 'leaves with the specialist';
  return `${ready.name.toUpperCase()} IS READY TO EVOLVE. ${odds === 'every' ? 'THIS SHIFT IT' : `${odds.toUpperCase()} CHANCE IT`} ${what.toUpperCase()}. THEN THE BUG CENTER BILLS ${ready.parts ? 'ONE OF YOUR OTHER BUGS' : `HALF YOUR CASH (${dollars(ready.bill || 0)})`}.`;
}

/** Forms to pin first in the Bugdex: your own bugs that evolved in the last week. */
export function newFormsOf(bugs = [], now = Date.now()) {
  return (bugs || []).filter((bug) => bug?.evo > 0 && bug.evolvedAt && now - bug.evolvedAt < NEW_FORM_MS).sort((a, b) => b.evolvedAt - a.evolvedAt).map((bug) => formOf(bug.species, bug.evo));
}

/** The one-time note after an evolution whose reveal was missed. */
export const evoNewsLine = (news) => `${news.name} evolved! New form added to your Bugdex.`;
