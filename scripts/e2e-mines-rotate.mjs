// Acid Mines on a phone that turns: portrait -> landscape -> portrait must leave the 3D view (tunnel and pick) with the
// screen's own proportions, and no button may end up off-screen or under something else in portrait. Also checks the
// entry briefing and the wild-bug prompt on short phones (iPhone SE and iPhones with Safari's bars showing).
//   npm run build && PLAYWRIGHT_DIR=/path/with/playwright-core OUT=dir node scripts/e2e-mines-rotate.mjs
// The rotation is run twice: once as Playwright does it (the layout is already new when `resize` fires) and once the
// way iOS Safari can report it (`resize` fires while the canvas still has the old box; the new one lands later).
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createRequire } from 'node:module';

const req = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, 'x.js') : import.meta.url);
const { chromium } = req('playwright-core');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = process.env.OUT;
const PORT = 4560 + Math.floor(Math.random() * 30), B = `http://localhost:${PORT}`;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-mines-rotate-'));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, DEV_LOGIN: '1', MINE_TEST_TIER: '2', SLACK_BOT_TOKEN: '' }, stdio: ['ignore', 'ignore', 'inherit'] });
const fails = []; const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails.push(msg); };
const shot = async (p, name) => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await p.screenshot({ path: path.join(OUT, `${name}.png`) }); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 4000, every = 100) => { const t = Date.now(); let v; while (Date.now() - t < ms) { v = await fn(); if (v) return v; await wait(every); } return v; };

async function login(name, email) {
  const r = await fetch(B + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const post = (u, body) => fetch(B + u, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) }).then((x) => x.json()).catch(() => ({}));
  await post('/api/dev/horror', { on: false }); await post('/api/dev/steeze', { on: false }); await post('/api/dev/heeshee', { on: false, bug: true });
  return { cookie, sid: cookie.split('=')[1] };
}
async function open(browser, me, [w, h]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await ctx.addCookies([{ name: 'bba_sid', value: me.sid, url: B }]);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.goto(`${B}/mines`);
  return p;
}
const clockIn = async (p) => { await p.click('[data-test=mine-clock-in]'); await p.waitForSelector('.m-canvas'); await p.waitForFunction(() => !!window.__acidMine); await wait(900); };

/** How the 3D view is sized right now: the box on screen, the drawing buffer, the camera, and the pick's own target. */
const view = (p) => p.evaluate(() => {
  const c = document.querySelector('.m-canvas'), s = window.__acidMine, sz = s.renderer.getSize({ set(x, y) { this.x = x; this.y = y; return this; } });
  return { css: [c.clientWidth, c.clientHeight], buf: [c.width, c.height], cam: s.camera.aspect, handCam: s.hands?.camera.aspect, inner: [innerWidth, innerHeight], pick: sz.x / sz.y };
});
const squish = (v) => Math.abs((v.buf[0] / v.buf[1]) / (v.css[0] / v.css[1]) - 1); // 0 = the buffer has the box's own shape
const matches = (v) => squish(v) < 0.02 && Math.abs(v.cam / (v.css[0] / v.css[1]) - 1) < 0.005 && (v.handCam == null || Math.abs(v.handCam / (v.css[0] / v.css[1]) - 1) < 0.005) && v.css[0] === v.inner[0] && v.css[1] === v.inner[1];
const fmt = (v) => `box ${v.css.join('×')} buffer ${v.buf.join('×')} camera ${v.cam.toFixed(3)} (box ${(v.css[0] / v.css[1]).toFixed(3)})`;

/** Every HUD control a miner needs, on screen and not under anything. */
const REACH = `(() => {
  const out = [], vw = innerWidth, vh = innerHeight;
  const want = ['[data-test=map-button]', '[data-test=dance-btn]', '.m-hud.tr .m-link:not([data-test])', '[data-test=mine-turn-l]', '[data-test=mine-turn-r]', '[data-test=swing]', '[data-test=mine-tilt] button'];
  for (const sel of want) for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect(), cs = getComputedStyle(el); if (cs.display === 'none' || r.width < 2) continue;
    const hit = document.elementFromPoint(Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), Math.min(vh - 1, Math.max(0, r.top + r.height / 2)));
    const inside = r.left >= -1 && r.top >= -1 && r.right <= vw + 1 && r.bottom <= vh + 1;
    if (!inside || !(hit === el || el.contains(hit))) out.push(sel + (inside ? ' covered by ' + (hit?.className || hit?.tagName) : ' off screen'));
  }
  return out;
})()`;

const PHONES = [[390, 844], [390, 664], [375, 667], [375, 553]]; // iPhone 15 / with Safari bars / SE / SE with bars

let browser;
try {
  for (let i = 0; i < 60; i++) { try { await fetch(B + '/'); break; } catch { if (i === 59) throw new Error('server did not start'); await wait(200); } }
  const me = await login('Rotator', 'rotator@example.com');
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

  // 1. The 3D view keeps the screen's shape in every phone size, through a turn there and back.
  for (const [w, h] of PHONES) {
    const p = await open(browser, me, [w, h]); await clockIn(p);
    let v = await view(p);
    check(matches(v), `${w}×${h} portrait at clock-in: ${fmt(v)}`);
    await shot(p, `${w}x${h}-1-portrait`);
    await p.setViewportSize({ width: h, height: w }); await until(async () => matches(await view(p)), 3000);
    v = await view(p); check(matches(v), `${w}×${h} turned to landscape: ${fmt(v)}`); await shot(p, `${w}x${h}-2-landscape`);
    await p.setViewportSize({ width: w, height: h }); await until(async () => matches(await view(p)), 3000);
    v = await view(p); check(matches(v), `${w}×${h} back to portrait: ${fmt(v)}`); await shot(p, `${w}x${h}-3-portrait-again`);
    const stuck = await p.evaluate(REACH); check(stuck.length === 0, `${w}×${h} portrait after turning: every HUD control reachable ${JSON.stringify(stuck)}`);
    check(p.errs.length === 0, `${w}×${h}: no page errors ${p.errs.join(' | ')}`);
    await p.context().close();
  }

  // 2. iOS Safari order: `resize` fires while the box is still the old one, and the real size lands a moment later.
  {
    const p = await open(browser, me, [390, 844]); await clockIn(p);
    await p.evaluate(() => { // the stale moment: the canvas is still the landscape box when the events go out
      const c = document.querySelector('.m-canvas'); c.style.width = '844px'; c.style.height = '390px'; c.style.inset = 'auto';
      window.dispatchEvent(new Event('resize')); window.dispatchEvent(new Event('orientationchange'));
    });
    await wait(150);
    const stale = await view(p); check(stale.css[0] === 844, `stale moment set up (${fmt(stale)})`);
    await p.evaluate(() => { const c = document.querySelector('.m-canvas'); c.style.width = ''; c.style.height = ''; c.style.inset = ''; }); // layout settles; no event is sent for it
    const ok = await until(async () => matches(await view(p)), 2500);
    const v = await view(p); check(!!ok, `layout settling after a stale resize is picked up with no further event: ${fmt(v)}`);
    await shot(p, 'ios-order-portrait');
    await p.context().close();
  }

  // 3. A wild bug's question on a short phone: the whole card is on screen and LEAVE IT can be tapped.
  for (const [w, h] of [[390, 664], [375, 553]]) {
    const p = await open(browser, me, [w, h]); await clockIn(p); await wait(1200);
    const target = await p.evaluate(() => [...window.__acidMine.wilds.values()].filter((x) => !['steeze', 'dryococelus'].includes(x.species)).map((x) => ({ x: x.x, y: x.y }))[0]);
    if (!target) { check(false, `${w}×${h}: a wild bug to meet`); await p.context().close(); continue; }
    await p.evaluate((tg) => { const m = window.__acidMine, g = m.maze.grid, T = 2.2; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = Math.round(tg.x + dx), y = Math.round(tg.y + dy); if (g[y]?.[x] === 0) { m.pos.set((tg.x + dx * 0.7) * T, (tg.y + dy * 0.7) * T); m.yaw = Math.atan2(-(tg.x * T - m.pos.x), -(tg.y * T - m.pos.y)); break; } } }, target);
    const up = await p.waitForSelector('[data-test=wild-prompt]', { timeout: 6000 }).catch(() => null);
    check(!!up, `${w}×${h}: the wild bug's question opens`);
    if (up) {
      const r = await p.evaluate(() => { const b = document.querySelector('[data-test=wild-prompt]').getBoundingClientRect(), l = document.querySelector('[data-test=wild-leave]'); l.scrollIntoView({ block: 'nearest' }); const lb = l.getBoundingClientRect(); const hit = document.elementFromPoint(lb.left + lb.width / 2, lb.top + lb.height / 2); return { top: Math.round(b.top), bottom: Math.round(b.bottom), vh: innerHeight, leaveBottom: Math.round(lb.bottom), leaveHit: l === hit || l.contains(hit), at: [lb.left + lb.width / 2, lb.top + lb.height / 2] }; });
      check(r.top >= 0 && r.bottom <= r.vh, `${w}×${h}: the question sits inside the screen (${r.top}…${r.bottom} of ${r.vh})`);
      check(r.leaveHit && r.leaveBottom <= r.vh, `${w}×${h}: LEAVE IT is tappable (${JSON.stringify(r)})`);
      await p.touchscreen.tap(r.at[0], r.at[1]); // a real finger, straight away (the prompt closes itself if you walk off)
      await shot(p, `${w}x${h}-wild`);
      check(await until(async () => !(await p.$('[data-test=wild-prompt]')), 2000), `${w}×${h}: tapping LEAVE IT closes it`);
    }
    await p.context().close();
  }

  // 4. The entry briefing on the shortest phone: the tab can be scrolled to its last line (the General Store link).
  {
    const p = await open(browser, me, [375, 553]);
    await p.click('[data-test=mine-brief-down]'); await wait(300);
    const r = await p.evaluate(() => {
      const box = document.querySelector('.m-box.on'), cs = getComputedStyle(box), link = [...box.querySelectorAll('button, a')].pop();
      if (!link) return { link: false };
      box.scrollTop = box.scrollHeight; const lb = link.getBoundingClientRect(), bb = box.getBoundingClientRect();
      return { link: true, scrolls: /(auto|scroll)/.test(cs.overflowY), touch: cs.touchAction, inside: lb.top >= bb.top - 1 && lb.bottom <= bb.bottom + 1 && lb.bottom <= innerHeight };
    });
    check(r.link === false || (r.scrolls && r.inside && /pan-y/.test(r.touch)), `375×553: the briefing scrolls by touch to its last link ${JSON.stringify(r)}`);
    await shot(p, '375x553-briefing-bottom');
    await p.context().close();
  }
} catch (e) { console.error(e); fails.push(String(e)); }
finally { await browser?.close(); srv.kill(); }
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall passed');
process.exit(fails.length ? 1 : 0);
