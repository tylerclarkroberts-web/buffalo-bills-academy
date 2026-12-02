// The Bichos incentives: finish the tutorial for $500 and +100 XP to your partner, win your first real match for $1,000
// and +100 XP (on top of the usual +30). Each pays once per player ever, server-side, through the bankroll's ledger.
// Covered here: once-only payouts (reload, replay, a second go, a restart), ledger consistency (txns and the BBA ledger
// agree with the bankroll, append-only), skip = no pay, no pay on a loss, the first-win stacking, practice runs pay nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { Bichos, WIN_XP, TUTORIAL_CASH, TUTORIAL_XP, FIRST_WIN_CASH, FIRST_WIN_XP, TUTORIAL_TYPE, FIRST_WIN_TYPE } from '../server/bichos/index.js';
import { levelFor } from '../server/engine/creatures.js';
import { tutorialMap, tutorialMatch, TUTOR_FOE_HP } from '../server/bichos/tutorial.js';
import { World } from '../server/bichos/sim.js';
import { planTurn } from '../server/bichos/ai.js';

function client(base, token) {
  const call = async (method, url, body) => {
    const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  return { get: (u) => call('GET', u), post: (u, b) => call('POST', u, b || {}) };
}
async function setup(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bichos-bonus-'));
  let clock = Date.UTC(2026, 11, 2, 18, 0, 0);
  const app = createApp({ dataDir, env: { ...process.env, BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '' }, now: () => clock });
  const server = await new Promise((r) => { const s = app.app.listen(0, () => r(s)); });
  t.after(async () => { app.shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api`, anon = client(base);
  const mk = async (name, bugs = []) => {
    const r = await anon.post('/players', { name });
    bugs.forEach((sp, i) => app.service.barn.adopt(r.body.id, { wildId: `w-${name}-${i}`, battleId: `b-${name}-${i}`, species: sp, level: 3 }));
    return { ...r.body, api: client(base, r.body.token) };
  };
  const ledger = () => (fs.existsSync(path.join(dataDir, 'ledger.jsonl')) ? fs.readFileSync(path.join(dataDir, 'ledger.jsonl'), 'utf8') : '').split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return { app, mk, dataDir, ledger, advance: (ms) => { clock += ms; } };
}
const bank = (app, p) => app.service.store.players[p.id].bankroll;
const partner = (app, p) => app.service.barn.bugs(p.id)[0];
const rows = (ledger, p, type) => ledger().filter((r) => r.p === p.id && r.type === type);

/** Finish my go having knocked everyone else out: I win. */
async function winNow(app, me, code) {
  const t = app.bichos.doc.tables[code];
  assert.equal(t.status, 'playing'); assert.equal(t.state.team, t.seats.findIndex((s) => s.id === me.id), 'my go');
  for (const b of t.state.bugs) if (b.team !== t.state.team) { b.alive = false; b.hp = 0; b.st = 'gone'; }
  return me.api.post(`/bichos/tables/${code}/turn`, { n: t.state.turn, events: [{ f: 0, k: 'end' }] });
}
/** Finish my go having knocked my own bugs out: I lose. */
async function loseNow(app, me, code) {
  const t = app.bichos.doc.tables[code];
  for (const b of t.state.bugs) if (b.team === t.state.team) { b.alive = false; b.hp = 0; b.st = 'gone'; }
  return me.api.post(`/bichos/tables/${code}/turn`, { n: t.state.turn, events: [{ f: 0, k: 'end' }] });
}
const tutorial = async (p) => (await p.api.post('/bichos/tutorial')).body;
const cpuMatch = async (p, level = 'normal') => (await p.api.post('/bichos/tables', { mode: 'cpu', cpu: 1, level })).body;
/** The same checks cont.mjs runs on a backup: every player's last ledger balance equals the bankroll. */
const ledgerMatches = (app, ledger) => {
  const last = {}; for (const r of ledger()) last[r.p] = r.bal;
  for (const [id, bal] of Object.entries(last)) assert.ok(Math.abs(bal - app.service.store.players[id].bankroll) < 0.005, `ledger balance matches the bankroll for ${id}`);
};

test('the tutorial is one of your bugs against one gentle CPU bug, instant, and it picks up where you left off', async (t) => {
  const { app, mk } = await setup(t);
  const ty = await mk('Tyler', ['manticora', 'phanaeus']);
  const v = await tutorial(ty);
  assert.equal(v.mode, 'tutorial'); assert.equal(v.status, 'playing'); assert.equal(v.myTurn, true, 'you go first');
  assert.equal(v.state.bugs.length, 2, 'one bug each'); assert.equal(v.deadline, null, 'no 24-hour clock on the tutorial');
  assert.equal(v.state.bugs[0].hp, 100); assert.ok(v.state.bugs[1].hp < 100, 'the CPU bug is a feather lighter');
  assert.equal(v.state.bugs[0].name, app.bichos.doc.tables[v.code].seats[0].team.bugs[0].name);
  assert.equal(app.bichos.doc.tables[v.code].seats[0].team.bugs[0].sp, 'manticora', 'your partner is the bug you play');
  assert.notEqual(v.state.wind, 0, 'there is wind to read');
  assert.deepEqual(v.tut.rewards, { cash: TUTORIAL_CASH, xp: TUTORIAL_XP }); assert.equal(v.tut.pays, true);
  assert.equal((await tutorial(ty)).code, v.code, 'asking again resumes the same one');
  const b = (await ty.api.get('/bichos')).body;
  assert.equal(b.bonus.tutorial, 'new'); assert.equal(b.bonus.firstWin, 'open'); assert.equal(b.bonus.activeTutorial, v.code);
});

test('the tutorial CPU is gentle: stands still and never lands one near you', async (t) => {
  const { app, mk } = await setup(t);
  const ty = await mk('Tyler', ['manticora']);
  const v = await tutorial(ty);
  const code = v.code; let cur = v;
  for (let i = 0; i < 6; i++) { // you just pass, six times; the CPU takes six goes
    if (cur.status !== 'playing') break;
    cur = (await ty.api.post(`/bichos/tables/${code}/turn`, { n: cur.state.turn, events: [{ f: 0, k: 'fire', w: 'pasar' }] })).body;
  }
  const me = cur.state.bugs[0];
  assert.equal(me.hp, 100, 'not a scratch'); assert.equal(me.alive, true);
  const foe = app.bichos.doc.tables[code].turns.filter((r) => r.team === 1);
  assert.ok(foe.length >= 5, 'it does take its goes');
});

test('the tutorial CPU never hurts you or itself, whatever it rolls (12 matches, 6 goes each)', () => {
  for (let run = 0; run < 12; run++) {
    const m = tutorialMap(), s = tutorialMatch(m, [{ name: 'a', bugs: [{ name: 'a' }] }, { name: 'b', bugs: [{ name: 'b', hp: TUTOR_FOE_HP }] }]);
    new World(m, s).beginTurn();
    for (let go = 0; go < 6; go++) {
      new World(m, s).runTurn([{ f: 0, k: 'fire', w: 'pasar' }]); new World(m, s).beginTurn();
      new World(m, s).runTurn(planTurn(m, s, { level: 'tutor' })); new World(m, s).beginTurn();
    }
    assert.deepEqual(s.bugs.map((b) => [b.hp, b.alive]), [[100, true], [TUTOR_FOE_HP, true]], `run ${run}`);
  }
});

test('finishing the tutorial pays $500 and +100 XP to the partner, once, through the ledger', async (t) => {
  const { app, mk, ledger } = await setup(t);
  const ty = await mk('Tyler', ['manticora', 'phanaeus']);
  const bank0 = bank(app, ty), lead = partner(app, ty), other = app.service.barn.bugs(ty.id)[1], xp0 = lead.xp || 0, oxp0 = other.xp || 0;
  const v = await tutorial(ty);
  const r = await winNow(app, ty, v.code);
  assert.equal(r.body.status, 'over'); assert.equal(r.body.result.winner, r.body.me);
  const tu = r.body.result.tutorial;
  assert.equal(tu.paid, true); assert.equal(tu.cash, TUTORIAL_CASH); assert.equal(tu.xp.xp, TUTORIAL_XP); assert.equal(tu.xp.name, app.bichos.doc.tables[v.code].seats[0].xpBug.name); assert.equal(tu.xp.sp, 'manticora');
  assert.equal(tu.xp.levelAfter, levelFor(xp0 + TUTORIAL_XP, lead.cap));
  assert.equal(bank(app, ty), bank0 + TUTORIAL_CASH);
  assert.equal(partner(app, ty).xp, xp0 + TUTORIAL_XP, 'the partner got the XP');
  assert.equal(app.service.barn.bugs(ty.id)[1].xp || 0, oxp0, 'only that one bug');
  assert.equal(r.body.result.xp, undefined, 'the tutorial pays no win XP'); assert.equal(r.body.result.first, undefined, 'and it is not your first real win');
  // the ledger line: right reason, right amount, balance = bankroll
  const L = rows(ledger, ty, TUTORIAL_TYPE); assert.equal(L.length, 1); assert.equal(L[0].amt, TUTORIAL_CASH); assert.equal(L[0].bal, bank(app, ty));
  const txn = app.service.store.players[ty.id].txns.filter((x) => x.type === TUTORIAL_TYPE); assert.equal(txn.length, 1); assert.equal(txn[0].balance, bank(app, ty));
  ledgerMatches(app, ledger);
  // reloading, replaying, asking again: nothing more
  for (let i = 0; i < 3; i++) await ty.api.get(`/bichos/tables/${v.code}`);
  await ty.api.post(`/bichos/tables/${v.code}/seen`, { n: r.body.state.turn });
  assert.equal((await ty.api.post(`/bichos/tables/${v.code}/turn`, { n: r.body.state.turn, events: [{ f: 0, k: 'end' }] })).status, 409, 'a finished match takes no more goes');
  assert.equal(bank(app, ty), bank0 + TUTORIAL_CASH); assert.equal(partner(app, ty).xp, xp0 + TUTORIAL_XP);
  assert.equal((await ty.api.get('/bichos/bonus')).body.tutorial, 'done');
  // a replay from the menu is practice: nothing again, not now and not after a restart
  const again = await tutorial(ty); assert.notEqual(again.code, v.code); assert.equal(again.tut.pays, false);
  const r2 = await winNow(app, ty, again.code);
  assert.equal(r2.body.result.tutorial.paid, false); assert.equal(r2.body.result.tutorial.practice, true);
  assert.equal(bank(app, ty), bank0 + TUTORIAL_CASH); assert.equal(rows(ledger, ty, TUTORIAL_TYPE).length, 1);
  assert.equal((await ty.api.post('/bichos/tutorial/skip')).body.tutorial, 'done', 'skipping afterwards cannot undo or redo it');
});

test('skipping the tutorial forfeits its pay for good; a practice run after a skip pays nothing', async (t) => {
  const { app, mk, ledger } = await setup(t);
  const ty = await mk('Tyler', ['manticora']);
  const bank0 = bank(app, ty), xp0 = partner(app, ty).xp || 0;
  const v = await tutorial(ty);
  const sk = await ty.api.post('/bichos/tutorial/skip');
  assert.equal(sk.body.tutorial, 'skipped'); assert.equal(sk.body.activeTutorial, null);
  assert.equal((await ty.api.get(`/bichos/tables/${v.code}`)).status, 404, 'the match is closed');
  const v2 = await tutorial(ty); assert.equal(v2.tut.pays, false, 'a replay is practice');
  const r = await winNow(app, ty, v2.code);
  assert.equal(r.body.result.tutorial.paid, false);
  assert.equal(bank(app, ty), bank0, 'no money'); assert.equal(partner(app, ty).xp || 0, xp0, 'no XP');
  assert.equal(rows(ledger, ty, TUTORIAL_TYPE).length, 0);
  // a tutorial that was already open when you skipped (a second tab) cannot pay either
  assert.equal((await ty.api.get('/bichos/bonus')).body.tutorial, 'skipped');
});

test('losing the tutorial pays nothing, and the next try still can', async (t) => {
  const { app, mk, ledger } = await setup(t);
  const ty = await mk('Tyler', ['manticora']);
  const bank0 = bank(app, ty);
  const v = await tutorial(ty);
  const r = await loseNow(app, ty, v.code);
  assert.equal(r.body.status, 'over'); assert.notEqual(r.body.result.winner, r.body.me);
  assert.equal(r.body.result.tutorial.paid, false); assert.equal(r.body.result.tutorial.won, false);
  assert.equal(bank(app, ty), bank0); assert.equal((await ty.api.get('/bichos/bonus')).body.tutorial, 'new');
  const v2 = await tutorial(ty); assert.notEqual(v2.code, v.code); assert.equal(v2.tut.pays, true);
  assert.equal((await winNow(app, ty, v2.code)).body.result.tutorial.paid, true);
  assert.equal(bank(app, ty), bank0 + TUTORIAL_CASH); ledgerMatches(app, ledger);
});

test('your first real win pays $1,000 and +100 XP on top of the +30, once, through the ledger', async (t) => {
  const { app, mk, ledger } = await setup(t);
  const ty = await mk('Tyler', ['manticora', 'phanaeus']);
  const bank0 = bank(app, ty), lead = partner(app, ty), xp0 = lead.xp || 0;
  const v0 = await cpuMatch(ty, 'normal'); // a normal-difficulty CPU counts
  const r = await winNow(app, ty, v0.code);
  const f = r.body.result.first;
  assert.equal(r.body.result.xp.xp, WIN_XP); assert.equal(f.cash, FIRST_WIN_CASH); assert.equal(f.xp.xp, FIRST_WIN_XP);
  assert.equal(f.xp.levelBefore, levelFor(xp0, lead.cap)); assert.equal(f.xp.levelAfter, levelFor(xp0 + WIN_XP + FIRST_WIN_XP, lead.cap), 'one level a → b for both');
  assert.equal(bank(app, ty), bank0 + FIRST_WIN_CASH);
  assert.equal(partner(app, ty).xp, xp0 + WIN_XP + FIRST_WIN_XP, '30 + 100 stack');
  const L = rows(ledger, ty, FIRST_WIN_TYPE); assert.equal(L.length, 1); assert.equal(L[0].amt, FIRST_WIN_CASH); assert.equal(L[0].bal, bank(app, ty));
  ledgerMatches(app, ledger);
  for (let i = 0; i < 3; i++) await ty.api.get(`/bichos/tables/${v0.code}`);
  assert.equal(bank(app, ty), bank0 + FIRST_WIN_CASH, 'a reload pays nothing more');
  assert.equal((await ty.api.get('/bichos/bonus')).body.firstWin, 'claimed');
  // the second win: only the +30
  const r2 = await winNow(app, ty, (await cpuMatch(ty)).code);
  assert.equal(r2.body.result.first, undefined); assert.equal(r2.body.result.xp.xp, WIN_XP);
  assert.equal(bank(app, ty), bank0 + FIRST_WIN_CASH); assert.equal(partner(app, ty).xp, xp0 + 2 * WIN_XP + FIRST_WIN_XP);
  assert.equal(rows(ledger, ty, FIRST_WIN_TYPE).length, 1);
});

test('a loss pays no first-win bonus and leaves it open; a tutorial win is not a first win', async (t) => {
  const { app, mk, ledger } = await setup(t);
  const ty = await mk('Tyler', ['manticora']);
  const bank0 = bank(app, ty), xp0 = partner(app, ty).xp || 0;
  const l = await loseNow(app, ty, (await cpuMatch(ty)).code);
  assert.equal(l.body.status, 'over'); assert.equal(l.body.result.first, undefined);
  assert.equal(bank(app, ty), bank0); assert.equal(partner(app, ty).xp || 0, xp0);
  assert.equal((await ty.api.get('/bichos/bonus')).body.firstWin, 'open');
  await winNow(app, ty, (await tutorial(ty)).code); // the tutorial's own $500 only
  assert.equal(bank(app, ty), bank0 + TUTORIAL_CASH); assert.equal((await ty.api.get('/bichos/bonus')).body.firstWin, 'open');
  const w = await winNow(app, ty, (await cpuMatch(ty)).code); // and the real one still pays in full
  assert.equal(w.body.result.first.cash, FIRST_WIN_CASH); assert.equal(bank(app, ty), bank0 + TUTORIAL_CASH + FIRST_WIN_CASH);
  assert.equal(partner(app, ty).xp, xp0 + TUTORIAL_XP + WIN_XP + FIRST_WIN_XP); ledgerMatches(app, ledger);
});

test('even a capped day or a Fácil CPU cannot pay it twice; friends\' wins count; the loser gets nothing', async (t) => {
  const { app, mk } = await setup(t);
  const ty = await mk('Tyler', ['manticora']), joe = await mk('Joe', ['phanaeus']);
  const f = (await ty.api.post('/bichos/tables', { mode: 'friends' })).body;
  await joe.api.post(`/bichos/tables/${f.code}/join`, {});
  await ty.api.post(`/bichos/tables/${f.code}/start`, { cpu: 0 });
  const tb = app.bichos.doc.tables[f.code];
  const up = tb.seats[tb.state.team].id === ty.id ? ty : joe, down = up === ty ? joe : ty;
  const b0 = bank(app, down);
  const r = await winNow(app, up, f.code);
  assert.equal(r.body.result.first.cash, FIRST_WIN_CASH); assert.equal(bank(app, up), 1000 + FIRST_WIN_CASH);
  assert.equal(bank(app, down), b0, 'the loser gets nothing');
  assert.equal((await down.api.get('/bichos/bonus')).body.firstWin, 'open');
  // three vs-CPU wins to hit the day's XP cap: the bonus never repeats and money stays put
  for (let i = 0; i < 4; i++) await winNow(app, up, (await cpuMatch(up, 'facil')).code);
  assert.equal(bank(app, up), 1000 + FIRST_WIN_CASH);
});

test('a walkover does not count as a first win', async (t) => {
  const { app, mk } = await setup(t);
  const ty = await mk('Tyler', ['manticora']), joe = await mk('Joe', ['phanaeus']);
  const f = (await ty.api.post('/bichos/tables', { mode: 'friends' })).body;
  await joe.api.post(`/bichos/tables/${f.code}/join`, {});
  await ty.api.post(`/bichos/tables/${f.code}/start`, { cpu: 0 });
  const tb = app.bichos.doc.tables[f.code];
  const idle = tb.seats[tb.state.team].id === ty.id ? joe : ty, mover = idle === ty ? joe : ty;
  const b0 = bank(app, idle);
  await mover.api.post(`/bichos/tables/${f.code}/leave`);
  assert.equal(bank(app, idle), b0); assert.equal((await idle.api.get('/bichos/bonus')).body.firstWin, 'open');
});

test('no barn bug: the cash still lands (once), there is just no bug to pay XP to', async (t) => {
  const { app, mk, ledger } = await setup(t);
  const stray = await mk('Stray');
  const bank0 = bank(app, stray);
  assert.equal((await stray.api.get('/bichos/bonus')).body.hasBug, false);
  const tu = (await winNow(app, stray, (await tutorial(stray)).code)).body.result.tutorial;
  assert.equal(tu.paid, true); assert.equal(tu.cash, TUTORIAL_CASH); assert.equal(tu.xp, null); assert.equal(tu.noBug, true);
  const w = (await winNow(app, stray, (await cpuMatch(stray)).code)).body.result;
  assert.equal(w.first.cash, FIRST_WIN_CASH); assert.equal(w.first.xp, null); assert.equal(w.first.noBug, true);
  assert.equal(bank(app, stray), bank0 + TUTORIAL_CASH + FIRST_WIN_CASH); ledgerMatches(app, ledger);
});

test('a restart cannot pay twice, and a claim whose money never landed is paid exactly once', async (t) => {
  const { app, mk, ledger } = await setup(t);
  const ty = await mk('Tyler', ['manticora']);
  const bank0 = bank(app, ty);
  await winNow(app, ty, (await tutorial(ty)).code);
  const afterTut = bank(app, ty); assert.equal(afterTut, bank0 + TUTORIAL_CASH);
  // restart: a new service over the same files sees the claim and pays nothing
  const reborn = new Bichos({ store: app.service.store, now: app.service.now, barn: app.service.barn, accounts: app.service.accounts, tickMs: 0 });
  assert.equal(bank(app, ty), afterTut); assert.equal(rows(ledger, ty, TUTORIAL_TYPE).length, 1);
  assert.equal(reborn.claim(ty.id, 'tutorial', { cash: TUTORIAL_CASH, xp: TUTORIAL_XP, bug: null, type: TUTORIAL_TYPE, note: 'x', code: 'AGAIN' }), null, 'a second claim is refused');
  assert.equal(bank(app, ty), afterTut);
  // a crash after the claim was written but before the money moved: the next boot pays it, once
  app.bichos.doc.bonus[ty.id].firstWin = { at: 1, code: 'CRASH1', cash: FIRST_WIN_CASH, xp: 0, cashDone: false };
  app.bichos.save();
  new Bichos({ store: app.service.store, now: app.service.now, barn: app.service.barn, accounts: app.service.accounts, tickMs: 0 });
  assert.equal(bank(app, ty), afterTut + FIRST_WIN_CASH);
  new Bichos({ store: app.service.store, now: app.service.now, barn: app.service.barn, accounts: app.service.accounts, tickMs: 0 });
  new Bichos({ store: app.service.store, now: app.service.now, barn: app.service.barn, accounts: app.service.accounts, tickMs: 0 });
  assert.equal(bank(app, ty), afterTut + FIRST_WIN_CASH, 'booting again pays nothing more');
  assert.equal(rows(ledger, ty, FIRST_WIN_TYPE).length, 1); ledgerMatches(app, ledger);
});

test('the ledger stays append-only and consistent across all of it, and only these two reasons add money', async (t) => {
  const { app, mk, ledger, dataDir } = await setup(t);
  const ty = await mk('Tyler', ['manticora']), joe = await mk('Joe', ['phanaeus']);
  const file = path.join(dataDir, 'ledger.jsonl');
  const before = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  await winNow(app, ty, (await tutorial(ty)).code);
  await winNow(app, ty, (await cpuMatch(ty)).code);
  await loseNow(app, joe, (await cpuMatch(joe)).code);
  await winNow(app, joe, (await tutorial(joe)).code);
  const after = fs.readFileSync(file, 'utf8');
  assert.ok(after.startsWith(before), 'the old ledger is a prefix of the new one');
  const added = ledger().filter((r) => r.type === TUTORIAL_TYPE || r.type === FIRST_WIN_TYPE);
  assert.equal(added.length, 3); assert.deepEqual(added.map((r) => r.amt).sort((a, b) => a - b), [TUTORIAL_CASH, TUTORIAL_CASH, FIRST_WIN_CASH]);
  ledgerMatches(app, ledger);
  assert.equal(bank(app, ty), 1000 + TUTORIAL_CASH + FIRST_WIN_CASH); assert.equal(bank(app, joe), 1000 + TUTORIAL_CASH);
  // a lost / unfinished tutorial and a loss are free: Joe has not won a real match, so his first win is still open
  assert.equal((await joe.api.get('/bichos/bonus')).body.firstWin, 'open');
});
