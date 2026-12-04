// The installable-app pieces: manifest, icons, the push-only service worker, and how the server serves them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';

const PUB = path.resolve('client/public');

test('manifest is installable: standalone, start url, 192 + 512 + maskable PNG icons that exist', () => {
  const m = JSON.parse(fs.readFileSync(path.join(PUB, 'manifest.webmanifest'), 'utf8'));
  assert.equal(m.display, 'standalone'); assert.equal(m.start_url, '/'); assert.equal(m.scope, '/'); assert.ok(m.name && m.short_name);
  const sizes = m.icons.map((i) => i.sizes); assert.ok(sizes.includes('192x192') && sizes.includes('512x512')); assert.ok(m.icons.some((i) => i.purpose === 'maskable'));
  for (const i of m.icons) { const f = path.join(PUB, i.src); assert.ok(fs.existsSync(f), i.src); assert.equal(fs.readFileSync(f).subarray(1, 4).toString(), 'PNG'); }
  assert.ok(fs.existsSync(path.join(PUB, 'icons/apple-touch-icon.png')));
  const html = fs.readFileSync('client/index.html', 'utf8');
  assert.match(html, /<link rel="manifest" href="\/manifest\.webmanifest"/); assert.match(html, /rel="apple-touch-icon"/); assert.match(html, /apple-mobile-web-app-capable/);
});

test('service worker: push + click only; never intercepts fetches or caches pages; acks only the nonce it was sent', () => {
  const sw = fs.readFileSync(path.join(PUB, 'sw.js'), 'utf8');
  assert.match(sw, /addEventListener\('push'/); assert.match(sw, /addEventListener\('notificationclick'/);
  assert.doesNotMatch(sw, /addEventListener\('fetch'/, 'no fetch handler: it can never serve a stale deploy');
  assert.doesNotMatch(sw, /cache\.(add|addAll)\(/);
  assert.match(sw, /d\.ack/); assert.match(sw, /\/api\/push\/ack/); assert.match(sw, /startsWith\('\/'\)/, 'notification links stay on this site');
});

test('server serves the worker and manifest with no-cache so a new worker is picked up promptly', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-pwa-'));
  const site = path.join(dir, 'site'); fs.cpSync(PUB, site, { recursive: true, filter: (f) => !f.includes('/calhoun') && !/\/(barn|bugcenter|credits|dealer|doom|elhalo|fawn|nanosaur|scum|avatar-model)(\/|$)/.test(f) }); fs.writeFileSync(path.join(site, 'index.html'), '<!doctype html><title>x</title>');
  const { app, shutdown } = createApp({ dataDir: dir, staticDir: site, env: {} });
  const server = app.listen(0); await new Promise((r) => server.once('listening', r));
  t.after(() => { server.close(); shutdown(); fs.rmSync(dir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}`;
  for (const f of ['/sw.js', '/manifest.webmanifest']) { const r = await fetch(base + f); assert.equal(r.status, 200, f); assert.equal(r.headers.get('cache-control'), 'no-cache', f); }
  assert.match((await fetch(base + '/sw.js')).headers.get('content-type'), /javascript/);
  assert.match((await fetch(base + '/icons/icon-192.png')).headers.get('cache-control'), /max-age/);
});
