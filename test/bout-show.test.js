// Barn bout replays (v35): the staged show must follow the stored rounds, cover every bug, and draw every gear item.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROSTER } from '../server/engine/creatures.js';
import { simulateBout, startBout, stepBout } from '../server/engine/bout.js';
import { Barn } from '../server/barn.js';
import { BUG_ITEMS } from '../server/catalog/bug.js';
import { STYLES, STYLE_OF, planBout, boutPlayhead, locate, drawBout, introLine, verdictLine, INTRO_MS, FINISH_MS } from '../client/src/barn/boutFx.js';
import { GEAR_SHAPES, spriteCanvas } from '../client/src/barn/sprite.js';

// A canvas stand-in: every drawing call is a no-op, pixels are recorded.
function mockCanvas(t) {
  const context = () => new Proxy({ pixels: [] }, {
    get: (o, k) => (k in o ? o[k] : k === 'measureText' ? () => ({ width: 40 }) : k === 'createRadialGradient' ? () => ({ addColorStop() {} })
      : k === 'fillRect' ? (...a) => o.pixels.push(a) : () => {}),
    set: (o, k, v) => { o[k] = v; return true; },
  });
  class Canvas { constructor(w, h) { this.width = w; this.height = h; this.ctx = context(); } getContext() { return this.ctx; } }
  const old = globalThis.OffscreenCanvas; globalThis.OffscreenCanvas = Canvas;
  t.after(() => { if (old === undefined) delete globalThis.OffscreenCanvas; else globalThis.OffscreenCanvas = old; });
  return Canvas;
}
const fighter = (species, level = 10, specials = ['technique', 'coverage', 'capstone']) => ({ species, name: species, level, mood: 70, gear: 0, battle: { stance: 'balanced', specials } });
const bout = (a, b, seed, extra = {}) => { const r = simulateBout(a, b, seed); return { id: seed, you: a, them: b, ...r, result: r.winner === 0 ? 'won' : r.winner === 1 ? 'lost' : 'draw', ...extra }; };

test('every bug has a fighting style and the style table names only real bugs', () => {
  for (const bug of ROSTER) assert.ok(STYLES[STYLE_OF[bug.id]], `${bug.id} has a style`);
  for (const id of Object.keys(STYLE_OF)) assert.ok(ROSTER.some((bug) => bug.id === id), `${id} is in the roster`);
});

test('statuses follow the engine: guard, venom and weaken start and wear off with the stored rounds', () => {
  const r = (by, effect, extra = {}) => ({ by, type: 'move', effect, moveId: effect === 'strike' ? 'basic' : 'technique', tier: 1, hit: true, dmg: 5, hp: [90, 90], line: 'x', ...extra });
  const plan = planBout({ you: fighter('lamprima'), them: fighter('phrictus'), maxHp: [100, 100], result: 'draw', rounds: [
    r(0, 'guard', { hit: false, dmg: 0 }), r(1, 'heal', { dmg: 0, healed: 10 }), r(1, 'venom'), { by: 1, type: 'venom', effect: 'venom', tier: 1, hit: true, dmg: 5, hp: [80, 90], line: 'x' },
    r(0, 'weaken'), { by: 1, type: 'venom', effect: 'venom', tier: 1, hit: true, dmg: 5, hp: [75, 90], line: 'x' }, r(1, 'strike'),
  ] });
  const after = plan.beats.map((b) => b.after);
  assert.equal(after[0][0].guard, true, 'a guard move raises a guard even when it misses');
  assert.equal(after[1][0].guard, true, 'healing is not an attack, so the guard holds');
  assert.equal(after[2][0].guard, false, 'the next attack spends it');
  assert.equal(after[2][0].poison, 2);
  assert.equal(after[3][0].poison, 1, 'a venom round damages the side opposite its `by`');
  assert.equal(after[4][1].weak, true);
  assert.equal(after[5][0].poison, 0);
  assert.equal(after[6][1].weak, false, 'the weakened bug\'s next attack uses it up');
  assert.deepEqual(plan.beats[3].before, after[2], 'each beat starts from the previous one\'s statuses');
});

test('particles keep moving while a live venom round waits for its next move', (t) => {
  const Canvas = mockCanvas(t), W = 800, H = 420, x = new Canvas(W, H).getContext();
  const live = {
    live: true, you: fighter('platymeris'), them: fighter('lamprima'),
    rounds: [{ by: 0, type: 'move', effect: 'venom', moveId: 'technique', tier: 1, hit: true, dmg: 5, hp: [100, 95] }],
  };
  const plan = planBout(live);
  const particle = { kind: 'px', color: '#8cff5a', age: 0, x: 12, y: 14, vx: 0, vy: -30, g: 0, drag: 1, life: 2, size: 2 };
  const fx = { parts: [particle], fired: new Set([0]), last: plan.end };
  assert.equal(locate(plan, plan.end).phase, 'wait');
  drawBout(x, { W, H, bout: live, plan, t: plan.end, waitTime: 16, reduced: false, fx });
  assert.ok(!fx.parts.includes(particle), 'an existing particle expires without advancing the fight');
  assert.equal(fx.fired.size, 1, 'waiting does not replay the venom hit');
});

test('a delayed live verdict catches up to the whole final round while a replay plays from the start', () => {
  const damage = { by: 0, type: 'venom', effect: 'venom', tier: 1, hit: true, dmg: 5 };
  const plan = planBout({
    you: fighter('platymeris'), them: fighter('lamprima'), result: 'won',
    rounds: [1, 1, 2, 2, 3, 3, 3].map((round, i) => ({ ...damage, round, hp: [100, 30 - 5 * i] })),
  });
  const elapsed = plan.beats[0].at;
  const liveTime = boutPlayhead(plan, elapsed, true);
  assert.equal(locate(plan, liveTime).i, 4, 'catch-up keeps all three blows of the final round');
  assert.equal(boutPlayhead(plan, plan.beats[2].at, true), plan.beats[2].at, 'a round in progress can still finish');
  assert.equal(boutPlayhead(plan, elapsed, false), elapsed);
  assert.equal(boutPlayhead(plan, plan.total, true), plan.total, 'the clock still reaches the verdict');
});

test('the stranger statuses follow the stored rounds: a brace, spines, and the turns an egg or a jam has left', () => {
  const r = (by, effect, turn, extra = {}) => ({ by, type: 'move', effect, moveId: effect === 'strike' ? 'basic' : 'technique', tier: 1, hit: true, dmg: 5, hp: [90, 90], line: 'x', turn, ...extra });
  const plan = planBout({ you: fighter('brachinus'), them: fighter('ampulex'), maxHp: [100, 100], result: 'draw', rounds: [
    r(0, 'bounce', 1, { dmg: 0 }), r(1, 'egg', 2, { dmg: 0, bounced: true, back: 9 }), r(0, 'spines', 3), r(1, 'egg', 4, { laid: 3, back: 2 }),
    r(0, 'jam', 5, { jammed: 3 }), r(1, 'strike', 6), r(0, 'strike', 7), r(1, 'strike', 8),
    { by: 1, type: 'venom', pop: true, effect: 'egg', tier: 4, hit: true, dmg: 20, hp: [70, 90], line: 'x', turn: 9 }, r(0, 'strike', 9), r(1, 'strike', 10),
  ] });
  const after = plan.beats.map((b) => b.after), kinds = plan.beats.map((b) => b.kind);
  assert.deepEqual([kinds[0], kinds[1], kinds[8]], ['brace', 'attack', 'hatch']);
  assert.equal(after[0][0].brace, true);
  assert.deepEqual([after[1][0].brace, after[1][0].egg], [false, 0], 'the blow that met the brace spends it, and its egg does not get through');
  assert.equal(after[2][0].spines, true);
  assert.deepEqual([after[3][0].spines, after[3][0].egg], [false, 3], 'the next attack spends the spines; this one lands, and leaves its egg');
  assert.deepEqual(after.slice(4, 8).map((st) => st[0].egg), [2, 2, 1, 1], 'one fewer after each turn of the bug carrying it');
  assert.deepEqual([plan.beats[8].before[0].egg, after[8][0].egg], [1, 0], 'and gone when it hatches');
  assert.deepEqual(after.slice(4, 11).map((st) => st[1].jam), [3, 2, 2, 1, 1, 1, 0], 'a jam runs out on the turns of the bug it was done to');
  assert.ok(plan.beats[8].dur - plan.beats[8].impactAt >= 1300 && plan.beats[0].dur - plan.beats[0].impactAt >= 1300, 'time to read a hatch and a brace');
});

test('through real fights with the seven stranger bugs, the replay shows exactly what the engine holds', () => {
  const strange = ['platymeris', 'photuris', 'ampulex', 'brachinus', 'umbonia', 'heteropteryx', 'bertholdia'], seen = { spines: 0, egg: 0, jam: 0, bounced: 0 };
  strange.forEach((id, k) => { for (const other of [strange[(k + 3) % 7], 'lamprima']) for (const seed of ['p', 'q', 'r']) {
    const a = { ...fighter(id), plain: true }, b = { ...fighter(other), plain: true }, S = startBout(a, b, `held:${id}:${seed}`);
    while (!S.over) {
      const evs = stepBout(S);
      if (evs.some((e) => e.bounced)) seen.bounced++;
      if (S.over) break;
      const shown = planBout({ you: a, them: b, rounds: S.rounds, live: true }).beats.at(-1).after;
      S.side.forEach((q, i) => {
        const held = { spines: !!q.spines, egg: q.egg ? q.egg.left : 0, jam: q.jam ? Math.max(0, q.jam.until - (q.turn + 1)) : 0 };
        for (const [what, value] of Object.entries(held)) { assert.equal(shown[i][what], value, `${id} v ${other} (${seed}), turn ${S.turn}, side ${i}: ${what}`); if (value) seen[what]++; }
      });
    }
  } });
  for (const [what, n] of Object.entries(seen)) assert.ok(n > 3, `${what} only came up ${n} times`);
});

test('the stranger moves and Stage 2 per-move animations draw without errors, wide and tall', (t) => {
  const Canvas = mockCanvas(t), drawn = new Set();
  for (const [x1, x2, seed] of [['platymeris', 'umbonia', 'a'], ['ampulex', 'lamprima', 'egg'], ['bertholdia', 'heteropteryx', 'd'], ['brachinus', 'peruphasma', 'f'], ['brachinus', 'megachile', 'b']]) {
    const b = bout(fighter(x1), fighter(x2), `strange:${seed}`), plan = planBout(b);
    for (const [W, H] of [[900, 420], [330, 520]]) {
      const x = new Canvas(W, H).getContext(), fx = { parts: [], fired: new Set() };
      for (let tt = 0; tt <= plan.total + 500; tt += 33) { drawBout(x, { W, H, bout: b, plan, t: tt, reduced: false, fx }); for (const p of fx.parts) drawn.add(p.kind); }
      assert.equal(fx.fired.size, plan.beats.filter((beat) => beat.kind !== 'skip').length);
      drawBout(x, { W, H, bout: b, plan, t: plan.total + 1, reduced: true, fx: { parts: [], fired: new Set() } });
    }
    for (const beat of plan.beats) { if (beat.r.bounced) drawn.add('bounced'); if (beat.r.back && !beat.r.bounced) drawn.add('pricked'); if (beat.kind === 'hatch') drawn.add('hatched'); if (beat.r.jammed) drawn.add('jammed'); }
  }
  for (const kind of ['bead', 'static', 'egg', 'bounced', 'pricked', 'jammed']) assert.ok(drawn.has(kind), `never drew ${kind}`);

  // Explicit Stage 2 bespoke animations, egg hatch grubs & camera safety
  const anims = ['flame', 'wave', 'sonic', 'beam', 'spray', 'horn', 'jaws', 'lance', 'slash', 'dive', 'shadow', 'shell', 'feint'];
  const animReplay = {
    id: 'stage2-anims',
    you: fighter('solenopsis'),
    them: fighter('eupholus'),
    maxHp: [140, 140],
    result: 'won',
    rounds: [
      ...anims.map((anim, idx) => ({
        by: idx % 2, type: 'move', effect: anim === 'shell' ? 'guard' : 'strike', anim, moveId: 'coverage', moveType: idx % 2 ? 'water' : 'fire',
        ability: anim.toUpperCase(), tier: (idx % 3) + 1, hit: true, critical: anim === 'jaws', dmg: 14, eff: anim === 'flame' ? 1 : anim === 'wave' ? -1 : 0,
        traits: idx === 0 ? [{ by: 0, name: 'Raft' }] : undefined, hp: [120, 100], line: `Uses ${anim}!`, turn: idx + 1,
      })),
      { by: 0, type: 'venom', pop: true, effect: 'egg', moveId: 'coverage', tier: 3, hit: true, dmg: 12, hp: [120, 88], line: 'The egg hatches!', turn: 14 },
    ],
  };
  const animPlan = planBout(animReplay);
  assert.equal(animPlan.beats.length, anims.length + 1);
  for (const [W, H] of [[900, 420], [330, 520]]) {
    const x = new Canvas(W, H).getContext(), fx = { parts: [], fired: new Set() };
    for (let tt = 0; tt <= animPlan.total + 200; tt += 40) { drawBout(x, { W, H, bout: animReplay, plan: animPlan, t: tt, reduced: false, fx }); for (const p of fx.parts) drawn.add(p.kind); }
    assert.equal(fx.fired.size, anims.length + 1);
    drawBout(x, { W, H, bout: animReplay, plan: animPlan, t: animPlan.beats[0].at + 200, reduced: true, fx: { parts: [], fired: new Set() } });
  }
  assert.ok(drawn.has('grub'), 'hatch beat draws grub particles');
});

test('replays of real bouts keep a sane timeline, from either fighter\'s side', () => {
  for (let i = 0; i < ROSTER.length; i++) {
    const a = fighter(ROSTER[i].id), b = fighter(ROSTER[(i * 7 + 3) % ROSTER.length].id, 9, ['technique', 'capstone']);
    for (const seed of ['s1', 's2']) {
      const host = bout(a, b, `${i}:${seed}`);
      const guest = { ...host, you: b, them: a, rounds: host.rounds.map((r) => ({ ...r, by: 1 - r.by, hp: [...r.hp].reverse() })) }; // as server/barn.js stores it
      for (const bt of [host, guest]) {
        const plan = planBout(bt);
        assert.equal(plan.beats.length, bt.rounds.length);
        let at = INTRO_MS;
        for (const beat of plan.beats) {
          assert.equal(beat.at, at); assert.ok(beat.charge <= beat.impactAt && beat.impactAt < beat.dur); at += beat.dur;
          assert.ok(beat.dur - beat.impactAt - beat.stop >= 1300, 'after a blow lands there is time to read it before the next begins');
          if (beat.kind === 'tick' && !beat.r.pop) assert.ok(beat.before[1 - beat.r.by].poison > 0, 'venom only ticks on a poisoned bug');
          assert.equal(locate(plan, beat.at).i, beat.i); assert.equal(locate(plan, beat.at + beat.impactAt).phase, 'land');
        }
        assert.equal(plan.total, plan.end + FINISH_MS);
        assert.equal(plan.ending === 'ko', bt.rounds.at(-1).hp.includes(0));
        assert.deepEqual([locate(plan, 0).phase, locate(plan, plan.end).phase, locate(plan, plan.total).phase], ['intro', 'finish', 'done']);
      }
    }
  }
});

test('the whole show draws without errors for every style, wide and tall, and with reduced motion', (t) => {
  const Canvas = mockCanvas(t);
  const ids = Object.values(Object.fromEntries(Object.entries(STYLE_OF).map(([id, style]) => [style, id])));
  ids.forEach((id, k) => {
    const b = bout({ ...fighter(id), style: { gear: { shape: GEAR_SHAPES[k % GEAR_SHAPES.length] } } }, fighter(ids[(k + 1) % ids.length], 10, ['signature', 'capstone']), `draw${k}`);
    const plan = planBout(b);
    for (const [W, H] of [[900, 420], [330, 520]]) {
      const x = new Canvas(W, H).getContext(), fx = { parts: [], fired: new Set() };
      for (let tt = 0; tt <= plan.total + 500; tt += 33) drawBout(x, { W, H, bout: b, plan, t: tt, reduced: false, fx });
      assert.equal(fx.fired.size, plan.beats.filter((beat) => beat.kind !== 'skip').length, 'every blow landed once (a lost turn lands nothing)');
      drawBout(x, { W, H, bout: b, plan, t: plan.total + 1, reduced: true, fx: { parts: [], fired: new Set() } });
    }
  });
});

test('every battle gear item draws on every bug, and the Barn passes equipped gear to the sprite', (t) => {
  mockCanvas(t);
  const sold = BUG_ITEMS.filter((item) => item.cat === 'gear'), gear = sold.map((item) => item.id.slice(5));
  assert.deepEqual([...gear].sort(), [...GEAR_SHAPES].sort());
  for (const bug of ROSTER) for (const level of [3, 10]) {
    const plain = spriteCanvas(bug, null, level).getContext().pixels.length;
    // each item is drawn from the slot it is sold for: the attack item ('gear') or the defense item
    for (const item of sold) assert.ok(spriteCanvas(bug, { [item.slot]: { shape: item.id.slice(5) } }, level).getContext().pixels.length > plain, `${item.id} shows on ${bug.id} at level ${level}`);
    const alone = (slot, shape) => spriteCanvas(bug, { [slot]: { shape } }, level).getContext().pixels.length;
    const both = spriteCanvas(bug, { gear: { shape: 'claws' }, defense: { shape: 'armor' } }, level).getContext().pixels.length;
    assert.ok(both > alone('gear', 'claws') && both > alone('defense', 'armor'), `an attack item and a defense item both show on ${bug.id} at level ${level}`);
  }
  const barn = Object.create(Barn.prototype);
  barn.styleOf = () => ({ gear: 'gear-claws', gearBonus: 0.02, defense: 'gear-armor', defenseBonus: 0.06, bughat: { id: 'bugwear-crown', shape: 'crown' } });
  assert.deepEqual(barn.looksOf('p'), { bughat: { id: 'bugwear-crown', shape: 'crown' }, gear: { id: 'gear-claws', shape: 'claws' }, defense: { id: 'gear-armor', shape: 'armor' } });
  barn.styleOf = () => ({ gearBonus: 0 });
  assert.equal(barn.looksOf('p'), undefined);
});

test('intro and verdict lines are picked per bout and name the fighters', () => {
  const b = bout(fighter('lamprima'), fighter('phrictus'), 'lines');
  assert.equal(introLine(b), introLine({ ...b })); assert.equal(verdictLine(b), verdictLine({ ...b }));
  const v = verdictLine(b);
  assert.ok(b.result === 'draw' ? /draw/i.test(v) : v.includes(b.result === 'won' ? 'lamprima wins' : 'phrictus wins'), v);
});
