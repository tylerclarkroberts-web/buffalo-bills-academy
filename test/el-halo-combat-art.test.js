import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MeshLambertMaterial, Raycaster, ShaderLib, Vector3 } from 'three';
import { MAP, terrain } from '../server/elhalo/map.js';
import { battlefield, hardImpact, tracerBody, vehicleFinish } from '../client/src/mines/elhalo/combatArt.js';
import { makeJeep, makeTruck, makeViewModels } from '../client/src/mines/elhalo/models.js';

test('combat marks batch uploads, ignore raised floors and clear between matches', () => {
  const ground = new MeshLambertMaterial();
  const marks = battlefield(ground);
  const shader = { uniforms:{}, fragmentShader:ShaderLib.lambert.fragmentShader };
  ground.onBeforeCompile(shader);
  const map = shader.uniforms.traces.value, pixels = map.image.data;
  assert.match(shader.fragmentShader, /texture2D\(traces/);
  const version = map.version;
  marks.step(11, terrain(11,20)+4,20,1);
  assert.ok(!pixels.some(Boolean));
  marks.step(11, terrain(11,20),20,1);
  assert.ok(pixels.some(Boolean));
  marks.burn(10,10,2);
  assert.ok(pixels[576*1024+592] > 100);
  marks.tick(.1);
  assert.equal(map.version,version);
  marks.tick(.25);
  assert.equal(map.version,version+1);
  marks.clear();
  assert.ok(!pixels.some(Boolean));
  let disposed = false;
  map.addEventListener('dispose', () => { disposed=true; });
  ground.dispose();
  assert.ok(disposed);
});

test('metal grates reflect a shot, open air does not, and tracer heads face forward', () => {
  const g = MAP.boxes.find(b => b.k === 'grate');
  assert.ok(hardImpact({x:g.x0,y:g.y0,z:g.z0}));
  assert.equal(hardImpact({x:0,y:100,z:0}), false);
  const {position,color} = tracerBody().geometry.attributes;
  for (let i=0;i<position.count;i++) assert.equal(color.getW(i) > .9, position.getZ(i) > 0);
});

test('vehicle finish preserves suspension, keeps damage local and leaves the fallback cheap', () => {
  for (const make of [makeJeep,makeTruck]) {
    const vehicle = make(true), body = vehicle.root.children[0];
    assert.ok(body.geometry.attributes.position.count > make().root.children[0].geometry.attributes.position.count);
    assert.deepEqual(new Set(body.geometry.attributes.wheel.array), new Set([0,1,2,3,4]));
    const hit = vehicleFinish(vehicle.root);
    const s = {uniforms:{},vertexShader:ShaderLib.lambert.vertexShader,fragmentShader:ShaderLib.lambert.fragmentShader};
    body.material.onBeforeCompile(s);
    assert.match(s.vertexShader,/spinWheel/);
    const dent = s.uniforms.dent.value;
    vehicle.root.position.set(10,0,0);
    hit(0,0,0);
    assert.equal(dent.w,0);
    hit(11,1,0);
    assert.equal(dent.x,1);
    assert.ok(dent.w>0);
    hit.clear();
    assert.equal(dent.w,0);
  }
});

test('detailed rifle retains the muzzle, animated magazine and ejection pool', () => {
  const simple = makeViewModels(), high = makeViewModels({detailed:true});
  assert.deepEqual(high.muzzle.rifle,simple.muzzle.rifle);
  assert.ok(high.parts.rifle.mag && high.parts.rifle.handle);
  assert.equal(high.casings.brass.length,simple.casings.brass.length);
  assert.ok(high.rifle.children[0].geometry.attributes.position.count > simple.rifle.children[0].geometry.attributes.position.count);
});

test('the burst carry handle stays open and neither receiver duplicates its moving magazine', () => {
  for (const detailed of [false,true]) {
    const vm = makeViewModels({detailed});
    for (const id of ['rifle','rafaga']) {
      const gun = vm.guns[id];
      gun.scale.setScalar(1);
      gun.updateMatrixWorld(true);
      const hits = (part,y,z) => new Raycaster(new Vector3(-1,y,z),new Vector3(1,0,0)).intersectObject(part).length;
      const mag = vm.parts[id].mag;
      assert.ok(hits(mag,-.156,mag.position.z));
      assert.equal(hits(gun.children[0],-.156,mag.position.z),0);
      if (id==='rafaga') {
        assert.equal(hits(gun.children[0],.097,-.15),0);
        assert.ok(hits(gun.children[0],.134,-.15));
        assert.ok(hits(gun.children[0],.196,-.15));
      }
    }
  }
});
