// The Mythril Coat: a secret bug defense item hidden behind a broken pillar in the north-west corner of the great
// vaulted hall of deep Moria. Found only after you find your lost bug and before you escape across the bridge.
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
import { CATALOG, ITEM } from '../server/catalog/index.js';
import { simulateBout } from '../server/engine/bout.js';
import { ROSTER } from '../server/engine/creatures.js';
import { DEEP, MYTHRIL, deepBlocked, mythrilAvailable, mythrilNear, createDeepState } from '../client/src/mines/moriaDeep.js';

const reduction = (x) => (x.mythril ? 1 - (1 - x.defense) * (1 - x.passive) : x.defense || 0);

test('Mythril Coat is by far the best bug defense gear in the catalog', () => {
  const m = ITEM['gear-mythril'];
  assert.equal(m.name, 'Mythril Coat');
  assert.equal(m.slot, 'defense');
  assert.equal(m.award, true, 'never sold');
  const defense = CATALOG.filter((x) => x.slot === 'defense');
  const others = defense.filter((x) => x.id !== m.id).sort((a, b) => reduction(b) - reduction(a));
  const best = others[0];
  assert.equal(best.id, 'gear-armor');
  assert.ok(reduction(m) > reduction(best) * 3.5, `mythril ${reduction(m)} vs best other ${best.id} ${reduction(best)}`);
  for (const o of others) assert.ok(reduction(m) > reduction(o));
});

test('Mythril Coat applies its full defense and True-silver passive in bug combat', () => {
  const A = { species: ROSTER[0].id, name: 'A', level: 5, mood: 60, plain: true };
  const B = { species: ROSTER[1].id, name: 'B', level: 5, mood: 60, plain: true };
  const first = (b, seed) => simulateBout(A, b, seed).rounds.find((r) => r.by === 0 && r.type === 'move' && r.hit && !r.critical && r.dmg > 0)?.dmg || 0;
  let base = 0, plate = 0, myth = 0;
  for (let s = 0; s < 120; s++) {
    const seed = `myth${s}`;
    base += first(B, seed);
    plate += first({ ...B, defense: 0.06 }, seed);
    myth += first({ ...B, defense: 0.16, mythril: true }, seed);
  }
  assert.ok(plate / base > 0.92 && plate / base < 0.96, `plate ${plate / base}`);
  assert.ok(myth / base > 0.73 && myth / base < 0.78, `mythril ${myth / base}`);
  assert.ok(myth < plate * 0.82, 'mythril takes clearly less than Beetle Plate');
  // without the mythril flag the 6% cap still holds
  assert.deepEqual(simulateBout(A, { ...B, defense: 0.16 }, 'cap'), simulateBout(A, { ...B, defense: 0.06 }, 'cap'));
});

test('the coat sits in a shadowed corner of the hall, reachable, and only shows after the bug is found', () => {
  const H = DEEP.hall;
  assert.ok(MYTHRIL.x < -H.halfW + 4 && MYTHRIL.z < H.zEnd + 4, 'north-west corner');
  assert.equal(deepBlocked(MYTHRIL.x, MYTHRIL.z), false, 'coat spot is reachable');
  assert.equal(deepBlocked(MYTHRIL.pillar.x, MYTHRIL.pillar.z), true, 'broken pillar is solid and hides it');
  assert.ok(mythrilNear(MYTHRIL.x + 1.5, MYTHRIL.z + 1.2));
  assert.equal(mythrilNear(0, -96), false, 'no prompt from the aisle');
  const s = createDeepState(3);
  assert.equal(mythrilAvailable(s), false, 'not before finding the bug');
  s.bug.found = true; s.phase = 'balrog'; s.px = -10;
  assert.equal(mythrilAvailable(s), true);
  assert.equal(mythrilAvailable(s, true), false, 'gone once claimed');
  s.px = DEEP.bridge.spanStart + 2;
  assert.equal(mythrilAvailable(s), false, 'not out on the bridge');
});

async function fixture(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-mythril-'));
  const clock = { now: 1_800_000_000_000 };
  const { app, service, shutdown } = createApp({ dataDir, now: () => clock.now, devLogin: true, env: { MINE_TRAINING: '0' }, vein: () => ({ veinMs: 60000, cells: 7 }), scareInt: n => n - 1 });
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => { shutdown(); server.closeAllConnections?.(); await new Promise(resolve => server.close(resolve)); fs.rmSync(dataDir, { recursive: true, force: true }); });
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
  return { clock, service, anon, login };
}

test('the Mythril Coat is not in the store, and the hall claim grants it once, equips, and persists', async t => {
  const { clock, service, anon, login } = await fixture(t);
  assert.equal((await anon('POST', '/api/mines/moria/mythril')).status, 401);
  const user = await login('mythrilMiner');
  service.barn.layEgg(user.id); clock.now += 10 * 24 * 60 * 60e3; service.barn.refresh?.(user.id);
  const store = await user.api('GET', '/api/shop');
  assert.equal(store.status, 200);
  assert.ok(!store.body.items.some((x) => x.id === 'gear-mythril'), 'not on the shelf');
  const buy = await user.api('POST', '/api/shop/buy', { id: 'gear-mythril' });
  assert.ok(buy.status >= 400, 'cannot be bought');

  // not eligible before the goblins take the bug / before finding it
  assert.equal((await user.api('POST', '/api/mines/moria/mythril')).status, 409);
  const start = await user.api('POST', '/api/mines/start', { rulesVersion: 2 });
  assert.equal(start.status, 200);
  enterMoria(service, user.id, service.mines.doc.active[user.id], clock.now);
  const taken = await user.api('POST', '/api/mines/moria/bug-taken', { shiftId: start.body.shiftId });
  assert.equal(taken.body.moriaBug.taken, true);
  const early = await user.api('POST', '/api/mines/moria/mythril');
  assert.equal(early.status, 409, 'must find your bug first');
  assert.ok(!service.shop.doc.inv[user.id]?.own?.['gear-mythril']);

  const money = service.store.players[user.id].bankroll;
  const found = await user.api('POST', '/api/mines/moria/bug-found');
  assert.equal(found.status, 200);
  assert.equal(found.body.eligible, true);
  const claim = await user.api('POST', '/api/mines/moria/mythril');
  assert.equal(claim.status, 200, JSON.stringify(claim.body));
  assert.equal(claim.body.granted, true);
  assert.equal(service.shop.doc.inv[user.id].own['gear-mythril'], 1);
  assert.equal(service.store.players[user.id].bankroll, money, 'no money touched');

  const again = await user.api('POST', '/api/mines/moria/mythril');
  assert.equal(again.status, 200);
  assert.equal(again.body.alreadyClaimed, true);
  assert.equal(again.body.granted, false);
  assert.equal(service.shop.doc.inv[user.id].own['gear-mythril'], 1, 'no duplicates');

  const rescued = await user.api('POST', '/api/mines/moria/bug-rescued', { shiftId: start.body.shiftId });
  assert.equal(rescued.status, 200);
  const shop = await user.api('GET', '/api/shop');
  assert.ok(shop.body.items.some((x) => x.id === 'gear-mythril'), 'owned award shows in the gear list');
  const eq = await user.api('POST', '/api/shop/equip', { id: 'gear-mythril', slot: 'defense' });
  assert.equal(eq.status, 200, JSON.stringify(eq.body));
  const style = service.shop.bugStyle(user.id);
  assert.equal(style.defense, 'gear-mythril');
  assert.equal(style.defenseBonus, 0.16);
  assert.equal(style.mythril, true);
  const barn = await user.api('GET', '/api/barn');
  assert.equal(barn.status, 200);
  const pen = barn.body.pen || barn.body.stable?.bugs?.find?.((b) => b.partner) || null;
  if (pen) { assert.equal(pen.defenseBonus, 0.16); assert.equal(pen.mythril, true); }
  // still owned after escaping with the bug; and claiming again later is still a no-op
  assert.equal(service.shop.doc.inv[user.id].own['gear-mythril'], 1);
  const late = await user.api('POST', '/api/mines/moria/mythril');
  assert.equal(late.body.alreadyClaimed, true);
});

test('after escaping with the bug, an unclaimed coat cannot be claimed from outside the hall', async t => {
  const { clock, service, login } = await fixture(t);
  const user = await login('mythrilLate');
  service.barn.layEgg(user.id); clock.now += 10 * 24 * 60 * 60e3; service.barn.refresh?.(user.id);
  const start = await user.api('POST', '/api/mines/start', { rulesVersion: 2 });
  enterMoria(service, user.id, service.mines.doc.active[user.id], clock.now);
  await user.api('POST', '/api/mines/moria/bug-taken', { shiftId: start.body.shiftId });
  await user.api('POST', '/api/mines/moria/bug-found');
  await user.api('POST', '/api/mines/moria/bug-rescued', { shiftId: start.body.shiftId });
  const res = await user.api('POST', '/api/mines/moria/mythril');
  assert.equal(res.status, 409);
  assert.ok(!service.shop.doc.inv[user.id]?.own?.['gear-mythril']);
});
