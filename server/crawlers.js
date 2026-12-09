// What a search engine may fetch: the front door, the two plain legal pages, and the files the
// front door needs to render. Everything else is a sign-in wall, an invite link or a private page,
// so an unlisted table code or a player never ends up in an index.
//
// robots.txt is an allowlist on purpose. A denylist would have to name every route the app grows,
// and one missed route is a crawlable one.

const DEFAULT_ORIGIN = 'https://buffalobillsacademy.com';

/** The site's public origin: PUBLIC_URL when it is an https URL, otherwise the known domain. */
export function publicOrigin(publicUrl) {
  try {
    const u = publicUrl ? new URL(publicUrl) : null;
    if (u && u.protocol === 'https:') return u.origin;
  } catch { /* an unset or odd PUBLIC_URL falls back to the known domain */ }
  return DEFAULT_ORIGIN;
}

// Longest match wins, so `Allow: /privacy` beats `Disallow: /`. `/$` is the front door and nothing
// else: a bare `Allow: /` would tie with `Disallow: /`, and ties go to the least restrictive rule,
// which would open the whole site.
const ALLOW = ['/$', '/privacy', '/terms', '/assets/', '/icons/', '/og.png', '/favicon.svg'];

/** The sitemap's paths: the only pages that are real HTML without signing in. */
export const SITEMAP_PATHS = ['/', '/privacy', '/terms'];

export function robotsTxt(publicUrl) {
  return [
    'User-agent: *',
    ...ALLOW.map((p) => `Allow: ${p}`),
    'Disallow: /',
    '',
    `Sitemap: ${publicOrigin(publicUrl)}/sitemap.xml`,
    '',
  ].join('\n');
}

export function sitemapXml(publicUrl) {
  const origin = publicOrigin(publicUrl);
  const urls = SITEMAP_PATHS.map((p) => `  <url><loc>${origin}${p}</loc></url>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}
