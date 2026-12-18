// Browser check + screenshots for EL HALO (Hall of Doors), the shared horde match. Boots its own throwaway server,
// clocks three miners in (two desktops and a phone), walks each through the mine door and the hall into El Halo (the
// lobby first; the host starts it), and checks: they share one world and see each other and the horde; every building is
// open (no boards: you walk straight into La Michoacana); the elote man's heal works (the phone's ACCIÓN
// button); the street dogs (and the stuck pair) are the same on every screen, fewer on the phone; the host turns friendly fire on in the lobby and it
// lands and scores a PVP down; a friend can
// pick you back up; a late joiner gets the current wave as it stands; leaving takes you off everyone's screen; and
// nothing but /api/elhalo is called from inside the room. No page errors.
//   npm run build && PLAYWRIGHT_DIR=/path/with/playwright-core node scripts/e2e-el-halo.mjs   (OUT=dir for screenshots + video)
//   CHROME=/path/to/chrome when it is not /usr/bin/google-chrome; NO_VIDEO=1 skips the recording; E2E_DESKTOP=640x360 shrinks the two
//   desktop windows for a box with no GPU. Set E2E_GPU=1 to use Chrome's default renderer instead of software GL.
import { once } from 'node:events';
import { createApp } from '../server/app.js';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { OPENINGS } from '../server/elhalo/map.js';

const req = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, 'x.js') : import.meta.url);
const { chromium } = req('playwright-core');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = process.env.OUT;
// A box with no GPU draws in software and crawls, and the game slows its own clock when frames run long. E2E_DESKTOP=640x360
// shrinks the two desktop windows so a GPU-less machine can keep up; the default is the real 1280x720.
const DESK = (process.env.E2E_DESKTOP || '1280x720').split('x').map(Number);
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-e2e-elhalo-'));
const vidDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-e2e-elhalo-vid-'));
// Bind an isolated loopback port so concurrent test runs cannot join each other's lobby.
const { app, shutdown, valley, elhalo } = createApp({
  dataDir: dir, staticDir: process.env.ELHALO_DIST || path.join(ROOT, 'dist'),
  env: { ...process.env, DEV_LOGIN: '1', MINE_TRAINING: '0', SLACK_BOT_TOKEN: '' },
  marketSources: {}, snapshots: false,
});
const srv = app.listen(0, '127.0.0.1');
valley.attach(srv);
await once(srv, 'listening');
const B = `http://127.0.0.1:${srv.address().port}`;
const fails = []; const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails.push(msg); };
const shot = async (p, name) => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await p.screenshot({ path: path.join(OUT, `${name}.png`) }); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function login(name, email) {
  const r = await fetch(B + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email }) });
  const sid = r.headers.get('set-cookie').split(';')[0].split('=')[1];
  const avatar = await fetch(B + '/api/me/avatar', {
    method: 'POST', headers: { 'content-type': 'application/json', cookie: 'bba_sid=' + sid },
    body: JSON.stringify({ kind: 'gen', seed: name }),
  });
  if (!avatar.ok) throw Error('Test avatar failed ' + avatar.status);
  return sid;
}
const noScroll = (p) => p.evaluate(() => { const de = document.documentElement; return !(de.scrollHeight > innerHeight + 1 || de.scrollWidth > innerWidth + 1); });
const inView = (p, sel) => p.evaluate((s) => [...document.querySelectorAll(s)].filter((el) => el.getClientRects().length).every((el) => { const r = el.getBoundingClientRect(); return r.width > 10 && r.height > 10 && r.left >= -1 && r.top >= -1 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }), sel);
const st = (p) => p.evaluate(() => window.__elHalo.state());
const hook = (p, body) => p.evaluate((b) => fetch('/api/elhalo/test', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }).then((r) => r.json()), body);
const until = async (p, fn, arg, ms = 20000) => { try { await p.waitForFunction(fn, arg, { timeout: ms, polling: 100 }); return true; } catch { return false; } };
const board = (p) => p.evaluate(() => window.__elHalo.board());

async function open(browser, sid, s) {
  const ctx = await browser.newContext({ viewport: { width: s.w, height: s.h }, isMobile: !!s.m, hasTouch: !!s.m, ...(s.video && process.env.NO_VIDEO !== '1' ? { recordVideo: { dir: vidDir, size: { width: s.w, height: s.h } } } : {}) });
  await ctx.addCookies([{ name: 'bba_sid', value: sid, url: B }]);
  // every fetch, with whether the El Halo room was up when it went out (so a page that leaves the room is not blamed on it)
  await ctx.addInitScript(() => {
    window.__reqLog = [];
    const f = window.fetch;
    window.fetch = function (...a) {
      const url = typeof a[0] === 'string' ? a[0] : (a[0] && a[0].url) || '';
      window.__reqLog.push({ url, method: (a[1] && a[1].method) || 'GET', room: document.documentElement.classList.contains('elh-active') });
      return f.apply(this, a);
    };
  });
  const p = await ctx.newPage(); p.errs = []; p.n = s.n; p.m = !!s.m; p.ctx = ctx;
  p.on('pageerror', (e) => p.errs.push(e.message)); p.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) p.errs.push('console: ' + m.text()); });
  p.reqs = []; p.on('request', (r) => p.reqs.push({ url: r.url(), method: r.method(), t: Date.now() }));
  await p.goto(`${B}/mines`); await p.click('[data-test=mine-clock-in]'); await p.waitForSelector('.m-canvas', { timeout: 90000 }); // three software-GL browsers on one box are slow to draw
  await p.waitForFunction(() => !!window.__acidMine); await p.waitForTimeout(800);
  await p.evaluate(() => { const m = window.__acidMine, d = m.door.group.position; m.yaw = Math.atan2(-(d.x - m.pos.x), -(d.z - m.pos.y)); });
  await p.waitForSelector('[data-test=door-prompt]', { timeout: 5000 }).catch(() => null);
  if (s.m) await p.tap('[data-test=door-open]'); else await p.keyboard.press('f');
  await p.waitForSelector('[data-test=door-hall]', { timeout: 5000 });
  check(!p.reqs.some((r) => /ElHaloRoom|canyon-.*\.glb/.test(r.url)), `${s.n}: El Halo chunk not loaded in the hall`);
  if (s.m) await p.tap('[data-test=hall-door-elhalo]'); else await p.click('[data-test=hall-door-elhalo]');
  const skip = p.getByRole('button', { name: 'Skip for now' });
  const lobby = p.locator('[data-test=elhalo-lobby]');
  await skip.or(lobby).first().waitFor({ timeout: 90000 });
  if (await skip.count()) { await skip.click(); await lobby.waitFor({ timeout: 60000 }); }
  await p.waitForFunction(() => !!window.__elHalo && window.__elHalo.mode === 'title', null, { timeout: 10000 });
  check(await until(p, () => window.__elHalo.state().castReady), s.n + ': Blender library loaded');
  return p;
}
// Friendly fire is off until the host says so, and this run wants it on. The lobby button drops a click while the
// join is still in flight, so keep asking until the switch itself says it is on.
async function friendlyFireOn(p) {
  const ff = p.locator('[data-test=elhalo-ff]');
  for (let i = 0; i < 30; i++) {
    if (!(await ff.count()) || !(await ff.isEnabled())) { await p.waitForTimeout(400); continue; }
    if ((await ff.getAttribute('aria-pressed')) === 'true') return true;
    await ff.click(); await p.waitForTimeout(500);
  }
  return false;
}
// The English tooltip has to be painted over the game, not merely be in the page: it used to sit on the body, under
// the room, so it was never visible. Force it hit-testable for a moment and ask what is really on top of its middle.
async function tipOnTop(p, sel) {
  await p.mouse.move(4, 4); await p.waitForTimeout(120);
  await p.hover(sel); await p.waitForTimeout(200);
  return p.evaluate((s) => {
    const el = document.querySelector(s), h = document.querySelector('.elh-tip');
    if (!el || !h || h.hidden || !h.textContent) return { ok: false, why: 'no tooltip' };
    const r = h.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const under = document.elementFromPoint(cx, cy); // with pointer-events: none the game is what is under it
    h.style.pointerEvents = 'auto';
    const top = document.elementFromPoint(cx, cy);
    h.style.pointerEvents = '';
    return { ok: top === h && under !== h && h.textContent === el.getAttribute('data-en'), text: h.textContent, under: under ? String(under.className || under.tagName) : null };
  }, sel);
}
async function start(p) {
  const tap = (sel) => (p.m ? p.tap(sel) : p.click(sel));
  await tap('[data-test=elhalo-start]');
  await until(p, () => ['lobby', 'playing'].includes(window.__elHalo.state().mode));
  if ((await st(p)).mode === 'lobby') { // in the lobby: the host starts it (or everyone gets ready)
    if (p.n === 'tyler-1280x720') {
      check(await friendlyFireOn(p), 'Tyler: friendly fire switched on in the lobby');
      const tip = await tipOnTop(p, '[data-test=elhalo-ff]');
      check(tip.ok, `Tyler: the English tooltip is painted over the game, not under it (${tip.text || tip.why})`);
    }
    if (await p.isVisible('[data-test=elhalo-begin]')) await tap('[data-test=elhalo-begin]'); else await tap('[data-test=elhalo-ready]');
  }
  return until(p, () => window.__elHalo.state().mode === 'playing' && window.__elHalo.state().joined && window.__elHalo.state().st === 'alive');
}
async function holdKey(p, key, ms) { await p.keyboard.down(key); await p.waitForTimeout(ms); await p.keyboard.up(key); }
async function holdPad(p, btn, ms, id = 21) { const b = p.locator(`[data-test=pad-${btn}]`); await b.dispatchEvent('pointerdown', { pointerId: id, pointerType: 'touch' }); await p.waitForTimeout(ms); await b.dispatchEvent('pointerup', { pointerId: id, pointerType: 'touch' }); }
async function dismissRotate(p) { const b = p.locator('[data-test=elhalo-rotate-dismiss]'); if (await b.count() && await b.isVisible().catch(() => false)) await b.click(); }
const place = (p, x, z, yaw) => hook(p, { place: { x, z, yaw } });
const yawTo = (from, to) => Math.atan2(-(to.x - from.x), -(to.z - from.z));

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', ...(process.env.E2E_GPU === '1' ? [] : ['--use-gl=angle', '--use-angle=swiftshader']), '--autoplay-policy=no-user-gesture-required'] });
  const [sT, sJ, sK] = [await login('Tyler', 'tyler.elhalo@example.com'), await login('Joe', 'joe.elhalo@example.com'), await login('Kash', 'kash.elhalo@example.com')];

  // ---- Tyler opens the door to an empty canyon and starts it
  const T = await open(browser, sT, { w: DESK[0], h: DESK[1], n: 'tyler-1280x720' });
  await until(T, () => /NADIE|EN LA CANCHA/.test(document.querySelector('[data-test=elhalo-live]')?.textContent || ''));
  check(/NADIE/.test(await T.textContent('[data-test=elhalo-live]')), `Tyler: lobby says the canyon is empty (${await T.textContent('[data-test=elhalo-live]')})`);
  await shot(T, '01-title-spectating');
  check(await start(T), 'Tyler: joins the match');
  await hook(T, { calm: true }); // the horde can't hurt anyone during the checks (players still can)
  let a = await st(T);
  check(a.phase === 'break' && a.health === 100 && a.shield === 100, `Tyler: alive in the intermission before wave 1 (${a.phase}, ${a.shield}/${a.health})`);

  // ---- the announcer: a big line holds the banner, a small one waits behind it, and the medal line sits under it
  const ann = await T.evaluate(() => { // set and read back in one step: the medal line is only up for a moment
    window.__elHalo.setAmmo({ banner: '' }); // clear whatever the match has just announced, queue and all
    window.__elHalo.setAmmo({ banner: 'OLEADA 7', sub: 'RIFLE DE ASALTO', subEn: 'ASSAULT RIFLE', medal: '¡DOBLE!' });
    const b = document.querySelector('[data-h=banner]'), s = document.querySelector('[data-h=bannersub]'), m = document.querySelector('[data-h=medal]'), w = document.querySelector('[data-h=bannerwrap]');
    return { ok: !!b && !!s && !!m && !!w && b.textContent === 'OLEADA 7' && s.textContent === 'RIFLE DE ASALTO' && m.textContent === '¡DOBLE!' && w.classList.contains('on'), got: [b && b.textContent, s && s.textContent, m && m.textContent, w && w.className] };
  });
  check(ann.ok, `Tyler: the announcer shows the line, its smaller second line and the medal under it (${JSON.stringify(ann.got)})`);
  const behind = await T.evaluate(() => { window.__elHalo.setAmmo({ banner: '' }); window.__elHalo.setAmmo({ banner: 'OLEADA 7' }); window.__elHalo.setAmmo({ small: '+CHALECO' }); return document.querySelector('[data-h=banner]')?.textContent; });
  check(behind === 'OLEADA 7', `Tyler: a small line waits behind the big one instead of wiping it (${behind})`);
  await T.evaluate(() => window.__elHalo.setAmmo({ banner: '' }));

  // ---- Joe sees Tyler on the title (live), joins, and they see each other
  const J = await open(browser, sJ, { w: DESK[0], h: DESK[1], n: 'joe-1280x720', video: true });
  await until(J, () => /1 EN LA CANCHA/.test(document.querySelector('[data-test=elhalo-live]')?.textContent || ''));
  check(/1 EN LA CANCHA/.test(await J.textContent('[data-test=elhalo-live]')), `Joe: title shows the live match (${await J.textContent('[data-test=elhalo-live]')})`);
  check(await start(J), 'Joe: joins the same match');
  console.log(`     fps with two browsers: Tyler ${(await st(T)).fps}, Joe ${(await st(J)).fps}`);
  check(await until(T, () => window.__elHalo.state().others.includes('Joe')) && await until(J, () => window.__elHalo.state().others.includes('Tyler')), 'Tyler and Joe see each other');

  // Walk straight through both entrances. A line from the side door to the shop centre hits the wall.
  for (const side of ['w', 'n']) {
    const door = OPENINGS.find((o) => o.b === 'michoacana' && o.door && o.side === side);
    const start = { x: door.out.x + door.nx * 2, z: door.out.z + door.nz * 2 };
    await place(T, start.x, start.z, yawTo(door.out, door.in));
    const arrived = await until(T, ({ x, z }) => {
      const p = window.__elHalo.state().pos;
      return Math.hypot(p.x - x, p.z - z) < 0.5;
    }, start);
    check(arrived, `Tyler: starts outside the ${side} door of La Michoacana`);
    await T.evaluate(({ x, z }) => window.__elHalo.walkTo(x, z), door.in);
    // Finish the walk before placing Tyler elsewhere. Crossing the threshold
    // alone can leave him walking back to the shop during the rifle test.
    check(await until(T, ({ x, z }) => {
      const p = window.__elHalo.state().pos;
      return p.x > 10 && p.x < 21 && p.z > -1.5 && p.z < 7.5 && Math.hypot(p.x-x,p.z-z) <= .4;
    }, door.in, 30000),
      `Tyler: walks through the ${side} door of La Michoacana, nothing boarded (${JSON.stringify((await st(T)).pos)})`);
  }
  a = await st(T);
  check(a.shop >= 4 && !('bars' in a), `Tyler: the shop's sign, logos and case glass are up (${a.shop}), no boards in the state`);
  let prompts = 0;
  for (const o of OPENINGS.filter((q) => !q.door)) { await place(T, o.in.x - o.nx * 0.4, o.in.z - o.nz * 0.4, yawTo(o.in, o)); await T.waitForTimeout(160); if ((await st(T)).prompt?.k === 'b' + 'uild') prompts++; }
  check(prompts === 0, `no window anywhere asks you to board it up (${prompts})`);
  await place(T, 15, 3, Math.PI / 2); await T.waitForTimeout(500); await T.evaluate(() => window.__elHalo.face(-Math.PI / 2, -0.12)); await T.waitForTimeout(300);
  await shot(T, '03-michoacana-inside');

  // ---- friendly fire (the host turned it on in the lobby): Joe shoots Tyler in the open, finishes him (a PVP down), then picks him back up
  await hook(T, { clear: true }); // nobody else in the line of fire
  await hook(T, { clearChile: true, strip: true }); // and no pepper: GIGANTISMO multiplies a shield by five and the duel would outlast the run
  await place(T, 3, -6, 0); await place(J, 3, 0, Math.PI);
  await sleep(600);
  check((await st(T)).shield <= 100 && (await st(J)).shield <= 100, `duel starts even (Tyler ${(await st(T)).shield}, Joe ${(await st(J)).shield})`);
  await hook(J, { give: 'rifle' }); // the truck hands out whatever is next on its list, and a semi-auto in the middle of a duel changes what this check means
  check(await until(J, () => window.__elHalo.state().weapon === 'rifle', null, 8000), `Joe: holds the rifle for the duel (${(await st(J)).weapon})`);
  await J.evaluate(() => window.__elHalo.aimAtPlayer('Tyler'));
  await J.evaluate(() => window.__elHalo.fire(true)); await J.waitForTimeout(500); await J.evaluate(() => window.__elHalo.fire(false));
  check(await until(T, () => window.__elHalo.state().shield < 100, null, 15000), `PVP: Joe's rifle takes Tyler's shield down (${(await st(T)).shield})`);
  // software GL on a box with no GPU runs the game clock slow, so hold the trigger and wait for the outcome instead of counting bursts
  for (const pvpT0 = Date.now(); (await st(T)).st === 'alive' && Date.now() - pvpT0 < 120000;) {
    await J.evaluate(() => window.__elHalo.aimAtPlayer('Tyler'));
    await J.evaluate(() => window.__elHalo.fire(true));
    await J.waitForTimeout(700);
    await J.evaluate(() => window.__elHalo.fire(false)); // let go between pulls: a semi-auto needs a fresh one
    await J.waitForTimeout(150);
    if ((await st(J)).mag < 8) { await J.keyboard.press('KeyR'); await J.waitForTimeout(2200); }
  }
  await J.evaluate(() => window.__elHalo.fire(false));
  check(await until(T, () => window.__elHalo.state().st === 'downed', null, 8000), `PVP: Tyler goes down (${(await st(T)).st})`);
  check(await until(T, () => /CAÍSTE/.test(document.querySelector('[data-test=elhalo-down]')?.textContent || '')), 'Tyler: downed notice on screen');
  const jb = (await board(J)).find((r) => r.name === 'Joe');
  check(jb && jb.pvp >= 1, `scoreboard: Joe has a PVP down (${JSON.stringify(jb)})`);
  check(await until(J, () => [...document.querySelectorAll('[data-test=elhalo-feed] div')].some((d) => /JOE|TÚ ➜ TYLER|➜/.test(d.textContent)), null, 8000), 'kill feed shows the PVP down');
  await J.keyboard.down('Tab'); await J.waitForTimeout(250);
  check(await J.isVisible('[data-test=elhalo-board]'), 'Tab shows the scoreboard'); await shot(J, '05-scoreboard');
  await J.keyboard.up('Tab');
  await place(J, 3, -4.8, Math.PI);
  await until(J, () => window.__elHalo.state().prompt?.k === 'revive', null, 15000);
  await holdKey(J, 'KeyE', 6000); // a slow page delivers the hold in fewer, later messages: give the pick-up time to register
  check(await until(T, () => window.__elHalo.state().st === 'alive', null, 15000), `revive: Joe holds E and Tyler's back up (${(await st(T)).st})`);

  // ---- a few rounds in: wave 3, real enemies on the move
  await hook(T, { wave: 3 });
  check(await until(T, () => window.__elHalo.state().wave === 3 && window.__elHalo.state().enemies > 2, null, 12000), `wave 3 starts with enemies on the field (${(await st(T)).enemies})`);

  check(await until(T, () => {
    const s = window.__elHalo.state();
    return s.enemies > 2 && s.detailedEnemies === s.enemies;
  }), 'wave 3 uses the Blender rigs');

  // ---- Kash shows up late on a phone
  const K = await open(browser, sK, { w: 390, h: 844, m: true, n: 'kash-390x844' });
  await until(K, () => /2 EN LA CANCHA · OLEADA 3/.test(document.querySelector('[data-test=elhalo-live]')?.textContent || ''));
  check(/2 EN LA CANCHA · OLEADA 3/.test(await K.textContent('[data-test=elhalo-live]')), `Kash: phone title shows the live match (${await K.textContent('[data-test=elhalo-live]')})`);
  await shot(K, '06-mobile-title');
  check(await start(K), 'Kash: late joiner gets in');
  a = await st(K);
  check(a.wave === 3 && a.phase === 'wave' && a.enemies > 0 && a.others.includes('Tyler') && a.others.includes('Joe'), `Kash: lands mid wave 3 with enemies and both friends there (wave ${a.wave}, ${a.enemies} enemies, ${a.others.join(',')})`);
  const kd = a.dogs, td = (await st(T)).dogs;
  check(kd.length === 4 && td.length === 6 && kd.filter((d) => d.pair).length === 2, `dogs: 6 on the desktop, 4 on the phone, the stuck pair on both (${td.length}/${kd.length})`);
  const pk = kd.filter((d) => d.pair), ptd = td.filter((d) => d.pair);
  check(Math.hypot(pk[0].x - ptd[0].x, pk[0].z - ptd[0].z) < 2.5 && Math.abs(Math.hypot(pk[0].x - pk[1].x, pk[0].z - pk[1].z) - 0.84) < 0.05, `Kash: the pair is where Tyler sees it, stuck together (${JSON.stringify(pk)} vs ${JSON.stringify(ptd)})`);
  await dismissRotate(K);
  check(await inView(K, '[data-test^=pad-]') && await noScroll(K), 'Kash: phone pad on screen (incl. ACCIÓN), no scroll');
  // the phone's ACCIÓN button buys you an elote (heal + ammo, once per wave)
  await hook(K, { calm: true, hp: 45 });
  const el = (await st(K)).elote;
  await place(K, el.x + 1.2, el.z - 0.6, yawTo({ x: el.x + 1.2, z: el.z - 0.6 }, el));
  await until(K, () => window.__elHalo.state().prompt?.k === 'elote', null, 4000);
  const ready = await until(K, () => document.querySelector('[data-test=pad-act]')?.classList.contains('ready') === true, null, 10000); // the pad can be mid-remount when React re-renders
  check(ready, `Kash: ACCIÓN lights up at the elote cart (${JSON.stringify((await st(K)).prompt)} / ${await K.getAttribute('[data-test=pad-act]', 'class')})`);
  await holdPad(K, 'act', 400);
  check(!await K.isVisible('[data-test=elhalo-help]'), 'Kash: using the pad clears the first-time controls card');
  check(await until(K, () => window.__elHalo.state().health >= 70, null, 10000), `Kash: ACCIÓN buys an elote, +30 health (45 → ${(await st(K)).health})`);
  check(await until(K, () => /Ya comiste este round/.test(window.__elHalo.state().prompt?.label || ''), null, 8000), `Kash: already ate this wave (${JSON.stringify((await st(K)).prompt)})`);
  await K.evaluate(() => window.__elHalo.face(Math.PI * 0.75, -0.05));
  await K.waitForTimeout(400); await shot(K, '07-mobile-playing');
  await K.tap('[data-test=elhalo-pause]'); await K.tap('[data-test=elhalo-board-btn]'); await K.waitForTimeout(300);
  check(await K.isVisible('[data-test=elhalo-board]'), 'Kash: MARCADOR shows the scoreboard on the phone'); await shot(K, '08-mobile-scoreboard');
  await K.tap('[data-test=elhalo-board-close]');

  // ---- the crew together (Joe's view), the overview, and a fight for the video
  await place(T, -4, 6, 0); await place(K, -2, 6.5, 0); await place(J, -3, 12, 0);
  await sleep(700);
  await J.evaluate(() => window.__elHalo.face(0, -0.08)); await J.waitForTimeout(300);
  await shot(J, '04-multiple-players');
  await T.evaluate(() => window.__elHalo.overview(true)); await T.waitForTimeout(500); await shot(T, '02-map-overview'); await T.evaluate(() => window.__elHalo.overview(false));
  await hook(T, { calm: true, clear: true, spawn: [{ type: 'luchador', x: -3, z: 24, still: true }, { type: 'padre', x: 0, z: 26, still: true }, { type: 'granjero', x: -6, z: 25, still: true }, { type: 'mariachi', x: 3, z: 27, still: true }, { type: 'luchador', x: 1, z: 22, still: true }] });
  await hook(J, { give: 'rifle' }); await until(J, () => window.__elHalo.state().weapon === 'rifle', null, 3000); // the truck may have handed Joe a semi-auto
  for (let k = 0; k < 18; k++) { await J.evaluate(() => window.__elHalo.aimAtNearest()); await J.evaluate(() => window.__elHalo.fire(true)); await J.waitForTimeout(330); await J.evaluate(() => window.__elHalo.fire(false)); if (k === 6) await J.keyboard.press('KeyG'); if ((await st(J)).mag < 8) { await J.keyboard.press('KeyR'); await J.waitForTimeout(2000); } }
  a = await st(J);
  check((await board(J)).find((r) => r.name === 'Joe').kills > 0, `Joe: horde kills land (${(await board(J)).find((r) => r.name === 'Joe').kills}; ${a.st} ${a.mode} pts ${a.pts} mag ${a.mag}/${a.reserve} enemies ${a.enemies})`);
  await shot(J, '09-fight');

  // ---- leaving takes you off everyone's screen
  await J.evaluate(() => document.exitPointerLock?.()); await J.waitForTimeout(400);
  await J.click('[data-test=elhalo-exit]');
  check(await until(T, () => !window.__elHalo.state().others.includes('Joe'), null, 5000), 'Joe leaves: gone from Tyler\'s screen');
  const fps = { T: (await st(T)).fps, K: (await st(K)).fps };
  console.log(`     fps (three browsers on one box): Tyler ${fps.T}, Kash ${fps.K}`);

  for (const p of [T, J, K]) {
    const odd = await p.evaluate(() => (window.__reqLog || []).filter((r) => r.room && r.url.includes('/api/') && !r.url.includes('/api/elhalo/')));
    check(odd.length === 0, `${p.n}: only /api/elhalo while the room is up (${odd.map((w) => w.method + ' ' + w.url).slice(0, 4).join(', ')})`);
    check(p.errs.length === 0, `${p.n}: no page errors ${p.errs.slice(0, 3).join(' | ')}`);
  }
  const idx = fs.readdirSync(path.join(ROOT, 'dist/assets')).filter((n) => /^(index|Mines)-.*\.js$/.test(n)).map((n) => fs.readFileSync(path.join(ROOT, 'dist/assets', n), 'utf8')).join('');
  check(!/MARTILLO DE GRAVEDAD|\/api\/elhalo|HORDA EN EL CA/.test(idx), 'El Halo code is only in its own chunk (not index or Mines)');
  const vid = await J.video()?.path();
  await J.ctx.close(); await T.ctx.close(); await K.ctx.close();
  if (OUT && vid) { fs.copyFileSync(vid, path.join(OUT, 'joe-session.webm')); console.log('     video:', path.join(OUT, 'joe-session.webm')); }
  await browser.close();
  console.log(fails.length ? `\n${fails.length} FAILED` : '\nALL OK');
}
// ELHALO_FIREFIGHT=1 npm run e2e:elhalo after a production build.
// Three independent clients. Keep captures outside the measured intervals.
async function firefight() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || '/usr/bin/google-chrome',
    args: ['--disable-frame-rate-limit', '--disable-gpu-vsync', '--disable-background-timer-throttling', '--disable-renderer-backgrounding'],
  });
  const pages = [], match = elhalo.match;
  let timer;
  try {
    for (const name of ['Dust', 'Smoke', 'Sparks']) {
      const p = await open(browser, await login(name, name + '@example.test'), { w: DESK[0], h: DESK[1], n: name });
      if (!await start(p)) throw Error(name + ' failed to join');
      pages.push(p);
      await hook(p, { calm: true });
    }
    const host = pages[0];
    await hook(host, { clear: true, night: false, jeep: { x: 4, z: -31, yaw: -.7 },
      spawn: Array.from({length: 24}, (_, i) => ({
        type: ['luchador','mariachi','granjero','padre'][i%4], x: -5 + (i%6)*1.65,
        z: -21 + Math.floor(i/6)*2.4, hp: 50000, still: true, yaw: Math.PI,
      })) });
    await Promise.all(pages.map((p,i) => place(p, [0,-3,2][i], [-39,-34,-34][i], Math.PI)));
    await sleep(700);
    const counts = [0,0,0], ids = (await Promise.all(pages.map(st))).map(s => s.myId);
    const emit = match.ev.bind(match);
    match.ev = (...event) => {
      const i = ids.indexOf(event[1]);
      if (event[0] === 's' && i >= 0) counts[i]++;
      emit(...event);
    };
    await Promise.all(pages.map((p,i) => p.evaluate(i => {
      const game = window.__elHalo;
      let step = 0;
      setInterval(() => {
        game.aimAt(-1 + 3*Math.sin(step++*.12+i), 1, -20);
        game.fire(true);
      }, 90);
    },i)));
    // Schedule the same mix of blast events without killing the test clients.
    const blasts = [[-1.5,-.55,-28,2],[3,1,-23,0],[-5,1,-24,2],[1,1,-19,1]];
    let n = 0;
    timer = setInterval(() => match.ev('x', ...blasts[n++ % blasts.length]), 410);
    await sleep(2400);
    console.log('GPU', await host.evaluate(() => {
      const gl = document.querySelector('.elh-canvas').getContext('webgl2');
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return [ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL), gl.drawingBufferWidth, gl.drawingBufferHeight];
    }));
    for (let pass = 0; pass < 3; pass++) {
      const metrics = await Promise.all(pages.map(p => p.evaluate(async () => {
        const samples = [], start = performance.now();
        let last = start;
        while (last - start < 5000) {
          await new Promise(requestAnimationFrame);
          const now = performance.now();
          samples.push(now - last);
          last = now;
        }
        samples.sort((a,b) => a-b);
        const s = window.__elHalo.state();
        return { mean: +((last-start)/samples.length).toFixed(3), p95: +samples[Math.floor(.95*samples.length)].toFixed(2),
          tier: s.gfxTier, scale: s.gfxScale, others: s.others.length, enemies: s.enemies, jeep: !!s.jeep, mode: s.mode };
      })));
      console.log('pass', pass, JSON.stringify(metrics));
      check(metrics.every(m => m.mode === 'playing' && m.enemies >= 24 && m.others === 2 && m.jeep), 'full firefight');
      await shot(host, 'battle'+pass);
    }
    console.log('rifle shots', counts, 'blast events', n);
    check(counts.every(c => c > 60), 'all clients shooting');
    for (const p of pages) check(!p.errs.length, p.n + ' errors ' + p.errs.slice(0,2).join(' '));
  } finally {
    clearInterval(timer);
    await browser.close();
  }
}

(process.env.ELHALO_FIREFIGHT ? firefight() : main()).catch((e) => { console.error(e); fails.push(String(e)); }).finally(() => { shutdown(); srv.close(); fs.rmSync(dir, { recursive: true, force: true }); process.exit(fails.length ? 1 : 0); });
