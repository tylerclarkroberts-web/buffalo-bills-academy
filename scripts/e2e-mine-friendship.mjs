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
import { changeGuide } from '../server/valley/guideSwap.js';
import { earnShaft, guideTrips } from '../test/support/shaft.js';

const { PLAYWRIGHT_DIR, CHROME_PATH, OUT } = process.env;
const { chromium } = createRequire(PLAYWRIGHT_DIR ? path.resolve(PLAYWRIGHT_DIR, 'index.js') : import.meta.url)('playwright-core');
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  ...(CHROME_PATH ? { executablePath: CHROME_PATH } : { channel: 'chrome' }),
  args: ['--enable-unsafe-swiftshader'],
});

async function check(width, height, noGags = false, lifetime = false, betrayed = false) {
  const touch = width < 900;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mine-friendship-'));
  const { app, service, shutdown } = createApp({
    dataDir, staticDir: path.resolve('dist'), devLogin: true, snapshots: false, marketSources: {}, env: { SHAFT_13_OPEN: 'public', EVENT_THEME: 'off' },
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
    assert.ok((await ctx.request.post('/api/me/avatar', { data:{ kind:'gen', seed:'Lin' } })).ok());
    const original = !touch && service.barn.adopt(id, { species: 'sagra', name: 'Pip', level: 10, wildId: 'home', battleId: 'home' });
    const bug = service.barn.adopt(id, { species: 'lamprima', name: 'Juniper', level: 10, wildId: 'test', battleId: 'test' });
    if (lifetime) {
      guideTrips(service.barn, id, idOf(bug));
      service.barn.refuseShaft(id, { scout:idOf(bug), token:service.barn.shaftOffering(id).token });
    }
    if (original) changeGuide(service.barn, id, { partner: idOf(original), bug: idOf(bug) });
    const unlocked = width === 740 || noGags;
    if (betrayed) {
      const { barn } = service;
      const scout = idOf(barn.adopt(id, { species: 'sagra', level: 10, wildId: 'saved', battleId: 'saved' }));
      guideTrips(barn, id, scout);
      const { token } = barn.shaftOffering(id);
      barn.refuseShaft(id, { token, scout });
      barn.offerShaft(id, { token, scout, bugs: [scout] });
    } else if (unlocked) earnShaft(service.barn, id);
    if (noGags) service.shop.inv(id).noGags = true;
    await ctx.route('**/api/fawn', route => route.fulfill({ json: { available: false } }));
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    if (lifetime || unlocked) {
      await page.goto('/barn');
      const gifts = page.locator('[data-test=barn-gifts]');
      const summary = gifts.locator('summary');
      await summary.waitFor({ timeout: 12000 });
      assert.match(await summary.innerText(), original ? /Lifetime Partner/ : /Gifts from/);
      assert.equal(await summary.locator('svg').count(), 5);
      if (touch) await summary.tap(); else await summary.press('Enter');
      assert.match(await gifts.innerText(), /Little blue stone/);
      if (original) assert.match(await gifts.innerText(), /20%.*1 in 5.*20%/);
      if (OUT) {
        await gifts.scrollIntoViewIfNeeded();
        await page.screenshot({ path:path.join(OUT, 'barn-gifts-' + viewport.width + '.png') });
      }
    }
    if (unlocked) {
      await Promise.all([
        page.waitForResponse(r => r.url().endsWith('/api/shop') && r.ok()),
        page.goto('/barn'),
      ]);
      const feed = page.locator('[data-test=act-feed]:enabled');
      await feed.waitFor({ timeout: 12000 });
      // Force the same roll in each branch. Only betrayal should cause hesitation.
      await page.evaluate(() => { Math.random = () => .01; });
      await feed.tap();
      const message = page.locator('.barn-msg');
      await message.filter({hasText:betrayed && !noGags ? /Juniper waits for you to let go/ : /Juniper tucks in/}).waitFor({ timeout: 5000 });
      if (OUT && betrayed && !noGags) {
        await message.scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(OUT, 'wary-care.png') });
      }
      await page.locator('[data-test=act-play]:enabled').tap();
      if (noGags || betrayed) await message.filter({hasText:/Juniper explores the twig/}).waitFor({ timeout: 5000 });
      else await page.locator('[data-test=barn-thought][data-action=play]').waitFor({ timeout: 5000 });
    }
    await page.goto('/mines');
    if (touch && !unlocked) await page.evaluate(([miner, scout]) => {
      localStorage.setItem('acidMine.returnLine.' + miner, JSON.stringify([scout]));
    }, [id, idOf(bug)]);
    const start = page.locator('[data-test=mine-clock-in]');
    const [kit, shift] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith('/api/shop') && r.ok()),
      page.waitForResponse(r => r.url().endsWith('/api/mines/start') && r.ok()),
      touch ? start.tap() : start.click(),
    ]);
    await page.waitForFunction(() => !!window.__acidMine?.bugGuide);
    assert.equal((await kit.json()).noGags, noGags);
    const guide = (await shift.json()).bug;
    assert.equal(guide.id, idOf(bug));
    assert.equal(!!guide.remembersShaft, unlocked);
    assert.equal(guide.shaftMood, betrayed ? 'cold' : lifetime ? 'warm' : undefined);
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
    const wary = (await note.getAttribute('data-wary')) === 'true';
    if (wary) {
      assert.ok(betrayed);
      assert.match(text, /out of reach|boots|edge|fire|behind|wall|lift|steps back/);
    }
    assert.equal(await note.locator('svg').isVisible(), !wary);
    assert.equal(/two taps|taps the rail twice/i.test(text), touch && !unlocked);
    if (lifetime) {
      assert.equal(guide.lifetimePartner, true);
      assert.deepEqual(Object.keys(guide.guards).sort(), ['heeshee','tamperer']);
    } else if (!touch) assert.match(text, /claw on your boot/);
    assert.ok(await note.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const controls = document.querySelectorAll('.m-tools button, .m-pad, .m-swing, .m-ticker');
      const clear = [...controls].every(control => {
        const box = control.getBoundingClientRect();
        return !box.width || r.right <= box.left || r.left >= box.right || r.bottom <= box.top || r.top >= box.bottom;
      });
      return clear && r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && getComputedStyle(el).pointerEvents === 'none';
    }), 'the caption must leave controls and the ticker clear');
    // Step out of range of the surface lift before turning around. Its
    // action prompt should still take priority when facing it at spawn.
    const fixed = await note.boundingBox();
    const { heading, startX } = await page.evaluate(() => {
      const s = window.__acidMine, startX = s.pos.x;
      // Clear the lift but stay below the first guide incident at 1.25.
      s.pos.x += 1.15; // training shaft runs due east
      return { heading:s.yaw, startX };
    });
    for (const angle of [.25, Math.PI]) {
      await page.evaluate(yaw => { window.__acidMine.yaw = yaw; }, heading + angle);
      await page.waitForTimeout(350);
      assert.deepEqual(await note.boundingBox(), fixed, 'turning must not move or dismiss the caption');
      assert.equal(await note.innerText(), text);
    }
    await page.evaluate(({heading, startX}) => {
      const s = window.__acidMine;
      s.yaw = heading;
      s.pos.x = startX;
    }, {heading, startX});
    await page.waitForTimeout(150);
    if (touch && !wary) assert.equal(await note.locator('svg').evaluate(el => getComputedStyle(el).animationName), 'none');
    if (OUT) await page.screenshot({ path: path.join(OUT, 'friendship-' + viewport.width + '.png') });
    if (unlocked && !betrayed) {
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
  await check(1200, 720, false, true);
  await check(320, 568);
  await check(390, 780);
  await check(740, 360);
  await check(740, 360, false, false, true);
  await check(390, 780, true, false, true);
  console.log('Guide friendship, rescue and offering memories, and menu suppression passed on desktop and touch.');
} finally { await browser.close(); }
