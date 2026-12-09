// The Foreman's bounty: one type a day, one bug a player a day, and never a bug its owner would miss.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn, BOUNTY, bountyType, idOf } from '../server/barn.js';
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

test('he buys one bug a day, from a stall or the farm, and pays once', (t) => {
  const { barn, keep, of, cash, clock, store } = setup(t);
  const other = BOUNTY_TYPES.find((x) => x !== bountyType(clock.now));
  keep(of(1)); // the partner: never for sale
  const wrong = keep(of(1, other)), stalled = keep(of(1)), farmed = keep(of(1));
  assert.equal(barn.whereIs('a', farmed), 'farm');
  assert.deepEqual(barn.bounty('a').bugs.map((b) => b.id).sort(), [idOf(stalled), idOf(farmed)].sort());
  for (const bug of [idOf(barn.doc.pens.a), idOf(wrong), 12345, undefined]) assert.throws(() => barn.sellBounty('a', bug), (e) => e.status === 409);
  assert.equal(cash(), 1000);
  barn.sellBounty('a', idOf(farmed));
  assert.equal(cash(), 1000 + BOUNTY[1]); assert.equal(barn.whereIs('a', farmed), null);
  assert.deepEqual(barn.bounty('a').sold, { name: farmed.name, paid: BOUNTY[1] });
  assert.throws(() => barn.sellBounty('a', idOf(stalled)), (e) => e.status === 409, 'one a day');
  assert.equal(cash(), 1000 + BOUNTY[1]); assert.equal(barn.whereIs('a', stalled), 'stall');
  assert.equal(store.loadDoc('barn', {}).bounty.a.paid, BOUNTY[1], 'the day is on disk');
  assert.deepEqual(classify(store.players.a.txns.at(-1).type), { source: 'barn', sub: 'Foreman bounty' });
  clock.now += BOUNTY_TYPES.length * DAY; // round to the same type again
  barn.sellBounty('a', idOf(stalled));
  assert.equal(cash(), 1000 + 2 * BOUNTY[1]);
});

test('he will not take a rebuilt bug, one that is out cold, or anything when the save fails', (t) => {
  const { barn, keep, of, cash } = setup(t);
  keep(of(1)); const bug = keep(of(1)), id = idOf(bug);
  barn.commitPen('a', { ...barn.penOf('a', id), evo: 1 }); assert.equal(barn.bounty('a').bugs.length, 0, 'rebuilt');
  barn.commitPen('a', { ...barn.penOf('a', id), evo: 0, faintedAt: barn.now() }); assert.equal(barn.bounty('a').bugs.length, 0, 'fainted');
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
