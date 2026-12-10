// e2e for the Thorax Throwdown fighter picker: the select screen opens on "All fighters" (guests first), shows every
// fighter (the 7 guests: Joe Herkimer, Ratjar, The Foreman, Nosferstu, Heeshee Mazode, Pit Boss Guntrad, Zero Suit
// Guntrad, plus every barn bug) across pages with no scrolling, each tile with its full name and a thumbnail, on a
// portrait phone (390x844), a landscape phone (844x390) and a desktop (1440x900). Then each guest is picked as P1 and
// the match is checked to start with that fighter on the HUD. Upright phones see the title and picker; only the match
// asks you to turn the phone. A throwaway in-process server (temp data, DEV_LOGIN, no Slack) and a made-up player, Rosa.
// Screenshots go to OUT (default outside the repo) and are PRIVATE: never post or commit them.
// Run: npm run build && node scripts/e2e-throwdown-picker.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';
import { FIGHTER_IDS, fighterSpec } from '../server/throwdown/engine.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR || '/workspace/pw/package.json')('playwright-core');
const OUT = process.env.OUT || '/workspace/bug-brawl/shots-picker';
fs.mkdirSync(OUT, { recursive: true });
const GUESTS = { 'joe-herkimer': 'Joe Herkimer', ratjar: 'Ratjar', 'the-foreman': 'The Foreman', nosferstu: 'Nosferstu', 'heeshee-mazode': 'Heeshee Mazode', 'pit-boss-guntrad': 'Pit Boss Guntrad', 'zero-suit-guntrad': 'Zero Suit Guntrad' };
const ALL = FIGHTER_IDS.map((id) => { const s = fighterSpec(id); return s.guest ? s.name : s.species; });
const SIZES = [
  { tag: 'phone-390x844', w: 390, h: 844, mobile: true },
  { tag: 'landscape-phone-844x390', w: 844, h: 390, mobile: true },
  { tag: 'desktop-1440x900', w: 1440, h: 900, mobile: false },
];
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-throwdown-pick-'));
const { app, service, shutdown } = createApp({ dataDir: dir, staticDir: path.join(ROOT, 'dist'), env: { ...process.env, DEV_LOGIN: '1', SLACK_BOT_TOKEN: '', BICHOS_TICK_MS: '0', COLONIA_TICK_MS: '0' }, marketSources: {} });
const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
const B = `http://127.0.0.1:${server.address().port}`;
const fails = [];
const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails.push(msg); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const r = await fetch(B + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Rosa', email: `rosa${Date.now()}@example.com` }) });
const ck = (r.headers.get('set-cookie') || '').split(';')[0]; const [cn, sid] = ck.split('='); const { id } = await r.json();
await fetch(B + '/api/me/avatar', { method: 'POST', headers: { cookie: ck, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'gen', seed: 'Rosa' }) });
service.barn.adopt(id, { wildId: 'w-ro-0', battleId: 'b-ro-0', species: 'lamprima', level: 9 }); // Rosa has a barn bug, so "Your barn" exists
const bank0 = Object.values(service.store.players).map((p) => p.bankroll).join();

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const rotShown = (p) => p.evaluate(() => { const e = document.querySelector('.tt-rotate'); return !!e && getComputedStyle(e).display !== 'none'; });
const noPageScroll = (p) => p.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1);
async function open(size) {
  const ctx = await browser.newContext({ viewport: { width: size.w, height: size.h }, isMobile: size.mobile, hasTouch: size.mobile, deviceScaleFactor: size.mobile ? 2 : 1 });
  await ctx.addCookies([{ name: cn, value: sid, url: B }]);
  await ctx.addInitScript(() => { try { localStorage.setItem('tt.debug', '1'); localStorage.setItem('tt.quality', 'low'); localStorage.setItem('tt.mute', '1'); localStorage.removeItem('tt.prefs'); } catch {} });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => check(false, `${size.tag} page error: ${e.message}`));
  return { ctx, p };
}
// every tile on the current page: name, thumbnail present, name fully shown, tile fully inside the grid
const pageTiles = (p) => p.evaluate(() => {
  const g = document.querySelector('[data-test=tt-grid]').getBoundingClientRect();
  return [...document.querySelectorAll('[data-test=tt-tile]')].map((t) => {
    const n = t.querySelector('.tt-tile-name'), r = t.getBoundingClientRect();
    return { name: n.textContent.trim(), thumb: !!t.querySelector('img.tt-thumb'), nameClipped: n.scrollWidth > n.clientWidth + 1 || n.scrollHeight > n.clientHeight + 1,
      inside: r.top >= g.top - 1 && r.bottom <= g.bottom + 1 && r.left >= g.left - 1 && r.right <= g.right + 1 };
  });
});
async function gotoPageWith(p, name) {
  for (let k = 0; k < 20; k++) {
    const tile = p.locator('[data-test=tt-tile]', { hasText: name }).filter({ has: p.locator('.tt-tile-name', { hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) });
    if (await tile.count()) return tile.first();
    if (!(await p.locator('[data-test=tt-page-next]').count())) return null;
    await p.click('[data-test=tt-page-next]'); await wait(250);
  }
  return null;
}

for (const S of SIZES) {
  const { ctx, p } = await open(S);
  await p.goto(B + '/throwdown');
  await p.waitForSelector('[data-test=tt-title]');
  await wait(1200);
  check(!(await rotShown(p)), `${S.tag} title: no turn-your-phone cover`);
  await p.click('[data-test=tt-play]');
  await p.waitForSelector('[data-test=tt-select]');
  await wait(2500);
  check(!(await rotShown(p)), `${S.tag} select: no turn-your-phone cover`);
  check((await p.getAttribute('[data-test=tt-tab-all]', 'aria-selected')) === 'true', `${S.tag} select: opens on All fighters`);
  const label = await p.locator('[data-test=tt-page-label]').textContent().catch(() => '1 / 1');
  const pages = Number(label.split('/')[1]);
  const seen = []; let bad = [];
  for (let k = 0; k < pages; k++) {
    await p.waitForFunction(() => document.querySelectorAll('.tt-thumb-wait').length === 0, null, { timeout: 30000 }).catch(() => {});
    await wait(600);
    const tiles = await pageTiles(p);
    seen.push(...tiles.map((t) => t.name));
    bad.push(...tiles.filter((t) => !t.thumb || t.nameClipped || !t.inside).map((t) => `${t.name}${t.thumb ? '' : ' (no thumb)'}${t.nameClipped ? ' (name clipped)' : ''}${t.inside ? '' : ' (off grid)'}`));
    const gridFits = await p.evaluate(() => { const g = document.querySelector('[data-test=tt-grid]'); return g.scrollHeight <= g.clientHeight + 1 && g.scrollWidth <= g.clientWidth + 1; });
    check(gridFits && (await noPageScroll(p)), `${S.tag} select page ${k + 1}/${pages}: nothing scrolls`);
    await p.screenshot({ path: `${OUT}/${S.tag}-picker-page${k + 1}.png` });
    if (k < pages - 1) { await p.click('[data-test=tt-page-next]'); await wait(400); }
  }
  check(bad.length === 0, `${S.tag} every tile has a thumbnail, its full name and sits on the grid ${bad.join(', ')}`);
  const missing = ALL.filter((n) => !seen.includes(n));
  check(missing.length === 0 && seen.length === ALL.length, `${S.tag} all ${ALL.length} fighters are on the pages (${seen.length} seen${missing.length ? `, missing ${missing.join(', ')}` : ''})`);
  const first = seen.slice(0, 7);
  check(Object.values(GUESTS).every((n) => first.includes(n)), `${S.tag} the 7 guests are on page 1`);

  // pick each guest as P1 and fight
  for (const [sp, name] of Object.entries(GUESTS)) {
    if (S.tag === 'landscape-phone-844x390' && !/guntrad/.test(sp)) continue; // the landscape phone run checks both Guntrads
    await p.goto(B + '/throwdown');
    await p.waitForSelector('[data-test=tt-title]');
    await p.click('[data-test=tt-play]');
    await p.waitForSelector('[data-test=tt-select]');
    const tile = await gotoPageWith(p, name);
    check(!!tile, `${S.tag} ${name}: found in the picker`);
    if (!tile) continue;
    await tile.click(); await wait(500);
    const prev = await p.locator('[data-test=tt-preview]').textContent();
    check(prev.includes(name), `${S.tag} ${name}: the preview names them in full`);
    if (/guntrad/.test(sp)) await p.screenshot({ path: `${OUT}/${S.tag}-picked-${sp}.png` });
    await p.click('[data-test=tt-fight]');
    if (S.tag === 'phone-390x844') {
      await wait(500);
      check(await rotShown(p), `${S.tag} match: asks to turn the phone`);
      await p.setViewportSize({ width: 844, height: 390 });
      await wait(800);
      check(!(await rotShown(p)), `${S.tag} match: turned sideways, the game shows`);
    }
    await p.waitForSelector('[data-test=tt-match]');
    await p.waitForSelector('[data-test=tt-count]', { state: 'detached', timeout: 60000 });
    check(await p.evaluate((s) => window.__tt.world.fighters[0].spec.sp === s && !window.__tt.world.fighters[0].cpu, sp), `${S.tag} ${name}: P1 in the match`);
    const hud = await p.evaluate(() => { const el = document.querySelector('.tt-card-name'); return { t: el?.textContent, clip: el ? el.scrollWidth > el.clientWidth : true }; });
    check(hud.t === name && !hud.clip, `${S.tag} ${name}: HUD shows "${hud.t}" unclipped`);
    if (/guntrad/.test(sp)) await p.screenshot({ path: `${OUT}/${S.tag}-match-${sp}.png` });
    if (S.tag === 'phone-390x844') await p.setViewportSize({ width: 390, height: 844 });
  }
  await ctx.close();
}
check(Object.values(service.store.players).map((p) => p.bankroll).join() === bank0, 'no money moved');
await browser.close();
shutdown?.(); server.closeAllConnections?.(); server.close(); fs.rmSync(dir, { recursive: true, force: true });
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall ok');
process.exit(fails.length ? 1 : 0);
