// Quiet shifts: half of ordinary Shaft 7 shifts have nobody down there but other miners and the old-timers.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Mines, quietRoll, QUIET_CHANCE } from '../server/mines.js';
import { NpcMiners } from '../server/npcMiners.js';
import { placeNpcs } from '../server/engine/npc-miners.js';
import { createApp } from '../server/app.js';

const version = { rulesVersion: 2 };
const VETERAN = { mining: { shifts: 5, earned: 500, jackpots: 0, best: 110, history: [], recentStarts: [], totalMs: 0, timedShifts: 0 } };

function fixture(t, { quiet = true, training = true, player = VETERAN, permit = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-quiet-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: 1_800_000_000_000 };
  const f = { dir, clock };
  // Every other source is pinned to "the encounter happens": scareInt 0 = the visitor, tamperInt 0 = tamperers.
  const barn = { rollEgg: () => true, rollPurple: () => true, rollCollect: () => false, has: () => false, strays: () => [], holds: () => false };
  f.reload = () => {
    f.store = new Store(dir);
    f.accounts = new Accounts({ store: f.store, now: () => clock.now });
    f.mines = new Mines({ store: f.store, accounts: f.accounts, now: () => clock.now, barn,
      randInt: (n) => (n === 100000 ? 20000 : 0), scareInt: () => 0, tamperInt: () => 0, poolInt: () => 10000, vein: () => ({ cells: 7 }), quiet, training,
      ...(permit ? { owned: () => ({ 'mine-permit13': { own: 1 } }) } : {}) });
    f.mines.horrorOn = () => true; // Horror Night, all night
    f.player = f.store.players.miner;
  };
  f.reload();
  f.player = f.store.players.miner = { id: 'miner', name: 'Miner', ...structuredClone(player) };
  f.accounts.ensure(f.player);
  f.player.bankroll = 1e6;
  f.store.savePlayers();
  f.last = null;
  /** Clock in (never throttled), and the saved shift. */
  f.start = (extra) => {
    f.player.mining.recentStarts = [];
    const s = f.mines.start(f.player, { ...version, ...(f.last ? { afterShiftId: f.last } : {}), ...extra });
    f.last = s.shiftId;
    return { pub: s, saved: f.mines.doc.active.miner };
  };
  f.leave = (s) => f.mines.quit(f.player, s.shiftId, version);
  return f;
}

test('quietRoll is a fair, repeatable 50% per shift', () => {
  assert.equal(QUIET_CHANCE, 0.5);
  let quiet = 0; const N = 20000;
  for (let i = 0; i < N; i++) {
    const id = 'shift-' + i + '-' + Math.random().toString(36).slice(2);
    const a = quietRoll(id); assert.equal(quietRoll(id), a, 'same shift id, same answer');
    if (a) quiet++;
  }
  const p = quiet / N; // sd = 0.0035: six sigma either side
  assert.ok(p > 0.479 && p < 0.521, 'quiet share ' + p);
});

test('quiet shifts have no characters or encounters; the rest are untouched; both keep eggs, pools and hazards', (t) => {
  const f = fixture(t);
  f.mines.foreman = null;
  let quiet = 0, loud = 0, loudWilds = 0;
  const N = 400;
  for (let i = 0; i < N; i++) {
    f.clock.now += 5 * 3600e3; // a spread of days and six-hour wild windows
    const { pub, saved } = f.start();
    assert.equal(saved.shaft, '7'); assert.equal(saved.training, undefined, 'a veteran is not in training');
    assert.equal(pub.egg, true, 'the empty barn still gets its egg, quiet or not');
    assert.ok(saved.pools.length >= 1 && pub.pools.length >= 1, 'pools stay');
    assert.equal(pub.resumed, false);
    if (saved.quiet) {
      quiet++;
      assert.equal(saved.scare, false); assert.equal(saved.faun, false); assert.equal(saved.heeshee, false);
      assert.equal(saved.tamperer, undefined); assert.equal(saved.horror, undefined); assert.equal(saved.twin, undefined);
      assert.equal(saved.caveAmbushes, undefined); assert.equal(saved.stick, undefined);
      assert.deepEqual(pub.wilds, []); assert.equal(pub.wild, undefined);
      assert.deepEqual(f.mines.wildsFor(saved, 'miner'), []);
      assert.equal(pub.scare, null); assert.equal(pub.faun, undefined); assert.equal(pub.heeshee, undefined); assert.equal(pub.tamperer, undefined); assert.equal(pub.horror, undefined);
      if (saved.purplePool) assert.ok(saved.purple, 'the evolution roll still runs on a quiet shift (it is your own bug, not a visitor)');
    } else {
      loud++;
      assert.equal(saved.quiet, undefined);
      assert.equal(saved.scare, true, 'the existing encounter roll is unchanged');
      assert.ok(saved.tamperer, 'the existing tamperer roll is unchanged');
      assert.ok(saved.horror, 'Horror Night is unchanged on a loud shift');
      loudWilds += f.mines.wildsFor(saved, 'miner').length;
    }
    f.leave(pub);
  }
  assert.equal(quiet + loud, N);
  assert.ok(quiet > N * 0.4 && quiet < N * 0.6, 'quiet ' + quiet + ' of ' + N);
  assert.ok(loudWilds > 0, 'wild bugs still turn up on loud shifts');
});

test('the quiet flag is saved: resuming, reloading and re-asking all keep the same shift', (t) => {
  const f = fixture(t);
  for (let i = 0; i < 30; i++) {
    const { pub, saved } = f.start();
    const was = !!saved.quiet;
    const again = f.mines.start(f.player, { ...version });
    assert.equal(again.shiftId, pub.shiftId); assert.equal(again.resumed, true);
    f.reload();
    assert.equal(!!f.mines.doc.active.miner.quiet, was);
    assert.equal(!!f.mines.stateFor(f.player) && !!f.mines.doc.active.miner.quiet, was);
    assert.deepEqual(f.mines.stateFor(f.player).wilds, was ? [] : f.mines.stateFor(f.player).wilds);
    f.mines.foreman = null; f.leave(pub);
  }
});

test('other miners and the old-timers are still down a quiet shift', (t) => {
  const f = fixture(t);
  let seen = 0;
  const npcs = new NpcMiners({ store: f.store, mines: f.mines, now: () => f.clock.now });
  for (let i = 0; i < 60 && seen < 5; i++) {
    const { pub, saved } = f.start();
    if (saved.quiet) {
      seen++;
      assert.ok(placeNpcs(saved).length > 0, 'the old-timers are placed');
      assert.ok(npcs.view(saved, 'miner').length > 0, 'and shown to the miner');
    }
    f.mines.foreman = null; f.leave(pub);
  }
  assert.ok(seen >= 5);
  // Other players: the PvP and NPC modules never look at the flag, so a quiet shift is shared like any other.
  for (const file of ['../server/pvp.js', '../server/npcMiners.js', '../server/engine/npc-miners.js']) {
    assert.ok(!/\.quiet\b|\bquiet:/.test(fs.readFileSync(new URL(file, import.meta.url), 'utf8')), file + ' must not branch on quiet');
  }
});

test('quiet shifts pay exactly what a loud shift pays', (t) => {
  const f = fixture(t);
  f.mines.foreman = null;
  const play = (pub) => {
    const at = f.mines.probe(f.player, pub.shiftId, { ...version, poolId: pub.currentPoolId });
    f.mines.extract(f.player, pub.shiftId, { ...version, poolId: at.currentPoolId, action: 'start' });
    let r = at;
    for (let i = 0; i < 200 && !r.result; i++) { f.clock.now += 500; r = f.mines.extract(f.player, pub.shiftId, { ...version, poolId: at.currentPoolId, action: 'continue' }); }
    assert.ok(r.result); f.clock.now += 1000; return r.result.amount;
  };
  const paid = { quiet: null, loud: null };
  for (let i = 0; i < 60 && (paid.quiet == null || paid.loud == null); i++) {
    const { pub, saved } = f.start(); const k = saved.quiet ? 'quiet' : 'loud';
    if (paid[k] != null) { f.leave(pub); continue; }
    const before = f.player.bankroll; paid[k] = play(pub);
    assert.equal(Math.round((f.player.bankroll - before) * 100), Math.round(paid[k] * 100), k + ' pays through the ledger once');
  }
  assert.ok(paid.quiet > 0);
  assert.equal(paid.quiet, paid.loud);
});

test('training is unchanged, and Shaft 13 is never rolled', (t) => {
  const f = fixture(t, { player: {} });
  const { saved, pub } = f.start();
  assert.equal(saved.training, 1); assert.equal(saved.quiet, undefined, 'a training shift has no quiet flag; it has nobody anyway');
  assert.equal(pub.training, 1);
  const g = fixture(t, { permit: true });
  g.mines.shaft13Open = true;
  g.mines.foreman = null;
  for (let i = 0; i < 40; i++) {
    const { pub: p, saved: s } = g.start({ shaft: '13' });
    assert.equal(s.shaft, '13'); assert.equal(s.quiet, undefined, 'Shaft 13 keeps its own encounter roll');
    g.leave(p);
  }
});

test('off by default for direct construction; createApp turns it on, MINE_QUIET=0 turns it off', async (t) => {
  const off = fixture(t, { quiet: false });
  for (let i = 0; i < 20; i++) { const { saved, pub } = off.start(); assert.equal(saved.quiet, undefined); assert.equal(saved.scare, true); off.mines.foreman = null; off.leave(pub); }
  for (const [env, wantQuiet] of [[{}, true], [{ MINE_QUIET: '0' }, false]]) {
    const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-quiet-http-'));
    const { app, service, shutdown } = createApp({ dataDir, devLogin: true, env, snapshots: false, marketSources: [] });
    try { assert.equal(service.mines.quiet, wantQuiet); } finally { shutdown(); fs.rmSync(dataDir, { recursive: true, force: true }); }
  }
});
