// Run against a fresh dist. PLAYWRIGHT_DIR may point to external playwright-core.
// Set OUT to keep viewport screenshots from the three layouts.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';

const { PLAYWRIGHT_DIR, CHROME_PATH, OUT } = process.env;
const { chromium } = createRequire(PLAYWRIGHT_DIR ? path.resolve(PLAYWRIGHT_DIR, 'index.js') : import.meta.url)('playwright-core');
if (OUT) fs.mkdirSync(OUT, { recursive:true });
const browser = await chromium.launch({
  ...(CHROME_PATH ? { executablePath:CHROME_PATH } : { channel:'chrome' }),
  args:['--enable-unsafe-swiftshader'],
});

async function reaction(page, action, shot, noGags) {
  const note = page.locator('[data-test=barn-thought]');
  if (noGags) {
    assert.equal(await note.count(), 0);
    assert.equal(await page.locator('[data-test=barn-hearts]').count(), 0);
    return;
  }
  // Don't scroll the thought into view. Its anchor must already be visible
  // even when the stall itself has scrolled away on a sideways phone.
  const selector = '[data-test=barn-thought][data-action=' + action + ']';
  const thought = page.locator(selector);
  await thought.waitFor({ timeout:5000 });
  await page.waitForFunction(sel => {
    const el = document.querySelector(sel);
    const svg = el?.querySelector('[data-test=barn-hearts] svg');
    return svg?.checkVisibility({ opacityProperty:true, visibilityProperty:true }) &&
      Number(getComputedStyle(el).opacity) > .7 && svg.getBoundingClientRect().width > 0;
  }, selector, { timeout:3000 });
  assert.equal(await note.count(), 1);
  assert.match(await thought.innerText(), /Juniper/);
  const layout = await thought.evaluate(el => {
    const svg = el.querySelector('[data-test=barn-hearts] svg');
    const stage = document.querySelector('.bs-stage');
    // Include clipping by the scrollable stall, which viewport bounds alone miss.
    return new Promise(resolve => {
      const observer = new IntersectionObserver(entries => {
        const visible = node => entries.find(row => row.target === node).intersectionRatio;
        observer.disconnect();
        resolve({
          thought:visible(el), hearts:visible(svg), stage:visible(stage),
          reduced:matchMedia('(prefers-reduced-motion: reduce)').matches,
          animated:svg.getAnimations({ subtree:true }).length,
        });
      });
      for (const node of [el,svg,stage]) observer.observe(node);
    });
  });
  if (OUT && !layout.reduced) await page.waitForTimeout(680);
  if (OUT) await page.screenshot({ path:path.join(OUT, shot + '.png') });
  assert.ok(layout.thought > .99 && layout.hearts > .99, shot + ' clipped ' + JSON.stringify(layout));
  if (layout.reduced) assert.equal(layout.animated, 0);
  console.log(shot, 'stage visible', Math.round(layout.stage * 100) + '%');
}

async function check(width, height, noGags = false) {
  const touch = width < 900;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'barn-bond-'));
  const { app, service, shutdown } = createApp({
    dataDir, staticDir:path.resolve('dist'), devLogin:true, snapshots:false,
    marketSources:{}, env:{ EVENT_THEME:'off' },
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const ctx = await browser.newContext({
    baseURL:'http://127.0.0.1:' + server.address().port, viewport:{width,height},
    hasTouch:touch, isMobile:touch, reducedMotion:touch ? 'reduce' : 'no-preference',
  });
  try {
    const login = await ctx.request.post('/auth/dev', { data:{name:'Lin',email:'lin@barn.test'} });
    assert.ok(login.ok());
    const { id } = await login.json();
    assert.ok((await ctx.request.post('/api/me/avatar', { data:{kind:'gen',seed:'Lin'} })).ok());
    service.barn.adopt(id, { species:'lamprima', name:'Juniper', level:4, wildId:'home', battleId:'home' });
    const inventory = service.shop.inv(id);
    inventory.noGags = noGags;
    inventory.own['food-leaf'] = 2; // keep the meal result sheet mounted after use

    await ctx.route('**/api/fawn', route => route.fulfill({json:{available:false}}));
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.setDefaultTimeout(12000);
    const button = key => page.locator('[data-test=' + key + ']:enabled');
    const press = el => touch ? el.tap() : el.click();
    const [shop] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith('/api/shop') && r.ok()),
      page.goto('/barn'),
    ]);
    assert.equal((await shop.json()).noGags, noGags);
    await press(button('barn-food-hint-ok'));
    assert.equal(await page.locator('[data-test=barn-thought]').count(), 0);
    for (const action of ['feed','play']) {
      const act = button('act-' + action);
      if (height < 400) await act.evaluate(el => el.scrollIntoView({ block:'center', behavior:'instant' }));
      const [res] = await Promise.all([
        page.waitForResponse(r => r.url().endsWith('/api/barn/care')),
        press(act),
      ]);
      assert.ok(res.ok());
      assert.equal(res.request().postDataJSON().action, action);
      await page.locator('[data-test=act-' + action + ']:disabled').filter({ hasText:/\d+[ms]/ }).waitFor();
      await reaction(page, action, 'barn-' + width + '-' + action, noGags);
    }

    await press(button('barn-feed-meal'));
    const [meal] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith('/api/shop/use')),
      press(button('barn-meal-confirm')),
    ]);
    assert.ok(meal.ok());
    const result = await meal.json();
    assert.equal(result.fed.name, 'Juniper');
    assert.equal(result.own['food-leaf'], 1);
    await page.locator('[data-test=barn-meal-result]').waitFor();
    await page.locator('[data-test=barn-meal-sheet]').waitFor({ state:'hidden' });
    await reaction(page, 'feed', 'barn-' + width + '-meal', noGags);
    assert.deepEqual(errors, []);
  } finally {
    await ctx.close();
    shutdown();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(dataDir, { recursive:true, force:true });
  }
}

try {
  await check(1200,720);
  await check(390,780);
  await check(740,360);
  await check(390,780,true);
  console.log('Barn Feed, Play, meals, reduced motion and gags off passed.');
} finally { await browser.close(); }
