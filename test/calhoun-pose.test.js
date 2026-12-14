import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pickPose, advicePose, FRAME_SIZE, POSE_FRAMES, SEATED, STANDING, FIDGETS } from '../client/src/table/calhounPose.js';

test('priority: gift > reaction > your turn > table state > fidget > sit; every table pose is a seated frame', () => {
  assert.equal(pickPose({}), 'sit');
  assert.equal(pickPose({ fidget: 'sit-sword' }), 'sit-sword');
  assert.equal(pickPose({ watch: true, fidget: 'sit-carve' }), 'sit');
  assert.equal(pickPose({ base: 'sit-sword', fidget: 'sit-carve' }), 'sit-sword');
  assert.equal(pickPose({ event: 'sit-carve', watch: true }), 'sit-carve');
  assert.equal(pickPose({ gift: 'sit-smoke', event: 'sit-carve' }), 'sit-smoke');
  assert.equal(pickPose({ gift: 'sit-smoke', noSmoke: true }), 'sit-carve', 'no smoking for players who opted out');
  assert.equal(pickPose({ event: 'sit-smoke', noSmoke: true }), 'sit-carve');
  for (const gift of [null, 'sit-smoke']) for (const event of [null, 'sit-carve', 'sit-smoke']) for (const base of ['sit', 'sit-sword'])
    for (const watch of [false, true]) for (const fidget of [null, ...FIDGETS]) for (const noSmoke of [false, true])
      assert.ok(SEATED.includes(pickPose({ gift, event, base, watch, fidget, noSmoke })));
  assert.equal(advicePose({ marginal: true }), 'shrug', 'standing frames are for the panel');
  assert.equal(advicePose({ marginal: false }), 'point');
  assert.ok(!SEATED.some((k) => STANDING.includes(k)));
});

test('every pose frame exists, and is the size the code sizes it by', () => {
  for (const k of POSE_FRAMES) {
    const buf = readFileSync(new URL(`../client/public/calhoun/${k}.png`, import.meta.url));
    assert.equal(buf.readUInt32BE(16), FRAME_SIZE[k][0], `${k} width`);
    assert.equal(buf.readUInt32BE(20), FRAME_SIZE[k][1], `${k} height`);
  }
});
