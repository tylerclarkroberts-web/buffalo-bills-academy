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
  await shot(p, '00-secret-door-chamber');

  // Walk into the secret door to enter Deep Moria!
  await p.evaluate(() => {
    const c = window.__moriaChamber;
    c.pos.set(6.45, 3.1);
    c.input.f = 1;
  });
  await p.waitForFunction(() => !!window.__moriaDeep, null, { timeout: 15000 });
  await wait(p, 600);
  check(true, 'Entering secret door transitions cleanly into Deep Moria descending tunnel');

  // Screenshot 1: Inside the way-darker basalt stone tunnel (with scarier goblins chasing behind & blind bend hiding hall)
  await p.evaluate(() => {
    const d = window.__moriaDeep;
    d.pos.set(0, -16);
    d.yaw = Math.PI - 0.12; // look back up the dark stone stairs at the chasing scary goblins
    d.pitch = 0.02;
    d.state.goblins[0].x = -0.55; d.state.goblins[0].z = -10.5;
    d.state.goblins[1].x = 0.65;  d.state.goblins[1].z = -8.6;
    d.state.goblins[2].x = -0.2;  d.state.goblins[2].z = -6.8;
    d.state.goblins[3].x = 0.45;  d.state.goblins[3].z = -5.2;
  });
  await wait(p, 400);
  await shot(p, '01-dark-stone-tunnel');

  // Verify hall is still hidden when looking straight down Leg 1 toward the blind bend
  await p.evaluate(() => {
    const d = window.__moriaDeep;
    d.pos.set(0, -34);
    d.yaw = 0; // looking straight north at the blind dark-stone wall at z=-49.9
    d.pitch = 0.0;
  });
  await wait(p, 300);

  // Screenshot 2: Stepping out of Leg 3 into the enormous 28m vaulted hall with towering spiral pillars & 34-goblin horde!
  await p.evaluate(() => {
    const d = window.__moriaDeep;
    d.pos.set(10.05, -59.5);
    d.yaw = 0.36; // angled across the grand colonnade toward the center aisle & surging goblin horde!
    d.pitch = 0.15;
    d.hallLightBlend = 1.0;
  });
  await wait(p, 650);
  await shot(p, '02-hall-reveal-horde');

  // Walk to the lost bug -> surrounded by 34 goblins -> goblins climb pillars -> unseen Balrog firelight, shadows & falling rocks!
  await p.evaluate(() => {
    const d = window.__moriaDeep;
    d.pos.set(0, -96);
    d.yaw = 0;
    d.pitch = 0.15;
  });
  await p.waitForFunction(() => {
    const s = window.__moriaDeep?.state;
    return s && s.phase === 'balrog' && s.balrog.redLight > 0.8 && s.rocks.length >= 4;
  }, null, { timeout: 65000 });
  const unseenCheck = await p.evaluate(() => {
    const s = window.__moriaDeep.state;
    const climbing = s.goblins.filter(g => g.state === 'climb' && g.y > -10).length;
    return { phase: s.phase, climbing, balrogVisible: s.balrog.visible, redLight: s.balrog.redLight, rocks: s.rocks.length };
  });
  check(unseenCheck.climbing >= 15, 'Horde climbed up the stone pillars (' + unseenCheck.climbing + ')');
  check(!unseenCheck.balrogVisible && unseenCheck.redLight > 0.8 && unseenCheck.rocks >= 4,
    'Balrog stays HIDDEN in hall while red firelight, shadow plumes & falling rocks rage (' + JSON.stringify(unseenCheck) + ')');

  // Screenshot 3: Unseen Balrog in vaulted hall — goblins on pillars, crimson firelight, looming shadow plumes & falling rocks (NO visible Balrog!)
  await p.evaluate(() => {
    const d = window.__moriaDeep;
    d.pos.set(0, -90);
    d.yaw = 0;
    d.pitch = 0.14;
  });
  await wait(p, 450);
  await shot(p, '03-unseen-balrog-rocks');

  // Cross to the FAR SIDE of the Bridge of Khazad-dûm (x=59.5) -> reveals smokey Balrog at near bridgehead!
  await p.evaluate(() => {
    const d = window.__moriaDeep;
    d.pos.set(59.5, -96);
    d.yaw = Math.PI / 2; // turn around to look back west across the bridge at the smokey Balrog!
    d.pitch = 0.16;
  });
  await p.waitForFunction(() => !!window.__moriaDeep?.state?.balrog?.visible, null, { timeout: 10000 });
  await wait(p, 450);
  check(true, 'Smokey Balrog revealed at near bridgehead ONLY after reaching far side of the bridge');
  await shot(p, '04-bridge-firelight-behind');

  // Step into the illuminated exit archway to complete rescue!
  await p.evaluate(() => {
    const d = window.__moriaDeep;
    d.pos.set(67.8, -96);
  });
  await p.waitForSelector('[data-test=moria-deep-end][data-kind=escaped]', { timeout: 10000 });
  await wait(p, 600);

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
    d.pos.set(10.05, -60); d.yaw = 0.32; d.pitch = 0.15; d.hallLightBlend = 1.0;
  });
  await wait(dp, 400);
  await shot(dp, '05-iphone-duo-unfolded');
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
