import test from 'node:test';
import assert from 'node:assert/strict';
import { firstAcidSeconds, FIRST_ACID_FLOOR_S } from '../server/valley/catalog.js';
import { CHIMERA_MINE_MULT } from '../server/engine/chimera.js';

test('Shaft 13 First Acid: the Bendy Straw really cuts twice as fast and the Shop-Vac is faster still', () => {
  assert.equal(firstAcidSeconds(), 24);
  assert.equal(firstAcidSeconds(1), 24);
  assert.equal(firstAcidSeconds(2), 12, 'Bendy Straw: 2x');
  assert.ok(firstAcidSeconds(10) <= firstAcidSeconds(2) / 1.5, 'Shop-Vac clearly beats the straw');
  assert.ok(firstAcidSeconds(10) >= FIRST_ACID_FLOOR_S, 'a cut still takes a real hold');
  assert.ok(firstAcidSeconds(12) <= firstAcidSeconds(10), 'Diamond Pickaxe is at least as fast as the Shop-Vac');
  assert.equal(firstAcidSeconds(10 * CHIMERA_MINE_MULT), FIRST_ACID_FLOOR_S);
  // monotonic: better gear never slows the cut
  let last = Infinity;
  for (const r of [1, 2, 3, 10, 12, 30, 36]) { const s = firstAcidSeconds(r); assert.ok(s <= last); last = s; }
});

test('Shaft 13 raptors telegraph their pounce for at least 1.2 s without losing damage', async () => {
  const src = await (await import('node:fs/promises')).readFile(new URL('../server/valley/dinosaurs.js', import.meta.url), 'utf8');
  assert.match(src, /velociraptor: \{ alert: 2\.3, speed: 13\.4, reach: 6\.1, stop: 3\.7, wind: 1\.2, radius: 2\.6, rest: 0\.96 \}/);
  assert.match(src, /Raptor · −40 HP/);
});
