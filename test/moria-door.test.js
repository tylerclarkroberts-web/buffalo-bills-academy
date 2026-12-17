import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeMaze } from '../server/engine/maze.js';
import { shiftMaze } from '../server/engine/mine-tiers.js';
import { trainingMaze } from '../server/engine/training-shaft.js';
import { WALK_SPEED } from '../server/engine/mine-movement.js';
import {
  placeMoriaDoor, walkSeconds, isMellon, wrongLine, MORIA_WRONG, CHAMBER, RADIUS, chamberBlocked, chamberExit,
  skeletonInReach, skeletonAimed, createAmbush, knockSkeleton, stepAmbush, swingAtGoblins, ambushLine,
  AMBUSH_AT, DRUMS, GOBLINS, OVERWHELM_S, DEATH,
} from '../client/src/mines/moria.js';

test('the Doors of Durin open to "Mellon", however you say it, and nothing else', () => {
  for (const w of ['Mellon', 'mellon', 'MELLON', '  mElLoN ', '"Mellon"', 'mellon!', '“Mellon.”', 'ｍｅｌｌｏｎ']) assert.equal(isMellon(w), true, w);
  for (const w of ['', '   ', 'melon', 'mellon friend', 'friend', 'mel lon', 'mellons', 'open sesame', null, undefined, 42]) assert.equal(isMellon(w), false, String(w));
  assert.equal(wrongLine(1), MORIA_WRONG[0]);
  assert.equal(wrongLine(MORIA_WRONG.length + 1), MORIA_WRONG[0]);
});

test('the Doors sit on plain rock 10-20 seconds into a Shaft 7 tunnel, the same place every time for a maze', () => {
  let onTarget = 0, total = 0;
  for (let s = 1; s <= 240; s++) {
    const maze = s % 3 ? shiftMaze({ seed: s * 7919, cells: 5 + (s % 4), tier: s % 6 }) : makeMaze(s * 131);
    const at = placeMoriaDoor(maze);
    assert.ok(at, 'every shaft gets a door ' + s);
    total++;
    assert.equal(maze.grid[at.y][at.x], 0, 'stands on a tunnel tile');
    assert.equal(maze.grid[at.y + at.dy][at.x + at.dx], 1, 'carved into plain rock, never rubble or open tunnel');
    assert.equal(Math.abs(at.dx) + Math.abs(at.dy), 1);
    assert.equal(at.steps, maze.dist[at.y][at.x]);
    assert.ok(Math.abs(at.seconds - walkSeconds(at.steps)) < 0.06);
    if (at.seconds >= 10 && at.seconds <= 20) onTarget++;
    assert.deepEqual(placeMoriaDoor(maze), at, 'deterministic');
  }
  assert.equal(onTarget, total, 'every door is 10-20 seconds of walking from the lift');
  assert.equal(walkSeconds(WALK_SPEED / 2.2), 1);
  assert.equal(placeMoriaDoor(trainingMaze(1)), null, 'not in a new miner\'s training tunnel');
  assert.equal(placeMoriaDoor(null), null);
});

test('the Chamber of Mazarbul: walls, pillars, the tomb, the well and the way out', () => {
  const C = CHAMBER;
  assert.equal(chamberBlocked(C.spawn.x, C.spawn.z), false, 'you arrive on open floor');
  assert.equal(chamberBlocked(0, 0), false);
  assert.equal(chamberBlocked(C.halfW, 0), true, 'east wall');
  assert.equal(chamberBlocked(-C.halfW + RADIUS * 0.5, 0), true, 'west wall');
  assert.equal(chamberBlocked(0, C.zMin + 0.1), true, 'back wall');
  for (const p of C.pillars) assert.equal(chamberBlocked(p.x, p.z), true, 'pillar');
  assert.equal(chamberBlocked(C.tomb.x, C.tomb.z), true, 'the tomb');
  assert.equal(chamberBlocked(C.tomb.x + C.tomb.halfW + RADIUS - 0.05, C.tomb.z), true, 'tomb edge');
  assert.equal(chamberBlocked(C.well.x, C.well.z), true, 'the well');
  assert.equal(chamberBlocked(C.skeleton.x, C.skeleton.z + 0.6), true, 'his legs are in the way');
  assert.equal(chamberBlocked(C.skeleton.x, C.skeleton.z + 0.6, { skeleton: false }), false, 'until he goes down the well');
  // the Doors: a gap in the south wall while they stand open, solid once they slam
  assert.equal(chamberBlocked(0, C.zMax - 0.1, { doorOpen: true }), false);
  assert.equal(chamberBlocked(0, C.zMax - 0.1, { doorOpen: false }), true);
  assert.equal(chamberBlocked(3, C.zMax - 0.1, { doorOpen: true }), true, 'only the doorway, not the whole wall');
  assert.equal(chamberExit(0, C.zMax), true);
  assert.equal(chamberExit(0, C.zMax - 1), false);
  assert.equal(chamberExit(3, C.zMax), false);
  // and you can reach the skeleton: a clear walk from the Doors to within swinging distance of him
  const stand = { x: C.skeleton.x + 0.6, z: C.skeleton.z + 1.2 };
  assert.equal(chamberBlocked(stand.x, stand.z), false);
  const yaw = Math.atan2(-(C.skeleton.x - stand.x), -(C.skeleton.z - stand.z));
  assert.equal(skeletonInReach(stand.x, stand.z, yaw), true);
  assert.equal(skeletonAimed(stand.x, stand.z, yaw), true);
  assert.equal(skeletonInReach(stand.x, stand.z, yaw + Math.PI), false, 'not with your back to him');
  assert.equal(skeletonInReach(C.spawn.x, C.spawn.z, 0), false, 'not from the door');
});

test('the skeleton goes down the well once, and then the drums, the goblins, and a cutscene death', () => {
  const a = createAmbush(7), log = [];
  const run = (secs, px = 0, pz = 0) => { for (let t = 0; t < secs; t += 0.05) { stepAmbush(a, 0.05, px, pz); log.push(...a.events.splice(0)); } };
  run(3);
  assert.equal(a.phase, 'calm', 'nothing happens until somebody knocks him in');
  assert.deepEqual(log, []);
  assert.equal(swingAtGoblins(a, 0, 0, 0), 0);
  assert.equal(knockSkeleton(a), true);
  assert.equal(knockSkeleton(a), false, 'only once');
  log.push(...a.events.splice(0));
  run(AMBUSH_AT.splash + 0.1, 0, 6);
  assert.deepEqual(log.slice(0, 3), ['clatter', 'bucket', 'splash']);
  assert.equal(a.phase, 'echo');
  assert.equal(a.goblins.length, 0, 'the long silence: nobody yet');
  run(AMBUSH_AT.drums - AMBUSH_AT.splash + DRUMS[3] + 0.35, 0, 6);
  assert.equal(a.phase, 'drums');
  assert.ok(log.includes('doors-slam'));
  assert.equal(log.filter((e) => e === 'drum').length, 4, 'BOOM … BOOM … BOOM-BOOM');
  assert.equal(ambushLine(a), 'DRUMS IN THE DEEP.');
  run(AMBUSH_AT.swarm - a.t + 0.05, 0, 6);
  assert.equal(a.phase, 'swarm');
  run(GOBLINS * 0.16 + 0.2, 0, 6);
  assert.equal(a.goblins.length, GOBLINS, 'a swarm of them');
  assert.ok(log.includes('shriek'));
  for (const g of a.goblins) { assert.ok(Math.abs(g.x) <= CHAMBER.halfW && g.z >= CHAMBER.zMin && g.z <= CHAMBER.zMax); }
  // the pick can knock a couple back, which buys you a moment and no more
  const near = a.goblins[0]; near.x = 0; near.z = 5; near.knocked = 0;
  const hit = swingAtGoblins(a, 0, 6, 0);
  assert.ok(hit >= 1 && near.knocked > 0);
  const kz = near.z; stepAmbush(a, 0.1, 0, 6); assert.ok(near.z < kz, 'knocked back, away from you');
  run(OVERWHELM_S + 1, 0, 6);
  assert.equal(a.phase, 'dead');
  assert.equal(a.hp, 0);
  assert.ok(log.includes('hit'));
  assert.equal(log.filter((e) => e === 'dead').length, 1);
  const t = a.t; run(2); assert.equal(a.t, t, 'the dead stay dead');
});

test('even standing perfectly still in a corner, the goblins get you before the failsafe', () => {
  const a = createAmbush(3); knockSkeleton(a);
  let t = 0; while (a.phase !== 'dead' && t < 40) { stepAmbush(a, 0.05, 6.4, 8.4); t += 0.05; }
  assert.equal(a.phase, 'dead');
  assert.ok(a.deadAt < AMBUSH_AT.swarm + OVERWHELM_S, 'they overwhelm you on their own');
  assert.match(DEATH.title, /FOOL OF A TOOK/);
  assert.match(DEATH.small, /money/);
});

test('the Doors only get built into Shaft 7', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../client/src/mines/scene.js', import.meta.url), 'utf8');
  assert.match(src, /const moriaAt = !depth \? placeMoriaDoor\(maze\) : null;/);
  const moria = fs.readFileSync(new URL('../client/src/mines/moria.js', import.meta.url), 'utf8') + fs.readFileSync(new URL('../client/src/mines/MoriaChamber.jsx', import.meta.url), 'utf8') + fs.readFileSync(new URL('../client/src/mines/moriaChamber.js', import.meta.url), 'utf8');
  assert.doesNotMatch(moria, /\bapi\(|fetch\(|\/mines\//, 'nothing behind the Doors talks to the server');
});
