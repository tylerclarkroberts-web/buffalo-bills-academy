// Shared footprint for the armory, the stairs, the maintenance shaft and the vault.
// Flat rooms meet at a seam. The open ends of these halls coincide with the cliff cuts.
export const BUNKER_OFFSET = { x:20, y:-.6, z:50.5 };
export const KEY_SPOT = { x:74.08, y:-2, z:57 };
export const KEY_HOOKS = [-.68,0,.68].map(dz=>({...KEY_SPOT,z:KEY_SPOT.z+dz}));
export const POWER_GUNS = [
  { w:'francotirador', x:50.5, z:65.5, y:-2, reserve:8, delay:90 },
  { w:'cohetes', x:61.7, z:49.7, y:-2, reserve:2, delay:120 },
  { w:'laser', x:-13.5, z:-84, y:26, reserve:0, delay:120 },
];

export const BUNKER_MOUTHS = [
  { id:'bunker', x:45, z:48.5, wall:[45,32], hw:1.3, floor:-.07, height:3.27, depth:22 },
  { id:'shaft', x:45, z:34.5, wall:[45,32], hw:1.5, floor:.12, height:3.08, depth:22 },
  { id:'armory', x:34, z:62, wall:[41,58], hw:1.5*Math.hypot(1,4/7), floor:.8, height:3.2, depth:35 },
];
export const ladderAt = (x,z) => z>=33 && z<=36 && x>=48.7 && x<=51;
const ramp = (v,a,b,top) => top-(top+2)*Math.min(1,Math.max(0,(v-a)/(b-a)));
export function bunkerFloor(x,z) {
  if (x<36 && z<68) return ramp(z,63,68,.8);
  if (z<=36) return ramp(x,49.2,50.5,.12);
  if (x<49 && z<51) return ramp(x,45.45,49,-.07);
  return -2;
}

// Four galleries wrap around the solid pump. A dogleg keeps each approach
// from having a clear shot down the opposite hallway.
export const BUNKER_CELLS = [
  [49,65,46,51], [49,54,51,66], [60,65,51,66], [49,65,66,71],
  [45,49,47.2,49.8], [45,65,33,36], [61,65,36,46],
  [32.5,35.5,61,68], [32.5,49,68,71], [65,66.6,56.2,57.8],
  [66.6,74.4,54.1,59.9],
].map(([x0,x1,z0,z1])=>({x0,x1,z0,z1,roof:x0>=65?.8:z0===61?4:3.2}));
export const BUNKER = { id:'bunker', segs:[] };
export function bunkerCell(x,z) {
  if(x<32.5 || z<33 || x>74.4 || z>71) return;
  return BUNKER_CELLS.find(b=>x>=b.x0 && x<=b.x1 && z>=b.z0 && z<=b.z1);
}

// Subtract adjoining cells from each edge to get the exact visible and
// physical walls. Only the three outdoor openings have no neighbouring cell.
export const BUNKER_WALLS = [];
for (const b of BUNKER_CELLS) for (const vertical of [true,false]) for (const side of [-1,1]) {
  const [axis,other]=vertical?['x','z']:['z','x'];
  const edge=b[axis+(side>0?1:0)];
  if (vertical && edge===45 || !vertical && edge===61) continue;
  let spans=[[b[other+0],b[other+1]]];
  for (const c of BUNKER_CELLS) {
    if(c[axis+(side>0?0:1)]!==edge) continue;
    const a=c[other+0], d=c[other+1];
    spans=spans.flatMap(([lo,hi])=>[[lo,Math.min(a,hi)],[Math.max(lo,d),hi]].filter(([l,h])=>h>l));
  }
  for(const [lo,hi] of spans) BUNKER_WALLS.push({vertical,edge,side,lo,hi,roof:b.roof});
}

export function bunkerPush(o,r) {
  const p={x:o.x,z:o.z};
  for(const {vertical,edge,side,lo,hi} of BUNKER_WALLS) {
    const a=vertical?'x':'z', b=vertical?'z':'x';
    const along=p[b]-Math.max(lo,Math.min(hi,p[b]));
    const across=(edge-p[a])*side;
    if(Math.abs(along)>=r || Math.abs(across)>r) continue;
    const dist=Math.hypot(across,along);
    if(dist<r && dist>0 && along && across>=0) {
      p[a]-=side*across*(r/dist-1);
      p[b]+=along*(r/dist-1);
    } else if(!along) p[a]=edge-side*r;
  }
  return p;
}

// Use the same shared edges for horde routes as for the rendered walls.
// Every cell is convex, so an enemy can head straight for its next opening.
const exits = BUNKER_MOUTHS.map(h=>{
  const south=h.id==='armory';
  return {
    cell:bunkerCell(h.x,h.z),
    outside:{x:h.x-(south?0:2),z:h.z-(south?3:0)},
    inside:{x:h.x+(south?0:1),z:h.z+(south?1:0)},
  };
});
const routes=new Map();
for (const target of BUNKER_CELLS) {
  const steps=new Map([[target,null]]);
  for (const [b] of steps) for (const a of BUNKER_CELLS) {
    if (steps.has(a)) continue;
    const x0=Math.max(a.x0,b.x0), x1=Math.min(a.x1,b.x1);
    const z0=Math.max(a.z0,b.z0), z1=Math.min(a.z1,b.z1);
    if (x1<x0 || z1<z0 || (x0===x1 && z0===z1)) continue;
    // Aim a short way *through* the shared edge so a step can't stall at the seam.
    steps.set(a,{
      x:(x0+x1)/2+(x0===x1 ? (x0===a.x1 ? .6 : -.6) : 0),
      z:(z0+z1)/2+(z0===z1 ? (z0===a.z1 ? .6 : -.6) : 0),
    });
  }
  routes.set(target,steps);
}
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
export function bunkerGoal(e,target) {
  const from=bunkerCell(e.x,e.z), to=bunkerCell(target.x,target.z);
  if (!from && !to) return null;
  if (from===to) return {x:target.x,z:target.z,direct:true};
  if (from && to) return routes.get(to).get(from);
  const p=from ? target : e;
  const exit=exits.reduce((a,b)=>distance(a.outside,p)<distance(b.outside,p)?a:b);
  if (from) return routes.get(exit.cell).get(from) || exit.outside;
  const {inside,outside}=exit;
  // Hand off from normal outdoor routing once aligned with the portal.
  const aligned=inside.x===outside.x ? Math.abs(e.x-outside.x)<.6 && e.z>=outside.z-.3
    : Math.abs(e.z-outside.z)<.6 && e.x>=outside.x-.3;
  return aligned ? inside : { approach:outside };
}
