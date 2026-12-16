import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, idOf, STARVE_MS } from '../server/barn.js';
import { changeGuide } from '../server/valley/guideSwap.js';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-guide-swap-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let time = Date.parse('2032-05-01T18:00:00Z');
  const now = () => time;
  const open = () => {
    const store = new Store(dir), accounts = new Accounts({ store, now });
    return new Barn({ store, accounts, now });
  };
  const barn = open();
  const player = barn.store.players.ann = { id: 'ann', name: 'Ann', createdAt: time };
  barn.accounts.ensure(player);
  barn.store.savePlayers();
  function add(species, extra) {
    time += 50;
    return barn.adopt('ann', { wildId: 'w' + time, battleId: 'b' + time, species, level: 10, ...extra });
  }
  return { barn, player, open, add, advance(ms) { time += ms; } };
}

const switchTo = (barn, current, next) => changeGuide(barn, 'ann', { bug: idOf(next), partner: idOf(current) });

test('a stall guide uses the standard partner and party rules and can switch back after restart', t => {
  const { barn, add, open } = fixture(t);
  const home = add('lamprima'), guide = add('halobates'), rare = add('phloeodes');
  barn.commitDoc({ parties: { ann: [idOf(guide), idOf(rare)] }, guideDuty: { bob: { guide: 22, home: 11 } } });
  assert.equal(switchTo(barn, home, guide), undefined);
  assert.deepEqual(barn.doc.parties.ann, []);
  assert.ok(barn.penOf('ann', idOf(home)).benchedAt);
  const back = open();
  assert.equal(idOf(back.penOf('ann')), idOf(guide));
  assert.deepEqual(back.doc.guideDuty.ann, { guide: idOf(guide), home: idOf(home) });
  switchTo(back, guide, home);
  assert.deepEqual(open().doc.guideDuty, { bob: { guide: 22, home: 11 } });
  assert.equal(idOf(back.penOf('ann')), idOf(home));
  assert.equal(back.setPartner('ann', idOf(guide)).pen.id, idOf(guide), 'ordinary Barn API still returns its view');
});

test('a manual change of partner retires the old assignment even if the scout comes back', t => {
  const { barn, add, open } = fixture(t);
  const home = add('lamprima'), guide = add('sagra'), next = add('halobates');
  switchTo(barn, home, guide);
  barn.setPartner('ann', idOf(next));
  barn.setPartner('ann', idOf(guide));
  assert.equal(open().doc.guideDuty.ann, undefined);
});

test('a frozen guide thaws directly into a full Barn and the former partner can return to duty', t => {
  const { barn, add, open, advance } = fixture(t);
  const home = add('megachile'), spare = add('sagra'), reserve = add('halobates');
  const frozen = add('phloeodes', { shiny: true });
  // Simulate a well-fed partner while the frozen guide waits past starvation.
  const wait = STARVE_MS * 2;
  advance(wait);
  home.fedAt = barn.now();
  barn.commitDoc({ parties: { ann: [idOf(spare), idOf(reserve)] },
    challenges: [{ from: 'bob', to: 'ann', toBug: idOf(home) }],
    playerChallenges: [{ from: 'ann', bugs: [idOf(home)] }] });
  const bench = structuredClone(barn.doc.bench);
  switchTo(barn, home, frozen);
  const resumed = open();
  assert.equal(resumed.penOf('ann').fedAt, frozen.fedAt + wait);
  assert.equal(resumed.penOf('ann').shiny, true);
  assert.deepEqual(resumed.doc.bench, bench);
  assert.deepEqual(resumed.doc.parties.ann, [idOf(spare)]);
  assert.equal(resumed.farmBugs('ann').at(-1).farmedAt, barn.now());
  assert.deepEqual(resumed.doc.challenges, []);
  assert.deepEqual(resumed.doc.playerChallenges, []);
  assert.deepEqual(resumed.doc.guideDuty.ann, { guide: idOf(frozen), home: idOf(home) });
  switchTo(resumed, frozen, home);
  assert.equal(resumed.penOf('ann').species, 'megachile', 'original Legendary can return');
  assert.equal(open().doc.guideDuty.ann, undefined);
  assert.equal(resumed.whereIs('ann', idOf(frozen)), 'farm');
});

test('a same-species farm guide rotates with the partner without moving another stall or evicting a farm bug', t => {
  const { barn, add } = fixture(t);
  const home = add('lamprima'), guide = add('lamprima', { routeDuplicates: true });
  assert.ok(barn.room('ann'));
  switchTo(barn, home, guide);
  assert.deepEqual(barn.bugs('ann').map(idOf), [idOf(guide)]);
  assert.deepEqual(barn.farmBugs('ann').map(idOf), [idOf(home)]);
  switchTo(barn, guide, home);
  add('sagra');
  add('brachinus');
  const copies = [add('lamprima'), add('lamprima')];
  const other = add('halobates');
  switchTo(barn, home, other);
  assert.deepEqual(barn.farmBugs('ann').map(idOf), [guide, ...copies, home].map(idOf));
  switchTo(barn, other, home);
  assert.deepEqual(barn.farmBugs('ann').map(idOf), [guide, ...copies, other].map(idOf));
});

test('a duplicate occupying another stall is a Barn decision, including a copy of the outgoing partner', t => {
  const { barn, add } = fixture(t);
  const home = add('lamprima');
  add('sagra');
  add('lamprima');
  const duplicate = add('sagra'), sameAsHome = add('lamprima'), other = add('brachinus');
  for (const p of [duplicate, sameAsHome, other]) assert.throws(() => switchTo(barn, home, p), /Barn first/);
  assert.equal(barn.penOf('ann'), home);
  assert.equal(barn.doc.guideDuty?.ann, undefined);
});

test('stale, ambiguous or unavailable guides never displace a partner', t => {
  const { barn, add, player } = fixture(t);
  const home = add('lamprima'), stall = add('sagra'), other = add('brachinus'), farm = add('halobates');
  const swap = () => switchTo(barn, home, farm);
  assert.throws(() => changeGuide(barn, 'ann', { bug: String(idOf(farm)), partner: idOf(home) }), /different/);
  assert.throws(() => switchTo(barn, stall, farm), /partner changed/);
  assert.throws(() => switchTo(barn, home, home), /different/);
  assert.throws(() => switchTo(barn, home, { eggAt: 11 }), /Check both/);
  barn.mines = { doc: { active: { ann: { shaft: '7' } } } };
  assert.throws(swap, /shift/);
  delete barn.mines.doc.active.ann;
  barn.onExpedition = () => true;
  assert.throws(swap, /Shaft 13/);
  barn.onExpedition = () => false;
  const fightOf = barn.fights.fightOf;
  barn.fights.fightOf = () => ({ id: 'live' });
  assert.throws(swap, /bout/);
  barn.fights.fightOf = fightOf;
  player.barnBouts = { open: { petBornAt: home.bornAt } };
  assert.throws(swap, /posting/);
  delete player.barnBouts;
  barn.doc.trades = [{ from: 'ann', status: 'open', expiresAt: barn.now()+300, give: [{ id: idOf(home) }] }];
  assert.throws(swap, /trade/);
  barn.doc.trades = [];
  other.heesheeHeldAt = barn.now();
  assert.throws(swap, /Heeshee/);
  delete other.heesheeHeldAt;
  for (const p of [home, stall, farm]) for (const key of ['taken', 'sick', 'faintedAt']) {
    p[key] = barn.now();
    assert.throws(() => switchTo(barn, home, p === stall ? stall : farm), /healthy/);
    delete p[key];
  }
  farm.eggAt = idOf(stall);
  assert.throws(() => switchTo(barn, home, stall), /Check both/);
  assert.equal(barn.penOf('ann'), home);
  assert.equal(barn.doc.guideDuty?.ann, undefined);
});

test('a failed write cannot persist the assignment or either half of a partner swap', t => {
  const { barn, add, open } = fixture(t);
  const home = add('lamprima'), stall = add('sagra');
  add('brachinus');
  const farm = add('phloeodes');
  const save = barn.store.saveDoc.bind(barn.store);
  barn.store.saveDoc = (key, doc) => {
    if (key === 'barn' && doc.pens.ann !== home) throw new Error('disk full');
    save(key, doc);
  };
  for (const next of [stall, farm]) {
    assert.throws(() => switchTo(barn, home, next), /disk full/);
    for (const snapshot of [barn, open()]) {
      assert.equal(idOf(snapshot.penOf('ann')), idOf(home));
      assert.deepEqual(snapshot.farmBugs('ann').map(idOf), [idOf(farm)]);
      assert.equal(snapshot.doc.guideDuty?.ann, undefined);
    }
  }
});
