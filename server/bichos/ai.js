// The CPU: tries a few hundred shots in its head (the real sim, dry: it stops at the first bang and never carves),
// scores each by the damage it would do to the other teams minus its own, then plays the best one with a bit of
// human wobble. Its output is just a list of inputs, like a person's turn, so replays and the server treat it the same.
import { World, clone, R } from './sim.js';
import { WEAPON_BY_ID } from './weapons.js';

export const LEVELS = { facil: { ang: 9, pow: 14 }, normal: { ang: 4, pow: 7 }, chingon: { ang: 1.5, pow: 2.5 } };
const SPLIT = { pinata: 1.7, platano: 2.6 };

function score(s, me, boom, w) {
  if (!boom) return -1;
  let sc = 0, near = 1e9;
  for (const b of s.bugs) {
    if (b.alive && b.st !== 'gone' && b.team !== me.team) near = Math.min(near, Math.sqrt((b.x - boom.x) ** 2 + (b.y - boom.y) ** 2));
    if (!b.alive || b.st === 'gone') continue;
    const dx = b.x - boom.x, dy = b.y - boom.y, d = Math.sqrt(dx * dx + dy * dy), reach = boom.r + R;
    if (d >= reach) continue;
    const k = 1 - d / reach, dmg = Math.round(boom.dmg * Math.min(1, k * 1.3)) * (SPLIT[w] || 1);
    const nearWater = b.y > s.water - 70 ? 12 * k : 0;
    if (b.team === me.team) sc -= (b.id === me.id ? 2.2 : 1.5) * (dmg + nearWater + (dmg >= b.hp ? 40 : 0));
    else sc += dmg + nearWater + (dmg >= b.hp ? 35 : 0);
  }
  return sc === 0 ? -Math.min(0.99, near / 3000) : sc; // nothing in reach: at least land it close
}

function tryShot(m, P, e) {
  // a light copy: the shooter and the ammo can change, nothing else does in a dry shot
  const s = { ...P, objs: [], bugs: P.bugs.map((b) => (b.id === P.bug ? { ...b } : b)), teams: P.teams.map((t) => ({ ...t, ammo: { ...t.ammo } })) };
  const w = new World(m, s, { dry: 'shot' });
  w.input(e);
  for (const o of s.objs) if (o.by === undefined) o.by = 0;
  const end = s.frame + 700;
  while (!w.halt && s.frame < end && s.objs.length) { w.tick(); s.frame++; s.objs = s.objs.filter((o) => !o.dead); }
  return { s: P, boom: w.booms[0] || null };
}

/** Events for the active (CPU) bug's turn. */
export function planTurn(m, state, { level = 'normal', rnd = Math.random, walk = true } = {}) {
  const lv = LEVELS[level] || LEVELS.normal;
  const me0 = state.bugs.find((b) => b.id === state.bug);
  const team = state.teams[state.team];
  const has = (id) => team.ammo[id] !== 0;
  // where to shoot from: here, or a short walk either way
  const spots = [{ walk: [], P: clone(state) }];
  for (const [d, n] of walk ? [[-1, 90], [1, 90]] : []) {
    const P = clone(state), w = new World(m, P, { dry: true });
    w.runTurn([{ f: 0, k: 'mv', d }, { f: n, k: 'mv', d: 0 }], { until: n + 4 });
    const b = P.bugs.find((x) => x.id === P.bug);
    if (!w.halt && P.phase === 'aim' && b.st === 'ground' && !b.hurt && b.alive) spots.push({ walk: [{ f: 0, k: 'mv', d }, { f: n, k: 'mv', d: 0 }], P });
  }
  let best = { sc: -1, e: null, spot: spots[0] };
  const consider = (spot, e, w) => {
    const r = tryShot(m, spot.P, e); const sc = score(spot.P, spot.P.bugs.find((b) => b.id === spot.P.bug), r.boom, w);
    const sup = (w === 'santa' || w === 'platano') ? 25 : 0; // save the big stuff for a big moment
    if (sc - sup > best.sc) best = { sc: sc - sup, e, spot };
  };
  for (const spot of spots) {
    const f = spot.P.frame, me = spot.P.bugs.find((b) => b.id === spot.P.bug);
    for (const face of [1, -1]) {
      for (let a = -10; a <= 85; a += 5) for (let p = 40; p <= 100; p += 6) consider(spot, { f, k: 'fire', w: 'bugzooka', a, p, face }, 'bugzooka');
      for (const w of ['granada', 'pinata', 'platano', 'santa']) {
        if (!has(w)) continue;
        for (let a = -20; a <= 80; a += 10) for (let p = 30; p <= 100; p += 10) consider(spot, { f, k: 'fire', w, a, p, face, fu: 3 }, w);
      }
      for (let a = -45; a <= 45; a += 3) consider(spot, { f, k: 'fire', w: 'escopeta', a, face }, 'escopeta');
    }
    const foes = spot.P.bugs.filter((b) => b.alive && b.st !== 'gone' && b.team !== me.team);
    if (has('chancla')) for (const q of foes) if (Math.abs(q.x - me.x) < 22 && Math.abs(q.y - me.y) < 16) {
      const face = q.x >= me.x ? 1 : -1; const sc = 30 + (q.y > spot.P.water - 90 ? 40 : 10) + (q.hp <= 30 ? 35 : 0);
      if (sc > best.sc) best = { sc, e: { f, k: 'fire', w: 'chancla', a: 35, face }, spot };
    }
    if (has('mosquitos')) for (const q of foes) consider(spot, { f, k: 'fire', w: 'mosquitos', tx: Math.round(q.x), face: q.x >= me.x ? 1 : -1 }, 'mosquitos');
  }
  const ev = [...best.spot.walk];
  let f = best.spot.P.frame + 45;
  if (!best.e) { ev.push({ f, k: 'fire', w: 'pasar' }); return ev; }
  const e = { ...best.e };
  const wob = (v) => (rnd() * 2 - 1) * v;
  if (e.a !== undefined && e.w !== 'chancla') e.a = Math.max(-90, Math.min(90, Math.round(e.a + wob(lv.ang))));
  if (e.p !== undefined) e.p = Math.max(10, Math.min(100, Math.round(e.p + wob(lv.pow))));
  ev.push({ f, k: 'w', w: e.w });
  if (e.a !== undefined) ev.push({ f: f + 10, k: 'aim', a: e.a, face: e.face });
  f += 50;
  if (WEAPON_BY_ID[e.w].charge) { ev.push({ f, k: 'chg' }); f += Math.round((e.p || 100) * 0.6); }
  e.f = f; ev.push(e);
  if (e.w === 'escopeta') ev.push({ ...e, f: f + 50 });
  ev.push({ f: f + (e.w === 'escopeta' ? 120 : 70), k: 'end' });
  return ev;
}
