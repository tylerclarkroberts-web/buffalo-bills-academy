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
