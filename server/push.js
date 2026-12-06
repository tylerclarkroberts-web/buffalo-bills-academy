// Web Push (VAPID) sender. Off unless BOTH VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY are set in the environment
// (Fly secrets in production; this code never generates or stores keys). VAPID_SUBJECT is optional ("mailto:you@..."
// or an https URL; defaults to the site URL). The `web-push` library is loaded only when a push is actually sent.
// Browsers hand us a subscription (an endpoint on their vendor's push service plus two keys). Because the server POSTs
// to that endpoint, only the real push services are accepted (https, and Google, Mozilla, Apple or Microsoft hosts).
import crypto from 'node:crypto';

const HOSTS = [/^fcm\.googleapis\.com$/, /\.push\.services\.mozilla\.com$/, /^push\.services\.mozilla\.com$/, /\.push\.apple\.com$/, /\.notify\.windows\.com$/];
const B64URL = /^[A-Za-z0-9_-]+={0,2}$/;
export const MAX_SUBS = 5;           // devices per player
export const PUSH_TTL_S = 24 * 3600; // a turn alert that could not be delivered within a day is stale

/** A subscription from the browser, checked and trimmed to what we keep, or null. */
export function cleanSubscription(raw) {
  try {
    const endpoint = String(raw?.endpoint || ''); const u = new URL(endpoint);
    const { p256dh, auth } = raw?.keys || {};
    if (u.protocol !== 'https:' || endpoint.length > 600 || !HOSTS.some((h) => h.test(u.hostname))) return null;
    if (typeof p256dh !== 'string' || typeof auth !== 'string' || !B64URL.test(p256dh) || !B64URL.test(auth) || p256dh.length > 120 || auth.length > 40 || p256dh.length < 40 || auth.length < 8) return null;
    return { endpoint, keys: { p256dh, auth } };
  } catch { return null; }
}
export const endpointId = (endpoint) => crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 24);

export function createPusher({ env = process.env, publicUrl = 'https://buffalobillsacademy.com', sendImpl = null, log = console } = {}) {
  const publicKey = String(env.VAPID_PUBLIC_KEY || '').trim(), privateKey = String(env.VAPID_PRIVATE_KEY || '').trim();
  const subject = String(env.VAPID_SUBJECT || '').trim() || publicUrl;
  const enabled = !!(publicKey && privateKey);
  let lib = null;
  const defaultSend = async (sub, body) => {
    lib ||= await import('web-push'); // v4 is ESM with named exports
    return lib.sendNotification(sub, body, { vapidDetails: { subject, publicKey, privateKey }, TTL: PUSH_TTL_S, urgency: 'normal' });
  };
  return {
    enabled, publicKey: enabled ? publicKey : null,
    /** Push one payload (a small JSON object) to one stored subscription. Never throws. { ok } | { ok:false, gone } | { ok:false, error }. */
    async send(sub, payload) {
      if (!enabled) return { ok: false, error: 'not_configured' };
      try {
        const body = JSON.stringify(payload);
        if (body.length > 2800) return { ok: false, error: 'too_big' };
        await (sendImpl || defaultSend)({ endpoint: sub.endpoint, keys: sub.keys }, body);
        return { ok: true };
      } catch (e) {
        const code = e?.statusCode || e?.status || 0;
        if (code === 404 || code === 410) return { ok: false, gone: true, error: `http_${code}` };
        log.warn?.(`[push] send failed (${code || e?.code || 'error'})`);
        return { ok: false, error: code ? `http_${code}` : 'error' };
      }
    },
  };
}
