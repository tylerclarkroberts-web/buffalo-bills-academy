import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dinosaurSound } from '../client/src/valley/dinosaurAudio.js';

const miner = { x: 0, z: 0, yaw: 0 };
const rex = { id: 'hunter', species: 'tyrannosaurus', mode: 'walk', x: 12, z: 0 };

function recorder() {
  const voices = [];
  const tone = (at, from, to, span, gain, wave, pan) => voices.push({ at, from, to, span, gain, wave, pan });
  const noise = (at, from, to, span, gain, pan) => tone(at, from, to, span, gain, 'noise', pan);
  const audio = dinosaurSound(tone, noise);
  const visit = (d, time, busy = false, p = miner) => audio.ambient({ time, dinosaurs: d ? [d] : [] }, p, time, busy);
  return { audio, voices, visit };
}

test('the four calls differ and respect camera direction, distance, immersion and combat', () => {
  const sounds = new Set();
  for (const species of ['triceratops', 'parasaurolophus', 'brachiosaurus', 'tyrannosaurus']) {
    const { voices, visit } = recorder();
    const d = { ...rex, species };
    visit(d, 0, true);
    visit(d, 1, false, { ...miner, dive: 2.6 });
    visit({ ...d, x: 190 }, 2);
    assert.equal(voices.length, 0);
    visit(d, 3);
    assert.ok(voices.length > 0 && voices.every((v) => v.pan > 0 && v.gain > 0 && v.span > 0));
    sounds.add(voices[0].from);
    const [close] = voices.splice(0);
    for (let i = 0; i < 80; i++) visit(d, 3 + i / 10);
    assert.equal(voices.length, 0);
    visit({ ...d, x: 134 }, 24, false, { ...miner, yaw: Math.PI });
    assert.ok(voices.every((v) => v.pan < 0));
    assert.ok(voices[0].gain < close.gain);
  }
  assert.equal(sounds.size, 4);
});

test('heavy steps need continuous local motion and never replay after an absence or a stale update', () => {
  const { voices, visit } = recorder();
  const walk = (time, x) => visit({ ...rex, x, targeting: true }, time, true);
  walk(0, 2);
  walk(0.1, 3);
  walk(0.2, 4);
  assert.equal(voices.length, 0);
  walk(0.3, 4.4);
  assert.ok(voices.some((v) => v.from === 99));
  voices.length = 0;
  walk(0.3, 4.4);
  walk(0.4, 4.4);
  walk(0.5, 30);
  walk(1.4, 35);
  walk(1.5, 36.4);
  visit(null, 1.6);
  walk(1.7, 37.8);
  walk(2, 70);
  walk(2.1, 71.6);
  walk(2.2, 73.2);
  assert.equal(voices.length, 0);
});

test('a targeted roar, jaw warning and snap each play once per transition', () => {
  const { audio, voices } = recorder();
  const warn = (mode, time, wind = 0) => {
    voices.length = 0;
    audio.danger(mode && { ...rex, mode, wind }, miner, time);
    return voices.length;
  };
  assert.ok(warn('alert', 0) > 0);
  assert.ok(voices.some((v) => v.wave === 'sawtooth'));
  assert.equal(warn('alert', 1), 0);
  assert.equal(warn('chase', 3), 0);
  assert.ok(warn('bite', 4) > 0);
  assert.equal(warn('bite', 4.4, 0.39), 0);
  assert.ok(warn('bite', 5, 0.89) > 0);
  assert.equal(warn('bite', 5.1, 0.98), 0);
  assert.equal(warn('chase', 6), 0);
  assert.equal(warn(null, 7), 0);
  assert.ok(warn('alert', 10) > 0);
  warn(null, 11);
  assert.equal(warn('alert', 12), 0);
  audio.reset();
  assert.ok(warn('alert', 0) > 0);
});
