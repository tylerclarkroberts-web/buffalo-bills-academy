// El Halo client churn: blast flashes are recycled, projectiles and loot share one build per kind, a hidden tab
// skips effects nobody can see, and the /elhalo page does not re-render itself four times a second.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { makeEnemyShot, makeSticky, makePinata, makeRocket, makeNeedle, makePickup } from '../client/src/mines/elhalo/models.js';

const src = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const game = src('client/src/mines/elhalo/game.js');

test('blast flashes and rings go back to a pool instead of being disposed', () => {
  assert.equal((game.match(/new THREE\.Mesh\((flashGeo|coreGeo|ringGeo),/g) || []).length, 0, 'every blast mesh comes from blastMesh');
  assert.match(game, /b\.m\.visible = false; blastPool\[b\.m\.userData\.look\]\.push\(b\.m\)/);
  assert.doesNotMatch(game, /b\.m\.material\.dispose\(\)/);
});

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

test('a hidden tab skips look-only events and drops departed enemies at once, but keeps the leap path and the stream', () => {
  assert.match(game, /SHOW_ONLY = new Set\(\['s', 'sg', 'x', 'lx', 'ag'\]\)/);
  assert.match(game, /if \(SHOW_ONLY\.has\(k\) && tabHidden\(\)\) return;/);
  assert.match(game, /en\.arc = \{[^\n]*\n\s*if \(tabHidden\(\)\) return;\n\s*const m = makeLandRing/, 'the arc is set before the ring is skipped');
  assert.match(game, /if \(tabHidden\(\)\) \{ scene\.remove\(e\.m\.root\); disposeTree\(e\.m\.root\); continue; \}/);
  assert.match(game, /typeof document !== 'undefined' && document\.hidden/);
  assert.doesNotMatch(src('client/src/mines/elhalo/net.js'), /visibilitychange/, 'the stream is never paused');
});

test('the /elhalo page has no shift clock ticking; La Llorona gets her glow back after a hit', () => {
  const page = src('client/src/mines/elhalo/ElHaloPage.jsx');
  assert.doesNotMatch(page, /setInterval|elapsedMs/);
  assert.match(page, /showShift=\{false\}/);
  assert.match(src('client/src/mines/DoorHall.jsx'), /<ElHaloRoom elapsedMs=\{elapsedMs\}/, 'the Hall of Doors still passes its clock');
  assert.match(game, /mt\.emissive\.setHex\(mt\.userData\.glow\)/);
});
