import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeMaze } from '../server/engine/maze.js';
import { shiftMaze } from '../server/engine/mine-tiers.js';
import { trainingMaze } from '../server/engine/training-shaft.js';
import { WALK_SPEED } from '../server/engine/mine-movement.js';
import {
  placeMoriaDoor, walkSeconds, isMellon, matchesMellonInput, isTouchMoriaEnv, CHAMBER, RADIUS, chamberBlocked, chamberExit,
  doorReveal, MORIA_FADE, hearsWord, MORIA_HEAR, createMellonListener, resetMellon, hearLetter, MELLON_IDLE_MS,
  skeletonInReach, skeletonAimed, createAmbush, knockSkeleton, stepAmbush, swingAtGoblins, ambushLine,
  AMBUSH_AT, DRUMS, GOBLINS, OVERWHELM_S, DEATH, BUG_AT, goblinLift,
} from '../client/src/mines/moria.js';

test('the Doors of Durin open to "Mellon", however you say it, and nothing else', () => {
  for (const w of ['Mellon', 'mellon', 'MELLON', '  mElLoN ', '"Mellon"', 'mellon!', '“Mellon.”', 'ｍｅｌｌｏｎ']) assert.equal(isMellon(w), true, w);
  for (const w of ['', '   ', 'melon', 'mellon friend', 'friend', 'mel lon', 'mellons', 'open sesame', null, undefined, 42]) assert.equal(isMellon(w), false, String(w));


});

test('mobile input matching handles swipe-typing, capitals, punctuation, and rolling words', () => {
  for (const w of ['mellon', 'Mellon', 'Mellon ', 'mellon ', 'MELLON!', '"mellon"', 'friend mellon', 'friend mellon ', 'friendmElLoN', 'ｍｅｌｌｏｎ ']) {
    assert.equal(matchesMellonInput(w), true, w);
  }
  for (const w of ['', '   ', 'melon', 'melon ', 'mel lon', 'mellons', 'mellon friend', 'friend', null, undefined, 42]) {
    assert.equal(matchesMellonInput(w), false, String(w));
  }
});

test('touch/coarse-pointer detection includes iPhone Duo folded & unfolded while excluding desktop', () => {
  const mkWin = (matches) => ({ matchMedia: (q) => ({ matches: !!matches[q] }) });
  // iPhone / iPhone Duo folded (466x678) and unfolded (951x669 / 669x951): coarse pointer regardless of width
  assert.equal(isTouchMoriaEnv(mkWin({ '(pointer: coarse)': true, '(hover: none)': true }), { maxTouchPoints: 5 }), true);
  // Touch device where only hover:none + maxTouchPoints is reported
  assert.equal(isTouchMoriaEnv(mkWin({ '(pointer: coarse)': false, '(hover: none)': true }), { maxTouchPoints: 5 }), true);
  // Desktop mouse/keyboard (even on narrow window): fine pointer, hover: hover
  assert.equal(isTouchMoriaEnv(mkWin({ '(pointer: coarse)': false, '(hover: none)': false }), { maxTouchPoints: 0 }), false);
  // Desktop touchscreen laptop with mouse (fine pointer + hover: hover): still desktop
  assert.equal(isTouchMoriaEnv(mkWin({ '(pointer: coarse)': false, '(hover: none)': false }), { maxTouchPoints: 10 }), false);
  assert.equal(isTouchMoriaEnv(null, null), false);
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

test('the closed Doors fade in as you come close and fade away as you leave', () => {
  assert.equal(doorReveal(12), 0);
  assert.equal(doorReveal(MORIA_FADE.gone), 0);
  assert.equal(doorReveal(MORIA_FADE.gone + 0.01), 0);
  assert.equal(doorReveal(MORIA_FADE.full), 1);
  assert.equal(doorReveal(1.1), 1); // standing on the tunnel tile in front of them
  assert.equal(doorReveal(Infinity), 0);
  assert.equal(doorReveal(NaN), 0);
  // walking in: never goes down
  let prev = 0;
  for (let d = 8; d >= 0.5; d -= 0.1) { const v = doorReveal(d); assert.ok(v >= prev - 1e-12, 'reveal dipped at ' + d); assert.ok(v >= 0 && v <= 1); prev = v; }
  // walking away retraces the same curve back to 0
  let last = 1;
  for (let d = 0.5; d <= 8; d += 0.1) { const v = doorReveal(d); assert.ok(v <= last + 1e-12, 'reveal rose at ' + d); last = v; }
  assert.equal(last, 0);
  const mid = doorReveal((MORIA_FADE.full + MORIA_FADE.gone) / 2);
  assert.ok(mid > 0.4 && mid < 0.6, 'halfway is half faded: ' + mid);
  // they hear typing only when close
  assert.equal(hearsWord(1.1), true);
  assert.equal(hearsWord(MORIA_HEAR), true);
  assert.equal(hearsWord(MORIA_HEAR + 0.1), false);
  assert.ok(doorReveal(MORIA_HEAR) > 0.5, 'they are well out of the rock when they start listening');
});

test('typing mellon straight on the keyboard, case-insensitive, after stray keys; forgotten after a pause or walking away', () => {
  const type = (l, str, t0 = 0, gap = 150) => { let hit = false, t = t0; for (const ch of str) { hit = hearLetter(l, ch, t) || hit; t += gap; } return hit; };
  let l = createMellonListener();
  assert.equal(type(l, 'mellon'), true);
  l = createMellonListener();
  assert.equal(type(l, 'mElLoN'), true);
  l = createMellonListener();
  assert.equal(type(l, 'MELLON'), true);
  l = createMellonListener();
  assert.equal(type(l, 'xqwmellon'), true, 'stray keys before the word do not matter');
  l = createMellonListener();
  assert.equal(type(l, 'melon'), false);
  assert.equal(type(l, 'friend', 2000), false);
  // keys that are not letters (Shift, arrows, Space) are ignored and do not break the word
  l = createMellonListener();
  let t = 0, hit = false;
  for (const k of ['m', 'Shift', 'e', 'ArrowLeft', 'l', ' ', 'l', 'o', 'Enter', 'n']) { hit = hearLetter(l, k, t) || hit; t += 120; }
  assert.equal(hit, true);
  // a pause longer than the idle time forgets what came before
  l = createMellonListener();
  assert.equal(type(l, 'mel'), false);
  assert.equal(hearLetter(l, 'l', 3 * 150 + MELLON_IDLE_MS + 1), false);
  assert.equal(type(l, 'on', 3 * 150 + MELLON_IDLE_MS + 200), false, 'mel ... lon is not mellon');
  assert.equal(type(l, 'mel', 9000), false);
  assert.equal(type(l, 'lon', 9500), true, 'after the pause a fresh mellon still works');
  // walking away clears it
  l = createMellonListener();
  assert.equal(type(l, 'mell'), false);
  resetMellon(l);
  assert.equal(type(l, 'on', 700), false);
  assert.equal(type(l, 'mellon', 1200), true);
});

test('your bug fights the goblins, is overpowered, and is dragged down the well before you fall', () => {
  const a = createAmbush(3, { bug: { name: 'Pip' } });
  assert.equal(a.bug.state, 'with-you');
  knockSkeleton(a);
  const seen = [];
  let takenAt = null;
  for (let i = 0; i < 60 * 60 && a.phase !== 'dead'; i++) {
    stepAmbush(a, 1 / 60, 0, 2);
    for (const e of a.events) if (e.startsWith('bug-')) seen.push(e);
    a.events.length = 0;
    if (a.bug.state === 'gone' && takenAt == null) takenAt = a.t;
  }
  for (const e of ['bug-fight', 'bug-overpowered', 'bug-drag', 'bug-well', 'bug-taken']) assert.ok(seen.includes(e), e + ' happened: ' + seen.join(','));
  assert.ok(seen.indexOf('bug-fight') < seen.indexOf('bug-overpowered') && seen.indexOf('bug-overpowered') < seen.indexOf('bug-drag') && seen.indexOf('bug-drag') < seen.indexOf('bug-taken'));
  assert.ok(a.bug.scrapped >= 1, 'your bug sent goblins flying while it fought');
  assert.equal(a.bug.state, 'gone');
  assert.equal(a.bug.taken, true);
  assert.equal(a.phase, 'dead');
  assert.ok(takenAt < a.deadAt, 'the bug is down the well before you are overpowered');
  assert.equal(a.goblins.length, GOBLINS, 'no goblin died');
  assert.match(DEATH.smallBug('Pip'), /dragged Pip down the well/);
  assert.doesNotMatch(DEATH.small, /took nothing/);
});

test('without a bug the battle skips the bug beat and you are still quickly overpowered', () => {
  const a = createAmbush(3);
  assert.equal(a.bug, null);
  knockSkeleton(a);
  const seen = [];
  for (let i = 0; i < 60 * 60 && a.phase !== 'dead'; i++) { stepAmbush(a, 1 / 60, 0, 2); for (const e of a.events) seen.push(e); a.events.length = 0; }
  assert.equal(a.phase, 'dead');
  assert.ok(!seen.some((e) => e.startsWith('bug-')));
  assert.ok(a.deadAt - AMBUSH_AT.swarm <= OVERWHELM_S);
});

test('pickaxe hits send goblins flying back, they get up and come again, and none of them ever dies', () => {
  const a = createAmbush(5);
  knockSkeleton(a);
  while (a.phase !== 'swarm') stepAmbush(a, 1 / 60, 0, 7);
  for (let i = 0; i < 60 * 4 && !a.goblins.some((g) => Math.hypot(g.x, g.z - 7) < 2.2); i++) stepAmbush(a, 1 / 60, 0, 7); // let them come close
  assert.equal(a.phase, 'swarm', 'still standing when they arrive');
  const before = a.goblins.map((g) => ({ id: g.id, x: g.x, z: g.z }));
  // face the nearest goblin
  const near = a.goblins.reduce((m, g) => Math.hypot(g.x - 0, g.z - 7) < Math.hypot(m.x - 0, m.z - 7) ? g : m);
  const yaw = Math.atan2(-(near.x - 0), -(near.z - 7));
  const n = swingAtGoblins(a, 0, 7, yaw);
  assert.ok(n >= 1, 'landed a hit');
  const flung = a.goblins.filter((g) => g.flung);
  assert.ok(flung.length >= 1);
  const id = flung[0].id;
  const d0 = Math.hypot(flung[0].x - 0, flung[0].z - 7);
  let maxLift = 0, maxD = d0;
  for (let i = 0; i < 30; i++) { stepAmbush(a, 1 / 60, 0, 7); const g = a.goblins.find((q) => q.id === id); maxLift = Math.max(maxLift, goblinLift(g)); maxD = Math.max(maxD, Math.hypot(g.x - 0, g.z - 7)); }
  assert.ok(maxD > d0 + 1.5, 'flew back across the room: ' + d0.toFixed(2) + ' -> ' + maxD.toFixed(2));
  assert.ok(maxLift > 0.5, 'tumbled up in the air');
  for (let i = 0; i < 120; i++) stepAmbush(a, 1 / 60, 0, 7);
  const g = a.goblins.find((q) => q.id === id);
  assert.equal(g.knocked <= 0, true, 'got back up');
  assert.ok(Math.hypot(g.x - 0, g.z - 7) < maxD, 'and charged back in');
  assert.equal(a.goblins.length, GOBLINS);
  assert.ok(a.goblins.length >= before.length);
  assert.ok(a.hits >= 1);
  // keep swinging: still nobody dies, and you still fall
  for (let i = 0; i < 60 * 30 && a.phase !== 'dead'; i++) { if (i % 20 === 0) swingAtGoblins(a, 0, 7, yaw); stepAmbush(a, 1 / 60, 0, 7); }
  assert.equal(a.phase, 'dead');
  assert.equal(a.goblins.length, GOBLINS, 'goblins never die');
});
