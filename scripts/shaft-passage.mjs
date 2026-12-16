import assert from 'node:assert/strict';

// Move under our own control before testing the optional guide route.
async function followGuide(page, touch) {
  const follow = page.locator('[data-test=py-follow]');
  await follow.waitFor();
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
}

export async function crossPassage(page, { touch, keyboard = false, stopInChamber = false, unchanged, shot }) {
  const phase = name => page.locator('[data-test=ritual][data-phase=' + name + ']');
  const puzzle = page.locator('[data-test^="press-"]');
  const interact = page.locator('[data-test=py-interact]');
  await phase('explore').waitFor();
  await page.locator('[data-test=py-follow]').waitFor();
  await page.waitForTimeout(360);
  await shot?.('pyramid');
  await followGuide(page, touch);

  // Watch every frame so a short beat is caught even after a long walk.
  // No input between crossing the threshold and landing in the corridor.
  for (const beat of ['step', 'catch', 'pull', 'impact', 'safe']) {
    await page.waitForFunction(name => {
      if (document.querySelector('[data-test^="press-"], [data-test=py-interact]')) {
        throw Error('The trap should spring automatically, without an interaction prompt.');
      }
      const trap = document.querySelector('[data-test=ritual][data-phase=trap]');
      return trap?.dataset.beat === name;
    }, beat, { polling: 'raf', timeout: beat === 'step' ? 90000 : 10000 });
    unchanged();
    await shot?.('trap-' + beat);
  }
  await phase('corridor').waitFor();
  await shot?.('corridor');
  await followGuide(page, touch);
  await page.locator('[data-zone=threshold]').waitFor({timeout:60000});
  await shot?.('hallway');
  await interact.waitFor({timeout:60000});
  assert.match(await interact.innerText(), /open.*door/i);
  await shot?.('door');
  unchanged();
  if (keyboard) await page.keyboard.press('e');
  else if (touch) await interact.tap();
  else await interact.click();
  await phase('chamber').waitFor();
  await page.waitForTimeout(2100);
  await page.locator('[data-test=py-follow]').waitFor();
  assert.equal(await puzzle.count(), 0);
  unchanged();
  await shot?.('chamber');
  if (stopInChamber) return;

  // Free movement resumes. Talking to a miner is an explicit choice.
  await followGuide(page, touch);
  await interact.waitFor({ timeout: 90000 });
  assert.match(await interact.innerText(), /talk to/i);
  await shot?.('miners');
  if (keyboard) await page.keyboard.press('e');
  else if (touch) await interact.tap();
  else await interact.click();
  await phase('arrival').waitFor();
  unchanged();
}
