// Run after npm run build. Set PLAYWRIGHT_DIR if playwright-core lives elsewhere.
// OUT optionally saves stills of the two paths through the pyramid.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { idOf } from '../server/barn.js';
import { guideTrips } from '../test/support/shaft.js';

const { PLAYWRIGHT_DIR, CHROME_PATH, OUT } = process.env;
const { chromium } = createRequire(PLAYWRIGHT_DIR ? path.resolve(PLAYWRIGHT_DIR, 'index.js') : import.meta.url)('playwright-core');
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  ...(CHROME_PATH ? { executablePath: CHROME_PATH } : { channel: 'chrome' }),
  args: ['--enable-unsafe-swiftshader'],
});

async function check(width, height) {
  const touch = width < 900;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shaft-ritual-'));
  const { app, service, shutdown } = createApp({
    dataDir, staticDir: path.resolve('dist'), devLogin: true, snapshots: false, marketSources: {},
    env: { EVENT_THEME: 'off' },
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseURL = 'http://127.0.0.1:' + server.address().port;
  const ctx = await browser.newContext({
    baseURL, viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: touch ? 'reduce' : 'no-preference',
  });
  const page = await ctx.newPage();
  const shot = async (label) => {
    if (OUT) await page.screenshot({ path: path.join(OUT, 'ritual-' + width + '-' + label + '.png') });
  };
  try {
    const login = await ctx.request.post('/auth/dev', { data: { name: 'Lin', email: 'lin@shaft.test' } });
    assert.ok(login.ok());
    const { id } = await login.json(), { barn } = service;
    const add = (species, level, name) => idOf(barn.adopt(id, { species, level, name, wildId: name, battleId: name }));
    const partner = add('lamprima', 20, 'Blue');
    const firstRare = add('phloeodes', 15, 'Thimble');
    const low = add('brachinus', 10, 'Pepper');
    const highest = add('sagra', 19, 'Pip');
    const lastRare = add('halobates', 12, 'Juniper');
    const owned = () => [...barn.bugs(id), ...barn.farmBugs(id)].map(idOf);
    const before = owned();
    guideTrips(barn, id, highest, firstRare);
    const quote = barn.shaftOffering(id);
    assert.deepEqual([quote.eligible, quote.count, quote.rareCount], [5, 2, 1]);
    assert.deepEqual(quote.bugs.filter((b) => b.required).map((b) => b.id), [highest]);

    const errors = [], posts = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && /THREE\.WebGL|Shader Error|INVALID_OPERATION/.test(msg.text())) errors.push(msg.text());
    });
    page.on('request', (r) => {
      if (r.method() === 'POST' && new URL(r.url()).pathname === '/api/valley/offering') posts.push(r);
    });
    const button = (name) => page.locator('[data-test=' + name + ']');
    const press = (name) => touch ? button(name).tap() : button(name).click();
    const phase = (name) => page.locator('[data-test=ritual][data-phase=' + name + ']').waitFor();
    const exited = () => button('ritual').waitFor({ state: 'detached' });
    const unchanged = () => {
      assert.equal(posts.length, 0, 'the offering must wait for the final click');
      assert.equal(barn.shaftPaid(id), false);
      assert.deepEqual(owned(), before);
    };
    async function reachFinal(rescue) {
      await press('mine-pyramid');
      await phase('approach');
      const script = page.locator('.rite-script');
      assert.match(await script.textContent(), /Pip/);
      // Try a different scout on the second visit. This choice never
      // preselects a sacrifice or changes the active partner.
      if (!rescue) {
        assert.match(await script.textContent(), /knows the shortcut/);
        assert.equal(await button('ritual-cross').count(), 0);
        await press('ritual-forward');
      }
      const scout = rescue ? 'Pip' : 'Thimble';
      assert.equal(await script.locator('strong').innerText(), scout);
      if (rescue) await shot('approach');
      await press('ritual-cross');
      await phase('collapse');
      for (let i = 0; i < 3; i++) {
        await phase('reach');
        if (i === 0) {
          assert.ok((await script.textContent()).includes(scout));
          await page.waitForTimeout(touch ? 80 : 950);
          if (rescue) await shot('reach');
          const ring = page.locator('.rite-claw');
          assert.ok(await ring.evaluate(el => {
            const b = el.getBoundingClientRect();
            return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) === el;
          }));
          const r = await ring.boundingBox();
          if (touch) await page.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2);
          else await page.mouse.click(r.x + r.width / 2, r.y + r.height / 2);
        } else if (touch) await press('ritual-pull');
        else await button('ritual-pull').press('Enter');
        await phase('pull');
        unchanged();
      }
      await phase('safe');
      if (rescue && OUT) {
        if (!touch) await page.waitForTimeout(1150);
        await shot('safe');
      }
      assert.ok((await script.textContent()).includes(scout));
      await press('ritual-answer');
      if (rescue) {
        await press('ritual-detour');
        await phase('snatch');
        await phase('thief');
        assert.match(await script.textContent(), /Heeshee Mazode.*pickaxe/);
        assert.ok((await script.textContent()).includes(scout));
        await shot('thief');
        if (touch) await press('ritual-signal');
        else {
          const target = await page.locator('.rite-claw').boundingBox();
          await page.mouse.click(target.x + target.width / 2, target.y + target.height / 2);
        }
        await phase('pursuit');
        await phase('fetch');
        await button('ritual-follow').waitFor();
        assert.ok((await script.textContent()).includes(scout));
        await shot('fetch');
        unchanged();
      }
      await press('ritual-follow');
      assert.ok(await page.evaluate(({ id, bug }) =>
        JSON.parse(localStorage.getItem('acidMine.returnLine.' + id)).includes(bug), { id, bug: rescue ? highest : firstRare }));
      unchanged();
      await phase('arrival');
      if (rescue && OUT) await shot('arrival');
      await press('ritual-next');
      await phase('demand');
      if (rescue && OUT) await shot('auditor');
      for (let line = 0; line < 6; line++) {
        if (line === 1) assert.match(await script.textContent(), /shirt pocket/);
        if (line === 2) assert.match(await script.textContent(), /First Acid/);
        if (line === 3) assert.ok((await script.textContent()).includes(scout));
        if (line === 4) assert.match(await script.textContent(), /2 bugs/);
        await press('ritual-next');
      }
      await phase('choose');
      if (rescue) await shot('choose');
      const pick = page.locator('[data-test=ritual-pick]:enabled').first();
      if (rescue) {
        if (touch) await pick.tap();
        else await pick.click();
      } else assert.match(await script.textContent(), /Your scout/);
      assert.equal(await button('ritual-review').innerText(), 'Review 2/2');
      await press('ritual-review');
      await phase('review');
      assert.deepEqual(await script.locator('.rite-names b').allTextContents(), ['Thimble', 'Pip']);
      if (rescue) await shot('review');
      await press('ritual-begin');
      for (let i = 0; i < 2; i++) {
        await phase('farewell');
        const carried = i === 0 ? 'Thimble' : 'Pip';
        assert.equal((await script.textContent()).includes('same claw'), carried === scout);
        if (rescue && i === 0 && OUT) {
          if (!touch) await page.waitForTimeout(2300);
          await shot('farewell');
        }
        if (rescue && !touch && i === 0) {
          await page.mouse.move(width / 2, height * .4);
          await page.mouse.down();
          await page.mouse.move(width / 2, height * .18);
          await page.mouse.up();
        } else await press('ritual-throw');
        const stomps = i === 0 ? 3 : 2;
        for (let n = 0; n < stomps; n++) {
          await phase('ledge');
          if (rescue && i === 0 && n === 0) await shot('ledge');
          if (rescue && n === 0) {
            const claw = page.locator('.rite-claw');
            const box = await claw.boundingBox();
            const x = box.x + box.width / 2, y = box.y + box.height / 2;
            if (touch) await page.touchscreen.tap(x, y);
            else await page.mouse.click(x, y);
          } else await press('ritual-stomp');
          await phase('stomp');
        }
        unchanged();
      }
      await phase('confirm');
      unchanged();
    }

    await page.goto('/mines');
    await press('mine-shaft-13-tab');
    await reachFinal(true);
    await shot('confirm');
    await press('ritual-leave');
    await exited();
    unchanged();
    await reachFinal(false);
    if (touch) {
      // Lose the reply after the server commits. Recovery must read the
      // receipt, never fire another payment request.
      await page.route('**/api/valley/offering', async route => {
        assert.equal(route.request().method(), 'POST');
        assert.ok((await route.fetch()).ok());
        await route.abort();
      }, { times: 1 });
    }
    await press('ritual-final');
    await phase('fall');
    if (OUT && !touch) { await page.waitForTimeout(1780); await shot('fall'); }
    await phase('open');
    await shot('open');
    assert.match(await page.locator('.rite-script').textContent(), /cable pulls twice/);
    assert.equal(posts.length, 1);
    assert.deepEqual(owned(), [partner, low, lastRare]);
    const paid = barn.shaftOffering(id);
    assert.equal(paid.paid, true);
    assert.deepEqual(new Set(paid.receipt.bugs.map((b) => b.id)), new Set([firstRare, highest]));
    await press('ritual-leave');
    await exited();
    await page.reload();
    await press('mine-shaft-13-tab');
    await press('mine-shaft-13');
    await button('miner-locker').waitFor();
    assert.equal(await button('mine-pyramid').count(), 0);
    assert.equal(posts.length, 1);
    assert.deepEqual(errors, []);
  } catch (error) {
    await shot('error').catch(() => {});
    throw error;
  } finally {
    await ctx.close();
    shutdown();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
}

try {
  await check(1200, 720);
  await check(390, 780);
  await check(740, 360);
  console.log('Shaft 13 pit, pickaxe recovery, rescue, offering and locker return passed on desktop and touch.');
} finally { await browser.close(); }
