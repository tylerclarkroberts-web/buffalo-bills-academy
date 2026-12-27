// Unit + HTTP integration tests for the Mines of Moria secret door, descending tunnel, enormous vaulted hall,
// goblin pillar-climb, Balrog arrival, Bridge of Khazad-dûm escape, and server-side bug rescue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { placeMoriaDoor } from '../server/engine/moria-door.js';
import { shiftMaze } from '../server/engine/mine-tiers.js';

const enterMoria = (service, userId, shift, now) => {
  const door = placeMoriaDoor(shiftMaze(shift));
  service.pvp.presence.set(userId, { shiftId: shift.id, key: `${shift.seed}:${shift.cells}:${shift.tier || 0}`, x: door.x, y: door.y, yaw: 0, at: now, startedAt: shift.startedAt, seen: new Map(), notice: null, moria: true, atMoriaDoor: true });
};
import {
  CHAMBER, RADIUS, createAmbush, knockSkeleton, secretDoorUnlocked, secretDoorTriggered,
} from '../client/src/mines/moria.js';
import {
  DEEP, DEEP_TIMING, HALL_Y, deepFloorY, deepBlocked, deepLineBlocked, hallRevealBlend, isOffBridge, reachedDeepExit,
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

test('Deep Moria geometry: dark bent tunnel hides hall, 24 vaulted pillars, narrow arched bridge, fall & exit', () => {
  // 3-leg bent tunnel descends smoothly from y=0 down to HALL_Y (-11.2)
  assert.equal(deepFloorY(0, 0), 0);
  assert.ok(deepFloorY(0, -28) < -4 && deepFloorY(0, -28) > HALL_Y);
  assert.equal(deepFloorY(DEEP.tunnel.exitX, -56), HALL_Y);
  assert.equal(deepFloorY(0, -96), HALL_Y);

  // Walkable path around the 90-degree bends into the vaulted hall
  assert.equal(deepBlocked(0, -20), false, 'Leg 1 walkable');
  assert.equal(deepBlocked(0, DEEP.tunnel.bendZ), false, 'Corner 1 walkable');
  assert.equal(deepBlocked(5, DEEP.tunnel.bendZ), false, 'Leg 2 walkable');
  assert.equal(deepBlocked(DEEP.tunnel.exitX, DEEP.tunnel.bendZ), false, 'Corner 2 walkable');
  assert.equal(deepBlocked(DEEP.tunnel.exitX, -53), false, 'Leg 3 walkable');
  assert.equal(deepBlocked(DEEP.tunnel.exitX, -58), false, 'Hall entry walkable');

  // Blind bend: straight line of sight from descending Leg 1 cannot see the vaulted hall!
  assert.equal(deepLineBlocked(0, -10, 0, -70), true, 'straight ahead from Leg 1 hits solid stone');
  assert.equal(deepLineBlocked(0, -25, DEEP.tunnel.exitX, -62), true, 'diagonal sightline from Leg 1 to hall is blocked');
  assert.equal(hallRevealBlend(0, -20), 0, 'light stays tight & dark inside Leg 1');
  assert.equal(hallRevealBlend(DEEP.tunnel.exitX, -60), 1, 'light swells to full inside vaulted hall');

  // Vaulted hall pillars block movement
  assert.equal(DEEP.pillars.length, 24);
  for (const p of DEEP.pillars) {
    assert.equal(deepBlocked(p.x, p.z), true, 'pillar is solid');
  }
  assert.equal(deepBlocked(0, -96), false);
  assert.equal(deepBlocked(21, -96), false);
  assert.equal(deepBlocked(43, -96), false, 'bridge span is walkable');

  const midY = deepFloorY(43, -96);
  assert.ok(midY > HALL_Y + 2.0, `bridge mid rises above hall floor (got ${midY})`);
  assert.equal(isOffBridge(43, -96), false, 'center of bridge is safe');
  assert.equal(isOffBridge(43, -96 + 1.4), true, 'stepping off narrow bridge triggers chasm fall');
  assert.equal(reachedDeepExit(68, -96), true, 'far side landing reaches exit');
});

test('Deep Moria state machine: 34-goblin horde -> pillar climb -> unseen Balrog & falling rocks -> far-side smokey reveal -> escape', () => {
  const s = createDeepState(11, { lostBug: { id: 1, name: 'Bumble', species: 'dung-beetle', level: 5 } });
  assert.equal(s.phase, 'tunnel');
  assert.ok(s.goblins.length >= 30, `large scary goblin horde spawned (got ${s.goblins.length})`);

  // Pickaxe swing knocks nearby tunnel goblins back
  s.goblins[0].x = 0; s.goblins[0].z = -2.2;
  const hit = swingDeepGoblins(s, 0, -0.6, 0);
  assert.ok(hit >= 1, 'swing knocks back goblin in front');

  // Step out of bent tunnel into enormous vaulted hall
  stepDeep(s, 0.1, DEEP.tunnel.exitX, -58);
  assert.equal(s.phase, 'hall');
  assert.ok(deepLine(s).includes('VAULTED HALL'));

  // Walk up to lost bug -> triggers surrounded phase
  stepDeep(s, 0.1, 0, -95.2);
  assert.equal(s.bug.found, true);
  assert.equal(s.phase, 'surrounded');
  assert.ok(deepLine(s).includes('BUMBLE'));

  // Advance through surrounded -> goblins flee and climb towering pillars
  for (let i = 0; i < 25; i++) stepDeep(s, 0.1, 0, -95.2);
  assert.equal(s.phase, 'flee');
  for (let i = 0; i < 26; i++) stepDeep(s, 0.1, 0, -95.2);
  assert.equal(s.phase, 'balrog');
  const climbed = s.goblins.filter((g) => g.state === 'climb' && g.y > HALL_Y + 2);
  assert.ok(climbed.length >= 15, `horde scrambled vertically up pillars (got ${climbed.length})`);

  // In the hall & while running onto the bridge: Balrog is HIDDEN (only footsteps, red firelight & falling rocks!)
  for (let i = 0; i < 28; i++) stepDeep(s, 0.1, 14, -96);
  assert.ok(s.balrog.redLight > 0.8, 'crimson firelight surges');
  assert.equal(s.balrog.visible, false, 'Balrog stays hidden in hall (only inferred by firelight, footsteps & rocks)');
  assert.ok(s.rocks.length >= 3, `falling rocks spawned (got ${s.rocks.length})`);
  assert.ok(s.events.some((e) => e?.type === 'balrog-step'));

  // Sprint across the narrow arched bridge: still hidden mid-bridge, then revealed at far side!
  for (let x = 20; x <= 54; x += 2) stepDeep(s, 0.1, x, -96);
  assert.equal(s.balrog.visible, false, 'still hidden while crossing mid-bridge');
  stepDeep(s, 0.1, DEEP.bridge.revealX + 0.5, -96);
  assert.equal(s.balrog.visible, true, 'smokey Balrog revealed at near bridgehead once player reaches far side!');
  assert.ok(s.events.includes('balrog-reveal'));

  // Step into illuminated exit archway
  stepDeep(s, 0.1, DEEP.bridge.exitX + 0.5, -96);
  assert.equal(s.phase, 'escaped');
  assert.ok(s.events.includes('escaped'));
});

test('Deep Moria failure modes: falling off bridge and being crushed by falling stones if too slow', () => {
  // 1. Falling off narrow bridge
  const s1 = createDeepState(3);
  stepDeep(s1, 0.1, 40, -96 + 1.5);
  assert.equal(s1.phase, 'fell');
  assert.ok(s1.events.includes('bridge-fall'));

  // 2. Lingering too long during the Balrog ceiling collapse -> crushed by falling stone!
  const s2 = createDeepState(4);
  s2.phase = 'balrog';
  for (let i = 0; i < Math.ceil(DEEP_TIMING.collapseLimit / 0.2) + 5; i++) {
    stepDeep(s2, 0.2, 4, -96);
    if (s2.phase === 'crushed') break;
  }
  assert.equal(s2.phase, 'crushed', 'player crushed when not reaching bridge fast enough');
  assert.ok(s2.events.includes('rock-crushed'));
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
  enterMoria(service, user.id, service.mines.doc.active[user.id], clock.now);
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
  enterMoria(service, user.id, service.mines.doc.active[user.id], clock.now);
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
