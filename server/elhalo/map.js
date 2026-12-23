// EL HALO horde map, shared by the server (collision, enemy routes, hit checks) and the client (world.js draws it).
// Pure data and maths: no three.js, no DOM. An organic winding canyon box at sunset: angled sandstone cliffs on every
// side (the visible rock face is the exact polygon the server collides with), an East Side Cave loop (La Cueva del Eco),
// a West High Cliff Pass (El Paso Alto), a spring waterfall in the north feeding a downhill creek through both forts'
// grated stone culverts into a south drainage cavern, three open buildings with roofs you can stand on (a climbable
// bell tower at La Misión, an upstairs and a balcony at La Mansión), and solid boulders clear of doorways and stairs.
// The bunker, dam and railway use shared blast doors.
// Units are metres; x runs across the canyon, z runs along it (north is -z).

import { surveyRailway, itinerary } from './railNetwork.js';
import { BUNKER, FURNITURE, BUNKER_MOUTHS, bunkerCell, bunkerFloor, bunkerPush } from './bunker.js';

export const BOUNDS = { x0: -41, x1: 45, z0: -76, z1: 76 };
export const STEP = 0.45;      // what you can walk up without jumping
export const CANYON_THICK = 8;
export const CANYON_Y0 = -20;
export const CANYON_Y1 = 42;

// ---- La Presa El Tapón: an arch dam across the north end, curved back into its reservoir (convex upstream, like a
// real one) and battered back as it rises, crest level with the canyon's rim. Its foot is the canyon's north edge, so
// the cliff line you collide with follows its curve. Pure data, so the server can one day stand players on its crest
// (a control room in the gatehouse, the gates thrown open). r, cx, cz: the plan circle; th: the half-angle it spans.
export const DAM = (() => {
  const r = 44.5, cx = 0.5, cz = -76 + r, th = Math.asin(19.5 / r);
  return { r, cx, cz, th, arcs: 10, crest: 26, road: 9, spill: 2.9 };
})();
// how far back from its foot (along its radius, into the reservoir) the dam's face stands at height y: sheer at the
// bottom, leaning back as it climbs and steepening toward the crest
export const damBack = (y) => { const h = Math.max(0, y - 1); return 0.36 * h - 0.0035 * h * h; };
// a point on the dam's face at plan angle a (0 = its middle) and height y, pushed out toward the canyon by out metres
export const damPoint = (a, y, out = 0) => { const r = DAM.r - 0.15 + damBack(y) - out; return [DAM.cx + r * Math.sin(a), DAM.cz - r * Math.cos(a)]; };
DAM.lip = DAM.crest - 1.2; // where the spillway's water comes out under the gatehouse bridge
DAM.chute = Math.asin(-DAM.cx / DAM.r); // the plan angle of the spillway, over the creek's head at x = 0

// Clockwise canyon perimeter polygon in (x, z), viewed from above (+x right, +z south/down).
// The north headwall holds the dam, the south one La Boca del Río; the four corners hold the tunnels; west bulges to El Paso Alto (-36),
// east bulges around La Cueva del Eco (+38), and widened amphitheatres frame both forts.
export const CANYON_POLY = [
  ...Array.from({ length: DAM.arcs + 1 }, (_, i) => { const a = -DAM.th + 2 * DAM.th * i / DAM.arcs; return [+(DAM.cx + DAM.r * Math.sin(a)).toFixed(3), +(DAM.cz - DAM.r * Math.cos(a)).toFixed(3)]; }),
  // Wide turning basins either side of each fort. Leave the bores, dam,
  // and both hidden entrances on their original cliff faces.
  [28, -66], [45, -55], [45, -40], [41, -26], [39, -19],
  [38, -9], [38, 10], [41, 21], [45, 32], [45, 55], [41, 58],
  [27, 66], [19, 76], [-20, 76], [-28, 66],
  [-41, 57], [-41, 40], [-38, 24], [-35, 17], [-36, 8], [-36, -8],
  [-35, -18], [-38, -27], [-41, -40], [-37, -56], [-27, -66],
];

// One outward-extruded cliff prism per perimeter edge.
export const CANYON_WALLS = CANYON_POLY.map(([ax, az], i) => {
  const [bx, bz] = CANYON_POLY[(i + 1) % CANYON_POLY.length];
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz) || 1;
  const tx = dx / len, tz = dz / len;
  const nx = dz / len, nz = -dx / len; // outward normal for clockwise polygon in (x, z)
  const cx = ax + nx * CANYON_THICK, cz = az + nz * CANYON_THICK;
  const ex = bx + nx * CANYON_THICK, ez = bz + nz * CANYON_THICK;
  return {
    ax, az, bx, bz, len, tx, tz, nx, nz, y0: CANYON_Y0, y1: CANYON_Y1, thick: CANYON_THICK, k: 'canyon',
    x0: Math.min(ax, bx, cx, ex), x1: Math.max(ax, bx, cx, ex),
    z0: Math.min(az, bz, cz, ez), z1: Math.max(az, bz, cz, ez),
  };
});

// ---- the four tunnels, one bored square into each corner's rock face (the diagonal walls). The horde comes out of
// all four; deliveries enter at the northwest and leave at the southwest. x, z: the middle of the mouth, on the cliff line.
// the wall that starts at the polygon corner (x, z)
export const wallAt = (x, z) => CANYON_WALLS.findIndex((w) => w.ax === x && w.az === z);
export const DAM_WALLS = Array.from({ length: DAM.arcs }, (_, i) => i);
const cornerTunnel = (id, x, z) => {
  const k = wallAt(x, z), w = CANYON_WALLS[k];
  return { id, wall: k, x: (w.ax + w.bx) / 2, z: (w.az + w.bz) / 2, nx: w.nx, nz: w.nz, tx: w.tx, tz: w.tz, width: 5.6, height: 5.4, depth: 11 };
};
export const TUNNELS = [cornerTunnel('noreste', 20, -71.5), cornerTunnel('sureste', 27, 66), cornerTunnel('suroeste', -20, 76), cornerTunnel('noroeste', -27, -66)];
export const TRUCK_TUNNEL = TUNNELS[3];

// Each bit opens one blast door. The gatehouse itself stays accessible.
export const SECRET = { crack: false, doors: 0, flood: 0, orbital: 0, radioOpen: true, parked: null };
const damAt = (a, r) => [+(DAM.cx + r * Math.sin(a)).toFixed(3), +(DAM.cz - r * Math.cos(a)).toFixed(3)];
DAM.rf = DAM.r - 0.15 + damBack(DAM.crest); // the face's line at the crest: the downstream parapet stands on it
// a chain of walkable segments through the rock: nodes [x, z, floor], a half-width and a headroom per segment (0: open
// above, a stairwell). The first node is a little way inside the canyon, so the way in overlaps the canyon floor.
function chain(id, gate, nodes, hw, ceil) {
  const segs = [];
  for (let i = 1; i < nodes.length; i++) {
    const [ax, az, ay] = nodes[i - 1], [bx, bz, by] = nodes[i], len = Math.hypot(bx - ax, bz - az);
    segs.push({ ax, az, ay, bx, bz, by, len, tx: (bx - ax) / len, tz: (bz - az) / len, hw: hw[i - 1], ceil: ceil[i - 1] });
  }
  return { id, gate, nodes, segs };
}
const CREST_Y = DAM.crest;
// The mine ramp follows the curve of the crest. Keep the winding room
// at its original elevation and ease the grade to zero at the upper lip.
export const MINE_RAMP={a0:-.42,a1:-.15,r:DAM.rf+4.35,hw:1.25,base:CREST_Y-4};
const ramp=MINE_RAMP;
const HATCH=[ramp.a0,ramp.a1].map(a=>[DAM.cx+ramp.r*Math.sin(a),DAM.cz-ramp.r*Math.cos(a)]);
export function rampFloor(a) {
  const t=Math.max(0,Math.min(1,(a-ramp.a0)/(ramp.a1-ramp.a0)));
  return t>=1 ? CREST_Y : ramp.base+(CREST_Y-ramp.base)*t*(.7+1.6*t-1.3*t*t);
}
// East works. Flat pump halls link straight runs of stairs. Both the
// door cuts and the stairs are drawn from these same travel segments.
const east = [damAt(.42,DAM.rf+6.2),damAt(.33,DAM.rf+6.2)];
export const PLANT = chain('central',null,[
  [43.5,-48,1.28],[50,-48,1.28],[55,-48,1.28],[55,-54,1.28],
  [55,-69,10.28],[55,-74.5,10.28],[49,-74.5,10.28],
  [35,-74.5,18.68],[32,-74.5,18.68],[32,east[0][1],18.68],[29,east[0][1],18.68],
  [...east[0],22],[...east[1],CREST_Y],
],[1.65,1.65,1.65,1.65,1.65,1.65,1.65,1.65,1.65,1.65,1.65,1.2],
  [3.7,6,6,3.7,6.8,6.8,3.7,5.3,5.3,5.3,3.2,0]);
export const MACHINES = [
  {room:0,x:57.6,z:-45},{room:0,x:52.4,z:-51.8},
  {room:1,x:52,z:-77.4},{room:1,x:58,z:-72},{room:1,x:58,z:-77.4},
];
export const PLANT_ROOMS = [
  {x0:50,x1:60,z0:-54,z1:-42,start:1,end:3},
  {x0:49,x1:61,z0:-80,z1:-69,start:4,end:6},
  {x0:29,x1:35,z0:-86.4,z1:-71,start:7,end:10},
];
for(const room of PLANT_ROOMS) {
  const hall=PLANT.segs[room.start];
  room.y=hall.ay;
  room.height=hall.ceil;
  for(let i=room.start;i<room.end;i++) PLANT.segs[i].room=room;
}
export const VOIDS = [
  // El Pasadizo: behind the stacked mine crates, north through the rock, round behind the north-west corner, into the
  // dam's body and up the curved ramp. Floors rise evenly from the crates to the winding room.
  (() => {
    const lo = 4.75, top = ramp.base, pts = [[-34.4, -4], [-45, -4], [-45, -16], [-45, -50], [-41, -64], [-36, -82], HATCH[0]];
    let run = 0; const len = [0]; for (let i = 2; i < pts.length; i++) { run += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); len.push(run); }
    const nodes = pts.map(([x, z], i) => [x, z, i < 2 ? lo : lo + (top - lo) * len[i - 1] / run]);
    nodes.push([...HATCH[1], CREST_Y]);
    return chain('pasadizo', null, nodes, [1.58, 1.58, 1.58, 1.58, 1.58, 1.58, ramp.hw], [3, 3, 3, 3, 3, 3, 0]);
  })(),
  PLANT,
];
// Widen just the upper platform, leaving the grade and stair centreline intact.
export const STATION = VOIDS[0].segs.at(-2);
STATION.hw = 3.1;
// Square the platform to the ramp so the entire doorway meets the slope.
export const stationEnd=Math.tan(ramp.a0-Math.atan2(STATION.tz,STATION.tx));
const prevRun=VOIDS[0].segs.at(-3);
const stationStart=(STATION.tx*prevRun.tz-STATION.tz*prevRun.tx)/(1+STATION.tx*prevRun.tx+STATION.tz*prevRun.tz);
export function mineRailFloor(x,z) {
  const a=Math.atan2(x-DAM.cx,DAM.cz-z);
  if(a>=ramp.a0) return rampFloor(a);
  const {u,v}=segLocal(STATION,x,z);
  const t=(v-u*stationStart)/(STATION.len+u*(stationEnd-stationStart));
  return STATION.ay+(STATION.by-STATION.ay)*Math.min(1,Math.max(0,t));
}
export const MINE_DOOR = { id:'mine', label:'KEEP OUT', x:STATION.bx-.64, z:STATION.bz,
  hw:1.17, floor:STATION.by-.12, height:2.73 };

// Local (u across west, v along uphill) helpers for El Pasadizo's side bays and 2-door flank loops.
// Expanding strictly to +u keeps the rail centreline, haul cable, and east canyon cliff untouched.
export const segLocal = (s, x, z) => ({ u: (x - s.ax) * s.tz - (z - s.az) * s.tx, v: (x - s.ax) * s.tx + (z - s.az) * s.tz });
export const segWorld = (s, u, v) => ({ x: s.ax + v * s.tx + u * s.tz, z: s.az + v * s.tz - u * s.tx });
export const segFloor = (s, v) => s.ay + (s.by - s.ay) * Math.max(0, Math.min(1, v / s.len));
function orientedPrism(s, u0, u1, v0, v1, y0, y1, extra = {}) {
  const o = segWorld(s, u0, v0), tx = s.tx, tz = s.tz, nx = s.tz, nz = -s.tx;
  const len = v1 - v0, thick = u1 - u0;
  const xs = [o.x, o.x + tx * len, o.x + nx * thick, o.x + tx * len + nx * thick];
  const zs = [o.z, o.z + tz * len, o.z + nz * thick, o.z + tz * len + nz * thick];
  return { s, u0, u1, v0, v1, ax: o.x, az: o.z, tx, tz, nx, nz, len, thick, y0, y1,
    x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs), ...extra };
}
export const MINE_ROOMS = [
  { id: 'bay1', seg: 2, v0: 2.0, v1: 10.0, u0: 1.58, u1: 4.6, ceil: 3.1 },
  { id: 'loop1', seg: 2, v0: 13.5, v1: 23.5, u0: 1.58, u1: 6.8, ceil: 3.1,
    pillar: { u0: 1.58, u1: 2.78, v0: 15.7, v1: 21.3 },
    sign: { u: 6.72, v: 18.5, lines: ['HERRAMIENTAS', 'NO TOCAR'] } },
  { id: 'bay2', seg: 3, v0: 2.0, v1: 10.5, u0: 1.58, u1: 4.6, ceil: 3.1 },
  { id: 'loop2', seg: 4, v0: 3.5, v1: 13.5, u0: 1.58, u1: 6.8, ceil: 3.1,
    pillar: { u0: 1.58, u1: 2.78, v0: 5.7, v1: 11.3 },
    sign: { u: 6.72, v: 8.5, lines: ['ALMUERZO · 1984', 'DEJADO AQUÍ'] } },
].map(rm=>{
  const s = VOIDS[0].segs[rm.seg];
  const rects = rm.pillar
    ? [
      { ua: 0, ub: rm.u1, va: rm.v0, vb: rm.pillar.v0, open: { u0: true, v1: true } },
      { ua: 0, ub: rm.u1, va: rm.pillar.v1, vb: rm.v1, open: { u0: true, v0: true } },
      { ua: rm.pillar.u1, ub: rm.u1, va: rm.v0, vb: rm.v1, open: {} },
    ]
    : [{ ua: 0, ub: rm.u1, va: rm.v0, vb: rm.v1, open: { u0: true } }];
  return { ...rm, s, rects };
});
export const MINE_PILLARS = MINE_ROOMS.filter((rm) => rm.pillar).map((rm) => {
  const p = rm.pillar;
  return orientedPrism(rm.s, p.u0, p.u1, p.v0, p.v1, segFloor(rm.s, p.v0) - 0.5, segFloor(rm.s, p.v1) + rm.ceil + 0.3, { k: 'mine_pillar', room: rm.id });
});
// Cover props in local (u, v) coordinates — all kept at u >= 2.0, clear of the cable railway.
const furnishings = [
  // bay1 (lower crate bay, seg 2)
  { room: 'bay1', k: 'crate', u0: 3.2, u1: 4.5, v0: 2.7, v1: 4.1, h: 1.85 },
  { room: 'bay1', k: 'crate', u0: 2.1, u1: 3.2, v0: 4.1, v1: 5.2, h: 1.05 },
  { room: 'bay1', k: 'barrel', u0: 3.8, u1: 4.5, v0: 6.0, v1: 7.3, h: 1.15 },
  { room: 'bay1', k: 'crate', u0: 2.2, u1: 3.5, v0: 7.8, v1: 9.1, h: 1.1 },
  // loop1 (tool & hoist room, seg 2) — clear 1.2m+ inner & outer lanes around the hoist
  { room: 'loop1', k: 'hoist', u0: 3.95, u1: 5.35, v0: 17.4, v1: 19.6, h: 1.85 },
  { room: 'loop1', k: 'bench', u0: 6.05, u1: 6.78, v0: 15.5, v1: 17.4, h: 0.95 },
  { room: 'loop1', k: 'barrel', u0: 6.05, u1: 6.75, v0: 13.7, v1: 14.9, h: 1.1 },
  { room: 'loop1', k: 'crate', u0: 5.65, u1: 6.75, v0: 22.2, v1: 23.3, h: 1.65 },
  // bay2 (upper timber bay, seg 3)
  { room: 'bay2', k: 'timber', u0: 2.2, u1: 3.6, v0: 2.9, v1: 4.8, h: 1.15 },
  { room: 'bay2', k: 'crate', u0: 3.2, u1: 4.52, v0: 5.5, v1: 7.0, h: 1.9 },
  { room: 'bay2', k: 'barrel', u0: 3.7, u1: 4.5, v0: 7.6, v1: 8.9, h: 1.12 },
  // loop2 (winch & surveyor room, seg 4) — clear 1.2m+ inner & outer lanes around the winch
  { room: 'loop2', k: 'winch', u0: 3.95, u1: 5.35, v0: 7.5, v1: 9.6, h: 1.8 },
  { room: 'loop2', k: 'crate', u0: 5.65, u1: 6.75, v0: 3.7, v1: 4.9, h: 1.55 },
  { room: 'loop2', k: 'bench', u0: 6.05, u1: 6.78, v0: 10.0, v1: 11.9, h: 0.95 },
  { room: 'loop2', k: 'timber', u0: 5.2, u1: 6.5, v0: 12.3, v1: 13.3, h: 0.9 },
];
export const MINE_PROPS = furnishings.map(p=>{
  const s=MINE_ROOMS.find(r=>r.id===p.room).s;
  const f=segFloor(s,(p.v0+p.v1)/2);
  return {...p,s,floor:f,prism:orientedPrism(s,p.u0,p.u1,p.v0,p.v1,f-.5,f+p.h,{k:`mine_${p.k}`,room:p.room,noStand:p.h>1.3})};
});
export const MINE_SOLIDS = MINE_PROPS.map(p=>p.prism);
export const MINE_PICKUPS = (() => {
  const spot = (id, u, v) => {
    const rm = MINE_ROOMS.find((r) => r.id === id), p = segWorld(rm.s, u, v);
    return [+(p.x.toFixed(2)), +(p.z.toFixed(2)), +(segFloor(rm.s, v).toFixed(2))];
  };
  return {
    ammo: [spot('loop1', 6.1, 18.5), spot('bay2', 2.9, 8.9)],
    nade: [spot('loop2', 6.1, 8.5)],
  };
})();
export function mineRoomAt(x, z, feet, pad = 0) {
  if (x>0) return null;
  for (const rm of MINE_ROOMS) {
    const { u, v } = segLocal(rm.s, x, z);
    if (v < rm.v0 - pad || v > rm.v1 + pad || u < rm.u0 - pad || u > rm.u1 + pad) continue;
    if (rm.pillar && u >= rm.pillar.u0 && u <= rm.pillar.u1 && v >= rm.pillar.v0 && v <= rm.pillar.v1) continue;
    const floor = segFloor(rm.s, v);
    if (feet !== undefined && (feet < floor - 1.3 || feet > floor + rm.ceil)) continue;
    return { room: rm, u, v, floor };
  }
  return null;
}
// La Cresta: the road along the dam's top, between its two parapets, end to end
export const CREST = { r0: DAM.rf + 0.45, r1: DAM.rf + DAM.road - 0.5, a0: -DAM.th + 0.004, a1: DAM.th - 0.004, y: CREST_Y };
// the holes the cliff face opens for the two ways in (world.js cuts them like the tunnels)
export const SECRET_HOLES = [
  { id: 'crack', x: -36, z: -4, wall: [-36, 8], hw: 1.62, floor: 4.75, height: 3.2, depth: 10 },
  ...BUNKER_MOUTHS.map(h=>h.south ? {...h,hw:5} : h),
  { id:'central',x:45,z:-48,wall:[45,-55],hw:1.65,floor:1.28,height:3.7,depth:18 },
];
export const CRACK = { x: -35.6, z: -4, y: 4.75, blast: 3.6 }; // a blast this near opens it
export const ORBITAL = { warn: 7.5, barrage: 15, duration: 25, impacts: 64, blastRadius: 18, damage: 2200, bigDamage: 3600 };
// The control room opens directly onto the east end of the crest.
export const GATEHOUSE = {x0:23.875,x1:30.925,z0:-82,z1:-76.6,y:CREST_Y,
  h:3.6,wall:.25,door:{z0:-80.35,z1:-78.15}};
export const LOOKOUT = {sill:.92,lintel:2.7,posts:[.3,1.74,4.66,6.75].map(dx=>GATEHOUSE.x0+dx),half:.065};
export const LEVER = {x:GATEHOUSE.x0+4.05,z:GATEHOUSE.z0+.7,y:GATEHOUSE.y,range:1.5};
export const APRON = {x0:17.55,x1:GATEHOUSE.x1,z0:GATEHOUSE.z0,z1:GATEHOUSE.z1,y:CREST_Y};
// LA ABUELA projects out between the last two east piers. The clear floor
// inside the low curb overlaps the crest, so a full body can cross the join.
export const GUN_DECK = { a0:.283, a1:.377, r0:DAM.rf-3.25, r1:DAM.rf+2.4, curb:.26 };
// Same arc sections as the rendered cantilever. Include the steel lip and
// the short overlap with the crest, without sealing the open air beside it.
export const GUN_SLAB = { r0:GUN_DECK.r0-.22, r1:DAM.rf+.04, a0:GUN_DECK.a0-.004, a1:GUN_DECK.a1+.004, depth:.54 };
// Walkable header above the permanent centre spillway, below the crest road.
export const SPILL_SLAB = { r0:DAM.rf-1.76, r1:DAM.rf+.1, a0:DAM.chute-.066,
  a1:DAM.chute+.066, y:DAM.lip+.38, depth:.31 };
const atSpill = p => p.a>=SPILL_SLAB.a0 && p.a<=SPILL_SLAB.a1;
const overSpill = p => p.r>=SPILL_SLAB.r0 && p.r<=SPILL_SLAB.r1 && atSpill(p);
export const MINIGUN = (() => {
  const a = (GUN_DECK.a0 + GUN_DECK.a1)/2, r = GUN_DECK.r0 + .58;
  const [x,z] = damAt(a,r), [sx,sz] = damAt(a,r+.82), [mx,mz] = damAt(a,DAM.rf+2.35);
  return { x, z, sx, sz, y:CREST_Y, pivot:1.42, a, yaw:Math.PI-a, range:1.6, approach:{x:mx,z:mz} };
})();
// The front knocks players downstream once. Only continuous submersion costs health.
export const FLOOD = { delay: 2.6, speed: 10.5, depth: 3.2, z0: -74, duration: 41, pvpCooldown: 4 * 60, shove: 2.4, drownSecs: 3 };
export const floodFront = (since) => FLOOD.z0 + Math.max(0, since - FLOOD.delay) * FLOOD.speed;
export const floodLevel = (z) => creekWaterY(z) + FLOOD.depth;
// The observation slots stop bodies while the steel frame stops shots.
const gh=GATEHOUSE, ghTop=gh.y+gh.h;
// The shoulder drops away from the lookout towards the northeast train portal.
// Use the same plane for shots and the visible top of the sandstone.
const bankSlope=1.18;
export const eastBankTop=x=>gh.y-.25+bankSlope*(x-26.4);
// A pier is one chord across the curved dam. Use its local axes for
// sliding, footing and shots, including the overhang of the cap.
function crestBlock(a,half,r0,r1,y0,y1) {
  const s={ax:DAM.cx,az:DAM.cz,tx:Math.cos(a),tz:Math.sin(a)};
  const width=(r0+r1)*.5*Math.sin(half);
  return orientedPrism(s,r0*Math.cos(half),r1*Math.cos(half),-width,width,y0,y1,{a,half,r0,r1});
}
export const DAM_PIERS = [-.4,-.26,-.12,.12,.26].map(a=>({
  a,
  shaft:crestBlock(a,.018,DAM.rf-1.3,DAM.rf+1.2,CREST.y-7.5,CREST.y+3),
  cap:crestBlock(a,.021,DAM.rf-1.45,DAM.rf+1.35,CREST.y+3,CREST.y+3.35),
}));
const crestBlocks = [
  ...DAM_PIERS.flatMap(p=>[p.shaft,p.cap]),
  // Closed end of the recessed west ramp and the two spillway cheeks.
  crestBlock(ramp.a0-.001,.001,ramp.r-ramp.hw,ramp.r+ramp.hw,CREST.y,CREST.y+1),
  ...[-1,1].map(side=>crestBlock(DAM.chute+side*.062,.006,DAM.rf-.7,DAM.rf-.1,CREST.y-.8,CREST.y+1.08)),
];
export const DAM_SOLIDS = [
  {x0:gh.x0,x1:gh.x1,z0:gh.z0,z1:gh.z0+gh.wall},
  {x0:gh.x0,x1:gh.x0+gh.wall,z0:gh.door.z1,z1:gh.z1},
  {x0:gh.x0,x1:gh.x1,z0:gh.z1-gh.wall,z1:gh.z1,lookout:true},
  {x0:gh.x0,x1:gh.x0+gh.wall,z0:gh.z0,z1:gh.door.z0,westWindow:true},
  {x0:gh.x1-gh.wall,x1:gh.x1,z0:gh.z0,z1:gh.z1},
].map(b=>({...b,y0:gh.y-.2,y1:ghTop,k:'gatehouse',b:'presa',solid:true}));
DAM_SOLIDS.push(
  ...[-.33,-.19,.19].map(a=>{
    const [x,z]=damPoint(a,CREST.y);
    return {x,z,r:.07,y0:CREST.y+1.1,y1:CREST.y+3.2,noStand:true};
  }),
  {...APRON,y0:CREST_Y-1.2,y1:CREST_Y,over:true,noStand:true},
  {x0:APRON.x0,x1:gh.x0,z0:gh.z1-.14,z1:gh.z1,y0:gh.y,y1:gh.y+1.01,guard:true,noStand:true},
  {x0:LEVER.x-.7,x1:LEVER.x+.7,z0:gh.z0+gh.wall,z1:gh.z0+gh.wall+.4,y0:gh.y,y1:gh.y+1.5},
  {x0:LEVER.x-.55,x1:LEVER.x+.55,z0:gh.z0+gh.wall,z1:gh.z0+gh.wall+.12,y0:gh.y+1.5,y1:gh.y+2.3},
  {x0:LEVER.x-2.48,x1:LEVER.x-.81,z0:gh.z0+gh.wall,z1:gh.z0+gh.wall+.26,y0:gh.y+.29,y1:gh.y+2.57},
  {x0:gh.x1-gh.wall-1.28,x1:gh.x1-gh.wall-.15,z0:gh.z1-gh.wall-1.04,z1:gh.z1-gh.wall-.44,y0:gh.y,y1:gh.y+.8},
  {x0:gh.x0,x1:gh.x0+gh.wall,z0:gh.door.z0,z1:gh.door.z1,y0:gh.y+2.55,y1:ghTop},
  {x0:gh.x0-.23,x1:gh.x1+.23,z0:gh.z0-.24,z1:gh.z1+.24,y0:ghTop,y1:ghTop+.3},
);
// Only the stack at the lower entrance seals the mine. The crest stair and the bore behind
// it are walkable even before the first explosion.
export const MINE_CRATES = {
  x0:-36.67,x1:-35.57,z0:CRACK.z-1.58,z1:CRACK.z+1.58,
  y0:CRACK.y-.59,y1:CRACK.y+3,k:'mineCrates',gate:'crack',
};

export const crestPolar = (x, z) => ({ r: Math.hypot(x - DAM.cx, z - DAM.cz), a: Math.atan2(x - DAM.cx, DAM.cz - z) });
export const onGunDeck = p => p.r >= GUN_DECK.r0 && p.r <= GUN_DECK.r1 && p.a >= GUN_DECK.a0 && p.a <= GUN_DECK.a1;
export const onMineRamp=({a,r})=>a>=ramp.a0 && a<ramp.a1 && Math.abs(r-ramp.r)<ramp.hw;
function inHatch(x,z) {
  if (onMineRamp(crestPolar(x,z))) return true;
  const h=PLANT.segs.at(-1);
  const u=(x-h.ax)*h.tx+(z-h.az)*h.tz;
  return u>0 && u<h.len && Math.abs((x-h.ax)*h.tz-(z-h.az)*h.tx)<h.hw;
}

function voidsAt(x, z, feet, out = []) {
  if (feet>=CREST.y-.45 && x>=APRON.x0 && x<=APRON.x1 && z>=APRON.z0 && z<=APRON.z1) {
    const inside=x>=gh.x0 && feet<ghTop;
    out.push({v:APRON,y:CREST.y,ceil:inside ? ghTop : Infinity,enclosed:inside});
  }
  const room=bunkerCell(x,z);
  if(room && feet>=bunkerFloor(x,z,room)-1.7 && feet<=room.roof) {
    out.push({v:BUNKER, gate:null, y:bunkerFloor(x,z,room), ceil:room.roof, enclosed:true});
  }
  for (const v of VOIDS) for (const sg of v.segs) { // every stretch it is in: at a bend or the foot of the stair, more than one
    if (sg.room) {
      const r=sg.room;
      if (sg===v.segs[r.start] && x>=r.x0-.4 && x<=r.x1+.4 && z>=r.z0-.4 && z<=r.z1+.4 &&
          feet>=r.y-1.3 && feet<=r.y+r.height)
        out.push({v,gate:null,y:r.y,ceil:r.y+r.height,enclosed:true});
      continue;
    }
    if(v===PLANT) {
      if (feet>=CREST.y-.05 && !inHatch(x,z)) continue;
      const along=(x-sg.ax)*sg.tx+(z-sg.az)*sg.tz;
      // The two stairs meet at an angle. Allow the body radius around
      // their common landing so crossing the corner cannot lose the floor.
      const join=sg===PLANT.segs.at(-1) ? .58 : .08;
      if(along< -join || along>sg.len+.08) continue;
    }
    if (sg===VOIDS[0].segs.at(-1)) {
      const p=crestPolar(x,z);
      if (p.a>=ramp.a0-.012 && p.a<=ramp.a1+.009 && Math.abs(p.r-ramp.r)<ramp.hw+.6) {
        const y=mineRailFloor(x,z);
        if(feet>=y-1.3 && feet<=CREST.y+9)
          out.push({v,y,ceil:Infinity,enclosed:true});
      }
      continue;
    }
    if (sg===STATION && (x>sg.bx+.05 || (x<sg.ax && Math.abs(z-sg.bz)>1.6))) continue;
    const u = Math.max(0, Math.min(sg.len, (x - sg.ax) * sg.tx + (z - sg.az) * sg.tz));
    const y=sg===STATION && x>sg.bx-1.45 ? mineRailFloor(x,z) : sg.ay+(sg.by-sg.ay)*u/sg.len;
    if (Math.hypot(x - (sg.ax + sg.tx * u), z - (sg.az + sg.tz * u)) - sg.hw > 0.8) continue;
    if (feet < y - 1.3 || feet > y + (sg.ceil ? Math.max(2.9, sg.ceil) : 9)) continue; // an open stairwell takes anyone over it, down the stairs
    out.push({ v, gate: v.gate, y, ceil: sg.ceil ? y + sg.ceil : Infinity, enclosed: true });
  }
  const mr = mineRoomAt(x, z, feet, 0.8);
  if (mr) out.push({ v: VOIDS[0], gate: null, y: mr.floor, ceil: mr.floor + mr.room.ceil, enclosed: true });
  const p = crestPolar(x, z);
  if (overSpill(p) && feet >= SPILL_SLAB.y-STEP && feet <= CREST.y+9)
    out.push({ v:SPILL_SLAB, gate:null, y:SPILL_SLAB.y, ceil:Infinity, enclosed:false });
  if (onGunDeck(p) && feet >= CREST.y - .5 && feet <= CREST.y + 9)
    out.push({ v:GUN_DECK, gate:null, y:CREST.y, ceil:Infinity, enclosed:false });
  if (p.r >= CREST.r0 - 0.6 && p.r <= CREST.r1 + 0.6 && Math.abs(p.a) <= CREST.a1 + 1 / p.r && feet >= CREST.y - 1.5 && feet <= CREST.y + 9 && !inHatch(x, z))
    out.push({ v: CREST, gate: null, y: CREST.y, ceil: Infinity, enclosed: false });
  return out;
}
const isOpen = (q) => !q.gate || SECRET[q.gate];
// Check overhead cover separately from radial splash LOS through doors and windows.
export function inOrbitalShelter(x, y, z) {
  if (inRadio(x,y,z)) return true;
  if(x<-28 && SHELVES.some(b=>x>=b.x0 && x<=b.x1 && z>=b.z0 && z<=b.z1 && y<b.y0))return true;
  const b = buildingAt(x,z), roof = CAVE.roof;
  if (b && y < padOf(b).y + b.h - .35) return true;
  if (x >= roof.x0 && x <= roof.x1 && z >= roof.z0 && z <= roof.z1 &&
      y < terrain(CAVE.mid.x,CAVE.mid.z) + roof.clearH) return true;
  for (const q of voidsAt(x, z, y)) if (q.enclosed && isOpen(q) && Number.isFinite(q.ceil)) return true;
  return false;
}
// Air between the sloping downstream face and its footprint. Clear the parapet
// first. Once over the edge, sliding down the concrete returns you to the canyon.
function damAir(x, z, feet) {
  if (feet < 5 || z > -68) return null; // leave the canyon floor and its collision radius intact
  const p = crestPolar(x, z);
  if (Math.abs(p.a) > DAM.th - .025 || p.r < DAM.r - 1) return null;
  if (onGunDeck(p) && feet >= CREST.y - .5) return null;
  if (overSpill(p) && feet >= SPILL_SLAB.y-STEP) return null;
  // Leave room to step down off the back of the parapet without the crest
  // snapping the body inward the instant the feet drop below the cap.
  const lip = feet >= CREST_WALL.y || (p.r >= CREST_WALL.r1 && feet + STEP >= CREST_WALL.y);
  const limit = lip ? CREST.r0 + 1 : slideRadius(feet);
  return p.r <= limit ? { ...p, limit, lip } : null;
}
// A chord just in front of the curved concrete. Apply gravity's sideways
// displacement once per fall step, even after the player releases forward.
function slideRadius(y) {
  const t = Math.max(0, Math.min(1, (y-5)/(CREST.y-5)));
  return DAM.r - .2 + (DAM.rf - DAM.r - .1)*t;
}
export function slideDam(o, r, from, to) {
  if (to >= from) return false;
  const air = damAir(o.x, o.z, from);
  if (!air || air.r > DAM.rf - .3 || to >= CREST.y + 1.1) return false;
  const radius = Math.min(air.r,slideRadius(to)-r);
  o.x = DAM.cx + radius*Math.sin(air.a);
  o.z = DAM.cz - radius*Math.cos(air.a);
  return true;
}
export function inVoid(x, z, feet) { return voidsAt(x, z, feet).some(isOpen) || !!damAir(x, z, feet); }
// the floor of the open carved place under (x, z), the highest one you could be standing on; null where there is none
export function voidFloor(x, z, feet) {
  let h = null;
  for (const q of voidsAt(x, z, feet)) if (isOpen(q) && q.y <= feet + STEP && (h === null || q.y > h)) h = q.y;
  return h;
}
// push a circle of radius r, feet at `feet`, back inside wherever it may be: the canyon, or an open carved place.
// Whichever needs the smaller nudge wins, so the way in from the canyon is seamless.
function voidPush(v, o, r) {
  if(v===BUNKER) return bunkerPush(o,r);
  if(v===APRON) return {
    x:Math.max(v.x0+r,Math.min(v.x1-r,o.x)),
    z:Math.max(v.z0+r,Math.min(v.z1-r,o.z)),
  };
  if (v === CREST || v === GUN_DECK || v === SPILL_SLAB) {
    const p = crestPolar(o.x, o.z), rr = Math.max(v.r0 + r, Math.min(v.r1 - r, p.r)), pad = r / rr, a = Math.max(v.a0 + pad, Math.min(v.a1 - pad, p.a));
    return { x: DAM.cx + rr * Math.sin(a), z: DAM.cz - rr * Math.cos(a) };
  }
  let best = null;
  for (const s of v.segs) {
    if(s===VOIDS[0].segs.at(-1)) {
      const p=crestPolar(o.x,o.z);
      const a=Math.max(ramp.a0,Math.min(ramp.a1,p.a));
      const radius=Math.max(ramp.r-ramp.hw+r,Math.min(ramp.r+ramp.hw-r,p.r));
      const x=DAM.cx+radius*Math.sin(a),z=DAM.cz-radius*Math.cos(a);
      const m=Math.hypot(x-o.x,z-o.z);
      if(!best || m<best.m) best={x,z,m};
      continue;
    }
    if(s.room) {
      const b=s.room, x=Math.max(b.x0+r,Math.min(b.x1-r,o.x)), z=Math.max(b.z0+r,Math.min(b.z1-r,o.z));
      const m=Math.hypot(x-o.x,z-o.z);
      if(!best || m<best.m) best={x,z,m};
      continue;
    }
    const u = Math.max(0, Math.min(s.len, (o.x - s.ax) * s.tx + (o.z - s.az) * s.tz)), cx = s.ax + s.tx * u, cz = s.az + s.tz * u;
    const dx = o.x - cx, dz = o.z - cz, d = Math.hypot(dx, dz), room = Math.max(0, s.hw - r);
    const q = d <= room ? { x: o.x, z: o.z } : d > 1e-9 ? { x: cx + dx / d * room, z: cz + dz / d * room } : { x: cx, z: cz };
    if (s===STATION) {
      if (Math.abs(o.z-MINE_DOOR.z)>MINE_DOOR.hw-r) q.x=Math.min(q.x,MINE_DOOR.x-.16-r);
      // At the other end the old bore bends south through the timber portal.
      const along=(q.x-s.ax)*s.tx+(q.z-s.az)*s.tz, off=(q.x-s.ax)*s.tz-(q.z-s.az)*s.tx;
      if (Math.abs(off)>1.58-r) q.x+=Math.max(0,.77*off+r+.12-along);
    }
    const m = Math.hypot(q.x - o.x, q.z - o.z);
    if (!best || m < best.m) best = { ...q, m };
  }
  if (v === VOIDS[0]) {
    for (const rm of MINE_ROOMS) {
      const { u, v: lv } = segLocal(rm.s, o.x, o.z);
      if (lv < rm.v0 - 0.8 || lv > rm.v1 + 0.8 || u < -rm.s.hw || u > rm.u1 + 0.8) continue;
      for (const rc of rm.rects) {
        const cu = Math.max(rc.ua + (rc.open.u0 ? 0 : r), Math.min(rc.ub - (rc.open.u1 ? 0 : r), u));
        const cv = Math.max(rc.va + (rc.open.v0 ? 0 : r), Math.min(rc.vb - (rc.open.v1 ? 0 : r), lv));
        const w = segWorld(rm.s, cu, cv), m = Math.hypot(w.x - o.x, w.z - o.z);
        if (!best || m < best.m) best = { x: w.x, z: w.z, m };
      }
      if (rm.pillar && best) {
        const bp = segLocal(rm.s, best.x, best.z);
        const pq = pushOut(bp.u, bp.v, r, { x0: rm.pillar.u0, x1: rm.pillar.u1, z0: rm.pillar.v0, z1: rm.pillar.v1 });
        if (pq) {
          const w = segWorld(rm.s, pq.x, pq.z);
          best = { x: w.x, z: w.z, m: Math.hypot(w.x - o.x, w.z - o.z) };
        }
      }
    }
  }
  return best;
}
// The side rails around the east opening keep crossing traffic on the
// road. Enter the flight through the upper landing at its west end.
function eastRail(o,r) {
  const h=PLANT.segs.at(-1);
  const u=(o.x-h.ax)*h.tx+(o.z-h.az)*h.tz;
  const v=(o.x-h.ax)*h.tz-(o.z-h.az)*h.tx;
  if(u< -r || u>h.len+r) return;
  const side=Math.sign(v)||1;
  const nearest=Math.min(h.len,Math.max(0,u));
  const dx=u-nearest, dz=v-side*h.hw;
  const dist=Math.hypot(dx,dz);
  if(dist<r+.05 && dist>0) {
    const scale=(r+.05)/dist-1;
    o.x+=(dx*h.tx+dz*h.tz)*scale;
    o.z+=(dx*h.tz-dz*h.tx)*scale;
  }
}
export function boundsCollide(o, r, feet) {
  // The apron overlaps the crest and gun deck. Keep the west edge open.
  if(feet>=CREST.y-.45 && o.x>=APRON.x0 && o.x<=APRON.x1 && o.z>=APRON.z0 && o.z<=APRON.z1) {
    o.z=Math.min(o.z,APRON.z1-r);
    return o;
  }
  // Enter the recessed ramp at its uphill end, flush with the crest road.
  if (feet>=CREST.y-.45 && o.x< -6 && o.z< -79) {
    const p=crestPolar(o.x,o.z), off=p.r-ramp.r;
    if (p.a>ramp.a0 && p.a<ramp.a1 && Math.abs(off)<ramp.hw+r &&
        (Math.abs(off)>ramp.hw || feet>rampFloor(p.a)+.55)) {
      const radius=ramp.r+Math.sign(off||1)*(ramp.hw+r);
      o.x=DAM.cx+radius*Math.sin(p.a);
      o.z=DAM.cz-radius*Math.cos(p.a);
    }
  }
  if (o.x>16 && o.z<-78 && feet>=CREST.y-.4 && feet<CREST.y+1) eastRail(o,r);
  const air = feet === undefined ? null : damAir(o.x, o.z, feet);
  if (feet > CREST.y + GUN_DECK.curb && onGunDeck(crestPolar(o.x,o.z))) return o;
  if (feet >= SPILL_SLAB.y-STEP && o.z < -68) {
    const p = crestPolar(o.x, o.z);
    if (overSpill(p)) {
      // The header overlaps the dam, but is too low to step onto the crest.
      // Keep the body outside the skirt and parapet until it clears the top.
      const limit = CREST_WALL.skirt - r;
      if (feet + STEP < CREST_WALL.y && p.r > limit) {
        o.x = DAM.cx + limit * Math.sin(p.a);
        o.z = DAM.cz - limit * Math.cos(p.a);
      }
      return o;
    }
  }
  if (air) {
    if (!air.lip && air.r > air.limit - r) {
      o.x = DAM.cx + (air.limit - r) * Math.sin(air.a);
      o.z = DAM.cz - (air.limit - r) * Math.cos(air.a);
    }
    return o;
  }
  const was = { x: o.x, z: o.z };
  // A circle reaches the cliff before its centre crosses the mouth.
  // Keep the sides solid up to the jamb while passing the face.
  if (feet !== undefined) for (const h of BUNKER_MOUTHS) {
    const across=h.south ? o.z-h.z : o.x-h.x;
    const along=h.south ? o.x-h.x : o.z-h.z;
    if (across>=-r && across<0 && Math.abs(along)<=h.hw-r &&
        feet>=h.floor-1 && feet<h.floor+h.height) return o;
  }
  canyonCollide(o, r);
  const moved = Math.hypot(o.x - was.x, o.z - was.z);
  if (moved < 1e-6 || feet === undefined) return o;
  let best = null;
  for (const q of voidsAt(was.x, was.z, feet)) {
    if (!isOpen(q)) continue;
    const p = voidPush(q.v, was, r), m = Math.hypot(p.x - was.x, p.z - was.z);
    if (m < moved && (!best || m < best.m)) best = { ...p, m };
  }
  if (best) { o.x = best.x; o.z = best.z; }
  return o;
}
// a point (a muzzle, an eye) inside an enclosed carved place: the passage or the bunker
// The open stairs stop enclosing a shot at deck height, even while the
// shooter's feet are still on the last few steps.
const enclosedAt = (p) => voidsAt(p.x, p.z, p.y - 1.6).find((q) => p.y<CREST.y && q.enclosed && isOpen(q) && p.y > q.y && p.y < q.ceil) || null;

export function pointInPoly(x, z, poly = CANYON_POLY) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi + 1e-18) + xi) inside = !inside;
  }
  return inside;
}
function closestEdge(x, z) {
  let best = null, bd = Infinity, bcx = x, bcz = z;
  for (const w of CANYON_WALLS) {
    const u = Math.max(0, Math.min(w.len, (x - w.ax) * w.tx + (z - w.az) * w.tz));
    const cx = w.ax + w.tx * u, cz = w.az + w.tz * u, d = Math.hypot(x - cx, z - cz);
    if (d < bd) { bd = d; best = w; bcx = cx; bcz = cz; }
  }
  return { w: best, d: bd, cx: bcx, cz: bcz };
}
// Exact interior safe-distance table (2m cells): if a cell center is inside CANYON_POLY at distance d
// from every wall, then by the triangle inequality every point in that cell is strictly inside and at
// least (d - sqrt(2)) from every wall. Lets hills(), inCanyon(), canyonCollide() and pointInPoly()
// skip the polygon/wall scans for interior canyon points with zero approximation.
const SAFE_CELL = 2, SAFE_X0 = Math.floor(BOUNDS.x0) - 2, SAFE_Z0 = Math.floor(BOUNDS.z0) - 2;
const SAFE_NX = Math.ceil((BOUNDS.x1 + 2 - SAFE_X0) / SAFE_CELL);
const SAFE_NZ = Math.ceil((BOUNDS.z1 + 2 - SAFE_Z0) / SAFE_CELL);
const SAFE_DIST = new Float32Array(SAFE_NX * SAFE_NZ);
for (let iz = 0; iz < SAFE_NZ; iz++) {
  const cz = SAFE_Z0 + (iz + 0.5) * SAFE_CELL;
  for (let ix = 0; ix < SAFE_NX; ix++) {
    const cx = SAFE_X0 + (ix + 0.5) * SAFE_CELL;
    if (pointInPoly(cx, cz)) {
      const d = closestEdge(cx, cz).d - 1.42;
      if (d > 0) SAFE_DIST[iz * SAFE_NX + ix] = d;
    }
  }
}
function safeInsideDist(x, z) {
  const ix = Math.floor((x - SAFE_X0) / SAFE_CELL), iz = Math.floor((z - SAFE_Z0) / SAFE_CELL);
  if (ix < 0 || ix >= SAFE_NX || iz < 0 || iz >= SAFE_NZ) return 0;
  return SAFE_DIST[iz * SAFE_NX + ix];
}
export function canyonOutDist(x, z) {
  if (safeInsideDist(x, z) > 0) return 0;
  return pointInPoly(x, z) ? 0 : closestEdge(x, z).d;
}
export function canyonSpanX(z) {
  const xs = [];
  for (let i = 0, j = CANYON_POLY.length - 1; i < CANYON_POLY.length; j = i++) {
    const [x0, z0] = CANYON_POLY[j], [x1, z1] = CANYON_POLY[i];
    if ((z0 <= z && z1 > z) || (z1 <= z && z0 > z)) xs.push(x0 + ((z - z0) / (z1 - z0)) * (x1 - x0));
  }
  if (xs.length < 2) return [BOUNDS.x0 * 0.7, BOUNDS.x1 * 0.7];
  xs.sort((a, b) => a - b);
  return [xs[0], xs[xs.length - 1]];
}
export function inCanyon(x, z, r = 0) {
  const sd = safeInsideDist(x, z);
  if (sd > 0 && sd >= r) return true;
  const inside = sd > 0 || pointInPoly(x, z);
  if (r >= 0) return inside && closestEdge(x, z).d >= r - 1e-9;
  return inside || closestEdge(x, z).d <= -r + 1e-9;
}
export function clampInCanyon(o, r = 0) {
  return canyonCollide(o, r);
}
// Push a circle of radius r inside the rock face polygon. Used by collide, leap landings, launches, the jeep.
export function canyonCollide(o, r = 0) {
  const sd = safeInsideDist(o.x, o.z);
  if (sd > 0 && sd >= r) return o;
  if (!sd && !pointInPoly(o.x, o.z)) {
    const { w, cx, cz } = closestEdge(o.x, o.z);
    if (w) { const push = Math.max(r, 0.02); o.x = cx - w.nx * push; o.z = cz - w.nz * push; }
  }
  if (r <= 0) return o;
  for (let pass = 0; pass < 3; pass++) {
    for (const w of CANYON_WALLS) {
      const u = Math.max(0, Math.min(w.len, (o.x - w.ax) * w.tx + (o.z - w.az) * w.tz));
      const cx = w.ax + w.tx * u, cz = w.az + w.tz * u;
      const dx = o.x - cx, dz = o.z - cz, d = Math.hypot(dx, dz);
      if (d >= r) continue;
      if (!pointInPoly(o.x, o.z)) { o.x = cx - w.nx * r; o.z = cz - w.nz * r; }
      else if (d > 1e-6) { o.x = cx + (dx / d) * r; o.z = cz + (dz / d) * r; }
      else { o.x = cx - w.nx * r; o.z = cz - w.nz * r; }
    }
  }
  return o;
}

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

// ---- river: out of the dam's spillway at (0, -76), winding past buildings, strictly straight through both
// forts' grated culverts (|z| in [47.5..58.5]), dropping strictly downhill all the way to (0, +76).
const fortPinch = (z) => smooth((Math.abs(Math.abs(z) - 53) - 5.5) / 5.5) * smooth((75 - Math.abs(z)) / 6);
export const creekX = (z) => {
  // A long meander through the gardens, straightening before both grates.
  const bend = smooth((45 - Math.abs(z - 2)) / 42);
  return fortPinch(z) * (13.6 * bend + 1.25 * Math.sin((z + 9) * .143));
};
export const creekWaterY = (z) => 1.05 - (z + 76) * 0.014;
// La Bufadora feeds a shallow hot spring on the east bank. Only the
// central vent throws riders. The spring shares the creek's water plane.
export const BUFADORA = { x:6.65, z:40, r:2.2, pool:4.55 };
export const hotSpring = (x,z) => (x-BUFADORA.x)**2+(z-BUFADORA.z)**2 < BUFADORA.pool**2;
export const creekBedY = (z) => creekWaterY(z) - 0.42;
// the creek's surface over (x, z), or null where there is no water: the sheet reaches out until the bank climbs above it
export function waterAt(x, z) {
  if (z < BOUNDS.z0 - 1.5 || z > BOUNDS.z1 || (Math.abs(x - creekX(z)) > 4.8 && !hotSpring(x,z))) return null;
  const y = creekWaterY(z);
  return terrain(x, z) < y - 0.02 ? y : null;
}
// where a ray from o along unit d (falling) meets the creek's surface within dist, or null
export function waterHit(o, d, dist) {
  const fall = d.y + 0.014 * d.z; // the surface drops 0.014 m per metre south
  if (fall > -1e-4) return null;
  const s = (creekWaterY(o.z) - o.y) / fall;
  if (s < 0 || s > dist + 0.05) return null;
  const x = o.x + d.x * s, z = o.z + d.z * s, y = waterAt(x, z);
  return y === null ? null : { x, y, z, s };
}

// ---- landmarks: East Side Cave loop (La Cueva del Eco) and West High Cliff Pass (El Paso Alto)
export const CAVE = {
  pillar: { x0: 25.8, x1: 30.6, z0: -12.85, z1: 15.45 },
  roof: { x0: 25.8, x1: 45, z0: -54, z1: 54, clearH: 6.3 },
  northMouth: { x: 28.6, z: -15.2 },
  southMouth: { x: 28.6, z: 17.8 },
  mid: { x: 34.4, z: 1.5 },
};
// The side wall runs to the south corner. Leave the end arch open beside Arsenal 02.
export const CAVE_SPURS = [
  { ...CAVE.pillar, z0:-49, z1:-17.55 },
  CAVE.pillar,
  { ...CAVE.pillar, z0:20.15, z1:54 },
];
// Alternating backs of the alcoves leave a winding path round the
// central camouflage pickup. The two returns at either end frame the vault.
export const CAVE_FINS = [
  [28,32.8,-41,-34],[37.2,44,-28,-22],
  [28,33.35,-8.5,-4],[35.45,39.2,6,10],
  [28,36.45,24,29],[39.5,45,37,43],
  [25.8,31,-54,-52.8],[37.1,45,-54,-52.8],
  [28,31,52.8,54],[37.1,45,52.8,54],
].map(([x0,x1,z0,z1])=>({x0,x1,z0,z1}));
export const CAMO_SPOT = { x: CAVE.mid.x, z: CAVE.mid.z };
export const OVERSHIELD_SPOT = { x: -32.2, z: 0.0 };
export const RIDGE_PASS = { x0: -36, x1: -25.4, z0: -59, z1: 59, lift: 3.3 };
export const RIDGE_FACE = { x0: -28.8, x1: -27.4, z0: -51, z1: 51, h: 2.6 };
export const RIDGE_RAMP = { x0:-27.6, x1:-18.3, z:-9.2 };
export const LEDGES = [
  [-30.15,-41,4.45,3.45,1.22],[-29.65,-30.5,3.6,1.45,.93],
  [-30.2,-24,4.2,3.22,1.62],[-29.4,-15.6,3.08,2.04,.94],
  [-30.45,3.8,4.55,3.12,1.39],[-29.7,13,3.55,1.36,.94],
  [-30.25,28.5,4.4,3.45,1.38],[-29.45,36.5,3,1.38,.86],[-30,44,4.35,2.62,1.23],
];
// Roofs project out of the west wall above a clear strip along its base.
// x edge, north, south, underside and thickness, all in world metres.
const SHELVES = [
  [-28.8,-45,-34,7.32,3.65],[-29.1,-25.6,-18.3,7.08,2.46],
  [-30.3,-17.2,-12.8,7.48,1.96],[-29.35,2.3,10,7.23,2.54],
  [-29.85,27,35,6.72,3.31],[-31,42,47,5.77,2.31],
].map(([x1,z0,z1,y0,h])=>({
  x0:Math.min(canyonSpanX(z0)[0],canyonSpanX(z1)[0],canyonSpanX((z0+z1)/2)[0])-1.2,
  x1,z0,z1,y0,y1:y0+h,
}));

function ridgeLift(x,z) {
  const wx = 1 - smooth((x+28.6)/.9);
  return RIDGE_PASS.lift * wx * smooth((RIDGE_PASS.z1-Math.abs(z))/13);
}

function hills(x, z) {
  const grade = 1.62 - (z + 76) * 0.014;
  const wave = 0.48 * Math.sin(x * 0.16 + 0.8) * Math.cos(z * 0.06)
    + 0.38 * Math.sin(z * 0.09 + x * 0.04 + 1.3)
    + 0.22 * Math.cos(x * 0.29 - z * 0.13);
  // gentle cliff-foot scree rise near walls, damped inside the cave gallery, along the ridge pass, and at the creek/tunnel mouths
  const caveW = x > 24.5 ? smooth((x - 24.5) / 2.5) * smooth((59 - Math.abs(z)) / 4) : 0;
  const sd = safeInsideDist(x, z);
  let rim = 0;
  if (sd < 3.2) {
    const wallD = closestEdge(x, z).d;
    if (wallD < 3.2) {
      let tunnelFade = 1;
      for (let i = 0; i < TUNNELS.length; i++) {
        const t = TUNNELS[i];
        const f = smooth((Math.hypot(x - t.x, z - t.z) - t.width / 2 - 0.4) / 3.8);
        if (f < tunnelFade) tunnelFade = f;
      }
      rim = (3.2 - wallD) ** 2 * 0.08 * (1 - caveW) * tunnelFade;
    }
  }
  const endD = Math.max(0, Math.abs(z) - 67);
  let endBank = 0;
  if (endD > 0) {
    const creekFade = smooth((Math.abs(x - creekX(z)) - 2.6) / 4.2);
    let tunnelFade = 1;
    for (let i = 0; i < TUNNELS.length; i++) {
      const t = TUNNELS[i];
      const f = smooth((Math.hypot(x - t.x, z - t.z) - t.width / 2 - 0.4) / 3.8);
      if (f < tunnelFade) tunnelFade = f;
    }
    endBank = endD * endD * 0.025 * creekFade * tunnelFade;
  }
  let h = grade + wave * (1 - 0.75 * caveW) + rim + endBank + ridgeLift(x, z);
  h = Math.max(creekWaterY(z) + 0.22, h);
  if (caveW > 0) h = h + (grade + 0.05 - h) * caveW;
  return h;
}

function creekCut(x, z, h) {
  const d = Math.abs(x - creekX(z)), bed = creekBedY(z);
  const inFort = Math.abs(Math.abs(z) - 53) <= 5.6;
  const core = inFort ? 1.15 : 1.75, outer = inFort ? 2.3 : 4.6;
  if (d <= core) return bed;
  let bank = smooth((d - core) / (outer - core));
  const dx=x-BUFADORA.x, dz=z-BUFADORA.z;
  if (Math.abs(dx)<6 && Math.abs(dz)<6) {
    const shore=BUFADORA.pool-.52+.23*Math.sin(1.7*dx+.9*dz)+.17*Math.cos(1.4*dz-.6*dx);
    bank=Math.min(bank,smooth((Math.hypot(dx,dz)-shore+1.05)/1.5));
  }
  return bank===1 ? h : bed + (h - bed) * bank;
}

// ---- buildings. Openings: side n|s|e|w, u = metres from the low corner along that side, w = width.
export const BUILDINGS = [
  { id: 'mision', name: 'LA MISIÓN', en: 'THE MISSION', x0: -23.6, x1: -10, z0: -35.4, z1: -14.6, h: 6.1, wall: 0.45, open: true,
    openings: [{ side: 'e', u: 10.4, w: 2.8, door: true, top: 3.1 },
      { side: 'e', u: 2.2, w: 1.55, top: 2.65 }, { side: 'e', u: 18.6, w: 1.55, top: 2.65 },
      { side: 's', u: 4, w: 1.5, top: 2.65 }, { side: 's', u: 7.6, w: 2.2, door: true }, { side: 's', u: 11.4, w: 1.5, top: 2.65 },
      { side: 'n', u: 11.4, w: 1.5, top: 2.65 }],
    buy: { kind: 'ammo', x: -22.8, z: -25, label: 'MUNICIÓN', en: 'AMMO', cost: 500 } },
  // La Michoacana: a pink-and-white paletería. The storefront (two wide windows either side of the door) faces Main Street.
  { id: 'michoacana', name: 'LA MICHOACANA', en: 'THE MICHOACANA', x0: -23, x1: -10, z0: -2, z1: 8, h: 4.2, wall: 0.45, open: true,
    openings: [{ side: 'e', u: 2.3, w: 2.6 }, { side: 'e', u: 5, w: 1.8, door: true }, { side: 'e', u: 7.7, w: 2.6 }, { side: 'n', u: 7.0, w: 1.3 }, { side: 'n', u: 3.6, w: 1.8, door: true }, { side: 's', u: 2.5, w: 1.3 }],
    buy: { kind: 'ammo', x: -12.8, z: -1.2, label: 'MUNICIÓN', en: 'AMMO', cost: 500 } },
  // Two storeys: `floor` is the upstairs floor, reached by a stair inside; the balcony door (up, sill 0) opens over the porch.
  // An opening marked `up` is cut into the upper storey; one at the same u and w as a ground opening stacks above it.
  { id: 'mansion', name: 'LA MANSIÓN', en: 'THE MANSION', x0: -21, x1: -8, z0: 22, z1: 34, h: 6.0, floor: 3.0, wall: 0.45, open: true,
    openings: [{ side: 'e', u: 6, w: 2, door: true }, { side: 'e', u: 2.4, w: 1.3 }, { side: 'e', u: 9.0, w: 1.3 }, { side: 'n', u: 6.5, w: 1.3 }, { side: 'n', u: 10.5, w: 1.8, door: true }, { side: 's', u: 6.5, w: 1.3 }, { side: 'w', u: 6, w: 1.3 },
      { side: 'e', u: 6, w: 2, up: true, sill: 0, top: 2.4 }, { side: 'e', u: 2.4, w: 1.3, up: true }, { side: 'e', u: 9.0, w: 1.3, up: true },
      { side: 'n', u: 2.5, w: 1.3, up: true }, { side: 'n', u: 6.5, w: 1.3, up: true, sill: 0, top: 2.4 }, { side: 'n', u: 10.5, w: 1.8, up: true },
      { side: 's', u: 2.5, w: 1.3, up: true }, { side: 's', u: 6.5, w: 1.3, up: true }, { side: 's', u: 10.5, w: 1.3, up: true },
      { side: 'w', u: 3, w: 1.3, up: true }, { side: 'w', u: 9, w: 1.3, up: true }],
    buy: { kind: 'grenade', x: -16.5, z: 33.2, label: 'PIÑATAS', en: 'PIÑATAS', cost: 750 } },
];
// La Mansión upstairs: a stair along the south wall rising east, the stairwell cut out of the upper floor, and a
// balcony over the porch with a rail you can hop to jump down.
export const MANSION_STAIR = { x0: -14.85, x1: -8.45, z0: 31.65, z1: 33.55, n: 8 }; // treads wide and deep enough for the gordo, risers low enough for a slow frame
export const BALCONY = { x0: -8, x1: -6.4, z0: 22, z1: 33.4 };
export const NORTH_BALCONY = { x0: -21, x1: BALCONY.x1, z0: 19.6, z1: BALCONY.z0 };
export const MANSION_BRIDGE = { x0: RIDGE_FACE.x1, x1: NORTH_BALCONY.x0, z0: NORTH_BALCONY.z0, z1: NORTH_BALCONY.z1 };
// the way up for the horde: the foot of the stair, its top, off the top, the balcony door (in, then out)
export const MANSION_ROUTE = [{ x: -15.75, z: 32.6 }, { x: -9.0, z: 32.6 }, { x: -9.3, z: 30.6 }, { x: -9.6, z: 28 }, { x: -7.2, z: 28 }];
// The belfry shares the nave roof level. Its west arch opens into the
// stairwell, the south arch onto the clear roof walk from the rear crates.
export const TOWER = { id: 'tower', x0: -14.4, x1: -10, z0: -35.4, z1: -31, h: BUILDINGS[0].h + .3 };
export const TOWER_DECK = TOWER.h;
export const CLOCK = { ...TOWER, id: 'clock', z0: -19, z1: -14.6 };
export const TOWER_STAIR = { x0: -23.15, turn: -20.75, x1: TOWER.x0, z0: -34.95, bend: -32.75, z1: -27.15 };
export const REAR_CRATES = { x0: -25.8, x1: BUILDINGS[0].x0, z0: -23, z1: -15 };
export const CASES = [{ x0: -22.5, x1: -21.45, z0: 0.2, z1: 5.8, h: 1.05, glass: 'top' }, { x0: -17.5, x1: -12.5, z0: 6.65, z1: 7.5, h: 1.15, glass: 'front' }];
// West bank, clear of the truck lane.
export const ELOTE = { x: 2.4, z: 11, yaw: Math.PI * 0.25, range: 2.4 };
// Forts at each end, with stairs and cargo on opposite banks and a stone culvert through the middle.
export const FORTS = [
  { id: 'norte', name: 'FORTÍN NORTE', en: 'NORTH FORT', s: 1 },
  { id: 'sur', name: 'FORTÍN SUR', en: 'SOUTH FORT', s: -1 },
];
// North fort coordinates. The south layout rotates through 180 degrees.
const FORT_CARGO = { x0:-10.2, x1:-6, z0:-56.85, z1:-54.45 };
const FORT = { x0: -6, x1: 6, z0: -58, z1: -48, h: 3.2, wall: 0.5 };
const fortRect = (f) => (f.s > 0 ? { x0: FORT.x0, x1: FORT.x1, z0: FORT.z0, z1: FORT.z1 } : { x0: -FORT.x1, x1: -FORT.x0, z0: -FORT.z1, z1: -FORT.z0 });

// flattened pads under everything you build on (fort pads sit cleanly above creekWaterY)
const PADS = [
  ...BUILDINGS.map((b) => ({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 })),
  { ...REAR_CRATES, follow: 'mision' },
  ...FORTS.map((f) => { const r = fortRect(f); return { x0: r.x0 - 2.6, x1: r.x1 + 2.6, z0: r.z0, z1: r.z1, minY: creekWaterY((r.z0 + r.z1) / 2) + 0.36 }; }),
].map((p) => ({ ...p, y: Math.max(p.minY ?? -Infinity, Math.round(hills((p.x0 + p.x1) / 2, (p.z0 + p.z1) / 2) * 4) / 4) }));
const padOf = (r) => PADS.find((p) => !p.follow && p.x0 <= r.x0 && p.x1 >= r.x1 && p.z0 <= r.z0 && p.z1 >= r.z1);
for (const p of PADS) if (p.follow) p.y = padOf(BUILDINGS.find(b => b.id === p.follow)).y;

// Fortín Sur. The raised pad is one ordinary step from the terrace. The
// glass blocks fire from both sides. Leave a wide entrance facing the stairs.
export const FORT_DECK = FORT.h + .05;
export const RADIO = { x0:.15, x1:5.55, z0:48.44, z1:53.6, door0:50, door1:52.65,
  y:padOf(fortRect(FORTS[1])).y + FORT_DECK + .34, h:2.95, wall:.24, sill:.78, lintel:2.52 };
// The viewport is always ballistic glass. Only the west shutter moves.
export const RADIO_DOOR = {
  x0:RADIO.x0, x1:RADIO.x0+RADIO.wall, z0:RADIO.door0, z1:RADIO.door1,
  y0:RADIO.y-.04, y1:RADIO.y+2.55, k:'shutter', gate:'radioOpen',
};
export const BLAST_DOORS = [...BUNKER_MOUTHS, SECRET_HOLES.find(h=>h.id==='central'), MINE_DOOR].map((h,i)=>{
  const dx=h.south ? h.hw : .19, dz=h.south ? .19 : h.hw;
  return {...h, bit:1<<i, x0:h.x-dx, x1:h.x+dx, z0:h.z-dz, z1:h.z+dz,
    y0:h.floor-.35, y1:h.floor+h.height };
});
export const GATED = [MINE_CRATES, RADIO_DOOR, ...BLAST_DOORS];
const gateShut = c => c.bit ? !(SECRET.doors & c.bit) : !SECRET[c.gate];
export const ORBITAL_CONSOLE = { x:1.48, z:49.65, y:RADIO.y, range:1.75 };
export const inRadio = (x,y,z) => x>RADIO.x0 && x<RADIO.x1 && z>RADIO.z0 && z<RADIO.z1
  && y>=RADIO.y-.08 && y<RADIO.y+RADIO.h;
export const RADIO_SOLIDS = (() => {
  const {x0,x1,y,h,z0,z1,wall:w,door0,door1} = RADIO;
  const block = (x0,x1,z0,z1,y0=y,y1=y+h,k='wall') => ({x0,x1,z0,z1,y0,y1,k,b:'radio',noStand:k!=='floor' && k!=='roof'});
  return [
    block(x0,x1,z0,z1,y-.34,y,'floor'),
    block(x0-.23,x1+.23,z0-.3,z1+.23,y+h,y+h+.35,'roof'),
    block(x0,x1,z0,z0+w,y,y+h,'window'),
    block(x1-w,x1,z0+w,z1-w,y,y+h,'window'),
    block(x0,x1,z1-w,z1),
    block(x0,x0+w,z0+w,door0), block(x0,x0+w,door1,z1-w),
    block(x0,x0+w,door0,door1,y+2.55,y+h),
    block(.55,2.04,z0+w,49.36,y,y+1.17,'console'),
  ];
})();

// La Misión's hanging bell, measured from the church pad.
export const START_BELL = { x: (TOWER.x0 + TOWER.x1)/2 + .48, z: (TOWER.z0 + TOWER.z1)/2,
  y: padOf(BUILDINGS[0]).y + TOWER_DECK + 2.76, deck: padOf(BUILDINGS[0]).y + TOWER_DECK, range: 2.3 };
export function aimingAtBell(o, d) {
  const b = START_BELL;
  const t = (b.x-o.x)*d.x + (b.y-o.y)*d.y + (b.z-o.z)*d.z;
  if (t < 0 || t > 120) return false;
  const h = o.y + d.y*t - b.y;
  return Math.abs(h) <= .69 && Math.hypot(o.x + d.x*t - b.x, o.z + d.z*t - b.z) < (h < -.2 ? .82 : .6)
    && wallDist(o,d,t) >= t;
}

// 4 canyon stencil spots carrying the per-match orbital bombardment code for El Pilar de Otoño.
export const ORBITAL_CLUES = [
  { id: 'torre', slot: 1, x: -12.83, y: START_BELL.deck + .49, z: TOWER.z0 + .47, ry: 0 },
  { id: 'mansion', slot: 2, x: -20.53, y: padOf(BUILDINGS[2]).y + BUILDINGS[2].floor + 1.55, z: 28.0, ry: Math.PI / 2 },
  { id: 'michoacana', slot: 3, x: -14.53, y: padOf(BUILDINGS[1]).y + 1.58, z: -1.51, ry: 0 },
  { id: 'fortin_sur', slot: 4, x: 5.48, y: padOf(fortRect(FORTS[1])).y + 1.58, z: 50.72, ry: -Math.PI / 2 },
];

// The abutments extend onto dry land. The ends of the approach ramps
// and the two switch points use the same coordinates as the visible track.
export const RAIL_BRIDGES = [
  {x0:-8,x1:7,z:-62.55,y0:2.17,y1:1.42},
  {x0:-9,x1:7,z:66.3,y0:.24,y1:.21},
];
export const RAIL_DECK_HALF=1.26;
export const SLEEPER_DROP=.074;
function bankRailHeight(x,z) {
  return Math.max(terrain(x,z),terrain(x,z-HALF_GAUGE),terrain(x,z+HALF_GAUGE))+.106;
}
export function railBridge(x,z) {
  if(Math.abs(z)<61 || x< -9 || x>7) return null;
  for(const b of RAIL_BRIDGES) {
    if(x<b.x0 || x>b.x1 || Math.abs(z-b.z)>RAIL_DECK_HALF) continue;
    const left=b.x0+2,right=b.x1-3;
    if(x<left) return b.y0+(bankRailHeight(b.x0,b.z)-b.y0)*(left-x)/2;
    if(x>right) return b.y1+(bankRailHeight(b.x1,b.z)-b.y1)*(x-right)/3;
    return b.y0+(b.y1-b.y0)*(x-left)/(right-left);
  }
  return null;
}
export function terrain(x, z) {
  let h = hills(x, z);
  let bw = 0, by = 0;
  for (const p of PADS) {
    const dx = Math.max(p.x0 - 1 - x, 0, x - p.x1 - 1), dz = Math.max(p.z0 - 1 - z, 0, z - p.z1 - 1);
    const w = 1 - smooth(Math.hypot(dx, dz) / 4);
    if (w > bw) { bw = w; by = p.y; }
  }
  if (bw > 0) h = h + (by - h) * bw;
  // Eroded dirt rising between the church and shop. The centre curves
  // slightly and the shoulders fall away into the existing terrain.
  const ramp=RIDGE_RAMP;
  if(x>=RIDGE_FACE.x0 && x<ramp.x1 && Math.abs(z-ramp.z)<3.4){
    const t=Math.min(1,(ramp.x1-x)/(ramp.x1-ramp.x0));
    const width=3.08-.28*Math.sin(t*5.2);
    const d=Math.abs(z-ramp.z-.35*Math.sin(t*Math.PI*2));
    const weight=smooth((width-d)/1.65);
    const top=terrain(RIDGE_FACE.x0-.04,z);
    const target=h+(top-h)*smooth(t)+.074*Math.sin(t*15.4)*Math.sin(Math.PI*t);
    h+=Math.max(0,target-h)*weight;
  }
  // Level the street beside the shop under the main line.
  if(x> -9 && x< -3 && z> -14 && z<1) {
    const w=smooth(Math.min(x+9,-3-x,z+14,1-z)/1.8);
    h+=(1.025-h)*w;
  }
  // Support the downhill sleeper ends on the bends past the shop
  // and mansion, tapering back into the bank on both sides.
  if(x> -8 && x< -1 && z> -2 && z<7) {
    const w=smooth((3.1-Math.abs(x+4.6))/1.85)*smooth(Math.min(z+2,7-z)/3);
    h+=(1.025-.024*z-h)*w;
  }
  if(x> -7.5 && x<0 && z>26 && z<38) {
    const w=smooth(Math.min(x+7.5,-x,z-26,38-z)/2.5);
    h+=(.05+.026*(z-32)-h)*w;
  }
  // Blend the west landing flush to the gallery without raising the lane under it.
  if (x < RIDGE_FACE.x1 && Math.abs(z-20.8)<5) {
    const w = smooth((-27.6-x)/.95) * smooth((5-Math.abs(z-20.8))/3.6);
    h += (padOf(BUILDINGS[2]).y+BUILDINGS[2].floor-h)*w;
  }
  // Grade the bank under both north switches. A level shoulder keeps the
  // inside rail from hanging over the hollow beside the fort.
  if(x> -15 && x< -5 && z> -66 && z< -57) {
    const w=smooth(Math.min(x+15,-5-x,z+66,-57-z)/2.4);
    h+=(2.075-.01*(z+62.55)-h)*w;
  }
  // Level the triangle of track in front of Puesto Sur. Fade the grade
  // back into Calle Real, the tunnel floor and the riverbank.
  if(x> -22 && x< -6 && z>53 && z<70) {
    const w=smooth(Math.min(x+22,-6-x,z-53,70-z)/3);
    h+=(.235-.003*(x+13)**2-.012*(z-64)-h)*w;
  }
  // Flat apron across the west watch post and its two firing slits.
  if (z>70 && x<0) h+=(1.35-h)*smooth((z-70)/4)*smooth((8-Math.abs(x+12))/2);
  return creekCut(x, z, h);
}

// ---- spawns & tunnel/cave entrances
// El Panteón. The same trunks, monuments, walls and footbridges are
// used for drawing, cover, line of sight and movement.
export const GROVE = [
  [3.6,-14.5,4.2],[17,-14,6.1],[22,-10,5.3],[4,-4,5.6],[8,2,4.8],[21.2,1,6],
  [4,9,5.1],[20,12,5.8],[22,20,4.6],[14,25,5.7],[21,26,4.8],[11.7,28,4.7],
];
export const CROSSINGS = [-8,18].map(z => ({
  x0:creekX(z)-6, x1:creekX(z)+6, z0:z-1.5,z1:z+1.5,
  // The eastern cave apron is lower at the south crossing. Keep both risers walkable.
  y:creekWaterY(z)+(z>0 ? .89 : 1.03),
}));

// Calle Real runs one way between the two western portals. Approach along
// each bore's centreline so the cab and tail clear both jambs on the grade.
export const TRUCK_EXIT = TUNNELS[2];
const alongBore = (t,d) => [t.x+t.nx*d, t.z+t.nz*d];
export const TRUCK_PATH = [
  alongBore(TRUCK_TUNNEL,9.5), alongBore(TRUCK_TUNNEL,-6), [-13,-52], [-5.6,-36],
  [-6.6,-17], [-4.5,3], [-3.35,17], [-3.15,31], [-5.9,37], [-10.25,43],
  [-13.3,55], alongBore(TRUCK_EXIT,-12), alongBore(TRUCK_EXIT,9.5),
];

// the horde comes out of the four corner tunnels, a little way in front of each mouth
export const ENEMY_TUNNELS = TUNNELS.map((t) => ({ x: t.x, z: t.z, nx: t.nx, nz: t.nz, half: 2.4 }));
export const ENEMY_SPAWNS = ENEMY_TUNNELS.map((t) => [t.x - t.nx * 2.5, t.z - t.nz * 2.5]);
export const PLAYER_SPAWNS = [
  [0, -44], [3.5, -44], [-3.5, 44], [0, 44], [2, -8], [1, 12], [6, 18], [-2, -20],
  [3.5, 44], [-6, 18], [6, -34], [-4, -34],
];
export const AMMO_SPOTS = [[0, -30], [-6, -6], [20, -14], [6, 14], [-4, 32], [15, 30], [-16, 4], [2, -40], [-2, 40], [34.2, 1.5], [-32.0, 2.0], ...MINE_PICKUPS.ammo];
export const NADE_SPOTS = [[-8, -40], [18, 16], [-18, 14], [8, -10], [0, -64], [0, 64], [12, 44], [34.2, -5.0], [-32.0, -4.0], ...MINE_PICKUPS.nade];
export const JEEP_SPAWN = { x: 0, z: -2, yaw: 0 };
export const truckGround = (x, z) => {
  const c = { x, z }; clampInCanyon(c, 0);
  return terrain(c.x, c.z);
};

// ---- static geometry. Every box: { x0,x1,y0,y1,z0,z1, k: kind, b: owner id, solid, sill?, noStand? }
function sideSegs(len, openings) {
  const cuts = openings.map((o) => [o.u - o.w / 2, o.u + o.w / 2]).sort((a, b) => a[0] - b[0]);
  const out = []; let at = 0;
  for (const [a, b] of cuts) { if (a > at) out.push([at, a]); at = b; }
  if (at < len) out.push([at, len]);
  return out;
}
function sideBox(r, side, u0, u1, y0, y1, t) {
  if (side === 'n') return { x0: r.x0 + u0, x1: r.x0 + u1, z0: r.z0, z1: r.z0 + t, y0, y1 };
  if (side === 's') return { x0: r.x0 + u0, x1: r.x0 + u1, z0: r.z1 - t, z1: r.z1, y0, y1 };
  if (side === 'w') return { x0: r.x0, x1: r.x0 + t, z0: r.z0 + u0, z1: r.z0 + u1, y0, y1 };
  return { x0: r.x1 - t, x1: r.x1, z0: r.z0 + u0, z1: r.z0 + u1, y0, y1 };
}
const sideLen = (r, side) => (side === 'n' || side === 's' ? r.x1 - r.x0 : r.z1 - r.z0);

function buildStatic() {
  const boxes = [], openings = [], circles = [], doors = [];
  const add = (b, k, owner, solid = true, extra = {}) => { boxes.push({ ...b, k, b: owner, solid, ...extra }); };
  for (const bd of BUILDINGS) {
    const pad = padOf(bd), y = pad.y, t = bd.wall;
    for (const side of ['n', 's', 'e', 'w']) {
      const ops = bd.openings.filter((o) => o.side === side);
      const len = sideLen(bd, side);
      for (const [a, b] of sideSegs(len, ops)) add(sideBox(bd, side, a, b, y - 0.6, y + bd.h, t), 'wall', bd.id, true, { noStand: true });
      // each gap in the wall is filled round its openings, bottom to top: under a window a sill (the horde treats it as
      // closed up to the window top), between storeys a band of wall, over the top a lintel
      for (const u of [...new Set(ops.map((o) => o.u))]) {
        const stack = ops.filter((o) => o.u === u).map((o) => {
          const base = y + (o.up ? bd.floor : 0), sill = o.sill ?? (o.door ? 0 : 0.95);
          return { o, sill, y0: base + sill, y1: base + (o.top ?? (o.door ? 2.4 : 2.1)) };
        }).sort((p, q) => p.y0 - q.y0);
        const w = stack[0].o.w;
        let at = y - 0.6;
        for (const g of stack) {
          if (g.y0 > Math.max(at, y) + 1e-6) add(sideBox(bd, side, u - w / 2, u + w / 2, at, g.y0, t), at < y ? 'sill' : 'lintel', bd.id, true, g.sill ? { sill: true, windowTop: g.y1, noStand: true } : {}); // under a doorway: a threshold you walk over
          at = g.y1;
          const bar = sideBox(bd, side, u - w / 2, u + w / 2, g.y0, g.y1, t);
          const cx = (bar.x0 + bar.x1) / 2, cz = (bar.z0 + bar.z1) / 2;
          const nx = side === 'e' ? 1 : side === 'w' ? -1 : 0, nz = side === 's' ? 1 : side === 'n' ? -1 : 0;
          openings.push({ i: openings.length, b: bd.id, side, door: !!g.o.door, up: !!g.o.up, open: true, w, y0: g.y0, y1: g.y1, x: cx, z: cz, y,
            nx, nz, out: { x: cx + nx * 1.3, z: cz + nz * 1.3 }, in: { x: cx - nx * 1.3, z: cz - nz * 1.3 }, box: { ...bar, y0: y - 0.6 } });
        }
        add(sideBox(bd, side, u - w / 2, u + w / 2, at, y + bd.h, t), 'lintel', bd.id, true, { noStand: true });
      }
    }
    if (bd.id !== 'mision') add({ x0: bd.x0 - 0.3, x1: bd.x1 + 0.3, z0: bd.z0 - 0.3, z1: bd.z1 + 0.3, y0: y + bd.h, y1: y + bd.h + 0.3 }, 'roof', bd.id);
    if (bd.id === 'mansion') {
      const F = y + bd.floor, S = MANSION_STAIR, B = BALCONY, ix0 = bd.x0 + t, ix1 = bd.x1 - t, iz0 = bd.z0 + t, iz1 = bd.z1 - t, rise = bd.floor / S.n, run = (S.x1 - S.x0) / S.n;
      add({ x0: ix0, x1: ix1, z0: iz0, z1: S.z0, y0: F - 0.18, y1: F }, 'floor', bd.id);    // the upstairs floor...
      const well = S.x0 - 0.9; // the stairwell runs a stride past the foot of the stair, so the big ones clear its edge going up
      add({ x0: ix0, x1: well, z0: S.z0, z1: iz1, y0: F - 0.18, y1: F }, 'floor', bd.id);   // ...less the stairwell
      for (let i = 0; i < S.n; i++) add({ x0: S.x0 + i * run, x1: S.x0 + (i + 1) * run, z0: S.z0, z1: S.z1, y0: y - 0.6, y1: y + (i + 1) * rise }, 'step', bd.id);
      add({ x0: well - 0.15, x1: -10.4, z0: S.z0 - 0.15, z1: S.z0, y0: F, y1: F + 0.95 }, 'rail', bd.id, true, { noStand: true }); // round the stairwell
      add({ x0: well - 0.15, x1: well, z0: S.z0, z1: iz1, y0: F, y1: F + 0.95 }, 'rail', bd.id, true, { noStand: true });
      const N = NORTH_BALCONY, A = MANSION_BRIDGE;
      for (const slab of [B, N]) add({ ...slab, y0: F - .18, y1: F }, 'balcony', bd.id);
      const rail = (x0, x1, z0, z1) => add({ x0,x1,z0,z1, y0:F, y1:F+.9 }, 'rail', bd.id, true, { noStand:true });
      rail(B.x1-.15, B.x1, N.z0, B.z1);
      rail(B.x0, B.x1-.15, B.z1-.15, B.z1);
      rail(N.x0, N.x1-.15, N.z0, N.z0+.15);
      add({ ...A, y0:F-.22, y1:F }, 'footbridge', bd.id);
      for (const z0 of [A.z0,A.z1-.13])
        add({ x0:A.x0,x1:A.x1,z0,z1:z0+.13,y0:F,y1:F+.91 }, 'bridgeRail', bd.id, true, {noStand:true});
    }
    if (bd.id === 'mision') {
      const T = TOWER, S = TOWER_STAIR, deck = y + TOWER_DECK;
      const block = (k,x0,x1,z0,z1,y0,y1,noStand=true) => add({x0,x1,z0,z1,y0,y1},k,bd.id,true,{noStand});
      // Leave a real hole above the upper flight, including the turn. The
      // remaining roof and belfry are a single continuous walking surface.
      const roof = (x0,x1,z0,z1) => block('roof',x0,x1,z0,z1,deck-.3,deck,false);
      roof(bd.x0-.3,bd.x1,S.bend,bd.z1+.3);
      roof(bd.x0-.3,bd.x1,bd.z0-.3,S.z0);
      roof(bd.x0-.3,S.x0,S.z0,S.bend);
      roof(S.x1,bd.x1,S.z0,S.bend);
      const stair = (x0,x1,z0,z1,n) => block('tstep',x0,x1,z0,z1,y-.6,y+TOWER_DECK*n/16,false);
      for (let i=0; i<7; i++) stair(S.x0,S.turn,S.z1-(i+1)*.8,S.z1-i*.8,i+1);
      stair(S.x0,S.turn,S.z0,S.bend,8);
      const run = (S.x1-S.turn)/8;
      for (let i=0; i<8; i++) stair(S.turn+i*run,S.turn+(i+1)*run,S.z0,S.bend,i+9);
      block('parapet',bd.x0,T.x0,bd.z0,S.z0,deck,deck+.86);
      block('parapet',S.x0,T.x0,S.bend,S.bend+.24,deck,deck+.86);
      block('parapet',bd.x0,S.x0,S.z0,S.bend+.24,deck,deck+.86);
      // Clear firing lanes to the wave bell on the north and east faces.
      const pier = .55;
      for (const x of [T.x0,T.x1-pier]) for (const z of [T.z0,T.z1-pier])
        block('tower',x,x+pier,z,z+pier,deck,deck+4.2);
      block('parapet',T.x1-.45,T.x1,T.z0+pier,T.z1-pier,deck,deck+.83);
      block('parapet',T.x0+pier,T.x1-pier,T.z0,T.z0+.45,deck,deck+.94);
      block('clock',CLOCK.x0,CLOCK.x1,CLOCK.z0,CLOCK.z1,deck,deck+4.2);
      for (const a of [T,CLOCK]) block('tower_cap',a.x0-.22,a.x1+.22,a.z0-.22,a.z1+.22,deck+4.2,deck+4.6);
      // Stepped collision follows the curved frontispiece above the nave.
      for (const [half,lo,hi] of [[6,0,.74],[4.45,.74,1.4],[3.2,1.4,2.22],[1.75,2.22,3.14]])
        block('gable',bd.x1-.5,bd.x1,-25-half,-25+half,deck+lo,deck+hi);
      const C = REAR_CRATES, depth = (C.z1-C.z0)/4;
      for (let count=1; count<=4; count++) {
        add({ x0:C.x0,x1:C.x1,z0:C.z1-count*depth,z1:C.z1-(count-1)*depth,y0:y-.2,y1:y+TOWER_DECK*count/5 },
          'crate',bd.id,true,{count});
      }
    }
    if (bd.id === 'michoacana') for (const c of CASES) add({ ...c, y0: y - 0.6, y1: y + c.h }, 'case', bd.id, true, { glass: c.glass });
  }
  for (const f of FORTS) {
    const r = fortRect(f), pad = padOf(r), y = pad.y, t = FORT.wall, s = f.s;
    const orient = (b) => (s > 0 ? b : { x0: -b.x1, x1: -b.x0, z0: -b.z1, z1: -b.z0, y0: b.y0, y1: b.y1 });
    // Opposite banks at the two ends: no sightline straight through both doors.
    for (const side of ['e','w']) add(sideBox(r,side,0,sideLen(r,side),y-.6,y+FORT.h,t), 'fortwall',f.id,true,{noStand:true});
    for (const side of ['n','s']) {
      const nz = side === 's' ? 1 : -1;
      const door = {u:6+3.9*nz, w:1.8}, drain = {u:6,w:3.2};
      const wall = (a,b,lo,hi) => sideBox(r,side,a,b,lo,hi,t);
      for (const [a,b] of sideSegs(sideLen(r,side),[door,drain]))
        add(wall(a,b,y-.6,y+FORT.h),'fortwall',f.id,true,{noStand:true});
      const x = r.x0 + door.u, z = (nz > 0 ? r.z1 : r.z0) - nz*t/2;
      add(wall(door.u-door.w/2,door.u+door.w/2,y+2.4,y+FORT.h),'lintel',f.id,true,{noStand:true});
      doors.push({ f:f.id, side, w:door.w, x,z, out:{x,z:z+nz*1.3}, in:{x,z:z-nz*1.3} });
      // The metalwork reaches below the creek bed. Both pieces leave a
      // through route for water in the flood grid, never for a body.
      const lo = drain.u-drain.w/2, hi = drain.u+drain.w/2, top = creekWaterY(z)+.92;
      add(wall(lo,hi,creekBedY(z)-.1,top),'grate',f.id,true,{noStand:true, culvert:true, side});
      add(wall(lo,hi,top,y+FORT.h),'lintel',f.id,true,{noStand:true, culvert:true});
    }
    const deckY = y + FORT.h + 0.05, paraH = 0.95, merlonH = 1.45, pt = 0.42;
    add({ x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, y0: y + FORT.h - 0.2, y1: deckY }, 'deck', f.id);
    for (let i = 0; i < 7; i++) {
      const za = -48.4 - (i + 1) * 1.05, zb = -48.4 - i * 1.05, topY = y + (i + 1) * 0.41;
      add(orient({ x0: 6.0, x1: 8.0, z0: za, z1: zb, y0: y - 0.6, y1: topY }), 'step', f.id);
      add(orient({ x0: 8.0, x1: 8.4, z0: za, z1: zb, y0: y - 0.6, y1: Math.min(deckY + merlonH, topY + 1.25) }), 'parapet', f.id, true, { noStand: true });
    }
    add(orient({ x0: 6.0, x1: 8.0, z0: -58.0, z1: -55.75, y0: y - 0.6, y1: deckY }), 'step', f.id);
    add(orient({ x0: 8.0, x1: 8.4, z0: -58.0, z1: -55.75, y0: y - 0.6, y1: deckY + merlonH }), 'parapet', f.id, true, { noStand: true });
    add(orient({ x0: 6.0 - pt, x1: 8.4, z0: -58.4, z1: -58.0, y0: y - 0.6, y1: deckY + merlonH }), 'parapet', f.id, true, { noStand: true });
    // Two running jumps on the bank opposite the stairs. Both stacks
    // line up with a breach behind the south fort's radio room.
    const cargo = FORT_CARGO, width = (cargo.x1-cargo.x0)/2;
    for (const count of [1,2]) {
      const x0 = cargo.x0 + (count-1)*width;
      add(orient({ ...cargo,x0,x1:x0+width,y0:y-.2,y1:y+count*1.48 }), 'crate',f.id,true,{count});
    }
    const paraRuns = [
      { axis: 'x', fix0: -48 - pt, fix1: -48, u0: -6, u1: 6 },
      { axis: 'x', fix0: -58, fix1: -58 + pt, u0: -6, u1: 6 - pt },
      { axis: 'z', fix0: -6, fix1: -6 + pt, u0: -58 + pt, u1: cargo.z0 },
      { axis: 'z', fix0: -6, fix1: -6 + pt, u0: cargo.z1, u1: -48 - pt },
      { axis: 'z', fix0: 6 - pt, fix1: 6, u0: -55.75, u1: -48 - pt },
    ];
    for (const run of paraRuns) {
      const mk = (a, b, y0, y1) => orient(run.axis === 'x' ? { x0: a, x1: b, z0: run.fix0, z1: run.fix1, y0, y1 } : { x0: run.fix0, x1: run.fix1, z0: a, z1: b, y0, y1 });
      const window = f.id === 'sur' && run === paraRuns[0];
      if (window) {
        // Uninterrupted view across the river from the blast window.
        add(mk(-6, 0, y + FORT.h, deckY + .77), 'parapet', f.id, true, { noStand:true });
        run.u0 = 0;
      }
      add(mk(run.u0, run.u1, y + FORT.h, deckY + paraH), 'parapet', f.id, true, { noStand: true });
      for (let u = window ? 1.2 : run.u0; u + 0.6 <= run.u1; u += 2.4) {
        add(mk(u, Math.min(run.u1, u + 1.4), deckY + paraH, deckY + merlonH), 'parapet', f.id, true, { noStand: true });
      }
    }
  }

  // ---- East Side Cave Headland Pillar (rounded north & south ends) + Overhead Vaulted Roof
  const caveFloorY = terrain(CAVE.mid.x, CAVE.mid.z);
  for (const spur of CAVE_SPURS) {
    const z0 = spur.z0+2.4, z1 = spur.z1-2.4;
    add({ x0:spur.x0, x1:spur.x1, z0,z1,y0:-6,y1:28 }, 'cave_rock','cueva',true,{noStand:true});
    for (const z of [z0,z1]) circles.push({x:28.2,z,r:2.4,y0:-6,y1:28,k:'cave_rock',noStand:true});
  }
  for(const b of CAVE_FINS)
    add({...b,y0:-2,y1:caveFloorY+CAVE.roof.clearH+.5},'cave_fin','cueva',true,{noStand:true});
  for(const {x,z} of [CAVE.northMouth,CAVE.southMouth])
    add({x0:x-2.86,x1:x+2.1,z0:z-3.62,z1:z+3.62,y0:terrain(x,z)+(z<0 ? 4.24 : 3.47),y1:caveFloorY+7.2},
      'cave_brow','cueva',true,{noStand:true});
  for(const z of [-53.38,53.38])
    add({x0:30.4,x1:37.7,z0:z-.77,z1:z+.77,y0:caveFloorY+CAVE.roof.clearH-.25,y1:caveFloorY+CAVE.roof.clearH+1.15},
      'cave_brow','cueva',true,{noStand:true});
  add({ x0: CAVE.roof.x0, x1: CAVE.roof.x1, z0: CAVE.roof.z0, z1: CAVE.roof.z1, y0: caveFloorY + CAVE.roof.clearH, y1: 28 }, 'cave_roof', 'cueva', true, { noStand: true });

  // ---- El Paso Alto's face: flush with the top (you can stand on its lip), never lower than RIDGE_FACE.h off the floor
  {
    const F = RIDGE_FACE, top = (z) => Math.max(terrain(F.x0, z), terrain(-28.6, z)), foot = (z) => terrain(F.x1 + 0.3, z);
    for (let z0=F.z0; z0<F.z1; z0+=2) {
      const z1=z0+2, middle=(z0+z1)/2;
      const y1=Math.abs(middle-RIDGE_RAMP.z)<4 ? top(middle) : Math.max(top(middle),foot(middle)+F.h);
      add({x0:F.x0,x1:F.x1,z0,z1,y0:foot(middle)-1,y1},'ridge_face','paso_alto');
    }
    for(const [x,z,w,h,d] of LEDGES) {
      const y=terrain(x,z);
      add({x0:x-w/2,x1:x+w/2,z0:z-d,z1:z+d,y0:y-.83,y1:y+h},'outcrop','paso_alto');
    }
    for(const b of SHELVES) add(b,'overhang','paso_alto',true,{noStand:true});
  }

  // ---- boulders (circle colliders): strictly clear of all buildings/towers/forts (5.8m+ edge gap), doors/stairs, cave & creek
  const ENTRY_SPOTS = [
    ...openings.filter((o) => o.door).map((o) => o.out),
    ...doors.map((d) => d.out),
    { x: 7.0, z: -47.4 }, { x: -7.0, z: 47.4 }, { x: RIDGE_RAMP.x1, z: RIDGE_RAMP.z },
    CAVE.northMouth, CAVE.southMouth, CAMO_SPOT, OVERSHIELD_SPOT,
  ];
  const nearPad = (x, z, m) => PADS.some((p) => x > p.x0 - m && x < p.x1 + m && z > p.z0 - m && z < p.z1 + m);
  // Seed cover around Calle Real and the original plaza. Carve the new
  // approach afterwards so one lost cactus doesn't reshuffle the whole map.
  const plaza = [...TRUCK_PATH.slice(0,8), [-5.5,38], [-10,43], [-15,46], [-19,44], [-19,40], [-15,38], [-10,37]];
  const segments = path => path.slice(1).map(([x, z], i) => [{ x: path[i][0], z: path[i][1] }, { x, z }]);
  const road = segments(plaza), approach = segments(TRUCK_PATH.slice(-4));
  const R = rng(4242);
  for (let i = 0, tries = 0; i < 10 && tries < 800; tries++) {
    const x = BOUNDS.x0 + 3 + R() * (BOUNDS.x1 - BOUNDS.x0 - 6), z = BOUNDS.z0 + 8 + R() * (BOUNDS.z1 - BOUNDS.z0 - 16);
    const r = 0.8 + R() * 0.85;
    if ((i % 2 === 0) !== (x > 0) || !inCanyon(x, z, r + 3.4)) continue;
    if ((x>-3 && z>-20 && z<32) || (x>24 && Math.abs(z)<56)) continue; // garden and cave
    if(x<-29 && Math.abs(z)<59) continue;
    if (x > RIDGE_FACE.x0 - 2.6 - r && x < RIDGE_FACE.x1 + 1.5 + r && Math.abs(z) < RIDGE_FACE.z1 + 2) continue; // keep El Paso Alto's face and ramps clear
    if (Math.abs(x - creekX(z)) < 9 + r) continue;
    if (nearPad(x, z, 5.8 + r)) continue;
    if (ENTRY_SPOTS.some((e) => Math.hypot(e.x - x, e.z - z) < 6.5)) continue;
    if ([...ENEMY_SPAWNS, ...PLAYER_SPAWNS, ...AMMO_SPOTS, ...NADE_SPOTS].some(([sx, sz]) => Math.hypot(sx - x, sz - z) < 4.2)) continue;
    if (road.some(([a, b]) => segHitsRect(a, b, { x0: x, x1: x, z0: z, z1: z }, r + 2.0))) continue;
    if (circles.some((c) => c.k === 'rock' && Math.hypot(c.x - x, c.z - z) < c.r + r + 8)) continue;
    const y = terrain(x, z);
    circles.push({ x, z, r, y0: y - 0.5, y1: y + r * 1.1, k: 'rock' }); i++;
  }

  // ---- cacti, shrubs & talus along polygon cliff walls
  const plants = [], talus = [], stops = [];
  const taken = [
    ...circles.map((c) => ({ x: c.x, z: c.z, r: c.r + 0.35 })),
    { x: ELOTE.x, z: ELOTE.z, r: 2.2 },
    { x: BUFADORA.x, z: BUFADORA.z, r: BUFADORA.pool + .6 }, { x: JEEP_SPAWN.x, z: JEEP_SPAWN.z, r: 3 },
    ...BUILDINGS.map((b) => ({ x: b.buy.x, z: b.buy.z, r: 1.2 })),
    ...ENTRY_SPOTS.map((e) => ({ x: e.x, z: e.z, r: 2.4 })),
    ...[...PLAYER_SPAWNS, ...ENEMY_SPAWNS, ...AMMO_SPOTS, ...NADE_SPOTS].map(([x, z]) => ({ x, z, r: 1.4 })),
  ];
  const free = (x, z, r) => taken.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + r) && !road.some(([a, b]) => segHitsRect(a, b, { x0: x, x1: x, z0: z, z1: z }, r + 1.6));
  const P = rng(1987);
  let saguaros=0;
  for (let i = 0, tries = 0; i < 32 && tries < 700; tries++) {
    let x = BOUNDS.x0 + 2 + P() * (BOUNDS.x1 - BOUNDS.x0 - 4), z = BOUNDS.z0 + 4 + P() * (BOUNDS.z1 - BOUNDS.z0 - 8);
    if (!inCanyon(x, z, 2.2) || (x < -24 && Math.abs(z)<59)) continue;
    if ((x>-3 && z>-20 && z<32) || (x>24.5 && Math.abs(z)<56)) continue;
    if (x > RIDGE_FACE.x0 - 1.2 && x < RIDGE_FACE.x1 + 1.2 && Math.abs(z) < RIDGE_FACE.z1 + 1.2) continue;
    if (Math.abs(x - creekX(z)) < 3.6 || nearPad(x, z, 4.8) || !free(x, z, 0.9)) continue;
    if (ENTRY_SPOTS.some((e) => Math.hypot(e.x - x, e.z - z) < 4.8)) continue;
    const k = P(); i++; taken.push({ x, z, r: 0.9 });
    // Replant the cacti along the verge before building their body and arms.
    if (Math.hypot(x+11,z+63.72)<.5) z-=2.4;
    if (Math.hypot(x-17.92,z-64.8)<.5) z-=1.8;
    if (Math.hypot(x-29.17,z-61.49)<.5) z-=3.5;
    if (Math.hypot(x-24,z-64)<.5) z-=3;
    if (Math.hypot(x-25.56,z+64.98)<.5) z+=7;
    const y=terrain(x,z);
    if (approach.some(([a,b]) => segHitsRect(a,b,{x0:x,x1:x,z0:z,z1:z},2.5))) continue;
    const noStand = x < RIDGE_FACE.x1 + 8 && Math.abs(z) < RIDGE_FACE.z1 + 3; // no hopping off a cactus up El Paso Alto's face
    if (k < .38 && saguaros < 9) {
      saguaros++; // keep the articulated columns within the mobile mesh budget
      const h = 2.2 + P() * 1.8, arms = [-1, 1].filter(() => P() < 0.8).map((s) => ({ s, at: Math.min(1.65,h * (0.4 + P() * 0.25)), len: 0.9 + P() * 0.6 }));
      plants.push({ k: 'saguaro', x, z, y, h, arms });
      stops.push({ x, z, r: 0.24, y0: y - 0.2, y1: y + h, k: 'cactus', noStand });
      for (const a of arms) stops.push({ x0: x + (a.s > 0 ? 0.2 : -0.73), x1: x + (a.s > 0 ? 0.73 : -0.2), z0: z - 0.13, z1: z + 0.13, y0: y + a.at, y1: y + a.at + a.len, k: 'cactus', noStand });
    } else if (k < 0.78) { plants.push({ k: 'nopal', x, z, y }); stops.push({ x, z, r: 0.6, y0: y - 0.2, y1: y + 2, k: 'cactus', noStand }); }
    else plants.push({ k: 'shrub', x, z, y });
  }
  const T = rng(77);
  for (let i = 0, tries = 0; i < 84 && tries < 1000; tries++) {
    const wi = Math.floor(T() * CANYON_WALLS.length), w = CANYON_WALLS[wi];
    if (DAM_WALLS.includes(wi)) continue; // no scree at the foot of the dam
    const u = 0.5 + T() * Math.max(0.5, w.len - 1), into = 0.45 + T() * T() * 2.1;
    const x = w.ax + w.tx * u - w.nx * into, z = w.az + w.tz * u - w.nz * into;
    const r = 0.2 + T() * (i % 6 === 0 ? 0.75 : 0.4), sq = 0.5 + T() * 0.35;
    if (!inCanyon(x, z, r + 0.25)) continue;
    if(x<-30 && x>-35 && Math.abs(z)<59) continue;
    if (LEDGES.some(([px,pz,w])=>Math.abs(px-x)<w/2+r+.5 && Math.abs(pz-z)<r+1.1)) continue;
    if ((x < -25 && Math.abs(z)>46 && Math.abs(z)<60) || (x > 25 && Math.abs(z)<56)) continue; // leave cave interior & mouths smooth
    if (TUNNELS.some((tn) => Math.hypot(tn.x - x, tn.z - z) < tn.width / 2 + 2.6)) continue;
    if (nearPad(x, z, 2.5) || Math.abs(x - creekX(z)) < 3.2 || !free(x, z, r + 0.4)) continue; // room to walk between rocks
    const y = terrain(x, z); i++; taken.push({ x, z, r });
    // Preserve the rest of the seeded scree, leaving the stair landing clear.
    if (BUNKER_MOUTHS.some(h=>Math.hypot(h.x-x,h.z-z)<3+r)) continue;
    if (x>23 && x<30 && z>63 && z<68) continue; // southeast cave switch
    talus.push({ x, z, y, r, sq });
    if (r >= 0.35) stops.push({ x, z, r, y0: y - 0.5, y1: y + r * (0.25 + sq), k: 'talus', over: r * (0.25 + sq) <= STEP });
  }
  // Move rocks off the switches after seeding the canyon so the
  // remaining cover stays put. The rock mesh and collider share this record.
  for(const [cx,cz,x,z] of [[-12.3,66.4,-9.2,69.7],[28.4,58.6,26.8,57.35],[17.62,-66.17,16.1,-67.2]]) {
    const rock=circles.find(c=>c.k==='rock' && Math.hypot(c.x-cx,c.z-cz)<1);
    if(rock) {
      const y=terrain(x,z);
      Object.assign(rock,{x,z,y0:y-.5,y1:y+rock.r*1.1});
    }
  }
  // Add landmarks after the seeded scatter so existing cover stays put.
  for (const [x,z,h] of [[17.8,-20,2.35],[19,-32,1.84],[-17,-46,2.58],
    [18,24,2.12],[14,42,2.64],[-23,36,1.86]]) {
    const y = terrain(x,z);
    circles.push({k:'yucca', x,z, r:.245, y0:y-.25, y1:y+h, noStand:true});
  }
  const base = terrain(14,-19.5);
  for (const [x0,x1,h] of [[12,12.63,.8],[12.63,13.24,1.46],[13.24,14.72,2.12],
    [14.72,15.24,1.74],[15.24,16.3,1.08]]) {
    add({x0,x1,z0:-19.76,z1:-19.24,y0:base-.35,y1:base+h},'ruin','adobe');
  }
  const north = terrain(-4.25,-44.5), south = terrain(10,33);
  add({x0:-5.95,x1:-2.55,z0:-44.81,z1:-44.19,y0:north-.32,y1:north+1.27},'barricade','presa');
  for (const [x0,x1,count] of [[8.74,10,1],[10,11.26,2]]) {
    add({x0,x1,z0:32.42,z1:33.58,y0:south-.19,y1:south+.99*count,count},'freight','cargo');
  }
  for (const [x,z,h] of GROVE) {
    const y=terrain(x,z);
    circles.push({x,z,r:.39,y0:y-.42,y1:y+h,k:'tree',noStand:true});
  }
  // Two corners of the old cemetery enclosure. Leave both bridge exits
  // and the walk between the graves clear, all the way to the cave.
  for (const [z,side] of [[-17,1],[29,-1]]) {
    const y=terrain(19,z), end=side>0 ? 21.1 : 23.5;
    add({x0:15,x1:end,z0:z-.29,z1:z+.29,y0:y-.8,y1:y+1.18},'gardenWall','panteon');
    // The north wall ends before the track curves into the side portal.
    if (side<0) add({x0:end-.5,x1:end,z0:z-5,z1:z-.29,y0:y-.8,y1:y+1.1},'gardenWall','panteon');
  }
  for (const [x,z,side] of [[8,-3,-1],[4,14,1],[20.5,8,-1]]) {
    const y=terrain(x,z), back=z+side*.26;
    add({x0:x-1.14,x1:x+1.14,z0:z-.28,z1:z+.28,y0:y+.32,y1:y+.42},'bench','panteon',true,{side});
    add({x0:x-1.14,x1:x+1.14,z0:back-.052,z1:back+.052,y0:y+.42,y1:y+.94},'benchBack','panteon');
  }
  for(const [x,z,h] of [[4,1,1.12],[6,1,1.56],[6,12,1.22],[8,12,1.6],[20,-1,1.45],[22,-1,1.22],
    [20,5,1.12],[22,5,1.43],[17.25,14,1.62],[18.45,14,1.25],[15,24,1.1],[17,24,1.44]]) {
    const y=terrain(x,z);
    add({x0:x-.51,x1:x+.51,z0:z-.25,z1:z+.25,y0:y-.4,y1:y+h},'tomb','panteon');
  }
  for(const b of CROSSINGS) {
    add({...b,y0:b.y-.24,y1:b.y},'footbridge','panteon');
    for(const z0 of [b.z0,b.z1-.12])
      add({...b,z0,z1:z0+.12,y0:b.y,y1:b.y+.84},'bridgeRail','panteon',true,{noStand:true});
    for(const x0 of [b.x0-.76,b.x1])
      add({x0,x1:x0+.76,z0:b.z0,z1:b.z1,y0:b.y-.9,y1:b.y-.33},'stoneStep','panteon');
  }
  for(const {room,x,z} of MACHINES) {
    const y=PLANT_ROOMS[room].y;
    add({x0:x-.94,x1:x+.94,z0:z-.94,z1:z+.94,y0:y,y1:y+2.08},'motor','central');
  }
  return { boxes, openings, circles, doors, plants, talus, stops };
}
export function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export const MAP = buildStatic();
export const OPENINGS = MAP.openings;
// Block walking through the pedestal, but keep the gunner's own support
// out of the eye-to-target ray when aiming down into the valley.
const pedestal = { x:MINIGUN.x, z:MINIGUN.z, r:.28, y0:CREST.y, y1:CREST.y+MINIGUN.pivot, k:'pedestal', noStand:true };
// Continuous collision behind both glazed observation slots, including bullets.
const watchPost=[[-17,-13.55],[-10.45,-7]].map(([x0,x1])=>({
  x0,x1,z0:75.8,z1:76.2,y0:.85,y1:5.12,k:'watchPost',noStand:true,
}));
const bunkerSolids = [...watchPost, ...FURNITURE];
// Sign and bench centres. Facing is the direction from the seat to the track.
export const TRAIN_STATIONS = [
  {name:'La Misión',x:-8.5,z:-28,yaw:Math.PI/2},
  {name:'La Mansión',x:-12.65,z:42,yaw:Math.PI/2},
  {name:'La Presa',x:18,z:-59.95,yaw:Math.PI},
  {name:'Cueva del Eco',sheltered:true,x:37.65,z:-15.2,yaw:-Math.PI/2},
].map(p=>({...p,y:terrain(p.x,p.z)}));
const benches=TRAIN_STATIONS.flatMap(({x,y,z,yaw})=>{
  const across=Math.abs(Math.cos(yaw))>.5;
  const dx=across?1.18:.36, dz=across ? .36 : 1.18;
  const backX=x-.266*Math.sin(yaw), backZ=z-.266*Math.cos(yaw);
  const sx=across ? 1.22 : .09, sz=across ? .09 : 1.22;
  return [
    {x0:x-dx,x1:x+dx,z0:z-dz,z1:z+dz,y0:y-.25,y1:y+1.02,k:'bench'},
    {x0:backX-sx,x1:backX+sx,z0:backZ-sz,z1:backZ+sz,y0:y+1.7,y1:y+2.33,k:'stationSign'},
  ];
});
export const SOLIDS = [...benches,...bunkerSolids, ...MAP.boxes.filter((b) => b.solid), ...MAP.circles, ...MAP.stops, ...DAM_SOLIDS, ...RADIO_SOLIDS, pedestal];
// The waist-high sill still stops a player. Shots pass between the visible
// steel mullions, in either direction, including physical projectiles.
const shotSolids = SOLIDS.filter(b => b !== pedestal).flatMap(b => b.guard ? [
  {...b,z0:gh.z1-.19,y1:gh.y+.28},
  ...[.56,.95].map(h=>({...b,z1:gh.z1-.06,y0:gh.y+h,y1:gh.y+h+.06})),
] : b.westWindow ? [
  {...b,y1:gh.y+LOOKOUT.sill}, {...b,y0:gh.y+LOOKOUT.lintel},
  {...b,z1:gh.z0+.65}, {...b,z0:gh.door.z0-.25},
] : b.lookout ? [
  { ...b, y1: gh.y + LOOKOUT.sill },
  { ...b, y0: gh.y + LOOKOUT.lintel },
  ...LOOKOUT.posts.map(x => ({ ...b, x0: x - LOOKOUT.half, x1: x + LOOKOUT.half })),
] : [b]);
const mineBlocks = [...MINE_SOLIDS, ...MINE_PILLARS];
const jeepSolids = SOLIDS.filter(c => c.k !== 'cactus');

// 2D uniform spatial grids (4m cells) so groundAt, collide, ceilingAt, insideSolid and wallDist
// inspect only local geometry instead of scanning all 500+ canyon solids on every query.
function buildGrid(items, cell = 4) {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < items.length; i++) {
    const c = items[i];
    const ax0 = c.r ? c.x - c.r : c.x0, ax1 = c.r ? c.x + c.r : c.x1;
    const az0 = c.r ? c.z - c.r : c.z0, az1 = c.r ? c.z + c.r : c.z1;
    if (ax0 < x0) x0 = ax0; if (ax1 > x1) x1 = ax1;
    if (az0 < z0) z0 = az0; if (az1 > z1) z1 = az1;
  }
  x0 = Math.floor(x0) - 1; z0 = Math.floor(z0) - 1;
  x1 = Math.ceil(x1) + 1; z1 = Math.ceil(z1) + 1;
  const nx = Math.max(1, Math.ceil((x1 - x0) / cell));
  const nz = Math.max(1, Math.ceil((z1 - z0) / cell));
  const cells = Array.from({ length: nx * nz }, () => null);
  for (let i = 0; i < items.length; i++) {
    const c = items[i];
    const ax0 = c.r ? c.x - c.r : c.x0, ax1 = c.r ? c.x + c.r : c.x1;
    const az0 = c.r ? c.z - c.r : c.z0, az1 = c.r ? c.z + c.r : c.z1;
    const ix0 = Math.max(0, Math.min(nx - 1, Math.floor((ax0 - x0) / cell)));
    const ix1 = Math.max(0, Math.min(nx - 1, Math.floor((ax1 - x0) / cell)));
    const iz0 = Math.max(0, Math.min(nz - 1, Math.floor((az0 - z0) / cell)));
    const iz1 = Math.max(0, Math.min(nz - 1, Math.floor((az1 - z0) / cell)));
    for (let iz = iz0; iz <= iz1; iz++) {
      const row = iz * nx;
      for (let ix = ix0; ix <= ix1; ix++) {
        const idx = row + ix;
        if (!cells[idx]) cells[idx] = [c];
        else cells[idx].push(c);
      }
    }
  }
  return { x0, z0, x1: x0 + nx * cell, z1: z0 + nz * cell, nx, nz, cell, cells };
}
function cellAt(g, x, z) {
  const ix = Math.floor((x - g.x0) / g.cell), iz = Math.floor((z - g.z0) / g.cell);
  if (ix < 0 || ix >= g.nx || iz < 0 || iz >= g.nz) return null;
  return g.cells[iz * g.nx + ix];
}
for (let i = 0; i < shotSolids.length; i++) {
  const c = shotSolids[i];
  if (c.r) c._rbox = { x0: c.x - c.r * 0.8, x1: c.x + c.r * 0.8, z0: c.z - c.r * 0.8, z1: c.z + c.r * 0.8, y0: c.y0, y1: c.y1 };
}
const SOLID_GRID = buildGrid(SOLIDS, 4);
const STAND_GRID = buildGrid(SOLIDS.filter((c) => !c.noStand), 4);
const CEIL_GRID = buildGrid(SOLIDS.filter((c) => !c.r && !c.over), 4);
const SHOT_GRID = buildGrid(shotSolids, 4);
let mineX0 = Infinity, mineX1 = -Infinity, mineZ0 = Infinity, mineZ1 = -Infinity;
for (const c of MINE_SOLIDS) {
  if (c.x0 < mineX0) mineX0 = c.x0; if (c.x1 > mineX1) mineX1 = c.x1;
  if (c.z0 < mineZ0) mineZ0 = c.z0; if (c.z1 > mineZ1) mineZ1 = c.z1;
}
let queryStamp = 0;

export const fortRects = FORTS.map((f) => ({ id: f.id, ...fortRect(f), y: padOf(fortRect(f)).y, h: FORT.h, doors: MAP.doors.filter((d) => d.f === f.id), grates: MAP.boxes.filter(b => b.k === 'grate' && b.b === f.id) }));
const misionPadY = padOf(BUILDINGS[0]).y;
export const towerRect = { id: 'tower', ...TOWER, y: misionPadY };
// Distinguish the bridge, interior stairs and both arms of the balcony for horde pursuit.
const mansion = BUILDINGS[2], mansionY = padOf(mansion).y;
export function mansionZone(x, z, y) {
  const up = y > mansionY + mansion.floor - 0.4, B = BALCONY, S = MANSION_STAIR;
  const A = MANSION_BRIDGE, N = NORTH_BALCONY;
  if (up && x >= A.x0 && x < A.x1 && z >= A.z0 && z < A.z1) return 'bridge';
  if (up && x >= N.x0 && x <= N.x1 && z >= N.z0 && z <= N.z1) return 'northBalcony';
  if (up && x >= mansion.x1 - 0.2 && x < B.x1 && z >= B.z0 && z < B.z1) return 'balcony';
  if (!(x > mansion.x0 && x < mansion.x1 && z > mansion.z0 && z < mansion.z1)) return null;
  if (up) return 'up';
  return y > mansionY + 0.15 && x >= S.x0 - 0.2 && x <= S.x1 && z >= S.z0 - 0.3 ? 'stair' : 'ground';
}
export const ELEVATED_DECKS = [...fortRects, towerRect];

// Wall normals face the room. The prompt, sign and light share the same
// centre, but the plaque sits flush on the plaster or the church retablo.
export const STATIONS = [
  ...BUILDINGS.map((b, i) => ({ i, b: b.id, ...b.buy, y: padOf(b).y })),
  { i: 3, b: 'norte', kind: 'salsa', x: -5.1, z: -53, label: 'SALSA BRAVA', cost: 300, y: fortRects[0].y },
  { i: 4, b: 'sur', kind: 'salsa', x: 5.1, z: 53, label: 'SALSA BRAVA', cost: 300, y: fortRects[1].y },
].map(s=>{
  const b=BUILDINGS.find(b=>b.id===s.b) || fortRects.find(f=>f.id===s.b);
  const w=b.wall ?? FORT.wall;
  const [mx,mz,yaw]=s.b==='mision' ? [s.x-.23,s.z,Math.PI/2]
    : s.b==='michoacana' ? [s.x,b.z0+w,0]
    : s.b==='mansion' ? [s.x,b.z1-w,Math.PI]
    : s.b==='norte' ? [b.x0+w,s.z,Math.PI/2] : [b.x1-w,s.z,-Math.PI/2];
  return {...s,mx,mz,yaw};
});
export { LOCKER } from './bunker.js';
export const buildingAt = (x, z) => BUILDINGS.find((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) || null;
export function onBuildingRoof(x, z, y) {
  const b = buildingAt(x, z);
  if (!b) return null;
  const py = padOf(b)?.y ?? 0;
  return y >= py + b.h - 0.35 ? b : null;
}
// where something set down at (x, z) stands: the top of whatever is there, except that in a building it is the ground
// floor (the roof is solid now, and nothing put indoors should end up on it)
export const floorAt = (x, z) => groundAt(x, z, buildingAt(x, z) ? terrain(x, z) + 1 : 50);
export const fortAt = (x, z, y) => fortRects.find((f) => x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1 && (y === undefined || y < f.y + 2.4)) || null;
const FACE_BOXES = MAP.boxes.filter((b) => b.k === 'ridge_face');
// up on El Paso Alto, high enough to step onto the face's lip (and so off it)
export const overRidgeFace = (x, z, y) => x < RIDGE_FACE.x1 && FACE_BOXES.some((b) => z >= b.z0 && z <= b.z1 && y + STEP >= b.y1);
// Route enemies around each contiguous group instead of individual seams.
function coverBounds(kind) {
  const pieces = MAP.boxes.filter(b => b.k === kind);
  return { id:pieces[0].b, x0:pieces[0].x0, x1:pieces.at(-1).x1, z0:pieces[0].z0, z1:pieces[0].z1 };
}
export const OBSTACLES = [
  coverBounds('ruin'), coverBounds('barricade'), coverBounds('freight'),
  ...BUILDINGS.map((b) => ({ id: b.id, x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 })),
  { id: 'mision_crates', ...REAR_CRATES },
  { id:'norte_crates', ...FORT_CARGO },
  { id:'sur_crates', x0:-FORT_CARGO.x1, x1:-FORT_CARGO.x0, z0:-FORT_CARGO.z1, z1:-FORT_CARGO.z0 },
  { id: 'paso_alto', x0: RIDGE_FACE.x0, x1: RIDGE_FACE.x1, z0: RIDGE_FACE.z0, z1: RIDGE_FACE.z1 },
  ...[...CAVE_SPURS,...CAVE_FINS].map(spur=>({id:'cueva_pillar',...spur})),
  ...MAP.boxes.filter(b=>['outcrop','gardenWall','tomb'].includes(b.k)).map(b=>({...b,id:b.k})),
  ...fortRects.map((f) => (f.id === 'norte' ? { id: f.id, x0: f.x0, x1: f.x1 + 2.4, z0: f.z0 - 0.4, z1: f.z1 } : { id: f.id, x0: f.x0 - 2.4, x1: f.x1, z0: f.z0, z1: f.z1 + 0.4 })),
];

export const FORT_ROUTES = Object.fromEntries(fortRects.map((f) => {
  const s = f.id === 'norte' ? 1 : -1;
  return [f.id, [[{ x: 7.0 * s, z: -46.8 * s }, { x: 7.0 * s, z: -56.85 * s }, { x: 4.2 * s, z: -56.85 * s }]]];
}));
export const TOWER_ROUTE = [
  { x: -21.95, z: -26.56 }, { x: -21.95, z: -33.72 },
  { x: -12.2, z: -33.72 }, { x: -12.2, z: -29.9 }, { x: -16, z: -28.5 },
];

export const FORT_BARRELS = fortRects.map((f, i) => {
  const s = f.id === 'norte' ? 1 : -1, deckY = f.y + FORT_DECK;
  return {
    i, f: f.id, s,
    x: 5.45 * s, z: -55.95 * s, y: deckY,
    startX: 7.0 * s, startZ: -56.1 * s, startY: deckY,
    endZ: -42.5 * s,
  };
});
export const CHOKE_SPOTS = [
  ...OPENINGS.filter((o) => o.door).map((o) => ({ id: `door_${o.b}_${o.i}`, kind: 'door', x: o.x, z: o.z, y: o.y })),
  ...MAP.doors.map((d, i) => ({ id: `fdoor_${d.f}_${i}`, kind: 'door', x: d.x, z: d.z, y: fortRects.find((f) => f.id === d.f).y })),
  { id: 'stair_mid_tower', kind: 'stair', ...TOWER_ROUTE[1], y: misionPadY + TOWER_DECK / 2 },
  ...fortRects.flatMap((f) => {
    const s = f.id === 'norte' ? 1 : -1;
    const x = 7.0 * s, zBot = -48.6 * s, zMid = -52.6 * s;
    return [
      { id: `stair_bot_${f.id}`, kind: 'stair', x, z: zBot, y: groundAt(x, zBot, f.y + 2) },
      { id: `stair_mid_${f.id}`, kind: 'stair', x, z: zMid, y: groundAt(x, zMid, f.y + 4) },
    ];
  }),
];

export const TRUCK_STOPS = [{ at: 5, secs: 7 }, { at: 9, secs: 7 }];
export const TRUCK_SPEED = 19;
// The mine and town railways share a gauge.
export const HALF_GAUGE = .68;
export const TRAIN_WIDTH_SCALE = HALF_GAUGE / .854;
// Measured from the caboose axle midpoint, positive toward the rear.
export const CABOOSE_DECK = { front:2.29, back:3.58, half:.76, top:.91 };
export const TRAIN_CARS = [
  // Axle offsets from the engine, deck length and ride height.
  { name:'Armería', centre:5.25, axle:1.02, length:3.04, top:1.55, weaponCar:true },
  { name:'Pinos', centre:8.77, axle:1.02, length:3.04, top:2.26 },
  { name:'Correo', centre:12.29, axle:1.08, length:3.12, top:2.65 },
  freightCar({centre:16.07, axle:1.32, length:3.52},'timber'),
  freightCar({centre:20.27, axle:1.51, length:3.98},'boxcar'),
  freightCar({centre:24.47, axle:1.32, length:3.52},'crates'),
  { name:'Furgón de cola', centre:29.77, axle:1.96, length:6.12, top:2.55, deck:CABOOSE_DECK }
];
export const TRAIN_TAIL = TRAIN_CARS.at(-1).centre + CABOOSE_DECK.back;
function truckPlan(steam=false) {
  const cruise = steam ? 11 : TRUCK_SPEED;
  // Round each waypoint with a quadratic bend. Sample once, so riders,
  // collisions and rendering all follow the same distance and heading.
  const points = [];
  function add(x, z, pause = 0) {
    const prev = points.at(-1);
    const d = prev ? Math.hypot(x - prev.x, z - prev.z) : 0;
    const n = Math.max(1, Math.ceil(d));
    for (let i = 1; i < n; i++) {
      points.push({ x: prev.x + (x - prev.x) * i / n, z: prev.z + (z - prev.z) * i / n, d: d / n, speed: cruise });
    }
    points.push({ x, z, d: d / n, pause, speed: pause ? 0 : cruise });
  }
  add(...TRUCK_PATH[0]);
  for (let i = 1; i < TRUCK_PATH.length - 1; i++) {
    const [x, z] = TRUCK_PATH[i];
    const [ax, az] = TRUCK_PATH[i - 1], [bx, bz] = TRUCK_PATH[i + 1];
    const a = Math.hypot(ax - x, az - z), b = Math.hypot(bx - x, bz - z);
    const cut = .48 * Math.min(a, b);
    const pause = TRUCK_STOPS.find(s => s.at === i)?.secs;
    for (let k = 0; k <= 16; k++) {
      const u = k / 16, left = cut * (1 - u) ** 2 / a, right = cut * u ** 2 / b;
      add(x + left * (ax - x) + right * (bx - x), z + left * (az - z) + right * (bz - z), k === 8 ? pause : 0);
    }
  }
  add(...TRUCK_PATH.at(-1));
  if (steam) {
    // Keep rolling behind the dark portal until the caboose has cleared it.
    add(...alongBore(TRUCK_EXIT,9.5 + TRAIN_TAIL));
    points[0].speed = 5;
  }

  return timeRoute(points,steam);
}
function timeRoute(points,steam) {
  const lateral = steam ? 3.65 : 19;
  // Limit cornering speed, then work backwards for braking and forwards
  // for acceleration using v² = u² + 2as.
  for (let i = 0; i < points.length; i++) {
    const p = points[i], a = points[i - 1] || p, b = points[i + 1] || p;
    const incoming = Math.atan2(a.x - p.x, a.z - p.z), outgoing = Math.atan2(p.x - b.x, p.z - b.z);
    const turn = Math.atan2(Math.sin(outgoing - incoming), Math.cos(outgoing - incoming));
    p.yaw = i === 0 ? outgoing : p === b ? incoming : incoming + turn / 2;
    if (a !== p && b !== p && turn) p.speed = Math.min(p.speed, Math.sqrt(lateral * (p.d + b.d) / (2 * Math.abs(turn))));
  }
  for (let i = points.length - 1; i > 0; i--) {
    const a = points[i - 1], b = points[i];
    // Feather the brakes over the final metres and ease into the first
    // wheel turns. Tractive effort rolls off as the boiler picks up speed.
    const brake = steam ? Math.min(2.55, 1.15 + b.speed * .48) : 16;
    a.speed = Math.min(a.speed, Math.sqrt(b.speed ** 2 + 2 * brake * b.d));
  }
  const legs = [];
  let t = 0;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const pull = steam ? Math.min(2.12 - .045*a.speed, .92 + .5*a.speed) : 12;
    b.speed = Math.min(b.speed, Math.sqrt(a.speed ** 2 + 2 * pull * b.d));
    const dt = 2 * b.d / (a.speed + b.speed);
    legs.push({ a, b, t0: t, t1: t + dt, accel: (b.speed - a.speed) / dt });
    t += dt;
    if (b.pause) {
      legs.push({ a: b, b, t0: t, t1: t + b.pause, stop: true, accel: 0 });
      t += b.pause;
    }
  }
  return { legs, secs: t, points };
}
export const TRUCK = truckPlan();
export const TRAIN = truckPlan(true);
let railLength = 0;
for (const p of TRAIN.points) {
  const ground = u => truckGround(p.x + u*Math.cos(p.yaw), p.z - u*Math.sin(p.yaw));
  p.y = Math.max(ground(-HALF_GAUGE), ground(0), ground(HALF_GAUGE)) + .105;
  p.distance = railLength += p.d;
}
TRAIN.length = railLength;
TRAIN.stops = TRAIN.points.filter(p=>p.pause).map(p=>p.distance);

// One set of local bounds for the meshes, standing surfaces and gunfire.
// The shorter holiday delivery keeps its original wheelbases and stops.
function freightCar({centre,axle,length},kind,supplySlot=false) {
  const end=length/2;
  const boxes=[];
  function part(type,x0,x1,y0,y1,z0,z1) {
    boxes.push({type,x0,x1,y0,y1,z0,z1});
  }
  part('deck',-.75,.75,.4,.8,-end,end);
  if(kind==='boxcar'){
    part('roof',-.8,.8,2.9,3.03,-end,end);
    for(const side of [-1,1]){
      const z=side*(end-.065);
      part('end',-.75,.75,.8,2.9,z-.065,z+.065);
      for(const x of [-.69,.69]){
        const edge=side*.82;
        part('siding',x-.06,x+.06,.8,2.9,Math.min(edge,z),Math.max(edge,z));
      }
    }
  } else if(kind==='hopper'){
    part('floor',-.78,.78,.8,1.14,-end,end);
    for(const s of [-1,1]){
      part('rim',s*.74-.07,s*.74+.07,1.14,2.77,-end,end);
      part('rim',-.74,.74,1.14,2.77,s*2.39-.08,s*2.39+.08);
    }
  } else if(kind==='tank'){
    part('barrel',-.72,.72,.8,2.18,-2.22,2.22);
    part('crown',-.54,.54,2.18,2.5,-2.1,2.1);
    part('dome',-.29,.29,2.5,3.04,-.32,.32);
  } else if(kind==='containers'){
    part('containers',-.68,.68,.8,2.51,-2.1,2.1);
  } else {
    part(kind,-.72,.72,.8,kind==='timber'?1.88:2.12,-end+.06,kind==='timber'?-.08:-.55);
  }
  return {kind,centre,axle,length,boxes,supplySlot};
}

// Layout IDs travel in the snapshot. Keep the first two stable for the
// ride preview, then shuffle the rest identically on client and server.
export const FREIGHT_KINDS=['boxcar','timber','hopper','tank','containers'];
export const FREIGHT_LOADS=Array.from({length:32},(_,id)=>{
  const random=rng(7323+id*4739);
  const kinds=FREIGHT_KINDS.slice();
  for(let i=0;i<id%4;i++) kinds.push(FREIGHT_KINDS[Math.floor(random()*FREIGHT_KINDS.length)]);
  if(id===1) [kinds[0],kinds[1]]=[kinds[1],kinds[0]];
  if(id>1) for(let i=kinds.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [kinds[i],kinds[j]]=[kinds[j],kinds[i]];
  }
  const cars=kinds.map((kind,i)=>freightCar({centre:6.25+5.31*i,axle:1.68,length:5},kind,i===kinds.indexOf('boxcar')));
  cars.push({...TRAIN_CARS.at(-1),centre:cars.at(-1).centre+6.04});
  return cars;
});

// Express trips use the first exit in the chosen direction. These are the
// through routes along Main Street and the cave, without a lap or a stop.
export const FREIGHT_ROUTES=[12,24,30,54,90,96,102,132,138,156,168,174];

export function trainCover(train,o,d) {
  if(!train?.cars) return Infinity;
  let hit=Infinity;
  for(const b of [train,...train.cars]){
    const {u,v}=toTruck(b,o.x,o.z);
    const origin={x:u,y:o.y-b.y,z:v};
    const dir={x:d.x*b.c-d.z*b.s,y:d.y,z:d.x*b.s+d.z*b.c};
    if(b.car?.boxes){
      for(const box of b.car.boxes) hit=Math.min(hit,rayBox(origin,dir,box));
    } else {
      const half=truckHalf(b);
      const block=(z0,z1,y1)=>{hit=Math.min(hit,rayBox(origin,dir,{x0:-half,x1:half,y0:.35,y1,z0,z1}));};
      if(!b.car) for(const q of TRUCK_PARTS) block(q.v0,q.v1,q.top);
      else {
        const {length,deck,top}=b.car;
        block(-length/2,deck?.front ?? length/2,top);
        if(deck) block(deck.front,deck.back,deck.top);
      }
    }
  }
  return hit;
}

export function freightLanding(train,pos,index) {
  if(!train?.cars) return null;
  for(const [i,b] of train.cars.entries()){
    if(!b.car.boxes || (index!=null && i!==index)) continue;
    if(!['boxcar','timber','crates'].includes(b.car.kind)) continue;
    const z=b.car.kind==='boxcar'?0:b.car.kind==='timber'?b.car.length/5:.46;
    if(pos){
      const {u,v}=toTruck(b,pos.x,pos.z);
      if(Math.abs(u)>2.2 || v-z < -3.6 || v-z > 1.2 || pos.y>b.y+.5 || pos.y<b.y-1) continue;
    }
    const target=fromTruck(b,0,z);
    if(inCanyon(target.x,target.z,1)) return {...target,index:i,ceiling:b.car.kind==='boxcar'?b.y+2.9:Infinity};
  }
  return null;
}

export function freightCeiling(train,pos) {
  for(const b of train?.cars || []){
    if(b.car.kind!=='boxcar') continue;
    const {u,v}=toTruck(b,pos.x,pos.z);
    if(Math.abs(u)<.8 && Math.abs(v)<b.car.length/2 && pos.y<b.y+2.9) return b.y+2.9;
  }
  return Infinity;
}

export const RAILWAY=surveyRailway(TRAIN.points,RAIL_BRIDGES,TUNNELS,terrain,railBridge,HALF_GAUGE);
export function trainRun(code, freight=null) {
  if(!RAILWAY.codes.has(code)) return TRAIN;
  const cars=FREIGHT_LOADS[freight] ?? TRAIN_CARS;
  const tail=cars.at(-1).centre+CABOOSE_DECK.back;
  const trip=itinerary(RAILWAY,TUNNELS,TRAIN_STATIONS,code,tail,freight!==null);
  const {points}=trip;
  const timing=timeRoute(points,true);
  const halts=timing.legs.filter(l=>l.stop);
  return {...trip,...timing,freight,tail,length:points.at(-1).distance,
    stops:halts.map(l=>l.a.distance),departures:halts.map(l=>l.t1)};
}

// The cars follow by distance, including while the engine brakes and waits.
// Extend the first tangent backwards into the tunnel for the initial rollout.
export function trainRailAt(distance,plan=TRAIN) {
  const points = plan.points;
  let lo=1, hi=points.length-1;
  while(lo<hi) {
    const i=(lo+hi)>>1;
    if(points[i].distance<distance) lo=i+1;
    else hi=i;
  }
  const a=points[lo-1], b=points[lo], k=(distance-a.distance)/b.d;
  const turn=b.yaw-a.yaw;
  return { x:a.x+(b.x-a.x)*k, z:a.z+(b.z-a.z)*k, y:a.y+(b.y-a.y)*k,
    yaw:a.yaw + Math.atan2(Math.sin(turn),Math.cos(turn))*k };
}

export function truckAt(t, winter=false, plan=winter ? TRAIN : TRUCK) {
  const legs = plan.legs;
  let lo = 0, hi = legs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (legs[mid].t1 <= t) lo = mid + 1;
    else hi = mid;
  }
  const { a, b, t0, t1, accel, stop } = legs[lo];
  const dt = Math.max(0, Math.min(t, t1) - t0);
  const k = stop ? 0 : (a.speed + .5 * accel * dt) * dt / b.d;
  const turn = b.yaw - a.yaw;
  const yaw = a.yaw + Math.atan2(Math.sin(turn), Math.cos(turn)) * k;
  return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, yaw, accel, stopped: !!stop, done: t >= plan.secs,
    plan:winter ? plan : undefined, distance: winter ? a.distance + k*b.d : undefined, speed: a.speed + accel*dt };
}

// ---- the truck is solid. Its frame: u across, v along (the nose is at -v, as in makeTruck); tops over its ground.
export const TRUCK_HALF = 1.1;
export const TRUCK_PARTS = [
  { v0: -2.85, v1: -1.35, top: 1.25 }, // hood
  { v0: -1.35, v1: -0.4, top: 2.05 }, // cab roof
  { v0: -0.4, v1: 1.8, top: 2.85 }, // the mattress on the rack
  { v0: 1.8, v1: 2.65, top: 2.58 }, // leaning mattress and rack
  { v0: 2.65, v1: 3.55, top: 1.77 }, // tailgate and washer
];
export function truckBody(tk) {
  if (!tk || tk.done) return null;
  const { x, z, yaw, stopped } = tk;
  const b = { x, z, yaw, stopped, distance:tk.distance, accel: tk.accel, y: truckGround(x, z), c: Math.cos(yaw), s: Math.sin(yaw) };
  // Support the wheels and bumpers even when the centre is still in the creek.
  for (const u of [-truckHalf(b), truckHalf(b)]) {
    for (const v of [-2.85, -1.85, 1.6, 3.55]) {
      const p = fromTruck(b, u, v);
      b.y = Math.max(b.y, truckGround(p.x, p.z) - (Math.abs(v) > 2 ? 0.4 : 0.08));
    }
  }
  if (tk.distance !== undefined) {
    b.speed = tk.speed;
    b.plan = tk.plan;
    b.y = trainRailAt(tk.distance,tk.plan).y;
    b.cars = (FREIGHT_LOADS[tk.plan?.freight] ?? TRAIN_CARS).map(car => {
      const front = trainRailAt(tk.distance-car.centre+car.axle,tk.plan);
      const rear = trainRailAt(tk.distance-car.centre-car.axle,tk.plan);
      const yaw = Math.atan2(rear.x-front.x,rear.z-front.z);
      return { x:(front.x+rear.x)/2, z:(front.z+rear.z)/2, y:(front.y+rear.y)/2,
        c:Math.cos(yaw), s:Math.sin(yaw), car };
    });
  }
  return b;
}
const truckHalf = b => TRUCK_HALF * (b.distance!==undefined || b.car ? TRAIN_WIDTH_SCALE : 1);
const toTruck = (b, x, z) => { const dx = x - b.x, dz = z - b.z; return { u: dx * b.c - dz * b.s, v: dx * b.s + dz * b.c }; };
const fromTruck = (b, u, v) => ({ x: b.x + u * b.c + v * b.s, z: b.z - u * b.s + v * b.c });
// A short hop from the open end or either side lands between the handrails.
// Keep the target on the moving car so a slow frame can't pull it away.
export function cabooseLanding(b, pos) {
  const car=b?.cars?.at(-1);
  if (!car) return null;
  const deck=car.car.deck;
  const target=fromTruck(car,0,(deck.front+deck.back)/2);
  if (!inCanyon(target.x,target.z,1)) return null;
  if (pos) {
    const {u,v}=toTruck(car,pos.x,pos.z);
    if (v<deck.front+.2 || Math.hypot(Math.max(0,Math.abs(u)-deck.half),Math.max(0,v-deck.back))>1.45) return null;
    if (pos.y>car.y+deck.top-.3 || pos.y<car.y-1) return null;
  }
  return target;
}

// the highest part under (x, z) you could stand on from these feet, or -Infinity
export function truckTop(b, x, z, feet, pad = 0) {
  let h = -Infinity; if (!b) return h;
  for (const car of b.cars || []) h = Math.max(h,truckTop(car,x,z,feet,pad));
  const { u, v } = toTruck(b, x, z); if (Math.abs(u) > truckHalf(b) + pad) return h;
  if (b.car) {
    if(b.car.boxes){
      for(const box of b.car.boxes){
        if(u>=box.x0-pad && u<=box.x1+pad && v>=box.z0-pad && v<=box.z1+pad && feet+STEP>=b.y+box.y1)
          h=Math.max(h,b.y+box.y1);
      }
      return h;
    }
    const {deck,top,length}=b.car;
    const end=deck ? deck.front : length/2;
    if (v>=-length/2-pad && v<=end+pad && b.y+top<=feet+STEP) return b.y+top;
    if (deck && v>=deck.front-pad && v<=deck.back+pad && Math.abs(u)<=deck.half+pad && b.y+deck.top<=feet+STEP) return b.y+deck.top;
    return h;
  }
  for (const q of TRUCK_PARTS) { const y = b.y + q.top; if (v >= q.v0 - pad && v <= q.v1 + pad && y <= feet + STEP && y > h) h = y; }
  return h;
}
// shove a body out of the sides and ends of the parts too tall to step onto; true if it moved
export function truckPush(b, o, r, feet, height) {
  if (!b) return false;
  let moved = false;
  for (const car of b.cars || []) if (truckPush(car,o,r,feet,height)) moved = true;
  if (feet + height <= b.y) return moved;
  const { u, v } = toTruck(b, o.x, o.z);
  if (b.car) {
    if(b.car.boxes){
      for(const box of b.car.boxes){
        if(feet+height<=b.y+box.y0 || feet+STEP>=b.y+box.y1) continue;
        const local=toTruck(b,o.x,o.z);
        const p=pushOut(local.u,local.v,r,box);
        if(p){ Object.assign(o,fromTruck(b,p.x,p.z)); moved=true; }
      }
      return moved;
    }
    if (feet + STEP >= b.y + b.car.top) return false;
    const half = b.car.length/2, deck = b.car.deck;
    // Once boots clear the platform, only the cabin blocks forward motion.
    const end = !deck ? half : feet + STEP < b.y + deck.top ? deck.back : deck.front;
    const p = pushOut(u,v,r,{ x0:-truckHalf(b), x1:truckHalf(b), z0:-half, z1:end });
    if (p) Object.assign(o,fromTruck(b,p.x,p.z));
    return !!p;
  }
  let q = { u, v };
  for (let i = 0; i < TRUCK_PARTS.length;) {
    if (b.y + TRUCK_PARTS[i].top <= feet + STEP) { i++; continue; }
    const v0 = TRUCK_PARTS[i].v0; while (i < TRUCK_PARTS.length && b.y + TRUCK_PARTS[i].top > feet + STEP) i++; // a run of tall parts
    const p = pushOut(q.u, q.v, r, { x0: -truckHalf(b), x1: truckHalf(b), z0: v0, z1: TRUCK_PARTS[i - 1].v1 });
    if (p) { q = { u: p.x, v: p.z }; moved = true; }
  }
  if (moved) { const w = fromTruck(b, q.u, q.v); o.x = w.x; o.z = w.z; }
  return moved;
}
// a rider keeps their spot on the truck as it moves and turns
export function truckCarry(from, to, o) {
  if (from.cars && to.cars) {
    const i=from.cars.findIndex(car=>Number.isFinite(truckTop(car,o.x,o.z,o.y)));
    if (i>=0) return truckCarry(from.cars[i],to.cars[i],o);
  }
  const { u, v } = toTruck(from, o.x, o.z), w = fromTruck(to, u, v);
  o.x = w.x; o.z = w.z; if (o.y !== undefined) o.y += to.y - from.y;
  if (o.yaw !== undefined) o.yaw += Math.atan2(to.s*from.c-to.c*from.s, to.c*from.c+to.s*from.s);
  return o;
}

// ---- queries
export const jeepGround = (x,z,feet) => groundAt(x,z,feet,jeepSolids);
export const collideJeep = (o,y) => collide(o,1,y,1.6,false,jeepSolids);
export function groundAt(x, z, feet, solids = SOLIDS) {
  let h = terrain(x, z);
  if (bunkerCell(x,z)) h = bunkerFloor(x,z);
  else if (feet>=CREST.y-.5 || (!safeInsideDist(x, z) && !pointInPoly(x, z))) { const v = voidFloor(x, z, feet); if (v !== null) h = v; }
  const crossing=railBridge(x,z);
  if (crossing!==null && crossing-SLEEPER_DROP<=feet+STEP) h=Math.max(h,crossing-SLEEPER_DROP);
  const cart = SECRET.parked;
  if (cart && x >= cart.x0 && x <= cart.x1 && z >= cart.z0 && z <= cart.z1 && cart.y1 <= feet + STEP) h = Math.max(h, cart.y1);
  const useGrid = solids === SOLIDS || solids === jeepSolids;
  const skipCactus = solids === jeepSolids;
  const list = useGrid ? cellAt(STAND_GRID, x, z) : solids;
  if (list) {
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if ((!useGrid && c.noStand) || (skipCactus && c.k === 'cactus') || c.y1 > feet + STEP || c.y1 <= h) continue;
      if (c.r) { if ((x - c.x) ** 2 + (z - c.z) ** 2 < c.r * c.r) h = c.y1; }
      else if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1) h = c.y1;
    }
  }
  // Catch a jump back from the header on the parapet before stepping down
  // onto the road. The spillway slab itself ends halfway under this wall.
  if (z < -68 && feet + STEP >= CREST_WALL.y) {
    const p = crestPolar(x,z);
    if (atSpill(p) && p.r >= CREST_WALL.r0 && p.r <= CREST_WALL.r1)
      h = Math.max(h, CREST_WALL.y);
  }
  if (z < -68 && feet >= CREST.y) for (const c of crestBlocks) {
    if (c.y1 > feet + STEP || c.y1 <= h) continue;
    const {u,v}=segLocal(c.s,x,z);
    if (u>=c.u0 && u<=c.u1 && v>=c.v0 && v<=c.v1) h=c.y1;
  }
  if (x >= mineX0 && x <= mineX1 && z >= mineZ0 && z <= mineZ1) {
    for (const c of MINE_SOLIDS) {
      if (c.noStand || c.y1 > feet + STEP || c.y1 <= h) continue;
      const { u, v } = segLocal(c.s, x, z);
      if (u >= c.u0 && u <= c.u1 && v >= c.v0 && v <= c.v1) h = c.y1;
    }
  }
  return h;
}

export function pushOut(x, z, r, b) {
  const cx = Math.max(b.x0, Math.min(x, b.x1)), cz = Math.max(b.z0, Math.min(z, b.z1));
  const dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return null;
  if (d2 > 1e-9) { const d = Math.sqrt(d2), k = (r - d) / d; return { x: x + dx * k, z: z + dz * k }; }
  const opts = [[b.x0 - r - x, 0], [b.x1 + r - x, 0], [0, b.z0 - r - z], [0, b.z1 + r - z]];
  opts.sort((a, c) => Math.abs(a[0] + a[1]) - Math.abs(c[0] + c[1]));
  return { x: x + opts[0][0], z: z + opts[0][1] };
}

export function collide(o, r, feet, height, enemy = false, solids = SOLIDS) {
  const h = enemy ? Math.min(height, 2.35) : height;
  const useGrid = solids === SOLIDS || solids === jeepSolids;
  const skipCactus = solids === jeepSolids;
  for (let pass = 0; pass < 2; pass++) {
    if (useGrid) {
      const stamp = ++queryStamp;
      const ix0 = Math.max(0, Math.min(SOLID_GRID.nx - 1, Math.floor((o.x - r - SOLID_GRID.x0) / SOLID_GRID.cell)));
      const ix1 = Math.max(0, Math.min(SOLID_GRID.nx - 1, Math.floor((o.x + r - SOLID_GRID.x0) / SOLID_GRID.cell)));
      const iz0 = Math.max(0, Math.min(SOLID_GRID.nz - 1, Math.floor((o.z - r - SOLID_GRID.z0) / SOLID_GRID.cell)));
      const iz1 = Math.max(0, Math.min(SOLID_GRID.nz - 1, Math.floor((o.z + r - SOLID_GRID.z0) / SOLID_GRID.cell)));
      for (let iz = iz0; iz <= iz1; iz++) {
        const row = iz * SOLID_GRID.nx;
        for (let ix = ix0; ix <= ix1; ix++) {
          const list = SOLID_GRID.cells[row + ix];
          if (!list) continue;
          for (let i = 0; i < list.length; i++) {
            const c = list[i];
            if (c._cs === stamp) continue;
            c._cs = stamp;
            if (skipCactus && c.k === 'cactus') continue;
            const y1 = enemy && c.windowTop ? c.windowTop : c.y1;
            if (c.over || y1 <= feet + STEP || c.y0 >= feet + h) continue;
            if (c.r) { const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-6) { o.x = c.x + dx / d * m; o.z = c.z + dz / d * m; } }
            else { const q = pushOut(o.x, o.z, r, c); if (q) { o.x = q.x; o.z = q.z; } }
          }
        }
      }
    } else {
      for (const c of solids) {
        const y1 = enemy && c.windowTop ? c.windowTop : c.y1;
        if (c.over || y1 <= feet + STEP || c.y0 >= feet + h) continue;
        if (c.r) { const dx = o.x - c.x, dz = o.z - c.z, d = Math.hypot(dx, dz), m = c.r + r; if (d < m && d > 1e-6) { o.x = c.x + dx / d * m; o.z = c.z + dz / d * m; } }
        else { const q = pushOut(o.x, o.z, r, c); if (q) { o.x = q.x; o.z = q.z; } }
      }
    }
    for (const c of GATED) { if (!gateShut(c) || c.y1 <= feet + STEP || c.y0 >= feet + h) continue; const q = pushOut(o.x, o.z, r, c); if (q) { o.x = q.x; o.z = q.z; } }
    const oriented = o.x < -34 && o.z < -12 ? mineBlocks
      : o.z < -68 && feet+h > CREST.y-7.5 ? crestBlocks : null;
    if (oriented) {
      for (const c of oriented) {
        if (c.y1 <= feet + STEP || c.y0 >= feet + h) continue;
        const lv = segLocal(c.s, o.x, o.z);
        const q = pushOut(lv.u, lv.v, r, { x0: c.u0, x1: c.u1, z0: c.v0, z1: c.v1 });
        if (q) { const w = segWorld(c.s, q.x, q.z); o.x = w.x; o.z = w.z; }
      }
    }
    const cart = SECRET.parked;
    if (cart && !enemy && cart.y1 > feet + STEP && cart.y0 < feet + h) {
      const q = pushOut(o.x, o.z, r, cart);
      if (q) { o.x = q.x; o.z = q.z; }
    }
    boundsCollide(o, r, feet);
  }
}

export function stepBody(o, dx, dz, r, feet, height, enemy = false) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.18));
  let curFeet = feet;
  for (let i = 0; i < n; i++) {
    o.x += dx / n;
    o.z += dz / n;
    collide(o, r, curFeet, height, enemy);
    curFeet = Math.max(curFeet, groundAt(o.x, o.z, curFeet));
  }
  return o;
}

// A descending roof can catch up to a jumping player even on the way
// down. Never discard that roof just because the eye is already above it.
export function passageRoof(x,z,feet) {
  const room=bunkerCell(x,z);
  if(room) return room.roof;
  if (x > -17 && x < 17) return Infinity;
  let roof = Infinity;
  for (const v of VOIDS) {
    if (v.gate && !SECRET[v.gate]) continue;
    for (const s of v.segs) {
      if (!s.ceil) continue;
      if (s.room) {
        const b=s.room;
        if (feet<b.y+b.height && x>=b.x0 && x<=b.x1 && z>=b.z0 && z<=b.z1) roof=Math.min(roof,b.y+b.height);
        continue;
      }
      const u = (x-s.ax)*s.tx+(z-s.az)*s.tz;
      const endPad = .24;
      if (u < -endPad || u > s.len+endPad || Math.abs((x-s.ax)*s.tz-(z-s.az)*s.tx) > s.hw+.12) continue;
      const floor = s.ay+(s.by-s.ay)*Math.max(0,Math.min(1,u/s.len));
      if (feet >= floor-1.3 && feet < floor+s.ceil+.1) roof = Math.min(roof,floor+s.ceil);
    }
  }
  const mr = mineRoomAt(x, z, feet, 0.12);
  if (mr && feet < mr.floor + mr.room.ceil + 0.1) roof = Math.min(roof, mr.floor + mr.room.ceil);
  return roof;
}
export function ceilingAt(x, z, feet, height) {
  let ceil = Infinity;
  const list = cellAt(CEIL_GRID, x, z);
  if (list) {
    const minY = feet + height - 0.15;
    for (let i = 0; i < list.length; i++) {
      const c = list[i];
      if (c.y0 >= minY && c.y0 < ceil && x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1) ceil = c.y0;
    }
  }
  return Math.min(ceil,passageRoof(x,z,feet));
}

export const onFortDeck = (x, z, y) => fortRects.find((f) => x > f.x0 && x < f.x1 && z > f.z0 && z < f.z1 && y > f.y + 2.4) || null;
export const onFortStair = (x, z, y) => fortRects.find((f) => y > f.y + 0.15 && (f.id === 'norte'
  ? x >= 5.7 && x <= 8.3 && z >= -58.2 && z <= -47.6
  : x >= -8.3 && x <= -5.7 && z >= 47.6 && z <= 58.2)) || null;
export const onTowerDeck = (x, z, y) => (x > TOWER.x0 && x < TOWER.x1 && z > TOWER.z0 && z < TOWER.z1 && y > towerRect.y + TOWER.h - 0.6 ? towerRect : null);
export const onTowerStair = (x, z, y) => {
  const S = TOWER_STAIR;
  return y > towerRect.y+.15 && x >= S.x0 && x <= S.x1 && z >= S.z0 && z <= (x <= S.turn ? S.z1 : S.bend)
    && (z <= S.bend || y < START_BELL.deck-.6) ? towerRect : null;
};
function onFortLanding(f, x, z, y) {
  if (y < f.y + f.h - 0.65) return false;
  if (f.id === 'tower') return onTowerStair(x,z,y) || onBuildingRoof(x,z,y)?.id === 'mision';
  const s = f.id === 'norte' ? 1 : -1;
  const c = FORT_CARGO;
  if (x*s >= (c.x0+c.x1)/2 && x*s <= c.x1 && z*s >= c.z0 && z*s <= c.z1) return true;
  return f.id === 'norte' ? x >= 5.2 && x <= 8.2 && z >= -58.2 && z <= -55.5 : x >= -8.2 && x <= -5.2 && z >= 55.5 && z <= 58.2;
}
// Allow the stairs, cargo landings and church roof, keeping the other deck edges exit-only.
export function fortStairOnly(o, prevX, prevZ, prevY, r, y) {
  for (const f of ELEVATED_DECKS) {
    if (y < f.y + f.h - 0.35) continue;
    const wasOnDeck = prevX > f.x0 && prevX < f.x1 && prevZ > f.z0 && prevZ < f.z1 && prevY >= f.y + f.h - 0.5;
    if (wasOnDeck || onFortLanding(f, prevX, prevZ, prevY)) continue;
    const q = pushOut(o.x, o.z, r, f);
    if (q) { o.x = q.x; o.z = q.z; }
  }
  return o;
}

export function rayBox(o, d, b) {
  let tmin = 0, tmax = Infinity;
  const dx = d.x;
  if (Math.abs(dx) < 1e-9) { if (o.x < b.x0 || o.x > b.x1) return Infinity; }
  else {
    const inv = 1 / dx;
    let t1 = (b.x0 - o.x) * inv, t2 = (b.x1 - o.x) * inv;
    if (t1 > t2) { const k = t1; t1 = t2; t2 = k; }
    if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return Infinity;
  }
  const dy = d.y;
  if (Math.abs(dy) < 1e-9) { if (o.y < b.y0 || o.y > b.y1) return Infinity; }
  else {
    const inv = 1 / dy;
    let t1 = (b.y0 - o.y) * inv, t2 = (b.y1 - o.y) * inv;
    if (t1 > t2) { const k = t1; t1 = t2; t2 = k; }
    if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return Infinity;
  }
  const dz = d.z;
  if (Math.abs(dz) < 1e-9) { if (o.z < b.z0 || o.z > b.z1) return Infinity; }
  else {
    const inv = 1 / dz;
    let t1 = (b.z0 - o.z) * inv, t2 = (b.z1 - o.z) * inv;
    if (t1 > t2) { const k = t1; t1 = t2; t2 = k; }
    if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return Infinity;
  }
  return tmin;
}
function rayPrism(o, d, w) {
  if (rayBox(o, d, w) === Infinity) return Infinity;
  const ox = o.x - w.ax, oz = o.z - w.az;
  let tmin = 0, tmax = Infinity;
  const ou = ox * w.tx + oz * w.tz, du = d.x * w.tx + d.z * w.tz;
  if (Math.abs(du) < 1e-9) { if (ou < 0 || ou > w.len) return Infinity; }
  else {
    const inv = 1 / du;
    let t1 = -ou * inv, t2 = (w.len - ou) * inv;
    if (t1 > t2) { const k = t1; t1 = t2; t2 = k; }
    if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return Infinity;
  }
  const dy = d.y;
  if (Math.abs(dy) < 1e-9) { if (o.y < w.y0 || o.y > w.y1) return Infinity; }
  else {
    const inv = 1 / dy;
    let t1 = (w.y0 - o.y) * inv, t2 = (w.y1 - o.y) * inv;
    if (t1 > t2) { const k = t1; t1 = t2; t2 = k; }
    if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return Infinity;
  }
  const on = ox * w.nx + oz * w.nz, dn = d.x * w.nx + d.z * w.nz;
  if (Math.abs(dn) < 1e-9) { if (on < 0 || on > w.thick) return Infinity; }
  else {
    const inv = 1 / dn;
    let t1 = -on * inv, t2 = (w.thick - on) * inv;
    if (t1 > t2) { const k = t1; t1 = t2; t2 = k; }
    if (t1 > tmin) tmin = t1; if (t2 < tmax) tmax = t2;
    if (tmin > tmax) return Infinity;
  }
  if (w.eastBank) {
    const ob = o.y - eastBankTop(o.x), db = d.y - bankSlope * d.x;
    if (Math.abs(db) < 1e-9) { if (ob > 0) return Infinity; }
    else {
      const t0 = -ob / db;
      if (db > 0) { if (t0 < tmax) tmax = t0; }
      else { if (t0 > tmin) tmin = t0; }
      if (tmin > tmax) return Infinity;
    }
  }
  return tmin;
}

// A rocket can cross the whole door or a glass slit between two substeps.
export function crossesArmor(a,b) {
  const d = { x:b.x-a.x, y:b.y-a.y, z:b.z-a.z };
  return BLAST_DOORS.some(c=>gateShut(c) && rayBox(a,d,c)<=1) || watchPost.some(c=>rayBox(a,d,c)<=1);
}

const DAM_LAYERS = [[CANYON_Y0, 3], [3, 8], [8, 13], [13, 18], [18, 22], [22, DAM.crest - 0.8]];
export const CREST_WALL={skirt:DAM.rf-.42,r0:DAM.rf-.3,r1:DAM.rf+.3,a0:-DAM.th-.012,a1:GUN_DECK.a0,y:CREST.y+1.1,depth:1.1};
const upstreamWall={r0:DAM.rf+DAM.road-.4,r1:DAM.rf+DAM.road,a0:-DAM.th-.012,a1:DAM.th+.012,y:CREST.y+1,depth:1};
const deckPrisms = [GUN_SLAB,SPILL_SLAB,CREST_WALL,upstreamWall].flatMap(({r0,r1,a0,a1,depth,y=CREST.y}) => {
  const n = Math.ceil((a1-a0)*r1/1.1), span = (a1-a0)/n, len = span*r1*1.02;
  return Array.from({length:n}, (_,i) => {
    const a = a0 + (i+.5)*span, tx = Math.cos(a), tz = Math.sin(a);
    const ax = DAM.cx + tz*r0 - tx*len/2, az = DAM.cz - tx*r0 - tz*len/2;
    const thick = r1-r0;
    return {ax,az,tx,tz,nx:tz,nz:-tx,len,thick,
      x0:ax+Math.min(0,tz*thick), x1:ax+tx*len+Math.max(0,tz*thick),
      z0:az-tx*thick+Math.min(0,tz*len), z1:az+Math.max(0,tz*len), y0:y-depth,y1:y};
  });
});
export const RAY_WALLS = CANYON_WALLS.flatMap((w, k) => (!DAM_WALLS.includes(k) ? [k===TUNNELS[0].wall ? {...w,y1:CREST.y,eastBank:true} : w] : DAM_LAYERS.map(([y0, y1]) => {
  const o = damBack((y0 + y1) / 2) - 0.15, ax = w.ax + w.nx * o, az = w.az + w.nz * o, bx = w.bx + w.nx * o, bz = w.bz + w.nz * o;
  const cx = ax + w.nx * w.thick, cz = az + w.nz * w.thick, ex = bx + w.nx * w.thick, ez = bz + w.nz * w.thick;
  return { ...w, ax, az, bx, bz, y0, y1, x0: Math.min(ax, bx, cx, ex), x1: Math.max(ax, bx, cx, ex), z0: Math.min(az, bz, cz, ez), z1: Math.max(az, bz, cz, ez) };
})));
const WALL_GRID = buildGrid(RAY_WALLS, 4);

function traverseRayGrid(grid, o, d, best, testItem) {
  let t0 = 0, t1 = best;
  if (Math.abs(d.x) < 1e-9) { if (o.x < grid.x0 || o.x > grid.x1) return best; }
  else {
    const inv = 1 / d.x;
    let a = (grid.x0 - o.x) * inv, b = (grid.x1 - o.x) * inv;
    if (a > b) { const k = a; a = b; b = k; }
    if (a > t0) t0 = a; if (b < t1) t1 = b;
    if (t0 > t1) return best;
  }
  if (Math.abs(d.z) < 1e-9) { if (o.z < grid.z0 || o.z > grid.z1) return best; }
  else {
    const inv = 1 / d.z;
    let a = (grid.z0 - o.z) * inv, b = (grid.z1 - o.z) * inv;
    if (a > b) { const k = a; a = b; b = k; }
    if (a > t0) t0 = a; if (b < t1) t1 = b;
    if (t0 > t1) return best;
  }
  const cell = grid.cell;
  const sx = o.x + d.x * t0, sz = o.z + d.z * t0;
  let ix = Math.max(0, Math.min(grid.nx - 1, Math.floor((sx - grid.x0) / cell)));
  let iz = Math.max(0, Math.min(grid.nz - 1, Math.floor((sz - grid.z0) / cell)));
  const stepX = d.x > 1e-9 ? 1 : d.x < -1e-9 ? -1 : 0;
  const stepZ = d.z > 1e-9 ? 1 : d.z < -1e-9 ? -1 : 0;
  const tDeltaX = stepX ? Math.abs(cell / d.x) : Infinity;
  const tDeltaZ = stepZ ? Math.abs(cell / d.z) : Infinity;
  let tMaxX = stepX > 0 ? t0 + (grid.x0 + (ix + 1) * cell - sx) / d.x : stepX < 0 ? t0 + (grid.x0 + ix * cell - sx) / d.x : Infinity;
  let tMaxZ = stepZ > 0 ? t0 + (grid.z0 + (iz + 1) * cell - sz) / d.z : stepZ < 0 ? t0 + (grid.z0 + iz * cell - sz) / d.z : Infinity;
  const stamp = ++queryStamp;
  let tCur = t0;
  while (tCur <= best && tCur <= t1) {
    const list = grid.cells[iz * grid.nx + ix];
    if (list) {
      for (let i = 0; i < list.length; i++) {
        const c = list[i];
        if (c._rs === stamp) continue;
        c._rs = stamp;
        best = testItem(c, best);
      }
    }
    if (tMaxX < tMaxZ) {
      tCur = tMaxX; tMaxX += tDeltaX; ix += stepX;
      if (ix < 0 || ix >= grid.nx) break;
    } else {
      tCur = tMaxZ; tMaxZ += tDeltaZ; iz += stepZ;
      if (iz < 0 || iz >= grid.nz) break;
    }
  }
  return best;
}

export function wallDist(o, d, max, noGround = false) {
  // Intersect doors before tracing the hollow tunnel from either direction.
  for (const c of GATED) if (gateShut(c)) max=Math.min(max,rayBox(o,d,c));
  const inside = enclosedAt(o);
  if (inside) {
    if(inside.v===BUNKER) for (const b of bunkerSolids) max=Math.min(max,rayBox(o,d,b));
    if(inside.v===PLANT) {
      for(const b of MAP.boxes) if(b.k==='motor') max=Math.min(max,rayBox(o,d,b));
    }
    if(inside.v===VOIDS[0]) {
      for(const b of MINE_SOLIDS) max=Math.min(max,rayPrism(o,d,b));
      for(const b of MINE_PILLARS) max=Math.min(max,rayPrism(o,d,b));
    }
    for (let s = 0.15; s < max; s += 0.15) {
      const p = { x: o.x + d.x * s, y: o.y + d.y * s, z: o.z + d.z * s }, q = enclosedAt(p);
      if (!q) {
        const exitsHatch = p.y >= CREST.y && inHatch(p.x - d.x*.15,p.z - d.z*.15);
        return exitsHatch || (pointInPoly(p.x,p.z) && p.y>terrain(p.x,p.z))
          ? s + wallDist(p,d,max-s,noGround) : s;
      }
      if (p.y <= q.y + 0.02 || p.y >= q.ceil) return s;
    }
    return max;
  }
  let best = traverseRayGrid(SHOT_GRID, o, d, max, (c, cur) => {
    const h = rayBox(o, d, c._rbox || c);
    return h < cur ? h : cur;
  });
  if (o.y>=CREST.y && d.y<0) {
    const t=(CREST.y-o.y)/d.y;
    if(t<best) {
      const x=o.x+t*d.x,z=o.z+t*d.z,p=crestPolar(x,z);
      if(p.r>=DAM.rf && p.r<=DAM.rf+DAM.road && Math.abs(p.a)<=DAM.th) {
        if(!inHatch(x,z)) best=t;
        else if(t+.01<best) {
          const below={x:x+.01*d.x,y:CREST.y+.01*d.y,z:z+.01*d.z};
          if(enclosedAt(below)) best=t+.01+wallDist(below,d,best-t-.01,noGround);
        }
      }
    }
  }
  if (Math.max(o.y,o.y+d.y*best) >= CREST.y-7.5)
    for (const w of crestBlocks) best=Math.min(best,rayPrism(o,d,w));
  if (Math.max(o.y, o.y+d.y*best) >= SPILL_SLAB.y-SPILL_SLAB.depth && Math.min(o.y, o.y+d.y*best) <= CREST_WALL.y)
    for (const w of deckPrisms) best = Math.min(best, rayPrism(o,d,w));
  best = traverseRayGrid(WALL_GRID, o, d, best, (w, cur) => {
    const h = rayPrism(o, d, w);
    if (h >= cur) return cur;
    // Trace across a mouth in either direction, including down the entry stairs.
    const x = o.x + d.x * (h + 0.01), z = o.z + d.z * (h + 0.01), y = o.y + d.y * (h + 0.01);
    const carved = enclosedAt({ x, y, z })?.v;
    if (h + 0.01 < cur && (carved === BUNKER || carved === PLANT)) {
      return h + 0.01 + wallDist({ x, y, z }, d, cur - h - 0.01, noGround);
    }
    return h;
  });
  if (!noGround && d.y < 0.5) for (let s = 0.5; s < best; s += 0.5) { if (!bunkerCell(o.x+d.x*s,o.z+d.z*s) && o.y + d.y * s < terrain(o.x + d.x * s, o.z + d.z * s)) { best = s; break; } }
  return best;
}
const inBox = (p, c) => p.x > c.x0 && p.x < c.x1 && p.z > c.z0 && p.z < c.z1 && p.y > c.y0 && p.y < c.y1;
function inShotSolid(p) {
  const list = cellAt(SHOT_GRID, p.x, p.z);
  if (!list) return false;
  for (let i = 0; i < list.length; i++) {
    const c = list[i];
    if (c.r ? (p.x - c.x) ** 2 + (p.z - c.z) ** 2 < c.r * c.r && p.y > c.y0 && p.y < c.y1 : inBox(p, c)) return true;
  }
  return false;
}
export const insideSolid = (p) => GATED.some(c => gateShut(c) && inBox(p,c)) || inShotSolid(p)
  || (p.x < -34 && p.z < -12 && mineBlocks.some((c) => { if (p.y <= c.y0 || p.y >= c.y1) return false; const lv = segLocal(c.s, p.x, p.z); return lv.u > c.u0 && lv.u < c.u1 && lv.v > c.v0 && lv.v < c.v1; }))
  || (p.z < -68 && p.y > CREST.y-7.5 && crestBlocks.some(w => rayPrism(p,{x:0,y:1,z:0},w) === 0))
  || (p.y < CREST_WALL.y && p.y > SPILL_SLAB.y-SPILL_SLAB.depth && deckPrisms.some(w => rayPrism(p,{x:0,y:1,z:0},w) === 0))
  || (!safeInsideDist(p.x, p.z) && !pointInPoly(p.x, p.z) && !(p.y>=CREST.y && p.x>=20 && p.x<=32.6 && p.z<-66) && p.y > CANYON_Y0 && p.y < CANYON_Y1 && (canyonOutDist(p.x, p.z) < CANYON_THICK || (p.x>36 && p.x<76 && p.z>-4 && p.z<90) || (p.z>75 && p.z<96 && p.x>-18 && p.x<57)) && !inVoid(p.x, p.z, p.y - 1));

export function indoorAt(x, z, y) {
  const b = buildingAt(x, z);
  if (b) return b;
  const f = fortAt(x, z, y);
  return f && y < f.y + f.h - 0.15 ? f : null;
}

export function bodyClear(x, z, y, r, h) {
  if (![x, z, y, r, h].every(Number.isFinite) || !inCanyon(x, z, r)) return false;
  const q = { x, z };
  collide(q, r, y, h);
  if (Math.hypot(q.x - x, q.z - z) > 1e-3) return false;
  return !insideSolid({ x, y: y + Math.min(0.6, h * 0.25), z });
}

export function outdoorClear(x, z, y, r, h) {
  return !indoorAt(x, z, y) && bodyClear(x, z, y, r, h);
}

export function sealIndoors(o, r, feet, height) {
  for (const b of BUILDINGS) {
    const q = pushOut(o.x, o.z, r, b);
    if (q) { o.x = q.x; o.z = q.z; }
  }
  for (const f of fortRects) {
    if (feet >= f.y + f.h - 0.15) continue;
    if (feet + height <= f.y) continue;
    const q = pushOut(o.x, o.z, r, f);
    if (q) { o.x = q.x; o.z = q.z; }
  }
}

export function nearestOutdoor(x, z, y, r, h) {
  const here = groundAt(x, z, (Number.isFinite(y) ? y : 50) + 2);
  if (outdoorClear(x, z, here, r, h)) return { x, z, y: here, moved: false };
  let best = null, bestD = Infinity;
  const take = (sx, sz) => {
    if (!inCanyon(sx, sz, r)) return;
    const sy = groundAt(sx, sz, terrain(sx, sz) + 1);
    if (Math.abs(sy - terrain(sx, sz)) > 1.6) return;
    if (!outdoorClear(sx, sz, sy, r, h)) return;
    const d = Math.hypot(sx - x, sz - z);
    if (d < bestD) { bestD = d; best = { x: sx, z: sz, y: sy, moved: true }; }
  };
  for (const o of OPENINGS) take(o.out.x + o.nx * (r + 0.6), o.out.z + o.nz * (r + 0.6));
  for (const d of MAP.doors) {
    const ox = d.out.x - d.in.x, oz = d.out.z - d.in.z, len = Math.hypot(ox, oz) || 1;
    take(d.out.x + (ox / len) * (r + 0.6), d.out.z + (oz / len) * (r + 0.6));
  }
  for (let rad = 0.8; rad <= 36; rad += 0.8) {
    const n = Math.max(10, Math.round((Math.PI * 2 * rad) / 0.8));
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2;
      take(x + Math.cos(a) * rad, z + Math.sin(a) * rad);
    }
    if (best && bestD <= rad + 0.05) break;
  }
  if (!best) for (const [sx, sz] of PLAYER_SPAWNS) take(sx, sz);
  return best || { x: 0, z: 0, y: groundAt(0, 0, 50), moved: true };
}

export function segHitsRect(a, b, r, m = 0) {
  let t0 = 0, t1 = 1; const dx = b.x - a.x, dz = b.z - a.z;
  const p = [-dx, dx, -dz, dz], q = [a.x - (r.x0 - m), (r.x1 + m) - a.x, a.z - (r.z0 - m), (r.z1 + m) - a.z];
  for (let i = 0; i < 4; i++) {
    if (Math.abs(p[i]) < 1e-9) { if (q[i] < 0) return false; continue; }
    const t = q[i] / p[i];
    if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return true;
}

// Test the nose and tail too, so a broadside train cannot pass through an axle.
export function trainPushJeep(train, q, yaw, y) {
  if (!train?.cars) return false;
  let moved = false;
  for (const offset of [0, -1.15, 1.15]) {
    const x = q.x + Math.sin(yaw)*offset, z = q.z + Math.cos(yaw)*offset;
    const point = { x, z };
    if (truckPush(train, point, 1.05, y, 1.6)) {
      q.x += point.x-x; q.z += point.z-z;
      moved = true;
    }
  }
  return moved;
}
