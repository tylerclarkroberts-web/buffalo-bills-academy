// EL HALO: La Presa's secrets, drawn. The mine crates on El Paso Alto and the miners' passage behind it, the hatch and
// LA ABUELA on the crest, the gatehouse (the control room), the open armory, the lake, and the
// flood. Where things are and what is open live in server/elhalo/map.js; world.js calls these and game.js moves them.
import * as THREE from 'three';
import valve from './assets/valve.json' with { type: 'json' };
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { frost } from './winter.js';
import { TRAIN_STATIONS, rng, MINE_RAMP, rampFloor, stationEnd, SECRET, VOIDS, MINE_ROOMS, MINE_PROPS, segWorld, segFloor, DAM, CRACK, RADIO, RADIO_DOOR, RADIO_SOLIDS, ORBITAL_CLUES, ORBITAL, GATEHOUSE, APRON, LOOKOUT, LEVER, FLOOD, damPoint, terrain } from '../../../../server/elhalo/map.js';
import { mineCrates } from './mineCrates.js';

import { FALL_TIME, SPILL_SECONDS } from '../../../../server/elhalo/flood.js';
import { buildAbuela } from './minigun.js';
import { layTracks } from './winterRails.js';
import { buildRailway } from './railway.js';
import { buildPlant } from './central.js';
import { buildSluice } from './sluice.js';
import { buildSpillways } from './spillways.js';
import { BUNKER_OFFSET } from '../../../../server/elhalo/bunker.js';
import { buildBlastDoors } from './blastDoors.js';
import { ARSENAL, buildArmory, buildKeys } from './armory.js';
import { reservoir } from './reservoir.js';

function paint(g, c) {
  g = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal'].includes(k)) g.deleteAttribute(k);
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
const boxG = (x0, x1, y0, y1, z0, z1, col) => paint(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), col);
// a canvas sign on a plane, facing +z unless turned
function sign(lines, w, h, { bg = '#2a1420', fg = '#ffc23a', font = 'bold 40px VT323, monospace', px = 256 } = {}) {
  const cv = document.createElement('canvas'); cv.width = px; cv.height = Math.round(px * h / w); const g = cv.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, cv.width, cv.height); }
  g.fillStyle = fg; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((t, i) => g.fillText(t, cv.width / 2, cv.height * (i + 0.5) / lines.length, cv.width * .93));
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: !bg, alphaTest: bg ? 0 : 0.3 }));
}
const CONC_D = [0.55, 0.53, 0.49], SAND = [0.74, 0.46, 0.3], ROCKD = [0.36, 0.22, 0.16], WOOD = [0.42, 0.26, 0.15], STEEL = [0.28, 0.3, 0.32], CONC = [0.6, 0.58, 0.54], CREAM = [0.9, 0.86, 0.76];

// Two-sided enamel nameboards so the same halt reads from either direction.
function buildStations(scene,christmas) {
  const pieces=[], iron=[.043,.072,.067], green=[.022,.135,.106], brass=[.86,.5,.13];
  const cedar=[.53,.195,.066], honey=[.65,.272,.087];
  const box=(x,y,z,w,h,d,col)=>pieces.push(boxG(x-w/2,x+w/2,y-h/2,y+h/2,z-d/2,z+d/2,col));
  for(let i=0;i<4;i++) box(0,.49,-.15+i*.127,2.08,.064,.116,i%2?cedar:honey);
  for(let i=0;i<3;i++) box(0,.68+i*.132,-.216,2.08,.12,.066,i%2?honey:cedar);
  for(const side of [-1,1]) {
    const x=side*1.11,leg=side*.91;
    for(const z of [-.18,.23]) {
      box(leg,.153,z,.068,.63,.077,iron);
      box(leg,.04,z,.132,.1,.147,green);
    }
    box(leg,.43,.034,.09,.091,.56,iron);
    box(leg,.692,-.28,.074,.626,.077,iron);
    box(leg,.608,.224,.045,.21,.051,iron);
    box(leg,.721,.034,.088,.051,.506,green);
    for(let i=0;i<3;i++) box(leg,.68+i*.132,-.179,.028,.028,.014,brass);
    box(x,1.032,-.266,.106,2.61,.112,green);
    box(x,.08,-.266,.164,.42,.18,iron);
    for(const y of [.285,1.65,2.33]) box(x,y,-.266,.144,.053,.15,brass);
    pieces.push(paint(new THREE.SphereGeometry(.078,10,6).translate(x,2.413,-.266),brass));
  }
  box(0,2,-.266,2.44,.606,.156,green);
  box(0,2,-.266,2.364,.526,.166,brass);
  box(0,2,-.266,2.328,.489,.176,green);
  box(0,2.308,-.266,2.52,.046,.215,iron);
  const model=mergeGeometries(pieces);
  for(const {x,y,z,yaw,name,sheltered} of TRAIN_STATIONS) {
    const mat=new THREE.MeshLambertMaterial({vertexColors:true});
    if(christmas && !sheltered) frost(mat,christmas);
    const bench=new THREE.Mesh(model,mat);
    bench.name=name;
    bench.position.set(x,y,z);
    bench.rotation.y=yaw;
    bench.castShadow=bench.receiveShadow=true;
    const label=sign([name.toUpperCase()],2.26,.45,{bg:'#094638',fg:'#fff1bf',font:'bold 56px Georgia, serif',px:512});
    for(const face of [1,-1]) {
      const board=face===1?label:label.clone();
      board.position.set(0,1.99,-.266+face*.093);
      board.rotation.y=face===1?0:Math.PI;
      bench.add(board);
    }
    scene.add(bench);
  }
}

// ---- the bits that never move: merged into the town. box/cyl are world.js's helpers.
export function secretParts({ box, cyl, arcBox }) {
  const { crest: Yc } = DAM;
  // El Paso Alto: a timber portal behind the old freight
  const fy = CRACK.y;
  const hw = VOIDS[0].segs[0].hw;
  for (const z of [CRACK.z-hw, CRACK.z+hw]) box(-37.6, -36.3, fy - 0.1, fy + 2.75, z - 0.13, z + 0.13, WOOD);
  box(-37.6, -36.3, fy + 2.75, fy + 3.05, CRACK.z-hw-.13, CRACK.z+hw+.13, WOOD);
  // Protect the two walkways along the recessed west ramp. Leave the
  // upper end open and mark the edges with the same ochre as the stair.
  const {a0,a1,r,hw:half}=MINE_RAMP;
  for (const edge of [r-half-.055,r+half+.055]) {
    arcBox(edge-.065,edge+.065,Yc,Yc+.15,a0,a1,STEEL);
    for(const h of [.48,.96]) arcBox(edge-.04,edge+.04,Yc+h,Yc+h+.07,a0,a1,[.98,.53,.063]);
    for(let j=0;j<=8;j++){
      const a=a0+(a1-a0)*j/8;
      arcBox(edge-.055,edge+.055,Yc,Yc+1,a-.001,a+.001,STEEL,1);
    }
  }
  arcBox(r-half,r+half,Yc,Yc+1,a0-.002,a0,STEEL,1);
  // The works emerge on the upstream side, clear of the gun approach.
  for(const r of [DAM.rf+4.95,DAM.rf+7.45]){
    for(const h of [.4,.96]) arcBox(r-.04,r+.04,Yc+h,Yc+h+.07,.325,.425,[.98,.53,.063],6);
    for(const a of [.325,.375,.425])arcBox(r-.06,r+.06,Yc,Yc+1,a-.001,a+.001,STEEL,1);
  }
  arcBox(DAM.rf+4.95,DAM.rf+7.45,Yc+.94,Yc+1.02,.424,.426,STEEL,1);
  // The gatehouse threshold and the gun deck share a level landing.
  const g=GATEHOUSE, top=g.y+g.h, w=g.wall, s=g.door, floor=g.y+.032;
  box(APRON.x0,APRON.x1,g.y-1.2,floor,APRON.z0,APRON.z1,CONC_D);
  // Low guard beside the exposed valley edge, leaving the door clear.
  box(APRON.x0,g.x0,floor,g.y+.28,g.z1-.19,g.z1-.008,CONC_D);
  for(let i=0;i<=4;i++) {
    const x=APRON.x0+.08+i*(g.x0-APRON.x0-.16)/4;
    box(x-.04,x+.04,g.y+.28,g.y+1,g.z1-.155,g.z1-.045,STEEL);
  }
  for(const h of [.56,.95]) box(APRON.x0,g.x0,g.y+h,g.y+h+.06,g.z1-.14,g.z1-.06,[.97,.53,.06]);
  // Butt the window panels against the jambs. Overlapping their front
  // faces makes the stained concrete and metal trim compete for depth.
  const sill=g.y+LOOKOUT.sill, lintel=g.y+LOOKOUT.lintel;
  const near=g.z0+.65, far=s.z0-.25;
  box(g.x0,g.x0+w,floor,top,g.z0,near,CREAM);
  box(g.x0,g.x0+w,floor,sill-.06,near,far,CREAM);
  box(g.x0,g.x0+w,lintel,top,near,far,CREAM);
  box(g.x0,g.x0+w,floor,top,far,s.z0-.09,CREAM);
  box(g.x0,g.x0+w,floor,top,s.z1+.09,g.z1,CREAM);
  box(g.x0-.06,g.x0+w+.06,sill-.06,sill,near,far,STEEL);
  box(g.x1-w,g.x1,floor,top,g.z0,g.z1,CREAM);
  box(g.x0+w,g.x1-w,floor,top,g.z0,g.z0+w,CREAM);
  box(g.x0,g.x0+w,g.y+2.64,top,s.z0-.09,s.z1+.09,CREAM);
  for(const z of [s.z0-.09,s.z1]) box(g.x0-.08,g.x0+w+.04,floor,g.y+2.64,z,z+.09,STEEL);
  box(g.x0-.08,g.x0+w+.04,g.y+2.55,g.y+2.64,s.z0,s.z1,STEEL);
  box(g.x0-.23,g.x1+.23,top,top+.3,g.z0-.24,g.z1+.24,[.61,.21,.1]);
  box(g.x0+w,g.x1-w,floor,sill-.06,g.z1-w,g.z1,CREAM);
  box(g.x0+w,g.x1-w,g.y+LOOKOUT.lintel,top,g.z1-w,g.z1,CREAM);
  for(const x of LOOKOUT.posts) box(Math.max(g.x0+w,x-LOOKOUT.half),Math.min(g.x1-w,x+LOOKOUT.half),sill,lintel,g.z1-w,g.z1,STEEL);
  box(g.x0+w,g.x1-w,sill-.06,sill,g.z1-w-.1,g.z1+.06,STEEL);
  // inside: the lever's panel, a desk and the dials
  box(LEVER.x - 0.7, LEVER.x + 0.7, floor, g.y + 1.5, g.z0 + w, g.z0 + w + 0.4, [0.38, 0.42, 0.4]);
  box(LEVER.x - 0.55, LEVER.x + 0.55, g.y + 1.5, g.y + 2.3, g.z0 + w, g.z0 + w + 0.12, [0.3, 0.33, 0.32]);
  // Cable trays, service skirting and the engineer's desk.
  // Stop the skirting beneath the cap. Only the steel owns the horizontal sill.
  const enamel = [.08,.26,.23], band = g.y+LOOKOUT.sill-.06;
  for (const [z,side] of [[g.z0+w,1],[g.z1-w,-1]]) {
    const trim=(y0,y1,depth,color)=>{
      const spans=side>0 && y0<band ? [[g.x0+w,LEVER.x-.7],[LEVER.x+.7,g.x1-w]] : [[g.x0+w,g.x1-w]];
      for(const [x0,x1] of spans) box(x0,x1,y0,y1,Math.min(z,z+side*depth),Math.max(z,z+side*depth),color);
    };
    trim(floor,band-.04,.04,enamel);
    trim(band-.04,band,.045,[.82,.47,.1]);
    for (const h of [2.88,3.02]) trim(g.y+h,g.y+h+.06,.09,STEEL);
  }
  // Clipboard, stacked logbooks and coffee on the desk by the door.
  const dx=g.x1-w-1.23, dz=g.z1-w-.98;
  for(const x of [dx,dx+.96]) for(const z of [dz,dz+.42]) box(x,x+.07,g.y,g.y+.74,z,z+.07,STEEL);
  box(dx-.05,dx+1.08,g.y+.74,g.y+.8,dz-.06,dz+.54,WOOD);
  for(const h of [.8,.93]) {
    box(dx+.05,dx+.49,g.y+h,g.y+h+.12,dz,dz+.39,enamel);
    box(dx+.14,dx+.4,g.y+h+.03,g.y+h+.09,dz+.39,dz+.4,CREAM);
  }
  cyl(dx+.77,dz+.33,.071,.08,g.y+.8,g.y+.97,CREAM);
  cyl(dx+.77,dz+.33,.068,.068,g.y+.97,g.y+.974,[.12,.05,.02]);
}
// Recessed instruments face the player. The work light stays on after sundown.
function switchboard(map) {
  const parts = [], { x, y } = LEVER, z = GATEHOUSE.z0 + GATEHOUSE.wall;
  const panel = (a,b,h,k,d,e,color) => parts.push(boxG(x+a,x+b,y+h,y+k,z+d,z+e,color));
  panel(-.88,.88,2.52,2.62,0,.56,STEEL);
  panel(-.74,.74,2.46,2.52,.28,.49,[2.4,1.8,.92]);
  for (const [i,offset] of [-.35,0,.35].entries()) {
    for (const [r,d,color] of [[.156,.14,STEEL],[.13,.164,CREAM]]) {
      parts.push(paint(new THREE.CylinderGeometry(r,r,.04,16).rotateX(Math.PI/2).translate(x+offset,y+1.99,z+d),color));
    }
    parts.push(paint(new THREE.BoxGeometry(.015,.113,.01).translate(0,.038,0)
      .rotateZ(.85-i*.71).translate(x+offset,y+1.99,z+.19),[.58,.03,.01]));
    panel(offset-.054,offset+.054,1.68,1.73,.12,.16,i === 2 ? [2,.34,.04] : [1.1,2,.63]);
  }
  for (const side of [-.48,.48]) {
    panel(side-.15,side+.15,.22,1.38,.4,.425,[.12,.18,.18]);
    for (let h = .38; h < 1.23; h += .1) panel(side-.124,side+.124,h,h+.035,.425,.45,STEEL);
  }
  // Cream gauge faces with a red limit band and engraved graduation marks.
  const iron=[.046,.057,.06], gold=[.95,.58,.125], jade=[.046,.19,.163];
  for (const offset of [-.35,0,.35]) for(let i=-5;i<=5;i++) {
    parts.push(paint(new THREE.BoxGeometry(.008,.021,.007).translate(0,.105,0)
      .rotateZ(i*.39).translate(x+offset,y+1.99,z+.19),i<-3?[.7,.035,.012]:iron));
  }
  // Left bank of disconnects and a mimic diagram for the six sluice motors.
  panel(-2.48,-.81,.29,2.57,0,.225,jade);
  panel(-2.415,-.875,.354,2.51,.225,.26,iron);
  panel(-2.28,-1,1.67,2.18,.26,.275,[.028,.093,.079]);
  panel(-2.23,-1.045,1.995,2.016,.275,.29,[.43,1.45,.88]);
  for (let i=0;i<6;i++) {
    const a=-2.16+i*.205;
    panel(a-.009,a+.009,1.8,2,.276,.3,CREAM);
    panel(a-.054,a+.054,1.735,1.82,.305,.325,i===4 ? [2,.45,.025] : [.21,1.55,.68]);
    for (const h of [.73,1.26]) {
      panel(a-.081,a+.081,h-.18,h+.18,.259,.305,STEEL);
      panel(a-.043,a+.043,h-.137,h+.137,.305,.32,iron);
      panel(a-.068,a+.068,h+.018,h+.091,.32,.398,i===0?gold:CREAM);
    }
  }
  for (const a of [-2.33,-.96]) for(const h of [.432,2.445])
    parts.push(paint(new THREE.CylinderGeometry(.026,.026,.032,6).rotateX(Math.PI/2)
      .translate(x+a,y+h,z+.263),STEEL));
  // The brass lock projects past the cabinet face, next to the lever pivot.
  panel(-.63,-.29,.86,1.39,.432,.47,iron);
  for (const [r,d,c] of [[.143,.486,gold],[.112,.509,[.51,.28,.058]],[.046,.53,iron]])
    parts.push(paint(new THREE.CylinderGeometry(r,r,.024,24).rotateX(Math.PI/2)
      .translate(x-.46,y+1.15,z+d),c));
  panel(-.48,-.44,1.063,1.16,.52,.541,iron);
  panel(-.216,.216,.75,1.414,.4,.482,iron);
  for(const a of [-.152,.152]) panel(a-.028,a+.028,.81,1.351,.48,.539,STEEL);
  for(let j=0;j<5;j++) panel(.383,.568,1.02+.072*j,1.059+.072*j,.448,.474,j===4?gold:[.31,1.7,.86]);
  // Ribbed rubber mat and a service pipe along the far wall.
  for (let i = 0; i < 14; i++) panel(-.91,.91,.032,.05,.39+i*.09,.474+i*.09,[.12,.14,.15]);
  riser(parts,GATEHOUSE.x1-.42,y+1.4,z+1.29,Math.PI/2);

  return exposedInterior(parts, [
    { p: new THREE.Vector3(x,y+2.36,z+.75), r: 3.6, k: 2.5, tint: [1,.82,.5] },
    { p: new THREE.Vector3(x+1.6,y+2,z+1.5), r: 4.4, k: 1.25, tint: COOL },
  ], map);
}

// ---- the carved insides: one unlit mesh each, lantern-lit by vertex colour (the sun does not reach in there)
// Bake lamp colour and falloff once, including on phones. Project the canyon's
// cracked stone across neighbouring pieces so seams don't restart the grain.
function interior(pieces, lights, map, contact, uvScale = .31) {
  const g = mergeGeometries(pieces), { position: p, normal: n, color: c } = g.attributes;
  const uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
  const v = new THREE.Vector3(), normal = new THREE.Vector3(), delta = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    normal.fromBufferAttribute(n, i);
    const flat = Math.abs(normal.y) > .7;
    if (c.getX(i) > 1) continue; // luminous glass takes a single texel
    if (flat) uv.setXY(i, (v.x * .24 + v.z * .08) * (uvScale / .31), (v.z * .24 - v.x * .08) * (uvScale / .31));
    else uv.setXY(i, (Math.abs(normal.z) > Math.abs(normal.x) ? v.x : v.z) * uvScale, v.y * uvScale);
    let red = .052, green = .065, blue = .09;
    for (const lamp of lights) {
      delta.subVectors(lamp.p, v);
      const d = delta.length();
      if (d >= lamp.r) continue;
      const k = lamp.k * (1 - d / lamp.r) ** 2 * (.28 + .72 * Math.max(0, normal.dot(delta) / (d || 1)));
      red += k * lamp.tint[0]; green += k * lamp.tint[1]; blue += k * lamp.tint[2];
    }
    const shade = contact ? contact(v) : 1;
    c.setXYZ(i, c.getX(i) * red * shade, c.getY(i) * green * shade, c.getZ(i) * blue * shade);
  }
  g.setAttribute('uv', uv);
  const mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, map, fog: false }));
  mesh.userData.liner = true;
  return mesh;
}
// Baked interiors visible from outside still need the canyon haze.
function exposedInterior(...args) {
  const mesh = interior(...args);
  mesh.material.fog = true;
  return mesh;
}
const AMBER = [1, .54, .21], COOL = [.57, .84, 1];
function riser(pieces, x, y, z, yaw, colors = { iron: [.12,.32,.29], brass: [.86,.52,.16], red: [.92,.075,.028], rust: [.43,.17,.08] }) {
  for (const [name, [vertices, indices]] of Object.entries(valve)) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    g.setIndex(indices);
    const faces = g.toNonIndexed().scale(.001,.001,.001).rotateY(yaw).translate(x,y,z);
    faces.computeVertexNormals();
    pieces.push(paint(faces, colors[name]));
  }
}
// a box laid along a sloping stretch: u across, v along (from 0 at its start), y up from the floor line
function along(s, u0, u1, v0, v1, y0, y1, col, segs = 1, flat = false) {
  const len = v1 - v0, pitch = flat ? 0 : Math.atan2(s.by - s.ay, s.len);
  const g = paint(new THREE.BoxGeometry(u1 - u0, y1 - y0, len, Math.ceil(u1 - u0), Math.ceil(y1 - y0), segs).translate((u0 + u1) / 2, (y0 + y1) / 2, (v0 + v1) / 2), col);
  // Keep uprights plumb and the ends square at changes of grade.
  const slope = new THREE.Matrix4().set(1,0,0,0, 0,1,Math.sin(pitch),0, 0,0,Math.cos(pitch),0, 0,0,0,1);
  const m = new THREE.Matrix4().makeRotationY(Math.atan2(s.tx, s.tz)).multiply(slope);
  return g.applyMatrix4(m).translate(s.ax, s.ay, s.az);
}
// Cut adjacent stretches on the same angle bisector. This keeps the floor and
// headroom continuous without putting the end of a wall across the next run.
function mitre(s, other) {
  if (!other) return 0;
  return (s.tx * other.tz - s.tz * other.tx) / (1 + s.tx * other.tx + s.tz * other.tz);
}
function tunnelBox(s, u0, u1, y0, y1, color, level = false) {
  const g = along(s, u0,u1,0,s.len,y0,y1,color,Math.ceil(s.len/.45),true);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)-s.ax, z = p.getZ(i)-s.az;
    const u = x*s.tz - z*s.tx, f = (x*s.tx + z*s.tz)/s.len;
    const offset = u * (s.start*(1-f) + s.end*f);
    p.setXYZ(i,p.getX(i)+s.tx*offset, p.getY(i)+(level ? 0 : f*(s.by-s.ay)),p.getZ(i)+s.tz*offset);
  }
  g.computeVertexNormals();
  return g;
}

// Curve the concrete trough on exactly the same radius and grade used by
// player movement. Keep its retaining wall tops level with the crest.
function rampBox(u0,u1,low,high,color,wall=false) {
  const {a0,a1,r}=MINE_RAMP;
  const g=new THREE.BoxGeometry(1,1,1,3,1,60), p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const a=a0+(a1-a0)*(p.getZ(i)+.5);
    const radius=r+u0+(p.getX(i)+.5)*(u1-u0);
    const y=p.getY(i)>0 ? (wall ? DAM.crest : rampFloor(a))+high : rampFloor(a)+low;
    p.setXYZ(i,DAM.cx+radius*Math.sin(a),y,DAM.cz-radius*Math.cos(a));
  }
  g.computeVertexNormals();
  return paint(g,color);
}

function roomBox(s, u0, u1, v0, v1, y0, y1, col) {
  const o = segWorld(s, (u0 + u1) / 2, (v0 + v1) / 2);
  const g = paint(new THREE.BoxGeometry(u1 - u0, y1 - y0, v1 - v0,
    Math.max(1, Math.ceil((u1 - u0) * 0.8)), Math.max(1, Math.ceil((y1 - y0) * 0.8)), Math.max(1, Math.ceil((v1 - v0) * 0.8))), col);
  const p = g.attributes.position, pitch = (s.by - s.ay) / s.len, midY = segFloor(s, (v0 + v1) / 2);
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + (y0 + y1) / 2 + p.getZ(i) * pitch);
  g.rotateY(Math.atan2(s.tx, s.tz));
  g.translate(o.x, midY, o.z);
  g.computeVertexNormals();
  return g;
}
function hangLantern(timber, metal, lights, s, u, v, H, glowK = 2.25, radius = 7.4) {
  const w = segWorld(s, u, v), p = new THREE.Vector3(w.x, segFloor(s, v) + H - 0.55, w.z);
  metal.push(paint(new THREE.BoxGeometry(0.18, 0.26, 0.18).translate(p.x, p.y, p.z), [1.7, 1.25, 0.55]));
  metal.push(boxG(p.x - .02, p.x + .02, p.y + .13, p.y + .38, p.z - .02, p.z + .02, STEEL));
  for (const y of [-.15, .13]) metal.push(boxG(p.x - .14, p.x + .14, p.y + y, p.y + y + .035, p.z - .14, p.z + .14, STEEL));
  for (const dx of [-.105, .105]) for (const dz of [-.105, .105]) {
    metal.push(boxG(p.x + dx - .012, p.x + dx + .012, p.y - .15, p.y + .14, p.z + dz - .012, p.z + dz + .012, STEEL));
  }
  metal.push(paint(new THREE.ConeGeometry(0.2, 0.08, 4).rotateY(Math.PI / 4).translate(p.x, p.y + 0.19, p.z), [.16, .15, .14]));
  timber.length;
  lights.push({ p, r: radius, k: glowK, tint: AMBER });
}
function propPart(g, s, u, v, baseY, col) {
  const w = segWorld(s, u, v);
  g.rotateY(Math.atan2(s.tx, s.tz));
  g.translate(w.x, baseY, w.z);
  return paint(g, col);
}
function spokedWheel(metal, s, u, v, baseY, localOff, radius, tube, spokes, col, axis = 'x', tiltZ = 0) {
  const orient = (g) => {
    if (axis === 'x') g.rotateY(Math.PI / 2);
    if (tiltZ) g.rotateZ(tiltZ);
    g.translate(localOff.x, localOff.y, localOff.z);
    return propPart(g, s, u, v, baseY, col);
  };
  metal.push(orient(new THREE.TorusGeometry(radius, tube, 7, 18)));
  metal.push(orient(new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, tube * 3.1, 10).rotateX(Math.PI / 2)));
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    metal.push(orient(new THREE.BoxGeometry(radius * 1.9, tube * 1.15, tube * 1.15).rotateZ(a)));
  }
}
function buildMineProps(props, pieces, timber, metal, lights) {
  const RUST = [.46, .19, .09], RUST_D = [.31, .13, .07], IRON = [.18, .17, .16], STEEL_L = [.42, .41, .39];
  const PINE = [.62, .38, .17], PINE_D = [.44, .26, .12], HEMP = [.72, .52, .29], BRASS = [.88, .63, .26], RED = [.68, .18, .12], TEAL = [.22, .36, .33];
  const rnd = rng(404);
  for (const prop of props) {
    const { s, u0, u1, v0, v1, h, k, floor } = prop;
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, wu = u1 - u0, wv = v1 - v0;
    if (k === 'crate') {
      // Multi-part freight crates: recessed core, planked corner frames, diagonal cross-brace, iron gussets & rivets.
      const layers = h > 1.5 ? [[0, h * 0.54, 1], [h * 0.54, h, 0.88]] : [[0, h, 1]];
      for (const [li, [ly0, ly1, scale]] of layers.entries()) {
        const du = (wu * (1 - scale)) / 2, dv = (wv * (1 - scale)) / 2;
        const a0 = u0 + du, a1 = u1 - du, b0 = v0 + dv, b1 = v1 - dv, lh = ly1 - ly0;
        const base = li ? PINE.map(c => c * 0.9) : PINE;
        timber.push(roomBox(s, a0 + 0.04, a1 - 0.04, b0 + 0.04, b1 - 0.04, ly0 ? ly0 : -0.35, ly1 - 0.04, base.map(c => c * 0.72)));
        // Corner frame rails on all 4 vertical edges + top/bottom border battens.
        for (const eu of [a0, a1 - 0.09]) for (const ev of [b0, b1 - 0.09]) {
          timber.push(roomBox(s, eu, eu + 0.09, ev, ev + 0.09, ly0 ? ly0 : -0.35, ly1, base));
        }
        for (const ey of [ly0 + 0.02, ly1 - 0.09]) {
          timber.push(roomBox(s, a0, a1, b0, b1, ey, ey + 0.08, base));
        }
        // Diagonal timber cross-braces on the tunnel-facing (-u) & side faces.
        const diagLen = Math.hypot((b1 - b0) - 0.16, lh - 0.16);
        const diagAng = Math.atan2(lh - 0.16, (b1 - b0) - 0.16);
        for (const side of [-1, 1]) {
          const g = new THREE.BoxGeometry(0.05, 0.085, diagLen).rotateX(side * diagAng).translate(-((a1 - a0) / 2 - 0.02), ly0 + lh / 2, 0);
          timber.push(propPart(g, s, (a0 + a1) / 2, (b0 + b1) / 2, segFloor(s, (b0 + b1) / 2), base.map(c => c * 0.95)));
        }
        // Dark iron corner straps & tiny brass rivet heads.
        for (const eu of [a0 - 0.012, a1 - 0.095]) for (const ev of [b0 - 0.012, b1 - 0.095]) {
          for (const ey of [ly0 + 0.015, ly1 - 0.11]) {
            metal.push(roomBox(s, eu, eu + 0.107, ev, ev + 0.107, ey, ey + 0.095, IRON));
          }
        }
        // Red stenciled dynamite band on lower crates.
        if (li === 0 && lh > 0.8) {
          metal.push(roomBox(s, a0 - 0.014, a0 + 0.02, (b0 + b1) / 2 - 0.28, (b0 + b1) / 2 + 0.28, ly0 + lh * 0.44, ly0 + lh * 0.58, RED));
        }
      }
    } else if (k === 'barrel') {
      const r = Math.min(wu, wv * 0.46) / 2;
      for (const [bi, off] of [-wv * 0.25, wv * 0.25].entries()) {
        const by = segFloor(s, cv + off);
        const bodyCol = bi % 2 ? RUST_D : RUST;
        metal.push(propPart(new THREE.CylinderGeometry(r, r, h + 0.22, 14).translate(0, (h - 0.22) / 2, 0), s, cu, cv + off, by, bodyCol));
        for (const ry of [0.08, h * 0.34, h * 0.66, h - 0.07]) {
          metal.push(propPart(new THREE.TorusGeometry(r + 0.012, 0.022, 6, 14).rotateX(Math.PI / 2).translate(0, ry, 0), s, cu, cv + off, by, IRON));
        }
        // Recessed top lid rim + brass bung cap.
        metal.push(propPart(new THREE.CylinderGeometry(r - 0.035, r - 0.035, 0.03, 14).translate(0, h - 0.02, 0), s, cu, cv + off, by, bodyCol.map(c => c * 0.72)));
        metal.push(propPart(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 8).translate(r * 0.45, h + 0.01, 0), s, cu, cv + off, by, BRASS));
      }
    } else if (k === 'timber') {
      // Stacked spare mine timbers on cross-skids, bound by rusted iron tie straps.
      for (const sv of [v0 + 0.22, v1 - 0.34]) {
        timber.push(roomBox(s, u0, u1, sv, sv + 0.14, -0.35, 0.12, PINE_D));
      }
      const rows = Math.max(2, Math.round((h - 0.12) / 0.24)), rh = (h - 0.12) / rows;
      for (let r = 0; r < rows; r++) {
        const n = 3 - (r % 2), tw = wu / (n + 0.12);
        for (let i = 0; i < n; i++) {
          const tu = u0 + (i + 0.06) * (wu / n), endV = 0.05 * (rnd() - 0.5);
          timber.push(roomBox(s, tu, tu + tw * 0.9, v0 + endV, v1 + endV, 0.12 + r * rh, 0.12 + (r + 1) * rh - 0.02, r % 2 ? WOOD : PINE.map(c => c * 0.78)));
        }
      }
      for (const sv of [v0 + 0.42, v1 - 0.46]) {
        metal.push(roomBox(s, u0 - 0.015, u1 + 0.015, sv, sv + 0.05, 0.12, h + 0.015, IRON));
      }
    } else if (k === 'bench') {
      // Planked timber workbench with overhang, lower shelf, red latched toolbox, wrench & glowing desk lantern.
      timber.push(roomBox(s, u0 - 0.04, u1, v0 - 0.04, v1 + 0.04, h - 0.09, h, PINE));
      timber.push(roomBox(s, u0 + 0.05, u1 - 0.05, v0 + 0.08, v1 - 0.08, 0.24, 0.3, PINE_D));
      for (const lu of [u0 + 0.05, u1 - 0.15]) for (const lv of [v0 + 0.06, v1 - 0.16]) {
        timber.push(roomBox(s, lu, lu + 0.1, lv, lv + 0.1, -0.35, h - 0.09, WOOD));
      }
      // Red metal toolbox with lid seam, latches & handle.
      const tbV = cv - 0.25;
      metal.push(roomBox(s, u0 + 0.1, u0 + 0.48, tbV - 0.24, tbV + 0.24, h, h + 0.22, RED));
      metal.push(roomBox(s, u0 + 0.095, u0 + 0.485, tbV - 0.245, tbV + 0.245, h + 0.22, h + 0.26, RED.map(c => c * 0.8)));
      metal.push(roomBox(s, u0 + 0.25, u0 + 0.33, tbV - 0.14, tbV + 0.14, h + 0.26, h + 0.32, IRON));
      for (const lv of [tbV - 0.12, tbV + 0.1]) metal.push(roomBox(s, u0 + 0.085, u0 + 0.105, lv, lv + 0.03, h + 0.14, h + 0.23, BRASS));
      // Small glowing brass bench lantern sitting on the north end of the table.
      const lv = v1 - 0.32, lw = segWorld(s, cu - 0.05, lv), ly = segFloor(s, lv) + h;
      metal.push(propPart(new THREE.CylinderGeometry(0.11, 0.12, 0.05, 10).translate(0, 0.025, 0), s, cu - 0.05, lv, ly, BRASS));
      metal.push(propPart(new THREE.CylinderGeometry(0.068, 0.068, 0.18, 8).translate(0, 0.14, 0), s, cu - 0.05, lv, ly, [1.65, 1.18, 0.48]));
      metal.push(propPart(new THREE.ConeGeometry(0.12, 0.07, 8).translate(0, 0.265, 0), s, cu - 0.05, lv, ly, BRASS));
      lights.push({ p: new THREE.Vector3(lw.x, ly + 0.2, lw.z), r: 3.4, k: 0.95, tint: AMBER });
      // Leaning steel pickaxe/crowbar against the bench side.
      metal.push(propPart(new THREE.CylinderGeometry(0.022, 0.022, 0.95, 6).rotateZ(0.22).translate(-wu / 2 - 0.04, 0.44, wv * 0.26), s, cu, cv, floor, IRON));
    } else if (k === 'hoist') {
      // Vintage ore crusher / hoist: bolted timber skid, ribbed teal cast-iron body, 6-spoke flywheel, hopper, pressure gauge & lever.
      timber.push(roomBox(s, u0, u1, v0, v1, -0.35, 0.26, WOOD));
      for (const bu of [u0 + 0.12, u1 - 0.12]) for (const bv of [v0 + 0.14, v1 - 0.14]) {
        metal.push(roomBox(s, bu - 0.05, bu + 0.05, bv - 0.05, bv + 0.05, 0.26, 0.34, IRON));
      }
      metal.push(roomBox(s, u0 + 0.1, u1 - 0.1, v0 + 0.16, v1 - 0.16, 0.26, 1.32, TEAL));
      // Horizontal cast-iron cooling ribs & corner angle brackets.
      for (let ry = 0.44; ry <= 1.16; ry += 0.24) {
        metal.push(roomBox(s, u0 + 0.07, u1 - 0.07, v0 + 0.13, v1 - 0.13, ry, ry + 0.05, TEAL.map(c => c * 0.72)));
      }
      // Top bevelled hopper chute.
      metal.push(roomBox(s, u0 + 0.2, u1 - 0.2, v0 + 0.34, v1 - 0.34, 1.32, 1.62, IRON));
      metal.push(roomBox(s, u0 + 0.14, u1 - 0.14, v0 + 0.28, v1 - 0.28, 1.62, h, STEEL_L));
      // Spoked cast-iron flywheel on the west side (+u) + brass hub + drive belt pulley.
      spokedWheel(metal, s, cu, cv, floor, { x: wu / 2 - 0.06, y: 0.9, z: 0 }, 0.46, 0.055, 6, RUST, 'x');
      metal.push(propPart(new THREE.CylinderGeometry(0.11, 0.11, 0.18, 10).rotateZ(Math.PI / 2).translate(wu / 2 - 0.04, 0.9, 0), s, cu, cv, floor, BRASS));
      // Brass pressure gauge on the south end face (-v) with cream dial & vertical control lever.
      metal.push(propPart(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 12).rotateX(Math.PI / 2).translate(0, 1.18, -wv / 2 + 0.13), s, cu, cv, floor, BRASS));
      metal.push(propPart(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 12).rotateX(Math.PI / 2).translate(0, 1.18, -wv / 2 + 0.125), s, cu, cv, floor, [0.95, 0.91, 0.8]));
      metal.push(propPart(new THREE.BoxGeometry(0.018, 0.085, 0.025).rotateZ(-0.55).translate(0.015, 1.2, -wv / 2 + 0.082), s, cu, cv, floor, RED));
      metal.push(propPart(new THREE.CylinderGeometry(0.022, 0.022, 0.72, 6).rotateX(-0.22).translate(-0.34, 1.22, -wv / 2 + 0.05), s, cu, cv, floor, IRON));
      metal.push(propPart(new THREE.SphereGeometry(0.05, 8, 6).translate(-0.34, 1.56, -wv / 2 - 0.03), s, cu, cv, floor, RED));
    } else if (k === 'winch') {
      // Heavy steel baseplate, bolted A-frame cheeks, coiled hemp rope drum, spoked flanges, crank & leaning spare wheel.
      metal.push(roomBox(s, u0, u1, v0, v1, -0.35, 0.2, IRON));
      for (const lv of [v0 + 0.1, v1 - 0.26]) {
        metal.push(roomBox(s, u0 + 0.1, u1 - 0.1, lv, lv + 0.16, 0.2, 1.38, STEEL_L));
        metal.push(roomBox(s, u0 + 0.22, u1 - 0.22, lv - 0.015, lv + 0.175, 1.38, h - 0.2, IRON));
      }
      // Coiled hemp rope around the drum (matching railway.js's winding drum).
      const span = wv - 0.56;
      metal.push(propPart(new THREE.CylinderGeometry(0.49, 0.49, span, 16).rotateX(Math.PI / 2).translate(0, 0.96, 0), s, cu, cv, floor, HEMP));
      for (let i = 0; i < 9; i++) {
        const dz = (i / 8 - 0.5) * (span - 0.1);
        metal.push(propPart(new THREE.TorusGeometry(0.51, 0.032, 6, 16).translate(0, 0.96, dz), s, cu, cv, floor, i % 2 ? HEMP : HEMP.map(c => c * 0.8)));
      }
      // Spoked cast-iron flanges on both ends of the drum.
      for (const dz of [-span / 2, span / 2]) {
        spokedWheel(metal, s, cu, cv, floor, { x: 0, y: 0.96, z: dz }, 0.62, 0.05, 6, RUST, 'z');
      }
      // Top steel cross-bar & south-end brass crank handle.
      metal.push(roomBox(s, u0 + 0.24, u1 - 0.24, v0 + 0.1, v1 - 0.1, h - 0.22, h - 0.08, STEEL_L));
      metal.push(propPart(new THREE.CylinderGeometry(0.055, 0.055, 0.3, 8).rotateX(Math.PI / 2).translate(0, 0.96, -wv / 2 + 0.02), s, cu, cv, floor, BRASS));
      metal.push(propPart(new THREE.BoxGeometry(0.38, 0.07, 0.05).translate(0.16, 0.96, -wv / 2 - 0.1), s, cu, cv, floor, IRON));
      // Proper 6-spoke spare minecart wheel leaning against the east cheek.
      spokedWheel(metal, s, cu, cv, floor, { x: -wu / 2 + 0.02, y: 0.36, z: -0.45 }, 0.32, 0.045, 6, IRON, 'x', -0.26);
    }
  }
  pieces.length;
}
function buildMineRooms(rooms, pieces, ballast, timber, metal, lights, plaques) {
  const random = rng(712);
  for (const rm of rooms) {
    const s = rm.s, H = rm.ceil;
    // Floor ballast & rock ceiling covering the expanded footprint.
    ballast.push(roomBox(s, rm.u0 - 0.04, rm.u1, rm.v0, rm.v1, -0.35, 0, [.83, .77, .72]));
    pieces.push(roomBox(s, rm.u0 - 0.04, rm.u1 + 0.2, rm.v0 - 0.15, rm.v1 + 0.15, H, H + 0.28, ROCKD));
    // Back (west) wall + south & north end walls.
    pieces.push(roomBox(s, rm.u1, rm.u1 + 0.35, rm.v0 - 0.2, rm.v1 + 0.2, -0.35, H + 0.25, SAND));
    pieces.push(roomBox(s, rm.u0, rm.u1, rm.v0 - 0.32, rm.v0, -0.35, H + 0.25, SAND));
    pieces.push(roomBox(s, rm.u0, rm.u1, rm.v1, rm.v1 + 0.32, -0.35, H + 0.25, SAND));
    // Timber sill/baseboard beams along the room walls for clean floor-to-wall grounding.
    timber.push(roomBox(s, rm.u1 - 0.14, rm.u1, rm.v0, rm.v1, -0.05, 0.18, WOOD));
    timber.push(roomBox(s, rm.u0, rm.u1, rm.v0, rm.v0 + 0.14, -0.05, 0.18, WOOD));
    timber.push(roomBox(s, rm.u0, rm.u1, rm.v1 - 0.14, rm.v1, -0.05, 0.18, WOOD));
    // Scattered rubble/scree along room walls matching the main bore.
    for (let v = rm.v0 + 0.5; v < rm.v1 - 0.4; v += 0.9 + random() * 1.1) {
      const r = 0.06 + random() * 0.14;
      const g = new THREE.IcosahedronGeometry(r).scale(1.1, 0.62, 1.35).rotateY(random() * 6);
      pieces.push(propPart(g, s, rm.u1 - 0.18 - random() * 0.25, v, segFloor(s, v), random() < 0.5 ? ROCKD : SAND));
    }
    // Frame the opening edges into the main bore with heavy mine timbers + diagonal knee braces.
    for (const ev of [rm.v0, rm.v1]) {
      timber.push(roomBox(s, rm.u0 - 0.12, rm.u0 + 0.14, ev - 0.12, ev + 0.12, 0, H, WOOD));
      timber.push(roomBox(s, rm.u1 - 0.14, rm.u1, ev - 0.12, ev + 0.12, 0, H, WOOD));
      timber.push(roomBox(s, rm.u0, rm.u1, ev - 0.11, ev + 0.11, H - 0.24, H, WOOD));
    }
    if (rm.pillar) {
      const p = rm.pillar;
      pieces.push(roomBox(s, p.u0, p.u1, p.v0, p.v1, -0.35, H + 0.12, ROCKD));
      // Timber doorway jambs, lintels & diagonal knee braces on both flank loop entries.
      for (const dv of [p.v0, p.v1]) {
        for (const ju of [p.u0 - 0.08, p.u1 - 0.14]) {
          timber.push(roomBox(s, ju, ju + 0.22, dv - 0.12, dv + 0.12, 0, H, WOOD));
        }
      }
      for (const [da, db] of [[rm.v0, p.v0], [p.v1, rm.v1]]) {
        timber.push(roomBox(s, p.u0 - 0.08, p.u0 + 0.18, da, db, H - 0.26, H, WOOD));
        const midY = segFloor(s, (da + db) / 2);
        for (const [dir, pv] of [[1, da + 0.26], [-1, db - 0.26]]) {
          const brace = new THREE.BoxGeometry(0.12, 0.09, 0.56).rotateX(dir * 0.78).translate(0, H - 0.42, 0);
          timber.push(propPart(brace, s, p.u0 + 0.02, pv, midY, WOOD));
        }
      }
      // Wall-mounted iron conduit pipe + junction box along the back wall.
      metal.push(roomBox(s, rm.u1 - 0.09, rm.u1 - 0.02, rm.v0 + 0.3, rm.v1 - 0.3, 2.38, 2.45, [.28, .29, .28]));
      metal.push(roomBox(s, rm.u1 - 0.12, rm.u1, (rm.v0 + rm.v1) / 2 - 0.18, (rm.v0 + rm.v1) / 2 + 0.18, 2.26, 2.58, STEEL));
      // Two warm amber work lamps so attackers spot both doorways and see cover clearly.
      hangLantern(timber, metal, lights, s, rm.u0 + 0.65, (rm.v0 + p.v0) / 2, H);
      hangLantern(timber, metal, lights, s, (p.u1 + rm.u1) / 2 + 0.3, (rm.v0 + rm.v1) / 2, H, 2.4, 8.2);
      if (rm.sign && typeof document !== 'undefined') {
        const pt = segWorld(s, rm.sign.u, rm.sign.v), sy = segFloor(s, rm.sign.v) + 1.88;
        // Backing wood plaque frame & riveted iron mounts so the sign looks bolted onto the sandstone.
        timber.push(roomBox(s, rm.u1 - 0.06, rm.u1 + 0.01, rm.sign.v - 0.74, rm.sign.v + 0.74, 1.59, 2.17, WOOD));
        for (const dv of [-0.62, 0.62]) for (const dy of [1.66, 2.1]) {
          metal.push(roomBox(s, rm.u1 - 0.085, rm.u1 - 0.055, rm.sign.v + dv - 0.025, rm.sign.v + dv + 0.025, dy - 0.025, dy + 0.025, [.68, .54, .32]));
        }
        const plate = sign(rm.sign.lines, 1.35, 0.44, { bg: '#2f1c14', fg: '#ffeeb0', font: 'bold 34px monospace', px: 320 });
        plate.position.set(pt.x, sy, pt.z);
        plate.rotation.y = Math.atan2(s.tx, s.tz) - Math.PI / 2;
        plaques.push(plate);
      }
    } else {
      // Widened bay: timber cross-beams + diagonal knee braces + warm overhead work lamp.
      for (let v = rm.v0 + 2.8; v < rm.v1 - 1.5; v += 3.2) {
        timber.push(roomBox(s, rm.u1 - 0.22, rm.u1, v - 0.11, v + 0.11, 0, H, WOOD));
        timber.push(roomBox(s, rm.u0, rm.u1, v - 0.11, v + 0.11, H - 0.24, H, WOOD));
        const brace = new THREE.BoxGeometry(0.58, 0.09, 0.12).rotateZ(-0.78).translate(0, H - 0.42, 0);
        timber.push(propPart(brace, s, rm.u1 - 0.34, v, segFloor(s, v), WOOD));
      }
      hangLantern(timber, metal, lights, s, (rm.u0 + rm.u1) / 2, (rm.v0 + rm.v1) / 2, H, 2.35, 7.8);
    }
  }
}

export function buildPassage(map, gravel = map, concrete = map, reduceMotion = false, currents = null, woodTex = concrete) {
  const random = rng(1962), pieces = [], ballast = [], trough = [], timber = [], metal = [], lights = [], plaques = [];
  const rooms=MINE_ROOMS;
  const runs = VOIDS[0].segs.map((s,i,all) => ({
    ...s, start: mitre(s,all[i-1]), end: mitre(s,all[i+1]),
  }));
  const station=runs.at(-2);
  station.end=stationEnd;
  // Recess the end caps behind the sealed rock at the west mouth.
  runs[0].ax=-36.09;
  runs[0].len=runs[0].ax-runs[0].bx;
  runs.forEach((s, idx) => {
    const L = Math.hypot(s.len, s.by - s.ay), hw = s.hw, open = !s.ceil, H = s.ceil;
    if(open) {
      trough.push(rampBox(-hw,hw,-.35,0,CONC_D));
      for(const side of [-1,1]) {
        const edge=side*hw;
        trough.push(rampBox(Math.min(edge,edge+side*.32),Math.max(edge,edge+side*.32),-.35,-.01,CONC_D,true));
        const stripe=side*(hw-.105);
        trough.push(rampBox(stripe-.035,stripe+.035,0,.006,[.93,.54,.09]));
      }
      return;
    }
    const openings = rooms.filter(r => r.seg === idx).sort((a, b) => a.v0 - b.v0);
    if(s===station) {
      // Close the two shoulders where the wide winding room meets the old bore.
      for(const side of [-1,1]) {
        const edge={...s,len:.18,by:s.ay,end:s.start};
        timber.push(tunnelBox(edge,side<0?-hw-.1:1.58,side<0?-1.58:hw+.1,-.38,H+.2,WOOD));
      }
      for(const t of [4.6,8.6,12.3]) {
        metal.push(along(s,-hw,hw,t,t+.14,H-.26,H-.02,STEEL));
        for(const side of [-1,1]) {
          metal.push(along(s,side*2.96-.08,side*2.96+.08,t,t+.14,0,H-.23,STEEL));
          metal.push(along(s,side*2.5-.36,side*2.5+.36,t,t+.13,H-.36,H-.26,[2.1,1.55,.73]));
        }
        lights.push({p:new THREE.Vector3(s.ax+t,s.ay+1.97+t*(s.by-s.ay)/s.len,s.az),r:5.4,k:1.45,tint:AMBER});
      }
    }
    ballast.push(tunnelBox(s,-hw,hw,-.35,0,[.83,.77,.72]));
    for (const side of [-1,1]) {
      const outer = hw+.35;
      if (side === 1 && openings.length) {
        // Cut square at room entrances, but keep the floor and ceiling's mitres at bends.
        const wall = (v0, v1) => {
          if (v1 - v0 <= .02) return;
          const { x, z } = segWorld(s, 0, v0);
          const span = {
            ...s, ax: x, az: z, len: v1 - v0, ay: segFloor(s, v0), by: segFloor(s, v1),
            start: v0 === 0 ? s.start : 0, end: v1 === s.len ? s.end : 0,
          };
          pieces.push(tunnelBox(span, hw, outer, -.35, H + .2, SAND));
        };
        let at = 0;
        for (const rm of openings) {
          wall(at, rm.v0);
          at = rm.v1;
        }
        wall(at, s.len);
        continue;
      }
      pieces.push(tunnelBox(s,side<0 ? -outer : hw,side<0 ? -hw : outer,-.35,H+.2,SAND));
    }
    {
      pieces.push(tunnelBox(s,-hw,hw,H,H+.25,ROCKD));
      // Scree gathers against the sill timbers, away from the walking line.
      const pitch = Math.atan2(s.by - s.ay, s.len);
      for (let t = .3; t < L; t += .28 + random() * .8) {
        const side = random() < .5 ? -1 : 1, radius = .05 + random() * .15;
        const stone = new THREE.IcosahedronGeometry(radius).scale(1,.66,1.3).rotateY(random() * 6);
        stone.translate(side * (hw - random() * .27), .01, t).rotateX(-pitch).rotateY(Math.atan2(s.tx,s.tz)).translate(s.ax,s.ay,s.az);
        pieces.push(paint(stone, random() < .5 ? ROCKD : SAND));
      }
    }
    for (let t = 1.75; t < L - 1.5; t += 3) { // mine timbers, and a lantern on every third
      const lv = t * s.len / L;
      for (const sd of [-1, 1]) {
        if (sd === 1 && openings.some(rm => lv > rm.v0 - 0.14 && lv < rm.v1 + 0.14)) continue;
        timber.push(along(s, sd * hw - 0.12, sd * hw + 0.12, t - 0.12, t + 0.12, 0, H, WOOD));
      }
      timber.push(along(s, -hw, hw, t - 0.12, t + 0.12, H - 0.25, H, WOOD));
      if (Math.round(t / 3) % 3 === 1) {
        const f = t / L, p = new THREE.Vector3(s.ax + s.tx * s.len * f, s.ay + (s.by - s.ay) * f + H - 0.55, s.az + s.tz * s.len * f);
        metal.push(paint(new THREE.BoxGeometry(0.18, 0.26, 0.18).translate(p.x, p.y, p.z), [1.6, 1.15, 0.5]));
        metal.push(boxG(p.x-.02,p.x+.02,p.y+.13,p.y+.36,p.z-.02,p.z+.02,STEEL));
        for (const y of [-.15,.13]) metal.push(boxG(p.x-.13,p.x+.13,p.y+y,p.y+y+.035,p.z-.13,p.z+.13,STEEL));
        lights.push({ p, r: 6.2, k: 2.05, tint: AMBER });
      }
    }
  });
  buildMineRooms(rooms, pieces, ballast, timber, metal, lights, plaques);
  buildMineProps(MINE_PROPS, pieces, timber, metal, lights);
  // Daylight reaches the whole length of the open cut.
  const lampCount=lights.length;
  for(let i=0;i<4;i++) {
    const {a0,a1,r}=MINE_RAMP, a=a0+(a1-a0)*(i+.5)/4;
    lights.push({p:new THREE.Vector3(DAM.cx+r*Math.sin(a),rampFloor(a)+3,DAM.cz-r*Math.cos(a)),r:8,k:1.55,tint:COOL});
  }
  const shade = () => .52, propShade = () => .68;
  const tunnel = interior(pieces, lights, map, shade, .31);
  const ballastMesh = interior(ballast, lights, gravel, shade, .31);
  if(trough.length) tunnel.add(interior(trough, lights, concrete, undefined, .31));
  const woodMesh = interior(timber, lights, woodTex, propShade, .68);
  const metalMesh = interior(metal, lights, concrete, propShade, .52);
  tunnel.add(ballastMesh, woodMesh, metalMesh);
  for (const plate of plaques) tunnel.add(plate);
  // Dim the baked pools with their own lantern, leaving daylight steady.
  const lamps = lights.slice(0,lampCount);
  const pools = [tunnel, ballastMesh, woodMesh, metalMesh].map(mesh => {
    const {position,color} = mesh.geometry.attributes;
    const v = new THREE.Vector3();
    const groups = lamps.map(() => []);
    for (let i=0; i<position.count; i++) {
      v.fromBufferAttribute(position,i);
      let nearest = -1, distance = 5;
      for (const [j,lamp] of lamps.entries()) {
        const d = v.distanceTo(lamp.p);
        if (d < distance) { nearest = j; distance = d; }
      }
      if (nearest >= 0) groups[nearest].push([i,color.getX(i),color.getY(i),color.getZ(i),1-distance/5]);
    }
    return {groups,color};
  });
  let last = -1;
  tunnel.userData.flicker = time => {
    if (!tunnel.visible || reduceMotion || last === Math.floor(time*15)) return;
    last = Math.floor(time*15);
    for (const {groups,color} of pools) {
      groups.forEach((group,j) => {
        const t = time + j*3.81, dip = t % 13.7;
        const dim = .065 + .035*Math.sin(9*t) + .03*Math.sin(17*t) + (dip < .41 ? .17*Math.sin(dip/.41*Math.PI)**2 : 0);
        for (const [i,r,g,b,w] of group) {
          const k=1-w*dim;
          color.setXYZ(i,r*k,g*k,b*k);
        }
      });
      color.needsUpdate = true;
    }
  };
  tunnel.userData.sluice = buildSluice(tunnel,runs.slice(0,-1),concrete,currents,reduceMotion);
  return tunnel;
}
export function buildBunker(map) {
  const {concrete,deck,steel,olive,brass,amber,cool}=ARSENAL;
  const pieces = [], lights = [], lo = -1.4, ceil = 1.4;
  const room = { x0: 46.6, x1: 54.4, z0: 3.6, z1: 9.4 };
  const {x:dx,y:dy,z:dz}=BUNKER_OFFSET;
  const W = (x0, x1, y0, y1, z0, z1, c = concrete) => pieces.push(paint(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0, Math.ceil((x1 - x0) * 3), Math.ceil((y1 - y0) * 3), Math.ceil((z1 - z0) * 3)).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), c));
  W(room.x0, room.x1, lo - 0.3, lo, room.z0, room.z1, deck); // floor
  W(room.x0, room.x1, ceil, ceil + 0.3, room.z0, room.z1); // ceiling
  W(room.x0, room.x1, lo, ceil, room.z0 - 0.3, room.z0); W(room.x0, room.x1, lo, ceil, room.z1, room.z1 + 0.3);
  W(room.x1, room.x1 + 0.3, lo, ceil, room.z0, room.z1);
  W(room.x0 - 0.3, room.x0, lo, ceil, room.z0, 5.7); W(room.x0 - 0.3, room.x0, lo, ceil, 7.3, room.z1);

  // Two-tone wainscot, expansion joints and the water supply behind the cot.
  for (const [bottom, top, color] of [[lo,-.46,olive],[-.46,-.39,brass]]) {
    for (const z of [3.61,9.39]) W(46.6,54.4,bottom,top,z-.015,z+.015,color);
    W(54.36,54.4,bottom,top,3.6,9.4,color);
    for (const [a,b] of [[3.6,5.7],[7.3,9.4]]) W(46.6,46.64,bottom,top,a,b,color);
  }
  for (const z of [3.64,9.36]) for (let x = 47; x < 54; x += 1.6)
    W(x,x+.07,lo,ceil,z-.038,z+.038,steel);
  riser(pieces,49.4,0,3.8,0,ARSENAL.valve);
  riser(pieces,54.2,0,8.5,-Math.PI/2,ARSENAL.valve);
  for (const z of [4,8.9]) {
    pieces.push(paint(new THREE.CylinderGeometry(.085,.085,7.8,10).rotateZ(Math.PI/2).translate(50.5,1.1,z),olive));
    for (let x = 47; x < 54; x += 1.6) W(x,x+.075,.99,ceil,z-.1,z+.1,steel);
  }
  for (const y of [lo+.15,lo+1.25]) W(48,52,y,y+.1,9.05,9.4,WOOD);
  for (const x of [48,50,51.9]) W(x,x+.09,lo,.12,9.22,9.34,steel);
  for (const [x,z,y] of [[47.3,4.3,lo],[48,4.2,lo],[47.4,5,lo],[47.35,4.4,lo+.6]]) {
    W(x-.32,x+.32,y,y+.6,z-.32,z+.32,[.26,.194,.091]);
    for (const u of [-.23,.23]) W(x+u-.03,x+u+.03,y,y+.61,z-.33,z+.33,steel);
  }
  for (const x of [52.26,54.06]) for (const z of [3.75,4.38]) W(x,x+.065,lo,-.84,z,z+.065,steel);
  W(52.2,54.2,-1.08,-1,3.7,4.5,steel);
  W(52.2,54.2,-1,-.87,3.7,4.5,[.16,.188,.091]);
  W(53.72,54.13,-.87,-.75,3.8,4.4,CREAM);
  for (const x of [52.4,52.5]) W(x,x+.045,-1.02,-.86,3.69,4.51,brass);
  // Slotted trench drain below the leaking riser.
  W(49,49.76,lo,lo+.006,4.52,4.83,[.03,.04,.04]);
  for (let x = 49; x < 49.76; x += .07) W(x,x+.032,lo+.006,lo+.012,4.52,4.83,steel);
  // Three enamel backplates under a brass strip, one per physical key.
  W(54.27,54.39,-.63,.38,5.36,7.64,brass);
  for(const hook of [5.82,6.5,7.18]) {
    W(54.24,54.27,-.56,.32,hook-.31,hook+.31,ARSENAL.dark);
    W(54.01,54.24,.09,.13,hook-.025,hook+.025,CREAM);
  }
  for (const [x,y,z,tint] of [[47,ceil,6.5,amber],[49,ceil,6.1,cool],[53.6,ceil,6.5,amber]]) {
    W(x-.17,x+.17,y-.12,y,z-.57,z+.57,steel);
    W(x-.09,x+.09,y-.17,y-.12,z-.5,z+.5,tint === cool ? [1.3,2,2.5] : [3,1.7,.54]);
    lights.push({ p: new THREE.Vector3(x,y-.32,z), r: tint === cool ? 7 : 5, k: 1.98, tint });
  }
  const roomMesh = interior(pieces, lights, map, ({x,y,z}) => {
    if (x < room.x0) return 1;
    const edge = Math.min(54.4-x, z-3.6, 9.4-z, z < 5.7 || z > 7.3 ? x-46.6 : 1);
    const under = Math.min(Math.max(52.2-x,z-4.5), Math.max(x-48.3,z-5.32));
    const distance = y < lo+.01 ? Math.min(edge,under) : Math.min(y-lo,ceil-y);
    const leak = Math.hypot((x-49.4)*1.55, z-4.06);
    const damp = y < lo+.02 ? .48 + .52 * THREE.MathUtils.smoothstep(leak,.45,1.26) : 1;
    return damp * (.36 + .64 * THREE.MathUtils.smoothstep(distance,0,.52));
  });
  roomMesh.position.set(dx,dy,dz);
  return roomMesh;
}

// Shallow standing water. Trace only the two overhead pipes and strip lights
// in the reflected view, so even phones need no second render of the scene.
export function buildLeaks(bunker, random = rng(2701)) {
  const floor = -1.394, fall = Math.sqrt(2 * (1.015 - floor) / 9.81);
  const dropShape = new THREE.SphereGeometry(.018, 6, 4).scale(1, 2.7, 1);
  const glass = new THREE.MeshBasicMaterial({ color: 0xb4e4ef });
  const leaks = [[49.72, 4, 1], [52.65, 8.9, -1]].map(([x,z,side], i) => {
    const drop = new THREE.Mesh(dropShape, glass);
    drop.visible = false;
    const age = { value: 2 };
    const water = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 1.85), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { shift:{value:new THREE.Vector3().copy(BUNKER_OFFSET)}, age, impact: { value: new THREE.Vector2(x,z) } },
      vertexShader: `
        uniform vec3 shift;
        varying vec3 point;
        void main() {
          point = (modelMatrix * vec4(position,1.)).xyz;
          gl_Position = projectionMatrix * viewMatrix * vec4(point,1.);
          point -= shift;
        }`,
      fragmentShader: `
        uniform float age;
        uniform vec3 shift;
        uniform vec2 impact;
        varying vec3 point;
        float strip(vec2 offset) {
          return 1. - smoothstep(.05,.22,length(max(abs(offset)-vec2(.055,.42),0.)));
        }
        void main() {
          vec2 p = point.xz;
          vec2 q = p - impact;
          vec2 center = vec2(impact.x, impact.y < 6. ? 4.52 : 8.38);
          float edge = length((p-center)*vec2(1.,1.36))
                     + .105*sin(p.x*9.+p.y*5.) + .056*cos(p.y*21.-p.x*7.) + .025*sin(p.x*48.);
          if (edge > 1.) discard;
          float d = length(q);
          float wave = (d - age*.72)*55.;
          float ring = (1.-smoothstep(0.,11.,abs(wave))) * (1.-smoothstep(.1,.9,age));
          vec3 n = normalize(vec3(q.x*.22*ring*cos(wave),1.,q.y*.22*ring*cos(wave)));
          vec3 ray = reflect(normalize(point+shift-cameraPosition),n);
          vec2 slope = ray.xz/max(.05,ray.y);
          vec2 ceiling = p + slope*2.63;
          vec2 pipe = p + slope*2.49;
          float line = min(abs(pipe.y-4.),abs(pipe.y-8.9));
          vec3 col = mix(vec3(.028,.065,.09),vec3(.18,.26,.31),clamp(ray.y,0.,1.));
          col += strip(ceiling-vec2(49.,6.1))*vec3(.77,1.,1.2);
          col += strip(ceiling-vec2(53.9,6.5))*vec3(1.,.62,.26);
          // At grazing angles the ray hits painted skirting before the ceiling.
          float wall = (ray.z < 0. ? point.z-3.62 : 9.38-point.z)/max(.001,abs(ray.z));
          vec3 hit = point + wall*ray;
          if (hit.y < 1.4) {
            col = mix(vec3(.016,.085,.086),vec3(.28,.31,.3),smoothstep(-.49,-.38,hit.y));
            col += vec3(.43,.24,.03)*(1.-smoothstep(.025,.07,abs(hit.y+.425)));
            col *= .25+.75*smoothstep(.025,.09,abs(mod(hit.x-47.+.76,1.6)-.8));
            if (ray.z<0.) {
              col *= .24+.76*smoothstep(.08,.14,abs(hit.x-49.4));
              float wheel = abs(length(hit.xy-vec2(49.4,0.))-.22);
              col += vec3(.52,.035,.015)*(1.-smoothstep(.016,.05,wheel));
            }
          }
          if (abs(pipe.x-50.5)<3.9 && hit.y>1.) col *= .32 + .68*smoothstep(.055,.13,line);
          col += .24 * ring * max(0.,sin(wave));
          gl_FragColor = vec4(col, (.59+.26*ring)*(1.-smoothstep(.93,1.,edge)));
          #include <colorspace_fragment>
        }`,
    }));
    water.rotation.x = -Math.PI/2;
    water.position.set(x, floor, z + side*.52);
    bunker.add(water,drop);
    return { x,z,drop,age,remaining: .35 + i*.87 };
  });
  return (dt, reduced, hit) => {
    for (const leak of leaks) {
      const { x,z,drop,age } = leak;
      age.value = reduced ? 2 : Math.min(2, age.value + dt);
      leak.remaining -= dt;
      if (leak.remaining <= 0) {
        hit(x+BUNKER_OFFSET.x,z+BUNKER_OFFSET.z);
        if (!reduced) age.value = 0;
        leak.remaining = fall + .42 + random()*2.9;
      }
      drop.visible = !reduced && leak.remaining < fall;
      if (drop.visible) drop.position.set(x, 1.015 - 4.905*(fall-leak.remaining)**2, z);
    }
  };
}

// Fortín Sur observation post. Build the concrete and the panes around
// the actual shot blockers, including the return window on the east side.
function buildRadio(scene,mat) {
  const parts = [], panes = [];
  const { x0,x1,y,h,z0,z1,sill,lintel,door0,door1 } = RADIO;
  const olive=[.098,.119,.061], iron=[.045,.053,.046], brass=[.59,.387,.105];
  const field=[.245,.268,.183], canvas=[.42,.436,.301];
  const box = (...a) => parts.push(boxG(...a));
  const cyl = (x,z,a,b,r,c,r2=r) => parts.push(paint(new THREE.CylinderGeometry(r2,r,b-a,12).translate(x,(a+b)*.5,z),c));
  const tube = (points,r,c) => {
    const path = new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p)));
    parts.push(paint(new THREE.TubeGeometry(path,Math.max(20,points.length),r,6,false),c));
  };
  for (const b of RADIO_SOLIDS) {
    const {x0:l,x1:r,z0:n,z1:s,y0,y1,k} = b;
    if (k==='console') continue;
    if (k!=='window') {
      box(l,r,y0,y1,n,s,k==='floor' ? iron : field);
      continue;
    }
    const front = n === z0;
    // Wrap the trim around the corners. Flush end faces fight with the
    // west wall above and below the post when seen from the stair landing.
    const panel = (a,b,d,e,c) => {
      const wrap = d < 0 ? .025 : 0;
      if (front) box(l-wrap,r+wrap,a,b,n+d,s+e,c);
      else box(l-e,r-d,a,b,n,s,c);
    };
    panel(y,y+sill,0,0,field);
    panel(y+lintel,y+h,0,0,canvas);
    panel(y+.29,y+.43,-.012,.012,olive);
    panel(y+sill-.07,y+sill+.04,-.05,.08,olive);
    panel(y+lintel-.07,y+lintel+.03,-.05,.08,olive);
    const pane = new THREE.PlaneGeometry(front ? r-l : s-n,lintel-sill);
    if (!front) pane.rotateY(Math.PI/2);
    panes.push(pane.translate((l+r)/2,y+(lintel+sill)/2,(n+s)/2));
  }
  for (const x of [x0-.025,x1-.285]) box(x,x+.31,y+sill+.04,y+lintel-.07,z0-.04,z0+.31,olive);
  for (const z of [door0,door1]) box(x0-.065,x0+.29,y,y+2.52,z-.055,z+.055,olive);
  box(x0-.065,x0+.29,y+2.52,y+2.67,door0-.055,door1+.055,olive);
  // A recessed ceiling with a distinct fascia below the concrete roof.
  box(x0-.16,x1+.16,y+h-.09,y+h-.012,z0-.24,z1+.16,iron);
  // Louvered exhaust and surface conduit on the stair approach.
  box(x0,x1,y+.29,y+.43,z1,z1+.02,olive);
  for (const [a,b] of [[z0,door0],[door1,z1]]) box(x0-.02,x0,y+.29,y+.43,a,b,olive);
  box(.74,2.24,y+1.36,y+2.21,z1,z1+.09,olive);
  box(.81,2.17,y+1.43,y+2.14,z1+.09,z1+.1,iron);
  for (let i=0; i<6; i++) box(.82,2.16,y+1.48+i*.115,y+1.54+i*.115,z1+.1,z1+.18,STEEL);
  tube([[2.24,y+1.76,z1+.05],[2.52,y+1.76,z1+.05],[2.64,y+1.88,z1+.05],[2.64,y+h,z1+.05]],.034,iron);
  for (const x of [1.24,4.47]) {
    box(x-.17,x+.17,y+h-.16,y+h-.07,51,52.54,iron);
    box(x-.12,x+.12,y+h-.18,y+h-.16,51.08,52.46,[2.7,1.78,.73]);
  }
  // Left-hand radio desk. Face the dials toward the operator looking
  // downriver. The red transmission key sits below the sightline.
  box(.55,2.04,y,y+.8,48.69,49.36,olive);
  box(.51,2.09,y+.8,y+.86,48.68,49.4,iron);
  box(.59,1.94,y+.86,y+1.27,48.73,49.21,olive);
  box(.64,1.9,y+.89,y+1.24,49.21,49.225,iron);
  for (const x of [.87,1.19]) {
    box(x-.13,x+.13,y+1.055,y+1.21,49.225,49.24,[1.8,.89,.17]);
    parts.push(boxG(-.007,.007,-.065,.065,0,.012,iron).rotateZ(x*5).translate(x,y+1.13,49.24));
    for (const dx of [-.085,.085])
      parts.push(paint(new THREE.CylinderGeometry(.052,.056,.08,10).rotateX(Math.PI/2).translate(x+dx,y+.965,49.26),STEEL));
  }
  for (let i=0;i<12;i++) {
    const x=1.42+i%3*.072, a=y+1.17-Math.floor(i/3)*.065;
    box(x,x+.05,a,a+.043,49.225,49.255,CREAM);
  }
  cyl(1.82,49.28,y+.86,y+.9,.105,brass);
  cyl(1.82,49.28,y+.9,y+.966,.08,[.93,.028,.008]);
  tube([[.73,y+1.18,49.22],[.55,y+1.11,49.51],[.65,y+.51,49.55],[1,y+.5,49.54],[1.05,y+.82,49.28]],.024,iron);
  tube([[.78,y+1.28,48.97],[.79,y+1.36,49],[1.29,y+1.36,49],[1.3,y+1.28,48.97]],.058,iron);
  // Field receiver, tuning drum, speaker grille and a coiled handset lead.
  const face=(x,a,z,r,d,col)=>parts.push(paint(new THREE.CylinderGeometry(r,r,d,20)
    .rotateX(Math.PI/2).translate(x,y+a,z),col));
  box(.64,1.97,y+.15,y+.73,49.365,49.392,iron);
  for(let i=0;i<10;i++) box(.72,1.88,y+.195+i*.049,y+.216+i*.049,49.39,49.408,olive);
  box(.62,1.48,y+1.28,y+1.585,48.74,49.188,olive);
  box(.66,1.44,y+1.306,y+1.542,49.187,49.211,iron);
  box(.708,1.15,y+1.337,y+1.515,49.215,49.224,[.035,.17,.081]);
  const freq=sign(['147.620'],.416,.132,{bg:'#12291e',fg:'#a6ff87',font:'bold 63px monospace'});
  freq.position.set(.93,y+1.423,49.233);scene.add(freq);
  face(1.302,1.418,49.236,.101,.065,STEEL);
  face(1.302,1.418,49.274,.084,.04,iron);
  box(1.295,1.31,y+1.443,y+1.486,49.295,49.303,CREAM);
  for(let i=0;i<7;i++) box(1.56,1.905,y+1.316+i*.033,y+1.332+i*.033,48.86,49.15,iron);
  for (const a of [1.34,1.57]) face(.529,a,49.095,.079,.148,iron);
  box(.478,.577,y+1.325,y+1.599,49.146,49.224,iron);
  tube(Array.from({length:121},(_,i)=>{
    const t=i/120, a=26*Math.PI*t;
    return [.52-.212*Math.sin(t*Math.PI)+.031*Math.sin(a),y+1.33-.96*t,49.138+.037*Math.cos(a)];
  }),.013,iron);
  tube([[.52,y+.37,49.18],[.5,y+.28,49.28],[.69,y+.28,49.42],[.72,y+.46,49.42]],.018,iron);
  // Bolted swivel with paired tapered panel antennas and a cable loop.
  const top = y+h+.35, mx = 3.07, mz = 51.13;
  for (const [a,b,r,c,r2] of [[0,.17,.65,iron],[.17,.66,.45,STEEL,.28],[.66,2.78,.21,CONC_D],[2.78,3.04,.32,iron]])
    cyl(mx,mz,top+a,top+b,r,c,r2);
  for (const a of [.35,.62,1.52,2.38]) cyl(mx,mz,top+a,top+a+.11,a<.6?.43:.29,olive);
  for(let i=0;i<10;i++) cyl(mx+.54*Math.sin(i*.628),mz+.54*Math.cos(i*.628),top+.17,top+.24,.044,CONC);
  tube([[mx+.18,top+.38,mz],[mx+.51,top+.97,mz],[mx+.44,top+2.22,mz],[mx+.15,top+2.91,mz]],.034,iron);
  box(mx-1.14,mx+1.14,top+2.77,top+2.97,mz-.1,mz+.1,STEEL);
  for(const s of [-1,1]) {
    const wing = (w,d,offset,c) => {
      const g = new THREE.BoxGeometry(w,offset ? 2.12 : 2.21,d);
      const p = g.attributes.position;
      for(let i=0;i<p.count;i++) p.setX(i,p.getX(i)*(1-.24*p.getY(i)));
      parts.push(paint(g.translate(0,0,offset).rotateZ(s*.14).rotateY(-s*.27).translate(mx+s*1.06,top+3.11,mz),c));
    };
    wing(.86,.2,0,iron);
    for(const side of [-1,1]) wing(.76,.025,side*.109,CREAM);
    cyl(mx+s*1.06,mz+.15,top+2.54,top+3.2,.116,olive);
  }
  const shell = new THREE.Mesh(mergeGeometries(parts),mat);
  shell.castShadow = shell.receiveShadow = true;
  scene.add(shell);
  const glass = new THREE.Mesh(mergeGeometries(panes),new THREE.MeshPhongMaterial({
    color:0x64b8c0, specular:0xc0efff, shininess:65, transparent:true, opacity:.105, side:THREE.DoubleSide, depthWrite:false,
  }));
  scene.add(glass);
  const label = sign(['EL PILAR DE OTOÑO','RADIO · 4 CLAVES'],1.2,.36,{bg:'#1e2817',fg:'#eddb9c',font:'bold 30px VT323, monospace'});
  label.position.set(x0-.025,y+1.64,49.33); label.rotation.y=-Math.PI/2;
  scene.add(label);
  const lamp = new THREE.MeshBasicMaterial({color:0xffa62b});
  for (const [x,a,z,r] of [[1.78,y+1.16,49.25,.05],[mx,top+3.12,mz,.15]]) {
    const light = new THREE.Mesh(new THREE.SphereGeometry(r,10,8),lamp);
    light.position.set(x,a,z); scene.add(light);
  }

  // Eight linked steel leaves retract behind the lintel. Hide each one
  // as it passes the drum, keeping the hazard paint and rivets rigid.
  const d=RADIO_DOOR, pitch=(d.y1-y)/8, leaf=[];
  const panel=(...a)=>leaf.push(boxG(...a));
  panel(d.x0+.02,d.x1-.02,0,pitch,door0+.02,door1-.02,iron);
  panel(d.x0,d.x1,.018,pitch-.034,door0+.04,door1-.04,STEEL);
  panel(d.x0-.012,d.x1+.012,.044,.075,door0+.08,door1-.08,olive);
  for(const z of [door0+.16,door1-.16]) {
    panel(d.x0-.014,d.x1+.014,.092,pitch-.052,z-.057,z+.057,iron);
    leaf.push(paint(new THREE.CylinderGeometry(.033,.033,RADIO.wall+.04,6)
      .rotateZ(Math.PI/2).translate((d.x0+d.x1)/2,.177,z),brass));
  }
  const steel=new THREE.InstancedMesh(mergeGeometries(leaf),mat,8);
  steel.name='Radio shutter';
  steel.castShadow=steel.receiveShadow=true;
  const shoe=[boxG(d.x0-.03,d.x1+.03,0,.205,door0+.06,door1-.06,iron)];
  for(let z=door0+.21;z<door1-.13;z+=.235) {
    shoe.push(paint(new THREE.BoxGeometry(RADIO.wall+.074,.208,.106)
      .rotateX(.56).translate((d.x0+d.x1)/2,.108,z),[1,.59,.016]));
  }
  const lock=new THREE.Mesh(mergeGeometries(shoe),mat);
  scene.add(steel,lock);
  const matrix=new THREE.Matrix4();
  let last;
  function shutter(amount) {
    if (last===amount) return;
    last=amount;
    steel.visible=lock.visible=amount>0;
    if (!amount) return;
    lock.position.y=d.y1-amount*(d.y1-y);
    steel.count=Math.ceil(amount*8);
    for(let i=0;i<steel.count;i++)
      steel.setMatrixAt(i,matrix.makeTranslation(0,lock.position.y+pitch*i,0));
    steel.instanceMatrix.needsUpdate=true;
    steel.computeBoundingSphere();
  }
  shutter(0);
  return {lamp,shutter};
}

// ---- the pieces that change: the crates (or their splinters), the keys, the control room lever,
// LA ABUELA (who turns with her gunner), the lake and the flood
export function buildSecrets(scene, { mat, tex, walls, detailedTown, flood, christmas, lowEnd = false, reduceMotion = false }) {
  const { crest: Yc } = DAM, group = (parts) => { const m = new THREE.Mesh(mergeGeometries(parts), mat); scene.add(m); return m; };
  const crates=mineCrates(scene,paint,walls,detailedTown,reduceMotion,sign);
  scene.add(layTracks(tex,christmas));
  buildStations(scene,christmas);
  const g = GATEHOUSE;
  const keys = buildKeys(scene,reduceMotion);
  const panelZ=g.z0+g.wall;
  for(const [text,dx,h,d,w] of [['PRESA  /  06',-1.64,2.34,.29,1.06],['LLAVE',-.46,.94,.478,.27],['NIVEL',.47,.9,.46,.32]]) {
    const tag=sign([text],w,w*.185,{bg:'#192824',fg:'#ffe7ac',font:'bold 39px monospace'});
    tag.position.set(LEVER.x+dx,g.y+h,panelZ+d);scene.add(tag);
  }
  const gold=[1,.61,.09];
  const inserted=group([
    paint(new THREE.TorusGeometry(.084,.019,8,22).rotateY(Math.PI/2),gold),
    paint(new THREE.CylinderGeometry(.017,.017,.23,10).rotateX(Math.PI/2).translate(0,0,-.19),gold)
  ]);
  inserted.position.set(LEVER.x-.46,g.y+1.15,panelZ+.8);
  inserted.visible=false;
  const title = sign(['COMPUERTAS'],1.38,.22,{bg:'#203632',fg:'#ecd6a4',font:'bold 32px monospace'});
  title.position.set(g.x0-.015,g.y+2.99,(g.door.z0+g.door.z1)/2);
  title.rotation.y=-Math.PI/2;
  scene.add(title);
  const lever=group([
    paint(new THREE.CylinderGeometry(.083,.083,.29,16).rotateZ(Math.PI/2),STEEL),
    ...[-.094,.094].map(a=>paint(new THREE.BoxGeometry(.04,.5,.068).translate(a,.25,0),STEEL)),
    paint(new THREE.CylinderGeometry(.063,.063,.41,16).rotateZ(Math.PI/2).translate(0,.49,0),[.92,.054,.021]),
    ...[-.2,.2].map(a=>paint(new THREE.CylinderGeometry(.071,.071,.034,12).rotateZ(Math.PI/2).translate(a,.49,0),[.085,.07,.06]))
  ]);
  lever.position.set(LEVER.x,g.y+1.08,panelZ+.565);
  const note = sign(['COMPUERTAS', 'NO TOCAR LA PALANCA', '— EL INGE'], 1.1, 0.6, { bg: '#efe8d4', fg: '#3a2a1a', font: 'bold 34px VT323, monospace' });
  note.position.set(g.x1-g.wall-.02,g.y+2,g.z1-1.26);
  note.rotation.y=-Math.PI/2;
  scene.add(note);
  const nameplate = sign(['LA ABUELA'], .31, .081, { bg: '#f7c6d9', fg: '#5a1a33', font: 'bold 44px VT323, monospace' });
  const { abuela, abuelaGun, rotor } = buildAbuela(paint,mat,nameplate);
  scene.add(abuela);
  const spillways = buildSpillways(scene,tex.concrete,tex.currents,lowEnd,reduceMotion);
  const passage = buildPassage(tex.rock,tex.earth,tex.concrete,reduceMotion,tex.currents,tex.wood), bunker = buildBunker(tex.concrete);
  const railway = buildRailway(passage,tex.concrete,sign);
  const leaks = buildLeaks(bunker);
  const {lamp:orbitalLampMat,shutter} = buildRadio(scene,mat);
  // 4 painted code stencil plaques around the canyon (updated per match when orbitalCode arrives)
  const clueSigns = ORBITAL_CLUES.map((c) => {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 180;
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(.92, .65), new THREE.MeshBasicMaterial({ map }));
    mesh.position.set(c.x, c.y, c.z); mesh.rotation.y = c.ry;
    scene.add(mesh);
    return { slot: c.slot, cv, map, mesh };
  });
  let drawnCode = '';
  function setOrbitalCode(code) {
    if (typeof code !== 'string' || code.length !== 4 || code === drawnCode) return;
    drawnCode = code;
    for (let i = 0; i < clueSigns.length; i++) {
      const { slot, cv, map } = clueSigns[i], g = cv.getContext('2d');
      g.fillStyle = '#232b20'; g.fillRect(0, 0, cv.width, cv.height);
      g.strokeStyle = '#d99832'; g.lineWidth = 8; g.strokeRect(8, 8, cv.width - 16, cv.height - 16);
      g.fillStyle = '#e8c474'; g.font = 'bold 34px VT323, monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(`PILAR · ${slot}/4`, cv.width / 2, 42);
      g.fillStyle = '#fff0b8'; g.font = 'bold 96px VT323, monospace';
      g.fillText(code[slot-1], cv.width / 2, 118);
      map.needsUpdate = true;
    }
  }
  // EL PILAR DE OTOÑO: chunky low-poly Halcyon-class cruiser gliding high over the canyon during bombardment
  const pillar = new THREE.Group();
  const hullC = [.34, .39, .32], hullD = [.23, .27, .24], trimG = [.14, .46, .24], trimR = [.78, .22, .16], trimM = [.92, .68, .18];
  const shipParts = [
    boxG(-5.5, 5.5, -4.5, 4.5, -30, 22, hullC), // main hull
    boxG(-4.8, 4.8, 1.2, 4.4, 22, 37, hullC), // upper bow mandible
    boxG(-4.8, 4.8, -4.4, -1.2, 22, 35, hullD), // lower bow mandible
    boxG(-2.6, 2.6, -1.2, 1.2, 22, 34, [.12, .14, .16]), // MAC barrel slot
    boxG(-3.0, 3.0, 4.5, 9.5, -6, 10, hullD), // bridge tower
    boxG(-2.2, 2.2, 7.0, 8.2, 9.8, 10.4, [1.2, .85, .3]), // bridge viewport
    boxG(-9.0, -5.5, -3.0, 3.0, -18, 13, hullD), boxG(5.5, 9.0, -3.0, 3.0, -18, 13, hullD), // armoured sponsons
    boxG(-9.2, -8.9, -.6, .6, -16, 11, trimM), boxG(8.9, 9.2, -.6, .6, -16, 11, trimM), // marigold flanks
    boxG(-5.6, -5.4, -4.6, -3.6, -24, 18, trimG), boxG(5.4, 5.6, -4.6, -3.6, -24, 18, trimR), // tricolor accent
  ];
  for (const [ex, ey] of [[0, 0], [-4.2, -1.4], [4.2, -1.4]]) {
    shipParts.push(paint(new THREE.CylinderGeometry(2.1, 2.4, 8, 8).rotateX(Math.PI / 2).translate(ex, ey, -33), hullD));
  }
  pillar.add(new THREE.Mesh(mergeGeometries(shipParts), new THREE.MeshLambertMaterial({ vertexColors: true, fog: false })));
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffa838, fog: false });
  for (const [ex, ey] of [[0, 0], [-4.2, -1.4], [4.2, -1.4]]) {
    const core = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.8, 1.2, 8).rotateX(Math.PI / 2), glowMat);
    core.position.set(ex, ey, -37.2); pillar.add(core);
  }
  const shipLabel = sign(['EL PILAR DE OTOÑO'], 28, 4.2, { bg: null, fg: '#ffd978', font: 'bold 64px VT323, monospace', px: 512 });
  shipLabel.position.set(0, -4.65, 2); shipLabel.rotation.x = Math.PI / 2; pillar.add(shipLabel);
  pillar.visible = false;
  scene.add(pillar);
  const plant=buildPlant(tex.concrete,{paint,along,interior:exposedInterior,sign,riser});
  const armory=buildArmory(tex.concrete,{paint,interior:exposedInterior,sign,riser});
  scene.add(plant,passage,bunker,armory,switchboard(tex.plaster));
  // Only the fixed, lamp-lit shells take persistent hits. Exclude moving
  // shutters, water, drops and the cart, even where they share a parent.
  const interiorTargets = [];
  for (const room of [armory,bunker,plant,passage]) room.traverse(m => {
    if (!m.userData.liner) return;
    m.updateWorldMatrix(true,false);
    m.geometry.computeBoundingBox();
    interiorTargets.push({mesh:m, bounds:m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld)});
  });
  const doors=buildBlastDoors(scene,tex.concrete,{paint,interior:exposedInterior,sign},reduceMotion);
  const { lake,tickLake } = reservoir(scene,tex,lowEnd,reduceMotion);
  // what the match has open, and the flood's clock
  let seen = '';
  function set(since, orbSince = -1) {
    const now = `${SECRET.crack}${SECRET.flood > 0}${SECRET.orbital > 0}`;
    if (now !== seen) {
      seen = now;
      crates.set(SECRET.crack);

      inserted.visible=!!SECRET.flood;
    }
    const pull=SECRET.flood ? (reduceMotion?1:THREE.MathUtils.smoothstep(since,.22,.78)) : 0;
    lever.rotation.x=.36+2.09*pull;
    inserted.rotation.z=-Math.PI*.46*pull;
    const drained = SECRET.flood ? THREE.MathUtils.smoothstep(since,FLOOD.delay-FALL_TIME,FLOOD.delay-FALL_TIME+SPILL_SECONDS)
      * (1-THREE.MathUtils.smoothstep(since,24,FLOOD.duration+18)) : 0;
    lake.position.y = Yc - 1 - 4.5 * drained; // the reservoir goes down as it empties into the canyon
    passage.userData.sluice.set(SECRET.crack && SECRET.flood ? since : -1);
    flood.set(SECRET.flood ? since : -1);
    spillways.set(SECRET.flood ? since : -1);
    // Use the replicated strike clock so joining mid-barrage never
    // replays the closing animation or leaves the shutter locked.
    const sealed = !SECRET.radioOpen;
    const travel = sealed ? orbSince : orbSince>=ORBITAL.duration ? ORBITAL.duration+.48-orbSince : 0;
    shutter(orbSince<0 ? 0 : reduceMotion ? Number(sealed) : THREE.MathUtils.smoothstep(travel,0,.48));
    const orbActive = SECRET.orbital > 0 && orbSince >= 0 && orbSince < ORBITAL.duration + 3.5;
    pillar.visible = orbActive;
    if (orbActive) {
      const u = Math.min(1, orbSince / (ORBITAL.duration + 3));
      pillar.position.set(Math.sin(u * Math.PI) * 8, 74 - Math.sin(u * Math.PI) * 6, -230 + u * 490);
      pillar.rotation.z = Math.sin(u * Math.PI * 2) * 0.05;
    }
    orbitalLampMat.color.setHex(sealed ? (reduceMotion || Math.floor(orbSince * 4) % 2 ? 0xff2a1a : 0x551008) : SECRET.orbital ? 0x2a2420 : 0xffa62b);
  }
  return { interiorTargets, doors, keys, armory, crates, set, setOrbitalCode, tickLake, leaks, plant, abuela, abuelaGun, rotor, flood, spillways, lake, passage, bunker, railway, pillar, sluice:passage.userData.sluice };
}
