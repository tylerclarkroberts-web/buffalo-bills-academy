// Thorax Throwdown's engine: percent-based knockback, launches off the stage, stocks, short hops and double jumps, ledges,
// shields and dodges, smash inputs, the CPU, and whole matches played headless (deterministic for a seed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../server/throwdown/engine.js';

const idle = { x: 0, y: 0 };
const two = (o = {}) => E.createWorld({ stage: 'shaft', stocks: 3, seed: 3, fighters: [{ sp: 'solenopsis' }, { sp: 'lamprima' }], ...o });
/** Run `n` frames; `fn(frame)` returns the two inputs. */
function run(w, n, fn = () => [idle, idle]) { for (let k = 0; k < n && !w.over; k++) E.step(w, fn(k)); return w; }
const settle = (w) => run(w, 100); // spawn invulnerability wears off
const place = (f, o) => Object.assign(f, { vx: 0, vy: 0, kvx: 0, kvy: 0, state: 'idle', grounded: true, plat: null, t: 0, move: null, invuln: 0, hitstun: 0, ...o });

test('knockback grows with percent and with the hit, and heavy bugs fly less', () => {
  const base = { dmg: 16, bkb: 0.22, kbg: 0.36, weight: 110 };
  const at = [0, 40, 80, 120, 160].map((p) => E.knockback({ ...base, pctAfter: p }));
  for (let i = 1; i < at.length; i++) assert.ok(at[i] > at[i - 1], 'more percent, more launch');
  assert.ok(E.knockback({ ...base, dmg: 3, bkb: 0.07, kbg: 0.06, pctAfter: 100 }) < at[3] / 3, 'a jab barely moves anyone');
  assert.ok(E.knockback({ ...base, pctAfter: 100, weight: 140 }) < E.knockback({ ...base, pctAfter: 100, weight: 95 }), 'heavier flies less');
  assert.ok(E.launchDistance(E.knockback({ ...base, pctAfter: 0 })) < 6, 'a fresh bug survives a smash');
  assert.ok(E.launchDistance(E.knockback({ ...base, pctAfter: 150 })) > 20, 'at 150 % a smash is a long trip');
  assert.ok(E.hitstunOf(0.6) > E.hitstunOf(0.2));
});

test('fighters come from the Barn roster; STEEZE is not playable', () => {
  assert.ok(E.PLAYABLE.length > 40);
  assert.ok(!E.PLAYABLE.some((b) => b.id === 'steeze'));
  const moth = E.fighterSpec('bertholdia'), stag = E.fighterSpec('lamprima'), ant = E.fighterSpec('solenopsis');
  assert.equal(moth.arch, 'winged'); assert.equal(moth.jumps, 3, 'fliers get extra midair jumps');
  assert.equal(stag.arch, 'heavy'); assert.ok(stag.weight > ant.weight);
  assert.equal(E.fighterSpec('steeze').sp, E.PLAYABLE[0].id, 'STEEZE falls back to a normal bug');
  assert.ok(E.fighterSpec('solenopsis', { level: 20 }).dmgMul > ant.dmgMul, 'a raised barn bug hits a little harder');
  assert.ok(E.fighterSpec('solenopsis', { level: 30 }).dmgMul <= ant.dmgMul * 1.081, '...capped at +8 %');
});

test('hits add percent; at high percent a forward smash launches them off the stage and takes a stock', () => {
  const w = settle(two());
  const [a, b] = w.fighters;
  place(a, { x: -1.2, y: 0, face: 1 }); place(b, { x: -0.1, y: 0, face: -1, pct: 0 });
  run(w, 1, () => [{ ...idle, attack: true }, idle]); // jab
  run(w, 20);
  assert.ok(b.pct > 2 && b.pct < 6, `jab did ${b.pct}`);
  assert.equal(b.stocks, 3);
  // now from 150 %, a smash toward the near blast zone
  place(a, { x: 3.5, y: 0, face: 1 }); place(b, { x: 4.55, y: 0, face: -1, pct: 150 });
  a.prevIn = { ...E.NO_INPUT };
  const evs = [];
  for (let k = 0; k < 240 && b.stocks === 3; k++) { E.step(w, [k < 2 ? { ...idle, attack: true, smashX: 1 } : idle, idle]); evs.push(...w.events); }
  const hit = evs.find((e) => e.k === 'hit' && e.i === 1);
  assert.ok(hit && hit.launch, 'a launching hit');
  assert.ok(evs.some((e) => e.k === 'ko' && e.i === 1 && e.by === 0), 'KO credited to the hitter');
  assert.equal(b.stocks, 2); assert.equal(a.stats.kos, 1); assert.equal(b.stats.falls, 1);
  // respawn: back on the halo at 0 %, invulnerable for a while
  run(w, E.RESPAWN_WAIT + 2);
  assert.equal(b.state, 'respawn'); assert.equal(b.pct, 0); assert.ok(b.invuln > 60);
});

test('the same smash at 0 % does not KO', () => {
  const w = settle(two());
  const [a, b] = w.fighters;
  place(a, { x: 3.5, y: 0, face: 1 }); place(b, { x: 4.55, y: 0, face: -1, pct: 0 });
  run(w, 200, (k) => [k < 2 ? { ...idle, attack: true, smashX: 1 } : idle, idle]);
  assert.equal(b.stocks, 3); assert.ok(b.pct > 10);
});

test('a flicked stick + attack is a smash; a held stick + attack is a tilt', () => {
  const w = settle(two());
  const [a] = w.fighters;
  place(a, { x: -3, face: 1 });
  run(w, 1, () => [{ x: 0.1, y: 0 }, idle]);
  run(w, 1, () => [{ x: 1, y: 0 }, idle]); // flick
  run(w, 1, () => [{ x: 1, y: 0, attack: true }, idle]);
  assert.equal(a.move?.id, 'fsmash');
  run(w, 80);
  place(a, { x: -3, face: 1 }); a.prevIn = { ...E.NO_INPUT, x: 0.5 };
  run(w, 10, () => [{ x: 0.5, y: 0 }, idle]);
  place(a, { x: -3, face: 1, state: 'idle' });
  run(w, 1, () => [{ x: 0.5, y: 0, attack: true }, idle]);
  assert.equal(a.move?.id, 'ftilt');
  run(w, 40);
  place(a, { x: -3, face: 1 }); a.prevIn = { ...E.NO_INPUT };
  run(w, 1, () => [{ ...idle, attack: true }, idle]);
  assert.equal(a.move?.id, 'jab');
});

test('smash attacks charge while held and hit harder', () => {
  const dmgWith = (hold) => {
    const w = settle(two()); const [a, b] = w.fighters;
    place(a, { x: -1.2, face: 1 }); place(b, { x: -0.15, face: -1 });
    run(w, 90, (k) => [{ ...idle, attack: k < hold, smashX: k < 1 ? 1 : 0 }, idle]);
    return b.pct;
  };
  const quick = dmgWith(1), held = dmgWith(60);
  assert.ok(held > quick * 1.3, `charged ${held} vs ${quick}`);
});

test('short hop, full hop, double jump, fliers get more jumps', () => {
  const peak = (frames, sp = 'solenopsis') => {
    const w = settle(E.createWorld({ stage: 'shaft', seed: 1, fighters: [{ sp }, { sp: 'lamprima' }] })); const [a] = w.fighters;
    place(a, { x: -5, face: 1 }); a.prevIn = { ...E.NO_INPUT };
    let top = 0; run(w, 90, (k) => { top = Math.max(top, a.y); return [{ ...idle, jump: k < frames }, idle]; });
    return top;
  };
  const short = peak(2), tap = peak(7), full = peak(30);
  assert.ok(short > 0.8 && short < 1.8, `short hop ${short}`);
  assert.ok(tap < full * 0.7, `a quick tap is a low hop (${tap} vs ${full})`);
  assert.ok(full > 2.4, `full hop ${full}`);
  const w = settle(two()); const [a] = w.fighters; place(a, { x: -5 }); a.prevIn = { ...E.NO_INPUT };
  run(w, 30, (k) => [{ ...idle, jump: k < 20 }, idle]);
  assert.equal(a.jumpsLeft, 1);
  run(w, 1, () => [{ ...idle, jump: true }, idle]);
  assert.equal(a.jumpsLeft, 0, 'double jump used');
  assert.ok(a.vy > 0.2);
  run(w, 2, () => [{ ...idle, jump: false }, idle]);
  run(w, 1, () => [{ ...idle, jump: true }, idle]);
  assert.equal(a.jumpsLeft, 0, 'no third jump');
  assert.equal(E.fighterSpec('bertholdia').jumps, 3);
});

test('falling past the edge grabs the ledge; up climbs back on; ledge refreshes jumps', () => {
  const w = settle(two()); const [a] = w.fighters; const so = w.stage.solids[0];
  place(a, { x: so.x2 + 0.6, y: so.y - 0.4, face: -1, grounded: false, state: 'air', vy: -0.05, jumpsLeft: 0, usedUp: true });
  const evs = []; run(w, 3, () => { evs.push(...w.events); return [idle, idle]; });
  assert.equal(a.state, 'ledge'); assert.ok(a.invuln > 0);
  assert.equal(a.jumpsLeft, 1); assert.equal(a.usedUp, false);
  assert.equal(a.face, -1, 'faces the stage');
  run(w, 10);
  run(w, 2, () => [{ x: 0, y: 1 }, idle]);
  run(w, 12);
  assert.ok(a.grounded && a.x < so.x2 && a.x > so.x1, 'back on the stage');
  // only one bug per ledge
  const [, b] = w.fighters;
  place(a, { x: so.x2 + 0.6, y: so.y - 0.4, grounded: false, state: 'air', vy: -0.05 }); a.ledgeCool = 0;
  run(w, 3); assert.equal(a.state, 'ledge');
  place(b, { x: so.x2 + 0.6, y: so.y - 0.4, grounded: false, state: 'air', vy: -0.05 }); b.ledgeCool = 0;
  run(w, 2); assert.notEqual(b.state, 'ledge');
});

test('the shield blocks damage, wears down and breaks; dodges are invulnerable', () => {
  const w = settle(two()); const [a, b] = w.fighters;
  place(a, { x: -1.2, face: 1 }); place(b, { x: -0.15, face: -1 });
  run(w, 2, () => [idle, { ...idle, shield: true }]);
  assert.equal(b.state, 'shield');
  run(w, 30, (k) => [{ ...idle, attack: k === 0 }, { ...idle, shield: true }]);
  assert.equal(b.pct, 0, 'shielded hit does no damage');
  assert.ok(b.shield < E.SHIELD_MAX - 5);
  // hold it long enough and it breaks
  b.shield = 3; run(w, 40, () => [idle, { ...idle, shield: true }]);
  assert.equal(b.state, 'shieldbreak');
  // spot dodge: shield + down; a jab during it whiffs
  run(w, 260); place(a, { x: -1.2, face: 1 }); place(b, { x: -0.15, face: -1 }); b.prevIn = { ...E.NO_INPUT };
  run(w, 1, () => [idle, { x: 0, y: -1, shield: true }]);
  assert.equal(b.state, 'spotdodge');
  run(w, 8, (k) => [{ ...idle, attack: k === 1 }, { x: 0, y: -1, shield: true }]);
  assert.equal(b.pct, 0, 'the dodge beat the jab');
});

test('soft platforms: land on them from above, drop through with a flick down', () => {
  const w = settle(E.createWorld({ stage: 'hayloft', seed: 2, fighters: [{ sp: 'solenopsis' }, { sp: 'lamprima' }] })); const [a] = w.fighters;
  const pl = w.stage.platforms[0];
  place(a, { x: (pl.x1 + pl.x2) / 2, y: pl.y + 1, grounded: false, state: 'air' });
  run(w, 40);
  assert.ok(a.grounded && Math.abs(a.y - pl.y) < 1e-6, 'standing on the plank');
  a.prevIn = { ...E.NO_INPUT };
  run(w, 2, () => [{ x: 0, y: -1 }, idle]);
  run(w, 40);
  assert.ok(a.grounded && Math.abs(a.y) < 1e-6, 'dropped to the floor');
});

test('the Mound leaf moves and carries whoever stands on it', () => {
  const w = settle(E.createWorld({ stage: 'mound', seed: 2, fighters: [{ sp: 'solenopsis' }, { sp: 'lamprima' }] })); const [a] = w.fighters;
  const at = (f) => E.platformAt(w.stage.platforms[0], f);
  const p0 = at(w.frame);
  place(a, { x: (p0.x1 + p0.x2) / 2, y: p0.y + 0.3, grounded: false, state: 'air' });
  run(w, 20);
  assert.ok(a.grounded && a.plat, 'on the leaf');
  const x0 = a.x, c0 = (at(w.frame).x1 + at(w.frame).x2) / 2;
  run(w, 60);
  const c1 = (at(w.frame).x1 + at(w.frame).x2) / 2;
  assert.ok(Math.abs((a.x - x0) - (c1 - c0)) < 0.05, 'rode along with it');
});

test('projectiles fly, hit and vanish', () => {
  const w = settle(two()); const [a, b] = w.fighters;
  place(a, { x: -5, face: 1 }); place(b, { x: 0, face: -1 });
  run(w, 1, () => [{ ...idle, special: true }, idle]);
  run(w, 14);
  assert.equal(w.projectiles.length, 1);
  run(w, 40);
  assert.ok(b.pct > 3, `spit hit for ${b.pct}`);
  assert.equal(w.projectiles.length, 0);
});

test('up special recovers from below the stage; then helpless until landing', () => {
  const w = settle(two()); const [a] = w.fighters; const so = w.stage.solids[0];
  place(a, { x: so.x2 + 1.0, y: -2.6, grounded: false, state: 'air', jumpsLeft: 0, face: -1 });
  run(w, 1, () => [{ x: -0.6, y: 1, special: true }, idle]);
  assert.equal(a.move?.id, 'uspec');
  let grabbed = false; run(w, 60, () => { if (a.state === 'ledge') grabbed = true; return [{ x: -1, y: 0 }, idle]; });
  assert.ok(grabbed || (a.grounded && a.x < so.x2), 'made it back');
});

test('stocks run out: the match ends with the right winner and standings', () => {
  const w = settle(E.createWorld({ stage: 'shaft', stocks: 1, seed: 9, fighters: [{ sp: 'solenopsis' }, { sp: 'lamprima', cpu: true }] }));
  const [, b] = w.fighters;
  place(b, { x: w.stage.blast.right + 1 });
  run(w, 2);
  assert.ok(w.over); assert.equal(w.winner, 0);
  const r = E.results(w);
  assert.equal(r[0].i, 0); assert.equal(r[0].won, true); assert.equal(r[1].stocks, 0); assert.equal(r[1].sds, 1, 'walked off: a self-destruct, nobody\'s KO');
});

test('time out: fewest stocks lose; a dead heat goes to sudden death at 300 %', () => {
  const w = E.createWorld({ stage: 'shaft', stocks: 2, seed: 4, timeFrames: 30, fighters: [{ sp: 'solenopsis' }, { sp: 'lamprima' }] });
  w.fighters[1].stocks = 1;
  run(w, 40); assert.ok(w.over); assert.equal(w.winner, 0); assert.equal(w.how, 'time');
  const t = E.createWorld({ stage: 'shaft', stocks: 2, seed: 4, timeFrames: 30, fighters: [{ sp: 'solenopsis' }, { sp: 'lamprima' }] });
  run(t, 40); assert.ok(!t.over); assert.ok(t.suddenDeath);
  assert.ok(t.fighters.every((f) => f.pct === 300 && f.stocks === 1));
});

test('CPU vs CPU matches finish on every stage, are deterministic for a seed, and the harder CPU wins more', () => {
  const play = (stage, seed, la = 3, lb = 3, a = 'solenopsis', b = 'eupholus') => {
    const w = E.createWorld({ stage, stocks: 2, seed, fighters: [{ sp: a, cpu: true }, { sp: b, cpu: true }] });
    run(w, 60 * 60 * 5, () => [E.cpuInput(w, 0, la), E.cpuInput(w, 1, lb)]);
    return w;
  };
  for (const s of Object.keys(E.STAGES)) { const w = play(s, 11); assert.ok(w.over, `${s} finishes`); assert.ok(w.frame < 60 * 60 * 4, `${s} in under four minutes`); }
  const x = play('hayloft', 5), y = play('hayloft', 5);
  assert.equal(x.frame, y.frame); assert.deepEqual(E.results(x), E.results(y));
  let hard = 0; for (let k = 0; k < 6; k++) if (play('shaft', 20 + k, 3, 1, E.PLAYABLE[k * 3].id, E.PLAYABLE[k * 3 + 1].id).winner === 0) hard++;
  assert.ok(hard >= 5, `Imago beat Larva ${hard}/6`);
});

test('four-bug free-for-all works', () => {
  const w = E.createWorld({ stage: 'hayloft', stocks: 1, seed: 8, fighters: E.PLAYABLE.slice(0, 4).map((b) => ({ sp: b.id, cpu: true })) });
  run(w, 60 * 60 * 5, () => w.fighters.map((f, i) => E.cpuInput(w, i, 3)));
  assert.ok(w.over); assert.equal(E.results(w).filter((r) => r.won).length, 1);
});

test('Starhive: one flat plate with grabbable ledges, listed first so it is the default pick', () => {
  assert.equal(Object.keys(E.STAGES)[0], 'starhive');
  const S = E.STAGES.starhive;
  assert.equal(S.platforms.length, 0); assert.equal(S.solids.length, 1);
  const w = E.createWorld({ stage: 'starhive', seed: 5, fighters: [{ sp: 'solenopsis' }, { sp: 'lamprima' }] });
  for (let i = 0; i < 30; i++) E.step(w, [{ x: 0, y: 0 }, { x: 0, y: 0 }]);
  assert.ok(w.fighters.every((f) => f.grounded && f.y === 0), 'both stand on the plate');
  assert.ok(S.blast.left < S.solids[0].x1 - 6 && S.blast.right > S.solids[0].x2 + 6, 'room to recover on both sides');
});

test('graphics tiers step down high > medium > low and the server-side default is medium', async () => {
  const G = await import('../client/src/throwdown/gfx.js');
  assert.equal(G.lowerTier('high'), 'medium'); assert.equal(G.lowerTier('medium'), 'low'); assert.equal(G.lowerTier('low'), null);
  assert.equal(G.startTier(), 'medium');
  for (const t of Object.values(G.TIERS)) assert.ok(t.lines >= 300 && t.dpr >= 1);
  assert.ok(G.TIERS.low.shadow === 0 && G.TIERS.low.bloom === 0, 'low tier skips shadows and bloom');
});

test('up never jumps: stick/W/ArrowUp up is only a direction, on the ground, in the air and at the ledge', () => {
  // ground: holding up does not start a jump; the Jump input does
  let w = settle(two()); let [a] = w.fighters; place(a, { x: -3 }); a.prevIn = { ...E.NO_INPUT };
  run(w, 20, () => [{ x: 0, y: 1 }, idle]);
  assert.ok(a.grounded && a.state !== 'jumpsquat' && a.y === 0, `holding up stays on the ground (${a.state})`);
  run(w, 1, () => [{ ...idle, jump: true }, idle]);
  assert.equal(a.state, 'jumpsquat', 'the Jump button/key starts the jump');

  // air: holding up does not use the midair jump; the Jump input does
  w = settle(two()); [a] = w.fighters;
  place(a, { x: -3, y: 3, grounded: false, state: 'air', vy: 0 }); a.prevIn = { ...E.NO_INPUT };
  const left = a.jumpsLeft;
  run(w, 4, () => [{ x: 0, y: 1 }, idle]);
  assert.equal(a.jumpsLeft, left, 'holding up in the air spends no midair jump');
  run(w, 1, () => [{ ...idle, jump: true }, idle]);
  assert.equal(a.jumpsLeft, left - 1, 'the Jump button/key does the midair jump');

  // up is still the direction for up attacks and the up special
  w = settle(two()); [a] = w.fighters; place(a, { x: -3 }); a.prevIn = { ...E.NO_INPUT };
  run(w, 1, () => [{ x: 0, y: 1, attack: true }, idle]);
  assert.equal(a.move?.id, 'usmash', 'a flick up + A is the up smash');
  w = settle(two()); [a] = w.fighters; place(a, { x: -3 }); a.prevIn = { ...E.NO_INPUT };
  run(w, 12, () => [{ x: 0, y: 1 }, idle]);
  run(w, 1, () => [{ x: 0, y: 1, attack: true }, idle]);
  assert.equal(a.move?.id, 'utilt', 'holding up + A is the up tilt');
  w = settle(two()); [a] = w.fighters; place(a, { x: -3 }); a.prevIn = { ...E.NO_INPUT };
  run(w, 1, () => [{ x: 0, y: 1, special: true }, idle]);
  assert.equal(a.move?.id, 'uspec', 'up + B is the up special');

  // ledge: up still climbs; the Jump input still does the ledge jump
  const toLedge = () => {
    const ww = settle(two()); const [f] = ww.fighters; const so = ww.stage.solids[0];
    place(f, { x: so.x2 + 0.6, y: so.y - 0.4, face: -1, grounded: false, state: 'air', vy: -0.05 });
    run(ww, 3); assert.equal(f.state, 'ledge'); run(ww, 10);
    return [ww, f, so];
  };
  let so; [w, a, so] = toLedge();
  run(w, 2, () => [{ x: 0, y: 1 }, idle]); run(w, 12);
  assert.ok(a.grounded && a.x < so.x2 && a.x > so.x1, 'up at the ledge climbs back on');
  [w, a, so] = toLedge();
  run(w, 1, () => [{ ...idle, jump: true }, idle]);
  assert.ok(!a.grounded && a.state === 'air' && a.vy > 0, 'Jump at the ledge hops off it');
});
