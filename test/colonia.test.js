// Colonia: the rules (map, fog, walking, fighting, mounds, tech), the CPU finishing a game, and the service over
// HTTP: vs-CPU starts at once, friends use invite codes and 24-hour goes, nobody is sent tiles they have not
// explored, the clock ends a stale go and three in a row walk a colony off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import {
  newGame, apply, viewFor, sawEvent, scrubEvent, reachable, targets, strike, income, unitCost, unitCap,
  canBuild, canUse, canGather, canResearch, canCapture, canExamine, canInfiltrate, canConvert, canDisband,
  disbandRefund, atPeace, hasMet, dist, techCost, statsOf, templeLevel, templeScore, marketSugar,
  gatherPop, buildCost, buildName, buildPop, score, assignPlayerColors, unitOf, RuleError, UNITS, TRIBES, BUILD, TECHS, SIZES, MAP_TYPES, RUIN_SUGAR, AMBER_SUGAR,
} from '../server/colonia/rules.js';
import { coloniaTurns, coloniaHasFriends } from '../server/colonia/index.js';
import { factsOf } from '../server/turnAlerts.js';
import { BY_ID } from '../server/engine/creatures.js';
import { playTurn } from '../server/colonia/ai.js';
import {
  CLIMATE_3D, CAP_NAMES, MOUND_STYLE, TOWN_NAMES, addBuildingMeshParts,
  buildBoardMeshes, buildChunkMeshes, buildCityGroup, buildCloudPuff, buildTileFrameGeometry,
  chunkSignature, cityName, markerTransform, mountainHeight, paint, roadLinksFor, tileFrameY, unitStandTransform,
} from '../client/src/colonia/meshes3d.js';
import { TRIBE_LOOK, buildUnitGroup, speciesOfUnit, unitThumbUrl } from '../client/src/colonia/units3d.js';
import { DEFAULT_YAW, cameraPanDelta, screenDirToGridDelta } from '../client/src/colonia/board.js';
import {
  combatModifiers, describeBuildCard, describeGatherCard, describeHudStat,
  describePickChoice, describeRoadCard, describeTechNode, describeTileHover, describeUnitCard,
} from '../client/src/colonia/descriptions.js';

const game = (seed = 7, tribes = ['ants', 'ironclads']) => newGame({ seed, tribes });
const put = (s, owner, x, y, type = 'grunt') => { const u = { id: s.nextId++, type, owner, x, y, hp: UNITS[type].hp, moved: false, acted: false }; s.units.push(u); return u; };
const pass = (s) => apply(s, s.up, { k: 'end' });

test('a new map is repeatable, fair and fogged', () => {
  assert.deepEqual(game(), game(), 'same seed, same map');
  const huge = newGame({ seed: 3, tribes: ['ants', 'ironclads'], size: 23 });
  assert.equal(huge.size, 23); assert.equal(huge.maxTurns, 60, 'a bigger map gets a longer game'); assert.ok(huge.mounds.length > 12);
  for (let seed = 1; seed < 40; seed++) {
    const s = newGame({ seed, tribes: ['ants', 'ironclads', 'sticks', 'bombardiers'] });
    assert.equal(s.size, 16); assert.equal(s.mounds.filter((m) => m.cap >= 0).length, 4);
    assert.ok(s.mounds.length > 6, 'villages to fight over');
    for (const P of s.players) assert.equal(P.seen.filter(Boolean).length, 25, 'everyone starts seeing 5×5');
  }
  const s = game(), v = viewFor(s, 0);
  assert.ok(v.tiles.some((t) => t === null), 'unexplored tiles are not sent');
  assert.ok(v.units.every((u) => u.owner === 0), 'nor the bugs standing on them');
  assert.ok(!JSON.stringify(v).includes('"seen"'));
  assert.equal(v.players[1].sugar, undefined, "a rival's sugar is their business");
});

test('walking, fog and whose go it is', () => {
  const s = game(), u = s.units[0], before = s.players[0].seen.filter(Boolean).length;
  assert.throws(() => apply(s, 1, { k: 'end' }), RuleError, 'not your go');
  assert.throws(() => apply(s, 0, { k: 'move', id: u.id, x: u.x + 3, y: u.y }), RuleError, 'too far');
  const to = reachable(s, u).find((t) => t.x === u.x + 1 && t.y === u.y + 1);
  apply(s, 0, { k: 'move', id: u.id, ...to });
  assert.throws(() => apply(s, 0, { k: 'move', id: u.id, x: u.x + 1, y: u.y }), RuleError, 'one walk a turn');
  pass(s); pass(s);
  apply(s, 0, { k: 'move', id: u.id, x: u.x + 1, y: u.y + 1 });
  assert.ok(s.players[0].seen.filter(Boolean).length > before, 'walking uncovers the map');
  assert.throws(() => apply(s, 0, { k: 'move', id: s.units[1].id, x: 0, y: 0 }), RuleError, "not somebody else's bug");
});

test('fighting is decided before the blow lands', () => {
  const s = game(), a = s.units[0], d = put(s, 1, a.x + 1, a.y + 1);
  assert.deepEqual(strike(s, a, d), { dmg: 5, back: 5 }, 'even grunts trade evenly');
  apply(s, 0, { k: 'attack', id: a.id, x: d.x, y: d.y });
  assert.equal(d.hp, 5); assert.equal(a.hp, 5);
  assert.throws(() => apply(s, 0, { k: 'attack', id: a.id, x: d.x, y: d.y }), RuleError, 'one blow a turn');
  pass(s); pass(s); d.hp = 5; // it rested and healed; undo that
  const [x, y] = [d.x, d.y];
  apply(s, 0, { k: 'attack', id: a.id, x, y });
  assert.ok(!s.units.includes(d), 'the second blow finishes it');
  assert.deepEqual([a.x, a.y], [x, y], 'and a brawler takes the ground');
  const sp = put(s, 0, 5, 5, 'spitter'), far = put(s, 1, 7, 5);
  assert.equal(strike(s, sp, far).back, 0, 'a grunt cannot answer a spitter two tiles off');
});

test('mounds: gather to grow, start a turn on one to take it, lose them all and you are out', () => {
  const s = game(), cap = s.mounds[0];
  assert.equal(income(s, 0), 2);
  const crumbs = s.tiles.flatMap((t, i) => (t.res === 'crumb' && t.own === 0 ? [{ x: i % s.size, y: Math.floor(i / s.size) }] : []));
  assert.ok(crumbs.length >= 2, 'two crumbs by every capital');
  apply(s, 0, { k: 'gather', ...crumbs[0] }); apply(s, 0, { k: 'gather', ...crumbs[1] });
  assert.equal(cap.level, 2); assert.equal(s.players[0].sugar, 1); assert.equal(income(s, 0), 3);
  assert.throws(() => apply(s, 0, { k: 'research', tech: 'ranch' }), RuleError, 'no sugar, no tech');
  assert.throws(() => apply(s, 0, { k: 'train', mound: 0, type: 'shield' }), RuleError, 'ants have no shells yet');
  // a raider walks onto the rival capital: no capture this turn, capture the next, and that ends it
  const foe = s.mounds[1], raider = put(s, 0, foe.x - 1, foe.y);
  s.units = s.units.filter((u) => u.owner !== 1); s.players[0].seen.fill(1);
  apply(s, 0, { k: 'move', id: raider.id, x: foe.x, y: foe.y });
  assert.throws(() => apply(s, 0, { k: 'capture', id: raider.id }), RuleError);
  pass(s); pass(s);
  apply(s, 0, { k: 'capture', id: raider.id });
  assert.deepEqual(s.over, { winner: 0, reason: 'conquest' });
  assert.equal(viewFor(s, 1).tiles.filter((t) => t === null).length, 0, 'the fog lifts when it is over');
});

test('each tribe has distinct Polytopia-style starting archetypes', () => {
  const s = newGame({ seed: 7, tribes: ['ants', 'ironclads', 'sticks', 'bombardiers'] });
  assert.deepEqual(s.players[0].techs, ['forage'], 'ants start with Foraging');
  assert.deepEqual(s.players[1].techs, ['forage', 'strategy'], 'ironclads start with Strategy + Shield');
  assert.equal(s.units.find((u) => u.owner === 1).type, 'shield');
  assert.deepEqual(s.players[2].techs, ['ranch', 'forestry'], 'sticks start with Forestry + Stinger');
  assert.equal(s.units.find((u) => u.owner === 2).type, 'stinger');
  assert.deepEqual(s.players[3].techs, ['ranch', 'spit'], 'bombardiers start with Acid Spit + Spitter');
  assert.equal(s.units.find((u) => u.owner === 3).type, 'spitter');
  // regular colonies share universal unit costs and standard cap without passive stacked perks
  assert.equal(unitCost(s, 0, 'grunt'), 2);
  assert.equal(unitCost(s, 1, 'grunt'), 2);
  assert.equal(unitCap(s, 0), 2);
  assert.equal(unitCap(s, 1), 2);
  // woods require Trails to cross and Acid Spit still grants +50% cover in woods
  const t = newGame({ seed: 7, tribes: ['bombardiers', 'ants'] });
  t.tiles.forEach((x) => { x.t = 'forest'; }); t.players.forEach((P) => P.seen.fill(1));
  const bom = put(t, 0, 5, 5, 'hopper'), ant = put(t, 1, 8, 5, 'hopper');
  assert.ok(reachable(t, ant).every((x) => Math.max(Math.abs(x.x - 8), Math.abs(x.y - 5)) === 1), 'woods stop bugs without a trail');
  assert.equal(strike(t, ant, bom).dmg < strike(t, bom, ant).dmg, true, 'Acid Spit gives woods defense cover');
});

test('CPU colonies always finish a game', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const s = newGame({ seed, tribes: seed % 2 ? ['ants', 'ironclads'] : ['ants', 'ironclads', 'sticks', 'bombardiers'] });
    for (let n = 0; !s.over && n < s.maxTurns * 4 + 8; n++) playTurn(s, s.up);
    assert.ok(s.over, `seed ${seed} ends`);
    assert.ok(s.mounds.some((m) => m.cap < 0 && m.owner >= 0), `seed ${seed}: somebody took a village`);
  }
});

function client(base, token) {
  const call = async (method, url, body) => {
    const r = await fetch(base + url, { method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
    return { status: r.status, body: await r.json().catch(() => null) };
  };
  return { get: (u) => call('GET', u), post: (u, b) => call('POST', u, b || {}) };
}

test('Colonia over HTTP', { timeout: 60000 }, async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'colonia-'));
  let clock = Date.now();
  const { app, colonia, shutdown } = createApp({ dataDir, env: { ...process.env, COLONIA_TICK_MS: '0', BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '' }, now: () => clock });
  const server = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
  t.after(async () => { shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api`, anon = client(base);
  assert.equal((await anon.get('/colonia')).status, 401, 'sign in first');
  const mk = async (name) => { const r = await anon.post('/players', { name }); return { ...r.body, api: client(base, r.body.token) }; };
  const ty = await mk('Tyler'), joe = await mk('Joe'), sam = await mk('Sam');

  // vs CPU: starts at once, solo vs CPU stays silent in turn notifications, and optional mirror CPUs get distinct alt colors
  assert.equal((await ty.api.post('/colonia/tables', { size: 'large' })).body.game.size, 18, 'you can ask for a bigger map');
  const mirrorCpu = (await ty.api.post('/colonia/tables', { tribe: 'ants', cpu: 2, mirror: true })).body;
  assert.equal(mirrorCpu.seats.length, 3);
  assert.ok(mirrorCpu.seats.every((s) => s.tribe === 'ants'), 'mirror mode spawns duplicate CPU tribes');
  assert.equal(new Set(mirrorCpu.seats.map((s) => s.color)).size, 3, 'all 3 mirror ants receive distinct colors');
  assert.equal(mirrorCpu.seats[0].altColor, false);
  assert.equal(mirrorCpu.seats[1].altColor, true);
  assert.equal(coloniaTurns(colonia.doc.tables[mirrorCpu.code], clock).length, 0, 'solo vs CPU never emits turn alerts');

  let v = (await ty.api.post('/colonia/tables', { tribe: 'ironclads' })).body;
  assert.equal(v.status, 'playing'); assert.equal(v.myTurn, true); assert.equal(v.seats[0].tribe, 'ironclads');
  assert.ok(v.game.tiles.includes(null), 'fog');
  assert.equal((await ty.api.post(`/colonia/tables/${v.code}/act`, { k: 'move', id: 999, x: 0, y: 0 })).status, 409);
  v = (await ty.api.post(`/colonia/tables/${v.code}/act`, { k: 'end' })).body;
  assert.equal(v.game.turn, 2); assert.equal(v.myTurn, true, 'the CPU already went');
  assert.equal((await joe.api.get(`/colonia/tables/${v.code}`)).body.game, undefined, 'a stranger gets no map');

  // mixed friends + CPU: 2+ humans with an optional CPU still notify human friends in Up Next, TurnAlerts, and WhoseTurn
  const mix = (await ty.api.post('/colonia/tables', { mode: 'friends', tribe: 'diving' })).body;
  await joe.api.post(`/colonia/tables/${mix.code}/join`, { tribe: 'diving' });
  await ty.api.post(`/colonia/tables/${mix.code}/start`, { cpu: 1 });
  const mixRow = colonia.doc.tables[mix.code];
  assert.equal(coloniaHasFriends(mixRow), true);
  assert.equal(coloniaTurns(mixRow, clock).length, 1, 'mixed friends+CPU emits active human turn');
  assert.equal(factsOf('colonia', mixRow, clock).length, 1, 'TurnAlerts observes mixed friends+CPU Colonia');
  assert.ok(JSON.stringify((await ty.api.get('/turns')).body).includes(`/colonia/${mix.code}`), 'mixed friends+CPU shows in Up Next');
  const wtJoe = (await joe.api.get('/whose-turn')).body.people.find((p) => p.tables.some((x) => x.code === mix.code));
  assert.ok(wtJoe && wtJoe.nudge, 'human co-player is listed in Whose Turn for mixed table');

  // friends mirror match: invite code, same-tribe mirror join gets distinct Polytopia color, a day a go, Up Next
  const f = (await ty.api.post('/colonia/tables', { mode: 'friends' })).body;
  assert.equal(f.status, 'lobby');
  assert.equal((await joe.api.post(`/colonia/tables/${f.code}/start`)).status, 403);
  const joeJoined = (await joe.api.post(`/colonia/tables/${f.code}/join`, { tribe: f.seats[0].tribe })).body;
  assert.equal(joeJoined.seats[1].tribe, f.seats[0].tribe, 'mirror match allows picking the same tribe');
  assert.notEqual(joeJoined.seats[1].color, joeJoined.seats[0].color, 'mirror seat gets a distinct alternate color');
  assert.equal(joeJoined.seats[1].altColor, true);
  await sam.api.post(`/colonia/tables/${f.code}/join`);
  v = (await ty.api.post(`/colonia/tables/${f.code}/start`)).body;
  assert.equal(v.myTurn, true); assert.equal(v.deadline, clock + 86400e3);
  assert.ok(JSON.stringify((await ty.api.get('/turns')).body).includes(`/colonia/${f.code}`), 'the go shows in Up Next');
  assert.equal((await joe.api.post(`/colonia/tables/${f.code}/act`, { k: 'end' })).status, 409, 'not your go');
  await ty.api.post(`/colonia/tables/${f.code}/act`, { k: 'end' });
  assert.equal((await joe.api.get(`/colonia/tables/${f.code}`)).body.myTurn, true);

  // the clock: Joe sleeps through three goes and his colony walks off; the others play on
  for (let k = 0; k < 3; k++) {
    clock += 86400e3 + 1; colonia.tick();
    if (k < 2) { await sam.api.post(`/colonia/tables/${f.code}/act`, { k: 'end' }); await ty.api.post(`/colonia/tables/${f.code}/act`, { k: 'end' }); }
  }
  v = (await sam.api.get(`/colonia/tables/${f.code}`)).body;
  assert.equal(v.seats[1].left, true); assert.equal(v.game.players[1].alive, false); assert.equal(v.status, 'playing'); assert.equal(v.myTurn, true);
  assert.ok(v.news.some((e) => e.k === 'left'), 'the others are told');
  await sam.api.post(`/colonia/tables/${f.code}/leave`);
  v = (await ty.api.get(`/colonia/tables/${f.code}`)).body;
  assert.equal(v.status, 'over'); assert.equal(v.result.winner, 0, 'last colony standing');
});

test('a Colonia go reads as Colonia in the alerts', async () => {
  const { describeTurn } = await import('../server/turnCopy.js');
  const { coloniaMessage } = await import('../server/slack.js');
  const f = { game: 'colonia', code: 'ABCD', table: 'Dirt Nap', left: 3600e3, deadline: Date.now() + 3600e3 };
  assert.match(describeTurn(f).title, /Colonia Dirt Nap/);
  assert.match(coloniaMessage(f, { publicUrl: 'http://x' }).text, /Colonia Dirt Nap\. http:\/\/x\/colonia\/ABCD/);
});

test('growth rewards, buildings, trails, enemy zones, skills and veterans', async () => {
  const { BUILD, TECHS, canBuild, maxHp, targets, statsOf } = await import('../server/colonia/rules.js');
  const s = game(), cap = s.mounds[0], P = s.players[0], at = (x, y) => s.tiles[y * s.size + x];
  s.units = []; P.sugar = 99; P.techs = Object.keys(TECHS); P.seen.fill(1);
  s.tiles.forEach((t, i) => { if (t.m === undefined) s.tiles[i] = { t: 'field', ...(t.own === 0 ? { own: 0 } : {}) }; });
  // a mound that grows offers a choice, and waits for it
  const [gx, gy] = [cap.x - 1, cap.y - 1];
  apply(s, 0, { k: 'build', what: 'garden', x: gx, y: gy });
  assert.equal(at(gx, gy).b, 'garden'); assert.equal(cap.level, 2); assert.deepEqual(cap.picks, [2]);
  assert.throws(() => apply(s, 0, { k: 'pick', mound: 0, choice: 'wall' }), RuleError, 'only what this level offers');
  const before = income(s, 0); apply(s, 0, { k: 'pick', mound: 0, choice: 'shop' });
  assert.equal(income(s, 0), before + 1); assert.deepEqual(cap.picks, []);
  // a booster needs its building beside it, feeds for each one, and a mound holds one
  assert.notEqual(canBuild(s, cap.x + 1, cap.y + 1, 'compost'), true, 'no garden beside it');
  const pop = cap.pop + cap.level * 100;
  apply(s, 0, { k: 'build', what: 'compost', x: cap.x, y: cap.y - 1 });
  apply(s, 0, { k: 'build', what: 'garden', x: cap.x + 1, y: cap.y - 1 }); // 2 for itself, 1 more through the heap
  assert.ok(cap.level > 2 && cap.picks.length, 'the heap and the second garden grew the mound again');
  assert.notEqual(canBuild(s, cap.x - 1, cap.y, 'compost'), true, 'one heap a mound');
  assert.ok(pop < cap.pop + cap.level * 100);
  while (cap.picks.length) apply(s, 0, { k: 'pick', mound: 0, choice: cap.picks[0] >= 5 ? 'giant' : cap.picks[0] === 3 ? 'wall' : 'borders' });
  assert.ok(cap.wall);
  // a wall makes the bug inside far harder to hurt
  const guard = put(s, 0, cap.x, cap.y), brute = put(s, 1, cap.x + 1, cap.y + 1);
  const walled = strike(s, brute, guard).dmg; cap.wall = false;
  assert.ok(walled < strike(s, brute, guard).dmg); s.units = [];
  // trails: half a step each, so a grunt covers two tiles
  const g = put(s, 0, 5, 8); for (const x of [5, 6, 7]) apply(s, 0, { k: 'road', x, y: 8 });
  assert.ok(reachable(s, g).some((t) => t.x === 7 && t.y === 8), 'two tiles down the trail');
  assert.ok(!reachable(s, g).some((t) => t.x === 5 && t.y === 6), 'one tile off it');
  // stepping beside an enemy ends the walk
  const hop = put(s, 0, 2, 8, 'hopper'), foe = put(s, 1, 2, 6);
  assert.ok(reachable(s, hop).some((t) => t.x === 2 && t.y === 7) && !reachable(s, hop).some((t) => t.x === 2 && t.y === 5), 'it stops beside the enemy');
  // a shield cannot hit after walking; a hopper hits and walks again; three kills make a veteran
  const sh = put(s, 0, 9, 8, 'shield'); put(s, 1, 9, 6);
  apply(s, 0, { k: 'move', id: sh.id, x: 9, y: 7 }); assert.equal(targets(s, sh).length, 0, 'no dash');
  apply(s, 0, { k: 'move', id: hop.id, x: 2, y: 7 }); foe.hp = 1; hop.kills = 2;
  const [ev] = apply(s, 0, { k: 'attack', id: hop.id, x: foe.x, y: foe.y });
  assert.ok(ev.vet && hop.vet); assert.equal(hop.hp, maxHp(hop)); assert.equal(maxHp(hop), 15);
  assert.ok(reachable(s, hop).length > 0, 'escape: it may walk again');
  apply(s, 0, { k: 'move', id: hop.id, x: reachable(s, hop)[0].x, y: reachable(s, hop)[0].y });
  assert.equal(reachable(s, hop).length, 0, 'but only once');
  assert.ok(BUILD.port && BUILD.kiln);
  // water: a bug boards at its own dock, sails as a raft, and lands; a scout sees further and cannot fight; ruins pay once
  s.units = []; const dock = at(cap.x - 1, cap.y); Object.assign(dock, { t: 'water', own: 0 }); delete dock.b;
  for (const x of [cap.x - 2, cap.x - 3].filter((v) => v >= 0)) s.tiles[cap.y * s.size + x] = { t: 'water' };
  const sailor = put(s, 0, cap.x, cap.y);
  assert.ok(!reachable(s, sailor).some((t) => t.x === cap.x - 1 && t.y === cap.y), 'no dock, no boarding');
  apply(s, 0, { k: 'build', what: 'port', x: cap.x - 1, y: cap.y });
  apply(s, 0, { k: 'move', id: sailor.id, x: cap.x - 1, y: cap.y });
  assert.ok(sailor.raft); assert.equal(statsOf(s, sailor).name, 'War raft', 'every tech known, so it is a war raft');
  sailor.moved = false;
  assert.ok(reachable(s, sailor).some((t) => at(t.x, t.y).t === 'water') && reachable(s, sailor).some((t) => at(t.x, t.y).t !== 'water'), 'it sails, and can land');
  apply(s, 0, { k: 'move', id: sailor.id, x: cap.x, y: cap.y }); assert.ok(!sailor.raft);
  const sc = put(s, 0, 5, 5, 'scout'); put(s, 1, 6, 5); assert.equal(targets(s, sc).length, 0, 'scouts do not fight');
  s.units = []; const finder = put(s, 0, 8, 2); at(9, 2).ruin = true; const had = P.sugar, techs = P.techs.length;
  apply(s, 0, { k: 'move', id: finder.id, x: 9, y: 2 });
  assert.ok(at(9, 2).ruin, 'walking onto a ruin does not open it immediately');
  assert.throws(() => apply(s, 0, { k: 'examine', id: finder.id }), RuleError, 'must start the turn on a ruin');
  pass(s); pass(s);
  const evs = apply(s, 0, { k: 'examine', id: finder.id });
  assert.equal(evs[evs.length - 1].k, 'ruin'); assert.ok(!at(9, 2).ruin);
  assert.ok(P.sugar >= had || P.techs.length > techs || s.mounds[0].pop > 0 || s.units.some((u) => u.vet));
});

test('counters, and what each colony has of its own', async () => {
  const R = await import('../server/colonia/rules.js');
  const s = newGame({ seed: 5, tribes: ['ants', 'ironclads', 'sticks', 'bombardiers'], size: 15 });
  s.tiles.forEach((t, i) => { if (t.m === undefined) s.tiles[i] = { t: 'field', ...(t.own === undefined ? {} : { own: t.own }) }; });
  s.units = []; for (const P of s.players) { P.sugar = 99; P.techs = Object.keys(R.TECHS); P.seen.fill(1); }
  const hit = (a, d) => strike(s, a, d).dmg;
  // stingers stop hoppers, hoppers run down shooters, shields shrug off shots, borers ignore walls
  const hop = put(s, 1, 7, 7, 'hopper'), grunt = put(s, 0, 6, 7), sting = put(s, 0, 7, 6, 'stinger');
  assert.equal(hit(sting, hop), hit(grunt, hop) * 2, 'double against a fast bug');
  const bomb = put(s, 2, 8, 8, 'bomber'), plain = put(s, 2, 8, 6, 'grunt');
  assert.ok(hit(hop, bomb) / hit(hop, plain) > 1.4, 'a hopper runs down a shooter');
  const spit = put(s, 2, 4, 9, 'spitter'), sh = put(s, 1, 6, 9, 'shield'), sh2 = put(s, 1, 5, 10, 'shield');
  sh.moved = sh2.moved = true; // not dug in
  assert.ok(hit(spit, sh) < hit(spit, sh2), 'a shot from range does less to a shield than one from beside it');
  const cap = s.mounds[1]; cap.wall = true; const inside = put(s, 1, cap.x, cap.y), bor = put(s, 0, cap.x - 1, cap.y, 'borer'), brawler = put(s, 3, cap.x, cap.y - 1, 'hopper');
  inside.moved = true; const open = put(s, 1, 5, 12); open.moved = true;
  assert.equal(hit(bor, inside), hit(bor, open), 'a wall is no cover from a borer');
  assert.ok(hit(brawler, inside) < hit(brawler, open));
  // a nurse heals the bugs beside it when its side ends the turn
  s.units = []; const hurt = put(s, 0, 4, 4); hurt.hp = 2; hurt.moved = true; put(s, 0, 5, 4, 'nurse'); apply(s, 0, { k: 'end' });
  assert.equal(hurt.hp, 5);
  // each colony: standard unit costs/stats & universal tech pricing for regular colonies; specials + STEEZE keep uniques/discounts
  assert.equal(unitCost(s, 0, 'hopper'), 5); assert.equal(unitCost(s, 1, 'hopper'), 5);
  assert.equal(R.statsOf(s, put(s, 1, 9, 9, 'shield')).name, 'Shield');
  assert.equal(unitCost(s, 3, 'bomber'), 8);
  const spec = newGame({ seed: 5, tribes: ['steeze', 'skaters', 'ants'], size: 15 });
  assert.equal(unitCost(spec, 0, 'grunt'), 1, 'STEEZE retains 1-sugar Steeze');
  assert.ok(R.techCost(spec, 1, 'fish') < R.techCost(spec, 2, 'fish'), 'skaters retain -30% water branch discount');
  assert.ok(R.canUse(spec, 1, 'buoy') && !R.canUse(spec, 2, 'buoy'));
  s.up = 0; const home = s.mounds[0];
  assert.throws(() => apply(s, 0, { k: 'build', what: 'buoy', x: home.x - 1, y: home.y }), RuleError, "not another colony's building");
  assert.ok(!R.BUILD.brood, 'regular-tribe unique buildings retired under Option B');
});

test('Might capitals, sieges, trail/dock links, Reaper persist, Bomber splash, heal and openings', async () => {
  const R = await import('../server/colonia/rules.js');
  // Capital conquest ends immediately even with secondary mounds still held; Might ignores turn limit
  const mGame = newGame({ seed: 11, tribes: ['ants', 'ironclads'], size: 11, win: 'might' });
  mGame.turn = mGame.maxTurns + 5;
  apply(mGame, 0, { k: 'end' });
  assert.equal(mGame.over, null, 'Might does not end on score at maxTurns');
  pass(mGame);
  const p1Extra = mGame.mounds.find((m) => m.owner === -1);
  p1Extra.owner = 1;
  const p1Cap = mGame.mounds[1];
  mGame.units = mGame.units.filter((u) => u.owner !== 1);
  const capturer = put(mGame, 0, p1Cap.x, p1Cap.y);
  apply(mGame, 0, { k: 'capture', id: capturer.id });
  assert.deepEqual(mGame.over, { winner: 0, reason: 'conquest' }, 'holding all capitals wins at once');

  // Sieged mound pays 0 income (including its Market)
  const sg = newGame({ seed: 7, tribes: ['ants', 'ironclads'], size: 11 });
  sg.players[0].sugar = 50;
  sg.players[0].techs = Object.keys(R.TECHS);
  const cap0 = sg.mounds[0];
  sg.tiles[(cap0.y + 1) * sg.size + cap0.x] = { t: 'field', own: 0 };
  sg.tiles[(cap0.y + 1) * sg.size + (cap0.x + 1)] = { t: 'field', b: 'compost', own: 0 };
  apply(sg, 0, { k: 'build', what: 'market', x: cap0.x, y: cap0.y + 1 });
  const baseInc = income(sg, 0);
  assert.ok(baseInc >= 4);
  sg.units = sg.units.filter((u) => u.x !== cap0.x || u.y !== cap0.y);
  put(sg, 1, cap0.x, cap0.y);
  assert.equal(R.isSieged(sg, cap0), true);
  assert.equal(income(sg, 0), 0, 'sieged mound and its market yield zero income');

  // Trail and dock capital links grant +1 food to both mounds once
  const lg = newGame({ seed: 7, tribes: ['ants', 'ironclads'], size: 11 });
  lg.players[0].sugar = 99; lg.players[0].techs = Object.keys(R.TECHS); lg.players[0].seen.fill(1);
  lg.tiles.forEach((t, i) => { if (t.m === undefined) lg.tiles[i] = { t: 'field', ...(t.own !== undefined ? { own: t.own } : {}) }; });
  const c0 = lg.mounds[0], m2 = { x: c0.x + 3, y: c0.y, owner: 0, level: 1, pop: 0, cap: -1 };
  const m2Idx = lg.mounds.length; lg.mounds.push(m2);
  lg.tiles[m2.y * lg.size + m2.x] = { t: 'field', m: m2Idx, own: m2Idx };
  apply(lg, 0, { k: 'road', x: c0.x + 1, y: c0.y });
  const linkEvs = apply(lg, 0, { k: 'road', x: c0.x + 2, y: c0.y });
  assert.ok(linkEvs.some((e) => e.k === 'link'), 'connecting by trail emits link');
  assert.equal(m2.linked, true); assert.equal(m2.pop, 1); assert.equal(c0.pop, 1);

  // Port-to-port sea link
  const m3 = { x: c0.x, y: c0.y + 4, owner: 0, level: 1, pop: 0, cap: -1 };
  const m3Idx = lg.mounds.length; lg.mounds.push(m3);
  lg.tiles[m3.y * lg.size + m3.x] = { t: 'field', m: m3Idx, own: m3Idx };
  lg.tiles[(c0.y + 1) * lg.size + c0.x] = { t: 'water', own: 0 };
  lg.tiles[(c0.y + 2) * lg.size + c0.x] = { t: 'water' };
  lg.tiles[(c0.y + 3) * lg.size + c0.x] = { t: 'water', own: m3Idx };
  apply(lg, 0, { k: 'build', what: 'port', x: c0.x, y: c0.y + 1 });
  const seaEvs = apply(lg, 0, { k: 'build', what: 'port', x: c0.x, y: c0.y + 3 });
  assert.ok(seaEvs.some((e) => e.k === 'link' && e.x === m3.x && e.y === m3.y), 'dock link connects across water');
  assert.equal(m3.linked, true);

  // Reaper persist chains kills; Bomber splashes adjacent; explicit heal restores +4 on own land
  const cg = newGame({ seed: 7, tribes: ['ants', 'ironclads'], size: 11 });
  cg.players[0].seen.fill(1); cg.units = [];
  cg.tiles.forEach((t, i) => { if (t.m === undefined) cg.tiles[i] = { t: 'field', ...(t.own !== undefined ? { own: t.own } : {}) }; });
  const reap = put(cg, 0, 4, 4, 'reaper');
  const f1 = put(cg, 1, 5, 4); f1.hp = 1;
  const f2 = put(cg, 1, 6, 4); f2.hp = 1;
  const [r1] = apply(cg, 0, { k: 'attack', id: reap.id, x: 5, y: 4 });
  assert.equal(r1.killed, true); assert.equal(r1.chain, true); assert.equal(reap.acted, false);
  const [r2] = apply(cg, 0, { k: 'attack', id: reap.id, x: 6, y: 4 });
  assert.equal(r2.killed, true); assert.equal(reap.acted, true);

  const bom = put(cg, 0, 2, 6, 'bomber');
  const bMain = put(cg, 1, 5, 6), bAdj = put(cg, 1, 5, 7);
  const [bev] = apply(cg, 0, { k: 'attack', id: bom.id, x: 5, y: 6 });
  assert.equal(bev.splash.length, 1);
  assert.equal(bev.splash[0].dmg, Math.max(1, Math.floor(bev.dmg * 0.4)));
  assert.equal(bAdj.hp, 10 - bev.splash[0].dmg);

  const hurt = put(cg, 0, cg.mounds[0].x, cg.mounds[0].y); hurt.hp = 4;
  const [hev] = apply(cg, 0, { k: 'heal', id: hurt.id });
  assert.equal(hev.hp, 4); assert.equal(hurt.hp, 8); assert.equal(hurt.acted, true);
});

test('fog scrubEvent, HTTP /seen, and Barn partner Behemoth + win XP', async (t) => {
  const { scrubEvent } = await import('../server/colonia/rules.js');
  const s = game();
  s.players[0].seen.fill(0);
  s.players[0].seen[5 * s.size + 5] = 1;
  s.players[0].seen[5 * s.size + 6] = 1;
  const scrubbed = scrubEvent(s, 0, { k: 'move', p: 1, id: 9, fx: 2, fy: 5, x: 6, y: 5, path: [[3, 5], [4, 5], [5, 5], [6, 5]], opened: [[2, 4]] });
  assert.equal(scrubbed.opened, undefined);
  assert.equal(scrubbed.fromFog, true);
  assert.equal(scrubbed.fx, 5, 'keeps only seen start coord without revealing fog-edge origin');
  assert.ok([[scrubbed.fx, scrubbed.fy], ...scrubbed.path].every(([px, py]) => s.players[0].seen[py * s.size + px]), 'move scrub never includes unseen coords');
  s.players[0].seen[5 * s.size + 7] = 1; // (5,5) & (7,5) seen, interior (6,4) unseen
  const hopScrub = scrubEvent(s, 0, { k: 'move', p: 1, id: 9, fx: 5, fy: 5, x: 7, y: 5, path: [[6, 4], [7, 5]] });
  assert.ok(hopScrub.path.every(([px, py]) => s.players[0].seen[py * s.size + px]), 'interior fog hop is stripped');
  assert.equal(scrubEvent(s, 0, { k: 'move', p: 1, id: 9, fx: 0, fy: 0, x: 1, y: 0, path: [[1, 0]] }), null);

  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'colonia-xp-'));
  let clock = Date.UTC(2026, 11, 2, 18, 0, 0);
  const app = createApp({ dataDir, env: { ...process.env, COLONIA_TICK_MS: '0', BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '' }, now: () => clock });
  const server = await new Promise((r) => { const srv = app.app.listen(0, () => r(srv)); });
  t.after(async () => { app.shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api`, anon = client(base);
  const mk = async (name) => { const r = await anon.post('/players', { name }); return { ...r.body, api: client(base, r.body.token) }; };
  const ty = await mk('Tyler'), sam = await mk('Sam');
  app.service.barn.adopt(ty.id, { wildId: 'w-col-1', battleId: 'b-col-1', species: 'manticora', level: 3 });

  const front = (await ty.api.get('/colonia')).body;
  assert.equal(front.hero.sp, 'manticora');

  // /seen persists across reload for friends game
  const f = (await ty.api.post('/colonia/tables', { mode: 'friends', win: 'might' })).body;
  await sam.api.post(`/colonia/tables/${f.code}/join`);
  await ty.api.post(`/colonia/tables/${f.code}/start`);
  await ty.api.post(`/colonia/tables/${f.code}/act`, { k: 'end' });
  const samView1 = (await sam.api.get(`/colonia/tables/${f.code}`)).body;
  assert.equal(samView1.seats[0].hero.sp, 'manticora');
  const tbl = app.colonia.doc.tables[f.code];
  tbl.log.push({ n: ++tbl.logN, k: 'train', p: 0, id: 99, type: 'grunt', x: tbl.state.mounds[0].x, y: tbl.state.mounds[0].y });
  tbl.state.players[1].seen[tbl.state.mounds[0].y * tbl.state.size + tbl.state.mounds[0].x] = 1;
  const samView2 = (await sam.api.get(`/colonia/tables/${f.code}`)).body;
  assert.ok(samView2.news.length > 0);
  await sam.api.post(`/colonia/tables/${f.code}/seen`, { n: tbl.logN });
  const samView3 = (await sam.api.get(`/colonia/tables/${f.code}`)).body;
  assert.equal(samView3.news.length, 0, '/seen clears replayed news across reloads');

  // Winning grants +30 XP to Barn partner
  const cpuGame = (await ty.api.post('/colonia/tables', { mode: 'cpu', win: 'might' })).body;
  const ct = app.colonia.doc.tables[cpuGame.code];
  const cpuCap = ct.state.mounds[1];
  ct.state.units = ct.state.units.filter((u) => u.owner !== 1);
  const finisher = { id: ct.state.nextId++, type: 'grunt', owner: 0, x: cpuCap.x, y: cpuCap.y, hp: 10, moved: false, acted: false };
  ct.state.units.push(finisher);
  const xpBefore = app.service.barn.bugs(ty.id)[0].xp || 0;
  const won = (await ty.api.post(`/colonia/tables/${cpuGame.code}/act`, { k: 'capture', id: finisher.id })).body;
  assert.equal(won.status, 'over');
  assert.equal(won.result.xp.xp, 30);
  assert.equal(app.service.barn.bugs(ty.id)[0].xp, xpBefore + 30);
});

test('3D mesh builders construct valid vertex-colored geometry for units, cities, clouds, and boards in Node', () => {
  const countVerts = (obj) => {
    let n = 0;
    obj.traverse((o) => {
      if (o.isMesh && o.geometry) {
        const pos = o.geometry.getAttribute('position');
        const col = o.geometry.getAttribute('color');
        assert.ok(pos && pos.count > 0);
        assert.ok(col && col.count === pos.count);
        n += pos.count;
      }
    });
    return n;
  };

  for (const tribe of Object.keys(TRIBES)) {
    for (const type of Object.keys(UNITS)) {
      const grp = buildUnitGroup({ type, tribe, owner: 1, vet: true, raft: type === 'scout', warship: true, hero: { sp: 'solenopsis', style: { shiny: true, bughat: 'crown' } } });
      assert.ok(countVerts(grp) > 30, `${tribe}/${type} has 3D geometry`);
    }
  }
  assert.equal(unitThumbUrl('grunt', 'ants', 0), '', 'browser-only thumb renderer safely no-ops in Node');

  const c1 = countVerts(buildCityGroup({ x: 2, y: 2, level: 1 }, 'ants', 0));
  const c5 = countVerts(buildCityGroup({ x: 2, y: 2, level: 5, wall: true, shop: true, parks: 1 }, 'ants', 0));
  assert.ok(c5 > c1, 'higher level citadels grow more towers and fortifications');
  assert.equal(cityName(42, 3, 4, 'ants', true), cityName(42, 3, 4, 'ants', true));
  assert.notEqual(cityName(42, 2, 2, 'ants', true), cityName(42, 2, 2, 'ants', false));

  const moundStand = unitStandTransform({ t: 'field', m: 0 }, { x: 2, y: 2, wall: true }, 0, false);
  const rockStand = unitStandTransform({ t: 'rock' }, null, 12, false);
  assert.ok(moundStand.oy > 0 && moundStand.oz > 0, 'mound garrison stands in front courtyard on plinth');
  assert.ok(rockStand.oy > 0.3, 'mountain unit perches atop truncated summit');

  const s = game(11, ['ants', 'sticks']);
  s.nameSeed = 9999;
  s.players[1].techs.push('warship');
  const raftEnemy = { id: s.nextId++, type: 'grunt', owner: 1, x: 2, y: 3, hp: 10, raft: true, moved: false, acted: false };
  s.units.push(raftEnemy);
  s.players[0].seen[3 * s.size + 2] = 1;

  const fogView = viewFor(s, 0);
  assert.equal(fogView.nameSeed, 9999);
  assert.equal(fogView.seed, undefined, 'real map seed never sent to clients');
  assert.equal(fogView.players[1].techs.length, 0, 'rival techs stay hidden');
  const seenRaft = fogView.units.find((u) => u.id === raftEnemy.id);
  assert.equal(seenRaft.warship, true, 'visible enemy war rafts carry warship flag');
  const ownedTile = fogView.tiles.find((t) => t && t.own === 0);
  assert.equal(ownedTile.owner, 0, 'explored claimed tile includes owner for border/trail rendering');

  const { terrainMesh, cities, clouds } = buildBoardMeshes(fogView);
  assert.ok(countVerts(terrainMesh) > 100);
  assert.ok(cities.length >= 1);
  assert.ok(clouds.size > 0);
  assert.ok(countVerts(buildCloudPuff(5)) > 20);
  const chunk = buildChunkMeshes(fogView, 0, 0);
  assert.ok(countVerts(chunk.solidMesh) > 20);

  const owned = fogView.tiles.findIndex((t) => t && t.own === 0 && t.m === undefined && t.t === 'field' && !t.res && !t.b);
  assert.ok(owned >= 0, 'seed 11 ants capital has at least one empty field');
  fogView.players[0].techs.push('garden');
  assert.equal(canBuild(fogView, owned % s.size, Math.floor(owned / s.size), 'garden'), true);
  assert.ok(income(fogView, 0) >= 1);
  assert.ok(unitCap(fogView, 0) >= 2);
});

test('ranged fog attack reveals attacker tile to victim while scrubEvent strips unseen attacker and link coordinates', () => {
  const s = newGame({ seed: 7, tribes: ['ants', 'bombardiers', 'sticks'], size: 11 });
  s.players[0].seen.fill(0);
  s.players[1].seen.fill(0);
  s.players[2].seen.fill(0);

  // Attacker (1) sees (5,5); Victim (0) & third party (2) see (5,5) but NOT attacker's origin (3,5)
  s.players[0].seen[5 * s.size + 5] = 1;
  s.players[1].seen[5 * s.size + 5] = 1;
  s.players[2].seen[5 * s.size + 5] = 1;
  const victim = put(s, 0, 5, 5, 'shield');
  const attacker = put(s, 1, 3, 5, 'spitter'); // range 2 from unseen (3,5)
  s.up = 1;

  const [ev] = apply(s, 1, { k: 'attack', id: attacker.id, x: victim.x, y: victim.y });
  assert.equal(s.players[0].seen[5 * s.size + 3], 1, 'attacking out of fog reveals attacker origin to victim');

  // Observer 2 saw (5,5) get hit from unseen (3,5): scrubEvent must strip fx, fy, id, type, and mask p
  assert.equal(sawEvent(s, 2, ev), true);
  const scrubbedAttack = scrubEvent(s, 2, ev);
  assert.equal(scrubbedAttack.fx, undefined);
  assert.equal(scrubbedAttack.fy, undefined);
  assert.equal(scrubbedAttack.id, undefined);
  assert.equal(scrubbedAttack.type, undefined);
  assert.equal(scrubbedAttack.p, -1);
  assert.equal(scrubbedAttack.fromFog, true);

  // Link event: observer sees mound (5,5) but NOT rival capital (2,2)
  const linkEv = { k: 'link', p: 1, x: 5, y: 5, cx: 2, cy: 2 };
  const scrubbedLink = scrubEvent(s, 2, linkEv);
  assert.equal(scrubbedLink.x, 5);
  assert.equal(scrubbedLink.cx, undefined);
  assert.equal(scrubbedLink.cy, undefined);
});

test('homeland ownership, dynamic siege/scout links, War Raft forecast, CPU water scout, did splash scrub, and idempotent Barn XP', async (t) => {
  // 1. Guaranteed Turn-1 homeland tiles always start owned across all 4 tribes
  const sAll = newGame({ seed: 13, tribes: ['ants', 'ironclads', 'sticks', 'bombardiers'], size: 15 });
  for (let p = 0; p < 4; p++) {
    const cap = sAll.mounds.find((m) => m.cap === p);
    const tA = sAll.tiles[(cap.y + 1) * sAll.size + cap.x + 1];
    const tB = sAll.tiles[(cap.y + 1) * sAll.size + cap.x - 1];
    assert.equal(tA.own, p, `tribe ${p} homeland resource tile owned on turn 1`);
    assert.equal(tB.own, p, `tribe ${p} homeland bare tile owned on turn 1`);
  }

  // 2. Dynamic links: scouting last water tile awards +1 link; siege breaks connected; clearing siege restores without double-pop
  const lg = newGame({ seed: 7, tribes: ['ants', 'ironclads'], size: 11 });
  lg.players[0].seen.fill(1);
  lg.players[1].seen.fill(1);
  lg.units = [];
  const c0 = lg.mounds[0];
  const m2 = { x: c0.x, y: c0.y + 4, owner: 0, level: 1, pop: 0, cap: -1 };
  const m2Idx = lg.mounds.length; lg.mounds.push(m2);
  lg.tiles[m2.y * lg.size + m2.x] = { t: 'field', m: m2Idx, own: m2Idx };
  lg.tiles[(c0.y + 1) * lg.size + c0.x] = { t: 'water', own: 0, b: 'port' };
  lg.tiles[(c0.y + 2) * lg.size + c0.x] = { t: 'water' };
  lg.tiles[(c0.y + 3) * lg.size + c0.x] = { t: 'water', own: m2Idx, b: 'port' };
  lg.tiles[(c0.y + 1) * lg.size + c0.x + 1] = { t: 'field' };
  lg.tiles[(c0.y + 2) * lg.size + c0.x + 1] = { t: 'field' };
  lg.tiles[c0.y * lg.size + c0.x + 1] = { t: 'field' };
  lg.players[0].seen[(c0.y + 2) * lg.size + c0.x] = 0; // hide the bridge water tile
  const seaScout = put(lg, 0, c0.x + 1, c0.y + 1, 'scout');
  const popBeforeLink = m2.pop;
  const moveEvs = apply(lg, 0, { k: 'move', id: seaScout.id, x: c0.x + 1, y: c0.y + 2 });
  assert.ok(moveEvs.some((e) => e.k === 'link' && e.x === m2.x && e.y === m2.y), 'scouting water between two docks triggers link');
  assert.equal(m2.linked, true);
  assert.equal(m2.connected, true);
  assert.equal(m2.pop, popBeforeLink + 1);

  pass(lg);
  const sieger = put(lg, 1, c0.x + 1, c0.y);
  apply(lg, 1, { k: 'move', id: sieger.id, x: c0.x, y: c0.y });
  assert.equal(m2.connected, undefined, 'besieging capital clears connected flag on linked mounds');
  pass(lg);
  const rescuer = put(lg, 0, c0.x, c0.y + 1, 'bomber');
  sieger.hp = 1;
  apply(lg, 0, { k: 'attack', id: rescuer.id, x: c0.x, y: c0.y });
  assert.equal(m2.connected, true, 'lifting siege restores connected flag');
  assert.equal(m2.pop, popBeforeLink + 1, 'first-link population is not paid twice');

  // 3. War Raft forecast on viewFor matches server strike()
  const wf = newGame({ seed: 11, tribes: ['ants', 'sticks'], size: 11 });
  wf.players[1].techs.push('warship');
  wf.tiles.forEach((tile) => { tile.t = 'water'; });
  const myShip = put(wf, 0, 4, 4); myShip.raft = true;
  const enemyWarRaft = put(wf, 1, 5, 4); enemyWarRaft.raft = true;
  wf.players[0].seen[4 * wf.size + 4] = 1;
  wf.players[0].seen[4 * wf.size + 5] = 1;
  const fogView = viewFor(wf, 0);
  const visMyShip = fogView.units.find((u) => u.id === myShip.id);
  const visEnemyShip = fogView.units.find((u) => u.id === enemyWarRaft.id);
  assert.deepEqual(strike(fogView, visMyShip, visEnemyShip), strike(wf, myShip, enemyWarRaft), 'client War Raft forecast matches server');

  // 4. CPU Scout uses a friendly dock to explore fog across water
  const ws = newGame({ seed: 7, tribes: ['ants', 'ironclads'], size: 11 });
  ws.units = [];
  ws.players[0].techs.push('fish', 'raft', 'scout');
  ws.players[0].seen.fill(1);
  ws.players[0].seen[0 * ws.size + 9] = 0; // unexplored corner across ocean
  ws.players[0].seen[0 * ws.size + 10] = 0;
  ws.tiles.forEach((tile, idx) => {
    const x = idx % ws.size, y = Math.floor(idx / ws.size);
    if (y === 0 && x >= 5) ws.tiles[idx] = { t: 'water' };
    else if (tile.m === undefined) ws.tiles[idx] = { t: 'field', ...(tile.own !== undefined ? { own: tile.own } : {}) };
  });
  ws.tiles[0 * ws.size + 5] = { t: 'water', own: 0, b: 'port' };
  const sc = put(ws, 0, 4, 0, 'scout');
  playTurn(ws, 0);
  assert.ok(sc.x >= 5 && sc.raft, 'CPU Scout embarks at friendly dock toward fog across water');

  // 5. HTTP /act Bomber did scrubs unseen splash + Barn grantXp receipt & reconcileXp prevent double-pay
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'colonia-fix-'));
  const app = createApp({ dataDir, env: { ...process.env, COLONIA_TICK_MS: '0', BICHOS_TICK_MS: '0', SLACK_BOT_TOKEN: '' } });
  const server = await new Promise((r) => { const srv = app.app.listen(0, () => r(srv)); });
  t.after(async () => { app.shutdown?.(); server.closeAllConnections?.(); await new Promise((r) => server.close(r)); fs.rmSync(dataDir, { recursive: true, force: true }); });
  const base = `http://127.0.0.1:${server.address().port}/api`, anon = client(base);
  const mk = async (name) => { const r = await anon.post('/players', { name }); return { ...r.body, api: client(base, r.body.token) }; };
  const ty = await mk('Tyler');
  app.service.barn.adopt(ty.id, { wildId: 'w-rec-1', battleId: 'b-rec-1', species: 'manticora', level: 3 });

  const bornAt = app.service.barn.bugs(ty.id)[0].bornAt;
  const g1 = app.service.barn.grantXp(ty.id, bornAt, 30, 'colonia:REC1');
  const g2 = app.service.barn.grantXp(ty.id, bornAt, 30, 'colonia:REC1');
  assert.equal(g2.repeat, true, 'duplicate Barn receiptId returns repeat');
  assert.equal(app.service.barn.bugs(ty.id)[0].xp, g1.levelAfter ? app.service.barn.bugs(ty.id)[0].xp : 30);
  const xpAfterFirst = app.service.barn.bugs(ty.id)[0].xp;

  const gameRes = (await ty.api.post('/colonia/tables', { mode: 'cpu', win: 'might', size: 'small' })).body;
  const tbl = app.colonia.doc.tables[gameRes.code];
  tbl.state.units = [];
  tbl.state.players[0].seen.fill(0);
  tbl.state.players[0].seen[5 * tbl.state.size + 5] = 1;
  tbl.state.players[0].seen[5 * tbl.state.size + 8] = 1;
  const bom = put(tbl.state, 0, 5, 5, 'bomber');
  put(tbl.state, 1, 8, 5, 'grunt'); // visible target
  put(tbl.state, 1, 9, 5, 'grunt'); // adjacent hidden in fog!
  const actRes = (await ty.api.post(`/colonia/tables/${gameRes.code}/act`, { k: 'attack', id: bom.id, x: 8, y: 5 })).body;
  assert.equal(actRes.did[0].splash, undefined, 'unseen Bomber splash target is scrubbed from attacker did response');

  // Pending payout reconciliation
  tbl.status = 'over';
  tbl.result = { winner: 0, reason: 'conquest', xpPending: { pid: ty.id, bornAt, name: 'Manti', sp: 'manticora', kind: 'cpu', day: app.colonia.dayKey ? app.colonia.dayKey() : '2026-12-06' } };
  app.colonia.reconcileXp();
  app.colonia.reconcileXp();
  assert.equal(tbl.result.xpPending, undefined);
  assert.equal(tbl.result.xp.xp, 30);
  assert.equal(app.service.barn.bugs(ty.id)[0].xp, xpAfterFirst + 30, 'reconcileXp settles stranded xpPending exactly once');
});

test('3D selection frames, elevation-aware markers, city growth tiers, and map rotation helpers', () => {
  const countVerts = (obj) => {
    let n = 0;
    obj.traverse((o) => {
      if (o.isMesh && o.geometry) n += o.geometry.getAttribute('position').count;
    });
    return n;
  };

  const fullFrame = buildTileFrameGeometry();
  const cornerFrame = buildTileFrameGeometry({ cornerLen: 0.22 });
  assert.ok(fullFrame.getAttribute('position').count > 0);
  assert.ok(cornerFrame.getAttribute('position').count > 0);
  fullFrame.computeBoundingBox();
  assert.ok(fullFrame.boundingBox.max.x > 0.48 && fullFrame.boundingBox.min.x < -0.48, 'frame wraps around full 1x1 tile');

  assert.equal(tileFrameY({ t: 'rock' }), 0.012, 'mountain selection frame wraps ground perimeter, never lifted above summit');
  assert.ok(tileFrameY({ t: 'water' }) < 0);

  const rockMk = markerTransform({ t: 'rock' }, null, 12);
  assert.ok(rockMk.oy > mountainHeight(12, false), 'mountain move bullseye perches above summit');
  const moundMk = markerTransform({ t: 'field', m: 0 }, { x: 2, y: 2, wall: true }, 0);
  assert.ok(moundMk.ox > 0 && moundMk.oz > 0 && moundMk.oy > 0.1, 'mound move bullseye sits on front courtyard');
  assert.ok(markerTransform({ t: 'water', b: 'port' }).oy > 0, 'dock marker sits above water');
  assert.ok(markerTransform({ t: 'field', ruin: true }).oy > 0.25, 'ruin marker clears ruin lintel');
  assert.ok(markerTransform({ t: 'field', b: 'kiln' }).oy > 0.3, 'kiln marker clears kiln chimney');

  let prevVerts = 0;
  for (let level = 1; level <= 5; level++) {
    const verts = countVerts(buildCityGroup({ x: 2, y: 2, level }, 'ants', 0));
    assert.ok(verts > prevVerts, `Lv.${level} city has visibly more geometry than Lv.${level - 1}`);
    prevVerts = verts;
  }

  // Camera pan & keyboard rotation math across 4 quadrants
  const [px0, pz0] = cameraPanDelta(10, 0, 4, 800, DEFAULT_YAW);
  assert.ok(px0 < 0 && pz0 > 0, 'default 45° pan matches original screen-right vector');
  const [px2, pz2] = cameraPanDelta(10, 0, 4, 800, DEFAULT_YAW + Math.PI);
  assert.ok(Math.abs(px2 + px0) < 1e-9 && Math.abs(pz2 + pz0) < 1e-9, '180° rotation inverts pan delta');
  const [px1, pz1] = cameraPanDelta(10, 0, 4, 800, DEFAULT_YAW + Math.PI / 2);
  assert.ok(Math.abs(px1 * px0 + pz1 * pz0) < 1e-9, '90° rotation rotates pan delta orthogonally');

  assert.deepEqual(screenDirToGridDelta('ArrowRight', DEFAULT_YAW), [1, 0]);
  assert.deepEqual(screenDirToGridDelta('ArrowRight', DEFAULT_YAW + Math.PI / 2), [0, 1]);
  assert.deepEqual(screenDirToGridDelta('ArrowRight', DEFAULT_YAW + Math.PI), [-1, 0]);
  assert.deepEqual(screenDirToGridDelta('ArrowRight', DEFAULT_YAW - Math.PI / 2), [0, -1]);
  assert.deepEqual(screenDirToGridDelta('w', DEFAULT_YAW + Math.PI), [0, 1]);
});

test('descriptions module and mound level-up grew flag produce accurate gameplay copy', () => {
  const s = newGame({ seed: 11, tribes: ['ants', 'ironclads'], size: 11 });
  s.players[0].sugar = 50;
  const cap = s.mounds[0];
  const seats = [{ name: 'Tyler' }, { name: 'Bot' }];

  const crumbIdx = s.tiles.findIndex((t, i) => t && t.own === 0 && t.res === 'crumb');
  assert.ok(crumbIdx >= 0);
  const cx = crumbIdx % s.size;
  const cy = Math.floor(crumbIdx / s.size);

  const gBefore = describeGatherCard(s, 0, cx, cy);
  assert.equal(gBefore.title, 'Gather Crumbs');
  assert.equal(gBefore.growsTo, null, 'first crumb puts 1/2 food');
  const [ev1] = apply(s, 0, { k: 'gather', x: cx, y: cy });
  assert.equal(ev1.grew, undefined);

  // Second crumb on capital land should trigger Lv.2 upgrade and set grew: true
  const crumb2 = s.tiles.findIndex((t) => t && t.own === 0 && t.res === 'crumb');
  assert.ok(crumb2 >= 0);
  const c2x = crumb2 % s.size;
  const c2y = Math.floor(crumb2 / s.size);
  const gLevel = describeGatherCard(s, 0, c2x, c2y);
  assert.equal(gLevel.growsTo, 2, 'predicts Lv.2 upgrade before clicking');
  const [ev2] = apply(s, 0, { k: 'gather', x: c2x, y: c2y });
  assert.equal(ev2.grew, true, 'gather event marks grew when mound levels up');
  assert.equal(cap.level, 2);

  // Live build description (Temple / Hostel) and discount tag (STEEZE roaming -30%)
  const emptyFields = s.tiles.map((t, i) => ({ t, x: i % s.size, y: Math.floor(i / s.size) }))
    .filter(({ t }) => t && t.own === 0 && t.m === undefined && t.t === 'field' && !t.res && !t.b);
  assert.ok(emptyFields.length >= 1);
  const bf = emptyFields[0];
  s.players[0].techs.push('garden');
  const bCard = describeBuildCard(s, 0, bf.x, bf.y, 'garden');
  assert.ok(bCard.lines.some((l) => l.includes('+2')));

  const uFull = describeUnitCard(s, 0, 'grunt', unitCap(s, 0));
  assert.ok(uFull.disabledWhy.includes('Army full'));
  const pickPush = describePickChoice('giant', { name: 'Barnaby' }, true);
  assert.equal(pickPush.disabledWhy, '');
  assert.ok(pickPush.lines.some((l) => l.includes('Pushes')));
  assert.ok(pickPush.lines.some((l) => l.includes('Barnaby')));

  const rCard = describeRoadCard(s, 0);
  assert.ok(rCard.statsLine.includes('step'));
  const stGame = newGame({ seed: 7, tribes: ['steeze', 'ants'] });
  const tNode = describeTechNode(stGame, 0, 'scout');
  assert.ok(tNode.statsLine.includes('30%'), 'STEEZE retains -30% Roaming discount');

  // Combat modifiers & tile hover
  cap.wall = true;
  const defender = put(s, 0, cap.x, cap.y, 'shield');
  const attacker = put(s, 1, cap.x + 1, cap.y, 'stinger');
  const mods = combatModifiers(s, attacker, defender);
  assert.ok(mods.includes('Wall 3× Def'));

  const v0 = viewFor(s, 0);
  const hover = describeTileHover(v0, seats, 0, cap.x, cap.y, { mineUnit: s.units[0], moves: [], hits: [] });
  assert.ok(hover.badges.includes('Walled'));
  assert.ok(hover.badges.includes('Reward ready!'));
  assert.ok(describeHudStat('score', v0, seats, 0).lines.length >= 2);
  assert.ok(describeHudStat('sugar', v0, seats, 0).title.includes('Sugar'));
  assert.ok(describeHudStat('turn', v0, seats, 0).title.includes('Turn'));
  assert.ok(describeHudStat('army', v0, seats, 0).title.includes('Army Cap'));
});

test('roads connect diagonally and orthogonally up to cities, and aphids vs woods read distinctly', () => {
  const s = newGame({ seed: 19, tribes: ['sticks', 'ants'], size: 11 });
  // Mound at (2, 2); place roads both orthogonally (3, 2) and diagonally (3, 3)
  s.tiles[2 * s.size + 3] = { t: 'field', own: 0, road: true, c: 'sticks' };
  s.tiles[3 * s.size + 3] = { t: 'field', own: 0, road: true, c: 'sticks' };
  const moundLinks = roadLinksFor(s, 2, 2);
  const diagLinks = roadLinksFor(s, 3, 3);
  assert.ok(moundLinks.some(([dx, dz]) => dx === 1 && dz === 0), 'mound connects orthogonally to road');
  assert.ok(moundLinks.some(([dx, dz]) => dx === 1 && dz === 1), 'mound connects diagonally to road even when orthogonal road exists');
  assert.ok(diagLinks.some(([dx, dz]) => dx === -1 && dz === -1), 'diagonal road reaches back to mound');

  // Two diagonal plain roads link when no orthogonal bridge exists, while L-bend plain roads do not crisscross
  const mini = {
    size: 6,
    mounds: [],
    tiles: Array.from({ length: 36 }, () => ({ t: 'field', c: 'ants' })),
  };
  mini.tiles[1 * 6 + 1].road = true;
  mini.tiles[2 * 6 + 2].road = true;
  assert.ok(roadLinksFor(mini, 1, 1).some(([dx, dz]) => dx === 1 && dz === 1), 'diagonal trail links across corner');
  mini.tiles[1 * 6 + 2].road = true;
  assert.equal(roadLinksFor(mini, 1, 1).some(([dx, dz]) => dx === 1 && dz === 1), false, 'L-bend plain roads avoid redundant diagonal cross');

  // Chunk boundary signature includes diagonal neighbor (3,3) -> (4,4)
  const sigBefore = chunkSignature(mini, 0, 0);
  mini.tiles[4 * 6 + 4].road = true;
  const sigAfter = chunkSignature(mini, 0, 0);
  assert.notEqual(sigAfter, sigBefore, 'diagonal neighbor road across chunk seam invalidates chunk signature');

  // Stick Cult capital starts with aphid woods at (3,3) and empty woods at (1,3)
  const stickGame = newGame({ seed: 7, tribes: ['sticks', 'ants'], size: 11 });
  const aphidHover = describeTileHover(stickGame, [{ name: 'Sticks' }, { name: 'Ants' }], 0, 3, 3);
  const woodsHover = describeTileHover(stickGame, [{ name: 'Sticks' }, { name: 'Ants' }], 0, 1, 3);
  assert.equal(aphidHover.title, 'Wild Aphids (Woods)');
  assert.equal(woodsHover.title, 'Empty Woods');
  assert.ok(aphidHover.details.some((d) => d.includes('Golden honeydew')));
  assert.ok(woodsHover.details.some((d) => d.includes('no aphids')));

  // Distinct 3D geometry builds cleanly for diagonal roads + aphid woods vs plain woods
  const chunkWithAphids = buildChunkMeshes(stickGame, 0, 0);
  const aphidVerts = chunkWithAphids.solidMesh.geometry.getAttribute('position').count;
  assert.ok(aphidVerts > 100);
  stickGame.tiles[3 * stickGame.size + 3].road = true;
  const chunkWithRoad = buildChunkMeshes(stickGame, 0, 0);
  assert.ok(chunkWithRoad.solidMesh.geometry.getAttribute('position').count > aphidVerts);
});

test('all 20 colonies: schema, cast in BY_ID, colors, 3D climates, buildings, and figurines', () => {
  const ids = Object.keys(TRIBES);
  assert.equal(ids.length, 20);
  assert.equal(ids.filter((id) => !TRIBES[id].special).length, 16, '16 regular colonies');
  assert.equal(ids.filter((id) => TRIBES[id].special).length, 4, '4 special colonies');

  const unitKeys = Object.keys(UNITS);
  for (const id of ids) {
    const T = TRIBES[id];
    assert.match(T.color, /^#[0-9a-f]{6}$/i, `${id} has hex color`);
    assert.ok(UNITS[T.start || 'grunt'], `${id} has valid starting unit`);
    assert.ok((T.sugar ?? 5) > 0, `${id} has starting sugar`);
    assert.equal(T.unique?.hp, undefined, `${id} unique bug never overrides hp`);
    for (const uk of unitKeys) {
      const sp = T.cast?.[uk];
      assert.ok(sp && BY_ID[sp], `${id}.cast.${uk} (${sp}) exists in Barn BY_ID`);
    }
    assert.ok(CLIMATE_3D[id], `${id} has CLIMATE_3D`);
    assert.ok(CAP_NAMES[id]?.length >= 3, `${id} has CAP_NAMES`);
    assert.ok(TOWN_NAMES[id]?.length >= 3, `${id} has TOWN_NAMES`);
    assert.ok(TRIBE_LOOK[id], `${id} has TRIBE_LOOK`);

    const g1 = buildUnitGroup({ type: T.start || 'grunt', tribe: id, owner: null });
    assert.ok(g1.children.length > 0, `${id} picker figurine builds with colony color`);
    const c1 = buildCityGroup({ x: 2, y: 2, level: 2 }, id, 0);
    assert.ok(c1.children.length > 0, `${id} city builds`);
  }

  for (const bKey of Object.keys(BUILD)) {
    const parts = [];
    addBuildingMeshParts(parts, bKey, 0, 0, 0, 7);
    assert.ok(parts.length > 0, `building ${bKey} has 3D geometry`);
  }
});

test('16 regular colonies (Polytopia archetypes + STEEZE anomaly) and mirror-color carapaces', () => {
  // Mirror-match color assignment & altColor carapace tinting
  const mColors = assignPlayerColors(['ants', 'ants', 'ants', 'ants']);
  assert.equal(new Set(mColors.map((c) => c.color)).size, 4, '4-way mirror match gives 4 distinct colors');
  assert.equal(mColors[0].altColor, false);
  assert.equal(mColors[1].altColor, true);

  const gNatural = buildUnitGroup({ type: 'grunt', tribe: 'ants', owner: 0, color: mColors[0].color, altColor: false });
  const gMirror = buildUnitGroup({ type: 'grunt', tribe: 'ants', owner: 1, color: mColors[1].color, altColor: true });
  const pos0 = gNatural.children[0].geometry.getAttribute('position');
  const pos1 = gMirror.children[0].geometry.getAttribute('position');
  const col0 = gNatural.children[0].geometry.getAttribute('color');
  const col1 = gMirror.children[0].geometry.getAttribute('color');
  assert.equal(pos0.count, pos1.count, 'mirror tint preserves exact vertex count & geometry bounds');
  let diffVerts = 0;
  for (let i = 0; i < col0.count; i++) {
    if (Math.abs(col0.getX(i) - col1.getX(i)) > 0.05 || Math.abs(col0.getY(i) - col1.getY(i)) > 0.05 || Math.abs(col0.getZ(i) - col1.getZ(i)) > 0.05) diffVerts++;
  }
  assert.ok(diffVerts > 50, 'mirror altColor distinctly repaints the 3D bug carapace');

  // Polytopia-style starting archetypes across the 15 simplified regular colonies
  {
    const w = newGame({ seed: 7, tribes: ['weevils', 'picasso'] });
    assert.deepEqual(w.players[0].techs, ['forage', 'garden']);
    assert.equal(w.players[0].sugar, 4);
    // Picasso Assembly: Lv.2 capital from turn 1 (+3 income, 3 army cap), no tech
    assert.deepEqual(w.players[1].techs, []);
    assert.equal(w.players[1].sugar, 4);
    assert.equal(w.mounds[1].level, 2);
    assert.equal(income(w, 1), 3);
    assert.equal(unitCap(w, 1), 3);
  }
  {
    const a = newGame({ seed: 7, tribes: ['lanterns', 'lacewings'] });
    assert.deepEqual(a.players[0].techs, ['scout']);
    assert.equal(a.units[0].type, 'scout');
    assert.equal(a.players[0].sugar, 7);
    assert.deepEqual(a.players[1].techs, ['scout', 'wings']);
    assert.equal(a.units[1].type, 'hopper');
    assert.equal(a.players[1].sugar, 6);
  }
  {
    const b = newGame({ seed: 7, tribes: ['bertholdia', 'longhorns'] });
    assert.deepEqual(b.players[0].techs, ['climb', 'quarry']);
    assert.deepEqual(b.players[1].techs, ['climb', 'quarry', 'smithery']);
    assert.equal(b.units[1].type, 'borer');
    assert.equal(b.players[1].sugar, 6);
  }
  {
    const c = newGame({ seed: 7, tribes: ['cleanup', 'globeheads', 'cicadas', 'caddis'] });
    assert.deepEqual(c.players[0].techs, ['ranch']);
    assert.deepEqual(c.players[1].techs, ['climb', 'meditation']);
    assert.deepEqual(c.players[2].techs, ['scout', 'trail']);
    assert.deepEqual(c.players[3].techs, ['climb']);
  }

  // STEEZE keeps ALL of its signature abilities: 9 sugar, full map seen turn 1, 1-sugar Steeze, builds nothing, roaming -30%
  {
    const s = newGame({ seed: 7, tribes: ['steeze', 'ants'] });
    assert.equal(s.players[0].sugar, 9);
    assert.equal(s.players[0].seen.filter(Boolean).length, s.size * s.size, 'sees whole map turn 1');
    assert.equal(unitCost(s, 0, 'grunt'), 1);
    assert.equal(RName(s, 0, 'grunt'), 'Steeze');
    assert.equal(unitOf('steeze', 'nurse').name, 'Nurse Hikari');
    assert.equal(unitOf('steeze', 'bomber').name, '$600 Driver');
    assert.equal(unitOf('steeze', 'reaper').name, 'Cold-Plunge Shoes');
    assert.equal(unitOf('steeze', 'giant').name, 'Catalogue STEEZE');
    assert.equal(canUse(s, 0, 'garden'), false);
    assert.ok(techCost(s, 0, 'wings') < techCost(s, 1, 'wings'), 'STEEZE keeps roaming branch discount');
    assert.throws(() => apply(s, 0, { k: 'build', what: 'garden', x: 1, y: 2 }), RuleError);

    // Nurse Hikari mends adjacent STEEZE allies +5 HP on endTurn (vs +3 HP for other colonies)
    const cap = s.mounds[0];
    const nurse = put(s, 0, cap.x, cap.y + 1, 'nurse');
    const hurt = put(s, 0, cap.x + 1, cap.y, 'grunt');
    hurt.hp = 3;
    hurt.moved = hurt.acted = true; // disable idle Rest heal so only mend applies
    nurse.moved = nurse.acted = true;
    apply(s, 0, { k: 'end' });
    assert.equal(hurt.hp, 8, 'Nurse Hikari heals adjacent STEEZE unit +5 HP');

    // STEEZE descriptions & picks reflect Bachelor Party / Bug Center / Barn lore
    const nurseCard = describeUnitCard(s, 0, 'nurse', 1);
    assert.equal(nurseCard.title, 'Nurse Hikari');
    assert.ok(nurseCard.flavor.includes('patched up'));
    s.tiles[cap.y * s.size + cap.x + 1] = { t: 'field', res: 'crumb', c: 'steeze', own: 0 };
    assert.equal(describeGatherCard(s, 0, cap.x + 1, cap.y).title, 'Order Chicken Fingers');
    assert.equal(describePickChoice('shop', null, false, 'steeze').title, 'Pro Shop');
    assert.equal(describePickChoice('borders', null, false, 'steeze').title, 'Claim Stall 4');
    assert.equal(describePickChoice('wall', null, false, 'steeze').title, 'Unpacked Golf Bag');
    assert.equal(describePickChoice('grow', null, false, 'steeze').title, 'Chicken Fingers');
    assert.equal(CLIMATE_3D.steeze.grassA, 0x2d7a47);
    assert.ok(CAP_NAMES.steeze.includes('18th Green'));
    const steezeNurseGeo = buildUnitGroup({ type: 'nurse', tribe: 'steeze', owner: 0 });
    assert.ok(steezeNurseGeo.children[0].geometry.attributes.position.count > 0);
  }
});

function RName(s, p, type) {
  return TRIBES[s.players[p].tribe].unique?.type === type ? TRIBES[s.players[p].tribe].unique.name : UNITS[type].name;
}

test('4 special colonies: Skater Fleet, Louse Delegation, The Clearing, and Glowworm Grotto', () => {
  // 1. Skater Fleet: walks 2 on water without rafts, cannot climb rocks or research climb/raft/warship, Buoy links
  {
    const s = newGame({ seed: 7, tribes: ['skaters', 'ants'], size: 11 });
    assert.equal(statsOf(s, s.units[0]).move, 2, 'Skimmer toned to Move 2');
    assert.equal(canResearch(s, 0, 'climb'), false);
    assert.equal(canResearch(s, 0, 'raft'), false);
    assert.equal(canUse(s, 0, 'port'), false);
    assert.throws(() => apply(s, 0, { k: 'research', tech: 'climb' }), RuleError);
    s.players[0].seen.fill(1);
    const cap = s.mounds[0];
    s.tiles[cap.y * s.size + (cap.x + 1)] = { t: 'water', own: 0 };
    s.tiles[cap.y * s.size + (cap.x + 2)] = { t: 'water' };
    s.tiles[cap.y * s.size + (cap.x + 3)] = { t: 'rock' };
    const u = s.units[0];
    const moves = reachable(s, u);
    assert.ok(moves.some((m) => m.x === cap.x + 2 && m.y === cap.y), 'skates across water without a dock');
    assert.ok(!moves.some((m) => m.x === cap.x + 3 && m.y === cap.y), 'cannot climb rocks');
    apply(s, 0, { k: 'move', id: u.id, x: cap.x + 2, y: cap.y });
    assert.equal(u.raft, undefined, 'never boards a raft');
    const foe = put(s, 1, cap.x + 1, cap.y); foe.hp = 1;
    const [atk] = apply(s, 0, { k: 'attack', id: u.id, x: cap.x + 1, y: cap.y });
    assert.equal(atk.took, true, 'melee kill takes water tile');
  }

  // 2. Louse Delegation: starts with Wings & 6 sugar, no gather, no food build, Hostel +2 cap, +1 sugar on hit, +2 food to nearest mound on kill
  {
    const s = newGame({ seed: 7, tribes: ['lice', 'ants'], size: 11 });
    assert.deepEqual(s.players[0].techs, ['scout', 'wings']);
    assert.equal(s.players[0].sugar, 6);
    assert.equal(canGather(s, 0), false);
    assert.equal(canUse(s, 0, 'garden'), false);
    assert.equal(canResearch(s, 0, 'compost'), false);
    const crumb = s.tiles.findIndex((t) => t.res === 'crumb' && t.own === 0);
    assert.throws(() => apply(s, 0, { k: 'gather', x: crumb % s.size, y: Math.floor(crumb / s.size) }), RuleError);
    const cap = s.mounds[0], capBefore = unitCap(s, 0);
    s.tiles[cap.y * s.size + (cap.x - 1)] = { t: 'field', own: 0 };
    apply(s, 0, { k: 'build', what: 'hostel', x: cap.x - 1, y: cap.y });
    assert.equal(unitCap(s, 0), capBefore + 2);
    const sugarBefore = s.players[0].sugar, lvlBefore = cap.level;
    const foe = put(s, 1, cap.x + 1, cap.y); foe.hp = 1;
    const [ev] = apply(s, 0, { k: 'attack', id: s.units[0].id, x: foe.x, y: foe.y });
    assert.equal(s.players[0].sugar, sugarBefore + 1);
    assert.equal(ev.parasiteSugar, 1);
    assert.equal(ev.fedMound.pop, 2);
    assert.equal(cap.level, lvlBefore + 1, '+2 food levels Lv.1 mound immediately');
  }

  // 3. The Clearing: ending turn on woods or bare rock clears it to field, updates chunkSignature, feeds Larder
  {
    const s = newGame({ seed: 7, tribes: ['clearing', 'ants'], size: 11 });
    const cap = s.mounds[0];
    const tx = cap.x + 1, ty = cap.y;
    s.tiles[ty * s.size + tx] = { t: 'forest', res: 'aphid', own: 0, c: 'clearing' };
    s.tiles[(cap.y - 1) * s.size + cap.x] = { t: 'field', own: 0, c: 'clearing' };
    s.tiles[(cap.y - 1) * s.size + (cap.x - 1)] = { t: 'rock', own: 0, c: 'clearing' };
    const sigBefore = chunkSignature(s, 0, 0);
    const u = s.units[0]; u.x = tx; u.y = ty;
    const evs = apply(s, 0, { k: 'end' });
    assert.equal(s.tiles[ty * s.size + tx].t, 'field');
    assert.equal(s.tiles[ty * s.size + tx].cleared, true);
    assert.notEqual(chunkSignature(s, 0, 0), sigBefore, 'clearing forest to field invalidates 3D chunkSignature');
    assert.ok(evs.some((e) => e.k === 'clear' && e.x === tx && e.y === ty));
    s.up = 0; s.players[0].sugar = 20;
    const [lEv] = apply(s, 0, { k: 'build', what: 'larder', x: cap.x, y: cap.y - 1 });
    assert.equal(lEv.pop, 1, 'Larder counts cleared tile beside it');
    const u2 = put(s, 0, cap.x - 1, cap.y - 1);
    const lvlBefore = cap.level, popBefore = cap.pop;
    apply(s, 0, { k: 'end' });
    assert.equal(s.tiles[(cap.y - 1) * s.size + (cap.x - 1)].t, 'field');
    assert.equal(cap.level, lvlBefore + 1, 'newly cleared tile beside Larder feeds and levels up mound');
    assert.equal(cap.pop, 0);
    assert.ok(popBefore === 1 && u2);
  }

  // 4. Glowworm Grotto: hidden >2 tiles from enemy units & mounds, visible <=2, Snare stops movement
  {
    const s = newGame({ seed: 7, tribes: ['grotto', 'sticks'], size: 15 });
    s.players[0].seen.fill(1);
    s.players[1].seen.fill(1);
    s.tiles.forEach((t, i) => { if (t.m === undefined) s.tiles[i] = { t: 'field', ...(t.own !== undefined ? { own: t.own } : {}) }; });
    s.units = [];
    const gw = put(s, 0, 7, 7, 'spitter'); // >2 tiles from Sticks capital at (12,12)
    assert.equal(viewFor(s, 1).units.some((u) => u.id === gw.id), false, 'hidden beyond 2 tiles');
    const bomber = put(s, 1, 10, 7, 'bomber'); // distance 3 from (7,7)
    assert.equal(targets(s, bomber).length, 0, 'cannot target stealthed Glowworm beyond 2 tiles');
    const spotter = put(s, 1, 9, 7, 'grunt'); // distance 2
    assert.equal(viewFor(s, 1).units.some((u) => u.id === gw.id), true, 'visible within 2 tiles');
    assert.equal(targets(s, bomber).length, 1, 'targetable once spotted within 2 tiles');
    s.units.splice(s.units.indexOf(spotter), 1);
    // Moving away from (7,7) to (6,7) while unseen by Sticks does not leak sawEvent
    const [mv] = apply(s, 0, { k: 'move', id: gw.id, x: 6, y: 7 });
    assert.equal(sawEvent(s, 1, mv), false);
    // A fast enemy moving through a stealthed Glowworm stops before the hidden tile and reveals it
    const runner = put(s, 1, 9, 7, 'hopper'); // dist 3 from gw at (6,7)
    s.up = 1;
    assert.ok(reachable(s, runner).some((m) => m.x === 6 && m.y === 7), 'client/server reachable ignores stealthed tile');
    const [bump] = apply(s, 1, { k: 'move', id: runner.id, x: 6, y: 7 });
    assert.equal(Math.max(Math.abs(runner.x - 6), Math.abs(runner.y - 7)), 1, 'stops adjacent to hidden Glowworm');
    assert.deepEqual([bump.x, bump.y], [runner.x, runner.y]);
    assert.equal(viewFor(s, 1).units.some((u) => u.id === gw.id), true, 'bumping reveals the Glowworm');
    s.up = 0;
    // Snare stops Stick Cult hopper even in woods
    s.players[0].sugar = 20;
    const cap0 = s.mounds[0];
    for (const dy of [-1, 1]) {
      s.tiles[(cap0.y + dy) * s.size + cap0.x] = { t: 'water' };
      s.tiles[(cap0.y + dy) * s.size + (cap0.x + 1)] = { t: 'water' };
      s.tiles[(cap0.y + dy) * s.size + (cap0.x + 2)] = { t: 'water' };
    }
    s.tiles[cap0.y * s.size + (cap0.x + 1)] = { t: 'forest', own: 0 };
    const [snEv] = apply(s, 0, { k: 'build', what: 'snare', x: cap0.x + 1, y: cap0.y });
    assert.equal(snEv.pop, 1, 'Snare feeds +1 food');
    s.tiles[cap0.y * s.size + (cap0.x + 2)] = { t: 'forest' };
    s.tiles[cap0.y * s.size + (cap0.x + 3)] = { t: 'forest' };
    const hop = put(s, 1, cap0.x, cap0.y, 'hopper');
    const hopMoves = reachable(s, hop);
    assert.ok(hopMoves.some((m) => m.x === cap0.x + 1 && m.y === cap0.y));
    assert.ok(!hopMoves.some((m) => m.x === cap0.x + 2 && m.y === cap0.y), 'Snare stops enemy hopper');
  }
});

test('CPU colonies across all 20 tribes always finish a game', () => {
  const ids = Object.keys(TRIBES);
  for (let i = 0; i < ids.length; i += 4) {
    const batch = ids.slice(i, i + 4);
    const s = newGame({ seed: 21 + i, tribes: batch, size: 15 });
    for (let n = 0; !s.over && n < s.maxTurns * 4 + 8; n++) playTurn(s, s.up);
    assert.ok(s.over, `CPU game for [${batch.join(', ')}] ends cleanly`);
  }
});

test('3D model overhaul: species chassis, cached unit geometry, 20 bug-architecture mounds, biome trees, and 26 buildings', () => {
  const meshVerts = (obj) => {
    let n = 0;
    obj.traverse((o) => { if (o.isMesh && o.geometry) n += o.geometry.getAttribute('position').count; });
    return n;
  };
  const firstMesh = (obj) => {
    let found = null;
    obj.traverse((o) => { if (!found && o.isMesh) found = o; });
    return found;
  };

  // 1. Every colony x role maps to a real Barn species, builds valid cached geometry
  for (const id of Object.keys(TRIBES)) {
    assert.ok(MOUND_STYLE[id], `${id} has a MOUND_STYLE`);
    for (const type of Object.keys(UNITS)) {
      const sp = speciesOfUnit(id, type);
      assert.ok(BY_ID[sp], `${id}/${type} maps to valid species ${sp}`);
      const a = buildUnitGroup({ type, tribe: id, owner: 0 });
      const b = buildUnitGroup({ type, tribe: id, owner: 0 });
      const mA = firstMesh(a), mB = firstMesh(b);
      assert.equal(mA.geometry.userData?.shared, true, `${id}/${type} geometry marked shared`);
      assert.equal(mA.geometry, mB.geometry, `${id}/${type} reuses cached template geometry`);
    }
    assert.equal(speciesOfUnit(id, 'giant', { sp: 'dryococelus' }), 'dryococelus');
  }

  // 2. Species chassis produce distinct geometry across families on the same role
  const chassisSamples = ['ants', 'weevils', 'sticks', 'globeheads', 'skaters', 'caddis', 'grotto', 'steeze'].map((t) => meshVerts(buildUnitGroup({ type: 'grunt', tribe: t, owner: 0 })));
  assert.ok(new Set(chassisSamples).size >= 6, `expected diverse grunt silhouettes across casts, got [${chassisSamples.join(', ')}]`);

  // 3. All 13 unit roles produce distinct geometry within a tribe
  const roleVerts = Object.keys(UNITS).map((type) => meshVerts(buildUnitGroup({ type, tribe: 'ants', owner: 0 })));
  assert.ok(new Set(roleVerts).size >= 10, `expected distinct role kits across 13 units, got [${roleVerts.join(', ')}]`);

  // 4. All 20 colony mound styles grow monotonically from Lv.1 to Lv.5 and with fortifications
  for (const id of Object.keys(TRIBES)) {
    let prev = 0;
    for (let level = 1; level <= 5; level++) {
      const v = meshVerts(buildCityGroup({ x: 2, y: 2, level }, id, 0));
      assert.ok(v > prev, `${id} mound Lv.${level} (${v}) > Lv.${level - 1} (${prev})`);
      prev = v;
    }
    const walled = meshVerts(buildCityGroup({ x: 2, y: 2, level: 5, wall: true, shop: true, parks: 1 }, id, 0));
    assert.ok(walled > prev, `${id} walled + workshop + monument exceeds Lv.5 base`);
  }

  // 5. All BUILD entries have multi-part diorama meshes with valid elevated markers
  for (const bKey of Object.keys(BUILD)) {
    const parts = [];
    addBuildingMeshParts(parts, bKey, 0, 0, 0, 7);
    assert.ok(parts.length >= 4, `${bKey} diorama has >= 4 parts (got ${parts.length})`);
    const onType = BUILD[bKey].on || 'field';
    const mk = markerTransform({ t: onType, b: bKey }, null, 7);
    assert.ok(mk.oy > 0, `${bKey} on ${onType} keeps positive markerTransform height (${mk.oy})`);
  }
});

test('3D non-clipping, bounds, rock building grounding, and license attribution', () => {
  // 1. Credits file attributes both Polyfork (CC BY 4.0) and Kenney (CC0 1.0)
  const creditsPath = path.join(import.meta.dirname, '..', 'client', 'public', 'credits', 'Colonia-Models-LICENSE.txt');
  assert.ok(fs.existsSync(creditsPath), 'Colonia-Models-LICENSE.txt exists');
  const creditsText = fs.readFileSync(creditsPath, 'utf8');
  assert.ok(creditsText.includes('CC BY 4.0') && creditsText.includes('Polyfork'), 'credits attribute Polyfork CC BY 4.0');
  assert.ok(creditsText.includes('CC0 1.0') && creditsText.includes('Kenney'), 'credits attribute Kenney CC0 1.0');

  const unitStats = (obj) => {
    let r = 0, minY = Infinity, maxY = -Infinity, hasNaN = false;
    obj.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      const pos = o.geometry.getAttribute('position');
      const col = o.geometry.getAttribute('color');
      assert.ok(pos && col && pos.count === col.count && pos.count > 0);
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) hasNaN = true;
        r = Math.max(r, Math.hypot(x, z));
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    });
    return { r, minY, maxY, hasNaN };
  };

  // 2. All 220 unit combinations (+ vet, raft, warship) stay grounded, finite, and within footprint bounds
  for (const id of Object.keys(TRIBES)) {
    for (const type of Object.keys(UNITS)) {
      const s = unitStats(buildUnitGroup({ type, tribe: id, owner: 0 }));
      assert.equal(s.hasNaN, false, `${id}/${type} has finite vertices`);
      assert.ok(s.minY >= -0.01, `${id}/${type} grounded (minY=${s.minY.toFixed(3)})`);
      const maxLim = type === 'giant' ? 0.29 : 0.225;
      assert.ok(s.r <= maxLim, `${id}/${type} compact radial footprint (${s.r.toFixed(3)} <= ${maxLim})`);
      assert.ok(s.maxY <= (type === 'giant' ? 0.9 : 0.66), `${id}/${type} clears HP badge (${s.maxY.toFixed(3)})`);
    }
  }
  const raftStats = unitStats(buildUnitGroup({ type: 'grunt', tribe: 'ants', owner: 0, raft: true, vet: true }));
  assert.ok(raftStats.r <= 0.43, `raft radial bounds <= 0.43 (got ${raftStats.r.toFixed(3)})`);
  const shipStats = unitStats(buildUnitGroup({ type: 'grunt', tribe: 'ants', owner: 1, raft: true, warship: true, vet: true }));
  assert.ok(shipStats.r <= 0.43, `warship radial bounds <= 0.43 (got ${shipStats.r.toFixed(3)})`);

  // 3. Garrisoned units never intersect upper mound geometry at Lv.5 with walls, shop & 3 parks across all 20 colonies
  for (const id of Object.keys(TRIBES)) {
    for (const wall of [false, true]) {
      const m = { x: 2, y: 2, level: 5, wall, shop: true, parks: 3, owner: 0 };
      const city = buildCityGroup(m, id, 0);
      const stand = unitStandTransform({ t: 'field', m: 0 }, m, 0, false);
      const cutY = stand.oy + 0.012;
      const pos = city.children[0].geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        assert.ok(Math.abs(pos.getX(i)) <= 0.49 && Math.abs(pos.getZ(i)) <= 0.49, `${id} city wall=${wall} fits inside 1x1 tile`);
      }
      for (const type of ['grunt', 'spitter', 'scout', 'giant']) {
        const ug = buildUnitGroup({ type, tribe: id, owner: 0 });
        const uPos = ug.children[0].geometry.getAttribute('position');
        let uR = 0, uMaxY = -Infinity;
        for (let i = 0; i < uPos.count; i++) {
          uR = Math.max(uR, Math.hypot(uPos.getX(i), uPos.getZ(i)));
          uMaxY = Math.max(uMaxY, stand.oy + uPos.getY(i));
        }
        for (let t = 0; t < pos.count; t += 3) {
          const ys = [pos.getY(t), pos.getY(t + 1), pos.getY(t + 2)];
          if (Math.max(...ys) <= cutY || Math.min(...ys) > uMaxY) continue;
          const minDist = Math.min(
            Math.hypot(pos.getX(t) - stand.ox, pos.getZ(t) - stand.oz),
            Math.hypot(pos.getX(t + 1) - stand.ox, pos.getZ(t + 1) - stand.oz),
            Math.hypot(pos.getX(t + 2) - stand.ox, pos.getZ(t + 2) - stand.oz),
          );
          assert.ok(minDist >= uR - 0.005, `${id} Lv.5 wall=${wall} clipped ${type} (dist=${minDist.toFixed(3)} < r=${uR.toFixed(3)})`);
        }
      }
    }
  }

  // 4. All BUILD buildings fit inside 1x1 tile, rock buildings sit above summit, and markers clear rooftops
  for (const [bKey, def] of Object.entries(BUILD)) {
    const parts = [];
    addBuildingMeshParts(parts, bKey, 0, 0, 0, 7);
    const geo = paint(parts);
    geo.computeBoundingBox();
    const b = geo.boundingBox;
    assert.ok(Math.max(-b.min.x, b.max.x, -b.min.z, b.max.z) <= 0.48, `${bKey} fits inside tile X/Z`);
    if (def.on === 'rock') {
      assert.ok(b.min.y >= mountainHeight(7, true) - 0.03, `rock building ${bKey} sits atop summit (${b.min.y.toFixed(3)})`);
    }
    const mk = markerTransform({ t: def.on || 'field', b: bKey }, null, 7);
    const minMkY = def.on === 'water' ? 0.02 : b.max.y - 0.02;
    assert.ok(mk.oy >= minMkY, `marker for ${bKey} clears rooftop (${mk.oy.toFixed(3)} >= ${minMkY.toFixed(3)})`);
    geo.dispose();
  }
});

test('six Polytopia map sizes, six map types, dist<=2 resources, water collectibles, and ruin rules', () => {
  assert.deepEqual(SIZES, { tiny: 11, small: 14, normal: 16, large: 18, huge: 20, massive: 30 });
  const expectedRuins = { tiny: 4, small: 5, normal: 7, large: 9, huge: 11, massive: 23 };
  for (const [key, sz] of Object.entries(SIZES)) {
    const g = newGame({ seed: 101, tribes: ['ants', 'ironclads'], size: sz, mapType: 'continents' });
    assert.equal(g.size, sz);
    assert.equal(g.tiles.length, sz * sz);
    const ruins = g.tiles.filter((t) => t.ruin);
    assert.equal(ruins.length, expectedRuins[key], `${key} has ${expectedRuins[key]} ruins`);
  }

  for (const mapType of Object.keys(MAP_TYPES)) {
    const g = newGame({ seed: 42, tribes: ['diving', 'picasso', 'ants', 'sticks'], size: SIZES.normal, mapType });
    assert.equal(g.mapType, mapType);
    assert.equal(g.mounds.filter((m) => m.cap >= 0).length, 4);
    const waterTiles = g.tiles.filter((t) => t.t === 'water');
    // Resources other than amber only spawn within dist <= 2 of mounds
    g.tiles.forEach((t, i) => {
      const x = i % g.size, y = Math.floor(i / g.size);
      const minD = Math.min(...g.mounds.map((m) => Math.max(Math.abs(m.x - x), Math.abs(m.y - y))));
      if (t.res && t.res !== 'amber') {
        assert.ok(minD <= 2, `${mapType} resource ${t.res} at (${x},${y}) exceeds dist 2`);
      }
      if (t.ruin) {
        assert.ok(!(t.t === 'water' && !t.deep), `${mapType} ruin never on shallow water`);
        assert.ok(minD >= 2, `${mapType} ruin never adjacent to mound`);
      }
    });
    if (mapType === 'drylands') {
      assert.ok(waterTiles.length <= 6, 'drylands only places fish puddles by water capitals');
      for (const p of [0, 1]) {
        const cap = g.mounds[p];
        let adjFish = 0;
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
          const t = g.tiles[(cap.y + dy) * g.size + cap.x + dx];
          if (t?.t === 'water' && t.res === 'fish') adjFish++;
        }
        assert.equal(adjFish, 2, 'water/picasso drylands capitals have 2 adjacent fish tiles');
      }
    }
    if (mapType === 'lakes') {
      // Map border forms a dry land bridge
      for (let i = 0; i < g.size; i++) {
        assert.notEqual(g.tiles[i].t, 'water');
        assert.notEqual(g.tiles[(g.size - 1) * g.size + i].t, 'water');
        assert.notEqual(g.tiles[i * g.size].t, 'water');
        assert.notEqual(g.tiles[i * g.size + g.size - 1].t, 'water');
      }
      const waterRuins = g.tiles.filter((t) => t.ruin && t.t === 'water').length;
      assert.ok(waterRuins <= Math.floor(7 / 3));
    }
    if (mapType === 'waterworld') {
      assert.ok(waterTiles.length / g.tiles.length > 0.75, 'waterworld is predominantly water');
    }
  }

  // Ruin masks hidden resource in viewFor and blocks build/gather/road until examined
  const rs = newGame({ seed: 11, tribes: ['ants', 'ironclads'], size: 11, mapType: 'drylands' });
  const c0 = rs.mounds[0];
  const rx = c0.x + 1, ry = c0.y;
  rs.tiles[ry * rs.size + rx] = { t: 'field', own: 0, res: 'crumb', ruin: true, c: 'ants' };
  const view = viewFor(rs, 0);
  assert.equal(view.tiles[ry * rs.size + rx].res, undefined, 'underlying resource stays hidden under unexamined ruin');
  assert.throws(() => apply(rs, 0, { k: 'gather', x: rx, y: ry }), RuleError, 'cannot gather under ruin');
  assert.throws(() => apply(rs, 0, { k: 'build', what: 'garden', x: rx, y: ry }), RuleError, 'cannot build on ruin');
});

test('Knight disembark attack from raft, Behemoth spawn push, and bridges', () => {
  // 1. Reaper on a raft/war-raft kills an enemy on shore, lands without raft, and chains persist!
  const s = newGame({ seed: 7, tribes: ['ants', 'ironclads'], size: 11, mapType: 'drylands' });
  s.units = [];
  s.players[0].techs = Object.keys(TECHS);
  s.players[0].seen.fill(1);
  s.tiles[5 * s.size + 4] = { t: 'water' };
  s.tiles[5 * s.size + 5] = { t: 'field' };
  s.tiles[5 * s.size + 6] = { t: 'field' };
  const r = put(s, 0, 4, 5, 'reaper'); r.raft = true;
  const f1 = put(s, 1, 5, 5); f1.hp = 1;
  const f2 = put(s, 1, 6, 5); f2.hp = 1;
  const [ev1] = apply(s, 0, { k: 'attack', id: r.id, x: 5, y: 5 });
  assert.equal(ev1.killed, true);
  assert.equal(ev1.took, true);
  assert.equal(ev1.landed, true);
  assert.equal(r.x, 5); assert.equal(r.y, 5);
  assert.equal(r.raft, undefined, 'landing sheds the raft immediately');
  assert.equal(ev1.chain, true, 'shedding raft restores Reaper persist so it chains kills ashore');
  const [ev2] = apply(s, 0, { k: 'attack', id: r.id, x: 6, y: 5 });
  assert.equal(ev2.killed, true); assert.equal(r.x, 6);

  // 2. Spawning Behemoth pushes occupying unit off the mound into an adjacent open tile
  const cap = s.mounds[0];
  cap.level = 5; cap.picks = [5];
  const occ = put(s, 0, cap.x, cap.y, 'grunt');
  const pickEvs = apply(s, 0, { k: 'pick', mound: 0, choice: 'giant' });
  assert.ok(pickEvs.some((e) => e.pushed && e.id === occ.id));
  assert.equal(Math.max(Math.abs(occ.x - cap.x), Math.abs(occ.y - cap.y)), 1, 'occupant pushed to adjacent tile');
  const giant = s.units.find((u) => u.type === 'giant');
  assert.ok(giant && giant.x === cap.x && giant.y === cap.y);

  // 3. Bridge spans shallow water between two land tiles without boarding a raft & connects mounds
  const bg = newGame({ seed: 7, tribes: ['ants', 'ironclads'], size: 11, mapType: 'drylands' });
  bg.units = []; bg.players[0].sugar = 50; bg.players[0].techs.push('scout', 'trail');
  bg.players[0].seen.fill(1);
  bg.tiles.forEach((t, i) => { if (t.m === undefined) bg.tiles[i] = { t: 'field', ...(t.own !== undefined ? { own: t.own } : {}) }; });
  const c0 = bg.mounds[0];
  bg.tiles[c0.y * bg.size + c0.x + 1] = { t: 'water' }; // shallow water canal (no deep flag)
  const m2 = { x: c0.x + 2, y: c0.y, owner: 0, level: 1, pop: 0, cap: -1 };
  const m2Idx = bg.mounds.length; bg.mounds.push(m2);
  bg.tiles[m2.y * bg.size + m2.x] = { t: 'field', m: m2Idx, own: m2Idx };
  assert.equal(canBuild(bg, c0.x + 1, c0.y, 'bridge'), true);
  const bEvs = apply(bg, 0, { k: 'build', what: 'bridge', x: c0.x + 1, y: c0.y });
  assert.equal(bg.tiles[c0.y * bg.size + c0.x + 1].b, 'bridge');
  assert.equal(bg.tiles[c0.y * bg.size + c0.x + 1].bridgeDir, 'ew');
  assert.equal(m2.connected, true, 'bridge links mound across water');
  assert.ok(bEvs.some((e) => e.k === 'link'));
  const walker = put(bg, 0, c0.x, c0.y, 'grunt');
  assert.ok(reachable(bg, walker).some((m) => m.x === c0.x + 2 && m.y === c0.y), 'walks 2 steps across bridge road');
  apply(bg, 0, { k: 'move', id: walker.id, x: c0.x + 1, y: c0.y });
  assert.equal(walker.raft, undefined, 'crossing a bridge never boards a raft');
});

test('all 7 Ruin rewards and Amber collection work faithfully', () => {
  // Amber collection on water
  const s = newGame({ seed: 7, tribes: ['ants', 'ironclads'], size: 11, mapType: 'drylands' });
  s.units = []; s.players[0].techs.push('fish', 'raft'); s.players[0].seen.fill(1);
  const c0 = s.mounds[0];
  s.tiles[c0.y * s.size + c0.x + 1] = { t: 'water', res: 'amber', own: 0 };
  const s0 = s.players[0].sugar;
  apply(s, 0, { k: 'gather', x: c0.x + 1, y: c0.y });
  assert.equal(s.players[0].sugar, s0 + AMBER_SUGAR);

  // Sample many seeds/coords on examine to hit sugar (+10), tech, pop (+3 to capital), explorer, recruit, and warraft
  const seenRewards = new Set();
  for (let seed = 1; seed <= 80; seed++) {
    const isWater = seed > 60;
    const rg = newGame({ seed, tribes: ['picasso', 'ants'], size: 14, mapType: 'drylands' });
    rg.units = [];
    const cap = rg.mounds[0];
    const rx = Math.min(11, cap.x + 4), ry = cap.y;
    rg.tiles[ry * rg.size + rx] = { t: isWater ? 'water' : 'field', ruin: true, ...(isWater ? { deep: true } : {}) };
    rg.players[0].seen.fill(1);
    if (!isWater && seed % 2 === 0) rg.players[0].seen[ry * rg.size + (rx + 1)] = 0; // enable explorer in 5x5
    const u = put(rg, 0, rx, ry, 'grunt');
    const popBefore = cap.pop + cap.level * 100;
    const sugarBefore = rg.players[0].sugar;
    const techBefore = rg.players[0].techs.length;
    const evs = apply(rg, 0, { k: 'examine', id: u.id });
    const rev = evs.find((e) => e.k === 'ruin');
    assert.ok(rev);
    seenRewards.add(rev.reward);
    if (rev.reward === 'sugar') assert.equal(rg.players[0].sugar, sugarBefore + RUIN_SUGAR);
    if (rev.reward === 'tech') assert.equal(rg.players[0].techs.length, techBefore + 1);
    if (rev.reward === 'pop') assert.ok(cap.pop + cap.level * 100 > popBefore);
    if (rev.reward === 'recruit') assert.ok(rg.units.some((v) => v.type === 'borer' && v.vet));
    if (rev.reward === 'warraft') assert.ok(rg.units.some((v) => v.warship && v.vet && v.raft));
  }
  for (const r of ['sugar', 'tech', 'pop', 'explorer', 'recruit', 'warraft']) {
    assert.ok(seenRewards.has(r), `observed ruin reward ${r}`);
  }

  // Skater Fleet (Aquarion) on deep ocean ruin raises Lv.3 walled Lost Hive + 4 shallow fish tiles
  const sk = newGame({ seed: 5, tribes: ['skaters', 'ants'], size: 14, mapType: 'waterworld' });
  sk.units = [];
  sk.tiles[6 * sk.size + 6] = { t: 'water', deep: true, ruin: true };
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) sk.tiles[(6 + dy) * sk.size + (6 + dx)] = { t: 'water', deep: true };
  const su = put(sk, 0, 6, 6, 'grunt');
  const [skEv] = apply(sk, 0, { k: 'examine', id: su.id });
  assert.equal(skEv.reward, 'lostcity');
  const lostM = sk.mounds[sk.tiles[6 * sk.size + 6].m];
  assert.equal(lostM.level, 3);
  assert.equal(lostM.wall, true);
  assert.equal(lostM.owner, 0);
  let shallowFish = 0;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const nt = sk.tiles[(6 + dy) * sk.size + (6 + dx)];
    if (nt.t === 'water' && !nt.deep && nt.res === 'fish') shallowFish++;
  }
  assert.equal(shallowFish, 4, 'Lost Hive creates 4 adjacent shallow fish tiles');
});

test('Diplomacy branch: Strategy peace treaties, break penalty, Embassies, Cloaks, and Capital Vision', () => {
  const s = newGame({ seed: 7, tribes: ['ants', 'ironclads'], size: 14, mapType: 'drylands' });
  s.units = []; s.players[0].sugar = 50; s.players[1].sugar = 50;
  const c0 = s.mounds[0], c1 = s.mounds[1];

  // Research Strategy -> step within sight of c1 to discover Ironclads -> Diplomacy grants Capital Vision
  apply(s, 0, { k: 'research', tech: 'strategy' });
  assert.equal(hasMet(s, 0, 1), false);
  const sx = c1.x - 2, sy = c1.y;
  s.tiles[sy * s.size + sx] = { t: 'field' };
  s.tiles[sy * s.size + (sx + 1)] = { t: 'field' };
  s.players[0].seen[sy * s.size + sx] = 1;
  s.players[0].seen[sy * s.size + (sx + 1)] = 1;
  const scout = put(s, 0, sx, sy, 'scout');
  apply(s, 0, { k: 'move', id: scout.id, x: sx + 1, y: sy });
  assert.equal(hasMet(s, 0, 1), true);

  // Peace Treaty: Ants (with Strategy) offers; Ironclads (NO Strategy!) can accept
  apply(s, 0, { k: 'peace_offer', to: 1 });
  pass(s);
  apply(s, 1, { k: 'peace_respond', from: 0, accept: true });
  assert.equal(atPeace(s, 0, 1), true);

  // While at peace: cannot attack or capture each other, ZOC ignored
  const a0 = put(s, 0, c1.x, c1.y, 'grunt');
  put(s, 1, c1.x + 1, c1.y, 'grunt');
  assert.equal(canCapture(s, a0), false, 'cannot capture ally mound while at peace');
  assert.equal(targets(s, a0).length, 0, 'cannot target ally while at peace');
  pass(s);

  // Research Diplomacy -> Capital Vision reveals c1 automatically + Embassy pays +4/turn while at peace (+2 normally)
  s.players[0].seen[c1.y * s.size + c1.x] = 0;
  apply(s, 0, { k: 'research', tech: 'diplomacy' });
  assert.equal(s.players[0].seen[c1.y * s.size + c1.x], 1, 'Capital Vision reveals discovered rival capital');
  const incBefore = income(s, 0);
  apply(s, 0, { k: 'embassy', target: 1 });
  assert.equal(income(s, 0), incBefore + 4, 'embassy pays +4 sugar/turn during peace');

  // Cloak stealth, bump reveal, and mound infiltration
  const spy = put(s, 0, 5, 5, 'cloak'); spy.cloaked = true;
  assert.equal(viewFor(s, 1).units.some((u) => u.id === spy.id), false, 'cloaked Cloak is hidden from rival');
  pass(s);
  const s1Tiles = s.players[1].seen; s1Tiles.fill(1);
  const bumper = put(s, 1, 6, 5, 'grunt');
  s.tiles[5 * s.size + 5] = { t: 'field' };
  const [bumpEv] = apply(s, 1, { k: 'move', id: bumper.id, x: 5, y: 5 });
  assert.equal(bumpEv.revealedId, spy.id);
  assert.equal(viewFor(s, 1).units.some((u) => u.id === spy.id), true, 'bumping reveals the Cloak');
  pass(s);

  // Break Peace: drops income bonus, freezes units outside enemy borders, disbands units INSIDE enemy borders, bans attack this turn
  const inAllyTerritory = put(s, 0, c1.x + 1, c1.y + 1, 'grunt');
  s.tiles[(c1.y + 1) * s.size + c1.x + 1].own = 1;
  const outsider = put(s, 0, c0.x + 1, c0.y, 'grunt');
  const [brkEv] = apply(s, 0, { k: 'peace_break', with: 1 });
  assert.equal(atPeace(s, 0, 1), false);
  assert.ok(brkEv.disbanded.includes(inAllyTerritory.id), 'unit inside rival borders disbanded');
  assert.ok(!s.units.includes(inAllyTerritory));
  assert.equal(outsider.moved, true); assert.equal(outsider.acted, true, 'all active units frozen after breaking peace');
  assert.equal(targets(s, outsider).length, 0);
  assert.equal(income(s, 0), incBefore + 2, 'embassy drops to +2 sugar/turn without peace');

  // Next turn Ants can infiltrate c1 with a fresh Cloak: steals sugar, triggers riot (0 income), spawns rebel Daggers
  pass(s); pass(s);
  const infiltrator = put(s, 0, c1.x, c1.y + 1, 'cloak');
  const c1UnitsAround = s.units.filter((u) => dist(u.x, u.y, c1.x, c1.y) <= 1 && u.id !== infiltrator.id);
  s.units = s.units.filter((u) => !c1UnitsAround.includes(u)); // ensure adjacent tiles empty
  const sugarPre = s.players[0].sugar;
  assert.equal(canInfiltrate(s, infiltrator, c1.x, c1.y), true);
  const [infEv] = apply(s, 0, { k: 'infiltrate', id: infiltrator.id, x: c1.x, y: c1.y });
  assert.ok(!s.units.includes(infiltrator), 'cloak consumed on infiltration');
  assert.equal(s.players[0].sugar, sugarPre + c1.level);
  assert.equal(c1.rioting, true);
  assert.equal(income(s, 1), 0, 'rioting capital pays 0 income until cleared on owner turn');
  assert.ok(infEv.rebels.length >= 2, 'rebel Daggers spawn around infiltrated mound');

  // CPU games finish cleanly across all 6 map types
  for (const mapType of Object.keys(MAP_TYPES)) {
    const cg = newGame({ seed: 19, tribes: ['ants', 'diving', 'sticks', 'skaters'], size: SIZES.normal, mapType });
    for (let n = 0; !cg.over && n < cg.maxTurns * 4 + 10; n++) playTurn(cg, cg.up);
    assert.ok(cg.over, `CPU game on ${mapType} finishes cleanly`);
  }
});

test('25-tech tree: Literacy, Rammer/WarRaft, Woods/Water defense, Mystic convert, Disband, Woods ops, Destroy, Temples, Market & Monuments', () => {
  // 1. Structural invariants: 25 techs, 5 tier-1, 10 tier-2, 10 tier-3, 5 per branch 0..4, compact bug-flavored names (<= 10 chars)
  const keys = Object.keys(TECHS);
  assert.equal(keys.length, 25);
  assert.equal(keys.filter((k) => TECHS[k].tier === 1).length, 5);
  assert.equal(keys.filter((k) => TECHS[k].tier === 2).length, 10);
  assert.equal(keys.filter((k) => TECHS[k].tier === 3).length, 10);
  for (let bi = 0; bi < 5; bi++) {
    assert.equal(keys.filter((k) => TECHS[k].branch === bi).length, 5, `branch ${bi} has 5 techs`);
  }
  for (const k of keys) {
    assert.ok(TECHS[k].name.length <= 10, `${k} name "${TECHS[k].name}" fits inside circle (<= 10 chars)`);
  }
  assert.deepEqual(
    [TECHS.forage.name, TECHS.garden.name, TECHS.compost.name, TECHS.smithery.name, TECHS.philosophy.name, TECHS.raft.name, TECHS.ranch.name, TECHS.spit.name, TECHS.spiritualism.name, TECHS.blast.name, TECHS.scout.name, TECHS.trail.name, TECHS.wings.name, TECHS.frenzy.name, BUILD.tomb.name],
    ['Foraging', 'Mycology', 'Composting', 'Kilnwork', 'Hive Mind', 'Rafting', 'Ranching', 'Acid Spit', 'Symbiosis', 'Chemistry', 'Scouting', 'Trails', 'Wings', 'Frenzy', 'Queen’s Tomb'],
  );

  const s = newGame({ seed: 7, tribes: ['picasso', 'ironclads'], size: 14, mapType: 'drylands' });
  s.units = []; s.players[0].sugar = 500; s.players[1].sugar = 500;
  s.players[0].seen.fill(1); s.players[1].seen.fill(1);
  s.tiles.forEach((t, i) => { if (t.m === undefined) s.tiles[i] = { t: 'field', ...(t.own !== undefined ? { own: t.own } : {}) }; });

  // 2. Hive Mind (-33% tech cost via philosophy) + describeTechNode reflection
  const preCost = techCost(s, 0, 'trade');
  apply(s, 0, { k: 'research', tech: 'climb' });
  apply(s, 0, { k: 'research', tech: 'meditation' });
  apply(s, 0, { k: 'research', tech: 'philosophy' });
  assert.ok(techCost(s, 0, 'trade') < preCost, 'Hive Mind reduces tech cost by 33%');
  assert.equal(techCost(s, 0, 'trade'), Math.ceil(preCost * (2 / 3)));
  const hmDesc = describeTechNode(s, 0, 'trade');
  assert.ok(hmDesc.lines.some((l) => l.includes('Hive Mind −33%')), 'describeTechNode reflects Hive Mind discount');
  assert.ok(hmDesc.lines.some((l) => l.includes('Queen’s Tomb')) || hmDesc.lines.some((l) => l.includes('Wealth task')), 'describeTechNode reflects Wealth task');

  // 3. Archery woods defense, Aquatism water defense & Ramming 3-move Rammer + client viewFor strike parity
  const baseDef = put(s, 1, 5, 5, 'grunt'); baseDef.moved = true;
  const attacker = put(s, 0, 5, 4, 'grunt');
  s.tiles[5 * s.size + 5] = { t: 'forest' };
  const dmgNoArch = strike(s, attacker, baseDef).dmg;
  s.players[1].techs.push('ranch', 'spit');
  const dmgWithArch = strike(s, attacker, baseDef).dmg;
  assert.ok(dmgWithArch < dmgNoArch, 'Archery grants 1.5x defense cover in woods');
  const fv1 = viewFor(s, 0);
  assert.deepEqual(strike(fv1, fv1.units.find((u) => u.id === attacker.id), fv1.units.find((u) => u.id === baseDef.id)), strike(s, attacker, baseDef), 'viewFor matches Archery woods cover');

  s.tiles[5 * s.size + 5] = { t: 'water' };
  const dmgNoAq = strike(s, attacker, baseDef).dmg;
  s.players[1].techs.push('fish', 'ramming', 'aquatism');
  const dmgWithAq = strike(s, attacker, baseDef).dmg;
  assert.ok(dmgWithAq < dmgNoAq, 'Aquatism grants 1.5x defense cover on water');
  baseDef.raft = true;
  assert.equal(statsOf(s, baseDef).name, 'Rammer');
  assert.equal(statsOf(s, baseDef).move, 3);
  const fv2 = viewFor(s, 0);
  assert.deepEqual(strike(fv2, fv2.units.find((u) => u.id === attacker.id), fv2.units.find((u) => u.id === baseDef.id)), strike(s, attacker, baseDef), 'viewFor matches Aquatism + Rammer');

  // War Raft navigation splash
  s.players[0].techs.push('fish', 'raft', 'warship');
  s.tiles[6 * s.size + 7] = { t: 'water' }; s.tiles[6 * s.size + 8] = { t: 'water' }; s.tiles[7 * s.size + 8] = { t: 'water' };
  const ship = put(s, 0, 7, 6, 'grunt'); ship.raft = true;
  assert.equal(statsOf(s, ship).name, 'War raft');
  assert.ok(statsOf(s, ship).skills.includes('splash'));

  // 4. Mystic convert + Disband refund
  const mys = put(s, 0, 8, 8, 'mystic');
  const foe = put(s, 1, 9, 8, 'grunt');
  assert.equal(canConvert(s, mys, foe.x, foe.y), true);
  apply(s, 0, { k: 'convert', id: mys.id, x: foe.x, y: foe.y });
  assert.equal(foe.owner, 0, 'Mystic converts adjacent enemy to your colony');
  assert.equal(foe.acted, true);

  apply(s, 0, { k: 'research', tech: 'scout' });
  apply(s, 0, { k: 'research', tech: 'wings' });
  const disp = put(s, 0, 3, 3, 'hopper');
  const sBefore = s.players[0].sugar;
  assert.equal(canDisband(s, disp), true);
  const ref = disbandRefund(s, disp);
  apply(s, 0, { k: 'disband', id: disp.id });
  assert.ok(!s.units.includes(disp));
  assert.equal(s.players[0].sugar, sBefore + ref);

  // 5. Clear Woods, Burn Woods, Grow Woods & Destroy (including pop subtraction!)
  const cap = s.mounds[0];
  apply(s, 0, { k: 'research', tech: 'ranch' });
  apply(s, 0, { k: 'research', tech: 'forestry' });
  apply(s, 0, { k: 'research', tech: 'spit' });
  apply(s, 0, { k: 'research', tech: 'spiritualism' });
  apply(s, 0, { k: 'research', tech: 'forage' });
  apply(s, 0, { k: 'research', tech: 'garden' });
  apply(s, 0, { k: 'research', tech: 'compost' });
  apply(s, 0, { k: 'research', tech: 'frenzy' });

  const wx = cap.x + 1, wy = cap.y;
  s.tiles[wy * s.size + wx] = { t: 'forest', res: 'aphid', own: 0 };
  const sug0 = s.players[0].sugar;
  apply(s, 0, { k: 'clear_forest', x: wx, y: wy });
  assert.equal(s.tiles[wy * s.size + wx].t, 'field');
  assert.equal(s.tiles[wy * s.size + wx].res, undefined);
  assert.equal(s.players[0].sugar, sug0 + 1);

  apply(s, 0, { k: 'grow_forest', x: wx, y: wy });
  assert.equal(s.tiles[wy * s.size + wx].t, 'forest');
  const capPopPre = cap.pop + cap.level * 100;
  apply(s, 0, { k: 'burn_forest', x: wx, y: wy });
  assert.equal(s.tiles[wy * s.size + wx].t, 'field');
  assert.ok(cap.pop + cap.level * 100 > capPopPre, 'Burn Woods feeds +1 food');

  // Build Fungus garden (+2 pop), then Destroy it and check pop loss prevents infinite farming
  const gx = cap.x - 1, gy = cap.y;
  s.tiles[gy * s.size + gx] = { t: 'field', own: 0 };
  apply(s, 0, { k: 'build', what: 'garden', x: gx, y: gy });
  const popAfterGarden = cap.pop;
  apply(s, 0, { k: 'destroy', x: gx, y: gy });
  assert.equal(s.tiles[gy * s.size + gx].b, undefined);
  assert.equal(cap.pop, popAfterGarden - 2);

  // 6. All 4 Temples + Market + all 4 Task Monuments
  s.players[0].techs = Object.keys(TECHS);
  const t1 = { t: 'field', own: 0 }, t2 = { t: 'forest', own: 0 }, t3 = { t: 'rock', own: 0 }, t4 = { t: 'water', own: 0 };
  const coords = [[cap.x + 1, cap.y + 1, t1, 'temple'], [cap.x - 1, cap.y - 1, t2, 'foresttemple'], [cap.x, cap.y - 1, t3, 'mtntemple'], [cap.x, cap.y + 1, t4, 'watertemple']];
  for (const [bx, by, tileObj, bKey] of coords) {
    s.tiles[by * s.size + bx] = tileObj;
    apply(s, 0, { k: 'build', what: bKey, x: bx, y: by });
    assert.equal(templeLevel(s, s.tiles[by * s.size + bx]), 1);
    assert.equal(templeScore(s, s.tiles[by * s.size + bx]), 100);
  }
  const scBeforeTemplesGrow = score(s, 0);
  s.turn += 3;
  assert.equal(templeLevel(s, s.tiles[(cap.y + 1) * s.size + cap.x + 1]), 2);
  assert.equal(score(s, 0), scBeforeTemplesGrow + 4 * 50, '4 Temples each grow +50 pts after 3 turns');

  // Market adjacent to Compost Heap (+2 sugar/t)
  s.tiles[(cap.y - 1) * s.size + (cap.x + 1)] = { t: 'field', b: 'compost', own: 0 };
  s.tiles[cap.y * s.size + (cap.x + 1)] = { t: 'field', own: 0 };
  const incPreMkt = income(s, 0);
  apply(s, 0, { k: 'build', what: 'market', x: cap.x + 1, y: cap.y });
  assert.equal(marketSugar(s, cap.x + 1, cap.y), 2);
  assert.equal(income(s, 0), incPreMkt + 2);

  // Genius task (all techs) + Wealth task (>=100 sugar) + Pacifist task (5 peaceful turns) -> build Wisdom, Tomb, Altar
  s.players[0].sugar = 120;
  s.up = 1; pass(s); // triggers startTurn for p=0 which calls syncTasks
  assert.equal(s.players[0].tasks.genius, true, 'Genius task unlocked');
  assert.equal(s.players[0].tasks.wealth, true, 'Wealth task unlocked');
  assert.equal(canUse(s, 0, 'wisdom'), true);
  assert.equal(canUse(s, 0, 'tomb'), true);

  s.players[0].peaceTurns = 5;
  s.up = 1; pass(s);
  assert.equal(s.players[0].tasks.pacifist, true, 'Pacifist task unlocked after 5 peaceful turns');
  assert.equal(canUse(s, 0, 'altar'), true);

  // Network task (5 connected non-capital mounds) -> Bazaar
  for (const [mx, my] of [[cap.x + 2, cap.y], [cap.x + 4, cap.y], [cap.x + 6, cap.y], [cap.x, cap.y + 2], [cap.x + 2, cap.y + 2]]) {
    const mIdx = s.mounds.length;
    s.mounds.push({ x: mx, y: my, owner: 0, level: 1, pop: 0, cap: -1 });
    s.tiles[my * s.size + mx] = { t: 'field', m: mIdx, own: mIdx };
  }
  for (let x = cap.x; x <= cap.x + 6; x++) {
    for (let y = cap.y; y <= cap.y + 2; y++) {
      if (s.tiles[y * s.size + x].m === undefined) s.tiles[y * s.size + x] = { t: 'field', own: 0, road: true };
    }
  }
  s.up = 1; pass(s);
  assert.equal(s.players[0].tasks.network, true, 'Network task unlocked with 5 connected mounds');
  assert.equal(canUse(s, 0, 'bazaar'), true);

  // Place Grand Bazaar (+400 score) and verify one-per-colony limit
  const bzX = cap.x - 1, bzY = cap.y;
  s.tiles[bzY * s.size + bzX] = { t: 'field', own: 0 };
  const capLevelPre = cap.level;
  const scBeforeBazaar = score(s, 0);
  apply(s, 0, { k: 'build', what: 'bazaar', x: bzX, y: bzY });
  assert.equal(score(s, 0), scBeforeBazaar + 400 + (cap.level - capLevelPre) * 100);
  assert.equal(canUse(s, 0, 'bazaar'), false, 'each monument builds only once per colony');
});

test('a game saved before the colony rebalance still opens its tiles', () => {
  const s = game();
  const cap = s.mounds.find((m) => m.cap === 0), i = cap.y * s.size + cap.x + 1;
  for (const b of ['brood', 'lamproom', 'something-older']) {
    s.tiles[i].b = b;
    const hover = describeTileHover(viewFor(s, 0), [{ name: 'A' }, { name: 'B' }], 0, cap.x + 1, cap.y);
    assert.equal(hover.title, buildName(b)); assert.ok(hover.badges.includes('Closed'));
  }
  assert.equal(buildName('brood'), 'Brood chamber'); assert.equal(buildName('garden'), BUILD.garden.name); assert.equal(buildName('something-older'), 'Old works');
  assert.equal(income(s, 0), income(game(), 0), 'a closed building pays nothing');
});
