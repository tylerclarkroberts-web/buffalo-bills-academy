// Exercise the real HTTP session, WebSocket handshake, simulation and on-disk Barn together.
// The clock and encounter setup are controlled so the tests don't depend on a rare spawn or player reaction time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { createApp } from '../server/app.js';
import { earnShaft, guideTrips } from './support/shaft.js';
import { GUIDE_TRIPS } from '../server/valley/offering.js';
import { Store } from '../server/store.js';
import { species, firstAcidValue, firstAcidSeconds } from '../server/valley/catalog.js';
import { enter, home } from '../server/valley/world.js';
import { requirement } from '../server/valley/research.js';

async function setup(t, env = { SHAFT_13_OPEN: 'public' }) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-valley-'));
  const clock = { now: Date.parse('2032-05-01T18:00:00Z') };
  let server, api, base;
  async function start() {
    api = createApp({ dataDir, devLogin: true, now: () => clock.now, env });
    server = api.app.listen(0, '127.0.0.1');
    api.valley.attach(server);
    await once(server, 'listening');
    base = 'http://127.0.0.1:' + server.address().port;
  }
  async function stop() {
    api.shutdown();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
  await start();
  t.after(async () => { await stop(); fs.rmSync(dataDir, { recursive: true, force: true }); });

  async function request(url, cookie, body) {
    const res = await fetch(base + url, {
      method: body ? 'POST' : 'GET',
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: JSON.stringify(body),
    });
    return { status: res.status, body: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] };
  }
  async function login(name, partner = true, paid = true) {
    const { body: { id }, cookie } = await request('/auth/dev', null, { name, email: name + '@example.test' });
    assert.ok(id && cookie);
    const barn = api.service.barn;
    if (partner && !barn.has(id)) barn.adopt(id, { wildId: 'starter-' + id, battleId: 'found-' + id, species: 'lamprima', level: 5 });
    if (partner && paid && api.valley.open) earnShaft(barn, id);
    const post = (url, body = {}) => request(url, cookie, body);
    const ticket = async () => {
      const res = await post('/api/valley/enter');
      assert.equal(res.status, 200, JSON.stringify(res.body));
      return res.body.ticket;
    };
    const office = async () => (await request('/api/mines/office', cookie)).body.valley;
    const scouts = async () => request('/api/valley/scouts', cookie);
    const offering = async scout => request('/api/valley/offering' + (scout ? '?scout=' + scout : ''), cookie);
    return { id, post, office, ticket, offering, scouts, join: async () => connect(await ticket()) };
  }
  async function connect(ticket) {
    const socket = new WebSocket(base.replace('http:', 'ws:') + '/api/valley/live', { origin: base });
    let code;
    socket.once('close', value => { code = value; });
    await once(socket, 'open');
    socket.send(ticket);
    return {
      get closed() { return code ?? once(socket, 'close', { signal: AbortSignal.timeout(5000) }).then(([value]) => value); },
      send: message => socket.send(JSON.stringify(message)),
      disconnect() { socket.close(); return this.closed; },
      interrupt() { socket.terminate(); return this.closed; },
      async read(matches = () => true) {
        const signal = AbortSignal.timeout(5000);
        for (;;) {
          const [data] = await once(socket, 'message', { signal });
          const state = JSON.parse(data);
          if (matches(state)) return state;
        }
      },
    };
  }
  return {
    request, login, connect, clock, dataDir,
    get service() { return api.service; },
    get valley() { return api.valley; },
    get world() { return api.valley.world; },
    get barn() { return api.service.barn; },
    async restart(checkpoint) {
      await stop();
      if (checkpoint) new Store(dataDir).saveDoc('valley', checkpoint);
      await start();
    },
  };
}

// A swing starts only once the partner has reached its target. Keep the test clock still
// until the server confirms the wind-up, then advance to the first possible contact.
async function finishSwing(clock, socket, attacker, target) {
  await socket.read(() => attacker.partner.swing?.id === target.id);
  assert.ok(attacker.partner.swing.at > clock.now / 1000);
  clock.now = Math.ceil(attacker.partner.swing.at * 1000) + 1;
}

test('Shaft 13 can be sealed and requires a signed-in miner with a standing partner', async t => {
  const a = await setup(t, { SHAFT_13_OPEN: '0' }), user = await a.login('Hank');
  assert.equal((await user.office()).open, false);
  assert.equal((await user.post('/api/valley/enter')).status, 403);
  assert.equal((await user.scouts()).status, 403);
  assert.equal((await user.offering()).status, 403);
  assert.equal((await user.post('/api/valley/offering')).status, 403);
  assert.equal((await user.post('/api/valley/locker')).status, 403);
  assert.equal((await a.request('/api/valley/locker', null, {})).status, 401);
  assert.equal((await a.request('/api/valley/enter', null, {})).status, 401);
  const b = await setup(t), empty = await b.login('Will', false);
  assert.equal((await b.request('/api/valley/enter', null, {})).status, 401);
  assert.equal((await empty.office()).open, true);
  assert.equal((await empty.post('/api/valley/enter')).status, 409);
  assert.match((await empty.office()).reason, /partner/i);
});

test('the locker persists only checked cosmetics without punching in or changing the Academy avatar', async t => {
  const a = await setup(t);
  let user = await a.login('Hattie');
  const save = data => user.post('/api/valley/locker', data);
  assert.equal((await user.office()).locker.saved, null);
  assert.equal((await save({ photo: true })).status, 409);
  for (const bad of [[], { head: 136 }, { width: -1 }, { tilt: 1.5 }, { x: '10' }, { beard: [] },
    { headWidth: 69 }, { headHeight: 131 }, { jaw: 100.2 }, { width: 201 }, { zoom: 301 },
    { hair: 'url(a)' }, { skin: '#123123' }, { photo: 'true' }, { png: 'data:image' }, { speed: 2 }]) {
    assert.equal((await save(bad)).status, 400);
  }
  const outfit = { skin: '#94603e', jacket: '#442244', style: 'bun', hair: '#bada55', beard: 'goatee',
    whiskers: '#123123', head: 125, height: 90, weight: 130, helmet: '#bbaadd', glasses: 'round', x: 12,
    headWidth: 80, headHeight: 120, jaw: 90 };
  assert.deepEqual((await save(outfit)).body.saved, outfit);
  assert.equal((await user.office()).visited, false);
  assert.equal(a.world.players[user.id], undefined);
  await a.restart();
  user = await a.login('Hattie');
  assert.deepEqual((await user.office()).locker.saved, outfit);
  const player = a.service.store.players[user.id];
  assert.equal(player.skinTone, undefined);
  const ws = await user.join();
  const miner = (await ws.read()).players.find(p => p.id === user.id);
  const run = a.world.players[user.id];
  const friend = await a.login('Alma');
  const watching = await friend.join();
  const visible = state => state.players.find(p => p.id === user.id);
  assert.equal(visible(await watching.read()).outfit.head, 125);
  const commit = a.service.store.commitPlayerDrafts;
  a.service.store.commitPlayerDrafts = () => { throw Error('disk full'); };
  try {
    assert.throws(() => a.valley.saveOutfit(player, {}), /disk full/);
  } finally { a.service.store.commitPlayerDrafts = commit; }
  assert.deepEqual(player.mining.locker, outfit);
  assert.equal(visible(await watching.read()).outfit.head, 125, 'a failed save never changes the field actor');
  assert.deepEqual(miner.colors, { skin: outfit.skin, jacket: outfit.jacket });
  assert.equal(miner.outfit.whiskers, outfit.whiskers);
  assert.equal(miner.outfit.x, undefined);
  assert.equal(miner.outfit.height, 90);
  assert.equal(miner.outfit.headWidth, 80);
  assert.equal(miner.outfit.headHeight, 120);
  assert.equal(miner.outfit.jaw, 90);
  assert.equal((await save({ ...outfit, head: 105, jaw: 110 })).status, 200);
  const changed = frame => visible(frame)?.outfit.head === 105 && visible(frame).outfit.jaw === 110;
  await Promise.all([ws.read(changed), watching.read(changed)]);
  assert.equal(a.world.players[user.id], run, 'the same expedition continues');
  assert.equal(a.world.minerLooks.get(a.world.players[friend.id]).outfit.head, undefined);
  assert.doesNotMatch(JSON.stringify(a.world.doc), /bada55|whiskers|locker/);
  await watching.disconnect();
  await ws.disconnect();
  assert.deepEqual((await save({})).body.saved, {}, 'accepting defaults counts as fitted');
});

test('a saved Shaft 13 run can take a Ring challenge, keep its haul and resume after a Barn knockout', async t => {
  const a = await setup(t), host = await a.login('Beryl'), miner = await a.login('Jules');
  const guestPen = a.barn.doc.pens[miner.id];
  const socket = await miner.join();
  await socket.read();
  const p = a.world.players[miner.id];
  Object.assign(p, { safe: false, x: 0, z: 74, haul: [{ species: 'darwinylus', level: 2 }] });
  p.partner.hp = 17;
  await socket.disconnect();
  const sent = await host.post('/api/barn/challenges', { to: miner.id, their: guestPen.eggAt, stake: 0 });
  assert.equal(sent.status, 200);
  const id = sent.body.challenges.outgoing[0].id;
  const accept = () => miner.post(`/api/barn/challenges/${id}/accept`, { risk: 0 });
  const accepted = await accept();
  assert.equal(accepted.status, 200, accepted.body.error);
  const fight = a.barn.fights.fightOf(miner.id);
  assert.equal(fight.id, id);
  assert.equal(fight.bugs[1], p.bornAt);
  assert.equal((await accept()).status, 200);
  assert.equal((await miner.office()).eligible, true, 'the same trip can resume mid-fight');
  assert.equal((await host.post('/api/valley/enter')).status, 409, 'a new trip still needs a free partner');
  assert.equal((await miner.post('/api/barn/bouts', { stake: 0 })).status, 409, 'only one Barn fight at a time');

  fight.S.hp[1] = 0;
  a.barn.fights.finish(fight, 0);
  assert.equal(a.barn.doc.pens[miner.id].faintedIn, 'ring');
  const again = await miner.post('/api/barn/bouts', { stake: 0 });
  assert.equal(again.status, 409);
  assert.match(again.body.error, /fainted/);
  await a.restart();
  const back = await miner.join();
  await back.read();
  const resumed = a.world.players[miner.id];
  assert.equal(resumed.run, p.run);
  assert.deepEqual(resumed.haul, [{ species: 'darwinylus', level: 2 }]);
  assert.equal(resumed.partner.hp, 17);
  assert.ok(a.barn.doc.pens[miner.id].faintedAt, 'resuming does not heal the Barn bug');
  const paid = await miner.post('/api/barn/heal', { pay: true });
  assert.equal(paid.status, 200, paid.body.error);
  assert.equal(paid.body.healed, true);
  assert.equal(resumed.partner.hp, 17, 'the Bug Center does not treat field injuries');
  await back.disconnect();
});

test('miners in Shaft 13 can post and join open bouts, call out squads and fight on the Circuit', async t => {
  const a = await setup(t), first = await a.login('Terry'), second = await a.login('Blair');
  const left = await first.join(), right = await second.join();
  await left.read();
  await right.read();
  const run = a.world.players[first.id];
  run.partner.hp = 0; // the Barn partner is still standing
  const post = await first.post('/api/barn/bouts', { stake: 0 });
  assert.equal(post.status, 200, post.body.error);
  assert.equal((await first.office()).eligible, true);
  const id = post.body.openBout.id;
  assert.equal((await second.post(`/api/barn/bouts/${id}/join`, { risk: 0 })).status, 200);
  a.barn.fights.finish(a.barn.fights.get(id), null);
  const squad = user => [a.barn.doc.pens[user.id].eggAt];
  const call = await first.post('/api/barn/player-challenges', { to: second.id, bugs: squad(first), stake: 0 });
  assert.equal(call.status, 200, call.body.error);
  const grudge = call.body.playerChallenges.outgoing[0].id;
  assert.equal((await second.post(`/api/barn/player-challenges/${grudge}/accept`, { bugs: squad(second) })).status, 200);
  a.barn.fights.finish(a.barn.fights.get(grudge), null);
  assert.equal((await first.post('/api/circuit/talk', { stop: 'foff', answer: 1 })).status, 200);
  const round = await first.post('/api/circuit/fight', { stop: 'salad' });
  assert.equal(round.status, 200, round.body.error);
  assert.equal(a.barn.fights.fightOf(first.id).kind, 'circuit');
  assert.equal(run.partner.hp, 0);
  for (const path of ['partner', 'farm', 'release', 'evolve'])
    assert.equal((await first.post('/api/barn/' + path)).status, 409);
  await left.disconnect();
  await right.disconnect();
});

test('a farm knockout cannot start a new trip, substitute a partner or authorize a rebuild', async t => {
  const a = await setup(t), miner = await a.login('Joss');
  const pen = a.barn.doc.pens[miner.id];
  Object.assign(pen, { faintedAt: a.clock.now, faintedIn: 'circuit' });
  assert.equal((await miner.post('/api/valley/enter')).status, 409);
  const trip = a.world.connect(miner.id, 'Joss', { species: pen.species, level: 5, bornAt: pen.bornAt });
  assert.equal((await miner.office()).eligible, true);
  trip.bornAt++;
  assert.equal((await miner.post('/api/valley/enter')).status, 409);
  trip.bornAt = pen.bornAt;
  pen.sick = a.clock.now;
  assert.equal((await miner.post('/api/valley/enter')).status, 409);
  const rebuild = await miner.post('/api/barn/heal', { confirmEvolve: true });
  assert.equal(rebuild.status, 409);
  assert.match(rebuild.body.error, /Shaft 13/);
});

test('tickets expire, are single-use and cannot outlive logout or a newer ticket', async t => {
  const a = await setup(t), miner = await a.login('Nell');
  const old = await miner.ticket(), next = await miner.ticket();
  assert.equal(await (await a.connect(old)).closed, 4003);
  a.clock.now += 31_000;
  assert.equal(await (await a.connect(next)).closed, 4003);
  const ticket = await miner.ticket(), first = await a.connect(ticket);
  const s = await first.read();
  assert.equal(s.me, miner.id);
  assert.equal(s.players[0].partner.species, 'lamprima');
  assert.equal(await (await a.connect(ticket)).closed, 4003);
  assert.equal((await miner.post('/api/mines/start', { shaft: '7' })).status, 409);
  assert.equal((await miner.post('/api/barn/release')).status, 409);
  const replacement = await miner.join();
  assert.equal(await first.closed, 4002);
  assert.equal((await replacement.read()).me, miner.id);
  await replacement.disconnect();
  const after = await miner.ticket();
  await miner.post('/auth/logout');
  assert.equal(await (await a.connect(after)).closed, 4003);
});

test('eight moving miners build together, resume a dropped field trip and release a bunk only at camp', async t => {
  const a = await setup(t);
  const miners = await Promise.all(Array.from({ length: 8 }, (_, i) => a.login('Miner' + i)));
  const sockets = await Promise.all(miners.map(m => m.join()));
  const all = await sockets[0].read(s => s.players.length === 8);
  assert.equal(new Set(all.plots.map(p => p.x + ',' + p.z)).size, 8);
  assert.equal(new Set(all.players.map(p => p.x + ',' + p.z)).size, 8);
  // Use successive headings as input acknowledgements. Every viewer should
  // see every builder move and the same absolute lamps, with private supplies.
  for (const m of miners) a.world.doc.profiles[m.id].stock.wood = 2;
  sockets.forEach((socket, i) => socket.send({ act: 'build', kind: 'lamp', x: 5 + i, z: 6, yaw: 0 }));
  let bytes = 0;
  for (let round = 1; round <= 6; round++) {
    const yaw = round / 100;
    for (const socket of sockets) socket.send({ act: 'move', x: 0, z: -1, run: true, yaw });
    const frames = await Promise.all(sockets.map(socket => socket.read(s =>
      s.players.length === 8 && s.players.every(p => p.yaw === yaw && p.running)
    )));
    for (const [i, frame] of frames.entries()) {
      bytes += Buffer.byteLength(JSON.stringify(frame));
      assert.equal(frame.me, miners[i].id);
      assert.equal(frame.home.stock.wood, 1);
      assert.equal(new Set(frame.plots.map(o => o.slot)).size, 8);
      for (const o of frame.plots) {
        assert.equal(o.stock, undefined);
        const owner = miners.findIndex(m => m.id === o.id);
        assert.equal(o.layout.length, 2);
        assert.deepEqual(o.layout[1], { kind: 'lamp', x: o.x + 5 + owner, z: o.z + 6, yaw: 0 });
      }
      for (const p of frame.players) assert.ok(p.z < all.players.find(q => q.id === p.id).z);
    }
  }
  t.diagnostic('48 eight-miner snapshots, mean JSON size ' + Math.round(bytes / 48) + ' bytes before compression');
  for (const socket of sockets) socket.send({ act: 'move', x: 0, z: 0, yaw: 0 });
  await sockets[0].read(s => s.players.every(p => p.speed === 0));

  // Stage a field catch and interrupt the connection without a close frame.
  const p = a.world.players[miners[0].id];
  const haul = [{ species: 'darwinylus', level: 2 }];
  Object.assign(p, { safe: false, x: 0, z: 74, haul });
  const before = await sockets[0].read(s => s.haul.length === 1);
  await sockets[0].interrupt();
  const witness = await sockets[1].read(() => !a.world.online.has(p.id));
  assert.deepEqual(witness.haul, []);
  assert.equal(witness.players.length, 8);
  const ninth = await a.login('Last');
  assert.equal(await (await ninth.join()).closed, 4004);
  sockets[0] = await miners[0].join();
  const after = await sockets[0].read();
  assert.equal(after.slot, before.slot);
  assert.deepEqual(after.haul, haul);
  assert.deepEqual(after.home.layout, before.home.layout);
  const resumed = after.players.find(q => q.id === p.id);
  assert.deepEqual([resumed.x, resumed.z], [0, 74]);
  assert.equal(a.barn.bugs(p.id).length, 1);
  await sockets[1].disconnect();
  await sockets[0].read(s => s.players.length === 7);
  assert.equal((await (await ninth.join()).read()).me, ninth.id);
});

test('compact streams resend edited sites and private records, and reconnect with a full baseline', async t => {
  const a = await setup(t);
  const host = await a.login('Scout'), guest = await a.login('Visitor');
  const owner = await host.join(), reader = await guest.join();
  const full = await reader.read(s => s.plots.length === 2);
  reader.send({ act:'compact' });
  const compact = await reader.read(s => !s.home && !s.plots);
  assert.equal(compact.players.length, 2);
  t.diagnostic('Two miners, full ' + JSON.stringify(full).length + ', compact ' + JSON.stringify(compact).length + ' JSON characters');
  a.world.doc.profiles[host.id].stock.wood = 3;
  owner.send({ act:'build', kind:'lamp', x:5, z:5, yaw:0 });
  const changed = await reader.read(s => s.plots?.some(plot => plot.id === host.id && plot.layout.length === 2));
  assert.equal(changed.home, undefined);
  reader.send({ act:'waypoint', x:77, z:75 });
  const marked = await reader.read(s => s.home?.waypoint);
  assert.equal(marked.plots, undefined);
  assert.equal(marked.home.waypoint.x, 77);
  assert.equal((await owner.read()).home.waypoint, undefined);
  await reader.interrupt();
  const resumed = await (await guest.join()).read();
  assert.deepEqual(resumed.home.waypoint, marked.home.waypoint);
  assert.ok(resumed.plots.some(plot => plot.id === host.id && plot.layout.length === 2));
});

test('a camp is visible to visitors, but only its owner can spend supplies or place furniture there', async t => {
  const a = await setup(t), owner = await a.login('Leo'), visitor = await a.login('Kit');
  const host = await owner.join(), guest = await visitor.join();
  await host.read(s => s.players.length === 2);
  const home = a.world.doc.profiles[owner.id];
  home.stock.wood = 2;
  const lamp = { act: 'build', kind: 'lamp', x: 6, z: 6, yaw: 0 };
  guest.send({ ...lamp, id: owner.id });
  await guest.read(s => /wood/i.test(s.notice));
  assert.equal(home.stock.wood, 2);
  host.send(lamp);
  const visible = await guest.read(s => s.plots.some(p => p.id === owner.id && p.layout.length === 2));
  assert.equal(visible.home.layout.length, 1);
  assert.ok(!visible.plots.find(p => p.id === owner.id).stock);
  host.send(lamp);
  await host.read(s => /room/i.test(s.notice));
  assert.equal(home.stock.wood, 1);
  await a.restart();
  assert.deepEqual(a.world.doc.profiles[owner.id].layout[1], { kind: 'lamp', x: 6, z: 6, yaw: 0 });
  assert.equal(a.world.doc.profiles[owner.id].stock.wood, 1);
});

test('a duel requires consent and restores partner health, then a wild hunt can be contested but never shared', async t => {
  const a = await setup(t), one = await a.login('Alice'), two = await a.login('Bob');
  const left = await one.join(), right = await two.join();
  await left.read(s => s.players.length === 2);
  const p = a.world.players[one.id], q = a.world.players[two.id];
  p.partner.hp = 58;
  left.send({ act: 'duel', id: two.id });
  const offer = await right.read(s => s.invite?.id === one.id);
  assert.ok(offer.players.every(player => !player.duel));
  right.send({ act: 'accept', id: one.id });
  await right.read(s => s.players.every(player => player.duel));
  right.send({ act: 'yield' });
  await left.read(s => s.players.every(player => !player.duel));
  assert.equal(p.partner.hp, 58);

  const w = a.world.wilds.find(w => w.id === 'hallucinochrysa-0');
  for (const miner of [p, q]) {
    Object.assign(miner, { x: w.x, z: w.z, safe: false });
    Object.assign(miner.partner, { x: w.x, z: w.z });
  }
  left.send({ act: 'attack', id: w.id });
  await finishSwing(a.clock, left, p, w);
  await right.read(s => s.wilds.some(v => v.id === w.id && v.owner === one.id));
  right.send({ act: 'attack', id: w.id });
  await right.read(s => /already claimed/i.test(s.notice));
  assert.ok(!q.hunt && !q.target);
  right.send({ act: 'contest', id: w.id });
  await left.read(s => s.wilds.some(v => v.contest?.id === two.id));
  assert.equal(w.owner, one.id);
  assert.equal(w.spent, true);
  // Resolve one real partner hit after the countdown. A successful challenge transfers only this claim.
  p.partner.hp = 1;
  a.clock.now += 3500;
  await finishSwing(a.clock, right, q, p.partner);
  await right.read(s => s.wilds.some(v => v.owner === two.id && !v.contest));
  assert.equal(q.hunt, w.id);
  assert.ok(!p.hunt);
  assert.deepEqual([p.haul, q.haul], [[], []]);
});

test('restart settles a pending field jar against the attempt receipt, including a missed seal', async t => {
  const a = await setup(t);
  const { id } = await a.login('Jarrett');
  const p = a.world.connect(id, 'Jarrett', { species: 'lamprima', level: 8, bornAt: a.barn.doc.pens[id].bornAt });
  const w = a.world.wilds.find(b => b.id === 'hallucinochrysa-0');
  a.world.spawn(w);
  a.world.profile(p).book.push(w.species);
  Object.assign(p, { x: w.x, z: w.z, safe: false, hunt: w.id });
  Object.assign(w, { owner: p.id, ready: 4, window: 4 });
  const shop = a.service.shop;
  shop.grantItem(id, 'jar-mayo', 2);
  a.world.action(p, { act: 'capture', id: w.id });
  assert.equal(w.ready, 0, 'missed on purpose');
  assert.ok(shop.doc.inv[id].pendingJar.valley);
  await a.restart(structuredClone(a.world.doc));
  assert.equal(a.service.shop.jars(id, 'jar-mayo'), 1, 'a saved miss still costs a jar');
  const before = structuredClone(a.world.doc);
  assert.ok(a.service.shop.takeJar(id, { valley: randomUUID() }, 'jar-mayo'));
  await a.restart(before);
  assert.equal(a.service.shop.jars(id, 'jar-mayo'), 1, 'restore the exact tier when the valley write never happened');
  assert.equal(a.service.shop.jars(id, 'jar'), 0);
  await a.restart();
  assert.equal(a.service.shop.jars(id), 1, 'no second refund');
});

test('only returning to camp deposits a live catch, once across a restart between the Barn and valley writes', async t => {
  const a = await setup(t), miner = await a.login('Ada'), socket = await miner.join();
  await socket.read();
  const p = a.world.players[miner.id], w = a.world.wilds.find(w => w.id === 'hallucinochrysa-0');
  const partner = a.barn.doc.pens[miner.id].bornAt;
  Object.assign(a.world.profile(p), {
    tagged: [w.species, 'chimerarachne', 'isotelus'], notes: { [w.species]: ['feed'] },
    reports: [0, 1, 2], areas: [0, 1, 2], cards: [0, 1, 2], pin: w.species,
  });
  Object.assign(p, { x: w.x, z: w.z, safe: false });
  Object.assign(p.partner, { x: w.x, z: w.z });
  Object.assign(w, { hp: 2, exposed: a.world.t + 10, shiny: true });
  socket.send({ act: 'attack', id: w.id });
  await finishSwing(a.clock, socket, p, w);
  await socket.read(s => s.hunt === w.id && s.wilds.some(v => v.id === w.id && v.ready));
  w.ready = w.window - 0.8;
  socket.send({ act: 'capture', id: w.id, jars: 99, jar: 'jar', seals: 3 });
  const empty = await socket.read(s => /General Store/.test(s.notice));
  assert.equal(empty.jars, 0);
  assert.equal(empty.haul.length, 0);
  assert.equal(w.seals, 0);
  assert.equal(w.owner, miner.id);
  assert.ok(w.ready > 0, 'no attempt or damage to the opening without a jar');
  assert.equal((await miner.post('/api/shop/buy', { id: 'jar-mayo' })).status, 200);
  const restocked = await socket.read(s => s.jars === 1);
  assert.equal(restocked.nextJar, 'jar-mayo');
  assert.equal(restocked.jarStock['jar-mayo'], 1);
  w.ready = w.window - 0.8;
  socket.send({ act: 'capture', id: w.id, jar: 'jar-mayo' });
  const caught = await socket.read(s => s.haul.length === 1);
  assert.equal(caught.jars, 0);
  assert.equal(a.service.shop.jars(miner.id), 0);
  assert.equal(caught.haul[0].species, w.species);
  assert.ok(!('cost' in caught.haul[0]));
  assert.equal(caught.haul[0].specimen.discoverer, 'Ada');
  assert.equal(caught.haul[0].specimen.trait, w.specimen.trait);
  assert.equal(requirement(caught.home, caught, w.species), 'Take your first catch to camp');
  assert.equal(a.barn.bugs(miner.id).length, 1);
  assert.ok(!caught.home.book.includes(w.species));
  p.items.wood = 3;
  Object.assign(p, { x: 0, z: 8 });
  const checkpoint = structuredClone(a.world.doc);
  const home = await socket.read(s => s.safe && s.home.book.includes(w.species));
  assert.equal(home.haul.length, 0);
  assert.equal(home.home.stock.wood, 3);
  assert.equal(requirement(home.home, home, w.species), '');
  assert.deepEqual(home.home.notes, caught.home.notes);
  assert.equal(home.home.pin, null);
  const first = a.barn.bugs(miner.id)[1];
  assert.ok(first.shiny && first.valley && first.species === w.species);
  await a.restart(checkpoint);
  assert.equal(a.service.shop.jars(miner.id), 0, 'the spent jar stays spent across deposit recovery');
  const kept = a.barn.bugs(miner.id);
  assert.deepEqual(kept.map(b => b.bornAt), [partner, first.bornAt]);
  assert.deepEqual(kept[1].specimen, caught.haul[0].specimen);
  assert.deepEqual(a.world.doc.profiles[miner.id].records[w.species], { ...first.specimen, shiny: true });
  assert.ok(a.world.doc.profiles[miner.id].lastTrip.first);
  assert.equal(a.world.doc.profiles[miner.id].stock.wood, 3);
  assert.deepEqual(a.world.doc.profiles[miner.id].book, [w.species]);
  assert.deepEqual(a.world.doc.profiles[miner.id].notes, caught.home.notes);
  assert.equal(a.world.doc.profiles[miner.id].pin, null);
  assert.ok(a.barn.view(miner.id).dex.includes(w.species));
  assert.equal(a.world.players[miner.id], undefined);
  await a.restart();
  assert.deepEqual(a.world.doc.profiles[miner.id].reports, [0, 1, 2], 'journal survives deposit recovery');
  assert.equal(a.service.shop.jars(miner.id), 0);
  assert.equal(a.barn.bugs(miner.id).length, 2);
});

for (const version of [1, 2]) test(`version ${version} gains the outer regions once, preserving old catches, node cooldowns and wild rolls`, async t => {
  const a = await setup(t), miner = await a.login('June'), socket = await miner.join();
  await socket.read();
  const { id } = miner;
  const old = structuredClone(a.world.doc);
  old.version = version;
  old.nodes = old.nodes.filter(n => n.area < 4);
  old.wilds = old.wilds.filter(w => species[w.species].area < 4);
  const pickup = old.nodes.find(n => n.kind === 'wood');
  pickup.until = a.world.t + 100;
  const rare = old.wilds.find(w => w.id === 'jaekelopterus-0');
  Object.assign(rare, { shiny: true, cycle: 7, respawn: a.world.t + 600, hidden: true });
  const h = old.profiles[id], trip = old.runs[id];
  for (const key of ['charge', 'tagged', 'trails', 'samples', 'reports', 'pin']) delete h[key];
  Object.assign(h, { book: ['isotelus', 'darwinylus'], cards: [1], gates: [0], tier: 2 });
  Object.assign(trip, { safe: false, x: 0, z: 82, off: a.world.t - 1 });
  trip.haul = [{ id: 'pre-jar', species: 'chimerarachne', level: 4 }];
  await a.restart(old);
  const doc = a.world.doc, migrated = doc.profiles[id];
  assert.equal(doc.version, 6);
  assert.deepEqual(doc.runs[id].haul, trip.haul);
  assert.equal(a.barn.bugs(id).length, 1);
  const { gates, ...retained } = h;
  assert.deepEqual(migrated, { ...retained, tagged: h.book, samples: [], reports: [], trails: {}, pin: null });
  assert.notEqual(migrated.tagged, migrated.book);
  assert.equal(new Set(doc.nodes.map(n => n.id)).size, doc.nodes.length);
  assert.equal(new Set(doc.wilds.map(w => w.id)).size, doc.wilds.length);
  assert.equal(new Set(doc.wilds.map(w => w.species)).size, 40);
  assert.deepEqual(doc.nodes.find(n => n.id === pickup.id), pickup);
  assert.deepEqual(doc.wilds.find(w => w.id === rare.id), rare);
  for (const kind of ['card', 'relic']) {
    assert.deepEqual(doc.nodes.filter(n => n.kind === kind).map(n => n.area), [0, 1, 2, 3, 4, 5, 6, 7]);
  }
  await a.restart();
  assert.equal(a.world.doc.nodes.length, doc.nodes.length);
  assert.equal(a.world.doc.wilds.length, doc.wilds.length);
  const back = await miner.join();
  assert.deepEqual((await back.read()).haul, trip.haul);
  Object.assign(a.world.players[id], { x: 0, z: 8 });
  const banked = await back.read(s => s.safe && s.home.book.includes('chimerarachne'));
  assert.equal(requirement(banked.home, banked, 'chimerarachne'), '', 'legacy deposits count as research');
  assert.equal(a.barn.bugs(id).length, 2);
});

test('version 3 retires charge without losing field notes, an unfinished survey or a packed specimen', async t => {
  const a = await setup(t), miner = await a.login('Rosa'), socket = await miner.join();
  await socket.read();
  const { id } = miner;
  const old = structuredClone(a.world.doc);
  old.version = 3;
  const journal = {
    book: ['isotelus'], tagged: ['isotelus', 'darwinylus'], notes: { isotelus: ['feed'], darwinylus: ['strike'] },
    reports: [2], cards: [2], samples: [2], trails: { pulmonoscorpius: 2 }, pin: 'pulmonoscorpius',
  };
  const catchOf = { id: 'in-transit', species: 'darwinylus', level: 3, shiny: true };
  Object.assign(old.profiles[id], journal, {
    charge: 1200, census: 6,
    lastTrip: { names: [], receipt: 'Supplies banked.', supplies: '2 wood · 35 charge', award: 40, at: 50 },
  });
  Object.assign(old.runs[id], {
    safe: false, x: 0, z: 82, off: a.world.t - 1, samples: [0],
    charge: 9, fresh: 4, survey: { x: 0, z: 80, seconds: 15 }, haul: [{ ...catchOf, cost: 180 }],
  });
  await a.restart(old);
  for (let i = 0; i < 2; i++) {
    if (i) await a.restart();
    const doc = a.world.doc, h = doc.profiles[id], run = doc.runs[id];
    assert.equal(doc.version, 6);
    for (const [key, value] of Object.entries(journal)) assert.deepEqual(h[key], value);
    assert.deepEqual(h.lastTrip, { names: [], receipt: 'Supplies banked.', supplies: '2 wood', at: 50 });
    assert.ok(!('charge' in h) && !('census' in h));
    assert.ok(!('charge' in run) && !('fresh' in run) && !('survey' in run));
    assert.deepEqual(run.samples, [0]);
    assert.deepEqual(run.haul, [catchOf]);
    assert.equal(a.barn.bugs(id).length, 1, 'migration does not bank a catch');
  }
});

test('a disconnected miner resumes the same pack, dies in the field and must acknowledge the right rescue', async t => {
  const a = await setup(t), miner = await a.login('Bess'), original = await miner.join();
  await original.read();
  const p = a.world.players[miner.id];
  Object.assign(p, { safe: false, x: 0, z: 74, hp: 9, haul: [{ species: 'darwinylus', level: 2 }] });
  await original.disconnect();
  assert.ok((await miner.office()).resume);
  const back = await miner.join();
  assert.equal((await back.read()).haul[0].species, 'darwinylus');
  const w = a.world.wilds.find(v => v.id === 'hallucinochrysa-0');
  Object.assign(w, { x: 0, z: 73, aggro: miner.id, aim: { x: 0, z: 74, r: 4 }, from: a.world.t - 2, at: a.world.t - 1 });
  const last = await back.read(s => s.rescue);
  assert.deepEqual(last, { rescue: { id: p.run, cause: 'bug', attacker: w.id } });
  assert.equal(await back.closed, 4001);
  assert.equal(a.barn.bugs(miner.id).length, 1);
  assert.equal(a.barn.doc.pens[miner.id].bornAt, p.bornAt);
  assert.equal((await miner.office()).rescue.id, p.run);
  assert.equal((await miner.post('/api/valley/enter')).status, 409);
  await miner.post('/api/valley/rescue', { id: 'stale' });
  assert.equal((await miner.office()).eligible, false);
  await miner.post('/api/valley/rescue', { id: p.run });
  assert.equal((await miner.office()).eligible, true);
});

test('one deposit can fill the last stall and send a second catch to frozen storage without losing identity', async t => {
  const a = await setup(t), miner = await a.login('Sid');
  const id = miner.id;
  a.barn.adopt(id, { wildId: 'extra', battleId: 'found-extra', species: 'pyrops', level: 2 });
  const haul = [{ species: 'opabinia', level: 6 }, { species: 'uniontick', level: 8, shiny: true }];
  const receipt = a.barn.depositValley(id, 'trip', haul);
  await a.restart();
  assert.equal(a.barn.depositValley(id, 'trip', haul), receipt);
  const kept = a.barn.bugs(id), farm = a.barn.farmBugs(id);
  assert.deepEqual(kept.map(p => p.species), ['lamprima', 'pyrops', 'opabinia']);
  assert.deepEqual(farm.map(p => p.species), ['uniontick']);
  assert.ok(farm[0].shiny && farm[0].farmedAt && farm[0].valley);
  assert.equal(new Set([...kept, ...farm].map(p => p.bornAt)).size, 4);
  assert.ok(haul.every(b => a.barn.view(id).dex.includes(b.species)));
  a.barn.release(id, kept[2].eggAt);
  assert.ok(!a.barn.strays().some(s => s.species === 'opabinia'));
});

test('old fossils hatch once on upgrade, including frozen ones, keeping their identity and separate XP records', async t => {
  const a = await setup(t), { id } = await a.login('Mae');
  const fossils = ['titanomyrma', 'isotelus', 'arthropleura'];
  const ids = fossils.map(species => a.barn.layFossil(id, { species, shiny: true }).id);
  await a.restart();
  const all = [...a.barn.bugs(id), ...a.barn.farmBugs(id)];
  const hatched = all.slice(1);
  assert.deepEqual(hatched.map(b => b.eggAt), ids);
  assert.deepEqual(hatched.map(b => b.species), fossils);
  assert.ok(hatched.every(b => b.stage === 'creature' && b.shiny && b.hatchedFrom));
  assert.equal(new Set(all.map(b => b.bornAt)).size, all.length);
  assert.ok(hatched.every(b => b.cap === 30));
  assert.ok(a.barn.farmBugs(id)[0].farmedAt);
  await a.restart();
  assert.deepEqual([...a.barn.bugs(id), ...a.barn.farmBugs(id)].map(b => b.bornAt), all.map(b => b.bornAt));
});

test('the camp box awards one mystery fossil per week and its hatch timer survives a restart', async t => {
  const a = await setup(t), miner = await a.login('Archie'), socket = await miner.join();
  const start = await socket.read();
  assert.equal(start.fossilAt, 0);
  const p = a.world.players[miner.id];
  Object.assign(p, { z: 80, safe: false });
  socket.send({ act: 'sift' });
  await socket.read(s => !s.safe);
  assert.equal(a.barn.bugs(miner.id).length, 1);
  Object.assign(p, { z: 8 });
  await socket.read(s => s.safe);
  socket.send({ act: 'sift', species: 'uniontick' });
  socket.send({ act: 'sift' });
  const after = await socket.read(s => s.fossilAt > s.time);
  assert.equal(after.fossilAt - after.time, 7 * 86400);
  assert.equal(a.barn.bugs(miner.id).length, 2);
  const egg = a.barn.bugs(miner.id)[1];
  assert.ok(egg.fossil && egg.tailings);
  assert.equal(egg.hatchAt - a.clock.now, (egg.fossil === 'stone' ? 6 : 5) * 86400000);
  await a.restart();
  const saved = a.barn.bugs(miner.id)[1];
  assert.equal(saved.stage, 'egg');
  assert.equal(saved.hatchAt, egg.hatchAt);
  assert.equal(a.barn.siftTailings(miner.id).next, after.fossilAt * 1000);
  assert.equal(a.barn.farmBugs(miner.id).length, 0);
  a.clock.now = saved.hatchAt;
  a.barn.refresh(miner.id, saved.eggAt);
  assert.equal(a.barn.bugs(miner.id)[1].stage, 'creature');
  assert.deepEqual(a.world.doc.profiles[miner.id].book, []);
  a.barn.adopt(miner.id, { wildId: 'third', battleId: 'last-stall', species: 'pyrops', level: 2 });
  a.clock.now = after.fossilAt * 1000;
  a.barn.siftTailings(miner.id);
  assert.ok(a.barn.farmBugs(miner.id)[0].tailings);
});

const latch = '/api/valley/unlock';

test('the Foreman checks for a living level 10 bug only after admission, including stalls and frozen Farms', async t => {
  const codeword = randomUUID(), a = await setup(t, { SHAFT_13_OPEN: 'playtest', SHAFT_13_CODEWORD: codeword });
  const miner = await a.login('Will', false), id = miner.id;
  assert.equal((await miner.office()).needsLevelTen, undefined);
  assert.equal((await miner.post(latch, { codeword })).body.valley.needsLevelTen, true);
  a.barn.layEgg(id);
  assert.equal((await miner.office()).needsLevelTen, true);
  a.barn.adopt(id, { species: 'lamprima', level: 9, wildId: 'blue', battleId: 'blue' });
  assert.equal((await miner.office()).needsLevelTen, true);
  const scout = a.barn.adopt(id, { species: 'sagra', level: 10, wildId: 'pip', battleId: 'pip' });
  assert.equal(a.barn.whereIs(id, scout.eggAt), 'stall');
  assert.equal((await miner.office()).needsLevelTen, false);
  a.barn.toFarm(id, scout.eggAt);
  assert.equal((await miner.office()).needsLevelTen, false);

  const solo = await a.login('Sid', false);
  a.barn.adopt(solo.id, { species: 'sagra', level: 11, wildId: 'dawn', battleId: 'dawn' });
  assert.equal((await solo.post(latch, { codeword })).body.valley.needsLevelTen, false);
  a.clock.now = a.barn.deathAt(a.barn.penOf(solo.id)) + 1;
  assert.equal((await solo.office()).needsLevelTen, true, 'the former partner has died');
  assert.equal((await miner.office()).needsLevelTen, false, 'the farm clock stayed frozen');
});

test('playtest admission is per miner, survives restart, and is rechecked at the socket', async t => {
  const codeword = randomUUID(), env = { SHAFT_13_OPEN: 'playtest', SHAFT_13_CODEWORD: codeword };
  const a = await setup(t, env), first = await a.login('Ned'), second = await a.login('Al');
  assert.equal((await a.request(latch, null, { codeword })).status, 401);
  assert.equal((await first.office()).locked, true);
  assert.equal((await first.post('/api/mines/start', { shaft: '13' })).status, 403);
  assert.equal((await first.scouts()).status, 403);
  assert.equal((await first.offering()).status, 403);
  for (const route of ['guide', 'offering', 'locker', 'enter', 'rescue', 'evacuate'])
    assert.equal((await first.post('/api/valley/' + route, { codeword })).status, 403);
  for (const bad of ['', null, [codeword], {}, 'wrong'])
    assert.equal((await first.post(latch, { codeword: bad })).status, 403);
  assert.equal((await first.post(latch, { codeword })).status, 429);
  assert.equal((await second.post(latch, { codeword })).status, 200);
  assert.equal((await first.office()).open, false);
  a.clock.now += 60_001;
  const unlocked = await first.post(latch, { codeword: ' ' + codeword + ' ' });
  assert.equal(unlocked.status, 200);
  assert.ok(unlocked.body.valley.open && unlocked.body.valley.eligible);
  assert.equal(unlocked.body.shafts.find(s => s.id === '13').expedition, true);
  assert.ok(!JSON.stringify(unlocked.body).includes(codeword));
  assert.ok(!fs.readFileSync(path.join(a.dataDir, 'valley.json'), 'utf8').includes(codeword));
  const ticket = await first.ticket();
  const grant = a.world.doc.admissions[first.id];
  a.world.doc.admissions[first.id] = a.world.doc.admissions[second.id];
  assert.equal(await (await a.connect(ticket)).closed, 4003);
  a.world.doc.admissions[first.id] = grant;
  const socket = await first.join();
  const state = await socket.read();
  assert.equal(state.me, first.id);
  assert.ok(!JSON.stringify(state).includes(grant));
  Object.assign(a.world.players[first.id], { safe: false, x: 0, z: 74, haul: [{ species: 'darwinylus', level: 2 }] });
  await socket.disconnect();
  await a.restart();
  assert.equal((await first.office()).open, true);
  assert.equal((await second.office()).open, true);
  assert.equal((await (await a.login('Sid')).office()).locked, true);
  env.SHAFT_13_CODEWORD = randomUUID();
  await a.restart();
  assert.equal((await first.office()).locked, true);
  assert.equal((await first.post(latch, { codeword })).status, 403);
  assert.equal((await first.post(latch, { codeword: env.SHAFT_13_CODEWORD })).status, 200);
  assert.equal((await first.office()).visited, true);
  assert.equal((await second.office()).locked, true);
});

test('the default and legacy enabled setting still require the playtest codeword', async t => {
  for (const flag of [undefined, '1']) {
    const codeword = randomUUID(), a = await setup(t, { SHAFT_13_OPEN: flag, SHAFT_13_CODEWORD: codeword });
    const miner = await a.login('Cliff');
    assert.equal((await miner.office()).locked, true);
    assert.equal((await miner.scouts()).status, 403);
    assert.equal((await miner.post(latch, { codeword })).status, 200);
    assert.equal((await miner.office()).open, true);
    assert.equal(a.world.doc.pyramid, 1);
  }
});

test('disabled and unknown modes are sealed without touching old progress', async t => {
  for (const flag of ['0', 'unknown']) {
    const codeword = randomUUID(), a = await setup(t, { SHAFT_13_OPEN: flag, SHAFT_13_CODEWORD: codeword });
    const miner = await a.login('Cliff');
    const office = await miner.office();
    assert.equal(office.open, false);
    assert.equal(office.locked, false);
    assert.equal((await miner.post(latch, { codeword })).status, 403);
    assert.equal((await miner.post('/api/valley/guide')).status, 403);
    assert.equal(a.world.doc.pyramid, undefined);
    assert.equal(fs.existsSync(path.join(a.dataDir, 'valley.json')), false);
  }
});

test('gated playtests also reset once and clear earlier invitations before any admission', async t => {
  const codeword = randomUUID(), env = { SHAFT_13_OPEN: 'playtest', SHAFT_13_CODEWORD: codeword };
  const a = await setup(t, env), miner = await a.login('Kay', true, false);
  const { id } = miner;
  assert.equal((await miner.post(latch, { codeword })).status, 200);
  a.service.shop.inv(id).own['mine-permit13'] = 1;
  a.service.shop.save();
  const old = structuredClone(a.world.doc);
  delete old.pyramid;
  old.profiles[id] = home();
  old.profiles[id].stock.wood = 50;
  old.profiles.another = home();
  await a.restart(old);
  assert.equal(a.world.doc.pyramid, 1);
  assert.deepEqual(a.world.doc.profiles, {});
  assert.equal(a.world.doc.admissions, undefined);
  assert.equal(a.world.doc.opened, null);
  assert.equal(a.service.store.players[id].mining?.shaft13Refund, undefined);
  assert.ok((await miner.office()).locked);
  assert.equal((await miner.post(latch, { codeword })).status, 200);
  assert.equal((await miner.office()).paid, false);
  assert.equal((await miner.post('/api/valley/enter')).status, 409);
  a.world.doc.profiles[id] = home();
  a.world.doc.profiles[id].stock.wood = 7;
  await a.restart();
  assert.equal((await miner.office()).open, true);
  assert.equal(a.world.doc.profiles[id].stock.wood, 7);
  env.SHAFT_13_OPEN = 'public';
  await a.restart();
  assert.equal(a.world.doc.profiles[id].stock.wood, 7);
  assert.equal(a.world.doc.admissions, undefined);
  assert.equal(a.service.store.players[id].mining.shaft13Refund.amount, 3000);
});

test('the scout swap survives a restart and never opens a window to sacrifice the original partner', async t => {
  const codeword = randomUUID(), env = { SHAFT_13_OPEN: 'playtest', SHAFT_13_CODEWORD: codeword };
  const a = await setup(t, env), miner = await a.login('Marv', false, false), id = miner.id;
  assert.equal((await miner.post(latch, { codeword })).status, 200);
  const add = (species, level, name) => {
    a.clock.now += 100;
    return a.barn.adopt(id, { species, level, name, wildId: name, battleId: name }).eggAt;
  };
  const home = add('lamprima', 18, 'Blue'), scout = add('sagra', 14, 'Pip');
  const low = add('brachinus', 10, 'Pepper');
  guideTrips(a.barn, id, home);
  assert.equal((await a.request('/api/valley/scouts', null)).status, 401);
  const q = (await miner.scouts()).body;
  assert.deepEqual(q.bugs.map(b=>b.id), [scout, low]);
  assert.equal(q.partner.id, home);
  assert.equal(q.guideGoal, GUIDE_TRIPS);
  assert.doesNotMatch(JSON.stringify(q), /sacrif|offering|rareCount|blocked|required|"count"|time machine/i);
  const swap = body => miner.post('/api/valley/guide', body);
  const plan = { bug: scout, partner: home, token: q.token, where: 'stall' };
  assert.equal((await a.request('/api/valley/guide', null, plan)).status, 401);
  assert.equal((await swap({ ...plan, bug: home })).status, 409);
  assert.equal((await swap({ ...plan, token: 'stale' })).status, 409);
  assert.equal((await swap(plan)).status, 200);
  assert.equal((await swap(plan)).status, 409);
  await a.restart();
  const guide = () => a.service.mines.tripGuide(id, { rulesVersion: 2, shaft: '7' }, scout);
  assert.ok(guide());
  const duty = (await miner.office()).duty;
  assert.deepEqual([duty.home, duty.guide, duty.trips], [home, scout, 0]);
  const token = (await miner.offering()).body.token;
  const bad = await miner.post('/api/valley/offering', { token, bugs: [home], scout: home });
  assert.equal(bad.status, 409);
  assert.match(bad.body.error, /Switch back/);
  const back = { partner: scout, bug: home, where: 'stall' };
  assert.equal((await swap({ ...back, where: 'farm' })).status, 409);
  assert.equal((await swap(back)).status, 200);
  assert.equal((await miner.office()).duty, undefined);
  assert.equal((await miner.offering()).body.partner.id, home);
  assert.equal(a.barn.shaftPaid(id), false);
  assert.equal(a.barn.bugs(id).length, 3);
  guideTrips(a.barn, id, scout, low);
  const review = await miner.offering(low);
  assert.equal(review.status, 200);
  const pay = bug => miner.post('/api/valley/offering', { token: review.body.token, scout: bug, bugs: [bug] });
  assert.equal((await pay(scout)).status, 409);
  assert.equal((await pay(low)).body.scout, low);
});

test('the nurse checks admission, bills the real guide once and resumes the night after a restart', async t => {
  const codeword = randomUUID(), env = { SHAFT_13_OPEN: 'playtest', SHAFT_13_CODEWORD: codeword };
  const a = await setup(t, env), miner = await a.login('Nell', true, false), { id } = miner;
  const player = () => a.service.store.players[id];
  a.clock.now += 100;
  const guide = a.barn.adopt(id, { name: 'Pip', species: 'sagra', level: 10, wildId: 'pip', battleId: 'pip' }).eggAt;
  const route = '/api/valley/guide-care', bill = { action: 'medicine', id: guide, price: 0 };
  player().mining.guideTrips = { [guide]: 3 };
  player().mining.guideCare = { id: guide };
  assert.equal((await a.request(route, null, bill)).status, 401);
  assert.equal((await miner.post(route, bill)).status, 403);
  assert.equal((await miner.office()).care, undefined);
  assert.equal((await miner.post(latch, { codeword })).status, 200);
  const before = player().bankroll, office = await miner.office();
  assert.equal(office.care.stage, 'infected');
  assert.equal(office.care.id, guide);
  assert.equal(office.care.name, 'Pip');
  assert.equal(office.care.price, 500);
  assert.match((await miner.scouts()).body.reason, /nurse/);
  const clockIn = () => miner.post('/api/mines/start', { rulesVersion: 2 });
  assert.equal((await clockIn()).body.code, 'guide_care');
  assert.equal((await miner.post(route, { ...bill, id: String(guide) })).status, 409);
  const receipts = await Promise.all([miner.post(route, bill), miner.post(route, bill)]);
  for (const receipt of receipts) {
    assert.equal(receipt.status, 200);
    assert.equal(receipt.body.care.stage, 'vigil');
    assert.equal(receipt.body.bankroll, before - 500);
  }
  env.SHAFT_13_CODEWORD = randomUUID();
  await a.restart();
  assert.equal((await miner.office()).care, undefined);
  assert.equal((await miner.post(route, bill)).status, 403);
  assert.equal((await miner.post(latch, { codeword: env.SHAFT_13_CODEWORD })).status, 200);
  assert.equal((await miner.office()).care.stage, 'vigil');
  const home = { action: 'home', id: guide };
  assert.equal((await miner.post(route, { ...home, remainingMs: 0 })).status, 409);
  a.clock.now += receipts[0].body.care.remainingMs;
  assert.deepEqual((await miner.post(route, home)).body, { care: null, bankroll: before - 500 });
  await a.restart();
  assert.equal((await miner.office()).care, undefined);
  assert.equal((await miner.post(route, bill)).status, 409);
  assert.equal(player().mining.guideTrips[guide], 3);
  assert.equal(player().bankroll, before - 500);
  assert.equal((await clockIn()).status, 200);
});

test('refusal requires access and the actual ready scout, keeps the shaft locked, and remembers a later betrayal', async t => {
  const codeword = randomUUID(), a = await setup(t, { SHAFT_13_OPEN: 'playtest', SHAFT_13_CODEWORD: codeword });
  const miner = await a.login('Pearl', true, false), { id } = miner;
  const url = '/api/valley/refuse', refuse = body => miner.post(url, body);
  a.clock.now += 100;
  const scout = a.barn.adopt(id, { species: 'sagra', level: 10, wildId: 'one', battleId: 'one' }).eggAt;
  assert.equal((await a.request(url, null, {})).status, 401);
  assert.equal((await refuse({ scout })).status, 403);
  assert.equal((await miner.post(latch, { codeword })).status, 200);
  const early = (await miner.offering()).body;
  assert.equal((await refuse({ scout, token: early.token, trips: 99 })).status, 409);
  guideTrips(a.barn, id, scout);
  const list = (await miner.scouts()).body;
  assert.equal((await refuse({ scout, token: list.token })).status, 409);
  assert.equal((await miner.post('/api/valley/offering', { scout, token: list.token, bugs: [scout] })).status, 409);
  const ready = (await miner.offering()).body, body = { scout, token: ready.token };
  assert.equal((await refuse({ scout, token: early.token })).status, 409);
  assert.equal((await refuse({ ...body, scout: String(scout) })).status, 409);
  assert.equal((await refuse({ ...body, scout: ready.partner.id })).status, 409);
  a.service.mines.doc.active[id] = { shaft: '7' };
  assert.equal((await refuse(body)).status, 409);
  delete a.service.mines.doc.active[id];
  assert.ok(!a.barn.penOf(id, scout).lifetimePartner);
  const saved = await refuse(body);
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.body, { scout, spared: true, lifetimePartner: true });
  await a.restart();
  assert.deepEqual((await refuse(body)).body, saved.body);
  assert.equal((await miner.post('/api/valley/enter')).status, 409);
  assert.equal((await miner.office()).paid, false);
  const scouts = (await miner.scouts()).body;
  assert.equal(scouts.bugs.find(b => b.id === scout).spared, true);
  const home = ready.partner.id;
  assert.equal((await miner.post('/api/valley/guide', { partner: home, bug: scout, where: 'stall', token: scouts.token })).status, 200);
  assert.equal((await miner.office()).duty.spared, true);
  assert.equal((await refuse({ scout, token: (await miner.offering()).body.token })).status, 409);
  assert.equal((await miner.post('/api/valley/guide', { partner: scout, bug: home, where: 'stall' })).status, 200);
  const quote = (await miner.offering()).body;
  assert.equal(quote.bugs.find(b => b.id === scout).spared, true);
  const paid = await miner.post('/api/valley/offering', { token: quote.token, scout, bugs: [scout] });
  assert.equal(paid.status, 200);
  assert.equal(paid.body.betrayed, true);
  assert.equal(paid.body.bugs[0].spared, true);
  assert.equal((await refuse(body)).status, 409);
  await a.restart();
  assert.deepEqual((await miner.offering()).body.receipt, paid.body);
  const { stable } = a.barn.view(id);
  assert.deepEqual(stable.keepsakes, [{ id: scout, name: paid.body.bugs[0].name, guideTrips: GUIDE_TRIPS }]);
});

test('both public and unlocked playtest accounts must earn the offering, once, even across a restart', async t => {
  for (const flag of ['playtest', 'public']) {
    const env = { SHAFT_13_OPEN: flag, SHAFT_13_CODEWORD: randomUUID() };
    const a = await setup(t, env), miner = await a.login('Ned', true, false);
    if (flag === 'playtest') {
      assert.equal((await miner.office()).locked, true);
      assert.equal((await miner.post(latch, { codeword: env.SHAFT_13_CODEWORD })).status, 200);
    }
    const office = await miner.office();
    assert.ok(office.open && !office.paid && !office.eligible && !office.visited);
    assert.equal((await miner.post('/api/valley/enter', { paid: true })).status, 409);
    assert.equal((await a.request('/api/valley/offering', null, {})).status, 401);
    const token = randomUUID();
    a.valley.tickets.set(token, { id: miner.id, until: a.clock.now + 30000 });
    assert.equal(await (await a.connect(token)).closed, 4003);
    const spare = a.barn.adopt(miner.id, { species: 'brachinus', level: 10, wildId: 'spare', battleId: 'one' });
    const first = (await miner.offering()).body;
    assert.equal((await miner.post('/api/valley/offering', { token: first.token, scout: spare.eggAt, bugs: [spare.eggAt] })).status, 409);
    guideTrips(a.barn, miner.id, spare.eggAt);
    const quote = await miner.offering();
    assert.equal(quote.status, 200);
    const body = { token: quote.body.token, scout: spare.eggAt, bugs: [spare.eggAt] };
    assert.equal((await miner.post('/api/valley/offering', { ...body, bugs: [] })).status, 400);
    assert.equal(a.barn.bugs(miner.id).length, 2);
    a.service.mines.doc.active[miner.id] = { shaft: '7' };
    assert.equal((await miner.post('/api/valley/offering', body)).status, 409);
    delete a.service.mines.doc.active[miner.id];
    const paid = await miner.post('/api/valley/offering', body);
    assert.equal(paid.status, 200);
    await a.restart();
    assert.deepEqual((await miner.post('/api/valley/offering', body)).body, paid.body);
    assert.equal(a.barn.bugs(miner.id).length, 1);
    assert.ok((await miner.office()).paid);
    const socket = await miner.join();
    assert.equal((await socket.read()).me, miner.id);
    await socket.disconnect();
  }
});

test('closing Shaft 13 blocks new trips but lets a stranded miner evacuate', async t => {
  const env = { SHAFT_13_OPEN: 'public' }, a = await setup(t, env), first = await a.login('Ned'), second = await a.login('Al');
  const socket = await first.join();
  await socket.read();
  Object.assign(a.world.players[first.id], { safe: false, x: 0, z: 74, haul: [{ species: 'darwinylus', level: 2 }] });
  await socket.disconnect();
  env.SHAFT_13_OPEN = '0';
  await a.restart();
  assert.equal((await first.office()).open, false);
  assert.equal((await first.office()).resume, true);
  assert.equal((await first.post('/api/valley/enter')).status, 403);
  assert.equal((await second.post('/api/valley/evacuate', { id: first.id })).status, 403);
  assert.ok(a.barn.onExpedition(first.id));
  assert.equal((await first.post('/api/valley/evacuate')).status, 200);
  assert.ok(!a.barn.onExpedition(first.id));
  assert.equal(a.barn.bugs(first.id).length, 1);
});

test('pyramid launch clears personal playtest progress once, keeping the shared world, Barn and wallets', async t => {
  const env = { SHAFT_13_OPEN: '0' }, a = await setup(t, env);
  const miner = await a.login('Pick'), { id } = miner;
  const partner = a.barn.bugs(id)[0];
  const trip = enter(id, 'Pick', a.barn.fighter(id, partner), 0, a.clock.now / 1000);
  Object.assign(trip, { bornAt: partner.bornAt, safe: false, x: 0, z: 74, haul: [{ species: 'darwinylus', level: 2 }] });
  const camp = home();
  camp.stock.wood = 12;
  camp.acid = { value: 1300, id: 'canister', loaded: true };
  const playtest = { ...a.world.doc, opened: null, admissions: { [id]: 'old' }, profiles: { [id]: camp }, runs: { [id]: trip } };
  playtest.profiles.another = home();
  playtest.rescues.another = { id: 'old' };
  playtest.pairs.a = a.clock.now / 1000 + 3600;
  a.world.spawn(playtest.wilds[0]);
  playtest.wilds[0].owner = id;
  playtest.nodes[0].until = a.clock.now / 1000 + 600;
  Object.assign(a.service.shop.inv(id).own, { 'mine-permit13': 1, 'part-hoist': 2 });
  a.service.shop.save();
  a.barn.layFossil(id, { species: 'titanomyrma', shiny: true });
  await a.restart(playtest);
  assert.equal(a.service.store.players[id].mining?.shaft13Refund, undefined);
  assert.equal(a.barn.bugs(id)[1].stage, 'egg');
  const before = a.service.store.players[id].bankroll;
  env.SHAFT_13_OPEN = 'public';
  await a.restart();
  const opened = a.clock.now;
  assert.equal(a.service.store.loadDoc('valley').admissions, undefined);
  assert.equal(a.service.store.players[id].mining.shaft13Refund.amount, 15000);
  assert.equal(a.barn.bugs(id)[1].stage, 'creature');
  assert.ok(a.barn.bugs(id)[1].shiny);
  assert.deepEqual(a.world.doc.profiles, {});
  assert.deepEqual(a.world.doc.rescues, {});
  assert.deepEqual(a.world.doc.runs, {});
  assert.deepEqual(a.world.doc.pairs, {});
  assert.equal(a.world.doc.wilds[0].owner, null);
  assert.ok(Number.isFinite(a.world.doc.wilds[0].hp));
  assert.equal(a.world.doc.nodes[0].until, playtest.nodes[0].until);
  assert.equal(a.barn.bugs(id)[0].bornAt, partner.bornAt);
  assert.equal(a.barn.bugs(id).length, 2);
  const office = await miner.office();
  assert.ok(!office.paid && !office.resume && !office.visited);
  assert.equal((await miner.post('/api/valley/enter')).status, 409);
  earnShaft(a.barn, id);
  const socket = await miner.join();
  const state = await socket.read();
  assert.notEqual(a.world.players[id].run, trip.run);
  assert.deepEqual(state.haul, []);
  assert.equal(state.home.acid, undefined);
  assert.equal(state.home.stock.wood, home().stock.wood);
  a.world.doc.profiles[id].stock.wood = 7;
  await socket.disconnect();
  a.clock.now += 60000;
  await a.restart();
  assert.equal(a.world.doc.opened, opened);
  assert.equal(a.service.store.players[id].bankroll, before + 15000);
  assert.equal(a.world.doc.profiles[id].stock.wood, 7);
  assert.ok((await miner.office()).paid);
});

test('a restart keeps field notes and the original bait expiry without replaying a partial study', async t => {
  const a = await setup(t), miner = await a.login('Fern'), socket = await miner.join();
  await socket.read();
  const p = a.world.players[miner.id], h = a.world.profile(p);
  Object.assign(p, { x: 100, z: 0, safe: false });
  h.notes = { arthropleura: ['feed', 'strike'] };
  h.lead = 'euphoberia';
  p.items.wood = p.items.resin = 1;
  socket.send({ act: 'bait', kind: 'pollen' });
  const { lure } = await socket.read(s => s.lure);
  await socket.disconnect();
  const checkpoint = structuredClone(a.world.doc);
  checkpoint.runs[miner.id].observation = { id: 'arthropleura-0', behavior: 'sleep', ticks: 39 };
  a.clock.now += 30000;
  await a.restart(checkpoint);
  const back = await miner.join(), s = await back.read();
  assert.deepEqual(s.home.notes, h.notes);
  assert.equal(s.home.lead, h.lead);
  assert.equal(s.observation, null);
  assert.deepEqual(s.lure, lure);
  assert.equal(s.lure.until - s.time, 30);
  assert.equal(s.items.wood + s.items.resin, 0);
});

test('an unreadable world stays sealed on public launch and preserves its save and pending refunds', async t => {
  const env = { SHAFT_13_OPEN: '0' }, a = await setup(t, env), miner = await a.login('Art');
  assert.equal((await miner.office()).open, false);
  a.service.shop.inv(miner.id).own['mine-permit13'] = 1;
  a.service.shop.save();
  const base = { ...a.world.doc, nodes: [], wilds: [] };
  const trip = enter(miner.id, 'Art', { species: 'lamprima', name: 'Bob', level: 8, style: {}, bornAt: 1 }, 0, 1);
  const profiles = { [miner.id]: home() };
  env.SHAFT_13_OPEN = 'public';
  for (const bad of [
    { version: 2, profiles: {} },
    { ...base, pyramid: 2 },
    { ...base, profiles: { [miner.id]: { ...home(), stock: 'broken' } } },
    { ...base, profiles, runs: { [miner.id]: { ...trip, partner: {} } } },
    { ...base, profiles, runs: { [miner.id]: { ...trip, x: null } } },
    { ...base, profiles, runs: { [miner.id]: { ...trip, acid: { value: 1300, origin: { x: null, z: 180 } } } } },
    { ...base, profiles, runs: { [miner.id]: { ...trip, acid: { value: 1300, origin: { x: 500, z: 0 } } } } },
    { ...base, profiles, runs: { [miner.id]: { ...trip, acid: { value: 500000 } } } },
    { ...base, profiles, runs: { [miner.id]: { ...trip, acid: { value: 1300, lifetimePartner: 'false' } } } },
    { ...base, wilds: [{ id: 'arthropleura-0', species: 'arthropleura', owner: miner.id }] },
    { ...base, version: 2, profiles: { [miner.id]: { ...home(), book: null } } },
    { ...base, profiles: { [miner.id]: { ...home(), tagged: null } } },
    { ...base, profiles: { [miner.id]: { ...home(), reports: [0, 0, 0] } } },
    { ...base, profiles: { [miner.id]: { ...home(), countyLessons: 2 } } },
    { ...base, profiles: { [miner.id]: { ...home(), notebook: true, countyLessons: 4 } } },
    { ...base, profiles: { [miner.id]: { ...home(), clearance: { guiding: true, jar: true } } } },
    { ...base, profiles: { [miner.id]: { ...home(), reports: [0, 1, 2], clearance: { guiding: true, jar: 2 } } } },
    { ...base, profiles: { [miner.id]: { ...home(), samples: [-1] } } },
    { ...base, profiles, runs: { [miner.id]: { ...trip, samples: [8] } } },
    { ...base, profiles: { [miner.id]: { ...home(), notes: { isotelus: ['feed', 'feed'] } } } },
    { ...base, profiles: { [miner.id]: { ...home(), notes: { isotelus: 'sleep' } } } },
    { ...base, profiles, runs: { [miner.id]: { ...trip, lure: { kind: 'bait', bait: 'unknown' } } } },
    { ...base, wilds: [{ id: 'unknown-0', species: 'unknown' }] },
    { ...base, runs: { [miner.id]: trip } },
    { ...base, profiles, runs: { [miner.id]: { ...trip, haul: [{ species: 'unknown' }] } } },
  ]) {
    await a.restart(bad);
    const office = await miner.office();
    assert.equal(office.open, false);
    assert.equal((await miner.post('/api/valley/enter')).status, 403);
    assert.equal(a.service.store.players[miner.id].mining?.shaft13Refund, undefined);
    assert.deepEqual(a.service.store.loadDoc('valley', null), bad);
  }
});

// Drive the authoritative simulation clock while real sockets remain connected.
function finishCut(a, p, site) {
  const seconds = a.world.snapshot(p).miningSeconds;
  for (let step = 0; step <= seconds * 20 + 1 && !p.acid; step++) {
    if (step % 5 === 0) a.world.action(p, { act: 'mine', id: site.id });
    a.clock.now += 50;
    a.world.clock();
    a.world.stepMiner(p);
  }
  assert.ok(p.acid);
}

test('the socket uses the same owned Chimera and fastest mine gear as Shaft 7', async t => {
  const a = await setup(t), miner = await a.login('Chester'), { id } = miner;
  a.service.shop.inv(id).own['mine-shopvac'] = 1;
  a.service.shop.save();
  a.barn.doc.chimera[id] = { species: 'lamprima', name: 'Pip', frozenBug: 'private', fusedAt: a.clock.now };
  a.barn.save();
  const socket = await miner.join();
  const state = await socket.read();
  assert.equal(state.miningSeconds, firstAcidSeconds(30));
  assert.ok(state.miningSeconds < firstAcidSeconds());
  assert.deepEqual(state.players.find(m => m.id === id).chimera, a.service.mines.chimera(id));
  socket.send({ act: 'findAcid' });
  const map = await socket.read(s => s.findingAcid);
  assert.equal(map.guide.kind, 'acid');
  assert.ok(!map.home.notebook);
  await socket.disconnect();
});

test('a First Acid cart pays its owner once across the wallet and valley checkpoint boundary', async t => {
  const a = await setup(t), miner = await a.login('Agnes'), socket = await miner.join();
  const start = await socket.read();
  const { id } = miner;
  const profile = () => a.world.doc.profiles[id];
  const player = () => a.service.store.players[id];
  const opening = player().bankroll, mining = structuredClone(player().mining);
  const cart = start.nodes.find(n => n.kind === 'cart');
  const seep = a.world.doc.nodes.find(n => n.kind === 'acid');
  assert.equal(cart.value, 1500);
  a.world.doc.wilds = [];
  const p = a.world.players[id];
  socket.send({ act: 'ship', value: 500000 });
  Object.assign(p, { x: seep.x, z: seep.z });
  await socket.read(s => !s.safe && s.nodes.some(n => n.id === seep.id));
  const amount = firstAcidValue(p.partner, seep);
  socket.send({ act: 'use', id: seep.id, value: 500000 });
  socket.send({ act: 'mine', id: seep.id, seconds: 0, progress: 1, value: 500000, chimera: true });
  const begun = await socket.read(s => s.players.find(m => m.id === id)?.mining);
  assert.equal(begun.miningSeconds, firstAcidSeconds());
  assert.ok(!begun.acid);
  finishCut(a, p, seep);
  const field = await socket.read(s => s.acid);
  assert.equal(field.acid.value, amount);
  assert.ok(field.players.find(m => m.id === id).hauling);
  assert.equal(field.guide.id, 'cart');
  assert.equal(player().bankroll, opening);
  assert.ok(!field.nodes.some(n => n.id === seep.id));
  const resume = structuredClone(a.world.doc);
  await a.restart(resume);
  assert.equal(a.world.players[id].acid.value, amount);
  const arriving = await miner.join();
  await arriving.read(s => !!s.acid);
  Object.assign(a.world.players[id], { x: 0, z: -60 });
  const safe = await arriving.read(s => s.safe && s.acid);
  assert.equal(safe.guide.id, 'cart');
  arriving.send({ act: 'load' });
  arriving.send({ act: 'ship' });
  arriving.send({ act: 'exit' });
  await arriving.read(s => s.safe && s.acid && /canister/.test(s.notice));
  assert.ok(!profile().acid, 'camp line is too far to secure or load');
  assert.equal(player().bankroll, opening);
  await arriving.disconnect();
  await a.restart();
  const again = await miner.join();
  await again.read(s => s.safe && !!s.acid);
  Object.assign(a.world.players[id], { x: cart.x, z: cart.z - 2 });
  const delivered = await again.read(s => s.home.acid && !s.acid);
  assert.equal(delivered.home.acid.loaded, false);
  assert.match(delivered.home.lastTrip.supplies, /First Acid/);
  again.send({ act: 'ship' });
  again.send({ act: 'load' });
  await again.read(s => s.home.acid?.loaded);
  assert.equal(player().bankroll, opening);
  const loaded = structuredClone(a.world.doc);
  again.send({ act: 'ship', id: 'forged', value: 500000 });
  again.send({ act: 'ship' });
  const paid = await again.read(s => s.home.lastShipment);
  assert.equal(paid.home.lastShipment.value, amount);
  assert.equal(paid.home.acid, undefined);
  assert.equal(player().bankroll, opening + amount);
  assert.equal(player().mining.earned, mining.earned + amount);
  assert.equal(player().mining.shifts, mining.shifts);
  assert.equal(player().txns.filter(e => /First Acid/.test(e.note)).length, 1);
  assert.equal(player().txns.at(-1).type, 'mine');
  // Crash after paying but before the empty cart was saved. The ledger can
  // roll over before recovery and still isn't needed for deduplication.
  player().txns = [];
  a.service.store.savePlayers();
  await a.restart(loaded);
  assert.equal(profile().acid, undefined);
  assert.deepEqual(profile().lastShipment, paid.home.lastShipment);
  assert.equal(player().bankroll, opening + amount);
  assert.equal(player().mining.earned, mining.earned + amount);
  assert.ok(a.world.doc.nodes.find(n => n.id === seep.id).until > a.world.t);
});

test('a Lifetime Partner earns the First Acid bonus at the seep, even if another partner later ships it', async t => {
  const a = await setup(t), { id } = await a.login('Gloria');
  const partner = a.barn.penOf(id);
  const base = a.barn.fighter(id, partner);
  const bonded = a.barn.fighter(id, { ...partner, lifetimePartner: true });
  const p = a.world.connect(id, 'Gloria', bonded);
  const regular = enter(id, 'Gloria', base, 0, a.world.t);
  assert.equal(p.partner.damage, regular.partner.damage * 1.2);
  assert.equal(p.partner.maxHp, regular.partner.maxHp);
  const seep = a.world.doc.nodes.find(n => n.kind === 'acid');
  Object.assign(p, { x: seep.x, z: seep.z, safe: false });
  const amount = firstAcidValue(bonded, seep);
  assert.equal(amount, Math.round(firstAcidValue(base, seep) * 1.2));
  finishCut(a, p, seep);
  assert.equal(p.acid.value, amount);
  const profile = a.world.doc.profiles[id];
  profile.acid = { ...p.acid, id: randomUUID(), loaded: true };
  delete p.acid;
  a.world.leave(p);
  await a.restart();
  const sender = a.world.connect(id, 'Gloria', base);
  Object.assign(sender, { x: 0, z: 13 });
  const player = a.service.store.players[id], before = player.bankroll;
  a.world.action(sender, { act: 'ship', value: 500000 });
  a.world.action(sender, { act: 'ship' });
  assert.equal(player.bankroll, before + amount);
  assert.equal(player.mining.lastAcidShipment.value, amount);
});

test('a failed cart payment leaves one loaded canister, safe to retry after a restart', async t => {
  const a = await setup(t), miner = await a.login('June');
  const { id } = miner;
  const player = () => a.service.store.players[id];
  const before = player().bankroll;
  const enterCamp = () => a.world.connect(id, 'June', { species: 'lamprima', level: 5, bornAt: 1 });
  const p = enterCamp(), store = a.service.store;
  const h = a.world.profile(p);
  h.acid = { id: randomUUID(), value: 1300, loaded: true };
  const commit = store.commitPlayerDrafts;
  const events = [];
  a.service.accounts.onLog = (_, event) => events.push(event);
  store.commitPlayerDrafts = () => { throw new Error('out of space'); };
  try {
    assert.throws(() => a.world.action(p, { act: 'ship' }), /out of space/);
  } finally {
    store.commitPlayerDrafts = commit;
  }
  assert.equal(player().bankroll, before);
  assert.ok(!player().mining.lastAcidShipment);
  assert.equal(events.length, 0, 'a failed write leaves no phantom admin payout');
  assert.ok(h.acid.loaded);
  await a.restart();
  assert.ok(a.world.doc.profiles[id].acid.loaded);
  const returned = enterCamp();
  a.world.action(returned, { act: 'ship' });
  assert.equal(player().bankroll, before + 1300);
  assert.equal(player().txns.filter(e => /First Acid/.test(e.note)).length, 1);
});

test('camp banks supplies without healing and Hikari bills once for both patients', async t => {
  const a = await setup(t), user = await a.login('Bandages');
  const socket = await user.join();
  await socket.read(s => s.safe);
  const p = a.world.players[user.id], wallet = a.service.store.players[user.id];
  const treat = () => a.world.action(p, { act: 'medic', fee: 0 });
  wallet.bankroll = 10;
  Object.assign(p, { hp: 31, safe: false, x: 100 });
  p.partner.hp = 0;
  p.items.wood = 1;
  treat();
  assert.equal(wallet.bankroll, 10);
  p.x = 0;
  a.world.stepMiner(p);
  assert.equal(p.safe, true);
  assert.equal(p.items.wood, 0);
  assert.equal(p.hp, 31);
  assert.equal(p.partner.hp, 0);
  p.safe = false;
  a.world.stepMiner(p);
  assert.equal(p.notice, 'Back at camp.');
  assert.equal(p.hp, 31);
  assert.equal(p.partner.hp, 0);
  p.duel = 'opponent';
  treat();
  delete p.duel;
  assert.equal(wallet.bankroll, 10);
  wallet.bankroll = 9.99;
  treat();
  assert.equal(p.hp, 31);
  assert.equal(p.partner.hp, 0);
  assert.equal(wallet.bankroll, 9.99);
  wallet.bankroll = 10;
  treat();
  assert.equal(p.hp, 100);
  assert.equal(p.partner.hp, p.partner.maxHp);
  assert.equal(wallet.bankroll, 0);
  assert.equal(wallet.txns.at(-1).amount, -10);
  wallet.bankroll = 10;
  treat();
  assert.equal(wallet.bankroll, 10);
  await socket.disconnect();
});

test('a cleared county journal receives one survey jar, and even a missed seal spends it across restarts', async t => {
  const a = await setup(t), user = await a.login('Tupperware'), { id } = user;
  a.world.doc.profiles[id] = {
    ...home(), reports: [0, 1, 2], notebook: true, countyCatch: 'first', book: ['arthropleura'],
    tagged: ['hallucinochrysa'], notes: { hallucinochrysa: ['feed'] },
  };
  assert.equal((await user.office()).surveyJar, true, 'show the gift before the first ride on an older save');
  assert.equal(a.world.doc.profiles[id].clearance, undefined, 'opening the office does not edit the journal');
  const socket = await user.join();
  const first = await socket.read();
  assert.equal(first.nextJar, 'jar');
  assert.equal(first.jarStock.jar, 1);
  await a.restart();
  assert.ok((await user.office()).surveyJar);
  const live = await user.join();
  assert.equal((await live.read()).jars, 1);
  const player = a.world.players[id], bug = a.world.wilds.find(w => w.id === 'hallucinochrysa-0');
  Object.assign(player, { x: bug.x, z: bug.z, safe: false });
  Object.assign(player.partner, { x: bug.x, z: bug.z });
  Object.assign(bug, { hp: 2, exposed: a.world.t + 10 });
  live.send({ act: 'attack', id: bug.id });
  await finishSwing(a.clock, live, player, bug);
  await live.read(s => s.hunt === bug.id && s.wilds.some(w => w.id === bug.id && w.ready));
  bug.ready = bug.window;
  live.send({ act: 'capture', id: bug.id, jar: 'jar' });
  await live.read(s => s.jars === 0 && /Missed/.test(s.notice));
  await a.restart();
  const back = await user.join();
  const after = await back.read();
  assert.equal(after.jars, 0);
  assert.equal(after.home.lastJar, undefined);
  assert.deepEqual(after.home.clearance, { guiding: true, jar: false });
  assert.equal((await user.office()).surveyJar, false);
  assert.equal(a.service.shop.jars(id), 0);
});

test('skipped inspector tips survive restart without leaving a paused trip in the save', async t => {
  const a = await setup(t), user = await a.login('Surveyor'), socket = await user.join();
  await socket.read();
  const p = a.world.players[user.id];
  Object.assign(p, { x: -2, z: -75, safe: false });
  Object.assign(p.partner, { x: -4.5, z: -78 });
  socket.send({ act: 'lessons' });
  socket.send({ act: 'use', id: 'inspector' });
  const found = await socket.read(s => s.lesson === 'notebook');
  assert.equal(found.wilds.length, 1);
  assert.ok(found.wilds[0].county);
  socket.send({ act: 'continue', page: 'notebook', skip: true });
  await socket.read(s => s.home.countyLessons === 3 && !s.lesson);
  await a.restart();
  const live = await user.join();
  live.send({ act: 'lessons' });
  const resumed = await live.read(s => s.home.countyLessons === 3);
  assert.equal(resumed.lesson, undefined);
  const player = a.world.players[user.id], bug = player.guardian;
  Object.assign(bug, { hp: 2, exposed: a.world.t + 10 });
  live.send({ act: 'attack', id: bug.id });
  await finishSwing(a.clock, live, player, bug);
  const seal = await live.read(s => s.hunt === bug.id && s.wilds.some(w => w.id === bug.id && w.ready));
  assert.equal(seal.lesson, undefined);
});

test('a replayed inspector lesson cannot duplicate a numbered specimen after trade or change a receipt', async t => {
  const a = await setup(t), { id } = await a.login('Bea'), other = await a.login('Fin');
  const { species, specimen } = a.world.countyHunt({ id });
  const haul = [{ species, level: 3, specimen, county: true }];
  const receipt = a.world.bank({ id, run: 'initial', haul });
  assert.equal(a.world.bank({ id, run: 'initial', haul }), receipt);
  const original = a.barn.bugs(id).find(b => b.specimen?.code === specimen.code);
  a.service.trades.propose(id, { to: other.id, give: [original.eggAt], want: [] });
  a.service.trades.accept(other.id, a.barn.doc.trades[0].id);
  assert.equal(a.world.bank({ id, run: 'again', haul }), 'County specimen already issued.');
  const owns = owner => [...a.barn.bugs(owner), ...a.barn.farmBugs(owner)].filter(b => b.specimen?.code === specimen.code);
  assert.equal(owns(id).length, 0);
  assert.equal(owns(other.id).length, 1);
});

test('county jar survives a field restart and a replay between Barn and valley saves, preserving a veteran’s original', async t => {
  const a = await setup(t), miner = await a.login('Rosa'), { id } = miner;
  a.barn.depositValley(id, 'previous', [{ species: 'arthropleura', level: 7, shiny: true }]);
  const original = a.barn.bugs(id)[1].bornAt;
  const socket = await miner.join();
  await socket.read();
  const p = a.world.players[id];
  a.world.profile(p).book.push('arthropleura');
  Object.assign(p, { x: -2, z: -75, safe: false });
  Object.assign(p.partner, { x: -4.5, z: -78 });
  socket.send({ act: 'use', id: 'inspector' });
  const lead = await socket.read(s => s.home.notebook);
  const g = p.guardian;
  assert.equal(lead.guide.id, g.id);
  await a.restart();
  const live = await miner.join();
  const resume = await live.read();
  assert.equal(resume.guide.id, g.id);
  const player = a.world.players[id], bug = player.guardian;
  Object.assign(bug, { hp: 2, exposed: a.world.t + 10 });
  live.send({ act: 'attack', id: bug.id });
  await finishSwing(a.clock, live, player, bug);
  await live.read(s => s.hunt === bug.id && s.wilds.some(w => w.id === bug.id && w.ready));
  bug.ready = bug.window - 0.8;
  live.send({ act: 'capture', id: bug.id });
  const caught = await live.read(s => s.haul.length === 1);
  assert.equal(caught.jars, 0);
  assert.equal(caught.home.lastJar, undefined);
  assert.equal(caught.haul[0].specimen.code, g.specimen.code);
  Object.assign(player, { x: 0, z: 8 });
  const checkpoint = structuredClone(a.world.doc);
  await live.read(s => s.safe && s.home.countyCatch === 'extra');
  await a.restart(checkpoint);
  await a.restart();
  const kept = a.barn.bugs(id).filter(b => b.species === 'arthropleura');
  assert.equal(kept.length, 2);
  assert.ok(kept.some(b => b.bornAt === original && b.shiny));
  assert.ok(kept.some(b => b.specimen?.code === g.specimen.code));
  const back = await miner.join();
  const frame = await back.read();
  assert.equal(frame.home.countyCatch, 'extra');
  assert.equal(a.world.players[id].guardian, undefined);
  assert.equal(requirement(frame.home, frame, 'arthropleura'), '');
});
