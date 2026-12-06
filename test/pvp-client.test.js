import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPvpClient, minerHint, PVP_TICK_MS, PVP_BATTLE_TICK_MS } from '../client/src/mines/pvpClient.js';

test('nearby miners show the action or protection that applies to the miner in view', () => {
  const grid = [[0, 0, 0, 0, 1, 0]], east = -Math.PI / 2;
  const pose = { x: 1, y: 0, yaw: east };
  const bob = { x: 3, y: 0, yaw: east, name: 'Bob' };
  const hint = (o = {}, view = {}) => minerHint({ others: [{ ...bob, ...o }], ...view }, pose, grid);
  assert.match(hint(), /ASSASSINATE/);
  assert.match(hint({ x: 1.5 }), /STAY BEHIND/, 'wait out a recent sighting when already close');
  assert.match(hint({ yaw: -east }), /FACE TO FACE/);
  assert.match(hint({ shield: 'elevator' }), /BOB HAS ELEVATOR PROTECTION/);
  assert.match(hint({ shield: 'greenhorn' }), /BOB HAS NEW-MINER PROTECTION/);
  assert.match(hint({}, { shield: 'greenhorn' }), /YOU HAVE NEW-MINER PROTECTION/);
  assert.match(hint({ cooling: true }), /TRUCE/);
  assert.match(hint({ x: 5 }), /1 OTHER MINER/, 'no target hints through the rock');
  assert.match(hint({}, { ambush: { id: 'bob' } }), /1 OTHER MINER/, 'the action gets its own prompt');
  assert.equal(hint({}, { others: [] }), '');
});

test('the PvP heartbeat sends one request at a time, says "fresh" once, and skips while paused', async () => {
  const sent = [], views = []; let timer = null, paused = false, release;
  const c = createPvpClient({
    send: (path, body) => { sent.push({ path, body }); return new Promise((r) => { release = () => r({ others: [] }); }); },
    pose: () => ({ x: 1, y: 2, yaw: 0.5 }), onView: (v) => views.push(v), paused: () => paused,
    setTimer: (fn) => { timer = fn; return 1; }, clearTimer: () => { timer = null; }, watchVisible: () => () => {},
  });
  c.beat(); c.beat();
  assert.equal(sent.length, 1, 'a slow answer skips a beat instead of stacking requests');
  assert.deepEqual(sent[0], { path: '/mines/pvp/tick', body: { x: 1, y: 2, yaw: 0.5, fresh: true } });
  release(); await new Promise((r) => setImmediate(r));
  assert.equal(views.length, 1);
  c.beat(); assert.equal(sent[1].body.fresh, undefined, 'only the first beat restarts at the elevator');
  release(); await new Promise((r) => setImmediate(r));
  paused = true; c.beat(); assert.equal(sent.length, 2, 'nothing goes out while paused (the Doom room)');
  paused = false; c.restart(); c.beat(); assert.equal(sent[2].body.fresh, true);
  c.dispose(); release(); await new Promise((r) => setImmediate(r));
  assert.equal(views.length, 2, 'nothing is delivered after dispose'); assert.equal(timer, null);
});

// A fake page: a clock, the timer the client asks for, and the tab's visibility.
function page({ fast = () => false } = {}) {
  const p = { t: 0, hidden: false, sent: [], fast, subs: new Set(), timer: null, period: null };
  p.client = createPvpClient({
    send: async (path, body) => { p.sent.push(p.t); return { others: [] }; }, pose: () => ({ x: 1, y: 1, yaw: 0 }), onView: () => {},
    fast: () => p.fast(), hidden: () => p.hidden, now: () => p.t,
    watchVisible: (fn) => { p.subs.add(fn); return () => p.subs.delete(fn); },
    setTimer: (fn, ms) => { p.timer = fn; p.period = ms; return 1; }, clearTimer: () => { p.timer = null; },
  });
  p.run = async (ms) => { for (let i = 0; i < ms / p.period; i++) { p.t += p.period; p.timer?.(); await new Promise((r) => setImmediate(r)); } };
  p.show = (hidden) => { p.hidden = hidden; for (const fn of p.subs) fn(); };
  return p;
}

test('the heartbeat is two a second, four in a bug battle or a chase', async () => {
  assert.equal(PVP_TICK_MS, 500); assert.equal(PVP_BATTLE_TICK_MS, 250);
  const p = page(); await p.run(10000);
  assert.equal(p.sent.length, 20, 'twice a second for ten seconds');
  assert.ok(p.sent.every((t, i) => !i || t - p.sent[i - 1] === 500));
  p.fast = () => true; p.sent.length = 0; await p.run(2000);
  assert.equal(p.sent.length, 8, 'a battle beats every 250 ms');
  p.client.dispose();
});

test('a hidden tab sends no heartbeat, and the moment it is shown again one goes out', async () => {
  const p = page(); await p.run(2000);
  const before = p.sent.length; assert.ok(before > 0);
  p.show(true); await p.run(60000);
  assert.equal(p.sent.length, before, 'nothing while hidden');
  p.show(false); await new Promise((r) => setImmediate(r));
  assert.equal(p.sent.length, before + 1, 'back on the page: no waiting for the next beat');
  await p.run(1000); assert.equal(p.sent.length, before + 3);
  p.client.dispose(); assert.equal(p.subs.size, 0, 'the visibility listener goes with the page');
});

test('a bug battle keeps beating from a background tab', async () => {
  const p = page({ fast: () => true }); p.hidden = true; await p.run(1000);
  assert.equal(p.sent.length, 4);
  p.client.dispose();
});
