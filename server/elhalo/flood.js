// The server and renderer share a one-metre travel-time grid. Work out the
// fastest route from the spillway once, so joining mid-surge needs only its age.
import { RAIL_LENGTH, railAt, railDistance } from './minecart.js';
import { BOUNDS, DAM, FLOOD, MAP, SECRET, creekWaterY, terrain, pointInPoly, waterAt, waterHit } from './map.js';

const edge = Math.max(-BOUNDS.x0, BOUNDS.x1) + 1;
const W = edge*2+1, H = 157;
const index = (x,z) => (z+78)*W+x+edge;
const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t*t*(3-2*t);
// The bypass valve feeds a separate surge down the grade. The server and
// every client use the same travel time, including after a reconnect.
const washSpeed = 15;
export const tunnelArrival = d => FLOOD.delay + (RAIL_LENGTH-d)/washSpeed;
export const tunnelFront = since => RAIL_LENGTH - (since-FLOOD.delay)*washSpeed;
export function tunnelDepth(d,since) {
  const age = since-tunnelArrival(d);
  if (age <= 0 || age >= 12) return 0;
  // A breaking head followed by a fast, shallower current. The flow
  // builds up below the valve and fans out at the mouth.
  const fill = .42 + .58*smooth((RAIL_LENGTH-d)/4);
  const spread = .33 + .67*smooth(d/5);
  return smooth(age/.18)*(1.03+1.9*Math.exp(-age*1.9))*(1-smooth((age-6)/6))*fill*spread;
}
// Audio, drowning and persistent fire sample the same moving front.
export function tunnelFlow(q,since) {
  if (since<0 || !SECRET.crack) return null;
  const d=railDistance(q);
  if (d===null) return null;
  const depth=tunnelDepth(d,since);
  return {depth,arrival:tunnelArrival(d),surface:railAt(d).y+depth};
}

// Four drop gates straddle the permanent centre chute. A parcel leaving
// the lip takes just under two seconds to hit the basin. Use the same
// arcs for the falling sheets and the initial shoreline of the flood.
export const FALL_TIME = 1.95, SPILL_SECONDS = 13.5;
export const flightTo = y => (Math.sqrt(2.6**2+19.62*(DAM.lip-y))-2.6)/9.81;
export const SPILLWAYS = [
  [-.242,-.138,.29], [.138,.242,.34], [-.382,-.278,.51], [.278,.382,.55],
  [DAM.chute-.058,DAM.chute+.058,0,true],
].map(([left,right,lag,chute=false]) => ({
  angle:(left+right)/2, half:(right-left)/2, start:FLOOD.delay-FALL_TIME+lag, chute,
}));

export function opening(age) {
  return smooth(age/1.65)*smooth((SPILL_SECONDS-age)/3.5);
}

// The jet spreads into its neighbours as it falls. u runs from -1 to 1.
export function spillPoint(gate,u,flight,out={}) {
  const a = gate.angle + u*(gate.half-.003 + .025*smooth(flight/1.46));
  const r = DAM.rf-1.54 - 4.2*flight;
  out.x = DAM.cx+r*Math.sin(a);
  out.z = DAM.cz-r*Math.cos(a);
  out.y = DAM.lip-2.6*flight-4.905*flight*flight;
  return out;
}

let field;
function travelTimes() {
  const time = new Float32Array(W*H).fill(1000), cost = new Float32Array(W*H);
  for (let z = -78; z <= 78; z++) for (let x = -edge; x <= edge; x++) {
    const i = index(x,z), depth = creekWaterY(z) + FLOOD.depth - terrain(x,z);
    // Shallow-water speed scales with sqrt(depth). Shoals slow the wave.
    cost[i] = Math.sqrt(3.6 / Math.max(.4, depth)) / FLOOD.speed;
    if (!pointInPoly(x,z)) cost[i] *= 3;
  }
  for (const gate of SPILLWAYS) for (let i=-4; i<=4; i++) {
    const {x,z} = spillPoint(gate,i/4,FALL_TIME);
    const k = index(Math.round(x),Math.round(z));
    time[k] = Math.min(time[k],gate.start+FALL_TIME);
  }
  // Let water wrap around masonry and boulders, then spill into their wakes.
  for (const b of MAP.boxes) {
    if (!b.solid || b.culvert || b.y0 > creekWaterY(b.z0)+1.8 || b.y1 < creekWaterY(b.z0)+1) continue;
    for (let z = Math.max(-77,Math.round(b.z0)); z <= Math.min(77,Math.round(b.z1)); z++)
      for (let x = Math.max(1-edge,Math.round(b.x0)); x <= Math.min(edge-1,Math.round(b.x1)); x++)
        cost[index(x,z)] = Math.max(.56, cost[index(x,z)]);
  }
  for (const b of MAP.circles) {
    for (let z = Math.ceil(b.z-b.r); z <= b.z+b.r; z++)
      for (let x = Math.ceil(b.x-b.r); x <= b.x+b.r; x++)
        if ((x-b.x)**2+(z-b.z)**2 < b.r*b.r) cost[index(x,z)] = .55;
  }
  // Relax from each direction to pick up paths that bend back around cover.
  for (let pass = 0; pass < 2; pass++) for (const dz of [1,-1]) for (const dx of [1,-1]) {
    for (let z = -77*dz; Math.abs(z) <= 77; z += dz) for (let x = (1-edge)*dx; Math.abs(x) < edge; x += dx) {
      const i = index(x,z), j = i-W*dz;
      time[i] = Math.min(time[i], Math.min(time[i-dx],time[j])+cost[i],
        Math.min(time[j-dx],time[j+dx])+cost[i]*Math.SQRT2);
    }
  }
  return time;
}

export function arrival(x,z) {
  field ??= travelTimes();
  x = Math.max(BOUNDS.x0,Math.min(BOUNDS.x1,x)); z = Math.max(-77,Math.min(76,z));
  const i = index(Math.floor(x), Math.floor(z)), u = x-Math.floor(x), v = z-Math.floor(z);
  return (field[i]*(1-u)+field[i+1]*u)*(1-v) + (field[i+W]*(1-u)+field[i+W+1]*u)*v;
}

// The leading bore breaks, rebounds and settles. Upstream shallows empty
// first, leaving a narrowing tongue of moving water at the south grate.
export function floodHeight(x,z,t,at = arrival(x,z)) {
  const age = t-at, base = creekWaterY(z)-.55;
  if (age <= 0 || t >= FLOOD.duration) return base;
  const tail = Math.max(0,Math.min(1,(76-z)/150));
  const end = FLOOD.duration - 12*tail - Math.min(6,Math.abs(x)*.24);
  const fill = smooth(age/.85) * (1-smooth((t-end+14)/14));
  const bore = Math.sin(age*4.8 + x*.47) * .35 * Math.max(0,1-age/3);
  const draw = .85*smooth((t-19)/6)*Math.max(0,1-(x*x+(z-76)**2)/24);
  return base + fill*(FLOOD.depth+.55 + bore - draw);
}

// Mean waterline for splashes and immersion. The trailing surge recedes
// below the original bed, but the spring-fed creek never runs dry.
export function surfaceAt(x,z,t) {
  if (t >= FLOOD.delay && t < FLOOD.duration && pointInPoly(x,z)) {
    const y = floodHeight(x,z,t);
    if (y > creekWaterY(z) && y > terrain(x,z)+.02) return y;
  }
  return waterAt(x,z);
}

// Water effects use the sloping creek between floods. During a release
// search only the few metres of elevation that can contain the moving front.
export function surfaceHit(o,d,dist,t) {
  if (!(t>=FLOOD.delay && t<FLOOD.duration)) return waterHit(o,d,dist);
  const fall = -d.y-.014*d.z;
  if (fall <= .0001) return null;
  const above = o.y-creekWaterY(o.z);
  const start = Math.max(0,(above-FLOOD.depth-.4)/fall), end = Math.min(dist+.05,above/fall);
  const depth = s => o.y+s*d.y-(surfaceAt(o.x+s*d.x,o.z+s*d.z,t) ?? -Infinity);
  let last = start;
  for (let s=start;s<=end;s=Math.min(end,s+.75)) {
    if (depth(s)<=1e-6) {
      if (s===0 && depth(s)<0) return null;
      for (let i=0;i<6;i++) {
        const mid = (last+s)/2;
        if (depth(mid)>0) last=mid;
        else s=mid;
      }
      return { x:o.x+d.x*s, y:o.y+d.y*s, z:o.z+d.z*s, s };
    }
    if (s===end) break;
    last=s;
  }
  return null;
}
