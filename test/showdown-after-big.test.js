// Before a big-pot cutscene on a showdown hand, the showdown result plays first. Fold wins are unchanged, and only hands
// that reached showdown are ever in the reveal.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { showKey } from '../client/src/table/bighand/watched.js';
import * as G from '../server/engine/game.js';
import { makeTable, act, riggedDeck } from './helpers.js';
import { showdownBeforeBig, payoffOrder, payoffBeats, payoffMood, mainWinnerSeats, payoffHandoff, PAYOFF_FADE_MS } from '../client/src/table/showdownBeforeBig.js';

const start = (t, ctx, deck) => { ctx.deck = deck; ctx.bigHandsOpen = true; G.startGame(t, t.hostId, ctx); delete ctx.deck; };
const has = (obj, cards) => cards.filter((c) => JSON.stringify(obj).includes(`"${c}"`));

function bigShowdownWithFold() {
  // Ann, Bob, Cat, Dan. Ann folds AA preflop. Bob, Cat, Dan go all-in and see a showdown.
  const { t, ctx } = makeTable(['Ann', 'Bob', 'Cat', 'Dan'], { buyIn: 5000, bigBlind: 20, smallBlind: 10 });
  // deal order from seat 1: Bob, Cat, Dan, Ann (x2)
  start(t, ctx, riggedDeck(['Ks', '7c', 'Qc', 'As', 'Kh', '2d', 'Qd', 'Ah'], ['Kd', '7d', '9s', '3h', '4c']));
  const turn = () => t.seats[t.hand.toAct].name;
  let guard = 0;
  while (t.hand && guard++ < 40) {
    const n = turn();
    if (n === 'Ann') { act(t, n, 'fold'); continue; }
    try { act(t, n, 'allin'); } catch { act(t, n, 'call'); }
  }
  return t;
}

test('a big showdown hand: the showdown record comes before the cutscene, with every shown hand', () => {
  const t = bigShowdownWithFold();
  assert.equal(t.bigHand?.endedBy, 'showdown');
  const v = G.viewFor(t, 'p1', 3000, true);
  const sd = showdownBeforeBig(v.bigHand, v.showdown);
  assert.ok(sd, 'showdown comes before the show');
  assert.equal(sd.number, v.bigHand.number);
  assert.deepEqual(sd.reveals.map((r) => r.name).sort(), ['Bob', 'Cat', 'Dan']);
  assert.equal(sd.board.length, 5);
  assert.ok(sd.pots.length >= 1);
});

test('folded cards never appear in the reveal before the animation', () => {
  const t = bigShowdownWithFold();
  for (const id of ['p0', 'p1', 'p2', 'p3', 'watcher']) {
    const v = G.viewFor(t, id, 3000, true);
    const sd = showdownBeforeBig(v.bigHand, v.showdown);
    assert.ok(sd);
    const order = payoffOrder(sd);
    assert.ok(!order.some((r) => r.name === 'Ann'), 'the folder is not in the reveal');
    assert.deepEqual(has(order, ['As', 'Ah']), [], `${id}: Ann's folded AA never drawn`);
    assert.deepEqual(has(sd, ['As', 'Ah']), [], `${id}: Ann's folded AA never in the record`);
  }
});

test('a big fold win: no reveal precedes the cutscene (no hands to show)', () => {
  const { t, ctx } = makeTable(['Ann', 'Bob', 'Cat'], { buyIn: 5000, bigBlind: 20, smallBlind: 10 });
  start(t, ctx, riggedDeck(['Ks', '7c', 'As', 'Kh', '2d', 'Ah'], ['Kd', '7d', '9s', '3h', '4c']));
  const turn = () => t.seats[t.hand.toAct].playerId;
  G.act(t, turn(), { type: 'raise', amount: 1500 }, { now: 2000, bigHandsOpen: true });
  G.act(t, turn(), { type: 'call' }, { now: 2001, bigHandsOpen: true });
  G.act(t, turn(), { type: 'call' }, { now: 2002, bigHandsOpen: true });
  while (t.hand) G.act(t, turn(), { type: 'fold' }, { now: 2100, bigHandsOpen: true });
  assert.equal(t.bigHand.endedBy, 'fold');
  const v = G.viewFor(t, 'p0', 3000, true);
  assert.equal(v.showdown.kind, 'fold');
  assert.equal(showdownBeforeBig(v.bigHand, v.showdown), null);
});

test('a record from another hand, a fold record, or no record never precedes the show', () => {
  const sd = { number: 5, kind: 'showdown', reveals: [{ seat: 0, cards: ['As', 'Ah'] }] };
  assert.equal(showdownBeforeBig({ number: 6, endedBy: 'showdown' }, sd), null);
  assert.equal(showdownBeforeBig({ number: 5, endedBy: 'fold' }, sd), null);
  assert.equal(showdownBeforeBig({ number: 5, endedBy: 'showdown' }, { number: 5, kind: 'fold' }), null);
  assert.equal(showdownBeforeBig({ number: 5 }, null), null);
  assert.equal(showdownBeforeBig(null, sd), null);
  assert.equal(showdownBeforeBig({ number: 5 }, { number: 5, kind: 'showdown', reveals: [] }), null);
});

test('reveal order: losing shown hands first, weakest first, the winner last', () => {
  const t = bigShowdownWithFold();
  const sd = t.lastShowdown;
  const order = payoffOrder(sd);
  const win = mainWinnerSeats(sd);
  assert.equal(order.length, sd.reveals.length);
  assert.deepEqual([...order].map((r) => r.seat).sort(), sd.reveals.map((r) => r.seat).sort(), 'same hands, reordered');
  const flags = order.map((r) => win.has(r.seat));
  const firstWin = flags.indexOf(true);
  assert.ok(flags.slice(firstWin).every(Boolean), 'winners come last');
  assert.equal(order[order.length - 1].name, 'Bob', 'Bob has trip kings');
});

test('mood: winner sees the win beat, a shown loser the lost beat, a folder or watcher neither', () => {
  const t = bigShowdownWithFold();
  const sd = t.lastShowdown;
  const id = (name) => t.seats.find((s) => s?.name === name)?.playerId || ({ Ann: 'p0', Bob: 'p1', Cat: 'p2', Dan: 'p3' })[name];
  assert.equal(payoffMood(sd, id('Bob')), 'win');
  assert.equal(payoffMood(sd, id('Cat')), 'lose');
  assert.equal(payoffMood(sd, id('Ann')), 'watch');
  assert.equal(payoffMood(sd, null), 'watch');
});



import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const tableSrc = readFileSync(new URL('../client/src/TablePage.jsx', import.meta.url), 'utf8');
const payoffSrc = readFileSync(new URL('../client/src/table/ShowdownPayoff.jsx', import.meta.url), 'utf8');
const between = (src, a, b) => {
  const i = src.indexOf(a), j = src.indexOf(b, i);
  assert.ok(i >= 0 && j > i, a + ' ... ' + b);
  return src.slice(i, j);
};

// Runs the table page's own start effect and hand-off handlers against a fake view.
function tableHarness(big, sd) {
  const view = { showdown: sd, bigHand: big, me: { seat: 0, playerId: 'p0' }, showdownSeen: false };
  const state = { bigPlay: null, sdBefore: null, posts: [], stored: new Map(), timers: [] };
  const set = (k) => (v) => { state[k] = typeof v === 'function' ? v(state[k]) : v; };
  const startCode = between(tableSrc, '  const bigReady = ', '  const bigBusy = ');
  const flowCode = between(tableSrc, '  const bigDone = () => {', '  const revealOpen = ');
  const normalCode = between(tableSrc, '  useLayoutEffect(() => {\n    if (!sdDue ||', '  // The show takes the screen');
  const ctx = {
    bigTakesScreen: !!big, bigDue: big, sdPlay: null, view, code: 'ABCDEF', rp: { skip() {}, visible: true, pending: false },
    sdKey: (c, n) => c + '.' + n,
    sessionStorage: { setItem: (k, v) => state.stored.set(k, v) },
    api: (method, url, body) => { state.posts.push({ url, body }); return Promise.resolve(); },
    since: () => '', showdownBeforeBig, PAYOFF_FADE_MS, reducedMotion: () => false,
    setSdPlay: (v) => { state.normal = v; }, cinematicPlays: () => true, tableVisible: true, fightMode: false, sdNo: sd?.number,
    setBigPlay: set('bigPlay'), setSdBefore: set('sdBefore'), fadeTimer: { current: null }, clearTimeout() {},
    setTimeout: (fn, ms) => { state.timers.push({ fn, ms }); return state.timers.length; },
  };
  const run = () => {
    const effects = [];
    const c = { ...ctx, bigPlay: state.bigPlay, sdBefore: state.sdBefore,
      sdDue: state.stored.size || view.showdownSeen ? null : sd,
      useLayoutEffect: (fn) => effects.push(fn) };
    c.sdForBig = !!big && !!c.sdDue && c.sdDue.number === big.number;
    vm.createContext(c);
    vm.runInContext(normalCode + '\n' + startCode, c);
    for (const e of effects) e();
  };
  const flow = () => {
    const c = vm.createContext({ ...ctx, bigPlay: state.bigPlay, sdBefore: state.sdBefore });
    return vm.runInContext(flowCode + '\n({ bigDone, revealDone, cutsceneReady, revealGone })', c);
  };
  return { state, run, flow };
}

test('big showdown: reveal first, then the cutscene, then the table; seen only at the end', () => {
  const t = bigShowdownWithFold();
  const v = G.viewFor(t, 'p0', 3000, true);
  const h = tableHarness(v.bigHand, v.showdown);
  h.run();
  assert.equal(h.state.sdBefore.phase, 'reveal');
  assert.equal(h.state.sdBefore.sd.number, v.bigHand.number);
  assert.ok(h.state.bigPlay);
  assert.equal(h.state.posts.length, 0, 'not marked seen while the cards are being revealed');
  h.flow().revealDone();
  assert.equal(h.state.sdBefore.phase, 'fade');
  h.run();
  assert.equal(h.state.posts.length, 0, 'not marked seen during the cutscene either, so a reload shows the hands');
  assert.equal(h.state.stored.size, 0);
  assert.equal(h.state.normal, undefined, 'the normal showdown does not open over the sequence');
  h.flow().cutsceneReady();
  assert.equal(h.state.sdBefore.phase, 'exit', 'the result fades only once the cutscene is ready');
  h.flow().revealGone();
  assert.equal(h.state.sdBefore.phase, 'cutscene');
  h.run();
  assert.equal(h.state.normal, undefined);
  h.flow().bigDone();
  assert.equal(h.state.bigPlay, null);
  assert.equal(h.state.sdBefore, null);
  assert.equal(h.state.posts.length, 1);
  assert.equal(h.state.posts[0].body.number, v.bigHand.number);
  h.run(); // the render after the big hand is watched would no longer have bigDue either
  assert.equal(h.state.normal, undefined, 'back at the table with nothing to dismiss');

  const reload = tableHarness(v.bigHand, v.showdown);
  reload.run();
  assert.equal(reload.state.sdBefore.phase, 'reveal', 'a reload starts with the hands again');

  assert.match(tableSrc, /\(!sdBefore \|\| sdBefore\.phase !== 'reveal'\) && <BigHandShow /);
  assert.match(tableSrc, /<ShowdownPayoff [^\n]*onDone=\{revealDone\}/);
});

test('fold wins start the cutscene at once and mark the result seen as before; non-big showdowns are unchanged', () => {
  const fold = { number: 2, kind: 'fold', winner: { name: 'Ann' }, amount: 2000 };
  const h = tableHarness({ number: 2, endedBy: 'fold' }, fold);
  h.run();
  assert.equal(h.state.sdBefore, null);
  assert.equal(h.state.bigPlay.endedBy, 'fold');
  assert.equal(h.state.posts.length, 1);
  h.flow().bigDone();
  assert.equal(h.state.bigPlay, null);
  assert.equal(h.state.posts.length, 1);

  const t = bigShowdownWithFold();
  const v = G.viewFor(t, 'p0', 3000, true);
  const small = tableHarness(null, v.showdown);
  small.run();
  assert.equal(small.state.sdBefore, null);
  assert.equal(small.state.normal.number, v.showdown.number);
  assert.equal(small.state.posts.length, 1);
});

test('the reveal takes 3 to 4 seconds and then holds the result for about a second; reduced motion still shows it first', () => {
  for (let n = 1; n <= 9; n++) {
    const b = payoffBeats(n);
    assert.ok(b.end >= 3000 && b.end <= 4000, n + ': ' + b.end);
    const hold = payoffHandoff(b, false) - b.end;
    assert.ok(hold >= 800 && hold <= 1200, 'hold ' + hold);
    assert.ok(payoffHandoff(b, true) >= 1000);
  }
  assert.match(payoffSrc, /const t = reduced \? beats\.end : elapsed;/, 'reduced motion shows the static result');
});

test('nothing on a big hand can be skipped', () => {
  const payoffCode = payoffSrc.split(String.fromCharCode(10)).filter((x) => !x.trim().startsWith('//')).join(' ');
  assert.doesNotMatch(payoffCode, /<button|\bonClick|\bonPointer|\bonTouch|\bskipped\b|setSkipped|>\s*Skip|Tap to skip|>\s*Close/);
  assert.match(payoffSrc, /showKey\(e, false\)/);
  for (const key of ['Escape', 'Enter', ' ', 'Tab']) assert.equal(showKey({ key }, false), 'swallow');
  const live = [...tableSrc.matchAll(/<BigHandShow[^>]*>/g)].map((m) => m[0].replace(/=>/g, '')).join('');
  assert.ok(live && !live.includes('preview'), 'the live table never renders a closable preview');
});

test('rendered reveal: no skip controls, and folded cards are absent for every other player and watcher', async () => {
  const { createServer } = await import('vite');
  const React = (await import('react')).default;
  const { renderToStaticMarkup } = await import('react-dom/server');
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  // Portals need a DOM, so render the component's tree with createPortal reduced to its child.
  const vite = await createServer({
    root, configFile: path.join(root, 'vite.config.js'), logLevel: 'silent', server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom',
    plugins: [{ name: 'portal-inline', enforce: 'pre', transform(code, id) { if (id.split('?')[0].endsWith('/client/src/table/ShowdownPayoff.jsx')) return code.replace("import { createPortal } from 'react-dom';", "const createPortal = (child) => child;"); } }],
  });
  try {
    const { ShowdownPayoff } = await vite.ssrLoadModule('/client/src/table/ShowdownPayoff.jsx');
    const t = bigShowdownWithFold();
    globalThis.window ??= { matchMedia: () => ({ matches: true }) };
    globalThis.document ??= { body: {} };
    for (const id of ['p1', 'p2', 'p3', 'watcher']) {
      const v = G.viewFor(t, id, 3000, true);
      const sd = showdownBeforeBig(v.bigHand, v.showdown);
      const html = renderToStaticMarkup(React.createElement(ShowdownPayoff, { sd, myId: id, onDone() {} }));
      assert.match(html, /data-test="sd-payoff"/);
      assert.doesNotMatch(html, /<button|Skip|Tap to skip|Close/);
      assert.doesNotMatch(html, /sd-folded-me/);
      assert.doesNotMatch(html, />Ann</);
      assert.equal((html.match(/data-test="sdp-row"/g) || []).length, 3);
      assert.match(html, /Bob/); assert.match(html, /Cat/); assert.match(html, /Dan/);
    }
  } finally { await vite.close(); }
});

test('reveal beats stay in order for 1 to 9 shown hands', () => {
  for (let n = 1; n <= 9; n++) {
    const b = payoffBeats(n);
    assert.ok(b.flipAt[n - 1] < b.stamp && b.stamp < b.pot && b.pot < b.end);
    for (let i = 1; i < n; i++) assert.ok(b.flipAt[i] > b.flipAt[i - 1]);
  }
  assert.doesNotMatch(payoffSrc, /pastCards|ownHoles|muck/, 'the payoff never reads hidden cards itself');
});
