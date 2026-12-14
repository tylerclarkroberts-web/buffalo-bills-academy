import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dailyLine, localDayNumber } from '../client/src/guntrad-core.js';
import { createFight, simulate, G_HP, isPracticePhrase } from '../server/engine/fight.js';

const BANK = JSON.parse(readFileSync(new URL('../client/src/lines/guntrad-lines.json', import.meta.url)));
const SETS = ['lines', 'fightIntro', 'fightHit', 'fightBreak', 'fightWin', 'fightLose', 'fightThrust', 'bust', 'offer'];

test('line bank: nothing gory, slurry or about real people', () => {
  const banned = /\b(blood|kill|die|dead|death|gore|gun|shoot|stab|knife|murder|suicide|drunk|retard|idiot|stupid|trump|biden|musk|elon|obama|vegas golden knights)\b/i;
  for (const s of SETS) for (const l of BANK[s]) assert.ok(!banned.test(l), l);
});

test('daily tagline: same line all day, changes at local midnight, no repeat until the bank is used up', () => {
  const L = BANK.lines;
  const morning = new Date(2026, 9, 30, 0, 1), night = new Date(2026, 9, 30, 23, 59), next = new Date(2026, 9, 31, 0, 1);
  assert.equal(dailyLine(L, morning), dailyLine(L, night));
  assert.notEqual(dailyLine(L, night), dailyLine(L, next));
  assert.equal(localDayNumber(next) - localDayNumber(night), 1);
  const seen = new Set();
  for (let i = 0; i < L.length; i++) seen.add(dailyLine(L, new Date(2026, 0, 1 + i, 12)));
  assert.equal(seen.size, L.length);
  assert.equal(dailyLine([], morning), '');
});

test('practice fight phrase: case-insensitive and trimmed, nothing else matches; practice runs the full Guntrad', () => {
  for (const t of ['practice fight', 'Practice Fight', '  PRACTICE FIGHT  ', 'practice   fight']) assert.equal(isPracticePhrase(t), true, t);
  for (const t of ['practice', 'fight', 'practice fight!', 'practice fights', 'lets practice fight', '', null, 42]) assert.equal(isPracticePhrase(t), false, String(t));
  const d = createFight(42); assert.equal(d.g.hp, G_HP); assert.equal(d.gMax, G_HP);
  const a = simulate(7, [], 600), b = simulate(7, [], 600); assert.deepEqual(a, b);
});
