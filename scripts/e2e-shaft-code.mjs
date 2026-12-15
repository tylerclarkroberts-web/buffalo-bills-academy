// Run after npm run build, with PLAYWRIGHT_DIR pointing to a project with playwright-core.
// All credentials and saves for this check are disposable. No live codeword is used.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';

const { PLAYWRIGHT_DIR, CHROME_PATH, OUT } = process.env;
const { chromium } = createRequire(PLAYWRIGHT_DIR ? path.resolve(PLAYWRIGHT_DIR, 'index.js') : import.meta.url)('playwright-core');
const browser = await chromium.launch({ ...(CHROME_PATH ? { executablePath: CHROME_PATH } : { channel: 'chrome' }) });
if (OUT) fs.mkdirSync(OUT, { recursive: true });

async function check(width, height, locked) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shaft-lock-'));
  const codeword = randomUUID(), touch = width < 900;
  const env = { EVENT_THEME: 'off', ...(locked ? { SHAFT_13_CODEWORD: codeword } : { SHAFT_13_OPEN: '0' }) };
  const { app, shutdown } = createApp({ dataDir, staticDir: path.resolve('dist'), devLogin: true, snapshots: false, marketSources: {}, env });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseURL = 'http://127.0.0.1:' + server.address().port;
  const ctx = await browser.newContext({ baseURL, viewport: { width, height }, hasTouch: touch, isMobile: touch });
  try {
    const login = await ctx.request.post('/auth/dev', { data: { name: 'Lin', email: 'lin@shaft.test' } });
    assert.ok(login.ok());
    const page = await ctx.newPage();
    const reduce = height <= 400;
    await page.emulateMedia({ reducedMotion: reduce ? 'reduce' : 'no-preference' });
    const errors = [], requests = [];
    page.on('pageerror', (e) => errors.push(e.name));
    page.on('request', (r) => requests.push(new URL(r.url()).pathname));
    const shot = async (label) => {
      if (OUT) await page.screenshot({ path: path.join(OUT, 'latch-' + width + '-' + label + '.png') });
    };
    const sealed = page.locator('[data-test=mine-shaft-13-sealed]');
    const door = page.locator('[data-test=mine-shaft-13]');
    const dialog = page.locator('[data-test=mine-shaft-code]');
    const input = dialog.locator('input');
    const select13 = () => touch ? page.tap('[data-test=mine-shaft-13-tab]') : page.locator('[data-test=mine-shaft-13-tab]').press('Enter');
    const open = () => touch ? sealed.tap() : sealed.press('Enter');
    const submit = () => touch ? dialog.locator('button[type=submit]').tap() : input.press('Enter');
    const tab = page.locator('[data-test=mine-shaft-13-tab]');
    const payroll = page.locator('[data-test=mine-shaft-13-payroll]');
    const pulse = tab.getByText('1 STILL CLOCKED IN');
    await page.goto('/mines');
    if (!touch) await page.getByRole('button', { name: /OFF sound/ }).click();
    await pulse.waitFor({ timeout: 6000 });
    assert.equal(await tab.getAttribute('aria-selected'), 'false');
    const lamp = tab.locator('.m-shaft-lamp');
    const animation = await lamp.evaluate(el => [getComputedStyle(el).animationName, getComputedStyle(el).animationIterationCount]);
    if (reduce) assert.equal(animation[0], 'none');
    else assert.deepEqual(animation, ['m-punch-lamp', '2']);
    assert.ok(!requests.some(url => url.startsWith('/api/valley/')));
    await shot('clock');
    if (width === 1200) {
      await pulse.waitFor({ state: 'hidden', timeout: 5000 });
      assert.match(await tab.innerText(), /SEALED/);
      await page.reload();
      await lamp.waitFor();
      await page.waitForTimeout(1500);
      assert.equal(await pulse.count(), 0, 'a reload must not punch the clock again');
    }
    await select13();
    await sealed.waitFor();
    assert.equal(await pulse.count(), 0);
    assert.match(await payroll.innerText(), /COUNTY INSPECTOR.*JUL ’94.*OUT.*—/s);
    assert.ok(await payroll.evaluate(el => el.scrollWidth <= el.clientWidth));
    if (touch) await page.waitForTimeout(220); // let Chrome clear its native tap highlight
    await shot('timecard');
    assert.ok(!(await door.count()));
    assert.ok(!(await dialog.count()));
    const hints = await page.locator('body').innerText();
    assert.ok(!/early shift|time machine|expedition|valley/i.test(hints));
    assert.ok(!hints.includes(codeword));
    if (!locked) {
      assert.ok(await sealed.isDisabled());
      await page.locator('[data-test=mine-shaft-13-knock]').press('Enter');
      await page.locator('[data-test=mine-shaft-13-note]').waitFor();
      assert.ok(!(await dialog.count()));
      assert.deepEqual(errors, []);
      return;
    }
    await open();
    await input.waitFor();
    assert.equal(await input.getAttribute('type'), 'password');
    assert.ok(await input.evaluate(el => el === document.activeElement));
    await shot('prompt');
    await input.fill('discard-me');
    if (touch) await dialog.locator('button[type=button]').tap();
    else await input.press('Escape');
    await dialog.waitFor({ state: 'detached' });
    assert.ok(!requests.includes('/api/valley/unlock'));
    await open();
    assert.ok(await input.evaluate(el => !el.value));
    await input.fill('wrong');
    await submit();
    await dialog.locator('[role=alert]').waitFor();
    assert.ok(await input.evaluate(el => !el.value));
    assert.ok(!(await door.count()));
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight));
    await shot('retry');
    await input.fill(codeword);
    await submit();
    await door.waitFor();
    assert.equal(await payroll.count(), 0);
    assert.equal(await lamp.count(), 0);
    assert.equal(requests.filter(url => url === '/api/valley/unlock').length, 2);
    assert.ok(!requests.includes('/api/mines/start'));
    assert.ok(!requests.includes('/api/valley/enter'));
    assert.ok(await page.evaluate(word => ![location.href, document.body.innerText, JSON.stringify(localStorage), JSON.stringify(sessionStorage)].some(v => v.includes(word)), codeword));
    assert.ok(!(await dialog.count()));
    assert.ok(!(await sealed.count()));
    await page.reload();
    await select13();
    await door.waitFor();
    assert.equal(await payroll.count(), 0);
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
  await check(1024, 663, false);
  for (const [w, h] of [[1200, 720], [390, 780], [740, 360]]) await check(w, h, true);
  console.log('Sealed payroll pulses, timecard, codeword cancellation, retry, unlock and reload passed on desktop and touch.');
} finally { await browser.close(); }
