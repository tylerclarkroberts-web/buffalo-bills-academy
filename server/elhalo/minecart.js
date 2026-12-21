// Distances run uphill from the mouth. Both clients and the match use this
// same rounded centreline for the rails, wheels, camera and swept contacts.
import { VOIDS, SECRET_HOLES, STATION, mineRoomAt, HALF_GAUGE } from './map.js';

// Keep the upper platform walkway clear when parked.
export const CART_OFFSET=1.92;
const runs = VOIDS[0].segs.slice(0,-1);
const points = [];
function add(x, y, z) {
  const prev = points.at(-1);
  const d = prev ? prev.d + Math.hypot(x-prev.x, y-prev.y, z-prev.z) : 0;
  points.push({ x, y, z, d });
}
add(SECRET_HOLES[0].x, runs[0].ay, runs[0].az);
for (const [i,s] of runs.entries()) {
  const next = runs[i+1];
  if (s===STATION) {
    // Ease onto a siding. The winch, parked cart and cable stay clear of the walkway to the ramp.
    for (let j=0;j<=24;j++) {
      const t=j/24, u=2+t*(s.len-2);
      const a=Math.max(0,Math.min(1,(u-3)/6)), side=CART_OFFSET*a*a*(3-2*a);
      add(s.ax+u*s.tx-side*s.tz,s.ay+u*(s.by-s.ay)/s.len,s.az+u*s.tz+side*s.tx);
    }
    break;
  }
  // Quadratic fillets tangent to both straights, including the change of grade.
  for (let j=0; j<=16; j++) {
    const u = j/16, a = 1.55*(1-u)**2, b = 1.55*u*u;
    add(s.bx-a*s.tx+b*next.tx, s.by-a*(s.by-s.ay)/s.len+b*(next.by-next.ay)/next.len,
      s.bz-a*s.tz+b*next.tz);
  }
}
export const RAIL_LENGTH = points.at(-1).d;
export const CART = { bottom: 2, top: RAIL_LENGTH-2.55, uphill: 4.2, downhill: 13, halfWidth: HALF_GAUGE+.07, halfLength: .79 };

function pointAt(d) {
  let lo=0, hi=points.length-1;
  while (hi-lo>1) {
    const mid=(hi+lo)>>1;
    if (points[mid].d < d) lo=mid;
    else hi=mid;
  }
  const a=points[lo], b=points[hi], u=Math.max(0,Math.min(1,(d-a.d)/(b.d-a.d)));
  return { x:a.x+(b.x-a.x)*u, y:a.y+(b.y-a.y)*u, z:a.z+(b.z-a.z)*u };
}

export function railAt(d, span=.48) {
  const p=pointAt(d), a=pointAt(d-span), b=pointAt(d+span);
  const len=Math.hypot(b.x-a.x,b.z-a.z);
  return { ...p, tx:(b.x-a.x)/len, tz:(b.z-a.z)/len, pitch:Math.atan2(b.y-a.y,len) };
}

// Inverse of railAt for the spillway. Keep the cut planes at the mouth
// and the foot of the stairs, so neither platform above the bore is wet.
export function railDistance({x,y,z}) {
  const first = points[0], top = points.at(-1);
  const end = runs.at(-1);
  if (x > top.x+.1 || y < first.y-.5 || y > top.y+end.ceil) return null;
  if (z < top.z+end.hw && (x-top.x)*end.tx+(z-top.z)*end.tz > 1e-6) return null;
  if (Math.abs(z-first.z)<runs[0].hw && x>first.x) return null;
  // Check containment against the walls used for movement, including the side
  // bays and 2-door flank loops. Outside a bend you can be next to the wall
  // but farther from the curved rails.
  if (!runs.some(s => {
    const u = Math.max(0,Math.min(s.len,(x-s.ax)*s.tx+(z-s.az)*s.tz));
    return (x-s.ax-u*s.tx)**2+(z-s.az-u*s.tz)**2 <= s.hw**2;
  }) && !mineRoomAt(x,z,y)) return null;
  let best = Infinity, distance = null;
  for (let i=1; i<points.length; i++) {
    const a=points[i-1], b=points[i], dx=b.x-a.x, dz=b.z-a.z;
    const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));
    const off=(x-a.x-t*dx)**2+(z-a.z-t*dz)**2;
    const height=y-a.y-t*(b.y-a.y);
    if (off >= best || height < -.5 || height > runs[0].ceil) continue;
    best=off;
    distance=a.d+t*(b.d-a.d);
  }
  return distance;
}

// Ramp up from rest and brake into each stop. No frame-by-frame integration
// so a player joining mid-ride sees the same cart from the first snapshot.
export function cartDistance(direction, age) {
  const speed=direction>0 ? CART.uphill : CART.downhill;
  const ramp=direction>0 ? .9 : 1.65;
  const length=CART.top-CART.bottom, duration=length/speed+ramp;
  const t=Math.max(0,Math.min(age,duration));
  const dist=t<ramp ? speed*t*t/(2*ramp)
    : t>duration-ramp ? length-speed*(duration-t)**2/(2*ramp)
    : speed*(t-ramp/2);
  return direction>0 ? CART.bottom+dist : CART.top-dist;
}

// At the two stations the track runs east/west. Leave a clear bypass on both sides.
export function parkedCart(d) {
  const {x,y,z}=railAt(d);
  return { x0:x-CART.halfLength, x1:x+CART.halfLength, z0:z-CART.halfWidth, z1:z+CART.halfWidth, y0:y, y1:y+1.02 };
}

// Wall-mounted call boxes at both platforms. The switch
// location used for ACTION is also the centre of the rendered button.
export const CALL_BOXES = [CART.bottom, CART.top].map((stop,i) => {
  const p = railAt(stop + (i ? .05 : .55));
  const side = i ? 1 : -1, reach = i ? STATION.hw+CART_OFFSET-.19 : 1.41;
  return { stop, x:p.x+side*p.tz*reach, z:p.z-side*p.tx*reach, y:p.y+1.18,
    yaw:Math.atan2(-side*p.tz,side*p.tx) };
});

export function stationState(stop, d, dir) {
  if (!dir) return d === stop ? 'parked' : 'call';
  return (dir > 0) === (stop === CART.top) ? 'arriving' : 'busy';
}
