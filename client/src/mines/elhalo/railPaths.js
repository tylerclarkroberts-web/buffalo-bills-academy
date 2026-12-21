import { TRAIN, RAILWAY, TUNNELS } from '../../../../server/elhalo/map.js';

export const sidings=()=>RAILWAY.branches;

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
