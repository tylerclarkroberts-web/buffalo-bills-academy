// Run after npm run build. PLAYWRIGHT_DIR contains playwright-core. Optional
// CHROME_PATH, OUT (screenshots), TOUCH=1 (portrait phone in reduced motion).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { createApp } from '../server/app.js';

const { PLAYWRIGHT_DIR, CHROME_PATH, OUT, TOUCH } = process.env;
const { chromium } = createRequire(PLAYWRIGHT_DIR ? path.resolve(PLAYWRIGHT_DIR, 'index.js') : import.meta.url)('playwright-core');
const mobile = TOUCH === '1';
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'early-shift-walk-'));
const { app, service, shutdown, valley } = createApp({
  dataDir, staticDir: path.resolve('dist'), devLogin: true, snapshots: false, marketSources: {},
  env: { SHAFT_13_OPEN: 'public', EVENT_THEME: 'off' },
});
const server = app.listen(0, '127.0.0.1');
valley.attach(server);
await once(server, 'listening');
const baseURL = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({
    ...(CHROME_PATH ? { executablePath: CHROME_PATH } : { channel: 'chrome' }),
    args: ['--enable-unsafe-swiftshader'],
  });
  const ctx = await browser.newContext({
    baseURL, viewport: mobile ? { width: 390, height: 780 } : { width: 1200, height: 720 },
    isMobile: mobile, hasTouch: mobile, reducedMotion: mobile ? 'reduce' : 'no-preference',
  });
  const login = await ctx.request.post('/auth/dev', { data: { name: 'Scout', email: 'scout@shaft.test' } });
  assert.ok(login.ok());
  const { id } = await login.json();
  service.barn.adopt(id, { species: 'lamprima', level: 6, wildId: 'walk', battleId: 'walk-1' });
  const avatar = await ctx.request.post('/api/me/avatar', { data: { kind: 'gen', seed: 'Scout', skinTone: '#94603e' } });
  assert.ok(avatar.ok());
  const page = await ctx.newPage(), errors = [], requests = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => requests.push(new URL(r.url()).pathname));
  const button = (id) => page.locator('[data-test=' + id + ']');
  const press = (id) => mobile ? button(id).tap() : button(id).click();
  const shot = async (name) => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: path.join(OUT, (mobile ? 'phone-' : '') + 'early-' + name + '.png') });
  };
  await page.goto('/mines');
  await press('mine-shaft-13-tab');
  await button('mine-shaft-13').waitFor();
  const spoiler = /time machine|time travel|million years|what(?:ever)? year/i;
  assert.doesNotMatch(await page.locator('[data-test=mine-brief]').textContent(), spoiler);
  await shot('office');
  await press('mine-shaft-13');
  await button('fm-done').waitFor();
  const warning = await page.locator('.fm-line').innerText();
  assert.match(warning, /timecard/i);
  assert.doesNotMatch(warning, spoiler);
  await shot('foreman');
  await press('fm-done');
  await button('shaft-walk').waitFor();
  await page.waitForTimeout(700);
  await shot('tunnel');
  const cdp = mobile ? await ctx.newCDPSession(page) : null;
  if (mobile) {
    const { x, y } = await button('shaft-walk').boundingBox();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + 30, y: y + 16 }] });
  } else await page.keyboard.down('w');
  await page.locator('.sh13-story strong').getByText('THE EARLY SHIFT').waitFor({ timeout: 125000 });
  await page.waitForTimeout(2600);
  await shot('chamber');
  await button('shaft-punch').waitFor();
  if (mobile) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  else await page.keyboard.up('w');
  assert.doesNotMatch(await page.locator('.sh13-story').innerText(), spoiler);
  assert.doesNotMatch(await page.locator('.shaft13 canvas').getAttribute('aria-label'), spoiler);
  await shot('punch');
  if (mobile) {
    await press('shaft-punch'); // lifting a thumb after walking must not punch in
    await page.waitForSelector('.ev-compass, [data-test=shaft-skip], [data-test=valley-arrival]');
    assert.ok(await page.locator('.ev-compass').isVisible(), 'reduced motion goes straight to camp');
  } else {
    await page.keyboard.press('e');
    await button('shaft-skip').waitFor();
    await button('valley-arrival').waitFor();
    assert.ok(await button('arrival-skip').isVisible());
    assert.ok(await page.locator('.ev-compass').isHidden(), 'the HUD waits for the arrival');
    if (OUT) {
      await page.waitForTimeout(1800);
      await shot('landing');
      await page.waitForTimeout(2800);
      await shot('vista');
    }
  }
  await page.locator('.ev-compass').waitFor();
  assert.ok(await button('valley-arrival').isHidden());
  assert.equal(requests.filter((url) => url === '/api/valley/enter').length, 1);
  await page.waitForTimeout(800);
  await shot('base-camp');
  assert.ok(valley.world.players[id]?.safe);
  const players = valley.world.snapshot(valley.world.players[id]).players;
  assert.equal(players.find((p) => p.id === id).colors.skin, '#94603e');
  assert.equal(service.mines.doc.active[id], undefined);
  assert.ok(!requests.includes('/api/mines/start'));

  // Exercise the actual server death receipt and socket close without a random hunt.
  valley.world.leave(valley.world.players[id], true);
  await button('valley-death').waitFor();
  assert.equal(await button('valley-death').getAttribute('data-cause'), 'fall');
  assert.equal(await button('valley-death').getAttribute('data-still'), String(mobile));
  assert.ok(await button('fm-done').isHidden());
  await shot('clock-out');
  if (!mobile) await page.keyboard.press('Escape');
  await button('fm-done').waitFor();
  await shot('rescue');
  await press('fm-done');
  await button('mine-shaft-13').waitFor();
  assert.ok(!valley.world.doc.rescues[id]);
  assert.ok(requests.includes('/api/valley/rescue'));
  assert.deepEqual(errors, []);
  console.log((mobile ? 'Touch' : 'Keyboard') + ' walk, punch clock, arrival, camp and Foreman rescue passed.');
} finally {
  await browser?.close();
  shutdown();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(dataDir, { recursive: true, force: true });
}
