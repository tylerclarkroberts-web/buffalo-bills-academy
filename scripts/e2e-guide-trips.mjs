import { talk, home, hiddenUntilChamber } from './shaft-foreman.mjs';
// Run after npm run build. PLAYWRIGHT_DIR may point to an external playwright-core.
// OUT optionally captures the guide assignment, trip ledger and return to Shaft 13.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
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
  const gate = width === 390 ? { SHAFT_13_OPEN: 'playtest', SHAFT_13_CODEWORD: randomUUID() } : { SHAFT_13_OPEN: 'public' };
  const { app, service, shutdown } = createApp({
    dataDir, staticDir: path.resolve('dist'), devLogin: true, snapshots: false, marketSources: {}, env: { ...gate, EVENT_THEME: 'off' },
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
    if (gate.SHAFT_13_OPEN === 'playtest') {
      const sealed = control('mine-shaft-13-sealed'), prompt = control('mine-shaft-code');
      const word = prompt.locator('input[type=password]');
      await sealed.waitFor();
      assert.match(await sealed.innerText(), /ENTER CODEWORD/);
      assert.equal(await control('foreman-story').count(), 0);
      await shot('sealed');
      await use(sealed);
      async function unlock(code) {
        await word.fill(code);
        const [response] = await Promise.all([
          page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/valley/unlock'),
          use(prompt.locator('button[type=submit]')),
        ]);
        return response;
      }
      assert.equal((await unlock(randomUUID())).status(), 403);
      const alert = prompt.getByRole('alert');
      await alert.waitFor();
      assert.match(await alert.innerText(), /Wrong word/);
      assert.equal(await word.inputValue(), '');
      assert.equal(await control('mine-pyramid').count() + await control('foreman-story').count(), 0);
      await shot('wrong-code');
      const admitted = await unlock(gate.SHAFT_13_CODEWORD);
      assert.equal(admitted.status(), 200);
      const { valley } = await admitted.json();
      assert.ok(valley.open && !valley.paid && !valley.eligible);
      await prompt.waitFor({ state: 'detached' });
    }
    await talk(page, { touch });
    await control('mine-pyramid').waitFor();
    let balance = player().bankroll;
    function checkBarn(partner, trips) {
      assert.equal(idOf(barn.penOf(id)), partner);
      assert.equal(barn.whereIs(id, partner === pip ? blue : pip), onFarm ? 'farm' : 'stall');
      assert.deepEqual(new Set([...barn.bugs(id), ...barn.farmBugs(id)].map(idOf)), new Set([blue, pip]));
      assert.equal(player().mining.guideTrips?.[pip] || 0, trips);
      assert.equal(player().mining.guideTrips?.[blue] || 0, 0);
      assert.equal(player().bankroll, balance, 'only the five hauls and medicine may change the bankroll');
      assert.equal(offerings, 0);
      assert.equal(barn.shaftPaid(id), false);
    }
    async function duty(trips) {
      const ledger = control('guide-duty');
      await ledger.waitFor();
      const text = await ledger.innerText();
      assert.match(text, /Pip/i);
      assert.ok(text.replace(/\s/g, '').includes(trips + '/5'), text);
      checkBarn(pip, trips);
    }

    checkBarn(blue, 0);
    await use(control('mine-pyramid'));
    await control('ritual-guide').waitFor();
    assert.match(await page.locator('.rite-script').innerText(), /Pip/);
    assert.equal(await page.locator('[data-test=ritual-cross]:enabled').count(), 0);
    assert.doesNotMatch(await page.locator('body').innerText(), hiddenUntilChamber);
    await shot('assignment');
    await use(control('ritual-guide'));
    await duty(0);
    await shot('assigned');

    const cdp = touch ? await ctx.newCDPSession(page) : null;
    const moment = control('guide-walk');
    const phase = name => page.locator('[data-test=guide-walk][data-phase=' + name + ']').waitFor();
    const mine = page.locator('.m-mine button');
    // The first five training shifts face straight down the tunnel. Use
    // actual controls until the encounter begins at its randomized distance.
    async function hold(action, until) {
      const walking = action === 'walk';
      if (touch) {
        const target = walking ? page.locator('.m-stick') : mine;
        await target.waitFor();
        const box = await target.boundingBox();
        const point = { x: box.x + box.width / 2, y: box.y + box.height * (walking ? .1 : .5) };
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      } else if (walking) await page.keyboard.down('w');
      else { await mine.hover(); await page.mouse.down(); }
      try { return await until(); }
      finally {
        if (touch) await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        else if (walking) await page.keyboard.up('w');
        else await page.mouse.up();
      }
    }
    async function sceneTarget() {
      const target = page.locator('.m-moment-target');
      await page.waitForFunction(() => {
        const el = document.querySelector('.m-moment-target');
        if (!el) return false;
        const r = el.getBoundingClientRect();
        return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
      }, null, { timeout: 5000 });
      const box = await target.boundingBox(), x = box.x + box.width / 2, y = box.y + box.height / 2;
      if (touch) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    }
    async function playMoment(trip) {
      await phase(['block', 'snatch', 'ambush', 'cavein', 'collapse'][trip - 1]);
      assert.match(await moment.innerText(), /SHAFT 7/i);
      if (trip === 1) {
        assert.match(await moment.innerText(), /reach for your geiger/i);
        if (touch) await shot('block');
      }
      await phase(['check', 'thief', 'hurt', 'pinned', 'reach'][trip - 1]);
      await moment.locator('.m-moment-script').waitFor();
      assert.doesNotMatch(await moment.innerText(), hiddenUntilChamber);
      if (trip === 1) {
        await shot('guard');
        if (onFarm) return use(control('walk-skip'));
        if (touch) await use(control('walk-comfort'));
        else await sceneTarget();
        await phase('trust');
      } else if (trip === 2) {
        await shot('thief');
        const where = () => page.evaluate(() => window.__acidMine.pos.x);
        const start = await where();
        if (touch) await use(control('walk-signal'));
        else await page.keyboard.down('w');
        await phase('run');
        const sprint = control('walk-run');
        if (touch) {
          const box = await sprint.boundingBox();
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart',
            touchPoints: [{ x:box.x+box.width/2, y:box.y+box.height/2 }] });
        }
        try {
          await moment.getByText('He’s getting away!').waitFor();
          await shot('chase');
          assert.ok(await where() > start+.35, 'the chase moves the miner in the live shaft');
          if (onFarm) return; // Reload while running, with the pick still missing.
          await phase('pursuit');
          await shot('pounce');
        } finally {
          if (touch) await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd',touchPoints:[] });
          else await page.keyboard.up('w');
        }
      } else if (trip === 3) {
        await shot('hurt');
        if (touch) await use(control('walk-wrap'));
        else await sceneTarget();
        await phase('bandage');
      } else if (trip === 4) {
        await shot('pinned');
        for (let i=0; i<2; i++) {
          await phase('pinned');
          if (touch) await use(control('walk-lift-beam'));
          else await sceneTarget();
          await phase('lever');
        }
        await phase('loose');
      } else {
        await shot('reach');
        await sceneTarget();
        for (let i = 0; i < 2; i++) {
          await phase('reach');
          if (touch) await use(control('walk-pull'));
          else await control('walk-pull').press('Enter');
        }
        await phase('safe');
        await page.locator('[data-test=walk-answer]:enabled').waitFor();
        await shot('safe');
        await use(control('walk-answer'));
        assert.ok(await page.evaluate(([miner, guide]) =>
          JSON.parse(localStorage.getItem('acidMine.returnLine.' + miner) || '[]').includes(guide), [id, pip]));
      }
      await control('walk-lift').waitFor();
      if ([3,4].includes(trip)) await shot(trip === 3 ? 'wrapped' : 'free');
      if (trip < 3) await shot(trip === 1 ? 'trust' : 'pick-returned');
      assert.match(await control('walk-lift').innerText(), /keep mining/i);
      await use(control('walk-lift'));
    }

    for (let trip = 1; trip <= 5; trip++) {
      const start = await shiftAction(control('mine-clock-in'), 'start');
      assert.equal(start.shaft, '7');
      assert.equal(start.training, trip);
      assert.equal(start.bug.id, pip);
      assert.equal(start.guideTripNumber, trip);
      function unpaid() {
        const active = mines.doc.active[id];
        assert.equal(active?.id, start.shiftId);
        assert.equal(active.guideId, pip);
        assert.ok(!active.settlement);
        assert.notEqual(player().mining.lastSettlement?.shiftId, start.shiftId);
        checkBarn(pip, trip - 1);
      }
      unpaid();
      await page.waitForFunction(() => !!window.__acidMine?.bugGuide);
      const before = await page.evaluateHandle(() => {
        const scene = window.__acidMine;
        return { scene, guide: scene.bugGuide, canvas: document.querySelector('.m-canvas'), x: scene.pos.x };
      });
      const approach = () => hold('walk', () => page.waitForFunction(() =>
        window.__acidMine.distanceToPool() < 1.2 || document.querySelector('[data-test=guide-walk]')));
      const encounter = () => moment.waitFor({ state: 'attached', timeout: 30000 });
      if (trip <= 2) await hold('walk', encounter);
      else {
        await approach();
        await hold('mine', encounter);
      }
      const position = await page.evaluate(s => {
        const { x, y } = s.scene.pos;
        return { x, y, walked: x - s.x, id: s.guide.bug.id };
      }, before);
      assert.ok(position.walked >= 1.25);
      assert.equal(position.id, pip);
      await playMoment(trip);
      unpaid();
      assert.equal(await control('guide-trip').count() + await control('ritual').count(), 0);
      const progress = mines.doc.active[id].collected;
      if (trip <= 2) assert.equal(progress, 0);
      else assert.ok(progress > 0 && progress < mines.doc.active[id].capacity, 'mid-bucket intervention ' + progress);
      if (onFarm && trip === 2) {
        await page.reload();
        await duty(trip - 1);
        const resumed = await shiftAction(control('mine-clock-in'), 'start');
        assert.ok(resumed.resumed);
        assert.equal(resumed.shiftId, start.shiftId);
        assert.equal(resumed.guideTripNumber, trip);
        assert.equal(resumed.bug.id, pip);
        await page.waitForFunction(() => !!window.__acidMine?.bugGuide);
      } else {
        await moment.waitFor({ state: 'detached' });
        assert.ok(await page.evaluate(({ s, position, trip }) => {
          const live = window.__acidMine;
          return live === s.scene && live.bugGuide === s.guide && document.querySelector('.m-canvas') === s.canvas &&
            (trip === 2 ? live.pos.x > position.x && live.distanceToPool() < 1.2
              : Math.hypot(live.pos.x - position.x, live.pos.y - position.y) < .01);
        }, { s: before, position, trip }), 'only the pick chase moves the miner, preserving mine, canvas and guide');
      }
      await before.dispose();
      unpaid();

      // The training pool holds a full bucket. Bank it through the normal
      // automatic clock-out, including a fresh press after an interrupted hold.
      if (trip === 1 || (trip === 2 && onFarm)) await approach();
      assert.equal(await moment.count(), 0, 'reloading a shift cannot replay a rescue');
      await hold('mine', () => control('guide-trip').waitFor({timeout:30000}));
      const { result } = mines.completionView(player(), mines.doc.completed[id]);
      assert.equal(mines.doc.active[id], undefined);
      assert.equal(result.shiftId, start.shiftId);
      assert.equal(result.collected, 100);
      assert.deepEqual(result.guideTrip.gift, { acid: 5, amount: 5 });
      assert.ok(result.amount > result.guideTrip.gift.amount);
      assert.equal(result.guideTrip.id, pip);
      assert.equal(result.guideTrip.trips, trip);
      balance = cents(balance + result.amount);
      assert.equal(result.guideTrip.species, start.bug.species);
      assert.deepEqual(result.guideTrip.style, start.bug.style);
      checkBarn(pip, trip);
      assert.equal(await moment.count(), 0);
      const receipt = control('guide-trip');
      await receipt.waitFor();
      assert.match(await control('guide-gift').innerText(), /\+5 acid.*\+\$5/i);
      await receipt.locator('canvas').waitFor();
      assert.match(await control('guide-keepsake').innerText(), [/Quartz/, /washer/, /star/, /blue stone/, /geode/][trip-1]);
      assert.match(await receipt.innerText(), new RegExp('Pip.*' + trip + '/5', 'i'));
      await page.waitForFunction(({ id, shiftId }) => localStorage.getItem('acidMine.seenResult:' + id) === shiftId,
        { id, shiftId: start.shiftId });
      if (trip === 5 && OUT) {
        await receipt.scrollIntoViewIfNeeded();
        await shot('paid');
      }
      if (trip === 3 && !touch) await use(page.getByRole('button', { name:/ANOTHER SHIFT/i }));
      else await page.goto('/mines');
      if (trip === 3) {
        await control('care-nurse').waitFor();
        await shot('lift');
        await use(control('care-nurse'));
        await shot('clinic');
        assert.match(await control('care-pay').innerText(), /500/);
        await use(control('care-pay'));
        const night = page.locator('[data-test=guide-care][data-stage=night]');
        await night.waitFor();
        balance = cents(balance - 500);
        checkBarn(pip, 3);
        if (onFarm) {
          await page.reload();
          await night.waitFor();
          assert.equal(await control('care-pay').count(), 0);
        }
        await night.getByText(/grip loosens/).waitFor();
        await shot('vigil');
        await control('care-home').waitFor();
        await shot('morning');
        await use(control('care-home'));
      }
      await duty(trip);
    }

    assert.match(await control('guide-return').innerText(), onFarm ? /Blue.*Pip.*GFR Farms/i : /Blue.*Pip.*Barn/i);
    await shot('complete');
    await use(control('mine-shaft-13-tab'));
    if (!touch) {
      // Saying no leaves the scout in active duty. A manual return can
      // still be followed by a separate, explicit visit to the Foreman.
      await talk(page, { warning:true, decline:true });
      checkBarn(pip, 5);
      await use(control('guide-return'));
      await control('mine-pyramid').waitFor();
      checkBarn(blue, 5);
      await use(control('mine-pyramid'));
      await page.locator('[data-test=ritual-cross]:enabled').waitFor();
      assert.match(await page.locator('.rite-script').innerText(), /Pip/);
      await shot('ready');
      await use(control('ritual-cross'));
    }
    await talk(page, { warning:true, full:true, touch, shot });
    await control('ritual').waitFor();
    checkBarn(blue, 5);
    assert.equal(await control('guide-walk').count(), 0);
    await crossPassage(page, {
      touch, stopInChamber: !onlyRare, unchanged: () => checkBarn(blue, 5),
      shot: OUT ? shot : undefined,
    });
    if (onlyRare) {
      // One required Rare. The return journey never replays at the pyramid.
      await use(control('ritual-next'));
      while (await control('ritual-next').isVisible()) await use(control('ritual-next'));
      await use(control('ritual-review'));
      assert.deepEqual(await page.locator('.rite-names b').allTextContents(), ['Pip']);
      await shot('last-rare');
    }
    await use(control('ritual-leave'));
    await control('ritual').waitFor({ state: 'detached' });
    if (onlyRare) await home(page, { touch, scout: 'Pip', shot });
    else {
      assert.equal(await control('foreman-story').count(), 0);
      assert.ok(!barn.shaftOffering(id).bugs.some(b => b.spared), 'walking out early gives no reward');
    }
    await control('mine-pyramid').waitFor();
    checkBarn(blue, 5);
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
  console.log('Five full Shaft 7 buckets, the night at the Bug Center, pickaxe, pit, taps, partner return and automatic trap passed on desktop and touch.');
} finally { await browser.close(); }
