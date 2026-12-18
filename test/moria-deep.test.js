// Unit + HTTP integration tests for the Mines of Moria secret door, descending tunnel, enormous vaulted hall,
// goblin pillar-climb, Balrog arrival, Bridge of Khazad-dûm escape, and server-side bug rescue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import {
  CHAMBER, RADIUS, createAmbush, knockSkeleton, secretDoorUnlocked, secretDoorTriggered,
} from '../client/src/mines/moria.js';
import {
  DEEP, HALL_Y, deepFloorY, deepBlocked, isOffBridge, reachedDeepExit,
  createDeepState, stepDeep, swingDeepGoblins, deepLine,
} from '../client/src/mines/moriaDeep.js';

async function fixture(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-moria-deep-'));
  const clock = { now: 1_800_000_000_000 };
  const { app, service, shutdown } = createApp({
    dataDir, now: () => clock.now, devLogin: true, env: { MINE_TRAINING: '0' },
    vein: () => ({ veinMs: 60000, cells: 7 }), scareInt: n => n - 1,
  });
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => {
    shutdown(); server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const urlBase = 'http://127.0.0.1:' + server.address().port;
  const client = cookie => async (method, url, body) => {
    const res = await fetch(urlBase + url, {
      method,
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, headers: res.headers, body: await res.json() };
  };
  const anon = client();
  const login = async name => {
    const res = await anon('POST', '/auth/dev', { name, email: name + '@example.test' });
    assert.equal(res.status, 200);
    return { id: res.body.id, api: client(res.headers.get('set-cookie').split(';')[0]) };
  };
  return { clock, service, anon, login, dataDir };
}

test('secret door is opposite the well, locked before skeleton drop, and unlocks after', () => {
  // Opposite side of the room from the well (-2.4, -6.9)
  assert.ok(CHAMBER.secretDoor.x > 0, 'secret door sits on the opposite east wall');
  assert.ok(CHAMBER.secretDoor.z > 0, 'secret door sits opposite the back-left well');

  const a = createAmbush(42);
  assert.equal(secretDoorUnlocked(a), false, 'locked while calm');
  assert.equal(secretDoorTriggered(CHAMBER.halfW - RADIUS - 0.1, CHAMBER.secretDoor.z, a), false, 'cannot enter before skeleton drops');

  knockSkeleton(a);
  assert.equal(secretDoorUnlocked(a), true, 'unlocks as soon as skeleton is knocked down');
  assert.equal(secretDoorTriggered(0, 0, a), false, 'does not trigger in middle of room');
  assert.equal(secretDoorTriggered(CHAMBER.halfW - RADIUS - 0.1, CHAMBER.secretDoor.z, a), true, 'triggers when walking right up to the east wall seam');

  a.phase = 'dead';
  assert.equal(secretDoorUnlocked(a), false, 'locked if player is dead');
  assert.equal(secretDoorTriggered(CHAMBER.halfW - RADIUS - 0.1, CHAMBER.secretDoor.z, a), false);
});

test('Deep Moria geometry: sloped tunnel, 24 vaulted pillars, narrow arched bridge, fall & exit', () => {
  // Tunnel descends smoothly from y=0 down to HALL_Y (-11.2)
  assert.equal(deepFloorY(0, 0), 0);
  assert.ok(deepFloorY(0, -28) < -5 && deepFloorY(0, -28) > HALL_Y);
  assert.equal(deepFloorY(0, -56), HALL_Y);
  assert.equal(deepFloorY(0, -96), HALL_Y);

  // Vaulted hall pillars block movement
  assert.equal(DEEP.pillars.length, 24);
  for (const p of DEEP.pillars) {
    assert.equal(deepBlocked(p.x, p.z), true, 'pillar is solid');
  }
  // Open central aisle & east chasm archway
  assert.equal(deepBlocked(0, -96), false);
  assert.equal(deepBlocked(DEEP.chasmArch.x + 1, DEEP.chasmArch.z), false);

  // Narrow arched bridge rises at center and has no side walls
  const midX = (DEEP.bridge.spanStart + DEEP.bridge.spanEnd) / 2;
  assert.ok(deepFloorY(midX, DEEP.bridge.z) > HALL_Y + 2.4, 'bridge arches gracefully upward');
  assert.equal(deepBlocked(midX, DEEP.bridge.z), false);
  assert.equal(deepBlocked(midX, DEEP.bridge.z + 2.0), false, 'bridge has no railings');
  assert.equal(isOffBridge(midX, DEEP.bridge.z), false);
  assert.equal(isOffBridge(midX, DEEP.bridge.z + 1.3), true, 'stepping off narrow bridge falls into chasm');
  assert.equal(reachedDeepExit(DEEP.bridge.exitX + 0.5, DEEP.bridge.z), true);
  assert.equal(reachedDeepExit(midX, DEEP.bridge.z), false);
});

test('Deep Moria state machine: chase -> lost bug -> surrounded -> goblins climb pillars -> red light -> Balrog -> escape', () => {
  const s = createDeepState(7, { lostBug: { id: 99, name: 'Bumble', species: 'beetle', level: 4 } });
  assert.equal(s.phase, 'tunnel');
  // Tunnel goblins are slower than player walk (4.6) so you can outrun them with ease
  for (const g of s.goblins) assert.ok(g.speed < 4.2, 'goblin speed ' + g.speed + ' is outrunnable');

  // Enter the enormous vaulted hall
  stepDeep(s, 0.1, 0, -58);
  assert.equal(s.phase, 'hall');
  assert.ok(deepLine(s).length > 0);

  // Find the lost bug -> goblins surround you
  stepDeep(s, 0.1, DEEP.lostBug.x, DEEP.lostBug.z);
  assert.equal(s.bug.found, true);
  assert.equal(s.phase, 'surrounded');

  // After surround duration -> goblins flee and climb UP the pillars!
  for (let i = 0; i < 20; i++) stepDeep(s, 0.1, DEEP.lostBug.x, DEEP.lostBug.z);
  assert.equal(s.phase, 'flee');
  // Step through flee so goblins bolt to pillars and start climbing vertically
  for (let i = 0; i < 26; i++) stepDeep(s, 0.1, DEEP.lostBug.x, DEEP.lostBug.z);
  const climbing = s.goblins.filter(g => g.state === 'climb' && g.y > HALL_Y + 0.5);
  assert.ok(climbing.length >= 6, 'goblins climb vertically up the pillars: ' + climbing.length);

  // Balrog phase: FIRST red light blooms & giant footsteps sound BEFORE Balrog emerges!
  assert.equal(s.phase, 'balrog');
  assert.ok(s.balrog.redLight > 0.25, 'red light blooms first');
  assert.equal(s.balrog.visible, false, 'Balrog has not fully emerged yet');

  // Advance through red light lead -> giant footsteps + Balrog emerges slowly!
  const seenEvents = [];
  for (let i = 0; i < 30; i++) {
    stepDeep(s, 0.1, 10, DEEP.bridge.z);
    while (s.events.length) seenEvents.push(s.events.shift());
  }
  assert.equal(s.balrog.visible, true, 'Balrog emerges after red light');
  assert.ok(seenEvents.some(e => (typeof e === 'string' ? e : e.type) === 'balrog-step'), 'giant footsteps emitted');
  assert.ok(s.balrog.z > DEEP.balrogSpawn.z, 'Balrog strides slowly forward into the hall');

  // Cross the bridge and reach the exit archway -> escaped!
  stepDeep(s, 0.1, DEEP.bridge.exitX + 0.4, DEEP.bridge.z);
  assert.equal(s.phase, 'escaped');
});

test('Deep Moria failure modes: falling off bridge and being caught by Balrog', () => {
  const s1 = createDeepState(9);
  stepDeep(s1, 0.1, 42, DEEP.bridge.z + 1.5);
  assert.equal(s1.phase, 'fell');

  const s2 = createDeepState(11);
  s2.phase = 'balrog';
  s2.balrog.visible = true;
  s2.balrog.x = 0; s2.balrog.z = -96;
  stepDeep(s2, 0.1, 0.5, -96);
  assert.equal(s2.phase, 'caught');

  // Pickaxe swing knocks back close chasing goblins
  const s3 = createDeepState(13);
  s3.goblins[0].x = 0; s3.goblins[0].z = -2.0;
  const hit = swingDeepGoblins(s3, 0, -0.5, 0);
  assert.ok(hit >= 1, 'pickaxe knocks back chasing goblin');
});

test('HTTP round-trip: goblinTaken -> GET /lost-bug -> POST /bug-rescued restores exact bug to barn, idempotent, zero money touched', async t => {
  const { clock, service, login, dataDir } = await fixture(t);
  const user = await login('moriaRescuer');
  service.barn.layEgg(user.id); clock.now += 10 * 24 * 60 * 60e3; service.barn.refresh?.(user.id);
  const origPen = structuredClone(service.barn.doc.pens[user.id]);
  origPen.name = 'Pippin';
  origPen.level = 5;
  origPen.xp = 320;
  service.barn.commitPen(user.id, origPen);
  const moneyBefore = service.store.players[user.id].bankroll;

  // Start Shaft 7 shift & have goblins drag Pippin down the well
  const start = await user.api('POST', '/api/mines/start', { rulesVersion: 2 });
  assert.equal(start.status, 200);
  const taken = await user.api('POST', '/api/mines/moria/bug-taken', { shiftId: start.body.shiftId });
  assert.equal(taken.status, 200);
  assert.equal(taken.body.moriaBug.taken, true);
  assert.equal(service.barn.doc.pens[user.id], undefined);
  assert.equal(service.barn.goblinTakenOf(user.id).length, 1);

  // GET /api/mines/moria/lost-bug returns Pippin
  const lost = await user.api('GET', '/api/mines/moria/lost-bug');
  assert.equal(lost.status, 200);
  assert.equal(lost.body.bug.name, 'Pippin');
  assert.equal(lost.body.bug.species, origPen.species);
  assert.equal(lost.body.bug.level, 5);

  // POST /api/mines/moria/bug-rescued restores Pippin intact into partner slot
  const rescued = await user.api('POST', '/api/mines/moria/bug-rescued', { shiftId: start.body.shiftId, bugId: lost.body.bug.id });
  assert.equal(rescued.status, 200);
  assert.equal(rescued.body.rescued, true);
  assert.equal(rescued.body.where, 'partner');
  assert.equal(rescued.body.bug.name, 'Pippin');
  assert.equal(service.barn.goblinTakenOf(user.id).length, 0, 'removed from goblinTaken');
  assert.equal(service.barn.doc.pens[user.id].bornAt, origPen.bornAt, 'exact bug identity preserved');
  assert.equal(service.barn.doc.pens[user.id].xp, 320, 'XP preserved');
  assert.equal(service.barn.doc.pens[user.id].level, 5, 'level preserved');
  assert.equal(service.store.players[user.id].bankroll, moneyBefore, 'money untouched');

  // Persisted to barn.json on disk
  const saved = JSON.parse(fs.readFileSync(path.join(dataDir, 'barn.json'), 'utf8'));
  assert.equal(saved.pens[user.id].name, 'Pippin');
  assert.equal(saved.goblinTaken[user.id].length, 0);

  // Idempotent on second call
  const again = await user.api('POST', '/api/mines/moria/bug-rescued', { shiftId: start.body.shiftId, bugId: lost.body.bug.id });
  assert.equal(again.status, 200);
  assert.equal(again.body.rescued, false);
});

test('rescuing a goblinTaken bug when partner slot is already occupied places it safely on bench', async t => {
  const { clock, service, login } = await fixture(t);
  const user = await login('moriaBenchRescuer');
  service.barn.layEgg(user.id); clock.now += 10 * 24 * 60 * 60e3; service.barn.refresh?.(user.id);
  const first = structuredClone(service.barn.doc.pens[user.id]);
  first.name = 'Merry';
  service.barn.commitPen(user.id, first);
  const start = await user.api('POST', '/api/mines/start', { rulesVersion: 2 });
  await user.api('POST', '/api/mines/moria/bug-taken', { shiftId: start.body.shiftId });
  // Player hatches a new partner before rescuing Merry
  service.barn.layEgg(user.id); clock.now += 10 * 24 * 60 * 60e3; service.barn.refresh?.(user.id);
  const second = structuredClone(service.barn.doc.pens[user.id]);
  second.name = 'Sam';
  service.barn.commitPen(user.id, second);
  assert.equal(service.barn.doc.pens[user.id].name, 'Sam');

  const rescued = await user.api('POST', '/api/mines/moria/bug-rescued', { shiftId: start.body.shiftId });
  assert.equal(rescued.status, 200);
  assert.equal(rescued.body.rescued, true);
  assert.equal(rescued.body.where, 'bench');
  assert.equal(service.barn.doc.pens[user.id].name, 'Sam', 'current partner stays intact');
  assert.ok((service.barn.doc.bench[user.id] || []).some(p => p.name === 'Merry'), 'Merry safely restored to bench');
  assert.equal(service.barn.goblinTakenOf(user.id).length, 0);
});
