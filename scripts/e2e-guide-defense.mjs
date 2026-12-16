// Run after npm run build. PLAYWRIGHT_DIR may point at playwright-core outside
// the repo. Each shift uses a disposable player, never the checkout's data.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { idOf } from '../server/barn.js';
import { changeGuide } from '../server/valley/guideSwap.js';
import { GUIDE_TRIPS } from '../server/valley/offering.js';

const { PLAYWRIGHT_DIR, CHROME_PATH, OUT } = process.env;
const { chromium } = createRequire(PLAYWRIGHT_DIR ? path.resolve(PLAYWRIGHT_DIR, 'index.js') : import.meta.url)('playwright-core');
if (OUT) fs.mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  ...(CHROME_PATH ? { executablePath: CHROME_PATH } : { channel: 'chrome' }),
  args: ['--enable-unsafe-swiftshader'],
});

async function check(width, height, trip) {
  const touch = width < 900, control = trip > GUIDE_TRIPS;
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'guide-defense-'));
  const { app, service, shutdown } = createApp({
    dataDir, staticDir: path.resolve('dist'), devLogin: true, snapshots: false, marketSources: {},
    env: { SHAFT_13_OPEN: 'public', EVENT_THEME: 'off', MINE_TRAINING: '0' }, scareInt: () => 0,
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const ctx = await browser.newContext({
    baseURL: 'http://127.0.0.1:' + server.address().port,
    viewport: { width, height }, hasTouch: touch, isMobile: touch, reducedMotion: width === 390 ? 'reduce' : 'no-preference',
  });
  const page = await ctx.newPage(), errors = [], reports = [];
  page.setDefaultTimeout(9000);
  const shot = label => OUT && page.screenshot({ path: path.join(OUT, 'defense-' + width + '-' + label + '.png') });
  try {
    const login = await ctx.request.post('/auth/dev', { data: { name: 'Lin', email: 'lin@shaft.test' } });
    assert.ok(login.ok());
    const { id } = await login.json(), { barn, mines, store } = service;
    const add = (species, level, name) => idOf(barn.adopt(id, { species, level, name, wildId: name, battleId: name }));
    const blue = add('lamprima',20,'Blue'), pip = add('sagra',16,'Pip');
    changeGuide(barn,id,{ partner: blue, bug: pip });
    const player = store.players[id];
    player.mining = { ...player.mining, guideTrips: { [pip]: trip - 1 } };
    mines.tampererForce = trip === 2 ? 2 : 1;
    mines.heesheeForce = trip !== 2;
    mines.horrorForce = trip === 3;
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', req => {
      if (req.method() === 'POST' && /\/mines\/(tamper|heeshee\/steal)$/.test(req.url())) reports.push(req.url());
    });
    // Always exercise the public stand-in, independent of private overlays.
    await page.route('**/api/mine-visitor-*.png', route => route.fulfill({ status: 404, body: '' }));
    await page.goto('/mines');
    const start = page.locator('[data-test=mine-clock-in]');
    const [res] = await Promise.all([page.waitForResponse(r => r.url().endsWith('/api/mines/start') && r.ok()),
      touch ? start.tap() : start.click()]);
    const shift = await res.json();
    assert.equal(shift.guideTripNumber, control ? undefined : trip);
    assert.equal(shift.bug.id, pip);
    await page.waitForFunction(() => !!window.__acidMine?.bugMesh && !!window.__acidTamper);
    const before = await page.evaluate(() => {
      const s = window.__acidMine;
      const { x,y } = s.maze.start;
      const [dx,dy] = [[1,0],[0,1],[-1,0],[0,-1]].find(([a,b]) => s.maze.grid[y+b]?.[x+a] === 0);
      s.yaw = Math.atan2(-dx,-dy);
      s.bugGuide.order('come');
      // Keep the remaining rolls out of the way until deliberately sprung.
      if (s.heeshee) s.heeshee.afterMs = Infinity;
      if (s.horror) s.horror.crew.next = Infinity;
      return { active: !!s.defense, asset: s.bugMesh.mesh.uuid, yaw:s.yaw };
    });
    assert.equal(before.active, !control);

    async function defended(kind, cue, label = kind) {
      const frame = await page.waitForFunction(kind => {
        const s = window.__acidMine, hit = s.defense.queue[0];
        if (hit?.kind !== kind || !hit.landed) return false;
        const sprite = s.bugMesh.mesh;
        const screen = sprite.getWorldPosition(sprite.position.clone()).project(s.camera);
        return { id: sprite.uuid, visible: sprite.visible && s.bugMesh.group.visible && hit.model.group.visible,
          centered: Math.abs(screen.x) < .9 && Math.abs(screen.y) < .9 && Math.abs(screen.z) <= 1 };
      }, kind);
      assert.deepEqual(await frame.jsonValue(), { id:before.asset, visible:true, centered:true });
      assert.match(await page.locator('.m-ticker').innerText(), cue);
      await shot(label);
      await page.waitForFunction(() => !window.__acidMine.defense.queue.length);
      await page.waitForFunction(() => window.__acidMine.bugMesh.mesh.visible);
      const after = await page.evaluate(() => {
        const s = window.__acidMine;
        return { order:s.bugGuide.mode, name:s.bugGuide.bug.name, bug:s.bugMesh.mesh.uuid, yaw:s.yaw,
          scale:s.bugMesh.group.scale.x, held:window.__acidTamper.holding, broken:window.__acidTamper.wrecked };
      });
      assert.deepEqual(after,{ order:'come', name:'Pip', bug:before.asset, yaw:before.yaw, scale:1, held:false, broken:false });
      assert.equal(await page.locator('[data-test=tamper-hold], [data-test=jump-scare], .geiger.wrecked').count(), 0);
      assert.deepEqual(reports, []);
    }

    await page.evaluate(() => window.__acidTamper.spring());
    if (control) {
      await page.locator('[data-test=tamper-hold]').waitFor();
      await page.waitForFunction(() => window.__acidTamper.wrecked);
      assert.equal(reports.length,1);
      assert.match(reports[0], /\/tamper$/);
    } else {
      await defended('tamperer', /PIP SAVED YOUR GEIGER/);
      if (shift.heeshee) {
        await page.evaluate(() => { window.__acidHeeshee.lookAt(); window.__acidHeeshee.lunge(); });
        await defended('heeshee', /PIP FOUGHT OFF THE HEESHEE/);
        assert.equal(await page.evaluate(() => window.__acidHeeshee.present || window.__acidHeeshee.carrying),false);
      } else {
        assert.ok(shift.scare);
        await page.evaluate(() => {
          const { stalker, pos, yaw } = window.__acidMine;
          Object.assign(stalker,{ state:'stalking', x:pos.x-2*Math.sin(yaw), z:pos.y-2*Math.cos(yaw) });
          stalker.events.push('appear');
        });
        await defended('visitor', /PIP SENT HIM BACK/);
        assert.equal(await page.evaluate(() => window.__acidMine.stalker.present),false);
      }
      if (shift.horror) {
        await page.evaluate(() => {
          window.__acidHorror.lightsOut();
          window.__acidHorror.crew.next = Infinity;
          window.__acidHorror.scare();
        });
        await defended('crew', /PIP SCARED OFF THE CREW/, 'jump');
        assert.equal(await page.locator('.m-shake').count(),0);
        // A member of the Last Crew creeps up from behind, outside the
        // headlamp beam. It should retreat even without the player turning.
        await page.evaluate(() => {
          const { maze, pos, yaw } = window.__acidMine, { crew } = window.__acidHorror;
          const { x, y } = maze.start;
          const ghost = crew.spawn({ x:pos.x, z:pos.y, yaw }, crew.paths(x,y));
          Object.assign(ghost, { x:pos.x+.68*Math.sin(yaw), z:pos.y+.68*Math.cos(yaw), alpha:1 });
        });
        await defended('crew', /PIP SCARED OFF THE CREW/);
        assert.equal(await page.evaluate(() => window.__acidHorror.crew.members[0].state), 'gone');
      }
      const button = page.locator('[data-test=bug-btn]');
      if (touch) await button.tap(); else await button.click();
      await page.locator('[data-test=bug-orders]').waitFor();
      assert.ok(!mines.doc.active[id].heesheeStolen && !mines.doc.active[id].tamperer.at);
    }
    assert.deepEqual(errors,[]);
    console.log('Guide defense',width,height,control ? 'ordinary shift still tampered' : 'trip '+trip+' passed');
  } catch (error) {
    console.error({width,trip,errors,reports});
    await shot('failed');
    throw error;
  } finally {
    await ctx.close();
    shutdown();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(dataDir,{recursive:true,force:true});
  }
}

try {
  await check(1200,720,1);
  await check(390,780,2);
  await check(740,360,3);
  await check(1200,720,GUIDE_TRIPS + 1);
} finally { await browser.close(); }
