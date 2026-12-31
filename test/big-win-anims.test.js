import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { BIG_WIN_PARODIES_LIVE, FOLD_SCENES, POWER_POT_DOLLARS, POWER_SCENE, SCENES, liveFoldScenes, pickFoldScene, pickScene, sceneFor } from '../server/bigHand.js';

const NEW = ['curb-stomp', 'haunted-hotel', 'dinner-guest', 'should-have-folded', 'wall-giant'];

test('the fold rotation keeps the three retreats and adds the five new big-win shows', () => {
  assert.deepEqual(FOLD_SCENES.map((s) => s.id), ['french-retreat', 'orc-flight', 'saloon-getaway', 'curb-stomp', 'wall-giant', 'haunted-hotel', 'dinner-guest', 'should-have-folded']);
  const showdown = new Set([...SCENES.top30, ...SCENES.top5].map((s) => s.id));
  for (const s of [...FOLD_SCENES, POWER_SCENE]) assert.ok(!showdown.has(s.id), s.id);
});

const RETREATS = ['french-retreat', 'orc-flight', 'saloon-getaway'];

test('the shipped gate turns the new parodies on for live tables', () => {
  assert.equal(BIG_WIN_PARODIES_LIVE, true);
  assert.deepEqual(liveFoldScenes().map((s) => s.id), FOLD_SCENES.map((s) => s.id));
  assert.deepEqual(liveFoldScenes(false).map((s) => s.id), RETREATS);
  assert.deepEqual(liveFoldScenes(true).map((s) => s.id), FOLD_SCENES.map((s) => s.id));
});

test('gate off: fold wins, including over $9,000, pick only the three v280 retreat scenes', () => {
  for (const pot of [1000, 2400, 5000, 9000, 9000.01, 9001, 25000]) {
    const seen = new Set();
    for (let n = 1; n <= 400; n++) {
      const big = { endedBy: 'fold', tier: pot >= 5000 ? 'top5' : 'top30', number: n, pot };
      const s = sceneFor(big, 'TBL001', false);
      assert.ok(RETREATS.includes(s.id), s.id + ' at pot ' + pot);
      assert.deepEqual(s, pickFoldScene('TBL001', n, false));
      assert.deepEqual(sceneFor(big, 'TBL001', false), s, 'passing false still keeps the old retreat-only selection');
      seen.add(s.id);
    }
    assert.equal(seen.size, 3, 'all three retreats still come up at pot ' + pot);
  }
});

test('gate on: fold wins of $9,000 or less rotate through all eight fold shows, new ones included', () => {
  for (const pot of [1000, 5000, 8999, 9000]) {
    const seen = new Set();
    for (let n = 1; n <= 400; n++) {
      const s = sceneFor({ endedBy: 'fold', tier: 'top30', number: n, pot }, 'TBL001', true);
      assert.deepEqual(s, pickFoldScene('TBL001', n, true));
      seen.add(s.id);
    }
    for (const id of NEW) assert.ok(seen.has(id), id + ' comes up at pot ' + pot);
    assert.equal(seen.size, 8);
  }
});

test('gate on: Power Level plays only for a fold win with a contested pot over $9,000; exactly $9,000 still rotates', () => {
  assert.equal(POWER_POT_DOLLARS, 9000);
  assert.equal(sceneFor({ endedBy: 'fold', tier: 'top5', number: 4, pot: 9000 }, 'TBL001', true).id, pickFoldScene('TBL001', 4, true).id);
  for (const pot of [9000.01, 9001, 25000]) assert.equal(sceneFor({ endedBy: 'fold', tier: 'top5', number: 4, pot }, 'TBL001', true), POWER_SCENE);
});

test('gate off: Power Level stays off even over $9,000', () => {
  for (const pot of [9000.01, 9001, 25000]) {
    const s = sceneFor({ endedBy: 'fold', tier: 'top5', number: 4, pot }, 'TBL001', false);
    assert.notEqual(s.id, 'power-level');
    assert.ok(RETREATS.includes(s.id));
    assert.deepEqual(s, pickFoldScene('TBL001', 4, false));
  }
});

test('the back office Big Hands preview still lists and plays all six new scenes', () => {
  const admin = readFileSync(new URL('../client/src/admin/BigHandsTab.jsx', import.meta.url), 'utf8');
  assert.match(admin, /FOLD_SCENES\.map/);
  assert.match(admin, /data-scene=\{scene\.id\}/);
  assert.match(admin, /data-scene=\{POWER_SCENE\.id\}/);
  assert.match(admin, /preview=\{\{ scene: playing\.scene/);
  for (const id of [...NEW, 'power-level']) assert.ok(FOLD_SCENES.some((s) => s.id === id) || POWER_SCENE.id === id, id);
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
