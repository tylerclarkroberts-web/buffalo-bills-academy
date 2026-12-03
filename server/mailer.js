// Pluggable transactional email. One tiny interface, three providers behind it (Resend, Postmark, SendGrid), all plain
// fetch calls: no SDK, no new dependency. The provider is picked from whichever API key is in the environment
// (or EMAIL_PROVIDER=resend|postmark|sendgrid|none to force one). With no key the mailer is simply off:
// `enabled` is false and send() does nothing. Keys come from env vars (Fly secrets in production) and are never
// logged; neither are recipients' addresses or message bodies.
//   RESEND_API_KEY | POSTMARK_SERVER_TOKEN | SENDGRID_API_KEY   the provider's key
//   EMAIL_FROM        "Buffalo Bill's Academy <turns@your-verified-domain>" (the sender domain must be verified with the provider)
const RETRYABLE = new Set([408, 425, 429, 500, 502, 503, 504]);
const DEFAULT_FROM = "Buffalo Bill's Academy <turns@buffalobillsacademy.com>";
const addrOf = (from) => (/<([^>]+)>/.exec(from) || [null, from])[1].trim();
const nameOf = (from) => { const m = /^\s*"?([^"<]+?)"?\s*</.exec(from); return m ? m[1].trim() : undefined; };

/** Each provider turns { from, to, subject, html, text, headers } into one HTTPS request. */
export const PROVIDERS = {
  resend: {
    key: 'RESEND_API_KEY',
    request: (key, m) => ({ url: 'https://api.resend.com/emails', headers: { authorization: `Bearer ${key}` },
      body: { from: m.from, to: [m.to], subject: m.subject, html: m.html, text: m.text, ...(m.headers ? { headers: m.headers } : {}) } }),
  },
  postmark: {
    key: 'POSTMARK_SERVER_TOKEN',
    request: (key, m) => ({ url: 'https://api.postmarkapp.com/email', headers: { 'x-postmark-server-token': key },
      body: { From: m.from, To: m.to, Subject: m.subject, HtmlBody: m.html, TextBody: m.text, MessageStream: 'outbound',
        ...(m.headers ? { Headers: Object.entries(m.headers).map(([Name, Value]) => ({ Name, Value })) } : {}) } }),
  },
  sendgrid: {
    key: 'SENDGRID_API_KEY',
    request: (key, m) => ({ url: 'https://api.sendgrid.com/v3/mail/send', headers: { authorization: `Bearer ${key}` },
      body: { personalizations: [{ to: [{ email: m.to }] }], from: { email: addrOf(m.from), ...(nameOf(m.from) ? { name: nameOf(m.from) } : {}) }, subject: m.subject,
        content: [{ type: 'text/plain', value: m.text }, { type: 'text/html', value: m.html }], ...(m.headers ? { headers: m.headers } : {}) } }),
  },
};

export function createMailer({ env = process.env, fetchImpl = globalThis.fetch, log = console, retryDelayMs = 1500 } = {}) {
  const forced = String(env.EMAIL_PROVIDER || '').trim().toLowerCase();
  const name = forced === 'none' ? null : PROVIDERS[forced] ? forced : Object.keys(PROVIDERS).find((k) => String(env[PROVIDERS[k].key] || '').trim());
  const key = name ? String(env[PROVIDERS[name].key] || '').trim() : '';
  const from = String(env.EMAIL_FROM || '').trim() || DEFAULT_FROM;
  const enabled = !!(name && key);
  return {
    name: enabled ? name : null, enabled, from,
    /** Send one message. Resolves { ok } or { ok:false, error }; never throws. Off (no key): { ok:false, error:'not_configured' }. */
    async send({ to, subject, html, text, headers }) {
      if (!enabled) return { ok: false, error: 'not_configured' };
      const spec = PROVIDERS[name].request(key, { from, to, subject: String(subject).replace(/[\r\n]+/g, ' ').slice(0, 200), html, text, headers });
      for (let attempt = 0; ; attempt++) {
        let status = 0;
        try {
          const r = await fetchImpl(spec.url, { method: 'POST', headers: { 'content-type': 'application/json', ...spec.headers }, body: JSON.stringify(spec.body), signal: AbortSignal.timeout?.(10000) });
          status = r.status;
          if (r.status >= 200 && r.status < 300) return { ok: true };
        } catch { status = 0; }
        if (attempt >= 1 || (status && !RETRYABLE.has(status))) { log.warn?.(`[email] ${name} send failed (${status || 'network'})`); return { ok: false, error: status ? `http_${status}` : 'network_error' }; }
        await new Promise((res) => setTimeout(res, retryDelayMs));
      }
    },
  };
}
