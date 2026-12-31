import test from 'node:test';
import assert from 'node:assert/strict';
import { World, newWorld } from '../server/valley/world.js';
import { distance } from '../server/valley/land.js';
import { goatHerds, goatLead, GOAT_LEAD_ARRIVE } from '../server/valley/goats.js';
import { acidWork } from '../server/valley/acid.js';

function makeWorld() {
  const clock = { v: 1_700_000_000_000 };
  const world = new World(
    newWorld(() => clock.v),
    () => clock.v,
    () => 'banked',
    () => ({ next: clock.v + 60_000, text: 'sifted' }),
    () => ({ value: 0, at: clock.v }),
    { jarsByKind: () => ({ tupperware: 1 }), spend: () => { throw new Error('Must never touch bankroll'); } },
    () => true,
    () => ({ purse: 0, xp: 0, jars: 0, newLevel: 5 })
  );
  const p = world.connect('p1', 'Scout', {
    id: 'bug-p1', species: 'arthropleura', name: 'Arthro', level: 10, hp: 100, maxHp: 100,
    attack: 20, defense: 15, speed: 15, type: 'brawler',
  });
  const advance = (sec) => {
    for (let i = 0; i < Math.round(sec / 0.05); i++) {
      clock.v += 50;
      world.step();
    }
  };
  return { world, p, h: world.profile(p), advance };
}

// Stand in the field, well away from a herd so the lead has somewhere to go.
function inField(w, gap = 40) {
  const herd = goatHerds.find((h) => Math.hypot(h.x, h.z) > 120);
  w.p.x = herd.x + gap;
  w.p.z = herd.z;
  w.p.safe = false;
  w.advance(0.3);
  return herd;
}

const nearestGoat = (w) => w.world.goats.all().sort((a, b) => distance(w.p, a) - distance(w.p, b))[0];

test('Find goats: the bug leads to the nearest live goat and the guide marker follows it', () => {
  const w = makeWorld();
  inField(w);
  const goat = nearestGoat(w);
  w.world.action(w.p, { act: 'findGoats' });
  let s = w.world.snapshot(w.p);
  assert.equal(s.findingGoats, true);
  assert.equal(s.guide.kind, 'goat');
  assert.equal(s.guide.id, goat.id);
  assert.equal(s.guide.label, 'Goat');
  assert.match(w.p.notice, /has the scent/);
  const before = distance(w.p.partner, goat);
  w.advance(3);
  s = w.world.snapshot(w.p);
  assert.equal(s.findingGoats, true, 'still leading while the miner is far');
  assert.ok(distance(w.p.partner, goat) < before - 1, 'the bug walks ahead toward the goat');
});

test('Find goats: pressing again stops the search and the bug comes back', () => {
  const w = makeWorld();
  inField(w);
  w.world.action(w.p, { act: 'findGoats' });
  w.world.action(w.p, { act: 'findGoats' });
  const s = w.world.snapshot(w.p);
  assert.equal(s.findingGoats, false);
  assert.notEqual(s.guide?.kind, 'goat');
  assert.match(w.p.notice, /comes back to your side/);
});

test('Find goats: ends cleanly when the miner reaches the goat', () => {
  const w = makeWorld();
  inField(w);
  w.world.action(w.p, { act: 'findGoats' });
  const goat = w.world.goats.all().find((g) => g.id === goatLead(w.p).id);
  w.p.x = goat.x + GOAT_LEAD_ARRIVE - 1.5;
  w.p.z = goat.z;
  w.advance(0.2);
  const s = w.world.snapshot(w.p);
  assert.equal(s.findingGoats, false);
  assert.match(w.p.notice, /There\. A goat/);
});

test('Find goats: ends cleanly when the goat is gone', () => {
  const w = makeWorld();
  inField(w);
  w.world.action(w.p, { act: 'findGoats' });
  const goat = w.world.goats.all().find((g) => g.id === goatLead(w.p).id);
  w.world.goats.removeGoat(goat, w.world.t, 'hunted');
  w.advance(0.2);
  assert.equal(w.world.snapshot(w.p).findingGoats, false);
  assert.match(w.p.notice, /goat is gone/);
});

test('Find goats: Other goat picks a different goat, and taking the goat ends the lead', () => {
  const w = makeWorld();
  inField(w);
  w.world.action(w.p, { act: 'findGoats' });
  const first = goatLead(w.p).id;
  w.world.action(w.p, { act: 'nextGoat' });
  const second = goatLead(w.p)?.id;
  assert.ok(second && second !== first, 'cycles to another goat');
  assert.equal(w.world.snapshot(w.p).guide.id, second);
  const goat = w.world.goats.all().find((g) => g.id === second);
  w.p.x = goat.x + 1;
  w.p.z = goat.z;
  w.world.action(w.p, { act: 'takeGoat' });
  assert.equal(w.h.goatMeat, 1, 'goat meat collected');
  w.advance(0.2);
  assert.equal(w.world.snapshot(w.p).findingGoats, false);
});

test('Find goats and Find acid are exclusive, and Find acid still works', () => {
  const w = makeWorld();
  inField(w);
  w.world.action(w.p, { act: 'findAcid' });
  assert.equal(w.world.snapshot(w.p).findingAcid, true);
  w.world.action(w.p, { act: 'findGoats' });
  let s = w.world.snapshot(w.p);
  assert.equal(s.findingGoats, true);
  assert.equal(s.findingAcid, false, 'goat search calls off the acid search');
  assert.equal(s.guide.kind, 'goat');
  w.world.action(w.p, { act: 'findAcid' });
  s = w.world.snapshot(w.p);
  assert.equal(s.findingAcid, true);
  assert.equal(s.findingGoats, false, 'acid search calls off the goat search');
  assert.equal(s.guide.kind, 'acid');
  w.world.action(w.p, { act: 'recall' });
  assert.ok(!acidWork(w.p)?.target);
});

test('Find goats: recall and disconnect cancel the lead', () => {
  const w = makeWorld();
  inField(w);
  w.world.action(w.p, { act: 'findGoats' });
  w.world.action(w.p, { act: 'recall' });
  assert.equal(w.world.snapshot(w.p).findingGoats, false);
  w.world.action(w.p, { act: 'findGoats' });
  assert.equal(w.world.snapshot(w.p).findingGoats, true);
  w.world.disconnect(w.p.id);
  assert.equal(goatLead(w.p), undefined);
});
