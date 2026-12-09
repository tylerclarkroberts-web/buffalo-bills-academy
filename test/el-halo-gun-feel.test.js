// EL HALO gun feel: the kick that settles, the bloom, the springs and reload timing on the client side
// (client/src/mines/elhalo/gunfeel.js), and on the server the shove a hit gives and how a piñata bounces.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../client/src/mines/elhalo/logic.js';
import { Match, EYE } from '../server/elhalo/match.js';
import { BOUNDS, fortRects, groundAt, insideSolid, rng as seeded } from '../server/elhalo/map.js';

const FRAME = 1 / 60;
// hold the trigger for `secs`, then let go and wait `rest`: returns where the view ended up and the highest it got
function fire(id, secs, rest = 0, { k = 1, steer = null } = {}) {
  const a = L.newAim(), rnd = seeded(3), w = L.WEAPONS[id];
  let view = 0, yaw = 0, peak = 0, next = 0, shots = 0;
  for (let t = 0; t < secs + rest; t += FRAME) {
    if (steer) { const d = steer(t, a); view += d; L.steerAim(a, d, 0); }
    const back = L.settleAim(a, id, FRAME); view -= back.up; yaw += back.side;
    if (t < secs && t >= next) { const kk = L.kickAim(a, id, rnd, k); view += kk.up; yaw -= kk.side; next += 1 / w.rate; shots++; }
    peak = Math.max(peak, view);
  }
  return { view, yaw, peak, shots, a };
}

test('gun feel: every gun has its numbers, and a reload that exists', () => {
  for (const id of L.WEAPON_IDS) {
    const f = L.FEEL[id]; assert.ok(f, `${id} has a feel`);
    assert.ok(L.RELOADS[f.reload], `${id}: reload ${f.reload}`);
    assert.equal(f.vm.length, 3);
    if (f.bloom) assert.ok(L.WEAPONS[id].spread > 0 && !L.WEAPONS[id].kind, `${id}: only guns the client spreads can bloom`);
    if (f.kick) assert.ok(f.cap >= f.kick && f.hold > 0 && f.settle > 0, `${id}: the kick has a ceiling and a way back`);
  }
  assert.equal(L.feelOf('nonsense'), L.FEEL.rifle);
});

test('gun feel: the view kicks and comes all the way back; nothing is left behind', () => {
  for (const id of L.WEAPON_IDS.filter((w) => L.FEEL[w].kick)) {
    const r = fire(id, 1.2, 2.5);
    assert.ok(r.peak > 0, `${id} kicks`);
    assert.ok(Math.abs(r.view) < 1e-9 && Math.abs(r.yaw) < 1e-9, `${id} settles back exactly (${r.view}, ${r.yaw})`);
    assert.equal(r.a.up, 0); assert.equal(r.a.side, 0); assert.equal(r.a.heat, 0); assert.equal(r.a.run, 0);
  }
  // melee weapons leave the view alone
  assert.deepEqual(L.kickAim(L.newAim(), 'machete'), { up: 0, side: 0 });
});

test('gun feel: each gun kicks in character (snappy pistola, climbing rifle, heavy escopeta)', () => {
  // the pistola: a sharp kick that is nearly gone by the next round, even fired as fast as it goes
  const pis = fire('pistol', 2.5);
  assert.ok(pis.peak < L.FEEL.pistol.kick * 1.4, `the pistola does not climb (${pis.peak})`);
  // the rifle: climbs while you hold the trigger, more in the first rounds than the last, never past its cap
  const short = fire('rifle', 0.5), long = fire('rifle', 3.2);
  assert.ok(short.peak > L.FEEL.rifle.kick * 3, 'the rifle climbs');
  assert.ok(long.peak > short.peak && long.peak <= L.FEEL.rifle.cap * 1.05, `and stops at its cap (${long.peak})`);
  assert.ok(long.peak < 0.005 * long.shots, 'a full magazine lifts the view less than the old permanent bump did');
  // the escopeta: one big shove that takes its time (still coming back a quarter second later)
  const sg = fire('escopeta', 0.01, 0.25);
  assert.ok(sg.peak > pis.peak * 2.5, 'far harder than the pistola');
  assert.ok(sg.view > sg.peak * 0.3 && sg.view < sg.peak, `still settling (${sg.view} of ${sg.peak})`);
  const ps = fire('pistol', 0.01, 0.25); assert.ok(ps.view < ps.peak * 0.12, 'where the pistola is already home');
  // zoomed in (or on a phone) the same gun kicks less, and its ceiling comes down with it
  const half = fire('francotirador', 0.01, 0, { k: 0.5 }), whole = fire('francotirador', 0.01);
  assert.ok(Math.abs(half.peak / whole.peak - 0.5) < 0.12);
  assert.ok(fire('rifle', 3.2, 0, { k: 0.35 }).peak <= L.FEEL.rifle.cap * 0.35 * 1.05);
});

test('gun feel: pulling down against the climb pays it off; the gun never hands back more than it took', () => {
  // hold the view level through a rifle burst by dragging down exactly as it rises
  const held = fire('rifle', 1, 2, { steer: (t, a) => -a.up });
  assert.ok(Math.abs(held.view) < 1e-9, `the view ends where it was held (${held.view})`);
  // drag down half as hard: it settles back to where you left it, not below
  const a = L.newAim(); let view = 0;
  for (let i = 0; i < 8; i++) view += L.kickAim(a, 'rifle', seeded(1)).up;
  const owed = a.up; L.steerAim(a, -owed * 0.5, 0); view -= owed * 0.5;
  for (let t = 0; t < 3; t += FRAME) view -= L.settleAim(a, 'rifle', FRAME).up;
  assert.ok(Math.abs(view) < 1e-9);
  // looking up, or sideways the same way it pushed, pays nothing off
  const b = L.newAim(); b.up = 0.03; b.side = 0.01; L.steerAim(b, 0.02, -0.02); assert.deepEqual([b.up, b.side], [0.03, 0.01]);
  L.steerAim(b, -0.05, 0.004); assert.equal(b.up, 0); assert.ok(Math.abs(b.side - 0.006) < 1e-12);
  const c = L.newAim(); c.side = -0.01; L.steerAim(c, 0, -0.03); assert.equal(c.side, 0);
  // with no view kick at all (reduced motion, a finger steering) the gun still warms up
  const d = L.newAim(); assert.deepEqual(L.kickAim(d, 'rifle', seeded(1), 0), { up: 0, side: 0 }); assert.ok(d.heat > 0 && d.up === 0);
});

test('gun feel: the first round is tighter than the old fixed spread, a held trigger is wider, and it cools', () => {
  for (const id of L.WEAPON_IDS.filter((w) => L.FEEL[w].bloom)) {
    const [lo, hi] = L.FEEL[id].bloom, a = L.newAim();
    assert.ok(lo < 1 && hi > 1, `${id}: tighter first, wider held`);
    assert.equal(L.spreadMult(a, id), lo);
    for (let i = 0; i < 40; i++) L.kickAim(a, id, seeded(i));
    assert.ok(Math.abs(L.spreadMult(a, id) - hi) < 1e-9);
    assert.ok(L.reticleScale(a, id) > L.reticleScale(L.newAim(), id), 'the reticle shows it');
    for (let t = 0; t < 3; t += FRAME) L.settleAim(a, id, FRAME);
    assert.equal(L.spreadMult(a, id), lo, `${id} cools`);
  }
  // the pistola: paced shots stay tight, mashing it opens it up
  const paced = L.newAim(), mashed = L.newAim();
  for (let t = 0, next = 0; t < 3; t += FRAME) { L.settleAim(paced, 'pistol', FRAME); if (t >= next) { L.kickAim(paced, 'pistol', seeded(1)); next += 0.5; } }
  for (let t = 0, next = 0; t < 3; t += FRAME) { L.settleAim(mashed, 'pistol', FRAME); if (t >= next) { L.kickAim(mashed, 'pistol', seeded(1)); next += 0.25; } }
  assert.ok(L.spreadMult(paced, 'pistol') < 1.3, `paced ${L.spreadMult(paced, 'pistol')}`); assert.ok(L.spreadMult(mashed, 'pistol') > 1.6, `mashed ${L.spreadMult(mashed, 'pistol')}`);
  // guns the server spreads (or that have none) leave the spread alone; the reticle still pops when they fire, and widens in the air
  for (const id of ['escopeta', 'francotirador', 'cohetes', 'agujas']) assert.equal(L.spreadMult(L.newAim(), id), 1);
  assert.equal(L.reticleScale(L.newAim(), 'escopeta'), 1); assert.ok(L.reticleScale(L.newAim(), 'escopeta', { pulse: 1 }) > 1.2);
  assert.ok(L.reticleScale(L.newAim(), 'rifle', { air: true }) > L.reticleScale(L.newAim(), 'rifle'));
});

test('gun feel: the springs come home at any frame rate, and a heavy gun takes longer', () => {
  const home = (stiff, damp, dt) => { const s = { x: 0.1, v: 0 }; let t = 0; while (t < 3 && (Math.abs(s.x) > 0.002 || Math.abs(s.v) > 0.02)) { L.spring(s, 0, stiff, damp, dt); t += dt; assert.ok(Math.abs(s.x) < 0.2, 'never blows up'); } return t; };
  for (const dt of [1 / 144, 1 / 60, 1 / 30, 0.05, 0.25]) for (const id of L.WEAPON_IDS) assert.ok(home(L.FEEL[id].stiff, L.FEEL[id].damp, dt) < 2.5, `${id} at ${dt}`);
  assert.ok(home(L.FEEL.escopeta.stiff, L.FEEL.escopeta.damp, FRAME) > home(L.FEEL.pistol.stiff, L.FEEL.pistol.damp, FRAME) * 1.3, 'the escopeta is the heavier gun');
  const a = { x: 0.1, v: 0 }, b = { x: 0.1, v: 0 }; for (let i = 0; i < 30; i++) L.spring(a, 0, 200, 18, 1 / 60); for (let i = 0; i < 15; i++) L.spring(b, 0, 200, 18, 1 / 30);
  assert.ok(Math.abs(a.x - b.x) < 1e-9, 'the same half second looks the same at 30 and 60 frames a second');
});

test('gun feel: reload sounds fire once each, in order, however the frames fall; the gun leaves and comes back', () => {
  for (const [kind, cues] of Object.entries(L.RELOADS)) {
    for (const step of [0.004, 0.03, 0.2, 1]) {
      const heard = []; let p = 0;
      while (p < 1) { const to = Math.min(1, p + step); heard.push(...L.reloadCues(kind, p, to)); p = to; }
      assert.deepEqual(heard, cues.map((c) => c[1]), `${kind} at step ${step}`);
    }
    assert.equal(L.reloadPose(kind, 0).away, 0); assert.equal(L.reloadPose(kind, 1).away, 0); assert.equal(L.reloadPose(kind, 0.5).away, 1);
  }
  assert.ok(L.reloadPose('mag', 0.87).rack > 0.9 && L.reloadPose('mag', 0.5).rack === 0, 'the handle is racked near the end');
  assert.ok(L.reloadPose('mag', 0.175).jolt < -0.9 && L.reloadPose('mag', 0.595).jolt > 0.9, 'out, then in');
  // the pump is worked a moment after the round, then the gun is still again
  const c = L.FEEL.escopeta.cycle; assert.equal(L.cyclePose(c, 0.1), 0); assert.ok(L.cyclePose(c, c[1] + c[2] / 2) > 0.99); assert.equal(L.cyclePose(c, 2), 0); assert.equal(L.cyclePose(undefined, 0.3), 0);
});

// ---- the server's side
function at(n = 2, names = ['t']) {
  const m = new Match({ rnd: seeded(7) });
  for (const id of names) m.join(id, { name: id.toUpperCase(), nowMs: 0 });
  m.begin(names[0]); m.emptyWave = true; m.calm = true;
  m.wave = n - 1; m.phase = 'break'; m.phaseUntil = m.t; m.tick(0.1);
  return m;
}
const put = (m, id, x, z) => { const p = m.players.get(id); p.x = x; p.z = z; p.y = groundAt(x, z, 50); p.groundY = p.y; p.airT = 0; p.hist = []; p.corr = null; return p; };
const foe = (m, type, x, z) => { const e = m.spawn(type); e.x = x; e.z = z; e.y = groundAt(x, z, 50); e.spd = 0; e.yaw = 0; e.hist = []; e.hp = 99999; e.maxHp = 99999; e.lcool = 99; return e; };
const arm = (p, gun) => { p.w = gun; p.slots = [gun, 'pistol']; p.P = L.createPlayer(p.slots); p.tokens = 3; };
let clock = 1000;
const shootAt = (m, p, e) => { const o = { x: p.x, y: p.y + EYE, z: p.z }, c = { x: e.x - o.x, y: e.y + e.st.height * 0.5 - o.y, z: e.z - o.z }, l = Math.hypot(c.x, c.y, c.z); p.tokens = 3; m.input(p.id, { ev: [['s', o.x, o.y, o.z, c.x / l, c.y / l, c.z / l]] }, (clock += 400)); };

test('shove: a shotgun shoves what it hits, by how much of the load landed; rifles barely; La Doña a fifth; never through a wall', () => {
  const shoved = (gun, type, dist) => { const m = at(); const p = put(m, 't', 0, 30); arm(p, gun); const e = foe(m, type, 0, 30 - dist); const z0 = e.z; shootAt(m, p, e); assert.ok(e.hp < 99999, `${gun} hit the ${type}`); return { d: z0 - e.z, side: Math.abs(e.x) }; };
  const close = shoved('escopeta', 'luchador', 2);
  assert.ok(close.d > 0.6 && close.d <= L.SHOVE.escopeta + 1e-6, `point blank: ${close.d}`); assert.ok(close.side < 0.05, 'straight back');
  const far = shoved('escopeta', 'luchador', 11); assert.ok(far.d < close.d * 0.5, `at range only a few pellets land: ${far.d}`);
  assert.ok(Math.abs(shoved('rifle', 'luchador', 2).d - L.SHOVE.gun) < 1e-6, 'a rifle round is a nudge, as before');
  assert.ok(Math.abs(shoved('francotirador', 'luchador', 8).d - L.SHOVE.francotirador) < 1e-6);
  const dona = shoved('escopeta', 'gordo', 2.6); assert.ok(dona.d > 0 && dona.d <= L.SHOVE.escopeta * 0.2 + 1e-6, `La Doña barely moves: ${dona.d}`);
  assert.equal(shoved('escopeta', 'llorona', 2).d, 0, 'La Llorona is not there to shove');
  // a hammer slam next to the fort wall: thrown at the wall, stopped by it
  const f = fortRects[0], m = at(); const p = put(m, 't', f.x0 - 3.2, (f.z0 + f.z1) / 2); p.yaw = -Math.PI / 2; arm(p, 'martillo');
  const e = foe(m, 'luchador', f.x0 - 1.1, p.z + 0.01);
  m.input('t', { ev: [['m', 'w']] }, (clock += 400));
  assert.ok(e.hp < 99999, 'the slam landed');
  assert.ok(e.x < f.x0 && !insideSolid({ x: e.x, y: e.y + 0.9, z: e.z }), `still outside the fort wall (x ${e.x}, wall at ${f.x0})`);
});

test('shove: a blast throws the near ones farther than the far ones', () => {
  const m = at(); put(m, 't', 10, 30);
  const near = foe(m, 'luchador', 1, 30), far = foe(m, 'luchador', 4.5, 30);
  m.blast({ x: 0, y: near.y + 0.4, z: 30 }, L.GRENADES.radius, L.GRENADES.damage, m.players.get('t'), 'frag', 'grenade', 0.5, L.SHOVE.frag);
  const dn = near.x - 1, df = far.x - 4.5;
  assert.ok(dn > df && df > 0, `near ${dn} m, far ${df} m`);
  assert.ok(dn <= L.SHOVE.frag + 1e-6 && df >= L.SHOVE.frag * 0.4 - 1e-6);
  assert.ok(m.snapshot().ev.some((x) => x[0] === 'x'), 'and everyone sees it go off');
});

test('piñatas: bounce off the ground and say so, come off a wall the way they met it, roll to a stop, and do not pass through', () => {
  const throwIt = (x, z, yaw, pitch) => { const m = at(); const p = put(m, 't', x, z); p.yaw = yaw; p.pitch = pitch; m.input('t', { ev: [['g', p.x, p.y + EYE, p.z, 'frag']] }, (clock += 100)); assert.equal(m.nades.length, 1); return { m, p, g: m.nades[0] }; };
  // open ground: it bounces, tells the clients, then loses its pace
  let { m, g } = throwIt(0, 30, 0, 0.3);
  let heard = 0, rose = false;
  for (let k = 0; k < 64; k++) { const vy = g.vy; m.tick(0.025); rose = rose || (vy < -3 && g.vy > 1); heard += m.snapshot().ev.filter((e) => e[0] === 'bn' && e[1] === g.id && e[2] > 0 && e[2] <= 1).length; }
  assert.ok(rose && heard >= 1, `bounced ${rose}, heard ${heard}`);
  assert.ok(Math.hypot(g.vx, g.vz) < 2 && g.vy === 0, `it is rolling to a stop (${Math.hypot(g.vx, g.vz)})`);
  assert.ok(Math.hypot(g.x, g.z - 30) > 13 && Math.hypot(g.x, g.z - 30) < 18, `about as far as it always went (${Math.hypot(g.x, g.z - 30)})`);
  // the east canyon wall at an angle: it comes off the wall (x turns round) and carries on along it (z keeps going)
  ({ m, g } = throwIt(BOUNDS.x1 - 5, 30, -Math.PI / 2 - 0.6, 0.25));
  assert.ok(g.vx > 0 && g.vz > 0, 'thrown east and a little south');
  let turned = false; for (let k = 0; k < 10 && !turned; k++) { m.tick(0.1); turned = g.vx < 0; }
  assert.ok(turned, 'came off the wall'); assert.ok(g.vz > 0, 'and kept going along it'); assert.ok(g.x < BOUNDS.x1, 'inside the canyon');
  // square at the fort wall between its doors, below its top: it stays outside (it used to slip through the half-metre wall)
  const f = fortRects[0], mid = (f.x0 + f.x1) / 2, south = f.z1 < 0;
  ({ m, g } = throwIt(mid, south ? f.z1 + 7 : f.z0 - 7, south ? 0 : Math.PI, 0.1));
  for (let k = 0; k < 16 && m.nades.length; k++) { m.tick(0.1); assert.ok(south ? g.z > f.z1 - 0.01 : g.z < f.z0 + 0.01, `outside the fort wall (z ${g.z})`); assert.ok(!insideSolid(g), 'never inside anything'); }
});

test('reloadPose & attackPose: multi-stage articulated channels return cleanly to rest', () => {
  for (const [kind, id, check] of [
    ['mag', 'rifle', (m) => m.magOut > 0.5 && m.handActive > 0.5],
    ['shells', 'escopeta', (m) => m.shellIn > 0.5 && m.handActive > 0.5],
    ['shells', 'escopetita', (m) => m.shellIn > 0.5 && m.ventOpen > 0.5],
    ['cell', 'chispas', (m) => m.ventOpen > 0.5 && m.magOut > 0.5],
    ['tube', 'cohetes', (m) => m.magOut > 0.5 && m.handActive > 0.5],
    ['cool', 'torreta', (m) => m.ventOpen > 0.5],
  ]) {
    const start = L.reloadPose(kind, 0, id), end = L.reloadPose(kind, 1, id);
    for (const k of ['away', 'jolt', 'rack', 'magOut', 'shellIn', 'ventOpen', 'handActive']) {
      assert.ok(Math.abs(start[k]) < 1e-6, `${kind} (${id}) p=0 ${k}`);
      assert.ok(Math.abs(end[k]) < 1e-6, `${kind} (${id}) p=1 ${k}`);
    }
    const mid = L.reloadPose(kind, 0.45, id);
    assert.ok(mid.away > 0.3 && check(mid), `${kind} (${id}) animates distinct stage channels mid-reload`);
  }
  for (const kind of Object.keys(L.ATTACKS)) {
    const start = L.attackPose(kind, 0), end = L.attackPose(kind, 1);
    for (const k of ['x', 'y', 'z', 'rx', 'ry', 'rz', 'trail', 'crush']) {
      assert.ok(Math.abs(start[k]) < 1e-6, `${kind} p=0 ${k}`);
      assert.ok(Math.abs(end[k]) < 1e-6, `${kind} p=1 ${k}`);
    }
    const strike = L.attackPose(kind, 0.35);
    assert.ok(Math.abs(strike.rx) + Math.abs(strike.ry) + Math.abs(strike.rz) > 0.2, `${kind} swings visibly mid-attack`);
    assert.ok(strike.trail > 0 || strike.crush > 0, `${kind} emits slash trail or crush curve`);
    const poised = L.attackPose(kind, 0, { lunge: 1 });
    assert.ok(Math.abs(poised.rx) + Math.abs(poised.rz) > 0.4, `${kind} holds windup pose on lunge`);
  }
});
