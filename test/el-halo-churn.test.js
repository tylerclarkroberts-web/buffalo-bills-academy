// El Halo client churn: blast flashes are recycled, projectiles and loot share one build per kind, a hidden tab
// skips effects nobody can see, and the /elhalo page does not re-render itself four times a second.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeEnemyShot, makeSticky, makePinata, makeRocket, makeNeedle, makePickup } from '../client/src/mines/elhalo/models.js';

const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const game = src('client/src/mines/elhalo/game.js');

test('projectile and loot clones share their geometry and material, and are marked shared', () => {
  const builds = [makeEnemyShot(0), makeEnemyShot(1), makeEnemyShot(2), makeEnemyShot(3), makeSticky(), makePinata([1, 0, 0]), makeRocket(), makeNeedle(), makePickup('ammo'), makePickup('health'), makePickup('chaleco')];
  for (const o of builds) {
    const meshes = (r) => { const a = []; r.traverse((c) => { if (c.isMesh) a.push(c); }); return a; };
    const a = meshes(o), b = meshes(o.clone());
    assert.ok(a.length > 0 && a.length === b.length);
    a.forEach((m, i) => { assert.equal(b[i].geometry, m.geometry); assert.equal(b[i].material, m.material); });
  }
  assert.match(game, /const c = o\.clone\(\); c\.userData\.shared = true/);
  assert.match(game, /function disposeTree\(o\) \{ if \(o\.userData\?\.shared\) return;/, 'disposeTree leaves shared clones alone');
  assert.match(game, /\.\.\.shapes\.values\(\)\]\) sc\.traverse/, 'the originals are freed at teardown');
});
