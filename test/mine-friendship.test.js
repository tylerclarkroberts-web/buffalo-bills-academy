import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guideInView, GuideStory } from '../client/src/mines/bugFriendship.js';
import { hasSavedYou, rememberRescue, scoutsFor } from '../client/src/mines/returnLine.js';
import { TILE } from '../client/src/mines/stalker.js';
import { waryCareLine } from '../client/src/barn/waryCare.js';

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
  assert.deepEqual(guideInView(scene), { x: .5, y: 1 - .83 / 2, front: true, moment: 'walk', distance: TILE * 3 });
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
  assert.match(story.sample(56900, 'pool'), /Juniper found/);
  assert.equal(story.sample(57000, 'pool'), '');
  assert.equal(story.sample(120000, 'company'), '');
});

test('long rescue thoughts allow extra reading time', () => {
  const story = new GuideStory('Juniper', true, () => .99);
  story.sample(0, 'walk');
  const line = story.sample(3000, 'walk');
  assert.match(line, /tap twice back/);
  assert.equal(story.sample(9000, 'wait'), line);
  assert.equal(story.sample(10000, 'wait'), '');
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

test('scouting puts experienced guides first without changing the offering or making blocked bugs available', () => {
  const choice = { id: 1, trips: 0 }, guide = { id: 2, trips: 5 }, partner = { id: 3, blocked: 'Partner' };
  const quote = { bugs: [choice, partner, guide] };
  assert.deepEqual(scoutsFor(quote), [guide, choice]);
  assert.deepEqual(quote.bugs, [choice, partner, guide]);
  assert.deepEqual(scoutsFor({ ...quote, paid: true }), []);
  assert.deepEqual(scoutsFor({ ...quote, reason: 'Finish your fight first.' }), []);
});

test('the first trip has a trust gesture suited to what the guide is doing', () => {
  for (const [moment, phrase] of [['company', /claw on your boot/], ['walk', /matches yours/], ['pool', /your light/], ['wait', /looks back twice/]]) {
    const story = new GuideStory('Pip', false, () => 0, 1);
    assert.equal(story.sample(0, moment, TILE), '');
    assert.equal(story.sample(2900, moment, TILE), '');
    const line = story.sample(3000, moment, TILE);
    assert.match(line, /^Pip /);
    assert.match(line, phrase);
  }
  const saved = new GuideStory('Pip', true, () => 0, 1);
  saved.sample(0, 'company', TILE);
  assert.match(saved.sample(3000, 'company', TILE), /two taps/);
});

test('the next four trips hint at guide encounters once each', () => {
  for (const [trip, hint] of [[2, /giggle.*pickaxe/], [3, /blue stone/], [4, /brush against your boot/], [5, /safety line.*another/]]) {
    const story = new GuideStory('Pip', false, () => 0, trip);
    story.sample(0, 'walk', TILE);
    assert.match(story.sample(3000, 'walk', TILE), hint);
    assert.doesNotMatch(story.sample(49000, 'company', TILE), hint);
  }
});

test('a guide can check in or greet a close approach without repeating text or reacting to jitter', () => {
  const story = new GuideStory('Juniper', false, () => 0);
  story.sample(0, 'walk', TILE * 2);
  assert.match(story.sample(3000, 'walk', TILE * 2), /Juniper/);
  assert.equal(story.sample(9100, 'wait', TILE * 2), '');
  assert.equal(story.heart, 'check');
  story.sample(9400, null);
  assert.equal(story.heart, '');
  story.sample(10000, 'walk', TILE * 2);
  story.sample(16000, 'walk', TILE);
  assert.equal(story.heart, '', 'no bursts during cooldown');
  story.sample(25000, 'walk', TILE * 2);
  assert.equal(story.sample(25500, 'company', TILE), '');
  assert.equal(story.heart, 'near');
  story.sample(43000, 'company', TILE * 1.3);
  story.sample(44000, 'company', TILE * 1.2);
  assert.equal(story.heart, '', 'jitter at the edge of a greeting is not another visit');
});

test('betrayed guides can hang back and skip their usual second caption and hearts', () => {
  for (const [moment, phrase] of [['company', /out of reach/], ['walk', /fire/], ['pool', /edge/], ['wait', /boots/]]) {
    const story = new GuideStory('Pip', false, () => 0, null, 'cold');
    story.sample(0, moment, TILE);
    assert.match(story.sample(3000, moment, TILE), phrase);
    assert.equal(story.wary, true);
    story.sample(48000, 'walk', 3 * TILE);
    assert.equal(story.sample(54000, 'company', TILE), '');
    assert.equal(story.heart, '');
  }
});

test('a rescue warms up the other guides without replacing trip dialogue', () => {
  const story = new GuideStory('Blue', false, () => 0, null, 'warm');
  story.sample(0, 'company', TILE);
  assert.match(story.sample(3000, 'company', TILE), /hugs your boot/);
  const trip = new GuideStory('Blue', false, () => 0, 5, 'warm');
  trip.sample(0, 'company', TILE);
  assert.match(trip.sample(3000, 'company', TILE), /safety line/);
});

test('ordinary guides stay affectionate while a calm survivor keeps some distance after betrayal', () => {
  for (const [memory, roll] of [[null, 0], ['cold', .6]]) {
    const story = new GuideStory('Pip', false, () => roll, null, memory);
    story.sample(0, 'company', TILE);
    assert.match(story.sample(3000, 'company', TILE), memory ? /facing the lift/ : /settles in/);
    assert.equal(story.wary, false);
  }
});

test('wary Barn reactions require a remembered bug, an enabled preference and an occasional roll', () => {
  const pen = { name: 'Pip', species: 'lamprima', remembersShaft: true, shaftMood: 'cold' }, on = { noGags: false };
  assert.match(waryCareLine(pen, 'feed', on, () => 0), /^Pip .*bowl/);
  assert.match(waryCareLine(pen, 'play', on, () => 0), /^Pip .*twig/);
  assert.equal(waryCareLine(pen, 'feed', on, () => .35), '');
  assert.equal(waryCareLine({ ...pen, shaftMood: undefined }, 'feed', on, () => 0), '');
  assert.equal(waryCareLine({ ...pen, remembersShaft: false }, 'feed', on, () => 0), '');
  assert.equal(waryCareLine({ ...pen, fainted: true }, 'feed', on, () => 0), '');
  assert.equal(waryCareLine(pen, 'feed', { noGags: true }, () => 0), '');
  assert.equal(waryCareLine(pen, 'feed', null, () => 0), '');
});

test('ordinary guides still greet a reunion after all captions have played', () => {
  const story = new GuideStory('Juniper', false, () => 0);
  story.sample(0, 'company', TILE);
  assert.match(story.sample(3000, 'company', TILE), /Juniper/);
  assert.match(story.sample(48000, 'walk', TILE), /Juniper/);
  story.sample(54000, 'walk', TILE * 3);
  assert.equal(story.sample(58000, 'company', TILE), '');
  assert.equal(story.heart, 'reunion');
  story.sample(60000, 'company', TILE);
  assert.equal(story.heart, '');
  assert.equal(story.sample(130000, 'company', TILE), '');
  assert.equal(story.heart, '', 'a parked miner gets no periodic hearts');
});
