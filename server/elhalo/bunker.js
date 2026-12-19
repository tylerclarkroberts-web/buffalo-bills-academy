// The arsenal runs outside the canyon polygon. Heights are absolute and shared
// by movement, bullet tests, the stair treads and the baked interior.
export const BUNKER_OFFSET = { x:20, y:-.6, z:50.5 };
export const KEY_SPOT = { x:74.08, y:-2, z:57 };
export const KEY_HOOKS = [-.68,0,.68].map(dz=>({...KEY_SPOT,z:KEY_SPOT.z+dz}));
// The recovered weapons hang on the north wall of the room off the barracks.
export const LOCKER = { z:24.46, y:-2, slots:Array.from({length:12}, (_,i)=>66.9+i*.6), reach:2.4 };
export const POWER_GUNS = [
  { w:'francotirador', x:50.5, z:65.5, y:-2, reserve:8, delay:90 },
  { w:'cohetes', x:70.3, z:57, y:-2, reserve:2, delay:120 },
  { w:'laser', x:-13.5, z:-84, y:26, reserve:0, delay:120 },
];

// Large, solid furnishings double as cover. Render and collide against the
// same stacks, including the usable tops of supply cases and fuel drums.
export const STORES = {
  crates: [[44,-2,79.7,3],[45.42,-2,79.7,2],[46.84,-2,79.7,1],[48,-2,88.26,2],[49.42,-2,88.26,1],
    [-3.9,-6.5,93.3,2],[-2.5,-6.5,93.3,1],[46,-2,8.4,2],[47.4,-2,8.4,1],[48.8,-2,8.4,1],
    [60.5,-2,34.16,2],[59.1,-2,34.16,1],[57.7,-2,34.16,1]],
  drums: [[55,80],[54,80],[55,81],[54.93,87],[55,88],[54,88]],
  consoles: [[50.4,-2,-1.43],[53,-2,-1.43],[18.5,-6.5,80.55],[21.1,-6.5,80.55]],
  bunks: [25,28.6,32.2],
  lockers: [[45.68,-1.56,5],[57.7,23.47,8]],
};
const fixture = (x,y,z,w,h,d) => ({x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,y0:y,y1:y+h,k:'supply'});
export const FURNITURE = [
  ...STORES.crates.map(([x,y,z,n])=>fixture(x,y,z,1.32,n*.72,.88)),
  ...STORES.drums.map(([x,z])=>fixture(x,-2,z,.81,1.2,.81)),
  ...STORES.consoles.map(([x,y,z])=>fixture(x,y,z,2.3,2.2,1)),
  ...STORES.bunks.map(z=>fixture(48.74,-2,z,.99,2.1,2.29)),
  ...STORES.lockers.map(([x,z,n])=>fixture(x+.403*(n-1),-2,z,.806*n,2.4,.76)),
];

export const BUNKER_MOUTHS = [
  { id:'armory', label:'01   •   PUESTO SUR', x:-12, z:76, wall:[19,76], hw:1.55, floor:1.35, height:3.65, depth:23, south:true },
  { id:'bunker', label:'02   •   ARSENAL', x:45, z:48.5, wall:[45,32], hw:1.3, floor:-.07, height:3.27, depth:22 },
  { id:'shaft', label:'03   •   MANDO', x:38, z:2, wall:[38,-9], hw:1.5, floor:.58, height:3.32, depth:24 },
];

// A flight is a sloping walk surface with a level ceiling, separate from
// both landings. Every shared edge is open. The vault has its own liner.
const bay = (x0,x1,z0,z1,y=-2,roof=3.2,axis,endY=y) => ({x0,x1,z0,z1,y,roof,axis,endY});
const deep = (x0,x1,z0,z1) => bay(x0,x1,z0,z1,-6.5,-2.4);
export const BUNKER_CELLS = [
  bay(49,65,46,51), bay(49,54,51,66), bay(60,65,51,66), bay(49,65,66,71),
  bay(45,46,47.2,49.8,-.07), bay(46,49,47.2,49.8,-.07,3.2,'x',-2),
  bay(65,66.6,56.2,57.8,-2,.8), bay(66.6,74.4,54.1,59.9,-2,.8),

  // 03. Descend from the middle cave into signals, then through the barracks.
  bay(38,40,.5,3.5,.58,3.9), bay(40,45,.5,3.5,.58,3.9,'x',-2),
  bay(45,57,-2,9), bay(51,55,9,23), bay(48,65,23,35), bay(61,65,35,46),

  bay(65,66,27.5,30.5,-2,1.3), bay(66,74.4,24,34),

  // 01. Glazed watch post, two flights under the outfall and the southeast
  // tunnel, a divided generator gallery and the ascent into the supply depot.
  bay(-17,-7,76,81,1.35,5), bay(-14,-11,81,88,1.35,5,'z',-2.65),
  bay(-15,-11,88,92,-2.65,1.15), bay(-11,-5,88,92,-2.65,1.15,'x',-6.5),
  deep(-5,5,86,94), deep(5,16,86,89), deep(5,16,91,94),
  deep(16,24,80,94), deep(24,34,82,86), bay(34,43,82,86,-6.5,1.9,'x',-2),
  bay(43,56,79,89), bay(49,54,71,79),
];
export const BUNKER = { id:'bunker', segs:[] };
export function bunkerCell(x,z) {
  if (z < -2 || z > 94 || x > 74.4 || (x < 38 && (z < 76 || x < -17))) return;
  return BUNKER_CELLS.find(b=>x>=b.x0 && x<=b.x1 && z>=b.z0 && z<=b.z1);
}
export function bunkerFloor(x,z,b=bunkerCell(x,z)) {
  if (!b?.axis) return b?.y ?? -2;
  const t = b.axis==='x' ? (x-b.x0)/(b.x1-b.x0) : (z-b.z0)/(b.z1-b.z0);
  return b.y + (b.endY-b.y)*t;
}

// Cut the shared openings out of every edge. Where headroom changes,
// the higher room gets one lintel, never two overlapping faces.
export const BUNKER_WALLS = [], BUNKER_HEADERS = [];
for (const b of BUNKER_CELLS) for (const vertical of [true,false]) for (const side of [-1,1]) {
  const [axis,other]=vertical?['x','z']:['z','x'];
  const edge=b[axis+(side>0?1:0)];
  if (side<0 && BUNKER_MOUTHS.some(h=>vertical!==!!h.south && h[axis]===edge &&
      h[other]>b[other+0] && h[other]<b[other+1])) continue;
  let spans=[[b[other+0],b[other+1]]];
  for (const c of BUNKER_CELLS) {
    if(c[axis+(side>0?0:1)]!==edge) continue;
    const a=c[other+0], d=c[other+1];
    const lo=Math.max(a,b[other+0]), hi=Math.min(d,b[other+1]);
    if (hi<=lo) continue;
    if (b.roof>c.roof) BUNKER_HEADERS.push({vertical,edge,lo,hi,y:c.roof,roof:b.roof});
    spans=spans.flatMap(([l,h])=>[[l,Math.min(a,h)],[Math.max(l,d),h]].filter(([l,h])=>h>l));
  }
  for(const [lo,hi] of spans) BUNKER_WALLS.push({vertical,edge,side,lo,hi,roof:b.roof,cell:b});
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
const distance=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
const exits = BUNKER_MOUTHS.map((h,i)=>{
  const {south}=h;
  return {
    cell:bunkerCell(h.x,h.z),
    bit:1<<i,
    outside:{x:h.x-(south?0:2),z:h.z-(south?3:0),leaving:true},
    inside:{x:h.x+(south?0:1),z:h.z+(south?1:0)},
  };
});
const routes=new Map();
for (const target of BUNKER_CELLS) {
  const steps=new Map([[target,null]]);
  const exit=exits.find(h=>h.cell===target);
  if (exit) exit.cost=new Map([[target,0]]);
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
    // Accumulate the length of the route from each opening back to this exit.
    if (exit) exit.cost.set(a,exit.cost.get(b)+distance(steps.get(a),steps.get(b) || exit.inside));
  }
  routes.set(target,steps);
}
export function bunkerGoal(e,target,doors=0) {
  const from=bunkerCell(e.x,e.z), to=bunkerCell(target.x,target.z);
  if (!from && !to) return null;
  if (from===to) return {x:target.x,z:target.z,direct:true};
  if (from && to) return routes.get(to).get(from);
  // Ground enemies can work a latch. Give an open door a small head
  // start, but count both the outdoor approach and the trip underground.
  const p=from ? target : e, room=from || to, occupant=from ? e : target;
  const cost=exit=>distance(exit.outside,p)+distance(occupant,routes.get(exit.cell).get(room) || exit.inside)
    + exit.cost.get(room) + (doors & exit.bit ? 0 : 2);
  const exit=exits.reduce((a,b)=>cost(a)<cost(b)?a:b);
  if (from) return routes.get(exit.cell).get(from) || exit.outside;
  const {inside,outside}=exit;
  // Hand off from normal outdoor routing once aligned with the portal.
  const aligned=inside.x===outside.x ? Math.abs(e.x-outside.x)<.6 && e.z>=outside.z-.3
    : Math.abs(e.z-outside.z)<.6 && e.x>=outside.x-.3;
  return aligned ? inside : { approach:outside };
}
