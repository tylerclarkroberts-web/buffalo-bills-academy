import test from 'node:test';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { LIVE_TABLE_BIG_HANDS_OPEN, BIG_POT_DOLLARS, MEGA_POT_DOLLARS, MIN_BIG_BLIND, BIG_HAND_TTL_MS, SCENES, contestedPot, tierFor, pickScene, bigHandRecord, stakesAllowBigHand } from '../server/bigHand.js';
import { watched, markWatched, countdown, finishShow, showKey } from '../client/src/table/bighand/watched.js';
import { isMobileEnv, stageProfile, contextHealthy } from '../client/src/table/bighand/glPolicy.js';
import * as G from '../server/engine/game.js';
import { makeTable, riggedDeck } from './helpers.js';

const seats = ['a', 'b', 'c', 'd'].map((id) => ({ playerId: id, name: id.toUpperCase() }));
const record = (result, contributed, extra = {}) => bigHandRecord({ number: 7, bb: 20, endedAt: 1000, seats, result, contributed, ...extra });

test('tiers follow the $1,000 / $5,000 contested-pot thresholds', () => {
  assert.equal(BIG_POT_DOLLARS, 1000);
  assert.equal(MEGA_POT_DOLLARS, 5000);
  assert.equal(tierFor(999, 20), null);
  assert.equal(tierFor(1000, 20), 'top30');
  assert.equal(tierFor(4999, 20), 'top30');
  assert.equal(tierFor(5000, 20), 'top5');
  assert.equal(tierFor(5000, 0), null);
  assert.equal(tierFor(5000, 10), null); // $5/$10 stays out even at $5,000
  assert.equal(tierFor(5000, 2), null);
  // the dollar thresholds do not scale with the stakes
  assert.equal(tierFor(1000, 200), 'top30');
  assert.equal(tierFor(5000, 200), 'top5');
  assert.equal(tierFor(999, 200), null);
});

test('an unmatched bet is not part of the pot', () => {
  assert.equal(contestedPot([{ amount: 1015 }], { a: 1000, b: 10, c: 5 }), 25);
  assert.equal(record({ winners: [{ seat: 0, playerId: 'a', name: 'A', amount: 1015 }], pots: [{ amount: 1015, winners: [0] }], shown: {} }, { a: 1000, b: 10, c: 5 }), null);
});

test('a big fold-out pot still has a winner and someone to roast', () => {
  const r = record({ winners: [{ seat: 0, playerId: 'a', name: 'A', amount: 1700 }], pots: [{ amount: 1700, winners: [0] }], shown: {} }, { a: 900, b: 600, c: 200, d: 0 });
  assert.equal(r.pot, 1400 + 0);
  assert.equal(r.tier, 'top30');
  assert.deepEqual(r.winners, [{ playerId: 'a', name: 'A', amount: 1400 }]);
  assert.deepEqual(r.losers.map((l) => l.playerId), ['b', 'c']);
});

test('split pots keep both winners, and an uncalled return does not make anyone a winner', () => {
  const r = record({
    winners: [{ seat: 0, playerId: 'a', name: 'A', amount: 600 }, { seat: 1, playerId: 'b', name: 'B', amount: 600 }, { seat: 2, playerId: 'c', name: 'C', amount: 500 }],
    pots: [{ amount: 1200, winners: [0, 1], uncalled: false }, { amount: 500, winners: [2], uncalled: true }],
    shown: { 0: { playerId: 'a' }, 1: { playerId: 'b' }, 2: { playerId: 'c' } },
  }, { a: 400, b: 400, c: 900 });
  assert.deepEqual(r.winners.map((w) => w.playerId), ['a', 'b']);
  assert.deepEqual(r.losers.map((l) => l.playerId), ['c']);
  assert.equal(r.pot, 1200);
});

test('showdown losers are roasted first; with no contributors the other seats are', () => {
  const r = record({ winners: [{ seat: 0, playerId: 'a', name: 'A', amount: 1500 }], pots: [{ amount: 1500, winners: [0] }], shown: { 2: { playerId: 'c' } } }, { a: 500, b: 500, c: 500 });
  assert.deepEqual(r.losers.map((l) => l.playerId), ['c', 'b']);
  const dead = record({ winners: [{ seat: 0, playerId: 'a', name: 'A', amount: 1500 }], pots: [{ amount: 1500, winners: [0] }], shown: {} }, { a: 0 });
  assert.deepEqual(dead.losers.map((l) => l.playerId), ['b', 'c', 'd']);
});

test('every screen picks the same scene, and all ten come up', () => {
  assert.equal(SCENES.top30.length, 6);
  assert.equal(SCENES.top5.length, 4);
  assert.deepEqual(pickScene('top30', 'abc123', 4), pickScene('top30', 'ABC123', 4));
  for (const tier of ['top30', 'top5']) {
    const seen = new Set(Array.from({ length: 200 }, (_, i) => pickScene(tier, 'ABC123', i).id));
    assert.equal(seen.size, SCENES[tier].length);
  }
  assert.ok(SCENES.top30.every((s) => s.ms === 7500));
  assert.ok(SCENES.top5.every((s) => s.ms >= 13500 && s.ms <= 14500));
  assert.equal(pickScene(null, 'ABC123', 1), null);
});

test('a hand counts as seen only once it is marked, per table and hand', () => {
  const m = new Map();
  const store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  const big = { number: 3, endedAt: 42 };
  assert.equal(watched('AAAAAA', big, store), false);
  assert.equal(m.size, 0); // looking does not mark it
  markWatched('AAAAAA', big, store);
  assert.equal(watched('aaaaaa', big, store), true);
  assert.equal(watched('BBBBBB', big, store), false);
  assert.equal(watched('AAAAAA', { number: 4, endedAt: 99 }, store), false);
  const broken = { getItem() { throw new Error('private'); }, setItem() { throw new Error('private'); } };
  markWatched('CCCCCC', big, broken);
  assert.equal(watched('CCCCCC', big, broken), true);
  assert.equal(countdown(7), '0:07');
  assert.equal(countdown(13.2), '0:14');
  assert.equal(countdown(-1), '0:00');
});

test('the engine records a big pot, keeps it past small hands, and drops it after a day', () => {
  const { t, ctx } = makeTable(['Ann', 'Bob'], { buyIn: 1000, bigBlind: 20, smallBlind: 10, turnSeconds: 60 });
  ctx.deck = riggedDeck(['2c', 'As', '7d', 'Ad'], ['Ah', 'Ks', '9c', '4d', '3s']);
  ctx.bigHandsOpen = true;
  G.startGame(t, t.hostId, ctx);
  delete ctx.deck;
  const by = (name) => t.seats.find((x) => x?.name === name).playerId;
  G.act(t, by('Ann'), { type: 'allin' }, { now: 2000, bigHandsOpen: true });
  G.act(t, by('Bob'), { type: 'call' }, { now: 2000, bigHandsOpen: true });
  assert.equal(t.hand, null);
  const big = t.bigHand;
  assert.equal(big.number, 1);
  assert.equal(big.bb, 20);
  assert.equal(big.tier, 'top30');
  assert.equal(big.pot, 2000);
  assert.equal(big.winners.length, 1);
  assert.equal(big.losers.length, 1);
  assert.equal(G.viewFor(t, 'p0', 2000, true).bigHand.number, 1);
  assert.equal(G.viewFor(t, null, 2000, true).bigHand.number, 1);
  assert.equal(G.viewFor(t, 'p0', 2000 + BIG_HAND_TTL_MS, true).bigHand, null);
  assert.ok(!JSON.stringify(big).includes('As'), 'no cards in the public record');

  // a small hand later does not bury it
  const loser = t.seats.find((s) => s.stack === 0);
  G.rebuy(t, loser.playerId, { now: 3000 });
  G.startHand(t, { now: 100000 });
  G.act(t, t.seats[t.hand.toAct].playerId, { type: 'fold' }, { now: 100001 });
  assert.equal(t.lastHand.number, 2);
  assert.equal(t.bigHand.number, 1);
});

test('on a quick clock the next hand waits for the show to end', () => {
  const { t, ctx } = makeTable(['Ann', 'Bob', 'Cat'], { buyIn: 1000, bigBlind: 20, smallBlind: 10, turnSeconds: 30 });
  ctx.deck = riggedDeck(['2c', 'As', '8h', '7d', 'Ad', '8s'], ['Ah', 'Ks', '9c', '4d', '3s']);
  ctx.bigHandsOpen = true;
  G.startGame(t, t.hostId, ctx);
  delete ctx.deck;
  while (t.hand) G.act(t, t.seats[t.hand.toAct].playerId, { type: 'allin' }, { now: 2000, bigHandsOpen: true });
  assert.ok(t.bigHand);
  if (t.nextHandAt !== null) assert.ok(t.nextHandAt >= 2000 + pickScene(t.bigHand.tier, t.code, 1).ms);
});

test('live tables record and send big hands now that the gate is open', () => {
  assert.equal(LIVE_TABLE_BIG_HANDS_OPEN, true);
  const { t, ctx } = makeTable(['Ann', 'Bob'], { buyIn: 1000, bigBlind: 20, smallBlind: 10, turnSeconds: 30 });
  ctx.deck = riggedDeck(['2c', 'As', '7d', 'Ad'], ['Ah', 'Ks', '9c', '4d', '3s']);
  G.startGame(t, t.hostId, ctx);
  delete ctx.deck;
  while (t.hand) G.act(t, t.seats[t.hand.toAct].playerId, { type: 'allin' }, { now: 2000 });
  assert.equal(t.lastHand.number, 1);
  assert.equal(t.bigHand.number, 1);
  assert.equal(G.viewFor(t, 'p0', 2000).bigHand.number, 1);
  // the closed path still hides a record already on a table
  assert.equal(G.viewFor(t, 'p0', 2000, false).bigHand, null);
});

test('every scene the server can pick has a 3D show, and every sound it asks for exists', () => {
  const read = (f) => readFileSync(new URL('../client/src/table/bighand/' + f, import.meta.url), 'utf8');
  const shows = read('scenes3d.js').split('export const SHOWS = {')[1], cues = read('cues.js');
  const ids = [...SCENES.top30, ...SCENES.top5].map((s) => s.id);
  assert.deepEqual([...shows.matchAll(/^  '([a-z0-9-]+)':/gm)].map((m) => m[1]).sort(), [...ids].sort());
  const sounds = new Set([...read('sfx.js').matchAll(/case '(\w+)':/g)].map((m) => m[1]));
  assert.deepEqual([...cues.matchAll(/^  '([a-z0-9-]+)':/gm)].map((m) => m[1]).sort(), [...ids].sort());
  const asked = [...cues.matchAll(/\[[\d.]+, '([a-z]+)'\]/g), ...cues.matchAll(/ramp\([^)]*'(\w+)'\)/g)].map((m) => m[1]);
  assert.ok(asked.length > 40);
  assert.deepEqual(asked.filter((n) => !sounds.has(n)), []);
});

test('a live show has no way out: every key is swallowed, and finishing marks it watched', () => {
  for (const key of ['Escape', 'Enter', ' ', 'Tab', 'x']) assert.equal(showKey({ key }, false), 'swallow', key);
  assert.equal(showKey({ key: 'r', metaKey: true }, false), 'pass');
  const m = new Map(), store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  finishShow('LIVE01', { number: 9, endedAt: 5 }, false, store);
  assert.equal(watched('LIVE01', { number: 9, endedAt: 5 }, store), true);
});

test('an admin preview can be closed and never marks anything watched', () => {
  assert.equal(showKey({ key: 'Escape' }, true), 'exit');
  assert.equal(showKey({ key: 'Enter' }, true), 'pass');
  assert.equal(showKey({ key: 'x' }, true), 'swallow');
  const m = new Map(), store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  finishShow('PREVIEW', { number: 0, endedAt: 0 }, true, store);
  assert.equal(m.size, 0);
  assert.equal(watched('PREVIEW', { number: 0, endedAt: 0 }, store), false);
});

test('only the back office asks for a preview; the live table never does', () => {
  const read = (f) => readFileSync(new URL('../client/src/' + f, import.meta.url), 'utf8');
  const table = read('TablePage.jsx');
  assert.ok(table.includes('<BigHandShow'));
  assert.ok(!/<BigHandShow[^>]*preview/.test(table.replace(/=>/g, '')));
  assert.ok(read('admin/BigHandsTab.jsx').includes('preview={{'));
});

test('live cutscenes are reserved for $10/$20 tables and above', () => {
  assert.equal(MIN_BIG_BLIND, 20);
  assert.equal(stakesAllowBigHand(2), false);   // $1/$2
  assert.equal(stakesAllowBigHand(10), false);  // $5/$10
  assert.equal(stakesAllowBigHand(20), true);   // $10/$20
  assert.equal(stakesAllowBigHand(50), true);   // $25/$50
  assert.equal(stakesAllowBigHand(200), true);  // $100/$200
  for (const bb of [2, 10]) {
    assert.equal(tierFor(1000, bb), null, `$${bb / 2}/$${bb} first tier`);
    assert.equal(tierFor(5000, bb), null, `$${bb / 2}/$${bb} top tier`);
    assert.equal(tierFor(100000, bb), null);
  }
  for (const bb of [20, 50, 100, 200]) {
    assert.equal(tierFor(1000, bb), 'top30', `bb ${bb}`);
    assert.equal(tierFor(5000, bb), 'top5', `bb ${bb}`);
    assert.equal(tierFor(999, bb), null, `bb ${bb} just under`);
    assert.equal(tierFor(4999, bb), 'top30', `bb ${bb} just under top tier`);
  }
});

test('bigHandRecord is null below $10/$20 even for huge contested pots', () => {
  const win = { winners: [{ seat: 0, playerId: 'a', name: 'A', amount: 100000 }], pots: [{ amount: 100000, winners: [0] }], shown: {} };
  const contributed = { a: 50000, b: 50000 };
  for (const bb of [2, 5, 10]) {
    assert.equal(record(win, contributed, { bb }), null, `bb ${bb}`);
  }
  assert.equal(record(win, contributed, { bb: 20 }).tier, 'top5');
  assert.equal(record(win, contributed, { bb: 50 }).tier, 'top5');
  const top30 = { winners: [{ seat: 0, playerId: 'a', name: 'A', amount: 1200 }], pots: [{ amount: 1200, winners: [0] }], shown: {} };
  assert.equal(record(top30, { a: 600, b: 600 }, { bb: 10 }), null);
  assert.equal(record(top30, { a: 600, b: 600 }, { bb: 20 }).tier, 'top30');
  assert.equal(record({ winners: [{ seat: 0, playerId: 'a', name: 'A', amount: 1750 }], pots: [{ amount: 1750, winners: [0] }], shown: {} }, { a: 875, b: 875 }, { bb: 50 }).tier, 'top30');
});

test('bigHandRecord uses the exact $1,000 and $5,000 contested-pot boundaries', () => {
  const pot = (n) => record({ winners: [{ seat: 0, playerId: 'a', name: 'A', amount: n }], pots: [{ amount: n, winners: [0] }], shown: {} }, { a: n / 2, b: n / 2 });
  assert.equal(pot(999), null);
  assert.equal(pot(1000).tier, 'top30');
  assert.equal(pot(4999).tier, 'top30');
  assert.equal(pot(5000).tier, 'top5');
});

function allInShowdown(settings) {
  const { t, ctx } = makeTable(['Ann', 'Bob'], { buyIn: 100000, turnSeconds: 60, ...settings });
  ctx.deck = riggedDeck(['2c', 'As', '7d', 'Ad'], ['Ah', 'Ks', '9c', '4d', '3s']);
  G.startGame(t, t.hostId, ctx);
  delete ctx.deck;
  while (t.hand) G.act(t, t.seats[t.hand.toAct].playerId, { type: 'allin' }, { now: 2000 });
  return t;
}

test('the engine skips the cutscene on $1/$2 and $5/$10 and still records it from $10/$20 up', () => {
  for (const [smallBlind, bigBlind] of [[1, 2], [5, 10]]) {
    const t = allInShowdown({ smallBlind, bigBlind });
    assert.equal(t.lastHand.number, 1);
    assert.equal(t.bigHand ?? null, null, `$${smallBlind}/$${bigBlind}`);
    assert.equal(G.viewFor(t, 'p0', 2000).bigHand, null);
  }
  for (const [smallBlind, bigBlind] of [[10, 20], [25, 50]]) {
    const t = allInShowdown({ smallBlind, bigBlind });
    assert.equal(t.bigHand.bb, bigBlind);
    assert.equal(t.bigHand.tier, 'top5');
    assert.equal(G.viewFor(t, 'p0', 2000).bigHand.number, 1);
  }
});

test('a big hand already stored on a table below $10/$20 is not sent to the table', () => {
  const t = allInShowdown({ smallBlind: 10, bigBlind: 20 });
  assert.equal(G.viewFor(t, 'p0', 2000).bigHand.number, 1);
  t.bigHand = { ...t.bigHand, bb: 10 };
  assert.equal(G.viewFor(t, 'p0', 2000).bigHand, null);
  t.bigHand = { ...t.bigHand, bb: 2 };
  assert.equal(G.viewFor(t, 'p0', 2000).bigHand, null);
});

test('a big hand stored under the old BB thresholds below $1,000 is not sent to the table', () => {
  const t = allInShowdown({ smallBlind: 10, bigBlind: 20 });
  const stored = t.bigHand;
  assert.ok(stored.pot >= 5000);
  t.bigHand = { ...stored, pot: 999, tier: 'top30' };
  assert.equal(G.viewFor(t, 'p0', 2000).bigHand, null);
  t.bigHand = { ...stored, pot: 700, tier: 'top30' }; // e.g. a 35 BB pot at $10/$20
  assert.equal(G.viewFor(t, 'p0', 2000).bigHand, null);
  t.bigHand = { ...stored, pot: 1000, tier: 'top30' };
  assert.equal(G.viewFor(t, 'p0', 2000).bigHand.number, 1);
});

test('the back office Big Hands tab still previews every scene and notes the $10/$20 floor', () => {
  const tab = readFileSync(new URL('../client/src/admin/BigHandsTab.jsx', import.meta.url), 'utf8');
  assert.ok(tab.includes('preview={{'));
  assert.ok(tab.includes('MIN_BIG_BLIND'));
  assert.ok(tab.includes('$10/$20') || tab.includes('${MIN_BIG_BLIND / 2}/${MIN_BIG_BLIND}'));
  assert.ok(!tab.includes('tierFor(') && !tab.includes('bigHandRecord('));
  assert.ok(tab.includes('BIG_POT_DOLLARS') && tab.includes('MEGA_POT_DOLLARS'));
  assert.ok(!tab.includes('BIG_POT_BB') && !tab.includes('MEGA_POT_BB'));
});

test('glPolicy picks desktop, mobile, low-mem, and safe/software profiles', () => {
  const desktop = stageProfile({ env: { coarse: false, width: 1280, height: 800, ua: 'Mozilla/5.0 X11; Linux x86_64', deviceMemory: 8, cores: 8 } });
  assert.equal(isMobileEnv({ coarse: false, width: 1280, height: 800, ua: 'Mozilla/5.0 X11; Linux x86_64' }), false);
  assert.deepEqual(desktop, {
    safe: false, mobile: false, antialias: true, powerPreference: 'high-performance',
    maxDpr: 2, shadows: true, shadowSize: 1536, pmrem: true, wordPx: 150, anisotropy: 4,
  });

  const vivaldi = stageProfile({ env: { coarse: true, width: 412, height: 915, ua: 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Vivaldi/7.0', deviceMemory: 8, cores: 8 } });
  assert.equal(vivaldi.mobile, true);
  assert.equal(vivaldi.antialias, false);
  assert.equal(vivaldi.powerPreference, 'default');
  assert.ok(vivaldi.maxDpr <= 1.5);
  assert.equal(vivaldi.shadows, true);
  assert.equal(vivaldi.shadowSize, 768);
  assert.equal(vivaldi.pmrem, true);
  assert.equal(vivaldi.wordPx, 96);

  const androidUa = stageProfile({ env: { coarse: false, width: 1080, height: 800, ua: 'Mozilla/5.0 (Linux; Android 13)', deviceMemory: 8, cores: 8 } });
  assert.equal(androidUa.mobile, true);
  assert.equal(androidUa.antialias, false);

  const lowMem = stageProfile({ env: { coarse: true, width: 390, height: 844, ua: 'Android', deviceMemory: 2, cores: 8 } });
  assert.equal(lowMem.shadows, false);
  assert.equal(lowMem.pmrem, false);
  assert.equal(lowMem.maxDpr, 1.25);

  const lowCores = stageProfile({ env: { coarse: true, width: 390, height: 844, ua: 'Android', deviceMemory: 8, cores: 4 } });
  assert.equal(lowCores.shadows, false);
  assert.equal(lowCores.pmrem, false);

  for (const opts of [{ safe: true }, { software: true }]) {
    const p = stageProfile({ ...opts, env: { coarse: false, width: 1280, height: 800, ua: '', deviceMemory: 8, cores: 8 } });
    assert.equal(p.safe, true);
    assert.equal(p.antialias, false);
    assert.equal(p.powerPreference, 'low-power');
    assert.equal(p.maxDpr, 1);
    assert.equal(p.shadows, false);
    assert.equal(p.pmrem, false);
  }
});

test('contextHealthy rejects lost, unsized, shader-failed, incomplete FBO, and OOM WebGL contexts', () => {
  const makeGl = (over = {}) => {
    const errs = [...(over.errors || [])];
    return {
      FRAMEBUFFER: 0x8d40,
      FRAMEBUFFER_COMPLETE: 0x8cd5,
      OUT_OF_MEMORY: 0x0505,
      CONTEXT_LOST_WEBGL: 0x9242,
      drawingBufferWidth: 390,
      drawingBufferHeight: 600,
      isContextLost: () => false,
      checkFramebufferStatus: () => 0x8cd5,
      getError: () => errs.shift() || 0,
      ...over,
    };
  };
  assert.equal(contextHealthy(null), false);
  assert.equal(contextHealthy(makeGl()), true);
  assert.equal(contextHealthy(makeGl(), { shaderFailed: true }), false);
  assert.equal(contextHealthy(makeGl({ isContextLost: () => true })), false);
  assert.equal(contextHealthy(makeGl({ drawingBufferWidth: 0, drawingBufferHeight: 0 }), { expectSized: true }), false);
  assert.equal(contextHealthy(makeGl({ drawingBufferWidth: 0, drawingBufferHeight: 0 }), { expectSized: false }), true);
  assert.equal(contextHealthy(makeGl({ checkFramebufferStatus: () => 0x8cd6 })), false);
  assert.equal(contextHealthy(makeGl({ errors: [0x0505] })), false);
  assert.equal(contextHealthy(makeGl({ errors: [0x9242] })), false);
  assert.equal(contextHealthy(makeGl({ errors: [0x0501] })), true); // non-fatal INVALID_VALUE
});

test('bighand WebGL attaches context-loss listeners before renderer init, removes them before dispose forceContextLoss, and retries safely', () => {
  const read = (f) => readFileSync(new URL('../client/src/table/bighand/' + f, import.meta.url), 'utf8');
  const engine = read('engine3d.js');
  const lostIdx = engine.indexOf("canvas.addEventListener('webglcontextlost', handleLost)");
  const ctorIdx = engine.indexOf('new THREE.WebGLRenderer(');
  assert.ok(lostIdx > 0 && ctorIdx > lostIdx, 'webglcontextlost must be attached before WebGLRenderer');

  const disposeBody = engine.slice(engine.indexOf('stage.dispose = () => {'));
  const removeIdx = disposeBody.indexOf("canvas.removeEventListener('webglcontextlost', handleLost)");
  const forceIdx = disposeBody.indexOf('renderer.forceContextLoss');
  assert.ok(removeIdx > 0 && forceIdx > removeIdx, 'listeners must be removed before forceContextLoss');

  const show3d = read('show3d.js');
  assert.ok(show3d.includes('safe: true'), 'createShow must retry in safe mode');
  const jsx = read('BigHandShow.jsx');
  assert.ok(jsx.includes('onLost:'), 'BigHandShow must pass early onLost into createShow');
  assert.ok(jsx.includes('!show.isHealthy()'), 'BigHandShow must guard playback health');
});
