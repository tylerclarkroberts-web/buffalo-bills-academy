import { registerWorker } from './push.js';
import { startTurnBadge } from './turns/useTurns.js';
import React from 'react';
import { createRoot } from 'react-dom/client';
// Self-hosted, SIL Open Font License fonts (bundled by Vite from @fontsource)
import '@fontsource/anton/latin-400.css';
import '@fontsource/inter/latin-400.css';
import '@fontsource/inter/latin-500.css';
import '@fontsource/inter/latin-600.css';
import '@fontsource/inter/latin-700.css';
import '@fontsource/jetbrains-mono/latin-400.css';
import '@fontsource/jetbrains-mono/latin-500.css';
import '@fontsource/jetbrains-mono/latin-600.css';
import '@fontsource/vt323/latin-400.css';
import '@fontsource/yellowtail/latin-400.css';
import '@fontsource/rye/latin-400.css';
import '@fontsource/monoton/latin-400.css';
import App from './App.jsx';
import { ModesProvider } from './modes/Modes.jsx';
import WorkShell from './modes/WorkShell.jsx';
import './styles.css';
import './neon.css';
import './themes/themes.css';
import './themes/desert-resort.css';
import { applyEventThemeToDocument } from './themes/event-store.js';
applyEventThemeToDocument();
import { unlockSfx } from './bj/sfx.js';
import { startUsageBeacon } from './usageBeacon.js';

// iOS Safari 100vh includes the dynamic toolbar and causes a scrollable page, so .app is 100dvh tall (styles.css).
// --app-h only overrides that while a text field has focus (the on-screen keyboard covers the bottom, and only the
// visual viewport shrinks for it) and on browsers without dvh. It must NOT follow visualViewport.height the rest of
// the time: an in-app browser or a link opened from another app can report a short visual viewport at load, never
// fire a resize when it settles, and freeze the whole app at that height (the Hold'em felt crushed to a strip with
// a dead band under the page). The layout viewport (innerHeight / dvh) is what the browser keeps current.
function bindAppHeight() {
  const root = document.documentElement;
  const hasDvh = typeof CSS !== 'undefined' && !!CSS.supports && CSS.supports('height', '100dvh');
  const typing = () => {
    const a = document.activeElement;
    if (!a || a === document.body) return false;
    if (a.isContentEditable) return true;
    if (a.tagName === 'TEXTAREA' || a.tagName === 'SELECT') return true;
    return a.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|reset|range|color|file|image)$/i.test(a.type || 'text');
  };
  const set = () => {
    try {
      const vv = window.visualViewport;
      const inner = Math.round(window.innerHeight);
      const seen = vv ? Math.round(vv.height * (vv.scale || 1)) : inner; // pinch-zoom shrinks vv.height; scale undoes it
      let h = null;
      if (typing() && seen > 0 && seen < inner - 60) h = seen; // the keyboard is up
      else if (!hasDvh) h = inner;
      if (h) root.style.setProperty('--app-h', h + 'px'); else root.style.removeProperty('--app-h');
    } catch { /* */ }
  };
  set();
  window.visualViewport?.addEventListener('resize', set);
  window.addEventListener('orientationchange', set);
  window.addEventListener('resize', set);
  window.addEventListener('pageshow', set);
  document.addEventListener('focusin', set);
  document.addEventListener('focusout', () => setTimeout(set, 50));
  document.addEventListener('visibilitychange', set);
  for (const ms of [250, 1000, 3000]) setTimeout(set, ms); // belt and braces while the page settles after load
}
bindAppHeight();

// After a deploy, an open tab still holds the old index.html, so a lazy route's chunk hash 404s.
// Vite fires vite:preloadError then: reload once into the new build (sessionStorage guard: at most
// once per 30s, so a genuinely missing chunk can never put the page in a reload loop).
window.addEventListener('vite:preloadError', (e) => {
  const KEY = 'bba-preload-reload-at';
  try {
    const last = Number(sessionStorage.getItem(KEY)) || 0;
    if (Date.now() - last < 30000) return;
    sessionStorage.setItem(KEY, String(Date.now()));
  } catch { return; }
  e.preventDefault();
  window.location.reload();
});
const unlock = () => { try { unlockSfx(); } catch { /* */ } };
window.addEventListener('pointerdown', unlock, { passive: true });
window.addEventListener('touchstart', unlock, { passive: true });
window.addEventListener('keydown', unlock);

registerWorker(); // the service worker (web push only; it never caches)
startTurnBadge(); // Home Screen icon badge = open turns waiting on you
startUsageBeacon(); // page views and foreground time for the back office's Usage tab (first-party, signed-in only)
createRoot(document.getElementById('root')).render(<ModesProvider><WorkShell><App /></WorkShell></ModesProvider>);
