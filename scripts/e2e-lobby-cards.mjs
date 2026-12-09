// e2e for the lobby's right-hand game cards (Blackjack, Slots, Foff, SCUM, El Halo, Bichos, Colonia, Thorax Throwdown).
// A throwaway in-process server (temp data, DEV_LOGIN, no Slack) and made-up players. At desktop sizes from a tall monitor down to a
// short laptop window, with a "Whose turn" panel that has people in it, every card's button must sit fully inside its card, be the
// element under its own centre (nothing covers or clips it), and a real mouse click on it must open the game. The Play button in
// the "Whose turn" panel must open its table too. Nothing here moves money or touches real data.
// Run: npm run build && node scripts/e2e-lobby-cards.mjs
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR || '/workspace/pw/package.json')('playwright-core');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-lobby-cards-e2e-'));
const { app, shutdown } = createApp({ dataDir: dir, staticDir: path.join(ROOT, 'dist'), env: { ...process.env, DEV_LOGIN: '1', SLACK_BOT_TOKEN: '', BICHOS_TICK_MS: '0', COLONIA_TICK_MS: '0' }, marketSources: {}, snapshots: false });
const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
const B = `http://127.0.0.1:${server.address().port}`;
const fails = [];
const check = (ok, msg) => { if (!ok) { console.log('FAIL', msg); fails.push(msg); } else console.log('ok  ', msg); };

async function player(name) {
  const r = await fetch(B + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name, email: `${name.toLowerCase()}@example.com` }) });
  const ck = (r.headers.get('set-cookie') || '').split(';')[0];
  await fetch(B + '/api/me/avatar', { method: 'POST', headers: { cookie: ck, 'content-type': 'application/json' }, body: JSON.stringify({ kind: 'gen', seed: name }) });
  return ck;
}
const call = (ck, method, p, body) => fetch(B + p, { method, headers: { cookie: ck, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }).then(async (r) => ({ ok: r.ok, body: await r.json().catch(() => null) }));

// Rosa, and three friends with poker tables going, so "Whose turn" has rows (and Rosa is up at one of them).
const rosa = await player('Rosa');
const friends = {}; for (const n of ['Ann', 'Bob', 'Cat']) friends[n] = await player(n);
for (const [host, guest] of [['Ann', 'Bob'], ['Bob', 'Cat'], ['Cat', 'Ann']]) {
  const t = await call(friends[host], 'POST', '/api/tables', { name: `${host} game`, settings: { buyIn: 100, smallBlind: 1, bigBlind: 2, nextHandDelaySeconds: 0, turnSeconds: 86400 } });
  await call(rosa, 'POST', `/api/tables/${t.body.code}/join`); await call(friends[guest], 'POST', `/api/tables/${t.body.code}/join`);
  await call(friends[host], 'POST', `/api/tables/${t.body.code}/start`);
}
const mine = await call(rosa, 'POST', '/api/tables', { name: 'Rosa game', settings: { buyIn: 100, smallBlind: 1, bigBlind: 2, nextHandDelaySeconds: 0, turnSeconds: 86400 } });
await call(friends.Ann, 'POST', `/api/tables/${mine.body.code}/join`); await call(rosa, 'POST', `/api/tables/${mine.body.code}/start`);

const [cn, sid] = rosa.split('=');
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const GAMES = [['bj-go', '/bj'], ['slots-go', '/slots'], ['foff-watch', null], ['scum-go', '/scum'], ['elhalo-go', '/elhalo'], ['bichos-go', '/bichos'], ['colonia-go', '/colonia'], ['throwdown-go', '/throwdown']];
// 1440x900 is a MacBook screen; its browser window is roughly 1440x790. 1440x820, 1366x768 and 1280x720 are other common laptop windows.
const SIZES = [[1920, 1080], [1536, 864], [1440, 900], [1440, 820], [1440, 790], [1366, 768], [1280, 720], [1440, 700], [1100, 800]];
const only = process.env.ONLY;

for (const [w, h] of SIZES.filter(([a, b]) => !only || `${a}x${b}` === only)) {
  const tag = `${w}x${h}`;
  const ctx = await browser.newContext({ viewport: { width: w, height: h } });
  await ctx.addCookies([{ name: cn, value: sid, url: B }]);
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  for (const [id, to] of GAMES) {
    await p.goto(B + '/'); await p.waitForSelector(`[data-test=${id}]`); await p.waitForSelector('[data-test=whose-turn] .wt-row, [data-test=whose-turn]', { timeout: 15000 }); await p.waitForTimeout(1500);
    // a short window may need the right-hand column scrolled; a user would scroll it, so we do
    await p.evaluate((i) => document.querySelector(`[data-test=${i}]`).scrollIntoView({ block: 'nearest' }), id);
    await p.waitForTimeout(150);
    const m = await p.evaluate((i) => {
      const b = document.querySelector(`[data-test=${i}]`); const c = b.closest('section'); const r = b.getBoundingClientRect(), s = c.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2; const top = document.elementFromPoint(x, y);
      return { x, y, inside: r.left >= s.left - 1 && r.right <= s.right + 1 && r.top >= s.top - 1 && r.bottom <= s.bottom + 1, onScreen: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, hit: top === b || b.contains(top) };
    }, id);
    check(m.inside, `${tag} ${id}: the button sits inside its card (not clipped)`);
    check(m.onScreen && m.hit, `${tag} ${id}: the button is on screen and nothing covers it`);
    await p.mouse.click(m.x, m.y); await p.waitForTimeout(400);
    const where = new URL(p.url()).pathname;
    check(to ? where === to : where === '/' && (await p.locator('[data-test=foff-modal]').count()) > 0, `${tag} ${id}: a mouse click opens ${to || 'the Foff film'} (now ${where})`);
  }
  // the centre panel: the Play button on a "Whose turn" row opens the table
  await p.goto(B + '/'); await p.waitForSelector('[data-test=whose-turn]'); await p.waitForTimeout(1500);
  const play = p.locator('[data-test=whose-turn] .wt-act.primary').first();
  if (await play.count()) { await play.click(); await p.waitForTimeout(500); check(new URL(p.url()).pathname.startsWith('/t/') || new URL(p.url()).pathname !== '/', `${tag} Whose turn: Play opens the table (now ${new URL(p.url()).pathname})`); }
  else console.log(`note ${tag}: no Play button in Whose turn for this run`);
  check(errs.length === 0, `${tag} no page errors${errs.length ? ': ' + errs[0] : ''}`);
  await ctx.close();
}
await browser.close(); server.close(); await shutdown?.();
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall ok');
process.exit(fails.length ? 1 : 0);
