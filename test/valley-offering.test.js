import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, idOf } from '../server/barn.js';
import { GUIDE_TRIPS } from '../server/valley/offering.js';
import { Trades } from '../server/trades.js';
import { Mines } from '../server/mines.js';
import { startBout, odds } from '../server/engine/bout.js';
import { earnShaft } from './support/shaft.js';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-shaft-offering-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let time = Date.parse('2032-05-01T18:00:00Z');
  const now = () => time;
  const open = () => {
    const store = new Store(dir), accounts = new Accounts({ store, now });
    return new Barn({ store, accounts, now });
  };
  const barn = open(), { store, accounts } = barn, trades = new Trades({ barn, store, accounts, now });
  for (const id of ['ann', 'bob']) {
    const p = store.players[id] = { id, name: id, kind: 'password', login: { username: id }, createdAt: time - 30 * 86400e3 };
    accounts.ensure(p);
    p.bankroll = 1000;
  }
  store.savePlayers();
  function add(species, level = 10, extra = {}) {
    time += 50;
    const pen = barn.adopt('ann', { wildId: 'w' + time, battleId: 'b' + time, species, level, ...extra });
    const m = store.players.ann.mining;
    (m.guideTrips ??= {})[idOf(pen)] = GUIDE_TRIPS;
    return pen;
  }
  const quote = () => barn.shaftOffering('ann');
  const offer = (q, ...bugs) => barn.offerShaft('ann', { token: q.token, scout: bugs[0], bugs });
  return { barn, store, trades, open, add, quote, offer };
}

test('the pyramid counts modern level 10+ bugs at home and on the farm, including the protected partner', (t) => {
  const { add, quote, offer, barn } = fixture(t);
  assert.match(quote().reason, /partner/);
  const partner = add('lamprima', 30);
  assert.match(quote().reason, /spare/);
  add('sagra', 9);
  const late = add('bocydium', 13);
  late.stage = 'dead';
  add('megachile', 20);
  add('isotelus', 20);
  add('steeze', 20);
  const farm = add('brachinus', 10, { shiny: true, name: 'Friday' });
  const q = quote();
  assert.equal(q.reason, '');
  assert.deepEqual([q.eligible, q.count, q.rareCount], [2, 1, 0]);
  assert.deepEqual(q.bugs.map((b) => b.where), ['partner', 'farm']);
  assert.ok(q.bugs[0].blocked);
  assert.equal(q.bugs[1].required, true);
  assert.equal(q.bugs[1].name, 'Friday');
  assert.equal(q.bugs[1].shiny, true);
  assert.ok(q.bugs[1].style.variety);
  assert.throws(() => offer(q, idOf(partner)), /cannot be offered/);
  assert.equal(barn.shaftPaid('ann'), false);
  offer(q, idOf(farm));
  assert.deepEqual(barn.penOf('ann'), { ...partner, remembersShaft: true });
  assert.ok(!barn.penOf('ann', idOf(late)).remembersShaft);
  assert.equal(barn.farmBugs('ann').length, 3);
});

test('a lone Rare never fills the minimum, even if the partner is under level 10', (t) => {
  const { add, quote, offer, barn } = fixture(t);
  add('lamprima', 9);
  const rare = add('halobates', 16);
  add('phloeodes', 9);
  const q = quote();
  assert.deepEqual([q.eligible, q.count, q.rareCount], [1, 1, 0]);
  assert.match(q.reason, /last .*Rare.*spare/);
  assert.throws(() => offer(q, idOf(rare)), /last .*Rare/);
  const ordinary = add('sagra');
  offer(quote(), idOf(ordinary));
  assert.deepEqual(barn.penOf('ann', idOf(rare)), { ...rare, remembersShaft: true });
});

test('half rounds down, surplus Rares go first, and players pick which Rares to keep', (t) => {
  const { add, quote, offer, barn } = fixture(t);
  add('lamprima');
  const a = add('phloeodes', 11), b = add('halobates', 12);
  assert.equal(quote().count, 1);
  const high = add('sagra', 30);
  assert.equal(quote().count, 2);
  const c = add('brevisana', 10);
  const q = quote();
  assert.deepEqual([q.eligible, q.count, q.rareCount], [5, 2, 2]);
  assert.throws(() => offer(q, idOf(a), idOf(high)), /cannot be offered/);
  assert.throws(() => offer(q, idOf(a), idOf(a)), /exactly/);
  assert.throws(() => offer(q, idOf(b)), /exactly/);
  assert.throws(() => offer(q, idOf(b), String(idOf(c))), /exactly/);
  assert.throws(() => offer(q, idOf(b), -1), /cannot be offered/);
  const receipt = offer(q, idOf(c), idOf(a));
  assert.deepEqual(receipt.bugs.map((bug) => bug.id), [idOf(c), idOf(a)]);
  assert.deepEqual(barn.penOf('ann', idOf(b)), { ...b, remembersShaft: true });
});

test('eight qualifying bugs cost four, including every surplus Rare before the highest other spares', (t) => {
  const { add, quote, offer, barn } = fixture(t);
  const partner = add('lamprima', 20);
  const first = add('phloeodes', 10), second = add('halobates', 12);
  const kept = add('brevisana', 14);
  const high = add('sagra', 18), next = add('bocydium', 16);
  add('brachinus', 10);
  add('pyrops', 11);
  const q = quote();
  assert.deepEqual([q.eligible, q.count, q.rareCount], [8, 4, 2]);
  assert.deepEqual(q.bugs.filter(b => b.required).map(b => b.id), [idOf(high), idOf(next)]);
  offer(q, ...[first, second, high, next].map(idOf));
  const left = [...barn.bugs('ann'), ...barn.farmBugs('ann')];
  assert.equal(left.length, 4);
  assert.deepEqual(left[0], { ...partner, remembersShaft: true });
  assert.ok(left.some(pen => idOf(pen) === idOf(kept)));
});

test('the Rare partner counts, lower levels are protected and ties at the cutoff are a choice', (t) => {
  const { add, quote, offer } = fixture(t);
  add('phloeodes');
  const rare = add('halobates'), high = add('sagra', 25);
  const tie1 = add('bocydium', 15), tie2 = add('brachinus', 15), low = add('lamprima', 14);
  const q = quote();
  assert.deepEqual([q.eligible, q.count, q.rareCount], [6, 3, 1]);
  assert.deepEqual(q.bugs.filter((b) => b.required).map((b) => b.id), [idOf(rare), idOf(high)]);
  assert.throws(() => offer(q, idOf(rare), idOf(tie1), idOf(tie2)), /highest-level/);
  assert.throws(() => offer(q, idOf(high), idOf(tie1), idOf(tie2)), /Rares/);
  assert.throws(() => offer(q, idOf(high), idOf(rare), idOf(low)), /cannot be offered/);
  offer(q, idOf(high), idOf(rare), idOf(tie2));
});

test('an old or forged quote, a fight, an unhealthy partner, or a trade posting never charges a substitute', (t) => {
  const { add, quote, offer, barn, store, trades } = fixture(t);
  const partner = add('lamprima', 24), spare = add('sagra', 20), low = add('brachinus');
  const q = quote();
  assert.throws(() => offer({ token: 'tampered' }, idOf(spare)), /changed/);
  partner.faintedAt = partner.bornAt;
  assert.throws(() => offer(q, idOf(spare)), /healthy/);
  delete partner.faintedAt;
  const fightOf = barn.fights.fightOf;
  barn.fights.fightOf = () => ({ id: 'ongoing' });
  assert.throws(() => offer(q, idOf(spare)), /bout/);
  barn.fights.fightOf = fightOf;
  store.players.ann.barnBouts = { open: { petBornAt: spare.bornAt } };
  assert.throws(() => offer(q, idOf(spare)), /posting/);
  delete store.players.ann.barnBouts;
  spare.sick = true;
  assert.throws(() => offer(quote(), idOf(low)), /Bug Center/);
  delete spare.sick;
  trades.propose('ann', { to: 'bob', give: [idOf(spare)], want: [] });
  assert.throws(() => offer(q, idOf(low)), /trade/);
  trades.cancel('ann', trades.list()[0].id);
  barn.setPartner('ann', idOf(low));
  assert.throws(() => offer(q, idOf(spare)), /changed/);
  const changed = quote();
  add('phloeodes');
  assert.throws(() => offer(changed, idOf(partner)), /changed/);
  assert.equal(barn.shaftPaid('ann'), false);
  assert.equal(quote().eligible, 4);
});

test('one durable transaction removes every selected bug, clears references, refunds incoming bids and survives a retry', (t) => {
  const { add, quote, offer, barn, store, trades, open } = fixture(t);
  const partner = add('lamprima'), stall = add('sagra', 15), spare = add('bocydium'), farm = add('brachinus', 16);
  trades.propose('bob', { to: 'ann', give: [], want: [idOf(stall)], money: 100 });
  assert.equal(store.players.bob.bankroll, 900);
  barn.commitDoc({
    parties: { ann: [idOf(stall), idOf(spare)] },
    challenges: [{ from: 'bob', to: 'ann', toBug: idOf(stall) }],
    playerChallenges: [{ from: 'ann', bugs: [idOf(stall), idOf(spare)] }],
  });
  const q = quote(), pay = () => offer(q, idOf(stall), idOf(farm));
  const save = store.saveDoc.bind(store);
  store.saveDoc = (key, doc) => {
    if (key === 'barn' && doc.shaftOfferings?.ann) throw new Error('disk full');
    save(key, doc);
  };
  assert.throws(pay, /disk full/);
  assert.ok(!barn.bugs('ann').some(pen => pen.remembersShaft));
  assert.equal(quote().token, q.token);
  assert.equal(open().shaftOffering('ann').eligible, 4);
  assert.equal(trades.list()[0].status, 'open');
  assert.equal(store.players.bob.bankroll, 900);
  store.saveDoc = save;
  const receipt = pay();
  assert.deepEqual(pay(), receipt);
  assert.equal(store.players.bob.bankroll, 1000);
  assert.equal(trades.list()[0].status, 'void');
  const restarted = open();
  assert.equal(restarted.shaftPaid('ann'), true);
  assert.equal(restarted.shaftPaid('bob'), false);
  assert.deepEqual(restarted.shaftOffering('ann').receipt, receipt);
  assert.deepEqual(restarted.offerShaft('ann', { token: q.token, bugs: [idOf(spare)] }), receipt);
  assert.deepEqual(restarted.bugs('ann').map(idOf), [idOf(partner), idOf(spare)]);
  assert.equal(restarted.farmBugs('ann').length, 0);
  assert.deepEqual(restarted.doc.parties.ann, [idOf(spare)]);
  assert.deepEqual(restarted.doc.challenges, []);
  assert.deepEqual(restarted.doc.playerChallenges, []);
  assert.equal(restarted.doc.graves.ann.filter((grave) => grave.shaft13).length, 2);
  assert.equal(restarted.doc.strays?.length || 0, 0);
  restarted.forget('ann');
  assert.equal(open().shaftPaid('ann'), false);
});

test('only the living bugs present at payment remember, including young, fainted and frozen ones', t => {
  const { barn, open, add, offer, quote } = fixture(t);
  const partner = add('lamprima', 3), scout = add('sagra');
  const stall = add('bocydium', 1);
  stall.faintedAt = stall.bornAt;
  const farm = add('halobates', 4);
  const egg = { stage: 'egg', species: 'pyrops', eggAt: barn.now() + 1, hatchAt: barn.now() + 1000 };
  barn.commitDoc(barn.placement('ann', egg).changes);
  const q = quote();
  const late = add('brachinus', 2); // caught after the quote, before the final step
  barn.adopt('bob', { species: 'sagra', wildId: 'other', battleId: 'other', level: 3 });
  assert.ok(!barn.penOf('ann').remembersShaft);
  const receipt = offer(q, idOf(scout));
  const fresh = add('phloeodes', 12);
  assert.deepEqual(offer(q, idOf(scout)), receipt);
  assert.ok(!fresh.remembersShaft && !scout.remembersShaft);

  const loaded = open(), stable = loaded.stable('ann');
  const remembered = rows => rows.filter(b => b.remembersShaft).map(b => b.id);
  assert.deepEqual(remembered(stable.bugs), [idOf(partner), idOf(stall)]);
  assert.deepEqual(remembered(stable.farm), [idOf(farm), idOf(late)]);
  assert.ok(!loaded.farmBugs('ann').find(p => idOf(p) === egg.eggAt).remembersShaft);
  assert.ok(!loaded.petView('bob').pen.remembersShaft);
  const mines = new Mines({ barn: loaded, store: loaded.store, accounts: loaded.accounts, now: loaded.now });
  assert.equal(mines.guideBug('ann').remembersShaft, true);
  assert.ok(!mines.guideBug('bob').remembersShaft);
  loaded.fromFarm('ann', idOf(farm), idOf(fresh));
  loaded.setPartner('ann', idOf(farm));
  assert.equal(mines.guideBug('ann').remembersShaft, true);
  loaded.fromFarm('ann', idOf(fresh), idOf(partner));
  loaded.setPartner('ann', idOf(fresh));
  assert.ok(!mines.guideBug('ann').remembersShaft);
});

test('memories stay out of trade cards and do not follow a bug to another miner, even one who also paid', t => {
  const { barn, trades, open, add, offer, quote } = fixture(t);
  const ann = add('lamprima'), scout = add('sagra');
  const bob = barn.adopt('bob', { species: 'pyrops', wildId: 'other', battleId: 'other', level: 10 });
  offer(quote(), idOf(scout));
  earnShaft(barn, 'bob');
  assert.ok(barn.penOf('ann').remembersShaft && barn.penOf('bob').remembersShaft);
  trades.propose('ann', { to: 'bob', give: [idOf(ann)], want: [idOf(bob)] });
  const trade = trades.list()[0];
  assert.ok(!trade.give[0].remembersShaft && !trade.want[0].remembersShaft);
  trades.accept('bob', trade.id);
  const after = open();
  assert.equal(after.penOf('ann').species, bob.species);
  assert.equal(after.penOf('bob').species, ann.species);
  assert.ok(!after.penOf('ann').remembersShaft && !after.penOf('bob').remembersShaft);
});

test('a refusal is atomic, changes no price, and follows just that bug between farm, stall and partner', t => {
  const { add, quote, barn, store, open } = fixture(t);
  const home = idOf(add('lamprima')), other = idOf(add('sagra'));
  add('bocydium', 3);
  const scout = idOf(add('brachinus'));
  store.savePlayers();
  const q = quote(), body = { scout, token: q.token };
  const refuse = () => barn.refuseShaft('ann', body);
  const save = store.saveDoc.bind(store);
  store.saveDoc = (key, doc) => {
    if (key === 'barn' && doc.farm.ann.some(p => p.lifetimePartner)) throw new Error('disk full');
    save(key, doc);
  };
  assert.throws(refuse, /disk full/);
  assert.ok(!barn.farmBugs('ann')[0].lifetimePartner);
  assert.ok(!open().farmBugs('ann')[0].lifetimePartner);
  store.saveDoc = save;
  const saved = refuse(), after = barn.doc;
  assert.deepEqual(refuse(), saved);
  assert.equal(barn.doc, after);
  assert.deepEqual(quote(), { ...q, bugs: q.bugs.map(b => b.id === scout ? { ...b, spared: true } : b) });
  const loaded = open(), farm = loaded.stable('ann').farm[0];
  assert.equal(farm.id, scout);
  assert.equal(farm.lifetimePartner, true);
  assert.equal(farm.guideTrips, GUIDE_TRIPS);
  assert.ok(!loaded.penOf('ann').lifetimePartner);
  loaded.fromFarm('ann', scout, other);
  assert.equal(loaded.petView('ann', scout).pen.lifetimePartner, true);
  loaded.setPartner('ann', scout);
  const pen = loaded.view('ann').pen;
  assert.equal(pen.lifetimePartner, true);
  assert.equal(pen.guideTrips, GUIDE_TRIPS);
  assert.ok(!loaded.petView('ann', home).pen.lifetimePartner);
  const next = loaded.shaftOffering('ann');
  const paid = loaded.offerShaft('ann', { token: next.token, scout: other, bugs: [other] });
  assert.ok(!paid.betrayed);
  assert.equal(loaded.petView('ann').pen.lifetimePartner, true);
});

test('a spared guide gains damage in the ring but never buffs its teammates or a new owner', t => {
  const { add, quote, barn, trades, open } = fixture(t);
  const lead = add('lamprima'), scout = idOf(add('brachinus'));
  const ordinary = barn.fighter('ann', barn.penOf('ann', scout));
  barn.refuseShaft('ann', { scout, token: quote().token });
  const fighter = barn.fighter('ann', barn.penOf('ann', scout));
  const fight = startBout(fighter, ordinary, 'lifetime');
  assert.equal(fight.maxHp[0], fight.maxHp[1]);
  assert.ok(Math.abs(fight.side[0].boost / fight.side[1].boost - 1.2) < 1e-9);
  assert.ok(odds(fight, 0).basic.dmg[0] > odds(fight, 1).basic.dmg[0]);
  const squad = startBout(barn.squadFighters('ann', lead).lead, ordinary, 'squad');
  assert.ok(!squad.side[0].c.lifetimePartner);
  assert.equal(squad.party[0][1].state.boost, fight.side[0].boost);
  trades.propose('ann', { to: 'bob', give: [scout], want: [] });
  const trade = trades.list()[0];
  assert.ok(!trade.give[0].lifetimePartner);
  trades.accept('bob', trade.id);
  const next = open(), incoming = next.petView('bob').pen;
  assert.equal(incoming.id, scout);
  assert.ok(!incoming.lifetimePartner && !incoming.guideTrips);
  assert.ok(!next.fighter('bob', next.penOf('bob')).lifetimePartner);
});

test('only lost bugs that brought gifts appear in keepsakes, including unfinished trip sets', t => {
  const { add, store, quote, offer, barn, open } = fixture(t);
  add('lamprima');
  const guide = add('sagra', 18), first = add('brachinus', 17), second = add('bocydium', 16);
  add('pyrops', 13);
  add('ceroplophana', 10);
  const trips = store.players.ann.mining.guideTrips;
  trips[idOf(first)] = 2;
  delete trips[idOf(second)];
  store.savePlayers();
  assert.deepEqual(barn.stable('ann').keepsakes, []);
  const receipt = offer(quote(), idOf(guide), idOf(first), idOf(second));
  assert.deepEqual(open().stable('ann').keepsakes, [
    { id: idOf(guide), name: receipt.bugs[0].name, guideTrips: GUIDE_TRIPS },
    { id: idOf(first), name: receipt.bugs[1].name, guideTrips: 2 },
  ]);
});

test('a second spared bug lost alongside the selected scout also counts as a betrayal', t => {
  const { add, quote, offer, barn } = fixture(t);
  add('lamprima');
  const first = idOf(add('sagra', 15)), second = idOf(add('brachinus', 12)), low = idOf(add('bocydium', 10));
  const q = quote();
  assert.throws(() => barn.refuseShaft('ann', { scout: low, token: q.token }), /scout/);
  barn.refuseShaft('ann', { scout: second, token: q.token });
  const receipt = offer(quote(), first, second);
  assert.ok(receipt.betrayed && !receipt.bugs[0].spared && receipt.bugs[1].spared);
});

test('the named scout must earn the trips and be in the offering, including when both Rares are interchangeable', t => {
  const { add, quote, barn, store } = fixture(t);
  add('lamprima', 18);
  const first = idOf(add('phloeodes', 15)), other = idOf(add('halobates', 12));
  const trips = store.players.ann.mining.guideTrips;
  trips[first] = GUIDE_TRIPS - 1;
  trips[other] = 0;
  const early = quote(), pay = (token, scout, bug) => barn.offerShaft('ann', { token, scout, bugs: [bug], trips: 99 });
  assert.throws(() => pay(early.token, first, first), /fill 5 buckets in Shaft 7/);
  trips[first]++;
  assert.throws(() => pay(early.token, first, first), /changed/);
  const ready = quote();
  assert.throws(() => pay(ready.token, first, other), /fill 5 buckets in Shaft 7/);
  assert.throws(() => pay(ready.token, other, other), /fill 5 buckets in Shaft 7/);
  assert.throws(() => pay(ready.token, undefined, first), /fill 5 buckets in Shaft 7/);
  assert.equal(barn.shaftPaid('ann'), false);
  assert.equal(pay(ready.token, first, first).scout, first);
  assert.ok(barn.penOf('ann', other));
});
