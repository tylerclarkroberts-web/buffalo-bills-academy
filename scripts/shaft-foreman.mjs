import assert from 'node:assert/strict';
import { foremanAccount, lastWarning } from '../client/src/mines/returnLine.js';

export const hiddenUntilChamber = /sacrif|offering|permanent loss|stomp|time machine|time travel|million years|lose .*forever|surplus rares/i;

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
    const pages = warning ? lastWarning(false) : foremanAccount;
    for (let i=0; i<pages.length; i++) {
      const text = await story.locator('#fs-line').innerText();
      assert.doesNotMatch(text, hiddenUntilChamber);
      lines.push(text);
      const still = i === 0 ? (warning ? 'return' : 'foreman') : i === 1 && !warning ? 'hesitation' : null;
      if (shot && still) {
        await page.waitForTimeout(680);
        await shot(still);
      }
      if (i + 1 < pages.length) await use('next');
    }
    if (warning) assert.match(lines.join(' '), /pit.*door.*sure/i);
    else {
      assert.equal(lines.length, 3);
      assert.doesNotMatch(lines.join(' '), /First Acid|nursery|eggs|inspector|dozer|follower|Heeshee|Kash|Jafar|machine/i);
      assert.match(lines.join(' '), /can’t talk.*might not come back.*strong bug.*trust.*level ten.*five full buckets.*shaft seven/i);
    }
  }
  if (shot) await shot(warning ? 'are-you-sure' : 'worth-it');
  await use(decline ? 'decline' : 'accept');
  await story.waitFor({ state: 'detached' });
}

export async function home(page, { opened = false, betrayed = false, scout, touch = false, shot }) {
  const story = page.locator('[data-test=foreman-story]');
  const moods = betrayed ? ['quiet','disappointed','grieving','disappointed','afraid']
    : opened ? ['quiet','grieving','disappointed','afraid','afraid'] : ['quiet','proud','proud'];
  const lines = [];
  for (const [i, mood] of moods.entries()) {
    assert.equal(await story.getAttribute('data-mood'), mood);
    lines.push(await story.locator('#fs-line').innerText());
    assert.equal(await story.locator('[data-test=story-decline]').count(), 0);
    if (mood === 'grieving') await story.locator('[data-test=guide-saucer]').waitFor();
    if (shot && (i === moods.length - 1 || mood === 'grieving' || mood === 'disappointed')) {
      await page.waitForTimeout(mood === 'grieving' ? 2000 : 830);
      await shot(mood);
    }
    const button = story.locator(i === moods.length - 1 ? '[data-test=story-accept]:enabled' : '[data-test=story-next]');
    if (touch) await button.tap(); else await button.press('Enter');
  }
  assert.ok(lines.join(' ').includes(scout));
  assert.match(lines.join(' '), betrayed ? /both got out.*saucer.*went back.*office/i : opened ? /saucer.*came back for you.*same for him.*door open.*gone home/i : /saucer.*proud.*breakfast.*Lifetime Partner.*20%.*1 in 5/is);
  assert.doesNotMatch(lines.join(' '), hiddenUntilChamber);
  await story.waitFor({ state: 'detached' });
}
