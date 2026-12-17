// Browser check + screenshots for the Doors of Durin in Shaft 7 (moria.js). Boots its own throwaway server, clocks in,
// stands at the Doors, gets the riddle wrong and then right, walks through into the Chamber of Mazarbul, knocks the
// skeleton into the well, gets killed by goblins, wakes up back in the tunnel, and checks nothing called the mine API.
//   npm run build && PLAYWRIGHT_DIR=/path/with/playwright-core node scripts/e2e-moria-door.mjs   (OUT=dir for screenshots, SIZES=1280x720,390x844m)
import { spawn } from 'node:child_process';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createRequire } from 'node:module';

const req = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, 'x.js') : import.meta.url);
const { chromium } = req('playwright-core');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = process.env.OUT; const SIZES_ENV = process.env.SIZES;
const PORT = 3980 + Math.floor(Math.random() * 9);
const B = 'http://localhost:' + PORT;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-e2e-moria-'));
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, DEV_LOGIN: '1', MINE_TRAINING: '0', SLACK_BOT_TOKEN: '' }, stdio: 'ignore' });
const fails = []; const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails.push(msg); };
const shot = async (p, name) => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await p.screenshot({ path: path.join(OUT, name + '.png') }); } };
async function login(name, email) {
  const r = await fetch(B + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email }) });
  return r.headers.get('set-cookie').split(';')[0].split('=')[1];
}
let PNG = null; try { PNG = req('pngjs').PNG; } catch { /* optional */ }
const lit = async (loc) => { const buf = await loc.screenshot(); if (!PNG) return 1; const d = PNG.sync.read(buf).data; let n = 0, t = 0; for (let i = 0; i < d.length; i += 16) { t++; if (d[i] + d[i + 1] + d[i + 2] > 60) n++; } return n / t; };
const wait = (p, ms) => p.waitForTimeout(ms);

async function run(browser, sid, s) {
  const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, isMobile: !!s.m, hasTouch: !!s.m });
  await ctx.addCookies([{ name: 'bba_sid', value: sid, url: B }]);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message + (process.env.STACK ? ' ' + e.stack : '')));
  const reqs = []; p.on('request', (r) => reqs.push({ url: r.url(), method: r.method(), t: Date.now() }));
  await p.goto(B + '/mines'); await p.click('[data-test=mine-clock-in]'); await p.waitForSelector('.m-canvas', { timeout: 60000 });
  await p.waitForFunction(() => !!window.__acidMine); await wait(p, 3000);
  await p.waitForFunction(() => !window.__acidMine.momentFrame && !window.__acidMine.introLook, null, { timeout: 15000 }).catch(() => null);
  const info = await p.evaluate(() => { const m = window.__acidMine; return m.moria ? { at: m.moria.at, state: m.moria.state } : null; });
  check(!!info, s.n + ': Shaft 7 has the Doors of Durin');
  if (!info) { await ctx.close(); return; }
  check(info.at.seconds >= 10 && info.at.seconds <= 20, s.n + ': the Doors are ' + info.at.steps + ' tiles (' + info.at.seconds + ' s of walking) from the lift at tile ' + info.at.x + ',' + info.at.y);
  // walk there along the tunnels at walking pace (the server snaps anybody who teleports), timing it
  const walked = await p.evaluate(() => new Promise((done) => {
    const m = window.__acidMine, g = m.maze.grid, at = m.moria.at, T = 2.2, sx = Math.round(m.pos.x / T), sy = Math.round(m.pos.y / T);
    const prev = new Map([[sx + ',' + sy, null]]), q = [[sx, sy]];
    while (q.length) { const [x, y] = q.shift(); if (x === at.x && y === at.y) break; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + dx) + ',' + (y + dy); if (g[y + dy]?.[x + dx] === 0 && !prev.has(k)) { prev.set(k, [x, y]); q.push([x + dx, y + dy]); } } }
    const path = []; for (let c = [at.x, at.y]; c; c = prev.get(c[0] + ',' + c[1])) path.unshift(c);
    const t0 = performance.now(); let i = 1, last = t0;
    const step = (now) => {
      const dt = (now - last) / 1000; last = now;
      if (i >= path.length) { done({ secs: (now - t0) / 1000, tiles: path.length - 1 }); return; }
      const tx = path[i][0] * T, tz = path[i][1] * T, dx = tx - m.pos.x, dz = tz - m.pos.y, d = Math.hypot(dx, dz), sp = 3.6 * dt;
      m.yaw = Math.atan2(-dx, -dz);
      if (d <= sp) { m.pos.set(tx, tz); i++; } else m.pos.set(m.pos.x + dx / d * sp, m.pos.y + dz / d * sp);
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }));
  check(walked.secs >= 9 && walked.secs <= 21, s.n + ': walking the tunnels from the lift to the Doors took ' + walked.secs.toFixed(1) + ' s (' + walked.tiles + ' tiles)');
  // stand back a little from the Doors and look at them
  await p.evaluate(() => { const m = window.__acidMine, d = m.moria, T = 2.2; m.pos.set((d.at.x - d.at.dx * 0.3) * T, (d.at.y - d.at.dy * 0.3) * T); const q = d.group.position; m.yaw = Math.atan2(-(q.x - m.pos.x), -(q.z - m.pos.y)); m.pitch = 0.08; });
  await p.waitForSelector('[data-test=moria-prompt]', { timeout: 4000 }).catch(() => null);
  check(!!(await p.$('[data-test=moria-prompt]')), s.n + ': the arch prompt shows at the Doors');
  await wait(p, 600);
  await shot(p, s.n + '-1-door');
  if (s.m) await p.tap('[data-test=moria-read]'); else await p.keyboard.press('f');
  await p.waitForSelector('[data-test=moria-ask]', { timeout: 3000 }).catch(() => null);
  check(!!(await p.$('[data-test=moria-ask]')), s.n + ': the riddle comes up');
  const posBefore = await p.evaluate(() => [window.__acidMine.pos.x, window.__acidMine.pos.y]);
  await p.fill('[data-test=moria-word]', 'friend');
  await p.keyboard.press('Enter'); await wait(p, 250);
  const wrong = await p.textContent('[data-test=moria-wrong]');
  const posAfter = await p.evaluate(() => [window.__acidMine.pos.x, window.__acidMine.pos.y]);
  check(wrong.length > 4 && await p.evaluate(() => window.__acidMine.moria.state) === 'closed', s.n + ': a wrong word keeps the Doors shut: "' + wrong + '"');
  check(posBefore[0] === posAfter[0] && posBefore[1] === posAfter[1], s.n + ': typing in the riddle does not walk you about');
  await p.fill('[data-test=moria-word]', '  mElLoN ');
  await shot(p, s.n + '-2a-riddle');
  if (s.m) await p.tap('[data-test=moria-speak]'); else await p.keyboard.press('Enter');
  await wait(p, 300);
  check(!(await p.$('[data-test=moria-ask]')) && await p.evaluate(() => window.__acidMine.moria.state) === 'open', s.n + ': "  mElLoN " opens the Doors');
  await wait(p, 1300); await shot(p, s.n + '-2b-opening');
  await wait(p, 2400); await shot(p, s.n + '-2c-open');
  check(await p.evaluate(() => window.__acidMine.moria.open) > 0.95, s.n + ': the leaves have swung open');
  const tIn = Date.now();
  if (s.m) { await p.tap('[data-test=moria-enter]'); }
  else { await p.keyboard.down('w'); await p.waitForSelector('[data-test=moria-chamber]', { timeout: 5000 }).catch(() => null); await p.keyboard.up('w'); }
  await p.waitForSelector('[data-test=moria-chamber]', { timeout: 5000 }).catch(() => null);
  check(!!(await p.$('[data-test=moria-chamber]')), s.n + ': ' + (s.m ? 'GO IN' : 'walking into the doorway') + ' enters the Chamber of Mazarbul');
  if (p.errs.length) console.log('     page errors:', p.errs.join(' | '));
  check(await p.evaluate(() => window.__acidMine?.paused === true), s.n + ': the mine stops drawing behind the Doors');
  await wait(p, 1500);
  await shot(p, s.n + '-3a-chamber');
  check(await lit(p.locator('[data-test=moria-canvas]')) > 0.12, s.n + ': the chamber is lit enough to read');
  await p.evaluate(() => { const c = window.__moriaChamber; c.pos.set(2.6, 4.6); c.yaw = Math.atan2(-(-0.9 - 2.6), -(-2.6 - 4.6)); c.pitch = 0.16; });
  await wait(p, 900); await shot(p, s.n + '-3b-tomb-light');
  await p.evaluate(() => { const c = window.__moriaChamber; c.pos.set(-1.5, -4.1); c.faceSkeleton(); c.pitch = -0.22; });
  await p.waitForSelector('[data-test=moria-aim]', { timeout: 2000 }).catch(() => null);
  check(!!(await p.$('[data-test=moria-aim]')), s.n + ': looking at the skeleton shows the nudge hint');
  await wait(p, 500); await shot(p, s.n + '-3c-skeleton-well');
  // the nudge
  if (s.m) await p.tap('[data-test=moria-swing]'); else await p.keyboard.press('Space');
  await wait(p, 200);
  check(await p.evaluate(() => window.__moriaChamber.ambush.phase) === 'falling', s.n + ': the pick knocks the skeleton loose');
  await wait(p, 260); await shot(p, s.n + '-4a-tumble');
  await p.waitForFunction(() => window.__moriaChamber.ambush.t > 9.4, null, { timeout: 15000 });
  check(await p.evaluate(() => window.__moriaChamber.doorShut > 0), s.n + ': the Doors slam shut when the drums start');
  await shot(p, s.n + '-4b-drums');
  await p.evaluate(() => { const c = window.__moriaChamber; c.pos.set(0.2, 2.6); c.yaw = 0; c.pitch = 0.02; });
  await p.waitForFunction(() => window.__moriaChamber.ambush.goblins.length >= 12, null, { timeout: 8000 }).catch(() => null);
  await wait(p, 700);
  await p.evaluate(() => { const c = window.__moriaChamber, gs = c.ambush.goblins; let x = 0, z = 0; for (const g of gs) { x += g.x; z += g.z; } x /= gs.length; z /= gs.length; c.yaw = Math.atan2(-(x - c.pos.x), -(z - c.pos.y)); });
  await wait(p, 250);
  const sw = await p.evaluate(() => ({ phase: window.__moriaChamber.ambush.phase, n: window.__moriaChamber.ambush.goblins.length }));
  check(sw.phase === 'swarm' && sw.n >= 10, s.n + ': ' + sw.n + ' goblins pour in');
  await shot(p, s.n + '-4c-swarm');
  if (s.m) await p.tap('[data-test=moria-swing]'); else await p.keyboard.press('Space');
  await p.waitForSelector('[data-test=moria-dead]', { timeout: 16000 }).catch(() => null);
  check(!!(await p.$('[data-test=moria-dead]')), s.n + ': the goblins win; the death screen shows');
  await wait(p, 1300); await shot(p, s.n + '-4d-death');
  // The presence heartbeat (pvp/tick, usage/beat) keeps beating, as it does behind the Hall of Doors; nothing else may.
  const writes = reqs.filter((r) => r.t >= tIn && (r.method !== 'GET' || r.url.includes('/api/mines/')) && !/\/api\/(mines\/pvp\/tick|usage\/beat)/.test(r.url));
  check(writes.length === 0, s.n + ': nothing behind the Doors called the mine API beyond the heartbeat (' + writes.map((w) => w.method + ' ' + w.url.replace(B, '')).join(', ') + ')');
  if (s.m) await p.tap('[data-test=moria-wake]'); else await p.keyboard.press('Enter');
  await wait(p, 700);
  const back = await p.evaluate(() => ({ paused: window.__acidMine.paused, state: window.__acidMine.moria.state, chamber: !!document.querySelector('[data-test=moria-chamber]') }));
  check(!back.chamber && back.paused === false && back.state === 'closed', s.n + ': you wake up in a running mine with the Doors shut ' + JSON.stringify(back));
  await shot(p, s.n + '-5-awake');
  check(p.errs.length === 0, s.n + ': no page errors ' + p.errs.join(' | '));
  await ctx.close();
}

async function main() {
  for (let i = 0; i < 50; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  let SIZES = [{ w: 1280, h: 720, n: '1280x720' }, { w: 390, h: 844, m: true, n: '390x844m' }];
  if (SIZES_ENV) SIZES = SIZES.filter((s) => SIZES_ENV.split(',').includes(s.n));
  const sid = await login('Tyler', 'tyler.moria@example.com');
  for (const s of SIZES) await run(browser, sid, s);
  await browser.close();
  console.log(fails.length ? '\n' + fails.length + ' FAILED' : '\nALL OK');
}
main().catch((e) => { console.error(e); fails.push(String(e)); }).finally(() => { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(fails.length ? 1 : 0); });
