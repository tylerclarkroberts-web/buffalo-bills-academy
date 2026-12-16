// node scripts/stress-valley.mjs
// Full camp, real 20 Hz controls, compressed sockets and on-disk recovery.
// Only setup (partners, field cargo and positions) is staged. No live server or accounts.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { WebSocket } from 'ws';
import { createApp } from '../server/app.js';
import { earnShaft } from '../test/support/shaft.js';
import { Store } from '../server/store.js';
import { acidCart } from '../server/valley/catalog.js';
import { individual } from '../server/valley/expedition.js';
import { plots } from '../server/valley/land.js';

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'shaft-13-stress-'));
const env = { SHAFT_13_OPEN: 'public', EVENT_THEME: 'off' };
let api, server, base;
async function start() {
  api = createApp({ dataDir, devLogin: true, env, snapshots: false, marketSources: {} });
  server = api.app.listen(0, '127.0.0.1');
  api.valley.attach(server);
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port;
  assert.ok(api.valley.open);
}
async function stop() {
  if (!server) return;
  api.shutdown();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  server = null;
}
async function restart(checkpoint) {
  await stop();
  // Reproduce the window between a committed Barn or wallet receipt
  // and its acknowledgement in the valley save, in our disposable store.
  if (checkpoint) new Store(dataDir).saveDoc('valley', checkpoint);
  await start();
}

async function post(url, body, cookie) {
  const res = await fetch(base + url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(cookie && { cookie }) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  assert.equal(res.status, 200, url);
  return res;
}
async function account(i) {
  const name = 'Miner' + i;
  const res = await post('/auth/dev', { name, email: name + '@example.test' });
  const cookie = res.headers.get('set-cookie').split(';')[0];
  const { id } = await res.json();
  api.service.barn.adopt(id, { wildId: name, battleId: name, species: i % 2 ? 'lamprima' : 'pyrops', level: 7 });
  earnShaft(api.service.barn, id);
  return { id, cookie };
}
async function connect({ id, cookie }) {
  const { ticket } = await (await post('/api/valley/enter', {}, cookie)).json();
  const socket = new WebSocket(base.replace('http:', 'ws:') + '/api/valley/live', { origin: base });
  await once(socket, 'open', { signal: AbortSignal.timeout(10000) });
  assert.ok(socket.extensions.includes('permessage-deflate'));
  const c = {
    id,
    socket,
    gaps: [],
    sent: new Map(),
    echoes: [],
    bytes: 0,
    compact: 0,
    frames: 0,
    send(msg) {
      socket.send(JSON.stringify(msg));
    },
  };
  socket.on('close', (code) => {
    c.code = code;
  });
  socket.on('message', (buf) => {
    const raw = JSON.parse(buf);
    if (raw.me !== id || raw.rescue) {
      c.invalid = true;
      return;
    }
    if (!c.state) {
      if (!raw.home || !raw.plots) c.invalid = true;
      c.send({ act: 'compact' });
    } else {
      c.gaps.push(performance.now() - c.last);
      if (!raw.home && !raw.plots) c.compact++;
      raw.home ??= c.state.home;
      raw.plots ??= c.state.plots;
    }
    c.last = performance.now();
    c.state = raw;
    c.self = raw.players.find((p) => p.id === id);
    // Several controls may land before the next simulation snapshot.
    // Measure the newest heading that was actually echoed, once per yaw.
    const yaw = c.self?.yaw;
    const sent = c.sent.get(yaw);
    if (sent != null) {
      c.echoes.push(c.last - sent);
      c.sent.delete(yaw);
    }
    c.frames++;
    c.bytes += buf.length;
  });
  socket.send(ticket);
  return c;
}

async function until(label, predicate) {
  const end = performance.now() + 10000;
  while (!predicate()) {
    assert.ok(performance.now() < end, 'timeout waiting for ' + label);
    await sleep(20);
  }
}
const crew = [];
let clients;
async function join() {
  clients = await Promise.all(crew.map(connect));
  await until('full camp', () => clients.every((c) => c.state?.players.length === crew.length));
  assert.equal(new Set(clients.map((c) => c.state.slot)).size, crew.length);
  assert.ok(clients.every((c) => c.self && !c.invalid));
}

async function duels() {
  for (let i = 0; i < clients.length; i += 2) clients[i].send({ act: 'duel', id: clients[i + 1].id });
  await until('invites', () => clients.every((c, i) => i % 2 === 0 || c.state.invite?.id === clients[i - 1].id));
  for (let i = 1; i < clients.length; i += 2) clients[i].send({ act: 'accept', id: clients[i - 1].id });
  await until('four concurrent duels', () => clients.every((c, i) => c.self.duel === clients[i ^ 1].id));

  // Move for three heartbeat intervals. Keep percentiles diagnostic so
  // a slow CI machine isn't judged against a local-machine time budget.
  const start = performance.now();
  let moves = 0;
  while (performance.now() < start + 15000) {
    const phase = (performance.now() - start) / 420;
    for (const [i, c] of clients.entries()) {
      assert.ok(!c.invalid && !c.code && c.self && c.state.players.length === clients.length);
      const yaw = (phase + i) % (Math.PI * 2);
      c.sent.set(yaw, performance.now());
      c.send({ act: 'move', yaw, x: Math.sin(yaw), z: -Math.cos(yaw) });
      if (moves % 60 === 0 && c.self.duel) c.send({ act: moves % 120 ? 'skill' : 'guard' });
    }
    moves++;
    await sleep(50);
  }
  for (const c of clients) {
    c.send({ act: 'yield' });
    c.send({ act: 'move', yaw: 0, x: 0, z: 0 });
  }
  await until('all miners stopped', () => clients.every((c) => !c.self.duel && !c.self.speed));
  assert.ok(clients.every((c) => !c.invalid && c.compact > 0 && c.echoes.length > 0 && c.state.safe));
  const gaps = clients.flatMap((c) => c.gaps).sort((a, b) => a - b);
  const echoes = clients.flatMap((c) => c.echoes).sort((a, b) => a - b);
  const frames = clients.reduce((n, c) => n + c.frames, 0);
  const bytes = clients.reduce((n, c) => n + c.bytes, 0);
  console.log(
    'Full camp: %d moves, %d frames, %d B/frame before compression, p95 gap %d ms, max %d ms, p95 heading echo %d ms',
    moves * clients.length,
    frames,
    Math.round(bytes / frames),
    Math.round(gaps[Math.floor(gaps.length * 0.95)]),
    Math.round(gaps.at(-1)),
    Math.round(echoes[Math.floor(echoes.length * 0.95)])
  );
}

async function reconnect() {
  const { world } = api.valley;
  for (const [i, m] of crew.entries()) {
    const p = world.players[m.id];
    m.run = p.run;
    m.specimen = { ...individual('darwinylus', p.run), discoverer: p.name, caught: world.t, area: 0 };
    Object.assign(p, {
      x: i * 2 - 7,
      z: 74,
      safe: false,
      acid: { origin: { x: 170, z: 13 }, value: acidCart.value },
      haul: [{ id: randomUUID(), species: 'darwinylus', level: 2, specimen: m.specimen }],
    });
    p.items.wood = i + 1;
    Object.assign(p.partner, { x: p.x + 1, z: p.z });
  }
  const pack = world.dinosaurs.arrive(0, 'velociraptor', world.t - 5);
  Object.assign(pack, { x: 0, z: 88, yaw: 0 });
  pack.wings.forEach((wing, i) => Object.assign(wing, { x: i ? 2 : -2, z: 91, yaw: 0 }));
  await until('shared raptors', () => clients.every((c) => c.state.haul.length && c.state.dinosaurs.filter(d=>d.pack===pack.id).length === 3));
  const quarry = clients.filter((c) => c.state.dinosaurs.some((d) => d.pack===pack.id && d.targeting));
  assert.equal(quarry.length, 1, 'a single warning for a shared pack');
  for (const c of clients) {
    assert.ok(c.state.dinosaurs.every((d) => !('target' in d)));
    assert.ok(c.state.players.every((p) => !('haul' in p || 'items' in p || 'acid' in p)));
    c.socket.terminate();
  }
  await until('eight dropped sockets', () => !world.online.size);
  await join();
  checkHauls();
  await restart();
  await join();
  checkHauls();
  console.log('One private warning, eight simultaneous reconnects, same miners and cargo after restart.');
}
function checkHauls() {
  for (const [i, c] of clients.entries()) {
    const { state } = c;
    assert.equal(api.valley.world.players[c.id].run, crew[i].run);
    assert.deepEqual(
      state.haul.map((o) => o.specimen),
      [crew[i].specimen]
    );
    assert.equal(state.items.wood, i + 1);
    assert.equal(state.acid.value, acidCart.value);
    assert.equal(api.service.barn.bugs(c.id).length, 1);
  }
}

async function recover() {
  for (const { id } of crew) {
    const p = api.valley.world.players[id];
    Object.assign(p, { x: acidCart.x, z: acidCart.z });
  }
  const arriving = structuredClone(api.valley.world.doc);
  await until('eight deposits', () => clients.every((c) => c.state.safe && c.state.home.acid && !c.state.haul.length));
  await restart(arriving);
  await join();
  for (const c of clients) {
    const p = api.valley.world.players[c.id];
    Object.assign(p, { x: acidCart.x, z: acidCart.z });
    c.send({ act: 'load' });
  }
  await until('all carts latched', () => clients.every((c) => c.state.home.acid?.loaded));
  const loaded = structuredClone(api.valley.world.doc);
  for (const [i, c] of clients.entries()) {
    crew[i].balance = api.service.store.players[c.id].bankroll;
    c.send({ act: 'ship' });
    c.send({ act: 'ship' }); // Touch double-tap while waiting for the next 10 Hz frame.
  }
  await until('eight shipments', () => clients.every((c) => c.state.home.lastShipment && !c.state.home.acid));
  await restart(loaded);
  await join();
  for (const [i, c] of clients.entries()) {
    const { id, run, specimen, balance } = crew[i];
    const { service } = api;
    assert.equal(service.barn.doc.valleyReceipts[id].run, run);
    assert.deepEqual(
      [...service.barn.bugs(id), ...service.barn.farmBugs(id)].filter((b) => b.valley).map((b) => b.specimen),
      [specimen]
    );
    assert.equal(c.state.home.stock.wood, i + 1);
    assert.equal(c.state.haul.length, 0);
    assert.ok(!c.state.home.acid && !c.state.acid);
    assert.equal(c.state.home.lastShipment.id, loaded.profiles[id].acid.id);
    assert.equal(service.store.players[id].bankroll, balance + acidCart.value);
  }
  console.log('After two interrupted checkpoints: eight unique catches, eight shipments and no duplicate payouts.');
}

try {
  await start();
  crew.push(...(await Promise.all(plots.map((_, i) => account(i)))));
  await join();
  const extra = await connect(await account(crew.length));
  await until('ninth miner refused', () => extra.code);
  assert.equal(extra.code, 4004);
  const old = clients[0];
  clients[0] = await connect(crew[0]);
  await until('one active tab', () => old.code && clients[0].state);
  assert.equal(old.code, 4002);
  await duels();
  await reconnect();
  await recover();
} finally {
  await stop();
  fs.rmSync(dataDir, { recursive: true, force: true });
}
