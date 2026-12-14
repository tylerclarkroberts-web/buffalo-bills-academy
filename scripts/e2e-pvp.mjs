// Real browsers in the same daily mine. Boots a throwaway server with the PvP test hook
// (greenhorn rules and the clock-in grace off), clocks everyone in, walks them to the same tunnel by the server's
// own speed rules, and checks: you can see the other miner, the ASSASSINATE prompt shows behind an unaware miner,
// meeting face to face lets both players pick equal teams and accept a challenge, the battle plays out, and the loser gets the
// receipt. The winner can ambush again, using touch and keyboard across two encounters.
// npm run build && PLAYWRIGHT_DIR=... OUT=dir node scripts/e2e-pvp.mjs
import { once } from 'node:events';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createRequire } from 'node:module';
import { createApp } from '../server/app.js';

const req = createRequire(process.env.PLAYWRIGHT_DIR ? path.join(process.env.PLAYWRIGHT_DIR, 'x.js') : import.meta.url);
const { chromium } = req('playwright-core');
const OUT = process.env.OUT;
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-pvp-'));
const staticDir = process.env.STATIC_DIR || path.join(dir, 'dist');
if (!process.env.STATIC_DIR) fs.symlinkSync(path.resolve(import.meta.dirname, '../dist'), staticDir, 'junction');
// This day's mine has a straight, wild-free tunnel four tiles east of the elevator.
const now = () => Date.UTC(2026, 10, 8, 18) + Math.floor(performance.now());
const { app, service, shutdown } = createApp({ dataDir: dir, staticDir, now, devLogin: true, env: { PVP_TEST: '1', PVP_TEST_GRACE_MS: '0' } });
const srv = app.listen(0, '127.0.0.1');
await once(srv, 'listening');
const B = `http://127.0.0.1:${srv.address().port}`;
const fails = []; const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails.push(msg); };
const shot = async (p, name) => { if (OUT) { fs.mkdirSync(OUT, { recursive: true }); await p.screenshot({ path: path.join(OUT, `${name}.png`) }); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function login(name, email) {
  const r = await fetch(B + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email }) });
  const cookie = r.headers.get('set-cookie').split(';')[0];
  const { id } = await r.json();
  const avatar = await fetch(B + '/api/me/avatar', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ kind: 'gen', seed: name }) });
  if (!avatar.ok) throw new Error('Could not create the test miner avatar');
  return { name, id, sid: cookie.split('=')[1] };
}
async function open(browser, me, vp) {
  const ctx = await browser.newContext({ viewport: { width: vp.w, height: vp.h }, isMobile: !!vp.m, hasTouch: !!vp.m });
  await ctx.addCookies([{ name: 'bba_sid', value: me.sid, url: B }]);
  const p = await ctx.newPage(); p.minerId = me.id; p.errs = []; p.on('pageerror', (e) => p.errs.push(e.message));
  await p.goto(`${B}/mines`);
  await p.click('text=[ CLOCK IN ]'); await p.waitForSelector('.m-canvas'); await p.waitForFunction(() => !!window.__acidMine);
  await p.waitForTimeout(600); return p;
}
const east = -Math.PI / 2;
async function walk(p, toX) {
  const xOf = () => service.pvp.presence.get(p.minerId)?.x ?? 1;
  for (let attempt = 0; attempt < 3; attempt++) {
    const from = xOf(), steps = Math.max(1, Math.ceil(Math.abs(toX - from) / .25));
    for (let i = 1; i <= steps; i++) {
      await p.evaluate(([x, yaw]) => {
        const mine = window.__acidMine;
        mine.pos.set(x * 2.2, 2.2); mine.yaw = yaw;
      }, [from + (toX - from) * i / steps, toX < from ? -east : east]);
      await wait(125);
    }
    await wait(600);
    if (Math.abs(xOf() - toX) < .05) return;
  }
  throw new Error(`Miner stopped at ${xOf()} while walking to ${toX}`);
}
let browser;
try {
  const ann = await login('Ann', 'ann@pvp.test'), bob = await login('Bob', 'bob@pvp.test'), cal = await login('Cal', 'cal@pvp.test');
  for (const [miner, level] of [[ann, 10], [bob, 1]]) {
    for (const species of ['brachinus', 'lamprima', 'phanaeus']) {
      service.barn.adopt(miner.id, { wildId: `${miner.id}-${species}`, battleId: 'test-catch', species, level });
    }
  }
  browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const phone = { w: 360, h: 568, m: true }, desktop = { w: 1280, h: 720 };
  const A = await open(browser, ann, phone);
  const Bp = await open(browser, bob, desktop);
  const grid = p => p.evaluate(() => window.__acidMine.maze.grid);
  check(JSON.stringify(await grid(A)) === JSON.stringify(await grid(Bp)), 'both miners got the same maze today');
  const lift = 1, approach = 4, behind = 4.75, target = 5;
  await walk(Bp, target);
  await walk(A, approach);
  const drawn = await A.evaluate(() => window.__acidMine.miners.map.size);
  check(drawn === 1, `Ann's scene draws Bob (${drawn})`);
  await shot(A, '1-maze-other-player-phone');
  await walk(A, behind);
  await A.waitForSelector('[data-test=ambush-prompt]', { timeout: 4000 }).catch(() => null);
  check(!!(await A.$('[data-test=ambush-prompt]')), 'the ASSASSINATE prompt shows behind an unaware Bob');
  check(!(await Bp.$('[data-test=ambush-prompt]')), 'Bob gets no prompt (he cannot see her)');
  await shot(A, '2-assassinate-prompt-phone');
  const noScroll = await A.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1 && document.documentElement.scrollWidth <= innerWidth + 1);
  check(noScroll, 'phone: no page scroll with the prompt up');
  // Ann holds off. Bob turns around: once they see each other, they can propose a battle.
  await Bp.evaluate((a) => { window.__acidMine.yaw = a; }, -east);
  const openDuel = '[data-test=mine-duel-open]', picker = '[data-test=mine-duel-picker]';
  const pickBug = '[data-test=mine-duel-bug]', submit = '[data-test=mine-duel-submit]';
  const ring = '[data-test=bout][data-kind=mine]';
  await A.locator(openDuel).waitFor({ timeout: 6000 });
  check(!(await A.$(ring)) && !(await Bp.$(ring)), 'face-to-face contact offers a challenge without starting a battle');
  const oneOnOne = Bp.getByText('Ann wants a 1v1');
  const sendOne = async () => {
    await A.locator(openDuel).tap();
    await A.locator(pickBug).first().tap();
    await A.locator(submit).tap();
    await oneOnOne.waitFor({ timeout: 6000 });
  };
  await sendOne();
  await A.getByRole('button', { name: 'WITHDRAW' }).tap();
  await oneOnOne.waitFor({ state: 'hidden', timeout: 6000 });
  check(!service.barn.fights.fightOf(ann.id), 'withdrawing clears the invite without a battle');
  await sendOne();
  await Bp.locator(openDuel).click();
  await Bp.getByRole('button', { name: 'DECLINE' }).click();
  await A.locator(openDuel).waitFor({ timeout: 6000 });
  check(!service.barn.fights.fightOf(ann.id), 'declining clears the invite without a battle');
  await A.locator(openDuel).tap();
  await A.locator(picker).waitFor();
  await A.locator(`${picker} label`).nth(1).tap();
  check(await A.locator(submit).isDisabled(), 'send requires the full two-bug selection');
  const select = async (p, indices, touch = false) => {
    const bugs = [];
    for (const i of indices) {
      const button = p.locator(pickBug).nth(i);
      bugs.push(Number(await button.getAttribute('data-bug')));
      if (touch) await button.tap(); else await button.click();
    }
    return bugs;
  };
  const annTeam = await select(A, [2, 0], true);
  const pickerFits = await A.locator(picker).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return r.top >= 0 && r.left >= 0 && r.bottom <= innerHeight && r.right <= innerWidth;
  });
  check(pickerFits, 'phone: the team picker fits in the viewport');
  await shot(A, '3-pick-mine-team-phone');
  await A.locator(submit).tap();
  await Bp.getByText('Ann wants a 2v2').waitFor({ timeout: 6000 });
  check(!(await A.$(ring)) && !(await Bp.$(ring)), 'the challenge stays pending until the other miner accepts');
  await Bp.keyboard.press('c');
  await Bp.locator(picker).waitFor();
  await Bp.keyboard.press('Tab');
  check(await Bp.locator(picker).evaluate((el) => el.contains(document.activeElement)), 'tabbing keeps focus in the picker');
  await Bp.keyboard.press('Escape');
  await Bp.locator(picker).waitFor({ state: 'hidden' });
  check(await Bp.locator(openDuel).evaluate((el) => el === document.activeElement), 'Escape returns focus to Review');
  await Bp.keyboard.press('c');
  await Bp.locator(picker).waitFor();
  check(await Bp.locator(submit).isDisabled() && !(await Bp.$(`${picker} input[type=radio]`)), 'the recipient must fill the requested size');
  const bobTeam = await select(Bp, [1, 2]);
  await shot(Bp, '3-accept-mine-team-desktop');
  await Bp.locator(submit).click();
  await Promise.all([A.waitForSelector('[data-test=bout][data-kind=mine]', { timeout: 6000 }).catch(() => null), Bp.waitForSelector('[data-test=bout][data-kind=mine]', { timeout: 6000 }).catch(() => null)]);
  check(!!(await A.$(ring)) && !!(await Bp.$(ring)), 'acceptance opens a bug battle on both screens');
  const fight = service.barn.fights.fightOf(ann.id);
  const expected = [annTeam, bobTeam].map((bugs, i) => bugs.map((id) => service.barn.penOf([ann.id, bob.id][i], id).bornAt));
  check(JSON.stringify(fight?.S.party.map((team) => team.map((bug) => bug.bornAt))) === JSON.stringify(expected), 'both sides get exactly their selected bugs in order');
  check(!(await A.$('[data-test=ambush-prompt]')), 'no assassinate prompt once he has seen you');
  await wait(400);
  await shot(A, '3-bug-battle-phone'); await shot(Bp, '3-bug-battle-desktop');
  const fits = await A.evaluate(() => { const r = document.querySelector('[data-test=bout]').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth; });
  check(fits, 'phone: the whole battle screen fits without scrolling');
  await A.waitForSelector('[data-test=bout-run]', { timeout: 9000 }).catch(() => null);
  check(await A.evaluate(() => !!document.querySelector('[data-test=bout-run]')), 'RUN is on screen');
  // play it out: both pick their first move whenever the ring asks (each round waits for both miners)
  let over = false;
  for (let t = 0; t < 130 && !over; t++) {
    for (const p of [A, Bp]) {
      const btn = await p.$('.bout-deck:not([inert]) [data-test^=bout-move-]');
      if (btn) await btn.click({ timeout: 500 }).catch(() => {});
    }
    await wait(1200);
    if (t === 1) { await shot(A, '4-bug-battle-midfight-phone'); }
    over = !!(await A.$('[data-test=bout][data-done="1"]')) && !!(await Bp.$('[data-test=bout][data-done="1"]'));
  }
  await wait(1500);
  check(over, 'the battle ends on both screens');
  await shot(A, '5-battle-over-phone'); await shot(Bp, '5-battle-over-desktop');
  const annWon = await A.evaluate(() => document.querySelector('[data-test=bout]')?.dataset.result === 'won');
  const [W, L, winner] = annWon ? [A, Bp, ann] : [Bp, A, bob];
  console.log('     winner:', winner.name);
  await L.click('[data-test=bout-close]'); await L.waitForSelector('[data-test=pvp-receipt]', { timeout: 5000 }).catch(() => null);
  check(!!(await L.$('[data-test=pvp-receipt]')), 'the loser gets a YOUR BUG LOST receipt');
  await shot(L, '6-loser-receipt');
  await W.click('[data-test=bout-close]'); await wait(500);
  check(!!(await W.$('.m-canvas')) && !(await W.$('[data-test=bout][data-kind=mine]')), 'the winner is back in the tunnels');
  await walk(W, lift);
  const C = await open(browser, cal, desktop);
  await walk(C, target);
  const ambush = async (attacker, victim, useTouch) => {
    await walk(attacker, behind);
    const button = attacker.locator('[data-test=ambush]');
    await button.waitFor({ timeout: 5000 });
    await shot(attacker, useTouch ? '7-assassinate-phone' : '7-assassinate-desktop');
    const result = attacker.waitForResponse(r => r.url().endsWith('/pvp/ambush'));
    if (useTouch) await button.tap(); else await attacker.keyboard.press('x');
    check((await result).ok(), `${useTouch ? 'tap' : 'X'} ambush succeeds`);
    await victim.locator('[data-test=pvp-receipt]').waitFor({ timeout: 6000 });
  };
  await ambush(W, C, annWon);
  await walk(W, target);
  const D = await open(browser, await login('Dee', 'dee@pvp.test'), annWon ? desktop : phone);
  await ambush(D, W, !annWon);
  await shot(W, '8-ambushed-receipt');
  for (const [n, p] of [['Ann', A], ['Bob', Bp], ['Cal', C], ['Dee', D]]) check(!p.errs.length, `${n}: no page errors ${p.errs.join(' | ')}`);
} catch (e) { console.error(e); fails.push(String(e.message)); }
finally {
  await browser?.close(); shutdown(); await new Promise(resolve => srv.close(resolve));
  fs.rmSync(dir, { recursive: true, force: true });
}
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall good');
process.exit(fails.length ? 1 : 0);
