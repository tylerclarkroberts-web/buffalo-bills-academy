// Lembas bread: one mallorn-leaf-wrapped piece hidden behind a fallen column drum in the north-east corner of the great
// vaulted hall of deep Moria (the same room as the Mythril Coat). Eating it lifts your bug straight to level 10, once per player.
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
import { levelFor, xpFor } from '../server/engine/creatures.js';
import { combatStats } from '../server/engine/bug-combat.js';
import { DEEP, MYTHRIL, LEMBAS, deepBlocked, deepLineBlocked, lembasAvailable, lembasNear, createDeepState } from '../client/src/mines/moriaDeep.js';

test('the lembas sits in the shadowed north-east corner of the same hall, apart from the Mythril Coat, behind a fallen drum', () => {
  const H = DEEP.hall;
  assert.ok(LEMBAS.x > H.halfW - 4 && LEMBAS.z < H.zEnd + 4, 'north-east corner');
  assert.ok(MYTHRIL.x < 0 && LEMBAS.x > 0, 'opposite side of the hall from the Mythril Coat');
  assert.ok(Math.hypot(LEMBAS.x - MYTHRIL.x, LEMBAS.z - MYTHRIL.z) > 30, 'far from the coat');
  assert.equal(deepBlocked(LEMBAS.x, LEMBAS.z), false, 'bread spot is reachable');
  assert.equal(deepBlocked(LEMBAS.drum.x, LEMBAS.drum.z), true, 'fallen drum is solid and hides it');
  assert.equal(deepBlocked(MYTHRIL.x, MYTHRIL.z), false, 'coat spot still reachable');
  // hidden from the hall entrance and from the lost bug's spot in the aisle
  assert.equal(deepLineBlocked(DEEP.tunnel.exitX, H.zStart - 1, LEMBAS.x, LEMBAS.z), true, 'not visible from the doorway');
  assert.equal(deepLineBlocked(DEEP.lostBug.x, DEEP.lostBug.z, LEMBAS.x, LEMBAS.z), true, 'not visible from the lost bug');
  assert.ok(lembasNear(LEMBAS.x - 1.2, LEMBAS.z + 1.4));
  assert.equal(lembasNear(0, -96), false, 'no prompt from the aisle');
  assert.equal(lembasNear(MYTHRIL.x, MYTHRIL.z), false);
});

test('the lembas shows while you are in the hall and is gone once eaten', () => {
  const s = createDeepState(5);
  s.phase = 'tunnel';
  assert.equal(lembasAvailable(s), false, 'not in the descending tunnel');
  s.phase = 'hall'; s.px = 10;
  assert.equal(lembasAvailable(s), true, 'available while searching the hall, before finding the bug');
  s.bug.found = true; s.phase = 'balrog';
  assert.equal(lembasAvailable(s), true);
  assert.equal(lembasAvailable(s, true), false, 'gone once eaten');
  s.px = DEEP.bridge.spanStart + 2;
  assert.equal(lembasAvailable(s), false, 'not out on the bridge');
  s.px = 0; s.phase = 'escaped';
  assert.equal(lembasAvailable(s), false);
});

async function fixture(t, dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-lembas-'))) {
  const clock = { now: 1_800_000_000_000 };
  const { app, service, shutdown } = createApp({ dataDir, now: () => clock.now, devLogin: true, env: { MINE_TRAINING: '0' }, vein: () => ({ veinMs: 60000, cells: 7 }), scareInt: n => n - 1 });
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  const stop = async () => { shutdown(); server.closeAllConnections?.(); await new Promise(resolve => server.close(resolve)); };
  t.after(async () => { await stop(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const client = cookie => async (method, url, body) => {
    const res = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, headers: res.headers, body: await res.json() };
  };
  const anon = client();
  const login = async name => {
    const res = await anon('POST', '/auth/dev', { name, email: name + '@example.test' });
    assert.equal(res.status, 200);
    return { id: res.body.id, api: client(res.headers.get('set-cookie').split(';')[0]) };
  };
  return { clock, service, anon, login, dataDir, stop };
}

async function hatchPartner(f, user) {
  f.service.barn.layEgg(user.id); f.clock.now += 10 * 24 * 60 * 60e3; f.service.barn.refresh?.(user.id);
  assert.equal(f.service.barn.doc.pens[user.id]?.stage, 'creature');
}

test('eating the lembas lifts the lost bug in the hall to level 10 with the exact level-10 XP, once per player', async t => {
  const f = await fixture(t);
  const { service, anon, login } = f;
  assert.equal((await anon('POST', '/api/mines/moria/lembas')).status, 401);
  assert.equal((await anon('GET', '/api/mines/moria/lembas')).status, 401);
  const user = await login('lembasMiner');
  await hatchPartner(f, user);
  const start = await user.api('POST', '/api/mines/start', { rulesVersion: 2 });
  assert.equal(start.status, 200);
  enterMoria(service, user.id, service.mines.doc.active[user.id], f.clock.now);
  await user.api('POST', '/api/mines/moria/bug-taken', { shiftId: start.body.shiftId });
  const lost = service.barn.doc.goblinTaken[user.id][0].pen;
  lost.xp = 100; // level 2
  const before = levelFor(lost.xp, lost.cap);
  assert.ok(before < 10);
  const money = service.store.players[user.id].bankroll;

  const st = await user.api('GET', '/api/mines/moria/lembas');
  assert.equal(st.status, 200);
  assert.equal(st.body.used, false);
  assert.equal(st.body.eligible, true);
  assert.equal(st.body.bug.lost, true);

  // double click / concurrent requests: exactly one eats it
  const [a, b, c] = await Promise.all([1, 2, 3].map(() => user.api('POST', '/api/mines/moria/lembas')));
  for (const r of [a, b, c]) assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal([a, b, c].filter((r) => r.body.eaten).length, 1, 'only one request eats it');
  const ate = [a, b, c].find((r) => r.body.eaten);
  assert.equal(ate.body.levelBefore, before);
  assert.equal(ate.body.levelAfter, 10);

  const rec = service.barn.doc.goblinTaken[user.id][0].pen;
  assert.equal(rec.xp, xpFor(10));
  assert.equal(rec.xp, 3240);
  assert.equal(levelFor(rec.xp, rec.cap), 10);
  assert.ok(service.barn.doc.lembasEaten[user.id], 'once-per-player record saved');
  assert.equal(service.store.players[user.id].bankroll, money, 'no money touched');

  const again = await user.api('POST', '/api/mines/moria/lembas');
  assert.equal(again.body.eaten, false);
  assert.equal(again.body.reason, 'used');
  assert.equal((await user.api('GET', '/api/mines/moria/lembas')).body.used, true);

  // rescued across the bridge: the bug comes back at level 10
  const rescued = await user.api('POST', '/api/mines/moria/bug-rescued', { shiftId: start.body.shiftId });
  assert.equal(rescued.status, 200);
  const back = service.barn.bugs(user.id).find((p) => p.xp === xpFor(10));
  assert.ok(back, 'rescued bug kept its level-10 XP');
  const barn = await user.api('GET', '/api/barn');
  assert.equal(barn.status, 200);
  // still used after the rescue, and a different bug later cannot eat it again
  const late = await user.api('POST', '/api/mines/moria/lembas');
  assert.equal(late.body.reason, 'used');
  assert.equal(service.barn.bugs(user.id).filter((p) => p.xp >= xpFor(10)).length, 1);

  // survives a server restart (persisted in barn.json)
  const saved = JSON.parse(fs.readFileSync(path.join(f.dataDir, 'barn.json'), 'utf8'));
  assert.ok(saved.lembasEaten[user.id], 'lembasEaten persisted to disk');
});

test('level 10 from lembas matches a bug that trained to level 10 normally', async t => {
  const f = await fixture(t);
  const user = await f.login('lembasStats');
  await hatchPartner(f, user);
  const pen = f.service.barn.doc.pens[user.id];
  pen.xp = 50;
  const start = await user.api('POST', '/api/mines/start', { rulesVersion: 2 });
  enterMoria(f.service, user.id, f.service.mines.doc.active[user.id], f.clock.now);
  const res = await user.api('POST', '/api/mines/moria/lembas');
  assert.equal(res.body.eaten, true, JSON.stringify(res.body));
  const after = f.service.barn.doc.pens[user.id];
  assert.equal(after.xp, xpFor(10));
  assert.equal(levelFor(after.xp, after.cap), 10);
  assert.deepEqual(combatStats(levelFor(after.xp, after.cap), after.species, after.evo || 0), combatStats(10, after.species, after.evo || 0));
  const view = await user.api('GET', '/api/barn');
  const shown = view.body.pen?.level ?? view.body.partner?.level;
  if (shown != null) assert.equal(shown, 10);
});

test('no bug: the lembas is not consumed and stays available', async t => {
  const f = await fixture(t);
  const user = await f.login('lembasNoBug');
  const res = await user.api('POST', '/api/mines/moria/lembas');
  assert.equal(res.status, 200);
  assert.equal(res.body.eaten, false);
  assert.equal(res.body.reason, 'no-bug');
  assert.equal(res.body.used, false);
  assert.ok(!f.service.barn.doc.lembasEaten?.[user.id]);
  // an unhatched egg is not a bug either
  f.service.barn.layEgg(user.id);
  const egg = await user.api('POST', '/api/mines/moria/lembas');
  assert.equal(egg.body.reason, 'no-bug');
  assert.ok(!f.service.barn.doc.lembasEaten?.[user.id]);
  // later, with a hatched bug, it still works
  f.clock.now += 10 * 24 * 60 * 60e3; f.service.barn.refresh?.(user.id);
  f.service.barn.doc.pens[user.id].xp = 0;
  const start = await user.api('POST', '/api/mines/start', { rulesVersion: 2 });
  enterMoria(f.service, user.id, f.service.mines.doc.active[user.id], f.clock.now);
  const ok = await user.api('POST', '/api/mines/moria/lembas');
  assert.equal(ok.body.eaten, true, JSON.stringify(ok.body));
  assert.equal(levelFor(f.service.barn.doc.pens[user.id].xp, f.service.barn.doc.pens[user.id].cap), 10);
});

test('a bug already level 10 or higher does not consume the lembas', async t => {
  const f = await fixture(t);
  const user = await f.login('lembasStrong');
  await hatchPartner(f, user);
  const pen = f.service.barn.doc.pens[user.id];
  pen.xp = xpFor(12);
  const res = await user.api('POST', '/api/mines/moria/lembas');
  assert.equal(res.body.eaten, false);
  assert.equal(res.body.reason, 'already-strong');
  assert.equal(res.body.used, false);
  assert.equal(f.service.barn.doc.pens[user.id].xp, xpFor(12), 'XP untouched');
  pen.xp = xpFor(10);
  assert.equal((await user.api('POST', '/api/mines/moria/lembas')).body.reason, 'already-strong', 'exactly level 10 too');
  assert.ok(!f.service.barn.doc.lembasEaten?.[user.id]);
  // once the partner is a lower-level bug again, the one piece still works
  pen.xp = xpFor(4);
  const start = await user.api('POST', '/api/mines/start', { rulesVersion: 2 });
  enterMoria(f.service, user.id, f.service.mines.doc.active[user.id], f.clock.now);
  const ok = await user.api('POST', '/api/mines/moria/lembas');
  assert.equal(ok.body.eaten, true);
  assert.equal(ok.body.levelBefore, 4);
  assert.equal(f.service.barn.doc.pens[user.id].xp, xpFor(10));
});
