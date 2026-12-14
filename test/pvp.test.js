// The shared daily mine: presence, ambushes, bug battles and the spoils. Everything is decided on the server.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, idOf } from '../server/barn.js';
import { Shop } from '../server/shop.js';
import { Mines } from '../server/mines.js';
import { Pvp, PVP } from '../server/pvp.js';
import { RUN_SPEED } from '../server/engine/mine-movement.js';
import { makeMaze, FIRST_POOL_STEPS } from '../server/engine/maze.js';
import { sees, behind, touching, lineOfSight, bearing, onTunnel, TOUCH_TILES, SIGHT_TILES } from '../server/engine/pvp-geometry.js';
import { createApp } from '../server/app.js';
import { shiftMaze } from '../server/engine/mine-tiers.js';
import { FIGHT } from '../server/fights.js';
const shiftMazeOf = (s) => shiftMaze({ seed: s.seed, cells: s.cells, tier: s.tier }); // the cached maze the server itself uses

const V = { rulesVersion: 2 };
const EAST = -Math.PI / 2, WEST = Math.PI / 2; // facing +x / -x in tile coordinates

test('geometry: view cone, line of sight through tunnels only, touch range, and what "behind" means', () => {
  const grid = [
    [1, 1, 1, 1, 1, 1, 1],
    [1, 0, 0, 0, 0, 0, 1],
    [1, 1, 1, 0, 1, 0, 1],
    [1, 0, 0, 0, 1, 0, 1],
    [1, 1, 1, 1, 1, 1, 1],
  ];
  const a = { x: 1, y: 1, yaw: EAST };
  assert.ok(sees(grid, a, { x: 4, y: 1 }));
  assert.ok(!sees(grid, { ...a, yaw: WEST }, { x: 4, y: 1 }), 'facing away');
  assert.ok(!sees(grid, a, { x: 1, y: 3 }), 'behind rock');
  assert.ok(!lineOfSight(grid, { x: 1, y: 1 }, { x: 1, y: 3 }));
  assert.ok(!sees(grid, { x: 1, y: 1, yaw: EAST }, { x: 1 + SIGHT_TILES + 0.5, y: 1 }), 'too far');
  assert.ok(Math.abs(bearing(a, { x: 3, y: 1 })) < 1e-9);
  assert.ok(Math.abs(bearing(a, { x: 0, y: 1 }) - Math.PI) < 1e-9);
  const victim = { x: 3, y: 1, yaw: EAST };
  assert.ok(behind(victim, { x: 2.4, y: 1 }));
  assert.ok(!behind(victim, { x: 3.6, y: 1 }));
  assert.ok(touching(victim, { x: 3 - TOUCH_TILES, y: 1 }));
  assert.ok(!touching(victim, { x: 3 - TOUCH_TILES - 0.01, y: 1 }));
  assert.ok(onTunnel(grid, { x: 1.3, y: 1.2 })); assert.ok(!onTunnel(grid, { x: 1, y: 2 }));
});

function fixture(t, { rand = (n) => Math.floor(n / 2) } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-pvp-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2026-11-12T19:00:00Z') };
  const f = { dir, clock, rand };
  const now = () => clock.now;
  f.boot = () => {
    f.store = new Store(dir);
    f.accounts = new Accounts({ store: f.store, now });
    f.barn = new Barn({ store: f.store, accounts: f.accounts, now });
    f.shop = new Shop({ store: f.store, accounts: f.accounts, barn: f.barn, now });
    f.mines = new Mines({ store: f.store, accounts: f.accounts, barn: f.barn, now, randInt: (n) => (n === 100000 ? 50000 : 0), scareInt: (n) => n - 1, poolInt: () => 40000, wormInt: (n) => n - 1 });
    f.mines.owned = (id) => f.shop.doc.inv[id]?.own;
    f.pvp = new Pvp({ store: f.store, accounts: f.accounts, mines: f.mines, shop: f.shop, barn: f.barn, avatars: null, now, randInt: (n) => f.rand(n) });
  };
  f.boot();
  f.player = (id, extra = {}) => {
    const p = f.store.players[id] = { id, name: id.toUpperCase(), kind: 'password', login: { username: id }, createdAt: clock.now - 30 * 86400e3, ...extra };
    f.accounts.ensure(p); p.mining.shifts = 10; f.store.savePlayers();
    return p;
  };
  f.ann = f.player('ann'); f.bob = f.player('bob');
  f.clockIn = (p) => f.mines.start(p, V);
  f.tick = (p, s, pos, extra = {}) => f.pvp.tick(p, { ...V, shiftId: s.shiftId, ...pos, ...extra });
  // A straight east-west corridor at least 3 tiles from the elevator: somewhere to meet.
  f.spot = (s) => {
    const m = makeMaze(s.seed, s.cells, FIRST_POOL_STEPS[s.cells]), g = m.grid;
    for (let y = 1; y < g.length - 1; y++) for (let x = 1; x < g.length - 2; x++) {
      if (!g[y][x] && !g[y][x + 1] && Math.hypot(x - 1, y - 1) > 4) return { x, y, grid: g };
    }
    throw new Error('no corridor');
  };
  // Both clocked in, past the grace period, standing in the corridor: ann behind bob, both facing east.
  f.setup = ({ bobFacing = EAST, gap = 0.6 } = {}) => {
    const a = f.clockIn(f.ann), b = f.clockIn(f.bob);
    f.tick(f.ann, a, { x: 1, y: 1, yaw: 0, fresh: true }); f.tick(f.bob, b, { x: 1, y: 1, yaw: 0, fresh: true });
    clock.now += 60000;
    const at = f.spot(a);
    f.tick(f.bob, b, { x: at.x + gap, y: at.y, yaw: bobFacing });
    const view = f.tick(f.ann, a, { x: at.x, y: at.y, yaw: EAST });
    return { a, b, at, view };
  };
  f.duel = (a, b, ours = ['loaner'], theirs = ['loaner']) => {
    const sent = f.pvp.challenge(f.ann, { shiftId: a.shiftId, target: 'bob', bugs: ours });
    return f.pvp.acceptChallenge(f.bob, { shiftId: b.shiftId, challengeId: sent.challenge.id, bugs: theirs });
  };
  f.collect = (p, s, units) => { // put acid in a miner's bucket directly (the bucket rules are tested elsewhere)
    const cur = f.mines.doc.active[p.id]; f.mines.commit(p.id, { ...cur, collected: units * 1000 });
  };
  return f;
}

test('everyone on shift today shares the tunnels and sees each other; a different day is a different mine', (t) => {
  const f = fixture(t);
  const { view } = f.setup();
  assert.equal(view.others.length, 1);
  assert.equal(view.others[0].id, 'bob'); assert.equal(view.others[0].name, 'BOB');
  assert.equal(view.shield, null);
  // A stale miner (no report for a while) drops out of view.
  f.clock.now += PVP.staleMs + 1;
  const a2 = f.mines.doc.active.ann;
  assert.equal(f.tick(f.ann, { shiftId: a2.id }, { x: f.pvp.presence.get('ann').x, y: f.pvp.presence.get('ann').y, yaw: EAST }).others.length, 0);
});

test('other miners see the bug’s evolution without its inventory cosmetics', (t) => {
  const f = fixture(t);
  f.barn.layEgg('bob');
  f.clock.now = f.barn.doc.pens.bob.hatchAt;
  const { species, name } = f.barn.refresh('bob');
  f.barn.styleOf = () => ({ bughat: { id: 'bughat-cowboy', shape: 'cowboy' } });
  const { a, at, view } = f.setup();
  const variety = f.barn.doc.pens.bob.variety; // its own look (engine/variety.js) shows; the store's hat does not
  assert.ok(variety?.base);
  assert.deepEqual(view.others[0].bug, { species, name, style: { variety } });

  f.barn.doc.pens.bob.evo = 1;
  const otherBug = () => f.tick(f.ann, a, { x: at.x, y: at.y, yaw: EAST }).others[0].bug;
  assert.deepEqual(otherBug(), { species, name, style: { evo: 1, variety } });
  f.barn.doc.pens.bob.botched = 'haywire';
  assert.deepEqual(otherBug(), { species, name, style: { evo: 1, botched: 'haywire', variety } });
});

test('positions are checked: no walking through rock, no teleporting, but a reload restarts at the elevator', (t) => {
  const f = fixture(t);
  const a = f.clockIn(f.ann);
  f.tick(f.ann, a, { x: 1, y: 1, yaw: 0, fresh: true });
  const at = f.spot(a);
  const jump = f.tick(f.ann, a, { x: at.x, y: at.y, yaw: 0 }); // far, immediately
  assert.deepEqual(jump.snap, { x: 1, y: 1 });
  f.clock.now += 250;
  const wall = at.grid.findIndex((row) => row[0] === 1);
  const rock = f.tick(f.ann, a, { x: 0, y: wall, yaw: 0 });
  assert.ok(rock.snap);
  f.clock.now += 60000;
  assert.equal(f.tick(f.ann, a, { x: at.x, y: at.y, yaw: 0 }).snap, undefined);
  assert.equal(f.tick(f.ann, a, { x: 1, y: 1, yaw: 0, fresh: true }).snap, undefined, 'back at the elevator after a reload');
});

test('sustained running survives normal and delayed heartbeats without allowing teleports or rock positions', (t) => {
  for (const diagonal of [1, .75 * Math.SQRT2]) {
    const f = fixture(t), a = f.clockIn(f.ann);
    const { key } = f.pvp.maze(f.mines.doc.active.ann);
    // A long corridor isolates speed from turns; forward+strafe can also align along it at a 45-degree yaw.
    const grid = [Array(50).fill(1), [1, ...Array(48).fill(0), 1], Array(50).fill(1)];
    f.pvp.mazes.set(key, { grid, start: { x: 1, y: 1 } });
    let x = 1;
    f.tick(f.ann, a, { x, y: 1, yaw: EAST, fresh: true });
    for (const ms of [...Array(8).fill(250), 1500, 5000, ...Array(8).fill(250)]) {
      f.clock.now += ms; x += (RUN_SPEED * diagonal / 2.2) * ms / 1000;
      assert.equal(f.tick(f.ann, a, { x, y: 1, yaw: EAST }).snap, undefined, `${diagonal} speed multiplier, ${ms}ms heartbeat`);
      assert.equal(f.pvp.presence.get('ann').x, x);
    }
    const confirmed = { x, y: 1 };
    f.clock.now += 250;
    const tooFar = x + PVP.maxTilesPerSec * .25 + PVP.slackTiles + .01;
    assert.deepEqual(f.tick(f.ann, a, { x: tooFar, y: 1, yaw: EAST, fresh: true }).snap, confirmed, 'fresh does not excuse a jump away from the entrance');
    for (const y of [0, -1]) {
      f.clock.now += 1000;
      assert.deepEqual(f.tick(f.ann, a, { x, y, yaw: EAST }).snap, confirmed, 'rock and out-of-bounds destinations remain blocked');
    }
  }
});

test('an ambush from behind: victim\'s shift ends, attacker takes all their acid and $20-$100, logged on both sides', (t) => {
  const f = fixture(t, { rand: (n) => (n === 81 ? 43 : 0) }); // $20 + 43 = $63
  const { a, b, view } = f.setup();
  f.collect(f.bob, b, 30); f.collect(f.ann, a, 10);
  assert.deepEqual(view.ambush, { id: 'bob', name: 'BOB' });
  const annBefore = f.ann.bankroll, bobBefore = f.bob.bankroll;
  const r = f.pvp.ambush(f.ann, { shiftId: a.shiftId, target: 'bob' });
  assert.equal(r.raid.won, true); assert.equal(r.raid.cash, 63); assert.equal(r.raid.acid, 30); assert.equal(r.raid.gained, 30);
  assert.equal(r.collected, 40, 'the stolen acid is in the attacker\'s bucket');
  assert.equal(f.ann.bankroll, annBefore + 63); assert.equal(f.bob.bankroll, bobBefore - 63);
  assert.deepEqual(f.ann.txns.at(-1), { t: f.clock.now, type: 'pvp', amount: 63, note: 'Acid Mines: ambushed BOB', balance: f.ann.bankroll });
  assert.deepEqual(f.bob.txns.at(-1), { t: f.clock.now, type: 'pvp', amount: -63, note: 'Acid Mines: ambushed by ANN', balance: f.bob.bankroll });
  // Saved to disk together.
  const disk = JSON.parse(fs.readFileSync(path.join(f.dir, 'players.json'), 'utf8'));
  assert.equal(disk.ann.bankroll, f.ann.bankroll); assert.equal(disk.bob.bankroll, f.bob.bankroll);
  assert.ok(disk.ann.pvp.raids.includes(r.raid.id) && disk.bob.pvp.raids.includes(r.raid.id));
  // Bob's shift is over: his next report gets the receipt, and so does clocking in again (once).
  assert.equal(f.mines.doc.active.bob, undefined);
  const told = f.tick(f.bob, b, { x: 3, y: 1, yaw: 0 });
  assert.equal(told.ended, true); assert.equal(told.result.outcome, 'ambushed');
  assert.equal(told.result.amount, 0); assert.equal(told.result.pvp.cash, 63); assert.equal(told.result.pvp.by, 'ANN');
  assert.equal(f.mines.start(f.bob, V).result.outcome, 'ambushed');
  assert.ok(f.mines.start(f.bob, { ...V, afterShiftId: b.shiftId }).shiftId, 'then a fresh shift');
  assert.equal(f.bob.mining.shifts, 10, 'an ambush is not a finished shift');
});

test('cash is clamped to what the victim has (never below zero); stolen acid is capped by the attacker\'s bucket', (t) => {
  const f = fixture(t, { rand: (n) => n - 1 }); // roll $100
  const { a, b } = f.setup();
  f.accounts.change(f.bob, 35 - f.bob.bankroll, 'dev', 'set');
  f.collect(f.bob, b, 70); f.collect(f.ann, a, 50);
  const r = f.pvp.ambush(f.ann, { shiftId: a.shiftId, target: 'bob' });
  assert.equal(r.raid.cash, 35); assert.equal(f.bob.bankroll, 0);
  assert.equal(r.raid.gained, 50); assert.equal(r.raid.spilled, 20);
  assert.ok(r.result, 'a full bucket ends the attacker\'s shift and pays as usual');
  assert.equal(r.result.collected, 100);
  // A broke victim loses acid but no money, and nothing goes negative.
  const g = fixture(t, { rand: (n) => n - 1 });
  const s = g.setup();
  g.accounts.change(g.bob, -g.bob.bankroll, 'dev', 'broke');
  const z = g.pvp.ambush(g.ann, { shiftId: s.a.shiftId, target: 'bob' });
  assert.equal(z.raid.cash, 0); assert.equal(g.bob.bankroll, 0);
  assert.ok(!g.bob.txns.some((x) => x.type === 'pvp'), 'no zero-dollar ledger lines');
});

test('closing right up to an unaware miner from behind still allows an ambush', (t) => {
  const f = fixture(t);
  const { a, view } = f.setup({ gap: 0.2 });
  assert.deepEqual(view.ambush, { id: 'bob', name: 'BOB' });
  assert.equal(view.battle, undefined);
  assert.ok(f.pvp.ambush(f.ann, { shiftId: a.shiftId, target: 'bob' }).raid);
});

test('no ambush when the victim has seen you, is facing you, is shielded, or you are the victim', (t) => {
  const f = fixture(t);
  const { a } = f.setup({ bobFacing: WEST }); // bob looking straight at ann: that is a battle, not an ambush
  assert.throws(() => f.pvp.ambush(f.ann, { shiftId: a.shiftId, target: 'bob' }), /Too late/);
  assert.throws(() => f.pvp.ambush(f.ann, { shiftId: a.shiftId, target: 'ann' }), /yourself/);
  // Bob looked back a moment ago and turned away again: he knows ann is there, so closing in is a battle, not an ambush.
  const meet = (wait) => {
    const g = fixture(t);
    const s = g.setup({ bobFacing: WEST, gap: 2 }); // they see each other from two tiles apart
    g.clock.now += 250; g.tick(g.bob, s.b, { x: s.at.x + 2, y: s.at.y, yaw: EAST }); // bob turns his back
    g.clock.now += wait; g.tick(g.bob, s.b, { x: s.at.x + 2, y: s.at.y, yaw: EAST });
    g.clock.now += 1000; return g.tick(g.ann, s.a, { x: s.at.x + 1.4, y: s.at.y, yaw: EAST });
  };
  const soon = meet(500);
  assert.equal(soon.ambush, null); assert.equal(soon.challengeTarget.id, 'bob', 'he saw her a second ago');
  const later = meet(PVP.awareMs + 500);
  assert.deepEqual(later.ambush, { id: 'bob', name: 'BOB' }, 'after a few seconds he forgets she was there');
  assert.equal(later.battle, undefined);
});

test('greenhorns, guests and the elevator landing are off limits (both ways)', (t) => {
  const f = fixture(t);
  f.bob.mining.shifts = 1;
  const { a, view } = f.setup();
  assert.equal(view.ambush, null); assert.equal(view.others[0].shield, 'greenhorn');
  assert.throws(() => f.pvp.ambush(f.ann, { shiftId: a.shiftId, target: 'bob' }), /Too late/);
  const g = fixture(t);
  g.bob.createdAt = g.clock.now - 3600e3; // an hour-old account (an alt)
  assert.equal(g.setup().view.others[0].shield, 'greenhorn');
  const h = fixture(t);
  h.bob.kind = 'guest'; delete h.bob.login;
  assert.equal(h.setup().view.others[0].shield, 'greenhorn');
  // Fresh off the elevator: protected for the grace period even away from the landing.
  const e = fixture(t);
  const a2 = e.clockIn(e.ann), b2 = e.clockIn(e.bob);
  e.tick(e.ann, a2, { x: 1, y: 1, yaw: 0, fresh: true }); e.tick(e.bob, b2, { x: 1, y: 1, yaw: 0, fresh: true });
  const v = e.tick(e.ann, a2, { x: 1, y: 1, yaw: 0 });
  assert.equal(v.shield, 'elevator'); assert.equal(v.others[0].shield, 'elevator');
});

test('the same two miners can only rob each other once every two hours; three cash losses a day at most', (t) => {
  const f = fixture(t);
  const { a } = f.setup();
  f.pvp.ambush(f.ann, { shiftId: a.shiftId, target: 'bob' });
  const b2 = f.clockIn(f.bob); f.mines.start(f.bob, { ...V, afterShiftId: f.mines.doc.completed.bob.shiftId });
  const b3 = f.mines.doc.active.bob;
  f.tick(f.bob, { shiftId: b3.id }, { x: 1, y: 1, yaw: 0, fresh: true });
  f.clock.now += 60000;
  const at = f.spot(a);
  f.tick(f.bob, { shiftId: b3.id }, { x: at.x + 0.6, y: at.y, yaw: EAST });
  const v = f.tick(f.ann, a, { x: at.x, y: at.y, yaw: EAST });
  assert.equal(v.ambush, null); assert.equal(v.others[0].cooling, true);
  assert.ok(b2);
  // Cash cap: a victim who has already lost money three times today still loses acid, but no more cash.
  const g = fixture(t);
  g.pvp.doc.losses.bob = { day: '2026-11-12', n: PVP.maxCashLossesPerDay };
  const s = g.setup(); g.collect(g.bob, s.b, 20);
  const before = g.bob.bankroll;
  const r = g.pvp.ambush(g.ann, { shiftId: s.a.shiftId, target: 'bob' });
  assert.equal(r.raid.cash, 0); assert.equal(r.raid.cashCapped, true); assert.equal(r.raid.acid, 20);
  assert.equal(g.bob.bankroll, before);
});

test('after a miner accepts a matching challenge, the ring fight starts; mining waits; miners line up moves and the fight keeps its own time', (t) => {
  const f = fixture(t);
  f.barn.doc.pens.ann = { stage: 'creature', species: 'manticora', name: 'Manticora I', xp: 40 * 16, bornAt: f.clock.now, fedAt: f.clock.now, stats: { hunger: { v: 80, at: f.clock.now }, mood: { v: 80, at: f.clock.now }, clean: { v: 80, at: f.clock.now } }, cool: {} };
  const { a, b, at, view } = f.setup({ bobFacing: WEST });
  assert.equal(view.battle, undefined);
  assert.deepEqual(view.challengeTarget, { id: 'bob', name: 'BOB', maxSize: 1 });
  f.duel(a, b, [idOf(f.barn.doc.pens.ann)]);
  const live = f.pvp.view(f.ann).battle;
  const id = live.id, battle = f.pvp.battles.get(id);
  assert.equal(live.kind, 'mine'); assert.equal(live.live, true);
  assert.equal(live.you.name, 'Manticora I'); assert.equal(live.you.level, 5);
  assert.deepEqual(live.moves.map((m) => m.id), ['basic', 'technique', 'coverage', 'normal'], 'what a level 5 bug carries in its unlocked ring deck');
  assert.equal(live.them.name, 'Gerald (on loan)', 'a miner with no bug can borrow Gerald for a 1v1');
  assert.throws(() => f.mines.extract(f.ann, a.shiftId, { ...V, action: 'start', poolId: 'p0' }), /./);
  // Frozen in place while fighting.
  f.clock.now += 250; f.tick(f.ann, a, { x: at.x - 0.8, y: at.y, yaw: EAST });
  assert.equal(f.pvp.presence.get('ann').x, at.x);
  assert.throws(() => f.pvp.move(f.ann, { battleId: id, moves: ['capstone'] }), /does not know/);
  assert.deepEqual(f.pvp.move(f.ann, { battleId: id, moves: ['coverage'] }).battle.queue, ['coverage']);
  assert.equal(battle.fight.S.turn, 0, 'nothing happens until the first beat');
  f.clock.now = battle.fight.nextAt; f.tick(f.bob, b, { x: 0, y: 0, yaw: 0 });
  assert.equal(battle.fight.S.round, 1, 'one simultaneous round per beat');
  const later = f.pvp.battleView(battle, 'ann', 0);
  assert.ok(later.rounds.length >= 1 && later.rounds.every((r) => r.line));
  assert.equal(f.pvp.battleView(battle, 'ann', later.rounds.length).rounds.length, 0, 'only the blows the page has not seen');
});

test('mine challenges lock an exact 1v1, 2v2 or 3v3 and honor each side\'s picks in order', (t) => {
  for (const size of [1, 2, 3]) {
    const f = fixture(t);
    const add = (pid, offset, species) => f.barn.adopt(pid, { wildId: 'w' + offset, battleId: 'b' + offset, species, level: 3 });
    const roster = {};
    for (const pid of ['ann', 'bob']) {
      for (const [i, species] of ['manticora', 'mantispa', 'sagra', 'lamprima'].entries()) {
        f.clock.now += 100;
        f.barn.doc.stalls[pid] = 4;
        add(pid, f.clock.now + i, species);
      }
      roster[pid] = f.barn.bugs(pid).map(idOf);
    }
    const { a, b, view } = f.setup({ bobFacing: WEST });
    assert.equal(view.challengeTarget.maxSize, 3);
    assert.deepEqual(view.challengeParty.map(pen => pen.id), roster.ann.slice(0, 3));
    const ours = [roster.ann[2], roster.ann[0], roster.ann[1]].slice(0, size);
    const theirs = [roster.bob[1], roster.bob[2], roster.bob[0]].slice(0, size);
    const send = (bugs) => f.pvp.challenge(f.ann, { shiftId: a.shiftId, target: 'bob', bugs });
    assert.throws(() => send([roster.ann[3]]), /no longer in the mine party/);
    assert.throws(() => send([ours[0], ours[0]]), /different bugs/);
    const sent = send(ours);
    assert.equal(send(ours).challenge.id, sent.challenge.id, 'retry keeps the original invite');
    assert.equal(sent.battle, undefined);
    assert.deepEqual(f.pvp.view(f.bob).challenge, { id: sent.challenge.id, name: 'ANN', size, incoming: true });
    const acceptance = { shiftId: b.shiftId, challengeId: sent.challenge.id };
    const accept = (bugs) => f.pvp.acceptChallenge(f.bob, { ...acceptance, bugs });
    assert.throws(() => accept(size === 1 ? roster.bob.slice(0, 2) : theirs.slice(1)), /same number/);
    assert.equal(f.pvp.battles.size, 0);
    const { battle } = accept(theirs);
    const fight = f.pvp.battles.get(battle.id).fight;
    assert.deepEqual(fight.S.party.map(team => team.map(pen => pen.id)), [ours, theirs]);
    assert.deepEqual(fight.squadEnabled, [size > 1, size > 1]);
    assert.equal(accept(theirs).battle.id, battle.id, 'retry reads the same fight');
    assert.equal(f.pvp.view(f.ann).challenge, null);
  }
});

test('mine challenges can be declined, withdrawn and expire without starting a fight', (t) => {
  const f = fixture(t);
  const { a, b, at } = f.setup({ bobFacing: WEST });
  const send = () => f.pvp.challenge(f.ann, { shiftId: a.shiftId, target: 'bob', bugs: ['loaner'] }).challenge.id;
  const decline = (challengeId) => f.pvp.cancelChallenge(f.bob, { shiftId: b.shiftId, challengeId });
  const accept = (challengeId) => f.pvp.acceptChallenge(f.bob, { shiftId: b.shiftId, challengeId, bugs: ['loaner'] });
  let id = send();
  assert.equal(decline(id).challenge, null);
  assert.throws(() => accept(id), /challenge is gone/);
  id = send();
  assert.equal(f.pvp.cancelChallenge(f.ann, { shiftId: a.shiftId, challengeId: id }).challenge, null);
  assert.throws(() => accept(id), /challenge is gone/);
  id = send();
  f.clock.now += 250;
  f.tick(f.ann, a, { x: at.x - 0.35, y: at.y, yaw: EAST });
  assert.throws(() => accept(id), /challenge is gone/);
  f.clock.now += 250;
  f.tick(f.ann, a, { x: at.x, y: at.y, yaw: EAST });
  id = send();
  for (let i = 0; i < PVP.challengeMs / 500; i++) {
    f.clock.now += 500;
    f.tick(f.ann, a, { x: at.x, y: at.y, yaw: EAST });
    f.tick(f.bob, b, { x: at.x + 0.6, y: at.y, yaw: WEST });
  }
  assert.throws(() => accept(id), /challenge is gone/);
  assert.equal(f.pvp.battles.size, 0);
});

test('the battle winner takes acid, $20-$100 and every tobacco product; duplicates get smoked', (t) => {
  const f = fixture(t, { rand: (n) => (n === 81 ? 10 : 0) });
  f.shop.inv('bob').own = { 'tob-cigar': 1, 'tob-rollie': 1, 'hat-cowboy': 1 };
  f.shop.inv('ann').own = { 'tob-rollie': 1 };
  const { a, b } = f.setup({ bobFacing: WEST });
  f.collect(f.bob, b, 25);
  const battle = f.pvp.battles.get(f.duel(a, b).battle.id), bobSide = battle.a === 'bob' ? 0 : 1;
  const before = { ann: f.ann.bankroll, bob: f.bob.bankroll };
  let annSees = null; // the report on which ann's page hears she won
  // bob's bug is on its last legs; both miners stay and leave it to the bugs
  for (let i = 0; i < 40 && !battle.over; i++) { battle.fight.S.hp[bobSide] = 1; battle.fight.S.hp[1 - bobSide] = battle.fight.S.maxHp[1 - bobSide]; f.clock.now = battle.fight.nextAt; const seen = f.tick(f.ann, a, { x: 0, y: 0, yaw: 0 }); if (seen.notice) annSees = seen; if (!battle.over) f.tick(f.bob, b, { x: 0, y: 0, yaw: 0 }); }
  const end = f.pvp.battleView(battle, 'bob');
  assert.equal(end.live, false); assert.equal(end.result, 'lost'); assert.equal(end.over.won, false);
  const raid = end.over.raid;
  assert.equal(raid.cash, 30); assert.equal(raid.acid, 25);
  assert.deepEqual(raid.tobacco, ['Big Cigar']); assert.deepEqual(raid.smoked, ['Hand-Rolled Cigarette']);
  assert.deepEqual(f.shop.doc.inv.bob.own, { 'hat-cowboy': 1 }, 'only the tobacco goes');
  assert.deepEqual(f.shop.doc.inv.ann.own, { 'tob-rollie': 1, 'tob-cigar': 1 });
  assert.equal(f.ann.bankroll, before.ann + 30); assert.equal(f.bob.bankroll, before.bob - 30);
  assert.equal(f.mines.doc.active.ann.collected, 25000);
  assert.equal(f.mines.doc.completed.bob.result.outcome, 'defeated');
  assert.deepEqual(f.mines.doc.completed.bob.result.pvp.tobacco.sort(), ['Big Cigar', 'Hand-Rolled Cigarette']);
  const bobSees = f.tick(f.bob, b, { x: 1, y: 1, yaw: 0 });
  assert.equal(bobSees.battle.over.won, false); assert.equal(bobSees.result.outcome, 'defeated');
  assert.equal(annSees.battle.over.won, true); assert.equal(annSees.notice.won, true);
  assert.equal(annSees.shift.collected, 25);
});

test('a round waits for the miners to pick (their bugs never pick for them); a disconnect forfeits', (t) => {
  const f = fixture(t);
  const { a, b } = f.setup({ bobFacing: WEST });
  const id = f.duel(a, b).battle.id, battle = f.pvp.battles.get(id);
  f.clock.now += FIGHT.introMs; f.tick(f.bob, b, { x: 0, y: 0, yaw: 0 }); f.tick(f.ann, a, { x: 0, y: 0, yaw: 0 });
  assert.equal(battle.fight.S.round, 0, 'nobody picked, so round 1 is still waiting');
  assert.ok(battle.fight.nextAt - f.clock.now > FIGHT.pickMs - 10_000, 'for about five minutes');
  // Bob stops reporting: after the disconnect window he forfeits and loses the spoils.
  for (let i = 0; i < 4; i++) { f.clock.now += 5000; f.tick(f.ann, a, { x: 0, y: 0, yaw: 0 }); }
  assert.equal(battle.over.reason, 'disconnect');
  assert.equal(battle.over.winner, battle.a === 'ann' ? 'a' : 'b');
  assert.equal(f.pvp.battleView(battle, 'ann').result, 'won');
  assert.equal(f.mines.doc.active.bob, undefined);
});

test('clocking out mid-battle is a forfeit', (t) => {
  const f = fixture(t);
  const { a, b } = f.setup({ bobFacing: WEST });
  f.duel(a, b);
  const out = f.pvp.forfeit('bob');
  assert.equal(out.over.reason, 'forfeit');
  const r = f.mines.quit(f.bob, b.shiftId, V);
  assert.equal(r.result.outcome, 'defeated');
});

test('a crash in the middle of a raid finishes on restart without paying twice', (t) => {
  const f = fixture(t, { rand: (n) => (n === 81 ? 30 : 0) });
  const { a, b } = f.setup();
  f.collect(f.bob, b, 40);
  // Crash right after the money moved: the raid record is on disk without its last steps.
  const realShop = f.pvp.shop; let crashed = false;
  f.pvp.save = function save() { this.store.saveDoc('pvp', this.doc); if (this.doc.raids && Object.values(this.doc.raids).some((r) => r.steps.money && !r.steps.shop) && !crashed) { crashed = true; throw new Error('power cut'); } };
  assert.throws(() => f.pvp.ambush(f.ann, { shiftId: a.shiftId, target: 'bob' }), /power cut/);
  assert.ok(realShop);
  const annMoney = f.ann.bankroll, bobMoney = f.bob.bankroll;
  f.boot(); // restart: everything reloads from disk and recover() runs
  const raid = Object.values(f.pvp.doc.raids)[0];
  assert.equal(raid.done, true);
  assert.equal(f.store.players.ann.bankroll, annMoney); assert.equal(f.store.players.bob.bankroll, bobMoney);
  assert.equal(f.store.players.ann.bankroll - 1000, 50); // paid once: $20 + 30
  assert.equal(f.mines.doc.active.ann.collected, 40000);
  // Replaying the whole raid again changes nothing.
  raid.steps = {}; raid.done = false; f.pvp.apply(raid);
  assert.equal(f.store.players.ann.bankroll, annMoney); assert.equal(f.mines.doc.active.ann.collected, 40000);
});

test('HTTP: tick, ambush, challenge and move are signed-in only and validate their input', async (t) => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-pvp-http-'));
  const { app, shutdown } = createApp({ dataDir, devLogin: true, env: {} });
  const server = await new Promise((res) => { const x = app.listen(0, () => res(x)); });
  const root = `http://127.0.0.1:${server.address().port}`, base = `${root}/api`;
  t.after(() => { server.close(); shutdown(); fs.rmSync(dataDir, { recursive: true, force: true }); });
  assert.equal((await fetch(`${base}/mines/pvp/tick`, { method: 'POST' })).status, 401);
  const login = await fetch(root + '/auth/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Ann', email: 'ann@x.test' }) });
  const cookie = login.headers.get('set-cookie').split(';')[0];
  const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify(body) }).then(async (r) => ({ status: r.status, body: await r.json() }));
  const s = (await post('/mines/start', V)).body;
  const tick = await post('/mines/pvp/tick', { ...V, shiftId: s.shiftId, x: 1, y: 1, yaw: 0, fresh: true });
  assert.equal(tick.status, 200); assert.deepEqual(tick.body.others, []); assert.equal(tick.body.shield, 'greenhorn');
  assert.equal((await post('/mines/pvp/tick', { shiftId: s.shiftId })).body.code, 'mine_reload');
  assert.equal((await post('/mines/pvp/ambush', { shiftId: s.shiftId, target: 'nobody' })).status, 409);
  assert.equal((await post('/mines/pvp/challenge', { shiftId: s.shiftId, target: 'nobody', bugs: ['loaner'] })).status, 409);
  assert.equal((await post('/mines/pvp/challenge/accept', { shiftId: s.shiftId, challengeId: 'gone', bugs: ['loaner'] })).status, 409);
  assert.equal((await post('/mines/pvp/challenge/cancel', { shiftId: s.shiftId, challengeId: 'gone' })).body.challenge, null);
  assert.equal((await post('/mines/pvp/move', { battleId: 'x', moves: ['basic'] })).status, 409);
  assert.equal((await post('/mines/pvp/forfeit', {})).body.battle, null);
});

test('v89 dances: only the nine known ids reach the other miners, walking or a battle ends one, switching is rate limited', (t) => {
  const f = fixture(t);
  const { a, b, at } = f.setup({ bobFacing: EAST, gap: 2.5 }); // not touching: no battle, no ambush
  const bobAt = { x: at.x + 2.5, y: at.y, yaw: EAST }, annAt = { x: at.x, y: at.y, yaw: EAST };
  f.clock.now += 250;
  f.tick(f.bob, b, bobAt, { dance: 'tuktuk' });
  let seen = f.tick(f.ann, a, annAt).others.find((o) => o.id === 'bob');
  assert.equal(seen.dance, 'tuktuk', 'ann sees bob dancing');
  // junk ids, objects, prototype names and long strings never pass
  for (const junk of ['moonwalk', { id: 'robot' }, '__proto__', 'constructor', 'x'.repeat(5000), 7, true]) {
    f.clock.now += 1000;
    const v = f.tick(f.bob, b, bobAt, { dance: junk });
    assert.equal(v.dance, null, `refused ${String(junk).slice(0, 20)}`);
  }
  // switching again inside the gap keeps the old dance; after it, the new one
  f.clock.now += 1000; f.tick(f.bob, b, bobAt, { dance: 'robot' });
  f.clock.now += PVP.danceGapMs - 100; assert.equal(f.tick(f.bob, b, bobAt, { dance: 'spin' }).dance, 'robot', 'rate limited');
  f.clock.now += 200; assert.equal(f.tick(f.bob, b, bobAt, { dance: 'spin' }).dance, 'spin');
  // stopping is never rate limited
  assert.equal(f.tick(f.bob, b, bobAt, {}).dance, null);
  // walking ends it, even if the page still says it's dancing
  f.clock.now += 1000; f.tick(f.bob, b, bobAt, { dance: 'disco' });
  f.clock.now += 250; assert.equal(f.tick(f.bob, b, { ...bobAt, x: bobAt.x + 0.3 }, { dance: 'disco' }).dance, null, 'moved: no dance');
  seen = f.tick(f.ann, a, annAt).others.find((o) => o.id === 'bob');
  assert.equal(seen.dance, null);
});

test('v89 dances do not change who can ambush whom, and a battle ends the dance', (t) => {
  const f = fixture(t);
  const { a, b, at, view } = f.setup(); // ann right behind bob, both facing east
  assert.deepEqual(view.ambush, { id: 'bob', name: 'BOB' });
  f.clock.now += 250;
  f.tick(f.bob, b, { x: at.x + 0.6, y: at.y, yaw: EAST }, { dance: 'spin' }); // spinning on the floor is still facing east
  const v = f.tick(f.ann, a, { x: at.x, y: at.y, yaw: EAST }, { dance: 'hipthrust' });
  assert.deepEqual(v.ambush, { id: 'bob', name: 'BOB' }, 'a dancing miner can still be stabbed from behind');
  assert.equal(v.others[0].dance, 'spin');
  // bob turns round and accepts a challenge, so both dances stop
  f.clock.now += 250;
  const bv = f.tick(f.bob, b, { x: at.x + 0.6, y: at.y, yaw: WEST }, { dance: 'spin' });
  assert.equal(bv.challengeTarget.id, 'ann');
  assert.ok(f.duel(a, b).battle, 'battle started');
  f.clock.now += 250;
  assert.equal(f.tick(f.bob, b, { x: at.x + 0.6, y: at.y, yaw: WEST }, { dance: 'spin' }).dance, null, 'no dancing mid-battle');
  assert.equal(f.tick(f.ann, a, { x: at.x, y: at.y, yaw: EAST }, { dance: 'robot' }).dance, null);
});

test('v89 dances do not touch acid, money or the bucket', (t) => {
  const f = fixture(t);
  const { a, b, at } = f.setup({ gap: 2.5 });
  f.collect(f.ann, a, 12);
  const before = JSON.stringify([f.ann.bankroll, f.bob.bankroll, f.mines.doc.active.ann.collected, f.ann.txns?.length]);
  for (let i = 0; i < 20; i++) { f.clock.now += 500; f.tick(f.ann, a, { x: at.x, y: at.y, yaw: EAST }, { dance: ['robot', 'tuktuk', 'swing'][i % 3] }); f.tick(f.bob, b, { x: at.x + 2.5, y: at.y, yaw: EAST }); }
  assert.equal(JSON.stringify([f.ann.bankroll, f.bob.bankroll, f.mines.doc.active.ann.collected, f.ann.txns?.length]), before);
});

// ----- idle shifts (the heartbeat stops from a hidden tab; the server clocks out a shift nobody is at) -----
const freezeMaze = (m) => { for (const rows of [m.grid, m.dist]) { rows.forEach((r) => Object.freeze(r)); Object.freeze(rows); } Object.freeze(m.start); return m; };
const IDLE = PVP.idleShiftMs;

test('a shift with no heartbeat for 10 minutes is clocked out the way quitting does it, and the receipt waits for the miner', (t) => {
  const f = fixture(t);
  const a = f.clockIn(f.ann), b = f.clockIn(f.bob);
  const maze = freezeMaze(shiftMazeOf(a)); // nothing here may write to the cached maze
  f.tick(f.ann, a, { x: 1, y: 1, yaw: 0, fresh: true }); f.tick(f.bob, b, { x: 1, y: 1, yaw: 0, fresh: true });
  f.collect(f.ann, a, 12); f.collect(f.bob, b, 12);
  // Bob keeps reporting, Ann goes quiet (a hidden tab).
  for (let i = 0; i < 12; i++) { f.clock.now += 60000; f.tick(f.bob, b, { x: 1, y: 1, yaw: 0 }); f.pvp.sweep(); if (i < 8) assert.ok(f.mines.doc.active.ann, `still on shift after ${i + 1} min`); }
  assert.ok(!f.mines.doc.active.ann, 'ann clocked out');
  assert.ok(f.mines.doc.active.bob, 'bob, still reporting, is not');
  assert.equal(f.mines.doc.completed.ann.shiftId, a.shiftId);
  assert.ok(f.mines.doc.completed.ann.result, 'what she had in the bucket is settled, not thrown away');
  // Exactly what clocking out by hand pays: the same settle() on the same bucket.
  const quit = f.mines.quit(f.bob, b.shiftId, V);
  assert.equal(quit.result.collected, 12);
  assert.equal(f.mines.doc.completed.ann.result.amount, quit.result.amount, 'same pay as a manual clock-out');
  assert.equal(f.mines.doc.completed.ann.result.collected, 12);
  // her page comes back: the heartbeat says the shift ended and carries the receipt
  const back = f.tick(f.ann, a, { x: 1, y: 1, yaw: 0 });
  assert.equal(back.ended, true); assert.equal(back.result.collected, 12);
  // a second look pays nothing more
  const bal = f.ann.bankroll; f.clock.now += IDLE; f.pvp.sweep(); f.pvp.sweep();
  assert.equal(f.ann.bankroll, bal);
  assert.equal(shiftMazeOf(a), maze, 'the cached maze is the one that was frozen, and nothing threw writing to it');
});

test('idle clock-out leaves an empty bucket empty-handed, and a miner who keeps reporting is never clocked out', (t) => {
  const f = fixture(t);
  const a = f.clockIn(f.ann); f.tick(f.ann, a, { x: 1, y: 1, yaw: 0, fresh: true });
  const before = JSON.stringify([f.ann.bankroll, f.ann.txns]);
  for (let i = 0; i < 20; i++) { f.clock.now += 20000; f.tick(f.ann, a, { x: 1, y: 1, yaw: 0 }); f.pvp.sweep(); }
  assert.ok(f.mines.doc.active.ann || f.mines.doc.completed?.ann, 'reporting every 20 s for 6+ minutes');
  f.clock.now = a.startedAt + 29 * 60000; f.tick(f.ann, a, { x: 1, y: 1, yaw: 0 }); // 30 minutes would end it on its own, so stop just short
  f.clock.now += IDLE + 1; f.pvp.sweep();
  assert.ok(!f.mines.doc.active.ann);
  assert.equal(f.mines.doc.completed.ann.result, null, 'nothing mined, nothing paid');
  assert.equal(JSON.stringify([f.ann.bankroll, f.ann.txns]), before, 'no money moved');
});

test('idle clock-out waits out a bug battle and the El Halo room, and a restart gives everyone a fresh ten minutes', (t) => {
  const f = fixture(t);
  const a = f.clockIn(f.ann); f.tick(f.ann, a, { x: 1, y: 1, yaw: 0, fresh: true });
  f.collect(f.ann, a, 5);
  f.pvp.exempt = (id) => id === 'ann';
  f.clock.now += IDLE * 2; f.pvp.sweep();
  assert.ok(f.mines.doc.active.ann, 'in the El Halo room: not idle');
  f.pvp.exempt = () => false; f.pvp.idleCheckedAt = -Infinity;
  f.pvp.inBattle.set('ann', 'x');
  f.pvp.sweep();
  assert.ok(f.mines.doc.active.ann, 'in a battle: the battle has its own disconnect rule');
  f.pvp.inBattle.delete('ann'); f.pvp.idleCheckedAt = -Infinity;
  // a restart: a new Pvp does not know when anyone was last heard, so it starts the clock when it boots
  f.pvp = new Pvp({ store: f.store, accounts: f.accounts, mines: f.mines, shop: f.shop, barn: f.barn, avatars: null, now: () => f.clock.now, randInt: (n) => f.rand(n) });
  f.pvp.sweep();
  assert.ok(f.mines.doc.active.ann, 'just booted: not yet');
  f.clock.now += IDLE - 1000; f.pvp.sweep();
  assert.ok(f.mines.doc.active.ann, 'not yet');
  f.clock.now += PVP.idleCheckMs + 2000; f.pvp.sweep();
  assert.ok(!f.mines.doc.active.ann, 'ten minutes after the boot');
});

test('the idle sweep is cheap: it looks at most every 30 seconds', (t) => {
  const f = fixture(t);
  const a = f.clockIn(f.ann); f.tick(f.ann, a, { x: 1, y: 1, yaw: 0, fresh: true });
  f.clock.now += IDLE + 1; f.pvp.idleCheckedAt = f.clock.now - 1000;
  f.pvp.sweep();
  assert.ok(f.mines.doc.active.ann, 'checked a second ago');
  f.clock.now += PVP.idleCheckMs; f.pvp.sweep();
  assert.ok(!f.mines.doc.active.ann);
});
