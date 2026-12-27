// Moria Great Hall pickups (Mythril Coat, Lembas bread): a player who walks into deep Moria WITHOUT a lost bug
// (goblinTaken empty) still sees the Mythril Coat after reaching the hall's bug spot, so claiming it must work; and the
// pickup keys (Space / E / Enter) and prompt taps must be wired so a pickup never silently does nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.js';
import { DEEP, MYTHRIL, LEMBAS, deepBlocked, mythrilAvailable, lembasAvailable, mythrilNear, lembasNear, createDeepState } from '../client/src/mines/moriaDeep.js';
import { placeMoriaDoor } from '../server/engine/moria-door.js';
import { shiftMaze } from '../server/engine/mine-tiers.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const enterMoria = (service, userId, shift, now) => {
  const door = placeMoriaDoor(shiftMaze(shift));
  service.pvp.presence.set(userId, { shiftId: shift.id, key: `${shift.seed}:${shift.cells}:${shift.tier || 0}`, x: door.x, y: door.y, yaw: 0, at: now, startedAt: shift.startedAt, seen: new Map(), notice: null, moria: true, atMoriaDoor: true });
};

async function fixture(t) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-moria-pickup-'));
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
  return { clock, service, login };
}

test('no lost bug in Moria: the coat still shows client-side, and the server lets it be claimed once the bug spot is reached', async t => {
  const { clock, service, login } = await fixture(t);
  const user = await login('noBugMiner');
  assert.equal((service.barn.doc.goblinTaken?.[user.id] || []).length, 0);
  const start = await user.api('POST', '/api/mines/start', { rulesVersion: 2 });
  assert.equal(start.status, 200);
  assert.equal((await user.api('POST', '/api/mines/moria/bug-found')).status, 409, 'must step through the Doors of Durin first');
  enterMoria(service, user.id, service.mines.doc.active[user.id], clock.now);

  // client: reaching the lost-bug spot marks the bug "found" even when there is no lost bug, so the coat appears
  const s = createDeepState(5, { lostBug: null });
  s.bug.found = true; s.phase = 'surrounded'; s.px = MYTHRIL.x;
  assert.equal(mythrilAvailable(s), true, 'coat visible without a lost bug');

  // server: not claimable before reaching the hall bug spot
  assert.equal((await user.api('POST', '/api/mines/moria/mythril')).status, 409);
  const found = await user.api('POST', '/api/mines/moria/bug-found');
  assert.equal(found.status, 200);
  assert.equal(found.body.eligible, true, 'eligible with no lost bug once the spot is reached');
  const claim = await user.api('POST', '/api/mines/moria/mythril');
  assert.equal(claim.status, 200, JSON.stringify(claim.body));
  assert.equal(claim.body.granted, true);
  assert.equal(service.shop.doc.inv[user.id].own['gear-mythril'], 1);
  const again = await user.api('POST', '/api/mines/moria/mythril');
  assert.equal(again.body.alreadyClaimed, true);
  assert.equal(service.shop.doc.inv[user.id].own['gear-mythril'], 1, 'still once per player');
});

test('with a lost bug still down there, the old rule holds: find it first', async t => {
  const { clock, service, login } = await fixture(t);
  const user = await login('lostBugMiner');
  service.barn.layEgg(user.id); clock.now += 10 * 24 * 60 * 60e3; service.barn.refresh?.(user.id);
  const start = await user.api('POST', '/api/mines/start', { rulesVersion: 2 });
  enterMoria(service, user.id, service.mines.doc.active[user.id], clock.now);
  const taken = await user.api('POST', '/api/mines/moria/bug-taken', { shiftId: start.body.shiftId });
  assert.equal(taken.body.moriaBug.taken, true);
  assert.equal((await user.api('POST', '/api/mines/moria/mythril')).status, 409);
  await user.api('POST', '/api/mines/moria/bug-found');
  assert.equal((await user.api('POST', '/api/mines/moria/mythril')).body.granted, true);
});

test('pickup radius reaches every spot a player can stand beside either item, and the prompt is not shown from the aisle', () => {
  for (const [item, near] of [[MYTHRIL, mythrilNear], [LEMBAS, lembasNear]]) {
    const obs = item.pillar || item.drum;
    // hall-side spot pressed against the obstacle: walk out from the obstacle away from the corner until standable
    let px = 0, pz = 0, best = null;
    for (let i = 0; i < 64; i++) {
      const ang = (i / 64) * Math.PI * 2;
      for (let rr = obs.r + 0.38; rr < obs.r + 0.8; rr += 0.02) {
        const x = obs.x + Math.cos(ang) * rr, z = obs.z + Math.sin(ang) * rr;
        if (deepBlocked(x, z)) continue;
        // prefer the side facing the hall (away from the item corner)
        const score = Math.hypot(x - item.x, z - item.z);
        if (!best || score > best.score) best = { x, z, score };
        break;
      }
    }
    assert.ok(best, 'found a standable spot beside the obstacle');
    px = best.x; pz = best.z;
    assert.ok(near(px, pz), 'near while stopped by the obstacle');
    assert.equal(near(0, -96), false);
    assert.equal(near(DEEP.lostBug.x, DEEP.lostBug.z), false);
  }
  const s = createDeepState(5);
  s.phase = 'hall'; s.px = LEMBAS.x;
  assert.equal(lembasAvailable(s), true, 'lembas shows in the hall before the bug is found');
});

test('deep Moria keys: Space (key or code) picks up, E / Enter pick up while a prompt shows, listener runs in capture phase', () => {
  const src = fs.readFileSync(path.join(root, 'client/src/mines/MoriaChamber.jsx'), 'utf8');
  const deep = src.slice(src.indexOf("if (stage !== 'deep')"));
  assert.match(deep, /e\.code === 'Space'/);
  assert.match(deep, /\(k === 'enter' \|\| k === 'e'\) && promptUp\(\)/);
  assert.match(deep, /addEventListener\('keydown', down, true\)/);
  assert.match(deep, /removeEventListener\('keydown', down, true\)/);
  // prompt: pointer + click, guarded against double fire
  assert.equal((src.match(/onClick=\{\(\) => \{ if \(performance\.now\(\) - promptPointer\.current < 700\) return;/g) || []).length, 2);
  // failures are surfaced, not swallowed
  assert.doesNotMatch(deep, /catch \{ sc\?\.mythrilResult\?\.\(false\); \}/);
  assert.doesNotMatch(deep, /catch \{ sc\?\.lembasResult\?\.\(false\); \}/);
  assert.match(src, /data-test="mythril-error"/);
});
