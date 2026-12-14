// e2e + screenshots for Thorax Throwdown's guest fighters (Ratjar, The Foreman, Nosferstu, Heeshee Mazode, Pit Boss
// Guntrad, Zero Suit Guntrad) on a landscape phone (844x390): each is on the select screen under its full name, fights
// a CPU, shows its full name unclipped in the HUD, and is drawn (art loaded, the right model or picture). A throwaway
// in-process server (temp data, DEV_LOGIN, no Slack) and a made-up player, Rosa. Screenshots are PRIVATE (the default
// folder is outside the repo) and are never posted anywhere.
// Run: npm run build && node scripts/e2e-throwdown-guests.mjs   (OUT=/some/dir, ONLY=ratjar,nosferstu)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR || '/workspace/pw/package.json')('playwright-core');
const OUT = process.env.OUT || '/workspace/bug-brawl/shots-v5';
fs.mkdirSync(OUT, { recursive: true });
const GUESTS = { ratjar: 'Ratjar', 'the-foreman': 'The Foreman', nosferstu: 'Nosferstu', 'heeshee-mazode': 'Heeshee Mazode', 'pit-boss-guntrad': 'Pit Boss Guntrad', 'zero-suit-guntrad': 'Zero Suit Guntrad', 'geoffs-kindle': "Geoff's Kindle" };
const only = (process.env.ONLY || '').split(',').filter(Boolean);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-throwdown-g-'));
const { app, service, shutdown } = createApp({ dataDir: dir, staticDir: path.join(ROOT, 'dist'), env: { ...process.env, DEV_LOGIN: '1', SLACK_BOT_TOKEN: '', BICHOS_TICK_MS: '0', COLONIA_TICK_MS: '0' }, marketSources: {}, snapshots: false });
const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
const B = `http://127.0.0.1:${server.address().port}`;
const fails = [];
const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails.push(msg); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const r = await fetch(B + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Rosa', email: `rosa${Date.now()}@example.com` }) });
const ck = (r.headers.get('set-cookie') || '').split(';')[0]; const [cn, sid] = ck.split('='); const { id } = await r.json();
await fetch(B + '/api/me/avatar', { method: 'POST', headers: { cookie: ck, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'gen', seed: 'Rosa' }) });
service.barn.adopt(id, { wildId: 'w-ro-0', battleId: 'b-ro-0', species: 'lamprima', level: 9 });
const bank0 = Object.values(service.store.players).map((p) => p.bankroll).join();

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
await ctx.addCookies([{ name: cn, value: sid, url: B }]);
await ctx.addInitScript(() => { try { localStorage.setItem('tt.debug', '1'); localStorage.setItem('tt.quality', 'medium'); localStorage.setItem('tt.mute', '1'); localStorage.removeItem('tt.prefs'); } catch {} });
const p = await ctx.newPage();
p.on('pageerror', (e) => check(false, `page error: ${e.message}`));

for (const [sp, name] of Object.entries(GUESTS)) {
  if (only.length && !only.includes(sp)) continue;
  await p.goto(B + '/throwdown');
  await p.waitForSelector('[data-test=tt-title]');
  await p.click('[data-test=tt-play]');
  await p.waitForSelector('[data-test=tt-select]');
  await p.click('[data-test=tt-tab-all]');
  const tile = p.locator('[data-test=tt-tile]', { hasText: name }).first();
  check(await tile.count() === 1 && (await tile.textContent()).includes(name), `${name}: on the select screen under the full name`);
  await tile.scrollIntoViewIfNeeded(); await tile.click();
  await p.waitForFunction(() => document.querySelectorAll('.tt-thumb-wait').length === 0, null, { timeout: 30000 }).catch(() => {});
  await wait(900);
  const prev = await p.locator('[data-test=tt-preview]').textContent();
  check(prev.includes(name), `${name}: the preview names them in full`);
  await p.screenshot({ path: `${OUT}/phone-844x390-select-${sp}.png` });
  await p.click('[data-test=tt-pick-cpu]');
  await p.locator('[data-test=tt-tile]', { hasText: /Lamprima|Stag/i }).first().click().catch(() => {});
  await p.click('[data-test=tt-fight]');
  await p.waitForSelector('[data-test=tt-match]');
  await p.waitForSelector('[data-test=tt-count]', { state: 'detached', timeout: 60000 });
  check(await p.evaluate((s) => window.__tt.world.fighters[0].spec.sp === s, sp), `${name}: P1 in the match`);
  await p.waitForFunction(() => window.__tt.scene.F[0].g.userData.sprite?.art().ok, null, { timeout: 15000 }).catch(() => {});
  check(await p.evaluate(() => !!window.__tt.scene.F[0].g.userData.sprite?.art().ok), `${name}: art loaded`);
  const hud = await p.evaluate(() => { const el = document.querySelector('.tt-card-name'); return { t: el.textContent, clip: el.scrollWidth > el.clientWidth, r: el.getBoundingClientRect().right, W: innerWidth }; });
  check(hud.t === name && !hud.clip && hud.r <= hud.W, `${name}: HUD shows "${hud.t}" unclipped`);
  // a moment of fighting, then a frozen frame mid-signature for the screenshot
  await wait(1500);
  await p.evaluate(() => { const w = window.__tt.world, [a, b] = w.fighters; Object.assign(a, { x: -1.4, y: 0, vx: 0, vy: 0, face: 1 }); Object.assign(b, { x: 1.2, y: 0, vx: 0, vy: 0 }); });
  await wait(300);
  await p.screenshot({ path: `${OUT}/phone-844x390-match-${sp}.png` });
}
check(Object.values(service.store.players).map((p) => p.bankroll).join() === bank0, 'no money moved');
await browser.close();
shutdown?.(); server.closeAllConnections?.(); server.close(); fs.rmSync(dir, { recursive: true, force: true });
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall ok');
process.exit(fails.length ? 1 : 0);
