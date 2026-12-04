// Web push on the client: is this device able, is the site installed, subscribe / unsubscribe, and keep the service
// worker registered. All the money and rules live on the server (server/installBonus.js); this only talks to the browser.
import { api } from './api.js';

export const isIOS = () => typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
/** Running from the home screen (iOS `navigator.standalone`, everywhere else the display-mode media query). */
export const isStandalone = () => typeof window !== 'undefined' && (window.navigator.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true);
export const pushSupported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

/** Register the worker once on load; remember in the cache whether we are running installed (the worker reads it). */
export async function registerWorker() {
  if (!('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    const c = await caches.open('bba-flags');
    if (isStandalone()) await c.put('/__standalone', new Response('1')); else await c.delete('/__standalone');
    return reg;
  } catch { return null; }
}

const keyBytes = (b64) => { const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(b64.length / 4) * 4, '=')); return Uint8Array.from(s, (c) => c.charCodeAt(0)); };

/** The "Notify me" tap: ask permission, subscribe this device, tell the server (which sends the welcome push). */
export async function enablePush(key) {
  if (!pushSupported()) throw new Error('This browser can\u2019t get push alerts. On iPhone, add the site to your Home Screen first.');
  const reg = (await registerWorker()) && (await navigator.serviceWorker.ready);
  if (!reg) throw new Error('Couldn\u2019t start notifications here.');
  const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications are blocked. Allow them in your browser or phone settings, then tap again.');
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }));
  return api('POST', '/me/notify/push', { subscription: sub.toJSON(), standalone: isStandalone() });
}
export async function disablePush() {
  let endpoint = null;
  try { const reg = await navigator.serviceWorker?.getRegistration(); const sub = await reg?.pushManager.getSubscription(); endpoint = sub?.endpoint || null; await sub?.unsubscribe(); } catch { /* the server forgets it either way */ }
  return api('DELETE', '/me/notify/push', { endpoint });
}
export async function thisDeviceSubscribed() {
  try { const reg = await navigator.serviceWorker?.getRegistration(); return !!(await reg?.pushManager.getSubscription()); } catch { return false; }
}
