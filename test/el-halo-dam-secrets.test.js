// La Presa's secrets: the cracked slab on El Paso Alto, the passage and the crest, the bunker's code, the engineer's key,
// the floodgates, and LA ABUELA.
import assert from 'node:assert/strict';
import test from 'node:test';
import { Match } from '../server/elhalo/match.js';
import { SECRET, VOIDS, CREST, CRACK, KEYPAD, KEY_SPOT, LEVER, MINIGUN, BUNKER_CODE, FLOOD, DAM, groundAt, stepBody, pointInPoly, floodLevel } from '../server/elhalo/map.js';

function setup(ids = ['a']) {
  const m = new Match({ emptyWave: true, calm: true });
  for (const id of ids) m.join(id, { name: id.toUpperCase(), nowMs: 0 });
  m.begin(ids[0]); m.phase = 'wave'; m.wave = 3; m.phaseUntil = m.t + 600;
  return m;
}
function put(m, id, x, z, y = groundAt(x, z, 50)) {
  const p = m.players.get(id);
  Object.assign(p, { x, y, z, groundY: y, state: 'alive' }); p.P.health = 100; p.P.dead = false;
  return p;
}
const press = (m, p) => { p.act = true; p.actWas = false; m.action(p, 0.1); p.act = false; m.action(p, 0.1); };
// walk a body toward each point in turn; where it ended up, and the floor under it
function walk(pts, from, feet) {
  const b = { ...from }; let y = feet;
  for (const [tx, tz] of pts) for (let i = 0; i < 2000; i++) {
    const dx = tx - b.x, dz = tz - b.z, d = Math.hypot(dx, dz); if (d < 0.3) break;
    const px = b.x, pz = b.z; stepBody(b, dx / d * Math.min(0.15, d), dz / d * Math.min(0.15, d), 0.4, y, 1.8); y = groundAt(b.x, b.z, y);
    if (Math.hypot(b.x - px, b.z - pz) < 0.01) break;
  }
  return { ...b, y };
}

test('the cracked slab: shut, the passage is rock; a grenade against it opens the way up through the dam onto the crest', () => {
  const m = setup();
  assert.equal(SECRET.crack, false, 'a new match starts with everything shut');
  const path = VOIDS[0].nodes.map(([x, z]) => [x, z]);
  const shut = walk(path.slice(1), { x: -33.5, z: -4 }, groundAt(-33.5, -4, 50));
  assert.ok(pointInPoly(shut.x, shut.z), 'the rock stops you');
  m.blast({ x: CRACK.x + 0.6, y: CRACK.y + 0.3, z: CRACK.z }, 4, 10, m.players.get('a'), 'frag');
  assert.equal(SECRET.crack, true, 'the slab gives');
  const up = walk(path.slice(1), { x: -33.5, z: -4 }, groundAt(-33.5, -4, 50));
  assert.ok(up.y > CREST.y - 0.5, `the stair comes out on the crest (y ${up.y.toFixed(2)})`);
  // all over the crest, and never off it into the canyon below
  let at = walk([[MINIGUN.sx, MINIGUN.sz]], up, up.y);
  for (let k = 0; k < 120; k++) {
    const a = Math.sin(k * 12.9898) * 0.5, r = CREST.r0 - 1 + ((k * 7) % 9);
    at = walk([[DAM.cx + r * Math.sin(a), DAM.cz - r * Math.cos(a)]], at, at.y);
    assert.ok(!pointInPoly(at.x, at.z), `still up on the dam after walk ${k}`);
  }
});

test('the bunker: the dam year backwards opens it, its rack has guns, and the key it holds opens the floodgates', () => {
  const m = setup(['a', 'b', 'c']);
  const p = put(m, 'a', KEYPAD.x, KEYPAD.z);
  m.action(p, 0.1);
  assert.equal(p.prompt?.k, 'code', 'the keypad asks for the code');
  m.tryCode(p, '1962');
  assert.equal(SECRET.bunker, false, 'the year forwards is not it');
  m.t += 1.1; m.tryCode(p, BUNKER_CODE);
  assert.equal(SECRET.bunker, true);
  assert.ok(m.pickups.filter((k) => k.bunker && k.kind === 'weapon').length >= 3, 'guns on the bunker rack');
  put(m, 'a', KEY_SPOT.x - 0.4, KEY_SPOT.z, KEY_SPOT.y); press(m, p);
  assert.equal(SECRET.key, true, 'the engineer\'s key');
  // the lever: the horde on the floor drowns, and so does a player down there (carried to the far end first);
  // the owl overhead and whoever is up on El Paso Alto ride it out
  const low = m.spawn('luchador'); Object.assign(low, { x: 4, z: -10, y: groundAt(4, -10, 50), spd: 0 });
  const owl = m.spawn('lechuza'); Object.assign(owl, { x: 6, z: -12, y: groundAt(6, -12, 50) + 6 });
  const high = m.spawn('luchador'); Object.assign(high, { x: -31, z: 2, y: groundAt(-31, 2, 50), spd: 0 });
  const wet = put(m, 'b', 2, -20), dry = put(m, 'c', -32, -2);
  assert.ok(wet.y < floodLevel(wet.z) && dry.y > floodLevel(dry.z), 'one below the water line, one above');
  put(m, 'a', LEVER.x, LEVER.z + 0.6, LEVER.y); press(m, p);
  assert.ok(SECRET.flood > 0, 'the gates open');
  for (let i = 0; i < 120; i++) { m.tick(0.1); for (const e of [low, high]) { e.x = e === low ? 4 : -31; e.z = e === low ? -10 : 2; } }
  assert.equal(low.dead, true, 'the luchador on the floor is washed away');
  assert.equal(owl.dead, false, 'the owl flies over it');
  assert.equal(high.dead, false, 'El Paso Alto is high ground');
  assert.equal(wet.state, 'downed', 'a player on the floor drowns');
  assert.ok(wet.z > FLOOD.end - 1, `carried to the far end (z ${wet.z.toFixed(1)})`);
  assert.equal(dry.state, 'alive', 'the one on high ground is fine');
  put(m, 'a', LEVER.x, LEVER.z + 0.6, LEVER.y); m.action(p, 0.1);
  assert.equal(p.prompt?.label, 'PRESA VACÍA', 'once a match');
});

test('LA ABUELA: mount it for the jeep turret\'s gun, stay put, and get off where you stood', () => {
  const m = setup();
  SECRET.crack = true;
  const p = put(m, 'a', MINIGUN.sx, MINIGUN.sz, MINIGUN.y);
  press(m, p);
  assert.equal(p.seat, 'm'); assert.equal(p.w, 'torreta');
  m.tick(0.1);
  assert.ok(Math.hypot(p.x - MINIGUN.sx, p.z - MINIGUN.sz) < 1e-6, 'pinned behind the gun');
  press(m, p);
  assert.equal(p.seat, null); assert.notEqual(p.w, 'torreta');
  m.countdown();
  assert.equal(SECRET.crack, false, 'the next match starts shut again');
});
