import * as T from 'three';
import { MAP, CANYON_WALLS } from '../../../../server/elhalo/map.js';

const walls = MAP.boxes.filter(b => b.k === 'wall' && b.solid && ['mision','mansion','michoacana'].includes(b.b));

// Fractured plaster and feathered soot, baked once per scene. Linear RGB.
function imprint(soot) {
  const dim = 128, data = new Uint8Array(dim*dim*4);
  for (let i=0;i<dim*dim;i++) {
    const x=(i%dim-63.5)/64, y=(Math.floor(i/dim)-63.5)/64;
    const a=Math.atan2(y,x), r=Math.hypot(x,y);
    const grain=.5+.5*Math.sin(i*314.9+Math.sin(i*13.7)*42);
    const edge=r*(1+.1*Math.cos(a*7)+.08*Math.sin(a*13)+.05*Math.sin(a*29)+.09*grain);
    const crack=Math.abs(Math.sin(3*a+Math.sin(25*r)*.22+Math.sin(80*r)*.09));
    const chip=!soot && edge>.25 && edge<.38;
    const value=chip ? .36+.4*grain : .008+.042*grain;
    const fade=soot ? (1-edge)*1.65 : edge<.38 ? 1 : (1-edge)*(crack<.07 ? 1.4 : .43);
    data.set([value*255,value*207,value*158,Math.max(Math.abs(x),Math.abs(y))>.97 ? 0 : 255*T.MathUtils.clamp(fade,0,1)],4*i);
  }
  const map=new T.DataTexture(data,dim,dim);
  map.generateMipmaps=true;
  map.minFilter=T.LinearMipmapLinearFilter;
  map.magFilter=T.LinearFilter;
  map.needsUpdate=true;
  return map;
}

function decals(scene,capacity,soot) {
  const material=new T.MeshLambertMaterial({map:imprint(soot),transparent:true,depthWrite:false,
    polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(),material,capacity);
  mesh.frustumCulled=false;
  mesh.count=0;
  scene.add(mesh);
  const stamp=new T.Object3D(), axis=new T.Vector3(0,0,1), normal=new T.Vector3();
  let next=0;
  return {
    material,
    add(p,n,width) {
      normal.copy(n).normalize();
      stamp.position.copy(p).addScaledVector(normal,.012);
      stamp.quaternion.setFromUnitVectors(axis,normal);
      stamp.rotateZ(next*2.39996);
      stamp.scale.setScalar(width);
      stamp.updateMatrix();
      mesh.setMatrixAt(next,stamp.matrix);
      mesh.instanceMatrix.needsUpdate=true;
      mesh.count=Math.min(mesh.count+1,capacity);
      next=(next+1)%capacity;
    },
    clear(){ next=mesh.count=0; },
  };
}

// Local to a round. Automatic fire can't evict the much rarer blast stains.
export function impactScars(scene,rich) {
  const shots=decals(scene,rich ? 320 : 64,false);
  const burns=rich ? decals(scene,32,true) : null;
  // Lasers strike the visible skin, including the curved dam outside the
  // canyon bounds. Keep their much larger patches in a separate ring buffer.
  const soot=burns?.material.map ?? imprint(true);
  const beams=surfaceMarks(scene,{map:soot},rich ? 28 : 10,384);
  // Traces in the carved rooms stop at the gameplay boundary, sometimes
  // behind the lining. Project onto that lining before the outdoor bounds
  // check, including where a gallery runs under the canyon floor.
  function interiorHit(batch,world,o,d,dist,size) {
    const end=new T.Vector3().copy(o).addScaledVector(d,dist);
    const targets=[];
    for (const {mesh,bounds} of world.secrets.interiorTargets)
      if (bounds.distanceToPoint(end)<1.6) targets.push(mesh);
    return targets.length && batch.project(targets,o,d,dist,size,1.6);
  }
  function laser(world,o,d,dist) {
    const room=interiorHit(beams,world,o,d,dist,1.12);
    if (room) return room;
    const reach=o.z+d.z*dist < -66 ? 12 : 3.5;
    return beams.project(world.laserTargets,o,d,dist,1.12,reach);
  }
  const patches=surfaceMarks(scene,shots.material,rich ? 96 : 32);
  const stones=[...MAP.circles,...MAP.stops].filter(b=>['rock','cave_rock','talus'].includes(b.k));
  function conform(world,o,d,dist,size,p) {
    const room=interiorHit(patches,world,o,d,dist,size);
    if (room) return room;
    const plant=world.cacti.find(c=>Math.hypot(c.x-p.x,c.z-p.z)<.94 && p.y>c.y-.03 && p.y<c.y+6);
    if(plant) {
      if(plant.k!==1) return null;
      return patches.project([plant.index==null ? world.tall : world.nopales],o,d,dist,Math.min(size,.09),1.45,plant);
    }
    const stone=stones.find(b=>p.y<=b.y1+.05 && p.y>=b.y0 && Math.hypot(b.x-p.x,b.z-p.z)<=b.r+.08);
    const rim=CANYON_WALLS.some(w=>Math.abs((p.x-w.ax)*w.nx+(p.z-w.az)*w.nz)<.2 &&
      (p.x-w.ax)*(p.x-w.bx)+(p.z-w.az)*(p.z-w.bz)<=.2);
    if(stone || rim || (p.x>25 && Math.abs(p.z)<26) || (p.x<-27 && Math.abs(p.z)<17))
      return patches.project(world.stoneTargets,o,d,dist,size,stone ? 2*stone.r+.3 : 3);
    return undefined; // regular flat wall or ground
  }
  function blast(x,y,z,scale) {
    if (!burns) return;
    for (const b of walls) {
      const alongZ=b.x1-b.x0<b.z1-b.z0;
      const u=alongZ ? x : z, lo=alongZ ? b.x0 : b.z0, hi=alongZ ? b.x1 : b.z1;
      const sign=u>hi ? 1 : -1, face=sign>0 ? hi : lo;
      const dist=sign*(u-face);
      if (dist<0 || dist>2.6*scale || y>b.y1 || y<b.y0-.5) continue;
      // Keep even the rotated corners on the solid panel, clear of windows and doors.
      const cy=Math.max(y,b.y0+1.36);
      const margin=Math.min(cy-b.y0,b.y1-cy,alongZ ? Math.min(z-b.z0,b.z1-z) : Math.min(x-b.x0,b.x1-x));
      const size=Math.min(1.4*margin,2.5*scale-.75*dist);
      if (size<.38) continue;
      burns.add({x:alongZ ? face : x,y:cy,z:alongZ ? z : face},
        {x:alongZ ? sign : 0,y:0,z:alongZ ? 0 : sign},size);
    }
  }
  return { conform, laser, uproot:patches.remove, mark:(p,n,size)=>shots.add(p,n,size*2.35), blast, clear(){ beams.clear(); patches.clear(); shots.clear(); burns?.clear(); } };
}

// Batch small patches of the actual surface. Project the stamp onto adjacent
// triangles so even the edges follow a curved pad or a sharp stone ridge.
export function surfaceMarks(scene, material, capacity, triangles=64) {
  const perHit = triangles * 3;
  const g = new T.BufferGeometry();
  const xyz = new T.BufferAttribute(new Float32Array(capacity*perHit*3),3);
  const uv = new T.BufferAttribute(new Float32Array(capacity*perHit*2),2);
  g.setAttribute('position',xyz);
  g.setAttribute('uv',uv);
  g.setDrawRange(0,0);
  const mat = new T.MeshBasicMaterial({ map:material.map, transparent:true, depthWrite:false,
    side:T.DoubleSide, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1 });
  const marks = new T.Mesh(g,mat);
  marks.frustumCulled=false;
  scene.add(marks);
  const cache = new WeakMap(), owners = [];
  let cursor=0;
  // Consecutive triangles in the merged scenery are spatially local. Reject
  // whole runs before testing triangles. Rebuild on the Ultra model swap.
  function chunks(geo) {
    if (cache.has(geo)) return cache.get(geo);
    const runs=[], p=geo.attributes.position, idx=geo.index, count=idx?.count ?? p.count;
    const v=new T.Vector3();
    for(let start=0;start<count;start+=288) {
      const end=Math.min(start+288,count), box=new T.Box3();
      for(let j=start;j<end;j++) box.expandByPoint(v.fromBufferAttribute(p,idx ? idx.getX(j) : j));
      runs.push({box,start,end});
    }
    cache.set(geo,runs);
    return runs;
  }
  function erase(i) {
    xyz.array.fill(0,i*perHit*3,(i+1)*perHit*3);
    xyz.addUpdateRange(i*perHit*3,perHit*3);
    xyz.needsUpdate=true;
  }
  function project(meshes,o,d,dist,size,reach,owner) {
    const ray=new T.Ray(new T.Vector3().copy(o),new T.Vector3().copy(d).normalize());
    const tri=new T.Triangle(), hit=new T.Vector3(), normal=new T.Vector3(), tmp=new T.Vector3();
    let best=dist+reach, surface;
    function visit(m,instance,center,fn) {
      const geo=m.geometry, idx=geo.index, p=geo.attributes.position;
      const matrix=new T.Matrix4();
      if(instance!=null) m.getMatrixAt(instance,matrix);
      // The furnished vault is built in local space, then moved to the arsenal.
      matrix.premultiply(m.matrixWorld);
      const local=center.clone().applyMatrix4(matrix.clone().invert());
      const read=(v,i)=>v.fromBufferAttribute(p,idx ? idx.getX(i) : i).applyMatrix4(matrix);
      for(const {box,start,end} of chunks(geo)) {
        if(box.distanceToPoint(local) > (fn ? size*1.5 : reach)) continue;
        const limit=Math.min(end,geo.drawRange.count);
        for(let j=start;j<limit;j+=3) {
          read(tri.a,j); read(tri.b,j+1); read(tri.c,j+2);
          if(fn) { fn(); continue; }
          if(!ray.intersectTriangle(tri.a,tri.b,tri.c,false,tmp)) continue;
          const t=ray.origin.distanceTo(tmp);
          if(t>=best || t<dist-reach) continue;
          best=t;
          hit.copy(tmp);
          tri.getNormal(normal);
          if(normal.dot(ray.direction)>0) normal.negate();
          surface={m,instance};
        }
      }
    }
    const target=ray.at(dist,new T.Vector3());
    for(const m of meshes) if(m) visit(m,m.isInstancedMesh ? owner.index : null,target);
    if(!surface) return null;
    const axis=new T.Vector3(Math.abs(normal.y)>.9 ? 1 : 0,Math.abs(normal.y)>.9 ? 0 : 1,0);
    const u=axis.cross(normal).normalize(), v=new T.Vector3().crossVectors(normal,u);
    const slot=cursor++%capacity, base=slot*perHit;
    erase(slot);
    owners[slot]=owner;
    let next=base;
    visit(surface.m,surface.instance,hit,()=>{
      if(next>=base+perHit || tri.closestPointToPoint(hit,tmp).distanceTo(hit)>size) return;
      if(Math.abs(tmp.sub(hit).dot(normal))>size*.35) return;
      for(const pt of [tri.a,tri.b,tri.c]) {
        tmp.subVectors(pt,hit);
        xyz.setXYZ(next,pt.x,pt.y,pt.z);
        uv.setXY(next++,.5+tmp.dot(u)/(2*size),.5+tmp.dot(v)/(2*size));
      }
    });
    uv.addUpdateRange(base*2,perHit*2);
    uv.needsUpdate=true;
    g.setDrawRange(0,Math.min(cursor,capacity)*perHit);
    return {p:hit,n:normal};
  }
  return {project, remove(plant){owners.forEach((c,i)=>{if(c===plant) erase(i);});},
    clear(){cursor=owners.length=0; g.setDrawRange(0,0);} };
}
