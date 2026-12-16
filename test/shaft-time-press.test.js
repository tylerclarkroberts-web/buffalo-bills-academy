import test from 'node:test';
import assert from 'node:assert/strict';
import { enterPress, movePress } from '../client/src/mines/timePress.js';

const finish = p => movePress(p, 'finish');
const rescued = p => finish(movePress(finish(p),'knock',p.route[0].indexOf(1)));

test('every first step springs the trap before any echoes, leaving the route solvable', () => {
  for (const lane of [0,1,2]) {
    const start = finish(enterPress(()=>0));
    assert.equal(start.phase,'bait');
    assert.equal(movePress(start,'step'),start);
    const fall = movePress(start,'knock',lane);
    assert.equal(fall.phase,'stamp');
    assert.equal(fall.lane,lane);
    assert.deepEqual(start.route[0],[2,1,3]);
    const saved = finish(fall);
    assert.deepEqual(saved.voided,[lane]);
    assert.equal(movePress(saved,'knock',lane),saved);
    const solution = saved.route.map(row=>row.indexOf(2));
    assert.notEqual(solution[0],lane);
    assert.deepEqual(solution.sort(),[0,1,2]);
  }
});

test('all 48 arrangements have one two-tap answer per row and visit every lane', () => {
  const routes = new Set();
  for (let i=0; i<6; i++) for (let mask=0; mask<8; mask++) {
    const rolls = [(i+.5)/6,...[1,2,4].map(n=>mask&n ? .9 : .1)];
    let p = enterPress(()=>rolls.shift());
    routes.add(JSON.stringify(p.route));
    assert.equal(p.phase,'hall');
    p = rescued(p);
    for (let row=0; row<3; row++) {
      assert.equal(p.phase,'listen');
      assert.equal(p.row,row);
      assert.deepEqual(p.heard,[0,0,0]);
      assert.deepEqual([...p.route[row]].sort(),[1,2,3]);
      const lane = p.route[row].indexOf(2);
      p = movePress(p,'knock',lane);
      assert.equal(p.phase,'knock');
      p = finish(p);
      assert.equal(p.echoes,2);
      assert.equal(p.heard[lane],2);
      p = movePress(p,'step');
      assert.equal(p.phase,'crossing');
      p = finish(p);
    }
    assert.equal(p.phase,'unseal');
    assert.equal(new Set(p.trail).size,3);
    assert.equal(finish(p),null);
  }
  assert.equal(routes.size,48);
});

test('a near miss leaves the row and earlier progress intact, even after both false seals', () => {
  let p = rescued(enterPress(()=>0));
  p = finish(movePress(finish(movePress(p,'knock',0)),'step'));
  assert.deepEqual(p.trail,[0]);
  for (const lane of [2,0]) {
    p = finish(movePress(p,'knock',lane));
    assert.notEqual(p.echoes,2);
    p = movePress(p,'step');
    assert.equal(p.phase,'stamp');
    p = finish(p);
    assert.equal(p.phase,'listen');
    assert.equal(p.row,1);
    assert.deepEqual(p.trail,[0]);
    assert.equal(movePress(p,'knock',lane),p);
  }
  assert.deepEqual(p.voided,[2,0]);
  p = finish(movePress(finish(movePress(p,'knock',1)),'step'));
  assert.equal(p.row,2);
  assert.deepEqual(p.voided,[]);
});

test('no step before listening, no double action, and a new knock replaces the old answer', () => {
  const hall = enterPress(()=>0);
  const ready = rescued(hall);
  for (const choice of [-1,3,'1',null,1.6]) assert.equal(movePress(ready,'knock',choice),ready);
  assert.equal(movePress(ready,'step'),ready);
  const knock = movePress(ready,'knock',2);
  const checked = finish(knock);
  const step = movePress(checked,'step');
  const safe = finish(movePress(checked,'knock',0));
  const crossing = movePress(safe,'step');
  assert.equal(crossing.phase,'crossing');
  assert.deepEqual(safe.heard,[2,0,3]);
  for (const p of [hall,knock,step,crossing]) {
    assert.equal(movePress(p,'step'),p);
    assert.equal(movePress(p,'knock',1),p);
  }
});
