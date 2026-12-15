// GFR Party photo avatars: which seats count as selfies, and the API carrying photo + General Store wear for
// seated players and the CPU boss, while CPUs and non-photo players stay generated.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PNG } from 'pngjs';
import { createApp } from '../server/app.js';
import { client } from './helpers.js';
import { buildHead, OUT_W, OUT_H } from '../client/src/avatar/facepoly.js';
import { hasPhoto, photoUrl } from '../client/src/party/p5/avatar.js';

function renderedHeadPng() {
  const data = new Uint8ClampedArray(OUT_W * OUT_H * 4), alpha = new Uint8ClampedArray(OUT_W * OUT_H);
  for (let y = 0; y < OUT_H; y++) for (let x = 0; x < OUT_W; x++) {
    const i = y * OUT_W + x;
    const kept = x >= 70 && x < 170 && y >= 45 && y < 245;
    data.set(kept ? [200, 140, 90, 255] : [11, 244, 35, 255], i * 4);
    alpha[i] = kept ? 255 : 0;
  }
  const head = buildHead({ width: OUT_W, height: OUT_H, data }, alpha);
  const png = PNG.sync.write({ width: head.width, height: head.height, data: Buffer.from(head.pixels) });
  return `data:image/png;base64,${png.toString('base64')}`;
}

test('hasPhoto / photoUrl tell photo avatars from generated and bot seats', () => {
  const photo = { id: 'p-1', name: 'Alice', avatar: { kind: 'photo', v: 42 } };
  const gen = { id: 'p-2', name: 'Bob', avatar: { kind: 'gen', seed: 'p-2' } };
  const bot = { id: 'partybot-ABCDE-1', name: 'Cousin Earwig', bot: true, avatar: { kind: 'gen', seed: 'Cousin Earwig' } };

  assert.equal(hasPhoto(photo), true);
  assert.equal(photoUrl(photo), '/api/avatars/p-1.png?v=42');
  assert.equal(hasPhoto(gen), false);
  assert.equal(photoUrl(gen), null);
  assert.equal(hasPhoto(bot), false);

});

test('GET /api/party and /api/party/tables/:code carry photo + General Store wear for players and the boss, and gen for non-photos/CPUs', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'party-avatars-'));
  const app = createApp({
    dataDir,
    env: { ...process.env, PARTY_TICK_MS: '0', BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '', PARTY_ALLOWLIST: '*' },
  });
  const server = await new Promise((r) => { const s = app.app.listen(0, () => r(s)); });
  t.after(async () => { app.shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api`, anon = client(base);
  const mk = async (name) => { const r = await anon.post('/players', { name }); return { ...r.body, api: client(base, r.body.token) }; };

  const alice = await mk('Alice');
  const bob = await mk('Bob');
  const connor = await mk('Connor');
  app.party.cast = { breiden: [], connor: [connor.id] };

  const giveAndWear = async (p, itemIds) => {
    const pl = app.service.store.players[p.id];
    app.service.accounts.ensure(pl);
    app.service.accounts.change(pl, 5000, 'dev', 'test cash');
    for (const id of itemIds) {
      assert.equal((await p.api.post('/shop/buy', { id })).status, 200);
      assert.equal((await p.api.post('/shop/equip', { id })).status, 200);
    }
  };

  const png = renderedHeadPng();
  assert.equal((await alice.api.post('/me/avatar', { kind: 'photo', png })).status, 200);
  await giveAndWear(alice, ['hat-cowboy-sand', 'eyes-shades', 'face-handlebar', 'neck-bowtie-0']);

  assert.equal((await connor.api.post('/me/avatar', { kind: 'photo', png })).status, 200);
  await giveAndWear(connor, ['hat-wizard-midnight']);

  const lobby = await alice.api.get('/party');
  assert.equal(lobby.status, 200);
  assert.equal(lobby.body.boss.avatar.kind, 'photo');
  assert.equal(lobby.body.boss.avatar.wear.hat.shape, 'wizard');

  const created = await alice.api.post('/party/tables', { rounds: 6, cpu: 1 });
  assert.equal(created.status, 200);
  const code = created.body.code;
  assert.equal((await bob.api.post(`/party/tables/${code}/join`)).status, 200);

  const view = await alice.api.get(`/party/tables/${code}`);
  assert.equal(view.status, 200);
  const aliceSeat = view.body.seats.find((s) => s.id === alice.id);
  const bobSeat = view.body.seats.find((s) => s.id === bob.id);
  const cpuSeat = view.body.seats.find((s) => s.bot);

  assert.equal(aliceSeat.avatar.kind, 'photo');
  assert.equal(aliceSeat.avatar.wear.hat.shape, 'cowboy');
  assert.equal(aliceSeat.avatar.wear.eyes.shape, 'shades');
  assert.equal(aliceSeat.avatar.wear.face.shape, 'handlebar');
  assert.equal(aliceSeat.avatar.wear.neck.shape, 'bowtie');

  assert.equal(bobSeat.avatar.kind, 'gen');
  assert.equal(cpuSeat.avatar.kind, 'gen');
  assert.equal(view.body.boss.avatar.wear.hat.shape, 'wizard');
  assert.equal(view.body.boss.avatar.kind, 'photo');
});
