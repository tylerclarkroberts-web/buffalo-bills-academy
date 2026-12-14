// After STEEZE is healed at the Bug Center, the heal itself is unchanged, but Nurse Hikari
// shows a flushed portrait and one bashful line. Other species are untouched.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, RECOVER_MS, FAST_HEAL_COST } from '../server/barn.js';
import { STEEZE_ID } from '../server/engine/steeze.js';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-hikai-steeze-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2026-11-27T19:00:00Z') }, now = () => clock.now;
  const store = new Store(dir), accounts = new Accounts({ store, now });
  const barn = new Barn({ store, accounts, now, incubateMs: 1000, eggInt: (n) => (n === 100000 ? 99999 : 0) });
  const player = (id) => {
    const p = store.players[id] = { id, name: id.toUpperCase(), kind: 'password', login: { username: id }, createdAt: clock.now - 30 * 86400e3 };
    accounts.ensure(p); p.bankroll = 2000; p.mining.shifts = 10; store.savePlayers();
    return p;
  };
  const catchBug = (id, species, tag) => barn.adopt(id, { wildId: `w-${tag}`, battleId: `b-${tag}`, species, level: 5 });
  return { dir, clock, store, accounts, barn, player, catchBug };
}

function faint(f, playerId) {
  const pen = f.barn.doc.pens[playerId];
  pen.faintedAt = f.clock.now;
  f.barn.save();
  return pen;
}

test('healing STEEZE costs, waits, and recovers the same as any other bug; the flavor is client-only', (t) => {
  const f = fixture(t);
  f.player('ann');
  f.player('bob');
  f.catchBug('ann', STEEZE_ID, 'steeze');
  f.catchBug('bob', 'onymacris', 'ony');
  faint(f, 'ann');
  faint(f, 'bob');

  const moneyA = f.store.players.ann.bankroll, moneyB = f.store.players.bob.bankroll;
  const viewA = f.barn.view('ann').pen, viewB = f.barn.view('bob').pen;
  assert.equal(viewA.species, STEEZE_ID);
  assert.equal(viewA.recoverMs, viewB.recoverMs);
  assert.equal(viewA.healCost, viewB.healCost);
  assert.equal(viewA.healCost, FAST_HEAL_COST);
  assert.throws(() => f.barn.heal('ann'), (e) => e.status === 409 && /60 more minutes/.test(e.message));
  assert.throws(() => f.barn.heal('bob'), (e) => e.status === 409 && /60 more minutes/.test(e.message));
  assert.ok(f.barn.doc.pens.ann.faintedAt);
  assert.ok(f.barn.doc.pens.bob.faintedAt);
  assert.equal(f.store.players.ann.bankroll, moneyA);
  assert.equal(f.store.players.bob.bankroll, moneyB);

  const paidA = f.barn.heal('ann', { pay: true });
  const paidB = f.barn.heal('bob', { pay: true });
  assert.deepEqual(
    { healed: paidA.healed, cost: paidA.cost, fainted: paidA.pen.fainted, health: paidA.pen.health },
    { healed: paidB.healed, cost: paidB.cost, fainted: paidB.pen.fainted, health: paidB.pen.health },
  );
  assert.equal(paidA.healed, true);
  assert.equal(paidA.cost, FAST_HEAL_COST);
  assert.equal(paidA.pen.fainted, false);
  assert.equal(paidA.pen.health, 100);
  assert.equal(f.store.players.ann.bankroll, moneyA - FAST_HEAL_COST);
  assert.equal(f.store.players.bob.bankroll, moneyB - FAST_HEAL_COST);
  assert.equal(f.barn.doc.pens.ann.heals, 1);
  assert.equal(f.barn.doc.pens.bob.heals, 1);
  assert.equal(f.barn.doc.pens.ann.faintedAt, undefined);
  assert.equal('flushed' in paidA, false, 'the server heal result has no flavor flag');
  assert.equal('aftercare' in paidA, false);

  // A second, already-healthy visit is a no-op for both, same as usual.
  assert.deepEqual(
    { healed: f.barn.heal('ann').healed, cost: f.barn.heal('ann').cost, heals: f.barn.doc.pens.ann.heals },
    { healed: false, cost: 0, heals: 1 },
  );
  assert.deepEqual(
    { healed: f.barn.heal('bob').healed, cost: f.barn.heal('bob').cost, heals: f.barn.doc.pens.bob.heals },
    { healed: false, cost: 0, heals: 1 },
  );

  // Free path after an hour of rest is also the same.
  faint(f, 'ann'); faint(f, 'bob');
  f.clock.now += RECOVER_MS;
  const freeA = f.barn.heal('ann'), freeB = f.barn.heal('bob');
  assert.deepEqual(
    { healed: freeA.healed, cost: freeA.cost, fainted: freeA.pen.fainted, bankroll: f.store.players.ann.bankroll },
    { healed: true, cost: 0, fainted: false, bankroll: moneyA - FAST_HEAL_COST },
  );
  assert.deepEqual(
    { healed: freeB.healed, cost: freeB.cost, fainted: freeB.pen.fainted, bankroll: f.store.players.bob.bankroll },
    { healed: true, cost: 0, fainted: false, bankroll: moneyB - FAST_HEAL_COST },
  );
  assert.equal(f.barn.doc.pens.ann.heals, 2);
  assert.equal(f.barn.doc.pens.bob.heals, 2);
});
