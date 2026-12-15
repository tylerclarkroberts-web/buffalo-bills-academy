import assert from 'node:assert/strict';

// Solve the randomized floor from the scout's visible answer, just as a player
// would. No knowledge of the seed or of which stones are trapped.
export async function crossPassage(page, { touch, keyboard = false, mistake = false, unchanged, shot }) {
  const phase = name => page.locator('[data-test=ritual][data-phase=' + name + ']').waitFor();
  const stone = index => page.locator('[data-test=press-stone-' + index + ']');
  async function listen(row) {
    await phase('listen');
    assert.equal(await page.locator('[data-test=ritual]').getAttribute('data-row'), String(row));
  }
  async function knock(index) {
    if (keyboard) await page.keyboard.press(String(index + 1));
    else {
      // The camera moves the projected targets. Hit the actual center, and
      // verify the dialogue isn't covering it even on short phone screens.
      await page.waitForFunction(i => {
        const el = document.querySelector('[data-test=press-stone-' + i + ']');
        if (!el || el.disabled) return false;
        const r = el.getBoundingClientRect();
        return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }, index, { timeout: 5000 });
      const box = await stone(index).boundingBox();
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      if (touch) await page.touchscreen.tap(x, y);
      else await page.mouse.click(x, y);
    }
    await phase('knock');
    await phase('checked');
    const echoes = page.locator('[data-test=press-echoes]');
    await echoes.waitFor();
    const count = await echoes.getAttribute('data-count');
    assert.match(count, /^[123]$/);
    return Number(count);
  }
  async function step() {
    if (keyboard) return page.keyboard.press('Enter');
    const button = page.locator('[data-test=press-step]');
    return touch ? button.tap() : button.click();
  }

  await phase('hall');
  if (shot && !touch) {
    await page.waitForTimeout(1250);
    await shot('hall');
  }
  for (let row = 1; row <= 3; row++) {
    await listen(row);
    if (row === 1) await shot?.('listen');
    let failed = -1;
    if (mistake && row === 1) {
      failed = 0;
      if (await knock(0) === 2) {
        failed = 1;
        assert.notEqual(await knock(1), 2);
      }
      await step();
      await phase('stamp');
      unchanged();
      await shot?.('stamp');
      await listen(row);
      assert.ok(await stone(failed).isDisabled(), 'the sprung stone should stay disabled');
      unchanged();
      await shot?.('retry');
    }
    // Start on each of the three digits in turn, then try the others.
    let safe = false;
    for (let i = 0; i < 3; i++) {
      const index = (row - 1 + i) % 3;
      if (index !== failed && await knock(index) === 2) { safe = true; break; }
    }
    assert.ok(safe, 'no double echo on row ' + row);
    if (row === 1) await shot?.('checked');
    await step();
    await phase('crossing');
    if (row === 2) await shot?.('crossing');
  }
  await phase('unseal');
  await shot?.('unseal');
  await phase('arrival');
  unchanged();
}
