// The email itself: one quiet, editorial layout (paper, ink, one maroon button), table-based HTML that survives
// Gmail, Apple Mail and Outlook, plus a plain-text twin. No images, no tracking pixels, no remote fonts.
// Every email says why you got it and carries a one-click unsubscribe link.
import { describeTurn } from './turnCopy.js';

const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const INK = '#1b1410', PAPER = '#f5f0e6', MUTE = '#7a6e62', RULE = '#d8cfbf', MAROON = '#6e1230';
const SERIF = "Georgia,'Times New Roman',serif", SANS = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif";

/** The shell: kicker, headline, body lines, one button, then the small print. */
export function layout({ preheader, kicker, title, lines = [], cta, url, fine = [] }) {
  const p = (s, style) => `<p style="margin:0 0 10px;font:16px/1.5 ${SERIF};color:${INK};${style || ''}">${esc(s)}</p>`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:${PAPER};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:${PAPER};">${esc(preheader || title)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAPER};"><tr><td align="center" style="padding:28px 16px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;">
<tr><td style="padding:0 0 14px;border-bottom:2px solid ${INK};font:700 11px/1 ${SANS};letter-spacing:.18em;text-transform:uppercase;color:${INK};">Buffalo Bill&rsquo;s Academy</td></tr>
<tr><td style="padding:26px 0 6px;font:700 11px/1 ${SANS};letter-spacing:.14em;text-transform:uppercase;color:${MAROON};">${esc(kicker)}</td></tr>
<tr><td style="padding:0 0 14px;font:400 30px/1.12 ${SERIF};color:${INK};">${esc(title)}</td></tr>
<tr><td style="padding:0 0 18px;">${lines.map((l) => p(l)).join('')}</td></tr>
${cta && url ? `<tr><td style="padding:0 0 30px;"><a href="${esc(url)}" style="display:inline-block;background:${MAROON};color:#ffffff;text-decoration:none;font:700 15px/1 ${SANS};padding:15px 26px;border-radius:3px;">${esc(cta)} &rarr;</a></td></tr>` : ''}
<tr><td style="padding:16px 0 0;border-top:1px solid ${RULE};font:12px/1.55 ${SANS};color:${MUTE};">${fine.map((l) => `<div style="margin:0 0 6px;">${l}</div>`).join('')}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [`BUFFALO BILL'S ACADEMY`, '', title, '', ...lines, '', cta && url ? `${cta}: ${url}` : '', '', ...fine.map((l) => l.replace(/<a [^>]*href="([^"]+)"[^>]*>([^<]*)<\/a>/g, '$2: $1').replace(/<[^>]+>/g, '').replace(/&rsquo;/g, '\u2019').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&'))].filter((x, i, a) => x !== '' || a[i - 1] !== '').join('\n');
  return { html, text };
}

const link = (href, label) => `<a href="${esc(href)}" style="color:${MUTE};text-decoration:underline;">${esc(label)}</a>`;

/** "It's your turn" for any game. `unsubUrl` is the one-click opt-out, `manageUrl` the settings page. */
export function turnEmail(f, { publicUrl, unsubUrl, manageUrl, reminder = false }) {
  const d = describeTurn(f);
  const url = `${publicUrl}${d.path}`;
  const { html, text } = layout({
    preheader: d.lines[0], kicker: `${d.label}${reminder ? ' · reminder' : ''}`, title: d.title, lines: d.lines, cta: d.cta, url,
    fine: [`You&rsquo;re getting this because it&rsquo;s your move in ${esc(d.label)}. We send one email per turn, never more than a few a day.`,
      `${link(unsubUrl, 'Unsubscribe')} &nbsp;·&nbsp; ${link(manageUrl, 'Email settings')}`],
  });
  return { subject: d.title, html, text, url, tag: d.tag };
}

export function confirmEmail({ name, confirmUrl, unsubUrl, address }) {
  const { html, text } = layout({
    preheader: 'Confirm this address to get turn emails.', kicker: 'One tap to confirm', title: 'Is this your email?',
    lines: [`${name ? `${name}, tap` : 'Tap'} the button to get an email when it&rsquo;s your turn. If you didn&rsquo;t ask for this, ignore it and nothing will be sent.`.replace(/&rsquo;/g, '\u2019')],
    cta: 'Yes, email me', url: confirmUrl,
    fine: [`This was requested for ${esc(address)}. ${link(unsubUrl, 'Never email this address')}`],
  });
  return { subject: 'Confirm your email for turn alerts', html, text };
}

export function testEmail({ name, publicUrl, unsubUrl, manageUrl }) {
  const { html, text } = layout({
    preheader: 'Your turn emails work.', kicker: 'Test', title: 'Turn emails are on', lines: [`${name ? `${name}, this` : 'This'} is what it looks like when it\u2019s your turn: the table, the stakes, one button.`],
    cta: 'Open the lobby', url: publicUrl, fine: [`${link(unsubUrl, 'Unsubscribe')} &nbsp;·&nbsp; ${link(manageUrl, 'Email settings')}`],
  });
  return { subject: 'Test: your turn emails work', html, text };
}

/** The little web pages the links land on (confirm, unsubscribe, resubscribe): same paper and ink. */
export function notePage({ title, body, action }) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>${esc(title)}</title></head>
<body style="margin:0;background:${PAPER};color:${INK};font:16px/1.5 ${SERIF};"><main style="max-width:420px;margin:0 auto;padding:44px 22px;">
<div style="font:700 11px/1 ${SANS};letter-spacing:.18em;text-transform:uppercase;border-bottom:2px solid ${INK};padding-bottom:12px;">Buffalo Bill&rsquo;s Academy</div>
<h1 style="font:400 30px/1.12 ${SERIF};margin:26px 0 10px;">${esc(title)}</h1><p style="margin:0 0 22px;">${esc(body)}</p>
${action ? `<form method="post" action="${esc(action.href)}"><button style="background:${MAROON};color:#fff;border:0;border-radius:3px;font:700 15px/1 ${SANS};padding:15px 26px;cursor:pointer;">${esc(action.label)}</button></form>` : ''}
<p style="margin:26px 0 0;font:13px/1.5 ${SANS};"><a href="/" style="color:${MUTE};">Back to the Academy</a></p></main></body></html>`;
}
