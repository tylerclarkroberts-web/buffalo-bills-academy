// Bug food clarity: plain-language copy, and the UI surfaces that make feeding obvious.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { foodEffect, fedMessage, lunchLabel, foodWaitMs, FOOD_COOLDOWN_MS } from '../client/src/store/foodCopy.js';
import { USE_COOLDOWN_MS } from '../server/shop.js';


test('food copy says what a meal does, in plain words, and matches the store cooldown', () => {
  assert.equal(FOOD_COOLDOWN_MS, USE_COOLDOWN_MS.food);
  const crickets = foodEffect({ use: 'food', food: 50, heal: 6 });
  assert.match(crickets, /bigger meal than the free Feed/);
  assert.match(crickets, /\+50 Fed and 14 XP now/);
  assert.match(crickets, /\+6% HP/);
  assert.match(crickets, /below half health/);
  const jerky = foodEffect({ use: 'heal', hp: 25 });
  assert.match(jerky, /Heals 25% of a bug's health/);
  assert.match(jerky, /not a meal/);
  const tonic = foodEffect({ use: 'heal', hp: 100 });
  assert.match(tonic, /full health/);
  const msg = fedMessage({ name: 'Manticora', item: 'Cricket Snacks', food: 50, xp: 9, lunch: { name: 'Cricket Snacks', heal: 6 }, lunchKept: false });
  assert.match(msg, /Manticora ate Cricket Snacks/);
  assert.match(msg, /\+50 Fed, \+9 XP/);
  assert.match(msg, /Lunch packed/);
  const kept = fedMessage({ name: 'Manticora', item: 'Fresh Leaf Litter', food: 20, xp: 9, lunch: { name: 'Bug Banquet', heal: 10 }, lunchKept: true });
  assert.match(kept, /Kept the bigger lunch \(Bug Banquet, \+10% HP\)/);
  assert.match(lunchLabel({ name: 'Bug Banquet', heal: 10 }), /Lunch packed: Bug Banquet \(\+10% HP/);
  assert.equal(foodWaitMs(0, 0), FOOD_COOLDOWN_MS);
  assert.equal(foodWaitMs(1000, 1000 + FOOD_COOLDOWN_MS), 0);
  assert.equal(foodWaitMs(1000, 1000 + FOOD_COOLDOWN_MS - 1000), 1000);
});
