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

const regretKey = (code, regret) => 'bba.regret.' + String(code).toUpperCase() + '.' + regret.handNumber + '.' + regret.endedAt;
const regretStartKey = (code, regret) => regretKey(code, regret) + '.started';
const regretDone = new Set();
const regretStarts = new Map();
/** The first showing plus one replay after a reload or a closed page. A third showing never starts. */
export const REGRET_MAX_STARTS = 2;

const local = () => { try { return globalThis.localStorage; } catch { return null; } };

export function regretWatched(code, regret, store = local()) {
  if (!regret) return true;
  if (regretDone.has(regretKey(code, regret))) return true;
  try { return store?.getItem(regretKey(code, regret)) === '1'; } catch { return false; }
}
export function markRegretWatched(code, regret, store = local()) {
  if (!regret) return;
  regretDone.add(regretKey(code, regret));
  try {
    store?.setItem(regretKey(code, regret), '1');
    store?.removeItem?.(regretStartKey(code, regret));
  } catch { /* private mode */ }
}

function regretStart(code, regret, store = local()) {
  const k = regretStartKey(code, regret);
  if (regretStarts.has(k)) return regretStarts.get(k);
  try {
    const v = JSON.parse(store?.getItem(k) || 'null');
    return v && Number.isInteger(v.starts) ? v : { starts: 0, phase: 'overlay' };
  } catch { return { starts: 0, phase: 'overlay' }; }
}
function saveRegretStart(code, regret, value, store = local()) {
  const k = regretStartKey(code, regret);
  regretStarts.set(k, value);
  try { store?.setItem(k, JSON.stringify(value)); } catch { /* private mode */ }
}

/** Called only when the sequence actually opens. Pausing for a turn keeps the same showing and does not call this again. */
export function beginRegret(code, regret, store = local()) {
  if (regretWatched(code, regret, store)) return null;
  const prev = regretStart(code, regret, store);
  if (prev.starts >= REGRET_MAX_STARTS) { markRegretWatched(code, regret, store); return null; }
  const next = { starts: prev.starts + 1, phase: prev.phase === 'cutscene' && regret.cutscene ? 'cutscene' : 'overlay' };
  saveRegretStart(code, regret, next, store);
  return next;
}
export function enterRegretCutscene(code, regret, store = local()) {
  const prev = regretStart(code, regret, store);
  saveRegretStart(code, regret, { ...prev, phase: 'cutscene' }, store);
}

export const sameRegret = (a, b) => !!a && !!b && a.handNumber === b.handNumber && a.endedAt === b.endedAt;

/** Oldest private result this device still has to show. */
export function nextRegret(code, view, store = local()) {
  const list = [...(view?.me?.foldRegrets || [])];
  const latest = view?.me?.foldRegret;
  if (latest && !list.some((r) => sameRegret(r, latest))) list.push(latest);
  list.sort((a, b) => a.handNumber - b.handNumber);
  return list.find((r) => !regretWatched(code, r, store)) || null;
}

/** The folder must be able to act: their turn here, a fight they are playing, or another table's turn about to run out. */
export const REGRET_OTHER_TURN_MS = 60 * 1000;
export function regretMustYield(code, view, { fightMode = null, turns = [], now = Date.now() } = {}) {
  const seat = view?.me?.seat;
  if (view?.hand && view.hand.toAct !== null && view.hand.toAct !== undefined && seat !== null && seat !== undefined && view.hand.toAct === seat) return 'turn';
  if (fightMode === 'play') return 'fight';
  const me = view?.me?.playerId;
  if (me && view?.fight?.status === 'running' && view.fight.playerId === me) return 'fight';
  for (const t of turns || []) {
    if (!t) continue;
    if (t.code && String(t.code).toUpperCase() === String(code).toUpperCase()) continue;
    if (String(t.path || '').split('?')[0].toUpperCase() === '/T/' + String(code).toUpperCase()) continue;
    if (t.deadline != null && t.deadline > now && t.deadline - now <= REGRET_OTHER_TURN_MS) return 'other-turn';
  }
  return null;
}
