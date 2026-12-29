import test from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
import {
  FOLD_REGRET_LIVE,
  FOLD_REGRET_CUTSCENE_POT,
  FOLD_REGRET_SCENE,
  evaluateFoldRegret,
  showdownContestedPot,
  recordFoldRegrets,
  foldRegretsFor,
  FOLD_REGRET_TTL_MS,
} from '../server/foldRegret.js';
import { BIG_POT_DOLLARS } from '../server/bigHand.js';
import * as G from '../server/engine/game.js';
import { regretWatched, markRegretWatched, beginRegret, enterRegretCutscene, nextRegret, regretMustYield, REGRET_MAX_STARTS, showKey } from '../client/src/table/bighand/watched.js';
import { makeTable } from './helpers.js';

function makeShowdown(overrides = {}) {
  return {
    number: 7,
    kind: 'showdown',
    endedAt: 1700000000000,
    board: ['Ks', 'Kh', '9d', '4c', '2s'],
    reveals: [
      { seat: 0, playerId: 'p0', name: 'Alice', cards: ['As', 'Qs'], hand: 'Pair of Kings', best: ['Ks', 'Kh', 'As', 'Qs', '9d'] },
      { seat: 1, playerId: 'p1', name: 'Bob', cards: ['9c', '8c'], hand: 'Two Pair, Kings and Nines', best: ['Ks', 'Kh', '9d', '9c', '8c'] },
    ],
    pots: [
      { label: 'Main pot', amount: 1200, uncalled: false, winners: [{ seat: 1, amount: 1200 }] },
    ],
    ...overrides,
  };
}

test('constants: FOLD_REGRET_LIVE is off for players and cutscene threshold matches BIG_POT_DOLLARS', () => {
  assert.equal(FOLD_REGRET_LIVE, false);
  assert.equal(FOLD_REGRET_CUTSCENE_POT, BIG_POT_DOLLARS);
  assert.equal(FOLD_REGRET_SCENE.id, 'bookshelf-regret');
  assert.ok(FOLD_REGRET_SCENE.ms >= 8000);
});

test('evaluateFoldRegret: triggers win when folded hand beats all shown hands on a 5-card showdown', () => {
  const sd = makeShowdown();
  const r = evaluateFoldRegret({ showdown: sd, foldedCards: ['Kd', '4d'], playerId: 'p2', live: true });
  assert.ok(r);
  assert.equal(r.outcome, 'win');
  assert.equal(r.pot, 1200);
  assert.equal(r.cutscene, true);
  assert.equal(r.handName, 'Full House, Kings full of Fours');
  assert.equal(r.bestCards.length, 5);
  assert.deepEqual(r.foldedCards, ['Kd', '4d']);
  assert.deepEqual(r.bestShown.names, ['Bob']);
  assert.match(r.why, /Full House beats Two Pair/);
});

test('evaluateFoldRegret: triggers split (lighter treatment, no cutscene) when folded hand ties best shown hand', () => {
  const tieSd = makeShowdown({
    board: ['Ah', 'Kh', 'Qh', 'Jh', 'Th'],
    reveals: [
      { seat: 0, playerId: 'p0', name: 'Alice', cards: ['2c', '3d'], hand: 'Royal Flush' },
      { seat: 1, playerId: 'p1', name: 'Bob', cards: ['4c', '5d'], hand: 'Royal Flush' },
    ],
    pots: [{ label: 'Main pot', amount: 3000, uncalled: false, winners: [{ seat: 0, amount: 1500 }, { seat: 1, amount: 1500 }] }],
  });
  const r = evaluateFoldRegret({ showdown: tieSd, foldedCards: ['6c', '7d'], playerId: 'p2', live: true });
  assert.ok(r);
  assert.equal(r.outcome, 'split');
  assert.equal(r.splitWays, 3);
  assert.equal(r.splitEstimate, 1000);
  assert.equal(r.cutscene, false, 'splits never trigger the 3D cutscene');
});

test('evaluateFoldRegret: returns null when folded hand would have lost', () => {
  const sd = makeShowdown();
  const r = evaluateFoldRegret({ showdown: sd, foldedCards: ['3h', '7c'], playerId: 'p2', live: true });
  assert.equal(r, null);
});

test('evaluateFoldRegret: fairness guards — never triggers without real showdown, 5 board cards, or with mucked/voluntary reveals', () => {
  assert.equal(evaluateFoldRegret({ showdown: makeShowdown({ kind: 'fold' }), foldedCards: ['Kd', '4d'], playerId: 'p2', live: true }), null);
  assert.equal(evaluateFoldRegret({ showdown: makeShowdown({ board: ['Ks', 'Kh', '9d', '4c'] }), foldedCards: ['Kd', '4d'], playerId: 'p2', live: true }), null);
  assert.equal(evaluateFoldRegret({ showdown: makeShowdown({ reveals: [makeShowdown().reveals[0]] }), foldedCards: ['Kd', '4d'], playerId: 'p2', live: true }), null);
  const volSd = makeShowdown();
  volSd.reveals[0].voluntary = true;
  assert.equal(evaluateFoldRegret({ showdown: volSd, foldedCards: ['Kd', '4d'], playerId: 'p2', live: true }), null);
  assert.equal(evaluateFoldRegret({ showdown: makeShowdown(), foldedCards: ['As', 'Qs'], playerId: 'p0', live: true }), null);
  assert.equal(evaluateFoldRegret({ showdown: makeShowdown(), foldedCards: ['Kd', '4d'], playerId: 'p2', live: false }), null);
});

test('evaluateFoldRegret: threshold logic and uncalled bet exclusion', () => {
  const smallSd = makeShowdown({
    pots: [
      { label: 'Main pot', amount: FOLD_REGRET_CUTSCENE_POT - 1, uncalled: false, winners: [{ seat: 1, amount: FOLD_REGRET_CUTSCENE_POT - 1 }] },
      { label: 'Uncalled bet', amount: 500, uncalled: true, winners: [{ seat: 1, amount: 500 }] },
    ],
  });
  assert.equal(showdownContestedPot(smallSd), FOLD_REGRET_CUTSCENE_POT - 1);
  const smallR = evaluateFoldRegret({ showdown: smallSd, foldedCards: ['Kd', '4d'], playerId: 'p2', live: true });
  assert.ok(smallR);
  assert.equal(smallR.pot, FOLD_REGRET_CUTSCENE_POT - 1);
  assert.equal(smallR.cutscene, false);

  const exactSd = makeShowdown({
    pots: [{ label: 'Main pot', amount: FOLD_REGRET_CUTSCENE_POT, uncalled: false, winners: [{ seat: 1, amount: FOLD_REGRET_CUTSCENE_POT }] }],
  });
  const exactR = evaluateFoldRegret({ showdown: exactSd, foldedCards: ['Kd', '4d'], playerId: 'p2', live: true });
  assert.ok(exactR);
  assert.equal(exactR.cutscene, true);
});

test('regretWatched / markRegretWatched tracks seen state per hand and table', () => {
  const mem = new Map();
  const store = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const r = { handNumber: 12, endedAt: 99999 };
  assert.equal(regretWatched('ABC', r, store), false);
  markRegretWatched('ABC', r, store);
  assert.equal(regretWatched('ABC', r, store), true);
  assert.equal(regretWatched('ABC', { handNumber: 13, endedAt: 99999 }, store), false);
});

test('engine integration: private to folder only, ignores other folders mucked cards, zero money or timing changes', () => {
  const { t, players, ctx } = makeTable(['Alice', 'Bob', 'Charlie', 'Dana'], {
    smallBlind: 10, bigBlind: 20, buyIn: 2000, turnSeconds: 30, nextHandDelaySeconds: 5,
  }, 1700000000000);
  ctx.bigHandsOpen = false;

  G.startGame(t, players[0].id, ctx);
  assert.ok(t.hand);
  const h = t.hand;
  const seatById = {};
  h.players.forEach((p, i) => { if (p) seatById[p.playerId] = i; });

  // Craft exact hands + board (burn, Ks, Kh, 9d, burn, 4c, burn, 2s; popped from end of h.deck):
  // Alice (p0): As Qs -> Pair of Kings
  // Bob (p1): 9c 8c -> Two Pair, Kings and Nines (wins showdown)
  // Charlie (p2): Kd 4d -> Full House, Kings full of Fours (folds!)
  // Dana (p3): Kc 9s -> Full House, Kings full of Nines (also folds!)
  h.players[seatById.p0].hole = ['As', 'Qs'];
  h.players[seatById.p1].hole = ['9c', '8c'];
  h.players[seatById.p2].hole = ['Kd', '4d'];
  h.players[seatById.p3].hole = ['Kc', '9s'];
  h.deck = ['3c', '5c', '2s', '6c', '4c', '7c', '9d', 'Kh', 'Ks', '8h'];

  const totalChipsBefore = t.seats.filter(Boolean).reduce((s, x) => s + x.stack, 0) +
    h.players.filter(Boolean).reduce((s, p) => s + p.total, 0);

  let guard = 0;
  while (t.hand && guard++ < 40) {
    const curSeat = t.hand.toAct;
    const pid = t.seats[curSeat].playerId;
    if (pid === 'p2' || pid === 'p3') {
      G.act(t, pid, { type: 'fold' }, ctx);
    } else {
      const p = t.hand.players[curSeat];
      const need = t.hand.currentBet - p.bet;
      if (need > 0) G.act(t, pid, { type: 'call' }, ctx);
      else G.act(t, pid, { type: 'check' }, ctx);
    }
    ctx.now += 1000;
  }

  assert.equal(t.hand, null, 'hand should have finished');
  assert.equal(t.lastShowdown?.kind, 'showdown');
  assert.deepEqual(t.lastShowdown.board, ['Ks', 'Kh', '9d', '4c', '2s']);

  const stacksSnapshot = t.seats.filter(Boolean).map((s) => [s.playerId, s.stack]);
  const nextHandAtBefore = t.nextHandAt;

  const vAlice = G.viewFor(t, 'p0', ctx.now);
  const vBob = G.viewFor(t, 'p1', ctx.now);
  const vCharlie = G.viewFor(t, 'p2', ctx.now);
  const vDana = G.viewFor(t, 'p3', ctx.now);
  const vSpectator = G.viewFor(t, 'spectator', ctx.now);

  for (const v of [vAlice, vBob, vCharlie, vDana, vSpectator]) {
    assert.equal(v.me.foldRegret, null, 'live gate off: no player is sent a fold regret');
    assert.deepEqual(v.me.foldRegrets, [], 'live gate off: no saved fold regrets are sent');
  }
  assert.equal(t.foldRegrets, undefined, 'live gate off: nothing is recorded');

  const charlie = evaluateFoldRegret({ showdown: t.lastShowdown, foldedCards: ['Kd', '4d'], playerId: 'p2', live: true });
  assert.ok(charlie, 'the same hand would qualify if the live gate were on');
  assert.equal(charlie.outcome, 'win');
  assert.equal(charlie.handName, 'Full House, Kings full of Fours');
  assert.deepEqual(charlie.foldedCards, ['Kd', '4d']);
  assert.equal(charlie.cutscene, false, 'small pot below $1,000 -> overlay only');
  assert.ok(!JSON.stringify(vCharlie).includes('9s'), 'Dana mucked card 9s must never appear in Charlie view');

  const dana = evaluateFoldRegret({ showdown: t.lastShowdown, foldedCards: ['Kc', '9s'], playerId: 'p3', live: true });
  assert.ok(dana);
  assert.equal(dana.outcome, 'win');
  assert.equal(dana.handName, 'Full House, Kings full of Nines');
  assert.deepEqual(dana.foldedCards, ['Kc', '9s']);
  assert.ok(!JSON.stringify(vDana).includes('4d'), 'Charlie mucked card 4d must never appear in Dana view');

  // Fold-ended hand never triggers foldRegret for anyone
  const { t: tFold, players: pFold, ctx: ctxFold } = makeTable(['Alice', 'Bob', 'Charlie'], { smallBlind: 10, bigBlind: 20, buyIn: 2000 }, 1700000000000);
  G.startGame(tFold, pFold[0].id, ctxFold);
  let fg = 0;
  while (tFold.hand && fg++ < 10) {
    const pid = tFold.seats[tFold.hand.toAct].playerId;
    G.act(tFold, pid, { type: 'fold' }, ctxFold);
  }
  assert.equal(tFold.lastShowdown?.kind, 'fold');
  for (const p of pFold) assert.equal(G.viewFor(tFold, p.id, ctxFold.now).me.foldRegret, null);

  // Stacks, total chips, and nextHandAt are completely untouched
  assert.deepEqual(t.seats.filter(Boolean).map((s) => [s.playerId, s.stack]), stacksSnapshot);
  assert.equal(t.seats.filter(Boolean).reduce((s, x) => s + x.stack, 0), totalChipsBefore);
  assert.equal(t.nextHandAt, nextHandAtBefore);
});


const storage = () => {
  const mem = new Map();
  return { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
};

test('fold regret UI: no skip control, Escape only closes an admin preview', () => {
  const src = (p) => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
  const show = src('client/src/table/bighand/BigHandShow.jsx');
  const table = src('client/src/TablePage.jsx');
  const overlay = src('client/src/table/FoldRegretOverlay.jsx');
  assert.match(show, /const canSkip = !!preview;/);
  assert.doesNotMatch(show, /bighand-skip|Skip ✕|regret\?\.onSkip/);
  assert.doesNotMatch(table, /onSkip: closeRegret/);
  assert.equal(FOLD_REGRET_SCENE.ms, 10500);
  assert.equal(FOLD_REGRET_CUTSCENE_POT, 1000);
  for (const key of ['Escape', 'Enter', ' ', 'f', 'Backspace']) {
    assert.equal(showKey({ key }, false), 'swallow');
    assert.equal(showKey({ key, isTrusted: true }, false), 'swallow');
  }
  assert.equal(showKey({ key: 'Escape' }, true), 'exit');
  assert.match(overlay, /const locked = hasCutscene \|\| !ready;/);
  assert.match(overlay, /if \(doneRef\.current \|\| hasCutscene \|\| state\.overlay < duration\) return;/);
  assert.match(table, /const regretPaused = !!regretPlay && \(!!regretYield/);
  assert.match(table, /regretShow = regretPlay && !regretPaused/);
});

test('fold regret yields to the player turn, their fight, and urgent turns at other tables', () => {
  const base = { me: { seat: 0, playerId: 'p0' }, hand: { toAct: 1, deadline: 31000 } };
  assert.equal(regretMustYield('ABC', base), null, 'another player is acting');
  assert.equal(regretMustYield('ABC', { ...base, hand: { toAct: 0, deadline: 31000 } }), 'turn', 'seat zero is a real turn');
  assert.equal(regretMustYield('ABC', { ...base, hand: null }), null);
  assert.equal(regretMustYield('ABC', { me: { seat: null, playerId: null }, hand: { toAct: null } }), null);
  assert.equal(regretMustYield('ABC', base, { fightMode: 'play' }), 'fight');
  assert.equal(regretMustYield('ABC', { ...base, fight: { status: 'running', playerId: 'p0' } }), 'fight');
  assert.equal(regretMustYield('ABC', { ...base, fight: { status: 'running', playerId: 'p1' } }), null);
  const now = 100000;
  assert.equal(regretMustYield('ABC', base, { now, turns: [{ code: 'XYZ', deadline: now + 30000 }] }), 'other-turn');
  assert.equal(regretMustYield('ABC', base, { now, turns: [{ code: 'XYZ', deadline: now + 3600000 }] }), null);
  assert.equal(regretMustYield('ABC', base, { now, turns: [{ code: 'ABC', deadline: now + 30000 }] }), null);
});

test('saved fold regrets survive later hands, stay private, and expire after a day', () => {
  const { t, players, ctx } = makeTable(['Alice', 'Bob', 'Charlie'], { smallBlind: 10, bigBlind: 20, buyIn: 2000, turnSeconds: 30, nextHandDelaySeconds: 5 }, 1700000000000);
  ctx.bigHandsOpen = false;
  G.startGame(t, players[0].id, ctx);
  const h = t.hand;
  const cards = { p0: ['As', 'Qs'], p1: ['9c', '8c'], p2: ['Kd', '4d'] };
  h.players.forEach((p) => { if (p) p.hole = cards[p.playerId]; });
  h.deck = ['3c', '5c', '2s', '6c', '4c', '7c', '9d', 'Kh', 'Ks', '8h'];
  for (let i = 0; t.hand && i < 40; i++) {
    const seat = t.hand.toAct, p = t.hand.players[seat];
    if (p.playerId === 'p2') G.act(t, p.playerId, { type: 'fold' }, ctx);
    else G.act(t, p.playerId, { type: t.hand.currentBet > p.bet ? 'call' : 'check' }, ctx);
  }
  assert.equal(t.lastShowdown.kind, 'showdown');
  const ended = ctx.now;
  assert.equal(t.nextHandAt, ended + 5000);
  ctx.now = t.nextHandAt;
  G.tick(t, ctx);
  assert.equal(t.hand.number, 2);
  const deadline = t.hand.deadline;
  assert.equal(deadline, ctx.now + 30000);
  const before = JSON.stringify(t);
  for (const viewer of ['p0', 'p1', 'p2', null]) {
    const v = G.viewFor(t, viewer, ctx.now);
    assert.equal(v.me.foldRegret, null);
    assert.deepEqual(v.me.foldRegrets, []);
    if (viewer !== 'p2') assert.ok(!JSON.stringify(v.me).includes('4d'));
  }
  assert.equal(t.foldRegrets, undefined);
  assert.equal(JSON.stringify(t), before, 'reading views changes nothing');

  // Finish the next hand by folding: the earlier private result remains available.
  G.act(t, t.seats[t.hand.toAct].playerId, { type: 'fold' }, ctx);
  if (t.hand) G.act(t, t.seats[t.hand.toAct].playerId, { type: 'fold' }, ctx);
  assert.equal(t.lastShowdown.kind, 'fold');
  const restored = JSON.parse(JSON.stringify(t));
  const v = G.viewFor(restored, 'p2', ctx.now);
  assert.equal(v.me.foldRegret, null);
  assert.deepEqual(v.me.foldRegrets, []);
  assert.equal(restored.foldRegrets, undefined);
  assert.deepEqual(foldRegretsFor(restored, 'p2', ctx.now), []);

  // Even a previously stored private result stays hidden while the live gate is off.
  const planted = structuredClone(restored);
  planted.foldRegrets = { p2: [evaluateFoldRegret({ showdown: makeShowdown({ number: 1, endedAt: ended }), foldedCards: ['Kd', '4d'], playerId: 'p2', live: true })] };
  assert.deepEqual(foldRegretsFor(planted, 'p2', ctx.now), []);
  assert.deepEqual(G.viewFor(planted, 'p2', ctx.now).me.foldRegrets, []);
  assert.equal(G.viewFor(planted, 'p0', ctx.now).me.foldRegret, null);
});

test('live gate off: a player who folded the winner is sent me.foldRegret=null', () => {
  assert.equal(FOLD_REGRET_LIVE, false);
  const { t, players, ctx } = makeTable(['Alice', 'Bob', 'Charlie'], { smallBlind: 10, bigBlind: 20, buyIn: 2000, turnSeconds: 30, nextHandDelaySeconds: 5 }, 1700000000000);
  ctx.bigHandsOpen = false;
  G.startGame(t, players[0].id, ctx);
  const h = t.hand;
  const cards = { p0: ['As', 'Qs'], p1: ['9c', '8c'], p2: ['Kd', '4d'] };
  h.players.forEach((p) => { if (p) p.hole = cards[p.playerId]; });
  h.deck = ['3c', '5c', '2s', '6c', '4c', '7c', '9d', 'Kh', 'Ks', '8h'];
  for (let i = 0; t.hand && i < 40; i++) {
    const seat = t.hand.toAct, p = t.hand.players[seat];
    if (p.playerId === 'p2') G.act(t, p.playerId, { type: 'fold' }, ctx);
    else G.act(t, p.playerId, { type: t.hand.currentBet > p.bet ? 'call' : 'check' }, ctx);
  }
  assert.equal(t.lastShowdown.kind, 'showdown');
  const would = evaluateFoldRegret({ showdown: t.lastShowdown, foldedCards: ['Kd', '4d'], playerId: 'p2', live: true });
  assert.equal(would?.outcome, 'win');
  const view = G.viewFor(t, 'p2', ctx.now);
  assert.equal(view.me.foldRegret, null);
  assert.deepEqual(view.me.foldRegrets, []);
  for (const p of players) {
    const v = G.viewFor(t, p.id, ctx.now);
    assert.equal(v.me.foldRegret, null);
    assert.deepEqual(v.me.foldRegrets, []);
  }
});

test('interrupted fold regret replays once across real page restarts, then stops', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fold-regret-reload-'));
  const file = path.join(dir, 'storage.json');
  fs.writeFileSync(file, '{}');
  const moduleUrl = pathToFileURL(path.resolve('client/src/table/bighand/watched.js')).href;
  const run = (action) => {
    const code = [
      "import fs from 'node:fs';",
      "const file = process.env.FR_FILE;",
      "const data = JSON.parse(fs.readFileSync(file, 'utf8'));",
      "globalThis.localStorage = { getItem: k => data[k] ?? null, setItem: (k,v) => { data[k]=String(v); }, removeItem: k => { delete data[k]; } };",
      "const m = await import(process.env.FR_MODULE);",
      "const r = { handNumber: 3, endedAt: 12345, cutscene: true, outcome: 'win' };",
      "let result = null;",
      action,
      "fs.writeFileSync(file, JSON.stringify(data));",
      "console.log(JSON.stringify(result));",
    ].join('\n');
    return JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', code], { env: { ...process.env, FR_FILE: file, FR_MODULE: moduleUrl }, encoding: 'utf8' }));
  };
  try {
    assert.equal(REGRET_MAX_STARTS, 2);
    assert.deepEqual(run("result=m.beginRegret('ABC',r); m.enterRegretCutscene('ABC',r);"), { starts: 1, phase: 'overlay' });
    assert.deepEqual(run("result=m.beginRegret('ABC',r);"), { starts: 2, phase: 'cutscene' });
    assert.equal(run("result=m.beginRegret('ABC',r);"), null);
    assert.equal(run("result=m.nextRegret('ABC',{me:{foldRegrets:[r]}});"), null);

    // Reloading instantly during the first overlay cannot avoid it.
    fs.writeFileSync(file, '{}');
    assert.deepEqual(run("result=m.beginRegret('ABC',r);"), { starts: 1, phase: 'overlay' });
    assert.deepEqual(run("result=m.beginRegret('ABC',r); m.markRegretWatched('ABC',r);"), { starts: 2, phase: 'overlay' });
    assert.equal(run("result=m.beginRegret('ABC',r);"), null);

    fs.writeFileSync(file, '{}');
    run("m.beginRegret('ABC',r); m.markRegretWatched('ABC',r);");
    assert.equal(run("result=m.beginRegret('ABC',r);"), null);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
