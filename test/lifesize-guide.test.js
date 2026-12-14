import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decorateGuide, buildGuideMesh } from '../client/src/mines/guideAppearance.js';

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
