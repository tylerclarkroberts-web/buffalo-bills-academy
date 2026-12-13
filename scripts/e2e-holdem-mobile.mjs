// Hold'em on a phone (Playwright WebKit): the felt must fill the room between the table header and the action bar,
// nothing may be left empty below the page, and seats / board / pot / bets must not sit on top of each other.
// Also covers a stale visual viewport: an in-app browser or a link opened from another app can report a short
// visualViewport.height at load and never fire a resize, which used to freeze the whole app (--app-h) at that height.
// Boots a throwaway DEV_LOGIN server. Never touches real data. Does not deploy.
// Usage: npm run build && PLAYWRIGHT_DIR=/path/to/dir-with-node_modules TAG=before|after OUT=/some/dir node scripts/e2e-holdem-mobile.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { riggedDeck } from '../test/helpers.js';

const req = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, 'x.js') : import.meta.url);
const { webkit, devices } = req('playwright-core');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const TAG = process.env.TAG || 'after';
const OUT = process.env.OUT ? path.join(process.env.OUT, TAG) : null;
const PORT = 4500 + Math.floor(Math.random() * 90);
const B = 'http://localhost:' + PORT;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-holdem-mobile-'));
const srv = spawn(process.execPath, ['server/index.js'], {
  cwd: ROOT,
  env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, DEV_LOGIN: '1', SLACK_BOT_TOKEN: '' },
  stdio: ['ignore', 'ignore', 'inherit'],
});
const fails = [];
const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails.push(msg); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// iPhone sizes, plus the shorter area left in an in-app browser or with Safari's bars showing.
const VIEWPORTS = [
  { name: 'i15-390x844', device: 'iPhone 15', w: 390, h: 844 },
  { name: 'i15pro-393x852', device: 'iPhone 15 Pro', w: 393, h: 852 },
  { name: 'promax-430x932', device: 'iPhone 15 Pro Max', w: 430, h: 932 },
  { name: 'se-375x667', device: 'iPhone SE', w: 375, h: 667 },
  { name: 'inapp-390x740', device: 'iPhone 15', w: 390, h: 740 },
  { name: 'inapp-390x664', device: 'iPhone 15', w: 390, h: 664 },
  { name: 'desktop-1280x800', device: null, w: 1280, h: 800 },
];
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);

async function login(name, email) {
  const r = await fetch(B + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email }) });
  const sid = r.headers.get('set-cookie').split(';')[0].split('=')[1];
  const cookie = 'bba_sid=' + sid;
  const av = await fetch(B + '/api/me/avatar', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ kind: 'gen', seed: name }) });
  if (!av.ok) throw new Error('avatar ' + av.status);
  return { sid, cookie, name };
}
const call = async (u, m, url, b) => {
  const r = await fetch(B + '/api' + url, { method: m, headers: { 'content-type': 'application/json', cookie: u.cookie }, body: b ? JSON.stringify(b) : undefined });
  const text = await r.text();
  let data; try { data = JSON.parse(text); } catch { throw new Error(url + ' ' + r.status + ' ' + text.slice(0, 200)); }
  if (!r.ok) throw new Error(url + ' ' + r.status + ' ' + text.slice(0, 200));
  return data;
};

// Four players, Tyler on the button side with A♠ 10♣, flop J♦ 5♥ Q♣; Joe and Chris fold, Korn bets 40 and it is Tyler's turn.
async function setupTable() {
  const tyler = await login('Tyler', 'tyler.hm@example.com');
  const joe = await login('Joe', 'joe.hm@example.com');
  const korn = await login('Korn', 'korn.hm@example.com');
  const chris = await login('Christopher', 'chris.hm@example.com');
  const users = [tyler, joe, korn, chris];
  const created = await call(tyler, 'POST', '/tables', { name: 'Neon Room', settings: { buyIn: 200, smallBlind: 5, bigBlind: 10, nextHandDelaySeconds: 60, turnSeconds: 86400 } });
  const code = created.code;
  for (const u of [joe, korn, chris]) await call(u, 'POST', '/tables/' + code + '/join');
  // button seat 0 (Tyler): SB Joe, BB Korn, then Chris, Tyler. Deal order: Joe, Korn, Chris, Tyler, Joe, Korn, Chris, Tyler.
  const deck = riggedDeck(['7c', '8d', '9c', 'As', '2d', '3h', '4s', 'Tc'], ['Jd', '5h', 'Qc', '2c', '3c']);
  await call(tyler, 'POST', '/dev/holdem-rig', { code, deck });
  await call(tyler, 'POST', '/tables/' + code + '/start');
  const view = (u) => call(u, 'GET', '/tables/' + code);
  const act = async (u, type, amount) => { const v = await view(u); return call(u, 'POST', '/tables/' + code + '/action', { type, handNumber: v.hand.number, ...(amount ? { amount } : {}) }); };
  const byName = (n) => users.find((u) => u.name === n);
  // everyone limps to the flop (Tyler last)
  for (let i = 0; i < 12; i++) {
    const v = await view(tyler);
    if (v.hand.street !== 'preflop') break;
    const actor = byName(v.seats[v.hand.toAct].name);
    if (v.seats[v.hand.toAct].name === 'Tyler') { if (v.hand.street === 'preflop') await act(tyler, 'call'); continue; }
    const need = v.hand.currentBet - v.seats[v.hand.toAct].bet;
    await act(actor, need > 0 ? 'call' : 'check');
  }
  let v = await view(tyler);
  if (v.hand.street !== 'flop') throw new Error('not on the flop: ' + v.hand.street + ' toAct ' + v.hand.toAct);
  // flop: first to act bets 40 if it is not Tyler; others fold; stop when it is Tyler's turn
  let bet = false;
  for (let i = 0; i < 8; i++) {
    v = await view(tyler);
    const seat = v.hand.toAct; const name = v.seats[seat].name;
    if (name === 'Tyler') break;
    const u = byName(name);
    if (!bet) { await act(u, 'raise', 40); bet = true; } else if (name === 'Joe' || name === 'Christopher') await act(u, 'fold'); else await act(u, 'call');
  }
  v = await view(tyler);
  return { code, users, tyler, state: { street: v.hand.street, toAct: v.seats[v.hand.toAct]?.name, board: v.hand.board, pot: v.hand.pot, mine: v.seats[v.me.seat].cards } };
}

const HIDE = '[data-test="fawn"], .fn, .fn-card, .fn-stage { display: none !important; }';
async function openPage(browser, vp, me, stale) {
  const base = vp.device ? devices[vp.device] : {};
  const ctx = await browser.newContext({ ...base, viewport: { width: vp.w, height: vp.h }, ...(vp.device ? {} : { isMobile: false, hasTouch: false, deviceScaleFactor: 1 }), reducedMotion: 'reduce' });
  await ctx.addCookies([{ name: 'bba_sid', value: me.sid, url: B }]);
  await ctx.addInitScript(({ css, stale }) => {
    const add = () => { if (document.getElementById('e2e-nofaun')) return; const st = document.createElement('style'); st.id = 'e2e-nofaun'; st.textContent = css; const host = document.head || document.documentElement; if (host) host.appendChild(st); };
    add(); document.addEventListener('DOMContentLoaded', add);
    if (stale && window.visualViewport) {
      // an in-app browser / app-switch: visualViewport.height is short at load and fixes itself later without any resize event
      const real = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(window.visualViewport), 'height').get;
      const t0 = performance.now();
      Object.defineProperty(window.visualViewport, 'height', { configurable: true, get() { const h = real.call(this); return stale.forever || performance.now() - t0 < stale.ms ? Math.round(h * stale.frac) : h; } });
    }
  }, { css: HIDE, stale: stale || null });
  const p = await ctx.newPage();
  p.errs = [];
  p.on('pageerror', (e) => p.errs.push(e.message || String(e)));
  return { ctx, p };
}
async function skipGate(p) {
  try {
    const skip = p.getByRole('button', { name: 'Skip for now' });
    await skip.waitFor({ state: 'visible', timeout: 2500 });
    await skip.click();
    await p.waitForURL((u) => !String(u).includes('/welcome'), { timeout: 8000 });
  } catch { /* past the gate */ }
}
async function dismiss(p) {
  for (const sel of ['[data-test=sd-skip]', '.fo-decline', '[data-test=fawn-no]']) {
    const l = p.locator(sel);
    if (await l.count()) { try { await l.first().click({ timeout: 600, force: true }); } catch { /* */ } }
  }
}

// Everything geometric, measured in the page. Rects in CSS px.
const MEASURE = () => {
  const R = (el) => { const r = el.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; };
  const vis = (el) => { const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 1 && r.height > 1 && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.05; };
  const vh = window.innerHeight, vw = window.innerWidth;
  const app = document.querySelector('.app');
  const box = document.querySelector('.felt-box');
  // lowest visible thing inside the app frame
  let low = 0;
  for (const el of app ? app.querySelectorAll('*') : []) { if (!vis(el)) continue; const r = el.getBoundingClientRect(); if (r.bottom <= vh + 1) low = Math.max(low, r.bottom); }
  const named = {
    plates: [...document.querySelectorAll('.felt-box .seat:not(.empty) .seat-plate')].filter(vis).map((e) => ({ n: e.textContent.trim().slice(0, 14), ...R(e) })),
    cards: [...document.querySelectorAll('.felt-box .board > *')].filter(vis).map((e) => ({ n: 'board', ...R(e) })),
    pot: [...document.querySelectorAll('.felt-box .pot')].filter(vis).map((e) => ({ n: 'pot', ...R(e) })),
    bets: [...document.querySelectorAll('.felt-box .bet')].filter(vis).map((e) => ({ n: 'bet' + e.dataset.seat, ...R(e) })),
  };
  const turn = document.querySelector('.turnbar, .tp-bottom .banner, .tp-bottom .bar');
  return {
    vh, vw,
    appH: app ? R(app).h : 0, appB: app ? R(app).b : 0,
    appHVar: document.documentElement.style.getPropertyValue('--app-h'),
    vvH: window.visualViewport ? window.visualViewport.height : null,
    felt: box ? R(box) : null,
    low, empty: vh - low,
    scroll: document.documentElement.scrollHeight - vh,
    named,
    turn: turn ? R(turn) : null,
  };
};
const hit = (a, b, pad = 0) => a.l < b.r - pad && b.l < a.r - pad && a.t < b.b - pad && b.t < a.b - pad;
function overlaps(m) {
  const out = [];
  const { plates, cards, pot, bets } = m.named;
  for (let i = 0; i < plates.length; i++) for (let j = i + 1; j < plates.length; j++) if (hit(plates[i], plates[j], 1)) out.push('plate ' + plates[i].n + ' x plate ' + plates[j].n);
  const board = cards.length ? { l: Math.min(...cards.map((c) => c.l)), t: Math.min(...cards.map((c) => c.t)), r: Math.max(...cards.map((c) => c.r)), b: Math.max(...cards.map((c) => c.b)) } : null;
  if (board) for (const p of plates) if (hit(board, p, 1)) out.push('board x plate ' + p.n);
  for (const q of pot) { if (board && hit(board, q, 1)) out.push('pot x board'); for (const p of plates) if (hit(q, p, 1)) out.push('pot x plate ' + p.n); if (m.turn && hit(q, m.turn, 1)) out.push('pot x turn bar'); }
  for (const b of bets) { for (const p of plates) if (hit(b, p, 1)) out.push(b.n + ' x plate ' + p.n); if (board && hit(board, b, 1)) out.push(b.n + ' x board'); for (const q of pot) if (hit(q, b, 1)) out.push(b.n + ' x pot'); }
  return out;
}
const f1 = (x) => Math.round(x * 10) / 10;

async function main() {
  for (let i = 0; i < 80; i++) { try { await fetch(B + '/api/health'); break; } catch { await sleep(100); } }
  if (OUT) fs.mkdirSync(OUT, { recursive: true });
  const { code, tyler, state } = await setupTable();
  console.log('table', code, JSON.stringify(state));
  check(state.street === 'flop' && state.toAct === 'Tyler' && state.board.join(' ') === 'Jd 5h Qc', 'rigged: 4 players on the flop J♦ 5♥ Q♣, Tyler to act facing a bet');
  let browser = null;
  const SCEN = [
    { key: 'deep', label: 'deep link' },
    { key: 'inapp', label: 'in-app navigation' },
    { key: 'stale', label: 'stale visualViewport (short for 2s, no resize)', stale: { frac: 0.6, ms: 2000 } },
    { key: 'staleforever', label: 'stale visualViewport (short forever)', stale: { frac: 0.6, forever: true } },
  ];
  for (const vp of VIEWPORTS) {
    if (ONLY.length && !ONLY.some((o) => vp.name.includes(o))) continue;
    if (browser) await browser.close().catch(() => {});
    browser = await webkit.launch(); // a fresh WebKit per viewport keeps a long run from tipping it over
    for (const sc of SCEN) {
      if (!vp.device && sc.key !== 'deep') continue; // desktop is a regression check only: no visualViewport games, and the lobby page is not what this is about
      const { ctx, p } = await openPage(browser, vp, tyler, sc.stale);
      const tag = vp.name + ' / ' + sc.label;
      try {
        if (sc.key === 'inapp') {
          await p.goto(B + '/', { waitUntil: 'domcontentloaded' }); await skipGate(p); await dismiss(p);
          await p.evaluate((c) => { history.pushState({}, '', '/t/' + c); window.dispatchEvent(new PopStateEvent('popstate')); }, code);
        } else {
          await p.goto(B + '/t/' + code, { waitUntil: 'domcontentloaded' }); await skipGate(p);
          if (!p.url().includes('/t/' + code)) await p.goto(B + '/t/' + code, { waitUntil: 'domcontentloaded' });
        }
        await p.waitForSelector('.felt-box .seat', { timeout: 15000 });
        await p.waitForSelector('.felt-box .board > *', { timeout: 8000 });
        await dismiss(p);
        await sleep(sc.stale && !sc.stale.forever ? 3200 : 900); // fixes itself after 2s in the stale-for-2s case
        await dismiss(p);
        const m = await p.evaluate(MEASURE);
        const tall = !!vp.device;
        const frac = m.felt.h / m.vh;
        const ov = overlaps(m);
        console.log('   ' + tag + ': vh ' + m.vh + ' appH ' + f1(m.appH) + ' --app-h "' + m.appHVar + '" vv ' + f1(m.vvH) + ' | felt ' + f1(m.felt.w) + 'x' + f1(m.felt.h) + ' (' + f1(frac) + ' of vh) | empty below ' + f1(m.empty) + ' | scroll ' + f1(m.scroll) + ' | overlaps ' + (ov.length ? ov.join('; ') : 'none'));
        if (OUT) await p.screenshot({ path: path.join(OUT, vp.name + '--' + sc.key + '.png') });
        check(Math.abs(m.appB - m.vh) <= 2, tag + ': the app frame reaches the bottom of the screen (' + f1(m.appB) + ' of ' + m.vh + ')');
        check(m.empty <= 14, tag + ': no empty band under the page (' + f1(m.empty) + 'px)');
        check(m.scroll <= 2, tag + ': the page does not scroll (' + f1(m.scroll) + ')');
        check(m.felt.h >= (tall ? Math.min(0.34 * m.vh, 230) : 300), tag + ': the felt is a sane height (' + f1(m.felt.h) + 'px, ' + f1(frac) + ' of the screen)');
        check(ov.length === 0, tag + ': nothing on the felt overlaps' + (ov.length ? ' (' + ov.join('; ') + ')' : ''));
        check(!p.errs.length, tag + ': no page errors' + (p.errs.length ? ' (' + p.errs.join('; ') + ')' : ''));
      } catch (e) {
        check(false, tag + ': ' + (e.message || e).toString().split('\n')[0]);
        if (OUT) { try { await p.screenshot({ path: path.join(OUT, vp.name + '--' + sc.key + '--ERR.png') }); } catch { /* */ } }
      }
      await ctx.close();
    }
  }
  // the page is resized live (rotation, Safari bars sliding in/out, keyboard): the felt follows
  {
    const vp = { device: 'iPhone 15', w: 390, h: 844 };
    if (browser) await browser.close().catch(() => {});
    browser = await webkit.launch();
    const { ctx, p } = await openPage(browser, vp, tyler, null);
    await p.goto(B + '/t/' + code, { waitUntil: 'domcontentloaded' }); await skipGate(p);
    await p.waitForSelector('.felt-box .board > *', { timeout: 15000 }); await dismiss(p);
    for (const h of [664, 844, 740]) {
      await p.setViewportSize({ width: 390, height: h }); await sleep(700);
      const m = await p.evaluate(MEASURE);
      check(Math.abs(m.appB - m.vh) <= 2 && m.empty <= 14 && m.felt.h >= 0.34 * m.vh - 1, 'live resize to 390x' + h + ': app ' + f1(m.appB) + ', empty ' + f1(m.empty) + ', felt ' + f1(m.felt.h));
      check(overlaps(m).length === 0, 'live resize to 390x' + h + ': nothing overlaps (' + overlaps(m).join('; ') + ')');
    }
    await ctx.close();
  }
  // the on-screen keyboard: only while a text field has focus may the app follow the (shorter) visual viewport
  {
    if (browser) await browser.close().catch(() => {});
    browser = await webkit.launch();
    const { ctx, p } = await openPage(browser, { device: 'iPhone 15', w: 390, h: 844 }, tyler, { frac: 0.6, forever: true });
    await p.goto(B + '/t/' + code, { waitUntil: 'domcontentloaded' }); await skipGate(p);
    await p.waitForSelector('.felt-box .board > *', { timeout: 15000 }); await dismiss(p); await sleep(600);
    const idle = await p.evaluate(MEASURE);
    check(Math.abs(idle.appH - idle.vh) <= 2, 'keyboard closed: the app ignores a short visual viewport (app ' + f1(idle.appH) + ' of ' + idle.vh + ', vv ' + f1(idle.vvH) + ')');
    await p.evaluate(() => { const i = document.createElement('input'); i.id = 'e2e-kb'; i.type = 'text'; i.style.cssText = 'position:fixed;left:0;top:0;width:10px;height:10px;opacity:0'; document.body.appendChild(i); i.focus(); });
    await sleep(300);
    const kb = await p.evaluate(MEASURE);
    check(Math.abs(kb.appH - kb.vvH) <= 2 && kb.appH < kb.vh - 100, 'keyboard open (text field focused): the app shrinks to the visible area (app ' + f1(kb.appH) + ', vv ' + f1(kb.vvH) + ')');
    await p.evaluate(() => document.getElementById('e2e-kb').blur());
    await sleep(400);
    const back = await p.evaluate(MEASURE);
    check(Math.abs(back.appH - back.vh) <= 2, 'keyboard closed again: the app is full height (app ' + f1(back.appH) + ' of ' + back.vh + ')');
    await ctx.close();
  }
  await browser.close().catch(() => {});
}
try { await main(); } catch (e) { console.error(e); fails.push(String(e?.message || e)); }
finally { srv.kill('SIGKILL'); try { fs.rmSync(dir, { recursive: true, force: true }); } catch { /* */ } }
if (fails.length) { console.error('FAILED (' + fails.length + ')'); for (const f of fails) console.error(' - ' + f); process.exit(1); }
console.log('ALL OK');
