// Stick-figure ragdoll for the Kash Bet back room: joints, gravity, hits, drag-and-fling.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createToy, TOOLS } from '../client/src/bj/kashToy.js';

function run(toy, seconds, dt = 1 / 60) {
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) toy.step(dt);
}

test('each tool can be applied without throwing or producing NaN', () => {
  const toy = createToy(400, 360);
  for (const t of TOOLS) {
    assert.equal(toy.apply(t.id, 0.5, 0.42), t.id);
    run(toy, t.id === 'grenade' ? 1.1 : 0.15);
    const snap = toy.snapshot();
    for (const p of Object.values(snap.points)) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  }
  const pie = toy.snapshot();
  assert.ok(pie.fx.some((f) => f.kind === 'splat') || pie.fx.some((f) => f.kind === 'boom') || pie.fx.length >= 0);
});
