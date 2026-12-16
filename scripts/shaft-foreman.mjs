import assert from 'node:assert/strict';

export const hiddenUntilChamber = /sacrif|offering|permanent loss|stomp|time machine|lose .*forever|surplus rares/i;

export async function talk(page, { full = false, decline = false, touch = false, shot, warning = false } = {}) {
  const story = page.locator('[data-test=foreman-story]');
  const use = async key => {
    const el = story.locator('[data-test=story-' + key + ']:enabled');
    if (touch) await el.tap(); else await el.press('Enter');
  };
  await story.waitFor();
  assert.doesNotMatch(await story.innerText(), hiddenUntilChamber);
  if (!full) await use('skip');
  else {
    const lines = [];
    for (let i=0; i<(warning ? 3 : 10); i++) {
      const text = await story.locator('#fs-line').innerText();
      assert.doesNotMatch(text, hiddenUntilChamber);
      lines.push(text);
      if (shot && (i === 0 || i === 6)) {
        await page.waitForTimeout(680);
        await shot(i === 6 ? 'pocket' : warning ? 'return' : 'foreman');
      }
      if (i < (warning ? 2 : 9)) await use('next');
    }
    assert.match(lines.join(' '), warning ? /pit.*sure/i : /First Acid.*abomination.*Osama.*Kash.*Jafar.*Heeshee.*eleven years.*Thirty-two years.*paid shifts/i);
  }
  if (shot) await shot(warning ? 'are-you-sure' : 'worth-it');
  await use(decline ? 'decline' : 'accept');
  await story.waitFor({ state: 'detached' });
}

export async function home(page, { opened = false, scout, touch = false, shot }) {
  const story = page.locator('[data-test=foreman-story]');
  const moods = opened ? ['quiet','disappointed','disappointed','afraid','afraid'] : ['quiet','proud','proud','proud','proud'];
  const lines = [];
  for (const [i, mood] of moods.entries()) {
    assert.equal(await story.getAttribute('data-mood'), mood);
    lines.push(await story.locator('#fs-line').innerText());
    assert.equal(await story.locator('[data-test=story-decline]').count(), 0);
    if (shot && (i === 3 || (opened && i === 1))) {
      await page.waitForTimeout(830);
      await shot(mood);
    }
    const button = story.locator(i === 4 ? '[data-test=story-accept]:enabled' : '[data-test=story-next]');
    if (touch) await button.tap(); else await button.press('Enter');
  }
  assert.ok(lines.join(' ').includes(scout));
  assert.match(lines.join(' '), opened ? /saucer.*door open.*gone home/i : /saucer.*proud.*breakfast/i);
  assert.doesNotMatch(lines.join(' '), hiddenUntilChamber);
  await story.waitFor({ state: 'detached' });
}
