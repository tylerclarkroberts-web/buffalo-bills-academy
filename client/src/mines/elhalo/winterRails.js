import * as T from 'three';
import { TRAIN, HALF_GAUGE, trainRailAt } from '../../../../server/elhalo/map.js';

const tiePitch=.68;
export const JOINT_LENGTH=tiePitch*8;

// Sweep each steel section and its flanges over the same profile the wheels
// sample. Batch the recessed timber ties, chairs and fasteners into one draw.
export function layTracks() {
  const xyz=[], colors=[], color=new T.Color();
  function quad(a,b,c,d,paint) {
    xyz.push(...a,...b,...c,...a,...c,...d);
    color.setHex(paint);
    for(let i=0;i<6;i++) colors.push(color.r,color.g,color.b);
  }
  function vertex(p,u,h,v=0) {
    const c=Math.cos(p.yaw),s=Math.sin(p.yaw);
    return [p.x+u*c+v*s,p.y+h,p.z-u*s+v*c];
  }
  function block(p,x,y,w,h,d,top,side) {
    const corners=[[-1,-1],[-1,1],[1,1],[1,-1]];
    const row=dy=>corners.map(([u,v])=>vertex(p,x+u*w/2,dy,v*d/2));
    const a=row(y), b=row(y-h);
    quad(...a,top);
    for(let i=0;i<4;i++) {
      const j=(i+1)%4;
      quad(a[i],b[i],b[j],a[j],side);
    }
  }
  const {points,length}=TRAIN;
  let last=points[0];
  for(const p of points.slice(1)) {
    // Pack snow below the ties where the street falls away towards the river.
    const band=(a,b,c,d,tint)=>quad(vertex(last,a,b),vertex(last,c,d),vertex(p,c,d),vertex(p,a,b),tint);
    band(-1.19,-.146,1.19,-.146,0xbfcede);
    for(const k of [-1,1]) band(k*1.19,-.146,k*1.72,-.72,0xd0dfeb);
    for(const u of [-HALF_GAUGE,HALF_GAUGE]) {
      const strip=(a,b,c,d,tint)=>band(u+a,b,u+c,d,tint);
      strip(-.047,0,.047,0,0xc0c8cc);
      for(const k of [-1,1]) {
        strip(k*.047,0,k*.047,-.052,0x4c4646);
        strip(k*.047,-.052,k*.081,-.062,0x807875);
        strip(k*.081,-.062,k*.081,-.084,0x322f32);
      }
    }
    last=p;
  }
  for(let i=0;i*tiePitch<length;i++) {
    const p=trainRailAt(i*tiePitch);
    block(p,0,-.074,2.32,.32,.207,[0x745440,0x70442e,0x835a42][i%3],0x3a251e);
    for(const u of [-HALF_GAUGE,HALF_GAUGE]) {
      block(p,u,-.059,.316,.024,.163,0x494341,0x312d2b);
      for(const k of [-1,1]) block(p,u+k*.12,-.036,.045,.027,.054,0xb78855,0x614636);
      if(i%8===0) block(p,u,.004,.1,.012,.018,0x31292a,0x31292a);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  mesh.name='Vía del Expreso Navideño';
  mesh.receiveShadow=true;
  return mesh;
}
