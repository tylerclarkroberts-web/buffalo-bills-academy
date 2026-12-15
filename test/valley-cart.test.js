import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  CART_COMMIT,
  CART_MAX_REVERSE,
  CART_PORTAL,
  createCartRide,
  makeArrival,
  rideDuration,
  crossing,
  stepCartRide,
} from '../client/src/valley/arrival.js';

function stepFor(state, throttle, seconds, dt = 1 / 60) {
  let frame = state;
  const steps = Math.round(seconds / dt);
  for (let i = 0; i < steps && !frame.done; i++) {
    frame = stepCartRide(frame, throttle, dt);
  }
  return frame;
}

test('mine cart coasts to a stop near the lift if untouched', () => {
  const frame = stepFor(createCartRide(), 0, 3);
  assert.equal(frame.speed, 0);
  assert.equal(frame.committed, false);
  assert.equal(frame.shot, 'tunnel');
  assert.ok(frame.distance > 1 && frame.distance < 10);
});

test('holding throttle accelerates smoothly to high speed and reaches the machine quickly', () => {
  let frame = createCartRide();
  frame = stepFor(frame, 1, 2.5);
  assert.ok(frame.speed > 26, `expected speed > 26 m/s after 2.5s, got ${frame.speed}`);
  while (!frame.committed && frame.t < 8) {
    frame = stepCartRide(frame, 1, 1 / 60);
  }
  assert.equal(frame.committed, true);
  assert.ok(frame.speed > 28, `expected speed > 28 m/s at commit, got ${frame.speed}`);
  assert.ok(frame.t >= 3.6 && frame.t <= 5.0, `expected commit around 4.3s, got ${frame.t}`);
  assert.ok(frame.distance >= CART_COMMIT);
});

test('releasing throttle coasts gradually across multiple frames', () => {
  let frame = stepFor(createCartRide(), 1, 2.5);
  const speedBefore = frame.speed;
  const distBefore = frame.distance;
  frame = stepCartRide(frame, 0, 1 / 60);
  assert.ok(frame.speed > speedBefore * 0.9 && frame.speed < speedBefore);
  assert.ok(frame.distance > distBefore);
  frame = stepFor(frame, 0, 0.5);
  assert.ok(frame.speed > 10 && frame.speed < speedBefore);
});

test('holding brake slows down, reverses smoothly, and clamps at the start buffer', () => {
  let frame = stepFor(createCartRide(), 1, 2.5);
  assert.ok(frame.speed > 25);
  let stoppedAt = null;
  for (let i = 0; i < 120; i++) {
    frame = stepCartRide(frame, -1, 1 / 60);
    if (frame.speed <= 0 && stoppedAt == null) stoppedAt = i / 60;
  }
  assert.ok(stoppedAt != null && stoppedAt <= 1.2, `expected brake to stop within 1.2s, got ${stoppedAt}`);
  assert.ok(frame.speed < 0 && Math.abs(frame.speed) <= CART_MAX_REVERSE);

  const backed = stepFor(frame, -1, 8);
  assert.equal(backed.distance, 0);
  assert.equal(backed.speed, 0);
});

test('crossing commit carries even a slow cart through the portal and plays the camp exit animation', () => {
  let frame = createCartRide();
  frame = { ...frame, distance: CART_COMMIT, speed: 3, committed: true, t: 18 };
  while (!frame.crossed && frame.t < 25) {
    frame = stepCartRide(frame, 0, 1 / 60);
  }
  assert.equal(frame.crossed, true);
  assert.equal(frame.distance, CART_PORTAL);
  assert.equal(frame.shot, 'lift');
  assert.equal(frame.liftTime, 0);

  const me = Object.freeze({ id: 'miner', partner: Object.freeze({ id: 'pet', species: 'titanomyrma', hp: 80 }) });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(54, 16 / 9, 0.08, 760);
  const center = new THREE.Vector3();
  const light = new THREE.PointLight();
  const clip = makeArrival(scene, me);
  try {
    clip.draw(frame, camera, center, light, 0.016, false);
    const startZ = camera.position.z;
    const mid = stepFor(frame, 0, 0.8);
    assert.equal(mid.shot, 'lift');
    assert.ok(mid.liftTime > 0.75 && mid.liftTime < 0.85);
    clip.draw(mid, camera, center, light, 0.016, false);
    assert.ok(camera.position.z < startZ, 'cart should move along the camp rail even when t > 15s');

    const end = stepFor(frame, 0, rideDuration - crossing + 0.1);
    assert.equal(end.done, true);
    assert.equal(end.shot, 'camp');
    assert.equal(end.shade, 1);
  } finally {
    clip.dispose();
  }
});
