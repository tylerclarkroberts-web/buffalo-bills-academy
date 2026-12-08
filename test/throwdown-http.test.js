// Thorax Throwdown over HTTP: sign in first; your living barn bugs (never STEEZE, never eggs) come first, then the whole
// roster; a finished CPU match only adds to a win/loss tally (rate-limited) and moves no money.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { client } from './helpers.js';

test('Throwdown over HTTP', { timeout: 60000 }, async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'throwdown-'));
  let clock = Date.now();
  const { app, service, throwdown, shutdown } = createApp({ dataDir, env: { ...process.env, BICHOS_TICK_MS: '0', COLONIA_TICK_MS: '0', SLACK_BOT_TOKEN: '' }, now: () => clock });
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  t.after(async () => { shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  const anon = client(base);
  assert.equal((await anon.get('/throwdown')).status, 401, 'sign in first');
  const mk = async (name) => { const r = await anon.post('/players', { name }); return { ...r.body, api: client(base, r.body.token) }; };
  const ro = await mk('Rosa'), pa = await mk('Pablo');
  [['lamprima', 12], ['steeze', 5], ['manticora', 7]].forEach(([sp, lv], i) => service.barn.adopt(ro.id, { wildId: `w-${i}`, battleId: `b-${i}`, species: sp, level: lv }));
  const bank = service.store.players[ro.id].bankroll;

  const v = (await ro.api.get('/throwdown')).body;
  assert.ok(v.roster.length > 40, 'the whole roster');
  assert.ok(!v.roster.some((c) => c.sp === 'steeze'), 'no STEEZE in the roster');
  assert.ok(v.mine.length >= 1 && v.mine.every((c) => c.own && c.sp !== 'steeze'), 'own bugs, never STEEZE');
  assert.ok(v.mine.some((c) => c.sp === 'lamprima' && c.level >= 1));
  assert.equal(v.stages.length, 3); assert.equal(v.levels.length, 3);
  assert.deepEqual(v.record, { w: 0, l: 0, kos: 0, falls: 0, best: null });
  for (const c of v.roster.slice(0, 5)) assert.ok(c.name && c.power > 0 && c.speed > 0 && c.weight > 0 && c.jumps >= 2);
  assert.equal((await pa.api.get('/throwdown')).body.mine.length, 0, 'an empty barn: roster only');

  // a win, then a too-quick second report is ignored, then a loss
  const w1 = (await ro.api.post('/throwdown/result', { won: true, kos: 3, falls: 1, secs: 95 })).body;
  assert.equal(w1.saved, true); assert.deepEqual(w1.record, { w: 1, l: 0, kos: 3, falls: 1, best: 95 });
  clock += 5000;
  assert.equal((await ro.api.post('/throwdown/result', { won: true, kos: 3, secs: 20 })).body.saved, false, 'matches take longer than that');
  clock += 60000;
  const l1 = (await ro.api.post('/throwdown/result', { won: false, kos: 99, falls: 3, secs: 9999 })).body;
  assert.deepEqual(l1.record, { w: 1, l: 1, kos: 23, falls: 4, best: 95 }, 'numbers are clamped');
  assert.equal((await ro.api.get('/throwdown')).body.record.w, 1);
  assert.equal(service.store.players[ro.id].bankroll, bank, 'no money moves');
  assert.ok(fs.existsSync(path.join(dataDir, 'throwdown.json')));
  assert.equal(throwdown.record({ id: pa.id }).w, 0);
});
