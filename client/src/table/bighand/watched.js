// Who has sat through which big hand, on this device. Written only when a show plays to the end, so a refresh
// half way through starts it again.
const key = (code, big) => `bba.bighand.${String(code).toUpperCase()}.${big.number}.${big.endedAt}`;
const done = new Set(); // still holds in private mode, for as long as the page is open

export function watched(code, big, store = globalThis.localStorage) {
  if (done.has(key(code, big))) return true;
  try { return store.getItem(key(code, big)) === '1'; } catch { return false; }
}
export function markWatched(code, big, store = globalThis.localStorage) {
  done.add(key(code, big));
  try { store.setItem(key(code, big), '1'); } catch { /* private mode */ }
}

/** Seconds left, for the scoreboard. */
export const countdown = (seconds) => { const s = Math.max(0, Math.ceil(seconds - 1e-6)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

/** A show that played to the end counts as seen. An admin preview never does: it is not a real hand. */
export function finishShow(code, big, preview, store = globalThis.localStorage) {
  if (!preview) markWatched(code, big, store);
}

/**
 * What a key press does while a show is up: 'pass' to the browser, 'exit' the show, or 'swallow'.
 * A real hand has no way out. Only an admin preview can be left, and only it lets its Close button take the keyboard.
 */
export function showKey(e, preview) {
  if (e.metaKey || e.ctrlKey || e.key === 'F5') return 'pass'; // reload is fine: it just starts over
  if (!preview) return 'swallow';
  if (e.key === 'Escape') return 'exit';
  return ['Tab', 'Enter', ' '].includes(e.key) ? 'pass' : 'swallow';
}

const regretKey = (code, regret) => `bba.regret.${String(code).toUpperCase()}.${regret.handNumber}.${regret.endedAt}`;
const regretDone = new Set();

export function regretWatched(code, regret, store = globalThis.localStorage) {
  if (!regret) return true;
  if (regretDone.has(regretKey(code, regret))) return true;
  try { return store.getItem(regretKey(code, regret)) === '1'; } catch { return false; }
}
export function markRegretWatched(code, regret, store = globalThis.localStorage) {
  if (!regret) return;
  regretDone.add(regretKey(code, regret));
  try { store.setItem(regretKey(code, regret), '1'); } catch { /* private mode */ }
}
