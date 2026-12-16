import { talk, hiddenUntilChamber } from './shaft-foreman.mjs';
// Run after npm run build, with PLAYWRIGHT_DIR pointing to a project with playwright-core.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';

const { PLAYWRIGHT_DIR, CHROME_PATH, OUT } = process.env;
const { chromium } = createRequire(PLAYWRIGHT_DIR ? path.resolve(PLAYWRIGHT_DIR, 'index.js') : import.meta.url)('playwright-core');
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'], ...(CHROME_PATH ? { executablePath: CHROME_PATH } : { channel: 'chrome' }) });
if (OUT) fs.mkdirSync(OUT, { recursive: true });

async function check(width, height, closed) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shaft-office-'));
  const touch = width < 900;
  const env = { EVENT_THEME: 'off', SHAFT_13_OPEN: closed ? '0' : 'public' };
  const { app, service, shutdown } = createApp({ dataDir, staticDir: path.resolve('dist'), devLogin: true, snapshots: false, marketSources: {}, env });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseURL = 'http://127.0.0.1:' + server.address().port;
  const ctx = await browser.newContext({ baseURL, viewport: { width, height }, hasTouch: touch, isMobile: touch });
  try {
    const page = await ctx.newPage();
    const reduce = height <= 400;
    await page.emulateMedia({ reducedMotion: reduce ? 'reduce' : 'no-preference' });
    const errors = [], requests = [];
    page.on('pageerror', (e) => errors.push(e.name));
    page.on('request', (r) => requests.push(new URL(r.url()).pathname));
    const shot = async (label) => {
      if (OUT) await page.screenshot({ path: path.join(OUT, 'office-' + width + '-' + label + '.png') });
    };
    const sealed = page.locator('[data-test=mine-shaft-13-sealed]');
    const door = page.locator('[data-test=mine-pyramid]');
    const select13 = () => touch ? page.tap('[data-test=mine-shaft-13-tab]') : page.locator('[data-test=mine-shaft-13-tab]').press('Enter');
    const tab = page.locator('[data-test=mine-shaft-13-tab]');
    const payroll = page.locator('[data-test=mine-shaft-13-payroll]');
    const pulse = tab.getByText('1 STILL CLOCKED IN');
    if (!closed && !touch) {
      await page.goto('/mines');
      await select13();
      await page.getByRole('button', { name: /SIGN IN TO CLOCK IN/ }).waitFor();
      assert.doesNotMatch(await tab.innerText(), /CLOSED|CODEWORD/);
      await page.route('**/api/mines/office', route => route.fulfill({ status: 503, json: { error: 'Office offline' } }), { times: 1 });
    }
    const login = await ctx.request.post('/auth/dev', { data: { name: 'Lin', email: 'lin@shaft.test' } });
    assert.ok(login.ok());
    assert.ok((await ctx.request.post('/api/me/avatar', { data:{ kind:'gen', seed:'Lin' } })).ok());
    await page.goto('/mines');
    if (!closed) {
      await select13();
      if (!touch) {
        const retry = page.getByRole('button', { name: 'RETRY OFFICE' });
        await retry.waitFor();
        assert.equal(await sealed.count() + await door.count(), 0);
        await retry.press('Enter');
      }
      const use = el => touch ? el.tap() : el.press('Enter');
      const story = page.locator('[data-test=foreman-story]');
      const line = story.locator('#fs-line');
      for (const visitBarn of [false, true]) {
        assert.match(await line.innerText(), /Shaft Thirteen’s dangerous/);
        assert.doesNotMatch(await story.innerText(), hiddenUntilChamber);
        assert.equal(await door.count(), 0);
        if (!visitBarn) {
          const heard = name => page.waitForResponse(r => r.url().endsWith('/shaft13/' + name + '.mp3') && r.ok(), {timeout:6000});
          await Promise.all([heard('rookie0'), use(story.getByRole('button',{name:/Sound off/}))]);
          await Promise.all([heard('rookie1'), use(story.locator('[data-test=story-next]'))]);
          await use(story.getByRole('button',{name:/Sound on/}));
        } else await use(story.locator('[data-test=story-next]'));
        assert.match(await line.innerText(), /powerful bug.*level ten/);
        assert.doesNotMatch(await story.innerText(), hiddenUntilChamber);
        if (!visitBarn) await shot('level-ten');
        await use(story.locator(visitBarn ? '[data-test=story-accept]:enabled' : '[data-test=story-decline]'));
        await story.waitFor({ state: 'detached' });
        if (!visitBarn) {
          assert.equal(await tab.getAttribute('aria-selected'), 'false');
          await select13();
        }
      }
      await page.waitForURL(url => url.pathname === '/barn');
      assert.ok(!requests.some(url => url.startsWith('/api/valley/')));
      const { id } = await login.json();
      service.barn.adopt(id, { species: 'lamprima', level: 10, wildId: 'pip', battleId: 'pip' });
      await page.goto('/mines');
      await select13();
      if (!touch) {
        await talk(page, { decline: true });
        assert.equal(await tab.getAttribute('aria-selected'), 'false');
        await select13();
      }
      const intake = ['office10', 'officeSilence', 'officeBucket'];
      const start = requests.length;
      const voiced = !touch && Promise.all(intake.map(name =>
        page.waitForResponse(r => r.url().endsWith('/shaft13/' + name + '.mp3') && r.ok())));
      if (!touch) await use(story.getByRole('button', { name: /Sound off/ }));
      await talk(page, { full: true, touch, shot });
      if (voiced) {
        await voiced;
        assert.deepEqual(requests.slice(start).filter(p => intake.some(name => p === '/shaft13/' + name + '.mp3')),
          intake.map(name => '/shaft13/' + name + '.mp3'));
      }
      await door.waitFor();
      assert.doesNotMatch(await page.locator('body').innerText(), hiddenUntilChamber);
      assert.doesNotMatch(await page.locator('body').innerText(), /nursery|dozer|crushed eggs/i);
      if (touch) {
        await page.locator('[data-test=story-replay]').tap();
        await talk(page, { touch });
      }
      assert.match(await tab.innerText(), /THE PYRAMID/);
      assert.equal(await sealed.count() + await payroll.count(), 0);
      assert.doesNotMatch(await page.locator('body').innerText(), /CODEWORD|CLOSED FOR/);
      await page.locator('[data-test=mine-partner]').getByText(/Lv 10/).waitFor();
      await shot('open');
      if (!touch) await page.route('**/api/valley/scouts', route =>
        route.fulfill({ status: 503, json: { error: 'Payroll asleep' } }), { times: 1 });
      await use(door);
      if (!touch) {
        await page.getByText('Payroll asleep').waitFor();
        await use(page.getByRole('button', { name: 'Try again' }));
      }
      await page.locator('[data-test=ritual][data-phase=approach]').waitFor();
      assert.equal(await page.locator('[data-test=ritual-cross]').count(), 0);
      assert.equal(await page.locator('[data-test=ritual-next]').count(), 0);
      await page.getByText(/Your partner needs backup/).waitFor();
      assert.equal(await page.locator('[data-test=ritual-review]').count(), 0);
      await shot('empty');
      if (touch) await use(page.locator('[data-test=ritual-leave]'));
      else await page.keyboard.press('Escape');
      await door.waitFor();
      await page.reload();
      await select13();
      await door.waitFor();
      assert.ok(!requests.some(url => (url.startsWith('/api/valley/') && url !== '/api/valley/scouts') || url === '/api/mines/start'));
      assert.deepEqual(errors, []);
      return;
    }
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
      assert.match(await tab.innerText(), /CLOSED FOR/);
      await page.reload();
      await lamp.waitFor();
      await page.waitForTimeout(1500);
      assert.equal(await pulse.count(), 0, 'a reload must not punch the clock again');
    }
    await select13();
    await sealed.waitFor();
    assert.equal(await pulse.count(), 0);
    assert.match(await payroll.innerText(), /COUNTY INSPECTOR.*AUG ’94.*OUT.*—/s);
    assert.ok(await payroll.evaluate(el => el.scrollWidth <= el.clientWidth));
    if (touch) await page.waitForTimeout(220); // let Chrome clear its native tap highlight
    await shot('timecard');
    assert.ok(!(await door.count()));
    assert.doesNotMatch(await page.locator('body').innerText(), /early shift|time machine|expedition|valley|codeword/i);
    assert.ok(await sealed.isDisabled());
    const knock = page.locator('[data-test=mine-shaft-13-knock]');
    if (touch) await knock.tap();
    else await knock.press('Enter');
    await page.locator('[data-test=mine-shaft-13-note]').waitFor();
    assert.ok(!requests.some(url => url.startsWith('/api/valley/')));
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
  for (const [w, h] of [[1200, 720], [390, 780], [740, 360]]) {
    await check(w, h, false);
    await check(w, h, true);
  }
  console.log('The pyramid and emergency closure passed on desktop and touch.');
} finally { await browser.close(); }
