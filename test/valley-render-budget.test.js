import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderBudget } from '../client/src/valley/renderBudget.js';

function measure(budget, rate, seconds) {
  let report = 0;
  for (let i = 0; i < rate * seconds; i++) report = budget.sample(1 / rate) || report;
  return Math.round(report);
}

test('Auto never supersamples a 1x display, and caps very large buffers without forcing low detail', () => {
  for (const [w, h, dpr, small] of [
    [1280, 800, 1, false],
    [390, 780, 1, true],
    [1600, 900, 3, true],
    [3840, 2160, 2, false],
    [8192, 720, 1, false],
  ]) {
    const budget = renderBudget(w, h, dpr, 'auto', small);
    assert.equal(measure(budget, 60, 18), 60);
    assert.ok(budget.scale <= dpr);
    assert.ok(Math.floor(w * budget.scale) * Math.floor(h * budget.scale) <= (small ? 1280 * 720 : 2560 * 1440));
    assert.ok(w * budget.scale <= 4096);
    assert.equal(budget.low, small);
  }
});

test('steady slow frames reduce Auto within a second. Short spikes or brief recovery cannot bounce detail', () => {
  const budget = renderBudget(1280, 800, 1, 'auto', false);
  budget.sample(0.1);
  measure(budget, 60, 0.7);
  assert.equal(budget.scale, 1);
  assert.equal(measure(budget, 20, 1), 20);
  assert.ok(budget.low && budget.scale < 0.85);
  const reduced = budget.scale;
  measure(budget, 60, 2);
  assert.equal(budget.scale, reduced);
  measure(budget, 30, 4);
  assert.equal(budget.scale, reduced);
  measure(budget, 14, 10);
  assert.equal(budget.scale, 0.61);
  measure(budget, 60, 20);
  assert.equal(budget.scale, 1);
  assert.equal(budget.low, false);
});

test('manual quality keeps the chosen buffer and detail despite slow or fast samples', () => {
  for (const [preset, expected] of [
    ['low', 0.72],
    ['high', 1.65],
    ['ultra', 2],
    ['cinematic', 2],
  ]) {
    const budget = renderBudget(1728, 1152, 2, preset, true);
    for (const fps of [14, 90]) {
      assert.equal(measure(budget, fps, 10), fps);
      assert.equal(budget.scale, expected);
      assert.equal(budget.low, preset === 'low');
    }
  }
});

test('Desktop Auto trades shadow maps for frame rate, while Cinematic stays fixed inside its framebuffer limit', () => {
  const desktop = renderBudget(1440, 900, 1, 'auto', false);
  const phone = renderBudget(390, 780, 3, 'auto', true);
  assert.equal(desktop.detail, 'high');
  assert.equal(desktop.shadows, true);
  assert.equal(phone.shadows, false);
  measure(desktop, 17, 3);
  assert.equal(desktop.detail, 'low');
  assert.equal(desktop.shadows, false);
  measure(desktop, 60, 20);
  assert.equal(desktop.shadows, true);
  const cinema = renderBudget(3840, 2160, 2, 'cinematic', false);
  assert.ok(cinema.scale >= 1 && cinema.scale <= 4096 / 3840);
  assert.equal(cinema.detail, 'cinematic');
  assert.equal(cinema.shadows, true);
});
