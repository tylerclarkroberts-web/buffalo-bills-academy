import { test } from 'node:test';
import assert from 'node:assert/strict';
import { showTourneyBanner } from '../client/src/tourneyBannerRule.js';

test('Tourney banner shows on the main screens and stays off the Tourney lobby and table pages', () => {
  for (const p of ['/', '/profile', '/leaderboard', '/invest', '/store', '/barn', '/bj', '/scum/ABC123', '/room']) assert.equal(showTourneyBanner(p), true, p);
  for (const p of ['/tourney', '/tourney/', '/t/ABC123', '/t/ABC123/log', '/multi', '/mines', '/party', '/throwdown']) assert.equal(showTourneyBanner(p), false, p);
});
