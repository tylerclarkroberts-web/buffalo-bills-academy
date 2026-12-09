// Cactus Hop (Hoedown): hop with a tap or with Space. ArrowUp no longer hops.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const { create } = await import('../client/src/party/games/tumble.js');
const juice = new Proxy({}, { get: () => () => {} });
const fresh = () => create({ w: 800, h: 400, seed: 1, me: { head: null, color: '#fff' }, juice });

test('Cactus Hop: ArrowUp does not hop; Space and a tap still do', () => {
  let g = fresh();
  g.key('ArrowUp', true);
  assert.equal(g.vy, 0, 'ArrowUp does not hop'); assert.equal(g.holding, false);
  g.key('ArrowUp', false);

  g.key(' ', true);
  assert.ok(g.vy < 0, 'Space hops'); assert.equal(g.holding, true);
  g.key(' ', false);
  assert.equal(g.holding, false);

  g = fresh();
  g.down(400, 200);
  assert.ok(g.vy < 0, 'a tap hops');
});
