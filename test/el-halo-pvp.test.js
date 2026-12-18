// EL HALO PvP: TODOS CONTRA TODOS and NORTE VS SUR (server/elhalo/pvp.js, match.js, index.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../client/src/mines/elhalo/logic.js';
import { Match, EYE } from '../server/elhalo/match.js';
import { ElHalo } from '../server/elhalo/index.js';
import { floorAt, groundAt, inCanyon, insideSolid, outdoorClear, terrain, creekWaterY, jeepGround, collideJeep, CREST, ORBITAL_CONSOLE, RADIO, waterAt, rng as seeded } from '../server/elhalo/map.js';
import { POWER_GUNS } from '../server/elhalo/bunker.js';

const put = (m, id, x, z) => { const p = m.players.get(id); p.x = x; p.z = z; p.y = floorAt(x, z); p.hist = []; return p; };
const run = (m, secs, dt = 0.1) => { for (let t = 0; t < secs - 1e-9; t += dt) m.tick(dt); };
function shotAt(a, b, dy = 1) {
  const o = { x: a.x, y: a.y + EYE, z: a.z }, c = { x: b.x - o.x, y: b.y + dy - o.y, z: b.z - o.z }, l = Math.hypot(c.x, c.y, c.z);
  return ['s', o.x, o.y, o.z, c.x / l, c.y / l, c.z / l];
}
// a match in the lobby with these players, the first one hosting, set to `mode`, and started (countdown done)
function pvp(names = ['t', 'j'], mode = 'ffa', { seed = 7, start = true, opts = {} } = {}) {
  const m = new Match({ rnd: seeded(seed), ...opts });
  for (const n of names) assert.ok(m.join(n, { name: n.toUpperCase(), nowMs: 0 }).ok);
  assert.equal(m.phase, 'lobby');
  assert.ok(m.setMode(names[0], { mode }).ok);
  if (start) { assert.ok(m.begin(names[0]).ok); run(m, L.PVP.countdown + 0.2); assert.equal(m.phase, 'pvp'); }
  return m;
}
// shoot b until they drop (or give up), with the time moving so the fire-rate bucket refills
function gunDown(m, a, b, clock, max = 120) {
  for (let k = 0; k < max && b.state === 'alive'; k++) { m.input(a.id, { p: [a.x, a.y, a.z], ev: [shotAt(a, b)] }, clock.now += 150); m.tick(0.15); }
}

test('pvp: only the host picks the mode and limits, only in the lobby; teams get team-sized kill limits', () => {
  const m = pvp(['t', 'j'], 'horda', { start: false });
  assert.equal(m.setMode('j', { mode: 'ffa' }).status, 403, 'only the host');
  assert.deepEqual(m.setMode('t', { mode: 'ffa', kills: 25, mins: 12 }).limits, { kills: 25, mins: 12 });
  assert.equal(m.setMode('t', { mode: 'teams' }).limits.kills, 30, 'teams start at their own first limit');
  assert.equal(m.setMode('t', { kills: 99 }).limits.kills, 30, 'only the listed limits');
  assert.equal(m.setMode('t', { mode: 'nonsense' }).mode, 'horda');
  m.setMode('t', { mode: 'ffa' }); m.begin('t');
  assert.equal(m.setMode('t', { mode: 'horda' }).status, 409, 'not once it started');
  const s = m.snapshot();
  assert.equal(s.md, 'ffa'); assert.equal(s.lk, 15); assert.equal(s.lm, 12);
});

test('switching to FFA clears team picks, practice state and stale movement', () => {
  const m = pvp(['t', 'j'], 'teams', { start: false });
  m.setTeam('t', 0); m.setTeam('j', 1);
  m.setReady('t', true);
  const t = m.players.get('t');
  t.actTap = true;
  t.eloteAt = m.t;
  m.setMode('t', { mode: 'ffa' });
  assert.equal(m.setTeam('j', 0).status, 409);
  m.begin('t');
  const yaw = t.yaw;
  m.input('t', { p: [0, 0, -80], yaw: 0 }, 50);
  assert.equal(t.team, -1);
  assert.equal(t.actTap, false);
  assert.equal(t.eloteAt, -Infinity);
  assert.ok(Math.abs(m.personal('t').corr[3] - yaw) < 0.01);
});

test('pvp: the countdown hurts nobody, then the match runs on the clock with no horde, no truck and no waves', () => {
  const m = pvp(['t', 'j'], 'ffa', { start: false });
  m.begin('t');
  assert.equal(m.phase, 'break');
  const t = m.players.get('t'), j = m.players.get('j');
  put(m, 't', 3, -6); put(m, 'j', 3, 0);
  m.input('j', { p: [j.x, j.y, j.z], ev: [shotAt(j, t)] }, 100);
  assert.equal(t.P.shield, 100, 'nobody gets hurt in the countdown');
  run(m, L.PVP.countdown + 0.2);
  assert.equal(m.phase, 'pvp'); assert.equal(m.wave, 0);
  assert.ok(m.endsAt > m.t + 60 * L.PVP.mins[0] - 1);
  run(m, 30);
  assert.equal(m.enemies.length, 0); assert.equal(m.truck, null); assert.equal(m.wave, 0);
  assert.equal(m.jeeps.length, 1, 'one Toro in the middle for FFA');
  // the clock runs out
  m.endsAt = m.t + 0.05; run(m, 0.2);
  assert.equal(m.phase, 'over'); assert.equal(m.last.mode, 'ffa');
});

test('both PvP modes use the fixed bunker guns and a single laser on the west end of the dam', () => {
  for (const mode of ['ffa', 'teams']) {
    const m = pvp(['t', 'j'], mode);
    const guns = m.snapshot().pk.filter(([, kind, , , , w]) => kind === 'weapon' && POWER_GUNS.some(g => g.w === w));
    assert.deepEqual(guns.map(([, , x, y, z, w]) => [w, x, y, z]), POWER_GUNS.map(({ w, x, y, z }) => [w, x, y, z]));
    const laser = guns.find((g) => g[5] === 'laser');
    assert.ok(laser[2] < 0 && laser[3] === CREST.y && laser[4] < 0);
  }
});

test('pvp: firing while invisible reveals the shooter and ends spawn protection', () => {
  const m = pvp(), t = put(m, 't', 3, -6), j = put(m, 'j', 3, 0);
  assert.ok(t.protectUntil > m.t);
  m.grantPower(t, 'invis');
  assert.ok(m.isHidden(t));
  m.input('t', { p: [t.x, t.y, t.z], ev: [shotAt(t, j)] }, 1000);
  assert.equal(t.protectUntil, 0);
  assert.equal(m.personal('t').cmr, 1);
  assert.ok(!m.isHidden(t));
  run(m, L.CHILE.reveal + 0.1);
  assert.ok(m.isHidden(t));
});

test('pvp: a kill is credited, the dead respawn after a short wait at a spawn away from the killer, protected for a moment', () => {
  const m = pvp(['t', 'j']), clock = { now: 1000 };
  const t = put(m, 't', 3, -6), j = put(m, 'j', 3, 0);
  t.protectUntil = 0; j.protectUntil = 0;
  gunDown(m, j, t, clock);
  assert.equal(t.state, 'dead', 'no downed state in PvP: dead, then back');
  assert.equal(j.pvp, 1); assert.equal(j.frags, 1); assert.equal(t.deaths, 1);
  assert.equal(m.personal('t').kb, 'j');
  assert.ok(m.personal('t').rs > 0 && m.personal('t').rs <= L.PVP.respawn);
  const s = m.snapshot();
  assert.ok(s.ev.some((e) => e[0] === 'pvp' && e[1] === 'j' && e[2] === 't'));
  assert.ok(s.ev.some((e) => e[0] === 'rip' && e[1] === 't'));
  run(m, L.PVP.respawn + 0.2);
  assert.equal(t.state, 'alive');
  assert.ok(Math.hypot(t.x - j.x, t.z - j.z) > 20, 'spawned away from the killer');
  assert.deepEqual(t.slots, L.START_WEAPONS);
  // spawn protection: shots bounce until it runs out or they fire
  const t2 = put(m, 't', 3, -6);
  const sh = t2.P.shield;
  m.input('j', { p: [j.x, j.y, j.z], ev: [shotAt(j, t2)] }, clock.now += 300);
  assert.equal(t2.P.shield, sh, 'protected');
  m.input('t', { p: [t2.x, t2.y, t2.z], ev: [shotAt(t2, j)] }, clock.now += 300);
  m.input('j', { p: [j.x, j.y, j.z], ev: [shotAt(j, t2)] }, clock.now += 300);
  assert.ok(t2.P.shield < sh, 'firing ends it');
});

test('pvp: dying again without a kill waits longer; a fall after being shot goes to the shooter; no shooter is a suicide', () => {
  const m = pvp(['t', 'j']);
  const t = put(m, 't', 3, -6), j = put(m, 'j', 3, 0);
  t.protectUntil = 0;
  assert.equal(L.respawnSecs(1), L.PVP.respawn);
  assert.equal(L.respawnSecs(3), L.PVP.respawn + 2 * L.PVP.respawnStep);
  assert.equal(L.respawnSecs(50), L.PVP.respawnMax);
  // shot, then finished off by the water (no one to blame directly)
  m.hurtPlayer(t, 30, j, j, 'gun');
  m.hurtPlayer(t, 999, null, null, 'agua');
  assert.equal(t.state, 'dead'); assert.equal(j.frags, 1, 'the shooter gets it');
  run(m, L.PVP.respawn + 0.2);
  // nobody near: a suicide, a point off
  m.hurtPlayer(t, 999, null, null, 'agua');
  assert.equal(t.suicides, 1); assert.equal(t.frags, -1);
  assert.ok(t.until - m.t > L.PVP.respawn, 'second death in a row: a longer wait');
  assert.ok(m.snapshot().ev.some((e) => e[0] === 'sui' && e[1] === 't'));
});

test('pvp: assists, guns fall where you fall, and dropped guns go away instead of onto the rack', () => {
  const m = pvp(['t', 'j', 'k']), clock = { now: 1000 };
  const t = put(m, 't', 3, -6), j = put(m, 'j', 3, 0), k = put(m, 'k', 6, -2);
  for (const p of [t, j, k]) p.protectUntil = 0;
  m.takeWeapon(t, 'cohetes');
  m.hurtPlayer(t, 80, k, k, 'gun');
  gunDown(m, j, t, clock);
  assert.equal(k.assists, 1, 'k helped');
  const dropped = m.pickups.find((q) => q.w === 'cohetes' && q.dropped);
  assert.ok(dropped, 'the rockets are on the floor');
  assert.ok(dropped.life <= L.PVP.dropLife && dropped.life > L.PVP.dropLife - 1, 'on a short timer');
  run(m, L.PVP.dropLife + 0.5);
  assert.ok(!m.pickups.includes(dropped), 'and then gone (not hung on the mansion rack)');
});

test('pvp: pads come back on their timers, and power weapons get called out first', () => {
  const m = pvp(['t']);
  const pad = m.pads.find((q) => q.d.id === 'escopetita');
  assert.ok(pad.pk && pad.pk.w === 'escopetita');
  const t = m.players.get('t');
  put(m, 't', pad.d.x, pad.d.z);
  t.slots = ['rifle']; delete t.P.weapons.pistol;
  m.tick(0.1);
  assert.ok(t.slots.includes('escopetita'), 'walked onto it with a free slot');
  m.tick(0.1);
  assert.ok(!pad.pk && pad.at > m.t + pad.d.every - 1, 'the pad counts down');
  const pd = m.snapshot().pd.find((r) => L.PVP_PADS[r[0]].id === 'escopetita');
  assert.ok(pd[1] > 0, 'the countdown is in the snapshot');
  put(m, 't', 30, -40);
  run(m, pad.d.every + 0.3);
  assert.ok(pad.pk, 'back');
  // a power weapon: a warning before it lands, then a shout when it does
  const pow = m.pads.find((q) => q.d.power);
  m.pickups.splice(m.pickups.indexOf(pow.pk), 1); m.tick(0.1); m.snapshot();
  run(m, pow.d.every - L.PVP.toro.warn + 0.2);
  assert.ok(m.snapshot().ev.some((e) => e[0] === 'pad' && e[1] === pow.d.id && e[2] === 0));
  run(m, L.PVP.toro.warn);
  assert.ok(m.snapshot().ev.some((e) => e[0] === 'pad' && e[1] === pow.d.id && e[2] === 1));
});

test('pvp: first to the kill limit ends it; the board names the winner and PvP badges', () => {
  const m = pvp(['t', 'j']);
  const t = m.players.get('t'), j = m.players.get('j');
  j.frags = m.limits.kills - 1; j.pvp = j.frags;
  t.protectUntil = 0; put(m, 't', 3, -6); put(m, 'j', 3, 0);
  m.hurtPlayer(t, 999, j, j, 'melee');
  m.tick(0.1);
  assert.equal(m.phase, 'over');
  assert.deepEqual(m.last.winners, ['j']);
  assert.equal(m.last.board[0].id, 'j'); assert.ok(m.last.board[0].won);
  assert.ok(m.last.board[0].badges.some((b) => b.id === 'plomo'));
  const shield = j.P.shield;
  run(m, 3);
  m.hurtPlayer(j, 999, t, t, 'gun');
  assert.equal(j.P.shield, shield, 'no damage on the end board');
  run(m, L.MATCH.overSecs);
  assert.equal(m.phase, 'lobby'); assert.equal(m.mode, 'ffa', 'the next one keeps the mode');
  assert.ok(m.personal('t').host);
  assert.equal(m.setMode('j', { mode: 'teams' }).status, 403);
});

test('teams: sides even out, team colours, no friendly fire unless the host wants it, team score to the limit', () => {
  const m = pvp(['a', 'b', 'c', 'd'], 'teams', { start: false });
  m.setTeam('a', 0); m.setTeam('b', 0); m.setTeam('c', 0);
  m.begin('a'); run(m, L.PVP.countdown + 0.2);
  const ps = ['a', 'b', 'c', 'd'].map((id) => m.players.get(id));
  assert.deepEqual([0, 1].map((tm) => ps.filter((p) => p.team === tm).length), [2, 2], 'two a side');
  for (const p of ps) assert.equal(p.color, L.TEAMS[p.team].color);
  assert.equal(m.jeeps.length, 2, 'a Toro at each fort');
  assert.deepEqual(m.jeeps.map((q) => q.team), [0, 1]);
  const [x, y] = [ps.find((p) => p.team === 0), ps.find((p) => p.team === 0 && p !== ps.find((q) => q.team === 0))];
  const foe = ps.find((p) => p.team === 1);
  for (const p of ps) p.protectUntil = 0;
  put(m, x.id, 3, -6); put(m, y.id, 3, 0); put(m, foe.id, 6, -3);
  const sh = x.P.shield;
  m.hurtPlayer(x, 50, y, y, 'gun');
  assert.equal(x.P.shield, sh, 'teammates bounce off');
  m.hurtPlayer(foe, 999, x, x, 'gun');
  assert.equal(m.teamScore[0], 1);
  assert.deepEqual(m.snapshot().ts, [1, 0]);
  // a late arrival joins the short side
  assert.ok(m.join('e', { name: 'E', nowMs: 0 }).ok);
  assert.ok([0, 1].includes(m.players.get('e').team));
  m.teamScore[1] = m.limits.kills; m.tick(0.1);
  assert.equal(m.phase, 'over'); assert.equal(m.last.winTeam, 1);
  assert.ok(m.last.winners.every((id) => m.players.get(id).team === 1));
  run(m, L.MATCH.overSecs + 0.2);
  for (const p of ps) assert.equal(p.color, p.ownColor, 'own colours back for the lobby');
});

test('teams: the orbital radio is dead in NORTE VS SUR; in FFA the caller gets the kills', () => {
  const m = pvp(['a', 'b'], 'teams');
  const atRadio = (m) => Object.assign(m.players.get('a'), { x: ORBITAL_CONSOLE.x, y: RADIO.y, z: ORBITAL_CONSOLE.z });
  const a = atRadio(m);
  m.action(a, 0.1);
  assert.equal(a.prompt.ready, false);
  assert.equal(m.tryCode(a, m.orbitalCode, 'orbital'), false);
  const f = pvp(['a', 'b'], 'ffa');
  const fa = atRadio(f), fb = f.players.get('b');
  assert.equal(f.tryCode(fa, f.orbitalCode, 'orbital'), true);
  fb.protectUntil = 0;
  f.hurtPlayer(fb, 9999, null, fa, 'pilar');
  assert.equal(fa.frags, 1, 'whoever called it down');
});

test('El Toro in PvP: shot up and blown up, its riders with it, credited, and back at its spot a minute later', () => {
  const m = pvp(['t', 'j', 'k']), clock = { now: 1000 };
  const j = m.players.get('j'), k = m.players.get('k'), toro = m.jeeps[0];
  for (const p of m.players.values()) p.protectUntil = 0;
  put(m, 'k', toro.x + 1, toro.z); assert.ok(m.enterJeep(k, toro)); assert.equal(k.jid, toro.id);
  assert.equal(m.personal('k').jid, toro.id);
  put(m, 'j', toro.x, toro.z + 12);
  // a body shot at the Toro hits the Toro
  const o = { x: j.x, y: j.y + EYE, z: j.z }, c = { x: toro.x - o.x, y: toro.y + 0.6 - o.y, z: toro.z - o.z }, l = Math.hypot(c.x, c.y, c.z);
  const hits = m.castRay(j, o, { x: c.x / l, y: c.y / l, z: c.z / l }).hits;
  assert.ok(hits[0]?.j === toro, 'the box is in the way');
  const hp = toro.hp;
  m.input('j', { p: [j.x, j.y, j.z], ev: [['s', o.x, o.y, o.z, c.x / l, c.y / l, c.z / l]] }, clock.now += 200);
  assert.ok(toro.hp < hp);
  // a rocket's worth of blasts
  m.blast({ x: toro.x, y: toro.y + 0.8, z: toro.z }, 6.8, 340, j, 'rocket');
  m.blast({ x: toro.x, y: toro.y + 0.8, z: toro.z }, 6.8, 340, j, 'rocket');
  assert.ok(toro.dead, 'wrecked');
  assert.equal(j.toros, 1);
  assert.equal(k.state, 'dead'); assert.equal(k.seat, null);
  assert.ok(m.snapshot().ev.some((e) => e[0] === 'tx' && e[2] === 'j'));
  run(m, L.PVP.toro.wreck + 0.2);
  assert.equal(m.jeeps.length, 0, 'the wreck clears');
  run(m, L.PVP.toro.respawn - L.PVP.toro.wreck - L.PVP.toro.warn);
  assert.ok(m.snapshot().ev.some((e) => e[0] === 'tw'), 'a warning first');
  run(m, L.PVP.toro.warn + 0.2);
  assert.equal(m.jeeps.length, 1); assert.equal(m.jeeps[0].hp, L.PVP.toro.hp);
});

test('El Toro in PvP: runs players over for the driver, and gets towed home when left out', () => {
  const m = pvp(['t', 'j']);
  const t = m.players.get('t'), j = m.players.get('j'), toro = m.jeeps[0];
  t.protectUntil = 0; j.protectUntil = 0;
  put(m, 'j', toro.x + 1, toro.z); m.enterJeep(j, toro);
  put(m, 't', toro.x, toro.z - 1);
  toro.spd = 12; m.vehicles(0.1);
  assert.equal(t.state, 'dead'); assert.equal(j.roadkills, 1);
  m.exitJeep(j, true);
  toro.x += 20; toro.idleT = 0;
  run(m, L.PVP.toro.tow + 0.3);
  assert.ok(Math.hypot(toro.x - toro.home.x, toro.z - toro.home.z) < 0.01, 'towed back');
});

test('horde mode is untouched: El Toro still turns up at wave 15 as one jeep, and a downed player still waits for a revive', () => {
  const m = new Match({ rnd: seeded(3) });
  m.join('t', { name: 'T', nowMs: 0 }); m.join('j', { name: 'J', nowMs: 0 });
  m.begin('t'); m.ff = true;
  m.wave = L.MATCH.jeepWave - 1; m.phase = 'break'; m.phaseUntil = m.t; m.tick(0.1);
  assert.equal(m.jeeps.length, 1); assert.ok(m.jeep);
  const t = put(m, 't', 3, -6), j = put(m, 'j', 3, 0);
  m.hurtPlayer(t, 999, j, j, 'gun');
  assert.equal(t.state, 'downed');
  assert.equal(m.snapshot().md, 'horda');
});

test('pvp spawns, pads and Toro spots are all on open ground inside the canyon', () => {
  const pts = [...L.PVP_SPAWNS.ffa, ...L.PVP_SPAWNS.teams[0], ...L.PVP_SPAWNS.teams[1]];
  const j = L.PVP.spawnJitter, offsets = [-j, -j / 2, 0, j / 2, j];
  for (const [sx, sz] of pts) for (const dx of offsets) for (const dz of offsets) {
    const x = sx + dx, z = sz + dz;
    const y = groundAt(x, z, 50);
    assert.ok(inCanyon(x, z, 1), `spawn ${x},${z} in the canyon`);
    assert.ok(outdoorClear(x, z, y, 0.38, 1.8), `spawn ${x},${z} clear`);
    assert.ok(terrain(x, z) > creekWaterY(z) && waterAt(x, z) == null, `spawn ${x},${z} out of the creek`);
  }
  for (const d of L.PVP_PADS) {
    const y = d.y !== undefined ? groundAt(d.x, d.z, d.y) : floorAt(d.x, d.z);
    assert.ok(!insideSolid({ x: d.x, y: y + 0.5, z: d.z }), `pad ${d.id} not inside anything`);
    assert.ok(y > (waterAt(d.x, d.z) ?? -Infinity), `pad ${d.id} above water`);
    assert.ok(inCanyon(d.x, d.z, 0.5), `pad ${d.id} in the canyon`);
    assert.ok(L.WEAPONS[d.item] || ['chaleco', 'equip', 'health'].includes(d.item), `pad ${d.id} holds something real`);
  }
  for (const s of [...L.TORO_SPAWNS.ffa, ...L.TORO_SPAWNS.teams]) {
    const q = { x: s.x, z: s.z }; collideJeep(q, jeepGround(s.x, s.z, 50));
    assert.ok(Math.hypot(q.x - s.x, q.z - s.z) < 0.01, 'El Toro parks clear of everything');
  }
});

test('pvp pays a little money for the first few matches of a day, more for a win, never bug XP', () => {
  const players = { t: { id: 't', txns: [] }, j: { id: 'j', txns: [] } };
  const paid = [];
  const accounts = { change: (p, cash, type, note) => { paid.push({ id: p.id, cash, type, note }); p.txns.push({ type, note }); } };
  let grants = 0;
  const barn = { bugs: () => [], grantXp: () => { grants++; return null; } };
  // Existing wave saves have no PvP counters. Preserve their progress.
  const docs = { 'elhalo-rewards': { days: {}, best: { t: 7 }, pending: {} } };
  const store = { players, loadDoc: (k, d) => docs[k] || d, saveDoc: (k, v) => { docs[k] = JSON.parse(JSON.stringify(v)); } };
  const g = new ElHalo({ tickMs: 0, store, accounts, barn, rnd: seeded(5), now: () => Date.parse('2026-12-17T18:00:00Z') });
  const a = g.claimPvp('t', true), b = g.claimPvp('j', false);
  assert.equal(a.cash, L.PVP.pay.finish + L.PVP.pay.win); assert.equal(b.cash, L.PVP.pay.finish);
  for (let i = 0; i < 5; i++) g.claimPvp('j', false);
  assert.equal(paid.filter((x) => x.id === 'j').length, L.PVP.pay.daily, 'a few a day');
  assert.ok(paid.every((x) => x.type === 'elhalo'));
  assert.equal(grants, 0, 'no bug XP');
  // through a real match end
  const m = g.match;
  for (const id of ['t', 'j']) m.join(id, { name: id, nowMs: 0 });
  m.setMode('t', { mode: 'ffa' }); m.begin('t'); run(m, L.PVP.countdown + 0.2);
  const t = m.players.get('t'), j = m.players.get('j'), k0 = paid.length;
  t.protectUntil = 0; t.alive = L.PVP.pay.minAlive + 1; j.frags = m.limits.kills - 1; j.pvp = j.frags;
  m.hurtPlayer(t, 999, j, j, 'gun'); m.tick(0.1);
  assert.equal(m.phase, 'over');
  assert.equal(m.last.board.find((r) => r.id === 't').gains.cash, L.PVP.pay.finish, 'stuck it out: paid for finishing');
  assert.equal(m.last.board.find((r) => r.id === 'j').gains.cash, 0, 'won, but already had today\'s matches');
  assert.equal(paid.length, k0 + 1);
  const reboot = new ElHalo({ tickMs: 0, store, accounts, barn, now: g.now });
  assert.equal(reboot.bestWaveOf('t'), 7);
  assert.equal(reboot.claimPvp('j', true).cash, 0, 'the daily limit survives a restart');
  assert.equal(paid.length, k0 + 1);
});
