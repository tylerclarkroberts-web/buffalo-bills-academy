// The grand prize for winning a tourney table: a Champion's Cup per level. Cosmetic only; no money moves.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { TOURNEY_LEVELS } from '../server/tourney.js';
import { TourneyChamps, HEADSUP_CUP_COOLDOWN_MS } from '../server/tourneyChamps.js';
import { client } from './helpers.js';

async function boot(t, dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'poker-tprize-'))) {
  const clock = { now: 1_800_000_000_000 };
  const { app, service, shutdown } = createApp({ dataDir, env: {}, marketSources: {}, snapshots: false, now: () => clock.now });
  const server = await new Promise((resolve) => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => {
    shutdown(); server.closeAllConnections?.(); await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const anon = client(base);
  const player = async (name, fund = 0) => {
    const { body } = await anon.post('/players', { name });
    const p = service.getPlayer(body.id);
    service.accounts.ensure(p);
    if (fund) service.accounts.change(p, fund, 'test', 'Test funding');
    return { ...body, p, api: client(base, body.token) };
  };
  const advance = (ms) => { clock.now += ms; service.runDue(); };
  return { service, anon, player, advance, clock, dataDir };
}
const totalMoney = (service, ids) => ids.reduce((a, id) => a + service.getPlayer(id).bankroll + service.chipsInPlay(id), 0);
const ledgerKinds = (service, ids) => ids.flatMap((id) => service.getPlayer(id).txns.map((x) => x.kind || x.type || x.note));

// Two players go all-in at a level until one of them holds every chip (a split pot just plays another hand).
async function playToSweep(s, level, a, b) {
  const code = (await a.api.post('/tourney/' + level + '/sit')).body.code;
  await b.api.post('/tourney/' + level + '/sit');
  for (let i = 0; i < 30; i++) {
    s.advance(6000);
    let tb = s.service.getTable(code);
    if (tb.sweep && tb.sweep.winner) return { code, tb };
    if (!tb.hand) { for (const u of [a, b]) { const st = tb.seats.find((x) => x?.playerId === u.id); if (st && st.stack === 0) await u.api.post('/tables/' + code + '/rebuy'); } continue; }
    const actor = tb.seats[tb.hand.toAct].playerId;
    const first = actor === a.id ? a : b; const second = first === a ? b : a;
    await first.api.post('/tables/' + code + '/action', { type: 'allin' });
    tb = s.service.getTable(code);
    if (tb.hand) await second.api.post('/tables/' + code + '/action', { type: 'call' });
    tb = s.service.getTable(code);
    if (tb.sweep?.winner) return { code, tb };
  }
  throw new Error('no sweep after 30 hands');
}

test('a clean sweep at a tourney table makes its winner champion, once, with no money moved', async (t) => {
  const s = await boot(t); const a = await s.player('Ann'); const b = await s.player('Bob');
  const ids = [a.id, b.id]; const before = totalMoney(s.service, ids);
  const { code, tb } = await playToSweep(s, 'cellar', a, b);
  const winner = tb.sweep.winner.playerId; const loser = winner === a.id ? b : a; const win = winner === a.id ? a : b;
  const champs = s.service.tourneyChamps;
  assert.equal(champs.total(winner), 1, 'one cup for the winner');
  assert.equal(champs.total(loser.id), 0, 'nothing for the busted player');
  assert.equal(champs.doc.tally[winner].cellar, 1);
  assert.equal(champs.doc.wins.length, 1);
  // saving the table again, or more traffic on it, never counts the same sweep twice
  s.service.mutate(code, () => {}); s.service.mutate(code, () => {});
  assert.equal(champs.total(winner), 1);
  assert.equal(champs.record(s.service.getTable(code)), null, 'recording the same sweep again does nothing');
  // money: only the poker engine moved chips; the prize added no ledger entry and no balance
  assert.equal(totalMoney(s.service, ids), before, 'no money made or lost');
  const kinds = ledgerKinds(s.service, ids).join(' ');
  assert.ok(!/champion|cup|prize/i.test(kinds), 'no prize entry in any ledger');
  // the winner (only) is offered the card on the table, and sees the cup on the profile and leaderboard
  const winView = (await win.api.get('/tables/' + code)).body;
  assert.equal(winView.tourney.win.level, 'cellar');
  assert.equal(winView.tourney.win.first, true);
  assert.equal(winView.tourney.win.victims, 1);
  const loseView = (await loser.api.get('/tables/' + code)).body;
  assert.equal(loseView.tourney.win, undefined);
  const prof = (await win.api.get('/profile')).body;
  assert.equal(prof.tourney.total, 1);
  assert.deepEqual(prof.tourney.levels.map((l) => l.wins), [1, 0, 0, 0, 0, 0]);
  assert.equal((await loser.api.get('/profile')).body.tourney.total, 0);
  const board = (await win.api.get('/leaderboard')).body;
  assert.equal(board.rows.find((r) => r.id === winner).cups, 1);
  assert.equal(board.rows.find((r) => r.id === loser.id).cups, 0);
});

test('the Hall of Champions on the tourney lobby shows the reigning champion and the most titles per level', async (t) => {
  const s = await boot(t); const a = await s.player('Ann'); const b = await s.player('Bob');
  const empty = (await s.anon.get('/tourney')).body.hall;
  assert.equal(empty.levels.length, 6);
  assert.ok(empty.levels.every((l) => l.reigning === null && l.most === null && l.wins === 0), 'nobody holds a cup yet');
  const { tb } = await playToSweep(s, 'cellar', a, b);
  const winner = tb.sweep.winner.playerId;
  const lobby = (await s.anon.get('/tourney')).body;
  const cellar = lobby.hall.levels.find((l) => l.id === 'cellar');
  assert.equal(cellar.reigning.playerId, winner);
  assert.equal(cellar.most.playerId, winner);
  assert.equal(cellar.most.wins, 1);
  assert.equal(lobby.hall.levels.find((l) => l.id === 'saloon').reigning, null, 'other rooms stay empty');
  assert.equal(lobby.mine, null, 'signed-out visitors have no case');
  assert.equal((await (winner === a.id ? a : b).api.get('/tourney')).body.mine.total, 1);
});

test('cups are kept per level, the Grand Slam needs all six, and the record survives a restart', async (t) => {
  const s = await boot(t); const a = await s.player('Ann');
  const champs = s.service.tourneyChamps;
  const fake = (level, n) => ({
    code: 'T' + level, tourney: level, seats: [{ playerId: a.id, stack: 900 }, null],
    sweep: { id: 'T' + level + ':' + n + ':1', at: s.clock.now, winner: { seat: 0, playerId: a.id, name: 'Ann' }, victims: [{ seat: 1, playerId: 'x', name: 'Zed' }, { seat: 2, playerId: 'y', name: 'Yan' }] },
  });
  for (const l of TOURNEY_LEVELS.slice(0, 5)) assert.ok(champs.record(fake(l.id, 1)));
  assert.equal(champs.forPlayer(a.id).grandSlam, false, 'five of six is not a slam');
  assert.equal(champs.record(fake('cellar', 1)), null, 'the same sweep is not counted twice');
  assert.ok(champs.record(fake('cellar', 2)), 'a later sweep at the same table is another cup');
  assert.equal(champs.doc.tally[a.id].cellar, 2);
  assert.ok(champs.record(fake('backroom', 1)));
  const mine = champs.forPlayer(a.id);
  assert.equal(mine.grandSlam, true);
  assert.equal(mine.total, 7);
  assert.equal(champs.hall().grandSlams[0].playerId, a.id);
  assert.equal(champs.hall().levels.find((l) => l.id === 'cellar').most.wins, 2);
  // a table that is not a tourney table, or has no victims, never makes a champion
  assert.equal(champs.record({ ...fake('cellar', 9), tourney: undefined }), null);
  assert.equal(champs.record({ ...fake('cellar', 9), sweep: { ...fake('cellar', 9).sweep, victims: [] } }), null);
  assert.equal(champs.record({ ...fake('nowhere', 9) }), null);
  // reload from disk: the same cups
  const again = new TourneyChamps({ store: s.service.store, now: () => s.clock.now });
  assert.equal(again.forPlayer(a.id).total, 7);
  assert.equal(again.record(fake('cellar', 2)), null, 'still remembers the last sweep it counted at each table');
  assert.ok(fs.existsSync(path.join(s.dataDir, 'tourney-champs.json')), 'its own file, players.json is untouched by the prize');
});

test('the winner card goes away after a day and only the winner ever gets one', async (t) => {
  const s = await boot(t); const a = await s.player('Ann');
  const champs = s.service.tourneyChamps;
  const table = { code: 'TCARD', tourney: 'parlor', seats: [{ playerId: a.id, stack: 2000 }, null],
    sweep: { id: 'TCARD:3:1', at: s.clock.now, winner: { seat: 0, playerId: a.id, name: 'Ann' }, victims: [{ seat: 1, playerId: 'x', name: 'Zed' }] } };
  assert.equal(champs.winCard(table, a.id), null, 'no card until the win is recorded');
  champs.record(table);
  const card = champs.winCard(table, a.id);
  assert.deepEqual([card.level, card.tier, card.name, card.wins, card.first, card.victims], ['parlor', 3, "Gold Digger's Den", 1, true, 1]);
  assert.equal(champs.winCard(table, 'someone-else'), null);
  s.clock.now += 25 * 3600e3;
  assert.equal(champs.winCard(table, a.id), null, 'a day later the card is gone, the cup stays');
  assert.equal(champs.total(a.id), 1);
});

test('the Hall of Champions names co-leaders for each cup, newest latest win first, with avatars and a roll of honour', async (t) => {
  const s = await boot(t); const a = await s.player('Ann'); const b = await s.player('Bob');
  const champs = s.service.tourneyChamps;
  const empty = champs.hall().levels.find((l) => l.id === 'saloon');
  assert.deepEqual(empty.leaders, [], 'an unclaimed cup has no leaders');
  assert.deepEqual(empty.roll, []);
  assert.equal(empty.most, null);
  const win = (level, who, n) => ({
    code: 'T' + level, tourney: level, seats: [{ playerId: who.id, stack: 900 }, null],
    sweep: { id: 'T' + level + ':' + who.id + ':' + n, at: s.clock.now, winner: { seat: 0, playerId: who.id, name: who.p.name }, victims: [{ seat: 1, playerId: 'x', name: 'Zed' }] },
  });
  champs.record(win('saloon', a, 1)); s.advance(HEADSUP_CUP_COOLDOWN_MS + 60_000);
  champs.record(win('saloon', b, 1)); s.advance(HEADSUP_CUP_COOLDOWN_MS + 60_000);
  champs.record(win('saloon', a, 2)); s.advance(HEADSUP_CUP_COOLDOWN_MS + 60_000);
  champs.record(win('saloon', b, 2)); // Bob and Ann both have 2; Bob's latest win is newest
  const saloon = (await s.anon.get('/tourney')).body.hall.levels.find((l) => l.id === 'saloon');
  assert.equal(saloon.most.playerId, b.id, 'a tie goes to whoever won most recently');
  assert.deepEqual(saloon.leaders.map((p) => p.playerId), [b.id, a.id]);
  assert.ok(saloon.leaders.every((p) => p.wins === 2));
  assert.ok(saloon.most.avatar && typeof saloon.most.avatar.kind === 'string', 'the top winner carries the avatar payload the Bust draws');
  assert.equal(saloon.roll.length, 4);
  assert.equal(saloon.roll[0].playerId, b.id, 'roll of honour is newest first');
  assert.equal(typeof saloon.blurb, 'string');
});
