// Mines of Moria and the shared mine: a miner through the Doors of Durin is gone from the tunnels for everyone else,
// and nobody can ambush, lunge at or challenge them there. Back in the tunnels, they are an ordinary miner again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Store } from '../server/store.js';
import { Accounts } from '../server/accounts.js';
import { Barn } from '../server/barn.js';
import { Shop } from '../server/shop.js';
import { Mines } from '../server/mines.js';
import { Pvp, PVP } from '../server/pvp.js';
import { makeMaze, FIRST_POOL_STEPS } from '../server/engine/maze.js';

const V = { rulesVersion: 2 };
const EAST = -Math.PI / 2, WEST = Math.PI / 2;

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bba-moria-presence-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: Date.parse('2026-12-20T19:00:00Z') };
  const now = () => clock.now;
  const f = { dir, clock };
  f.store = new Store(dir);
  f.accounts = new Accounts({ store: f.store, now });
  f.barn = new Barn({ store: f.store, accounts: f.accounts, now });
  f.shop = new Shop({ store: f.store, accounts: f.accounts, barn: f.barn, now });
  f.mines = new Mines({ store: f.store, accounts: f.accounts, barn: f.barn, now, randInt: (n) => (n === 100000 ? 50000 : 0), scareInt: (n) => n - 1, poolInt: () => 40000, wormInt: (n) => n - 1 });
  f.mines.owned = (id) => f.shop.doc.inv[id]?.own;
  f.pvp = new Pvp({ store: f.store, accounts: f.accounts, mines: f.mines, shop: f.shop, barn: f.barn, avatars: null, now, randInt: (n) => Math.floor(n / 2) });
  f.player = (id) => {
    const p = f.store.players[id] = { id, name: id.toUpperCase(), kind: 'password', login: { username: id }, createdAt: clock.now - 30 * 86400e3 };
    f.accounts.ensure(p); p.mining.shifts = 10; f.store.savePlayers();
    return p;
  };
  f.ann = f.player('ann'); f.bob = f.player('bob'); f.cat = f.player('cat');
  f.tick = (p, s, pos, extra = {}) => f.pvp.tick(p, { ...V, shiftId: s.shiftId, ...pos, ...extra });
  f.spot = (s) => {
    const m = makeMaze(s.seed, s.cells, FIRST_POOL_STEPS[s.cells]), g = m.grid;
    for (let y = 1; y < g.length - 1; y++) for (let x = 1; x < g.length - 2; x++) {
      if (!g[y][x] && !g[y][x + 1] && Math.hypot(x - 1, y - 1) > 4) return { x, y };
    }
    throw new Error('no corridor');
  };
  // ann, bob and cat clock in, past the grace period; bob stands just east of ann, both facing east, cat a little further off.
  f.setup = ({ bobFacing = EAST } = {}) => {
    const a = f.mines.start(f.ann, V), b = f.mines.start(f.bob, V), c = f.mines.start(f.cat, V);
    for (const [p, s] of [[f.ann, a], [f.bob, b], [f.cat, c]]) f.tick(p, s, { x: 1, y: 1, yaw: 0, fresh: true });
    clock.now += 60000;
    const at = f.spot(a);
    f.bobAt = { x: at.x + 0.6, y: at.y }; f.annAt = { x: at.x, y: at.y }; f.catAt = { x: at.x + 1.2, y: at.y };
    f.tick(f.bob, b, { ...f.bobAt, yaw: bobFacing });
    f.tick(f.cat, c, { ...f.catAt, yaw: WEST });
    const view = f.tick(f.ann, a, { ...f.annAt, yaw: EAST });
    return { a, b, c, at, view };
  };
  // Bob's page keeps reporting from where he stood at the Doors, as the paused mine scene does, now saying he is in Moria.
  f.bobInMoria = (b, extra = {}) => f.tick(f.bob, b, { ...f.bobAt, yaw: EAST, away: true, moria: true, ...extra });
  f.annLooks = (a) => f.tick(f.ann, a, { ...f.annAt, yaw: EAST });
  return f;
}

const ids = (view) => view.others.map((o) => o.id).sort();

test('a miner who goes into the Mines of Moria disappears from every other miner in the tunnels', (t) => {
  const f = fixture(t);
  const { a, b, view } = f.setup();
  assert.deepEqual(ids(view), ['bob', 'cat']);
  assert.deepEqual(view.ambush, { id: 'bob', name: 'BOB' }, 'before Moria, bob can be ambushed from behind');
  f.bobInMoria(b);
  const seen = f.annLooks(a);
  assert.deepEqual(ids(seen), ['cat'], 'bob is gone from the tunnels');
  assert.equal(seen.ambush, null);
  const cat = f.tick(f.cat, { shiftId: f.mines.doc.active.cat.id }, { ...f.catAt, yaw: WEST });
  assert.ok(!ids(cat).includes('bob'), 'and gone for the third miner too');
});

test('every report from inside Moria keeps them hidden (moving between its rooms, and the heartbeat carrying on)', (t) => {
  const f = fixture(t);
  const { a, b } = f.setup();
  for (let i = 0; i < 6; i++) {
    f.clock.now += 500;
    f.bobInMoria(b);
    assert.deepEqual(ids(f.annLooks(a)), ['cat'], `still hidden on report ${i + 1}`);
  }
});

test('ambush and lunge attempts against a miner in Moria are refused by the server', (t) => {
  const f = fixture(t);
  const { a, b } = f.setup();
  f.bobInMoria(b);
  f.annLooks(a);
  assert.equal(f.pvp.shield('bob'), 'moria');
  assert.equal(f.pvp.canAmbush('ann', 'bob'), false);
  assert.throws(() => f.pvp.ambush(f.ann, { shiftId: a.shiftId, target: 'bob' }), /not where you need them/);
  assert.ok(f.mines.doc.active.bob, 'bob keeps his shift');
  // The Chimera Pickaxe lunge, had ann carried one.
  f.mines.doc.active.ann.chimera = f.mines.doc.active.ann.chimera || { id: 'chimera' };
  assert.equal(f.pvp.canLunge('ann', 'bob'), null);
  assert.throws(() => f.pvp.lunge(f.ann, { shiftId: a.shiftId, target: 'bob' }), /./);
  assert.ok(f.mines.doc.active.bob);
});

test('a face-to-face challenge cannot reach a miner in Moria, and a pending one lapses when its target goes in', (t) => {
  const f = fixture(t);
  const { a, b } = f.setup({ bobFacing: WEST });
  f.bobInMoria(b);
  const seen = f.annLooks(a);
  assert.equal(seen.challengeTarget, null);
  assert.equal(f.pvp.canBattle('ann', 'bob'), false);
  assert.throws(() => f.pvp.challenge(f.ann, { shiftId: a.shiftId, target: 'bob', bugs: ['loaner'] }), /not available/);

  // Challenge first, then bob slips into Moria: the invite no longer stands.
  f.clock.now += 500;
  f.tick(f.bob, b, { ...f.bobAt, yaw: WEST });
  f.annLooks(a);
  const sent = f.pvp.challenge(f.ann, { shiftId: a.shiftId, target: 'bob', bugs: ['loaner'] });
  f.clock.now += 500;
  f.bobInMoria(b, { yaw: WEST });
  assert.equal(f.pvp.activeChallenge('bob'), null);
  assert.throws(() => f.pvp.acceptChallenge(f.bob, { shiftId: b.shiftId, challengeId: sent.challenge.id, bugs: ['loaner'] }), /gone/);
});

test('a miner inside Moria cannot ambush out into the tunnels either', (t) => {
  const f = fixture(t);
  const { a, b } = f.setup();
  f.bobInMoria(b);
  assert.equal(f.pvp.canAmbush('bob', 'ann'), false);
  assert.throws(() => f.pvp.ambush(f.bob, { shiftId: b.shiftId, target: 'ann' }), /not where you need them/);
  assert.ok(f.mines.doc.active.ann);
  void a;
});

test('leaving Moria puts the avatar back in the tunnels, and they can be ambushed again', (t) => {
  const f = fixture(t);
  const { a, b } = f.setup();
  f.bobInMoria(b);
  assert.deepEqual(ids(f.annLooks(a)), ['cat']);
  f.clock.now += 500;
  f.tick(f.bob, b, { ...f.bobAt, yaw: EAST }); // back through the Doors: no moria flag
  const back = f.annLooks(a);
  assert.deepEqual(ids(back), ['bob', 'cat']);
  assert.equal(f.pvp.shield('bob'), null);
  assert.deepEqual(back.ambush, { id: 'bob', name: 'BOB' });
  const r = f.pvp.ambush(f.ann, { shiftId: a.shiftId, target: 'bob' });
  assert.equal(r.raid.won, true);
});

test('a reload or reconnect inside Moria lands back in the tunnels and shows the miner again', (t) => {
  const f = fixture(t);
  const { a, b } = f.setup();
  f.bobInMoria(b);
  assert.deepEqual(ids(f.annLooks(a)), ['cat']);
  f.clock.now += 1000;
  // A fresh page starts at the elevator and never says moria (Moria is only on the page that entered it).
  f.tick(f.bob, b, { x: 1, y: 1, yaw: 0, fresh: true });
  assert.equal(f.pvp.inMoria('bob'), false);
  f.clock.now += 500;
  f.tick(f.bob, b, { ...f.bobAt, yaw: EAST });
  assert.deepEqual(ids(f.annLooks(a)), ['bob', 'cat']);
});

test('a miner who disconnects inside Moria stays hidden, and is visible again if they come back in the tunnels', (t) => {
  const f = fixture(t);
  const { a, b } = f.setup();
  f.bobInMoria(b);
  const c = { shiftId: f.mines.doc.active.cat.id };
  f.clock.now += PVP.staleMs + 1; // bob's page is gone; cat keeps reporting
  f.tick(f.cat, c, { ...f.catAt, yaw: WEST });
  assert.deepEqual(ids(f.annLooks(a)), ['cat']);
  // Coming back later, still in Moria on the same page: hidden again straight away.
  f.bobInMoria(b);
  f.tick(f.cat, c, { ...f.catAt, yaw: WEST });
  assert.deepEqual(ids(f.annLooks(a)), ['cat']);
  // Coming back in the tunnels: visible again.
  f.clock.now += 500;
  f.tick(f.bob, b, { ...f.bobAt, yaw: EAST });
  f.tick(f.cat, c, { ...f.catAt, yaw: WEST });
  assert.deepEqual(ids(f.annLooks(a)), ['bob', 'cat']);
});

test('only a real `moria: true` hides a miner; the Hall of Doors and a hidden tab (away) do not', (t) => {
  const f = fixture(t);
  const { a, b } = f.setup();
  for (const moria of [undefined, false, 'true', 1]) {
    f.clock.now += 500;
    f.tick(f.bob, b, { ...f.bobAt, yaw: EAST, away: true, ...(moria === undefined ? {} : { moria }) });
    assert.deepEqual(ids(f.annLooks(a)), ['bob', 'cat'], `moria=${String(moria)}`);
  }
});

test('the mine page tells the server when it is inside Moria, and says so straight away on entering and leaving', () => {
  const src = fs.readFileSync(new URL('../client/src/mines/Mines.jsx', import.meta.url), 'utf8');
  assert.match(src, /\.\.\.\(inMoriaRef\.current \? \{ moria: true \} : \{\}\)/, 'the heartbeat carries the Moria flag');
  const enter = src.slice(src.indexOf('enterMoria.current = () => {'), src.indexOf('const moriaBugTaken'));
  assert.match(enter, /inMoriaRef\.current = true;\s*pvp\.current\?\.beat\(\);/, 'entering Moria reports at once');
  const leave = src.slice(src.indexOf('const leaveMoria = '), src.indexOf('const leaveMoria = ') + 900);
  assert.match(leave, /inMoriaRef\.current = false;\s*pvp\.current\?\.beat\(\);/, 'leaving Moria reports at once');
});
