import { useCallback, useEffect, useRef, useState } from 'react';
import { api, useSession, currentSession } from '../api.js';
import { syncAppBadge, forgetAppBadge } from '../push.js';
import { navigate } from '../App.jsx';
import { entryTarget, nextTarget, restCount, shouldOfferAdvance } from './queue.js';

let state = { turns: [], partyMinigames: [] };
const subs = new Set();
// Home Screen icon badge: follows this queue's length (open turns only), never party mini games or barn challenges.
let badgePlayer = null; // whose queue `state` holds; a different player (or nobody) starts from an empty queue
let badgeKnown = false; // the queue has been read at least once for badgePlayer (or nobody is signed in)
const syncBadge = () => { if (badgeKnown) syncAppBadge(badgePlayer ? state.turns.length : 0); };
const emit = () => { subs.forEach((f) => f(state)); syncBadge(); };
let inFlight = false;

/** Signed out (or nobody yet): empty queue and a clear icon. */
function clearTurns() {
  badgePlayer = null; badgeKnown = true;
  state = { turns: [], partyMinigames: [] };
  emit();
}
/** Match the queue to the live session; reads it when the signed-in player changed or is not read yet. */
export function syncTurnsBadge() {
  const s = currentSession();
  if (s.loading) return Promise.resolve(state);
  const id = s.me?.id || null;
  if (!id) { if (badgePlayer !== null || !badgeKnown) clearTurns(); return Promise.resolve(state); }
  if (id !== badgePlayer) { badgePlayer = id; badgeKnown = false; state = { turns: [], partyMinigames: [] }; subs.forEach((f) => f(state)); }
  return badgeKnown ? Promise.resolve(state) : refreshTurns();
}

export async function refreshTurns() {
  if (inFlight) return state;
  inFlight = true;
  const who = badgePlayer;
  try {
    const r = await api('GET', '/turns');
    const s2 = currentSession();
    if (who === badgePlayer && !(!s2.loading && !s2.me?.id)) { // a sign-out or player switch while this was in flight wins
      state = { turns: (r.turns || []).filter((t) => t.game !== 'blackjack' && t.game !== 'colonia'), partyMinigames: r.partyMinigames || [] };
      if (!who && currentSession().me?.id) badgePlayer = currentSession().me.id; // read before the session sync ran
      if (badgePlayer) badgeKnown = true;
      emit();
    }
  } catch { /* keep the last good list */ }
  finally { inFlight = false; }
  return state;
}

export function useTurns() {
  const { me, loading } = useSession();
  const [s, set] = useState(state);
  useEffect(() => {
    subs.add(set);
    return () => subs.delete(set);
  }, []);
  useEffect(() => {
    if (!me?.id) { if (!loading) clearTurns(); return undefined; } // still checking the session: leave the icon alone
    syncTurnsBadge();
    const tick = () => { if (!document.hidden) refreshTurns(); };
    const id = setInterval(tick, 10000);
    window.addEventListener('focus', tick);
    document.addEventListener('visibilitychange', tick);
    window.addEventListener('bba:turns-refresh', tick);
    return () => {
      clearInterval(id);
      window.removeEventListener('focus', tick);
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('bba:turns-refresh', tick);
    };
  }, [me?.id, loading]);
  return { turns: s.turns, count: s.turns.length, partyMinigames: s.partyMinigames || [], refresh: refreshTurns };
}

export function jumpToTurns(turns, currentPath = window.location.pathname) {
  const t = entryTarget(turns, currentPath);
  if (t) navigate(t.path);
  return t;
}

/** After you finish a turn, expose the next table you're up in. Navigation happens only in goNow (a click). */
export function useTurnAdvance({ currentPath, hasAction, blocked = false, enabled = true }) {
  const { turns, refresh } = useTurns();
  const armed = useRef(false);

  useEffect(() => {
    armed.current = false;
  }, [currentPath]);

  useEffect(() => {
    if (hasAction) armed.current = true;
  }, [hasAction]);

  useEffect(() => { if (enabled) refresh(); }, [enabled, hasAction, currentPath, refresh]);

  const next = nextTarget(turns, currentPath);
  const left = restCount(turns, currentPath);
  const ready = enabled && shouldOfferAdvance({
    hadAction: armed.current, hasAction, blocked,
  });
  const show = !!(ready && next);

  const goNow = useCallback(() => { if (next) navigate(next.path); }, [next]);

  return { phase: show ? 'next' : 'idle', next, restCount: left, count: turns.length, turns, goNow, refresh };
}

/** App-wide Home Screen badge sync, started once from main.jsx so it also runs on pages without the header
 *  (the mines, the back office). Follows sign-in / sign-out, re-reads the queue when the app comes back to the
 *  foreground, and re-applies the number then in case a push changed it meanwhile. */
let badgeStarted = false;
export function startTurnBadge() {
  if (badgeStarted || typeof window === 'undefined') return;
  badgeStarted = true;
  const onSession = () => { syncTurnsBadge(); };
  const onReturn = () => {
    if (document.hidden) return;
    forgetAppBadge();
    const s = currentSession();
    if (!s.loading && !s.me?.id) { clearTurns(); return; }
    if (badgePlayer) refreshTurns().then(syncBadge); else syncTurnsBadge().then(syncBadge);
  };
  window.addEventListener('bba:session', onSession);
  window.addEventListener('focus', onReturn);
  window.addEventListener('pageshow', onReturn);
  document.addEventListener('visibilitychange', onReturn);
  const id = setInterval(() => { if (!document.hidden && badgePlayer) refreshTurns(); }, 15000);
  id.unref?.();
  onSession();
}
