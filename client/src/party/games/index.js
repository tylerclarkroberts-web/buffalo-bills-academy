// Every Hoedown mini game, by catalogue id (server/party/minigames.js).
// Each game is its own chunk, fetched the first time it is needed (the practice grid fetches them as cards scroll in).
const LOAD = {
  quickdraw: () => import('./quickdraw.js'),
  lasso: () => import('./lasso.js'),
  derby: () => import('./derby.js'),
  minecart: () => import('./minecart.js'),
  smoke: () => import('./smoke.js'),
  whack: () => import('./whack.js'),
  jar: () => import('./jar.js'),
  tumble: () => import('./tumble.js'),
  bottles: () => import('./bottles.js'),
  chili: () => import('./chili.js'),
  cowmilk: () => import('./cowmilk.js'),
  spank: () => import('./spank.js'),
  holly: () => import('./holly.js'),
  vespa: () => import('./vespa.js'),
  keetch: () => import('./keetch.js'),
};
export const GAME_IDS = Object.keys(LOAD);
const cache = new Map();
/** Resolve a game module by id (cached). */
export function loadGame(id) {
  if (!cache.has(id)) cache.set(id, (LOAD[id] || (() => Promise.reject(new Error(`unknown game ${id}`))))().catch((e) => { cache.delete(id); throw e; }));
  return cache.get(id);
}
