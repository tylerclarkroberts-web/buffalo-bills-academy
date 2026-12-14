import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { Barn, BOUT_WIN_XP, BOUT_XP, CHALLENGE_OPEN_MS, FIGHT_LOG, rivalBusyMessage, HEESHEE_NO_BATTLE } from '../server/barn.js';
import { Store } from '../server/store.js';
import { ROSTER, xpFor } from '../server/engine/creatures.js';
import { riskFor, fightXp, NORMALS } from '../server/engine/bug-combat.js';
// a winner gets BOUT_XP and a bonus by the line, scaled by the level it beat; anyone else gets BOUT_XP, less the higher its own level
const earned = ({ lastBout: b }) => fightXp({ won: b.result === 'won', base: BOUT_XP, bonus: BOUT_WIN_XP, odds: b.line, level: b.levelBefore, foeLevel: b.them.level });
/** What the line asks `player` to put up to join the only open bout. */
const cents = (x) => Math.round(x * 100) / 100;
const asked = async (player) => Object.values((await player.api('GET', '/api/barn')).body.bouts[0].terms)[0].risk;

let current; // the running fixture: tests in a file run one at a time
async function fixture(t) {
  const prefix = path.join(os.tmpdir(), 'bba-barn-combat-');
  const dataDir = fs.mkdtempSync(prefix);
  const clock = { now: 1_800_000_000_000 };
  let running, server, base;
  const boot = async () => {
    running = createApp({ dataDir, now: () => clock.now, devLogin: true, env: { BARN_INCUBATE_MS: '1' } });
    server = await new Promise(resolve => { const s = running.app.listen(0, '127.0.0.1', () => resolve(s)); });
    base = `http://127.0.0.1:${server.address().port}`;
  };
  const stop = async () => {
    running.shutdown(); server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
  };
  await boot();
  t.after(async () => {
    await stop();
    assert.ok(path.resolve(dataDir).startsWith(path.resolve(prefix)));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const client = headers => async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, headers: res.headers, body: await res.json() };
  };
  const anon = client({});
  const login = async name => {
    const res = await anon('POST', '/auth/dev', { name, email: `${name.toLowerCase()}@example.test` });
    assert.equal(res.status, 200);
    return { id: res.body.id, api: client({ cookie: res.headers.get('set-cookie').split(';')[0] }) };
  };
  const owner = await login('BugOwner'), other = await login('OtherRancher');
  const hatch = (id, level = 3) => {
    const barn = running.service.barn;
    barn.layEgg(id); clock.now += 1; barn.view(id);
    barn.doc.pens[id].xp = xpFor(level); barn.save();
    return barn.doc.pens[id];
  };
  return current = { dataDir, clock, get service() { return running.service; }, get barn() { return running.service.barn; },
    anon, owner, other, client, hatch, login, restart: async () => { await stop(); await boot(); } };
}

const post = (player, stake = 0) => player.api('POST', '/api/barn/bouts', { stake });
/**
   * A fight is live once it is joined or accepted. The player who took it watches it to the end, leaving the moves to
   * the bugs; the answer is then the Barn as that player next sees it. Paying out is the server's own work now, not a
   * request, so a failed write there surfaces here as the 500 it used to be.
   */
const fought = async (player, res) => {
  if (res.status !== 200 || !res.body.live) return res;
  const fights = current.barn.fights, fight = fights.get(res.body.live);
  try { for (let beat = 0; beat < 200 && !fight.over; beat++) { current.clock.now = Math.max(current.clock.now, fight.nextAt); fights.view(fight, player.id); fights.sweep(); } }
  catch (error) { return { status: 500, body: { error: error.message } }; }
  return { ...res, body: (await player.api('GET', '/api/barn')).body };
};
const join = async (player, id, body = {}) => fought(player, await player.api('POST', `/api/barn/bouts/${id}/join`, body));
const accept = async (player, id, body = {}) => fought(player, await player.api('POST', `/api/barn/challenges/${id}/accept`, body));
const cancel = (player, id) => player.api('DELETE', `/api/barn/bouts/${id}`);
const recordCount = pen => Object.values(pen.record || {}).reduce((sum, count) => sum + count, 0);
const balance = (f, player) => f.service.getPlayer(player.id).bankroll;

test('battle settings require authentication and can change only the caller\'s bug', async t => {
  const { anon, owner, other, client, hatch, barn } = await fixture(t);
  hatch(owner.id, 6); hatch(other.id, 6);
  const settings = { stance: 'aggressive' };
  assert.equal((await anon('PATCH', '/api/barn/battle', settings)).status, 401);
  const beforeOther = structuredClone(barn.doc.pens[other.id]);
  const save = await owner.api('PATCH', '/api/barn/battle', settings);
  assert.equal(save.status, 200, JSON.stringify(save.body));
  assert.deepEqual(save.body.pen.battle, { stance: 'aggressive', moves: ['basic', 'technique', 'coverage', 'normal'], specials: ['technique', 'coverage', 'normal'] }, 'left alone, a level 6 bug carries all unlocked moves in its ring deck');
  assert.deepEqual(barn.doc.pens[other.id], beforeOther);
  assert.equal((await owner.api('PATCH', '/api/barn/battle', { ...settings, playerId: other.id })).status, 400);
  assert.deepEqual(barn.doc.pens[other.id], beforeOther);
  const guest = (await anon('POST', '/api/players', { name: 'Legacy Rancher' })).body;
  hatch(guest.id, 4);
  const guestApi = client({ authorization: `Bearer ${guest.token}` });
  const guestSave = await guestApi('PATCH', '/api/barn/battle', { stance: 'defensive', moves: ['basic', 'technique'] });
  assert.equal(guestSave.status, 200, 'existing bearer guests retain access to their own Barn');
  assert.deepEqual(guestSave.body.pen.battle, { stance: 'defensive', moves: ['basic', 'technique'], specials: ['technique'] });
});

test('battle settings reject invalid stance or loadout moves, without changing saved settings', async t => {
  const { owner, hatch, barn, dataDir, clock } = await fixture(t);
  hatch(owner.id, 4);
  const settings = { stance: 'aggressive' };
  assert.equal((await owner.api('PATCH', '/api/barn/battle', settings)).status, 200);
  const before = structuredClone(barn.doc);
  for (const body of [
    {}, [], { specials: [] }, { stance: 'unknown' }, { stance: 7 }, { stance: null },
    { stance: 'balanced', specials: ['technique'] },
    { stance: 'balanced', moves: [] },
    { stance: 'balanced', moves: ['basic', 'basic'] },
    { stance: 'balanced', moves: ['capstone'] }, // not unlocked at Lv 4
    { stance: 'balanced', moves: ['basic', 'technique', 'coverage', 'parry', 'interrupt', 'capstone', 'extra'] }, // > 6 max, retired and unlearned
    { ...settings, xp: 99999 },
  ]) {
    const result = await owner.api('PATCH', '/api/barn/battle', body);
    assert.equal(result.status, 400, JSON.stringify(body));
    assert.deepEqual(barn.doc, before);
  }
  assert.equal((await owner.api('PATCH', '/api/barn/battle', { stance: 'defensive', moves: ['basic', 'coverage'] })).status, 200);
  const reloaded = new Barn({ store: new Store(dataDir), now: () => clock.now });
  assert.deepEqual(reloaded.view(owner.id).pen.battle, { stance: 'defensive', moves: ['basic', 'coverage'], specials: ['coverage'] });
});

test('paid open bouts use the chosen opponent, settle both wallets and award both bugs once', async t => {
  const f = await fixture(t);
  const { owner, other, barn, clock } = f;
  const pen = f.hatch(owner.id);
  pen.species = 'lamprima';
  pen.xp = xpFor(4) - 10;
  f.hatch(other.id, 10).species = 'lamprima'; barn.save();
  const opened = await post(owner, 100);
  assert.equal(opened.status, 200, JSON.stringify(opened.body));
  const listing = opened.body.openBout;
  assert.equal(listing.stake, 100); assert.equal(listing.fighter.level, 3);
  assert.equal(balance(f, owner), 900); assert.equal(balance(f, other), 1000);
  assert.equal(opened.body.pen.xp, xpFor(4) - 10); assert.equal(recordCount(opened.body.pen), 0);
  const available = (await other.api('GET', '/api/barn')).body;
  assert.equal(available.bouts.length, 1); assert.equal(available.bouts[0].id, listing.id);
  assert.equal(available.bouts[0].fighter.level, 3, 'high-level players can voluntarily join low-level bugs');
  assert.equal(available.openBout, null);
  assert.equal('seed' in available.bouts[0], false); assert.equal('email' in available.bouts[0], false);
  const joined = await join(other, listing.id);
  assert.equal(joined.status, 200, JSON.stringify(joined.body));
  const guestResult = joined.body.pen.lastBout;
  const host = (await owner.api('GET', '/api/barn')).body;
  const hostResult = host.pen.lastBout;
  assert.equal(host.openBout, null); assert.equal(host.bouts.length, 0);
  assert.equal(hostResult.id, listing.id); assert.equal(guestResult.id, listing.id);
  assert.equal(hostResult.you.name, guestResult.them.name); assert.equal(hostResult.them.name, guestResult.you.name);
  assert.deepEqual(hostResult.maxHp, [...guestResult.maxHp].reverse());
  hostResult.rounds.forEach((round, i) => {
    assert.equal(round.by, 1 - guestResult.rounds[i].by);
    assert.deepEqual(round.hp, [...guestResult.rounds[i].hp].reverse());
    assert.equal(round.line, guestResult.rounds[i].line);
  });
  assert.equal(host.pen.xp, xpFor(4) - 10 + earned(host.pen)); assert.equal(host.pen.level, 4); // win or lose (the two species are random, and one type may beat the other), a fight's XP takes it past level 4
  assert.equal(hostResult.you.level, 3); assert.equal(hostResult.levelBefore, 3); assert.equal(hostResult.levelAfter, 4);
  assert.equal(joined.body.pen.level, 10); assert.equal(joined.body.pen.xp, xpFor(10) + earned(joined.body.pen));
  // a level 10 against a level 3 is as lopsided as the line goes: the favourite puts up nine times the stake for a sliver of bonus XP
  assert.deepEqual([hostResult.line, guestResult.line], [0.1, 0.9]);
  assert.deepEqual([hostResult.stake, guestResult.stake, guestResult.against], [100, riskFor(100, 0.1), 100]);
  assert.equal(guestResult.xpEarned, earned({ lastBout: guestResult })); assert.ok(guestResult.xpEarned <= 3, 'a level 10 learns next to nothing from a level 3, win or lose');
  assert.equal(joined.body.pen.xpNext, xpFor(11));
  for (const [player, result] of [[owner, host], [other, joined.body]]) {
    assert.equal(result.pen.lastBout.xpEarned, earned(result.pen));
    assert.equal(recordCount(result.pen), 1);
    const bout = result.pen.lastBout, expectedNet = bout.result === 'won' ? bout.against : bout.result === 'lost' ? -bout.stake : 0;
    assert.equal(bout.net, expectedNet);
    assert.equal(bout.payout, expectedNet + bout.stake);
    assert.equal(balance(f, player), 1000 + expectedNet);
    // a loser that was knocked out: Bug Center first
    if (result.pen.fainted) assert.equal((await post(player)).status, 409);
  }
  assert.equal(balance(f, owner) + balance(f, other), 2000);
  const savedPlayers = structuredClone(f.service.store.players), savedPens = structuredClone(barn.doc.pens);
  assert.equal((await join(other, listing.id)).status, 200, 'retrying the accepted join returns its receipt');
  for (let i = 0; i < 3; i++) await Promise.all([owner.api('GET', '/api/barn'), other.api('GET', '/api/barn')]);
  assert.deepEqual(f.service.store.players, savedPlayers); assert.deepEqual(barn.doc.pens, savedPens);
  await f.restart();
  assert.deepEqual((await owner.api('GET', '/api/barn')).body.pen.lastBout, hostResult);
  assert.deepEqual((await other.api('GET', '/api/barn')).body.pen.lastBout, guestResult);
  assert.equal(balance(f, owner) + balance(f, other), 2000);
});

test('open bouts require authentication, valid stakes, a hatched living bug and available funds', async t => {
  const f = await fixture(t); const { owner, other, anon, barn } = f;
  assert.equal((await anon('POST', '/api/barn/bouts', { stake: 1 })).status, 401);
  assert.equal((await anon('POST', '/api/barn/bouts/missing/join', {})).status, 401);
  assert.equal((await anon('DELETE', '/api/barn/bouts/missing')).status, 401);
  assert.equal((await post(owner)).status, 404);
  barn.layEgg(owner.id); assert.equal((await post(owner)).status, 409);
  f.clock.now++; barn.view(owner.id);
  const young = await post(owner); assert.equal(young.status, 200, 'any hatched bug may bout, from level 1');
  assert.equal((await cancel(owner, young.body.openBout.id)).status, 200);
  barn.doc.pens[owner.id].xp = xpFor(3); barn.save();
  f.hatch(other.id, 3);
  const playersBefore = structuredClone(f.service.store.players), pensBefore = structuredClone(barn.doc.pens);
  for (const body of [{}, [], { stake: null }, { stake: true }, { stake: '10' }, { stake: -1 }, { stake: 0.001 }, { stake: 5 }, { stake: 25 }, { stake: 10.5 },
    { stake: 10000.01 }, { stake: 1e100 }, { stake: 1, playerId: other.id }, { stake: 1, winner: owner.id }]) {
    const result = await owner.api('POST', '/api/barn/bouts', body);
    assert.equal(result.status, 400, JSON.stringify(body));
    assert.deepEqual(f.service.store.players, playersBefore); assert.deepEqual(barn.doc.pens, pensBefore);
  }
  assert.equal((await post(owner, 1010)).status, 402);
  const opened = await post(owner, 1000);
  assert.equal(opened.status, 200); assert.equal(balance(f, owner), 0);
  const retry = await post(owner, 1000);
  assert.equal(retry.status, 200); assert.equal(retry.body.openBout.id, opened.body.openBout.id);
  assert.equal(balance(f, owner), 0, 'retrying the same listing does not debit again');
  assert.equal((await post(owner)).status, 409);
  assert.equal((await join(owner, opened.body.openBout.id)).status, 409);
  for (const body of [{ stake: 0 }, { playerId: owner.id }, { winner: other.id }, []]) {
    assert.equal((await join(other, opened.body.openBout.id, body)).status, 400);
  }
  f.service.getPlayer(other.id).bankroll = (await asked(other)) - 0.01; // a cent short of what the line asks
  assert.equal((await join(other, opened.body.openBout.id)).status, 402);
  assert.equal((await other.api('GET', '/api/barn')).body.bouts.length, 1);
  assert.equal((await owner.api('POST', '/api/barn/bout', {})).status, 409, 'old clients cannot trigger automatic opponents');
  assert.equal((await cancel(owner, opened.body.openBout.id)).status, 200);
  barn.doc.pens[owner.id].stage = 'dead'; barn.save();
  assert.equal((await post(owner)).status, 409);
});

test('posting freezes the advertised setup; cancellation and expiry refund without XP or cooldown', async t => {
  const f = await fixture(t); const { owner, other, barn, clock } = f;
  f.hatch(owner.id, 6); f.hatch(other.id, 6);
  const opened = await post(owner, 10); const id = opened.body.openBout.id;
  const beforeXp = opened.body.pen.xp;
  assert.equal((await owner.api('PATCH', '/api/barn/battle', { stance: 'aggressive' })).status, 409);
  assert.ok([403, 404].includes((await cancel(other, id)).status));
  const ownSecond = await post(other, 10); assert.equal(ownSecond.status, 200);
  assert.equal((await join(other, id)).status, 409, 'a player cannot keep a listing and join another bout');
  await cancel(other, ownSecond.body.openBout.id);
  barn.doc.pens[owner.id].xp = xpFor(10); barn.save();
  const advertised = (await other.api('GET', '/api/barn')).body.bouts.find(bout => bout.id === id);
  assert.deepEqual(advertised.fighter, opened.body.openBout.fighter, 'care progression cannot silently alter the advertised combat snapshot');
  const cancelled = await cancel(owner, id);
  assert.equal(cancelled.status, 200); assert.equal(balance(f, owner), 1000);
  assert.equal(cancelled.body.openBout, null);
  assert.equal(recordCount(cancelled.body.pen), 0); assert.equal(cancelled.body.pen.xp, xpFor(10));
  const reposted = await post(owner, 30); assert.equal(reposted.status, 200);
  const expiry = reposted.body.openBout.expiresAt;
  assert.equal(expiry - clock.now, 60 * 60e3);
  await f.restart();
  assert.equal((await owner.api('GET', '/api/barn')).body.openBout.id, reposted.body.openBout.id);
  clock.now = expiry;
  const after = (await owner.api('GET', '/api/barn')).body;
  assert.equal(after.openBout, null); assert.equal(after.bouts.length, 0);
  assert.equal(balance(f, owner), 1000); assert.equal(after.pen.xp, xpFor(10));
  assert.equal(recordCount(after.pen), 0);
  assert.ok((await join(other, reposted.body.openBout.id)).status >= 400);
  await owner.api('GET', '/api/barn'); assert.equal(balance(f, owner), 1000);
  assert.equal(beforeXp, xpFor(6));
});

test('escrow remains in net worth, stays private, and blocks account deletion until cancelled', async t => {
  const f = await fixture(t); const { owner } = f;
  f.hatch(owner.id);
  const opened = await post(owner, 100);
  const me = (await owner.api('GET', '/api/me')).body;
  assert.equal(me.worth.barnEscrow, 100); assert.equal(me.worth.total, 1000);
  const profile = (await f.anon('GET', `/api/players/${owner.id}/profile`)).body;
  assert.equal('barnEscrow' in profile.worth, false);
  const board = (await f.anon('GET', '/api/leaderboard')).body;
  assert.equal(board.rows.some(row => 'barnEscrow' in row), false);
  assert.equal((await owner.api('DELETE', '/api/me', { confirm: 'DELETE' })).status, 409);
  await cancel(owner, opened.body.openBout.id);
  assert.equal((await owner.api('DELETE', '/api/me', { confirm: 'DELETE' })).status, 200);
});

test('a dead or replaced host invalidates its listing and refunds the stake once', async t => {
  const f = await fixture(t); const { owner, other, barn } = f;
  const living = structuredClone(f.hatch(owner.id, 6)); f.hatch(other.id, 6);
  for (const invalidation of ['dead', 'replaced']) {
    barn.doc.pens[owner.id] = structuredClone(living); barn.save();
    const opened = await post(owner, 120);
    assert.equal(opened.status, 200); assert.equal(balance(f, owner), 880);
    if (invalidation === 'dead') barn.doc.pens[owner.id].stage = 'dead';
    else barn.doc.pens[owner.id].bornAt++;
    barn.save();
    assert.equal((await join(other, opened.body.openBout.id)).status, 409, invalidation);
    assert.equal(balance(f, owner), 1000); assert.equal(balance(f, other), 1000);
    const board = (await other.api('GET', '/api/barn')).body;
    assert.equal(board.bouts.length, 0); assert.equal(board.pen.xp, xpFor(6));
    assert.equal(barn.doc.pens[owner.id].xp, xpFor(6));
    assert.equal(recordCount(board.pen), 0); assert.equal(recordCount(barn.doc.pens[owner.id]), 0);
    assert.equal((await cancel(owner, opened.body.openBout.id)).status, 200, 'refund retry is harmless');
    assert.equal(balance(f, owner), 1000);
  }
  await f.restart();
  assert.equal(balance(f, owner), 1000); assert.equal(balance(f, other), 1000);
  assert.equal((await other.api('GET', '/api/barn')).body.bouts.length, 0);
});

test('only one competing join can claim an open bout, including a free bout', async t => {
  const f = await fixture(t); const { owner, other } = f;
  const third = await f.login('ThirdRancher');
  for (const player of [owner, other, third]) f.hatch(player.id, 3);
  const opened = await post(owner, 0); assert.equal(opened.status, 200);
  const results = await Promise.all([join(other, opened.body.openBout.id), join(third, opened.body.openBout.id)]);
  assert.equal(results.filter(result => result.status === 200).length, 1);
  assert.equal(results.filter(result => result.status >= 400).length, 1);
  const winnerIndex = results.findIndex(result => result.status === 200), participants = [other, third];
  const accepted = participants[winnerIndex], rejected = participants[1 - winnerIndex];
  const acceptedView = (await accepted.api('GET', '/api/barn')).body;
  assert.equal(acceptedView.pen.xp, xpFor(3) + earned(acceptedView.pen));
  assert.equal(acceptedView.pen.lastBout.stake, 0); assert.equal(acceptedView.pen.lastBout.net, 0);
  assert.equal((await rejected.api('GET', '/api/barn')).body.pen.xp, xpFor(3));
  assert.equal(recordCount((await rejected.api('GET', '/api/barn')).body.pen), 0);
  for (const player of [owner, other, third]) assert.equal(balance(f, player), 1000);
});

test('wins, losses and draws award both players; a draw returns both stakes', async t => {
  const f = await fixture(t); const { owner, other, barn, clock } = f;
  for (const player of [owner, other]) f.hatch(player.id, 6);
  const outcomes = new Set();
  let seed;
  barn.eggInt = n => seed % n;
  // 591 is a draw today; when a balance change moves it, the search finds the next one (and this test gets slow: put the new seed here)
  for (seed of [591, ...Array(1500).keys()]) {
    if (outcomes.size === 3) break;
    for (const player of [owner, other]) {
      const pen = barn.doc.pens[player.id];
      pen.xp = xpFor(6); pen.species = 'lamprima'; delete pen.faintedAt; delete pen.health; delete pen.healthLeft; // v76: a nurse visit between bouts (damage now stays after a bout)
      pen.battle = { stance: 'defensive', specials: ['technique', 'signature'] };
      pen.stats = Object.fromEntries(['hunger', 'mood', 'clean'].map(stat => [stat, { v: 0, at: clock.now }]));
    }
    barn.save(); const balances = [balance(f, owner), balance(f, other)];
    const opened = await post(owner, 10); assert.equal(opened.status, 200, JSON.stringify(opened.body));
    const accepted = await join(other, opened.body.openBout.id);
    assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
    const result = accepted.body.pen.lastBout.result; outcomes.add(result);
    assert.equal(accepted.body.pen.xp, xpFor(6) + earned(accepted.body.pen));
    { const pen = (await owner.api('GET', '/api/barn')).body.pen; assert.equal(pen.xp, xpFor(6) + earned(pen)); }
    assert.equal(balance(f, owner) + balance(f, other), 2000);
    if (result === 'draw') assert.deepEqual([balance(f, owner), balance(f, other)], balances);
  }
  assert.deepEqual([...outcomes].sort(), ['draw', 'lost', 'won']);
});

test('failed wallet persistence cannot publish, cancel or settle a wager', async t => {
  const f = await fixture(t); const { owner, other, barn, service } = f;
  f.hatch(owner.id, 6); f.hatch(other.id, 6);
  const commit = service.store.commitPlayerDrafts.bind(service.store);
  t.after(() => { service.store.commitPlayerDrafts = commit; });
  service.store.commitPlayerDrafts = () => { throw new Error('simulated wallet write failure'); };
  const before = structuredClone(service.store.players);
  assert.equal((await post(owner, 100)).status, 500); assert.deepEqual(service.store.players, before);
  service.store.commitPlayerDrafts = commit;
  const opened = await post(owner, 100); assert.equal(opened.status, 200);
  const escrow = structuredClone(service.store.players), pens = structuredClone(barn.doc.pens);
  service.store.commitPlayerDrafts = () => { throw new Error('simulated wallet write failure'); };
  assert.equal((await cancel(owner, opened.body.openBout.id)).status, 500);
  assert.equal((await join(other, opened.body.openBout.id)).status, 500);
  assert.deepEqual(service.store.players, escrow); assert.deepEqual(barn.doc.pens, pens);
  service.store.commitPlayerDrafts = commit;
  assert.equal((await join(other, opened.body.openBout.id)).status, 200);
  assert.equal(balance(f, owner) + balance(f, other), 2000);
});

test('durable settlement receipts recover XP and replay after a failed Barn write and restart', async t => {
  const f = await fixture(t); const { owner, other, barn, service, dataDir } = f;
  f.hatch(owner.id, 6); f.hatch(other.id, 6);
  const opened = await post(owner, 100); assert.equal(opened.status, 200);
  const pensBefore = structuredClone(barn.doc.pens);
  const diskBefore = fs.readFileSync(path.join(dataDir, 'barn.json'), 'utf8');
  const saveDoc = service.store.saveDoc.bind(service.store);
  service.store.saveDoc = (name, doc) => { if (name === 'barn') throw new Error('simulated Barn write failure'); return saveDoc(name, doc); };
  t.after(() => { service.store.saveDoc = saveDoc; });
  assert.equal((await join(other, opened.body.openBout.id)).status, 500);
  assert.equal(balance(f, owner) + balance(f, other), 2000, 'money has committed together despite the second-file failure');
  const committedPlayers = JSON.parse(JSON.stringify(service.store.players));
  assert.deepEqual(barn.doc.pens, pensBefore);
  assert.equal(fs.readFileSync(path.join(dataDir, 'barn.json'), 'utf8'), diskBefore);
  service.store.saveDoc = saveDoc;
  await f.restart();
  assert.equal((await join(other, opened.body.openBout.id)).status, 200);
  for (const player of [owner, other]) {
    const result = (await player.api('GET', '/api/barn')).body;
    assert.equal(result.pen.xp, xpFor(6) + earned(result.pen)); assert.equal(recordCount(result.pen), 1);
    assert.equal(result.pen.lastBout.id, opened.body.openBout.id);
  }
  assert.deepEqual(f.service.store.players, committedPlayers, 'recovery does not debit or pay again');
  const settledPens = structuredClone(f.barn.doc.pens);
  assert.equal((await join(other, opened.body.openBout.id)).status, 200);
  assert.deepEqual(f.barn.doc.pens, settledPens);
});

test('a failed second Barn write recovers only the unpaid pet reward after restart', async t => {
  const f = await fixture(t); const { owner, other, barn, service, dataDir } = f;
  f.hatch(owner.id, 6); f.hatch(other.id, 6);
  const opened = await post(owner, 100); assert.equal(opened.status, 200);
  const id = opened.body.openBout.id;
  const saveDoc = service.store.saveDoc.bind(service.store);
  let barnWrites = 0;
  service.store.saveDoc = (name, doc) => {
    if (name === 'barn' && ++barnWrites === 3) throw new Error('simulated second Barn write failure'); // write 1 keeps both bugs' health, then one per pet reward
    return saveDoc(name, doc);
  };
  t.after(() => { service.store.saveDoc = saveDoc; });
  assert.equal((await join(other, id)).status, 500);
  assert.equal(barnWrites, 3);
  assert.equal(barn.doc.pens[owner.id].xp, xpFor(6) + earned(barn.doc.pens[owner.id]));
  assert.equal(barn.doc.pens[owner.id].settledBoutId, id);
  assert.equal(barn.doc.pens[other.id].xp, xpFor(6));
  const diskPens = JSON.parse(fs.readFileSync(path.join(dataDir, 'barn.json'), 'utf8')).pens;
  assert.equal(diskPens[owner.id].settledBoutId, id); assert.equal(diskPens[other.id].settledBoutId, undefined);
  const committedPlayers = JSON.parse(JSON.stringify(service.store.players));
  assert.equal(balance(f, owner) + balance(f, other), 2000);
  service.store.saveDoc = saveDoc;
  await f.restart();
  assert.equal((await join(other, id)).status, 200);
  for (const player of [owner, other]) {
    const pen = (await player.api('GET', '/api/barn')).body.pen;
    assert.equal(pen.xp, xpFor(6) + earned(pen)); assert.equal(recordCount(pen), 1);
    assert.equal(pen.lastBout.id, id);
  }
  const settledPens = structuredClone(f.barn.doc.pens);
  assert.equal((await join(other, id)).status, 200);
  assert.deepEqual(f.barn.doc.pens, settledPens);
  assert.deepEqual(f.service.store.players, committedPlayers, 'neither participant is debited or paid again');
});

test('Barn Menace is earned at five wins and remains after later bouts', async t => {
  const { owner, barn, hatch } = await fixture(t);
  const pen = hatch(owner.id, 6);
  for (const wins of [4, 5, 6]) {
    pen.record = { w: wins, l: 8, d: 3 }; barn.save();
    const view = (await owner.api('GET', '/api/barn')).body.pen;
    assert.equal(view.title, wins >= 5 ? 'Barn Menace' : null);
    assert.deepEqual(view.record, pen.record);
  }
});

test('failed persistence leaves battle choices unchanged', async t => {
  const { owner, hatch, barn, service, dataDir } = await fixture(t);
  hatch(owner.id, 6);
  const before = structuredClone(barn.doc);
  const diskBefore = fs.readFileSync(path.join(dataDir, 'barn.json'), 'utf8');
  const saveDoc = service.store.saveDoc.bind(service.store);
  service.store.saveDoc = (name, doc) => { if (name === 'barn') throw new Error('simulated write failure'); return saveDoc(name, doc); };
  t.after(() => { service.store.saveDoc = saveDoc; });
  assert.equal((await owner.api('PATCH', '/api/barn/battle', { stance: 'aggressive' })).status, 500);
  assert.deepEqual(barn.doc, before);
  assert.equal(fs.readFileSync(path.join(dataDir, 'barn.json'), 'utf8'), diskBefore);
});

test('legacy creatures retain earned abilities and saved identity, XP, records and old replays', () => {
  const now = 1_800_000_000_000;
  const oldReplay = { at: now - 1000, seed: 'old', you: { name: 'Original' }, them: { name: 'Rival' }, rounds: [{ hp: [100, 80], line: 'Old combat log' }], result: 'won' };
  const pens = Object.fromEntries([1, 3, 5].map(level => [String(level), {
    stage: 'creature', species: ROSTER[0].id, name: `Original ${level}`, xp: xpFor(level), bornAt: now, fedAt: now, dayXpAt: now,
    cool: {}, stats: Object.fromEntries(['hunger', 'mood', 'clean'].map(stat => [stat, { v: 80, at: now }])),
    record: { w: 2, l: 1, d: 1 }, lastBout: structuredClone(oldReplay),
  }]));
  const before = structuredClone(pens);
  let saved = { pens, names: {}, count: {}, graves: {} };
  const store = { loadDoc: () => structuredClone(saved), saveDoc: (_name, doc) => { saved = structuredClone(doc); } };
  const barn = new Barn({ store, now: () => now, incubateMs: 1, eggInt: () => 0 });
  for (const [id, old] of Object.entries(before)) {
    const pen = barn.doc.pens[id];
    for (const key of Object.keys(old)) assert.deepEqual(pen[key], old[key], `${id}: ${key}`);
    const count = id === '1' ? 1 : id === '3' ? 2 : 3;
    assert.equal(pen.legacyAbilities, count);
    assert.equal(barn.view(id).pen.abilities.filter(move => move.unlocked).length, Math.max(count, 2) + (NORMALS[ROSTER[0].id][1] <= Number(id) ? 1 : 0), 'nothing learned is lost, and every bug now starts with its strike and technique');
  }
  assert.deepEqual(new Barn({ store, now: () => now }).doc, barn.doc, 'migration is idempotent');
  barn.layEgg('new');
  const later = new Barn({ store, now: () => now + 1, incubateMs: 1, eggInt: () => 0 });
  const newborn = later.view('new').pen;
  const expectNewborn = ['basic', 'technique', ...(NORMALS[newborn.species]?.[1] <= 1 ? ['normal'] : [])];
  assert.equal(newborn.level, 1); assert.deepEqual(newborn.abilities.filter(move => move.unlocked).map(move => move.id), expectNewborn, 'a newborn knows its unlocked level-1 moves');
  assert.equal(later.doc.pens.new.legacyAbilities, undefined);
});

const challenge = (player, to, stake = 0) => player.api('POST', '/api/barn/challenges', { to, stake });
const drop = (player, id) => player.api('DELETE', `/api/barn/challenges/${id}`);

test('the ring lists every living bug of a visible owner, even to a player with no bug, without needs or XP', async t => {
  const f = await fixture(t); const { owner, other, barn, service, hatch, login } = f;
  const watcher = await login('NoBugRancher'), hiddenOne = await login('HiddenRancher'), young = await login('YoungRancher'), eggy = await login('EggRancher'), late = await login('LateRancher');
  hatch(owner.id, 6); hatch(other.id, 4); hatch(hiddenOne.id, 5); hatch(young.id, 1); hatch(late.id, 7);
  barn.layEgg(eggy.id);
  service.getPlayer(hiddenOne.id).hidden = true;
  barn.doc.pens[late.id].stage = 'dead'; barn.save();
  const view = (await watcher.api('GET', '/api/barn')).body;
  assert.equal(view.pen, null);
  assert.deepEqual(view.roster.map(bug => bug.ownerId), [owner.id, other.id, young.id], 'highest level first; eggs, the dead and hidden owners are left out');
  for (const bug of view.roster) assert.deepEqual(Object.keys(bug).sort(), ['fainted', 'fights', 'health', 'hp', 'hurt', 'id', 'level', 'maxHp', 'name', 'owner', 'ownerId', 'record', 'species', 'style']);
  assert.deepEqual(view.roster.map(bug => [bug.owner, bug.level, bug.fights]), [['BugOwner', 6, true], ['OtherRancher', 4, true], ['YoungRancher', 1, true]]);
  assert.deepEqual(view.challenges, { incoming: [], outgoing: [] }); assert.deepEqual(view.fights, []);
  assert.deepEqual(Object.keys(view.vsPeople).sort(), [owner.id, other.id, young.id].sort(), 'a record against people for each listed owner');
  barn.battleLog.record({ id: 'b1', type: 'bout', winner: 0, sides: [{ pid: owner.id, name: 'BugOwner' }, { pid: other.id, name: 'OtherRancher' }] });
  barn.battleLog.record({ id: 'w1', type: 'wild', winner: 0, sides: [{ pid: owner.id, name: 'BugOwner' }, { pid: null, name: 'A wild bug' }] });
  const after = (await watcher.api('GET', '/api/barn')).body.vsPeople;
  assert.deepEqual([after[owner.id], after[other.id]], [{ w: 1, l: 0, d: 0 }, { w: 0, l: 1, d: 0 }], 'people only: the wild bug does not count');
  const seen = (await other.api('GET', '/api/barn')).body.rivals;
  assert.deepEqual(seen[owner.id].h2h, { w: 0, l: 1, d: 0, last: { at: seen[owner.id].h2h.last.at, result: 'lost', yours: null, theirs: null } }, 'your record against them, from your corner');
  assert.equal(seen[young.id].h2h, null, 'never fought');
  assert.equal(seen[owner.id].avatar.kind, 'gen', 'their face, as on the leaderboard');
  assert.equal((await watcher.api('POST', '/api/barn/challenges', { to: owner.id, stake: 0 })).status, 404, 'no bug, no challenge');
});
test('the ring prices one bug at a time: GET /api/barn carries no odds, GET /api/barn/odds those of the picked bug', async t => {
  const f = await fixture(t); const { owner, other, barn, service, hatch, login } = f;
  const hiddenOne = await login('HiddenRancher'), knocked = await login('KnockedRancher');
  const mine = hatch(owner.id, 5), theirs = hatch(other.id, 5), idOf = (pen) => pen.eggAt || pen.bornAt; hatch(hiddenOne.id, 5); hatch(knocked.id, 5);
  service.getPlayer(hiddenOne.id).hidden = true;
  barn.doc.pens[knocked.id].faintedAt = f.clock.now; barn.save();
  const view = (await owner.api('GET', '/api/barn')).body;
  assert.ok(view.roster.length >= 3 && view.roster.every((bug) => !('line' in bug)), 'the poll never runs a line');
  const odds = (await owner.api('GET', `/api/barn/odds?bug=${idOf(mine)}`)).body;
  assert.equal(String(odds.bug), String(idOf(mine)));
  assert.deepEqual(Object.keys(odds.lines), [`${other.id}:${idOf(theirs)}`], 'only bugs it could call out: not its own, nor a hidden owner nor a fainted one');
  const win = odds.lines[`${other.id}:${idOf(theirs)}`];
  assert.ok(win >= 0.1 && win <= 0.9);
  const back = (await other.api('GET', `/api/barn/odds?bug=${idOf(theirs)}`)).body.lines[`${owner.id}:${idOf(mine)}`];
  assert.equal(Math.round((win + back) * 100), 100, 'the same line from either corner');
  assert.deepEqual((await owner.api('GET', '/api/barn/odds?bug=12345')).body, { bug: null, lines: {} }, 'not one of yours: nothing');
  assert.deepEqual(Object.keys((await owner.api('GET', `/api/barn/odds?bug=${idOf(mine)}&owner=${other.id}`)).body.lines), [`${other.id}:${idOf(theirs)}`], 'a friend\'s sheet: only their bugs');
  assert.deepEqual((await owner.api('GET', `/api/barn/odds?bug=${idOf(mine)}&owner=${knocked.id}`)).body.lines, {}, 'nobody else is priced');
  assert.equal((await f.anon('GET', `/api/barn/odds?bug=${idOf(mine)}`)).status, 401);
});

test('a challenge holds no money, needs a living bug on both sides and can be withdrawn, declined or left to lapse', async t => {
  const f = await fixture(t); const { anon, owner, other, barn, hatch, login, clock } = f;
  assert.equal((await anon('POST', '/api/barn/challenges', { to: other.id, stake: 0 })).status, 401);
  hatch(owner.id, 6); hatch(other.id, 2);
  for (const body of [[], {}, { to: other.id }, { to: 5, stake: 0 }, { to: other.id, stake: -1 }, { to: other.id, stake: 0.001 }, { to: other.id, stake: 25 }, { to: other.id, stake: 10001 }, { to: other.id, stake: 0, extra: 1 }]) {
    assert.equal((await owner.api('POST', '/api/barn/challenges', body)).status, 400, JSON.stringify(body));
  }
  assert.equal((await challenge(owner, owner.id)).status, 409);
  assert.equal((await challenge(owner, 'nobody')).status, 404);
  barn.doc.pens[other.id].xp = xpFor(3); barn.save();
  assert.equal((await challenge(owner, other.id, 5000)).status, 402);
  const sent = await challenge(owner, other.id, 100);
  assert.equal(sent.status, 200);
  const made = sent.body.challenges.outgoing[0];
  assert.equal(made.expiresAt - made.at, CHALLENGE_OPEN_MS);
  assert.equal(balance(f, owner), 1000, 'nothing is held'); assert.equal(sent.body.openBout, null);
  assert.equal((await challenge(owner, other.id, 100)).body.challenges.outgoing.length, 1, 'asking twice is one challenge');
  assert.equal((await challenge(owner, other.id, 50)).status, 409);
  const theirs = (await other.api('GET', '/api/barn')).body;
  assert.deepEqual(theirs.challenges.incoming.map(c => [c.id, c.from, c.fromName, c.toName, c.stake]), [[made.id, owner.id, 'BugOwner', 'OtherRancher', 100]]);
  assert.equal((await other.api('GET', '/api/me')).body.barnChallenges, 1); assert.equal((await owner.api('GET', '/api/me')).body.barnChallenges, 0);
  const third = await login('ThirdRancher'); hatch(third.id, 3);
  assert.equal((await drop(third, made.id)).status, 404); assert.equal((await accept(third, made.id)).status, 409);
  assert.equal((await accept(owner, made.id)).status, 409, 'the sender cannot accept it for them');
  assert.equal((await drop(other, made.id)).body.challenges.incoming.length, 0);
  assert.equal((await drop(other, made.id)).status, 200, 'declining twice is harmless');
  assert.equal((await owner.api('GET', '/api/barn')).body.challenges.outgoing.length, 0);
  // One per rival bug, as many rivals as you like.
  const fourth = await login('FourthRancher'), fifth = await login('FifthRancher'); hatch(fourth.id, 3); hatch(fifth.id, 3);
  for (const target of [other, third, fourth, fifth]) assert.equal((await challenge(owner, target.id)).status, 200);
  const mine = (await owner.api('GET', '/api/barn')).body.challenges.outgoing;
  assert.equal((await drop(owner, mine[0].id)).body.challenges.outgoing.length, 3);
  // A bug that dies takes its challenges with it; the rest lapse after a day.
  barn.doc.pens[third.id].stage = 'dead'; barn.save();
  assert.deepEqual((await owner.api('GET', '/api/barn')).body.challenges.outgoing.map(c => c.to), [fourth.id, fifth.id]);
  clock.now += CHALLENGE_OPEN_MS;
  assert.equal((await fourth.api('GET', '/api/me')).body.barnChallenges, 0);
  assert.equal((await owner.api('GET', '/api/barn')).body.challenges.outgoing.length, 0);
});

test('the Barn button counts open bouts for a bug that can fight, and a fight decided while you were away', async t => {
  const f = await fixture(t); const { owner, other, hatch, login } = f;
  const waiting = async player => (await player.api('GET', '/api/barn/waiting')).body.challenges;
  hatch(owner.id, 3); hatch(other.id, 3);
  const bugless = await login('NoBug');
  const posted = await post(owner, 0);
  assert.equal(await waiting(other), 1); assert.equal(await waiting(owner), 0, 'not your own'); assert.equal(await waiting(bugless), 0);
  await cancel(owner, posted.body.openBout.id);
  assert.equal(await waiting(other), 0);
  const id = (await challenge(owner, other.id)).body.challenges.outgoing[0].id;
  assert.equal(await waiting(other), 1);
  assert.equal((await accept(other, id)).status, 200);
  assert.equal(await waiting(other), 0, 'the one who accepted watched it');
  assert.equal(await waiting(owner), 1);
  assert.equal((await owner.api('GET', '/api/barn')).body.unseenBout, false, 'only the Barn page clears it');
  assert.equal(await waiting(owner), 1);
  assert.equal((await owner.api('GET', '/api/barn?seen=1')).body.unseenBout, true);
  assert.equal(await waiting(owner), 0); assert.equal((await owner.api('GET', '/api/barn?seen=1')).body.unseenBout, false);
});

test('accepting a challenge takes both stakes then, settles once and puts the fight on the public record', async t => {
  const f = await fixture(t); const { anon, owner, other, barn, hatch, login, clock } = f;
  hatch(owner.id, 6); hatch(other.id, 6);
  const id = (await challenge(owner, other.id, 100)).body.challenges.outgoing[0].id;
  assert.equal((await accept(other, id, { stake: 1 })).status, 400);
  // A bout posted by either side has to go first.
  const mine = await post(other, 0); assert.equal((await accept(other, id)).status, 409); await cancel(other, mine.body.openBout.id);
  const theirs = await post(owner, 0); const blocked = await accept(other, id);
  assert.equal(blocked.status, 409); assert.match(blocked.body.error, /BugOwner has a bout posted/); await cancel(owner, theirs.body.openBout.id);
  // Either side short of the stake, or the challenger's bug fainted since.
  f.service.getPlayer(owner.id).bankroll = 50;
  const broke = await accept(other, id); assert.equal(broke.status, 409); assert.equal(broke.body.error, "BugOwner can't cover $100 right now.");
  f.service.getPlayer(owner.id).bankroll = 1000; f.service.getPlayer(other.id).bankroll = 5; // less than the line can ask against $100 ($11 for a 90% favourite's opponent): the two species are random
  assert.equal((await accept(other, id)).status, 402);
  f.service.getPlayer(other.id).bankroll = 1000;
  barn.doc.pens[owner.id].faintedAt = clock.now; barn.save();
  const resting = await accept(other, id); assert.equal(resting.status, 409);
  assert.match(resting.body.error, /BugOwner's .+ fainted — they need the Bug Center first/);
  assert.doesNotMatch(resting.body.error, /\byour\b/i);
  delete barn.doc.pens[owner.id].faintedAt; barn.save();
  assert.equal(balance(f, owner) + balance(f, other), 2000); assert.equal(barn.doc.challenges.length, 1, 'a refused accept leaves the challenge standing');

  const done = await accept(other, id);
  assert.equal(done.status, 200, JSON.stringify(done.body));
  const result = done.body.pen.lastBout.result;
  // the challenger named $100; the challenged put up what the line asked
  const { stake: risk, against, line } = done.body.pen.lastBout;
  assert.deepEqual([against, risk], [100, riskFor(100, (100 - Math.round(line * 100)) / 100)]);
  assert.equal(balance(f, other), { won: 1100, lost: cents(1000 - risk), draw: 1000 }[result]); assert.equal(balance(f, owner) + balance(f, other), 2000);
  assert.equal(done.body.challenges.incoming.length, 0);
  for (const player of [owner, other]) {
    const pen = (await player.api('GET', '/api/barn')).body.pen;
    assert.equal(pen.xp, xpFor(6) + earned(pen)); assert.equal(recordCount(pen), 1);
    assert.equal(pen.lastBout.id, id);
  }
  const players = JSON.parse(JSON.stringify(f.service.store.players)), pens = structuredClone(barn.doc.pens);
  assert.equal((await accept(other, id)).status, 200, 'a retry is answered without another fight');
  assert.deepEqual(JSON.parse(JSON.stringify(f.service.store.players)), players); assert.deepEqual(barn.doc.pens, pens);

  // Anyone signed in can see that it happened and watch it, without setups, condition or wallets.
  const watcher = await login('NoBugRancher');
  const seen = (await watcher.api('GET', '/api/barn')).body.fights;
  assert.equal(seen.length, 1);
  assert.deepEqual(seen[0].sides.map(side => [side.ownerId, side.owner, side.level]), [[owner.id, 'BugOwner', 6], [other.id, 'OtherRancher', 6]]);
  assert.equal(seen[0].pot, cents(100 + risk)); assert.equal(seen[0].winner, { won: 1, lost: 0, draw: null }[result]);
  const replay = await watcher.api('GET', `/api/barn/fights/${id}`);
  assert.equal(replay.status, 200); assert.equal(replay.body.pot, cents(100 + risk)); assert.ok(replay.body.rounds.length > 0);
  assert.equal(replay.body.you.owner, 'BugOwner'); assert.equal(replay.body.result, { won: 'lost', lost: 'won', draw: 'draw' }[result]);
  for (const fighter of [replay.body.you, replay.body.them]) for (const key of Object.keys(fighter)) assert.ok(['level', 'name', 'owner', 'species', 'style'].includes(key), key);
  for (const secret of ['payout', 'stance', 'specials', 'mood', 'bankroll']) assert.ok(!JSON.stringify(replay.body).includes(`"${secret}"`), secret);
  assert.equal((await anon('GET', `/api/barn/fights/${id}`)).status, 401);
  assert.equal((await watcher.api('GET', '/api/barn/fights/nope')).status, 404);
});

test('posted bouts reach the public record too, which keeps only the latest twenty', async t => {
  const f = await fixture(t); const { owner, other, barn, hatch } = f;
  hatch(owner.id, 3); hatch(other.id, 3);
  const old = Array.from({ length: FIGHT_LOG }, (_, i) => ({ id: `old-${i}`, at: i, stake: 0, winner: null, maxHp: [1, 1], rounds: [],
    sides: [{ ownerId: 'a', owner: 'A', fighter: { name: 'x', species: ROSTER[0].id, level: 3 } }, { ownerId: 'b', owner: 'B', fighter: { name: 'y', species: ROSTER[0].id, level: 3 } }] }));
  barn.doc.fights = old; barn.save();
  const opened = await post(owner, 0);
  const joined = await join(other, opened.body.openBout.id);
  assert.equal(joined.status, 200);
  assert.equal(joined.body.fights.length, FIGHT_LOG);
  assert.equal(joined.body.fights[0].id, opened.body.openBout.id);
  assert.deepEqual(joined.body.fights[0].sides.map(side => side.ownerId), [owner.id, other.id], 'the host is in the first corner');
  assert.equal(joined.body.fights.at(-1).id, `old-${FIGHT_LOG - 2}`);
});


test('accept errors name the other player, and incoming challenges carry a wait without being dropped', async t => {
  const f = await fixture(t); const { owner, other, barn, hatch, login } = f;
  const third = await login('ThirdRancher');
  hatch(owner.id, 6); hatch(other.id, 6); hatch(third.id, 4);
  const id = (await challenge(owner, other.id, 100)).body.challenges.outgoing[0].id;

  f.service.getPlayer(owner.id).bankroll = 50;
  const brokeView = (await other.api('GET', '/api/barn')).body.challenges.incoming[0];
  assert.equal(brokeView.wait, "Waiting — BugOwner can't cover $100");
  f.service.getPlayer(owner.id).bankroll = 1000;

  barn.doc.pens[owner.id].faintedAt = 1; barn.save();
  const faintView = (await other.api('GET', '/api/barn')).body.challenges.incoming[0];
  assert.match(faintView.wait, /Waiting — BugOwner's .+ needs the Bug Center/);
  delete barn.doc.pens[owner.id].faintedAt; barn.save();

  const listed = await post(third, 0);
  const going = await owner.api('POST', `/api/barn/bouts/${listed.body.openBout.id}/join`, {});
  assert.equal(going.status, 200, JSON.stringify(going.body));
  assert.ok(barn.fights.fightOf(owner.id), 'the challenger is in a live fight');
  const incoming = (await other.api('GET', '/api/barn')).body.challenges.incoming[0];
  assert.equal(incoming.wait, 'Waiting — BugOwner is in a fight');
  const ownerRow = (await other.api('GET', '/api/barn')).body.roster.find((bug) => bug.ownerId === owner.id);
  assert.equal(ownerRow.inRing, true);
  const blocked = await other.api('POST', `/api/barn/challenges/${id}/accept`, {});
  assert.equal(blocked.status, 409);
  assert.equal(blocked.body.error, 'BugOwner is already in a fight with ThirdRancher.');
  assert.doesNotMatch(blocked.body.error, /\byour\b/i);
  assert.equal(barn.doc.challenges.length, 1, 'a live fight does not drop the waiting challenge');
});

test('a challenge refuses a fainted target, and expireBouts only drops dead or lapsed ones', async t => {
  const f = await fixture(t); const { owner, other, barn, hatch, clock } = f;
  hatch(owner.id, 6); hatch(other.id, 6);
  barn.doc.pens[other.id].faintedAt = clock.now; barn.save();
  const refused = await challenge(owner, other.id, 0);
  assert.equal(refused.status, 409);
  assert.match(refused.body.error, /fainted\. They need the Bug Center first/);
  delete barn.doc.pens[other.id].faintedAt; barn.save();

  const sent = await challenge(owner, other.id, 0);
  assert.equal(sent.status, 200);
  assert.equal(barn.doc.challenges.length, 1);
  barn.doc.pens[owner.id].faintedAt = clock.now; barn.save();
  barn.expireBouts();
  assert.equal(barn.doc.challenges.length, 1, 'a faint does not lapse the challenge');
  delete barn.doc.pens[owner.id].faintedAt; barn.save();

  barn.doc.pens[other.id].stage = 'dead'; barn.save();
  barn.expireBouts();
  assert.equal(barn.doc.challenges.length, 0, 'a dead bug lapses the challenge');

  barn.doc.pens[other.id].stage = 'creature'; barn.save();
  const again = await challenge(owner, other.id, 0);
  assert.equal(again.status, 200);
  clock.now += CHALLENGE_OPEN_MS + 1;
  barn.expireBouts();
  assert.equal(barn.doc.challenges.length, 0, 'a day-old challenge lapses');
});

test('rivalBusyMessage never says your to mean the other player', () => {
  const rival = { name: 'KeetchBeast' };
  assert.equal(rivalBusyMessage(rival, { message: 'One of your bugs is in the ring right now.' }, { opponent: 'Christopher' }),
    'KeetchBeast is already in a fight with Christopher.');
  assert.equal(rivalBusyMessage(rival, { message: 'One of your bugs is in the ring right now.' }),
    'KeetchBeast is already in a fight.');
  assert.equal(rivalBusyMessage(rival, { message: 'Polyphylla fainted. Take it to the Bug Center first.' }),
    "KeetchBeast's Polyphylla fainted — they need the Bug Center first.");
  assert.equal(rivalBusyMessage(rival, { message: HEESHEE_NO_BATTLE }),
    "KeetchBeast's bug is with the Heeshee Mazode.");
  for (const msg of [
    'One of your bugs is in the ring right now.',
    'Polyphylla fainted. Take it to the Bug Center first.',
    HEESHEE_NO_BATTLE,
    'It is resting. For good.',
    'Eggs do not fight. Mostly.',
    'Bouts open at level 1.',
    'Your barn is empty. Keep an eye out in the mines.',
  ]) {
    assert.doesNotMatch(rivalBusyMessage(rival, { message: msg }, { opponent: 'Christopher' }), /\byour\b/i, msg);
  }
});
