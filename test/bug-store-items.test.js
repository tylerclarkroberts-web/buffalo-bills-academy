import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Barn, CARE, BOOST_XP, BOUT_LEVEL, BOUT_XP, BOUT_WIN_XP, MAX_BOUT_STAKE, idOf } from '../server/barn.js';
import { Shop, USE_COOLDOWN_MS, BUG_COPIES } from '../server/shop.js';
import { BUG_ITEMS } from '../server/catalog/bug.js';
import { LUNCH_CAP } from '../server/engine/bout.js';
import { levelFor, xpFor } from '../server/engine/creatures.js';
import { fadedXp } from '../server/engine/bug-combat.js';

const DAY = 86400e3, HOUR = 3600e3;
const item = (id) => BUG_ITEMS.find((x) => x.id === id);

function setup() {
  const clock = { now: 10 * DAY };
  const docs = new Map();
  const store = { loadDoc: (id, fallback) => docs.get(id) || fallback, saveDoc: (id, doc) => docs.set(id, doc) };
  const barn = new Barn({ store, now: () => clock.now, incubateMs: 1, eggInt: () => 0 });
  const shop = new Shop({ store, accounts: { ensure() {} }, barn, now: () => clock.now });
  const player = { id: 'rancher', name: 'Rancher', bankroll: 10000 };
  barn.styleOf = (id, bug) => shop.bugStyle(id, bug); barn.looksOf = () => null;
  barn.layEgg(player.id); clock.now += 1; barn.view(player.id);
  const pen = barn.doc.pens[player.id];
  const setNeeds = (n) => { for (const stat of ['hunger', 'mood', 'clean']) pen.stats[stat] = { v: n, at: clock.now }; };
  const own = (id, count = 1) => { shop.inv(player.id).own[id] = count; };
  return { clock, barn, shop, player, pen, setNeeds, own };
}

test('the mister, heat lamp and ambrosia are off the shelf; one already held still shows and still works', () => {
  const { clock, barn, shop, player, pen, setNeeds, own } = setup();
  const shelf = () => shop.view(player).items.map((x) => x.id);
  for (const id of ['mister', 'heatlamp', 'food-ambrosia']) {
    assert.ok(item(id).retired && !shelf().includes(id), `${id} is not on the shelf`);
    assert.throws(() => shop.buy(player, id, { confirm: true }), (e) => e.status === 409);
    assert.equal(player.bankroll, 10000, 'and nothing is charged');
  }
  assert.ok(BUG_ITEMS.filter((x) => x.use && !x.retired).every((x) => ['food', 'feeder', 'jar', 'heal'].includes(x.use)), 'what is sold does something the free buttons cannot');
  setNeeds(20); const fedAt = pen.fedAt, xp = pen.xp;
  for (const [id, use] of [['mister', 'clean'], ['heatlamp', 'mood']]) {
    setNeeds(20);
    assert.match(item(id).desc, /still works: \+40 Mood and 6 XP/);
    own(id, 2); assert.ok(shelf().includes(id), 'the owner still sees theirs');
    shop.use(player, id);
    assert.equal(barn.needs(pen, clock.now).mood, 60);
    assert.equal(shop.inv(player.id).own[id], 1);
    assert.throws(() => shop.use(player, id), (e) => e.status === 429);
    assert.equal(USE_COOLDOWN_MS[use], 30 * 60e3);
  }
  assert.equal(pen.fedAt, fedAt); assert.equal(pen.xp, xp + 10, 'mister and lamp each give 5 care XP');
  clock.now += 30 * 60e3; setNeeds(95);
  shop.use(player, 'mister');
  assert.equal(barn.needs(pen, clock.now).mood, 100);
  clock.now += HOUR;
  assert.equal(barn.needs(pen, clock.now).mood, 98.4);
});

test('each food grants its stated Fed amount and packs its stated lunch; food cooldown and care XP are shared', () => {
  for (const food of BUG_ITEMS.filter((x) => x.use === 'food')) {
    const { clock, barn, shop, player, pen, setNeeds, own } = setup();
    setNeeds(0); own(food.id, 2); if (food.id !== 'food-fruit') own('food-fruit');
    pen.fedAt = clock.now - DAY;
    const xp = pen.xp;
    assert.ok(food.desc.includes(`+${food.food} Fed`) && food.desc.includes(`${food.heal}% of its health`));
    shop.use(player, food.id);
    assert.equal(barn.needs(pen, clock.now).hunger, food.food);
    assert.equal(pen.fedAt, clock.now); assert.equal(pen.xp - xp, 14);
    assert.deepEqual(pen.lunch, { name: food.name, heal: food.heal });
    assert.deepEqual(barn.fighter(player.id, pen).lunch, pen.lunch, 'it goes to the fight');
    assert.deepEqual(barn.view(player.id).pen.lunch, pen.lunch, 'and the Barn can show it');
    assert.throws(() => shop.use(player, 'food-fruit'), (e) => e.status === 429);
    assert.equal(USE_COOLDOWN_MS.food, 15 * 60e3);
    clock.now += 15 * 60e3; shop.use(player, food.id);
    assert.equal(pen.xp - xp, 28, 'no daily cap: every food pays');
    assert.ok(barn.needs(pen, clock.now).hunger <= 100);
  }
  const sold = BUG_ITEMS.filter((x) => x.use === 'food' && !x.retired).sort((a, b) => a.price - b.price);
  assert.ok(sold.every((x, i) => x.heal <= LUNCH_CAP && (!i || x.heal > sold[i - 1].heal)), 'a dearer food packs a bigger lunch, up to the cap');
});

test('a bug carries one lunch and keeps the bigger; eating it in a fight uses it up', () => {
  const { clock, barn, shop, player, pen, own } = setup();
  own('food-banquet'); own('food-leaf');
  shop.use(player, 'food-banquet'); clock.now += USE_COOLDOWN_MS.food;
  shop.use(player, 'food-leaf');
  assert.equal(pen.lunch.name, 'Bug Banquet', 'a snack does not replace the banquet');
  barn.lunchEaten(player.id, pen.bornAt + 1);
  assert.ok(barn.doc.pens[player.id].lunch, 'a different bug\'s fight does not touch it');
  barn.lunchEaten(player.id, pen.bornAt);
  assert.equal(barn.doc.pens[player.id].lunch, undefined);
  assert.equal(barn.view(player.id).pen.lunch, null);
});

test('free and store care have no daily XP cap: every action pays in full', () => {
  const { clock, barn, shop, player, pen, setNeeds, own } = setup();
  for (let i = 0; i < 12; i++) {
    barn.care(player.id, 'feed'); clock.now += CARE.feed.cooldownMs;
  }
  assert.equal(pen.xp, 168, 'twelve actions at 14 each, with no cap');
  own('mister'); shop.use(player, 'mister'); assert.equal(pen.xp, 173);
  barn.care(player.id, 'play'); assert.equal(pen.xp, 187);
  setNeeds(20);
  assert.throws(() => barn.care(player.id, 'clean'), (e) => e.status === 400, 'Mist is retired for regular bugs');
  own('heatlamp'); shop.use(player, 'heatlamp');
  own('food-leaf'); shop.use(player, 'food-leaf');
  assert.deepEqual(barn.needs(pen, clock.now), { hunger: 40, mood: 60 });
  assert.equal(pen.xp, 187 + 5 + 14);
});

test('feeder XP starts at the next hatch-day checkpoint', () => {
  const { clock, barn, shop, player, pen, setNeeds, own } = setup();
  clock.now += 12 * HOUR; setNeeds(100); own('feeder');
  shop.use(player, 'feeder'); assert.equal(pen.xp, 0, 'using a feeder gives no immediate XP');
  clock.now = pen.bornAt + DAY - 1;
  assert.equal(barn.view(player.id).pen.xp, 0, 'no passive XP before the checkpoint');
  clock.now += 1;
  assert.equal(barn.view(player.id).pen.xp, 8 + 9, 'day and feeder bonuses accrue');
});

test('a Golden Ambrosia still held keeps the bug looked after for 7 days; a feeder pays 9 XP per covered hatch-day checkpoint', () => {
  const { clock, barn, shop, player, pen, setNeeds, own } = setup();
  setNeeds(10); own('food-ambrosia'); own('feeder');
  assert.match(item('food-ambrosia').desc, /7 days/);
  shop.use(player, 'food-ambrosia');
  assert.equal(pen.feederUntil, clock.now + 7 * DAY);
  clock.now += 3 * DAY; assert.equal(barn.needs(pen, clock.now).hunger, 100);
  const xp = barn.view(player.id).pen.xp; // settle day XP so far
  shop.use(player, 'feeder'); assert.match(item('feeder').desc, /9 XP/);
  setNeeds(100); clock.now += 2 * DAY;
  assert.equal(barn.view(player.id).pen.xp - xp, 2 * (8 + 9), 'two covered days: day XP plus feeder XP');
});

test('feeder starts on use, fills and holds needs, extends remaining time, and needs fall again when it runs out', () => {
  const { clock, barn, shop, player, pen, setNeeds, own } = setup();
  setNeeds(50); own('feeder', 5);
  assert.equal(pen.feederUntil, undefined, 'inventory alone does not start a feeder');
  assert.match(item('feeder').desc, /Fed and Mood full for 14 days.*60 days/);
  shop.use(player, 'feeder'); const firstEnd = clock.now + 14 * DAY;
  assert.equal(pen.feederUntil, firstEnd);
  assert.equal(barn.deathAt(pen), firstEnd + 21 * DAY);
  clock.now += DAY;
  assert.deepEqual(barn.needs(pen, clock.now), { hunger: 100, mood: 100 });
  assert.equal(barn.fighter(player.id, pen).mood, 100, 'top fighting condition');
  barn.care(player.id, 'play'); // free care still works, and does not disturb what the feeder holds
  assert.deepEqual(barn.needs(pen, firstEnd), { hunger: 100, mood: 100 });
  const after = barn.needs(pen, firstEnd + 10 * HOUR);
  assert.deepEqual([after.hunger, after.mood].map(Math.round), [94, 84], 'ten hours after it runs out');
  shop.use(player, 'feeder'); assert.equal(pen.feederUntil, firstEnd + 14 * DAY);
  shop.use(player, 'feeder'); shop.use(player, 'feeder');
  assert.throws(() => shop.use(player, 'feeder'), (e) => e.status === 409);
  assert.equal(shop.inv(player.id).own.feeder, 1, 'refused extension keeps the item');
});

test('a toy earns the bug XP every day on its own, and only the one that is out', () => {
  const toys = BUG_ITEMS.filter((x) => x.slot === 'toy').sort((a, b) => a.price - b.price);
  assert.ok(toys.every((x, i) => x.xp > 0 && x.xp <= 20 && (!i || x.xp > toys[i - 1].xp)), 'a dearer toy earns more, up to 20 a day');
  for (const toy of toys) assert.ok(toy.desc.includes(`earns ${toy.xp} XP a day`));
  const { clock, barn, shop, player, setNeeds, own } = setup();
  const day = () => { const xp = barn.view(player.id).pen.xp; setNeeds(100); clock.now += DAY; return barn.view(player.id).pen.xp - xp; };
  assert.equal(day(), 8, 'no toy: the day bonus alone');
  own('toy-disco'); own('toy-twig'); shop.equip(player, { id: 'toy-disco' });
  assert.equal(day(), 8 + 15);
  shop.equip(player, { id: 'toy-twig' }); assert.equal(day(), 8 + 2, 'owning the disco ball is not enough: it has to be out');
  const before = barn.view(player.id).pen.xp; setNeeds(0); clock.now += 3 * DAY;
  assert.equal(barn.view(player.id).pen.xp - before, 3 * 2, 'three days away and neglected: the toy still pays, the day bonus does not');
  shop.equip(player, { id: null, slot: 'toy' }); assert.equal(day(), 8);
});

test('with several bugs: food, feeders, and toys work on any bug (including stalled ones), with per-bug cooldowns', () => {
  const { clock, barn, shop, player, pen, setNeeds, own } = setup();
  barn.adopt(player.id, { wildId: 'wild-1', battleId: 'catch-1', species: pen.species, level: 1, health: 100 });
  const stalled = barn.doc.bench[player.id][0];
  const partnerId = idOf(pen), stalledId = idOf(stalled);
  own('food-banquet', 2);
  shop.use(player, 'food-banquet');
  assert.throws(() => shop.use(player, 'food-banquet', { bug: partnerId }), (e) => e.status === 429, 'same-bug cooldown blocks');
  shop.use(player, 'food-banquet', { bug: stalledId }); // different bug uses its own cooldown
  assert.deepEqual(barn.view(player.id).stable.bugs.map((b) => b.lunch), [
    { name: 'Bug Banquet', heal: LUNCH_CAP },
    { name: 'Bug Banquet', heal: LUNCH_CAP },
  ]);
  // neglected, so there is no day bonus: a day gives each bug its toy's checkpoint
  own('toy-disco'); own('toy-twig');
  shop.equip(player, { id: 'toy-disco', bug: partnerId });
  shop.equip(player, { id: 'toy-twig', bug: stalledId });
  setNeeds(0); for (const stat of ['hunger', 'mood', 'clean']) stalled.stats[stat] = { v: 0, at: clock.now };
  barn.care(player.id, 'play', stalledId);
  assert.equal(barn.needs(stalled, clock.now).mood, CARE.play.gain + 4, 'stalled bug gets its toy Play mood bonus');
  stalled.stats.mood = { v: 0, at: clock.now };
  const before = barn.view(player.id).stable.bugs.map((b) => b.xp); clock.now += DAY;
  assert.deepEqual(barn.view(player.id).stable.bugs.map((b, i) => b.xp - before[i]), [15, 2]);
  // swapping partner preserves each bug's lunch and feeder time; eating the lunch only removes that bug's
  own('food-leaf'); clock.now += 20 * 60e3; barn.refresh(player.id, partnerId);
  barn.lunchEaten(player.id, pen.bornAt);
  shop.use(player, 'food-leaf', { bug: partnerId });
  barn.setPartner(player.id, barn.view(player.id).stable.bugs[1].id);
  assert.deepEqual(barn.view(player.id).stable.bugs.map((b) => b.lunch?.name), ['Bug Banquet', 'Fresh Leaf Litter']);
  barn.lunchEaten(player.id, stalled.bornAt);
  assert.deepEqual(barn.view(player.id).stable.bugs.map((b) => [b.partner, b.lunch]), [[true, null], [false, { name: 'Fresh Leaf Litter', heal: 3 }]], 'gone, and each bug is still where it was');
});

test('toys are reusable Play bonuses; equipment slots replace rather than stack', () => {
  const { clock, barn, shop, player, pen, setNeeds, own } = setup();
  assert.equal(CARE.play.gain, 30); assert.equal(CARE.play.cooldownMs, 20 * 60e3);
  for (const toy of BUG_ITEMS.filter((x) => x.slot === 'toy')) {
    own(toy.id); shop.equip(player, { id: toy.id });
    setNeeds(0); pen.cool.play = 0;
    assert.ok(toy.desc.includes(`+${toy.mood} extra Mood`));
    barn.care(player.id, 'play');
    assert.equal(barn.needs(pen, clock.now).mood, CARE.play.gain + toy.mood);
    assert.equal(shop.inv(player.id).own[toy.id], 1);
  }
  // one attack item and one defense item: a second item of a kind replaces the first and leaves the other slot alone
  for (const id of ['gear-armor', 'gear-bandage', 'gear-claws', 'gear-mandibles']) own(id);
  shop.equip(player, { id: 'gear-armor' }); assert.equal(shop.bugStyle(player.id).defenseBonus, 0.06);
  shop.equip(player, { id: 'gear-bandage' }); assert.equal(shop.bugStyle(player.id).defenseBonus, 0.01);
  assert.equal(shop.bugStyle(player.id).gearBonus, 0, 'defense gear adds no attack');
  shop.equip(player, { id: 'gear-claws' }); shop.equip(player, { id: 'gear-mandibles' });
  const kit = shop.bugStyle(player.id);
  assert.deepEqual([kit.gear, kit.gearBonus, kit.defense, kit.defenseBonus], ['gear-mandibles', 0.05, 'gear-bandage', 0.01]);
  assert.deepEqual([barn.fighter(player.id, pen).gear, barn.fighter(player.id, pen).defense], [0.05, 0.01], 'both reach the fight');
  shop.equip(player, { id: null, slot: 'defense' }); assert.equal(shop.bugStyle(player.id).defenseBonus, 0);
  const sold = BUG_ITEMS.filter((x) => x.cat === 'gear');
  assert.ok(sold.every((x) => (x.slot === 'gear') !== (x.slot === 'defense') && x[x.slot] > 0 && (x.mythril ? x.defense <= 0.16 : x[x.slot] <= 0.06)), 'every battle item is attack or defense, within the cap (the secret Mythril Coat goes to 16%)');
  for (const slot of ['gear', 'defense']) { // within a kind, paying more never buys less
    const line = sold.filter((x) => x.slot === slot && !x.award).sort((a, b) => a.price - b.price); // the secret Mythril Coat is not sold
    assert.ok(line.length > 1 && line.every((x, i) => !i || x[slot] > line[i - 1][slot]), `${slot} items get stronger with price`);
  }
  assert.ok(item('gear-shield').desc.includes('takes 4% less damage from each hit'));
  const gearDesc = item('gear-boots').desc;
  assert.ok(gearDesc.includes('+2.5% attack damage') && gearDesc.includes('one attack item and one defense item'));
  // the bout rules it quotes are the Barn's own: who can fight, the XP, and that a bout can be for money
  assert.equal(BOUT_LEVEL, 1); assert.ok(gearDesc.includes('Any hatched bug can fight'));
  assert.ok(gearDesc.includes(`${BOUT_XP + BOUT_WIN_XP} XP for a win and ${BOUT_XP} for a loss or draw`));
  assert.ok(gearDesc.includes(`a matched stake of up to $${MAX_BOUT_STAKE.toLocaleString('en-US')}`));
  const before = structuredClone(pen);
  for (const id of ['bugskin-ruby', 'bugwear-tophat', 'bugwear-bow']) { own(id); shop.equip(player, { id }); }
  assert.deepEqual(pen, before, 'cosmetics do not change needs, XP or species');
  assert.equal(shop.bugStyle(player.id).bugskin.id, 'bugskin-ruby');
  assert.equal(shop.bugStyle(player.id).bughat.id, 'bugwear-tophat');
  assert.equal(shop.bugStyle(player.id).bugacc.id, 'bugwear-bow');
});

test('looks and gear worn before stalls go on the partner, each in the slot it is sold for, once', () => {
  const docs = new Map([['shop', { inv: {
    helmet: { own: { 'gear-helmet': 1 }, eq: { gear: 'gear-helmet', bughat: 'bugwear-crown', toy: 'toy-twig' } }, // defense gear in the old shared slot
    claws: { own: { 'gear-claws': 1 }, eq: { gear: 'gear-claws' } },
    both: { own: { 'gear-armor': 1, 'gear-shield': 1 }, eq: { gear: 'gear-armor', defense: 'gear-shield' } }, // never overwrites a filled slot
    nobug: { own: { 'gear-claws': 1 }, eq: { gear: 'gear-claws' } },                                            // nobody to wear it: still owned
  } }]]);
  const pens = { helmet: { stage: 'creature', eggAt: 11 }, claws: { stage: 'creature', eggAt: 12 }, both: { stage: 'creature', eggAt: 13 } };
  const store = { loadDoc: (id, fallback) => docs.get(id) || fallback, saveDoc: (id, doc) => docs.set(id, structuredClone(doc)) };
  const boot = () => new Shop({ store, accounts: { ensure() {} }, barn: { petView: () => ({}), doc: { pens }, bugs: (id) => (pens[id] ? [pens[id]] : []) }, now: () => 0 });
  const shop = boot();
  assert.deepEqual(shop.doc.inv.helmet.bugEq, { 11: { bughat: 'bugwear-crown', defense: 'gear-helmet', toy: 'toy-twig' } });
  assert.deepEqual(shop.doc.inv.helmet.eq, {}, 'the toy moves onto the partner too');
  assert.equal(shop.bugStyle('helmet').defenseBonus, 0.03); assert.equal(shop.bugStyle('helmet').gearBonus, 0);
  assert.deepEqual(shop.doc.inv.claws.bugEq, { 12: { gear: 'gear-claws' } });
  assert.deepEqual(shop.doc.inv.both.bugEq, { 13: { defense: 'gear-shield' } });
  assert.deepEqual([shop.doc.inv.nobug.eq, shop.doc.inv.nobug.own], [{}, { 'gear-claws': 1 }]);
  assert.deepEqual(docs.get('shop').inv.helmet.bugEq, shop.doc.inv.helmet.bugEq, 'saved');
  assert.deepEqual(boot().doc.inv, shop.doc.inv, 'a second boot changes nothing');
});

test('looks and battle gear belong to one bug: a second bug needs its own, or the first one\'s is moved across', () => {
  const { barn, shop, player, own } = setup();
  delete barn.looksOf; // the real one: each bug is drawn in its own things
  shop.accounts = { ensure() {}, requireFunds() {}, change() {} };
  barn.adopt(player.id, { wildId: 'wild-1', battleId: 'catch-1', species: 'onymacris', level: 1 });
  const [partner, stalled] = barn.bugs(player.id), [a, b] = [partner, stalled].map(idOf);
  const defense = () => [partner, stalled].map((pen) => barn.fighter(player.id, pen).defense);
  own('gear-shield'); own('bugwear-tophat');
  shop.equip(player, { id: 'gear-shield' }); shop.equip(player, { id: 'bugwear-tophat' }); // no bug named: the partner
  assert.deepEqual(defense(), [0.04, 0], 'the stalled bug has no shield');
  assert.deepEqual(Object.keys(barn.fighter(player.id, stalled).style), ['variety'], 'nothing from the store: only its own look');
  // one shield: putting it on the other bug takes it off the first
  assert.deepEqual(shop.equip(player, { id: 'gear-shield', bug: b }).bugEq, { [a]: { bughat: 'bugwear-tophat' }, [b]: { defense: 'gear-shield' } });
  assert.deepEqual(defense(), [0, 0.04]);
  // or buy another, which goes straight on the bug it was bought for
  shop.buy(player, 'gear-shield', { confirm: true, bug: a });
  assert.equal(shop.inv(player.id).own['gear-shield'], 2);
  assert.deepEqual(defense(), [0.04, 0.04]);
  assert.deepEqual(barn.view(player.id).stable.bugs.map((bug) => Object.keys(bug.style).sort()), [['bughat', 'defense', 'variety'], ['defense', 'variety']]);
  shop.equip(player, { id: null, slot: 'defense', bug: b });
  assert.deepEqual(defense(), [0.04, 0], 'taking off names the bug too');
  shop.equip(player, { id: 'gear-shield', bug: b });
  assert.deepEqual(defense(), [0.04, 0.04], 'the spare goes on without disturbing the other');
  assert.throws(() => shop.equip(player, { id: 'gear-shield', bug: 12345 }), (e) => e.status === 409, 'not one of your bugs');
  shop.inv(player.id).own['gear-shield'] = BUG_COPIES;
  assert.throws(() => shop.buy(player, 'gear-shield', { confirm: true }), (e) => e.status === 409, 'one for every stall is the most');
  // buying a different weapon with equip: true swaps it right onto the picked bug
  shop.buy(player, 'gear-mandibles', { confirm: true, bug: b, equip: true });
  assert.equal(barn.fighter(player.id, stalled).gear, 0.05);
  shop.equip(player, { id: null, slot: 'gear', bug: b });
  // a bug that dies wears nothing: its things are back in the bag for the next one
  shop.inv(player.id).own['gear-shield'] = 1; stalled.stage = 'dead';
  assert.deepEqual(shop.view(player).bugEq, { [a]: { bughat: 'bugwear-tophat', defense: 'gear-shield' } });
});


test('food can be used on a named stall bug and returns a fed summary; omit the bug and it still feeds the partner', () => {
  const { clock, barn, shop, player, pen, setNeeds, own } = setup();
  barn.adopt(player.id, { wildId: 'wild-2', battleId: 'catch-2', species: pen.species, level: 1, health: 100 });
  const stalled = barn.doc.bench[player.id][0];
  setNeeds(10);
  for (const stat of ['hunger', 'mood']) stalled.stats[stat] = { v: 10, at: clock.now };
  own('food-crickets', 2);
  const r = shop.use(player, 'food-crickets', { bug: idOf(stalled) });
  const [partner, stall] = barn.view(player.id).stable.bugs;
  assert.ok(!partner.lunch);
  assert.deepEqual(stall.lunch, { name: 'Cricket Snacks', heal: 8 });
  assert.equal(stall.needs.hunger, 60);
  assert.equal(r.fed.name, stall.name);
  assert.equal(r.fed.item, 'Cricket Snacks');
  assert.equal(r.fed.food, 50);
  assert.equal(r.fed.xp, 14);
  assert.equal(r.fed.lunchKept, false);
  assert.deepEqual(r.fed.lunch, stall.lunch);
  clock.now += 15 * 60e3;
  own('food-leaf');
  const def = shop.use(player, 'food-leaf');
  assert.equal(def.fed.id, partner.id);
  assert.deepEqual(barn.view(player.id).stable.bugs[0].lunch, { name: 'Fresh Leaf Litter', heal: 3 });
  assert.deepEqual(barn.view(player.id).stable.bugs[1].lunch, { name: 'Cricket Snacks', heal: 8 }, 'the stalled lunch is untouched');
});

test('feeding a smaller meal keeps the bigger lunch and says so', () => {
  const { clock, barn, shop, player, own } = setup();
  own('food-banquet'); own('food-leaf');
  shop.use(player, 'food-banquet');
  clock.now += 15 * 60e3;
  const r = shop.use(player, 'food-leaf');
  assert.equal(r.fed.lunchKept, true);
  assert.deepEqual(r.fed.lunch, { name: 'Bug Banquet', heal: LUNCH_CAP });
  assert.deepEqual(barn.view(player.id).pen.lunch, { name: 'Bug Banquet', heal: LUNCH_CAP });
});

test('food and feeders can target any stalled bug without disturbing the partner or its slow clock', () => {
  const { clock, barn, shop, player, pen, own } = setup();
  barn.adopt(player.id, { wildId: 'wild-stall', battleId: 'catch-stall', species: pen.species, level: 1 });
  const stalled = barn.doc.bench[player.id][0];
  const stalledId = idOf(stalled);
  clock.now += 5 * DAY;
  barn.refresh(player.id, stalledId);
  for (const stat of ['hunger', 'mood', 'clean']) stalled.stats[stat] = { v: 10, at: clock.now };
  own('food-banquet'); own('feeder', 2);
  shop.use(player, 'food-banquet', { bug: stalledId });
  assert.equal(barn.needs(stalled, clock.now).hunger, 100);
  assert.deepEqual(stalled.lunch, { name: 'Bug Banquet', heal: LUNCH_CAP });
  assert.equal(pen.lunch, undefined, 'partner stays untouched');
  shop.use(player, 'feeder', { bug: stalledId });
  assert.ok(stalled.feederUntil > clock.now && !pen.feederUntil);
  clock.now += 3 * DAY;
  assert.deepEqual(barn.needs(stalled, clock.now), { hunger: 100, mood: 100 }, 'stalled bug holds full needs on its feeder');
  assert.throws(() => shop.use(player, 'feeder', { bug: 999999 }), (e) => e.status === 404);
});

test('paid store food gives the full 14 XP at level 9 and 10+, while free Feed and Play still fade', () => {
  for (const [level, faded] of [[9, 5], [10, 2], [15, 2]]) {
    const { barn, shop, player, pen, setNeeds, own } = setup();
    const start = xpFor(level) + 5; // safely inside this level, even after +14
    pen.xp = start;
    assert.equal(levelFor(pen.xp, pen.cap), level, `starts at level ${level}`);

    own('food-crickets');
    setNeeds(10);
    const r = shop.use(player, 'food-crickets');
    assert.equal(pen.xp - start, 14, `store food pays the full 14 XP at level ${level}`);
    assert.equal(r.fed.xp, 14, `the fed summary reports 14 XP at level ${level}`);
    assert.equal(levelFor(pen.xp, pen.cap), level, 'still the same level after the meal');

    pen.xp = start; setNeeds(10);
    barn.care(player.id, 'feed');
    assert.equal(pen.xp - start, faded, `free Feed still fades to ${faded} XP at level ${level}`);

    pen.xp = start; setNeeds(10);
    barn.care(player.id, 'play');
    assert.equal(pen.xp - start, faded, `free Play still fades to ${faded} XP at level ${level}`);

    // the retired mister and heat lamp keep their faded mood boost
    pen.xp = start; setNeeds(10);
    own('mister'); shop.use(player, 'mister');
    assert.equal(pen.xp - start, fadedXp(BOOST_XP, level), `the retired mister still fades at level ${level}`);
  }
});
