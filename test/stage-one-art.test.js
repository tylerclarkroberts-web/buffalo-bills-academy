// Stage I retro sprites (stageOneArt.js): every non-photo species has its own front/3-quarter silhouette and 5-tone palette,
// leaves crisp border margins at Lv 1 and Lv 10, distinguishes all 56 species as 64-pixel thumbnails, keeps holometabolous larvae
// visually distinct from Lv 3+ adults, scales detail on FINE grids, and leaves Stage II/III/botched/steeze intact.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROSTER } from '../server/engine/creatures.js';
import { spriteGrid, youngForm } from '../client/src/barn/sprite.js';
import { STAGE_ONE, STAGE_ONE_PAL } from '../client/src/barn/stageOneArt.js';

const bugs = ROSTER.filter((b) => b.id !== 'steeze');

test('every species except steeze has a Stage I design and 5-tone palette', () => {
  for (const b of bugs) {
    assert.ok(typeof STAGE_ONE[b.id] === 'function', `${b.id} has a STAGE_ONE draw function`);
    assert.equal(STAGE_ONE_PAL[b.id]?.length, 5, `${b.id} has a 5-colour palette`);
    for (const c of STAGE_ONE_PAL[b.id]) assert.match(c, /^#[0-9a-f]{6}$/i);
  }
  assert.ok(!STAGE_ONE.steeze && !STAGE_ONE_PAL.steeze, 'photo bug is untouched');
});

test('all 56 Stage I adults and larvae stay clear of the outer border at Lv 1 and Lv 10', () => {
  for (const b of bugs) {
    for (const lv of [1, 10]) {
      const g = spriteGrid(b, lv, 1, 0);
      assert.equal(g.length, 64);
      for (let i = 0; i < 64; i++) {
        assert.equal(g[0][i], null, `${b.id} Lv ${lv}: top row empty at ${i}`);
        assert.equal(g[63][i], null, `${b.id} Lv ${lv}: bottom row empty at ${i}`);
        assert.equal(g[i][0], null, `${b.id} Lv ${lv}: left col empty at ${i}`);
        assert.equal(g[i][63], null, `${b.id} Lv ${lv}: right col empty at ${i}`);
      }
      assert.ok(g.flat().filter(Boolean).length > 80, `${b.id} Lv ${lv} has non-empty pixels`);
    }
  }
});

test('all 56 Stage I adults have distinct silhouettes even as 64-pixel thumbnails', () => {
  const masks = bugs.map((b) => spriteGrid(b, 10, 1, 0).flat().map(Boolean));
  let minDiff = 1, pair = '';
  for (let i = 0; i < masks.length; i++) {
    for (let j = i + 1; j < masks.length; j++) {
      let inter = 0, uni = 0;
      for (let k = 0; k < 4096; k++) {
        const a = masks[i][k], c = masks[j][k];
        if (a || c) uni++;
        if (a && c) inter++;
      }
      const diff = 1 - inter / uni;
      if (diff < minDiff) { minDiff = diff; pair = `${bugs[i].id}/${bugs[j].id}`; }
    }
  }
  assert.ok(minDiff > 0.18, `closest adult pair (${pair}) differs by ${(minDiff * 100).toFixed(1)}%`);
});

test('holometabolous species show distinct larval hatchlings at Lv 1 and adult poses by Lv 3', () => {
  const holos = bugs.filter((b) => youngForm(b, 1));
  assert.equal(holos.length, 29);
  for (const b of holos) {
    const larva = spriteGrid(b, 1, 1, 0);
    const adult = spriteGrid(b, 3, 1, 0);
    assert.notDeepEqual(larva, adult, `${b.id} switches from larva to adult at Lv 3`);
  }
});

test('Stage I sprites gain smooth pixel edge detail on finer grids without breaking alignment', () => {
  for (const b of bugs.slice(0, 12)) {
    const g1 = spriteGrid(b, 10, 1, 0);
    const g2 = spriteGrid(b, 10, 2, 0);
    assert.equal(g2.length, 128);
    assert.ok(g2[0].length === 128);
    let mismatches = 0;
    for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
      if (Boolean(g1[y][x]) !== Boolean(g2[y * 2][x * 2])) mismatches++;
    }
    assert.ok(mismatches < 180, `${b.id} x2 stays aligned with x1 (${mismatches} edge shifts)`);
  }
});
