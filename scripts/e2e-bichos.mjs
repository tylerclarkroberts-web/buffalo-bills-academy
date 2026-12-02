// e2e + screenshots for Bichos: a throwaway in-process server (temp data, DEV_LOGIN, no Slack), Tyler with three
// barn bugs and a friend, Joe. Plays a CPU match in Chrome at phone size: the first-go coach, walking, aiming with
// the power preview, an explosion, a CPU replay, the weapon menu, the silk rope, La Cucaracha and La Chancla; then a
// friends match where it's Joe's go (the waiting state), a desktop shot, and a CPU match played out to a win.
// Checks: nothing scrolls, HUD pieces don't overlap, touch targets are thumb-sized, no money moves.
// Run: npm run build && node scripts/e2e-bichos.mjs   (OUT=/some/dir for the pngs)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';
import { build } from '../server/bichos/terrain.js';
import { planTurn } from '../server/bichos/ai.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR || '/workspace/pw/package.json')('playwright-core');
const OUT = process.env.OUT || '/workspace/bba-bichos-shots/v2';
fs.mkdirSync(OUT, { recursive: true });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-bichos-e2e-'));
const { app, service, bichos, shutdown } = createApp({ dataDir: dir, staticDir: path.join(ROOT, 'dist'), env: { ...process.env, DEV_LOGIN: '1', SLACK_BOT_TOKEN: '', BICHOS_TICK_MS: '0' }, marketSources: {}, snapshots: false });
const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
const B = `http://127.0.0.1:${server.address().port}`;
const fails = [];
const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails.push(msg); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function login(name) {
  const r = await fetch(B + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email: `${name.toLowerCase()}${Date.now()}@example.com` }) });
  const ck = (r.headers.get('set-cookie') || '').split(';')[0]; const [cn, sid] = ck.split('='); const { id } = await r.json();
  await fetch(B + '/api/me/avatar', { method: 'POST', headers: { cookie: ck, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'gen', seed: name }) });
  const api = async (m, u, b) => (await fetch(B + '/api' + u, { method: m, headers: { cookie: ck, 'content-type': 'application/json' }, body: b ? JSON.stringify(b) : undefined })).json();
  return { cn, sid, api, id };
}
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const PHONE = { width: 390, height: 844 }, DESK = { width: 1440, height: 900 };
async function page(u, size, { coachSeen = false } = {}) {
  const ctx = await browser.newContext({ viewport: size, isMobile: size.width < 600, hasTouch: size.width < 600, deviceScaleFactor: 2 });
  await ctx.addCookies([{ name: u.cn, value: u.sid, url: B }]);
  await ctx.addInitScript((seen) => { try { localStorage.setItem('bichos.debug', '1'); if (seen) localStorage.setItem('bichos.coach', '1'); } catch {} }, coachSeen);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => check(false, `page error: ${e.message}`));
  return p;
}
const shot = async (p, f) => { await p.screenshot({ path: `${OUT}/${f}` }); console.log('wrote', f); };
const noScroll = (p) => p.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1);
/** HUD sanity: top-bar pieces don't overlap each other, every control is on screen and at least 40px a side. */
async function hudOk(p, label) {
  const r = await p.evaluate(() => {
    const box = (el) => el.getBoundingClientRect();
    const top = [...document.querySelectorAll('.bx-turn, .bx-tr')].map(box);
    const overlap = top.length === 2 && top[0].right > top[1].left - 2;
    const small = [...document.querySelectorAll('.bx-pad button, .bx-top button, .bx-watch button')].map((el) => ({ t: el.getAttribute('aria-label') || el.textContent.trim(), r: box(el) }))
      .filter(({ r }) => r.width < 40 || r.height < 34 || r.left < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1).map((x) => `${x.t} ${Math.round(x.r.width)}x${Math.round(x.r.height)}`);
    const clipped = [...document.querySelectorAll('.bx-pad, .bx-watch, .bx-teams')].some((el) => el.scrollWidth > el.clientWidth + 1);
    return { overlap, small, clipped };
  });
  check(!r.overlap, `${label}: top bar pieces don't overlap`);
  check(!r.small.length, `${label}: controls on screen and thumb-sized ${r.small.join(', ')}`);
  check(!r.clipped, `${label}: pad and bars don't clip`);
  check(await noScroll(p), `${label}: fits the screen`);
}
const G = (p, fn, arg) => p.evaluate(fn, arg);
const skipReplays = async (p) => { for (let i = 0; i < 12 && await p.$('[data-test=bichos-skip]'); i++) { await p.click('[data-test=bichos-skip]').catch(() => {}); await wait(350); } };
const myGo = (p) => p.waitForFunction(() => { const g = window.__bx?.current; return g && g.mode === 'live' && g.world.s.phase === 'aim'; }, null, { timeout: 30000 })
  .catch(async (e) => { console.log('stuck:', await p.evaluate(() => { const g = window.__bx?.current; return JSON.stringify({ mode: g?.mode, phase: g?.world?.s.phase, status: g?.v?.status, myTurn: g?.v?.myTurn, skip: !!document.querySelector('[data-test=bichos-skip]') }); })); await p.screenshot({ path: '/tmp/bx-stuck.png' }); throw e; });
const center = async (p, sel) => { const b = await (await p.$(sel)).boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; };
const hold = async (p, sel, ms) => { const [x, y] = await center(p, sel); await p.mouse.move(x, y); await p.mouse.down(); await wait(ms); return () => p.mouse.up(); };
const setAim = (p, a, face) => G(p, ([a, face]) => { const g = window.__bx.current; g.queue.push({ k: 'aim', a, face }); g.aim = a; g.faceWant = face; g.aimDirty = true; }, [a, face]);
/** End my go fast: pick Pasar and tap FUEGO (or let a fired shot settle). */
const pass = async (p) => {
  const ready = await p.waitForSelector('[data-test=bichos-weapon]:not([disabled])', { timeout: 8000 }).then(() => true, () => false);
  if (!ready) { console.log('pass: weapon not ready', await G(p, () => { const g = window.__bx.current, me = g.world.active; return JSON.stringify({ mode: g.mode, phase: g.world.s.phase, st: me?.st, shots: g.world.s.shots, w: g.world.s.w, used: g.world.s.used }); })); return; }
  await p.click('[data-test=bichos-weapon]'); await p.click('[data-test=wpn-pasar]'); await wait(150);
  const up = await hold(p, '[data-test=bichos-fire]', 80); await up();
};

const u = await login('Tyler'), joe = await login('Joe');
[['manticora', 7], ['phanaeus', 5], ['lamprima', 6]].forEach(([sp, lv], i) => service.barn.adopt(u.id, { wildId: `w-ty-${i}`, battleId: `b-ty-${i}`, species: sp, level: lv }));
await u.api('GET', '/barn');
const bank0 = service.store.players[u.id].bankroll;

// 1. the games list
{
  const p = await page(u, PHONE);
  await p.goto(B + '/?tab=games'); await p.waitForSelector('[data-test=lobby-games]'); await wait(800);
  await p.addStyleTag({ content: 'img[src*="dealer"], .dealer-fig, .dl-plate { display:none !important }' });
  // the blackjack dealer stays out of Bichos shots: blank that card's tagline (it names him)
  await p.addStyleTag({ content: '.bj-promo .sp-desc { visibility: hidden !important }' });
  const r = await G(p, () => { const b = document.querySelector('[data-test=lobby-games] [data-test=bichos-go]').getBoundingClientRect(); return [b.top, b.bottom, innerHeight]; });
  check(r[0] >= 0 && r[1] <= r[2], 'lobby Bichos button on screen');
  await shot(p, 'phone-01-games-list.png');
  await p.context().close();
}

// 2. vs CPU on the phone
const p = await page(u, PHONE);
await p.goto(B + '/bichos'); await p.waitForSelector('[data-test=bichos-setup]'); await wait(500);
check(await noScroll(p), 'team select fits the phone');
await p.click('text=Fácil'); await shot(p, 'phone-02-team-select.png');
await p.click('[data-test=bichos-start]');
await p.waitForSelector('[data-test=bichos-game]'); await wait(800);
if (await p.$('[data-test=bichos-skip]')) { await wait(900); await shot(p, 'phone-09-replay.png'); }
await skipReplays(p);
await p.waitForSelector('[data-test=bichos-coach]', { timeout: 20000 }).then(() => true, () => false).then((ok) => check(ok, 'first go opens the how-to'));
await wait(400); await shot(p, 'phone-03-first-go-coach.png');
const frozen = await G(p, () => window.__bx.current.world.s.timer); await wait(600);
check(frozen === await G(p, () => window.__bx.current.world.s.timer), 'the clock waits while the how-to is open');
await p.click('[data-test=bichos-coach-ok]'); await myGo(p); await wait(1900); // let the turn banner clear
await hudOk(p, 'my go');
const code = p.url().split('/').pop();

// walking: pick a side with ground under it, walk a few steps that way, then walk back (no strolling off a ledge)
const sides = await G(p, () => {
  const g = window.__bx.current, me = g.world.active, ok = (d) => { for (let dy = 0; dy < 30; dy++) if (g.world.solid(me.x + d * 26, me.y + dy)) return true; return false; };
  return [1, -1].filter(ok).concat([1, -1]).map((d) => (d > 0 ? 'right' : 'left'));
});
let walked = false;
for (const side of [...new Set(sides)]) {
  const x0 = await G(p, () => window.__bx.current.world.active.x);
  const up = await hold(p, `[data-test=bichos-${side}]`, 420);
  const x1 = await G(p, () => window.__bx.current.world.active.x);
  if (Math.abs(x1 - x0) > 3) { await shot(p, 'phone-04-walking.png'); walked = true; await up(); const back = await hold(p, `[data-test=bichos-${side === 'right' ? 'left' : 'right'}]`, 420); await back(); break; }
  await up();
}
check(walked, 'the bug walks');
await wait(400);

// aim a bugzooka shot (planned; if it sails off, next go a sure thing at the ground nearby), charge, look
const boom = () => p.waitForFunction(() => window.__bx.current.fx.some((f) => f.k === 'flash'), null, { polling: 'raf', timeout: 9000 }).then(() => true, () => false);
let boomed = false;
for (let tries = 0; tries < 2 && !boomed; tries++) {
  let a = 40, pw = 70, face = 1;
  if (tries === 0) {
    const v0 = await u.api('GET', `/bichos/tables/${code}`);
    const st0 = await G(p, () => JSON.parse(JSON.stringify(window.__bx.current.world.s)));
    const am = st0.teams[st0.team].ammo; for (const id of Object.keys(am)) if (id !== 'bugzooka') am[id] = 0;
    const plan = planTurn(build(v0.seed, v0.settings.theme, v0.carves), st0, { level: 'chingon', rnd: Math.random, walk: false }).find((e) => e.k === 'fire');
    if (plan) ({ a, p: pw, face } = plan);
  } else { a = -35; pw = 45; face = await G(p, () => window.__bx.current.world.active.face); }
  await setAim(p, a, face); await wait(350);
  const ms = Math.max(200, (pw || 70) * 10);
  const up = await hold(p, '[data-test=bichos-fire]', ms * 0.72);
  if (tries === 0) await shot(p, 'phone-05-aiming.png');
  await wait(ms * 0.28 - 40); await up();
  boomed = await boom();
  if (boomed) { await wait(220); await shot(p, 'phone-06-explosion.png'); }
  else { await p.waitForFunction(() => window.__bx.current.mode !== 'live', null, { timeout: 20000 }).catch(() => {}); await skipReplays(p); await myGo(p); await wait(1900); }
}
check(boomed, 'the shot goes boom');

// the CPU's go comes back as a replay
await p.waitForFunction(() => window.__bx.current.mode === 'replay', null, { timeout: 25000 }).then(() => true, () => false).then((ok) => check(ok, 'the CPU go plays back as a replay'));
await wait(900); check(!!(await p.$('[data-test=bichos-skip]')), 'the replay has a skip button');
await shot(p, 'phone-09-replay.png'); await hudOk(p, 'replay');
await skipReplays(p); await myGo(p); await wait(1900);

let up;
// weapon menu
await p.click('[data-test=bichos-weapon]'); await p.waitForSelector('[data-test=bichos-menu]'); await wait(900);
check(await G(p, () => { const m = document.querySelector('[data-test=bichos-menu]').getBoundingClientRect(); return m.top >= 0 && m.bottom <= document.querySelector('.bx-stage').getBoundingClientRect().bottom + 1; }), 'weapon menu fits the stage');
check(await G(p, () => [...document.querySelectorAll('.bx-wpn small')].every((el) => el.textContent.length > 3)), 'every weapon has a one-line description');
await shot(p, 'phone-07-weapon-menu.png');

// Seda Ninja: find an angle the silk catches, shoot it, swing
let roped = false;
for (let go = 0; go < 4 && !roped; go++) {
if (go) { await p.click('[data-test=bichos-weapon]'); await p.waitForSelector('[data-test=bichos-menu]'); }
await p.click('[data-test=wpn-seda]'); await wait(200);
const ang = await G(p, () => { // the longest catch the silk can make (the sim's reach is 320px), as upward as possible
  const g = window.__bx.current, me = g.world.active; let best = null;
  for (const face of [me.face, -me.face]) for (let a = 88; a >= -10; a -= 4) {
    const r = a * Math.PI / 180, dx = Math.cos(r) * face, dy = -Math.sin(r);
    for (let t = 4; t < 318; t += 2) if (g.world.solid(me.x + dx * t, me.y + dy * t)) { const score = Math.min(t, 200) + a; if (t > 40 && (!best || score > best[2])) best = [a, face, score]; break; }
  }
  return best || [60, me.face, 0];
});
if (!ang[2]) { console.log('note: no rock in silk reach from here; trying the rope on the next go'); await pass(p); await skipReplays(p); await myGo(p); await wait(1900); continue; }
await setAim(p, ang[0], ang[1]); await wait(400);
await shot(p, 'phone-08a-rope-aim.png');
up = await hold(p, '[data-test=bichos-fire]', 80); await up(); await wait(500);
roped = await G(p, () => window.__bx.current.world.active?.st === 'rope');
if (!roped) console.log('rope debug', JSON.stringify(ang), await G(p, () => { const g = window.__bx.current, me = g.world.active; return JSON.stringify({ mode: g.mode, phase: g.world.s.phase, st: me?.st, x: me?.x, y: me?.y, face: me?.face, log: g.log.slice(-6) }); }));
check(roped, 'the silk catches and the bug hangs on');
if (roped) {
  const upL = await hold(p, `[data-test=bichos-${ang[1] > 0 ? 'left' : 'right'}]`, 900);
  await shot(p, 'phone-08-rope.png'); await upL();
  check(await G(p, () => document.querySelector('[data-test=bichos-fire] b').textContent === 'SOLTAR'), 'the big button turns into SOLTAR on the rope');
  up = await hold(p, '[data-test=bichos-fire]', 60); await up();
  const landed = await p.waitForFunction(() => window.__bx.current.world.active?.st !== 'rope', null, { timeout: 3000 }).then(() => true, () => false);
  check(landed, 'SOLTAR lets go of the silk (and does not shoot it again)');
  await wait(1200);
}
await pass(p);
}
check(roped, 'the silk rope gets used');
await skipReplays(p); await myGo(p); await wait(1900);

// La Cucaracha: let it loose, watch it scuttle, pop it with ¡YA!
await p.click('[data-test=bichos-weapon]'); await p.click('[data-test=wpn-cucaracha]'); await wait(200);
up = await hold(p, '[data-test=bichos-fire]', 80); await up(); await wait(1300);
const roachUp = await G(p, () => window.__bx.current.world.s.objs.some((o) => o.t === 'roach'));
if (roachUp) check(await G(p, () => document.querySelector('[data-test=bichos-fire] b').textContent === '¡YA!'), 'the big button turns into ¡YA! while the roach runs');
else console.log('note: the roach was already gone (fell or popped) before the check');
await shot(p, 'phone-10-cucaracha.png');
up = await hold(p, '[data-test=bichos-fire]', 60); await up();
await skipReplays(p); await myGo(p); await wait(1900);

// La Chancla: the reach ring, then the swat
await p.click('[data-test=bichos-weapon]'); await p.click('[data-test=wpn-chancla]'); await wait(300);
await shot(p, 'phone-11-chancla-aim.png');
up = await hold(p, '[data-test=bichos-fire]', 60); await up(); await wait(110);
await shot(p, 'phone-11b-chancla-swat.png');
await skipReplays(p); await myGo(p); await wait(1900);

// a fuse weapon: the fuse picker sits over the map
await p.click('[data-test=bichos-weapon]'); await p.click('[data-test=wpn-granada]'); await wait(300);
check(!!(await p.$('[data-test=bichos-fuse]')), 'fuse weapons show the fuse picker');
await hudOk(p, 'granada'); await shot(p, 'phone-14-fuse.png');
await p.goto('about:blank'); // hand the go to the desktop

// 3. desktop, same match
const d = await page(u, DESK, { coachSeen: true });
await d.goto(`${B}/bichos/${code}`); await d.waitForSelector('[data-test=bichos-game]'); await wait(1200);
await skipReplays(d); await myGo(d).catch(() => {}); await wait(2000);
await setAim(d, 40, 1); await wait(300);
await hudOk(d, 'desktop');
await shot(d, 'desktop-01-match.png');
await d.context().close();

// 4. with friends: Joe's go, Tyler waits
const f = await u.api('POST', '/bichos/tables', { mode: 'friends', theme: 'jardin' });
await joe.api('POST', `/bichos/tables/${f.code}/join`, {});
let fv = await u.api('POST', `/bichos/tables/${f.code}/start`, { cpu: 0 });
if (fv.myTurn) fv = await u.api('POST', `/bichos/tables/${f.code}/turn`, { n: fv.state.turn, events: [{ f: 0, k: 'fire', w: 'pasar' }] });
const w2 = await page(u, PHONE, { coachSeen: true });
await w2.goto(`${B}/bichos/${f.code}`); await w2.waitForSelector('[data-test=bichos-game]'); await wait(800);
await skipReplays(w2);
await w2.waitForSelector('[data-test=bichos-waiting]', { timeout: 15000 }).then(() => true, () => false).then((ok) => check(ok, "friends: shows who we're waiting on"));
const wt = await G(w2, () => document.querySelector('[data-test=bichos-waiting]')?.textContent || '');
check(/Joe/.test(wt) && /M[SD]T/.test(wt) && /left/.test(wt), `waiting line names Joe and the deadline in Mountain time: "${wt}"`);
await wait(1500); await hudOk(w2, 'waiting');
await shot(w2, 'phone-12-waiting.png');
await w2.context().close();

// 5. play the CPU match out, then the win card
for (let g = 0; g < 200; g++) {
  const v = await u.api('GET', `/bichos/tables/${code}`);
  if (v.status !== 'playing') break;
  if (!v.myTurn) { await wait(200); continue; }
  const ev = planTurn(build(v.seed, v.settings.theme, v.carves), v.state, { level: 'chingon', rnd: Math.random });
  await u.api('POST', `/bichos/tables/${code}/turn`, { n: v.state.turn, events: ev });
}
const vEnd = await u.api('GET', `/bichos/tables/${code}`);
check(vEnd.status === 'over', 'the match plays out to a winner');
await u.api('POST', `/bichos/tables/${code}/seen`, { n: vEnd.state.turn });
await p.goto(`${B}/bichos/${code}`); await p.waitForSelector('[data-test=bichos-game]'); await wait(800);
await skipReplays(p);
await p.waitForSelector('[data-test=bichos-over]', { timeout: 20000 }); await wait(700);
await shot(p, 'phone-13-victory.png');

// 6. a win pays +30 XP to the partner, once, and the victory card says so
{
  const partner = () => service.barn.bugs(u.id)[0];
  const xp0 = partner().xp || 0;
  const w = await u.api('POST', '/bichos/tables', { mode: 'cpu', cpu: 1, level: 'facil' });
  const tb = bichos.doc.tables[w.code];
  for (const b of tb.state.bugs) if (b.team !== tb.state.team) { b.alive = false; b.hp = 0; b.st = 'gone'; } // everyone else is out
  const fin = await u.api('POST', `/bichos/tables/${w.code}/turn`, { n: tb.state.turn, events: [{ f: 0, k: 'end' }] });
  check(fin.status === 'over' && fin.result?.xp?.xp === 30, `the win pays 30 XP: ${JSON.stringify(fin.result?.xp)}`);
  check((partner().xp || 0) === xp0 + 30, 'the partner got the XP in the barn');
  await p.goto(`${B}/bichos/${w.code}`); await p.waitForSelector('[data-test=bichos-game]'); await wait(600);
  await skipReplays(p);
  await p.waitForSelector('[data-test=bichos-over]', { timeout: 20000 }); await wait(700);
  const xpText = await G(p, () => document.querySelector('[data-test=bichos-xp]')?.textContent || '');
  check(/\+30 XP/.test(xpText) && xpText.includes(fin.result.xp.name), `the victory card shows +30 XP and the bug's name: "${xpText}"`);
  check(await noScroll(p), 'victory card fits the screen');
  await shot(p, 'phone-15-victory-xp.png');
  await p.reload(); await p.waitForSelector('[data-test=bichos-game]'); await wait(800); await skipReplays(p);
  check((partner().xp || 0) === xp0 + 30, 'reloading the victory does not pay again');
}
check(service.store.players[u.id].bankroll === bank0, 'no money moved');
await browser.close();
shutdown(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dir, { recursive: true, force: true });
console.log(fails.length ? `${fails.length} FAILED` : 'all good');
process.exit(fails.length ? 1 : 0);
