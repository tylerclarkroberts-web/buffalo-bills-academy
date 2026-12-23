// EL HALO 12-player capacity, stress, batched wave & PvP rewards, end boards, and spatial-grid equivalence.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { Match, EYE } from '../server/elhalo/match.js';
import * as L from '../server/elhalo/rules.js';
import * as map from '../server/elhalo/map.js';
import { PLAYER_COLORS } from '../client/src/mines/elhalo/models.js';
import { client } from './helpers.js';

async function openStream(base, token) {
  const ac = new AbortController();
  const r = await fetch(base + '/elhalo/stream', { headers: { authorization: `Bearer ${token}` }, signal: ac.signal });
  assert.equal(r.status, 200);
  const frames = [];
  let buf = '';
  (async () => {
    const dec = new TextDecoder();
    try {
      for await (const chunk of r.body) {
        buf += dec.decode(chunk, { stream: true });
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const block = buf.slice(0, i);
          buf = buf.slice(i + 2);
          const d = block.split('\n').find((l) => l.startsWith('data: '));
          if (d) frames.push(JSON.parse(d.slice(6)));
        }
      }
    } catch { /* closed */ }
  })();
  const until = async (fn, ms = 5000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const f = frames.findLast?.(fn) ?? [...frames].reverse().find(fn);
      if (f) return f;
      await new Promise((res) => setTimeout(res, 25));
    }
    return null;
  };
  return { frames, until, close: () => ac.abort() };
}

test('12 players join with distinct colors, clear spawns, and full Horde & PvP end boards; 13th is rejected', () => {
  assert.equal(L.MATCH.maxPlayers, 12);
  assert.equal(PLAYER_COLORS.length, 12);
  assert.ok(map.PLAYER_SPAWNS.length >= 12);
  for (const [x, z] of map.PLAYER_SPAWNS) {
    const y = map.floorAt(x, z);
    assert.ok(map.bodyClear(x, z, y, 0.4, 1.8), `spawn [${x}, ${z}] is clear`);
  }
  const m = new Match({ rnd: map.rng(12) });
  const ids = Array.from({ length: 12 }, (_, i) => `d${i + 1}`);
  for (const id of ids) {
    const r = m.join(id, { name: `Dude ${id}`, nowMs: 1000 });
    assert.ok(r.ok, `join ${id}`);
  }
  assert.equal(m.join('d13', { name: 'Dude 13', nowMs: 1000 }).error, 'full');
  const colors = new Set(ids.map((id) => m.players.get(id).color));
  assert.equal(colors.size, 12, 'all 12 active players get distinct colors');

  // If one leaves, a newcomer reuses the freed color cleanly.
  const freedColor = m.players.get('d5').color;
  m.leave('d5');
  assert.ok(m.join('d13', { name: 'Dude 13', nowMs: 1000 }).ok);
  assert.equal(m.players.get('d13').color, freedColor);

  // Horde end-of-round board includes all 12 active players.
  m.begin('d1');
  m.wave = 3;
  m.phase = 'wave';
  for (const [i, p] of m.online().entries()) {
    p.kills = i + 1;
    p.score = (i + 1) * 100;
    p.state = 'downed';
  }
  m.tick(0.1);
  assert.equal(m.phase, 'over');
  assert.equal(m.last.board.length, 12, 'Horde end board keeps all 12 players');

  // PvP end-of-round board also keeps all 12 players (6v6 teams or 12-player FFA).
  const pvpBoard = L.buildPvpBoard(m.online().map((p, i) => ({ ...p, frags: 12 - i, team: i % 2 })), 'teams', { team: 0, ids: [] });
  assert.equal(pvpBoard.length, 12, 'PvP end board keeps all 12 players');
  const sides = L.evenTeams(m.online().map((p) => ({ ...p, team: -1 })));
  const n0 = [...sides.values()].filter((t) => t === 0).length;
  const n1 = [...sides.values()].filter((t) => t === 1).length;
  assert.deepEqual([n0, n1], [6, 6], 'teams split 12 players evenly 6v6');
});

test('12-player Heroic Wave 11 combat simulation stays well within 10 Hz tick budget', () => {
  const m = new Match({ rnd: map.rng(42) });
  const ids = Array.from({ length: 12 }, (_, i) => `p${i + 1}`);
  for (const id of ids) assert.ok(m.join(id, { name: `Dude${id}`, nowMs: 1000 }).ok);
  assert.ok(m.setDifficulty('p1', 'heroico').ok);
  assert.ok(m.begin('p1').ok);
  m.wave = 10;
  m.phase = 'break';
  m.phaseUntil = m.t;
  m.tick(0.1);
  for (let i = 0; i < 120; i++) m.tick(0.1);
  assert.ok(m.enemies.length >= 20, `wave 11 spawned horde (${m.enemies.length})`);

  const weapons = ['rifle', 'escopetita', 'pistol', 'rafaga', 'agujas', 'cohetes'];
  for (const [idx, id] of ids.entries()) {
    const p = m.players.get(id);
    const w = weapons[idx % weapons.length];
    p.slots = [w, 'pistol'];
    p.w = w;
    p.wv++;
    const [sx, sz] = map.PLAYER_SPAWNS[idx % map.PLAYER_SPAWNS.length];
    p.x = sx;
    p.z = sz;
    p.y = map.floorAt(p.x, p.z);
    p.groundY = p.y;
  }

  let now = 2000;
  let totalMs = 0;
  let maxSnapBytes = 0;
  for (let step = 0; step < 30; step++) {
    now += 100;
    const t0 = performance.now();
    for (const [idx, id] of ids.entries()) {
      const p = m.players.get(id);
      if (p.state !== 'alive') { p.state = 'alive'; p.P.health = 100; p.P.shield = 100; }
      const ang = step * 0.1 + idx;
      const nx = p.x + Math.cos(ang) * 0.4;
      const nz = p.z + Math.sin(ang) * 0.4;
      const ny = map.floorAt(nx, nz);
      const ev = [];
      const e = m.enemies[idx % Math.max(1, m.enemies.length)];
      if (e) {
        const dx = e.x - p.x, dy = e.y + 1 - (p.y + EYE), dz = e.z - p.z;
        const l = Math.hypot(dx, dy, dz) || 1;
        ev.push(['s', p.x, p.y + EYE, p.z, dx / l, dy / l, dz / l]);
      }
      if (step % 5 === idx % 5) { p.P.nades.frag = 2; ev.push(['g', p.x, p.y + EYE, p.z, 'frag']); }
      assert.ok(m.input(id, { p: [nx, ny, nz], yaw: ang, pitch: 0, w: p.w, wv: p.wv, ev }, now).ok);
    }
    m.tick(0.1);
    const s = JSON.stringify(m.snapshot());
    if (s.length > maxSnapBytes) maxSnapBytes = s.length;
    totalMs += performance.now() - t0;
    if (m.enemies.length < 25 && m.queue.length < 5) m.queue.push('luchador', 'mariachi', 'granjero', 'chupacabra', 'volador');
  }
  const avgMs = totalMs / 30;
  assert.ok(avgMs < 25, `12-player combat avg tick+inputs ${avgMs.toFixed(2)}ms stays well under 100ms budget`);
  assert.ok(maxSnapBytes < 14000, `12-player snapshot stays compact (${maxSnapBytes} bytes)`);
});

test('12 concurrent HTTP/SSE players + batched O(1) disk writes on wave clear and PvP end', { timeout: 30000 }, async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'elhalo-12http-'));
  const { app, service, elhalo, shutdown } = createApp({ dataDir, env: { ...process.env, ELHALO_TICK_MS: '60', SLACK_BOT_TOKEN: '' } });
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  const streams = [];
  t.after(async () => {
    for (const s of streams) s.close();
    shutdown();
    server.closeAllConnections?.();
    await new Promise((r) => server.close(r));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });

  const base = `http://127.0.0.1:${server.address().port}/api`;
  const anon = client(base);
  const dudes = [];
  for (let i = 0; i < 13; i++) {
    const r = await anon.post('/players', { name: `Bro${i + 1}` });
    service.barn.adopt(r.body.id, { wildId: `w${i}`, battleId: `b${i}`, species: 'manticora', level: 2 });
    dudes.push({ ...r.body, api: client(base, r.body.token) });
  }

  for (let i = 0; i < 12; i++) {
    const s = await openStream(base, dudes[i].token);
    streams.push(s);
    const j = await dudes[i].api.post('/elhalo/join');
    assert.equal(j.status, 200, `dude ${i + 1} joined`);
  }
  const thirteenth = await dudes[12].api.post('/elhalo/join');
  assert.equal(thirteenth.status, 409);
  assert.match(thirteenth.body.error, /12 players/);

  // Every SSE client sees all 12 players live
  const seen12 = await Promise.all(streams.map((s) => s.until((f) => f.s?.pl?.filter((r) => !(r[7] & 8)).length === 12)));
  assert.ok(seen12.every(Boolean), 'all 12 SSE streams received the 12-player snapshot');

  // Start the match and hammer 12 concurrent input POSTs
  assert.equal((await dudes[0].api.post('/elhalo/begin')).status, 200);
  const res = await Promise.all(dudes.slice(0, 12).map((d, i) => d.api.post('/elhalo/input', { yaw: i * 0.5, pitch: 0 })));
  assert.ok(res.every((r) => r.status === 200), 'all 12 concurrent inputs accepted');

  // Count disk writes on a 12-survivor wave clear (must be batched, not 48 individual saves)
  let docWrites = 0, playerWrites = 0;
  const origSaveDoc = service.store.saveDoc.bind(service.store);
  const origSavePlayers = service.store.savePlayers.bind(service.store);
  service.store.saveDoc = (...a) => { docWrites++; return origSaveDoc(...a); };
  service.store.savePlayers = (...a) => { playerWrites++; return origSavePlayers(...a); };

  const m = elhalo.match;
  m.wave = 1;
  m.phase = 'wave';
  m.queue = [];
  m.enemies = [];
  for (const p of m.online()) { p.state = 'alive'; p.P.dead = false; }
  const bankBefore = dudes.slice(0, 12).map((d) => service.store.players[d.id].bankroll);
  const xpBefore = dudes.slice(0, 12).map((d) => service.barn.bugs(d.id)[0].xp);

  m.startTruck();

  assert.equal(playerWrites, 1, `players.json written once for 12 survivors (got ${playerWrites})`);
  assert.ok(docWrites <= 3, `elhalo-rewards + barn written <= 3 times total (got ${docWrites})`);
  for (let i = 0; i < 12; i++) {
    assert.equal(service.store.players[dudes[i].id].bankroll, bankBefore[i] + L.waveCash(1), `dude ${i + 1} got wave 1 cash`);
    assert.equal(service.barn.bugs(dudes[i].id)[0].xp, xpBefore[i] + L.waveBugXp(1), `dude ${i + 1} bug got wave 1 XP`);
  }
  assert.deepEqual(Object.keys(elhalo.progDoc.pending || {}), [], 'pending payouts cleared after wave save');

  // Also verify batched O(1) disk writes for 12-player PvP match payout
  docWrites = 0; playerWrites = 0;
  const pvpResults = dudes.slice(0, 12).map((d, i) => ({ id: d.id, won: i < 6 }));
  elhalo.awardPvp(pvpResults, 'teams');
  service.store.saveDoc = origSaveDoc;
  service.store.savePlayers = origSavePlayers;
  assert.equal(playerWrites, 1, `players.json written once for 12 PvP players (got ${playerWrites})`);
  assert.equal(docWrites, 2, `elhalo-rewards written twice (before + after) for 12 PvP players (got ${docWrites})`);
  assert.deepEqual(Object.keys(elhalo.progDoc.pending || {}), [], 'pending PvP payouts cleared after save');
});

test('spatial grid matches brute-force queries across random canyon points', () => {
  const R = map.rng(2026);
  for (let i = 0; i < 800; i++) {
    const x = -30 + R() * 60;
    const z = -66 + R() * 132;
    const feet = -2 + R() * 12;
    // Compare grid-backed groundAt vs custom solids copy (which bypasses the grid)
    const solidsCopy = [...map.SOLIDS];
    const fastG = map.groundAt(x, z, feet);
    const slowG = map.groundAt(x, z, feet, solidsCopy);
    assert.ok(Math.abs(fastG - slowG) < 1e-9, `groundAt mismatch at (${x},${z},${feet}): ${fastG} vs ${slowG}`);

    const a = { x, z }, b = { x, z };
    map.collide(a, 0.45, feet, 1.8, false);
    map.collide(b, 0.45, feet, 1.8, false, solidsCopy);
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 1e-6, `collide mismatch at (${x},${z},${feet})`);
  }
});
