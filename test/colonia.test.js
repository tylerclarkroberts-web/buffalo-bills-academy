// Colonia: the rules (map, fog, walking, fighting, mounds, tech), the CPU finishing a game, and the service over
// HTTP: vs-CPU starts at once, friends use invite codes and 24-hour goes, nobody is sent tiles they have not
// explored, the clock ends a stale go and three in a row walk a colony off.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../server/app.js';
import { newGame, apply, viewFor, reachable, strike, income, unitCost, unitCap, RuleError, UNITS } from '../server/colonia/rules.js';
import { playTurn } from '../server/colonia/ai.js';

const game = (seed = 7, tribes = ['ants', 'ironclads']) => newGame({ seed, tribes });
const put = (s, owner, x, y, type = 'grunt') => { const u = { id: s.nextId++, type, owner, x, y, hp: UNITS[type].hp, moved: false, acted: false }; s.units.push(u); return u; };
const pass = (s) => apply(s, s.up, { k: 'end' });

test('a new map is repeatable, fair and fogged', () => {
  assert.deepEqual(game(), game(), 'same seed, same map');
  const huge = newGame({ seed: 3, tribes: ['ants', 'ironclads'], size: 23 });
  assert.equal(huge.size, 23); assert.equal(huge.maxTurns, 60, 'a bigger map gets a longer game'); assert.ok(huge.mounds.length > 12);
  for (let seed = 1; seed < 40; seed++) {
    const s = newGame({ seed, tribes: ['ants', 'ironclads', 'sticks', 'bombardiers'] });
    assert.equal(s.size, 15); assert.equal(s.mounds.filter((m) => m.cap >= 0).length, 4);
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

test('each tribe plays differently', () => {
  const s = newGame({ seed: 7, tribes: ['ants', 'ironclads', 'sticks', 'bombardiers'] });
  assert.equal(unitCost(s, 0, 'grunt'), 1); assert.equal(unitCost(s, 1, 'grunt'), 2);
  assert.equal(unitCap(s, 0), 3, 'ants: a mound feeds one more'); assert.equal(unitCap(s, 1), 2);
  assert.deepEqual(s.players[3].techs, ['shell', 'spit'], 'bombardiers start with spitters, and what spitting needs');
  // ironclads on their own land (not on the mound itself) are harder to hurt
  const cap = s.mounds[1], home = put(s, 1, cap.x + 1, cap.y), raider = put(s, 0, cap.x + 2, cap.y);
  s.tiles[cap.y * s.size + cap.x + 2].t = 'field'; // open ground, so only the perk is in play
  assert.equal(strike(s, raider, home).dmg, 4); assert.equal(strike(s, home, raider).dmg, 5);
  // a bombardier's shot from range hits one harder than anyone else's
  const far = put(s, 0, 7, 7), a = put(s, 3, 9, 7, 'spitter'), b = put(s, 1, 7, 9, 'spitter');
  assert.equal(strike(s, a, far).dmg, strike(s, b, far).dmg + 1);
  // sticks walk through woods; everyone else stops at the first tree
  const t = newGame({ seed: 7, tribes: ['sticks', 'ants'] });
  t.tiles.forEach((x) => { x.t = 'forest'; }); t.players.forEach((P) => P.seen.fill(1));
  const stick = put(t, 0, 5, 5, 'hopper'), ant = put(t, 1, 8, 5, 'hopper');
  assert.ok(reachable(t, stick).some((x) => x.x === 5 && x.y === 8), 'three tiles of woods in one go');
  assert.ok(reachable(t, ant).every((x) => Math.max(Math.abs(x.x - 8), Math.abs(x.y - 5)) === 1));
  assert.equal(strike(t, ant, stick).dmg < strike(t, stick, ant).dmg, true, 'and the trees cover them');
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

  // vs CPU: starts at once, the CPU answers the moment you end your go
  assert.equal((await ty.api.post('/colonia/tables', { size: 'large' })).body.game.size, 19, 'you can ask for a bigger map');
  let v = (await ty.api.post('/colonia/tables', { tribe: 'ironclads' })).body;
  assert.equal(v.status, 'playing'); assert.equal(v.myTurn, true); assert.equal(v.seats[0].tribe, 'ironclads');
  assert.ok(v.game.tiles.includes(null), 'fog');
  assert.equal((await ty.api.post(`/colonia/tables/${v.code}/act`, { k: 'move', id: 999, x: 0, y: 0 })).status, 409);
  v = (await ty.api.post(`/colonia/tables/${v.code}/act`, { k: 'end' })).body;
  assert.equal(v.game.turn, 2); assert.equal(v.myTurn, true, 'the CPU already went');
  assert.equal((await joe.api.get(`/colonia/tables/${v.code}`)).body.game, undefined, 'a stranger gets no map');

  // friends: invite code, a day a go, Up Next
  const f = (await ty.api.post('/colonia/tables', { mode: 'friends' })).body;
  assert.equal(f.status, 'lobby');
  assert.equal((await joe.api.post(`/colonia/tables/${f.code}/start`)).status, 403);
  assert.equal((await joe.api.post(`/colonia/tables/${f.code}/join`, { tribe: f.seats[0].tribe })).body.seats[1].tribe !== f.seats[0].tribe, true, 'no two colonies share a tribe');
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
  const evs = apply(s, 0, { k: 'move', id: finder.id, x: 9, y: 2 });
  assert.equal(evs[1].k, 'ruin'); assert.ok(!at(9, 2).ruin); assert.ok(P.sugar > had || finder.vet || P.techs.length > techs);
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
  // each colony: its own bug, its own building, a cheaper branch
  assert.equal(unitCost(s, 0, 'hopper'), 4); assert.equal(unitCost(s, 1, 'hopper'), 5);
  assert.equal(R.statsOf(s, put(s, 1, 9, 9, 'shield')).name, 'Bulwark'); assert.equal(R.statsOf(s, put(s, 2, 9, 10, 'spitter')).atk, 3);
  assert.equal(unitCost(s, 3, 'bomber'), 6);
  for (const P of s.players) P.techs = [];
  assert.ok(R.techCost(s, 0, 'fish') < R.techCost(s, 1, 'fish'), 'ants learn water for less');
  assert.ok(R.canUse(s, 0, 'brood') && !R.canUse(s, 1, 'brood'));
  s.up = 0; const home = s.mounds[0], cap0 = unitCap(s, 0);
  assert.throws(() => apply(s, 0, { k: 'build', what: 'stone', x: home.x - 1, y: home.y }), RuleError, "not another colony's building");
  apply(s, 0, { k: 'build', what: 'brood', x: home.x - 1, y: home.y });
  assert.equal(unitCap(s, 0), cap0 + 2);
  assert.throws(() => apply(s, 0, { k: 'build', what: 'brood', x: home.x + 1, y: home.y }), RuleError, 'one to a mound');
});
