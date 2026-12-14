import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RoomActivity, residentPose } from '../client/src/room/activity.js';
import { ROOM_LINES } from '../client/src/room/dialogue.js';
import * as THREE from 'three';
import { RoomScene } from '../client/src/room/scene.js';
import { makeRoomCamera, RESIDENT_HEIGHT_SCALE } from '../client/src/room/scene-model.js';

function sceneFixture(t, reduced = false) {
  const frames = [], bubbles = [], renders = [];
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const previous = { document: globalThis.document, requestAnimationFrame: globalThis.requestAnimationFrame, cancelAnimationFrame: globalThis.cancelAnimationFrame };
  globalThis.document = { hidden: false };
  globalThis.requestAnimationFrame = callback => { frames.push(callback); return frames.length; };
  globalThis.cancelAnimationFrame = () => { frames.length = 0; };
  t.after(() => { for (const [key, value] of Object.entries(previous)) { if (value === undefined) delete globalThis[key]; else globalThis[key] = value; } });
  const scene = Object.assign(Object.create(RoomScene.prototype), {
    activity: new RoomActivity(() => 0), motion: { matches: reduced },
    residentGroup: new THREE.Group(), residentHead: new THREE.Group(), faun: new THREE.Group(),
    canvas: { clientWidth: 320, clientHeight: 280 }, camera: makeRoomCamera(320 / 280),
    renderer: { render: () => renders.push(true) }, onSpeech: bubble => bubbles.push(bubble),
  });
  scene.faun.visible = false;
  scene.activity.nextFaun = Infinity;
  return { scene, frames, bubbles, renders };
}

test('pausing stops scheduled animation, clears bubbles and leaves furniture positions alone', t => {
  const { scene, frames, bubbles } = sceneFixture(t);
  scene.residentGroup.position.set(1, 0.05, 2);
  scene.render(); frames.shift()(0);
  t.mock.timers.tick(42); frames.shift()(20000);
  assert.ok(bubbles.at(-1)?.text);
  assert.notEqual(scene.residentGroup.scale.y, RESIDENT_HEIGHT_SCALE);
  scene.setActivityPaused(true); frames.shift()(20001);
  assert.equal(bubbles.at(-1), null);
  assert.equal(scene.faun.visible, false);
  assert.equal(scene.residentGroup.scale.y, RESIDENT_HEIGHT_SCALE);
  assert.deepEqual(scene.residentGroup.position.toArray(), [1, 0.05, 2]);
  t.mock.timers.tick(360000);
  assert.equal(frames.length, 0, 'paused activity never schedules another frame');
  scene.setActivityPaused(false); frames.shift()(380001);
  assert.equal(scene.activity.time, 20000, 'paused wall-clock time does not advance events');
});

test('requested coffee walks out and back while ambient activity stays paused', t => {
  const { scene, frames } = sceneFixture(t), states = [];
  scene.residentHome = new THREE.Vector3(0, 0.05, 0);
  scene.errands = [{ kind: 'coffee', path: [[3, 0], [3, 4]], facing: 0, seat: [3, 4.6] }];
  scene.residentArms = [new THREE.Group(), new THREE.Group()]; scene.residentMug = new THREE.Group();
  scene.residentLegs = [new THREE.Group(), new THREE.Group()];
  scene.activityPaused = true; scene.onHouseState = state => states.push(state);
  assert.equal(scene.houseAction('coffee', 0), 'ok'); frames.shift()(0);
  assert.equal(scene.houseAction('coffee', 0), 'busy');
  scene.animateActivity(2750);
  assert.equal(scene.residentGroup.position.x, 3);
  assert.ok(scene.residentGroup.position.z > 0 && scene.residentGroup.position.z < 4);
  scene.animateActivity(5500);
  assert.deepEqual(scene.residentGroup.position.toArray(), [3, 0.05, 4], 'he arrives standing in front of the chair');
  assert.equal(scene.residentMug.visible, true);
  scene.animateActivity(6500);
  assert.equal(scene.residentGroup.position.z, 4.6, 'then sits back into it');
  assert.ok(scene.residentGroup.position.y < 0 && scene.residentLegs[0].rotation.x < -1, 'hips at seat height, knees bent');
  assert.equal(scene.residentMug.visible, true);
  assert.equal(scene.animateActivity(60000), false, 'a paused porch pose needs no animation loop');
  assert.equal(scene.houseAction('inside', 60000), 'ok'); frames.shift()(60000);
  scene.animateActivity(61000);
  assert.deepEqual(scene.residentGroup.position.toArray(), [3, 0.05, 4], 'he stands up before walking in');
  scene.animateActivity(66500);
  assert.ok(scene.residentGroup.position.equals(scene.residentHome));
  assert.equal(scene.residentMug.visible, false);
  assert.deepEqual(states, ['walking', 'there', 'returning', 'home']);
  assert.equal(scene.activity.time, 0);
  scene.errands = [];
  assert.equal(scene.houseAction('coffee', 66500), 'blocked');
});

test('reduced motion keeps a still resident and renders only at activity boundaries', t => {
  const { scene, frames, bubbles } = sceneFixture(t, true);
  scene.render(); frames.shift()(0);
  t.mock.timers.tick(19999); assert.equal(frames.length, 0);
  t.mock.timers.tick(1); frames.shift()(20000);
  assert.ok(bubbles.at(-1)?.text);
  assert.equal(scene.residentGroup.scale.y, RESIDENT_HEIGHT_SCALE);
  assert.deepEqual(scene.residentGroup.rotation.toArray().slice(0, 3), [0, 0.35, 0]);
  assert.ok(Math.abs(scene.residentHead.rotation.y) <= 0.5, 'only a still half-turn toward the camera');
  t.mock.timers.tick(9000); frames.shift()(29000);
  assert.equal(bubbles.at(-1), null);
});

test('scrolling the room off screen pauses rendering and preserves current bubbles and visits', t => {
  const { scene, frames, bubbles, renders } = sceneFixture(t);
  scene.activity.nextFaun = 20000;
  scene.render(); frames.shift()(0);
  t.mock.timers.tick(42); frames.shift()(20000);
  t.mock.timers.tick(42); frames.shift()(24000);
  assert.ok(bubbles.at(-1)?.text && scene.faun.visible);
  scene.inViewport = false; scene.visibilityChanged(25000);
  const state = scene.activity.state(), count = renders.length;
  t.mock.timers.tick(300000); scene.render();
  assert.equal(frames.length, 0);
  assert.equal(renders.length, count);
  assert.deepEqual(scene.activity.state(), state);
  document.hidden = true;
  scene.inViewport = true; scene.visibilityChanged(325000);
  assert.equal(frames.length, 0, 'scroll visibility cannot resume a hidden tab');
  document.hidden = false; scene.visibilityChanged(325000); frames.shift()(325000);
  assert.equal(scene.activity.time, 25000);
  assert.ok(bubbles.at(-1)?.text && scene.faun.visible);
  t.mock.timers.tick(42); frames.shift()(333000);
  assert.equal(bubbles.at(-1), null, 'the bubble expires after its remaining visible time');
  assert.equal(scene.faun.visible, true);
});

test('hidden, failed and disposed scenes never schedule or draw another frame', t => {
  const { scene, frames, renders } = sceneFixture(t);
  document.hidden = true; scene.render();
  assert.equal(frames.length, 0);
  document.hidden = false; scene.failed = true; scene.render();
  assert.equal(frames.length, 0);
  scene.failed = false; scene.render();
  scene.disposed = true; frames.shift()(0);
  t.mock.timers.tick(360000);
  assert.equal(frames.length, 0);
  assert.equal(renders.length, 0);
});

test('resident takes bounded steps and gestures, while speech position updates do not replace its text', t => {
  assert.equal(residentPose(0).offset, 0); assert.equal(residentPose(14).offset, 1); assert.equal(residentPose(24).offset, 0);
  assert.ok(residentPose(28).wave > 0.9);
  for (let t = 0; t < 70; t += 0.05) { const pose = residentPose(t); assert.ok(pose.offset >= 0 && pose.offset <= 1 && Math.abs(pose.stride) <= 0.24); }
  const { scene, bubbles } = sceneFixture(t), positions = [];
  scene.residentHome = new THREE.Vector3(0, 0.05, 1); scene.residentRoute = { x: 0.55, z: 0 };
  scene.residentLegs = [new THREE.Group(), new THREE.Group()]; scene.residentArms = [new THREE.Group(), new THREE.Group()];
  scene.onSpeechPosition = (x, y) => positions.push([x, y]);
  scene.activity.time = 8000; scene.activity.line = ROOM_LINES[0]; scene.activity.speechUntil = 17000;
  scene.animateActivity(0); scene.animateActivity(1000);
  assert.equal(bubbles.length, 1); assert.equal(positions.length, 2);
  assert.ok(scene.residentGroup.position.x > 0 && scene.residentGroup.position.x < 0.55);
  assert.notEqual(scene.residentLegs[0].rotation.x, 0);
  // Through every errand and the wave, an arm never swings sideways into the body: right arm out is positive, left negative.
  scene.errands = [{ kind: 'sit', path: [[0.5, 1]], facing: 0, seat: [0.6, 1] }, { kind: 'inspect', path: [[0.5, 1]], facing: 0 }, { kind: 'cash', path: [[0.5, 1]], facing: 0 }];
  let lifted = 0;
  for (let ms = 0; ms < 34000 * 3; ms += 100) {
    scene.activity.time = ms; scene.lastFrame = null; scene.animateActivity(0);
    const [left, right] = scene.residentArms.map(arm => arm.rotation.z);
    assert.ok(left <= 0 && right >= 0, `arms stay out of the body at ${ms} ms`);
    lifted = Math.max(lifted, right);
  }
  assert.ok(lifted > 0.9, 'the wave still lifts the right arm, outward');
  scene.errands = null;
  scene.activityPaused = true; scene.animateActivity(2000);
  assert.ok(scene.residentGroup.position.equals(scene.residentHome));
  assert.equal(Math.abs(scene.residentLegs[0].rotation.x), 0);
});

test('asked for a bath he lets the tub fill before getting in, and something picked up goes back by itself', t => {
  const { scene, frames } = sceneFixture(t), props = [], states = [];
  scene.residentHome = new THREE.Vector3(0, 0.05, 0); scene.activityPaused = true; scene.errands = [];
  scene.residentArms = [new THREE.Group(), new THREE.Group()]; scene.residentLegs = [new THREE.Group(), new THREE.Group()];
  scene.homestead = { setSprinkler() {}, setProps: value => props.push(value) };
  scene.onHouseState = (state, kind) => states.push(state + ':' + kind);
  const oddity = new THREE.Group(); oddity.position.set(1.6, 0.08, 0);
  scene.tasks = { bath: { kind: 'bath', path: [[2, 0]], facing: 0, seat: [2, 1], pose: 'soak', rise: -0.62, settle: 3500 },
    tidy: { kind: 'tidy', path: [[1, 0]], facing: 0, pose: 'hold', hold: 3200, prop: oddity } };
  assert.equal(scene.houseAction('nonsense', 0), 'unavailable');
  assert.equal(scene.houseAction('cook', 0), 'blocked', 'a known task he cannot reach');
  assert.equal(scene.houseAction('bath', 0), 'ok'); frames.shift()(0);
  scene.animateActivity(5500 + 1225);
  assert.ok(Math.abs(props.at(-1).bath - 0.5) < 1e-9, 'the tub is half full');
  assert.deepEqual(scene.residentGroup.position.toArray(), [2, 0.05, 0], 'and he is still standing beside it');
  scene.animateActivity(9000);
  assert.equal(props.at(-1).bath, 1);
  assert.equal(scene.residentGroup.position.z, 1); assert.ok(Math.abs(scene.residentGroup.position.y + 0.57) < 1e-9, 'then he is sitting in it');
  assert.ok(Math.abs(scene.residentLegs[0].userData.knee?.rotation.x ?? 0) < 0.2, 'legs out straight');
  assert.equal(scene.houseAction('tidy', 9000), 'busy');
  scene.houseAction('inside', 9000); scene.animateActivity(9000); scene.animateActivity(20000);
  assert.equal(props.at(-1).bath, 0, 'the water goes when he does');
  assert.deepEqual(states, ['walking:bath', 'there:bath', 'returning:bath', 'home:undefined']);

  assert.equal(scene.houseAction('tidy', 20000), 'ok'); scene.animateActivity(20000);
  scene.animateActivity(26500);
  assert.equal(scene.houseState, 'there'); assert.ok(Math.abs(oddity.position.y - 1.3) < 1e-9, 'it is up in his hands');
  scene.animateActivity(29800);
  assert.equal(scene.houseState, 'returning', 'nobody had to tell him to put it down');
  scene.animateActivity(40000);
  assert.equal(scene.houseState, 'home'); assert.deepEqual(oddity.position.toArray(), [1.6, 0.08, 0]);
});
