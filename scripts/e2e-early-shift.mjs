// Run after npm run build. PLAYWRIGHT_DIR contains playwright-core. Optional
// CHROME_PATH, OUT (screenshots), TOUCH=1 (portrait phone in reduced motion).
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { once } from 'node:events';
import { createApp } from '../server/app.js';
import { earnShaft } from '../test/support/shaft.js';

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
  earnShaft(service.barn, id);
  const avatar = await ctx.request.post('/api/me/avatar', { data: { kind: 'gen', seed: 'Scout', skinTone: '#94603e' } });
  assert.ok(avatar.ok());
  const page = await ctx.newPage(), errors = [], requests = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', msg => {
    if (msg.type() === 'error' && /THREE\.WebGL|Shader Error|INVALID_OPERATION/.test(msg.text())) errors.push(msg.text());
  });
  page.on('request', (r) => requests.push(new URL(r.url()).pathname));
  const button = (id) => page.locator('[data-test=' + id + ']');
  const press = (id) => mobile ? button(id).tap() : button(id).click();
  const shot = async (name) => {
    if (!OUT) return;
    fs.mkdirSync(OUT, { recursive: true });
    await page.screenshot({ path: path.join(OUT, (mobile ? 'phone-' : '') + 'early-' + name + '.png') });
  };
  await page.goto('/mines');
  await page.locator('[data-test=mine-shaft-13-tab].is-open').waitFor();
  await press('mine-shaft-13-tab');
  await button('mine-shaft-13').waitFor();
  const spoiler = /time machine|time travel|million years|what(?:ever)? year/i;
  assert.doesNotMatch(await page.locator('[data-test=mine-brief]').textContent(), spoiler);
  await shot('office');
  await press('mine-shaft-13');
  const locker = button('miner-locker');
  const choose = async name => {
    const item = locker.getByRole('button', { name, exact: true });
    return mobile ? item.tap() : item.click();
  };
  await locker.waitFor();
  assert.ok(await locker.getByRole('button', { name: 'Profile photo' }).isDisabled());
  await choose('Add photo');
  const editor = page.getByRole('dialog', { name: 'Academy profile photo' });
  await editor.getByRole('button', { name: 'Take a selfie' }).waitFor();
  await page.keyboard.press('Escape');
  await editor.waitFor({ state: 'hidden' });
  assert.ok(await locker.isVisible());
  await choose('long');
  await choose('full');
  await choose('Build');
  await locker.getByLabel('Head size').press('ArrowRight');
  await choose('Gear');
  await choose('round');
  await locker.locator('canvas[data-photo-span]').waitFor();
  await shot('locker');
  assert.ok(!requests.includes('/api/valley/enter'));
  await press('locker-save');
  await button('foreman-story').waitFor();
  const warning = await button('foreman-story').locator('#fs-line').innerText();
  assert.match(warning, /tracks.*put his saucer away/i);
  await button('guide-saucer').waitFor();
  assert.doesNotMatch(warning, /inspector|nursery|dozer|egg/i);
  assert.doesNotMatch(warning, spoiler);
  assert.equal(await button('story-accept').innerText(), 'Follow the tracks');
  assert.equal(await button('story-decline').innerText(), 'Go back');
  if (OUT && !mobile) await page.waitForTimeout(2000);
  await shot('foreman');
  // Hold the first descent long enough to test both a fast scene cut and
  // the escape route on a stalled download.
  const { promise: held, resolve: release } = Promise.withResolvers();
  await page.route('**/assets/Shaft13-*.js', async route => {
    await held;
    await route.continue();
  }, { times: 1 });
  try {
    await press('story-accept');
    const lift = button('shaft-loading');
    await lift.waitFor();
    assert.equal(await lift.locator('button').count(), 0, 'no green exit between scenes');
    const back = lift.getByRole('button', { name: 'Back to office' });
    await back.waitFor();
    const { height } = await back.boundingBox();
    assert.ok(height >= 44 && height <= 72, 'the exit stays compact and tappable');
    await shot('slow-lift');
    if (mobile) await back.tap();
    else await back.press('Enter');
    await button('mine-shaft-13').waitFor();
  } finally { release(); }
  await press('mine-shaft-13');
  await press('story-accept');
  await button('shaft-walk').waitFor();
  await page.waitForTimeout(700);
  assert.doesNotMatch(await page.locator('.shaft13 canvas').getAttribute('aria-label'), /nursery|dozer|egg/i);
  await shot('tunnel');
  const cdp = mobile ? await ctx.newCDPSession(page) : null;
  if (mobile) {
    const { x, y } = await button('shaft-walk').boundingBox();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + 30, y: y + 16 }] });
  } else await page.keyboard.down('w');
  await page.locator('.sh13-story strong').getByText(/MISSING.*013/).waitFor({ timeout: 125000 });
  await page.waitForTimeout(4800);
  await shot('chamber');
  await page.locator('.sh13-story strong').getByText('THE NURSERY').waitFor();
  assert.match(await page.locator('.sh13-story span').textContent(), /crushed eggshells.*dozer tracks/i);
  if (OUT) {
    await page.waitForTimeout(670);
    await shot('nursery');
  }
  await button('shaft-punch').waitFor();
  if (mobile) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  else await page.keyboard.up('w');
  assert.match(await page.locator('.sh13-story strong').innerText(), /FIRST ACID INTAKE/);
  assert.match(await page.locator('.sh13-story span').innerText(), /clock.*holds the passage open/i);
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
  assert.deepEqual(players.find((p) => p.id === id).outfit,
    { style: 'long', beard: 'full', head: 101, glasses: 'round' });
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
  await press('mine-locker');
  assert.equal(await locker.getByRole('button', { name: 'long', exact: true }).getAttribute('aria-pressed'), 'true');
  if (mobile) await choose('Cancel');
  else await page.keyboard.press('Escape');
  await locker.waitFor({ state: 'hidden' });
  assert.equal(requests.filter(url => url === '/api/valley/locker').length, 1);
  assert.ok(!valley.world.doc.rescues[id]);
  assert.ok(requests.includes('/api/valley/rescue'));
  // A synthetic cutout exercises the real PNG route, never a player's photo.
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d');
    canvas.width = 240;
    canvas.height = 300;
    g.fillStyle = '#aa7243';
    g.beginPath(); g.ellipse(120, 140, 98, 130, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#201718';
    g.fillRect(68, 125, 20, 17); g.fillRect(152, 125, 20, 17);
    g.fillRect(90, 192, 60, 12);
    return canvas.toDataURL();
  });
  assert.ok((await ctx.request.post('/api/me/avatar', { data: { kind: 'photo', png } })).ok());
  await page.reload();
  await page.locator('[data-test=mine-shaft-13-tab].is-open').waitFor();
  await press('mine-shaft-13-tab');
  await press('mine-locker');
  await locker.locator('canvas[data-photo-span]').waitFor();
  await page.route('**/api/avatars/*.png*', route => route.abort(), { times: 1 });
  await choose('Profile photo');
  await locker.getByText(/Photo missing/).waitFor();
  await choose('Generated');
  await locker.getByRole('status').waitFor({ state: 'hidden' });
  const loaded = page.waitForResponse(r => r.url().includes('/api/avatars/' + id + '.png') && r.ok());
  await choose('Profile photo');
  await loaded;
  await locker.getByRole('status').waitFor({ state: 'hidden' });
  await choose('Fit to photo');
  if (mobile) {
    const { x, y, width, height } = await locker.locator('canvas').boundingBox();
    const start = { x: x + width / 2, y: y + height / 2 };
    const across = locker.getByLabel('Across'), before = await across.inputValue();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...start, x: start.x + 18 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    assert.ok(Number(await across.inputValue()) > Number(before));
    await choose('Fit to photo');
    assert.equal(await across.inputValue(), before, 'first tap after a quick drag refits the photo');
  }
  await locker.getByLabel('Head width').press('Home');
  await locker.getByLabel('Head height').press('End');
  await locker.getByLabel('Jaw width').press('ArrowRight');
  await choose('Retake photo');
  await editor.locator('input[type=file]').setInputFiles({
    name: 'test.png', mimeType: 'image/png', buffer: Buffer.from(png.split(',')[1], 'base64'),
  });
  await editor.getByRole('button', { name: 'Remove background' }).waitFor();
  const back = editor.getByRole('button', { name: /Back to locker/ });
  await (mobile ? back.tap() : back.click());
  await editor.waitFor({ state: 'hidden' });
  assert.ok(!requests.includes('/api/me/avatar'));
  assert.equal(await locker.getByLabel('Head width').inputValue(), '70');
  await locker.getByLabel('Zoom').press('PageUp');
  await choose('Reset photo fit');
  assert.equal(await locker.getByLabel('Zoom').inputValue(), '100');
  await locker.getByLabel('Tilt').press('ArrowRight');
  await page.route('**/api/valley/locker', r => r.fulfill({ status: 500, json: {} }), { times: 1 });
  await press('locker-save');
  await locker.getByRole('alert').waitFor();
  assert.equal(service.store.players[id].mining.locker.photo, undefined);
  await shot('photo-retry');
  await press('locker-save');
  await locker.waitFor({ state: 'hidden' });
  assert.equal(service.store.players[id].mining.locker.photo, true);
  assert.equal(service.store.players[id].mining.locker.tilt, 1);
  assert.equal(service.store.players[id].mining.locker.headWidth, 70);
  assert.equal(service.store.players[id].mining.locker.headHeight, 130);
  assert.equal(service.store.players[id].mining.locker.jaw, 87);
  assert.equal(requests.filter(url => url === '/api/valley/enter').length, 1);
  assert.deepEqual(errors, []);
  console.log((mobile ? 'Touch' : 'Keyboard') + ' walk, punch clock, arrival, camp and Foreman rescue passed.');
} finally {
  await browser?.close();
  shutdown();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  fs.rmSync(dataDir, { recursive: true, force: true });
}
