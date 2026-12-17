// Distances run uphill from the mouth. Both clients and the match use this
// same rounded centreline for the rails, wheels, camera and swept contacts.
import { VOIDS, SECRET_HOLES } from './map.js';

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
  if (!next) { add(s.bx, s.by, s.bz); break; }
  // Quadratic fillets tangent to both straights, including the change of grade.
  for (let j=0; j<=16; j++) {
    const u = j/16, a = 1.55*(1-u)**2, b = 1.55*u*u;
    add(s.bx-a*s.tx+b*next.tx, s.by-a*(s.by-s.ay)/s.len+b*(next.by-next.ay)/next.len,
      s.bz-a*s.tz+b*next.tz);
  }
}
export const RAIL_LENGTH = points.at(-1).d;
export const CART = { bottom: 2, top: RAIL_LENGTH-2.55, uphill: 4.2, downhill: 13, halfWidth: .53, halfLength: .79 };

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

// Wall-mounted call boxes, clear of the winch and the timbers. The switch
// location used for ACTION is also the centre of the rendered button.
export const CALL_BOXES = [CART.bottom, CART.top].map((stop,i) => {
  const p = railAt(stop + (i ? .72 : .55));
  const side = i ? 1 : -1;
  return { stop, x:p.x+side*p.tz*1.41, z:p.z-side*p.tx*1.41, y:p.y+1.18,
    yaw:Math.atan2(-side*p.tz,side*p.tx) };
});

export function stationState(stop, d, dir) {
  if (!dir) return d === stop ? 'parked' : 'call';
  return (dir > 0) === (stop === CART.top) ? 'arriving' : 'busy';
}
