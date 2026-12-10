// e2e + screenshots for Thorax Throwdown: a throwaway in-process server (temp data, DEV_LOGIN, no Slack) and a made-up
// player, Rosa, with three barn bugs. At two landscape phone sizes and on desktop: the title (a CPU match plays behind
// it), bug select, a match with a big launch, and the results. Checks: nothing scrolls, controls (five buttons + the C-stick) are on screen and
// thumb-sized, no page errors, the tally is saved and no money moves.
// Run: npm run build && node scripts/e2e-throwdown.mjs   (OUT=/some/dir for the pngs)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR || '/workspace/pw/package.json')('playwright-core');
const OUT = process.env.OUT || '/workspace/bug-brawl/shots';
fs.mkdirSync(OUT, { recursive: true });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-throwdown-e2e-'));
const { app, service, throwdown, shutdown } = createApp({ dataDir: dir, staticDir: path.join(ROOT, 'dist'), env: { ...process.env, DEV_LOGIN: '1', SLACK_BOT_TOKEN: '', BICHOS_TICK_MS: '0', COLONIA_TICK_MS: '0' }, marketSources: {}, snapshots: false });
const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
const B = `http://127.0.0.1:${server.address().port}`;
const fails = [];
const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails.push(msg); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const r = await fetch(B + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Rosa', email: `rosa${Date.now()}@example.com` }) });
const ck = (r.headers.get('set-cookie') || '').split(';')[0]; const [cn, sid] = ck.split('='); const { id } = await r.json();
await fetch(B + '/api/me/avatar', { method: 'POST', headers: { cookie: ck, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'gen', seed: 'Rosa' }) });
[['lamprima', 12], ['manticora', 7], ['bocydium', 5]].forEach(([sp, lv], i) => service.barn.adopt(id, { wildId: `w-ro-${i}`, battleId: `b-ro-${i}`, species: sp, level: lv }));
const bank0 = service.store.players[id].bankroll;

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
// every size fights on Starhive (the default stage); each also shoots one of the other stages mid-launch
const SIZES = [{ tag: 'phone-844x390', width: 844, height: 390, mobile: true, stage: 0, extra: 1 }, { tag: 'phone-932x430', width: 932, height: 430, mobile: true, stage: 0, all: true, extra: 2 }, { tag: 'desktop-1440x900', width: 1440, height: 900, mobile: false, stage: 0, all: true, extra: 3 }];
const STAGE_IDS = ['starhive', 'hayloft', 'shaft', 'mound'];
const noScroll = (p) => p.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1);
const onScreen = (p, sel, min = 40) => p.evaluate(([s, m]) => [...document.querySelectorAll(s)].filter((el) => el.offsetParent !== null || getComputedStyle(el).position === 'fixed').map((el) => ({ t: el.getAttribute('aria-label') || el.textContent.trim().slice(0, 20), r: el.getBoundingClientRect() }))
  .filter(({ r }) => r.width < m || r.height < m || r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1).map((x) => `${x.t} ${Math.round(x.r.width)}x${Math.round(x.r.height)}@${Math.round(x.r.left)},${Math.round(x.r.top)}`), [sel, min]);

async function stageLaunch(p, S) {
  // stage a launch: the CPU at 128 % right in front of you, then a forward smash
  await p.evaluate(() => {
    const t = window.__tt, [a, b] = t.world.fighters;
    t.override[1] = { x: 0, y: 0 }; t.override[0] = { x: 0, y: 0 };
    const still = { y: 0, vx: 0, vy: 0, kvx: 0, kvy: 0, hitlag: 0, hitstun: 0, move: null, t: 0, state: 'idle', grounded: true, plat: null, invuln: 0 };
    Object.assign(a, still, { x: -2.2, face: 1, pct: 37 });
    Object.assign(b, still, { x: -1.15, face: -1, pct: 128, stocks: 1 });
    a.prevIn = { ...a.prevIn, attack: false }; t.world.fighters[0].stats.dealt = 64;
  });
  await wait(120);
  await p.evaluate(() => { let n = 0; window.__tt.override[0] = (w) => { if (w.fighters[1].state === 'hitstun' && !window.__tt.held) { window.__tt.hold = true; window.__tt.held = true; } return n++ < 3 ? { x: 0, y: 0, attack: true, smashX: 1 } : { x: 0, y: 0 }; }; });
  // wait for the hit, then a few frames of flight
  await p.waitForFunction(() => window.__tt?.world.fighters[1].state === 'hitstun', null, { timeout: 20000 }).catch(async () => { check(false, `${S.tag} the smash connects`); console.log(await p.evaluate(() => JSON.stringify({ f: window.__tt.world.frame, ph: document.querySelector('[data-test=tt-count]')?.textContent, F: window.__tt.world.fighters.map((f) => ({ s: f.state, x: f.x, y: f.y, m: f.move?.id, t: f.move?.t, hl: f.hitlag, inv: f.invuln, pct: f.pct })) }))); });
  await p.evaluate(() => { window.__tt.override[0] = { x: 0, y: 0 }; });
  await p.waitForFunction(() => window.__tt?.hold, null, { timeout: 20000 }).catch(() => {});
  // advance the frozen moment frame by frame so the shot shows the impact, not whatever a slow software GPU caught
  await p.evaluate((k) => { const t = window.__tt; for (let i = 0; i < k; i++) { t.step(1); t.scene.frame(1); } }, S.hitFrames ?? 4);
  await wait(300);
}

for (const S of SIZES.filter((s) => !process.env.ONLY || s.tag.includes(process.env.ONLY))) {
  const ctx = await browser.newContext({ viewport: { width: S.width, height: S.height }, isMobile: S.mobile, hasTouch: S.mobile, deviceScaleFactor: S.mobile ? 3 : 1 });
  await ctx.addCookies([{ name: cn, value: sid, url: B }]);
  await ctx.addInitScript((q) => { try { localStorage.setItem('tt.debug', '1'); localStorage.setItem('tt.quality', q); localStorage.setItem('tt.mute', '1'); localStorage.removeItem('tt.prefs'); } catch {} }, process.env.TT_Q || (S.mobile ? 'medium' : 'high'));
  const p = await ctx.newPage();
  p.on('pageerror', (e) => check(false, `${S.tag} page error: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) console.log('  console:', m.text().slice(0, 200)); });
  await p.goto(B + '/throwdown');
  await p.waitForSelector('[data-test=tt-title]');
  await wait(2200);
  check(await noScroll(p), `${S.tag} title: nothing scrolls`);
  await p.screenshot({ path: `${OUT}/${S.tag}-1-menu.png` });
  await p.click('[data-test=tt-play]');
  await p.waitForSelector('[data-test=tt-select]');
  check(await p.locator('[data-test=tt-tab-mine]').count() === 1, `${S.tag} select: your barn tab shows`);
  check((await p.getAttribute('[data-test=tt-tab-all]', 'aria-selected')) === 'true', `${S.tag} select: opens on All fighters`);
  await p.click('[data-test=tt-tab-mine]');
  check((await p.locator('[data-test=tt-tile]').count()) === 3, `${S.tag} select: three barn bugs`);
  await p.click('[data-test=tt-tab-all]');
  for (let k = 0; k < S.stage; k++) await p.click('[data-test=tt-stage]');
  if (S.all) { await p.click('[data-test=tt-tab-all]'); await p.locator('[data-test=tt-tile]').nth(14).click(); }
  await p.waitForFunction(() => document.querySelectorAll('.tt-thumb-wait').length === 0, null, { timeout: 30000 }).catch(() => check(false, `${S.tag} select: every portrait renders`));
  await wait(800);
  check(await noScroll(p), `${S.tag} select: nothing scrolls`);
  const small = await onScreen(p, '.tt-sel-foot button, .tt-sel-head button', 40);
  check(!small.length, `${S.tag} select: controls on screen and thumb-sized ${small.join(', ')}`);
  await p.screenshot({ path: `${OUT}/${S.tag}-2-select.png` });
  if (S.all) { await p.click('[data-test=tt-tab-mine]'); await p.locator('[data-test=tt-tile]').first().click(); }
  await p.click('[data-test=tt-fight]');
  await p.waitForSelector('[data-test=tt-match]');
  await p.waitForSelector('[data-test=tt-count]', { state: 'detached', timeout: 60000 }); // 3, 2, 1, GO
  if (S.mobile) {
    const pad = await onScreen(p, '.tt-btn', 52);
    check(!pad.length, `${S.tag} match: buttons on screen and big enough ${pad.join(', ')}`);
    check((await p.locator('.tt-btn').count()) === 5, `${S.tag} match: five touch buttons (A, B, Jump, Guard, Grab)`);
    check((await p.locator('[data-test=tt-cstick]').count()) === 1, `${S.tag} match: the C-stick ring is there`);
  }
  check(await noScroll(p), `${S.tag} match: nothing scrolls`);
  await stageLaunch(p, S);
  await wait(110);
  await p.screenshot({ path: `${OUT}/${S.tag}-3-launch.png` });
  if (process.env.PROBE) console.log(S.tag, await p.evaluate(() => { const sc = window.__tt.scene; let objs = 0, tris = 0; sc.scene.traverse((o) => { if (!o.visible || !(o.isMesh || o.isPoints || o.isSprite)) return; objs++; const g = o.geometry; if (o.isMesh && g) { const n = (g.index ? g.index.count : g.attributes.position.count) / 3; tris += o.isInstancedMesh ? n * o.count : n; } }); const r = sc.renderer; return JSON.stringify({ tier: sc.tierName, px: [r.domElement.width, r.domElement.height], objs, tris: Math.round(tris), programs: r.info.programs?.length, textures: r.info.memory.textures }); }));
  const launched = await p.evaluate(() => ({ x: window.__tt?.world.fighters[1].x, pct: window.__tt?.world.fighters[1].pct }));
  await p.evaluate(() => { const t = window.__tt; for (let i = 0; i < 12; i++) { t.step(1); t.scene.frame(1); } });
  await wait(300);
  await p.screenshot({ path: `${OUT}/${S.tag}-3b-trail.png` });
  // let it fly; freeze again on the KO
  await p.evaluate(() => { const t = window.__tt; t.override[0] = { x: 0, y: 0 }; const ko = t.scene.koBlast.bind(t.scene); t.scene.koBlast = (...a) => { ko(...a); t.hold = true; t.koHeld = true; }; t.hold = false; });
  check(launched.pct > 140, `${S.tag} the hit adds damage (${Math.round(launched.pct)} %)`);
  await p.waitForFunction(() => window.__tt?.koHeld, null, { timeout: 30000 }).catch(() => check(false, `${S.tag} KO frame`));
  await p.evaluate(() => { const t = window.__tt; for (let i = 0; i < 6; i++) t.scene.frame(1); });
  await wait(300);
  await p.screenshot({ path: `${OUT}/${S.tag}-3c-ko.png` });
  await p.evaluate(() => { const t = window.__tt; t.hold = false; t.override[0] = { x: 0, y: 0 }; });
  await p.waitForSelector('[data-test=tt-game], [data-test=tt-results]', { timeout: 30000 }).catch(() => check(false, `${S.tag} the launch is a KO and the match ends`));
  await p.waitForSelector('[data-test=tt-results]', { timeout: 15000 });
  await wait(900);
  check(await noScroll(p), `${S.tag} results: nothing scrolls`);
  await p.screenshot({ path: `${OUT}/${S.tag}-4-results.png` });
  // one more stage, mid-launch
  await p.click('[data-test=tt-change]').catch(() => {});
  if (await p.locator('[data-test=tt-select]').count()) {
    for (let k = 0; k < S.extra; k++) await p.click('[data-test=tt-stage]');
    await p.click('[data-test=tt-fight]');
    await p.waitForSelector('[data-test=tt-count]', { state: 'detached', timeout: 60000 });
    await stageLaunch(p, S);
    await wait(150);
    await p.screenshot({ path: `${OUT}/${S.tag}-5-stage-${STAGE_IDS[S.extra]}.png` });
    if (process.env.PROBE) console.log(await p.evaluate(() => { const sc = window.__tt.scene; const out = []; sc.scene.traverse((o) => { if (!o.visible || !(o.isSprite || o.isMesh)) return; const s = new (o.scale.constructor)(); o.getWorldScale(s); const wp = new (o.position.constructor)(); o.getWorldPosition(wp); const d = wp.distanceTo(sc.camera.position); const sz = Math.max(s.x, s.y) * (o.isSprite ? 1 : (o.geometry.boundingSphere?.radius || 1)); if (sz / d > 0.15 && (o.isSprite || o.material.transparent)) out.push([o.type, o.material.type, sz.toFixed(1), wp.x.toFixed(1), wp.y.toFixed(1), wp.z.toFixed(1), o.material.map?.image?.width, o.material.blending, o.material.opacity?.toFixed(2)]); }); return JSON.stringify(out); }));
  } else check(false, `${S.tag} change bugs goes back to select`);
  await ctx.close();
}

const rec = throwdown.record({ id });
check(rec.w >= 1, `the win is tallied (${rec.w}-${rec.l})`);
check(service.store.players[id].bankroll === bank0, 'no money moved');
await browser.close();
shutdown?.(); server.closeAllConnections?.(); server.close(); fs.rmSync(dir, { recursive: true, force: true });
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall ok');
process.exit(fails.length ? 1 : 0);
