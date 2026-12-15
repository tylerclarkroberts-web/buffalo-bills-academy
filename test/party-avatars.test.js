// Pure unit tests for THE GFR Party photo + General Store wear SVG/canvas compositor, and HTTP integration tests
// verifying /api/party and /api/party/tables/:code pass photo + wear metadata for seated players and Connor/Breiden
// while keeping painted cast / generated avatars for non-photo players and CPU cousins.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PNG } from 'pngjs';
import { createApp } from '../server/app.js';
import { client } from './helpers.js';
import { buildHead, OUT_W, OUT_H } from '../client/src/avatar/facepoly.js';
import { castOf, castTable, headOf } from '../client/src/party/p5/art.js';
import { hasPhoto, photoUrl, hasWear, wearKey, headWearSvg, bodySvg, bustLayout, HEAD_VB, BODY_VB } from '../client/src/party/p5/avatar.js';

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

test('hasPhoto / photoUrl distinguish photo avatars from generated/bot seats, and castTable keeps painted portraits for non-photos', () => {
  const photo = { id: 'p-1', name: 'Alice', avatar: { kind: 'photo', v: 42 } };
  const gen = { id: 'p-2', name: 'Bob', avatar: { kind: 'gen', seed: 'p-2' } };
  const bot = { id: 'partybot-ABCDE-1', name: 'Cousin Earwig', bot: true, avatar: { kind: 'gen', seed: 'Cousin Earwig' } };

  assert.equal(hasPhoto(photo), true);
  assert.equal(photoUrl(photo), '/api/avatars/p-1.png?v=42');
  assert.equal(hasPhoto(gen), false);
  assert.equal(photoUrl(gen), null);
  assert.equal(hasPhoto(bot), false);

  const casts = castTable([gen, bot]);
  assert.equal(casts.length, 2);
  assert.match(casts[0], /^[LMD]\d$/);
  assert.match(casts[1], /^[LMD]\d$/);
  assert.notEqual(casts[0], casts[1]);
  assert.equal(headOf({ ...gen, cast: casts[0] }), `/party-art/cast/${casts[0]}-head.webp`);
  assert.equal(castOf({ ...bot, cast: casts[1] }), casts[1]);
});

test('headWearSvg and bodySvg serialize all 7 General Store slots with expanded viewBoxes, PHOTO_FIT, kebab-case SVG attrs and XML escaping', () => {
  const wear = {
    hat: { shape: 'propeller', c: '#2060d0', c2: '#f0d020', fit: { x: 2, y: -3, s: 1.1 } },
    eyes: { shape: 'round', c: '#2a2a2a', c2: '#bfe8ff' },
    face: { shape: 'handlebar', c: '#3a2416' },
    neck: { shape: 'bowtie', c: '#c02030' },
    body: { shape: 'vest', c: '#5a1a1a', c2: '#d8b050' },
    skin: { shape: 'rainbow', c: '#ff00aa' },
    acc: { shape: 'parrot', c: '#40c040' },
  };
  assert.equal(hasWear({ avatar: { wear } }), true);
  assert.equal(hasWear({ avatar: { kind: 'gen' } }), false);
  assert.match(wearKey(wear), /hat:propeller.*2,-3,1\.1/);

  const hwPhoto = headWearSvg(wear, true);
  assert.ok(hwPhoto);
  assert.match(hwPhoto, new RegExp(`viewBox="${HEAD_VB.x} ${HEAD_VB.y} ${HEAD_VB.w} ${HEAD_VB.h}"`));
  assert.match(hwPhoto, /scale\(1\.42\)/, 'PHOTO_FIT applied for hat');
  assert.match(hwPhoto, /scale\(1\.5\)/, 'PHOTO_FIT applied for eyes');
  assert.match(hwPhoto, /scale\(1\.35\)/, 'PHOTO_FIT applied for face');
  assert.match(hwPhoto, /scale\(1\.1\)/, 'custom fit applied');
  assert.match(hwPhoto, /fill-opacity="0\.35"/);
  assert.match(hwPhoto, /stroke-width="1\.4"/);
  assert.match(hwPhoto, /style="transform-origin:30px -6px"/);
  assert.doesNotMatch(hwPhoto, /strokeWidth|fillOpacity|className|data-test/);

  const hwGen = headWearSvg(wear, false);
  assert.ok(hwGen);
  assert.doesNotMatch(hwGen, /scale\(1\.42\)/, 'non-photo does not apply PHOTO_FIT');

  const bSvg = bodySvg(wear, '#21c7b8', '#e5b899');
  assert.match(bSvg, new RegExp(`viewBox="${BODY_VB.x} ${BODY_VB.y} ${BODY_VB.w} ${BODY_VB.h}"`));
  assert.match(bSvg, /<clipPath id="w-shoulder">/);
  assert.match(bSvg, /clip-path="url\(#w-shoulder\)"/);
  assert.match(bSvg, /<rect x="42" y="62" width="16" height="22"/);

  // XML escaping in attributes/text (e.g. malicious/special characters in colors)
  const xssSvg = headWearSvg({ hat: { shape: 'tophat', c: '#111" onclick="x', c2: '#fff' } }, true);
  assert.match(xssSvg, /&quot;/);
  assert.doesNotMatch(xssSvg, /onclick="x"/);

  const layout = bustLayout(240, 288);
  assert.ok(layout.eyeY > 0.35 && layout.eyeY < 0.65);

  const headLayout = bustLayout(320, 368);
  assert.ok(Math.abs(headLayout.oy + 36 * headLayout.hs - 190.4) < 12, 'eye line aligns with drawAnimeHead');
  assert.ok(Math.abs(headLayout.oy + 78 * headLayout.hs - 275.2) < 12, 'chin aligns with drawAnimeHead');
  assert.ok(headLayout.oy - 39.6 * headLayout.hs > 8, 'leaves top headroom for tall hats');
});

test('GET /api/party and /api/party/tables/:code carry photo + General Store wear for players and cast, and gen for non-photos/CPUs', async (t) => {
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
  assert.equal(lobby.body.cast.connor.avatar.kind, 'photo');
  assert.equal(lobby.body.cast.connor.id, connor.id);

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
  assert.equal(view.body.cast.connor.avatar.kind, 'photo');
  assert.equal(view.body.cast.connor.avatar.wear.hat.shape, 'wizard');
  assert.equal(view.body.boss.avatar.kind, 'photo');
});
