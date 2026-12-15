// Hoedown words: what the spaces, items, bulletins and Calhoun say. Short, deadpan, in the house voice.
export const SPACE = {
  start: { name: 'Academy gate', short: '+3', color: '#f2b84b' },
  blue: { name: 'Nugget', short: '+', color: '#ffd21f' },
  red: { name: 'Snakebite', short: '−', color: '#182044' },
  event: { name: 'Bulletin', short: '!', color: '#ff9331' },
  lucky: { name: "Calhoun's wheel", short: '★', color: '#c42928' },
  shop: { name: 'General store', short: '$', color: '#7b4a8f' },
  hazard: { name: 'Hazard', short: '⚠', color: '#ffd21f' },
  cart: { name: 'Minecart', short: '➚', color: '#ffffff' },
  raft: { name: 'Raft', short: '➚', color: '#ffffff' },
};
export const ITEM_ICON = { dice2: '🎲', loaded: '🎯', lasso: '➰', trap: '🌾', whistle: '📯' };
export const EVENT = {
  faun: { who: 'The faun', title: 'A wooden box', line: 'He leaves it on the path and walks off without a word. Eight nuggets inside.', art: null },
  foreman: { who: 'The Foreman', title: 'Docked for loitering', line: '"This is a place of work." It is not. Six nuggets, gone (a flooded bridge gets fixed with them).', art: null },
  tumbleweed: { who: 'The wind', title: 'Tumbleweed express', line: 'A tumbleweed scoops you up and drops you three spaces on.', art: null },
  heeshee: { who: 'The Heeshee Mazode', title: 'Something in the dark', line: 'It takes an item and does not explain itself. No items? Five nuggets.', art: null },
  calhoun: { who: 'Calhoun', title: 'Bums a smoke', line: 'He bums one off everybody else, then pays you for the trouble. Three each.', art: 'cal:smoke' },
  stampede: { who: 'The cattle', title: 'Stampede', line: 'Everyone else gets shoved back two spaces. You were not in the way.', art: null },
  acid: { who: 'The mine', title: 'Purple acid leak', line: 'Your nuggets fizz. A quarter of them, gone.', art: null },
  charity: { who: 'Buffalo Bill', title: 'Charity, briefly', line: 'Bill hands ten nuggets to whoever has the fewest, then regrets it.', art: null },
  buckle: { who: 'Calhoun', title: 'The buckle moved', line: 'He picks it up, looks at it, and puts it somewhere else.', art: 'cal:walk' },
};
/** Hazard spaces (by what they do), and the bridge. */
export const HAZARD = {
  stampede: { who: 'Stampede Canyon', title: 'Trampled', line: 'The herd comes round the bend. Five nuggets and two spaces back up the canyon.' },
  flood: { who: 'The Muddy River', title: 'Flash flood', line: 'Three nuggets wash away and the old bridge floods shut until the Foreman fixes it.' },
  heeshee: { who: 'The Acid Mine', title: 'Heeshee lives here', line: 'It takes an item and does not explain itself. No items? Five nuggets.' },
};
export const ZONE_TAG = { town: 'Academy Town', barn: 'The Barn', river: 'Muddy River', mine: 'Acid Mine', mesa: 'Squatch Mesa', canyon: 'Stampede Canyon' };
export const FORK_LABEL = { loop: 'Main trail', street: 'Main Street', bridge: 'Over the bridge', canyon: 'Canyon slide (one way)' };
export const WHEEL_LABEL = { n3: '+3', n5: '+5', n10: '+10', n15: '+15', item: 'Item', swap: 'Swap' };
export const BONUS_COPY = {
  gunslinger: { name: 'Fastest Gun', line: 'Most mini games won.' },
  richest: { name: 'Richest Varmint', line: 'Most nuggets held at once.' },
  trouble: { name: 'Trouble Magnet', line: 'Landed on the most bulletins.' },
};
export const MODE_LABEL = { ffa: 'Free-for-all', '1v3': '1 vs 3', '2v2': '2 vs 2', boss: 'Everybody vs Connor' };
export const ordinal = (n) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;
export const money = (n) => `$${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
/** "23h 12m", "41m", "2m 05s": what is left on a clock. */
export function left(ms) {
  if (ms == null) return '';
  const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), x = s % 60;
  if (h) return `${h}h ${String(m).padStart(2, '0')}m`;
  if (m) return `${m}m ${String(x).padStart(2, '0')}s`;
  return `${x}s`;
}
export const EXITS = ['She has to go feed her horse.', 'Her ride is here. It is a horse.', 'She just remembered she has a boyfriend in Provo.', 'She went to get punch. Twenty minutes ago.', 'She is "just going to the bathroom."', 'She left with the fiddle player.'];
