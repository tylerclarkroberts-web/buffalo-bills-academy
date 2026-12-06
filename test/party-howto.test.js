// Every GFR Party mini game explains itself (controls, scoring, how you win, live or anytime, house rules), and a
// practice run vs three CPU cousins settles exactly like a board round (practiceResult in server/party/rules.js).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MINIGAMES, PLAY, MG } from '../server/party/minigames.js';
import { practiceResult, MG_PRIZE } from '../server/party/rules.js';

test('all 15 games have a full how-to: steps, controls, scoring, how you win; the specials spell out their rule', () => {
  assert.equal(MINIGAMES.length, 15);
  for (const m of MINIGAMES) {
    assert.ok(m.how?.length >= 3 && m.controls, `${m.id} steps + controls`);
    assert.ok(PLAY[m.id]?.score?.length > 20, `${m.id} scoring`);
    assert.ok(PLAY[m.id]?.win?.length > 10, `${m.id} how you win`);
    assert.equal(typeof m.live === 'boolean' || m.live === undefined, true);
  }
  assert.match(PLAY.holly.win, /Breiden/); assert.match(PLAY.holly.win, /Dear Holly/);
  assert.match(PLAY.keetch.win, /60%/);
  assert.match(PLAY.spank.win + PLAY.spank.note, /birthday kid/i);
  for (const r of Object.values(MG.spank.roles)) assert.ok(r.how.length && r.controls);
  for (const r of Object.values(MG.keetch.roles)) assert.ok(r.how.length && r.controls);
});

test('practice vs CPU cousins: four scores, ranked and prized like the board; nothing else needed', () => {
  for (const m of MINIGAMES) {
    const r = practiceResult(m.id, m.cpu[0], { seed: 99, kid: 0 });
    assert.deepEqual(Object.keys(r.scores).map(Number), [0, 1, 2, 3], m.id);
    assert.equal(r.scores[0], m.cpu[0]);
    for (let s = 1; s < 4; s++) assert.ok(r.scores[s] >= 0 && r.scores[s] <= m.max, `${m.id} cpu ${s}`);
  }
  // a perfect quick draw beats every cousin and takes first prize
  const top = practiceResult('quickdraw', MG.quickdraw.max, { seed: 5 });
  assert.deepEqual(top.winners, [0]); assert.equal(top.awards[0], MG_PRIZE.ffa[0]);
  // same seed, same cousins
  assert.deepEqual(practiceResult('lasso', 0, { seed: 7 }).scores, practiceResult('lasso', 0, { seed: 7 }).scores);
  // an impossible score counts as zero
  assert.equal(practiceResult('chili', 99999, { seed: 3 }).scores[0], 0);
});

test('practice specials: Holly walks off unless you are Breiden; Keetch rolls the posse odds; the birthday kid escapes by outlasting the paddles', () => {
  const plain = practiceResult('holly', 3000, { seed: 1 });
  assert.equal(plain.story.kind, 'holly'); assert.deepEqual(plain.winners, []);
  const b = practiceResult('holly', 0, { seed: 1, breiden: true });
  assert.deepEqual(b.winners, [0]); assert.equal(b.awards[0], MG_PRIZE.ffa[0]);
  const k = practiceResult('keetch', 2400, { seed: 2 });
  assert.equal(k.story.kind, 'keetch'); assert.equal(k.story.bossCpu, true); assert.ok(k.story.odds >= 0.45 && k.story.odds <= 0.75);
  let wins = 0; for (let s = 1; s <= 400; s++) if (practiceResult('keetch', MG.keetch.cpu[0], { seed: s }).story.posseWins) wins += 1;
  assert.ok(wins > 400 * 0.5 && wins < 400 * 0.7, `posse won ${wins}/400 (about 60%)`);
  const asConnor = practiceResult('keetch', 2400, { seed: 2, connor: true });
  assert.equal(asConnor.story.connor, 0); assert.deepEqual(asConnor.teams[1], [0]);
  const kid = practiceResult('spank', MG.spank.max, { seed: 4, kid: 0 });
  assert.equal(kid.story.bday, 0); assert.equal(kid.story.escaped, true); assert.deepEqual(kid.winners, [0]);
  const caught = practiceResult('spank', 0, { seed: 4, kid: 0 });
  assert.equal(caught.story.escaped, false); assert.ok(!caught.winners.includes(0));
});
