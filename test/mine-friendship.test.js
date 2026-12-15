import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guideInView, GuideStory } from '../client/src/mines/bugFriendship.js';
import { hasSavedYou, rememberRescue, scoutsFor } from '../client/src/mines/returnLine.js';
import { TILE } from '../client/src/mines/stalker.js';

function tunnel() {
  return {
    pos: { x: 0, y: 0 },
    scene: { fog: { far: 12 } },
    bugGuide: { present: true, x: TILE * 3, z: 0, mode: 'acid', grid: [[0, 0, 0, 0]], pool: { x: 1, y: 0 } },
    bugMesh: { mesh: { visible: true }, group: { position: { y: 0 } } },
    nearestWild: () => null,
    screenOf: (x, z, height) => ({ x: x / 6, y: 1 - height / 2, front: true }),
  };
}

test('project the actual guide and match its actions, including a wait beside a find', () => {
  const scene = tunnel(), guide = scene.bugGuide;
  assert.deepEqual(guideInView(scene), { x: .5, y: 1 - .83 / 2, front: true, moment: 'walk' });
  guide.waiting = true;
  assert.equal(guideInView(scene).moment, 'wait');
  guide.x = TILE;
  assert.equal(guideInView(scene).moment, 'pool');
  guide.mode = 'come';
  assert.equal(guideInView(scene).moment, 'company');
});

test('no writing through rock, fog, behind the camera, during a threat or over a missing guide', () => {
  for (const change of [
    (s) => { s.bugGuide.grid[0][1] = 1; },
    (s) => { s.scene.fog.far = 5; },
    (s) => { s.screenOf = () => ({ x: .5, y: .5, front: false }); },
    (s) => { s.screenOf = () => ({ x: 1.2, y: .5, front: true }); },
    (s) => { s.bugGuide.present = false; },
    (s) => { s.bugGuide.balking = true; },
    (s) => { s.bugCarried = true; },
    (s) => { s.tamperer = { present: true }; },
    (s) => { s.stalker = { present: true }; },
    (s) => { s.heesheeNear = .3; },
    (s) => { s.nearestWild = () => ({ tiles: 1 }); },
    (s) => { s.covered = true; },
  ]) {
    const scene = tunnel();
    change(scene);
    assert.equal(guideInView(scene), null);
  }
});

test('a sustained quiet view, immediate hide on interruption and at most two different moments per shift', () => {
  const story = new GuideStory('Juniper', false, () => 0);
  assert.equal(story.sample(0, 'wait'), '');
  assert.equal(story.sample(2500, null), '');
  assert.equal(story.sample(3000, 'wait'), '');
  const line = story.sample(6000, 'wait');
  assert.match(line, /Juniper waits/);
  assert.equal(story.sample(6500, 'walk'), line);
  assert.equal(story.sample(6600, null), '');
  assert.equal(story.sample(6700, 'pool'), '');
  assert.equal(story.sample(50000, 'pool'), '');
  assert.equal(story.sample(51000, 'wait'), '');
  assert.match(story.sample(52000, 'pool'), /Juniper found/);
  assert.equal(story.sample(56000, 'pool'), '');
  assert.equal(story.sample(120000, 'company'), '');
});

test('only the scout who saved this miner recalls the two taps, even after a nickname change', () => {
  rememberRescue('lin', 42);
  const first = (miner, bug) => {
    const story = new GuideStory('Mittens', hasSavedYou(miner, bug), () => 0);
    story.sample(0, 'walk');
    return story.sample(3000, 'walk');
  };
  assert.match(first('lin', 42), /Mittens.*two taps.*helmet.*pit/);
  assert.doesNotMatch(first('lin', 43), /helmet/);
  assert.doesNotMatch(first('ned', 42), /helmet/);
});

test('scouting puts required spares first without changing the offering or making blocked bugs available', () => {
  const choice = { id: 1, required: false }, required = { id: 2, required: true }, partner = { id: 3, blocked: 'Partner' };
  const quote = { bugs: [choice, partner, required] };
  assert.deepEqual(scoutsFor(quote), [required, choice]);
  assert.deepEqual(quote.bugs, [choice, partner, required]);
  assert.deepEqual(scoutsFor({ ...quote, paid: true }), []);
  assert.deepEqual(scoutsFor({ ...quote, reason: 'Finish your fight first.' }), []);
});
