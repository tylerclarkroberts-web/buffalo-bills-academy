import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decorateGuide, buildGuideMesh } from '../client/src/mines/guideAppearance.js';
import { LIFE_HEIGHT, LIFE_ASPECT, CLUTCH_SCALE, WALK_BOB, lifesizeSize, lifesizePose } from '../client/src/mines/lifesizeGuide.js';

test('the public appearance hook is a no-op: no partner is marked life-size, and no custom mesh is built', () => {
  assert.equal(decorateGuide(null), null);
  const ordinary = decorateGuide({ species: 'lamprima', name: 'A bug' });
  assert.equal(ordinary.species, 'lamprima');
  assert.equal(ordinary.lifesize, undefined);
  assert.equal(ordinary.sprite, undefined);
  // A species some overlays treat as life-size must stay an ordinary bug in the public module.
  const special = decorateGuide({ species: 'steeze', name: 'Someone' });
  assert.equal(special.lifesize, undefined);
  assert.equal(special.sprite, undefined);
  assert.equal(buildGuideMesh(special), null);
  assert.equal(buildGuideMesh({ lifesize: true, sprite: '/api/secret.png' }), null);
});

test('a life-size guide is person-height, wider in proportion, and much smaller than a standing figure when clutched', () => {
  const { width, height } = lifesizeSize();
  assert.equal(height, 1.68);
  assert.equal(width, LIFE_HEIGHT * LIFE_ASPECT);
  assert.ok(height > 1.5 && height < 2, 'about a person, under the 2.6 m ceiling');
  assert.ok(width < height, 'a standing figure, not a square bug sprite');
  assert.ok(CLUTCH_SCALE < 0.4 && CLUTCH_SCALE > 0.1, 'shrinks to a fist, not to a speck');
  assert.deepEqual(lifesizeSize(2, 0.5), { width: 1, height: 2 });
});

test('life-size pose: feet on the floor, a small walk bounce, a slump when down, no hover like a flying bug', () => {
  assert.deepEqual(lifesizePose({}), { y: 0, billboard: true, lean: 0 });
  assert.deepEqual(lifesizePose({ moving: true, reduce: true, phase: 1.2 }), { y: 0, billboard: true, lean: 0 });
  const walk = lifesizePose({ moving: true, phase: Math.PI / 2 });
  assert.ok(Math.abs(walk.y - WALK_BOB) < 1e-9);
  assert.ok(Math.abs(walk.y) <= 0.03, 'a footstep, not the 0.06 m hover of the bug sprite');
  const down = lifesizePose({ down: true, moving: true, phase: 2 });
  assert.equal(down.y, 0.02);
  assert.ok(down.lean > 0);
  assert.equal(down.billboard, true);
});
