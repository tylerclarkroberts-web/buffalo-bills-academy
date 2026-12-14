// The tamperers in real browsers, forced on through the dev-login-only override (POST /api/dev/tamperer).
// Desktop and two phone sizes: a few tiles in, one of the two rushes you, holds you about four seconds (no walking,
// turning or swinging) while the view jolts, then runs; the geiger turns amber and leads to a decoy deep in the mine,
// far from real acid, that jumps on when you reach it. Also: the drawn stand-in when the private art is absent, and a
// reload keeps the meter wrecked without replaying the ambush.
//   npm run build && PLAYWRIGHT_DIR=/path/with/playwright-core [CHROME_PATH=/usr/bin/google-chrome] OUT=shots node scripts/e2e-geiger-tamperer.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createRequire } from 'node:module';

const req = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, 'x.js') : import.meta.url);
const { chromium } = req('playwright-core');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = process.env.OUT;
const PORT = 4320 + Math.floor(Math.random() * 9), B = 'http://localhost:' + PORT;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-tamper-'));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, DEV_LOGIN: '1', SLACK_BOT_TOKEN: '' }, stdio: ['ignore', 'ignore', 'inherit'] });
const fails = []; const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails.push(msg); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = async (p, name) => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await p.screenshot({ path: path.join(OUT, name + '.png') }); } };
const post = (me, url, body) => fetch(B + url, { method: 'POST', headers: { 'content-type': 'application/json', cookie: me.cookie }, body: JSON.stringify(body) }).then((r) => r.json());
async function login(name) {
  const r = await fetch(B + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email: name + '@example.test' }) });
  const cookie = r.headers.get('set-cookie').split(';')[0]; return { name, cookie, sid: cookie.split('=')[1] };
}
const STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function bfs(g, s) { const W = g.length, d = Array.from({ length: W }, () => new Array(W).fill(-1)), q = []; for (const p of s) { d[p.y][p.x] = 0; q.push(p); } for (let i = 0; i < q.length; i++) { const { x, y } = q[i]; for (const [dx, dy] of STEPS) { const X = x + dx, Y = y + dy; if (g[Y]?.[X] === 0 && d[Y][X] < 0) { d[Y][X] = d[y][x] + 1; q.push({ x: X, y: Y }); } } } return d; }
/** A spot with a long straight run of tunnel ahead, near the lift, and the yaw that looks down it. */
function corridor(g, start) {
  const d = bfs(g, [start]); let best = null;
  for (let y = 1; y < g.length - 1; y++) for (let x = 1; x < g.length - 1; x++) for (const [dx, dy] of STEPS) {
    if (!(d[y][x] >= 3)) continue; let n = 0; while (g[y + dy * (n + 1)]?.[x + dx * (n + 1)] === 0) n++;
    if (n >= 4 && (!best || d[y][x] < best.d)) best = { x, y, d: d[y][x], yaw: Math.atan2(-dx, -dy) };
  }
  return best;
}
async function open(browser, me, vp, { noArt = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, isMobile: !!vp.m, hasTouch: !!vp.m, deviceScaleFactor: vp.m ? 2 : 1 });
  await ctx.addCookies([{ name: 'bba_sid', value: me.sid, url: B }]);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  if (noArt) await p.route('**/api/mine-visitor-*.png', (r) => r.fulfill({ status: 404, body: '{}' }));
  await p.goto(B + '/mines');
  await p.click('text=[ CLOCK IN ]'); await p.waitForSelector('.m-canvas');
  await p.waitForFunction(() => !!window.__acidMine && !!window.__acidTamper, null, { timeout: 15000 });
  await p.waitForTimeout(700);
  await p.evaluate(() => { // keep the stage to just them: no other figures, no wild bugs
    const s = window.__acidMine;
    if (s.visitor?.group) s.visitor.group.visible = false; s.stalker = null;
    if (s.faunMesh?.group) s.faunMesh.group.visible = false; s.faun = null;
    if (s.heesheeMesh?.group) s.heesheeMesh.group.visible = false; s.heeshee = null;
    try { s.setWilds([]); } catch { /* */ } s.setWilds = () => {}; s.setOthers = () => {};
    if (s.miners) { s.miners.dispose(); s.miners.set = () => {}; } // other e2e miners standing in the same tunnel
  });
  return p;
}
const T = (p) => p.evaluate(() => { const t = window.__acidTamper, s = window.__acidMine; return { state: t.state, holding: t.holding, wrecked: t.wrecked, decoy: t.decoy, hops: t.hops, bars: t.bars, painted: t.painted, x: s.pos.x / 2.2, y: s.pos.y / 2.2, yaw: s.yaw }; });
const hudOk = (p) => p.evaluate(() => {
  const r = document.querySelector('.m-hud.tr')?.getBoundingClientRect(), g = document.querySelector('[data-test="geiger"]')?.getBoundingClientRect(), l = document.querySelector('.m-hud.tl')?.getBoundingClientRect();
  const inside = (b) => b && b.left >= 0 && b.top >= 0 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight + 0.5;
  const overlap = r && l && !(l.right <= r.left || r.right <= l.left || l.bottom <= r.top || r.bottom <= l.top);
  return { inside: inside(r) && inside(g) && inside(l), overlap, noScroll: document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1 };
});

async function ambush(browser, me, vp, who, tag, opts = {}) {
  await post(me, '/api/dev/horror', { on: false }); await post(me, '/api/dev/heeshee', { on: false });
  await post(me, '/api/dev/tamperer', { on: who });
  const p = await open(browser, me, vp, opts);
  const g = await p.evaluate(() => window.__acidMine.maze.grid), start = await p.evaluate(() => ({ x: Math.round(window.__acidMine.pos.x / 2.2), y: Math.round(window.__acidMine.pos.y / 2.2) }));
  const c = corridor(g, start);
  check(!!c, tag + ': a straight tunnel to stand in');
  await p.evaluate(({ x, y, yaw }) => { const s = window.__acidMine; s.pos.set(x * 2.2, y * 2.2); s.yaw = yaw; }, c);
  await wait(300);
  check((await T(p)).state === 'waiting', tag + ': nobody at clock-in; they wait until you are a few tiles in');
  if (!opts.noArt) await p.waitForFunction(() => window.__acidTamper.painted, null, { timeout: 8000 }).catch(() => {});
  check((await T(p)).painted === !opts.noArt, tag + (opts.noArt ? ': no private art, the drawn stand-in' : ': the private painted art loaded'));
  await p.evaluate(() => window.__acidTamper.spring());
  await p.waitForFunction(() => window.__acidTamper.state === 'rush', null, { timeout: 4000 });
  const t0 = Date.now();
  await wait(220); await shot(p, tag + '-1-rush');
  await p.waitForFunction(() => window.__acidTamper.state === 'rough', null, { timeout: 3000 });
  await wait(150); await shot(p, tag + '-2-grab');
  check(await p.locator('[data-test="tamper-hold"]').count() === 1, tag + ': red-black vignette while they hold you');
  // try to walk and turn away: they have you
  const a = await T(p);
  await p.keyboard.down('w'); await p.keyboard.down('ArrowLeft'); await wait(700); await p.keyboard.up('w'); await p.keyboard.up('ArrowLeft');
  const b = await T(p);
  const toward = await p.evaluate(() => { const s = window.__acidMine, t = s.tamperer; return Math.hypot(s.pos.x - t.x, s.pos.y - t.z); });
  check(b.holding && toward > 0.9 && toward < 1.8, tag + ': W and turning do nothing while held (still ' + toward.toFixed(2) + ' m from them)');
  await shot(p, tag + '-3-shove');
  const line = await p.evaluate(() => document.querySelector('.m-play')?.innerText || '');
  check(/THEY|SOMEBODY|HANDS|GEIGER/.test(line), tag + ': short unnamed cues on screen');
  const held = await hudOk(p); check(held.inside && !held.overlap && held.noScroll, tag + ': HUD fits during the hold ' + JSON.stringify(held));
  await wait(Math.max(0, 2600 - (Date.now() - t0))); await shot(p, tag + '-4-wrench');
  await p.waitForFunction(() => window.__acidTamper.state === 'flee' || window.__acidTamper.state === 'gone', null, { timeout: 4000 });
  const heldFor = (Date.now() - t0) / 1000;
  check(heldFor >= 3.4 && heldFor <= 5.2, tag + ': held about four seconds (' + heldFor.toFixed(1) + ' s)');
  await wait(330); await shot(p, tag + '-5-flee');
  const turned = await p.evaluate(() => { const m = window.__acidMine.tampererMesh; return { back: m.back, backVisible: m.group.children.some((c) => c !== m.mesh && c.isMesh && c.visible && c.material?.map?.image?.width === 512) }; });
  check(turned.back, tag + ': they turn round and you see their back as they bolt ' + JSON.stringify(turned));
  await wait(250); await shot(p, tag + '-5b-flee-back');
  const f = await T(p);
  check(f.wrecked && !!f.decoy, tag + ': geiger wrecked, pointing at a decoy');
  const x0 = f.x, y0 = f.y;
  await p.keyboard.down('w'); await wait(500); await p.keyboard.up('w');
  const moved = await T(p);
  check(Math.hypot(moved.x - x0, moved.y - y0) > 0.3, tag + ': control is back the moment they run');
  await p.waitForFunction(() => window.__acidTamper.state === 'gone', null, { timeout: 5000 });
  await wait(500); await shot(p, tag + '-6-wrecked-hud');
  check(await p.locator('.geiger.wrecked').count() === 1, tag + ': geiger reads amber (wrecked)');
  const after = await hudOk(p); check(after.inside && !after.overlap && after.noScroll, tag + ': HUD fits after ' + JSON.stringify(after));
  // the decoy: deep, far from acid; it jumps when you get there; at real acid the meter is not screaming
  const acid = await p.evaluate(() => window.__acidTamper.acid());
  const acidD = bfs(g, acid), lift = bfs(g, [start]), deepest = Math.max(...lift.flat());
  const d1 = (await T(p)).decoy;
  check(acidD[d1.y][d1.x] >= 6, tag + ': decoy ' + acidD[d1.y][d1.x] + ' tiles of tunnel from the nearest real acid');
  check(lift[d1.y][d1.x] >= deepest * 0.4, tag + ': decoy deep in the mine (' + lift[d1.y][d1.x] + ' of ' + deepest + ' from the lift)');
  const toD = bfs(g, [d1]); const near = [];
  for (let y = 0; y < g.length; y++) for (let x = 0; x < g.length; x++) if (toD[y][x] === 3) near.push({ x, y });
  await p.evaluate(({ x, y }) => window.__acidMine.pos.set(x * 2.2, y * 2.2), near[0]);
  await p.waitForFunction(() => window.__acidTamper.bars >= 8, null, { timeout: 4000 }).catch(() => {});
  const close = await T(p);
  check(close.bars >= 8, tag + ': three tiles from the decoy the meter is screaming (' + close.bars + ' bars)');
  await shot(p, tag + '-7-so-close');
  await p.evaluate(({ x, y }) => window.__acidMine.pos.set(x * 2.2, y * 2.2), d1);
  await p.waitForFunction(() => window.__acidTamper.hops >= 1, null, { timeout: 8000 }).catch(() => {});
  const hop = await T(p);
  check(hop.hops >= 1 && (hop.decoy.x !== d1.x || hop.decoy.y !== d1.y), tag + ': reach it and it jumps somewhere else ' + JSON.stringify({ hops: hop.hops, from: d1, to: hop.decoy, at: [hop.x.toFixed(1), hop.y.toFixed(1)] }));
  check(acidD[hop.decoy.y][hop.decoy.x] >= 6, tag + ': the next decoy also avoids real acid');
  const pool = acid[0]; await p.evaluate(({ x, y }) => window.__acidMine.pos.set(x * 2.2, y * 2.2), pool); await wait(1200);
  const atAcid = await T(p);
  check(atAcid.bars < 10, tag + ': standing on real acid the wrecked meter does not point at it (' + atAcid.bars + ' bars)');
  check(p.errs.length === 0, tag + ': no page errors ' + p.errs.join(' | '));
  return p;
}

try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(B + '/api/health')).ok) break; } catch { /* booting */ } await wait(250); }
  const browser = await chromium.launch({ ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}), args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const me = await login('tamper' + Math.floor(Math.random() * 1e6));
  const lost = await post(me, '/api/dev/tamperer', { on: null });
  check(lost.lostBug === false, 'a fresh miner has not lost a bug to the Heeshee (1 in 3 odds)');
  const d = await ambush(browser, me, { w: 1280, h: 800 }, 1, 'desktop-v1');
  // a reload after the ambush: still wrecked, no replay
  await d.reload(); await d.click('text=[ CLOCK IN ]').catch(() => {}); await d.waitForFunction(() => !!window.__acidTamper, null, { timeout: 15000 }); await wait(600);
  const back = await T(d);
  check(back.state === 'gone' && back.wrecked && !!back.decoy, 'desktop: a reload keeps the geiger wrecked and does not replay the ambush');
  await d.context().close();
  const end = await post(me, '/api/mines/quit', { rulesVersion: 2 }).catch(() => null);
  for (const [vp, who, tag, opts] of [[{ w: 390, h: 844, m: true }, 2, 'phone390-v2', {}], [{ w: 375, h: 667, m: true }, 1, 'phone375-v1', {}], [{ w: 1280, h: 800 }, 2, 'desktop-v2-drawn', { noArt: true }], [{ w: 390, h: 844, m: true }, 1, 'phone390-v1-drawn', { noArt: true }]]) {
    const other = await login('tamper' + Math.floor(Math.random() * 1e6));
    const p = await ambush(browser, other, vp, who, tag, opts);
    await p.context().close();
  }
  void end;
  await browser.close();
} catch (e) { console.error(e); fails.push(String(e.message || e)); }
finally { srv.kill(); await wait(400); fs.rmSync(dir, { recursive: true, force: true }); }
console.log(fails.length ? '\n' + fails.length + ' FAILED' : '\nall passed');
process.exit(fails.length ? 1 : 0);
