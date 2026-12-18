// First-party usage beacon for the back office's Usage tab: which pages people open and how long the tab is
// actually in front of them. One tiny POST to our own /api/usage/beat about every 30 s while someone is playing;
// nothing when the tab is hidden or idle, nothing for signed-out visitors, no third parties.
import { api, currentSession } from './api.js';
import { createMeter, TICK_MS, NEW_SESSION_MS } from './usageMeter.js';

const newId = () => {
  const a = new Uint8Array(12);
  (globalThis.crypto || window.crypto).getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, '0')).join('');
};

export function startUsageBeacon() {
  if (typeof window === 'undefined' || window.__bbaUsage) return;
  window.__bbaUsage = true;
  const send = (body, beacon) => {
    if (!currentSession().me) return; // signed-out visitors aren't counted
    if (beacon && navigator.sendBeacon) {
      try { if (navigator.sendBeacon('/api/usage/beat', new Blob([JSON.stringify(body)], { type: 'application/json' }))) return; } catch { /* fall through */ }
    }
    api('POST', '/usage/beat', body).catch(() => {});
  };
  // A reload in the same tab keeps its session unless it sat unused for half an hour (usageMeter's NEW_SESSION_MS).
  let saved = null;
  try { saved = JSON.parse(sessionStorage.getItem('bba.usage') || 'null'); } catch { /* private mode */ }
  let first = saved && typeof saved.sid === 'string' && Date.now() - saved.at < NEW_SESSION_MS ? saved.sid : null;
  const meter = createMeter({ now: () => Date.now(), send: (body, beacon) => { send(body, beacon); try { sessionStorage.setItem('bba.usage', JSON.stringify({ sid: body.sid, at: Date.now() })); } catch { /* full or private */ } },
    newId: () => { const id = first || newId(); first = null; return id; } });
  const visible = () => document.visibilityState === 'visible';
  const onInput = () => meter.input();
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll']) window.addEventListener(ev, onInput, { capture: true, passive: true });
  meter.view(window.location.pathname);
  const tick = () => { meter.view(window.location.pathname); meter.tick(visible()); };
  setInterval(tick, TICK_MS);
  window.addEventListener('popstate', () => meter.view(window.location.pathname));
  window.addEventListener('bba:navigate', () => setTimeout(() => meter.view(window.location.pathname), 0));
  document.addEventListener('visibilitychange', () => { if (!visible()) { meter.tick(true); meter.flush(true); } else meter.resume(); });
  window.addEventListener('pagehide', () => { meter.tick(visible()); meter.flush(true); });
}
