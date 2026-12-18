import assert from 'node:assert/strict';
import test from 'node:test';
import { orbitalDelay } from '../client/src/mines/elhalo/audio.js';
import { createBlastShake, angLerp, pushSample, sampleAt, clockOffset, easeClock, createScaleGovernor } from '../client/src/mines/elhalo/smooth.js';

const near = (a, b, msg) => assert.ok(Math.abs(a - b) < 1e-9, `${msg || ''} ${a} vs ${b}`);
const line = () => { const b = []; for (let i = 0; i <= 3; i++) pushSample(b, i * 0.1, i, 0, 0, 0); return b; }; // 10 m/s along x

test('positions between updates: slides between the two around the asked-for moment', () => {
  const b = line();
  near(sampleAt(b, 0.15).x, 1.5);
  near(sampleAt(b, 0.2).x, 2);
  near(sampleAt(b, 0.29).x, 2.9);
  near(sampleAt(b, -1).x, 0, 'before the oldest: waits at the oldest');
});

test('positions between updates: a late update coasts on for one tick, then waits', () => {
  const b = line();
  near(sampleAt(b, 0.35).x, 3.5, 'same speed past the newest');
  near(sampleAt(b, 0.4).x, 4);
  near(sampleAt(b, 2).x, 4, 'no further than one tick');
  near(sampleAt(b, 0.35, 0).x, 3, 'no coasting when asked');
  assert.equal(sampleAt([], 1), null);
  near(sampleAt(pushSample([], 5, 7, 8, 9, 1), 99).x, 7, 'one position: it stays there');
});

test('positions between updates: keeps the last four, and a clock that goes back starts over', () => {
  const b = []; for (let i = 0; i < 9; i++) pushSample(b, i, i, 0, 0);
  assert.deepEqual(b.map((s) => s.t), [5, 6, 7, 8]);
  pushSample(b, 0.5, 100, 0, 0);
  assert.deepEqual(b.map((s) => s.x), [100], 'new match: no sliding in from the old one');
  pushSample(b, 0.5, 200, 0, 0);
  assert.equal(b.length, 1, 'same stamp twice never leaves two positions at one time');
});

test('turning takes the short way round', () => {
  near(angLerp(0.1, Math.PI * 2 - 0.1, 0.5), 0);
  const b = pushSample(pushSample([], 0, 0, 0, 0, 3.1), 0.1, 0, 0, 0, -3.1);
  assert.ok(Math.abs(Math.abs(sampleAt(b, 0.05).yaw) - Math.PI) < 0.05, 'through pi, not back through zero');
});

test('match clock: follows the fastest updates, shrugs off late ones, takes a jump at once', () => {
  const seen = [];
  assert.equal(clockOffset(seen, 12.3), 12.3);
  assert.equal(clockOffset(seen, 12.38), 12.3, 'an update 80 ms late changes nothing');
  assert.equal(clockOffset(seen, 12.29), 12.29, 'a faster one is believed');
  for (let i = 0; i < 20; i++) clockOffset(seen, 12.35);
  assert.equal(clockOffset(seen, 12.35), 12.35, 'a slower connection is believed after two seconds of it');
  assert.equal(clockOffset(seen, 40), 40, 'new match: the old ones are forgotten');
  assert.equal(seen.length, 1);
});

test('the clock we draw by eases to the estimate; only a big jump is taken at once', () => {
  assert.equal(easeClock(Infinity, 12.3, 1 / 60), 12.3, 'first update');
  near(easeClock(12.3, 12.35, 1 / 60), 12.3 + 0.03 / 60, 'a 3% change of pace');
  near(easeClock(12.3, 12.25, 1 / 60), 12.3 - 0.03 / 60);
  near(easeClock(12.3, 12.3002, 1 / 60), 12.3002, 'never past it');
  assert.equal(easeClock(12.3, 40, 1 / 60), 40);
});

test('a foe walking steadily is drawn walking steadily, however unevenly the updates arrive', () => {
  // 4 m/s, an update every 100 ms, each arriving 40 to 190 ms later; drawn at 60 fps a tick and a half behind
  let seed = 7; const R = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const arrivals = []; let last = 0;
  for (let t = 0; t < 30; t += 0.1) { last = Math.max(last, t + 0.04 + R() * 0.15); arrivals.push({ t: +t.toFixed(2), at: last }); }
  const buf = [], seen = []; let off = Infinity, draw = Infinity, i = 0, prev = null, worst = 0;
  for (let now = 0; now < 30; now += 1 / 60) {
    while (i < arrivals.length && arrivals[i].at <= now) { const a = arrivals[i++]; pushSample(buf, a.t, 4 * a.t, 0, 0); off = clockOffset(seen, a.at - a.t); }
    draw = easeClock(draw, off, 1 / 60);
    if (now < 3) continue; // a few seconds to find the fastest updates
    const x = sampleAt(buf, now - draw - 0.15, 0.1).x;
    if (prev !== null) worst = Math.max(worst, Math.abs((x - prev) * 60 - 4));
    prev = x;
  }
  assert.ok(worst < 0.2, `speed drawn stays within 5% of 4 m/s (worst off by ${worst.toFixed(2)})`);
});

const run = (g, fps, secs) => { let s; for (let i = 0; i < secs; i++) s = g.tick(fps); return s; };

test('render scale: starts where asked, inside the device limits', () => {
  assert.equal(createScaleGovernor({ max: 3, start: 1.5 }).scale, 1.5);
  assert.equal(createScaleGovernor({ max: 1.25, start: 2 }).scale, 1.25);
  assert.equal(createScaleGovernor({ max: 0.8 }).scale, 0.8, 'a zoomed-out browser draws fewer pixels than 1');
});

test('render scale: a quick phone climbs to its limit and stays', () => {
  const g = createScaleGovernor({ max: 2, start: 1.5 });
  assert.equal(run(g, 60, 3), 1.5);
  assert.equal(run(g, 60, 1), 1.75, 'four quick seconds: a step up');
  assert.equal(run(g, 60, 30), 2);
  assert.equal(run(g, 120, 30), 2);
});

test('render scale: a slow phone gives up pixels while that buys frames', () => {
  const g = createScaleGovernor({ max: 2, start: 2 });
  assert.equal(run(g, 38, 1), 2, 'one slow second is a hiccup');
  assert.equal(run(g, 38, 1), 1.75);
  assert.equal(run(g, 46, 2), 1.75, 'faster: keep the step');
  assert.equal(run(g, 46, 2), 1.5, 'still slow: another');
  assert.equal(run(g, 60, 2), 1.5);
});

// a made-up phone: its frame rate depends on how many pixels it is asked for
const play = (g, phone, secs) => { const seen = []; for (let i = 0; i < secs; i++) seen.push(g.tick(phone(g.scale))); return seen; };

test('render scale: settles where the phone keeps up, and stops at 1', () => {
  const mid = play(createScaleGovernor({ max: 2, start: 2 }), (s) => Math.min(60, 110 / (s * s)), 120); // 60 fps at 1.25, 49 at 1.5
  assert.ok(mid.slice(-60).filter((s) => s === 1.25).length >= 54, `settles at 1.25: ${mid.slice(-60).join(' ')}`);
  const weak = play(createScaleGovernor({ max: 2, start: 2 }), (s) => 24 / s, 60); // never quick, but every step helps
  assert.equal(weak[weak.length - 1], 1);
  assert.ok(Math.min(...weak) >= 1, 'never below 1');
});

test('render scale: when fewer pixels buy nothing it takes them back and does not flicker', () => {
  const g = createScaleGovernor({ max: 2, start: 2 });
  const seen = []; for (let i = 0; i < 120; i++) seen.push(g.tick(30)); // a 30 fps battery saver
  assert.equal(seen[seen.length - 1], 2);
  const dips = seen.filter((s, i) => s < 2 && seen[i - 1] === 2).length;
  assert.ok(dips <= 3, `tried ${dips} times in two minutes`);
});

test('render scale: a step up that hurts is undone and not retried straight away', () => {
  const g = createScaleGovernor({ max: 2, start: 1.5 });
  run(g, 60, 4);
  assert.equal(g.scale, 1.75);
  assert.equal(run(g, 41, 2), 1.5, 'back down');
  assert.equal(run(g, 60, 15), 1.5, 'left alone for a while');
  assert.equal(run(g, 60, 10), 1.75, 'then one more try');
});

test('blast shake reaches the booth with the sound, rebounds and settles without stacking', () => {
  const shake = createBlastShake(false);
  const arrival = 1 + orbitalDelay(102);
  shake.hit(arrival, .004);
  shake.hit(arrival, .006);
  near(shake.sample(1.29), 0);
  near(shake.sample(1.30), -.006);
  assert.ok(shake.sample(1.38) > 0);
  near(shake.sample(1.53), 0);
  const still = createBlastShake(true);
  still.hit(0, .008);
  near(still.sample(0), 0);
  near(still.sample(.08), 0);
});
