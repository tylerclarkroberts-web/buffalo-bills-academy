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
const srv = spawn(process.execPath, ['server/index.js'], { cwd: ROOT, env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, DEV_LOGIN: '1', MINE_TRAINING: '0', SLACK_BOT_TOKEN: '', BARN_INCUBATE_MS: '1', BARN_TEST_SPECIES: '1' }, stdio: 'ignore' });
const fails = []; const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails.push(msg); };
const shot = async (p, name) => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await p.screenshot({ path: path.join(OUT, name + '.png') }); } };
async function login(name, email, bug = false) {
  const r = await fetch(B + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email }) });
  const sid = r.headers.get('set-cookie').split(';')[0];
  if (bug) { // give this miner a hatched bug to bring down the mine
    const post = (u, b) => fetch(B + u, { method: 'POST', headers: { 'content-type': 'application/json', cookie: sid }, body: JSON.stringify(b || {}) });
    const st = await (await post('/api/mines/start', { rulesVersion: 2 })).json();
    await post('/api/mines/egg', { shiftId: st.shiftId }); await post('/api/mines/quit', { shiftId: st.shiftId });
    await new Promise((r) => setTimeout(r, 1500));
    await fetch(B + '/api/barn', { headers: { cookie: sid } });
  }
  return sid.split('=')[1];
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
  // stand at a spot on the tunnel side of the Doors, BACK metres out from their face, looking at them
  const stand = (back) => p.evaluate((back) => {
    const m = window.__acidMine, d = m.moria, T = 2.2, q = d.group.position;
    m.pos.set(q.x + d.normal.x * back, q.z + d.normal.y * back); m.yaw = Math.atan2(-(q.x - m.pos.x), -(q.z - m.pos.y)); m.pitch = 0.08;
    const tx = Math.round(m.pos.x / T), ty = Math.round(m.pos.y / T);
    return { tile: m.maze.grid[ty]?.[tx], dist: Math.hypot(q.x - m.pos.x, q.z - m.pos.y) };
  }, back);
  // walk METRES straight back from the Doors (or toward them if negative) at walking pace, sampling how much shows
  const walkAlong = (metres) => p.evaluate((metres) => new Promise((done) => {
    const m = window.__acidMine, d = m.moria, q = d.group.position, dir = Math.sign(metres) || 1, total = Math.abs(metres);
    const x0 = m.pos.x, z0 = m.pos.y; let gone = 0, last = performance.now(); const samples = [];
    const step = (now) => {
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      gone = Math.min(total, gone + 3.6 * dt);
      m.pos.set(x0 + d.normal.x * dir * gone, z0 + d.normal.y * dir * gone);
      samples.push({ dist: +Math.hypot(q.x - m.pos.x, q.z - m.pos.y).toFixed(2), shown: +(d.shown ?? 1).toFixed(3), veil: d.veilMat ? +d.veilMat.opacity.toFixed(3) : null });
      if (gone >= total) { setTimeout(() => { samples.push({ dist: +Math.hypot(q.x - m.pos.x, q.z - m.pos.y).toFixed(2), shown: +(d.shown ?? 1).toFixed(3), veil: d.veilMat ? +d.veilMat.opacity.toFixed(3) : null }); done(samples); }, 900); return; }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }), metres);
  const ui = () => p.evaluate(() => ({
    prompt: !!document.querySelector('[data-test=moria-prompt]:not(:has([data-test=moria-enter])), [data-test=moria-read], [data-test=moria-ask], [data-test=moria-word]'),
    speak: !!document.querySelector('[data-test=moria-speak]'),
    barOpen: !!document.querySelector('[data-test=moria-speak-bar].is-open'),
    text: /READ THE ARCH|CARVED INTO THE ROCK|SPEAK, FRIEND|MELLON|ELVISH/i.test(document.querySelector('.mines')?.innerText || ''),
    map: !!document.querySelector('[data-test=mine-map][open]'),
    state: window.__acidMine.moria.state, shown: +(window.__acidMine.moria.shown ?? 1).toFixed(3), veil: window.__acidMine.moria.veilMat ? +window.__acidMine.moria.veilMat.opacity.toFixed(3) : null,
    glow: +window.__acidMine.moria.glow.intensity.toFixed(2), hears: window.__acidMine.moriaHears?.() ?? null,
  }));
  // from farther away: plain wall
  // (the server snaps anyone who jumps, so get there and step back by walking, never by teleporting)
  await stand(0.2);
  const backTile = await p.evaluate(() => { const m = window.__acidMine, d = m.moria, T = 2.2; for (const b of [6.2, 5.6, 5.0, 4.4]) { const x = d.group.position.x + d.normal.x * b, z = d.group.position.z + d.normal.y * b; if (m.maze.grid[Math.round(z / T)]?.[Math.round(x / T)] === 0) return b; } return 4.4; });
  await walkAlong(backTile - 0.2);
  const farBack = backTile;
  await wait(p, 600);
  let u = await ui();
  check(u.shown <= 0.01 && u.veil >= 0.99 && u.glow < 0.05 && u.state === 'closed', s.n + ': ' + farBack + ' m back the Doors are faded out into plain rock ' + JSON.stringify(u));
  check(!u.prompt && !u.speak && !u.text, s.n + ': no prompt, button or hint from far away');
  await shot(p, s.n + '-0-far-wall');
  // walk close: they fade in smoothly
  const approach = await walkAlong(-(farBack - 1.3));
  const mids = approach.filter((x) => x.shown > 0.02 && x.shown < 0.98).length;
  u = await ui();
  check(u.shown >= 0.99 && u.state === 'closed', s.n + ': up close the Doors have faded in on the wall ' + JSON.stringify(u));
  check(mids >= 3, s.n + ': the fade-in is smooth (' + mids + ' in-between frames: ' + approach.map((x) => x.shown).join(',') + ')');
  if (s.m) check(u.speak && !u.prompt, s.n + ': up close on touch devices the subtle [ SPEAK ] pill appears');
  else check(!u.prompt && !u.speak && !u.text, s.n + ': up close on desktop there is still no prompt, modal, button or hint');
  await wait(p, 300);
  await shot(p, s.n + '-1-door-close');
  await shot(p, s.n + '-1-door');
  // walk away again: they fade back out
  const away = await walkAlong(farBack - 1.3);
  const mids2 = away.filter((x) => x.shown > 0.02 && x.shown < 0.98).length;
  u = await ui();
  check(u.shown <= 0.01 && u.veil >= 0.99 && mids2 >= 3, s.n + ': walking away fades them back into the rock (' + mids2 + ' in-between frames) ' + JSON.stringify(u));
  await shot(p, s.n + '-0b-far-again');
  // back close, and type the word straight on the keyboard
  await walkAlong(-(farBack - 1.6));
  await wait(p, 400);
  u = await ui();
  check(u.shown >= 0.99 && u.hears === true, s.n + ': back close, the Doors are showing and listening ' + JSON.stringify(u));
  if (s.m) {
    // touch devices: tapping the glowing Doors opens the compact input bar and focuses it for iOS Safari
    const pt = await p.evaluate(() => { const m = window.__acidMine, q = m.moria.group.position.clone(); q.y = 1.2; q.project(m.camera); const r = m.renderer.domElement.getBoundingClientRect(); return { x: r.left + (q.x + 1) / 2 * r.width, y: r.top + (1 - q.y) / 2 * r.height }; });
    await p.touchscreen.tap(pt.x, pt.y); await wait(p, 300);
    const focused = await p.evaluate(() => document.activeElement?.getAttribute('data-test'));
    check(focused === 'moria-typed', s.n + ': tapping the Doors focuses the mobile input (' + focused + ')');
    u = await ui();
    check(u.barOpen && !u.prompt, s.n + ': compact mobile speak bar is open while typing');
    await shot(p, s.n + '-1b-speak-open');
    await p.keyboard.type('friend ', { delay: 60 }); await wait(p, 200);
    check(await p.evaluate(() => window.__acidMine.moria.state) === 'closed', s.n + ': a wrong word does nothing');
    await p.keyboard.type('Mellon ', { delay: 60 });
  } else {
    await p.keyboard.press('x'); await p.keyboard.press('q'); // stray keys first
    await p.keyboard.press('m'); await wait(p, 250);
    u = await ui();
    check(!u.map, s.n + ': M at the Doors does not open the map');
    for (const k of ['E', 'l', 'L', 'o']) await p.keyboard.press(k);
    await wait(p, 150);
    check(await p.evaluate(() => window.__acidMine.moria.state) === 'closed', s.n + ': half the word does nothing yet');
    await p.keyboard.press('N');
  }
  await wait(p, 300);
  u = await ui();
  check(u.state === 'open' && !u.prompt && !u.map, s.n + ': typing mElLoN straight on the keyboard opens the Doors ' + JSON.stringify(u));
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
  // your bug came in with you and rushed the goblins
  const bugIn = await p.evaluate(() => { const b = window.__moriaChamber.ambush.bug; return b ? { state: b.state, mesh: !!window.__moriaChamber.bugMesh } : null; });
  check(!!bugIn && bugIn.mesh, s.n + ': your bug came into the chamber with you ' + JSON.stringify(bugIn));
  const bugStates = new Set();
  const trackBug = async (ms) => { const end = Date.now() + ms; while (Date.now() < end) { const st = await p.evaluate(() => window.__moriaChamber?.ambush.bug?.state || null).catch(() => null); if (st) bugStates.add(st); if (await p.$('[data-test=moria-dead]')) return; await wait(p, 80); } };
  await p.waitForFunction(() => ['fight', 'overpowered', 'drag', 'down', 'gone'].includes(window.__moriaChamber.ambush.bug?.state), null, { timeout: 6000 }).catch(() => null);
  await shot(p, s.n + '-4c1-bug-fights');
  // land a pickaxe hit: face the nearest goblin and swing
  await p.evaluate(() => { const c = window.__moriaChamber, gs = c.ambush.goblins; const g = gs.reduce((m, q) => Math.hypot(q.x - c.pos.x, q.z - c.pos.y) < Math.hypot(m.x - c.pos.x, m.z - c.pos.y) ? q : m); c.yaw = Math.atan2(-(g.x - c.pos.x), -(g.z - c.pos.y)); });
  let hit = null;
  for (let k = 0; k < 12 && !hit; k++) {
    const before = await p.evaluate(() => window.__moriaChamber.ambush.hits);
    if (s.m) await p.tap('[data-test=moria-swing]'); else await p.keyboard.press('Space');
    await wait(p, 120);
    const after = await p.evaluate(() => { const a = window.__moriaChamber.ambush; const f = a.goblins.find((g) => g.flung); return { hits: a.hits, n: a.goblins.length, flung: f ? { id: f.id, knocked: f.knocked } : null }; });
    if (after.hits > before && after.flung) hit = after;
    else { await p.evaluate(() => { const c = window.__moriaChamber, gs = c.ambush.goblins; if (!gs.length) return; const g = gs.reduce((m, q) => Math.hypot(q.x - c.pos.x, q.z - c.pos.y) < Math.hypot(m.x - c.pos.x, m.z - c.pos.y) ? q : m); c.yaw = Math.atan2(-(g.x - c.pos.x), -(g.z - c.pos.y)); }); await wait(p, 250); }
  }
  check(!!hit, s.n + ': a pickaxe hit sends a goblin flying back ' + JSON.stringify(hit));
  await wait(p, 200);
  await shot(p, s.n + '-4c2-goblin-flying');
  if (hit) {
    await wait(p, 1500);
    const rec = await p.evaluate((id) => { const a = window.__moriaChamber.ambush; const g = a.goblins.find((q) => q.id === id); return { still: !!g, knocked: g?.knocked, n: a.goblins.length }; }, hit.flung.id);
    check(rec.still && rec.n === hit.n, s.n + ': the goblin got back up; none died ' + JSON.stringify(rec));
  }
  await trackBug(2500);
  await shot(p, s.n + '-4c3-bug-dragged');
  await p.waitForSelector('[data-test=moria-dead]', { timeout: 16000 }).catch(() => null);
  await trackBug(10);
  check(['overpowered', 'drag', 'down', 'gone'].some((x) => bugStates.has(x)) && bugStates.has('gone'), s.n + ': the goblins overpowered your bug and took it down the well (' + [...bugStates].join(' > ') + ')');
  check(!!(await p.$('[data-test=moria-dead]')), s.n + ': the goblins win; the death screen shows');
  const deadSmall = await p.textContent('[data-test=moria-dead-small]').catch(() => '');
  check(/dragged .* down the well/.test(deadSmall) && /bucket, your shift and your money/.test(deadSmall), s.n + ': the death screen says they dragged your bug down the well: "' + deadSmall + '"');
  await wait(p, 1300); await shot(p, s.n + '-4d-death');
  // The presence heartbeat (pvp/tick, usage/beat) keeps beating, as it does behind the Hall of Doors; nothing else may.
  const writes = reqs.filter((r) => r.t >= tIn && (r.method !== 'GET' || r.url.includes('/api/mines/')) && !/\/api\/(mines\/pvp\/tick|usage\/beat|mines\/moria\/bug-taken)/.test(r.url));
  check(writes.length === 0, s.n + ': nothing behind the Doors called the mine API beyond the heartbeat (' + writes.map((w) => w.method + ' ' + w.url.replace(B, '')).join(', ') + ')');
  if (s.m) await p.tap('[data-test=moria-wake]'); else await p.keyboard.press('Enter');
  await wait(p, 700);
  const back = await p.evaluate(() => ({ paused: window.__acidMine.paused, state: window.__acidMine.moria.state, chamber: !!document.querySelector('[data-test=moria-chamber]') }));
  check(!back.chamber && back.paused === false && back.state === 'closed', s.n + ': you wake up in a running mine with the Doors shut ' + JSON.stringify(back));
  await wait(p, 800);
  const bugBack = await p.evaluate(() => ({ mesh: window.__acidMine.bugMesh ? window.__acidMine.bugMesh.group.visible && window.__acidMine.bugMesh.group.children.some((c) => c.visible && c.type === 'Mesh') : null, btn: !!document.querySelector('[data-test=bug-btn]'), taken: reqs => 0 }));
  check(bugBack.mesh !== true && !bugBack.btn, s.n + ': awake in the tunnel, your bug is gone ' + JSON.stringify(bugBack));
  const barnNow = await p.evaluate(async () => (await fetch('/api/barn')).json());
  check(!barnNow.pen || barnNow.pen.stage !== 'creature', s.n + ': and gone from the barn ' + JSON.stringify(barnNow.pen && { stage: barnNow.pen.stage, name: barnNow.pen.name }));
  if (!s.m) {
    await p.reload(); await p.waitForTimeout(2500);
    const again = await p.evaluate(async () => { const b = await (await fetch('/api/barn')).json(); return { pen: b.pen ? b.pen.stage : null }; });
    check(again.pen !== 'creature', s.n + ': still gone after reloading the page ' + JSON.stringify(again));
  }
  await shot(p, s.n + '-5-awake');
  check(p.errs.length === 0, s.n + ': no page errors ' + p.errs.join(' | '));
  await ctx.close();
}

// A miner with no bug: the chamber skips the bug beat, the battle still happens, and the death screen only mentions the bucket, shift and money.
async function runNoBug(browser, sid) {
  const s = { w: 1280, h: 720, n: '1280x720-nobug' };
  const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h } });
  await ctx.addCookies([{ name: 'bba_sid', value: sid, url: B }]);
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.goto(B + '/mines'); await p.click('[data-test=mine-clock-in]'); await p.waitForSelector('.m-canvas', { timeout: 60000 });
  await p.waitForFunction(() => !!window.__acidMine); await wait(p, 3000);
  await p.waitForFunction(() => !window.__acidMine.momentFrame && !window.__acidMine.introLook, null, { timeout: 15000 }).catch(() => null);
  await p.evaluate(() => new Promise((done) => {
    const m = window.__acidMine, g = m.maze.grid, at = m.moria.at, T = 2.2, sx = Math.round(m.pos.x / T), sy = Math.round(m.pos.y / T);
    const prev = new Map([[sx + ',' + sy, null]]), q = [[sx, sy]];
    while (q.length) { const [x, y] = q.shift(); if (x === at.x && y === at.y) break; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = (x + dx) + ',' + (y + dy); if (g[y + dy]?.[x + dx] === 0 && !prev.has(k)) { prev.set(k, [x, y]); q.push([x + dx, y + dy]); } } }
    const path = []; for (let c = [at.x, at.y]; c; c = prev.get(c[0] + ',' + c[1])) path.unshift(c);
    let i = 1, last = performance.now();
    const step = (now) => { const dt = (now - last) / 1000; last = now; if (i >= path.length) { done(true); return; } const tx = path[i][0] * T, tz = path[i][1] * T, dx = tx - m.pos.x, dz = tz - m.pos.y, d = Math.hypot(dx, dz), sp = 3.6 * dt; m.yaw = Math.atan2(-dx, -dz); if (d <= sp) { m.pos.set(tx, tz); i++; } else m.pos.set(m.pos.x + dx / d * sp, m.pos.y + dz / d * sp); requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }));
  await p.evaluate(() => { const m = window.__acidMine, d = m.moria, T = 2.2, q = d.group.position; m.pos.set(q.x + d.normal.x * 1.6, q.z + d.normal.y * 1.6); m.yaw = Math.atan2(-(q.x - m.pos.x), -(q.z - m.pos.y)); });
  await wait(p, 900);
  for (const k of 'mellon') { await p.keyboard.press(k); await wait(p, 60); }
  await wait(p, 3800);
  check(await p.evaluate(() => window.__acidMine.moria.state) === 'open', s.n + ': typing mellon opens the Doors');
  await p.keyboard.down('w'); await p.waitForSelector('[data-test=moria-chamber]', { timeout: 6000 }).catch(() => null); await p.keyboard.up('w');
  check(!!(await p.$('[data-test=moria-chamber]')), s.n + ': into the chamber without a bug');
  await wait(p, 1200);
  check(await p.evaluate(() => window.__moriaChamber.ambush.bug) === null, s.n + ': no bug in the chamber');
  await p.evaluate(() => { const c = window.__moriaChamber; c.pos.set(-1.5, -4.1); c.faceSkeleton(); c.pitch = -0.22; });
  await wait(p, 500);
  await p.keyboard.press('Space');
  await wait(p, 300);
  check(await p.evaluate(() => window.__moriaChamber.ambush.phase) !== 'calm', s.n + ': the skeleton goes down the well');
  await p.waitForFunction(() => window.__moriaChamber.ambush.phase === 'swarm', null, { timeout: 15000 }).catch(() => null);
  await wait(p, 1500);
  await shot(p, s.n + '-4c-swarm');
  await p.waitForSelector('[data-test=moria-dead]', { timeout: 20000 }).catch(() => null);
  const small = await p.textContent('[data-test=moria-dead-small]').catch(() => '');
  check(!!(await p.$('[data-test=moria-dead]')) && !/well/.test(small) && /bucket, your shift and your money/.test(small), s.n + ': death screen without a bug: "' + small + '"');
  await shot(p, s.n + '-4d-death');
  await p.keyboard.press('Enter'); await wait(p, 700);
  check(!(await p.$('[data-test=moria-chamber]')), s.n + ': wakes up in the tunnel');
  check(p.errs.length === 0, s.n + ': no page errors ' + p.errs.join(' | '));
  await ctx.close();
}

async function main() {
  for (let i = 0; i < 50; i++) { try { await fetch(B + '/api/health'); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--autoplay-policy=no-user-gesture-required'] });
  let SIZES = [{ w: 1280, h: 720, n: '1280x720' }, { w: 390, h: 844, m: true, n: '390x844m' }, { w: 466, h: 678, m: true, n: '466x678m' }, { w: 951, h: 669, m: true, n: '951x669m' }];
  if (SIZES_ENV) SIZES = SIZES.filter((s) => SIZES_ENV.split(',').includes(s.n));
  const sid = await login('Tyler', 'tyler.moria@example.com', true);
  const sidM = await login('TylerM', 'tyler.moriam@example.com', true);
  const sidNoBug = await login('Tyler2', 'tyler.moria2@example.com');
  for (const s of SIZES) await run(browser, s.m ? sidM : sid, s);
  await runNoBug(browser, sidNoBug);
  await browser.close();
  console.log(fails.length ? '\n' + fails.length + ' FAILED' : '\nALL OK');
}
main().catch((e) => { console.error(e); fails.push(String(e)); }).finally(() => { srv.kill(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(fails.length ? 1 : 0); });
