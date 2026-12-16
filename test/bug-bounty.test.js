// The Foreman's bounty: one type a day, one bug a player a day, and never a bug its owner would miss.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, BOUNTY, STANDING_BOUNTY, RARE_BOUNTY, bountyType, idOf } from '../server/barn.js';
import { ROSTER } from '../server/engine/creatures.js';
import { BOUNTY_TYPES, ANCIENT_TYPES, LEGENDARY, rarityOf, typeOf } from '../server/engine/bug-types.js';
import { jarChance, WILD } from '../server/pvp.js';
import { BUG_ITEMS } from '../server/catalog/bug.js';
import { classify } from '../server/admin/report.js';

const DAY = 24 * 3600e3;
function setup(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-bounty-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2031-06-15T18:00:00Z') }, now = () => clock.now;
  const store = new Store(dir), accounts = new Accounts({ store, now });
  store.players.a = { id: 'a', name: 'Connor', bankroll: 1000, txns: [] }; store.savePlayers();
  const barn = new Barn({ store, accounts, now, incubateMs: 1 });
  let n = 0;
  const keep = (species) => { clock.now += 10; return barn.adopt('a', { wildId: `w${++n}`, battleId: `b${n}`, species, level: 3 }); };
  const type = bountyType(clock.now), of = (rarity, want = type) => ROSTER.find((bug) => rarityOf(bug.id) === rarity && typeOf(bug.id) === want && bug.id !== 'steeze').id;
  return { clock, store, accounts, barn, keep, of, type, cash: () => store.players.a.bankroll };
}

test('the bounty takes every modern type in turn, never ancient types, and pays over jar cost', () => {
  const start = Date.parse('2031-06-15T18:00:00Z');
  assert.equal(new Set(BOUNTY_TYPES.map((_, i) => bountyType(start + i * DAY))).size, BOUNTY_TYPES.length);
  for (let d = 0; d < 365; d++) {
    const t = bountyType(start + d * DAY);
    assert.ok(BOUNTY_TYPES.includes(t) && !ANCIENT_TYPES.includes(t), `day ${d}: ${t}`);
  }
  const jar = BUG_ITEMS.find((x) => x.id === 'jar').price;
  for (const [rarity, pay] of Object.entries(BOUNTY)) {
    const cost = jar / jarChance(Number(rarity)); // the jars one catch takes on average, at no more than your bug's level
    assert.ok(pay > cost && pay < cost * 2.5, `rarity ${rarity}: pays ${pay}, costs ${Math.round(cost)}`);
  }
  assert.ok(BOUNTY[1] < BOUNTY[2] && BOUNTY[2] < BOUNTY[3]);
  assert.equal(BOUNTY[LEGENDARY], undefined);
  assert.equal(WILD.throws, 5);
});

test('he pays today’s bonus once a day, always buys any type of spare Common/Uncommon at standing prices, and pays once', (t) => {
  const { barn, keep, of, cash, clock, store } = setup(t);
  const other = BOUNTY_TYPES.find((x) => x !== bountyType(clock.now));
  keep(of(1)); // the partner: never for sale
  const wrong = keep(of(1, other)), wrongUncommon = keep(of(2, other)), stalled = keep(of(1)), farmed = keep(of(1));
  assert.equal(barn.whereIs('a', farmed), 'farm');
  assert.deepEqual(barn.bounty('a').bugs.map((b) => [b.id, b.pay]).sort((x, y) => x[0] - y[0]), [[idOf(stalled), BOUNTY[1]], [idOf(farmed), BOUNTY[1]]].sort((x, y) => x[0] - y[0]));
  assert.deepEqual(barn.bounty('a').standingBugs.map((b) => [b.id, b.pay]).sort((x, y) => x[0] - y[0]), [[idOf(wrong), STANDING_BOUNTY[1]], [idOf(wrongUncommon), STANDING_BOUNTY[2]]].sort((x, y) => x[0] - y[0]));
  for (const bug of [idOf(barn.doc.pens.a), 12345, undefined]) assert.throws(() => barn.sellBounty('a', bug), (e) => e.status === 409);
  assert.equal(cash(), 1000);

  // Standing offer buys off-type Common and Uncommon without consuming today's rotating ask.
  barn.sellBounty('a', idOf(wrong));
  barn.sellBounty('a', idOf(wrongUncommon));
  assert.equal(cash(), 1000 + STANDING_BOUNTY[1] + STANDING_BOUNTY[2]);
  assert.equal(barn.bounty('a').sold, null);

  // Today's rotating ask pays the higher daily price once, then extra same-type spares fall back to the standing price.
  barn.sellBounty('a', idOf(farmed));
  const afterDaily = 1000 + STANDING_BOUNTY[1] + STANDING_BOUNTY[2] + BOUNTY[1];
  assert.equal(cash(), afterDaily); assert.equal(barn.whereIs('a', farmed), null);
  assert.deepEqual(barn.bounty('a').sold, { name: farmed.name, paid: BOUNTY[1] });
  assert.deepEqual(barn.bounty('a').standingBugs.map((b) => [b.id, b.pay]), [[idOf(stalled), STANDING_BOUNTY[1]]]);
  barn.sellBounty('a', idOf(stalled));
  assert.equal(cash(), afterDaily + STANDING_BOUNTY[1]); assert.equal(barn.whereIs('a', stalled), null);
  assert.equal(store.loadDoc('barn', {}).bounty.a.paid, BOUNTY[1], 'the day is on disk');
  assert.deepEqual(classify(store.players.a.txns.at(-1).type), { source: 'barn', sub: 'Foreman bounty' });
  clock.now += BOUNTY_TYPES.length * DAY; // round to the same type again
  const nextDay = keep(of(1));
  barn.sellBounty('a', idOf(nextDay));
  assert.equal(cash(), afterDaily + STANDING_BOUNTY[1] + BOUNTY[1]);
});

test('he will not take a rebuilt bug, STEEZE, one that is out cold, or anything when the save fails', (t) => {
  const { barn, keep, of, cash } = setup(t);
  keep(of(1)); const bug = keep(of(1)), id = idOf(bug), steeze = keep('steeze');
  assert.ok(!barn.bounty('a').standingBugs.some((b) => b.id === idOf(steeze)), 'STEEZE never for sale');
  barn.commitPen('a', { ...barn.penOf('a', id), evo: 1 });
  assert.equal(barn.bounty('a').bugs.length, 0, 'rebuilt');
  assert.equal(barn.bounty('a').standingBugs.length, 0, 'rebuilt not in standing offer either');
  barn.commitPen('a', { ...barn.penOf('a', id), evo: 0, faintedAt: barn.now() });
  assert.equal(barn.bounty('a').bugs.length, 0, 'fainted');
  assert.equal(barn.bounty('a').standingBugs.length, 0, 'fainted not in standing offer');
  barn.commitPen('a', { ...barn.penOf('a', id), faintedAt: undefined });
  const save = barn.store.saveDoc; barn.store.saveDoc = () => { throw new Error('disk full'); };
  assert.throws(() => barn.sellBounty('a', id), /disk full/);
  barn.store.saveDoc = save;
  assert.equal(cash(), 1000); assert.equal(barn.whereIs('a', id), 'stall'); assert.equal(barn.bounty('a').sold, null);
});

test('an unhatched fossil egg is never listed as wanted for the bounty', (t) => {
  const { barn, clock } = setup(t);
  const want = bountyType(clock.now);
  const extinct = ROSTER.find((b) => ANCIENT_TYPES.includes(typeOf(b.id))).id;
  const egg = barn.layFossil('a', { species: extinct, kind: 'stone' });
  assert.equal(barn.bounty('a').type, want);
  assert.equal(barn.bounty('a').bugs.length, 0);
  assert.ok(egg.id);
});

test('Foreman stands ready with an always-open $5,000 buyout for spare modern Rares, any type and any number a day', (t) => {
  const { barn, keep, of, cash, clock, store } = setup(t);
  assert.equal(RARE_BOUNTY, 5000);
  barn.doc.stalls.a = 2; barn.save(); // 5 active stalls so rareEvolved & rareFainted stay in stalls and rareFarmed lands on GFR Farms
  keep(of(1)); // common partner (never for sale)
  const rareTodayType = keep('pheropsophus'); // Rare (fire) -> stall 2
  const rareOtherType = keep('halobates'); // Rare (water) -> stall 3
  const rareEvolved = keep('phloeodes'); // stall 4
  const rareFainted = keep('arachnocampa'); // stall 5
  const rareFarmed = keep('brevisana'); // Rare (sonic) -> GFR Farms
  const relicRare = keep('arthropleura'); // Valley/Shaft 13 species: excluded
  const legendary = keep('dryococelus'); // Legendary: excluded
  barn.commitPen('a', { ...barn.penOf('a', idOf(rareEvolved)), evo: 1 });
  barn.commitPen('a', { ...barn.penOf('a', idOf(rareFainted)), faintedAt: clock.now });

  // Advance clock until bountyType matches pheropsophus ('fire') to verify it lands in $5,000 rareBugs, not $550 bugs.
  while (bountyType(clock.now) !== 'fire') clock.now += DAY;
  const view = barn.bounty('a');
  assert.equal(view.rarePay, RARE_BOUNTY);
  assert.equal(view.bugs.length, 0, 'Rares are bought via rareBugs, not the daily Common/Uncommon slot');
  assert.deepEqual(
    view.rareBugs.map((b) => [b.id, b.pay]).sort((x, y) => x[0] - y[0]),
    [[idOf(rareTodayType), 5000], [idOf(rareOtherType), 5000], [idOf(rareFarmed), 5000]].sort((x, y) => x[0] - y[0]),
  );
  assert.ok(!view.rareBugs.some((b) => [idOf(rareEvolved), idOf(rareFainted), idOf(relicRare), idOf(legendary)].includes(b.id)));

  // Use daily Common bounty first, then sell multiple Rares on the very same day.
  const dailyCommon = keep('brachinus'); // Common fire
  barn.sellBounty('a', idOf(dailyCommon));
  assert.equal(cash(), 1000 + BOUNTY[1]);
  assert.ok(barn.bounty('a').sold, 'daily bounty is done for today');

  barn.sellBounty('a', idOf(rareTodayType));
  barn.sellBounty('a', idOf(rareFarmed));
  assert.equal(cash(), 1000 + BOUNTY[1] + 10000);
  assert.equal(barn.whereIs('a', rareTodayType), null);
  assert.equal(barn.whereIs('a', rareFarmed), null);
  assert.deepEqual(classify(store.players.a.txns.at(-1).type), { source: 'barn', sub: 'Foreman bounty' });
  assert.equal(barn.bounty('a').rareBugs.map((b) => b.id).join(), String(idOf(rareOtherType)));

  // Disk write failure leaves rare bug and bankroll untouched.
  const save = barn.store.saveDoc;
  barn.store.saveDoc = () => { throw new Error('disk full'); };
  assert.throws(() => barn.sellBounty('a', idOf(rareOtherType)), /disk full/);
  barn.store.saveDoc = save;
  assert.equal(cash(), 1000 + BOUNTY[1] + 10000);
  assert.equal(barn.whereIs('a', idOf(rareOtherType)), 'stall');
});
test('the Foreman’s chips carry what every chip shows: health, and whether the bug has trained today', (t) => {
  const { barn, keep, of, clock } = setup(t);
  const other = BOUNTY_TYPES.find((x) => x !== bountyType(clock.now));
  keep(of(1)); // the partner: never for sale
  const today = keep(of(1)), standing = keep(of(1, other));
  const row = (list, bug) => barn.bounty('a')[list].find((b) => b.id === idOf(bug));
  for (const [list, bug] of [['bugs', today], ['standingBugs', standing]]) {
    const card = row(list, bug);
    assert.ok(card.maxHp > 0 && card.hp > 0, `${list}: health`);
    assert.deepEqual(card.gym, { readyAt: 0, readyIn: 0 }, `${list}: never trained, free to train`);
  }
  barn.train('a', 'clean', idOf(today));
  const locked = row('bugs', today).gym;
  assert.ok(locked.readyIn > 0 && locked.readyAt > clock.now, 'trained today: locked until the next Pacific midnight');
});

