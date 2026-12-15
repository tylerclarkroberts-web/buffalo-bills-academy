// Run against a fresh build. PLAYWRIGHT_DIR may point to an external playwright-core.
// OUT optionally captures desktop and reduced-motion phone stills.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { idOf } from '../server/barn.js';
import { earnShaft } from '../test/support/shaft.js';

const { PLAYWRIGHT_DIR, CHROME_PATH, OUT } = process.env;
const { chromium } = createRequire(PLAYWRIGHT_DIR ? path.resolve(PLAYWRIGHT_DIR, 'index.js') : import.meta.url)('playwright-core');
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  ...(CHROME_PATH ? { executablePath: CHROME_PATH } : { channel: 'chrome' }),
  args: ['--enable-unsafe-swiftshader'],
});

async function check(width, height, noGags = false) {
  const touch = width < 900;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mine-friendship-'));
  const { app, service, shutdown } = createApp({
    dataDir, staticDir: path.resolve('dist'), devLogin: true, snapshots: false, marketSources: {}, env: { EVENT_THEME: 'off' },
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseURL = 'http://127.0.0.1:' + server.address().port;
  const viewport = { width, height };
  const ctx = await browser.newContext({ baseURL, viewport, hasTouch: touch, isMobile: touch, reducedMotion: touch ? 'reduce' : 'no-preference' });
  try {
    const login = await ctx.request.post('/auth/dev', { data: { name: 'Lin', email: 'lin@shaft.test' } });
    assert.ok(login.ok());
    const { id } = await login.json();
    const bug = service.barn.adopt(id, { species: 'lamprima', name: 'Juniper', level: 10, wildId: 'test', battleId: 'test' });
    const unlocked = width === 740;
    if (unlocked) earnShaft(service.barn, id);
    if (noGags) service.shop.inv(id).noGags = true;
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto('/mines');
    if (touch && !unlocked) await page.evaluate(([miner, scout]) => {
      localStorage.setItem('acidMine.returnLine.' + miner, JSON.stringify([scout]));
    }, [id, idOf(bug)]);
    const start = page.locator('[data-test=mine-clock-in]');
    const [kit] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith('/api/shop') && r.ok()),
      touch ? start.tap() : start.click(),
    ]);
    await page.waitForFunction(() => !!window.__acidMine?.bugGuide);
    assert.equal((await kit.json()).noGags, noGags);
    const note = page.locator('[data-test=bug-friendship]');
    const hearts = page.locator('[data-test=bug-hearts]');
    if (noGags) {
      await page.locator('[data-test=bug-btn]').waitFor();
      assert.equal(await note.count() + await hearts.count(), 0);
      assert.deepEqual(errors, []);
      return;
    }
    // Frame the real guide one pace down the opening tunnel, at heel.
    await page.evaluate(() => {
      const s = window.__acidMine, { x, y } = s.maze.start;
      const [dx, dy] = [[1, 0], [0, 1], [-1, 0], [0, -1]].find(([a, b]) => s.maze.grid[y + b]?.[x + a] === 0);
      s.yaw = Math.atan2(-dx, -dy);
      s.bugGuide.order('come');
      s.bugGuide.x = (x + dx) * 2.2;
      s.bugGuide.z = (y + dy) * 2.2;
    });
    await note.waitFor({ timeout: 12000 });
    const text = await note.innerText();
    assert.match(text, /Juniper/);
    assert.equal(/two taps|taps the rail twice/i.test(text), touch && !unlocked);
    if (!touch) assert.match(text, /claw on your boot/);
    assert.ok(await note.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const map = document.querySelector('[data-test=map-button]').getBoundingClientRect();
      const clear = r.right <= map.left || r.left >= map.right || r.bottom <= map.top || r.top >= map.bottom;
      return clear && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && getComputedStyle(el).pointerEvents === 'none';
    }));
    if (touch) assert.equal(await note.locator('svg').evaluate(el => getComputedStyle(el).animationName), 'none');
    if (OUT) await page.screenshot({ path: path.join(OUT, 'friendship-' + viewport.width + '.png') });
    if (unlocked) {
      // The first training pool is two tiles straight ahead. Let the guide
      // wait there, then bring it back to the same spot at our boot.
      await note.waitFor({ state: 'hidden' });
      await page.evaluate(() => {
        const guide = window.__acidMine.bugGuide;
        guide.order('acid');
        guide.x = guide.pool.x * 2.2;
        guide.z = guide.pool.y * 2.2;
      });
      await page.waitForFunction(() => window.__acidMine.bugGuide.waiting && window.__acidMine.bugGuide.mode === 'acid');
      await page.waitForTimeout(3300);
      await page.evaluate(() => {
        const s = window.__acidMine;
        s.bugGuide.order('come');
        s.bugGuide.x = s.pos.x + 2.2;
      });
      await hearts.waitFor({ timeout: 5000 });
      assert.equal(await hearts.getAttribute('data-emote'), 'reunion');
      assert.equal(await hearts.locator('svg').evaluate(el => getComputedStyle(el).animationName), 'none');
      if (OUT) await page.screenshot({ path: path.join(OUT, 'friendship-reunion.png') });
    }
    if (touch) await page.locator('[data-test=bug-btn]').tap();
    else await page.keyboard.press('v');
    await page.locator('[data-test=bug-orders]').waitFor();
    await note.waitFor({ state: 'hidden', timeout: 1000 });
    await hearts.waitFor({ state: 'hidden', timeout: 1000 });
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
    shutdown();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

try {
  await check(1200, 720);
  await check(390, 780);
  await check(740, 360);
  await check(390, 780, true);
  console.log('Guide friendship, rescue memory and menu suppression passed on desktop and touch.');
} finally { await browser.close(); }
