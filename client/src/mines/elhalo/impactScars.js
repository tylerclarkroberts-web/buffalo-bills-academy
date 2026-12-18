import * as T from 'three';
import { MAP } from '../../../../server/elhalo/map.js';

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
    data.set([value*255,value*207,value*158,255*T.MathUtils.clamp(fade,0,1)],4*i);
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
  return { mark:(p,n,size)=>shots.add(p,n,size*2.35), blast, clear(){ shots.clear(); burns?.clear(); } };
}
