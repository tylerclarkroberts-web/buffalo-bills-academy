/** App-wide evolution banner: hide on the Bug Center itself and in Work Mode (which already hides chrome). The plain
 * "X evolved!" note is also left to the Barn, which shows it in place and opens the Bugdex without a page change. */
export function showEvoNewsBanner(me, path, { work = false } = {}) {
  if (!me?.evoNews || work) return false;
  const at = String(path || '').replace(/\/$/, '');
  if (me.evoNews.generic && at === '/barn') return false;
  return at !== '/barn/center';
}
