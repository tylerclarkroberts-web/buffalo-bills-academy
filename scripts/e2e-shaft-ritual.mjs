import { talk, home, hiddenUntilChamber } from './shaft-foreman.mjs';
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
import { crossPassage } from './shaft-passage.mjs';
import { guideTrips } from '../test/support/shaft.js';

const { PLAYWRIGHT_DIR, CHROME_PATH, OUT } = process.env;
const { chromium } = createRequire(PLAYWRIGHT_DIR ? path.resolve(PLAYWRIGHT_DIR, 'index.js') : import.meta.url)('playwright-core');
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  ...(CHROME_PATH ? { executablePath: CHROME_PATH } : { channel: 'chrome' }),
  args: ['--enable-unsafe-swiftshader'],
});

async function check(width, height, { refuseFirst = true } = {}) {
  const touch = width < 900, single = !refuseFirst;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shaft-ritual-'));
  const { app, service, shutdown } = createApp({
    dataDir, staticDir: path.resolve('dist'), devLogin: true, snapshots: false, marketSources: {},
    env: { SHAFT_13_OPEN: 'public', EVENT_THEME: 'off' },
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
    const low = add('brachinus', single ? 9 : 10, 'Pepper');
    const highest = add('sagra', 19, 'Pip');
    const lastRare = add('halobates', single ? 9 : 12, 'Juniper');
    const owned = () => [...barn.bugs(id), ...barn.farmBugs(id)].map(idOf);
    const before = owned();
    guideTrips(barn, id, highest, firstRare);
    const quote = barn.shaftOffering(id);
    assert.deepEqual([quote.eligible, quote.count], single ? [3, 1] : [5, 2]);
    assert.equal(quote.bugs.filter(b => !b.blocked).length, single ? 2 : 4);

    const errors = [], posts = [], prices = [], speech = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && /THREE\.WebGL|Shader Error|INVALID_OPERATION/.test(msg.text())) errors.push(msg.text());
    });
    page.on('request', (r) => {
      const voice = new URL(r.url()).pathname.match(/^\/shaft13\/((?:osama|heeshee|jafar|follower)\w+)\.mp3$/);
      if (voice) speech.push(voice[1]);
      if (r.method() === 'GET' && new URL(r.url()).pathname === '/api/valley/offering') prices.push(r);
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
    async function reachFinal(withPip) {
      const beforePrice = prices.length, beforeSpeech = speech.length;
      await press('mine-pyramid');
      await phase('approach');
      const script = page.locator('.rite-script');
      assert.match(await script.textContent(), /Pip/);
      // Both scouts earned their trips. Changing scouts changes the required name.
      if (!withPip) {
        assert.match(await script.textContent(), /got you home from Seven/);
        await press('ritual-forward');
      }
      const scout = withPip ? 'Pip' : 'Thimble';
      assert.equal(await script.locator('strong').innerText(), scout);
      if (withPip) await shot('approach');
      assert.doesNotMatch(await script.textContent(), hiddenUntilChamber);
      await press('ritual-cross');
      await talk(page,{touch, warning:true});
      assert.equal(await button('guide-walk').count(), 0);
      await crossPassage(page, {
        touch, keyboard: withPip && !touch,
        unchanged: () => { unchanged(); assert.equal(prices.length, beforePrice); },
        shot: withPip && OUT ? shot : undefined,
      });
      assert.equal(speech.length, beforeSpeech, 'no crew lectures or speech in the corridor');
      if (withPip && OUT) await shot('arrival');
      if (withPip) {
        await press('ritual-step-back');
        await phase('chamber');
        await button('py-return').waitFor();
        unchanged();
        assert.equal(prices.length, beforePrice);
        await press('py-interact');
        await phase('arrival');
      }
      await press('ritual-next');
      await phase('demand');
      const speakers = ['Heeshee Mazode','Osama Kash','Jafar','Heeshee Mazode','Osama Kash','Jafar','Heeshee Mazode',
        'Osama Kash','Jafar','Jafar','Jafar',null,'The Follower','Osama Kash'];
      for (const [line,who] of speakers.entries()) {
        if (who) assert.equal(await button('ritual-speaker').textContent(), who);
        else assert.equal(await button('ritual-speaker').count(), 0, 'two taps without commentary');
        const text = await script.textContent();
        assert.doesNotMatch(text, /stomp|claw|forgive|pull .* up/i);
        if (line < 12) {
          assert.doesNotMatch(text, hiddenUntilChamber);
          assert.equal(prices.length, beforePrice);
        }
        if (line === 10) assert.match(text, /shirt pocket/);
        if (line === 11) assert.ok(text.includes(scout));
        if (line === 13) assert.match(text, /You can say no.*I saw him do it/);
        if (line === 12) {
          assert.match(text, single ? /Give your guide to the fire.*Sacrifice Pip/is : /Give your guide and the others to the fire.*price to be paid.*door will open.*Sacrifice .*1 other bug/is);
          assert.ok(text.includes(scout));
          assert.equal(prices.length, beforePrice + 1);
        }
        if (withPip && OUT) {
          if (!touch) await page.waitForTimeout(line === 11 ? 1500 : 560);
          await shot('line-'+line);
        }
        await press('ritual-next');
        if (line === 11) await page.locator('.rite-script').getByText(/Sacrifice /).waitFor();
      }
      await phase('choose');
      if (withPip) assert.deepEqual(speech.slice(beforeSpeech), single ? ['followerGuide'] : ['followerMany']);
      const giveaway = /stomp|hang on|ledge|they’ll remember|others will remember|last chance/i;
      assert.doesNotMatch(await script.innerText(), giveaway);
      if (withPip) await shot('choose');
      const pick = page.locator('[data-test=ritual-pick]:enabled').first();
      assert.equal(await script.locator('strong').innerText(), scout);
      assert.match(await script.textContent(), /Your guide/);
      assert.equal(await pick.count(), 0);
      if (single) {
        assert.equal(await button('ritual-forward').count(), 0);
        await page.keyboard.press('ArrowRight');
        assert.equal(await script.locator('strong').innerText(), scout);
      } else {
        assert.ok(await button('ritual-review').isDisabled());
        if (withPip) await press('ritual-forward');
        else await script.getByRole('button', { name: 'Previous bug' }).click();
        if (touch) await pick.tap();
        else await pick.click();
      }
      assert.equal(await button('ritual-review').innerText(), single ? 'Review 1/1' : 'Review 2/2');
      await press('ritual-review');
      await phase('review');
      assert.deepEqual(await script.locator('.rite-names b').allTextContents(), single ? ['Pip'] : ['Pip', 'Thimble']);
      assert.doesNotMatch(await script.innerText(), giveaway);
      if (withPip) await shot('review');
      await press('ritual-begin');
      for (let i = 0; i < quote.count; i++) {
        await phase('farewell');
        assert.doesNotMatch(await script.innerText(), giveaway);
        const carried = i === 0 ? 'Pip' : 'Thimble';
        assert.equal((await script.textContent()).includes('same claw'), carried === scout);
        if (withPip && i === 0 && OUT) {
          if (!touch) await page.waitForTimeout(2300);
          await shot('farewell');
        }
        if (withPip && !touch && i === 0) {
          await page.mouse.move(width / 2, height * .4);
          await page.mouse.down();
          await page.mouse.move(width / 2, height * .18);
          await page.mouse.up();
        } else await press('ritual-throw');
        const stomps = i === quote.count - 1 ? 2 : 3;
        for (let n = 0; n < stomps; n++) {
          await phase('ledge');
          if (withPip && i === 0 && n === 0) await shot('ledge');
          if (withPip && n === 0) {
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
    await talk(page, { touch });
    if (refuseFirst) {
      await reachFinal(true);
      await shot('confirm');
      await press('ritual-leave');
      await exited();
      await home(page, { touch, scout: 'Pip', shot });
      assert.deepEqual(barn.shaftOffering(id).bugs.filter(b => b.spared).map(b => b.name), ['Pip']);
      unchanged();
    }
    await reachFinal(!refuseFirst);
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
    await phase('unlock');
    if (OUT) { await page.waitForTimeout(touch ? 900 : 2950); await shot('unlock'); }
    await phase('open');
    if (!touch) await page.waitForTimeout(4020);
    await shot('open');
    assert.match(await page.locator('.rite-script').textContent(), /gate unlocked/i);
    assert.equal(posts.length, 1);
    assert.deepEqual(owned(), single ? [partner, firstRare, low, lastRare] : [partner, low, lastRare]);
    const paid = barn.shaftOffering(id);
    assert.equal(paid.paid, true);
    assert.deepEqual(new Set(paid.receipt.bugs.map((b) => b.id)), new Set(single ? [highest] : [firstRare, highest]));
    if (!refuseFirst) {
      await press('ritual-walk-out');
      await phase('return');
      await press('py-return');
      for (const zone of ['threshold', 'corridor', 'press', 'inside', 'stairs', 'cavern']) {
        await page.locator('[data-zone=' + zone + ']').waitFor({ timeout: 60000 });
        if (zone === 'corridor') {
          await press('py-stop');
          await shot('back-corridor');
          await press('py-return');
        }
        if (zone === 'stairs') await shot('back-stairs');
      }
      await button('py-interact').waitFor();
      assert.match(await button('py-interact').innerText(), /ride up/i);
      await shot('lift');
      await press('py-interact');
    } else if (touch) await press('ritual-leave');
    else await page.getByRole('button', { name: 'Return to Shaft 13' }).click();
    await exited();
    assert.equal(!!paid.receipt.betrayed, refuseFirst);
    await home(page, { touch, opened: true, betrayed: refuseFirst, scout: 'Pip', shot });
    await button('mine-shaft-13').waitFor();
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
  await check(740, 360, { refuseFirst: false });
  console.log('Shaft 13 automatic trap, rescue, refusal, offering and locker return passed on desktop and touch.');
} finally { await browser.close(); }
