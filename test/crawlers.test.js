// The front door is findable; invite links, player pages and the API are not.
// robots.txt is an allowlist, so these tests check what a crawler actually resolves for a path,
// not just that the file contains the right-looking lines.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { publicOrigin, robotsTxt, sitemapXml, SITEMAP_PATHS } from '../server/crawlers.js';
import { applyHtmlMeta } from '../server/pageMeta.js';

const rulesOf = (robots) => robots.split('\n').map((l) => l.trim())
  .filter((l) => /^(Allow|Disallow):\s/.test(l))
  .map((l) => ({ allow: l.startsWith('Allow'), pattern: l.slice(l.indexOf(':') + 1).trim() }));

const matches = (pattern, p) => (pattern.endsWith('$') ? p === pattern.slice(0, -1) : p.startsWith(pattern));

/** Longest matching pattern wins; a tie goes to the least restrictive rule, as crawlers resolve it. */
function crawlable(robots, p) {
  let best = null;
  for (const r of rulesOf(robots)) {
    if (!matches(r.pattern, p)) continue;
    if (!best || r.pattern.length > best.pattern.length || (r.pattern.length === best.pattern.length && r.allow)) best = r;
  }
  return best ? best.allow : true;
}

test('the origin comes from PUBLIC_URL, and falls back to the known domain', () => {
  assert.equal(publicOrigin('https://buffalobillsacademy.com'), 'https://buffalobillsacademy.com');
  assert.equal(publicOrigin('https://example.test/ignored/path'), 'https://example.test');
  assert.equal(publicOrigin(undefined), 'https://buffalobillsacademy.com');
  assert.equal(publicOrigin(''), 'https://buffalobillsacademy.com');
  assert.equal(publicOrigin('http://localhost:3000'), 'https://buffalobillsacademy.com', 'a plain-http origin is not the public one');
  assert.equal(publicOrigin('not a url'), 'https://buffalobillsacademy.com');
});

test('the front door and the two legal pages are crawlable; everything else is not', () => {
  const robots = robotsTxt('https://buffalobillsacademy.com');
  for (const p of ['/', '/privacy', '/terms', '/assets/index-abc123.js', '/og.png', '/favicon.svg', '/icons/icon-192.png']) {
    assert.equal(crawlable(robots, p), true, p);
  }
  for (const p of ['/t/ABC123', '/scum/ZZ99', '/bj/QWERTY', '/bichos/AB12', '/colonia/XY34', '/rooms/someone', '/room',
    '/players/someone', '/api/me', '/mines', '/barn', '/party', '/admin', '/doom/index.html', '/nanosaur/index.html',
    '/sw.js', '/index.html', '/?utm_source=x']) {
    assert.equal(crawlable(robots, p), false, p);
  }
  assert.match(robots, /^User-agent: \*$/m);
  assert.match(robots, /^Sitemap: https:\/\/buffalobillsacademy\.com\/sitemap\.xml$/m);
  assert.doesNotMatch(robots, /^Allow: \/$/m, 'a bare Allow: / ties with Disallow: / and would open the whole site');
});

test('the sitemap lists only the pages that are real HTML without signing in', () => {
  const xml = sitemapXml('https://buffalobillsacademy.com');
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.deepEqual(locs, ['https://buffalobillsacademy.com/', 'https://buffalobillsacademy.com/privacy', 'https://buffalobillsacademy.com/terms']);
  assert.deepEqual(SITEMAP_PATHS, ['/', '/privacy', '/terms']);
  assert.match(xml, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  assert.match(xml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.deepEqual([...sitemapXml('https://example.test').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]),
    ['https://example.test/', 'https://example.test/privacy', 'https://example.test/terms']);
});

test('the server serves both files itself, not the app shell', { timeout: 15000 }, async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-crawl-'));
  const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-crawl-static-'));
  fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>BBA</title><div id="root"></div>');
  const { app, shutdown } = createApp({ dataDir, staticDir, devLogin: false, env: { PUBLIC_URL: 'https://buffalobillsacademy.com' } });
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  t.after(async () => { shutdown(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); fs.rmSync(staticDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}`;

  const robots = await fetch(base + '/robots.txt');
  assert.equal(robots.status, 200);
  assert.match(robots.headers.get('content-type'), /text\/plain/);
  assert.match(await robots.text(), /^Disallow: \/$/m);

  const sitemap = await fetch(base + '/sitemap.xml');
  assert.equal(sitemap.status, 200);
  assert.match(sitemap.headers.get('content-type'), /xml/);
  assert.match(await sitemap.text(), /<loc>https:\/\/buffalobillsacademy\.com\/<\/loc>/);

  for (const p of ['/', '/t/ABC123']) {
    const r = await fetch(base + p);
    assert.equal(r.status, 200, p);
    assert.match(r.headers.get('content-type'), /text\/html/, p);
    assert.match(await r.text(), /<div id="root">/, p);
  }
});

test('the canonical link ships on the shell and survives the invite-page title rewrite', () => {
  const html = fs.readFileSync('client/index.html', 'utf8');
  const canonical = /<link rel="canonical" href="https:\/\/buffalobillsacademy\.com\/" \/>/;
  assert.match(html, canonical);
  // An invite URL gets its own tab title; the canonical still points a crawler at the front door.
  const invite = applyHtmlMeta(html, '/t/ABC123');
  assert.match(invite, /<title>Hold'em table ABC123 · Buffalo Bill's Academy<\/title>/);
  assert.match(invite, canonical);
  assert.equal(applyHtmlMeta(html, '/'), html, 'the front door is left alone');
});
