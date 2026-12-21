import * as T from 'three';
import { TRAIN, HALF_GAUGE, terrain, RAIL_BRIDGES, railBridge, TUNNELS } from '../../../../server/elhalo/map.js';

const pt=(x,z)=>new T.Vector3(x,0,z);
const sample=curve=>curve.getSpacedPoints(Math.ceil(curve.getLength()/.22));
const spline=nodes=>sample(new T.CatmullRomCurve3(nodes.map(([x,z])=>pt(x,z))));
const join=z=>TRAIN.points.find(p=>p.z>=z);
const tangent=(p,d)=>pt(p.x+d*Math.sin(p.yaw),p.z+d*Math.cos(p.yaw));
function bend(a,b,lead,reach) {
  return sample(new T.CubicBezierCurve3(pt(a.x,a.z),tangent(a,lead),tangent(b,-reach),pt(b.x,b.z)));
}
function grade(points) {
  return points.map(({x,z},i)=>{
    const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
    const yaw=Math.atan2(b.x-a.x,b.z-a.z);
    const bed=u=>terrain(x+u*Math.cos(yaw),z-u*Math.sin(yaw));
    const y=railBridge(x,z) ?? Math.max(bed(-HALF_GAUGE),bed(0),bed(HALF_GAUGE))+.106;
    return {x,z,y,yaw};
  });
}
// Match the running faces, including heading, at both ends. Blend only the
// height correction along the approach so a switch never ends in a step.
function seat(points,at,reverse=false,end=false) {
  const first=end ? points.at(-1) : points[0],dy=at.y-first.y;
  const yaw=at.yaw+(reverse ? Math.PI : 0);
  for(let i=0;i<points.length;i++) {
    const p=end ? points.at(-1-i) : points[i];
    const d=Math.hypot(p.x-at.x,p.z-at.z);
    if(d>=1.6) break;
    p.y+=dy*(1-T.MathUtils.smoothstep(d,0,1.6));
  }
  Object.assign(first,{x:at.x,y:at.y,z:at.z,yaw});
}
function turnout(a,b,lead,reach) {
  const path=grade(bend(a,b,lead,reach));
  seat(path,a,lead<0);
  seat(path,b,reach<0,true);
  return path;
}

// Surveyed but idle. Every turnout starts on a real vertex of its parent
// line. No independent approximations of where two rail ends should meet.
export function sidings() {
  const [north,south]=RAIL_BRIDGES;
  const bank=b=>({x:b.x0,z:b.z,y:railBridge(b.x0,b.z),yaw:Math.PI/2});
  const span=b=>sample(new T.LineCurve3(pt(b.x0,b.z),pt(b.x1,b.z)));
  const a=join(-68), b=join(55.5);
  const loop=grade([
    ...bend(a,bank(north),-5.4,6.5).slice(0,-1),...span(north).slice(0,-1),
    ...spline([
      [north.x1,north.z],[11,north.z],[17,-62.45],[25,-61.7],[31,-59.5],[34,-54],[37,-42],[37,-34],
      [33.3,-28],[33.2,-22],[35,-15],[35.38,-8.5],[34.98,-4],[33.9,1.4],
      [33.15,6],[33.15,10],[38.46,24],[38.46,29],[33.4,37],[33.35,43],[34,54],
      [31,59.2],[26,63.35],[20,65.55],[14,south.z],[south.x1,south.z],
    ]),...span(south).reverse().slice(1),...bend(b,bank(south),-5.2,4.4).reverse().slice(1),
  ]);
  seat(loop,a,true);
  seat(loop,b,true,true);
  const nearest=(x,z)=>loop.reduce((best,p)=>Math.hypot(x-p.x,z-p.z)<Math.hypot(x-best.x,z-best.z) ? p : best);
  const n=nearest(north.x0,north.z),s=nearest(south.x0,south.z);
  n.yaw=Math.PI/2;
  s.yaw=-Math.PI/2;
  const t=TUNNELS.find(t=>t.id==='noreste');
  const throat={x:t.x,z:t.z,y:terrain(t.x,t.z)+.106,yaw:Math.atan2(t.nx,t.nz)};
  const entry=turnout(nearest(11,north.z),throat,5.4,4.6);
  for(let i=1;i<=24;i++) entry.push({...throat,x:t.x+t.nx*5*i/24,z:t.z+t.nz*5*i/24});
  return [loop,turnout(join(-51.5),n,5.6,4.6),turnout(join(69.5),s,4.2,-5.6),entry].map(points=>({points}));
}

// The train simulation carries the caboose far beyond the southwest
// portal. Stop building visible rails behind the two blackout planes.
export function streetTrack() {
  return TRAIN.points.filter(p=>TUNNELS.every(t=>
    Math.abs((p.x-t.x)*t.nz-(p.z-t.z)*t.nx)>t.width ||
    (p.x-t.x)*t.nx+(p.z-t.z)*t.nz<=5.4));
}

// A small spatial index for cutting the terrain mesh and keeping the
// verge out of the switches. Built once per world, never during play.
export function railClearance() {
  const cells=new Map();
  const key=(x,z)=>Math.floor(x/4)*256+Math.floor(z/4);
  for(const line of [streetTrack(),...sidings().map(s=>s.points)]) {
    for(const p of line) {
      const k=key(p.x,p.z);
      if(!cells.has(k)) cells.set(k,[]);
      cells.get(k).push(p);
    }
  }
  return (x,z)=>{
    let d2=4;
    for(const u of [-2,2]) for(const v of [-2,2]) {
      const ps=cells.get(key(x+u,z+v));
      if(ps) for(const p of ps) d2=Math.min(d2,(x-p.x)**2+(z-p.z)**2);
    }
    return Math.sqrt(d2);
  };
}
