// After npm run build, set PLAYWRIGHT_DIR to the folder containing playwright-core.
// Uses only disposable players and a local Barn. Set OUT to save screenshots.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';

const { PLAYWRIGHT_DIR, CHROME_PATH, OUT } = process.env;
const { chromium } = createRequire(PLAYWRIGHT_DIR ? path.resolve(PLAYWRIGHT_DIR, 'index.js') : import.meta.url)('playwright-core');
const browser = await chromium.launch(CHROME_PATH ? { executablePath: CHROME_PATH } : { channel: 'chrome' });
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bugdex-'));
const { app, service, shutdown } = createApp({
  dataDir, staticDir: path.resolve('dist'), devLogin: true, snapshots: false, marketSources: {}, env: { EVENT_THEME: 'off' },
});
const server = app.listen(0, '127.0.0.1');
await once(server, 'listening');
const baseURL = 'http://127.0.0.1:' + server.address().port;
const tiers = ['Common', 'Uncommon', 'Rare', 'Legendary'];
const kept = { arthropleura: 1, deinocroton: 2, archaea: 3, secondhand: 4, uniontick: 4 };

async function check(width, height) {
  const touch = width < 900;
  const ctx = await browser.newContext({ baseURL, viewport: { width, height }, isMobile: touch, hasTouch: touch });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const shot = async (name) => {
    if (OUT) await page.screenshot({ path: path.join(OUT, width + '-dex-' + name + '.png') });
  };
  const activate = (button) => touch ? button.tap() : button.press('Enter');
  const dex = page.locator('[data-test=bugdex]');
  const origin = dex.locator('[data-test=dex-origin]');
  const tiles = dex.locator('[data-test=dex-fam]');
  const dialog = page.locator('[data-test=dex-card]');
  try {
    const name = 'Scout' + width;
    const account = await ctx.request.post('/auth/dev', { data: { name, email: name + '@bugdex.test' } });
    assert.ok(account.ok());
    const { id } = await account.json();
    assert.ok((await ctx.request.post('/api/me/avatar', { data: { kind: 'gen', seed: name } })).ok());
    await ctx.request.post('/api/fawn/claim');
    service.barn.adopt(id, { wildId: name, battleId: name, species: 'lamprima', level: 4 });
    await page.goto('/barn?room=dex');
    await dex.waitFor();
    assert.ok(await origin.isHidden());
    assert.equal(await tiles.count(), 57);
    assert.doesNotMatch(await dex.innerText(), /time machine/i);
    await shot('modern');

    await activate(dex.locator('[data-species=lamprima] [data-test=dex-met]'));
    await dialog.waitFor();
    assert.equal(await dialog.locator('[data-test=card-relic]').count(), 0);
    await activate(dialog.locator('[data-test=dex-close]'));
    await dialog.waitFor({ state: 'detached' });

    // A player can encounter an evolved opponent before ever catching its species.
    service.barn.saw(id, 'secondhand:2');
    await page.reload();
    await origin.selectOption('relic');
    assert.match(await dex.locator('[data-test=dex-count]').textContent(), /1 of 40 bugs met.*1 of 120 forms/);
    await activate(dex.locator('[data-species=secondhand] [data-test=dex-met]'));
    await dialog.waitFor();
    assert.equal(await dialog.locator('[data-test=dex-stage][aria-pressed=true]').textContent(), 'III');
    await activate(dialog.locator('[data-test=dex-close]'));
    await dialog.waitFor({ state: 'detached' });

    service.barn.depositValley(id, 'trip-' + id, Object.keys(kept).map(species => ({ species, level: 5, shiny: species === 'uniontick' })));
    await page.reload();
    await origin.waitFor();
    for (const [value, count] of [['all', 97], ['modern', 57], ['relic', 40]]) {
      await origin.selectOption(value);
      assert.equal(await tiles.count(), count, value);
    }
    assert.equal(await dex.locator('[data-test=dex-tier]').count(), 4);
    for (const [i, count] of [13, 15, 10, 2].entries()) {
      const header = dex.locator('[data-test=dex-tier].r' + (i + 1));
      assert.match(await header.innerText(), new RegExp(tiers[i], 'i'));
      assert.match(await header.locator('.num').textContent(), new RegExp('\\b' + count + '$'));
    }
    assert.ok(await dex.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'filters fit');
    await shot('relics');
    await activate(dex.locator('[data-test=dex-show-kept]'));
    assert.equal(await tiles.count(), Object.keys(kept).length);
    for (const [species, rank] of Object.entries(kept)) {
      await activate(dex.locator('[data-species="' + species + '"] [data-test=dex-met]'));
      await dialog.waitFor();
      const card = dialog.locator('.bugcard.r' + rank);
      assert.ok(await card.locator('[data-test=card-relic]').isVisible(), species);
      assert.match(await card.innerText(), new RegExp('\\b' + tiers[rank - 1] + '\\b', 'i'));
      if (species === 'secondhand') {
        await shot('legendary');
        await activate(dialog.locator('[data-test=dex-next]'));
        assert.equal(await dialog.locator('[data-test=dex-stage][aria-pressed=true]').textContent(), 'III');
        await activate(dialog.locator('[data-test=dex-prev]'));
      }
      await activate(dialog.locator('[data-test=dex-close]'));
      await dialog.waitFor({ state: 'detached' });
    }
    await activate(dex.locator('[data-test=dex-show-missing]'));
    assert.equal(await tiles.count(), 35);
    await activate(dex.locator('[data-test=dex-show-kept]'));
    await dex.locator('[data-test=dex-type]').selectOption('amber');
    assert.equal(await tiles.count(), 3);
    await origin.selectOption('modern');
    assert.equal(await tiles.count(), 1);
    await activate(page.locator('[data-test=room-stalls]'));
    await activate(page.locator('[data-test=stall-farm]'));
    const shiny = page.locator('[data-test=farm-inspect]:has([aria-label=Shiny])');
    assert.match(await shiny.locator('[data-test=barn-relic]').textContent(), /Relic · Legendary/);
    await activate(shiny);
    const preview = page.locator('[data-test=farm-preview] .bugcard.r4.shiny');
    await preview.locator('[data-test=card-relic]').waitFor();
    assert.ok(await preview.locator('[data-test=card-shiny]').isVisible());
    assert.ok(await preview.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'shiny card fits');
    await preview.locator('footer').scrollIntoViewIfNeeded();
    await shot('shiny');
    assert.deepEqual(errors, []);
    console.log(width + ' x ' + height + ' Bugdex discovery, filters and Relic cards passed');
  } catch (e) {
    await shot('failed');
    throw e;
  } finally {
    await ctx.close();
  }
}

try {
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  for (const [width, height] of [[1280, 800], [390, 780], [740, 360]]) await check(width, height);
} finally {
  await browser.close();
  shutdown();
  server.closeAllConnections();
  await new Promise(resolve => server.close(resolve));
  fs.rmSync(dataDir, { recursive: true, force: true });
}
