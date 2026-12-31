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

test('constants: FOLD_REGRET_LIVE defaults true and cutscene threshold matches BIG_POT_DOLLARS', () => {
  assert.equal(FOLD_REGRET_LIVE, true);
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
  assert.equal(exactR.cutscene, false); // exactly $1,000 is not over $1,000
  const overSd = makeShowdown({
    pots: [{ label: 'Main pot', amount: FOLD_REGRET_CUTSCENE_POT + 1, uncalled: false, winners: [{ seat: 1, amount: FOLD_REGRET_CUTSCENE_POT + 1 }] }],
  });
  assert.equal(evaluateFoldRegret({ showdown: overSd, foldedCards: ['Kd', '4d'], playerId: 'p2', live: true }).cutscene, true);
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

  assert.equal(vAlice.me.foldRegret, null);
  assert.equal(vBob.me.foldRegret, null);
  assert.equal(vSpectator.me.foldRegret, null);

  assert.ok(vCharlie.me.foldRegret, 'Charlie should see their own foldRegret');
  assert.equal(vCharlie.me.foldRegret.outcome, 'win');
  assert.equal(vCharlie.me.foldRegret.handName, 'Full House, Kings full of Fours');
  assert.deepEqual(vCharlie.me.foldRegret.foldedCards, ['Kd', '4d']);
  assert.equal(vCharlie.me.foldRegret.cutscene, false, 'small pot below $1,000 -> overlay only');
  assert.ok(!JSON.stringify(vCharlie).includes('9s'), 'Dana mucked card 9s must never appear in Charlie view');

  assert.ok(vDana.me.foldRegret, 'Dana should see their own foldRegret');
  assert.equal(vDana.me.foldRegret.outcome, 'win');
  assert.equal(vDana.me.foldRegret.handName, 'Full House, Kings full of Nines');
  assert.deepEqual(vDana.me.foldRegret.foldedCards, ['Kc', '9s']);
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
    assert.equal(v.me.foldRegrets.length, viewer === 'p2' ? 1 : 0);
    if (viewer !== 'p2') assert.ok(!JSON.stringify(v.me).includes('4d'));
  }
  assert.equal(JSON.stringify(t), before, 'reading views changes nothing');

  // Finish the next hand by folding: the earlier private result remains available.
  G.act(t, t.seats[t.hand.toAct].playerId, { type: 'fold' }, ctx);
  if (t.hand) G.act(t, t.seats[t.hand.toAct].playerId, { type: 'fold' }, ctx);
  assert.equal(t.lastShowdown.kind, 'fold');
  const restored = JSON.parse(JSON.stringify(t));
  const v = G.viewFor(restored, 'p2', ctx.now);
  assert.equal(v.me.foldRegret, null);
  assert.equal(v.me.foldRegrets.length, 1);
  assert.deepEqual(v.me.foldRegrets[0].foldedCards, ['Kd', '4d']);
  const store = storage();
  assert.equal(nextRegret('ABC', v, store).handNumber, 1);
  markRegretWatched('ABC', v.me.foldRegrets[0], store);
  assert.equal(nextRegret('ABC', v, store), null);
  assert.deepEqual(foldRegretsFor(restored, 'p2', ended + FOLD_REGRET_TTL_MS), []);

  // Keep only the five most recent results per player.
  const sample = structuredClone(restored);
  for (let n = 10; n < 18; n++) {
    sample.lastShowdown = makeShowdown({ number: n, endedAt: ctx.now });
    recordFoldRegrets(sample, { number: n, players: [null, null, { playerId: 'p2', folded: true, hole: ['Kd', '4d'] }] }, ctx);
  }
  assert.deepEqual(foldRegretsFor(sample, 'p2', ctx.now).map((r) => r.handNumber), [13, 14, 15, 16, 17]);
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

test('live gate on: a player who folded the winner is sent their private fold regret', () => {
  assert.equal(FOLD_REGRET_LIVE, true);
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
  const view = G.viewFor(t, 'p2', ctx.now);
  assert.equal(view.me.foldRegret?.outcome, 'win');
  assert.equal(view.me.foldRegrets.length, 1);
  assert.deepEqual(view.me.foldRegrets[0].foldedCards, ['Kd', '4d']);
  for (const id of ['p0', 'p1']) {
    const v = G.viewFor(t, id, ctx.now);
    assert.equal(v.me.foldRegret, null);
    assert.deepEqual(v.me.foldRegrets, []);
    assert.ok(!JSON.stringify(v.me).includes('4d'));
  }
});

test('returning during a later hand does not reveal a showdown from before fold regret went live', () => {
  const { t, players, ctx } = makeTable(['Alice', 'Bob', 'Charlie'], { smallBlind: 25, bigBlind: 50, buyIn: 2000, turnSeconds: 86400, nextHandDelaySeconds: 5 }, 1700000000000);
  ctx.bigHandsOpen = false;
  G.startGame(t, players[0].id, ctx);
  const h = t.hand;
  const cards = { p0: ['Ad', 'Tc'], p1: ['As', 'Td'], p2: ['9d', '3d'] };
  h.players.forEach((p) => { if (p) p.hole = cards[p.playerId]; });
  h.deck = ['6c', '8c', '3c', '7c', '4s', '8d', '4d', '3h', 'Ac', '2c'];
  let folded = false;
  for (let i = 0; t.hand && i < 40; i++) {
    const seat = t.hand.toAct, p = t.hand.players[seat];
    if (p.playerId === 'p2') {
      folded = true;
      G.act(t, p.playerId, { type: 'fold' }, ctx);
    } else G.act(t, p.playerId, { type: t.hand.currentBet > p.bet ? 'call' : 'check' }, ctx);
  }
  assert.ok(folded);
  assert.equal(t.lastShowdown.kind, 'showdown');
  assert.deepEqual(t.lastShowdown.board, ['Ac', '3h', '4d', '4s', '3c']);
  ctx.now = t.nextHandAt;
  G.tick(t, ctx);
  const current = t.hand.number;
  const later = ctx.now + 5 * 60 * 60 * 1000;

  // A result actually recorded after launch remains available, privately, after reload.
  const recorded = G.viewFor(JSON.parse(JSON.stringify(t)), 'p2', later);
  assert.equal(recorded.me.foldRegret?.outcome, 'win');
  assert.equal(recorded.me.foldRegret?.handName, 'Full House, Threes full of Fours');
  assert.deepEqual(recorded.me.foldRegret, recorded.me.foldRegrets[0]);
  assert.equal(nextRegret('LEGACY', recorded, storage()).handNumber, t.lastShowdown.number);

  // Old saves have the showdown and the player's cards, but no recorded regret.
  const old = JSON.parse(JSON.stringify(t));
  delete old.foldRegrets;
  const before = JSON.stringify(old);
  for (const id of ['p0', 'p1', 'p2', null]) {
    const v = G.viewFor(old, id, later);
    assert.equal(v.me.foldRegret, null);
    assert.deepEqual(v.me.foldRegrets, []);
    assert.equal(nextRegret('LEGACY', v, storage()), null);
    assert.equal(v.hand.number, current);
  }
  const replay = G.viewFor(old, 'p2', later);
  assert.deepEqual(replay.me.pastCards[old.lastShowdown.number], ['9d', '3d'], 'own replay cards remain available');
  assert.equal(JSON.stringify(old), before, 'reading an old save changes nothing');

  // Both fields obey the same 24-hour expiry.
  const expired = G.viewFor(t, 'p2', t.lastShowdown.endedAt + FOLD_REGRET_TTL_MS);
  assert.equal(expired.me.foldRegret, null);
  assert.deepEqual(expired.me.foldRegrets, []);
  assert.equal(nextRegret('LEGACY', expired, storage()), null);
});
