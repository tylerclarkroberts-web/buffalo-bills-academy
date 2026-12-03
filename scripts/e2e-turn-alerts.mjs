// e2e + screenshots for turn alerts: Calhoun's invite (installed app and iPhone-in-Safari), the Alerts tab, the email.
// A throwaway in-process server (temp data, DEV_LOGIN) with MOCKED email and push senders: nothing real is sent, and the
// VAPID keys are generated in memory for this run only (never written anywhere). The browser's push subscription is stubbed
// (so Chrome never contacts a push service) and this script plays the service worker: it reads the welcome push the
// server "sent" and posts the ack, exactly like public/sw.js, so the bonus path runs through the real UI and server.
// Run: npm run build && node scripts/e2e-turn-alerts.mjs   (OUT=/some/dir for the pngs)
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as webpush from 'web-push';
import { createApp } from '../server/app.js';
import { turnEmail } from '../server/emailTemplate.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(process.env.PLAYWRIGHT_DIR || '/workspace/pw/package.json')('playwright-core');
const OUT = process.env.OUT || '/workspace/turn-email-shots';
fs.mkdirSync(OUT, { recursive: true });
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-turn-e2e-'));
const vapid = webpush.generateVAPIDKeys();
const mails = [], pushes = [];
const { app, service, shutdown, installBonus } = createApp({ dataDir: dir, staticDir: path.join(ROOT, 'dist'), devLogin: true,
  env: { DEV_LOGIN: '1', SLACK_BOT_TOKEN: '', PUBLIC_URL: 'http://127.0.0.1', RESEND_API_KEY: 'mock', VAPID_PUBLIC_KEY: vapid.publicKey, VAPID_PRIVATE_KEY: vapid.privateKey },
  emailFetch: async (url, init) => { mails.push(JSON.parse(init.body)); return { status: 200 }; },
  pushSend: async (s, body) => { pushes.push({ endpoint: s.endpoint, payload: JSON.parse(body) }); } });
const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
const B = `http://127.0.0.1:${server.address().port}`;
const fails = []; const check = (ok, msg) => { console.log(ok ? 'ok  ' : 'FAIL', msg); if (!ok) fails.push(msg); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };

// what the browser would give us after a real subscribe (fake endpoint on a real push-service host; never contacted)
const FAKE_SUB = { endpoint: 'https://fcm.googleapis.com/fcm/send/e2e-device-1', keys: { p256dh: 'B' + 'x'.repeat(86), auth: 'a'.repeat(22) } };
const installedStub = `(() => {
  const mm = window.matchMedia.bind(window); window.matchMedia = (q) => (/display-mode:\\s*standalone/.test(q) ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} } : mm(q));
  Object.defineProperty(navigator, 'standalone', { value: true });
  let sub = null; const fake = ${JSON.stringify(FAKE_SUB)};
  PushManager.prototype.subscribe = async () => { sub = { endpoint: fake.endpoint, toJSON: () => fake, unsubscribe: async () => { sub = null; return true; } }; return sub; };
  PushManager.prototype.getSubscription = async () => sub;
})();`;
const iphoneStub = `delete window.PushManager; Object.defineProperty(navigator, 'standalone', { value: false });`;

async function player(ctx, name, email) { const r = await ctx.request.post(`${B}/auth/dev`, { data: { name, email } }); if (!r.ok()) throw new Error('login'); await ctx.request.post(`${B}/api/me/avatar`, { data: { kind: 'gen', seed: name } }); return Object.values(service.store.players).find((p) => p.name === name); }
const fits = async (page, sel) => page.evaluate((s) => { const el = document.querySelector(s); const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, sw: document.documentElement.scrollWidth, cw: innerWidth }; }, sel);

try {
  // 1. installed app (Android/desktop PWA or iOS home-screen app): the pitch, then the first push lands and the bonus pays
  const ctx1 = await browser.newContext({ ...PHONE, permissions: ['notifications'] });
  await ctx1.addInitScript(installedStub);
  const tyler = await player(ctx1, 'Tyler', 'tyler.e2e@x.test');
  const page = await ctx1.newPage(); page.on('pageerror', (e) => console.log('pageerror', e.message));
  const cash0 = tyler.bankroll;
  page.on('console', (m) => console.log('console', m.text().slice(0, 160))); await page.goto(B + '/'); await page.waitForSelector('[data-test=calhoun-invite]', { timeout: 15000 }).catch(async (e) => { await page.screenshot({ path: OUT + '/debug.png' }); throw e; });
  await wait(500);
  await page.screenshot({ path: `${OUT}/invite-installed.png` });
  let f = await fits(page, '.ntf-invite'); check(f.top >= 0 && f.bottom <= f.vh, `invite fits the phone without scrolling (${f.top}..${f.bottom} of ${f.vh})`); check(f.sw <= f.cw, 'no sideways scroll');
  await page.click('[data-test=notify-me]');
  // play the service worker: the welcome push arrives with the nonce; ack it as an installed app
  for (let i = 0; i < 40 && !pushes.some((p) => p.payload.ack); i++) await wait(100);
  const w = pushes.find((p) => p.payload.ack); check(!!w, 'the server sent the welcome push carrying a one-use nonce');
  await wait(300); await page.screenshot({ path: `${OUT}/invite-waiting.png` });
  check(service.store.players[tyler.id].bankroll === cash0, 'nothing is paid until the push is acknowledged');
  const ackRes = await (await fetch(`${B}/api/push/ack`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nonce: w.payload.ack, standalone: true }) })).json();
  check(ackRes.granted === true, 'ack from the installed app pays the bonus');
  await page.waitForFunction(() => /banked/i.test(document.querySelector('.ntf-invite .ch-say')?.textContent || ''), null, { timeout: 15000 });
  await page.screenshot({ path: `${OUT}/invite-banked.png` });
  const t1 = service.store.players[tyler.id];
  check(Math.round((t1.bankroll - cash0) * 100) === 100000, 'bankroll +$1,000'); check(t1.txns.at(-1).type === 'install-bonus' && t1.txns.at(-1).balance === t1.bankroll, 'ledger line posted and balance matches bankroll');
  const again = await (await fetch(`${B}/api/push/ack`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nonce: w.payload.ack, standalone: true }) })).json();
  check(again.granted === false && service.store.players[tyler.id].bankroll === t1.bankroll, 'replaying the ack pays nothing');
  await ctx1.close();

  // 2. iPhone in Safari (not installed): push does not exist yet, so Calhoun shows the add-to-home-screen steps
  const ctx2 = await browser.newContext({ ...PHONE, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1' });
  await ctx2.addInitScript(iphoneStub);
  await player(ctx2, 'Rosa', 'rosa.e2e@x.test');
  const p2 = await ctx2.newPage(); await p2.goto(B + '/'); await p2.waitForSelector('[data-test=ios-steps]', { timeout: 15000 }); await wait(500);
  await p2.screenshot({ path: `${OUT}/invite-iphone-steps.png` });
  f = await fits(p2, '.ntf-invite'); check(f.top >= 0 && f.bottom <= f.vh, `iPhone steps fit without scrolling (${f.top}..${f.bottom} of ${f.vh})`);
  check(!(await p2.$('[data-test=notify-me]')), 'no Notify me button until it is installed (iOS)');
  await p2.click('text=Don’t ask again'); await wait(300);
  check(!(await p2.$('[data-test=calhoun-invite]')), 'dismissed'); await p2.reload(); await wait(4000); check(!(await p2.$('[data-test=calhoun-invite]')), 'and it stays dismissed after a reload');
  // 3. the Alerts tab with a confirmed email and push off
  service.store.players[Object.values(service.store.players).find((p) => p.name === 'Rosa').id].notify = { address: 'rosa@example.com' };
  await p2.goto(B + '/profile?tab=notify'); await p2.waitForSelector('[data-test=turn-alerts]'); await wait(600);
  await p2.screenshot({ path: `${OUT}/alerts-tab-phone.png` });
  console.log('tabs', JSON.stringify(await p2.evaluate(() => [...document.querySelectorAll('.profile .tabs button')].map((b) => [b.textContent, Math.round(b.getBoundingClientRect().width), b.scrollWidth, getComputedStyle(b).flex]))), await p2.evaluate(() => getComputedStyle(document.querySelector('.profile .tabs')).overflowX));
  const m = await p2.evaluate(() => ({ sh: document.documentElement.scrollHeight, vh: innerHeight, sw: document.documentElement.scrollWidth, cw: innerWidth, card: document.querySelector('[data-test=turn-alerts]').getBoundingClientRect().bottom }));
  check(m.sw <= m.cw, 'alerts tab: no sideways scroll'); check(m.card <= m.vh, `alerts card ends above the fold (${Math.round(m.card)} of ${m.vh})`); console.log('page scrollHeight', m.sh, 'viewport', m.vh);
  await p2.click('.ntf-chip:has-text("Blackjack")'); await wait(400);
  check(service.store.players[Object.values(service.store.players).find((p) => p.name === 'Rosa').id].notify.games?.bj === false, 'game chip switches blackjack off');
  await ctx2.close();

  // 4. the email itself, at phone width
  const em = turnEmail({ game: 'holdem', code: 'K7QX', table: 'Porch Game', hand: 12, street: 'flop', pot: 140, toCall: 20, stack: 310, deadline: 1, left: 5 * 3600e3 }, { publicUrl: 'https://buffalobillsacademy.com', unsubUrl: 'https://buffalobillsacademy.com/email/unsubscribe?t=x', manageUrl: 'https://buffalobillsacademy.com/profile?tab=notify' });
  fs.writeFileSync(`${OUT}/email.html`, em.html); fs.writeFileSync(`${OUT}/email.txt`, em.text);
  const ctx4 = await browser.newContext({ viewport: { width: 390, height: 640 }, deviceScaleFactor: 2 }); const p4 = await ctx4.newPage();
  await p4.setContent(em.html); await p4.screenshot({ path: `${OUT}/email-phone.png` }); await ctx4.close();
} finally { await browser.close(); server.close(); shutdown(); fs.rmSync(dir, { recursive: true, force: true }); }
console.log(fails.length ? `\n${fails.length} FAILED` : '\nall ok'); process.exit(fails.length ? 1 : 0);
