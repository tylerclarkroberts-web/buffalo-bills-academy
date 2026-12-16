import assert from 'node:assert/strict';

// Move under our own control before testing the optional guide route.
export async function walkTo(page, target, { touch = false, keyboard = false, shot } = {}) {
  await page.locator('[data-test=ritual][data-phase=' + target + ']').waitFor();
  const follow = page.locator('[data-test=py-follow]');
  await follow.waitFor();
  await page.waitForTimeout(360);
  if (shot) await shot(target === 'explore' ? 'pyramid' : target);
  if (touch) {
    const stick = await page.locator('[data-test=py-stick]').boundingBox();
    const x = stick.x + stick.width / 2, y = stick.y + stick.height / 4;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {type:'touchStart',touchPoints:[{x,y}]});
    await page.waitForTimeout(340);
    await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd',touchPoints:[]});
    await cdp.detach();
    await follow.tap();
  } else {
    await page.keyboard.down('w');
    await page.waitForTimeout(340);
    await page.keyboard.up('w');
    await follow.click();
  }
  const enter = page.locator('[data-test=py-interact]');
  await enter.waitFor({timeout:90000});
  await shot?.(target === 'explore' ? 'seals' : 'miners');
  if (keyboard) await page.keyboard.press('e');
  else if (touch) await enter.tap();
  else await enter.click();
}

// Solve the randomized floor from the scout's visible answer, just as a player
// would. No knowledge of the seed or of which stones are trapped.
export async function crossPassage(page, { touch, keyboard = false, mistake = false, unchanged, shot }) {
  const phase = name => page.locator('[data-test=ritual][data-phase=' + name + ']').waitFor();
  const stone = index => page.locator('[data-test=press-stone-' + index + ']');
  async function listen(row) {
    await phase('listen');
    assert.equal(await page.locator('[data-test=ritual]').getAttribute('data-row'), String(row));
  }
  async function select(index) {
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
  }
  async function knock(index) {
    await select(index);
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

  await walkTo(page, 'explore', {touch,keyboard,shot});
  await phase('hall');
  if (shot && !touch) {
    await page.waitForTimeout(1250);
    await shot('hall');
  }
  await phase('bait');
  await select(0);
  await phase('stamp');
  unchanged();
  if (shot) {
    await page.waitForTimeout(860);
    await shot('stamp');
  }
  for (let row = 1; row <= 3; row++) {
    await listen(row);
    if (row === 1) await shot?.('listen');
    let failed = -1;
    if (row === 1) assert.ok(await stone(0).isDisabled());
    if (mistake && row === 1) {
      failed = 1;
      if (await knock(1) === 2) {
        failed = 2;
        assert.notEqual(await knock(2), 2);
      }
      await step();
      await phase('stamp');
      unchanged();
      await shot?.('second-stamp');
      await listen(row);
      assert.ok(await stone(failed).isDisabled(), 'the sprung stone should stay disabled');
      unchanged();
      await shot?.('retry');
    }
    // Start on each of the three digits in turn, then try the others.
    let safe = false;
    for (let i = 0; i < 3; i++) {
      const index = (row - 1 + i) % 3;
      if (row === 1 && index === 0) continue;
      if (index !== failed && await knock(index) === 2) { safe = true; break; }
    }
    assert.ok(safe, 'no double echo on row ' + row);
    if (row === 1) await shot?.('checked');
    await step();
    await phase('crossing');
    if (row === 2 && shot) {
      if (!touch) await page.waitForTimeout(655);
      await shot('crossing');
    }
  }
  await phase('unseal');
  await shot?.('unseal');
  await walkTo(page, 'chamber', {touch,keyboard,shot});
  await phase('arrival');
  unchanged();
}
