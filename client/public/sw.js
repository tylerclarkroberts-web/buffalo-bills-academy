/* Buffalo Bill's Academy service worker: web push only. No fetch handler and no caching, so it can never serve a stale deploy.
 * A push shows a notification; a push that carries `ack` (the one-time welcome that can earn the home-screen bonus)
 * also tells the server it arrived, saying whether the app is running installed (the page leaves that flag in the cache). */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

async function installed() {
  try { const c = await caches.open('bba-flags'); return !!(await c.match('/__standalone')); } catch { return false; }
}

self.addEventListener('push', (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; } catch { d = { title: 'Buffalo Bill\u2019s Academy', body: event.data ? event.data.text() : '' }; }
  event.waitUntil((async () => {
    await self.registration.showNotification(String(d.title || 'Your turn'), {
      body: String(d.body || ''), tag: d.tag || undefined, renotify: !!d.tag, icon: typeof d.icon === 'string' && d.icon.startsWith('/icons/') ? d.icon : '/icons/icon-192.png', badge: '/icons/badge-96.png',
      data: { url: typeof d.url === 'string' && d.url.startsWith('/') ? d.url : '/' },
    });
    // Home Screen icon badge (iOS 16.4+ / Android installed apps): `badge` is the player's open-turn count.
    // A push without a valid `badge` leaves the icon alone.
    if (typeof d.badge === 'number' && Number.isFinite(d.badge)) {
      try {
        if (d.badge > 0) { if (self.navigator?.setAppBadge) await self.navigator.setAppBadge(Math.floor(d.badge)); }
        else if (self.navigator?.clearAppBadge) await self.navigator.clearAppBadge();
      } catch { /* badges unsupported or blocked here: the notification still showed */ }
    }
    if (typeof d.ack === 'string') {
      try {
        const r = await fetch('/api/push/ack', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nonce: d.ack, standalone: await installed() }) });
        const j = await r.json().catch(() => ({}));
        if (j && j.granted) await self.registration.showNotification('Banked, partner', { body: 'You got $1,000 and 10 smokes. Remember who tipped you.', tag: 'bonus', icon: '/icons/icon-192.png', badge: '/icons/badge-96.png', data: { url: '/profile?tab=notify' } });
      } catch { /* offline: the nonce simply expires */ }
    }
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const w of wins) { if ('focus' in w) { try { await w.navigate(url); } catch { /* keep going */ } return w.focus(); } }
    return self.clients.openWindow(url);
  })());
});
