// Run after building, with PLAYWRIGHT_DIR pointing at a folder containing playwright-core.
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.js';
import { earnShaft } from '../test/support/shaft.js';
import { STAGE_CAPS } from '../server/engine/creatures.js';
import { caseFiles } from '../server/valley/mystery.js';
import { individual } from '../server/valley/expedition.js';
import { riverTrails } from '../server/valley/dinosaurTrails.js';
import { crossings, hides, trailGrass } from '../server/valley/dinosaurField.js';
import { traces } from '../server/valley/traces.js';
import { haunts } from '../server/valley/haunts.js';
import { lampSeconds, leaveSite } from '../server/valley/nightShift.js';
import { home } from '../server/valley/world.js';
import { cuts, sessionCuts, fieldCuts } from '../client/src/valley/soundBank.js';

const { chromium } = createRequire(
  process.env.PLAYWRIGHT_DIR ? path.resolve(process.env.PLAYWRIGHT_DIR, 'index.js') : import.meta.url
)('playwright-core');
const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'early-shift-'));
const out = process.env.OUT;
const profiling = process.env.VALLEY_PERF === '1';
if (out) fs.mkdirSync(out, { recursive: true });
// Hold the lighting near midmorning while keeping real elapsed time for collisions.
let morning = 1020000 - (Date.now() % 2400000);
const app = createApp({
  now: () => Date.now() + morning,
  dataDir,
  staticDir: path.resolve('dist'),
  devLogin: true,
  snapshots: false,
  marketSources: {},
  env: { SHAFT_13_OPEN: 'public', EVENT_THEME: 'off' },
});
const server = app.app.listen(0, '127.0.0.1');
app.valley.attach(server);
await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port;
const world = app.valley.world;
const county = process.env.VALLEY_INSPECTOR === '1';
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args: ['--enable-unsafe-swiftshader'],
});
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, msg, timeout = 15000) {
  const end = Date.now() + timeout;
  while (!fn()) {
    if (Date.now() > end) throw new Error(msg);
    await sleep(40);
  }
}
async function play(width, height) {
  const phone = width < 1000;
  const quiet = county && width === 390;
  const ctx = await browser.newContext({
    viewport: { width, height },
    hasTouch: phone,
    isMobile: phone,
    deviceScaleFactor: profiling ? (phone ? 2 : 1.25) : 1,
    reducedMotion: quiet ? 'reduce' : 'no-preference',
  });
  const page = await ctx.newPage();
  // Check playback in the built client, including the asset URL and native decoder.
  await page.addInitScript(() => {
    const clips = new WeakMap();
    window.valleyFX = [];
    const read = Response.prototype.arrayBuffer;
    Response.prototype.arrayBuffer = async function (...args) {
      const bytes = await read.apply(this, args);
      if (this.url.includes('/valley/sfx/')) clips.set(bytes, this.url.split('/').pop());
      return bytes;
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = function (bytes, ...args) {
      const result = decode.call(this, bytes, ...args);
      if (clips.has(bytes)) result.then(buffer => clips.set(buffer, clips.get(bytes)), () => {});
      return result;
    };
    window.valleyCuts = new Set();
    window.sessionCuts = new Set();
    window.fieldCuts = new Set();
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      start.apply(this, args);
      if (clips.has(this.buffer)) window.valleyFX.push(clips.get(this.buffer));
      if (this.buffer?.duration > 48 && args.length === 3) {
        const bank =
          this.buffer.numberOfChannels === 1
            ? window.valleyCuts
            : this.buffer.duration > 80
              ? window.fieldCuts
              : window.sessionCuts;
        bank.add(args[1]);
      }
    };
  });
  let fishLoaded = false;
  const prehistoric = new Set();
  page.on('response', (response) => {
    const model = response.url().match(/dinosaur-(heads|bodies)[-.].*glb/);
    if (response.ok() && model) prehistoric.add(model[1]);
    if (response.ok() && /bothriolepis[-.].*glb/.test(response.url())) fishLoaded = true;
  });
  // Shader link errors can leave a blank layer without throwing a page error.
  page.on('console', (msg) => {
    if (msg.type() === 'error' && /THREE\.WebGL|Shader Error|INVALID_OPERATION/.test(msg.text()))
      errors.push(msg.text());
  });
  page.on('pageerror', (e) => {
    errors.push(e.message);
    console.log(e.stack);
  });
  const shot = async (n) => {
    if (out) await page.screenshot({ path: path.join(out, width + '-' + n + '.png') });
  };
  const name = 'Boot' + width;
  const r = await ctx.request.post(base + '/auth/dev', { data: { name, email: name + '@example.test' } });
  const { id } = await r.json();
  const barn = app.service.barn;
  const level = phone ? 9 : 16;
  const pen = barn.adopt(id, { wildId: name, battleId: name, species: 'lamprima', level });
  earnShaft(barn, id);
  if (!phone) Object.assign(pen, { evo: 1, cap: STAGE_CAPS[1] });
  // Exercise both evolved partner rigs on the trip from the mine to the journal.
  if (phone && process.env.VALLEY_UNDERGROWTH === '1') Object.assign(pen, { evo: 2, cap: STAGE_CAPS[2] });
  world.doc.profiles[id] = home();
  world.doc.profiles[id].stock.wood = 2;
  if (process.env.VALLEY_UNDERGROWTH === '1') world.doc.profiles[id].seen.push('archaea');
  const p = () => world.players[id];
  const click = async (selector) => {
    const l = page.locator(selector);
    await (phone ? l.tap() : l.click());
  };
  const expectField = async (route, skip = false) => {
    await page.waitForSelector('.ev-status, [data-test=valley-arrival]', { timeout: 18000 });
    if (quiet) assert.equal(await page.locator('[data-test=valley-arrival]').count(), 0);
    else if (route === 'Ride') {
      await page.waitForSelector('[data-test=valley-arrival]');
      if (county && !phone && !skip) {
        await page.waitForSelector('[data-shot=tunnel]');
        await page.keyboard.down('s');
        await sleep(300);
        await page.keyboard.up('s');
        await page.keyboard.down('w');
        await sleep(2000);
        await shot('trolley');
        await page.waitForSelector('[data-shot=lift]');
        await page.keyboard.up('w');
        await sleep(700);
        await shot('cart');
        assert.ok(await page.evaluate(() => window.valleyFX.includes('mineCart.mp3')), 'accelerating cart audio');
      } else if (phone) await click('[data-test=arrival-skip]');
      else await page.keyboard.press('Escape');
      await page.waitForSelector('.ev-status');
    }
    assert.ok(await page.locator('.ev-status').isVisible(), route + ' should go straight to play');
  };
  try {
    if (process.env.VALLEY_DEN === '1') {
      const avatar = await ctx.request.post(base + '/api/me/avatar', { data: { kind: 'gen', seed: 'Crew', skinTone: '#b77a52' } });
      assert.ok(avatar.ok());
    }
    if (quiet) await page.addInitScript(() => localStorage.setItem('shaft13-muted', '1'));
    await page.goto(base + '/mines');
    await click('[data-test=mine-shaft-13-tab]');
    await page.getByRole('button', { name: /County jar included.*General Store/i }).waitFor();
    await click('[data-test=mine-shaft-13]');
    await click('[data-test=locker-save]');
    await expectField('Ride');
    await page.waitForTimeout(1200);
    await shot('camp');
    if (process.env.VALLEY_LOCKER === '1') {
      const miner = p(), { run, slot } = miner;
      const site = world.snapshot(miner).plots.find(plot => plot.id === id);
      const mirror = page.locator('[data-test=miner-locker]');
      const locker = '[data-act=main]:has-text("Miner locker")';
      Object.assign(miner, { x: site.x, z: site.z - 3 });
      await page.waitForSelector(locker);
      await shot('my-tent');
      if (phone) await click(locker);
      else await page.keyboard.press('e');
      await mirror.locator('canvas[data-photo-span]').waitFor();
      await mirror.getByLabel('Head width').press('PageDown');
      await mirror.getByLabel('Jaw width').press('ArrowLeft');
      await click('.locker-tabs button:has-text("Gear")');
      await click('[aria-label="Hard hat #ab3931"]');
      await shot('tent-locker');
      await click('[data-test=locker-save]');
      await mirror.waitFor({ state: 'hidden' });
      await until(() => world.minerLooks.get(miner).outfit.helmet === '#ab3931', 'red helmet in camp');
      assert.equal(world.minerLooks.get(miner).outfit.jaw, 99);
      assert.ok(world.minerLooks.get(miner).outfit.headWidth < 100);
      await page.waitForTimeout(350);
      await shot('changed');
      if (phone) await click('[data-act=camp]');
      else await page.keyboard.press('b');
      await page.waitForSelector('[data-act=locker]');
      await shot('camp-menu');
      await click('[data-act=locker]');
      assert.equal(await mirror.getByLabel('Jaw width').inputValue(), '99');
      await click('.locker-tabs button:has-text("Gear")');
      assert.equal(await mirror.locator('[aria-label="Hard hat #ab3931"]').getAttribute('aria-pressed'), 'true');
      await click('[aria-label="Hard hat #32776a"]');
      if (phone) await click('[aria-label=Cancel]');
      else await page.keyboard.press('Escape');
      await mirror.waitFor({ state: 'hidden' });
      await page.waitForSelector(locker);
      assert.equal(p(), miner);
      assert.equal(p().run, run);
      assert.equal(p().slot, slot);
      assert.equal(world.minerLooks.get(miner).outfit.helmet, '#ab3931');
      console.log('Tent, live change, Camp menu and cancel passed', width, height);
      return;
    }
    if (process.env.VALLEY_MEDIC === '1') {
      const wallet = app.service.store.players[id];
      wallet.bankroll = 4;
      p().partner.hp = 0;
      Object.assign(p(), { x: -7, z: 1, hp: 39 });
      await page.waitForSelector('[data-act=main]:has-text("Visit")');
      await shot('tent');
      if (phone) await click('[data-act=main]');
      else await page.keyboard.press('e');
      await page.getByText(/Short on cash/).waitFor();
      assert.ok(await page.locator('[data-act=treat]').isDisabled());
      await click('[aria-label=Close]');
      wallet.bankroll = 15;
      await click('[data-act=camp]');
      await click('[data-act=medic]');
      await page.waitForSelector('[data-act=treat]:enabled');
      assert.match(await page.locator('[data-act=treat]').innerText(), /\$10/);
      await shot('medic');
      await click('[data-act=treat]');
      await page.getByText(/both in perfect health/).waitFor();
      assert.equal(wallet.bankroll, 5);
      assert.equal(p().hp, 100);
      assert.equal(p().partner.hp, p().partner.maxHp);
      assert.equal(await page.locator('[data-act=treat]').count(), 0);
      console.log('Medic tent passed', width, height);
      return;
    }
    await page.waitForSelector('[data-act=guide]:has-text("Inspector")', { timeout: 4000 });
    if (county) {
      const h = world.profile(p());
      const use = async () => phone ? click('[data-act=main]') : page.keyboard.press('e');
      const readLesson = async (name, title) => {
        await page.waitForSelector('.ev-lesson:has-text("' + title + '")');
        assert.equal(world.snapshot(p()).lesson, name);
        assert.ok(await page.locator('.ev-lesson').evaluate(el => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight));
        await shot(name + '-lesson');
        const { hp, ready, wind } = p().guardian;
        await sleep(phone ? 400 : 1650);
        assert.deepEqual([p().guardian.hp, p().guardian.ready, p().guardian.wind], [hp, ready, wind]);
        if (phone) await click('[data-act=continue]');
        else await page.keyboard.press(name === 'notebook' ? 'Escape' : 'Enter');
        await page.waitForSelector('.ev-lesson', { state: 'detached' });
      };
      await click('[data-act=menu]');
      await shot('kit');
      await click('[data-act=controls]');
      await click('summary:has-text("Moving")');
      await page.getByText(/Toggle Sneak/).waitFor();
      await shot('controls');
      await click('[aria-label=Close]');
      await click('[data-act=menu]');
      await click('[data-act=settings]');
      await page.locator('.ev-settings select').selectOption('low');
      await page.locator('.ev-settings select').selectOption('auto');
      await click('[aria-label=Close]');
      await click('[data-act=camp]');
      await shot('services');
      await click('[aria-label=Close]');
      Object.assign(p(), { x: -2, z: -72, vx: 0, vz: 0 });
      Object.assign(p().partner, { x: 0, z: -72 });
      await page.waitForSelector('[data-act=main]:has-text("Take notebook")');
      await sleep(900);
      await shot('inspector');
      await page.waitForSelector('.ev-transmission', { timeout: 7500 });
      const radio = await page.evaluate(() => window.valleyFX.filter(n => n === 'inspector.wav').length);
      assert.equal(radio, quiet ? 0 : 1, 'inspector audio respects mute, caption always visible');
      await shot('radio');
      await use();
      await until(() => h.notebook, 'take notebook');
      await readLesson('notebook', 'Inspector’s notebook');
      await page.waitForSelector('[data-act=main]:has-text("Engage")');
      assert.ok(world.snapshot(p()).wilds.every(w => w.county));
      assert.equal(await page.locator('.ev-actions button').count(), 1);
      await shot('engage');
      await click('[data-act=journal]');
      await page.getByText(/First catch · Arthropleura/).waitFor();
      assert.equal(await page.locator('[data-act=survey]').count(), 0);
      await shot('log');
      await click('[data-act=browse]');
      await page.waitForSelector('[data-act=survey]');
      await click('[data-act=notebook]');
      await page.waitForSelector('.ev-notebook');
      await shot('notebook');
      await click('summary:has-text("First catch tips")');
      await page.getByText(/white line crosses green/).waitFor();
      await page.waitForSelector('[data-act=casefile]');
      await click('[aria-label=Close]');
      await click('[aria-label=Map]');
      await page.waitForSelector('.ev-chart');
      await shot('survey-route');
      await click('[aria-label=Close]');
      await page.waitForSelector('[data-act=main]:has-text("Engage")');
      const w = p().guardian;
      await use();
      await until(() => p().hunt === w.id, 'claim county specimen');
      await readLesson('dodge', 'Get out of the red');
      if (phone) await click('[data-act=dodge]');
      else await page.keyboard.press('Space');
      await readLesson('catch', 'Close the lid on green');
      await page.waitForSelector('[data-act=capture]');
      assert.equal(await page.locator('[data-act=tag]').count(), 0);
      await shot('county-jar');
      for (let i = 0; i < 4 && !p().haul.length; i++) {
        await until(() => w.ready > 0 && (w.window-w.ready)%1.6 > .48 && (w.window-w.ready)%1.6 < .79, 'jar timing', 20000);
        if (phone) await click('[data-act=capture]');
        else await page.keyboard.press('c');
        await sleep(450);
      }
      assert.equal(p().haul[0]?.species, 'arthropleura');
      assert.equal(app.service.shop.jars(id), 0);
      await page.waitForSelector('[data-act=guide]:has-text("Bank specimen")');
      Object.assign(p(), { x: -2, z: -66 });
      await until(() => h.countyCatch === 'first', 'bank free starter');
      assert.ok(barn.bugs(id).some(a => a.species === 'arthropleura'));
      assert.deepEqual(h.reports, []);
      assert.equal(h.countyLessons, 3);
      // Finish the last card on the way back in. The earlier surveys and
      // discoveries are fixtures, the filing and clearance use the camp ring.
      await page.waitForSelector('.ev-homecoming button');
      await click('.ev-homecoming button');
      Object.assign(h, {
        cards: [1, 2, 0], reports: [1, 2], tagged: ['hallucinochrysa'], notes: { hallucinochrysa: ['strike'] },
      });
      // All viewports share a world. Restore the nearby lacewing after the previous deposit.
      world.spawn(world.wilds.find(w => w.id === 'hallucinochrysa-0'));
      Object.assign(p(), { x: -2, z: -72, samples: [0] });
      await until(() => !p().safe, 'outside the camp ring');
      await page.waitForSelector('[data-act=sneak]');
      if (phone) await click('[data-act=sneak]');
      else await page.keyboard.press('q');
      await until(() => p().sneaking, 'toggle sneak near movement keys');
      if (phone) await click('[data-act=sneak]');
      else await page.keyboard.press('h');
      await until(() => !p().sneaking, 'stand up');
      await page.waitForSelector('[data-act=guide]:has-text("File at camp")');
      Object.assign(p(), { x: -2, z: -66 });
      await page.waitForSelector('.ev-homecoming:has-text("Cleared to catch")');
      await sleep(410);
      await shot('clearance');
      assert.ok(h.clearance?.jar);
      if (phone) await click('.ev-homecoming button');
      else await page.keyboard.press('Enter');
      await page.waitForSelector('[data-act=guide]:has-text("Ready to catch")');
      await click('[data-act=guide]');
      await sleep(380);
      await shot('first-hunt');
      await click('[data-act=journal]');
      await page.getByText(/Tupperware jar is on the county/).waitFor();
      await shot('cleared-log');
      await click('[aria-label=Close]');
      const lead = world.snapshot(p()).guide;
      const target = world.wilds.find(b => b.id === lead.id);
      assert.equal(target.species, 'hallucinochrysa');
      Object.assign(p(), { x: target.x, z: target.z + 2 });
      Object.assign(p().partner, { x: target.x, z: target.z });
      Object.assign(target, { hp: 2, exposed: world.t + 10 });
      await page.waitForSelector('[data-act=main]:has-text("Engage")');
      await use();
      await page.waitForSelector('[data-act=capture]');
      // Hold the pulse in green while a slow software renderer dispatches the tap.
      const pulse = setInterval(() => { if (target.ready) target.ready = target.window - .8; }, 25);
      try {
        await page.waitForSelector('.ev-pulse[data-open="true"]');
        await shot('survey-jar');
        if (phone) await click('[data-act=capture]');
        else await page.keyboard.press('c');
        await page.waitForSelector('[data-act=guide]:has-text("Bank catch")', { timeout: 5000 });
      } finally { clearInterval(pulse); }
      assert.equal(h.clearance.jar, false);
      Object.assign(p(), { x: -2, z: -66 });
      await until(() => !h.clearance.guiding, 'first regular deposit');
      assert.ok(barn.bugs(id).some(a => a.species === target.species));
      console.log('Inspector radio, free catch, survey clearance and first regular deposit passed', width, height);
      return;
    }
    if (profiling) return await measureValley(page, p, shot);
    if (process.env.VALLEY_UNDERGROWTH === '1') {
      assert.equal(p().partner.evo, phone ? 2 : 1);
      if (phone) await click('[data-act=journal]');
      else await page.keyboard.press('j');
      await page.getByLabel('Region', { exact: true }).selectOption('undergrowth');
      await page.waitForSelector('[data-species=archaea]');
      assert.equal(await page.locator('[data-species]').count(), 7);
      await click('[data-species=archaea] summary');
      await page.waitForSelector('[data-species=archaea] details[open] .ev-checklist');
      assert.match(await page.locator('[data-species=archaea]').innerText(), /Relic · Rare/i);
      assert.match(await page.locator('[data-species=deinocroton]').innerText(), /Relic · Uncommon/i);
      await shot('addendum');
      await click('[data-species=archaea] [data-act=journal-card]');
      const card = page.locator('[data-test=fact-card][data-species=archaea]');
      await card.locator('[data-test=fact-relic]').waitFor();
      assert.equal(await card.locator('.bf-rarity').textContent(), 'Rare');
      const sheet = card.locator('[data-test=fact-sheet]');
      await sheet.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
      assert.ok(await sheet.evaluate(el => el.scrollWidth <= el.clientWidth + 1), 'field card fits');
      await shot('relic-card');
      await click('[data-test=fact-close]');
      await card.waitFor({ state: 'detached' });
      await click('[data-pin=archaea]');
      await until(() => world.profile(p()).pin === 'archaea', 'track spider hunter');
      await click('[data-act=journal]');
      await click('[data-act=history]');
      await page.waitForSelector('[data-history=campanile]');
      assert.equal(await page.locator('[data-pin=campanile]').count(), 0);
      await shot('wildlife');
      await click('[data-history=campanile]');
      await until(() => world.profile(p()).waypoint?.x === -111, 'mark the snail');
      assert.ok(!p().hunt);
      Object.assign(p(), { x: -111, z: 307, yaw: 0, safe: false });
      Object.assign(p().partner, { x: -110, z: 307 });
      await until(() => world.profile(p()).history?.includes('campanile'), 'observe snail');
      await shot('snail');
      assert.equal(p().haul.length, 0);
      assert.equal(world.profile(p()).book.length, 0);
      assert.equal(await page.locator('[data-act=capture]').count(), 0);
      if (!phone) {
        const before = morning;
        try {
          morning = (Math.ceil(world.t / 2400) * 2400 + 135) * 1000 - Date.now();
          await until(() => world.sky.night, 'nightfall');
          const spider = world.wilds.find((v) => v.species === 'archaea');
          world.spawn(spider);
          spider.rhythm = 19 - (world.t % 32);
          // Outside the spider’s ambush radius and the nearby wood pickup.
          Object.assign(p(), { x: 99, z: 77, yaw: 0 });
          Object.assign(p().partner, { x: 98, z: 77 });
          await page.keyboard.press('p');
          await until(() => spider.behavior === 'perch' && p().lamp, 'hunter on a dragline');
          await page.waitForSelector('.ev-target');
          const target = page.locator('.ev-target:has-text("Spider hunter")');
          for (let i = 0; i < 5 && !(await target.isVisible()); i++) {
            await page.keyboard.press('Tab');
            await sleep(180);
          }
          await target.waitFor({ timeout: 4000 });
          await shot('hunter');
          await until(() => spider.behavior === 'feed', 'hunter catches its prey');
          await page.waitForTimeout(850);
          await shot('feeding');
          await click('.ev-target:has-text("Spider hunter") [data-act=inspect]');
          await until(() => world.profile(p()).seen.includes('archaea'), 'inspect spider hunter');
        } finally {
          morning = before;
        }
      }
      console.log(width + ' x ' + height + ' undergrowth passed');
      return;
    }
    if (process.env.VALLEY_DEN === '1') {
      await denTrip({ p, page, ctx, click, phone, shot, expectField });
      console.log(width + ' x ' + height + ' hidden cave passed');
      return;
    }
    if (process.env.VALLEY_NIGHT === '1') {
      await nightTrip({ p, page, click, phone, shot });
      console.log(width + ' x ' + height + ' night shift passed');
      return;
    }
    if (process.env.VALLEY_RESCUES === '1') {
      await rescueTrip({ p, page, click, phone, shot, id, expectField });
      console.log(width + ' x ' + height + ' rescues passed');
      return;
    }
    if (process.env.VALLEY_DINOS === '1') {
      await dinosaurTrip({ p, page, click, phone, shot, expectField });
      assert.equal(prehistoric.size, 2, 'both Blender libraries reached the crossing');
      assert.ok(await page.evaluate((id) => window.sessionCuts.has(id), sessionCuts.flight[0]), 'pursuit score');
      const played = await page.evaluate(() => [...window.valleyCuts]);
      for (const id of ['roar', 'shriek', 'sail'])
        assert.ok(played.includes(cuts[id][0]), id + ' sounded during the encounter');
      console.log(width + ' x ' + height + ' dinosaur encounter passed');
      return;
    }
    if (process.env.VALLEY_FIELD === '1') {
      await fieldTrip({ p, page, click, phone, shot });
      console.log(width + ' x ' + height + ' field trip passed');
      return;
    }
    if (!phone) {
      await click('[aria-label="Map"]');
      await page.waitForSelector('.ev-chart');
      app.valley.clients.get(id).terminate();
      await page.waitForSelector('.ev-screen [role=alert]');
      await page.getByText('Rejoin', { exact: true }).click();
      await expectField('Rejoin');
      assert.equal(await page.locator('.ev-overlay').count(), 0, 'a reconnect should restore field controls');
    }
    await click('[aria-label="Map"]');
    assert.equal(
      await page
        .locator('.ev-split')
        .getByText(/stone arch/i)
        .count(),
      0
    );
    assert.equal(await page.locator('.ev-chart circle[fill="#73ffe6"]').count(), 0);
    const chart = page.locator('.ev-chart');
    await chart.waitFor();
    assert.equal(await chart.locator('image').count(), 2, 'land and tide share the same view');
    const bounds = await chart.boundingBox();
    assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= height, 'the whole chart fits');
    await shot('chart');
    await click('.ev-chart');
    await until(() => world.profile(p()).waypoint, 'custom map marker');
    await click('button:has-text("Clear marker")');
    await until(() => !world.profile(p()).waypoint, 'clear marker');
    await click('[aria-label="Close"]');
    await click('[data-act=menu]');
    await click('[data-act=settings]');
    await page.locator('.ev-settings select').selectOption('low');
    await page.locator('.ev-settings input[type="range"]').first().fill('30');
    await page.waitForSelector('.ev-settings output:has-text("30%")');
    await shot('options');
    await page.locator('.ev-settings select').selectOption('auto');
    await click('[aria-label="Close"]');
    const before = { x: p().x, z: p().z, run: p().run };
    await click('[data-act=menu]');
    // A loaded camp theme replaces the earlier cello cue during this visit.
    await page.waitForFunction((id) => window.fieldCuts.has(id), fieldCuts.camp[0], { timeout: 12000 });
    await click('[data-test=arrival-replay]');
    await page.waitForSelector('[data-test=valley-arrival]');
    await page.waitForSelector('[data-test=arrival-skip]');
    assert.equal(await page.locator('.ev-stick, .ev-compass').count(), 0);
    if (!phone) {
      const frame = world.frame;
      await page.keyboard.down('w');
      await page.keyboard.press('m');
      await until(() => world.frame >= frame + 8, 'simulation advances during the film');
      await page.keyboard.up('w');
      assert.ok(await page.locator('.ev-overlay').isHidden());
    }
    if (!phone)
      await page.waitForFunction((id) => window.sessionCuts.has(id), sessionCuts.valley[0], { timeout: 14000 });
    if (phone && out) await sleep(width < 500 ? 1800 : 4600);
    await shot('arrival');
    assert.deepEqual({ x: p().x, z: p().z, run: p().run }, before, 'replay cannot move or restart the miner');
    assert.equal(await page.getAttribute('[data-act=sound]', 'aria-pressed'), 'true');
    await click('[data-act=sound]');
    await page.waitForSelector('[data-act=sound][aria-pressed=false]');
    if (phone) await click('[data-test=arrival-skip]');
    else await page.keyboard.press('Escape');
    await page.waitForSelector('.ev-status');
    assert.ok(await page.locator('[data-test=valley-arrival]').isHidden());
    assert.ok(await page.locator('.ev-overlay').isHidden(), 'skipping must not open the menu');
    assert.equal(await page.getAttribute('[data-act=sound]', 'aria-pressed'), 'false');
    await click('[data-act=sound]');
    await page.waitForSelector('[data-act=sound][aria-pressed=true]');
    const inspect = async () => {
      await page.waitForSelector('[data-act=inspect]');
      const boot = world.wilds.find((a) => a.boot);
      assert.equal(p().partner.level, level);
      assert.ok((await page.locator('.ev-target strong').textContent()).includes('Lv ' + level));
      await shot('near');
      if (phone) await click('[data-act=inspect]');
      else await page.keyboard.press('i');
      await page.waitForSelector('[data-test=fact-card][data-species=hallucinochrysa]');
      await until(() => world.doc.profiles[id].seen.includes('hallucinochrysa'), 'journal records lacewing');
      const fieldNote = await page.locator('.bf-field-note').innerText();
      assert.ok(fieldNote.includes('Barn at Lv ' + boot.level));
      assert.ok((await page.locator('.bf-field .bf-kicker').textContent()).includes('Hunt Lv ' + level));
      assert.ok(!p().hunt);
      await sleep(400);
      await shot('card');
      if (phone) await click('[data-test=fact-close]');
      else await page.keyboard.press('Escape');
      await page.waitForSelector('[data-test=fact-card]', { state: 'detached' });
    };
    await click('[data-act=camp]');
    await click('summary:has-text("tailings box")');
    await click('[data-act=sift]');
    await until(() => barn.bugs(id).some((b) => b.tailings && b.fossil), 'camp tailings box');
    await page.waitForSelector('[data-act=sift]:disabled');
    await page.getByText('Build', { exact: true }).first().click();
    await page.waitForSelector('.ev-plan');
    await click('button:has-text("lamp ·")');
    await click('button:has-text("Rotate")');
    await shot('build');
    await click('button:has-text("Place lamp")');
    await until(() => world.doc.profiles[id].layout.length === 2, 'place lamp');
    assert.equal(world.doc.profiles[id].stock.wood, 1);
    assert.equal(world.doc.profiles[id].layout[1].yaw, Math.PI / 2);
    await click('button:has-text("Pack up lamp")');
    await until(() => world.doc.profiles[id].stock.wood === 2, 'refund lamp');
    await click('[aria-label="Close"]');
    if (phone) {
      await click('[data-act=run]');
      const box = await page.locator('.ev-stick').boundingBox();
      const cdp = await ctx.newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: box.x + box.width / 2, y: box.y + 5 }],
      });
      await until(() => p()?.z < 5 && p()?.running, 'touch run');
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await click('[data-act=run]');
      assert.equal(await page.locator('[data-act=dodge]').count(), 0, 'no combat strip in camp');
      Object.assign(p(), { x: -21, z: -72, vx: 0, vz: 0 });
      await click('[data-act=dodge]');
      await until(() => p()?.timers.dodge, 'touch dodge');
      await click('[data-act=scan]');
      await click('[data-act=track]');
      assert.ok(p().scan > world.t);
      await click('[data-act=journal]');
      await page.waitForSelector('.ev-page');
      await page.waitForSelector('.ev-research:has-text("No spare jars")');
      await shot('journal');
      await click('.ev-how summary:has-text("How do I study")');
      await page.waitForSelector('.ev-how[open]:has-text("Sneak")');
      await click('.ev-how summary:has-text("How do I study")');
      for (const item of ['jar', 'jar-mayo']) {
        assert.ok((await ctx.request.post(base + '/api/shop/buy', { data: { id: item } })).ok());
      }
      const select = page.getByLabel('Next jar');
      await select.selectOption('jar-mayo');
      await until(() => p().jarChoice === 'jar-mayo', 'choose the mayo jar');
      await page.waitForSelector('.ev-research:has-text("Narrow green")');
      await shot('stocked');
      await click('[aria-label="Close"]');
      const boot = world.wilds.find((a) => a.boot);
      world.spawn(boot);
      Object.assign(p(), { x: -11, z: -65, dodge: 0 });
      await inspect();
      await click('[data-act=journal]');
      await click('[data-species=hallucinochrysa] summary');
      await page.waitForSelector('[data-species=hallucinochrysa] details[open] .ev-checklist');
      await shot('checklist');
      await click('[data-act=journal-card]');
      await click('[data-test=fact-close]');
      await click('[aria-label="Close"]');
    } else {
      // Visit the old marsh lacewing along the new north trail.
      await page.keyboard.down('w');
      await until(() => p()?.speed > 4 && !p()?.running, 'walk');
      await page.keyboard.down('Shift');
      await until(() => p()?.running && p().speed > 9, 'sprint');
      await sleep(470);
      await shot('run');
      await until(() => p()?.z < -59, 'approach boot');
      await page.keyboard.up('Shift');
      await until(() => p()?.z < -64, 'inside ring');
      await page.keyboard.up('w');
      Object.assign(p(), { x: -18, z: -65, vx: 0, vz: 0 });
      await inspect();
      await page.keyboard.down('w');
      await until(() => p()?.z < -69, 'leaving camp', 26000);
      await page.keyboard.up('w');
      const w = world.wilds.find((a) => a.boot);
      await page.waitForTimeout(320);
      await shot('hunt');
      await page.keyboard.press('e');
      await until(() => p()?.hunt === w.id, 'claim boot');
      await page.keyboard.press('q');
      await until(() => w.ready > 0, 'expose boot', 18000);
      await page.waitForSelector('[data-act=tag]');
      await shot('tag');
      await page.keyboard.press('c');
      await sleep(170);
      assert.ok(p().hunt && !world.profile(p()).tagged.length, 'Catch must never release a bug');
      const h = world.profile(p());
      for (let i = 0; i < 3 && !h.tagged.length; i++) {
        await until(
          () => w.ready > 0 && (w.window - w.ready) % 1.6 > 0.57 && (w.window - w.ready) % 1.6 < 0.81,
          'tag pulse',
          17000
        );
        await page.keyboard.press('g');
        await sleep(240);
      }
      assert.deepEqual(h.tagged, ['hallucinochrysa']);
      assert.equal(p().haul.length, 0);
      assert.equal(p().hunt, null);
      // Complete the reports in the fixture, then try to catch without a jar.
      Object.assign(h, {
        reports: [0, 1, 2],
        notes: { hallucinochrysa: ['strike'] },
        tagged: [...h.tagged, 'isotelus', 'darwinylus'],
        areas: [0, 1, 2],
        cards: [0, 1],
      });
      world.spawn(w);
      Object.assign(p(), { x: -18, z: -73, hp: 100, vx: 0, vz: 0 });
      await page.waitForSelector('[data-act=main]:enabled:has-text("Engage")');
      await page.keyboard.press('e');
      await until(() => p()?.hunt === w.id, 'reclaim boot');
      await page.keyboard.press('q');
      await until(() => w.ready > 0, 'expose after research', 18000);
      await page.waitForSelector('.ev-target:has-text("No jars")');
      assert.equal(await page.locator('[data-act=capture]').count(), 0);
      await page.keyboard.press('c');
      await sleep(150);
      assert.ok(p().hunt && !p().haul.length, 'C cannot catch or release a researched hunt without a jar');
      await shot('no-jars');
      const purchase = await ctx.request.post(base + '/api/shop/buy', { data: { id: 'jar' } });
      assert.ok(purchase.ok());
      await page.waitForSelector('[data-act=capture]');
      await shot('seal');
      for (let i = 0; i < 3 && !p().haul.length; i++) {
        await until(
          () => w.ready > 0 && (w.window - w.ready) % 1.6 > 0.56 && (w.window - w.ready) % 1.6 < 0.85,
          'seal pulse',
          17000
        );
        await page.keyboard.press('c');
        await sleep(240);
      }
      assert.equal(p().haul.length, 1);
      await page.waitForFunction((id) => window.sessionCuts.has(id), sessionCuts.glass[0], { timeout: 4000 });
      assert.equal(app.service.shop.jars(id), 0);
      assert.equal(p().haul[0].level, w.level, 'the hunt level stays in the valley');
      await page.keyboard.down('s');
      await until(() => p().safe, 'bank haul');
      await page.keyboard.up('s');
      assert.ok(barn.bugs(id).some((b) => b.species === 'hallucinochrysa'));
      await page.waitForSelector('.ev-homecoming');
      await sleep(500);
      await shot('deposit');
      await click('.ev-homecoming button');
      await page.waitForSelector('.ev-status');
      await click('[data-act=camp]');
      await page.waitForSelector('.ev-page:has-text("Last deposit")');
      await click('summary:has-text("Exhibits & tents")');
      await click('button:has-text("Amber"):not([disabled])');
      await until(() => world.profile(p()).canvas === 1, 'first canvas');
      await click('[aria-label="Close"]');
      // Stage an unthreatened approach to the real ford and run until water slows us.
      Object.assign(p(), { x: 3, z: -103, vx: 0, vz: 0 });
      await sleep(600);
      await page.keyboard.down('Shift');
      await page.keyboard.down('w');
      await until(() => p()?.depth > 0.3 && p().running && p().speed > 4.5, 'wading in river');
      await until(() => p()?.depth > 0.35, 'midstream');
      await page.waitForTimeout(450);
      await shot('wade');
      await page.keyboard.up('w');
      await page.keyboard.up('Shift');
      await click('[aria-label="Map"]');
      await page.waitForSelector('.ev-chart');
      await shot('map');
      await click('[aria-label="Close"]');
      // A trip left in the wild is still live. Never strand a returning player in the film.
      const run = p().run;
      await page.reload();
      await click('[data-test=mine-resume-valley]');
      await expectField('Field resume');
      assert.equal(p().run, run);
      assert.ok(!p().safe);
      Object.assign(p(), { x: 0, z: 8 });
      await until(() => p().safe, 'back from ford');
    }
    // A real touch or keyboard interaction starts a personal trail in the outer valley.
    await click('[data-act=journal]');
    await page.locator('[aria-label=Region]').selectOption('4');
    await page.locator('[data-pin=mazothairos]').scrollIntoViewIfNeeded();
    await shot('survey');
    await click('[data-act=survey]');
    await until(() => world.profile(p()).route === 4, 'regional survey begins');
    await page.waitForSelector('[data-act=guide]:has-text("Timecard")');
    await click('[data-act=journal]');
    await click('[data-pin=mazothairos]');
    await page.waitForSelector('[data-act=guide]:has-text("Footprints")');
    await click('[data-act=guide]');
    const sign = world.snapshot(p()).guide;
    assert.equal(sign.area, 4);
    Object.assign(p(), { x: sign.x, z: sign.z, vx: 0, vz: 0, dodge: 0 });
    Object.assign(p().partner, { x: sign.x, z: sign.z });
    await page.waitForSelector('[data-act=main]:has-text("Study")');
    await shot('trail');
    await click('[data-act=main]');
    await until(() => world.profile(p()).trails.mazothairos === 1, 'first trail sign');

    // Use dry ground away from spawns so a wild strike can't dismiss the bait kit.
    Object.assign(p(), { x: 0, z: 94, vx: 0, vz: 0, dodge: 0 });
    Object.assign(p().partner, { x: 1, z: 94 });
    assert.ok(!p().safe && p().partner.hp > 0 && !p().sneaking);
    if (phone) await click('[data-act=sneak]');
    else await page.keyboard.press('h');
    await until(() => p()?.sneaking === true, 'sneak in the field');

    const openBait = async () => {
      if (phone) await click('[data-act=bait]');
      else await page.keyboard.press('l');
      await page.waitForSelector('[data-bait=sap]');
    };
    const recipes = ['sap', 'pollen', 'brine'];
    await openBait();
    assert.equal(await page.locator('[data-bait]').count(), recipes.length);
    for (const bait of recipes) {
      assert.ok(await page.locator('[data-bait=' + bait + ']').isDisabled(), bait + ' needs field materials');
    }
    if (phone) await click('[aria-label="Close"]');
    else await page.keyboard.press('Escape');
    await page.waitForSelector('.ev-overlay', { state: 'detached' });

    // The snap from the trail to the road is server-side. Wait for the HUD
    // to face camp from the road (94 m from center, 26 m from the camp ring).
    await page
      .locator('[data-act=home]')
      .filter({ hasText: /Camp · 26 m/ })
      .waitFor();
    // Stage a daytime tube fly 13 m down the slope. Phase four gives it
    // time to cross the view before its next natural meal.
    await click('[data-act=home]');
    await until(() => Math.abs(p().yaw) < 0.01, 'face camp');
    const guest = world.wilds.find((a) => a.id === 'jeholopsyche-1');
    world.spawn(guest);
    const start = { x: -2, z: 81 };
    Object.assign(guest, {
      ...start,
      home: start,
      yaw: 2.5,
      dest: { x: 4, z: 89 },
      wanderAt: world.t + 10,
      rhythm: 72 - (world.t % 64),
    });
    await until(() => {
      const flying = world.snapshot(p()).wilds.find((a) => a.id === guest.id);
      return (
        flying?.inspectable &&
        !flying.owner &&
        flying.altitude > 2 &&
        Math.hypot(flying.x - start.x, flying.z - start.z) > 0.5
      );
    }, 'free flight above 2 m');
    const inspectFly = '.ev-target:has-text("Tube fly") [data-act=inspect]';
    // A gatherable beside the new meadow trail may have focus first.
    await page.waitForSelector('.ev-target');
    if (!(await page.locator(inspectFly).isVisible())) {
      if (phone) await click('[data-act=next]');
      else await page.keyboard.press('Tab');
    }
    await page.waitForSelector(inspectFly);
    await shot('flight');
    if (phone) await click(inspectFly);
    else await page.keyboard.press('i');
    await page.waitForSelector('[data-test=fact-card][data-species=jeholopsyche]');
    await until(() => world.profile(p()).seen.includes(guest.species), 'inspect a flying bug');
    await click('[data-test=fact-close]');
    await page.waitForSelector('[data-test=fact-card]', { state: 'detached' });

    Object.assign(p().items, { wood: 2, resin: 2, fiber: 2, stone: 2 });
    await openBait();
    for (const bait of recipes) await page.waitForSelector('[data-bait=' + bait + ']:enabled');
    await shot('bait');
    await click('[data-bait=pollen]');
    await until(() => p()?.lure?.bait === 'pollen' && p().lure.until > world.t, 'active pollen bait');
    assert.deepEqual(p().items, { wood: 1, resin: 1, fiber: 2, stone: 2 });
    await page.waitForSelector('.ev-overlay', { state: 'detached' });
    await page.waitForSelector('.ev-toast:has-text("Bait set")');
    await shot('bait-field');

    // Back away from the dish. The same live fly must descend and feed on its own.
    p().z = 104;
    await until(
      () => guest.behavior === 'feed' && guest.altitude < 0.1 && Math.hypot(guest.x, guest.z - 94) <= 1.5,
      'fly lands at the pollen'
    );
    await page.waitForSelector('.ev-target:has-text("Studying")', { timeout: 12000 });
    await shot('study');
    await until(() => world.profile(p()).notes?.[guest.species]?.includes('feed'), 'study at bait');
    world.spawn(guest);

    Object.assign(p(), { x: 0, z: 8 });
    await until(() => p().safe, 'home with research');
    await click('[data-act=journal]');
    await click('[data-pin=mazothairos]');
    await until(() => !world.profile(p()).pin, 'clear trail');
    assert.equal(world.profile(p()).trails.mazothairos, 1);
    await page.waitForSelector('.ev-overlay', { state: 'detached' });
    await click('[data-act=journal]');
    await click('[data-act=notebook]');
    await click('[data-act=casefile]');
    await until(() => world.profile(p()).followCase, 'radio tracking');
    const cart = caseFiles[0];
    // A wildlife attack intentionally cuts the radio feed short. Keep this
    // shot quiet so we can test the skip controls on all three viewports.
    for (const w of world.wilds) if (Math.hypot(w.x - cart.x, w.z - cart.z) < 38) w.cooldown = world.t + 10;
    Object.assign(p(), { x: cart.x, z: cart.z + 2, dodge: 0 });
    await page.waitForSelector('[data-act=main]:has-text("Inspect")');
    await page.waitForSelector('text=Field recording');
    await sleep(350);
    await shot('signal');
    await click('[data-act=main]');
    await page.waitForSelector('.ev-case-caption');
    await sleep(520);
    await shot('inspector');
    assert.ok(await page.locator('.ev-case-caption').isVisible());
    if (phone) await click('[data-act=skip-case]');
    else await page.keyboard.press('Escape');
    await page.waitForSelector('.ev-case-caption', { state: 'detached' });
    assert.equal(world.profile(p()).dossier, 1);
    await click('[data-act=journal]');
    await click('[data-act=notebook]');
    await click('summary:has-text("Recovered transmissions")');
    await page.getByText(/cancel the electrician/).waitFor();
    await click('[aria-label=Close]');
    Object.assign(p(), { x: -12, z: 13 });
    world.profile(p()).stock.resin = 1;
    await page.waitForSelector('[data-act=main]:has-text("Cook")');
    await click('[data-act=main]');
    await click('[data-act=cook]');
    await until(() => p().meal > world.t, 'cookfire');
    await click('[aria-label="Close"]');
    Object.assign(p(), { x: 0, z: 8 });
    // The coast floods on the shared clock, even under clear skies in camp.
    const advance = (second) => {
      const local = (Date.now() + morning) % 2400000;
      morning += (2400000 + second * 1000 - local) % 2400000;
    };
    advance(1160);
    await click('[aria-label="Map"]');
    await page.waitForSelector('.ev-forecast:has-text("Seek high ground")');
    await click('.ev-regional summary');
    advance(1280);
    await page.waitForSelector('.ev-forecast:has-text("Western channels")');
    await page.waitForSelector('.ev-forecast strong:has-text("Base camp · Clear")');
    await page.waitForSelector('.ev-regional small:has-text("Salt Flats"):has-text("Coastal squall")');
    const lastRegion = page.locator('.ev-regional small').last();
    await lastRegion.waitFor();
    const row = await lastRegion.boundingBox();
    assert.ok(row.y > 0 && row.y + row.height <= height, 'regional weather opens in view');
    const coast = () => page.locator('.ev-chart image[data-tide]').getAttribute('href');
    const flood = await coast();
    await shot('flood-map');
    await click('.ev-regional summary');
    advance(1425);
    await page.waitForSelector('.ev-forecast:has-text("pulled back")');
    assert.notEqual(await coast(), flood, 'chart follows the changing tide');
    await click('[aria-label="Close"]');
    const visitWeather = async (x, z, expected, name) => {
      Object.assign(p(), { x, z, vx: 0, vz: 0, yaw: 0 });
      Object.assign(p().partner, { x: x + 1, z });
      await page.waitForSelector('.ev-compass:has-text("' + expected + '")');
      await sleep(850);
      await shot(name);
    };
    await visitWeather(-196, -228, 'Great ebb', 'eclipse');
    advance(1860);
    await visitWeather(-226, 82, 'Marsh fog', 'marsh-fog');
    await visitWeather(520, -520, 'Ashfall', 'ashfall');
    await visitWeather(0, 8, 'Clear', 'camp-clear');
    advance(1020);
    await page.waitForSelector('.ev-compass:has-text("clear")');
    // Check a bite telegraph on both keyboard and touch, then leave the lava.
    Object.assign(p(), { x: 36, z: -151, vx: 0, vz: 0, swimming: true, safe: false, hp: 100, dodge: 0 });
    Object.assign(p().partner, { x: 37, z: -151 });
    delete p().shark;
    delete p().inDeep;
    p().timers.shark = p().timers.dodge = 0;
    await page.waitForSelector('.ev-status:has-text("Swimming")');
    await page.waitForSelector('.ev-toast:has-text("Shark")', { timeout: 8500 });
    await sleep(650);
    await shot('swim');
    await click('[data-act=dodge]');
    await until(() => p().dodge > 0 || p().timers.dodge > world.t, 'swim dodge');
    Object.assign(p(), { x: 131, z: -70, vx: 0, vz: 0, dodge: 0, hp: 100 });
    await until(() => p().hp < 100, 'hot lava damage');
    await page.waitForSelector('.ev-toast:has-text("Lava")');
    await shot('lava');
    Object.assign(p(), { x: 131, z: -63, vx: 0, vz: 0 });
    await sleep(520);
    // Reach the spring on the same trip, then switch the live renderer
    // between shadow map sizes and back to adaptive resolution.
    for (const w of world.wilds) if (Math.hypot(w.x - 72, w.z + 161) < 45) w.cooldown = world.t + 90;
    Object.assign(p(), { x: 72, z: -161, dodge: 0 });
    await page.waitForSelector('.ev-compass:has-text("Red Gorge")');
    await until(() => fishLoaded, 'Blender asset reached the river', 12000);
    await click('[data-act=menu]');
    await click('[data-act=settings]');
    for (const detail of phone ? ['medium'] : ['medium', 'high', 'ultra']) {
      await page.locator('.ev-settings select').selectOption(detail);
      await sleep(320);
      assert.equal(await page.locator('.ev-settings select').inputValue(), detail);
    }
    await click('[aria-label="Close"]');
    await sleep(500);
    await shot('gorge');
    await click('[data-act=menu]');
    await click('[data-act=settings]');
    await page.locator('.ev-settings select').selectOption('auto');
    await click('[aria-label="Close"]');
    // Bring one real shared seep within reach. Use the HUD all the way
    // through payment, including the separate load and dispatch steps.
    const player = app.service.store.players[id];
    const opening = player.bankroll;
    const acid = world.doc.nodes.find((n) => n.kind === 'acid' && !(n.until > world.t));
    Object.assign(acid, { x: 84, z: -160.9 });
    const use = async (label) => {
      const selector = '[data-act=main]:has-text("' + label + '")';
      await page.waitForSelector(selector, { timeout: 6000 });
      if (phone) await click(selector);
      else await page.keyboard.press('e');
    };
    if (phone) await click('[data-act=findAcid]');
    else await page.keyboard.press('u');
    await page.waitForSelector('[data-act=guide]:has-text("First Acid")');
    const marker = world.snapshot(p()).guide;
    assert.equal(marker.id, acid.id);
    await click('[data-act=guide]');
    await sleep(700);
    await shot('scout');
    Object.assign(p(), { x: acid.x - 1.9, z: acid.z });
    const mine = page.locator('[data-act=mine]:enabled');
    await mine.waitFor({ timeout: 7500 });
    await shot('seep');
    const touch = phone && await ctx.newCDPSession(page);
    async function press(down) {
      if (!touch) return down ? page.keyboard.down('e') : page.keyboard.up('e');
      // The button disappears as soon as the full pack reaches the client.
      if (!down) return touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      const b = await mine.boundingBox();
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }],
      });
    }
    await press(true);
    await page.waitForSelector('.ev-target progress', { timeout: 5000 });
    await sleep(1200);
    await press(false);
    await page.waitForSelector('[data-act=mine]:has-text("Resume")', { timeout: 3500 });
    assert.ok(!p().acid, 'releasing the pick does not fill a canister');
    await press(true);
    await sleep(4200);
    await shot('mining');
    await until(() => p().acid, 'canister filled', 35000);
    // Simulate lifting the finger after the control has already disappeared.
    await mine.waitFor({ state: 'detached', timeout: 4500 });
    await press(false);
    await sleep(350);
    assert.ok(!(p().timers.dodge > world.t), 'the finishing touch must not trigger a dodge');
    assert.equal(p().acid.value, marker.value);
    await page.waitForSelector('.ev-status:has-text("acid")');
    await shot('canister');
    Object.assign(p(), { x: 0, z: 30 });
    await until(() => p().safe, 'crossed camp boundary');
    assert.ok(p().acid && !world.profile(p()).acid, 'still carrying the acid in camp');
    assert.equal(player.bankroll, opening);
    await page.waitForSelector('[data-act=guide]:has-text("Mine cart")');
    await page.waitForSelector('[data-act=guide]:has-text("17")');
    await shot('homeward');
    await click('[data-act=menu]');
    await click('button:has-text("Face cart to secure")');
    Object.assign(p(), { x: 0, z: 9 });
    await until(() => world.profile(p()).acid, 'canister secured at the cart');
    await click('[data-act=camp]');
    await page.waitForSelector('.ev-page:has-text("First Acid")');
    await click('button:has-text("Face cart")');
    await use('Load cart');
    await until(() => world.profile(p()).acid?.loaded, 'loaded cart');
    assert.equal(player.bankroll, opening);
    await page.waitForSelector('[data-act=main]:has-text("Send")');
    await sleep(400);
    await shot('cart');
    assert.equal(await page.evaluate((id) => window.sessionCuts.has(id), sessionCuts.advert[0]), false);
    await use('Send');
    await until(() => !!world.profile(p()).lastShipment, 'cart through lift');
    assert.equal(player.bankroll, opening + marker.value);
    await page.waitForSelector('.ev-toast:has-text("First Acid delivered")');
    await page.waitForFunction((id) => window.sessionCuts.has(id), sessionCuts.advert[0], { timeout: 4000 });
    await shot('paid');
    await click('[data-act=camp]');
    await page.waitForSelector('.ev-page:has-text("Last shipment")');
    await click('[aria-label="Close"]');
    await click('[data-act=menu]');
    await page.getByText('Return to office', { exact: true }).click();
    await click('[data-test=mine-shaft-13-tab]');
    await page.waitForSelector('[data-test=mine-shaft-13]');
    assert.ok(!p());
    console.log(width + ' x ' + height + ' expedition passed');
  } catch (e) {
    await shot('failed');
    console.log((await page.locator('body').innerText()).slice(0, 500), p() && [p().x, p().z, p().notice]);
    throw e;
  } finally {
    await ctx.close();
  }
}
async function denTrip({ p, page, ctx, click, phone, shot, expectField }) {
  const me = p();
  const snapshot = () => world.snapshot(me);
  const outside = () => {
    const s = snapshot();
    assert.ok(!s.den && !s.nodes.some((n) => n.kind === 'keepsake'), 'no spoilers outside');
  };
  const place = (x, z) => {
    Object.assign(me, { x, z, safe: false });
    Object.assign(me.partner, { x: x + 1, z: z + 1 });
  };
  const walk = async (key, reached, reason) => {
    await page.keyboard.down(key);
    try {
      await until(reached, reason);
    } finally {
      await page.keyboard.up(key);
    }
    await until(() => !me.speed, 'stop walking');
  };
  // Start on the approach. Cross the rock lip in both directions with real movement.
  assert.ok((await ctx.request.post(base + '/api/shop/buy', { data: { id: 'jar' } })).ok());
  const catchInHand = { species: 'isotelus', level: 2, id: 'previous' };
  place(543, -655);
  me.haul.push({ ...catchInHand });
  await sleep(900);
  outside();
  await shot('den-entrance');
  await walk('w', () => me.z <= -672, 'walk into the cave');
  assert.equal(snapshot().den?.found, 0);
  await sleep(600);
  await shot('den-interior');

  const examine = async (x, z, name, count) => {
    place(x, z);
    const use = '[data-act=main][data-target=' + name + ']:has-text("Inspect")';
    await page.waitForSelector(use, { timeout: 6000 });
    assert.equal(await page.locator('[data-act=capture]').count(), 0);
    await sleep(350);
    await shot('den-' + name);
    if (phone) await click(use);
    else await page.keyboard.press('e');
    await until(() => snapshot().den?.found === count, 'examined ' + name);
    if (count < 3) assert.ok(!snapshot().den.reveal, 'no early reveal');
  };
  await examine(540, -679, 'roll', 1);
  await examine(537.8, -676, 'coffin', 2);
  await examine(542.3, -676, 'supper', 3);
  assert.ok(snapshot().den.reveal > 0, 'visitor appears');
  place(540, -673);
  await sleep(950);
  await shot('den-visitor');
  await walk('s', () => me.z >= -655, 'walk back out');
  outside();
  assert.deepEqual(me.haul, [catchInHand]);
  assert.equal(app.service.shop.jars(me.id), 1);
  await click('[data-act=journal]');
  await click('.ev-how summary:has-text("The other shift")');
  const log = page.locator('.ev-how[open]:has-text("The other shift")');
  assert.match(await log.innerText(), /3\s*\/\s*3/);
  assert.equal(await log.locator('p b').count(), 3);
  await log.getByText('For once, you followed him home.').scrollIntoViewIfNeeded();
  await shot('den-log');
  await click('[aria-label="Close"]');

  // Leave from the field, with a real confirmation and the option to stay.
  if (phone) await click('[data-act=menu]');
  else await page.keyboard.press('Escape');
  await click('[data-act=evacuate]');
  await page.locator('[data-act=stay]').waitFor();
  assert.ok(await page.getByText(/entire pack behind/).isVisible());
  await shot('evacuate');
  await click('[data-act=stay]');
  assert.deepEqual(p().haul, [catchInHand]);
  await click('[data-act=evacuate]');
  await click('[data-act=leave-pack]');
  const surface = page.getByRole('button', { name: /SURFACE/i });
  await surface.waitFor();
  assert.ok(!p());
  assert.equal(world.doc.profiles[me.id].keepsakes.length, 3);
  assert.equal(world.doc.profiles[me.id].stock.wood, 2);
  assert.ok(!world.doc.profiles[me.id].book.includes('isotelus'));
  await (phone ? surface.tap() : surface.click());
  await page.waitForURL(base + '/');

  // Re-enter with an empty pack and exit safely from camp.
  await page.goto(base + '/mines');
  await click('[data-test=mine-shaft-13-tab]');
  await click('[data-test=mine-shaft-13]');
  await expectField('Ride', true);
  await click('[data-act=menu]');
  assert.equal(await page.locator('[data-act=evacuate]').count(), 0);
  assert.deepEqual(p().haul, []);
  await shot('camp-exit');
  await click('button:has-text("Return to office")');
  await surface.waitFor();
  assert.ok(!p());
}

// Use real damage ticks for each field hazard, then reopen an unacknowledged
// receipt without a live socket. A normal lift exit should bypass both scenes.
// Opt in to measure the real browser and active WebGL backend. The viewport
// presets exercise layout and resolution choices, not physical phone hardware.
async function nightTrip({ p, page, click, phone, shot }) {
  const before = morning;
  const me = p();
  const watch = world.dinosaurs.schedule;
  try {
    const heard = (name) =>
      page.waitForFunction((id) => window.fieldCuts.has(id), fieldCuts[name][0], { timeout: 5000 });
    await heard('canopy');
    await heard('camp');
    morning += (2400000 + 71000 - ((Date.now() + morning) % 2400000)) % 2400000;
    world.dinosaurs.schedule = () => {};
    world.dinosaurs.visits.clear();
    await click('[data-act=menu]');
    await click('[data-act=settings]');
    await page.locator('.ev-settings select').selectOption('cinematic');
    await page.getByLabel('Text attack warnings').uncheck();
    await click('[aria-label="Close"]');
    const lamp = page.locator('[data-act=lamp]');
    await lamp.waitFor();
    await (phone ? click('[data-act=lamp]') : page.keyboard.press('f'));
    await until(() => me.lamp, 'switch on');
    await page.waitForSelector('[data-act=lamp][aria-pressed=true]');
    await shot('lit-camp');
    const checkLamp = async () => {
      assert.ok(
        await lamp.evaluate((button) => {
          const { left, top, right, bottom, width, height } = button.getBoundingClientRect();
          return (
            left >= 0 &&
            top >= 0 &&
            right <= innerWidth &&
            bottom <= innerHeight &&
            button.contains(document.elementFromPoint(left + width / 2, top + height / 2))
          );
        }),
        'the headlamp is visible and tappable'
      );
    };
    await checkLamp();
    for (const site of haunts) {
      await click('[aria-label="Map"]');
      await click('.ev-haunts summary:has-text("Landmarks")');
      const control = '[data-site=' + site.id + ']';
      await page.locator(control).scrollIntoViewIfNeeded();
      await click(control);
      await until(() => world.profile(me).waypoint?.x === site.x, 'set a landmark course');
      if (site.id === 'orchard') await shot('landmarks');
      await click('[aria-label="Close"]');
      Object.assign(me, { x: site.x, z: site.z, safe: false, vx: 0, vz: 0 });
      Object.assign(me.partner, { x: site.x + 1, z: site.z + 1 });
      await page.waitForSelector('.ev-compass:has-text("' + site.name + '")');
      await checkLamp();
      await sleep(450);
      await shot(site.id);
    }
    await heard('swamp');
    await heard('dusk');
    assert.ok(me.battery < lampSeconds && me.battery > 0);
    await (phone ? click('[data-act=lamp]') : page.keyboard.press('p'));
    await until(() => !me.lamp, 'dedicated lamp shortcut');
    const c = crossings[0];
    Object.assign(me, { x: c.x, z: c.z, safe: false });
    Object.assign(me.partner, { x: me.x + 1, z: me.z });
    const site = leaveSite(world.doc, { x: me.x, z: me.z - 4 }, 'miner', world.t, world.sky.sea);
    world.slips.visits.set(me, {
      event: {
        kind: 'glowbugs',
        x: me.x,
        z: me.z - 7,
        yaw: 0,
        at: world.t - 1,
        until: world.t + 5,
        line: 'Glowbugs are following the buried cable.',
      },
      next: world.t + 10,
    });
    await until(() => world.snapshot(me).remains.some((r) => r.id === site.id), 'evidence in range');
    await page.waitForSelector('.ev-toast:has-text("buried cable")', { timeout: 4800 });
    await shot('glowbugs');
    const now = world.t;
    world.slips.visits.set(me, {
      event: { kind: 'payroll', at: now, until: now + 6, line: 'PAYROLL' },
      next: now + 20,
    });
    await page.waitForFunction((offset) => window.valleyCuts.has(offset), cuts.payroll[0], { timeout: 5000 });
    // A wild strike must keep F bound to guard even with text alerts off.
    const bug = world.wilds.find((w) => w.id === 'ceratomyrmex-0');
    const original = structuredClone(bug);
    try {
      Object.assign(bug, {
        x: me.x,
        z: me.z - 2,
        hidden: false,
        respawn: 0,
        home: { x: me.x, z: me.z - 2 },
        aggro: me.id,
        aim: { x: me.x, z: me.z, r: 4 },
        from: world.t,
        at: world.t + 5,
      });
      await page.waitForSelector('[data-act=guard]', { timeout: 3800 });
      await (phone ? click('[data-act=guard]') : page.keyboard.press('f'));
      await until(() => me.partner.guard > 0, 'guard outside a claim', 3000);
      assert.equal(!!me.lamp, false);
    } finally {
      Object.assign(bug, original);
    }
    Object.assign(me, { x: 0, z: 8 });
    await until(() => me.safe && me.battery === lampSeconds, 'automatic recharge at camp');
    morning += 300000 * (1 + (Math.floor((Date.now() + morning) / 2400000) & 1));
    await heard('rain');
  } finally {
    morning = before;
    world.dinosaurs.schedule = watch;
  }
}

async function measureValley(page, p, shot) {
  const measure = async (location) => {
    await page.keyboard.down('v');
    try {
      await sleep(1250);
      const metrics = await page.locator('canvas[aria-label="The Lost Valley"]').evaluate(async (canvas) => {
        const gl = canvas.getContext('webgl2');
        const info = gl.getExtension('WEBGL_debug_renderer_info');
        const samples = [];
        let start, previous;
        await new Promise((done) => {
          function frame(time) {
            if (previous != null) samples.push(time - previous);
            start ??= time;
            previous = time;
            if (time - start < 5000) requestAnimationFrame(frame);
            else done();
          }
          requestAnimationFrame(frame);
        });
        samples.sort((a, b) => a - b);
        return {
          gpu: info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'undisclosed',
          viewport: [innerWidth, innerHeight],
          buffer: [canvas.width, canvas.height],
          fps: Math.round((samples.length * 1000) / (previous - start)),
          p95ms: Math.round(samples[Math.floor(samples.length * 0.95)]),
          stalls: samples.filter((d) => d > 100).length,
          draws: Number(canvas.dataset.draws),
        };
      });
      console.log(location, JSON.stringify(metrics));
      assert.ok(metrics.fps && metrics.draws > 0, 'renderer stopped');
    } finally {
      await page.keyboard.up('v');
    }
    await shot(location);
  };
  await measure('camp-pan');
  const me = p();
  const c = crossings[0];
  const wilds = world.doc.wilds;
  world.doc.wilds = [];
  try {
    Object.assign(me, { x: c.x + 12, z: c.z + 12, safe: false });
    Object.assign(me.partner, { x: me.x + 1, z: me.z });
    const a = world.dinosaurs.arrive(0, 'brontosaurus', world.t - 4);
    Object.assign(a, c, { next: 2 });
    await page.waitForSelector('[data-act=look]');
    await measure('crossing-pan');
  } finally {
    world.doc.wilds = wilds;
    world.dinosaurs.visits.clear();
  }
}

async function rescueTrip({ p, page, click, phone, shot, id, expectField }) {
  const wilds = world.doc.wilds;
  const wait = (selector) => page.waitForSelector(selector, { timeout: 9500 });
  const reenter = async () => {
    await click('[data-test=mine-shaft-13-tab]');
    await click('[data-test=mine-shaft-13]');
    await expectField('Ride', true);
  };
  const acknowledge = async () => {
    await wait('[data-test=fm-done]');
    assert.equal(await page.locator('[data-test=valley-death]').count(), 0);
    await click('[data-test=fm-done]');
    await until(() => !world.doc.rescues[id], 'acknowledge rescue');
  };
  try {
    for (const cause of ['lava', 'shark', 'venom', 'bug']) {
      world.doc.wilds = [];
      const me = p();
      const [x, z] = cause === 'lava' ? [131, -70] : cause === 'shark' ? [36, -151] : [0, 74];
      Object.assign(me, { x, z, safe: false, vx: 0, vz: 0, dodge: 0, hp: 1, swimming: cause === 'shark' });
      Object.assign(me.partner, { x: x + 2, z: z + 2 });
      if (cause === 'lava') me.timers.lava = world.t + 1.1;
      if (cause === 'shark') me.shark = { x, z, at: world.t + 1.4, dx: 1, dz: 0 };
      if (cause === 'venom') {
        await sleep(800);
        me.poison = world.t + 3;
      }
      if (cause === 'bug') {
        const w = wilds.find((w) => w.id === 'hallucinochrysa-0');
        Object.assign(w, { x, z: z - 1.6, aggro: id, aim: { x, z, r: 3 }, from: world.t, at: world.t + 1.2 });
        world.doc.wilds = [w];
      }
      await wait('[data-test=valley-death][data-cause=' + cause + '][data-live=true]');
      assert.equal(await page.locator('[data-test=fm-done], .ev-status').count(), 0);
      assert.ok(!p() && world.doc.rescues[id].id === me.run);
      await sleep(cause === 'shark' ? 205 : 705);
      await shot('death-' + cause);
      if (cause === 'bug') {
        await page.reload();
        await wait('[data-test=valley-death][data-live=false]');
        assert.equal(await page.locator('[data-test=fm-done]').count(), 0);
        await sleep(510);
        await shot('offline');
      }
      if (phone) await click('[data-test=death-skip]');
      else if (cause !== 'lava') await page.keyboard.press('Escape');
      await acknowledge();
      await reenter();
    }
    await click('[data-act=menu]');
    await page.getByText('Return to office', { exact: true }).click();
    await wait('[data-test=mine-shaft-13-tab]');
    assert.ok(!p() && !world.doc.rescues[id]);
    assert.equal(await page.locator('[data-test=valley-death], [data-test=fm-done]').count(), 0);
  } finally {
    world.doc.wilds = wilds;
  }
}

async function dinosaurTrip({ p, page, click, phone, shot, expectField }) {
  const me = p();
  const h = world.profile(me);
  const wait = (selector) => page.waitForSelector(selector, { timeout: 9000 });
  const look = () => (phone ? click('[data-act=look]') : page.keyboard.press('y'));
  const moveTo = ({ x, z }) => {
    Object.assign(me, { x, z, vx: 0, vz: 0, dodge: 0, speed: 0 });
    Object.assign(me.partner, { x: x + 1, z });
  };
  const { dinosaurs } = world;
  const seepVisits=dinosaurs.seeps;
  dinosaurs.seeps=()=>{};
  dinosaurs.visits.clear();
  const wilds = world.doc.wilds;
  world.doc.wilds = [];
  try {
    await click('[data-act=journal]');
    await click('[data-act=dinoLog]');
    await click('[data-fishing="0"]');
    await until(() => h.waypoint?.x === riverTrails[0][1].x, 'mark fishing ground');
    await click('[data-act=journal]');
    await click('[data-act=dinoLog]');
    await click('[data-crossing="0"]');
    await until(() => h.waypoint?.x === Math.round(crossings[0].x), 'mark crossing');
    const c = crossings[0];
    for (const [species, angle, reach] of [
      ['stegosaurus',2,18],['ankylosaurus',2,18],['pachycephalosaurus',2,18],
      ['allosaurus',2,21],['dilophosaurus',2,21],
      ['brontosaurus', 2, 27],
      ['brachiosaurus', 2, 20],
      ['triceratops', 3, 13],
      ['parasaurolophus', 2, 15],
    ]) {
      moveTo({ x: c.x + Math.sin((angle * Math.PI) / 8) * reach, z: c.z + Math.cos((angle * Math.PI) / 8) * reach });
      const a = dinosaurs.arrive(0, species, world.t - 5);
      Object.assign(a, c, { next: 2 });
      await wait('[data-act=look]:has-text("' + species + '")');
      await look();
      await until(() => h.dinosaurLog?.includes(species), 'observe ' + species);
      assert.equal(me.hp, 100);
      await shot(species);
    }
    dinosaurs.visits.clear();
    moveTo(trailGrass[0]);
    await click('[data-act=sneak]');
    await wait('.ev-toast:has-text("Hidden in long grass")');
    await shot('long-grass');
    await click('[data-act=sneak]');
    await until(()=>!me.sneaking,'stand in grass');
    const spit=dinosaurs.arrive(0,'dilophosaurus',world.t-5);
    Object.assign(spit,c,{herd:[],yaw:Math.atan2(me.x-c.x,c.z-me.z)});
    await wait('[data-act=look][data-danger=true]');
    await look();
    await wait('.ev-toast:has-text("Acid spit")');
    await shot('spit');
    await until(()=>me.hp===75,'direct acid hit');
    await shot('acid-pool');
    dinosaurs.visits.clear();
    dinosaurs.shots=[];
    me.hp=100;
    // Stepping into cover alone isn't enough. Wait for a roar, then
    // crouch in the ferns with the same controls used for bug research.
    const f = hides.filter((h) => h.area === 0)[1];
    const rex = () => {
      const a = dinosaurs.arrive(0, 'tyrannosaurus', world.t - 5);
      return Object.assign(a, c, { next: 2, yaw: Math.atan2(me.x - c.x, c.z - me.z) });
    };
    moveTo(f);
    const a = rex();
    await wait('[data-act=look][data-danger=true]');
    await look();
    await sleep(450);
    const fits = await page.locator('[data-act=look]').evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return rect.left >= 0 && rect.right <= innerWidth && el.scrollWidth <= el.clientWidth + 1;
    });
    assert.ok(fits, 'predator warning fits inside the screen');
    await shot('alert');
    if (phone) await click('[data-act=sneak]');
    else await page.keyboard.press('h');
    await wait('.ev-toast:has-text("Hidden")');
    await shot('hidden');
    await until(() => a.mode === 'leave', 'lost the trail');
    assert.equal(me.hp, 100);
    await click('[data-act=sneak]');
    await until(() => !me.sneaking, 'stand up');
    // Remain in the bite circle this time. Verify an actual rescue receipt.
    moveTo({ x: c.x + 5, z: c.z - 12 });
    const b = rex();
    await wait('[data-act=look][data-danger=true]');
    await look();
    await until(() => b.mode === 'chase', 'chase');
    await shot('pursuit');
    await wait('.ev-toast:has-text("Bite")');
    await shot('bite');
    await wait('[data-test=valley-death][data-cause=rex][data-live=true]');
    assert.equal(await page.locator('[data-test=fm-done], .ev-status').count(), 0);
    await sleep(970);
    await shot('grab');
    if (phone) await click('[data-test=death-skip]');
    else {
      await sleep(850);
      await shot('swallow');
    }
    await wait('[data-test=fm-done]');
    await shot('rescued');
    assert.ok(!p() && h.dinosaurLog.includes('tyrannosaurus'));
    await click('[data-test=fm-done]');
    await until(() => !world.doc.rescues[me.id], 'rescue acknowledged');
    for (const cause of ['raptor', 'spino']) {
      dinosaurs.visits.clear();
      await click('[data-test=mine-shaft-13-tab]');
      await click('[data-test=mine-shaft-13]');
      await expectField('Ride', true);
      const swimmer = cause === 'spino';
      const miner = p();
      const species = swimmer ? 'spinosaurus' : 'velociraptor';
      const { x, z } = swimmer ? riverTrails[0][1] : { x: c.x + 5, z: c.z - 12 };
      Object.assign(miner, { x, z, swimming: swimmer, safe: false });
      Object.assign(miner.partner, { x: x + 1, z });
      miner.timers.shark = world.t + 90;
      const visit = dinosaurs.arrive(0, species, world.t - 5);
      const start = swimmer ? { x: x - 14, z: z + 4 } : c;
      const yaw = Math.atan2(x - start.x, start.z - z);
      Object.assign(visit, start, { yaw });
      visit.wings?.forEach((wing, i) =>
        Object.assign(wing, {
          x: start.x + (i ? 2 : -2),
          z: start.z + 3,
          yaw,
        })
      );
      await wait('[data-act=look][data-danger=true]:has-text("' + species + '")');
      await look();
      await until(() => h.dinosaurLog.includes(species), 'record ' + species);
      await shot(species);
      await wait('.ev-toast:has-text("' + (swimmer ? 'Bite' : 'Pounce') + '")');
      if (!swimmer) {
        await until(() => miner.hp === 60, 'first pounce');
        await until(() => miner.hp === 20, 'second pounce');
      }
      await wait('[data-test=valley-death][data-cause=' + cause + '][data-live=true]');
      assert.ok(!p() && world.doc.rescues[me.id].id === miner.run);
      assert.equal(await page.locator('[data-test=fm-done], .ev-status').count(), 0);
      await sleep(900);
      await shot('death-' + cause);
      if (phone) await click('[data-test=death-skip]');
      await wait('[data-test=fm-done]');
      await click('[data-test=fm-done]');
      await until(() => !world.doc.rescues[me.id], 'acknowledge ' + species);
    }
    assert.equal(h.dinosaurLog.length, 12);
  } finally {
    world.doc.wilds = wilds;
    dinosaurs.seeps=seepVisits;
    dinosaurs.visits.clear();
  }
}

// VALLEY_FIELD=1 exercises the longer research route with disposable profiles.
// Move between sites on the server. All interactions go through real controls.
async function fieldTrip({ p, page, click, phone, shot }) {
  const h = world.profile(p());
  const place = (x, z) => {
    Object.assign(p(), { x, z, vx: 0, vz: 0, dodge: 0, speed: 0 });
    Object.assign(p().partner, { x: x + 1, z });
  };
  const wait = (selector) => page.waitForSelector(selector, { timeout: 10000 });
  const act = (name) => click('[data-act=' + name + ']');
  const signal = (a) =>
    phone ? act(a) : page.keyboard.press({ skill: 'q', guard: 'f', recall: 'r', dive: 'n', recordDive: 'e' }[a]);
  h.tier = 2;
  h.stock.fiber = h.stock.resin = 2;
  h.dossier = 1;
  Object.assign(h, {
    book: ['darwinylus'],
    display: 'darwinylus',
    records: {
      darwinylus: {
        ...individual('darwinylus', 'trip'),
        scale: 198,
        giant: true,
        cm: 147,
        mark: 'Tiger bars',
        discoverer: 'Scout',
        area: 0,
        location: 'Boot Marsh',
        caught: Date.now(),
      },
    },
  });
  await act('camp');
  await act('packDressing');
  await until(() => p().dressing, 'packed field dressing');
  await act('train');
  for (let i = 0; i < 3; i++) {
    await until(() => p().drill?.done === i, 'command ' + (i + 1));
    const a = p().drill.act;
    await wait('.ev-drill[data-open=true]:has-text("' + i + '/3") [data-act=' + a + ']:enabled');
    await signal(a);
    if (i === 0) await shot('practice');
  }
  await until(() => h.training?.[p().bornAt] === 1, 'trained partner');
  const plot = world.snapshot(p()).plots.find((s) => s.id === p().id);
  place(plot.x + 3.6, plot.z + 1.2);
  await click('[data-act=main]:has-text("Bug card")');
  await wait('[data-test=specimen]:has-text("Tiger bars")');
  await sleep(350);
  await shot('display');
  await click('[data-test=fact-close]');
  await act('journal');
  await act('traces');
  await click('[data-trace="0"]');
  await until(() => h.waypoint?.x === traces[0].x, 'mark trace');
  for (const site of traces.slice(0, 3)) {
    place(site.x, site.z + 2);
    await wait('[data-act=main]:has-text("Read trace")');
    await wait('.ev-target:has-text("' + site.name + '")');
    if (!site.area) {
      await sleep(350);
      await shot('footprints');
    }
    await act('main');
    await until(() => h.traces?.includes(site.area), 'read trace');
  }
  p().hp = 50;
  await act('menu');
  await act('dress');
  await until(() => !p().dressing && p().hp > 50, 'dressing healed miner');
  place(0, 6);
  await until(() => p().safe, 'return from traces');
  await act('journal');
  await act('traces');
  for (const note of ['L', 'H', 'L']) await click('[data-tone=' + note + ']');
  await wait('[data-test=first-manifest]');
  await shot('radio');
  await page.getByText(/^Dive log/).click();
  await click('[data-pool=coil]');
  await until(() => !!h.waypoint, 'mark dive');
  p().timers.shark = world.t + 40;
  place(-161, 283);
  p().swimming = true;
  await wait('[data-act=dive]');
  await signal('dive');
  await wait('[data-act=recordDive]');
  await sleep(400);
  await shot('reef');
  await signal('recordDive');
  await until(() => h.diveLog?.includes('coil'), 'record fossil');
  await signal('dive');
  await until(() => !p().diving, 'surface');
  place(0, 6);
  await until(() => p().safe, 'back from diving');
  if (!phone) {
    // Catch a north-to-south flight in daylight and look up from the camp road.
    let slot = Math.ceil(world.t / 2400) * 10 + 4;
    if (slot % 3 === 0) slot += 10;
    const crossing = slot * 240 + 46 + ((slot * 17) % 83) + 46;
    morning = (crossing - 5) * 1000 - Date.now();
    await until(() => world.t > crossing - 5, 'wingbeats');
    await page.keyboard.down('PageUp');
    await sleep(800);
    await page.keyboard.up('PageUp');
    await until(() => world.t >= crossing - 2.7, 'overflight');
    await shot('wingbeats');
    // Put a night hunter at its regular den. Let it decide when to stalk
    // and where to pounce, then get clear before it reaches the marked spot.
    morning = (Math.ceil(world.t / 2400) * 2400 + 100) * 1000 - Date.now();
    await until(() => world.sky.night, 'nightfall');
    const hunter = world.wilds.find((w) => w.id === 'chimerarachne-0');
    world.spawn(hunter);
    place(94, 30);
    const hp = p().hp;
    await wait('.ev-toast:has-text("Stalked")');
    await act('home');
    await wait('.ev-toast:has-text("Pounce")');
    await shot('night');
    await page.keyboard.down('d');
    await page.keyboard.press('Space');
    await until(() => !hunter.aim, 'pounce resolved');
    await page.keyboard.up('d');
    assert.equal(p().hp, hp, 'escaped the pounce');
    place(0, 6);
    morning += 920000;
    await until(() => p().safe && !world.sky.night, 'back from the night patrol');
  }
  await act('menu');
  await page.getByText('Return to office', { exact: true }).click();
  await until(() => !p(), 'exit playtest');
}

// Start a real desktop and touch session. Stage the field positions, first wild
// strike and wounded partner, then issue every command through the HUD.
async function playRivals() {
  async function client(name, touch) {
    const ctx = await browser.newContext({
      viewport: touch ? { width: 790, height: 390 } : { width: 1040, height: 650 },
      hasTouch: touch,
      isMobile: touch,
    });
    const { id } = await (
      await ctx.request.post(base + '/auth/dev', { data: { name, email: name + '@example.test' } })
    ).json();
    app.service.barn.adopt(id, { wildId: name, battleId: name, species: touch ? 'darwinylus' : 'lamprima', level: 8 });
    earnShaft(app.service.barn, id);
    world.doc.profiles[id] = home();
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    const press = async (selector) => (touch ? page.tap(selector) : page.click(selector));
    await page.goto(base + '/mines');
    await press('[data-test=mine-shaft-13-tab]');
    await press('[data-test=mine-shaft-13]');
    await press('[data-test=locker-save]');
    await page.waitForSelector('[data-test=valley-arrival]');
    if (touch) await press('[data-test=arrival-skip]');
    else await page.keyboard.press('Escape');
    await page.waitForSelector('.ev-status');
    return { ctx, page, press, p: world.players[id] };
  }
  const a = await client('Agnes', false),
    b = await client('Otis', true);
  try {
    await b.press('[data-act=menu]');
    await b.press('[data-act=partner]');
    await b.press('[data-act=wave]');
    await until(() => b.p.gesture === 'wave', 'greet miner');
    await a.press('[data-act=menu]');
    await a.press('[data-act=partner]');
    await a.press('[data-act=sit]');
    await until(() => a.p.gesture === 'sit', 'sit at camp');
    const site = world.snapshot(a.p).plots.find((o) => o.id === a.p.id);
    Object.assign(b.p, { x: site.x, z: site.z - 3 });
    await b.press('[data-act=main]:has-text("Visit")');
    await b.page.waitForSelector('.ev-page:has-text("Agnes")');
    assert.equal(await b.page.locator('[data-act=locker], [data-test=miner-locker]').count(), 0);
    assert.equal(await b.page.locator('[data-act=sift]').count(), 0);
    if (out) await b.page.screenshot({ path: path.join(out, 'visit.png') });
    await b.press('[aria-label="Close"]');
    Object.assign(b.p, { x: -2, z: 8 });
    await a.press('[data-act=main]:has-text("Challenge")');
    await b.press('.ev-invite button:has-text("Accept")');
    await until(() => a.p.duel && b.p.duel, 'consensual duel');
    await until(() => !a.p.gesture && !b.p.gesture, 'duel interrupts camp gestures');
    await b.press('[data-act=yield]');
    await until(() => !a.p.duel && !b.p.duel, 'yield');
    const w = world.wilds.find((o) => o.boot);
    world.spawn(w);
    w.x = -22; // Both rivals are outside the inspector's private clearing.
    w.cooldown = world.t + 30; // Only the rival can interrupt the map check below.
    for (const [who, dx] of [
      [a, -2],
      [b, 2],
    ]) {
      Object.assign(who.p, { safe: false, x: w.x + dx, z: w.z + 4, yaw: 0 });
      Object.assign(who.p.partner, { x: w.x + dx, z: w.z + 2 });
    }
    a.p.haul.push({ species: 'isotelus', level: 2, id: 'previous' });
    await a.press('[data-act=main]:has-text("Engage")');
    await until(() => w.owner === a.p.id, 'claim before rival');
    await a.press('[aria-label="Map"]');
    await a.page.waitForSelector('.ev-chart');
    await b.press('[data-act=main]:has-text("Contest")');
    await until(() => w.contest?.id === b.p.id, 'contest');
    await a.page.waitForSelector('.ev-target:has-text("RIVAL IN")');
    assert.equal(await a.page.locator('.ev-overlay').count(), 0, 'a rival must interrupt the map');
    await a.page.waitForSelector('[data-act=guard]');
    const clash = w.contest.start;
    w.cooldown = clash; // The boot may wind up when the partners can actually fight.
    assert.equal(w.owner, a.p.id);
    assert.equal(await b.page.locator('[data-act=capture]').count(), 0);
    if (out) await b.page.screenshot({ path: path.join(out, 'rival.png') });
    a.p.partner.hp = 1;
    await until(() => w.owner === b.p.id && !w.contest, 'steal claim');
    assert.ok(world.t >= clash, 'the warning must finish before a takeover');
    assert.equal(a.p.haul[0].id, 'previous');
    assert.equal(b.p.haul.length, 0);
    await a.page.waitForSelector('.ev-toast:has-text("Partner down")');
    assert.equal(await a.page.locator('[data-act=main]').count(), 0);
    console.log('Two browsers passed friendly duel, warning, claim transfer and protected earlier catch');
  } finally {
    await a.ctx.close();
    await b.ctx.close();
  }
}
try {
  await play(1280, 800);
  await play(740, 360);
  await play(390, 780);
  if (!county && !profiling && process.env.VALLEY_MEDIC !== '1' && process.env.VALLEY_LOCKER !== '1') await playRivals();
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  app.shutdown();
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
  fs.rmSync(dataDir, { recursive: true, force: true });
}
