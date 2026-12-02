// e2e + screenshots for Bichos: a throwaway in-process server (temp data, DEV_LOGIN, no Slack), Tyler with three barn
// bugs, then the games list, team select, aiming, an explosion, the weapon menu, a CPU replay, the friends room and a
// win, at phone size (390x844) and on desktop. Checks: nothing scrolls, the lobby button is on screen.
// Run: npm run build && node scripts/e2e-bichos.mjs   (OUT=/some/dir to change where the pngs go)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';
import { build } from '../server/bichos/terrain.js';
import { planTurn } from '../server/bichos/ai.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR || '/workspace/pw/package.json')('playwright-core');
const OUT = process.env.OUT || '/workspace/bba-bichos-shots';
fs.mkdirSync(OUT, { recursive: true });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-bichos-e2e-'));
const { app, service, shutdown } = createApp({ dataDir: dir, staticDir: path.join(ROOT, 'dist'), env: { ...process.env, DEV_LOGIN: '1', SLACK_BOT_TOKEN: '', BICHOS_TICK_MS: '0' }, marketSources: {}, snapshots: false });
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
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
async function page(u, size) {
  const ctx = await browser.newContext({ viewport: size, isMobile: size.width < 600, hasTouch: size.width < 600, deviceScaleFactor: 2 });
  await ctx.addCookies([{ name: u.cn, value: u.sid, url: B }]);
  await ctx.addInitScript(() => { try { localStorage.setItem('bichos.debug', '1'); } catch {} });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => console.log('pageerror', e.message));
  p.on('console', (m) => { if (m.type() === 'error') console.log('console', m.text()); });
  return p;
}
const PHONE = { width: 390, height: 844 }, DESK = { width: 1440, height: 900 };
const shot = async (p, f) => { await p.screenshot({ path: `${OUT}/${f}` }); console.log('wrote', f); };
const noScroll = (p) => p.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1);
const u = await login('Tyler');
// three barn bugs; the fourth slot is a stray
[['manticora', 7], ['phanaeus', 5], ['lamprima', 6]].forEach(([sp, lv], i) => service.barn.adopt(u.id, { wildId: `w-ty-${i}`, battleId: `b-ty-${i}`, species: sp, level: lv }));
await u.api('GET', '/barn');
const bank0 = service.store.players[u.id].bankroll;
// the games list
{
  const p = await page(u, PHONE);
  await p.goto(B + '/?tab=games'); await p.waitForSelector('[data-test=lobby-games]'); await wait(800);
  await p.addStyleTag({ content: 'img[src*="dealer"], .dealer-fig, .dl-plate { display:none !important }' });
  await shot(p, 'phone-01-games-list.png');
  const r = await p.evaluate(() => { const el = document.querySelector('[data-test=lobby-games] [data-test=bichos-go]'); const b = el.getBoundingClientRect(); return [b.top, b.bottom, innerHeight]; });
  check(r[0] >= 0 && r[1] <= r[2], `lobby Bichos button on screen (${Math.round(r[0])}-${Math.round(r[1])} of ${r[2]})`);
  await p.context().close();
}
const p = await page(u, PHONE);
await p.goto(B + '/bichos'); await p.waitForSelector('[data-test=bichos-setup]'); await wait(700);
await p.click('text=Fácil'); await wait(150);
await shot(p, 'phone-02-team-select.png'); check(await noScroll(p), 'team select fits the phone');
await p.click('[data-test=bichos-start]');
await p.waitForSelector('[data-test=bichos-game]'); await wait(1500);
// skip any CPU replays to get to my go
for (let i = 0; i < 10 && await p.$('[data-test=bichos-skip]'); i++) { await p.click('[data-test=bichos-skip]').catch(() => {}); await wait(400); }
await p.waitForSelector('[data-test=bichos-fire]:not([disabled])', { timeout: 20000 });
await wait(800);
check(await noScroll(p), 'match fits the phone');
// aim: hold the up key a bit, then hold fire to charge
// plan a good bugzooka shot with the CPU brain (no walking), then aim and charge it by hand
const code0 = p.url().split('/').pop();
const v0 = await u.api('GET', `/bichos/tables/${code0}`);
let best = null;
for (let k = 0; k < 6 && !best; k++) {
  const st = JSON.parse(JSON.stringify(v0.state)); const am = st.teams[st.team].ammo; for (const id of Object.keys(am)) if (id !== 'bugzooka' && id !== 'pasar') am[id] = 0;
  const ev = planTurn(build(v0.seed, v0.settings.theme, v0.carves), st, { level: 'chingon', rnd: Math.random, walk: false });
  const f = ev.find((e) => e.k === 'fire');
  if (f && (f.w || 'bugzooka') === 'bugzooka' && !ev.some((e) => e.k === 'mv')) best = f;
}
best = best || { a: 30, p: 70, face: 1 };

await p.evaluate((f) => { const g = window.__bx.current; g.queue.push({ k: 'aim', a: f.a, face: f.face }); g.aim = f.a; g.faceWant = f.face; g.aimDirty = true; }, best);
await wait(400);
const fb = await (await p.$('[data-test=bichos-fire]')).boundingBox();
const hold = Math.max(150, best.p * 10);
await p.mouse.move(fb.x + fb.width / 2, fb.y + fb.height / 2); await p.mouse.down(); await wait(hold * 0.75);
await shot(p, 'phone-03-aiming.png');
await wait(hold * 0.25 - 60); await p.mouse.up();
// watch the shell fly and burst
await p.waitForFunction(() => window.__bx.current.fx.some((f) => f.k === 'flash'), null, { polling: 'raf', timeout: 15000 }).then(() => true, () => false).then((ok) => check(ok, 'the shot went boom'));
await wait(200);
await shot(p, 'phone-04-explosion.png');
await p.waitForSelector('[data-test=bichos-watch]', { timeout: 20000 }).then(() => true, () => false).then((ok) => check(ok, 'the CPU go plays back as a replay'));
await wait(500);
await shot(p, 'phone-07-cpu-replay.png');
// weapon menu on my next go
for (let i = 0; i < 40 && !(await p.$('[data-test=bichos-weapon]:not([disabled])')); i++) { if (await p.$('[data-test=bichos-skip]')) await p.click('[data-test=bichos-skip]').catch(() => {}); await wait(500); }
await p.click('[data-test=bichos-weapon]'); await p.waitForSelector('[data-test=bichos-menu]'); await wait(1000);
await shot(p, 'phone-05-weapon-menu.png');
await p.click('[data-test=bichos-weapon]'); await wait(200);
const url = p.url();
// desktop shot of the same match
const d = await page(u, DESK); await d.goto(url); await d.waitForSelector('[data-test=bichos-game]'); await wait(1500);
for (let i = 0; i < 10 && await d.$('[data-test=bichos-skip]'); i++) { await d.click('[data-test=bichos-skip]').catch(() => {}); await wait(400); }
await wait(800); await shot(d, 'desktop-01-match.png');
// play the match out with the CPU brain for my side, then show the victory card
const code = url.split('/').pop();
for (let g = 0; g < 200; g++) {
  const v = await u.api('GET', `/bichos/tables/${code}`);
  if (v.status !== 'playing') break;
  if (!v.myTurn) { await wait(300); continue; }
  const m = build(v.seed, v.settings.theme, v.carves);
  const ev = planTurn(m, v.state, { level: 'chingon', rnd: Math.random });
  await u.api('POST', `/bichos/tables/${code}/turn`, { n: v.state.turn, events: ev });
}
const v = await u.api('GET', `/bichos/tables/${code}`);
check(v.status === 'over', 'the match plays out to a winner');
await u.api('POST', `/bichos/tables/${code}/seen`, { n: v.state.turn });
await p.goto(url); await p.waitForSelector('[data-test=bichos-game]'); await wait(1200);
for (let i = 0; i < 10 && await p.$('[data-test=bichos-skip]'); i++) { await p.click('[data-test=bichos-skip]').catch(() => {}); await wait(400); }
await p.waitForSelector('[data-test=bichos-over]', { timeout: 20000 }); await wait(800);
await shot(p, 'phone-06-victory.png');
// friends: the waiting room with the share link
const f = await page(u, PHONE);
await f.goto(B + '/bichos'); await f.waitForSelector('[data-test=bichos-setup]');
await f.click('text=With friends'); await wait(200); await f.click('[data-test=bichos-start]');
await f.waitForSelector('[data-test=bichos-room]'); await wait(600);
check(await noScroll(f), 'friends room fits the phone');
await shot(f, 'phone-08-friends-room.png');
check(service.store.players[u.id].bankroll === bank0, 'no money moved');
await browser.close();
shutdown(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dir, { recursive: true, force: true });
console.log(fails.length ? `${fails.length} FAILED` : 'all good');
process.exit(fails.length ? 1 : 0);
