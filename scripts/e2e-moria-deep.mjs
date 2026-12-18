// End-to-end Playwright walkthrough & screenshot capture for Deep Moria:
// Secret door -> Dark descending tunnel -> Enormous Vaulted Hall + Lost Bug -> Goblins crawling up pillars
// -> Red light + Balrog approaching -> Narrow Bridge of Khazad-dûm -> Exit & Server Bug Rescue!
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const req = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, 'x.js') : import.meta.url);
const { chromium } = req('playwright-core');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = process.env.OUT || '/workspace/bba-moria-balrog-shots';
const PORT = 3990 + Math.floor(Math.random() * 9);
const B = 'http://localhost:' + PORT;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-e2e-moria-deep-'));

const srv = spawn(process.execPath, ['server/index.js'], {
  cwd: ROOT,
  env: {
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    PORT: String(PORT),
    DATA_DIR: dir,
    DEV_LOGIN: '1',
    MINE_TRAINING: '0',
    BARN_INCUBATE_MS: '1',
    BARN_TEST_SPECIES: '1',
  },
  stdio: 'ignore',
});

const fails = [];
const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails.push(msg); };
const shot = async (p, name) => {
  fs.mkdirSync(OUT, { recursive: true });
  await p.screenshot({ path: path.join(OUT, name + '.png') });
};
const wait = (p, ms) => p.waitForTimeout(ms);

async function loginWithBug(name, email) {
  const r = await fetch(B + '/auth/dev', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ name, email }),
  });
  const sid = r.headers.get('set-cookie').split(';')[0];
  const post = (u, b) => fetch(B + u, {
    method: 'POST', headers: { 'content-type': 'application/json', cookie: sid },
    body: JSON.stringify(b || {}),
  });
  const st = await (await post('/api/mines/start', { rulesVersion: 2 })).json();
  await post('/api/mines/egg', { shiftId: st.shiftId });
  await post('/api/mines/quit', { shiftId: st.shiftId });
  await new Promise((r) => setTimeout(r, 1500));
  await fetch(B + '/api/barn', { headers: { cookie: sid } });
  // Simulate the bug having been taken by goblins in Moria so GET /lost-bug returns a real lost bug!
  const st2 = await (await post('/api/mines/start', { rulesVersion: 2 })).json();
  await post('/api/mines/moria/bug-taken', { shiftId: st2.shiftId });
  await post('/api/mines/quit', { shiftId: st2.shiftId });
  return { cookie: sid.split('=')[1], sid };
}

async function enterChamber(p) {
  await p.goto(B + '/mines');
  await p.click('[data-test=mine-clock-in]');
  await p.waitForSelector('.m-canvas', { timeout: 60000 });
  await p.waitForFunction(() => !!window.__acidMine);
  await wait(p, 2500);
  await p.waitForFunction(() => !window.__acidMine.momentFrame && !window.__acidMine.introLook, null, { timeout: 15000 }).catch(() => null);
  // Walk to the Doors of Durin
  await p.evaluate(() => new Promise((done) => {
    const m = window.__acidMine, g = m.maze.grid, at = m.moria.at, T = 2.2;
    const sx = Math.round(m.pos.x / T), sy = Math.round(m.pos.y / T);
    const prev = new Map([[sx + ',' + sy, null]]), q = [[sx, sy]];
    while (q.length) {
      const [x, y] = q.shift();
      if (x === at.x && y === at.y) break;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const k = (x + dx) + ',' + (y + dy);
        if (g[y + dy]?.[x + dx] === 0 && !prev.has(k)) { prev.set(k, [x, y]); q.push([x + dx, y + dy]); }
      }
    }
    const route = [];
    for (let c = [at.x, at.y]; c; c = prev.get(c[0] + ',' + c[1])) route.unshift(c);
    let i = 1, last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (i >= route.length) {
        m.yaw = Math.atan2(-at.dx, -at.dy);
        done();
        return;
      }
      const tx = route[i][0] * T, tz = route[i][1] * T;
      const dx = tx - m.pos.x, dz = tz - m.pos.y, d = Math.hypot(dx, dz), sp = 14 * dt;
      m.yaw = Math.atan2(-dx, -dz);
      if (d <= sp) { m.pos.set(tx, tz); i++; } else m.pos.set(m.pos.x + dx / d * sp, m.pos.y + dz / d * sp);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }));
  await wait(p, 500);
  // Type mellon silently on desktop (or use mobile speak bar if touch)
  const isTouch = await p.evaluate(() => window.matchMedia('(pointer: coarse)').matches);
  if (isTouch) {
    await p.click('[data-test=moria-speak]');
    await p.fill('[data-test=moria-typed]', 'mellon');
  } else {
    await p.focus('body').catch(() => {});
    await p.keyboard.type('mellon', { delay: 60 });
  }
  await p.waitForFunction(() => window.__acidMine?.moria?.open > 0.9, null, { timeout: 10000 });
  if (isTouch) {
    await p.tap('[data-test=moria-enter]');
  } else {
    await p.keyboard.down('w');
    await p.waitForFunction(() => !!window.__moriaChamber, null, { timeout: 10000 });
    await p.keyboard.up('w');
  }
  await wait(p, 500);
}

try {
  // Wait for server
  for (let i = 0; i < 60; i++) {
    try { const r = await fetch(B + '/api/health'); if (r.ok) break; } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
    headless: true,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist', '--no-sandbox'],
  });

  // 1. Desktop 1280x720 full walkthrough
  const { cookie, sid } = await loginWithBug('moriaHero', 'moriahero@example.test');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx.addCookies([{ name: 'bba_sid', value: cookie, url: B }]);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => { console.error('PAGEERROR:', e.message); errs.push(e.message); });
  p.on('console', (m) => { if (m.type() === 'error') console.error('CONSOLE ERR:', m.text()); });

  await enterChamber(p);

  // Verify secret door is hidden BEFORE skeleton drop
  const hiddenBefore = await p.evaluate(() => !window.__moriaChamber.secretDoorGroup.visible);
  check(hiddenBefore, 'Secret door is invisible before knocking the skeleton down');

  // Walk to skeleton & knock it down the well
  await p.evaluate(() => {
    const c = window.__moriaChamber;
    c.pos.set(-2.4, -4.6);
    c.yaw = 0; // facing -z toward skeleton at (-2.4, -5.92)
    c.swing();
  });
  await wait(p, 600);

  const visibleAfter = await p.evaluate(() => !!window.__moriaChamber.secretDoorGroup.visible);
  check(visibleAfter, 'Subtle secret door seam appears on opposite east wall after skeleton drops');

  // Screenshot 1: Looking right at the subtle hidden secret door on the east wall
  await p.evaluate(() => {
    const c = window.__moriaChamber;
    c.pos.set(4.2, 3.1);
    c.yaw = -Math.PI / 2; // facing +x (east wall)
  });
  await wait(p, 400);
  await shot(p, '01-secret-door-chamber');

  // Walk into the secret door to enter Deep Moria!
  await p.evaluate(() => {
    const c = window.__moriaChamber;
    c.pos.set(6.45, 3.1);
    c.input.f = 1;
  });
  await p.waitForFunction(() => !!window.__moriaDeep, null, { timeout: 15000 });
  await wait(p, 600);
  check(true, 'Entering secret door transitions cleanly into Deep Moria descending tunnel');

  // Screenshot 2: Dark descending tunnel with goblins chasing behind (look slightly back-angled to see tunnel & chasing goblins!)
  await p.evaluate(() => {
    const d = window.__moriaDeep;
    d.pos.set(0, -14);
    d.yaw = Math.PI - 0.12; // look back up the sloped dark tunnel at chasing goblins
    d.state.goblins[0].x = -0.5; d.state.goblins[0].z = -8.2;
    d.state.goblins[1].x = 0.6;  d.state.goblins[1].z = -6.5;
    d.state.goblins[2].x = -0.2; d.state.goblins[2].z = -4.8;
  });
  await wait(p, 350);
  await shot(p, '02-dark-tunnel-chase');

  // Screenshot 3: Entering the Enormous Vaulted Hall (Reference Image 1 vista! Towering ceilings, spiral pillars, checkered floor, distant glow, lost bug!)
  await p.evaluate(() => {
    const d = window.__moriaDeep;
    d.pos.set(0, -60);
    d.yaw = 0; // looking straight down the grand checkered central aisle toward the fiery archway & lost bug!
    d.pitch = 0.16;
  });
  await wait(p, 450);
  await shot(p, '03-vaulted-hall-bug');

  // Walk to the lost bug -> trigger surrounded -> goblins bolt & climb pillars -> red light & Balrog!
  await p.evaluate(() => {
    const d = window.__moriaDeep;
    d.pos.set(0, -96);
    d.yaw = 0; // facing north toward the far archway where the red light & Balrog emerge!
    d.pitch = 0.14;
  });
  // Advance simulation cleanly until goblins climb pillars & Balrog emerges!
  await p.waitForFunction(() => {
    const s = window.__moriaDeep?.state;
    return s && s.balrog.visible && s.balrog.z > -117;
  }, null, { timeout: 65000 });
  const balrogCheck = await p.evaluate(() => {
    const s = window.__moriaDeep.state;
    const climbing = s.goblins.filter(g => g.state === 'climb' && g.y > -10).length;
    return { phase: s.phase, climbing, balrogVisible: s.balrog.visible, redLight: s.balrog.redLight };
  });
  check(balrogCheck.climbing >= 6, 'Goblins climbed up the stone pillars (' + balrogCheck.climbing + ')');
  check(balrogCheck.balrogVisible && balrogCheck.redLight > 0.7, 'Red light bloomed and Balrog emerged (' + JSON.stringify(balrogCheck) + ')');

  // Position camera slightly back so we frame the Balrog + spiral pillars + goblins clinging to pillars!
  await p.evaluate(() => {
    const d = window.__moriaDeep;
    d.pos.set(0, -92);
    d.yaw = 0;
    d.pitch = 0.16;
  });
  await wait(p, 350);
  await shot(p, '04-goblins-pillars-balrog');

  // Screenshot 4b: Close-up looking up at the enormous 16.5m Balrog's curved ram horns, glaring eyes & roaring fiery maw!
  await p.evaluate(() => {
    const d = window.__moriaDeep;
    d.pos.set(0, d.state.balrog.z + 17);
    d.yaw = 0;
    d.pitch = 0.32;
    d.roarPulse = 1.0;
  });
  await wait(p, 300);
  await shot(p, '04b-balrog-closeup');

  // Screenshot 5: Narrow Arched Bridge of Khazad-dûm (Reference Image 2 vista!)
  await p.evaluate(() => {
    const d = window.__moriaDeep;
    d.pos.set(30, -96);
    d.yaw = -Math.PI / 2; // looking east straight across the narrow arched bridge toward the illuminated exit archway!
    d.pitch = 0.06;
    d.state.balrog.x = 20; d.state.balrog.z = -96;
  });
  await wait(p, 400);
  await shot(p, '05-bridge-khazad-dum');

  // Also grab a dramatic rear-quarter view of the Bridge + Balrog behind from mid-bridge!
  await p.evaluate(() => {
    const d = window.__moriaDeep;
    d.pos.set(49, -96);
    d.yaw = Math.PI / 2; // looking back west across the narrow arched bridge at the blazing Balrog & towering arches!
    d.pitch = 0.08;
  });
  await wait(p, 350);
  await shot(p, '05b-bridge-balrog-behind');

  // Sprint across the exit archway to complete rescue!
  await p.evaluate(() => {
    const d = window.__moriaDeep;
    d.pos.set(66.0, -96);
  });
  await p.waitForSelector('[data-test=moria-deep-end][data-kind=escaped]', { timeout: 10000 });
  await wait(p, 900);
  await shot(p, '06-escaped-modal');

  // Verify the lost bug is BACK in the player's barn on the server!
  const barnRes = await (await fetch(B + '/api/barn', { headers: { cookie: sid } })).json();
  check(!!barnRes.pen, 'Rescued bug is back in the player barn on the server!');
  const lostAfter = await (await fetch(B + '/api/mines/moria/lost-bug', { headers: { cookie: sid } })).json();
  check(lostAfter.bug === null, 'goblinTaken archive cleared after rescue');
  check(errs.length === 0, 'Zero page errors on desktop walkthrough: ' + errs.join('; '));
  await ctx.close();

  // 2. iPhone Duo unfolded (951x669, touch) check
  const duoUser = await loginWithBug('duoHero', 'duohero@example.test');
  const duoCtx = await browser.newContext({ viewport: { width: 951, height: 669 }, isMobile: true, hasTouch: true });
  await duoCtx.addCookies([{ name: 'bba_sid', value: duoUser.cookie, url: B }]);
  const dp = await duoCtx.newPage();
  const duoErrs = [];
  dp.on('pageerror', (e) => duoErrs.push(e.message));
  await enterChamber(dp);
  await dp.evaluate(() => {
    const c = window.__moriaChamber;
    c.pos.set(-2.4, -4.6); c.yaw = 0; c.swing();
  });
  await wait(dp, 300);
  await dp.evaluate(() => {
    const c = window.__moriaChamber;
    c.pos.set(6.45, 3.1); c.input.f = 1;
  });
  await dp.waitForFunction(() => !!window.__moriaDeep, null, { timeout: 15000 });
  await dp.evaluate(() => {
    const d = window.__moriaDeep;
    d.pos.set(0, -64); d.yaw = 0; d.pitch = 0.16;
  });
  await wait(dp, 400);
  await shot(dp, '07-iphone-duo-unfolded');
  check(duoErrs.length === 0, 'Zero page errors on iPhone Duo unfolded: ' + duoErrs.join('; '));
  await duoCtx.close();

  await browser.close();
} finally {
  srv.kill();
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
}

if (fails.length) {
  console.error('FAILED:', fails);
  process.exit(1);
}
console.log('ALL E2E DEEP MORIA CHECKS PASSED!');
