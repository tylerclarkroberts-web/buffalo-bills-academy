// The words around an evolution, shared by the Barn, the mine office and the app-wide notes. Plain functions so the
// tests can read them. Before the surgery they never say what it does (the bug is dying, that is all); after it, they
// say it plainly.
import { evolutionName } from '../../../server/engine/bug-nicknames.js';

// formOf from server/engine/creatures.js, copied: importing it pulls the whole bug roster into every page (the app-wide notes use this file).
const formOf = (species, evo = 0) => (evo ? `${species}:${evo}` : species);

const NEW_FORM_MS = 7 * 86400e3; // a fresh evolution stays pinned at the top of the Bugdex this long

/** The Barn card's warning for a bug the purple acid (or the specialist) is about to find (`ready` is the view's
 * evolveReady). Ominous on purpose: before the surgery nothing names what is coming. */
export function readyLine(name, ready, level) {
  if (!ready) return '';
  if (ready.from === 0 && (ready.chance >= 1 || level >= 13)) {
    return ready.partner
      ? `Take ${name} on an Acid Mines shift. It keeps staring at the purple acid.`
      : `Make ${name} your partner, then take it to the Acid Mines. It keeps staring at the purple acid.`;
  }
  const line = ready.from === 0 ? `${name} has started staring at the purple acid in the mines. Watch out for it.` : `${name} keeps looking toward the lift. Somebody down there has been asking about it.`;
  return ready.partner ? line : `${line} Make it your partner to bring it down the mine.`;
}

/** Clock-in's one line: the same warning, shorter. */
export function clockInLine(ready, level) {
  if (!ready) return '';
  if (ready.from === 0 && (ready.chance >= 1 || level >= 13)) return `CLOCK IN WITH ${ready.name.toUpperCase()}. IT KEEPS STARING AT THE PURPLE ACID.`;
  return ready.from === 0 ? `WATCH OUT FOR THE PURPLE ACID. ${ready.name.toUpperCase()} HAS BEEN STARING AT IT.` : `${ready.name.toUpperCase()} KEEPS LOOKING AT THE LIFT. KEEP AN EYE ON IT.`;
}

/** The urgent line for a bug that drank the purple acid: Barn, shift report and the app-wide banner. */
export const DYING_GO = "Go to the Bug Center immediately before it's too late.";
export const dyingLine = (name) => `${name} is dying. ${DYING_GO}`;

/** Forms to pin first in the Bugdex: your own bugs that evolved in the last week. */
export function newFormsOf(bugs = [], now = Date.now()) {
  return (bugs || []).filter((bug) => bug?.evo > 0 && bug.evolvedAt && now - bug.evolvedAt < NEW_FORM_MS).sort((a, b) => b.evolvedAt - a.evolvedAt).map((bug) => formOf(bug.species, bug.evo));
}

/** The one-time note after an evolution whose reveal was missed. */
export const evoNewsLine = (news) => `${evolutionName(news.name, news)} evolved! New form added to your Bugdex.`;
