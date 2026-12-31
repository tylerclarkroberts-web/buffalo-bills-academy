// Bunkmeister FM unlocks at the same Poker Status level shown by the LV badge on Up Now.
export const FM_MIN_LEVEL = 2;

export function fmAvailable(me) {
  return !!me && Number(me.pokerStatus?.level) >= FM_MIN_LEVEL;
}

const memory = new Map();

/** Returns true once, when a player previously seen below level 2 has reached it. */
export function takeFmUnlockToast(me) {
  if (!me?.id) return false;
  const key = 'bba.bunkmeister.unlock.' + me.id;
  let storage = null;
  try { storage = window.localStorage; } catch { /* private mode */ }
  let prev = null;
  try { prev = storage?.getItem(key) ?? null; } catch { /* private mode */ }
  prev ??= memory.get(key) ?? null;
  const available = fmAvailable(me);
  const next = available ? 'shown' : 'locked';
  memory.set(key, next);
  if (prev !== next) {
    try { storage?.setItem(key, next); } catch { /* private mode */ }
  }
  return available && prev === 'locked';
}
