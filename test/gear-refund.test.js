// The one-time refund for anyone who paid the old bug gear, toy and feeder prices: the right amount, once, and only them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Telemetry } from '../server/admin/telemetry.js';
import { classify } from '../server/admin/report.js';
import { BUG_ITEMS } from '../server/catalog/bug.js';
import { creditGearRefunds, CUTS, GEAR_REFUND_NOTE, GEAR_REFUND_TYPE } from '../server/gearRefund.js';

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-gear-refund-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: 1_800_000_000_000 }, now = () => clock.now;
  const store = new Store(dir), accounts = new Accounts({ store, now });
  const telemetry = new Telemetry({ store, now });
  t.after(() => telemetry.shutdown?.());
  accounts.onLog = (p, e) => telemetry.ledger(p, e); // as app.js wires it: every purchase is in both places
  const player = (id) => { const p = store.players[id] = { id, name: id, bankroll: 50000, txns: [] }; accounts.ensure(p); return p; };
  const buy = (p, name, price) => { clock.now += 1; accounts.change(p, -price, 'shop', `General Store: ${name}`); };
  return { dir, store, accounts, player, buy, run: () => creditGearRefunds({ store, accounts, now }) };
}

test('every cut names a real store item and is a cut', () => {
  const names = new Set(BUG_ITEMS.map((x) => x.name));
  for (const [name, [was, is]] of Object.entries(CUTS)) assert.ok(names.has(name) && was > is && is > 0, name);
});

test('each copy bought at an old price is refunded the difference, once, quietly', (t) => {
  const f = fixture(t), a = f.player('a'), b = f.player('b');
  f.buy(a, 'Beetle Plate Armour', 20000); f.buy(a, 'Claw Sharpener', 600); f.buy(a, 'Claw Sharpener', 600); // one for each of two bugs
  f.buy(a, 'Pre-Workout for Lamprima', 3500); // not cut
  f.buy(b, 'Beetle Plate Armour', 4000); f.buy(b, 'Lucky Bandage', 60); // the new price, and one that never moved
  const before = a.bankroll, owed = 16000 + 300 + 300;
  assert.deepEqual(f.run().credited, [{ id: 'a', name: 'a', amount: owed }]);
  assert.equal(a.bankroll, before + owed); assert.equal(b.bankroll, 50000 - 4060);
  assert.equal(a.txns.at(-1).note, GEAR_REFUND_NOTE); assert.equal(fs.existsSync(path.join(f.dir, 'foreman.json')), false, 'nobody is left a note');
  assert.deepEqual(classify(GEAR_REFUND_TYPE), { source: 'store', sub: 'Price refund' });
  assert.deepEqual(f.run().credited, []); assert.equal(a.bankroll, before + owed);
});

test('an old purchase only the ledger remembers still counts, and either record alone stops a second payment', (t) => {
  const f = fixture(t), a = f.player('a');
  f.buy(a, 'Gilded Mandibles', 6000); a.txns = []; // rolled off the last 200
  assert.equal(f.run().credited[0].amount, 4000);
  const paid = a.bankroll, marker = path.join(f.dir, 'migrations.json');
  a.txns = []; fs.rmSync(path.join(f.dir, 'ledger.jsonl')); // only migrations.json left
  f.buy(a, 'Gilded Mandibles', 6000);
  assert.deepEqual(f.run().credited, []);
  fs.rmSync(marker); // only the refund's own entry left (a crash before the marker was written)
  f.accounts.change(a, 1, GEAR_REFUND_TYPE, 'x');
  assert.deepEqual(f.run().credited, []);
  assert.equal(a.bankroll, paid - 6000 + 1);
});
