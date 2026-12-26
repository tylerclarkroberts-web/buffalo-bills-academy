// Circuit rematches that were logged before they stopped counting.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { BattleLog } from '../server/battles.js';
import { isCircuitFoe } from '../server/circuit.js';

function tmp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-circhist-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

test('rematches logged before the fix come off the circuit record once; first wins stay', (t) => {
  const store = new Store(tmp(t)); const log = new BattleLog({ store, now: () => 1 });
  let n = 0;
  const fight = (winner, who, bug = 'Crouton', type = 'circuit') => log.record({ id: `f${++n}`, type, at: n, winner,
    sides: [{ pid: 'p', name: 'P', bug: { name: 'Mine' } }, { pid: null, name: who, bug: { name: bug, species: 'pyrops', level: 2 } }] });
  const lady = 'Lady Who Found It in Her Salad';
  fight(1, lady); fight(0, lady); fight(0, lady); fight(0, lady); fight(1, lady); // a loss, the first win, then three rematches
  fight(0, 'Coach Deb Pugh', 'Whistle'); fight(0, 'Coach Deb Pugh', 'Dodgeball'); // two different bugs on one team
  fight(0, 'Some Champion'); fight(0, 'Some Champion'); // the champion is a player: left alone
  assert.deepEqual(log.statsOf('p').total, { w: 7, l: 2, d: 0, n: 9, pct: 7 / 9 });
  assert.equal(log.voidCircuitRepeats(isCircuitFoe).voided, 3);
  assert.deepEqual(log.statsOf('p').by.circuit, { w: 5, l: 1, d: 0, n: 6, pct: 5 / 6 });
  assert.equal(log.doc.entries.length, 9, 'nothing deleted');
  assert.equal(log.voidCircuitRepeats(isCircuitFoe).skipped, true);
  assert.equal(new BattleLog({ store }).statsOf('p').total.w, 5);
});
