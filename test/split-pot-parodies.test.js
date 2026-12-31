import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BIG_POT_DOLLARS,
  FOLD_SCENES,
  MIN_BIG_BLIND,
  SPLIT_POT_PARODIES_LIVE,
  SPLIT2_SCENES,
  SPLIT3_SCENES,
  SPLIT_SCENES,
  isSplitScene,
  splitPoolFor,
  pickSplitScene,
  splitSceneFor,
  sceneFor,
  pickScene,
  bigHandRecord,
  bigHandVisible,
} from '../server/bigHand.js';
import { showKey } from '../client/src/table/bighand/watched.js';

const seats = [
  { playerId: 'a', name: 'Tyler' },
  { playerId: 'b', name: 'Kyle' },
  { playerId: 'c', name: 'Kash' },
  { playerId: 'd', name: 'Connor' },
  { playerId: 'e', name: 'Bentz' },
];

const splitResult = (count, pot) => {
  const share = pot / count;
  const winners = seats.slice(0, count).map((s, seat) => ({ seat, playerId: s.playerId, name: s.name, amount: share }));
  const contributed = Object.fromEntries(seats.slice(0, count).map((s) => [s.playerId, share]));
  return { result: { winners, pots: [{ amount: pot, winners: winners.map((w) => w.seat), uncalled: false }], shown: {} }, contributed };
};

test('SPLIT_POT_PARODIES_LIVE is true and all 10 split scenes run 3 to 5 seconds', () => {
  assert.equal(SPLIT_POT_PARODIES_LIVE, true);
  assert.equal(SPLIT2_SCENES.length, 7);
  assert.equal(SPLIT3_SCENES.length, 3);
  assert.equal(SPLIT_SCENES.length, 10);
  const ids = new Set(SPLIT_SCENES.map((s) => s.id));
  assert.equal(ids.size, 10);
  for (const s of SPLIT_SCENES) {
    assert.ok(s.ms >= 3000 && s.ms <= 5000, `${s.id} duration ${s.ms}ms must be 3-5s`);
    assert.equal(isSplitScene(s.id), true);
  }
  assert.equal(isSplitScene('spartan-teabag'), false);
});

test('2-way split triggers one of the 7 two-way parodies above the threshold', () => {
  const { result, contributed } = splitResult(2, BIG_POT_DOLLARS + 2);
  const seen = new Set();
  for (let i = 0; i < 7; i++) {
    const rec = bigHandRecord({ number: i + 1, bb: MIN_BIG_BLIND, result, contributed, seats, endedAt: 1000 + i, tableCode: 'TBL1', random: () => i / 7 });
    assert.ok(rec, '2-way split at threshold produces a record');
    assert.equal(rec.winners.length, 2);
    assert.ok(SPLIT2_SCENES.some((s) => s.id === rec.splitSceneId), `expected 2-way scene, got ${rec.splitSceneId}`);
    const resolved = sceneFor(rec, 'TBL1');
    assert.equal(resolved.id, rec.splitSceneId);
    seen.add(resolved.id);
  }
  assert.equal(seen.size, 7, 'all 7 two-way scenes are reachable');
});

test('3-way split triggers one of the 3 three-way parodies at or above threshold', () => {
  const { result, contributed } = splitResult(3, 1800);
  const seen = new Set();
  for (let i = 0; i < 3; i++) {
    const rec = bigHandRecord({ number: i + 1, bb: MIN_BIG_BLIND, result, contributed, seats, endedAt: 2000 + i, tableCode: 'TBL2', random: () => i / 3 });
    assert.ok(rec, '3-way split at threshold produces a record');
    assert.equal(rec.winners.length, 3);
    assert.ok(SPLIT3_SCENES.some((s) => s.id === rec.splitSceneId), `expected 3-way scene, got ${rec.splitSceneId}`);
    const resolved = sceneFor(rec, 'TBL2');
    assert.equal(resolved.id, rec.splitSceneId);
    seen.add(resolved.id);
  }
  assert.equal(seen.size, 3, 'all 3 three-way scenes are reachable');
});

test('strictly bigger than $1,000: $1,001 triggers, $1,000 exactly does not', () => {
  for (const ways of [2, 3]) {
    const over = splitResult(ways, 1001);
    const rec = bigHandRecord({ number: 1, bb: MIN_BIG_BLIND, ...over, seats, endedAt: 1000, tableCode: 'TBL3' });
    assert.ok(rec && rec.splitSceneId, `${ways}-way $1,001 split triggers`);
    assert.ok(isSplitScene(sceneFor(rec, 'TBL3').id));

    const exact = splitResult(ways, 1000);
    const recExact = bigHandRecord({ number: 2, bb: MIN_BIG_BLIND, ...exact, seats, endedAt: 1000, tableCode: 'TBL3' });
    assert.equal(recExact, null, `${ways}-way $1,000 split gets no big-hand record at all`);
    assert.equal(splitSceneFor({ number: 2, pot: 1000, bb: MIN_BIG_BLIND, endedBy: 'showdown', winners: exact.result.winners }, 'TBL3'), null);
    // A record saved before this change with a split scene on a $1,000 pot no longer plays it.
    assert.equal(splitSceneFor({ ...recExact, splitSceneId: ways === 2 ? SPLIT2_SCENES[0].id : SPLIT3_SCENES[0].id }, 'TBL3'), null);
  }
});

test('any stakes and every table type: $1,001 triggers for splits, solo showdowns and fold wins', () => {
  for (const bb of [2, 4, 10, 20, 50, 100]) {
    for (const ways of [2, 3]) {
      const { result, contributed } = splitResult(ways, 1001);
      const rec = bigHandRecord({ number: 3, bb, result, contributed, seats, endedAt: 1000, tableCode: 'TBL3' });
      assert.ok(rec && rec.splitSceneId, `${ways}-way $1,001 split at bb ${bb} triggers`);
      assert.ok(bigHandVisible(rec), 'qualifying split is sent to the table');
      assert.ok(isSplitScene(sceneFor(rec, 'TBL3').id));
    }
    assert.equal(bigHandRecord({ number: 4, bb, ...splitResult(2, 1000), seats, endedAt: 1000, tableCode: 'TBL3' }), null);
    // One winner who took a matched $1,001 from one loser (a lone winner's own unmatched chips are not contested).
    const heads = (pot) => ({ result: { winners: [{ seat: 0, playerId: 'a', name: 'Tyler', amount: pot }], pots: [{ amount: pot, winners: [0] }], shown: {} }, contributed: { a: pot, b: pot } });
    const solo = bigHandRecord({ number: 5, bb, ...heads(1001), seats, endedAt: 1000, tableCode: 'TBL3' });
    assert.equal(solo?.pot, 1001);
    assert.ok(solo && !solo.splitSceneId, `solo $1,001 showdown at bb ${bb} gets the normal big-hand scene`);
    assert.ok(!isSplitScene(sceneFor(solo, 'TBL3').id));
    assert.equal(bigHandRecord({ number: 5, bb, ...heads(1000), seats, endedAt: 1000, tableCode: 'TBL3' }), null, 'solo $1,000 showdown does not');
    const fold = bigHandRecord({ number: 6, bb, ...heads(1001), seats, endedAt: 1000, tableCode: 'TBL3', endedBy: 'fold' });
    assert.ok(fold && fold.endedBy === 'fold', `fold win $1,001 at bb ${bb}`);
    assert.ok(FOLD_SCENES.includes(sceneFor(fold, 'TBL3')), 'fold win plays a fold parody');
    assert.equal(bigHandRecord({ number: 7, bb, ...splitResult(4, 5000), seats, endedAt: 1000, tableCode: 'TBL3' }), null, '4-way splits still get no animation');
  }
  assert.equal(bigHandVisible({ pot: 1000, bb: 2, endedBy: 'showdown', winners: [{}, {}] }), false);
  assert.equal(bigHandVisible(null), false);
});

test('4-way split gets no animation for now', () => {
  assert.equal(splitPoolFor(4, true), null);
  assert.equal(pickSplitScene(4, 'TBL4', 1, { live: true }), null);
  const fourWay = splitResult(4, 2400);
  assert.equal(bigHandRecord({ number: 1, bb: MIN_BIG_BLIND, ...fourWay, seats, endedAt: 1000, tableCode: 'TBL4' }), null);
  assert.equal(splitSceneFor({ number: 1, pot: 2400, bb: MIN_BIG_BLIND, endedBy: 'showdown', winners: fourWay.result.winners }, 'TBL4'), null);
});

test('no repeat: consecutive split pots at the same table never repeat the last scene shown', () => {
  for (const ways of [2, 3]) {
    let last = null;
    for (let i = 0; i < 40; i++) {
      // Even with a constant random() = 0, filtering out lastSceneId prevents repeats
      const s = pickSplitScene(ways, 'TBL5', i + 1, { live: true, lastSceneId: last, random: () => 0 });
      assert.ok(s);
      assert.notEqual(s.id, last, `ways=${ways} repeated ${last} at step ${i}`);
      last = s.id;
    }
  }
});

test('gate off: SPLIT_POT_PARODIES_LIVE=false disables split parodies and falls back cleanly', () => {
  assert.equal(splitPoolFor(2, false), null);
  assert.equal(splitPoolFor(3, false), null);
  assert.equal(pickSplitScene(2, 'TBL6', 1, { live: false }), null);
  const { result, contributed } = splitResult(2, 2000);
  const rec = bigHandRecord({ number: 5, bb: MIN_BIG_BLIND, result, contributed, seats, endedAt: 1000, tableCode: 'TBL6', splitLive: false });
  assert.ok(rec);
  assert.equal(rec.splitSceneId, undefined);
  assert.equal(splitSceneFor(rec, 'TBL6', { live: false }), null);
  assert.deepEqual(sceneFor(rec, 'TBL6', false, false), pickScene(rec.tier, 'TBL6', rec.number));
});

test('every split scene has a 3D show, valid sound cues, back-office preview, and unskippable live playback', () => {
  const read = (p) => readFileSync(new URL('../client/src/' + p, import.meta.url), 'utf8');
  const ids = SPLIT_SCENES.map((s) => s.id).sort();
  const shows = read('table/bighand/splitScenes.js').split('export const SPLIT_SHOWS = {')[1];
  assert.deepEqual([...shows.matchAll(/^  '([a-z0-9-]+)':/gm)].map((m) => m[1]).sort(), ids);

  const cues = read('table/bighand/splitCues.js');
  const sounds = new Set([...read('table/bighand/sfx.js').matchAll(/case '(\w+)':/g)].map((m) => m[1]));
  for (const id of ids) assert.ok(cues.includes("'" + id + "':"), id);
  const asked = [...cues.matchAll(/\[[\d.]+, '(\w+)'\]/g)].map((m) => m[1]);
  assert.deepEqual(asked.filter((n) => !sounds.has(n)), []);

  assert.match(read('table/bighand/show3d.js'), /SPLIT_SHOWS\[sceneId\]/);
  const showJsx = read('table/bighand/BigHandShow.jsx');
  assert.match(showJsx, /SPLIT_CUES\[scene\.id\]/);
  assert.match(showJsx, /const canSkip = !!preview;/);
  assert.match(showJsx, /const failsafe = setTimeout\(complete/);

  // Live shows are unskippable via keyboard
  assert.equal(showKey({ key: 'Escape' }, false), 'swallow');
  assert.equal(showKey({ key: 'Enter' }, false), 'swallow');
  assert.equal(showKey({ key: ' ' }, false), 'swallow');

  // Back office lists split scenes
  const tab = read('admin/BigHandsTab.jsx');
  assert.match(tab, /SPLIT2_SCENES/);
  assert.match(tab, /SPLIT3_SCENES/);
});
