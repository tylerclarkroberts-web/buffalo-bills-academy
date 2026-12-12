// Blackjack on iPhone Safari (Playwright WebKit): every state fits one portrait screen, nothing overflows,
// nothing overlaps, every control is reachable and tappable. Desktop is checked for regressions too.
// Player-facing tables with Guntrad dealing (his private art is not needed; the e2e never commits shots).
// Usage: npm run build && PLAYWRIGHT_DIR=/path/to/dir-with-node_modules TAG=before|after OUT=/workspace/bba-bj-mobile/shots node scripts/e2e-blackjack-mobile.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { freshDeck } from '../server/blackjack/rules.js';

const req = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, 'x.js') : import.meta.url);
const { webkit, devices } = req('playwright-core');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const TAG = process.env.TAG || 'after';
const OUT = path.join(process.env.OUT || path.join(ROOT, 'shots'), TAG);
const PORT = 4400 + Math.floor(Math.random() * 90);
const B = 'http://localhost:' + PORT;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-bj-mobile-'));
const srv = spawn(process.execPath, ['server/index.js'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, DEV_LOGIN: '1', SLACK_BOT_TOKEN: '', BJ_TICK_MS: '50', SHOP_TEST_CASH: '1' },
  stdio: ['ignore', 'ignore', 'inherit'],
});
const fails = [];
const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails.push(msg); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rig = (p1, up, p2, hole, extra = []) => {
  const used = new Set([p1, up, p2, hole, ...extra]);
  return [...freshDeck().filter((c) => !used.has(c)), ...extra.slice().reverse(), hole, p2, up, p1];
};

// iPhone Safari: full screen, and the shorter area left once Safari's address bar and toolbar are showing.
const VIEWPORTS = [
  { name: 'se-375x667', device: 'iPhone SE', w: 375, h: 667, mobile: true },
  { name: 'se-safari-375x553', device: 'iPhone SE', w: 375, h: 553, mobile: true },
  { name: 'i15-390x844', device: 'iPhone 15', w: 390, h: 844, mobile: true },
  { name: 'i15-safari-390x664', device: 'iPhone 15', w: 390, h: 664, mobile: true },
  { name: 'promax-430x932', device: 'iPhone 15 Pro Max', w: 430, h: 932, mobile: true },
  { name: 'desktop-1280x800', device: null, w: 1280, h: 800, mobile: false },
];
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);

async function login(name, email) {
  const r = await fetch(B + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  return { name, cookie, sid: cookie.split('=')[1] };
}
async function api(me, method, p, body) {
  const r = await fetch(B + '/api' + p, { method, headers: { 'content-type': 'application/json', cookie: me.cookie }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  if (!r.ok) throw new Error(method + ' ' + p + ' ' + r.status + ' ' + text);
  return data;
}
const view = (me, code) => api(me, 'GET', '/bj/tables/' + code);
async function until(fn, ms = 12000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const x = await fn(); if (x) return x; await wait(120); }
  return null;
}

async function openPage(browser, vp, me) {
  const base = vp.device ? devices[vp.device] : {};
  const ctx = await browser.newContext({ ...base, viewport: { width: vp.w, height: vp.h }, ...(vp.mobile ? {} : { isMobile: false, hasTouch: false, deviceScaleFactor: 1 }), reducedMotion: 'reduce' });
  await ctx.addCookies([{ name: 'bba_sid', value: me.sid, url: B }]);
  // the wandering faun is a random overlay unrelated to the table; keep it out of the geometry checks
  await ctx.addInitScript(() => { const css = '[data-test="fawn"], .fn, .fn-card, .fn-stage { display: none !important; }'; const add = () => { if (document.getElementById('e2e-nofaun')) return; const st = document.createElement('style'); st.id = 'e2e-nofaun'; st.textContent = css; (document.head || document.documentElement).appendChild(st); }; add(); document.addEventListener('DOMContentLoaded', add); });
  const p = await ctx.newPage();
  return { ctx, p };
}
async function skipGate(p) {
  try {
    const skip = p.getByRole('button', { name: 'Skip for now' });
    await skip.waitFor({ state: 'visible', timeout: 3000 });
    await skip.click();
    await p.waitForURL((u) => !String(u).includes('/welcome'), { timeout: 8000 });
  } catch { /* past the gate */ }
}
async function shooFaun(p) {
  try {
    const no = p.locator('[data-test=fawn-no]');
    await no.waitFor({ state: 'visible', timeout: 1500 });
    await no.click({ force: true });
    await p.locator('[data-test=fawn]').waitFor({ state: 'hidden', timeout: 4000 });
  } catch { /* gone */ }
}

// Everything the player can tap or read must sit inside the visible screen, and no two controls may overlap.
async function audit(p, label, vp, { controls = true } = {}) {
  const m = await p.evaluate(() => {
    const de = document.documentElement; const se = document.scrollingElement || de;
    const vw = window.innerWidth, vh = window.innerHeight;
    const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none' && cs.opacity !== '0'; };
    const name = (el) => el.getAttribute('data-test') || el.textContent.trim().slice(0, 14) || el.className.toString().slice(0, 20);
    const rect = (el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
    const felt = document.querySelector('.bj-felt, .bj-lobby');
    const inScroller = (e) => { const sb = e.closest('.bj-secbody'); return !!sb && /auto|scroll/.test(getComputedStyle(sb).overflowY); }; // setup tabs may scroll inside their own box
    const btns = [...document.querySelectorAll('.bj-felt button, .bj-felt input, .bj-lobby button, .bj-lobby input, .topbar a, .topbar button')].filter((e) => vis(e) && !e.closest('[hidden]') && !e.classList.contains('bj-ghosted') && !e.closest('.bj-ghosted') && !inScroller(e));
    const offscreen = btns.filter((e) => { const r = e.getBoundingClientRect(); return r.left < -0.5 || r.top < -0.5 || r.right > vw + 0.5 || r.bottom > vh + 0.5; }).map((e) => name(e) + ' ' + JSON.stringify(Object.fromEntries(Object.entries(rect(e)).map(([k, v]) => [k, Math.round(v)]))));
    const zoomInputs = [...document.querySelectorAll('input, textarea, select')].filter(vis).filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16 && !['checkbox', 'radio', 'range', 'button'].includes(e.type)).map((e) => name(e) + ' ' + getComputedStyle(e).fontSize);
    const tiny = btns.filter((e) => e.tagName === 'BUTTON' && !e.closest('.bj-pop')).filter((e) => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height) < 28; }).map((e) => name(e) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
    const ov = [];
    for (let i = 0; i < btns.length; i++) for (let j = i + 1; j < btns.length; j++) {
      const a = btns[i], b = btns[j]; if (a.contains(b) || b.contains(a)) continue;
      const x = a.getBoundingClientRect(), y = b.getBoundingClientRect();
      const w = Math.min(x.right, y.right) - Math.max(x.left, y.left), h = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
      if (w > 2 && h > 2) ov.push(name(a) + ' x ' + name(b));
    }
    // a button whose centre is covered by something that is not the button (a card, a seat, an overlay) cannot be tapped
    const covered = btns.filter((e) => { const r = e.getBoundingClientRect(); const cx = Math.min(vw - 1, Math.max(1, r.left + r.width / 2)), cy = Math.min(vh - 1, Math.max(1, r.top + r.height / 2)); const t = document.elementFromPoint(cx, cy); return t && !(e === t || e.contains(t) || t.contains(e)); }).map((e) => name(e));
    const hands = [...document.querySelectorAll('[data-test=bj-hand], [data-test=bj-cards]')].filter(vis);
    const bar = document.querySelector('[data-test=bj-bar]');
    const barR = bar && vis(bar) ? bar.getBoundingClientRect() : null;
    const cardsOverBar = barR ? hands.filter((h) => { const r = h.getBoundingClientRect(); return r.bottom > barR.top + 2 && r.top < barR.bottom - 2 && r.right > barR.left && r.left < barR.right; }).length : 0;
    const clippedCards = hands.filter((h) => { const r = h.getBoundingClientRect(); return r.left < -0.5 || r.right > vw + 0.5 || r.top < -0.5 || r.bottom > vh + 0.5; }).length;
    const textClip = [...document.querySelectorAll('.bj-felt button, .bj-felt .bj-status, .bj-lobby button')].filter(vis).filter((e) => e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== 'visible' && getComputedStyle(e).textOverflow !== 'ellipsis').map((e) => name(e));
    return {
      hOverflow: se.scrollWidth - vw, vOverflow: se.scrollHeight - vh, bodyScroll: window.scrollY,
      feltOverflow: felt ? { sw: felt.scrollWidth - felt.clientWidth, sh: felt.scrollHeight - felt.clientHeight } : null,
      feltBottom: felt ? Math.round(felt.getBoundingClientRect().bottom) : null, vh,
      offscreen, zoomInputs, tiny, ov, covered, cardsOverBar, clippedCards, textClip,
      barH: barR ? Math.round(barR.height) : 0, arenaH: Math.round(document.querySelector('[data-test=bj-arena]')?.getBoundingClientRect().height || 0),
    };
  });
  const tag = vp.name + ' ' + label;
  check(m.hOverflow <= 1, tag + ': no horizontal overflow (' + m.hOverflow + ')');
  check(m.vOverflow <= 1 && m.bodyScroll === 0, tag + ': page does not scroll (over ' + m.vOverflow + ', scrollY ' + m.bodyScroll + ')');
  if (m.feltOverflow) check(m.feltOverflow.sw <= 1 && m.feltOverflow.sh <= 1, tag + ': table card has no clipped content (' + JSON.stringify(m.feltOverflow) + ')');
  if (controls) {
    check(m.offscreen.length === 0, tag + ': every button/input is fully on screen' + (m.offscreen.length ? ' -> ' + m.offscreen.join(' | ') : ''));
    check(m.ov.length === 0, tag + ': no controls overlap' + (m.ov.length ? ' -> ' + m.ov.join(' | ') : ''));
    check(m.covered.length === 0, tag + ': no control is covered by something else' + (m.covered.length ? ' -> ' + m.covered.join(', ') : ''));
    check(m.cardsOverBar === 0, tag + ': hands/cards stay above the action bar');
    check(m.clippedCards === 0, tag + ': no hand or card strip is cut off');
    if (vp.mobile) check(m.zoomInputs.length === 0, tag + ': inputs are 16px+ so iOS Safari does not zoom' + (m.zoomInputs.length ? ' -> ' + m.zoomInputs.join(', ') : ''));
    if (vp.mobile) check(m.tiny.length === 0, tag + ': no tiny buttons (<28px)' + (m.tiny.length ? ' -> ' + m.tiny.join(', ') : ''));
  }
  return m;
}
const shot = async (p, vp, label) => { fs.mkdirSync(OUT, { recursive: true }); await p.screenshot({ path: path.join(OUT, vp.name + '--' + label + '.png') }); };

async function setupTable(host, ann, { bots = 0, minBet = 5 } = {}) {
  const table = await api(ann, 'POST', '/bj/tables', { name: 'Mobile ' + Math.random().toString(36).slice(2, 5), settings: { house: 'guntrad', buyIn: 500, minBet, maxBetX: 50, bots, turnSec: 86400 } });
  await api(ann, 'POST', '/bj/tables/' + table.code + '/start');
  return table;
}
async function goTable(p, code) {
  await p.goto(B + '/bj/' + code);
  await skipGate(p);
  await p.addStyleTag({ content: '[data-test="fawn"], .fn, .fn-card, .fn-stage { display: none !important; }' });
  await shooFaun(p);
  await p.waitForSelector('[data-test=bj-table]', { timeout: 15000 });
  await shooFaun(p);
}
const clickTest = async (p, id) => { const el = p.locator('[data-test=' + id + ']'); await el.waitFor({ state: 'visible', timeout: 8000 }); await el.click(); };

async function runViewport(browser, vp, people) {
  const { host, ann } = people;
  const { ctx, p } = await openPage(browser, vp, ann);
  try {
    // 1. lobby (pick a table / start one)
    await p.goto(B + '/bj'); await skipGate(p); await p.addStyleTag({ content: '[data-test="fawn"], .fn, .fn-card, .fn-stage { display: none !important; }' }); await shooFaun(p);
    await p.waitForSelector('[data-test=bj-lobby], [data-test=bj-setup], [data-test=bj-tables]', { timeout: 12000 });
    await shooFaun(p); await wait(300);
    await shot(p, vp, '1-lobby'); await audit(p, 'lobby', vp);
    for (const tabId of ['bj-sec-house', 'bj-sec-rules', 'bj-sec-royal', 'bj-sec-money']) {
      const tab = p.locator('[data-test=' + tabId + ']');
      if (await tab.count()) { await shooFaun(p); await tab.first().click(); await wait(250); await shot(p, vp, '1-lobby-' + tabId.replace('bj-sec-', '')); await audit(p, 'lobby ' + tabId, vp); }
    }

    // 2. betting, with three bots around the oval so seats are crowded
    const t1 = await setupTable(host, ann, { bots: 3 });
    await goTable(p, t1.code);
    await p.waitForSelector('[data-test=bj-betting]', { timeout: 12000 });
    await wait(300);
    await shot(p, vp, '2-betting'); await audit(p, 'betting', vp);
    const bi = p.locator('[data-test=bj-bet-input]');
    if (await bi.count()) { await bi.tap?.().catch(() => {}); }
    await clickTest(p, 'bj-chip-5');
    await shot(p, vp, '2-betting-chip'); await audit(p, 'betting after chip', vp);
    await api(ann, 'POST', '/bj/tables/' + t1.code + '/close').catch(() => {});

    // 3. active hand (rigged 8-8 v 6 so Hit/Stand/Double/Split are all live), one seat only
    const t2 = await setupTable(host, ann, { bots: 0 });
    await api(ann, 'POST', '/dev/bj-rig', { code: t2.code, deck: rig('8h', '6c', '8d', 'Ts', ['2h', '2d', '3h', '3d', '4h', '4d', 'As', 'Ac']) });
    await goTable(p, t2.code);
    await p.waitForSelector('[data-test=bj-betting]', { timeout: 12000 });
    await clickTest(p, 'bj-deal');
    await p.waitForSelector('[data-test=bj-hit]', { timeout: 15000 });
    await wait(500);
    await shot(p, vp, '3-play'); await audit(p, 'play (8-8 v 6)', vp);
    for (const id of ['bj-hit', 'bj-stand', 'bj-double', 'bj-split']) {
      const b = await p.locator('[data-test=' + id + ']').boundingBox();
      check(!!b && b.height >= 44 && b.width >= 44, vp.name + ' ' + id + ' is a 44px target (' + (b ? Math.round(b.width) + 'x' + Math.round(b.height) : 'missing') + ')');
    }

    // 4. split + five-plus cards in a hand
    await clickTest(p, 'bj-split');
    await until(async () => (await p.locator('[data-test=bj-hand]').count()) >= 2);
    await wait(500);
    await shot(p, vp, '4-split'); await audit(p, 'split', vp);
    for (let i = 0; i < 6; i++) {
      const v = await view(ann, t2.code);
      const mine = v.round?.hands?.find((h) => h.seat === v.mySeat && !h.done);
      if (!mine || (mine.cards || []).length >= 5 || v.round.phase !== 'play') break;
      if (!(await p.locator('[data-test=bj-hit]').isEnabled().catch(() => false))) { await wait(300); continue; }
      await clickTest(p, 'bj-hit'); await wait(450);
    }
    await wait(500);
    await shot(p, vp, '4-many-cards'); await audit(p, 'five cards', vp);

    // 5. finish the round: results, payouts, next bet bar
    for (let i = 0; i < 14; i++) {
      const v = await view(ann, t2.code);
      if (v.round?.phase !== 'play') break;
      const st = p.locator('[data-test=bj-stand]');
      if (await st.isVisible().catch(() => false) && await st.isEnabled().catch(() => false)) await st.click().catch(() => {});
      await wait(350);
    }
    await until(async () => (await p.locator('.bj-stamp').count()) > 0, 15000);
    await wait(500);
    await shot(p, vp, '5-result'); await audit(p, 'result', vp);
    await until(async () => (await p.locator('[data-test=bj-betting]').count()) > 0, 15000);
    await wait(400);
    await shot(p, vp, '5-rebet'); await audit(p, 'rebet', vp);
    await api(ann, 'POST', '/bj/tables/' + t2.code + '/close').catch(() => {});

    // 6. open overlays that sit on the felt (rules)
    const t3 = await setupTable(host, ann, { bots: 2 });
    await goTable(p, t3.code);
    await p.waitForSelector('[data-test=bj-betting]', { timeout: 12000 });
    await clickTest(p, 'bj-rules'); await wait(300);
    await shot(p, vp, '6-rules'); await audit(p, 'rules overlay', vp, { controls: false });
    await api(ann, 'POST', '/bj/tables/' + t3.code + '/close').catch(() => {});
  } catch (e) { await shot(p, vp, 'crash').catch(() => {}); throw e; } finally { await ctx.close(); }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await until(async () => fetch(B + '/api/health').then((r) => r.ok).catch(() => false), 20000);
  const host = await login('Host', 'host-bjm@test');
  await api(host, 'POST', '/dev/cash', { to: 50000 });
  const browser = await webkit.launch({ headless: true });
  try {
    for (const vp of VIEWPORTS) {
      if (ONLY.length && !ONLY.includes(vp.name)) continue;
      const ann = await login('Ann ' + vp.name, 'ann-' + vp.name + '@bjm.test');
      await api(ann, 'POST', '/dev/cash', { to: 5000 });
      console.log('--- ' + vp.name);
      try { await runViewport(browser, vp, { host, ann }); }
      catch (e) { check(false, vp.name + ': scenario crashed: ' + String(e.message).split('\n')[0]); }
    }
  } finally { await browser.close(); try { srv.kill('SIGTERM'); } catch { /* */ } }
  if (fails.length) { console.error('\nBJ MOBILE FAILS (' + fails.length + ')'); process.exit(1); }
  console.log('\nBJ MOBILE OK', TAG, OUT);
  process.exit(0);
})().catch((err) => { console.error(err); try { srv.kill('SIGTERM'); } catch { /* */ } process.exit(1); });
