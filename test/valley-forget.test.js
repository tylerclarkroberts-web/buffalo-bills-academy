import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { createApp } from '../server/app.js';
import { earnShaft } from './support/shaft.js';
import { Barn } from '../server/barn.js';
import { World, newWorld } from '../server/valley/world.js';

function fixture() {
  const now = 2400e6 + 1200000;
  const world = new World(newWorld(now), () => now, () => assert.fail('Deleting a miner must never bank their pack'));
  const join = id => world.connect(id, id, { species: 'lamprima', level: 5, bornAt: now });
  const miner = join('gone'), rival = join('kept');
  world.step();
  return { world, miner, rival };
}

test('deleting a miner clears admissions, rescues, invitations and pair cooldowns even after a normal exit', () => {
  const { world, miner, rival } = fixture();
  const { doc } = world;
  doc.admissions = { gone: 1, kept: 1 };
  doc.rescues.gone = { id: 'old-run' };
  doc.pairs = { 'gone:kept': 42, 'another:gone': 42, 'gone2:kept': 100 };
  world.duel(miner, rival, false);
  assert.equal(rival.invite.id, miner.id);
  world.disconnect(miner.id);
  assert.equal(world.players.gone, undefined);
  world.dirty = false;
  assert.equal(world.forget(miner.id), true);
  assert.ok(world.dirty);
  assert.equal(rival.invite, null);
  assert.deepEqual(doc.admissions, { kept: 1 });
  assert.deepEqual(doc.rescues, {});
  assert.deepEqual(doc.pairs, { 'gone2:kept': 100 });
  assert.deepEqual(Object.keys(doc.profiles), ['kept']);
  assert.equal(world.forget(miner.id), false);
});

test('deleting a miner mid-duel restores the other player without retaining a target or pending attack', () => {
  const { world, miner, rival } = fixture();
  rival.partner.hp = 33;
  world.duel(miner, rival, false);
  world.duel(rival, miner, true);
  assert.equal(rival.duel, miner.id);
  rival.partner.swing = { id: miner.partner.id, at: world.t + .15 };
  world.forget(miner.id);
  assert.equal(world.online.has(miner.id), false);
  assert.equal(world.players.gone, undefined);
  assert.equal(rival.partner.hp, 33);
  assert.equal(rival.duel, null);
  assert.equal(rival.target, null);
  assert.equal(rival.partner.swing, null);
});

test('deleting a contested miner forfeits that claim, clears aggro and leaves earlier catches with the survivor', () => {
  const { world, miner, rival } = fixture();
  const boot = world.wilds.find(w => w.boot);
  for (const p of [miner, rival]) {
    Object.assign(p, { x: boot.x, z: boot.z, safe: false, haul: [{ species: 'isotelus', id: p.id }] });
  }
  boot.owner = miner.id;
  miner.hunt = boot.id;
  world.contest(rival, boot);
  assert.equal(boot.contest.id, rival.id);
  const other = world.wilds.find(w => w !== boot && !w.hidden);
  other.aggro = miner.id;
  other.aim = { x: miner.x, z: miner.z };
  world.forget(miner.id);
  assert.equal(boot.owner, rival.id);
  assert.equal(boot.contest, null);
  assert.equal(other.aggro, null);
  assert.equal(other.aim, null);
  assert.deepEqual(rival.haul, [{ species: 'isotelus', id: 'kept' }]);
  assert.ok(!JSON.stringify(world.doc).includes('"gone"'));
});

test('an empty Barn still removes a deleted miner’s fossil cooldown and field receipt in one write', () => {
  let writes = 0;
  const store = {
    loadDoc: () => ({ tailings: { gone: 42, kept: 45 }, valleyReceipts: { gone: { run: 'first' }, kept: { run: 'second' } } }),
    saveDoc(name, data) {
      assert.equal(name, 'barn');
      assert.deepEqual(data.tailings, { kept: 45 });
      assert.deepEqual(data.valleyReceipts, { kept: { run: 'second' } });
      writes++;
    },
  };
  const barn = new Barn({ store, now: Date.now });
  barn.seenAt.set('gone', Date.now());
  barn.forget('gone');
  barn.forget('gone');
  assert.equal(writes, 1);
  assert.equal(barn.seenAt.has('gone'), false);
  assert.equal(barn.doc.valleyReceipts.gone, undefined);
  assert.equal(barn.doc.tailings.gone, undefined);
});

test('self-delete disconnects a live miner and removes the saved trip, pending ticket and Barn receipts', async t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-del-valley-'));
  const codeword = randomUUID();
  const { app, service, valley, shutdown } = createApp({ dataDir, devLogin: true,
    env: { SHAFT_13_OPEN: 'playtest', SHAFT_13_CODEWORD: codeword } });
  const server = app.listen(0, '127.0.0.1');
  valley.attach(server);
  t.after(() => {
    shutdown();
    server.close();
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  let cookie = '';
  const send = (path, body, method = 'POST') => fetch(base + path, {
    method, headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body),
  });
  const login = await send('/auth/dev', { name: 'Miner', email: 'miner@example.test' });
  const { id } = await login.json();
  cookie = login.headers.get('set-cookie').split(';')[0];
  service.barn.adopt(id, { species: 'lamprima', level: 8, wildId: 'starter', battleId: 'first' });
  assert.equal((await send('/api/valley/unlock', { codeword })).status, 200);
  assert.ok(valley.world.doc.admissions[id]);
  earnShaft(service.barn, id);
  service.barn.depositValley(id, 'banked', [{ species: 'isotelus', level: 2 }]);
  service.barn.siftTailings(id);
  const ticket = async () => {
    const response = await send('/api/valley/enter', {});
    assert.equal(response.status, 200);
    return (await response.json()).ticket;
  };
  const first = await ticket();
  const ws = new WebSocket(base.replace('http:', 'ws:') + '/api/valley/live', { origin: base });
  await once(ws, 'open');
  ws.send(first);
  await once(ws, 'message', { signal: AbortSignal.timeout(5000) });
  const pending = await ticket();
  assert.ok(valley.tickets.has(pending) && valley.clients.has(id));
  const closed = once(ws, 'close', { signal: AbortSignal.timeout(5000) });
  const response = await send('/api/me', { confirm: 'DELETE' }, 'DELETE');
  assert.equal(response.status, 200);
  await closed;
  assert.ok(!valley.tickets.has(pending) && !valley.clients.has(id));
  assert.ok(!valley.world.players[id] && !valley.world.online.has(id));
  const stored = service.store.loadDoc('valley');
  assert.ok(!stored.profiles[id] && !stored.runs[id] && !stored.admissions?.[id]);
  const barn = service.store.loadDoc('barn');
  for (const key of ['pens', 'bench', 'dex', 'tailings', 'valleyReceipts', 'shaftOfferings']) assert.ok(!barn[key][id], key);
});
