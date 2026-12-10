// Thorax Throwdown: the C-stick (a direction fires that direction's smash or aerial, holding it charges), grabs, pummels,
// all four throws, mashing out, techs, CPUs that grab and tech, and the guest fighter roster (Joe Herkimer).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as E from '../server/throwdown/engine.js';
import { GUESTS } from '../server/throwdown/fighters.js';
import { card, Throwdown } from '../server/throwdown/index.js';

const idle = { x: 0, y: 0 };
const two = (o = {}) => E.createWorld({ stage: 'shaft', stocks: 3, seed: 3, fighters: [{ sp: 'solenopsis' }, { sp: 'lamprima' }], ...o });
function run(w, n, fn = () => [idle, idle]) { for (let k = 0; k < n && !w.over; k++) E.step(w, fn(k)); return w; }
const settle = (w) => run(w, 100);
const place = (f, o) => Object.assign(f, { vx: 0, vy: 0, kvx: 0, kvy: 0, state: 'idle', grounded: true, plat: null, t: 0, move: null, invuln: 0, hitstun: 0, ...o });
const events = (w, n, fn) => { const ev = []; for (let k = 0; k < n && !w.over; k++) { E.step(w, fn(k)); ev.push(...w.events); } return ev; };

test('C-stick on the ground: a tap fires the smash for that direction (no A needed)', () => {
  for (const [cs, id, face] of [[{ smashX: 1 }, 'fsmash', 1], [{ smashX: -1 }, 'fsmash', -1], [{ smashY: 1 }, 'usmash', 1], [{ smashY: -1 }, 'dsmash', 1]]) {
    const w = settle(two()); const [a, b] = w.fighters;
    place(a, { x: -2, face: 1 }); place(b, { x: 3 });
    run(w, 1, () => [{ ...idle, ...cs }, idle]);
    assert.equal(a.state, 'attack'); assert.equal(a.move.id, id, `${JSON.stringify(cs)} -> ${id}`);
    if (id === 'fsmash') assert.equal(a.face, face, 'a sideways C-stick turns you to face it');
  }
});

test('C-stick held charges the smash, release fires it; a charged smash hits harder than a tap', () => {
  const dealt = (holdFrames) => {
    const w = settle(two()); const [a, b] = w.fighters;
    place(a, { x: -1.2, face: 1 }); place(b, { x: -0.1, face: -1 });
    run(w, holdFrames, () => [{ ...idle, smashX: 1 }, idle]);
    if (holdFrames > 20) { assert.equal(a.move.id, 'fsmash'); assert.ok(a.move.charge > 5, 'holding the C-stick charges'); assert.equal(b.pct, 0, 'not fired yet'); }
    run(w, 40);
    return b.pct;
  };
  const tap = dealt(1), held = dealt(45);
  assert.ok(tap > 10, 'a tapped C-stick smash connects');
  assert.ok(held > tap * 1.15, `charged ${held.toFixed(1)} > tapped ${tap.toFixed(1)}`);
});

test('C-stick in the air picks the aerial from its own direction, even against the move stick', () => {
  const cases = [[{ smashX: 1 }, 'fair'], [{ smashX: -1 }, 'bair'], [{ smashY: 1 }, 'uair'], [{ smashY: -1 }, 'dair']];
  for (const [cs, id] of cases) {
    const w = settle(two()); const [a, b] = w.fighters;
    place(a, { x: -2, y: 3, face: 1, grounded: false, state: 'air' }); place(b, { x: 3 });
    run(w, 1, () => [{ ...idle, x: id === 'bair' ? 1 : -1, y: 0.2, ...cs }, idle]); // drifting the other way
    assert.equal(a.move?.id, id, `${JSON.stringify(cs)} -> ${id}`);
  }
});

/** Ant at x=-0.6 facing right grabs the stag at x=0.2. */
function grabbed(o = {}) {
  const w = settle(two(o)); const [a, b] = w.fighters;
  place(a, { x: -0.6, face: 1 }); place(b, { x: 0.2, face: -1, pct: o.pct || 0 });
  const ev = events(w, 10, () => [{ ...idle, grab: true }, idle]);
  return { w, a, b, ev };
}

test('grab catches a bug in front (even through a shield) and holds it; a whiff has a long recovery', () => {
  const { a, b, ev } = grabbed();
  assert.equal(a.state, 'hold'); assert.equal(b.state, 'held'); assert.equal(b.heldBy, a.i);
  assert.ok(ev.some((e) => e.k === 'grab' && e.i === a.i && e.v === b.i));
  // shielding doesn't stop it
  const w2 = settle(two()); const [c, d] = w2.fighters;
  place(c, { x: -0.6, face: 1 }); place(d, { x: 0.2, face: -1 });
  run(w2, 3, () => [idle, { ...idle, shield: true }]);
  assert.equal(d.state, 'shield');
  run(w2, 10, () => [{ ...idle, grab: true }, { ...idle, shield: true }]);
  assert.equal(d.state, 'held', 'grab beats shield');
  // too far: whiff
  const w3 = settle(two()); const [e, g] = w3.fighters;
  place(e, { x: -3, face: 1 }); place(g, { x: 0.2 });
  run(w3, 1, () => [{ ...idle, grab: true }, idle]);
  assert.equal(e.move.id, 'grab');
  run(w3, 12);
  assert.equal(e.state, 'attack', 'still recovering from the whiff');
  assert.equal(g.state, 'idle');
});

test('Guard + A grabs out of shield', () => {
  const w = settle(two()); const [a, b] = w.fighters;
  place(a, { x: -0.6, face: 1 }); place(b, { x: 0.2 });
  run(w, 3, () => [{ ...idle, shield: true }, idle]);
  run(w, 10, (k) => [{ ...idle, shield: true, attack: k === 0 }, idle]);
  assert.equal(a.state, 'hold');
});

test('pummel adds a little damage without letting go; pummels have a cooldown', () => {
  const { w, a, b } = grabbed();
  run(w, 2);
  const before = b.pct;
  run(w, 6, (k) => [{ ...idle, attack: k % 2 === 0 }, idle]);
  const one = b.pct - before;
  assert.ok(one > 1 && one < 4, `one pummel in 6 frames (${one.toFixed(2)})`);
  assert.equal(b.state, 'held'); assert.equal(a.state, 'hold');
  run(w, 40, (k) => [{ ...idle, attack: k % 2 === 0 }, idle]);
  assert.ok(b.pct - before > one * 2, 'more pummels over time');
});

test('throws: forward, back, up and down launch in their own directions and deal damage', () => {
  const out = {};
  for (const [dir, id] of [[{ x: 1 }, 'fthrow'], [{ x: -1 }, 'bthrow'], [{ y: 1 }, 'uthrow'], [{ y: -1 }, 'dthrow']]) {
    const { w, a, b } = grabbed({ pct: 60 });
    run(w, 1, () => [{ ...idle, ...dir }, idle]);
    assert.equal(a.move?.id, id);
    const ev = events(w, 20, () => [idle, idle]);
    assert.ok(ev.some((e) => e.k === 'hit' && e.i === b.i && e.m === id), `${id} lands`);
    assert.equal(b.state, 'hitstun');
    out[id] = { kvx: b.kvx, kvy: b.kvy, pct: b.pct };
  }
  assert.ok(out.fthrow.kvx > 0, 'forward throw: the way the grabber faces');
  assert.ok(out.bthrow.kvx < 0, 'back throw: behind');
  assert.ok(out.uthrow.kvy > Math.abs(out.uthrow.kvx) * 4, 'up throw: straight up');
  assert.ok(Math.hypot(out.dthrow.kvx, out.dthrow.kvy) < Math.hypot(out.fthrow.kvx, out.fthrow.kvy), 'down throw: low knockback for a follow-up');
  for (const k in out) assert.ok(out[k].pct > 64, `${k} deals damage`);
});

test('the C-stick throws too', () => {
  const { w, a } = grabbed();
  run(w, 1, () => [{ ...idle, smashX: -1 }, idle]);
  assert.equal(a.move.id, 'bthrow');
});

test('mashing breaks out of a grab sooner than waiting; a grab times out', () => {
  const holdFor = (mash) => { const { w, b } = grabbed({ pct: 40 }); let n = 0; while (b.state === 'held' && n < 400) { E.step(w, [idle, mash ? { ...idle, attack: n % 2 === 0 } : idle]); n++; } return n; };
  const mashed = holdFor(true), waited = holdFor(false);
  assert.ok(mashed < waited, `mashed ${mashed} < waited ${waited}`);
  assert.ok(waited <= E.HOLD_MAX + 5, 'nobody is held forever');
});

test('a third bug hitting the held bug breaks the grab', () => {
  const w = settle(E.createWorld({ stage: 'shaft', stocks: 3, seed: 3, fighters: [{ sp: 'solenopsis', team: 0 }, { sp: 'lamprima', team: 1 }, { sp: 'solenopsis', team: 2 }] }));
  const [a, b, c] = w.fighters;
  place(a, { x: -0.6, face: 1 }); place(b, { x: 0.2, face: -1 }); place(c, { x: 1.2, face: -1 });
  run(w, 10, () => [{ ...idle, grab: true }, idle, idle]);
  assert.equal(b.state, 'held');
  run(w, 12, (k) => [idle, idle, { ...idle, attack: k === 0 }]);
  assert.notEqual(b.state, 'held'); assert.notEqual(a.state, 'hold');
});

test('tech: Guard just before hitting the floor in hitstun gets you up (no bounce); too early does nothing', () => {
  const fall = (pressAt) => {
    const w = settle(two()); const [a, b] = w.fighters;
    place(a, { x: -3, face: 1 }); place(b, { x: 0, y: 1.2, grounded: false, state: 'hitstun', hitstun: 40, kvx: 0, kvy: -0.3, face: -1 });
    const ev = events(w, 30, (k) => [idle, { ...idle, shield: k === pressAt }]);
    return { b, ev };
  };
  const ok = fall(1);
  assert.ok(ok.ev.some((e) => e.k === 'tech' && e.i === 1), 'teched');
  assert.ok(!ok.ev.some((e) => e.k === 'bounce'), 'no bounce');
  assert.ok(ok.b.grounded && ok.b.state !== 'hitstun');
  const roll = (() => { const w = settle(two()); const [, b] = w.fighters; place(b, { x: 0, y: 1.2, grounded: false, state: 'hitstun', hitstun: 40, kvy: -0.3 }); const ev = events(w, 8, (k) => [idle, { x: 1, y: 0, shield: k === 1 }]); return { ev, b }; })();
  assert.ok(roll.ev.some((e) => e.k === 'tech' && e.roll), 'stick held: tech roll');
  const none = fall(-5);
  assert.ok(!none.ev.some((e) => e.k === 'tech'), 'no press, no tech');
});

test('CPUs grab, throw, mash out and tech (more on the harder level)', () => {
  const tally = (level) => {
    let grabs = 0, throws = 0, techs = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const w = E.createWorld({ stage: 'hayloft', stocks: 3, seed, fighters: [{ sp: 'solenopsis', cpu: true }, { sp: 'lamprima', cpu: true }] });
      for (let k = 0; k < 60 * 60 && !w.over; k++) {
        E.step(w, [E.cpuInput(w, 0, level), E.cpuInput(w, 1, level)]);
        for (const e of w.events) { if (e.k === 'grab') grabs++; if (e.k === 'hit' && /throw$/.test(e.m || '')) throws++; if (e.k === 'tech') techs++; }
      }
    }
    return { grabs, throws, techs };
  };
  const hard = tally(3), easy = tally(1);
  assert.ok(hard.grabs > 3, `the Imago CPU grabs (${hard.grabs})`);
  assert.ok(hard.throws > 2, `...and throws (${hard.throws})`);
  assert.ok(hard.techs > 2, `...and techs (${hard.techs})`);
  assert.ok(hard.techs > easy.techs, `hard techs more than easy (${hard.techs} vs ${easy.techs})`);
});

test('Joe Herkimer: a guest heavyweight with his own moves, and he can play a full match vs the CPU', () => {
  const joe = E.fighterSpec('joe-herkimer'), stag = E.fighterSpec('lamprima'), ant = E.fighterSpec('solenopsis');
  assert.equal(joe.name, 'Joe Herkimer'); assert.equal(joe.arch, 'heavy');
  assert.ok(joe.weight > stag.weight, 'heaviest bug in the barn');
  assert.ok(joe.run < ant.run, 'slow');
  assert.ok(joe.kit.fsmash.dmg > E.MOVES.fsmash.dmg && joe.kit.fsmash.st > E.MOVES.fsmash.st, 'slower, harder smash');
  assert.ok(joe.grabReach > 1 && joe.throwMul > 1, 'strong grabs and throws');
  assert.equal(joe.names.nspec, 'Haymaker');
  assert.equal(E.MOVES.fsmash.dmg, 16, 'his kit never leaks into the shared moves');
  // Haymaker armor: a jab during the wind-up doesn't stop it
  const w = settle(E.createWorld({ stage: 'shaft', stocks: 3, seed: 3, fighters: [{ sp: 'joe-herkimer' }, { sp: 'solenopsis' }] }));
  const [j, a] = w.fighters;
  place(j, { x: -0.5, face: 1 }); place(a, { x: 0.5, face: -1 });
  run(w, 1, () => [{ ...idle, special: true }, idle]);
  assert.equal(j.move.id, 'nspec');
  run(w, 6, (k) => [idle, { ...idle, attack: k === 2 }]);
  assert.ok(j.pct > 0, 'took the jab'); assert.equal(j.state, 'attack', 'armored through it');
  run(w, 30);
  assert.ok(a.pct > 20, `Haymaker lands hard (${a.pct.toFixed(1)})`);
  assert.equal(w.projectiles.length, 0, 'a punch, not a spit');
  // full CPU match finishes
  const m = E.createWorld({ stage: 'hayloft', stocks: 2, seed: 9, fighters: [{ sp: 'joe-herkimer', cpu: true }, { sp: 'lamprima', cpu: true }] });
  for (let k = 0; k < 60 * 60 * 5 + 600 && !m.over; k++) E.step(m, [E.cpuInput(m, 0, 3), E.cpuInput(m, 1, 2)]);
  assert.ok(m.over);
});

test('Joe is on the character select roster (first in "All bugs") with his card', () => {
  assert.equal(E.FIGHTER_IDS[0], 'joe-herkimer');
  assert.equal(E.FIGHTER_IDS.length, E.PLAYABLE.length + GUESTS.length);
  const c = card('joe-herkimer');
  assert.equal(c.name, 'Joe Herkimer'); assert.equal(c.archLabel, 'Heavyweight'); assert.ok(c.guest);
  assert.ok(c.moves.includes('Haymaker'));
  const td = new Throwdown({ store: { loadDoc: (_, d) => d, saveDoc: () => {} } });
  const v = td.view({ id: 'p-test' });
  assert.equal(v.roster[0].sp, 'joe-herkimer');
  assert.ok(v.roster.some((r) => r.sp === 'lamprima'));
  for (const g of GUESTS) {
    assert.match(g.id, /^[a-z0-9-]+$/); assert.ok(g.name && g.arch && (g.look?.model?.name || [g.look?.sprite?.base, g.look?.sprite?.src, g.look?.sprite?.face].some((u) => u?.startsWith('/')) || g.look?.sprite?.draw === 'kindle'));
    for (const id of Object.keys(g.kit || {})) assert.ok(E.MOVES[id], `${g.id}: ${id} overrides a real move`);
  }
});

test('Joe is a sprite guest: his art is a private overlay (not in git), and without it he is a silhouette that still fights', async () => {
  const { execFileSync } = await import('node:child_process');
  const { default: fs } = await import('node:fs');
  const joe = GUESTS.find((g) => g.id === 'joe-herkimer');
  const S = joe.look.sprite;
  assert.equal(S.base, '/throwdown/joe');
  for (const n of ['idle', 'punch', 'jump', 'hurt']) assert.ok(S.size[n][0] > 0 && S.size[n][1] > 0, `${n} has a size for its silhouette`);
  // the art's folder is gitignored, and nothing under it (or any picture of him) is tracked
  const dir = 'client/public/throwdown/joe';
  assert.match(fs.readFileSync(new URL('../.gitignore', import.meta.url), 'utf8'), /^client\/public\/throwdown\/joe\/$/m);
  try {
    execFileSync('git', ['check-ignore', '-q', `${dir}/idle.png`], { cwd: new URL('..', import.meta.url).pathname });
    const tracked = execFileSync('git', ['ls-files', '--', dir, 'joe-art'], { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' }).trim();
    assert.equal(tracked, '', 'no Joe art is tracked');
    const all = execFileSync('git', ['ls-files'], { cwd: new URL('..', import.meta.url).pathname, encoding: 'utf8' }).split('\n');
    assert.deepEqual(all.filter((f) => /(^|\/)joe[-_/].*\.(png|jpe?g|webp)$/i.test(f)), []);
  } catch (e) { if (e.code === 'ENOENT' || /not a git repository/.test(String(e.stderr))) return; throw e; }
});
