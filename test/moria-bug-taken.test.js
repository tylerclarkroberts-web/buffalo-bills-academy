// The goblins in the Chamber of Mazarbul take the bug you brought down the well, and it stays gone: archived in the
// barn (kept on record for later), gone from the barn and the mine after waking up and after a reload. Nothing about
// the bucket, the shift or anybody's money changes.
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

async function fixture(t) {
  const prefix = path.join(os.tmpdir(), 'bba-moria-bug-');
  const dataDir = fs.mkdtempSync(prefix);
  const clock = { now: 1_800_000_000_000 };
  const { app, service, shutdown } = createApp({ dataDir, now: () => clock.now, devLogin: true, env: { MINE_TRAINING: '0' }, vein: () => ({ veinMs: 60000, cells: 7 }), scareInt: n => n - 1 });
  const server = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
  t.after(async () => {
    shutdown(); server.closeAllConnections?.();
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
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
  return { clock, service, anon, login, dataDir };
}

test('the goblins take your bug down the well: it is archived, gone from the barn and the mine, and stays gone after a reload', async t => {
  const { clock, service, anon, login } = await fixture(t);
  assert.equal((await anon('POST', '/api/mines/moria/bug-taken', { shiftId: 'x' })).status, 401, 'needs a signed-in miner');
  const user = await login('moriaBug');
  service.barn.layEgg(user.id); clock.now += 10 * 24 * 60 * 60e3; service.barn.refresh?.(user.id);
  const pen = service.barn.doc.pens[user.id];
  assert.equal(pen?.stage, 'creature', 'has a hatched partner');
  const start = await user.api('POST', '/api/mines/start', { rulesVersion: 2 });
  assert.equal(start.status, 200);
  assert.ok(start.body.bug, 'the bug comes down with you');
  enterMoria(service, user.id, service.mines.doc.active[user.id], clock.now);
  const money = service.store.players[user.id].bankroll;
  const taken = await user.api('POST', '/api/mines/moria/bug-taken', { shiftId: start.body.shiftId });
  assert.equal(taken.status, 200, JSON.stringify(taken.body));
  assert.equal(taken.body.moriaBug.taken, true);
  assert.equal(taken.body.bug, undefined, 'the shift no longer has the bug');
  assert.equal(service.barn.doc.pens[user.id], undefined, 'gone from the barn');
  const archive = service.barn.goblinTakenOf(user.id);
  assert.equal(archive.length, 1);
  assert.equal(archive[0].pen.bornAt, pen.bornAt, 'the whole record is kept');
  assert.ok(archive[0].takenByGoblinsAt);
  assert.equal(service.store.players[user.id].bankroll, money, 'money untouched');
  // idempotent
  const again = await user.api('POST', '/api/mines/moria/bug-taken', { shiftId: start.body.shiftId });
  assert.equal(again.status, 200);
  assert.equal(service.barn.goblinTakenOf(user.id).length, 1);
  // resume (reload) the shift: still gone
  const resume = await user.api('POST', '/api/mines/start', { rulesVersion: 2 });
  assert.equal(resume.status, 200);
  assert.equal(resume.body.bug, undefined, 'still gone after a reload');
  const barn = await user.api('GET', '/api/barn');
  if (barn.status === 200) assert.ok(!barn.body.pen || barn.body.pen.bornAt !== pen.bornAt, 'not back in the barn');
  // saved to disk, not just memory
  const saved = JSON.parse(fs.readFileSync(path.join(service.store.dir || '', 'barn.json'), 'utf8').toString());
  assert.equal(saved.goblinTaken[user.id].length, 1);
});

test('a miner with no bug: the goblins take nothing, and nothing changes', async t => {
  const { clock, service, login } = await fixture(t);
  const user = await login('moriaNoBug');
  const start = await user.api('POST', '/api/mines/start', { rulesVersion: 2 });
  assert.equal(start.status, 200);
  assert.equal(start.body.bug, undefined);
  enterMoria(service, user.id, service.mines.doc.active[user.id], clock.now);
  const r = await user.api('POST', '/api/mines/moria/bug-taken', { shiftId: start.body.shiftId });
  assert.equal(r.status, 200);
  assert.equal(r.body.moriaBug.taken, false);
  assert.equal(service.barn.goblinTakenOf(user.id).length, 0);
  assert.equal((await user.api('POST', '/api/mines/moria/bug-taken', { shiftId: 'nope' })).status, 409);
});
