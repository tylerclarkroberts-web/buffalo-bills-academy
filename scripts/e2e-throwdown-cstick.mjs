// e2e + screenshots for the Thorax Throwdown C-stick, Grab button and guest fighter Joe Herkimer, on a landscape phone
// (844x390) with real touch input, and the portrait rotate prompt (390x844). A throwaway in-process server (temp data,
// DEV_LOGIN, no Slack) and a made-up player, Rosa. Checks: Joe is first in "All bugs" and fights; a C-stick flick fires
// a smash (no A), holding it charges and letting go swings; a C-stick flick in the air is that aerial; Grab grabs the CPU
// and a C-stick flick throws; the left-side controls don't overlap (pause, C-stick, move stick) and neither do the buttons.
// Joe is drawn from private art (a real person's face): with the overlay in client/public/throwdown/joe/ at build time
// run with ART=1 (checks the real poses load and swap by state); without it ART=0 (checks the silhouette fallback). Either way
// the screenshots are PRIVATE (the default folder is outside the repo) and are never posted anywhere.
// Run: npm run build && ART=1 node scripts/e2e-throwdown-cstick.mjs   (OUT=/some/dir for the pngs)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR || '/workspace/pw/package.json')('playwright-core');
const OUT = process.env.OUT || '/workspace/bug-brawl/shots-v4';
fs.mkdirSync(OUT, { recursive: true });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-throwdown-cs-'));
const { app, service, shutdown } = createApp({ dataDir: dir, staticDir: path.join(ROOT, 'dist'), env: { ...process.env, DEV_LOGIN: '1', SLACK_BOT_TOKEN: '', BICHOS_TICK_MS: '0', COLONIA_TICK_MS: '0' }, marketSources: {}, snapshots: false });
const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
const B = `http://127.0.0.1:${server.address().port}`;
const fails = [];
const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails.push(msg); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const r = await fetch(B + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Rosa', email: `rosa${Date.now()}@example.com` }) });
const ck = (r.headers.get('set-cookie') || '').split(';')[0]; const [cn, sid] = ck.split('='); const { id } = await r.json();
await fetch(B + '/api/me/avatar', { method: 'POST', headers: { cookie: ck, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'gen', seed: 'Rosa' }) });
service.barn.adopt(id, { wildId: 'w-ro-0', battleId: 'b-ro-0', species: 'lamprima', level: 9 });
const bank0 = service.store.players[id].bankroll;

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
await ctx.addCookies([{ name: cn, value: sid, url: B }]);
await ctx.addInitScript(() => { try { localStorage.setItem('tt.debug', '1'); localStorage.setItem('tt.quality', 'medium'); localStorage.setItem('tt.mute', '1'); localStorage.removeItem('tt.prefs'); } catch {} });
const p = await ctx.newPage();
p.on('pageerror', (e) => check(false, `page error: ${e.message}`));
const cdp = await ctx.newCDPSession(p);
const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i + 1 })) });
const center = async (sel) => { const b = await p.locator(sel).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2, b]; };

await p.goto(B + '/throwdown');
await p.waitForSelector('[data-test=tt-title]');
await p.click('[data-test=tt-play]');
await p.waitForSelector('[data-test=tt-select]');
await p.click('[data-test=tt-tab-all]');
const first = p.locator('[data-test=tt-tile]').first();
check((await first.textContent()).includes('Joe Herkimer'), 'select: Joe Herkimer is first in All bugs');
await first.click();
await p.waitForFunction(() => document.querySelectorAll('.tt-thumb-wait').length === 0, null, { timeout: 30000 }).catch(() => {});
await wait(1200);
const prev = await p.locator('[data-test=tt-preview]').textContent();
check(/Joe Herkimer/.test(prev) && /Heavyweight/.test(prev), `select: preview shows Joe, Heavyweight (${prev.slice(0, 80)})`);
await p.screenshot({ path: `${OUT}/phone-844x390-1-select-joe.png` });
// the CPU: a regular barn bug (pick the stag beetle so both are beetles side by side)
await p.click('[data-test=tt-pick-cpu]');
await p.locator('[data-test=tt-tile]', { hasText: /Lamprima|Stag/i }).first().click().catch(() => {});
await p.click('[data-test=tt-fight]');
await p.waitForSelector('[data-test=tt-match]');
await p.waitForSelector('[data-test=tt-count]', { state: 'detached', timeout: 60000 });
check(await p.evaluate(() => window.__tt.world.fighters[0].spec.sp === 'joe-herkimer'), 'match: P1 is Joe');
const WANT_ART = process.env.ART === '1';
await p.waitForFunction((w) => window.__tt.scene.F[0].g.userData.sprite.art().ok === w, WANT_ART, { timeout: 15000 }).catch(() => {});
check(await p.evaluate(() => window.__tt.scene.F[0].g.userData.sprite.art().ok) === WANT_ART, WANT_ART ? 'art: the private poses loaded' : 'art: no overlay, silhouette fallback in use');
// the HUD shows the full name, untruncated, and the cards fit on screen
const hudNames = await p.evaluate(() => [...document.querySelectorAll('.tt-card-name')].map((el) => ({ t: el.textContent, clip: el.scrollWidth > el.clientWidth, r: el.getBoundingClientRect().right, W: innerWidth })));
check(hudNames[0].t === 'Joe Herkimer' && !hudNames[0].clip && hudNames.every((n) => n.r <= n.W), `hud: full name "${hudNames[0].t}", not clipped, on screen`);
const poseOf = () => p.evaluate(() => { const g = window.__tt.scene.F[0].g; return { map: g.userData.mat.map?.uuid, w: g.userData.mesh.scale.x }; });
const idlePose = await poseOf();

// layout: nothing on the left overlaps; the buttons don't overlap; all on screen and thumb-sized
const rects = await p.evaluate(() => {
  const r = (s) => { const b = document.querySelector(s).getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }; };
  const base = document.querySelector('.tt-stick-base').getBoundingClientRect();
  return { pause: r('[data-test=tt-pause]'), cs: r('[data-test=tt-cstick]'), base: { l: base.left, t: base.top, r: base.right, b: base.bottom },
    btns: [...document.querySelectorAll('.tt-btn')].map((el) => { const b = el.getBoundingClientRect(); return { n: el.dataset.test, l: b.left, t: b.top, r: b.right, b: b.bottom, w: b.width }; }), W: innerWidth, H: innerHeight };
});
const apart = (a, b) => a.r <= b.l || b.r <= a.l || a.b <= b.t || b.b <= a.t;
check(apart(rects.pause, rects.cs), 'layout: C-stick clear of the pause button');
check(apart(rects.cs, rects.base), `layout: C-stick clear of the resting move stick (gap ${Math.round(rects.base.t - rects.cs.b)} px)`);
check(rects.cs.w >= 84 && rects.cs.l >= 0 && rects.cs.b < rects.H / 2 + 20, `layout: C-stick ${Math.round(rects.cs.w)} px, upper left`);
const B5 = rects.btns; let clash = [];
for (let i = 0; i < B5.length; i++) for (let j = i + 1; j < B5.length; j++) if (!apart(B5[i], B5[j])) clash.push(`${B5[i].n}/${B5[j].n}`);
check(!clash.length, `layout: buttons don't overlap ${clash.join(' ')}`);
const g = B5.find((b) => b.n === 'tt-grab');
check(g && g.t <= Math.min(...B5.map((b) => b.t)) + 0.5 && g.r >= Math.max(...B5.map((b) => b.r)) - 0.5, 'layout: Grab is the top-right button');
check(B5.every((b) => b.w >= 52 && b.r <= rects.W && b.b <= rects.H && b.t >= 0), 'layout: buttons on screen, 52 px or bigger');
await p.screenshot({ path: `${OUT}/phone-844x390-2-controls.png` });

// a record of P1's moves every frame, and a CPU that stands still in front
await p.evaluate(() => {
  const t = window.__tt; t.log = [];
  const orig = t.scene.onEvents.bind(t.scene);
  t.scene.onEvents = (ev) => { const f = t.world.fighters[0]; t.log.push({ m: f.move?.id || null, c: f.move?.charge || 0, s: f.state, ev: ev.map((e) => e.k + ':' + (e.m || '')) }); return orig(ev); };
  t.override[1] = { x: 0, y: 0 };
  t.reset = (o0 = {}, o1 = {}) => {
    const [a, b] = t.world.fighters, still = { y: 0, vx: 0, vy: 0, kvx: 0, kvy: 0, hitlag: 0, hitstun: 0, move: null, t: 0, state: 'idle', grounded: true, plat: null, invuln: 0, hold: null, heldBy: -1 };
    Object.assign(a, still, { x: -1.8, face: 1, pct: 0 }, o0); Object.assign(b, still, { x: -0.65, face: -1, pct: 20, stocks: 3 }, o1); t.log = [];
  };
});
const [cx, cy] = await center('[data-test=tt-cstick]');
const seen = (id) => p.evaluate((m) => window.__tt.log.some((l) => l.m === m), id);

// 1. a quick flick right (down, out and up inside one frame): forward smash, no A
for (let tryN = 0; tryN < 3 && !(await seen('fsmash')); tryN++) {
  await p.evaluate(() => window.__tt.reset()); await wait(250);
  await touch('touchStart', [[cx, cy]]); await touch('touchMove', [[cx + 40, cy]]); await touch('touchEnd', []);
  await p.waitForFunction(() => window.__tt.log.some((l) => l.m === 'fsmash'), null, { timeout: 5000 }).catch(() => {});
}
check(await seen('fsmash'), 'C-stick flick right: forward smash');
if (!(await seen('fsmash'))) console.log(await p.evaluate(() => JSON.stringify(window.__tt.log.slice(0, 6))));
await wait(900);
// 2. flick down: down smash; flick up: up smash
for (const [dx, dy, id] of [[0, 40, 'dsmash'], [0, -40, 'usmash']]) {
  await p.evaluate(() => window.__tt.reset()); await wait(150);
  await touch('touchStart', [[cx, cy]]); await touch('touchMove', [[cx + dx, cy + dy]]); await wait(40); await touch('touchEnd', []);
  await p.waitForFunction((m) => window.__tt.log.some((l) => l.m === m), id, { timeout: 5000 }).catch(() => {});
  check(await seen(id), `C-stick flick ${dy > 0 ? 'down' : 'up'}: ${id}`);
  await wait(900);
}
// 3. hold right: charges (and the CPU takes nothing yet), let go: the smash lands
await p.evaluate(() => window.__tt.reset()); await wait(150);
await touch('touchStart', [[cx, cy]]); await touch('touchMove', [[cx + 42, cy + 4]]);
await wait(500);
await p.waitForFunction(() => (window.__tt.world.fighters[0].move?.charge || 0) >= 12, null, { timeout: 4000 }).catch(() => {});
const mid = await p.evaluate(() => { const f = window.__tt.world.fighters[0]; return { m: f.move?.id, c: f.move?.charge || 0, pct: window.__tt.world.fighters[1].pct, log: JSON.stringify(window.__tt.log.slice(-4)) }; });
if (!(mid.c >= 10)) console.log(mid);
check(mid.m === 'fsmash' && mid.c >= 10 && mid.pct === 20, `C-stick held: forward smash charging (${mid.c} frames)`);
await p.screenshot({ path: `${OUT}/phone-844x390-3-cstick-charge.png` });
await touch('touchEnd', []);
await p.waitForFunction(() => window.__tt.world.fighters[1].pct > 20, null, { timeout: 5000 }).catch(() => {});
const hitPct = await p.evaluate(() => window.__tt.world.fighters[1].pct);
check(hitPct > 40, `released: the charged smash lands (${Math.round(hitPct - 20)} %)`);
await wait(1400);
// 4. in the air: C-stick up is up air even while drifting
await p.evaluate(() => { window.__tt.reset({ y: 3.2, grounded: false, state: 'air', vy: 0.05 }, { x: 3 }); });
await touch('touchStart', [[cx, cy]]); await touch('touchMove', [[cx, cy - 40]]); await wait(30); await touch('touchEnd', []);
await p.waitForFunction(() => window.__tt.log.some((l) => l.m === 'uair'), null, { timeout: 5000 }).catch(() => {});
check(await seen('uair'), 'C-stick up in the air: up air');
await wait(1500);
// 4b. airborne: the jump pose (and a different texture from idle)
await p.evaluate(() => window.__tt.reset({ y: 4.2, grounded: false, state: 'air', vy: 0.06 }, { x: 3 }));
await p.waitForFunction((m) => window.__tt.scene.F[0].g.userData.mat.map?.uuid !== m, idlePose.map, { timeout: 4000 }).catch(() => {});
const air = await poseOf();
check(air.map !== idlePose.map, 'airborne: the jump pose replaces idle');
if (air.map === idlePose.map) console.log(JSON.stringify(await p.evaluate(() => { const f = window.__tt.world.fighters[0]; return { st: f.state, y: f.y, g: f.grounded, hold: window.__tt.hold, fr: window.__tt.world.frame }; })));
await p.screenshot({ path: `${OUT}/phone-844x390-3b-joe-airborne.png` });
await p.evaluate(() => window.__tt.reset({ x: -1.4 }, { x: 3 }));
await p.waitForFunction((m) => window.__tt.scene.F[0].g.userData.mat.map?.uuid === m, idlePose.map, { timeout: 4000 }).catch(() => {});
const back = await poseOf();
check(back.map === idlePose.map, 'landed: back to the idle pose');
// 4c. mid-punch: a forward smash caught on its active frames (the CPU out of reach so nothing covers him)
await p.evaluate(() => { const t = window.__tt; t.reset({ x: -1.5 }, { x: 0.9 }); t.hold = true; let n = 0; t.override[0] = () => (n++ < 1 ? { x: 0, y: 0, smashX: 1 } : { x: 0, y: 0 }); for (let i = 0; i < 60; i++) { t.step(1); const f = t.world.fighters[0]; if (f.move && f.move.t >= f.spec.kit[f.move.id].st + 1) break; } t.scene.frame(1); t.scene.frame(1); });
await wait(300);
check((await poseOf()).map !== idlePose.map, 'smash: the punch pose');
await p.screenshot({ path: `${OUT}/phone-844x390-3c-joe-punch.png` });
await p.evaluate(() => { const t = window.__tt; t.hold = false; t.override[0] = null; });
await wait(900);
// 5. Grab: tap the Grab button with the CPU in front; then flick the C-stick back: back throw (Suplex)
await p.evaluate(() => window.__tt.reset({ x: -1.4 }, { x: -0.55, pct: 60 })); await wait(150);
const [gx, gy] = await center('[data-test=tt-grab]');
await touch('touchStart', [[gx, gy]]); await wait(60); await touch('touchEnd', []);
await p.waitForFunction(() => window.__tt.world.fighters[0].state === 'hold', null, { timeout: 5000 }).catch(() => {});
const held = await p.evaluate(() => window.__tt.world.fighters.map((f) => f.state));
check(held[0] === 'hold' && held[1] === 'held', `Grab button grabs the CPU (${held.join('/')})`);
await p.evaluate(() => { window.__tt.override[1] = (w) => ({ x: 0, y: 0 }); }); // don't mash out before the shot
await wait(150);
await p.screenshot({ path: `${OUT}/phone-844x390-4-joe-grab.png` });
await touch('touchStart', [[cx, cy]]); await touch('touchMove', [[cx - 40, cy]]); await wait(30); await touch('touchEnd', []);
await p.waitForFunction(() => window.__tt.log.some((l) => l.ev.includes('hit:bthrow')), null, { timeout: 5000 }).catch(() => {});
check(await p.evaluate(() => window.__tt.log.some((l) => l.ev.includes('hit:bthrow'))), 'C-stick back while holding: back throw lands');
await wait(1500);
// 6. Joe's Haymaker, frozen at the hit
await p.evaluate(() => { const t = window.__tt; t.reset({ x: -1.6 }, { x: -0.5, pct: 70 }); let n = 0; t.override[0] = () => (n++ < 2 ? { x: 0, y: 0, special: true } : { x: 0, y: 0 }); });
await p.waitForFunction(() => window.__tt.world.fighters[1].state === 'hitstun', null, { timeout: 8000 }).catch(() => check(false, 'Haymaker lands'));
await p.evaluate(() => { const t = window.__tt; t.hold = true; for (let i = 0; i < 3; i++) { t.step(1); t.scene.frame(1); } });
await wait(250);
check(await p.evaluate(() => window.__tt.log.some((l) => l.m === 'nspec')), 'Joe: Haymaker (neutral B)');
const punchPose = await poseOf();
check(punchPose.map !== idlePose.map && punchPose.map, 'Haymaker: the punch pose');
await p.screenshot({ path: `${OUT}/phone-844x390-5-joe-haymaker.png` });
await p.evaluate(() => { const t = window.__tt; t.hold = false; t.override[0] = null; });
await wait(1600);
// 7. Joe idle beside the CPU, a clean look at him in a match
await p.evaluate(() => { const t = window.__tt; t.reset({ x: -1.2 }, { x: 1.2, pct: 0 }); });
await wait(1000);
await p.screenshot({ path: `${OUT}/phone-844x390-6-joe-match.png` });
await ctx.close();

// portrait: the game asks you to turn the phone (landscape only)
const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
await ctx2.addCookies([{ name: cn, value: sid, url: B }]);
const p2 = await ctx2.newPage();
await p2.goto(B + '/throwdown');
await p2.waitForSelector('.tt-rotate', { state: 'attached' });
await wait(800);
check(await p2.evaluate(() => getComputedStyle(document.querySelector('.tt-rotate')).display === 'none'), 'portrait: the title is usable upright (no turn-your-phone cover)');
await p2.click('[data-test=tt-play]'); await p2.waitForSelector('[data-test=tt-select]');
check(await p2.evaluate(() => getComputedStyle(document.querySelector('.tt-rotate')).display === 'none'), 'portrait: the picker is usable upright (no turn-your-phone cover)');
await p2.click('[data-test=tt-fight]'); await p2.waitForSelector('[data-test=tt-match]'); await wait(600);
check(await p2.evaluate(() => getComputedStyle(document.querySelector('.tt-rotate')).display !== 'none'), 'portrait: the match asks you to turn the phone');
await p2.screenshot({ path: `${OUT}/phone-390x844-portrait.png` });
await ctx2.close();

check(service.store.players[id].bankroll === bank0, 'no money moved');
await browser.close();
shutdown?.(); server.closeAllConnections?.(); server.close(); fs.rmSync(dir, { recursive: true, force: true });
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall ok');
process.exit(fails.length ? 1 : 0);
