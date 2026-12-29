import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { FOLD_SCENES, POWER_POT_DOLLARS, POWER_SCENE, SCENES, pickFoldScene, pickScene, sceneFor } from '../server/bigHand.js';

const NEW = ['curb-stomp', 'haunted-hotel', 'dinner-guest', 'should-have-folded', 'wall-giant'];

test('the fold rotation keeps the three retreats and adds the five new big-win shows', () => {
  assert.deepEqual(FOLD_SCENES.map((s) => s.id), ['french-retreat', 'orc-flight', 'saloon-getaway', 'curb-stomp', 'wall-giant', 'haunted-hotel', 'dinner-guest', 'should-have-folded']);
  const showdown = new Set([...SCENES.top30, ...SCENES.top5].map((s) => s.id));
  for (const s of [...FOLD_SCENES, POWER_SCENE]) assert.ok(!showdown.has(s.id), s.id);
});

test('fold wins of $9,000 or less rotate through all eight fold shows, new ones included', () => {
  for (const pot of [1000, 5000, 8999, 9000]) {
    const seen = new Set();
    for (let n = 1; n <= 400; n++) {
      const s = sceneFor({ endedBy: 'fold', tier: 'top30', number: n, pot }, 'TBL001');
      assert.deepEqual(s, pickFoldScene('TBL001', n));
      seen.add(s.id);
    }
    for (const id of NEW) assert.ok(seen.has(id), id + ' comes up at pot ' + pot);
    assert.equal(seen.size, 8);
  }
});

test('Power Level plays only for a fold win with a contested pot over $9,000; exactly $9,000 still rotates', () => {
  assert.equal(POWER_POT_DOLLARS, 9000);
  assert.equal(sceneFor({ endedBy: 'fold', tier: 'top5', number: 4, pot: 9000 }, 'TBL001').id, pickFoldScene('TBL001', 4).id);
  for (const pot of [9000.01, 9001, 25000]) assert.equal(sceneFor({ endedBy: 'fold', tier: 'top5', number: 4, pot }, 'TBL001'), POWER_SCENE);
});

test('showdowns keep their tier scenes however big the pot', () => {
  for (let n = 1; n <= 60; n++) {
    assert.deepEqual(sceneFor({ endedBy: 'showdown', tier: 'top5', number: n, pot: 40000 }, 'TBL001'), pickScene('top5', 'TBL001', n));
    assert.deepEqual(sceneFor({ tier: 'top30', number: n, pot: 12000 }, 'TBL001'), pickScene('top30', 'TBL001', n));
  }
});

test('every new show has a 3D scene and sound cues, and every sound it asks for exists', () => {
  const read = (f) => readFileSync(new URL('../client/src/table/bighand/' + f, import.meta.url), 'utf8');
  const ids = [...NEW, 'power-level'];
  const shows = read('bigWinScenes.js').split('export const BIG_WIN_SHOWS = {')[1];
  assert.deepEqual([...shows.matchAll(/^  '([a-z0-9-]+)':/gm)].map((m) => m[1]).sort(), [...ids].sort());
  const cues = read('bigWinCues.js');
  const sounds = new Set([...read('sfx.js').matchAll(/case '(\w+)':/g)].map((m) => m[1]));
  for (const id of ids) assert.ok(cues.includes("'" + id + "':"), id);
  const asked = [...cues.matchAll(/\[[\d.]+, '([a-z]+)'\]/g), ...cues.matchAll(/ramp\([^)]*'(\w+)'\)/g)].map((m) => m[1]);
  assert.deepEqual(asked.filter((n) => !sounds.has(n)), []);
  assert.match(read('show3d.js'), /BIG_WIN_SHOWS\[sceneId\]/);
  assert.match(read('BigHandShow.jsx'), /BIG_WIN_CUES\[scene.id\]/);
});

test('the haunted-hotel reduced-motion still frame is after the jump scare', () => {
  const src = readFileSync(new URL('../client/src/table/bighand/bigWinScenes.js', import.meta.url), 'utf8');
  const hall = src.split('function longHall(S)')[1].split('export const BIG_WIN_SHOWS')[0];
  assert.match(hall, /inScare = t >= SCARE && t < END && !S.still/);
  const still = Number(hall.match(/still: ([\d.]+)/)[1]);
  const end = Number(hall.match(/END = ([\d.]+)/)[1]);
  assert.ok(still >= end, 'still frame is in the finale, not the scare');
});
