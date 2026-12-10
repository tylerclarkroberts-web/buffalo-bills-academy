// Party mode stub (client/src/partymode/rules.js): turn rotation, round ends, the minigame slot and the hidden route.
// The rules are pure and client-side; nothing here touches money, accounts or saved player data.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createGame, roll, endTurn, finishMinigame, standings, BOARD, GOLDEN_SPOTS } from '../client/src/partymode/rules.js';
import { createApp } from '../server/app.js';

const seats = (...ids) => ids.map((character) => ({ character }));
/** Roll and hand over, `n` times. */
function playTurns(g, n) { for (let i = 0; i < n; i++) { g = endTurn(roll(g)); } return g; }

test('party mode: seats roll in order and the die goes back to seat 0 after the last seat', () => {
  let g = createGame({ seats: seats('guntrad', 'ratjar', 'the-foreman'), rounds: 5, seed: 1 });
  assert.equal(g.turn, 0); assert.equal(g.round, 1); assert.equal(g.phase, 'roll');
  g = playTurns(g, 1); assert.equal(g.turn, 1); assert.equal(g.round, 1);
  g = playTurns(g, 1); assert.equal(g.turn, 2);
  g = playTurns(g, 1);
  assert.equal(g.phase, 'minigame', 'after the last seat the round ends in the minigame slot');
  assert.equal(g.round, 1);
  g = finishMinigame(g);
  assert.equal(g.phase, 'roll'); assert.equal(g.turn, 0); assert.equal(g.round, 2);
});

test('party mode: two seats alternate; four seats go 0-1-2-3-0', () => {
  let two = createGame({ seats: seats('guntrad', 'ratjar'), seed: 2 });
  const order = [];
  for (let i = 0; i < 4; i++) { order.push(two.turn); two = endTurn(roll(two)); if (two.phase === 'minigame') two = finishMinigame(two); }
  assert.deepEqual(order, [0, 1, 0, 1]);
  let four = createGame({ seats: seats('a', 'b', 'c', 'd'), seed: 3 });
  const o4 = [];
  for (let i = 0; i < 5; i++) { o4.push(four.turn); four = endTurn(roll(four)); if (four.phase === 'minigame') four = finishMinigame(four); }
  assert.deepEqual(o4, [0, 1, 2, 3, 0]);
});

test('party mode: rolling twice or ending a turn before rolling does nothing', () => {
  const g = createGame({ seats: seats('guntrad', 'ratjar'), seed: 4 });
  assert.equal(endTurn(g), g, 'cannot end a turn before rolling');
  const r = roll(g);
  assert.equal(r.phase, 'moved');
  assert.equal(roll(r), r, 'one roll per turn');
  assert.equal(finishMinigame(r), r);
});

test('party mode: the game ends after the last round, and standings rank by Golden Bugs then coins', () => {
  let g = createGame({ seats: seats('guntrad', 'ratjar'), rounds: 3, seed: 5 });
  for (let i = 0; i < 50 && g.phase !== 'over'; i++) { if (g.phase === 'roll') g = roll(g); else if (g.phase === 'moved') g = endTurn(g); else g = finishMinigame(g); }
  assert.equal(g.phase, 'over'); assert.equal(g.round, 3);
  g.players[0].golden = 0; g.players[0].coins = 50;
  g.players[1].golden = 1; g.players[1].coins = 0;
  assert.deepEqual(standings(g).map((p) => [p.seat, p.rank]), [[1, 1], [0, 2]], 'a Golden Bug beats a pile of coins');
});

test('party mode: the dice are seeded, moves stay on the loop, and the Golden Bug sits on a golden spot', () => {
  const a = playTurns(createGame({ seats: seats('guntrad', 'ratjar'), seed: 42 }), 6);
  const b = playTurns(createGame({ seats: seats('guntrad', 'ratjar'), seed: 42 }), 6);
  assert.deepEqual(a.players.map((p) => [p.pos, p.coins]), b.players.map((p) => [p.pos, p.coins]));
  for (const p of a.players) assert.ok(p.pos >= 0 && p.pos < BOARD.length && p.coins >= 0);
  assert.ok(GOLDEN_SPOTS.includes(a.goldenAt));
  assert.throws(() => createGame({ seats: seats('guntrad') }), /2 to 4/);
});

test('party mode: /party-mode is a 404 for anyone off the GFR Party allowlist, and served to allowlisted accounts', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-mode-'));
  const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-mode-www-'));
  fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>app</title>');
  const env = { ...process.env, PARTY_TICK_MS: '0', BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '' };
  delete env.PARTY_ALLOWLIST;
  const app = createApp({ dataDir, staticDir, env, devLogin: false }); // production default: Tyler only
  const server = await new Promise((r) => { const s = app.app.listen(0, () => r(s)); });
  t.after(async () => { app.shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); fs.rmSync(staticDir, { recursive: true, force: true }); });
  const root = `http://127.0.0.1:${server.address().port}`;
  const anon = await fetch(`${root}/party-mode`);
  assert.equal(anon.status, 404);
  assert.doesNotMatch(await anon.text(), /party/i);
  const mk = await fetch(`${root}/api/players`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Stranger' }) });
  const { token } = await mk.json();
  const stranger = await fetch(`${root}/party-mode`, { headers: { authorization: `Bearer ${token}` } });
  assert.equal(stranger.status, 404);
});

test('party mode: an allowlisted account gets the app shell at /party-mode', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-mode-'));
  const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-mode-www-'));
  fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>app</title>');
  const env = { ...process.env, PARTY_TICK_MS: '0', BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '', PARTY_ALLOWLIST: '*' };
  const app = createApp({ dataDir, staticDir, env, devLogin: false });
  const server = await new Promise((r) => { const s = app.app.listen(0, () => r(s)); });
  t.after(async () => { app.shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); fs.rmSync(staticDir, { recursive: true, force: true }); });
  const root = `http://127.0.0.1:${server.address().port}`;
  const mk = await fetch(`${root}/api/players`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Tester' }) });
  const { token } = await mk.json();
  assert.equal((await fetch(`${root}/party-mode`)).status, 404, 'signed out is a 404 even when the allowlist is *');
  const r = await fetch(`${root}/party-mode`, { headers: { authorization: `Bearer ${token}` } });
  assert.equal(r.status, 200);
  assert.match(await r.text(), /<title>app<\/title>/);
});
