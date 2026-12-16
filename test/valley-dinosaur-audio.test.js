import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dinosaurSound } from '../client/src/valley/dinosaurAudio.js';
import { dinosaurs, pursuer } from '../server/valley/dinosaurField.js';
import { clearLine } from '../server/valley/land.js';

const miner = { x: 0, z: 0, yaw: 0 };
const rex = { id: 'hunter', species: 'tyrannosaurus', mode: 'walk', x: 12, z: 0 };

function recorder(play) {
  const voices = [];
  const tone = (at, from, to, span, gain, wave, pan) => voices.push({ at, from, to, span, gain, wave, pan });
  const noise = (at, from, to, span, gain, pan) => tone(at, from, to, span, gain, 'noise', pan);
  const audio = dinosaurSound(tone, noise, play);
  const visit = (d, time, busy = false, p = miner) => audio.ambient({ time, dinosaurs: d ? [d] : [] }, p, time, busy);
  return { audio, voices, visit };
}

test('the calls differ and respect camera direction, distance, immersion and combat', () => {
  const sounds = new Set();
  for (const species of Object.keys(dinosaurs)) {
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
  assert.equal(sounds.size, Object.keys(dinosaurs).length);
});

test('heavy steps need continuous local motion and never replay after an absence or a stale update', () => {
  const { voices, visit } = recorder();
  const walk = (time, x) => visit({ ...rex, x, targeting: true }, time, true);
  walk(0, 2);
  walk(0.1, 3);
  walk(0.2, 4);
  assert.equal(voices.length, 0);
  walk(0.3, 4.4);
  assert.ok(voices.some((v) => v.wave === 'sine' && v.from > v.to && v.span < 0.7));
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

test('one pack alarm, with a directional warning and snap for each actual pounce', () => {
  const { audio, voices } = recorder();
  const pack = [12, -9, 18].map((x, id) => ({
    ...rex,
    x,
    id: 'raptor-' + id,
    species: 'velociraptor',
    mode: 'alert',
    targeting: true,
  }));
  const sound = (now) => {
    voices.length = 0;
    audio.danger(pursuer(pack), miner, now, pack);
  };
  sound(0);
  assert.ok(voices.some((v) => v.at === 0 && v.pan > 0));
  assert.ok(voices.some((v) => v.at > 0.2 && v.pan < 0));
  pack.forEach((d) => {
    d.mode = 'chase';
  });
  sound(1);
  assert.equal(voices.length, 0);
  Object.assign(pack[1], { mode: 'bite', aim: miner, wind: 0.04 });
  sound(6);
  assert.ok(voices.length && voices.every((v) => v.pan < 0));
  sound(6.1);
  assert.equal(voices.length, 0);
  pack[1].wind = 0.93;
  sound(6.7);
  assert.ok(voices.length && voices.every((v) => v.pan < 0));
  sound(6.75);
  assert.equal(voices.length, 0);
  Object.assign(pack[1], { mode: 'chase', aim: null, wind: 0 });
  Object.assign(pack[2], { mode: 'bite', aim: miner, wind: 0.07 });
  sound(7);
  assert.ok(voices.length && voices.every((v) => v.pan > 0));
  Object.assign(pack[2], { mode: 'chase', aim: null, wind: 0 });
  sound(8);
  assert.equal(voices.length, 0);
});

test('raptor footfalls share a beat, the giant carries farther and a swimming Spinosaurus leaves a wake', (t) => {
  t.mock.method(Math, 'random', () => 0.5);
  function footsteps(species, x, count = 1, swimming = false) {
    const { audio, voices } = recorder();
    for (let time = 0; time < 0.31; time += 0.1) {
      const animals = Array.from({ length: count }, (_, id) => ({ ...rex, species, id, swimming, x: x + time * 11 }));
      audio.ambient({ dinosaurs: animals, time }, miner, time, true);
    }
    return voices;
  }
  assert.ok(footsteps('brontosaurus', 32).some((v) => v.wave === 'sine' && v.span < 0.9));
  assert.equal(footsteps('brachiosaurus', 35).length, 0);
  assert.equal(footsteps('brontosaurus', 60).length, 0);
  const claws = footsteps('velociraptor', 10);
  assert.ok(claws.length);
  assert.deepEqual(footsteps('velociraptor', 10, 3), claws);
  assert.equal(footsteps('velociraptor', 40, 3).length, 0);
  assert.ok(footsteps('spinosaurus', 10).some((v) => v.wave === 'sine'));
  const wake = footsteps('spinosaurus', 10, 1, true);
  assert.ok(wake.length && wake.every((v) => v.wave === 'noise'));
});

function contact(d, p = miner) {
  const samples = [];
  const { visit, voices } = recorder((name, at, gain, pan, rate, cutoff, envelope, send) => {
    samples.push({ name, at, gain, pan, rate, cutoff, envelope, send });
    return true;
  });
  visit({ ...rex, ...d, x: d.x + 3 }, 0, true, p);
  visit({ ...rex, ...d }, 0.2, true, p);
  assert.equal(voices.length, 0, 'no procedural noise or synth tone over real footstep recordings');
  return samples;
}

test('every species has a directional step that softens with distance, scales with size, and picks its weight bank', (t) => {
  t.mock.method(Math, 'random', () => 0.5);
  const expectedBanks = {
    velociraptor: 'dinoStepLight0',
    dilophosaurus:'dinoStepLight0', pachycephalosaurus:'dinoStepLight0',
    parasaurolophus: 'dinoStepMed0',
    ankylosaurus:'dinoStepMed0',stegosaurus:'dinoStepMed0',
    triceratops: 'dinoStepMed0',
    allosaurus:'dinoStepMed0',
    tyrannosaurus: 'dinoStepMed0',
    spinosaurus: 'dinoStepMed0',
    brachiosaurus: 'dinoStepHeavy0',
    brontosaurus: 'dinoStepHeavy0',
  };
  const order = Object.keys(expectedBanks);
  assert.deepEqual(new Set(order), new Set(Object.keys(dinosaurs)));
  let previous;
  for (const species of order) {
    const [near] = contact({ species, x: 4 });
    const [far] = contact({ species, x: 12 }, { ...miner, yaw: Math.PI });
    assert.equal(near.name, expectedBanks[species], species);
    assert.ok(near.gain > far.gain && far.gain > 0 && near.cutoff > far.cutoff, species);
    assert.ok(near.pan > 0 && far.pan < 0 && near.send < far.send, species);
    assert.deepEqual(contact({ species, x: 40 }), []);
    if (previous) {
      assert.ok(near.gain > previous.gain && near.cutoff < previous.cutoff, species);
    }
    previous = near;
  }
});

test('turning reveals a nearby walker, but obstacles, fading and immersion silence its feet', () => {
  const behind = { x: 4, z: 8 };
  assert.ok(contact(behind)[0].pan > 0);
  assert.ok(contact(behind, { ...miner, yaw: Math.PI })[0].pan < 0);
  assert.deepEqual(contact({ ...behind, fade: 0 }), []);
  assert.deepEqual(contact({ ...behind, mode: 'bite' }), []);
  assert.deepEqual(contact(behind, { ...miner, dive: 1 }), []);
  assert.deepEqual(contact({ ...behind, species: 'spinosaurus', swimming: true, submerged: 2 }), []);
  // A trunk in Amberwood, then a bare ridge with an otherwise clear path.
  assert.deepEqual(contact({ x: 140, z: 74 }, { x: 129, z: 74 }), []);
  const rim = { x: 520, z: -599 };
  const beyond = { x: 544, z: -599 };
  assert.ok(clearLine(rim, beyond));
  assert.deepEqual(contact(beyond, rim), []);
});

test('a giant outside camp stays quiet at the lift but can be heard at the nearby boundary', () => {
  const { audio, voices } = recorder();
  for (let i = 0; i <= 6; i++) {
    const d = { ...rex, x: 78 + i, species: 'brontosaurus', fade: 1 };
    const time = i / 10;
    audio.ambient({ time, safe: true, dinosaurs: [d] }, { ...miner, x: i > 3 ? 66 : 0 }, time, false);
    if (i === 3) assert.equal(voices.length, 0);
  }
  assert.ok(voices.some((v) => v.wave === 'sine' && v.pan > 0));
});

test('simultaneous pack steps pan toward the closest contact, independent of snapshot ordering', () => {
  const samples = [];
  const { audio, voices } = recorder((name, at, gain, pan) => {
    samples.push({ name, pan });
    return true;
  });
  for (const i of [0, 1]) {
    const pack = [10, -5].map((x, id) => ({ ...rex, species: 'velociraptor', id, x: x + i }));
    audio.ambient({ dinosaurs: pack, time: i * 0.1 }, miner, i * 0.1, true);
  }
  assert.equal(samples.length, 1);
  assert.equal(samples[0].name, 'dinoStepLight0');
  assert.ok(samples[0].pan < 0);
  assert.equal(voices.length, 0);
});

test('sampled calls carry a species voice, get muffled with distance and leave combat clear', (t) => {
  t.mock.method(Math, 'random', () => 0.5);
  const variants = new Set();
  for (const species of Object.keys(dinosaurs)) {
    const samples = [];
    const { visit, voices } = recorder((name, at, gain, pan, rate, cutoff) => {
      samples.push({ name, at, gain, pan, rate, cutoff });
      return true;
    });
    const d = { ...rex, species };
    visit(d, 0, true);
    visit(d, 1);
    visit({ ...d, x: -117 }, 23);
    assert.equal(voices.length, 0);
    assert.equal(samples.length, 3, 'one distant reflection and no ambient calls during combat');
    const [near, far, echo] = samples;
    assert.ok(echo.at > far.at && echo.pan > 0 && echo.gain < far.gain);
    assert.equal(echo.name, far.name);
    assert.ok(near.pan > 0 && far.pan < 0);
    assert.ok(near.cutoff > far.cutoff && near.gain > far.gain);
    variants.add(near.name + '-' + near.rate);
  }
  assert.equal(variants.size, Object.keys(dinosaurs).length);
});

test('a sampled raptor alarm gets one reply from its own pack and each pounce has a single impact', () => {
  const calls = [];
  const { audio } = recorder((name, at, gain, pan) => {
    calls.push({ name, at, pan });
    return true;
  });
  const lead = { ...rex, species: 'velociraptor', pack: 'a', targeting: true, mode: 'alert' };
  const group = [lead, { ...lead, id: 'outsider', pack: 'b' }, { ...lead, id: 'wing', x: -9 }];
  audio.danger(lead, miner, 4, group);
  audio.danger(lead, miner, 4.1, group);
  assert.deepEqual(
    calls.map((c) => c.name),
    ['shriek', 'answer']
  );
  assert.ok(calls[0].pan > 0 && calls[1].pan < 0 && calls[1].at > calls[0].at);
  for (const wind of [0.1, 0.55, 0.88, 0.95]) audio.danger({ ...lead, mode: 'bite', wind }, miner, 6 + wind, group);
  assert.deepEqual(
    calls.slice(2).map((c) => c.name),
    ['shriek', 'step2']
  );
});

test('recorded footsteps rotate three cuts, with the largest animals pitched down', () => {
  const calls = [];
  const { visit, voices } = recorder((name, at, gain, pan, rate) => {
    calls.push({ name, rate });
    return true;
  });
  for (let i = 0; i <= 12; i++) visit({ ...rex, species: 'brontosaurus', x: 12 + i }, i * 0.1, true);
  assert.equal(voices.length, 0);
  assert.deepEqual(
    calls.map((c) => c.name),
    ['dinoStepHeavy0', 'dinoStepHeavy1', 'dinoStepHeavy2', 'dinoStepHeavy0']
  );
  assert.ok(calls.every((c) => c.rate > 0 && c.rate < 1));
});

test('acid launch and pool sound once at the projectile location across repeated snapshots', () => {
  const clips = [];
  const { audio } = recorder((name, time, gain, pan) => { clips.push([name, Math.sign(pan)]); return true; });
  const shot = { id: 'glob', pool: false, x: 5, z: 0 };
  for (const time of [0, .1, .2, .3]) {
    if (time >= .2) Object.assign(shot, { pool: true, x: -2 });
    audio.ambient({ time, spit: [shot] }, miner, time, false);
  }
  assert.deepEqual(clips, [['acidFlight', 1], ['waterPlunge', -1], ['lavaSizzle', -1]]);
});
