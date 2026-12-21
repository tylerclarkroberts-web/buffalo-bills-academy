import * as THREE from 'three';
import { BOUNDS, FLOOD, BUFADORA, hotSpring, canyonSpanX, creekX, creekWaterY, terrain, pointInPoly } from '../../../../server/elhalo/map.js';
import { arrival, floodHeight } from '../../../../server/elhalo/flood.js';

// Sample the shallows on the existing ground vertices. Water darkens the
// exposed sand for a few seconds behind the retreating edge.
function riverBed(geometry) {
  const p = geometry.attributes.position, samples = [];
  const wet = new THREE.BufferAttribute(new Float32Array(p.count*2),2);
  geometry.setAttribute('wet',wet);
  for (let i=0;i<p.count;i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), base = creekWaterY(z);
    if (y > base+FLOOD.depth+.4 || !pointInPoly(x,z)) continue;
    const rest = Math.abs(x-creekX(z))<4.8 || hotSpring(x,z) ? Math.max(0,base-y) : 0;
    wet.setXY(i,rest,0);
    samples.push({i,x,y,z,rest,at:arrival(x,z),last:-Infinity});
  }
  let previous = -1;
  return t => {
    if (t<FLOOD.delay || t>=FLOOD.duration+9) t=-1;
    if (Math.abs(t-previous)<.08) return;
    for (const s of samples) {
      if (t<previous) s.last=-Infinity;
      const depth = t<0 ? s.rest : Math.max(s.rest,floodHeight(s.x,s.z,t,s.at)-s.y);
      if (depth>s.rest+.02) s.last=t;
      wet.setXY(s.i,depth,1-THREE.MathUtils.smoothstep(t-s.last,0,9));
    }
    wet.needsUpdate=true;
    previous=t;
  };
}

// One continuous bed from canyon wall to canyon wall. Put the channel's
// triangles first so only the creek is drawn between releases. Both banks
// share their innermost vertices with it, even across the fast moving bore.
export function buildFlood(lowEnd, reduced, groundGeometry) {
  const updateBed = groundGeometry && riverBed(groundGeometry);
  const step = lowEnd ? 2 : 1, sides = Math.ceil(Math.max(-BOUNDS.x0, BOUNDS.x1)/step);
  const cols = [-1, -.8, -.6, -.35, 0, .35, .6, .8, 1], width = 2*sides + cols.length;
  const channel = [], banks = [], pos = [], col = [], edge = [], active = [], times = [], ground = [];
  const deep = [.013,.205,.26], shallow = [.085,.4,.36];
  const reach = (x,z,y,s) => {
    let d = 1.6;
    while (d < 4.6 && terrain(x+s*d,z) < y+.06) d += .1;
    return d+.2;
  };
  for (let z=BOUNDS.z0-2; z<=BOUNDS.z1+8; z+=step) {
    const x = creekX(z), y = creekWaterY(z), fort = Math.abs(Math.abs(z)-53) <= 5.6;
    const fixed = fort || z < BOUNDS.z0+1 || z > BOUNDS.z1-1;
    const half = fort ? 1.52 : 2.65 + .18*Math.sin(z*.31);
    const hl = fixed ? half : reach(x,z,y,-1);
    // Carry the existing water sheet across the whole cove. Terrain clips
    // the irregular shoreline, including the lip where the hot water meets ice.
    const cove = Math.abs(z-BUFADORA.z) < BUFADORA.pool+step;
    const hr = cove ? BUFADORA.x+BUFADORA.pool+.6-x : fixed ? half : reach(x,z,y,1);
    const [left,right] = canyonSpanX(Math.max(-75.9,Math.min(75.9,z)));
    const dark = THREE.MathUtils.smoothstep(z,BOUNDS.z1,BOUNDS.z1+2);
    for (let c=0;c<width;c++) {
      const k = c-sides, u = cols[k], i = edge.length;
      const px = k<0 ? x-hl+k*(40+x-hl)/sides
        : k>=cols.length ? x+hr+(k-cols.length+1)*(40-x-hr)/sides
        : x+u*(u<0 ? hl : hr);
      const bed = terrain(px,z);
      const e = u == null ? 0 : fixed ? 1-Math.abs(u) : THREE.MathUtils.clamp((y-bed)/.42,0,1);
      pos.push(px,y,z);
      edge.push(u == null ? -1 : Math.max(e,dark));
      for (let j=0;j<3;j++) col.push((shallow[j]+(deep[j]-shallow[j])*e)*(1-.85*dark));
      if (i>=width && c>0) {
        const indices = k>0 && k<cols.length ? channel : banks;
        indices.push(i-width-1,i-1,i, i-width-1,i,i-width);
      }
      if (px<left-step || px>right+step || (z>76 && (Math.abs(px)>3 || z>78))) continue;
      active.push(i);
      times[i] = arrival(px,z);
      ground[i] = bed;
    }
  }
  const g = new THREE.BufferGeometry();
  const p = new THREE.Float32BufferAttribute(pos,3);
  // Depth, local turbulence and height above the undisturbed river.
  const flow = new THREE.BufferAttribute(new Float32Array(p.count*3),3);
  g.setAttribute('position',p);
  g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));
  g.setAttribute('aEdge',new THREE.Float32BufferAttribute(edge,1));
  g.setAttribute('flow',flow);
  g.setIndex(channel.concat(banks));
  g.setDrawRange(0,channel.length);
  g.computeVertexNormals();
  const breaks = new Uint16Array(p.count), age = {value:-1}, foot = {value:0};
  let count = 0;
  function set(t) {
    updateBed?.(t);
    const wet = t>=FLOOD.delay && t<FLOOD.duration;
    if (!wet && age.value<0) return;
    age.value = wet ? t : -1;
    count = 0;
    g.setDrawRange(0,wet ? g.index.count : channel.length);
    foot.value = wet ? Math.max(0,floodHeight(0,BOUNDS.z0,t)-creekWaterY(BOUNDS.z0)) : 0;
    for (const i of active) {
      const x = p.getX(i), z = p.getZ(i), base = creekWaterY(z);
      const rise = wet ? Math.max(0,floodHeight(x,z,t,times[i])-base) : 0;
      if (!rise) {
        p.setY(i,base);
        flow.setXYZ(i,base-ground[i],0,0);
        continue;
      }
      const local = t-times[i], y = base+rise;
      const crest = Math.max(0,1-Math.abs(local-.72)/.83);
      const eddy = Math.max(0,1-Math.abs(local-1.7)/1.25);
      const drain = Math.max(0,1-(x*x+(76-z)**2)/34)*THREE.MathUtils.smoothstep(t,15,24);
      const ripple = reduced ? 0 : THREE.MathUtils.smoothstep(rise,0,.4)*(.045+.17*crest+.08*eddy+.11*drain)
        * (Math.sin(x*1.9+local*5)+.54*Math.cos(z*1.7-t*4.2+x*.7));
      p.setY(i,y+ripple);
      flow.setXYZ(i,y-ground[i],Math.max(crest,eddy*.52,drain),rise);
      if (y>ground[i] && rise>.1 && (crest>.42 || drain>.45 || (eddy>.4 && y-ground[i]<.9))) breaks[count++] = i;
    }
    p.needsUpdate = flow.needsUpdate = true;
    g.computeVertexNormals();
  }
  function spray(random, splash) {
    if (reduced || !count) return;
    const i = breaks[Math.floor(random()*count)];
    splash(p.getX(i),p.getY(i),p.getZ(i));
  }
  return {geometry:g, age, foot, swell:{value:0}, set, spray};
}
