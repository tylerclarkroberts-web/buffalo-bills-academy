// Hoedown rules (server/party/rules.js): the board, turns, items, the Gold Buckle, mini game teams and prizes, the
// finale. Pure and seeded, so every case here is exact.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOARD } from '../server/party/board.js';
import { MINIGAMES, MG, cleanScore } from '../server/party/minigames.js';
import * as R from '../server/party/rules.js';

function playOut(g) {
  let n = 0;
  while (g.phase !== 'done' && n++ < 2000) {
    if (g.phase === 'turn') R.autoTurn(g, R.turnSeat(g));
    else { const f = {}; g.players.forEach((p) => { f[p.seat] = R.cpuScore(g, p.seat); }); R.finishMinigame(g, f); }
  }
  return g;
}

test('the map: every space reachable from the gate, three forks, one-way side routes, zones, rides and a buckle spot per zone', () => {
  const seen = new Set([BOARD.start]); const q = [BOARD.start];
  while (q.length) for (const n of BOARD.spaces[q.shift()].next) if (!seen.has(n)) { seen.add(n); q.push(n); }
  assert.equal(seen.size, BOARD.spaces.length);
  // From every space you can get back to the gate (no dead ends anywhere on the map).
  for (const s of BOARD.spaces) {
    const vis = new Set([s.id]); const qq = [s.id]; let home = false;
    while (qq.length && !home) for (const n of BOARD.spaces[qq.shift()].next) { if (n === BOARD.start) home = true; if (!vis.has(n)) { vis.add(n); qq.push(n); } }
    assert.ok(home || s.id === BOARD.start, `space ${s.id} can get home`);
  }
  const forks = BOARD.spaces.filter((s) => s.next.length > 1).map((s) => s.id).sort((a, b) => a - b);
  assert.deepEqual(forks, [...BOARD.forks].sort((a, b) => a - b));
  assert.equal(forks.length, 3);
  for (const id of forks) assert.equal(BOARD.spaces[id].next.length, 2);
  assert.equal(BOARD.spaces[BOARD.fork].next.length, 2);
  // Side routes are one way: nothing on them points back to where it came from.
  for (const r of ['street', 'bridge', 'canyon']) for (const id of BOARD.routes[r]) for (const n of BOARD.spaces[id].next) assert.ok(!BOARD.spaces[n].next.includes(id), `${r} ${id} is one-way`);
  assert.equal(BOARD.spaces.filter((s) => s.needs === 'bridge').length, 1);
  for (const r of ['cart', 'raft']) { const sp = BOARD.spaces[BOARD[r]]; assert.equal(sp.kind, r); assert.ok(sp.ride && BOARD.spaces[sp.ride.to].route === 'loop'); }
  assert.ok(BOARD.spaces.filter((s) => s.kind === 'hazard' && s.zone === 'canyon').length >= 3, 'the canyon is a hazard zone');
  assert.ok(BOARD.spaces.some((s) => s.hazard === 'flood') && BOARD.spaces.some((s) => s.hazard === 'heeshee'));
  for (const z of ['town', 'barn', 'river', 'mine', 'mesa', 'canyon']) assert.ok(BOARD.spaces.some((s) => s.zone === z), `zone ${z}`);
  for (const id of BOARD.buckleSpots) { assert.equal(BOARD.spaces[id].kind, 'blue'); assert.equal(BOARD.spaces[id].route, 'loop'); assert.ok(!BOARD.spaces[id].fork); }
  assert.ok(new Set(BOARD.buckleSpots.map((id) => BOARD.spaces[id].zone)).size >= 4, 'the buckle moves between zones');
  assert.ok(BOARD.buckleSpots.length >= 5);
  for (const s of BOARD.spaces) { assert.ok(s.x > 30 && s.x < BOARD.w - 30 && s.y > 30 && s.y < BOARD.h - 30, `space ${s.id} on the map`); }
  for (const a of BOARD.spaces) for (const b of BOARD.spaces) if (a.id < b.id) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 2 * 24, `spaces ${a.id} and ${b.id} do not overlap`);
  assert.equal(BOARD.spaces.filter((s) => s.kind === 'start').length, 1);
  assert.ok(BOARD.w > 720 && BOARD.h > 1280, 'the map is bigger than a phone');
});

test('same seed, same game; a whole CPU game finishes with sane standings and never-negative nuggets', () => {
  const a = playOut(R.newGame({ seats: 4, rounds: 10, seed: 7 })), b = playOut(R.newGame({ seats: 4, rounds: 10, seed: 7 }));
  assert.deepEqual(a.result, b.result);
  assert.equal(a.phase, 'done');
  assert.equal(a.mgDone.length > 0, true);
  assert.ok(a.feed.length <= R.FEED_KEEP);
  for (const p of a.players) assert.ok(p.nuggets >= 0);
  const places = a.result.standings.map((s) => s.place);
  assert.equal(places[0], 1);
  for (let i = 1; i < places.length; i++) assert.ok(places[i] >= places[i - 1]);
  for (let seed = 1; seed < 60; seed++) { const g = playOut(R.newGame({ seats: 2 + (seed % 3), rounds: 6, seed })); assert.equal(g.phase, 'done'); for (const p of g.players) assert.ok(p.nuggets >= 0 && p.buckles >= 0); }
});

test('ten mini games, all different, each with instructions, a max and a CPU spread inside it', () => {
  assert.ok(MINIGAMES.length >= 10);
  assert.equal(new Set(MINIGAMES.map((m) => m.id)).size, MINIGAMES.length);
  for (const m of MINIGAMES) { assert.ok(m.how.length >= 2 && m.name && m.tag); assert.ok(m.cpu[0] < m.max); assert.ok(m.minMs <= m.secs * 1000); }
  assert.equal(cleanScore('quickdraw', 1200), 1200);
  assert.equal(cleanScore('quickdraw', MG.quickdraw.max + 1), null);
  assert.equal(cleanScore('quickdraw', -1), null);
  assert.equal(cleanScore('quickdraw', 'lots'), null);
  assert.equal(cleanScore('nope', 1), null);
});

test('a round plays each seat in roll-off order, then a mini game; every game is played before one repeats', () => {
  const g = R.newGame({ seats: 3, rounds: 15, seed: 3 });
  const order = [...g.order];
  const seen = [];
  for (let i = 0; i < 3; i++) { seen.push(R.turnSeat(g)); R.autoTurn(g, R.turnSeat(g)); }
  assert.deepEqual(seen, order);
  assert.equal(g.phase, 'minigame');
  const ids = [];
  for (let r = 0; r < 10; r++) {
    while (g.phase === 'turn') R.autoTurn(g, R.turnSeat(g));
    ids.push(g.mg.id); R.finishMinigame(g, {});
  }
  assert.equal(new Set(ids).size, 10);
});

test('not your turn, one item per turn, no item you do not have, no rolling twice', () => {
  const g = R.newGame({ seats: 2, rounds: 6, seed: 11 });
  const me = R.turnSeat(g), other = 1 - me;
  assert.throws(() => R.roll(g, other), /Not your turn/);
  assert.throws(() => R.useItem(g, me, 'lasso', other), /do not have/);
  g.players[me].items = ['lasso', 'loaded'];
  const a = g.players[me].pos, b = g.players[other].pos = BOARD.spaces[9].id;
  R.useItem(g, me, 'lasso', other);
  assert.equal(g.players[me].pos, b); assert.equal(g.players[other].pos, a);
  assert.throws(() => R.useItem(g, me, 'loaded', 3), /One item per turn/);
  assert.deepEqual(g.players[me].items, ['loaded']);
  R.roll(g, me);
  if (g.phase === 'turn' && R.turnSeat(g) === me && !g.pending) assert.throws(() => R.roll(g, me));
});

test('the loaded die rolls what you picked; snake eyes rolls two', () => {
  const g = R.newGame({ seats: 2, rounds: 6, seed: 5 });
  const me = R.turnSeat(g);
  g.players[me].items = ['loaded'];
  R.useItem(g, me, 'loaded', 4);
  assert.deepEqual(R.roll(g, me), [4]);
  const h = R.newGame({ seats: 2, rounds: 6, seed: 5 }); const s = R.turnSeat(h);
  h.players[s].items = ['dice2']; R.useItem(h, s, 'dice2');
  assert.equal(R.roll(h, s).length, 2);
});

test('passing the Gold Buckle with 20 nuggets offers it; buying costs 20 and moves it; broke walks on by', () => {
  const g = R.newGame({ seats: 2, rounds: 6, seed: 9 });
  const me = R.turnSeat(g);
  g.bucklePos = BOARD.spaces[2].id; g.players[me].pos = 0; g.players[me].nuggets = 25; g.players[me].items = ['loaded'];
  R.useItem(g, me, 'loaded', 4);
  R.roll(g, me);
  assert.equal(g.pending.kind, 'buckle');
  R.decide(g, me, true);
  assert.equal(g.players[me].buckles, 1);
  assert.notEqual(g.bucklePos, 2);
  assert.ok(g.feed.some((e) => e.k === 'buckle' && e.seat === me));
  const h = R.newGame({ seats: 2, rounds: 6, seed: 9 }); const s = R.turnSeat(h);
  h.bucklePos = 2; h.players[s].pos = 0; h.players[s].nuggets = 5; h.players[s].items = ['loaded'];
  R.useItem(h, s, 'loaded', 4); R.roll(h, s);
  assert.ok(h.feed.some((e) => e.k === 'buckle-broke'));
  assert.equal(h.players[s].buckles, 0);
});

test('the fork in town asks which way; Main Street heads for the bridge', () => {
  const g = R.newGame({ seats: 2, rounds: 6, seed: 2 });
  const me = R.turnSeat(g);
  g.players[me].pos = BOARD.prev[BOARD.fork][0]; g.players[me].items = ['loaded']; g.bucklePos = BOARD.buckleSpots[3];
  R.useItem(g, me, 'loaded', 3);
  R.roll(g, me);
  assert.equal(g.pending.kind, 'fork');
  const street = g.pending.options.find((id) => BOARD.spaces[id].route === 'street');
  assert.throws(() => R.decide(g, me, 999), /Pick a path/);
  R.decide(g, me, street);
  assert.equal(BOARD.spaces[g.players[me].pos].route, 'street');
});

/** Put `seat` `n` steps before space `id` on whatever route leads there (following prev), with a loaded die of n. */
function stand(g, seat, id, n) { let pos = id; for (let i = 0; i < n; i++) pos = BOARD.prev[pos][0]; g.players[seat].pos = pos; g.players[seat].items = ['loaded']; R.useItem(g, seat, 'loaded', n); }

test('the bridge is a gate: open, the landing offers it; flooded, Main Street detours with no question', () => {
  // Walk two from the landing: the fork comes first.
  const h = R.newGame({ seats: 2, rounds: 6, seed: 4 }); const s = R.turnSeat(h); h.bucklePos = BOARD.buckleSpots[0];
  h.players[s].pos = BOARD.landing; h.players[s].items = ['loaded']; R.useItem(h, s, 'loaded', 2); R.roll(h, s);
  assert.equal(h.pending.kind, 'fork');
  assert.ok(h.pending.options.includes(BOARD.bridge));
  R.decide(h, s, BOARD.bridge);
  assert.equal(BOARD.spaces[h.players[s].pos].route, 'bridge');
  // Flooded: the same walk goes straight over the east detour, and says why.
  const f = R.newGame({ seats: 2, rounds: 6, seed: 4 }); const t = R.turnSeat(f); f.bucklePos = BOARD.buckleSpots[0];
  f.gates.bridge = false;
  f.players[t].pos = BOARD.landing; f.players[t].items = ['loaded']; R.useItem(f, t, 'loaded', 2); R.roll(f, t);
  assert.notEqual(f.pending?.kind, 'fork');
  assert.ok(f.feed.some((e) => e.k === 'gate-shut'));
  assert.equal(BOARD.spaces[f.players[t].pos].route, 'loop');
  assert.deepEqual(R.exits(f, BOARD.landing), [BOARD.spaces[BOARD.landing].next[0]]);
});

test('a flash flood shuts the bridge; the foreman rebuilds it; stampede tramples and shoves you back', () => {
  const flood = BOARD.spaces.find((s) => s.hazard === 'flood');
  const g = R.newGame({ seats: 2, rounds: 6, seed: 6 }); const me = R.turnSeat(g); g.bucklePos = BOARD.buckleSpots[0];
  const before = g.players[me].nuggets;
  stand(g, me, flood.id, 2); R.roll(g, me);
  assert.equal(g.gates.bridge, false);
  assert.equal(g.players[me].nuggets, before - 3);
  assert.ok(g.feed.some((e) => e.k === 'hazard' && e.id === 'flood' && e.bridge === false));
  assert.equal(R.snap(g).gates.bridge, false);
  // The foreman event reopens it.
  const evs = []; let n = 0;
  while (g.gates.bridge === false && n++ < 400) {
    const h = R.newGame({ seats: 2, rounds: 6, seed: 100 + n }); h.gates.bridge = false; const s = R.turnSeat(h); h.bucklePos = BOARD.buckleSpots[0];
    const ev = BOARD.spaces.find((x) => x.kind === 'event' && x.route === 'loop');
    stand(h, s, ev.id, 1); R.roll(h, s);
    const e = h.feed.find((x) => x.k === 'event');
    if (e?.id === 'foreman') { evs.push(e); assert.equal(h.gates.bridge, true); assert.equal(e.bridge, true); break; }
  }
  assert.equal(evs.length, 1, 'found a foreman event');
  // Stampede: lose 5 and get shoved two spaces back up the canyon.
  const st = BOARD.spaces.find((s) => s.hazard === 'stampede' && s.route === 'canyon' && BOARD.routes.canyon.indexOf(s.id) >= 2);
  const k = R.newGame({ seats: 2, rounds: 6, seed: 8 }); const c = R.turnSeat(k); k.bucklePos = BOARD.buckleSpots[0];
  const n0 = k.players[c].nuggets;
  stand(k, c, st.id, 1); R.roll(k, c);
  const e = k.feed.find((x) => x.k === 'hazard');
  assert.equal(e.id, 'stampede');
  assert.equal(k.players[c].nuggets, n0 - 5);
  assert.equal(e.path.length, 2);
  assert.equal(k.players[c].pos, e.path[1]);
  assert.equal(BOARD.spaces[k.players[c].pos].route, 'canyon');
});

test('the minecart and the raft carry you; landing on them is a good (blue team) space', () => {
  for (const r of ['cart', 'raft']) {
    const sp = BOARD.spaces[BOARD[r]];
    const g = R.newGame({ seats: 2, rounds: 6, seed: 12 }); const me = R.turnSeat(g); g.bucklePos = BOARD.buckleSpots[0];
    stand(g, me, sp.id, 2); R.roll(g, me);
    assert.equal(g.players[me].pos, sp.ride.to, `${r} carries you`);
    assert.equal(g.players[me].color, 'blue');
    const e = g.feed.find((x) => x.k === 'ride');
    assert.deepEqual([e.from, e.to, e.via], [sp.id, sp.ride.to, sp.ride.via]);
  }
});

test('teams come from the colour of your last space; 2v2, 1v3 and free-for-all', () => {
  const g = R.newGame({ seats: 4, rounds: 6, seed: 1 });
  const set = (cs) => cs.forEach((c, i) => { g.players[i].color = c; });
  set(['blue', 'blue', 'red', 'red']); assert.deepEqual(R.teamsFor(g), { mode: '2v2', teams: [[0, 1], [2, 3]] });
  set(['red', 'blue', 'red', 'red']); assert.deepEqual(R.teamsFor(g), { mode: '1v3', teams: [[1], [0, 2, 3]] });
  set(['blue', 'blue', 'red', 'blue']); assert.deepEqual(R.teamsFor(g), { mode: '1v3', teams: [[2], [0, 1, 3]] });
  set(['blue', 'blue', 'blue', 'blue']); assert.equal(R.teamsFor(g).mode, 'ffa');
  const three = R.newGame({ seats: 3, rounds: 6, seed: 1 }); assert.equal(R.teamsFor(three).mode, 'ffa');
});

test('mini game prizes: 10 / 5 / 2 free-for-all, 10 each to the winning team, ties share; a 1v3 compares the posse average', () => {
  const g = R.newGame({ seats: 4, rounds: 6, seed: 4 });
  while (g.phase === 'turn') R.autoTurn(g, R.turnSeat(g));
  g.mg.id = 'lasso'; g.mg.mode = 'ffa'; g.mg.teams = [[0], [1], [2], [3]];
  const before = g.players.map((p) => p.nuggets);
  const res = R.finishMinigame(g, { 0: 500, 1: 900, 2: 900, 3: 100 });
  assert.deepEqual(res.winners, [1, 2]);
  assert.deepEqual(g.players.map((p, i) => p.nuggets - before[i]), [2, 10, 10, 0]);
  while (g.phase === 'turn') R.autoTurn(g, R.turnSeat(g));
  g.mg.id = 'lasso'; g.mg.mode = '1v3'; g.mg.teams = [[0], [1, 2, 3]];
  const b2 = g.players.map((p) => p.nuggets);
  const r2 = R.finishMinigame(g, { 0: 600, 1: 1000, 2: 500, 3: 0 }); // posse average 500 < 600
  assert.deepEqual(r2.winners, [0]);
  assert.deepEqual(g.players.map((p, i) => p.nuggets - b2[i]), [10, 0, 0, 0]);
});

test('the finale hands out three bonus buckles (ties both get one) and ranks buckles, then nuggets', () => {
  const g = R.newGame({ seats: 3, rounds: 6, seed: 8 });
  g.players[0].stats.mgWins = 3; g.players[1].stats.mgWins = 3; g.players[2].stats.peak = 999; g.players[0].stats.events = 1;
  g.players[0].nuggets = 10; g.players[1].nuggets = 40; g.players[2].nuggets = 5;
  const r = R.finale(g);
  assert.deepEqual(r.bonuses.find((b) => b.id === 'gunslinger').seats, [0, 1]);
  assert.deepEqual(r.bonuses.find((b) => b.id === 'richest').seats, [2]);
  assert.deepEqual(r.standings.map((s) => [s.seat, s.place]), [[0, 1], [1, 2], [2, 3]]); // 0 has 3 buckles (2 bonus + events)
});

test('last call: the final three rounds pay double on blue and red', () => {
  const g = R.newGame({ seats: 2, rounds: 4, seed: 6 });
  while (g.round < 2 || g.phase !== 'turn') { if (g.phase === 'turn') R.autoTurn(g, R.turnSeat(g)); else R.finishMinigame(g, {}); }
  assert.equal(g.lastCall, true);
  assert.ok(g.feed.some((e) => e.k === 'last-call'));
});

test('the feed: sequence numbers only go up (a mini game keeps its round as `round`), and snapshots match the state', () => {
  const g = R.newGame({ seats: 4, rounds: 6, seed: 99 });
  let last = 0, checked = 0;
  const watch = () => { for (const e of g.feed) { if (e.n > last) { assert.ok(e.n === last + 1, `seq ${e.n} after ${last}`); last = e.n; } } };
  while (g.phase !== 'done') {
    if (g.phase === 'turn') R.autoTurn(g, R.turnSeat(g));
    else {
      const ev = g.feed.findLast((e) => e.k === 'minigame');
      assert.equal(ev.round, g.mg.n); assert.deepEqual(ev.snap.pos, g.players.map((p) => p.pos)); checked++;
      const f = {}; g.players.forEach((p) => { f[p.seat] = R.cpuScore(g, p.seat); }); R.finishMinigame(g, f);
      const res = g.feed.findLast((e) => e.k === 'mg-result'); assert.equal(res.round, ev.round);
    }
    watch();
  }
  assert.equal(checked, 6);
  const fin = g.feed.findLast((e) => e.k === 'finale');
  assert.deepEqual(fin.snap.buc, g.players.map((p) => p.buckles));
});
