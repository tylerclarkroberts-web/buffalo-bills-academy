// What a turn alert says, shared by the email and the push: public facts only (never cards, begs or private info),
// in the house voice, with a link that opens the exact table. Pure functions, no I/O.
import { hoursLeft } from './slack.js';

export const GAMES = { holdem: "Hold'em", bj: 'Blackjack', scum: 'Async Scum', bichos: 'Bichos', colonia: 'Colonia', party: 'THE GFR Party', barn: 'Grudge Matches and bug challenges' };
const STREET = { preflop: 'Pre-flop', flop: 'Flop', turn: 'Turn', river: 'River' };
const BJ_NEED = { bet: 'Place your bet', insurance: 'The dealer shows an ace: insurance or not', play: 'Your hand is up' };
const SCUM_NEED = { lead: 'You lead: play any set', play: 'Beat the pile or pass', tribute: 'Hand over your best cards', give: 'Pick the cards you give back' };
const PATH = { holdem: (c) => `/t/${c}`, bj: (c) => `/bj/${c}`, scum: (c) => `/scum/${c}`, bichos: (c) => `/bichos/${c}`, colonia: (c) => `/colonia/${c}`, party: (c) => `/party/${c}` };
const money = (n) => (Math.round(n * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 });
const clock = (f) => (f.deadline && f.left != null ? `Act ${hoursLeft(f.left)}.` : '');

/** One normalized turn fact in, { game, label, title, lines[], cta, path, tag } out. */
export function describeTurn(f) {
  if (f.game === 'barn' && f.pick) {
    const mins = Math.max(1, Math.round((f.leftMs || 0) / 60e3));
    return { game: 'barn', label: GAMES.barn, title: `${f.from} is waiting on your pick`, cta: 'Open the Barn', path: '/barn', tag: `barn-pick:${f.id}`,
      lines: [`${f.yours} v ${f.bug}. About ${mins} ${mins === 1 ? 'minute' : 'minutes'} left, then ${f.yours} picks for itself.`] };
  }
  if (f.game === 'barn' && f.go) {
    return { game: 'barn', label: GAMES.barn, title: `${f.from} took your Grudge Match. Your bugs are up`, cta: 'Open the Barn', path: '/barn', tag: `barn-go:${f.id}`,
      lines: ['Round one waits five minutes for you. After that they fight without you.'] };
  }
  if (f.game === 'barn' && f.squad) {
    return { game: 'barn', label: GAMES.barn, title: `${f.from} wants a Grudge Match`, cta: 'Open the Barn', path: '/barn', tag: `barn:${f.id}`,
      lines: [`${f.squad === 1 ? 'One bug' : `Up to ${f.squad} bugs`} a side${f.stake > 0 ? `, $${money(f.stake)} each` : ''}. You pick yours when you accept. It stands for a day.`] };
  }
  if (f.game === 'barn') {
    return { game: 'barn', label: GAMES.barn, title: `${f.from}'s bug has called out yours`, cta: 'Open the Barn', path: '/barn', tag: `barn:${f.id}`,
      lines: [`${f.bug} challenges your ${f.yours}${f.stake > 0 ? ` for $${money(f.stake)}` : ''}. It stands for a day; nothing is held until you accept.`] };
  }
  const base = { game: f.game, label: GAMES[f.game], path: PATH[f.game](f.code), tag: `${f.game}:${f.code}` };
  if (f.game === 'holdem') {
    return { ...base, title: `Your turn at ${f.table}`, cta: 'Open the table',
      lines: [`Hand #${f.hand} · ${STREET[f.street] || f.street} · pot ${money(f.pot)}`, `${f.toCall > 0 ? `${money(f.toCall)} to call (you have ${money(f.stack)})` : 'You can check'}. ${clock(f)}`.trim()] };
  }
  if (f.game === 'bj') {
    return { ...base, title: `Your turn at blackjack ${f.table}`, cta: 'Open the table', lines: [`${BJ_NEED[f.phase] || 'Your turn'}.`, clock(f)].filter(Boolean) };
  }
  if (f.game === 'scum') {
    return { ...base, title: `Your turn at Scum ${f.table}`, cta: 'Open the table', lines: [`${SCUM_NEED[f.phase] || 'Your turn'}.`, clock(f)].filter(Boolean) };
  }
  if (f.game === 'colonia') return { ...base, title: `Your go in Colonia ${f.table}`, cta: 'Open the game', lines: ['March, gather, take a mound.', clock(f)].filter(Boolean) };
  if (f.game === 'party') {
    const r = f.remind ? 'Reminder: ' : '';
    if (f.phase === 'lobby') {
      const who = f.hereNames?.length ? `${f.hereNames.join(' and ')} ${f.hereNames.length === 1 ? 'is' : 'are'} in the lobby` : 'The lobby is open';
      return { ...base, title: `${r}Live mini game at ${f.table}`, cta: 'Join the lobby', lines: [`${f.mg || 'A mini game'} is live: everyone plays at once. ${who} (${f.here} of ${f.of}). It starts the moment everyone is there.`, clock(f)].filter(Boolean) };
    }
    return f.phase === 'minigame'
      ? { ...base, title: `${r}Mini game time at ${f.table}`, cta: 'Play your run', lines: [f.fallback ? `Not everyone made the live lobby, so ${f.mg || 'the mini game'} is play-anytime now. Everyone plays their own run.` : `${f.mg || 'A mini game'} is up. Everyone plays their own run.`, clock(f)].filter(Boolean) }
      : { ...base, title: `${r}Your roll at ${f.table}`, cta: 'Open the board', lines: [`Round ${f.round}. The board is waiting on you.`, clock(f)].filter(Boolean) };
  }
  return { ...base, title: `Your go in Bichos ${f.table}`, cta: 'Open the match', lines: ['Aim, fire, run.', clock(f)].filter(Boolean) };
}
