// Run after npm run build. PLAYWRIGHT_DIR may point to an external playwright-core.
// OUT optionally captures the guide assignment, trip ledger and return to Shaft 13.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { idOf } from '../server/barn.js';
import { crossPassage } from './shaft-passage.mjs';
import { cents } from '../server/accounts.js';

const { PLAYWRIGHT_DIR, CHROME_PATH, OUT } = process.env;
const { chromium } = createRequire(PLAYWRIGHT_DIR ? path.resolve(PLAYWRIGHT_DIR, 'index.js') : import.meta.url)('playwright-core');
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  ...(CHROME_PATH ? { executablePath: CHROME_PATH } : { channel: 'chrome' }),
  args: ['--enable-unsafe-swiftshader'],
});

async function check(width, height) {
  const touch = width < 900;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'guide-trips-'));
  const { app, service, shutdown } = createApp({
    dataDir, staticDir: path.resolve('dist'), devLogin: true, snapshots: false, marketSources: {}, env: { EVENT_THEME: 'off' },
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const baseURL = 'http://127.0.0.1:' + server.address().port;
  const ctx = await browser.newContext({
    baseURL, viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: touch ? 'reduce' : 'no-preference',
  });
  const page = await ctx.newPage();
  const shot = async label => {
    if (OUT) await page.screenshot({ animations: 'disabled', path: path.join(OUT, 'guide-' + width + '-' + label + '.png') });
  };
  try {
    const login = await ctx.request.post('/auth/dev', { data: { name: 'Lin', email: 'lin@shaft.test' } });
    assert.ok(login.ok());
    const { id } = await login.json(), { barn, mines } = service;
    const add = (species, level, name) => idOf(barn.adopt(id, { species, level, name, wildId: name, battleId: name }));
    const onlyRare = width === 740;
    const blue = add(onlyRare ? 'phloeodes' : 'lamprima', 20, 'Blue');
    const pip = add(onlyRare ? 'halobates' : 'sagra', 16, 'Pip');
    const onFarm = width === 390;
    if (onFarm) barn.toFarm(id, pip);
    const player = () => service.store.players[id];
    const errors = [];
    let offerings = 0;
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', req => {
      if (req.method() === 'POST' && new URL(req.url()).pathname === '/api/valley/offering') offerings++;
    });

    const control = name => page.locator('[data-test=' + name + ']');
    const use = el => touch ? el.tap() : el.click();
    async function shiftAction(el, route) {
      const [response] = await Promise.all([
        page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/mines/' + route),
        use(el),
      ]);
      assert.ok(response.ok(), route + ' failed with ' + response.status());
      return response.json();
    }

    await page.goto('/mines');
    await use(control('mine-shaft-13-tab'));
    await control('mine-pyramid').waitFor();
    let balance = player().bankroll;
    function checkBarn(partner, trips) {
      assert.equal(idOf(barn.penOf(id)), partner);
      assert.equal(barn.whereIs(id, partner === pip ? blue : pip), onFarm ? 'farm' : 'stall');
      assert.deepEqual(new Set([...barn.bugs(id), ...barn.farmBugs(id)].map(idOf)), new Set([blue, pip]));
      assert.equal(player().mining.guideTrips?.[pip] || 0, trips);
      assert.equal(player().mining.guideTrips?.[blue] || 0, 0);
      assert.equal(player().bankroll, balance, 'only the three hauls may change the bankroll');
      assert.equal(offerings, 0);
      assert.equal(barn.shaftPaid(id), false);
    }
    async function duty(trips) {
      const ledger = control('guide-duty');
      await ledger.waitFor();
      const text = await ledger.innerText();
      assert.match(text, /Pip/i);
      assert.ok(text.replace(/\s/g, '').includes(trips + '/3'), text);
      checkBarn(pip, trips);
    }

    checkBarn(blue, 0);
    await use(control('mine-pyramid'));
    await control('ritual-guide').waitFor();
    assert.match(await page.locator('.rite-script').innerText(), /Pip/);
    assert.equal(await page.locator('[data-test=ritual-cross]:enabled').count(), 0);
    await shot('assignment');
    await use(control('ritual-guide'));
    await duty(0);
    await shot('assigned');

    async function walk(phase) {
      const view = control('guide-walk');
      await page.locator('[data-test=guide-walk]:is([data-phase=' + phase + '],[data-phase=failed])').waitFor();
      assert.equal(await view.getAttribute('data-phase'), phase, await view.innerText());
    }
    async function sceneTarget() {
      const target = page.locator('.rite-claw');
      await page.waitForFunction(() => {
        const el = document.querySelector('.rite-claw');
        if (!el?.style.left) return false;
        const r = el.getBoundingClientRect();
        return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
      }, null, { timeout: 5000 });
      const box = await target.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
      if (touch) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    }
    for (let trip = 1; trip <= 3; trip++) {
      const start = await shiftAction(control('mine-clock-in'), 'start');
      assert.equal(start.shaft, '7');
      assert.equal(start.bug.id, pip);
      assert.equal(start.guideTripNumber, trip);
      await control('bug-btn').waitFor();
      const active = mines.doc.active[id];
      assert.equal(active.id, start.shiftId);
      assert.equal(active.guideId, pip);
      checkBarn(pip, trip - 1);

      // Seed one unit of ordinary acid, leaving clock-out, settlement and
      // the guide's trip credit to the real training shift and its receipt.
      active.collected = active.worth = 1000;
      const { result } = await shiftAction(page.getByRole('button', { name: 'CLOCK OUT', exact: true }), 'quit');
      assert.equal(result.shiftId, start.shiftId);
      assert.ok(result.amount > 0);
      assert.equal(result.guideTrip.id, pip);
      assert.equal(result.guideTrip.trips, trip);
      balance = cents(balance + result.amount);
      assert.equal(result.guideTrip.species, start.bug.species);
      assert.deepEqual(result.guideTrip.style, start.bug.style);
      if (trip > 1) {
        assert.equal(mines.doc.active[id], undefined);
        await walk(trip === 2 ? 'thief' : 'reach');
        assert.match(await control('guide-walk').innerText(), /SHAFT 7/);
        assert.match(await page.locator('.rite-script').innerText(), /Pip/);
        assert.equal(await control('guide-trip').count(), 0);
        assert.equal(await control('ritual').count(), 0);
        checkBarn(pip, trip);
        if (trip === 2) {
          await shot('thief');
          // Losing the page on the walk must recover the same settled haul.
          if (onFarm) {
            await page.locator('[data-test=guide-walk] canvas').dispatchEvent('webglcontextlost');
            await walk('failed');
            assert.match(await control('guide-walk').innerText(), /haul is safe/);
            await page.reload();
            await duty(trip);
            const recovered = await shiftAction(control('mine-clock-in'), 'start');
            assert.equal(recovered.result.shiftId, start.shiftId);
            await walk('thief');
            checkBarn(pip, trip);
          }
          if (touch) await use(control('walk-signal'));
          else await sceneTarget();
          await control('walk-lift').waitFor();
          await shot('pick-returned');
        } else {
          if (!touch) await page.waitForTimeout(930);
          await shot('reach');
          await sceneTarget();
          for (let i = 0; i < 2; i++) {
            await walk('reach');
            if (touch) await use(control('walk-pull'));
            else await control('walk-pull').press('Enter');
          }
          await walk('safe');
          await page.waitForTimeout(touch ? 150 : 1160);
          await shot('safe');
          await use(control('walk-answer'));
          assert.match(await page.locator('.rite-script').innerText(), /Two little taps/);
          assert.ok(await page.evaluate(([miner, guide]) =>
            JSON.parse(localStorage.getItem('acidMine.returnLine.' + miner)).includes(guide), [id, pip]));
        }
        await use(control('walk-lift'));
        checkBarn(pip, trip);
      }
      const receipt = control('guide-trip');
      await receipt.waitFor();
      assert.match(await receipt.innerText(), new RegExp('Pip.*' + trip + '/3', 'i'));
      await page.waitForFunction(({ id, shiftId }) => localStorage.getItem('acidMine.seenResult:' + id) === shiftId,
        { id, shiftId: start.shiftId });
      if (trip === 3 && OUT) {
        await receipt.scrollIntoViewIfNeeded();
        await shot('paid');
      }
      await page.goto('/mines');
      await duty(trip);
    }

    assert.match(await control('guide-return').innerText(), onFarm ? /Blue.*Pip.*GFR Farms/i : /Blue.*Pip.*Barn/i);
    await shot('complete');
    await use(control('guide-return'));
    await control('mine-pyramid').waitFor();
    checkBarn(blue, 3);
    await use(control('mine-pyramid'));
    await page.locator('[data-test=ritual-cross]:enabled').waitFor();
    assert.match(await page.locator('.rite-script').innerText(), /Pip/);
    await shot('ready');
    await use(control('ritual-cross'));
    assert.equal(await control('guide-walk').count(), 0);
    if (onlyRare) {
      // One required Rare. The return journey never replays at the pyramid.
      await crossPassage(page, { touch, unchanged: () => checkBarn(blue, 3) });
      for (let n = 0; n < 7; n++) await use(control('ritual-next'));
      await use(control('ritual-review'));
      assert.deepEqual(await page.locator('.rite-names b').allTextContents(), ['Pip']);
      await shot('last-rare');
    } else {
      await page.locator('[data-test=ritual][data-phase=listen][data-row="1"]').waitFor();
      await control('press-stone-0').waitFor();
      await shot('refuse-passage');
    }
    await use(control('ritual-leave'));
    await control('ritual').waitFor({ state: 'detached' });
    await control('mine-pyramid').waitFor();
    checkBarn(blue, 3);
    assert.deepEqual(errors, []);
  } catch (error) {
    await shot('error').catch(() => {});
    throw error;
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
  console.log('Three paid Shaft 7 trips, pickaxe, pit, taps, partner return and pyramid passed on desktop and touch.');
} finally { await browser.close(); }
