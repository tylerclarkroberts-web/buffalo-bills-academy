import test from 'node:test';
import assert from 'node:assert/strict';
import { TurnAlerts } from '../server/turnAlerts.js';
import { describeTurn } from '../server/turnCopy.js';
import { pushTurn, promptnessPush, shortPushName } from '../server/pushCopy.js';

const t = { code:'ABCDE', table:'Wendys Vortex', deadline: 1, left: 3*3600e3 };
const cases = [
 ['Hold’em turn: call', {...t,game:'holdem',hand:12,street:'flop',pot:75,toCall:20,stack:500}],
 ['Hold’em turn: check', {...t,game:'holdem',hand:12,street:'turn',pot:75,toCall:0,stack:500}],
 ['Blackjack: bet', {...t,game:'bj',phase:'bet',deadline:null,left:null}],
 ['Blackjack: insurance', {...t,game:'bj',phase:'insurance'}],
 ['Blackjack: play', {...t,game:'bj',phase:'play'}],
 ['Blackjack: other phase', {...t,game:'bj',phase:'other'}],
 ['Async Scum: lead', {...t,game:'scum',phase:'lead'}],
 ['Async Scum: play', {...t,game:'scum',phase:'play'}],
 ['Async Scum: tribute', {...t,game:'scum',phase:'tribute'}],
 ['Async Scum: return cards', {...t,game:'scum',phase:'give'}],
 ['Async Scum: other phase', {...t,game:'scum',phase:'other'}],
 ['Bichos turn', {...t,game:'bichos'}],
 ['Colonia turn', {...t,game:'colonia'}],
 ['GFR Party roll', {...t,game:'party',phase:'turn',round:3}],
 ['GFR Party live lobby', {...t,game:'party',phase:'lobby',mg:'Quick Draw',here:2,of:3,hereNames:['Kyle','Kash']}],
 ['GFR Party lobby, nobody there', {...t,game:'party',phase:'lobby',mg:'Quick Draw',here:0,of:3,hereNames:[]}],
 ['GFR Party mini game', {...t,game:'party',phase:'minigame',mg:'Quick Draw'}],
 ['GFR Party mini game fallback', {...t,game:'party',phase:'minigame',mg:'Quick Draw',fallback:true}],
 ['GFR Party reminder (4 hours left)', {...t,game:'party',phase:'turn',round:3,remind:true}],
 ['Barn: waiting on pick', {game:'barn',id:'x',from:'Kyle',yours:'Dot',bug:'Pip',pick:true,leftMs:120000}],
 ['Barn: Grudge Match accepted', {game:'barn',id:'x',from:'Kyle',go:true}],
 ['Barn: Grudge Match challenge', {game:'barn',id:'x',from:'Kyle',squad:3,stake:50}],
 ['Barn: free Grudge Match challenge', {game:'barn',id:'x',from:'Kyle',squad:1,stake:0}],
 ['Barn: bug challenge', {game:'barn',id:'x',from:'Kyle',bug:'Pip',yours:'Dot',stake:50}],
 ['Barn: free bug challenge', {game:'barn',id:'x',from:'Kyle',bug:'Pip',yours:'Dot',stake:0}],
];

const seg = new Intl.Segmenter('en-US', { granularity: 'grapheme' });
const len = (s) => Array.from(seg.segment(s)).length;

test('push copy fits a lock screen for every game, with short and long names', () => {
  for (const [label, f] of cases) {
    for (const long of [false, true]) {
      const x = { ...f };
      if (long) {
        for (const k of ['table', 'from', 'bug', 'yours', 'mg']) if (k in x) x[k] = 'Bartholomew Butterscotch';
        if (x.hereNames?.length) x.hereNames = ['Bartholomew Butterscotch', 'Kash'];
      }
      for (const remind of f.game === 'party' ? [false, true] : [false]) {
        const p = pushTurn(remind ? { ...x, remind: true } : x);
        assert.ok(len(p.title) <= 25, label + ': ' + p.title);
        assert.ok(len(p.body) <= 40, label + ': ' + p.body);
        assert.doesNotMatch(p.title + p.body, /undefined|null/);
        if (remind) assert.match(p.title, /^Last call · /);
      }
    }
  }
  for (const kind of ['cash', 'wheel']) {
    const p = promptnessPush({ kind, streak: 5, amount: 69, unclaimed: 2 }, 5);
    assert.ok(len(p.title) <= 25 && len(p.body) <= 40);
  }
});

test('push name truncation keeps short names and whole emoji', () => {
  assert.equal(shortPushName('Wendys Vortex', 13), 'Wendys Vortex');
  assert.equal(shortPushName('Saturday Night Saloon', 18), 'Saturday Night…');
  assert.equal(shortPushName('Ab👨‍👩‍👧‍👦Cdef', 4), 'Ab👨‍👩‍👧‍👦…');
});

test('turn pushes use short copy and preserve the original link, tag and email description', async () => {
  let sent;
  const f = { game: 'holdem', code: 'ABCDE', table: 'Wendys Vortex', hand: 12, street: 'flop', pot: 1234567.5, toCall: 20, stack: 500, deadline: 1, left: 70 * 60e3 };
  const alerts = {
    badgeFor: () => 3,
    pushTo: async (p, payload) => { sent = payload; },
    promptnessLine: () => { throw new Error('long educational note belongs in email'); },
  };
  await TurnAlerts.prototype.sendPush.call(alerts, {}, f);
  assert.deepEqual(sent, {
    title: 'Your move · Wendys Vortex',
    body: 'Call $20 · $1,234,567.5 pot · ~1h left',
    url: '/t/ABCDE', tag: 'holdem:ABCDE', game: 'holdem',
  });
  assert.equal(describeTurn(f).title, 'Your turn at Wendys Vortex');
});
