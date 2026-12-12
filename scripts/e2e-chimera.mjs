// The Chimera Pickaxe in a real browser, with a throwaway dev account (no real players): purple acid on a Heeshee shift
// fuses the partner into the pick (fusion screen, no WPM lock), the office and HUD show it, and the living pick draws
// cleanly on desktop and in phone portrait with every HUD control still reachable.
//   npm run build && PLAYWRIGHT_DIR=/path/with/playwright-core OUT=dir node scripts/e2e-chimera.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createRequire } from 'node:module';

const req = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, 'x.js') : import.meta.url);
const { chromium } = req('playwright-core');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = process.env.OUT;
const PORT = 4590 + Math.floor(Math.random() * 30), B = `http://localhost:${PORT}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-chimera-'));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, DEV_LOGIN: '1', MINE_TEST_TIER: '2', SLACK_BOT_TOKEN: '' }, stdio: ['ignore', 'ignore', 'inherit'] });
const fails = []; const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails.push(msg); };
const shot = async (p, name) => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await p.screenshot({ path: path.join(OUT, `${name}.png`) }); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function login(name, email) {
  const r = await fetch(B + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const post = (u, body) => fetch(B + u, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) }).then((x) => x.json()).catch(() => ({}));
  const get = (u) => fetch(B + u, { headers: { cookie } }).then((x) => x.json()).catch(() => ({}));
  await post('/api/dev/horror', { on: false }); await post('/api/dev/steeze', { on: false });
  return { cookie, sid: cookie.split('=')[1], post, get };
}
async function open(browser, me, [w, h], mobile) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: mobile, hasTouch: mobile, deviceScaleFactor: mobile ? 2 : 1 });
  await ctx.addCookies([{ name: 'bba_sid', value: me.sid, url: B }]);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.goto(`${B}/mines`); await p.waitForSelector('[data-test=mine-clock-in]');
  return p;
}
const clockIn = async (p) => { await p.click('[data-test=mine-clock-in]'); await p.waitForSelector('.m-canvas'); await p.waitForFunction(() => !!window.__acidMine); await wait(1200); };
const REACH = `(() => {
  const out = [], vw = innerWidth, vh = innerHeight;
  for (const sel of ['[data-test=map-button]', '[data-test=mine-turn-l]', '[data-test=mine-turn-r]', '[data-test=swing]', '[data-test=chimera-chip]']) for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el); if (cs.display === 'none' || r.width < 2) continue;
    const hit = document.elementFromPoint(Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), Math.min(vh - 1, Math.max(0, r.top + r.height / 2)));
    const inside = r.left >= -1 && r.top >= -1 && r.right <= vw + 1 && r.bottom <= vh + 1;
    if (!inside || !(hit === el || el.contains(hit))) out.push(sel + (inside ? ' covered by ' + (hit?.className || hit?.tagName) : ' off screen'));
  }
  if (document.documentElement.scrollWidth > vw + 1) out.push('page scrolls sideways');
  return out;
})()`;
const pick = (p) => p.evaluate(() => { const h = window.__acidMine?.hands; return { chimera: !!h?.chimera, speed: h?.speed, parts: h?.chimera?.group?.children?.length || 0 }; });

let browser;
try {
  for (let i = 0; i < 60; i++) { try { await fetch(B + '/'); break; } catch { if (i === 59) throw new Error('server did not start'); await wait(200); } }
  const me = await login('Chimera Tester', 'chimera-tester@example.com');
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

  // 1. Purple acid on a Heeshee shift: the partner joins the pick, no WPM test, and the fusion screen shows.
  await me.post('/api/dev/heeshee', { on: true, bug: true });
  const set = await me.post('/api/dev/chimera', { purpleMs: 1500 });
  check(set.purpleMs === 1500 && !set.chimera, 'dev account has a due partner and no pick yet');
  const d = await open(browser, me, [1280, 800], false);
  await shot(d, 'desktop-1-office-before');
  await clockIn(d);
  const fusedEl = await d.waitForSelector('[data-test=chimera-fused]', { timeout: 30000 }).catch(() => null);
  check(!!fusedEl, 'purple acid on a Heeshee shift ends on the fusion screen');
  await wait(600); await shot(d, 'desktop-2-fusion-screen');
  const fore = await me.get('/api/mines/foreman');
  check(!fore.pending, `no WPM lock after the fusion (${JSON.stringify(fore.pending || null)})`);
  const barn = await me.get('/api/barn');
  check(!!barn.chimera?.name && !(barn.stable?.bugs || []).some((b) => b.name === barn.chimera.name), `barn: ${barn.chimera?.name} is in the pick, not in the barn`);
  await me.post('/api/dev/heeshee', { on: false, bug: true }); await me.post('/api/dev/chimera', { purpleMs: 0 });

  // 2. The office and the HUD carry it; the living pick draws at 3×.
  await d.click('[data-test=chimera-back]'); await d.waitForSelector('[data-test=mine-chimera]', { timeout: 8000 }).catch(() => null);
  check(await d.isVisible('[data-test=mine-chimera]'), 'the shift office shows the Chimera line');
  await shot(d, 'desktop-3-office-chimera');
  await clockIn(d);
  check(await d.isVisible('[data-test=chimera-chip]'), 'desktop HUD shows the Chimera chip');
  const pk = await pick(d); check(pk.chimera && pk.speed === 3 && pk.parts > 10, `desktop pick is the living chimera ${JSON.stringify(pk)}`);
  await shot(d, 'desktop-4-pick-idle');
  await d.evaluate(() => { window.__acidMine.mining = true; }); await wait(450); await shot(d, 'desktop-5-pick-swinging');
  await d.evaluate(() => { window.__acidMine.mining = false; });
  const dStuck = await d.evaluate(REACH); check(dStuck.length === 0, `desktop HUD reachable ${JSON.stringify(dStuck)}`);
  check(d.errs.length === 0, `desktop: no page errors ${d.errs.join(' | ')}`);
  await d.context().close();

  // 3. Phone portrait: chip on screen, nothing covered, nothing scrolls sideways.
  for (const [w, h] of [[390, 844], [375, 667]]) {
    const p = await open(browser, me, [w, h], true);
    await shot(p, `phone-${w}x${h}-1-office`);
    await clockIn(p);
    const pp = await pick(p); check(pp.chimera && pp.speed === 3, `${w}×${h} pick is the living chimera`);
    await shot(p, `phone-${w}x${h}-2-pick`);
    await p.evaluate(() => { window.__acidMine.mining = true; }); await wait(450); await shot(p, `phone-${w}x${h}-3-swinging`);
    await p.evaluate(() => { window.__acidMine.mining = false; });
    const stuck = await p.evaluate(REACH); check(stuck.length === 0, `${w}×${h} portrait HUD reachable and clean ${JSON.stringify(stuck)}`);
    check(p.errs.length === 0, `${w}×${h}: no page errors ${p.errs.join(' | ')}`);
    await p.context().close();
  }
} catch (e) { check(false, 'crashed: ' + (e.stack || e.message)); }
finally {
  await browser?.close(); srv.kill(); fs.rmSync(dir, { recursive: true, force: true });
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nall ok'); process.exit(fails.length ? 1 : 0);
}
