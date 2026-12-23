// EL HALO: low-poly characters, all original. The horde (luchadores, mariachis, granjeros and padres, all cartoon
// party-crashers who go off like piñatas), the hero for the title screen and the other players (armoured suit, a
// sombrero-brim crest that reads as a halo, a striped serape cape) and the first-person guns.
// Each body is merged into one vertex-coloured mesh; only legs/arms that swing are separate.
import * as THREE from 'three';
import { rng } from '../../../../server/elhalo/map.js';
import { fieldGlove } from './gloves.js';
import { rotaryBarrels } from './minigun.js';
import { canyonArms } from './canyonArms.js';
import { arsenalArms } from './arsenalArms.js';
import { receivers, roundCounter, slideTrim, wheelKit } from './ultraKit.js';
import { inlay } from './finishes.js';
import { suspension } from './ride.js';
import { rig } from './cast.js';
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { GUN_MESHES, GUN_Q } from './gunMeshes.js';

const BRIGHT = [[0.98, 0.3, 0.6], [0.2, 0.8, 0.8], [1, 0.82, 0.15], [0.62, 0.36, 0.95], [1, 0.5, 0.12], [0.4, 0.88, 0.3], [0.25, 0.5, 1]];

function painted(g, c) {
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(c, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
}
// Every part is a box with its edges rounded off and shaded smooth, so bodies, hats and guns catch the light along
// their edges like carved wood and moulded plastic, not like stacked cartons. Slivers too thin to show it stay plain.
const B = (w, h, d, x, y, z, c) => { const m = Math.min(w, h, d); return painted((m < 0.07 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, m * 0.36)).translate(x, y, z), c); };
// Whatever stands on the ground hands its root over here, with the size of its footprint, and the world puts a
// shadow under it (world.js empties this list every frame, so nothing lingers).
export const GROUNDED = [];
const grounded = (root, r, rz = r) => { if (GROUNDED.length < 256) GROUNDED.push({ root, r, rz }); return root; };
const mat = () => new THREE.MeshLambertMaterial({ vertexColors: true });

function limb(geoms, x, y, z, m) { // a pivoting limb: geometry hangs below its pivot
  const pivot = new THREE.Group(); pivot.position.set(x, y, z);
  pivot.add(new THREE.Mesh(mergeGeometries(geoms), m));
  return pivot;
}

// ---- the horde: cartoon party-crashers, built from rounded blocks like everything else. Each gets swinging legs and arms.
const SKIN = [[0.95, 0.78, 0.62], [0.87, 0.66, 0.5], [0.76, 0.52, 0.36], [0.62, 0.42, 0.28]];
const pickR = (R, a) => a[Math.floor(R() * a.length)];

// A body: hips at 0.95, shoulders at 1.55, head at 1.75. `top` and `legs` colours, extra geometry merged in.
function person(R, { shirt, pants, boots = [0.25, 0.15, 0.1], skin = pickR(R, SKIN), bulk = 1, extra = [], armExtra = [[], []], sleeve = shirt, hand = skin, faceExtra = [] }) {
  const g = [];
  const w = 0.5 * bulk;
  g.push(B(w, 0.4, 0.31 * bulk, 0, 1.39, 0, shirt));                         // chest
  g.push(B(w * 0.88, 0.3, 0.27 * bulk, 0, 1.11, 0, shirt));                  // waist
  g.push(B(0.17, 0.12, 0.17, 0, 1.61, 0, skin.map((v) => v * 0.92)));         // neck
  g.push(B(w * 0.95, 0.18, 0.28 * bulk, 0, 0.96, 0, pants));                 // hips
  g.push(B(0.36, 0.38, 0.36, 0, 1.8, 0, skin));                              // head
  g.push(B(0.06, 0.07, 0.03, -0.08, 1.84, -0.185, [1, 1, 1])); g.push(B(0.06, 0.07, 0.03, 0.08, 1.84, -0.185, [1, 1, 1]));
  g.push(B(0.03, 0.04, 0.02, -0.08, 1.835, -0.2, [0.05, 0.05, 0.05])); g.push(B(0.03, 0.04, 0.02, 0.08, 1.835, -0.2, [0.05, 0.05, 0.05]));
  g.push(B(0.07, 0.08, 0.06, 0, 1.76, -0.2, skin.map((v) => v * 0.9)));       // nose
  g.push(...faceExtra, ...extra);
  const m = mat();
  const root = grounded(new THREE.Group(), 0.44 * bulk); root.add(new THREE.Mesh(mergeGeometries(g), m));
  const legs = [], arms = [];
  for (const sd of [-1, 1]) {
    const l = limb([B(0.19, 0.42, 0.2, 0, -0.2, 0, pants), B(0.16, 0.4, 0.17, 0, -0.56, 0, pants), B(0.19, 0.14, 0.3, 0, -0.81, -0.05, boots)], sd * 0.13, 0.88, 0, m); root.add(l); legs.push(l);
    const a = limb([B(0.16, 0.26, 0.17, 0, -0.1, 0, sleeve), B(0.13, 0.26, 0.14, 0, -0.33, 0, sleeve), B(0.12, 0.13, 0.13, 0, -0.5, 0, hand), ...armExtra[sd > 0 ? 1 : 0]], sd * (w / 2 + 0.08), 1.55, 0, m); root.add(a); arms.push(a);
  }
  return { root, legs, arms, mats: [m] };
}

export function makeLuchador(R) { // masked wrestler: bare chest, tights, a cape, a huge belt
  const mask = pickR(R, BRIGHT); let trim = pickR(R, BRIGHT); if (trim === mask) trim = [1, 1, 1];
  const tights = pickR(R, BRIGHT), skin = pickR(R, SKIN);
  const extra = [
    B(0.38, 0.4, 0.38, 0, 1.8, 0, mask),                                     // the mask over the head
    B(0.05, 0.3, 0.42, 0, 2.0, 0, trim),                                      // crest
    B(0.56, 0.14, 0.34, 0, 1.02, 0, [1, 0.8, 0.2]), B(0.22, 0.18, 0.06, 0, 1.02, -0.18, [1, 0.92, 0.45]), // championship belt
    painted(new THREE.BoxGeometry(0.6, 0.85, 0.04).translate(0, -0.42, 0).rotateX(-0.15).translate(0, 1.58, 0.2), trim), // cape
    B(0.1, 0.12, 0.42, 0, 1.31, 0, skin.map((v) => v * 0.92)),               // chest line
  ];
  const faceExtra = [];
  for (const s of [-1, 1]) {
    faceExtra.push(painted(new THREE.BoxGeometry(0.14, 0.09, 0.03).rotateZ(s * 0.35).translate(s * 0.08, 1.85, -0.2), trim));
    faceExtra.push(painted(new THREE.ConeGeometry(0.05, 0.2, 4).rotateZ(s * 1.2).translate(s * 0.22, 1.9, -0.02), trim));
  }
  const b = person(R, { shirt: skin, pants: tights, boots: [1, 1, 1], skin, bulk: 1.22, extra, faceExtra, sleeve: skin, hand: trim });
  return { ...b, kind: 'luchador' };
}

export function makeMariachi(R) { // charro suit, sombrero, a trumpet that fires notes
  const suit = R() < 0.5 ? [0.1, 0.1, 0.12] : [0.95, 0.93, 0.88], silver = [0.85, 0.86, 0.9], bow = pickR(R, [[0.9, 0.12, 0.2], [0.1, 0.6, 0.55], [1, 0.6, 0.1]]);
  const skin = pickR(R, SKIN), brim = suit[0] > 0.5 ? [0.92, 0.85, 0.6] : [0.12, 0.1, 0.12];
  const extra = [
    painted(new THREE.CylinderGeometry(0.62, 0.62, 0.05, 14).translate(0, 2.0, 0), brim),                 // sombrero brim
    painted(new THREE.CylinderGeometry(0.17, 0.24, 0.36, 10).translate(0, 2.18, 0), brim),
    painted(new THREE.TorusGeometry(0.6, 0.03, 4, 16).rotateX(Math.PI / 2).translate(0, 2.02, 0), silver),
    B(0.2, 0.08, 0.05, 0, 1.56, -0.17, bow),                                                              // bow tie
    B(0.16, 0.04, 0.03, 0, 1.73, -0.2, [0.15, 0.08, 0.05]),                                               // mustache
  ];
  for (let i = 0; i < 4; i++) extra.push(B(0.04, 0.04, 0.03, 0.12, 1.45 - i * 0.12, -0.16, silver));
  const legStud = suit.map((v) => (v > 0.5 ? 0.75 : 0.3));
  const trumpet = [painted(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 6).rotateX(Math.PI / 2).translate(0, -0.5, -0.24), [1, 0.8, 0.25]),
    painted(new THREE.ConeGeometry(0.1, 0.16, 8, 1, true).rotateX(-Math.PI / 2).translate(0, -0.5, -0.5), [1, 0.85, 0.3])];
  const b = person(R, { shirt: suit, pants: suit, boots: [0.12, 0.08, 0.06], skin, extra, armExtra: [[], trumpet] });
  b.root.children[0].geometry = mergeGeometries([b.root.children[0].geometry, B(0.02, 0.5, 0.02, -0.19, 0.6, 0, legStud), B(0.02, 0.5, 0.02, 0.19, 0.6, 0, legStud)]);
  return { ...b, kind: 'mariachi' };
}

export function makeGranjero(R) { // farmer: straw hat, checked shirt, overalls, a pitchfork, a grudge about his fence
  const shirt = pickR(R, [[0.85, 0.2, 0.2], [0.2, 0.45, 0.8], [0.95, 0.6, 0.15]]), denim = [0.25, 0.38, 0.62], straw = [0.95, 0.82, 0.45];
  const extra = [
    painted(new THREE.CylinderGeometry(0.5, 0.52, 0.05, 12).translate(0, 2.0, 0), straw),
    painted(new THREE.CylinderGeometry(0.2, 0.22, 0.24, 10).translate(0, 2.12, 0), straw),
    B(0.44, 0.04, 0.44, 0, 2.06, 0, [0.7, 0.2, 0.15]),
    B(0.42, 0.42, 0.33, 0, 1.18, 0, denim),                                   // overall bib
    B(0.06, 0.34, 0.33, -0.15, 1.5, 0, denim), B(0.06, 0.34, 0.33, 0.15, 1.5, 0, denim),
    B(0.18, 0.05, 0.03, 0, 1.72, -0.2, [0.25, 0.15, 0.08]),                  // mustache
  ];
  for (let i = 0; i < 3; i++) extra.push(B(0.52, 0.04, 0.32, 0, 1.3 + i * 0.13, 0, shirt.map((v) => v * 0.7)));
  const fork = [painted(new THREE.CylinderGeometry(0.025, 0.025, 1.7, 5).rotateX(Math.PI / 2).translate(0, -0.5, -0.35), [0.6, 0.42, 0.25])];
  for (const dx of [-0.08, 0, 0.08]) fork.push(B(0.02, 0.02, 0.24, dx, -0.5, -1.28, [0.75, 0.76, 0.8]));
  fork.push(B(0.2, 0.025, 0.025, 0, -0.5, -1.16, [0.75, 0.76, 0.8]));
  const b = person(R, { shirt, pants: denim, boots: [0.35, 0.22, 0.12], bulk: 1.15, extra, armExtra: [[], fork] });
  return { ...b, kind: 'granjero' };
}

export function makePadre(R) { // the padre: festive robe, censer on a chain, and (of course) a little golden halo
  const robe = pickR(R, [[0.5, 0.2, 0.6], [0.15, 0.15, 0.2], [0.75, 0.15, 0.25]]), gold = [1, 0.82, 0.25];
  const extra = [
    B(0.56, 0.95, 0.4, 0, 0.98, 0, robe),                                    // robe to the ankles
    B(0.12, 1.1, 0.03, -0.12, 1.1, -0.21, gold), B(0.12, 1.1, 0.03, 0.12, 1.1, -0.21, gold), // stole
    B(0.16, 0.06, 0.03, 0, 1.62, -0.17, [1, 1, 1]),                          // collar
    painted(new THREE.TorusGeometry(0.2, 0.025, 4, 14).rotateX(Math.PI / 2).translate(0, 2.18, 0), gold),
    B(0.38, 0.06, 0.38, 0, 2.0, 0, [0.35, 0.22, 0.15]),                      // hair ring
  ];
  const censer = [painted(new THREE.CylinderGeometry(0.008, 0.008, 0.45, 3).translate(0, -0.75, -0.06), [0.7, 0.7, 0.7]),
    painted(new THREE.OctahedronGeometry(0.1, 0).translate(0, -1.0, -0.06), gold)];
  const b = person(R, { shirt: robe, pants: robe, boots: [0.15, 0.1, 0.08], extra, armExtra: [censer, []] });
  return { ...b, kind: 'padre' };
}

export const ENEMY_MAKERS = { luchador: makeLuchador, mariachi: makeMariachi, granjero: makeGranjero, padre: makePadre };

// ---- other players (and your lobby preview): the armoured hero in your colours, dressed in the look you picked
export const PLAYER_COLORS = [
  [0.1, 0.65, 0.65], [0.95, 0.35, 0.55], [1, 0.75, 0.15], [0.55, 0.4, 0.95],
  [0.4, 0.8, 0.3], [1, 0.5, 0.15], [0.3, 0.55, 1], [0.95, 0.95, 0.95],
  [0.92, 0.24, 0.28], [0.24, 0.86, 0.68], [0.85, 0.4, 0.92], [0.76, 0.86, 0.22],
];
const PONCHO = [[[.415,.077,.086], [.78,.37,.13]], [[0.1, 0.68, 0.66], [0.95, 0.95, 0.9]], [[1, 0.65, 0.1], [0.85, 0.15, 0.2]], [[0.12, 0.1, 0.12], [0.9, 0.2, 0.3]], null, [[0.95, 0.9, 0.8], [0.3, 0.2, 0.6]]];
const HAT = [[0.93, 0.8, 0.5], [0.12, 0.1, 0.12], [0.96, 0.95, 0.9], [0.8, 0.15, 0.2], [0.2, 0.55, 0.3], [0.2, 0.35, 0.8]];
const NECK = [[0.85, 0.12, 0.2], [0.2, 0.4, 0.85], [0.12, 0.1, 0.12], [0.55, 0.25, 0.75], [0.25, 0.65, 0.3], [1, 0.55, 0.1]];
const BOOT = [[0.42, 0.25, 0.13], [0.1, 0.09, 0.1], [0.72, 0.62, 0.35], [1, 0.8, 0.22]];
export const LOOK_SWATCH = { poncho: [PONCHO[0][0], [0.1, 0.68, 0.66], [1, 0.65, 0.1], [0.12, 0.1, 0.12], [0.62, 0.36, 0.95], [0.95, 0.9, 0.8]], hatColor: HAT, cuelloColor: NECK, botas: BOOT };
// A short shoulder fold overlaps the hanging panels. Rings start at the
// collar and roll over the pauldrons. The lower panels fall inside the arms.
function ponchoFold(stripes, checks, warp, sculpted) {
  const positions = [], colors = [], lifts = [[],[]];
  const segments = sculpted ? 96 : 48;
  // half width, depth, height at centre, height over arm, forward reach when raised
  const shoulder = [
    [.206,.205,1.943,1.963,0],
    [.31,.253,1.922,1.98,0],
    [.493,.276,1.862,1.993,.018],
    [.586,.291,1.823,1.935,.04],
    [.614,.297,1.808,1.902,.061],
    [.636,.303,1.771,1.846,.08],
    [.66,.318,1.687,1.718,.1],
    [.668,.328,1.643,1.631,.12],
    [.672,.333,1.626,1.604,.126],
  ];
  const skirt = [
    [.366,.245,1.803,1.823],
    [.401,.277,1.624,1.674],
    [.424,.285,1.529,1.587],
    [.428,.293,1.501,1.554],
    [.441,.306,1.303,1.387],
    [.454,.316,1.238,1.339],
    [.46,.326,1.157,1.285],
    [.47,.33,1.108,1.246],
  ];
  function vertex(row, i, col, top) {
    const [w,d,y,edge,reach] = row;
    const a = (i%segments)*2*Math.PI/segments, sin = Math.sin(a), cos = Math.cos(a);
    const u = Math.sign(sin)*Math.pow(Math.abs(sin),.82);
    const v = Math.sign(cos)*Math.pow(Math.abs(cos),.78);
    const pleat = .6*Math.cos(8*a+.36) + .4*Math.sin(13*a-.15)
      + (sculpted ? .37*Math.sin(17*a+4*y)+.21*Math.sin(22*a-6*y) : 0);
    const fold = pleat*(top ? reach*(sculpted ? .105 : .17) : (1.86-y)*.055);
    const taper = sculpted && top ? .106*reach/.126 : 0;
    const x = u*(w+fold-taper), z = v*(d+fold+(top ? .59*reach*u*u : 0));
    let height = y + (edge-y)*u*u + fold*.38;
    if (sculpted) {
      // Let the hem hang past the elbows instead of forming a shelf.
      const drop=top ? reach/.126 : (1.81-y)*.53;
      height+=drop*(.014*Math.sin(6*a+.6)+.009*Math.sin(11*a)-.086*u*u)
        -.092*Math.pow(Math.abs(u),4);
      height+=.021*Math.sin(2*a)*drop;
    }
    positions.push(x,height,z);
    colors.push(...col);
    // Pull up only the near shoulder. The neck, back and fringe stay put.
    for (let side=0;side<2;side++) {
      const arm = side ? x : -x;
      const weight = top ? reach * THREE.MathUtils.smoothstep(arm,.185,.468) : 0;
      // Gather the outside edge as the elbow moves across the chest.
      const outer = THREE.MathUtils.smoothstep(arm,.44,.67);
      lifts[side].push(-u*weight*(.16+.53*outer), weight*(1.53-.7*v-.81*outer), -weight*(.49-.46*v));
    }
  }
  for (const rows of [shoulder,skirt]) {
    const top = rows===shoulder;
    for(let j=0;j<rows.length-1;j++) for(let i=0;i<segments;i++) {
      const band = top ? [0,1,1,2,3,4,5,0][j] : j+5;
      const col = checks ? checks[(Math.floor(i*12/segments)+Math.floor(band/2))%2] : stripes[band];
      if (!checks && !top && j===3) {
        // A woven diamond in every other panel, following the pleats.
        const along = k => rows[j].map((n,b)=>n+(rows[j+1][b]-n)*k);
        const upper=along(.23), middle=along(.5), lower=along(.77);
        const tip=i%2 ? 0 : 1, outside=1-tip;
        const point=(n,row)=>vertex(row,i+n,col,false);
        const panel=(a,b,c)=>{ for(const [u,row] of (tip ? [a,b,c] : [a,c,b])) point(u,row); };
        panel([outside,rows[j]],[outside,middle],[tip,upper]);
        panel([outside,rows[j]],[tip,upper],[tip,rows[j]]);
        panel([outside,middle],[outside,rows[j+1]],[tip,lower]);
        panel([outside,rows[j+1]],[tip,rows[j+1]],[tip,lower]);
        vertex(upper,i+tip,stripes[1],false);
        if (tip) vertex(middle,i+outside,stripes[2],false);
        vertex(lower,i+tip,stripes[1],false);
        if (!tip) vertex(middle,i+outside,stripes[2],false);
      } else {
        for(const [di,dj] of [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]) vertex(rows[j+dj],i+di,col,top);
      }
    }
  }
  const cloth = new THREE.BufferGeometry();
  cloth.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  cloth.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  cloth.computeVertexNormals();
  cloth.userData.lifts = lifts;
  const fringe = [];
  for(let i=0;i<segments;i+=2) {
    const index = positions.length/3 - 6*(segments-i) + 1;
    const p=cloth.attributes.position;
    const x=p.getX(index), y=p.getY(index), z=p.getZ(index);
    for (const sign of [-1,1]) fringe.push(painted(new THREE.BoxGeometry(.009,.071,.009)
      .rotateZ(.115*sign).translate(x+sign*.006,y-.03,z),warp));
  }
  return [cloth,...fringe];
}

function fitPoncho(hero, outfit, material) {
  const geometry = mergeGeometries(outfit);
  // The fold comes first in the merged draw. Pad the rest with zero motion.
  const lifts = outfit[0].userData.lifts;
  geometry.morphTargetsRelative = true;
  geometry.morphAttributes.position = lifts.map(offsets=>{
    const data = new Float32Array(geometry.attributes.position.array.length);
    data.set(offsets);
    return new THREE.BufferAttribute(data,3);
  });
  const mesh = new THREE.Mesh(geometry,material);
  mesh.onBeforeRender = () => {
    for (let i=0;i<2;i++) mesh.morphTargetInfluences[i] =
      hero.arms[i].userData.lift ?? THREE.MathUtils.smoothstep(-hero.arms[i].rotation.x,.08,1.35);
  };
  hero.body.add(mesh);
}

// A soft, folded Santa cap over the helmet. Use the outfit mesh so the
// trim, pompom and holly inherit cloak, damage flash and the player's pose.
function santaHat(g, sculpted) {
  const fur=[1,.957,.86], felt=[.79,.009,.025], berry=[1,.025,.012];
  const y=sculpted ? 2.27 : 2.30;
  const ball=(x,h,z,r,c)=>g.push(painted(new THREE.SphereGeometry(r,9,6).translate(x,y+h,z),c));
  // Sweep the shrinking crown around the fold. Each ring tilts farther
  // towards the shoulder until the tip hangs down past the bend.
  const rings=[
    [0,0,.261,0], [0,.082,.26,.04], [.013,.168,.224,.15],
    [.041,.25,.181,.36], [.095,.313,.14,.71], [.164,.346,.107,1.19],
    [.237,.339,.08,1.92], [.297,.293,.056,2.46], [.327,.214,.027,2.94],
  ];
  const cap=new THREE.CylinderGeometry(1,1,1,24,rings.length-1,true);
  const p=cap.attributes.position;
  for(let i=0;i<p.count;i++) {
    const row=rings.length-1-Math.floor(i/25);
    const [x,h,r,a]=rings[row];
    const fold=1+.041*Math.cos(i%25*Math.PI/3+row*.21);
    const u=p.getX(i)*r*fold;
    p.setXYZ(i,x+u*Math.cos(a),y+h-u*Math.sin(a),p.getZ(i)*r*fold*1.035);
  }
  cap.computeVertexNormals();
  g.push(painted(cap,felt));
  g.push(painted(new THREE.TorusGeometry(.242,.066,10,32).rotateX(Math.PI/2).scale(1,1.13,1.03).translate(0,y,0),fur));
  for(let i=0;i<20;i++) {
    const a=i*Math.PI/10;
    ball(.251*Math.cos(a),.006*Math.sin(a*3),.256*Math.sin(a),.067,fur);
  }
  ball(.329,.182,0,.089,fur);
  for(let i=0;i<7;i++) ball(.329+.059*Math.cos(i*.898),.182+.059*Math.sin(i*.898),-.019,.039,fur);
  for(const side of [-1,1]) {
    const leaf=new THREE.SphereGeometry(1,8,5).scale(.032,.079,.018).rotateZ(.79*side);
    g.push(painted(leaf.translate(-.144-.046*side,y+.047,-.278+.022*side),[.014,.25,.063]));
  }
  for(const k of [-1,0,1]) ball(-.145+.029*k,k?.002:.031,-.29-.012*k,.022,berry);
}

// the outfit as merged geometry: poncho over the armour, a sombrero, a mustache on the visor, a bandana or serape
export function outfitGeoms(look, c, drape = false, sculpted = false, winter = false) {
  const [poncho, hat, hatC, stache, neck, neckC] = look; const g = [];
  const hc = HAT[hatC] || HAT[0], trim = hatC === 1 ? [0.85, 0.85, 0.9] : [0.85, 0.15, 0.2];
  // poncho: a wide drape over the shoulders with bands and fringe
  const pc = PONCHO[poncho];
  const bandCols = pc ? [pc[0], pc[1], pc[0], pc[1], pc[0]] : SERAPE.slice(0, 5);
  const warp = [.041,.027,.023], cotton = [.82,.69,.45];
  const stripes = poncho === 5 ? bandCols : [
    warp,bandCols[0],bandCols[1],cotton,warp,bandCols[2],
    poncho === 0 ? [.025,.16,.083] : bandCols[3],cotton,bandCols[4],warp,bandCols[1],warp,
  ];
  if (drape) {
    g.push(...ponchoFold(stripes,poncho===5 ? pc : null,warp,sculpted));
  } else for (let i = 0; i < 5; i++) {
    const y = 1.86 - i * 0.12, w = 0.96 + i * 0.02;
    if (poncho === 5) { for (let k = 0; k < 6; k++) g.push(B(w / 6, 0.12, 0.6, -w / 2 + w / 12 + k * w / 6, y, 0, (k + i) % 2 ? pc[0] : pc[1])); }
    else g.push(B(w, 0.12, 0.58, 0, y, 0, bandCols[i]));
  }
  if (!drape) for (let i=0;i<10;i++) for (const side of [-1,1]) {
    g.push(B(.016,.08,.016,-.45+i*.1,1.278,side*.27,bandCols[i%5]));
  }
  if (sculpted && neck!==1) g.push(painted(new THREE.TorusGeometry(.215,.026,10,48).rotateX(Math.PI/2).translate(0,1.917,0),warp));
  else if(!sculpted) g.push(B(.414,.062,.464,0,1.929,0,warp)); // neck hole edge
  // Fitted piping follows the armour instead of cutting through the visor.
  function cord(points, radius, color) {
    const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    g.push(painted(new THREE.TubeGeometry(path, points.length * 3, radius, 7), color));
  }
  function band(y, radius, thickness, color) {
    g.push(painted(new THREE.TorusGeometry(radius, thickness, 8, 36).rotateX(Math.PI/2).translate(0,y,0),color));
  }
  // sombrero (plus Wave 5 / 10 / 15 milestone crowns & masks)
  if (winter) santaHat(g,sculpted);
  else if (hat === 0) { // charro: wide brim with a rolled edge, tall crown, trim
    const brimStart=g.length;
    // Turned straw brim, bound rim and a low rounded crown.
    const lathe = (points,col) => g.push(painted(new THREE.LatheGeometry(
      points.map(([r,y])=>new THREE.Vector2(r,y)),32),col));
    lathe([[0,2.305],[.38,2.31],[.547,2.351],[.554,2.407],[.53,2.395],[.38,2.339],[.21,2.336],[.20,2.438],[.166,2.525],[.104,2.57],[0,2.592]],hc);
    const braid = [.074,.034,.018];
    lathe([[.548,2.346],[.557,2.358],[.56,2.398],[.552,2.414],[.537,2.413],[.53,2.398]],braid);
    lathe([[.558,2.362],[.561,2.395]],hc);
    lathe([[.213,2.335],[.212,2.38]],trim);
    for(let i=0;i<40;i++){
      const stitch=new THREE.BoxGeometry(.045,.01,.009).rotateZ(i%2 ? .7 : -.7)
        .translate(0,2.38,.56).rotateY(i*Math.PI/20);
      g.push(painted(stitch,braid));
    }
    if (sculpted) {
      // A bound inner band seats the crown on the dome of the helmet.
      lathe([[.158,2.275],[.198,2.287],[.205,2.322],[.173,2.331]],braid);
      for (const piece of g.slice(brimStart)) {
        const p=piece.attributes.position;
        for(let i=0;i<p.count;i++){
          const x=p.getX(i),z=p.getZ(i);
          p.setY(i,p.getY(i)-.043+.133*x*x+.026*z+.018*x);
        }
        piece.computeVertexNormals();
      }
    }
  } else if (hat === 1) { // ranchero: medium brim, pinched crown
    g.push(painted(new THREE.CylinderGeometry(0.42, 0.44, 0.04, 14).translate(0, 2.33, 0), hc));
    g.push(B(0.36, 0.22, 0.34, 0, 2.45, 0, hc)); g.push(B(0.06, 0.06, 0.36, 0, 2.56, 0, hc.map((v) => v * 0.8)));
    g.push(B(0.38, 0.04, 0.36, 0, 2.38, 0, trim));
  } else if (hat === 2) { // sombrerón: enormous brim, cone crown, pompoms
    g.push(painted(new THREE.CylinderGeometry(0.86, 0.88, 0.05, 18).translate(0, 2.34, 0), hc));
    g.push(painted(new THREE.ConeGeometry(0.26, 0.5, 10).translate(0, 2.6, 0), hc));
    for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; g.push(painted(new THREE.SphereGeometry(0.035, 4, 3).translate(Math.cos(a) * 0.86, 2.3, Math.sin(a) * 0.86), BRIGHT[i % BRIGHT.length])); }
  } else if (hat === 4) { // lucha mask crest + angled eye wings (Wave 5 unlock)
    band(2.235,.219,.029,hc);
    cord([[0,2.2,-.258],[0,2.32,-.146],[0,2.362,.01],[0,2.31,.148],[0,2.23,.204]],.035,hc);
    for (const side of [-1,1]) {
      const wing = [[0,2.17,-.28],[.1,2.22,-.252],[.203,2.25,-.165],
        [.23,2.17,-.09],[.196,2.08,-.163],[.118,2.048,-.235]];
      const arc = wing.map(([x,y,z])=>[side*x,y,z]);
      cord(arc,.031,hc);
      cord(arc.map(([x,y,z])=>[x*1.08,y,z-.026]),.009,trim);
      g.push(painted(new THREE.ConeGeometry(.056,.19,8).rotateZ(-side*.65).translate(side*.241,2.315,-.128),hc));
    }
  } else if (hat === 5) { // La Doña's flower crown
    band(2.29,.211,.036,hc);
    for (let i=0;i<10;i++) {
      const a = i*Math.PI/5, x=Math.sin(a), z=Math.cos(a);
      for (let j=0;j<5;j++) {
        const b=j*2*Math.PI/5;
        const petal = new THREE.SphereGeometry(.039,7,5).scale(1,1,.55).rotateY(a);
        petal.translate(.244*x+.041*z*Math.cos(b),2.332+.041*Math.sin(b),.244*z-.041*x*Math.cos(b));
        g.push(painted(petal,i%2 ? hc : BRIGHT[i%BRIGHT.length]));
      }
      g.push(painted(new THREE.SphereGeometry(.029,7,5).translate(.264*x,2.332,.264*z),[1,.55,.042]));
    }
  } else if (hat === 6) { // El Toro
    band(2.253,.222,.044,hc);
    band(2.291,.209,.012,trim);
    for (const side of [-1,1]) {
      const horn=new THREE.CatmullRomCurve3([[.192,2.253,0],[.34,2.273,-.008],[.468,2.36,-.05],[.51,2.532,-.136]]
        .map(([x,y,z])=>new THREE.Vector3(side*x,y,z)));
      const tube=new THREE.TubeGeometry(horn,16,.079,10);
      const p=tube.attributes.position;
      for(let i=0;i<=16;i++) {
        const center=horn.getPointAt(i/16);
        for(let j=0;j<=10;j++){
          const k=i*11+j;
          const v=new THREE.Vector3().fromBufferAttribute(p,k).lerp(center,(i/16)**1.4);
          p.setXYZ(k,v.x,v.y,v.z);
        }
      }
      tube.computeVertexNormals();
      g.push(painted(tube,[.95,.83,.6]));
      g.push(painted(new THREE.CylinderGeometry(.083,.083,.06,16).rotateZ(Math.PI/2).translate(side*.256,2.257,0),hc));
    }
  } else { // bare helmet with a dyed racing stripe
    cord([[0,2.217,-.233],[0,2.314,-.119],[0,2.323,.092],[0,2.21,.204]],.026,hc);
  }
  // Stay above the scarf roll and follow the curve of the chin guard.
  const ink=[.045,.019,.011];
  for (const side of [-1,1]) {
    const line = (points,r,color=ink) => cord(points.map(([x,y,z])=>[side*x,y,z]),r,color);
    if (stache===0) line([[0,2.006,-.276],[.055,2.012,-.276],[.128,1.992,-.25],[.16,2.008,-.231],[.15,2.04,-.22]],.019);
    if (stache===1) line([[0,2.015,-.277],[.088,2.011,-.272],[.112,1.983,-.265],[.124,1.922,-.29]],.022);
    if (stache===2) line([[0,2.009,-.273],[.055,2.004,-.27],[.112,2.008,-.243]],.009);
    if (stache===4) {
      for(let k=0;k<4;k++) {
        const tooth=new THREE.BoxGeometry(.027,.054-.005*k,.019).rotateY(-side*.12*k);
        g.push(painted(tooth.translate(side*(k+.5)*.032,1.999+.004*k,-.275+.0028*k*k),[.97,.96,.92]));
      }
      g.push(painted(new THREE.SphereGeometry(.024,8,5).translate(side*.146,2.041,-.218),[1,.52,.02]));
    }
  }
  // around the neck
  const nc = NECK[neckC] || NECK[0];
  if (neck===0) band(1.927,.225,.021,nc);
  if(sculpted && neck===1) {
    // Roll the collar around the helmet seal, then fan out a separate
    // triangular bib. Its side seams lie on top of the moving mantle.
    const collar=new THREE.TorusGeometry(.223,.043,12,56).rotateX(Math.PI/2);
    collar.scale(1,.77,1.08).translate(0,1.94,0);
    g.push(painted(collar,nc));
    const rows=[];
    for(let j=0;j<=16;j++) {
      const t=j/16;
      const row=[];
      for(let i=-12;i<=12;i++){
        const u=i/12;
        const x=u*(.178-.174*t)+.017*t;
        const y=1.943-.257*t+.015*u*(1-t)+.007*Math.cos(6*u)*t;
        const z=-.268-.101*(1-Math.exp(-3.5*t))+.043*u*u*(1-t)
          +.007*Math.cos(8*u+t*4)*(1-t);
        row.push([x,y,z]);
      }
      rows.push(row);
    }
    const xyz=[];
    for(let j=0;j<16;j++) for(let i=0;i<24;i++){
      for(const p of [rows[j][i],rows[j][i+1],rows[j+1][i],rows[j+1][i],rows[j][i+1],rows[j+1][i+1]]) xyz.push(...p);
    }
    const scarf=new THREE.BufferGeometry();
    scarf.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
    scarf.computeVertexNormals();
    g.push(painted(scarf,nc));
    const binding=nc.map(c=>c*.51);
    for(const index of [0,24]){
      const seam=rows.map(row=>new THREE.Vector3(...row[index]));
      g.push(painted(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(seam),16,.005,6),binding));
    }
  } else if (neck === 1) { g.push(painted(new THREE.ConeGeometry(0.22, 0.26, 3).rotateX(Math.PI).rotateY(Math.PI / 6).scale(1, 1, 0.35).translate(0, 1.76, -0.3), nc)); g.push(B(0.46, 0.06, 0.46, 0, 1.93, 0, nc)); }
  else if (neck === 2) {
    band(1.925,.229,.035,nc);
    // Woven sash curves over the shoulder, chest and lower hem.
    for (let i=-4;i<=4;i++) {
      const x=.019*i;
      cord([[.275+x,1.894,-.079],[.26+x,1.822,-.262],[.16+x,1.693,-.376],
        [-.064+x,1.49,-.393],[-.29+x,1.254,-.353],[-.333+x,1.093,-.342]],
        .014,Math.abs(i)===3 ? [.94,.68,.28] : Math.abs(i)===4 ? warp : nc);
    }
  }
  return g;
}
export function makePlayerModel(colorIdx, name, look = [0, 0, 0, 0, 1, 0, 0], cast, detailed = true, winter = false) {
  const c = PLAYER_COLORS[colorIdx % PLAYER_COLORS.length];
  const armor = [.65,.68,.62].map((v, i) => v * .92 + c[i] * .08), armor2 = armor.map((v) => v * 0.75), under = [0.2, 0.18, 0.2], gold = [1, 0.78, 0.25];
  const boot = BOOT[look[6]] || BOOT[0];
  if (cast?.player) {
    const straps = look[6] === 2 ? [.35, .28, .12] : boot;
    const hero = rig(cast.player, [armor, c, boot, straps], 'player');
    grounded(hero.root, 0.52);
    const cloth = mat();
    const outfit = outfitGeoms(look,c,true,cast.player.sculpted,winter);
    if (!detailed) hero.lod(true);
    fitPoncho(hero, outfit, cloth);
    hero.mesh.material.addEventListener('dispose', () => cloth.dispose());
    hero.mats.push(cloth);
    return equip(hero, name, c,cast.player.weaponKit);
  }
  const g = [
    B(0.6, 0.34, 0.34, 0, 1.2, 0, under), B(0.72, 0.55, 0.42, 0, 1.6, 0, armor), B(0.5, 0.18, 0.06, 0, 1.68, -0.23, c),
    B(0.42, 0.4, 0.44, 0, 2.08, 0, armor), B(0.36, 0.14, 0.05, 0, 2.08, -0.22, gold),
    ...outfitGeoms(look,c,false,false,winter),
  ];
  const m = mat();
  const root = grounded(new THREE.Group(), 0.52); const body = new THREE.Group(); root.add(body);
  body.add(new THREE.Mesh(mergeGeometries(g), m));
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const lg = [B(0.22, 0.48, 0.24, 0, -0.24, 0, under), B(0.24, 0.4, 0.28, 0, -0.64, 0, boot), B(0.25, 0.08, 0.34, 0, -0.93, -0.03, boot.map((v) => v * 0.7))];
    if (look[6] === 2) for (let k = 0; k < 3; k++) lg.push(B(0.25, 0.04, 0.29, 0, -0.5 - k * 0.12, 0, [0.35, 0.28, 0.12]));
    const l = limb(lg, s * 0.16, 0.98, 0, m); body.add(l); legs.push(l);
    const ag = [B(0.3, 0.2, 0.45, 0, 0.0, 0, armor2), B(0.17, 0.5, 0.17, 0, -0.3, 0, under), B(0.2, 0.22, 0.2, 0, -0.6, 0, armor)];
    const a = limb(ag, s * 0.48, 1.86, 0, m); body.add(a); arms.push(a);
  }
  return equip({ root, body, legs, arms, mats: [m] }, name, c);
}

// Keep the grip in the palm as the forearm lifts. The hand has a half
// turn in the bind pose, so pitch is applied after its yaw correction.
export function poseWeapon(hero, pitch) {
  const { gunMount, arms, elbows } = hero;
  if (!elbows?.[1]) return;
  const angle = arms[1].rotation.x + elbows[1].rotation.x + pitch;
  gunMount.rotation.set(angle,Math.PI,0,'YXZ');
  gunMount.position.set(0,.091,.066).applyQuaternion(gunMount.quaternion);
  gunMount.position.y -= .626 + elbows[1].position.y;
  gunMount.position.z += .137;
}

function equip(hero, name, c,kit) {
  const { root, arms } = hero;
  const gunMount = new THREE.Group();
  gunMount.position.set(0, -0.58, -0.16);
  if (hero.mesh) {
    // Cancel the wrist's bind rotation for objects carried in that hand.
    gunMount.position.z *= -1;
    gunMount.rotation.y = Math.PI;
  }
  const wrist=hero.elbows?.[1] || arms[1];
  if (wrist !== arms[1]) gunMount.position.sub(wrist.position);
  wrist.add(gunMount);
  gunMount.add(makeThirdPersonGun('rifle',kit));
  let tag = null;
  if (name) { tag = makeNameTag(name, c); tag.position.set(0, 2.95, 0); root.add(tag); }
  const equipped = { ...hero, tag, gunMount };
  poseWeapon(equipped,-.38);
  return equipped;
}
export function makeNameTag(name, c = [1, 1, 1]) {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 48; const x = cv.getContext('2d');
  x.font = 'bold 30px VT323, monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
  const w = Math.min(250, x.measureText(name).width + 24);
  x.fillStyle = 'rgba(20,8,24,0.6)'; x.fillRect(128 - w / 2, 6, w, 36);
  x.fillStyle = `rgb(${c.map((v) => Math.round(v * 255)).join(',')})`; x.fillRect(128 - w / 2, 38, w, 4);
  x.fillStyle = '#fff'; x.fillText(name, 128, 24);
  const tex = new THREE.CanvasTexture(cv);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  sp.scale.set(1.6, 0.3, 1); sp.renderOrder = 5;
  return sp;
}

// a musical note, the mariachis' ammunition
export function makeNote() {
  return new THREE.Mesh(mergeGeometries([painted(new THREE.SphereGeometry(0.12, 6, 4).scale(1.2, 0.9, 0.6), [1, 0.3, 0.75]),
    B(0.03, 0.34, 0.03, 0.12, 0.17, 0, [1, 0.3, 0.75]), B(0.14, 0.05, 0.03, 0.18, 0.32, 0, [1, 0.3, 0.75])]), new THREE.MeshBasicMaterial({ vertexColors: true }));
}
// what the horde throws at you: 0 a mariachi's note, 1 a granjero's pitchfork, 2 the padre's censer on its chain,
// 3 a chupacabra's spit. Each one is about the size of the thing it came from.
export function makeEnemyShot(kind) {
  if (kind === 1) return new THREE.Mesh(mergeGeometries([ // the pitchfork, thrown handle first
    painted(new THREE.CylinderGeometry(0.03, 0.03, 0.86, 5).rotateX(Math.PI / 2).translate(0, 0, 0.12), [0.6, 0.42, 0.25]),
    B(0.05, 0.05, 0.07, 0, 0, -0.33, [0.75, 0.76, 0.8]),
    B(0.17, 0.025, 0.025, 0, 0, -0.38, [0.75, 0.76, 0.8]),
    B(0.02, 0.02, 0.26, -0.07, 0, -0.48, [0.75, 0.76, 0.8]),
    B(0.02, 0.02, 0.26, 0, 0, -0.48, [0.75, 0.76, 0.8]),
    B(0.02, 0.02, 0.26, 0.07, 0, -0.48, [0.75, 0.76, 0.8])]), mat());
  if (kind === 2) return new THREE.Mesh(mergeGeometries([ // the swinging censer: a gold ball, its chain going up
    painted(new THREE.OctahedronGeometry(0.12, 0), [1, 0.82, 0.25]),
    painted(new THREE.TorusGeometry(0.085, 0.02, 4, 10).rotateX(Math.PI / 2), [1, 0.82, 0.25]),
    painted(new THREE.CylinderGeometry(0.012, 0.012, 0.5, 3).translate(0, 0.33, 0), [0.7, 0.7, 0.7])]), mat());
  if (kind === 3) return new THREE.Mesh(mergeGeometries([ // the spit: dark, thin and already stinking
    painted(new THREE.SphereGeometry(0.1, 6, 5).scale(1.15, 0.9, 1), [0.18, 0.07, 0.09]),
    painted(new THREE.SphereGeometry(0.045, 5, 4).translate(0.08, 0.05, 0.02), [0.28, 0.09, 0.11]),
    painted(new THREE.SphereGeometry(0.035, 5, 4).translate(-0.06, 0.06, -0.03), [0.28, 0.09, 0.11])]), mat());
  return makeNote();
}

// Serape stripes, top to bottom.
const SERAPE = [[0.85, 0.12, 0.2], [1, 0.55, 0.1], [1, 0.85, 0.2], [0.1, 0.6, 0.55], [0.3, 0.2, 0.6], [0.95, 0.35, 0.55], [1, 0.85, 0.2], [0.85, 0.12, 0.2]];

// A gun shape from the open model packs (baked by scripts/el-halo-guns.mjs), in our colours: `len` long with its muzzle
// at `at`. `wide` fattens a slim model so it reads in the hand. `colors` maps the pack's material names to ours.
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer;
function gunModel(id, at, len, wide, colors, onlyGroups = null) {
  const d = GUN_MESHES[id], q = new Int16Array(bytes(d.v)), pos = new Float32Array(q.length), k = [len * wide / GUN_Q, len / GUN_Q, len / GUN_Q];
  for (let i = 0; i < q.length; i++) pos[i] = q[i] * k[i % 3] + at[i % 3];
  const fullIdx = new Uint16Array(bytes(d.i));
  let idx = fullIdx, slices = d.m;
  if (onlyGroups) {
    const keep = []; let off = 0; slices = [];
    for (const [name, n] of d.m) {
      const cnt = n * 3;
      if (onlyGroups.includes(name)) { for (let j = 0; j < cnt; j++) keep.push(fullIdx[off + j]); slices.push([name, n]); }
      off += cnt;
    }
    idx = new Uint16Array(keep);
  }
  const src = new THREE.BufferGeometry(); src.setAttribute('position', new THREE.BufferAttribute(pos, 3)); src.setIndex(new THREE.BufferAttribute(idx, 1));
  const g = toCreasedNormals(src, 0.7), col = new Float32Array(g.attributes.position.count * 3); let v = 0; // round barrels shade round, hard edges stay hard
  for (const [name, n] of slices) for (let j = 0; j < n * 3; j++) col.set(colors[name], v++ * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// Enamel, brushed grain and a cool reflection along glancing edges. Keep the grain
// in object space so it stays painted on through every pose. Only the close-up
// view pays for this finish, and all the moving pieces share a single shader.
function enamel(shader, shield, shelter) {
  shader.uniforms.localLight = shelter;
  shader.uniforms.shieldPulse = shield;
  const varying = 'varying vec3 vPaint;\n';
  shader.vertexShader = varying + shader.vertexShader.replace('#include <begin_vertex>', `
    #include <begin_vertex>
    vPaint = position;
  `);
  shader.fragmentShader = 'uniform vec2 shieldPulse; uniform vec4 localLight;\n' + varying + shader.fragmentShader.replace('#include <opaque_fragment>', `
    #ifdef ULTRA_ALLOY
    float edge = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
    if (vColor.b > .4 && vColor.g < .12 && vColor.r > .42) outgoingLight += vColor.rgb * (.4 + .65*edge);
    if (vColor.r < .04 && min(vColor.g, vColor.b) > .48) outgoingLight += vec3(.04,.8,1.);
    #else
    vec3 p = fract(floor(vPaint * vec3(1300., 1300., 255.)) * .1031);
    p += dot(p, p.yzx + 33.33);
    float grain = fract((p.x + p.y) * p.z) - .5;
    float edge = 1. - clamp(dot(normal, normalize(vViewPosition)), 0., 1.);
    vec3 sky = mix(vec3(.07,.035,.025), vec3(.31,.60,.85), smoothstep(-.3,.65,normal.y));
    outgoingLight *= (.58 + .42 * vColor.rgb) * (1. + grain * .18);
    // A broad sky reflection with a narrow highlight at the horizon.
    vec3 reflected = reflect(-normalize(vViewPosition), normal);
    float gloss = .14 + .6 * max(vColor.b - vColor.g, 0.) + edge*edge*.33;
    float horizon = 1. - smoothstep(.0,.19,abs(reflected.y-.18));
    float gleam = smoothstep(.21, .85, reflected.y);
    vec3 light = mix(localLight.rgb * vec3(.32,.62,.92), vec3(1.), localLight.a);
    outgoingLight += light * localLight.a * (sky * edge * edge * .56 + gloss *
      (vec3(.29,.42,.62) * gleam + vec3(.66,.54,.39) * horizon));
    if (vColor.b > .4 && vColor.g < .12 && vColor.r > .42)
      outgoingLight += vColor.rgb * (.4 + .65*edge);
    if (vColor.r < .04 && min(vColor.g, vColor.b) > .48) outgoingLight += vec3(.04,.8,1.);
    #ifdef WORN_ENAMEL
      // Anisotropic tooling lines and irregular patches of exposed alloy.
      vec2 plate = vec2(vPaint.z, vPaint.y + vPaint.x*.63);
      vec2 cell = floor(plate * vec2(37.,920.));
      vec3 h = fract(cell.xyx * vec3(.1031,.103,.0973));
      h += dot(h,h.yzx+33.33);
      float scratch = smoothstep(.944,.999,fract((h.x+h.y)*h.z));
      float bevel = smoothstep(.19,.84,edge);
      float rubbed = scratch*(.12+.34*bevel) + .21*bevel*smoothstep(.22,.49,grain);
      float line = sin(plate.y*1900.);
      outgoingLight *= .83+.088*grain+.032*line;
      #ifdef SCALE_MAIL
      rubbed *= .22;
      #endif
      outgoingLight = mix(outgoingLight,light*vec3(.91,.82,.71)*(.63+gleam),rubbed);
      outgoingLight += light * vec3(.11,.17,.23)*pow(max(0.,reflected.y),12.);
    #endif
    #endif
    // Inspection lights and acid ampoules retain their colour in shade.
    if (vColor.r > .95 && vColor.g > .46 && vColor.g < .50 && vColor.b < .07) outgoingLight += vec3(.53,.19,.018);
    if (vColor.g > .99 && vColor.b < .2 && vColor.r < .41) outgoingLight += vec3(.28,.9,.06);
    #ifdef SCALE_MAIL
    // Small glazed cells on blue and violet carapaces. Fade the pattern
    // before the distant end of the barrel can shimmer as the gun moves.
    vec2 st = vec2(vPaint.z, vPaint.y + .72 * abs(vPaint.x)) * 148.;
    vec2 tile = vec2(1., 1.732);
    vec2 a = mod(st,tile)-tile*.5, b = mod(st+tile*.5,tile)-tile*.5;
    vec2 cellUV = abs(dot(a,a)<dot(b,b) ? a : b);
    float hex = max(cellUV.x,dot(cellUV,vec2(.5,.866)));
    float fade = 1.-smoothstep(.12,.42,length(fwidth(st)));
    float enamelMask = max(smoothstep(.045,.125,vColor.b-vColor.g)*step(vColor.r,.38),
      smoothstep(.23,.39,vColor.r-vColor.b)*step(.18,vColor.g));
    float seam = smoothstep(.38,.49,hex);
    outgoingLight += enamelMask*fade*((.16+.29*edge)*seam*vColor.rgb - .09*outgoingLight);
    #endif
    // Shield contact catches the edges. A full recharge sends one line of
    // light away from the visor, continuous across the hands and the casing.
    float sweep = 1. - smoothstep(.0, .075, abs(vViewPosition.z - shieldPulse.y));
    float ripple = .5+.5*cos(72.*length(vViewPosition.xy-vec2(-.21,.12))-shieldPulse.x*16.);
    outgoingLight += vec3(.04,.74,.9) * (shieldPulse.x * (edge*edge + ripple*.46) + sweep * (.16 + edge*.42));
    #include <opaque_fragment>
  `);
}

// Fold the optional Blender ornament into the existing body draw. World copies
// stay light, and the original view is intact if the library arrives late.
export function fitSunCrest(vm, sol) {
  const body = vm.rifle.children[0], crest = sol.near.toNonIndexed();
  const { color } = crest.attributes;
  const paint = new Float32Array(color.count * 3);
  for (let i = 0; i < paint.length; i++) paint[i] = color.array[i] / 255 * (i % 3 === 2 ? .32 : .26);
  crest.scale(.76,.88,.8).translate(0,.018,.014);
  crest.setAttribute('color', new THREE.BufferAttribute(paint, 3));
  const original = body.geometry;
  body.geometry = mergeGeometries([original, crest]);
  original.dispose();
  crest.dispose();
}

// First-person weapons, built pointing down -Z, sitting lower right of the camera. Several take their shape from open
// models (above); the two alien guns, the machete, launcher, hammer and jeep gun are sculptural canyon hardware.
// Each weapon group keeps `children[0]` as its pure main body mesh, with articulated moving sub-parts and sculpted
// gauntlets attached as child nodes in `out.parts[id]`.
export function makeViewModels({ display = false, detailed = false, ultra = false } = {}) {
  const dark = [0.22, 0.2, 0.22], teal = [0.1, 0.68, 0.66], gold = [1, 0.78, 0.25], glove = [0.52, 0.28, 0.18], palm = [0.36, 0.2, 0.13];
  const steel = [0.62, 0.64, 0.7], violet = [0.48, 0.22, 0.82], lime = [0.55, 1, 0.35], pink = [1, 0.35, 0.75], olive = [0.4, 0.42, 0.25], red = [0.85, 0.15, 0.2], wood = [0.5, 0.3, 0.16], iron = [0.11, 0.11, 0.13];
  const cyl = (r0, r1, h, seg, x, y, z, c, rot = 'x') => { const g = new THREE.CylinderGeometry(r1, r0, h, Math.max(seg, 12)); if (rot === 'x') g.rotateX(Math.PI / 2); else if (rot === 'z') g.rotateZ(Math.PI / 2); return painted(g.translate(x, y, z), c); };
  const cone = (r, h, seg, x, y, z, c, rot = 'x', dir = 1) => { const g = new THREE.ConeGeometry(r, h, Math.max(seg, 6)); if (rot === 'x') g.rotateX(dir * Math.PI / 2); else if (rot === 'z') g.rotateZ(dir * Math.PI / 2); return painted(g.translate(x, y, z), c); };
  const B = (w, h, d, x, y, z, c, rx = 0, ry = 0, rz = 0) => { const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(w, h, d) * 0.26); if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); return painted(g.translate(x, y, z), c); };
  const orb = (rx, ry, rz, x, y, z, c) => painted(new THREE.SphereGeometry(1, 18, 12).scale(rx, ry, rz).translate(x, y, z), c);
  const ring = (r, t, x, y, z, c) => painted(new THREE.TorusGeometry(r, t, 5, 16).translate(x, y, z), c);

  const m = new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 68, specular: 0x766c62 });
  const shield = { value: new THREE.Vector2(0, -1) };
  const shelter = { value: new THREE.Vector4(1,1,1,1) };
  if (ultra) m.defines = { ULTRA_ALLOY: 1 };
  else if (detailed) m.defines = { WORN_ENAMEL: 1 };
  if (!display) m.onBeforeCompile = shader => enamel(shader, shield, shelter);
  const glowMat = (color, opacity = 0.95) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, fog: false });
  const shellGeom = (scale = 1) => mergeGeometries([
    cyl(0.015 * scale, 0.015 * scale, 0.056 * scale, 10, 0, 0, 0, red),
    cyl(0.0165 * scale, 0.0165 * scale, 0.018 * scale, 10, 0, 0, 0.032 * scale, gold),
    cyl(0.0175 * scale, 0.0175 * scale, 0.006 * scale, 10, 0, 0, 0.042 * scale, gold),
  ]);
  const meshPart = (geoms, pos = [0, 0, 0], rot = [0, 0, 0], extra = {}) => {
    const p = Array.isArray(geoms) ? new THREE.Mesh(mergeGeometries(geoms), m) : geoms;
    p.position.set(...pos); p.rotation.set(...rot);
    p.userData = { home: { x: pos[0], y: pos[1], z: pos[2], rx: rot[0], ry: rot[1], rz: rot[2] }, ...extra };
    return p;
  };
  const groupPart = (pos = [0, 0, 0], rot = [0, 0, 0], extra = {}) => {
    const g = new THREE.Group();
    g.position.set(...pos); g.rotation.set(...rot);
    g.userData = { home: { x: pos[0], y: pos[1], z: pos[2], rx: rot[0], ry: rot[1], rz: rot[2] }, ...extra };
    return g;
  };

  // Sculpted armored gauntlet + serape cuff forearm (`side = 1` right trigger hand, `-1` left support/reload hand).
  // Across all poses only the two mirrored gloves need vertex buffers.
  const gauntlets = new Map();
  function gloveMesh({hand,sleeve}) {
    const gloveMesh=new THREE.Mesh(hand,m);
    if (!sleeve) return gloveMesh;
    const arm=new THREE.Mesh(sleeve,m);
    arm.position.z=.062;
    gloveMesh.add(arm);
    return gloveMesh;
  }
  const cuffs = [];
  let currentCloth;
  function wearPoncho(index) {
    if (index===currentCloth) return;
    currentCloth=index;
    const palette=PONCHO[index] || SERAPE;
    for(const {color,start,end,band} of cuffs) {
      const dye=palette[band%palette.length];
      for(let i=start;i<end;i++) color.setXYZ(i,...dye);
      color.needsUpdate=true;
    }
  }
  const makeGauntlet = s => {
    if (gauntlets.has(s)) return gloveMesh(gauntlets.get(s));
    // Two shared blend shapes. The off hand spreads to release a magazine,
    // while the trigger finger curls independently of the other three.
    // Flat glove details and a rigid cuff keep the lightweight tier in one draw.
    const panel=detailed || ultra ? B : (w,h,d,x,y,z,color,rx=0,ry=0)=>
      painted(new THREE.BoxGeometry(w,h,d).rotateX(rx).rotateY(ry).translate(x,y,z),color);
    const digits=new Map(), bands=new Map();
    function finger(piece,i) { digits.set(piece,i); return piece; }
    function braid(piece,i) { bands.set(piece,i); return piece; }
    const articulated=detailed || ultra;
    const gs = articulated ? [] : [
      panel(0.078, 0.058, 0.115, 0, 0, 0, palm),                                      // palm core
      panel(0.084, 0.022, 0.1, 0, 0.032, 0.004, teal),                                // dorsal armor plate
      panel(0.072, 0.014, 0.046, 0, 0.041, -0.022, gold),                             // knuckle guard plate
      // Individually curled digits and four inlaid knuckles share the glove draw.
      ...Array.from({length:4}, (_,i) => {
        const x = s * (i - 1.5) * .019, z = -.069 + .003 * Math.abs(i-1);
        return [
          finger(panel(.017,.033,.043,x,-.009,z,glove,-.32),i),
          finger(panel(.016,.024,.029,x,-.03,z+.008,palm,.52),i),
          finger(panel(.015,.012,.029,x,.024,-.059,i===0 ? gold : teal),i),
        ];
      }).flat(),
      panel(0.03, 0.032, 0.064, -s * 0.046, 0.014, -0.026, glove, 0.18, s * 0.3),     // wrapped thumb
      panel(0.068, 0.056, 0.04, 0, -0.002, 0.068, iron),                              // wrist joint
    ];
    const arm = [
      ...(detailed || ultra ? [orb(.038,.033,.034,0,0,.067,iron)] : []),
      painted(new THREE.CylinderGeometry(.039, .047, .096, 8).scale(1,1,.83)
        .rotateX(Math.PI/2).translate(s*.008,-.006,.122), olive),                    // tapered bracer
      ...Array.from({length:8},(_,i)=>braid(panel(.098+i*.001,.076+i*.001,.012,
        s*.01,-.006,.171+i*.01,SERAPE[i]),[0,1,0,0,1,1,0,1][i])),
      panel(.109,.084,.016,s*.012,-.006,.252,iron),
      panel(.103,.078,.23,s*.015,-.01,.37,dark),
    ];
    if (detailed || ultra) {
      // Ribbed fabric between the wrist bearing and the hard forearm shell.
      arm.push(cyl(.04,.044,.012,16,s*.004,-.004,.092,iron),
        cyl(.044,.046,.009,16,s*.006,-.005,.151,iron));
      for (const side of [-1,1]) {
        arm.push(B(.011,.042,.051,s*.007+side*.037,-.006,.123,iron),
          B(.005,.025,.043,s*.007+side*.043,-.005,.123,steel),
          braid(B(.006,.008,.034,s*.007+side*.046,-.005,.123,teal),0));
      }
    }
    if (ultra) for(let j=0;j<5;j++) arm.push(B(.045,.012,.012,s*.008,.034,.088+j*.015,iron,-.11));
    const sleeve=articulated ? mergeGeometries(arm).translate(0,0,-.062) : null;
    const geometry=articulated ? fieldGlove(s,B,orb) : mergeGeometries([...gs,...arm]);
    let first=articulated ? 0 : geometry.attributes.position.count-arm.reduce((n,g)=>n+g.attributes.position.count,0);
    for(const piece of arm) {
      const end=first+piece.attributes.position.count;
      if(bands.has(piece)) cuffs.push({color:(sleeve || geometry).attributes.color,start:first,end,band:bands.get(piece)});
      first=end;
    }
    if (articulated) {
      gauntlets.set(s,{hand:geometry,sleeve});
      return gloveMesh(gauntlets.get(s));
    }
    const {position}=geometry.attributes;
    const open=new Float32Array(position.count*3), trigger=new Float32Array(open.length);
    let start=0;
    for(const piece of gs) {
      const end=start+piece.attributes.position.count;
      if(digits.has(piece)) {
        const index=digits.get(piece);
        for(let i=start;i<end;i++) {
          const y=position.getY(i), z=position.getZ(i)+.043;
          const flex=(target,angle,spread)=>{
            target[3*i]=spread;
            target[3*i+1]=y*(Math.cos(angle)-1)-z*Math.sin(angle);
            target[3*i+2]=z*(Math.cos(angle)-1)+y*Math.sin(angle);
          };
          flex(open,.88-index*.075,s*(index-1.5)*.006);
          if(index===0) flex(trigger,-.42,0);
        }
      }
      start=end;
    }
    geometry.morphTargetsRelative=true;
    geometry.morphAttributes.position=[open,trigger].map(data=>new THREE.BufferAttribute(data,3));
    gauntlets.set(s,{hand:geometry,sleeve});
    return gloveMesh(gauntlets.get(s));
  };
  const handPart = (side, [x, y, z], rot = [0, 0, 0], hidden = false) => {
    const g = groupPart([x, y, z], rot, { isHand: true });
    g.userData.home.hidden = !!hidden;
    g.add(makeGauntlet(side));
    g.visible = !hidden;
    return g;
  };

  const muzzle = {
    rifle: [0, 0.01, -0.52], pistol: [0, 0.02, -0.24], rayo: [0, .02, -.315], chispas: [0, 0.005, -0.29],
    revolver: [0, 0.038, -0.44], cuates: [0.142, 0.012, -0.38], chata: [0, 0.04, -0.355],
    agujas: [0, 0.006, -0.30], clavadora: [0, 0.02, -0.46], plasma: [0, 0.008, -0.309], carabina: [0, 0.022, -0.59],
    rafaga: [0, 0.01, -0.5], escopeta: [0, 0.02, -0.72], escopetita: [0, 0, -0.20],
    aguijon: [0, 0.02, -0.60], trabuco: [0, 0.028, -0.48], lanzallamas: [0, 0.02, -0.64], haz: [0, 0.016, -0.48],
    francotirador: [0, 0.01, -0.88], machete: [0, 0.02, -0.7], acido: [0, 0.032, -0.55], arpon: [0, 0.028, -0.96],
    laser: [0, 0.02, -0.6], cohetes: [-0.068, 0.03, -0.616], martillo: [0, 0, -0.72], torreta: [0, 0.02, -0.84],
  };

  const arsenal = arsenalArms(painted, cyl, cone, detailed || ultra, display);
  const G = {
    ...canyonArms(painted, cyl, detailed),
    ...arsenal.bodies,
    rayo: [
      B(.064, .17, .081, 0, -.089, .082, iron, .27),
      B(.074, .022, .09, 0, -.165, .104, gold, .27),
      orb(.083, .076, .156, 0, .02, -.012, teal),
      ring(.076, .009, 0, .02, -.017, gold),
      cyl(.032, .032, .18, 16, 0, .02, -.221, lime),
      ...[0, 1, 2, 3].map(i => ring(.068 - i*.008, .009, 0, .02, -.162 - i*.039, gold)),
      cyl(.044, .038, .027, 16, 0, .02, -.296, iron),
      orb(.026, .026, .016, 0, .02, -.299, lime),
      ...[-1, 1].map(s => B(.013, .07, .146, s*.059, .065, .045, violet, -.33)),
    ],
    agujas: [ // AGUJAS: faceted alien carbine carapace
      orb(0.076, 0.058, 0.17, 0, 0, -0.01, [0.34, 0.18, 0.46]),
      orb(0.052, 0.038, 0.125, 0, -0.046, -0.09, [0.24, 0.12, 0.34]),
      B(0.095, 0.026, 0.16, 0, 0.026, -0.02, [0.44, 0.22, 0.58]),
      cyl(0.028, 0.036, 0.12, 14, 0, 0.006, -0.24, pink),
      ring(0.044, 0.01, 0, 0.006, -0.18, pink), ring(0.038, 0.009, 0, 0.006, -0.24, teal),
      B(0.06, 0.145, 0.075, 0, -0.115, 0.085, [0.24, 0.13, 0.35], 0.28),
      B(0.068, 0.02, 0.082, 0, -0.175, 0.108, pink, 0.28),
    ],
    escopetita: [ // LA ESCOPETITA: clean oiled-walnut stock & steel frame (barrels pivot separately below)
      B(.051, .052, .217, 0, -.003, .154, iron),
      B(.053, .018, .062, 0, .012, .125, [1, .24, .02]),
      gunModel('escopetita', muzzle.escopetita, 0.6, 1.2, { Wood: wood, Metal: steel, Black: iron }, ['Wood', 'Metal', 'Black']),
    ],
    machete: [ // MACHETE DE ENERGÍA: contoured hilt & gold D-guard projector
      cyl(0.022, 0.025, 0.22, 12, 0, -0.02, 0.09, wood),
      ...[0, 1, 2, 3].map((i) => ring(0.026, 0.006, 0, -0.02, 0.02 + i * 0.045, [0.22, 0.13, 0.08])),
      B(0.048, 0.052, 0.048, 0, -0.02, 0.21, gold),                               // pommel
      B(0.11, 0.056, 0.042, 0, -0.015, -0.035, gold),                             // crossguard
      B(0.032, 0.036, 0.18, 0, -0.078, 0.07, gold),                               // knuckle bow
      B(0.024, 0.068, 0.026, 0, -0.05, 0.16, gold),
      B(0.042, 0.046, 0.11, 0, 0.01, -0.09, dark),                                // plasma projector throat
      B(0.02, 0.022, 0.14, 0.026, 0.015, -0.11, teal), B(0.02, 0.022, 0.14, -0.026, 0.015, -0.11, teal),
    ],
    martillo: [ // MARTILLO DE GRAVEDAD: iron-shod oak haft & bronze collars
      cyl(0.028, 0.032, 0.94, 12, 0, -0.05, -0.08, wood),
      ...[0, 1, 2, 3, 4].map((i) => ring(0.034, 0.008, 0, -0.05, 0.04 + i * 0.055, [0.22, 0.13, 0.08])),
      cyl(0.04, 0.04, 0.08, 12, 0, -0.05, -0.44, gold),                           // head collar
      cyl(0.038, 0.038, 0.07, 12, 0, -0.05, 0.36, steel),                         // pommel ferrule
      cone(0.034, 0.12, 8, 0, -0.05, 0.45, steel, 'x', -1),                       // spike pommel
    ],
    torreta: [ // Split jacket leaves the rotating cluster and sight line open.
      B(.22,.17,.48,0,0,.02,olive), B(.24,.046,.42,0,.105,.02,dark),
      B(.077,.059,.4,0,.126,.024,iron), B(.046,.018,.28,0,.158,.029,steel),
      ...[-1,1].flatMap(s => [
        B(.1,.2,.047,s*.152,.042,-.22,olive,0,-s*.29),
        B(.011,.196,.054,s*.192,.042,-.208,gold,0,-s*.29),
        B(.022,.057,.044,s*.037,.167,-.123,iron),
        B(.011,.01,.013,s*.037,.188,-.1,teal),
        cyl(.021,.022,.14,8,s*.126,.012,.27,wood,'y'),
        ...[-1,1].map(k=>B(.058,.023,.087,s*.117,.012+k*.068,.248,steel)),
        ...[0,1,2].map(i=>cyl(.009,.009,.018,6,s*.146,.002+i*.045,-.195,steel)),
      ]),
      B(.26,.035,.035,0,-.03,.27,dark), B(.05,.052,.04,0,.02,.27,red),
    ],
  };

  inlay(G, painted);
  if (ultra) receivers(G,{B,cyl,ring});
  const home = {
    rifle: [0.17, -0.17, -0.42, 0.6], pistol: [0.16, -0.15, -0.36, 0.75], rayo: [.16, -.155, -.35, .78], chispas: [0.16, -0.15, -0.36, 0.76],
    revolver: [0.16, -0.15, -0.36, 0.72], cuates: [0, -0.146, -0.392, 0.76], chata: [0.165, -0.14, -0.355, 0.77],
    agujas: [0.17, -0.16, -0.38, 0.7], clavadora: [0.17, -0.16, -0.38, 0.64], plasma: [0.175, -0.179, -0.392, 0.68], carabina: [0.165, -0.144, -0.385, 0.68],
    rafaga: [0.18, -0.183, -0.425, 0.58], escopeta: [0.17, -0.17, -0.38, 0.6], escopetita: [0.17, -0.15, -0.34, 0.75],
    aguijon: [0.17, -0.16, -0.4, 0.6], trabuco: [0.17, -0.17, -0.39, 0.62], lanzallamas: [0.18, -0.19, -0.4, 0.6], haz: [0.17, -0.16, -0.39, 0.68],
    francotirador: [0.16, -0.16, -0.395, 0.55], machete: [0.2, -0.2, -0.34, 0.7], acido: [0.192, -0.208, -0.49, 0.57], arpon: [0.17, -0.17, -0.4, 0.58],
    laser: [0.194, -0.192, -0.4, 0.55], cohetes: [0.18, -0.2, -0.36, 0.6], martillo: [0.44, -0.27, -0.41, 0.61], torreta: [0, -0.22, -0.5, 0.7],
  };

  const out = { wearPoncho, shield, shelter, flash: null, flashMat: null, glow: null, slashArc: null, slashMat: null, throwRig: null, muzzle: {}, home: {}, guns: {}, parts: {}, casings: null };

  // Build articulated sub-parts & gauntlets for every weapon
  const addPart = (id, name, node) => { node.name=name; out.guns[id].add(node); (out.parts[id] ||= {})[name] = node; };
  const ceramic = display ? null : m.clone();
  if (ceramic) {
    ceramic.defines = { ...m.defines, SCALE_MAIL: 1 };
    ceramic.onBeforeCompile = m.onBeforeCompile;
    ceramic.customProgramCacheKey = () => 'elhalo-ceramic';
  }
  for (const [id, gs] of Object.entries(G)) {
    const o = new THREE.Group();
    const action = arsenal.actions[id];
    if (action && !action.origin) gs.push(...action.pieces);
    o.add(new THREE.Mesh(mergeGeometries(gs), ceramic && ['carabina','aguijon','plasma','chispas','acido'].includes(id) ? ceramic : m));
    o.visible = false;
    out.guns[id] = o;
    out.muzzle[id] = new THREE.Vector3(...muzzle[id]);
    out.home[id] = new THREE.Vector3(home[id][0], home[id][1], home[id][2]);
    o.scale.setScalar(home[id][3]);
  }

  for (const [id, { pieces, origin, pose }] of Object.entries(arsenal.actions)) {
    let target = out.guns[id].children[0];
    if (origin) {
      target = meshPart(pieces, origin);
      target.geometry.translate(-origin[0], -origin[1], -origin[2]);
      addPart(id, 'action', target);
    }
    const parts = out.parts[id] ||= {};
    parts.updateAction = (fraction, reload, kick) => pose(target, fraction, reload, kick);
  }

  if (!display) addPart('arpon','spear',meshPart(arsenal.spear));
  if (ultra) out.rounds = roundCounter(out.guns.rifle);

  // ---- Guns: moving parts (pump & bolt from baked pack + slide/mag/handle/barrels/latch/cell/fins/shell)
  addPart('escopeta', 'pump', meshPart([
    cyl(.046,.046,.295,12,0,-.046,-.35,dark),
    ...Array.from({length:11},(_,i)=>cyl(.053,.053,.016,12,0,-.046,-.48+i*.026,[.025,.028,.03])),
  ]));
  addPart('escopeta', 'shell', meshPart([shellGeom(1.35)], [0, -0.14, 0.02], [0.2, 0, 0], { reloadOnly: true }));
  out.parts.escopeta.shell.visible = false;

  addPart('francotirador','bolt',meshPart([
    cyl(.014,.014,.164,12,0,.028,.047,iron),
    cyl(.009,.009,.065,10,-.032,.028,.098,steel,'z'),
    cyl(.017,.017,.032,10,-.076,.028,.098,iron,'z'),
    cyl(.012,.012,.006,10,-.094,.028,.098,gold,'z'),
  ]));
  // Stamped spines, inspection ports and a brass witness mark on the
  // exposed rear of the magazine. These merge into the moving part.
  function magazineBack(depth,angle,width) {
    const face=(w,h,x,y,z,color)=>painted(new THREE.BoxGeometry(w,h,.005).translate(x,y,z).rotateX(angle),color);
    const z=depth/2;
    return [
      face(width*.77,.104,0,0,z,iron),
      ...[-1,1].map(side=>face(.004,.111,side*width*.38,0,z+.003,steel)),
      ...[0,1,2,3].map(i=>face(.012,.008,0,.036-i*.023,z+.004,i===2 ? gold : [.021,.024,.027])),
    ];
  }
  addPart('francotirador', 'mag', meshPart([...magazineBack(.14,.08,.06), B(0.06, 0.14, 0.14, 0, 0, 0, iron, 0.08), B(0.066, 0.025, 0.148, 0, -0.068, 0.005, olive, 0.08)], [0, -0.15, -0.04]));

  addPart('pistol', 'slide', meshPart([
    ...(ultra ? slideTrim(B,cyl) : []),
    B(.072,.044,.34,0,0,0,[.107,.123,.15]),
    B(.018,.02,.026,0,.025,-.145,[.025,.71,.63]),
    ...[-1,1].flatMap(s=>[
      B(.02,.022,.032,s*.02,.026,.135,dark),
      B(.008,.007,.003,s*.02,.029,.151,gold),
      ...Array.from({length:ultra ? 0 : 3},(_,i)=>B(.007,.029,.009,s*.035,0,.075+i*.018,dark,-.4)),
    ]),
  ], [0, 0.036, 0.01]));
  addPart('pistol', 'mag', meshPart([...magazineBack(.064,.25,.046), B(0.046, 0.14, 0.064, 0, 0, 0, dark, 0.25), B(0.056, 0.022, 0.072, 0, -0.065, 0.018, gold, 0.25)], [0, -0.11, 0.165]));

  addPart('rifle', 'mag', meshPart([...magazineBack(.11,-.16,.06), B(0.06, 0.16, 0.11, 0, 0, 0, dark, -0.16), B(0.064, 0.025, 0.114, 0, -0.075, -0.01, iron, -0.16)], [0, -0.124, 0.267]));
  addPart('rifle', 'handle', meshPart([B(0.05, 0.026, 0.028, 0, 0, 0, steel), cyl(0.012, 0.012, 0.045, 8, -0.028, 0, 0, dark, 'z')], [-0.064, 0.036, -0.17]));

  addPart('rafaga', 'mag', meshPart([...magazineBack(.105,-.14,.054), B(0.054, 0.15, 0.105, 0, 0, 0, dark, -0.14), B(0.058, 0.025, 0.11, 0, -0.07, -0.01, iron, -0.14)], [0, -0.122, 0.36]));
  addPart('rafaga', 'handle', meshPart([B(0.048, 0.024, 0.026, 0, 0, 0, steel), cyl(0.012, 0.012, 0.042, 8, -0.026, 0, 0, iron, 'z')], [-0.056, 0.036, -0.10]));

  addPart('escopetita', 'latch', meshPart([B(0.022, 0.016, 0.068, 0, 0, 0, steel), B(0.04, 0.012, 0.022, 0, 0.006, 0.028, steel)], [0, 0.028, 0.075]));
  const dbBarrels = groupPart([0, -0.024, 0.055]);
  dbBarrels.add(new THREE.Mesh(mergeGeometries([
    gunModel('escopetita', [0, 0.024, -0.375], 0.6, 1.2, { DarkMetal: dark, DarkWood: [0.38, 0.22, 0.11] }, ['DarkMetal', 'DarkWood']).scale(1, 1, .68),
    cyl(0.0035, 0.0035, 0.009, 8, 0, 0.05, -0.245, gold, 'y'),
    ...[-1, 1].map(s => ring(.017, .003, s*.018, .024, -.253, [1, .24, .02])),
  ]), m));
  addPart('escopetita', 'barrels', dbBarrels);
  const dbShell = meshPart([
    cyl(0.013, 0.013, 0.062, 10, -0.017, 0, 0, red), cyl(0.015, 0.015, 0.015, 10, -0.017, 0, 0.032, gold),
    cyl(0.013, 0.013, 0.062, 10, 0.017, 0, 0, red), cyl(0.015, 0.015, 0.015, 10, 0.017, 0, 0.032, gold),
  ], [0, 0.032, 0.095], [0, 0, 0], { reloadOnly: true });
  dbBarrels.add(dbShell);
  out.parts.escopetita.shell = dbShell;
  dbShell.visible = false;

  addPart('laser', 'cell', meshPart([cyl(0.042, 0.042, 0.18, 12, 0, 0, 0, red), cyl(0.046, 0.046, 0.03, 12, 0, 0, 0.075, iron), cyl(0.046, 0.046, 0.03, 12, 0, 0, -0.075, iron)], [-0.04, -0.067, -0.058]));
  const lFins = groupPart([0, 0.02, -0.38]);
  const lFinL = meshPart([B(0.022, 0.052, 0.139, 0, 0, 0, iron), B(0.026, 0.011, 0.126, -0.004, 0.015, 0, red)], [-0.078, 0, 0]);
  const lFinR = meshPart([B(0.022, 0.052, 0.139, 0, 0, 0, iron), B(0.026, 0.011, 0.126, 0.004, 0.015, 0, red)], [0.078, 0, 0]);
  lFins.add(lFinL, lFinR); lFins.userData.left = lFinL; lFins.userData.right = lFinR;
  addPart('laser', 'fins', lFins);
  const laserCore = new THREE.Mesh(new THREE.SphereGeometry(0.038, 14, 10), glowMat(0xff3a4a, 0.92));
  laserCore.position.set(0, 0.02, -0.605);
  laserCore.userData = { home: { x: 0, y: 0.02, z: -0.605, rx: 0, ry: 0, rz: 0 } };
  addPart('laser', 'core', laserCore);

  // ---- 6 sculpted procedural weapons: moving sub-parts & glowing unlit cores
  for (const name of ['upper','lower']) {
    const jaw = meshPart(arsenal[name], [0,.005,-.206]);
    jaw.geometry.translate(0,-.005,.206);
    jaw.material = ceramic || m;
    addPart('chispas',name,jaw);
  }
  addPart('rayo', 'cell', meshPart([
    cyl(.046, .046, .093, 16, 0, 0, 0, iron),
    ring(.046, .008, 0, 0, .027, gold),
    orb(.039, .039, .018, 0, 0, .045, lime),
  ], [0, .02, .122]));
  addPart('chispas', 'cell', meshPart([
    cyl(.017,.017,.092,12,0,0,0,iron),cyl(.018,.018,.022,12,0,0,.028,lime),
  ],[0,.049,-.122]));
  const sparkArc = new THREE.Mesh(new THREE.OctahedronGeometry(1).scale(.005,.022,.005),glowMat(0x7dff5a));
  sparkArc.position.set(0,.005,-.283);
  addPart('chispas','arc',sparkArc);

  addPart('agujas', 'cell', meshPart([cyl(0.03, 0.03, 0.14, 12, 0, 0, 0, [0.22, 0.1, 0.32]), cyl(0.022, 0.022, 0.12, 10, 0, 0, 0, pink)], [0, -0.06, -0.08]));
  const needleCluster = groupPart([0, 0.052, -0.02]);
  const needleMeshes = [];
  const needleMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false });
  const needleGeo = new THREE.ConeGeometry(0.013, 0.125, 5); needleGeo.translate(0, 0.062, 0);
  // Bright crystalline tips over deep pink facets on the crown.
  const crystal = needleGeo.attributes.position, candy = new Float32Array(crystal.count * 3);
  for (let i = 0; i < crystal.count; i++) {
    const k = crystal.getY(i) / .125, face = crystal.getX(i) / .013;
    candy.set([1, .025 + .89*k, .38 + .2*face + .52*k], 3*i);
  }
  needleGeo.setAttribute('color', new THREE.BufferAttribute(candy, 3));
  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 4), col = i % 4, sd = row ? 1 : -1;
    const nd = new THREE.Mesh(needleGeo, needleMat);
    const nx = sd * (0.028 + (col % 2) * 0.008), ny = -Math.abs(col - 1.5) * 0.006, nz = -0.10 + col * 0.065;
    nd.position.set(nx, ny, nz); nd.rotation.set(-0.22, 0, -sd * 0.34);
    nd.userData = { homeY: ny, i };
    needleCluster.add(nd); needleMeshes.push(nd);
  }
  needleCluster.userData.needles = needleMeshes;
  addPart('agujas', 'crystals', needleCluster);

  // The edge bends up into a single luminous plume. Give both sides real
  // facets and keep the bright vein attached during the existing swing.
  const bladeG = [];
  const arc = [[-.01,.003,.025],[-.16,.014,.065],[-.38,.045,.086],[-.5,.09,.096],[-.585,.141,.071],[-.646,.231,0]];
  for (let i=1; i<arc.length; i++) {
    const [az,ay,aw] = arc[i-1], [bz,by,bw] = arc[i];
    for (const s of [-1,1]) {
      const a = [s*.018,ay,az], b = [bw ? s*.018 : 0,by,bz];
      for (const side of [-1,1]) {
        const edgeA = [0,ay+side*aw,az], edgeB = [0,by+side*bw,bz];
        const tri = [a,b,edgeA, edgeA,b,edgeB];
        if (side*s < 0) tri.reverse();
        const g = new THREE.BufferGeometry();
        g.setAttribute('position',new THREE.Float32BufferAttribute(tri.flat(),3));
        g.computeVertexNormals();
        const face = painted(g,side===1 ? [.044,.24,.84] : [.018,.059,.36]);
        for (let v=0; v<tri.length; v++) {
          if (tri[v][0] === 0) face.attributes.color.setXYZ(v,.57,1,1);
        }
        bladeG.push(face);
      }
    }
  }
  // Keep the electrical filaments attached to the blade throughout the swing.
  const plasma = new THREE.MeshBasicMaterial({vertexColors:true, toneMapped:false});
  plasma.onBeforeCompile = sh => {
    sh.vertexShader = 'varying vec2 arcPos;\n'+sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\narcPos=position.zy;');
    sh.fragmentShader = 'varying vec2 arcPos;\n'+sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float t=-arcPos.x;
      float y=arcPos.y-t*t*.29;
      float ripple=.004*sin(193.*t)+.002*sin(392.*t);
      float vein=abs(y-.021*sin(45.*t)-ripple);
      float fork=abs(fract(8.*t+y*2.8+ripple*13.)-.5)*.12;
      float d=min(vein,fork+max(.0,-y));
      diffuseColor.rgb+=vec3(.44,.85,1.)*(.48*exp(-d*390.)+.13*exp(-d*85.));
    `);
  };
  const blade = new THREE.Mesh(mergeGeometries(bladeG),plasma);
  addPart('machete', 'blade', meshPart(blade, [0, 0, -0.08]));
  const macheteCore = new THREE.Mesh(new THREE.OctahedronGeometry(.027), glowMat(0xc6ffff));
  macheteCore.position.set(0,.034,-.178);
  addPart('machete', 'core', macheteCore);

  addPart('cohetes', 'mag', meshPart([
    cyl(0.062, 0.062, 0.44, 12, -0.098, 0, 0, olive), cyl(0.062, 0.062, 0.44, 12, 0.098, 0, 0, olive),
    B(0.27, 0.06, 0.08, 0, 0, 0.18, [1, 0.65, 0.1]),
    cone(0.045, 0.11, 8, -0.098, 0, -0.26, steel, 'x', -1), cone(0.045, 0.11, 8, 0.098, 0, -0.26, steel, 'x', -1),
  ], [0.03, 0.03, -0.18]));
  addPart('cohetes', 'handle', meshPart([
    B(.069,.023,.164,0,.044,0,[.055,.064,.075]),
    B(.065,.053,.031,0,.015,-.07,iron,-.29),
    B(.065,.053,.031,0,.015,.07,iron,.29),
    B(.071,.024,.012,0,.044,.037,[.56,.25,.032]),
  ], [0.03, 0.145, -0.06]));

  // The slam sweeps through the YZ plane. Turn the two end plates into
  // that arc, with the mask on the left cheek and its horns along the haft.
  const mHead = groupPart([0, -0.05, -0.6], [-Math.PI / 2, -Math.PI / 2, 0]);
  mHead.add(new THREE.Mesh(mergeGeometries([
    B(0.38, 0.24, 0.24, 0, 0, 0, [.18,.09,.28]),
    B(0.4, 0.06, 0.26, 0, 0.115, 0, dark),
    B(0.06, 0.25, 0.26, -0.18, 0, 0, dark), B(0.06, 0.25, 0.26, 0.18, 0, 0, dark), // strike plates
    B(0.18, 0.12, 0.26, 0, 0, 0, gold),                                              // bronze crest frame
    // A little storm god, with gold ear discs and amethyst brows.
    B(.161,.158,.038,0,.013,.142,[.084,.053,.142]),
    ...[-1,1].flatMap(s => [
      B(.087,.026,.026,s*.051,.073,.165,gold,0,0,s*.35),
      B(.059,.029,.013,s*.045,.042,.166,[.74,.054,.96],0,0,s*.32),
      cyl(.049,.049,.035,8,s*.139,.019,.127,gold),
      cyl(.035,.032,.015,8,s*.139,.019,.148,[.45,.063,.92]),
      B(.03,.19,.027,s*.192,.007,.137,[.48,.083,.911]),
      B(.018,.196,.279,s*.216,.004,0,gold),
      ...[-1,0,1].map(i=>B(.016,.052,.048,s*.226,0,.075*i,[.48,.083,.91],.6)),
      cone(.052,.117,6,s*.105,.18,.014,gold,'y',1),
    ]),
    ...[-1,0,1].map(i=>B(.021,.037,.021,i*.033,-.056,.163,gold)),
  ]), m));
  addPart('martillo', 'head', mHead);
  const mCore = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.072, 0.255, 14).rotateZ(Math.PI / 2), glowMat(0xa65eff));
  mHead.add(mCore);
  out.parts.martillo.core = mCore;

  const tBarrel = groupPart([0,.02,-.22]);
  const cluster = new THREE.Mesh(rotaryBarrels(painted),m);
  cluster.scale.setScalar(.62);
  tBarrel.add(cluster);
  addPart('torreta', 'barrel', tBarrel);
  addPart('torreta', 'belt', meshPart([
    B(.13,.18,.19,-.219,-.018,.04,olive), B(.14,.03,.2,-.219,.069,.04,iron),
    ...Array.from({length:7},(_,i) => {
      const x = -.252+i*.024, y = .096+.03*Math.sin(i*.49);
      return [cyl(.01,.01,.084,8,x,y,.063,gold),cyl(.011,.011,.014,8,x,y,.06,dark),
        cyl(.004,.01,.023,8,x,y,.012,wood)];
    }).flat(),
  ]));

  // Attach articulated gauntlets onto every weapon
  const HAND_POSE = {
    rifle: { r: [0.02, -0.115, 0.08], l: [-0.024, -0.101, -0.28] },
    pistol: { r: [0.01, -0.115, 0.18], l: [-0.02, -0.34, 0.18, [0, 0, 0], true] },
    rayo: { r: [.01, -.08, .12], l: [-.02, -.34, .12, [0, 0, 0], true] },
    chispas: { r: [0.01, -0.039, 0.11], l: [-0.02, -0.34, 0.12, [0, 0, 0], true] },
    revolver: { r: [0.01, -0.11, 0.14], l: [-0.02, -0.34, 0.14, [0, 0, 0], true] },
    cuates: { r: [0.14, -0.1, 0.08], l: [-0.14, -0.1, 0.08] },
    chata: { r: [0.01, -0.06, 0.084], l: [-0.02, -0.34, 0.12, [0, 0, 0], true] },
    agujas: { r: [0.01, -0.125, 0.10], l: [-0.02, -0.34, 0.12, [0, 0, 0], true] },
    clavadora: { r: [0.01, -0.115, 0.12], l: [-0.03, -0.1, -0.22] },
    plasma: { r: [0.01, -0.004, -0.082], l: [-0.02, -0.34, 0.12, [0, 0, 0], true] },
    carabina: { r: [0.012, -0.032, 0.08], l: [-0.025, -0.07, -0.22] },
    rafaga: { r: [0.02, -0.115, 0.11], l: [-0.024, -0.101, -0.27] },
    escopeta: { r: [0.02, -0.085, 0.24], l: [-0.02, -0.085, -0.35] },
    escopetita: { r: [0.01, -0.085, 0.21], l: [-0.02, -0.34, 0.18, [0, 0, 0], true] },
    aguijon: { r: [0.015, -0.11, 0.14], l: [-0.025, -0.1, -0.3] },
    trabuco: { r: [0.012, -0.11, 0.11], l: [-0.02, -0.068, -0.295] },
    lanzallamas: { r: [0.02, -0.125, 0.15], l: [-0.03, -0.12, -0.18] },
    haz: { r: [0.015, -0.11, 0.12], l: [-0.025, -0.095, -0.18] },
    francotirador: { r: [0.02, -0.105, 0.22], l: [-0.03, -0.085, -0.16] },
    machete: { r: [0, -0.035, 0.10], l: [-0.03, -0.34, 0.14, [0, 0, 0], true] },
    acido: { r: [0.012, -0.084, 0.003], l: [-0.048, -0.077, -0.18] },
    arpon: { r: [0.02, -0.115, 0.12], l: [-0.03, -0.1, -0.28] },
    laser: { r: [0.02, -0.155, -0.02], l: [-0.04, -0.115, -0.32] },
    cohetes: { r: [0.03, -0.14, 0.07], l: [-0.05, -0.11, -0.28] },
    martillo: { r: [0.01, -0.075, 0.17], l: [-0.015, -0.065, -0.12] },
    torreta: { r: [0.13, -0.055, 0.25], l: [-0.13, -0.055, 0.25] },
  };
  for (const [id, hp] of Object.entries(HAND_POSE)) {
    const wrap=(detailed || ultra) && !['martillo','machete','torreta'].includes(id);
    const grip=wrap ? [hp.r[0]+.027,hp.r[1],hp.r[2]+.016] : hp.r;
    addPart(id, 'rightHand', handPart(1, grip, [0, 0, wrap ? -1.45 : 0], false));
    addPart(id, 'leftHand', handPart(-1, hp.l.slice(0, 3), hp.l[3] || [0, 0, 0], !!hp.l[4]));
  }

  // Thin tapered sparks leave the edge of the barrel and the tracer visible.
  const fm = new THREE.MeshBasicMaterial({ color: 0xffd060, transparent: true, opacity: .62, depthWrite: false, blending: THREE.AdditiveBlending });
  const flash = new THREE.Group();
  const flame = new THREE.ConeGeometry(.034, .17, 7).rotateX(-Math.PI / 2).translate(0, 0, -.085);
  const core = new THREE.OctahedronGeometry(.025).scale(1, 1, 1.7);
  const sparks = (detailed ? [.129,.058,.092,.07,.041] : [.095,.061,.079]).map((length,i) =>
    new THREE.OctahedronGeometry(1).scale(length,.008,.008).rotateZ(i*Math.PI/(detailed ? 5 : 3)));
  flash.add(new THREE.Mesh(mergeGeometries([flame.toNonIndexed(), core, ...sparks]), fm));
  flash.visible = false; out.flash = flash; out.flashMat = fm;
  out.glow = new THREE.PointLight(0xffd060, 0, 1.8, 1.4);

  // First-person melee crescent ribbon (visible briefly at strike peak on slash/slam/bash)
  const slashGeo = new THREE.RingGeometry(0.32, 0.56, 20, 1, -0.45, Math.PI * 1.15);
  const slashMat = new THREE.MeshBasicMaterial({ color: 0x88faff, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
  const slashArc = new THREE.Mesh(slashGeo, slashMat);
  slashArc.visible = false;
  out.slashArc = slashArc; out.slashMat = slashMat;

  // Off-hand grenade throw rig (left gauntlet holding toggleable piñata or pegajosa)
  const throwRig = new THREE.Group();
  const throwHand = makeGauntlet(-1); throwHand.position.set(0, -0.04, 0.05); throwRig.add(throwHand);
  const throwFrag = makePinata(BRIGHT[0]); throwFrag.scale.setScalar(0.62); throwFrag.position.set(0.02, 0.04, -0.08); throwRig.add(throwFrag);
  const throwSticky = makeSticky(); throwSticky.scale.setScalar(0.65); throwSticky.position.set(0.02, 0.04, -0.08); throwSticky.visible = false; throwRig.add(throwSticky);
  throwRig.visible = false; throwRig.userData = { frag: throwFrag, sticky: throwSticky };
  out.throwRig = throwRig;

  // spent brass and shotgun shells: thrown from the port, gone in half a second
  const brassGeo = detailed ? mergeGeometries([
    cyl(.007,.007,.042,12,0,0,0,[.84,.46,.09],'z'),
    cyl(.008,.008,.003,12,0,0,.021,gold,'z'),
    cyl(.003,.003,.002,12,0,0,.023,steel,'z'),
    cyl(.005,.005,.002,12,0,0,-.021,iron,'z'),
  ]) : B(0.014, 0.014, 0.042, 0, 0, 0, [0.95, 0.74, 0.28]), shellGeo = shellGeom(1.3);
  const spent = (geo, n) => Array.from({ length: n }, () => { const c = new THREE.Mesh(geo, m); c.visible = false; return c; });
  out.casings = { brass: spent(brassGeo, 6), shell: spent(shellGeo, 2) };
  // back-compat names
  out.rifle = out.guns.rifle; out.pistol = out.guns.pistol;
  out.wearPoncho(0);
  return out;
}
// one gun as a world object (on the truck, ground, or in third-person hands): hands & transient reload props stripped
let displayKit = null; // built once; displays share its geometry (never dispose a display's geometry)
function cloneCleanGun(id,kit) {
  if (!displayKit) displayKit = makeViewModels({ display: true });
  const src = displayKit.guns[id] || displayKit.guns.rifle, g = src.clone(true);
  // Share just the sculpted receiver and slide. A world pickup must never
  // inherit camera-space recoil, lights or the live magazine display.
  if (kit && ['rifle','rafaga','pistol'].includes(id)) {
    g.children[0].geometry=kit.guns[id].children[0].geometry;
    if(id==='pistol') {
      const slide=src.children.indexOf(displayKit.parts.pistol.slide);
      g.children[slide].geometry=kit.parts.pistol.slide.geometry;
    }
  }
  const drop = [];
  g.traverse((c) => { if (c.userData?.isHand || c.userData?.reloadOnly) drop.push(c); });
  for (const c of drop) c.parent?.remove(c);
  g.visible = true; g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
  return g;
}
export function makeWeaponDisplay(id,kit) {
  const g = cloneCleanGun(id,kit);
  g.scale.setScalar(2.2);
  const o = new THREE.Group(); o.add(g); o.userData.shared = true; return o;
}
const TP_CFG = {
  rifle: [0.88, [0, 0.02, -0.14]], pistol: [0.95, [0, 0.04, -0.18]], rayo: [1, [0, .03, -.12]], chispas: [1.0, [0, 0.03, -0.12]],
  revolver: [0.92, [0, 0.03, -0.16]], cuates: [0.82, [0, 0.02, -0.12]], chata: [0.92, [0, 0.03, -0.12]],
  agujas: [0.95, [0, 0.03, -0.12]], clavadora: [0.86, [0, 0.02, -0.14]], plasma: [0.92, [0, 0.03, -0.12]], carabina: [0.84, [0, 0.02, -0.16]],
  rafaga: [0.8, [0, 0.02, -0.16]], escopeta: [0.82, [0, 0.01, -0.18]], escopetita: [0.95, [0, 0.03, -0.16]],
  aguijon: [0.82, [0, 0.02, -0.16]], trabuco: [0.86, [0, 0.02, -0.14]], lanzallamas: [0.82, [0, 0.02, -0.12]], haz: [0.86, [0, 0.02, -0.14]],
  francotirador: [0.76, [0, 0.02, -0.18]], machete: [0.95, [0, 0.02, -0.12]], acido: [0.75, [0.02, 0.06, -0.08]], arpon: [0.76, [0, 0.02, -0.18]],
  laser: [0.78, [0, 0.02, -0.12]], cohetes: [0.82, [0.02, 0.08, -0.05]], martillo: [0.92, [0, 0.04, -0.18]], torreta: [0.8, [0, 0.02, -0.12]],
};
export function makeThirdPersonGun(id = 'rifle',kit) {
  const g = cloneCleanGun(id,kit);
  const [sc, [x, y, z]] = TP_CFG[id] || TP_CFG.rifle;
  g.scale.setScalar(sc); g.position.set(x, y, z);
  const o = new THREE.Group(); o.add(g); o.userData.shared = true;
  o.userData.muzzle = (displayKit.muzzle[id] || displayKit.muzzle.rifle).clone().multiplyScalar(sc).add(g.position);
  return o;
}

// The hands and the world use different lenses. Match the screen position of
// the animated barrel, keeping its view-space depth in the world camera.
export function viewMuzzle(gun, tip, hands, camera) {
  camera.updateWorldMatrix(true, false);
  if (!gun) return camera.localToWorld(new THREE.Vector3(0, 0, -0.5)); // scoped
  hands.updateWorldMatrix(true, false);
  const p = gun.localToWorld(tip.clone()).applyMatrix4(hands.matrixWorldInverse);
  const depth = Math.max(camera.near + 0.01, -p.z);
  p.applyMatrix4(hands.projectionMatrix);
  p.z = 0;
  p.applyMatrix4(camera.projectionMatrixInverse);
  return p.multiplyScalar(-depth / p.z).applyMatrix4(camera.matrixWorld);
}

export function makePinata(color) { // the grenade: a little star piñata with points
  const g = [painted(new THREE.OctahedronGeometry(0.12, 0), color)];
  const dirs = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  dirs.forEach(([x, y, z], i) => { const c = new THREE.ConeGeometry(0.04, 0.14, 4); c.translate(0, 0.14, 0); c.rotateX(Math.PI / 2); c.lookAt(new THREE.Vector3(x, y, z)); g.push(painted(c, BRIGHT[i % BRIGHT.length])); });
  return new THREE.Mesh(mergeGeometries(g), mat());
}

export function makePickup(kind, w) {
  const glowRing = (hex) => {
    const r = new THREE.Mesh(
      new THREE.RingGeometry(0.32, 0.44, 22).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.46, side: THREE.DoubleSide, depthWrite: false }),
    );
    r.position.y = 0.02;
    return r;
  };
  if (kind === 'ammo') {
    const g = new THREE.Group();
    const mCase = new THREE.Mesh(mergeGeometries([
      B(0.52, 0.24, 0.32, 0, 0.14, 0, [0.16, 0.42, 0.36]),
      B(0.54, 0.07, 0.34, 0, 0.28, 0, [0.22, 0.56, 0.5]),
      B(0.54, 0.025, 0.34, 0, 0.23, 0, [1, 0.78, 0.18]),
      B(0.08, 0.06, 0.35, -0.18, 0.24, 0, [0.75, 0.78, 0.82]),
      B(0.08, 0.06, 0.35, 0.18, 0.24, 0, [0.75, 0.78, 0.82]),
      B(0.18, 0.04, 0.06, 0, 0.34, 0, [0.25, 0.28, 0.32]),
      ...[-0.12, -0.04, 0.04, 0.12].map((x) => painted(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 8).translate(x, 0.33, 0.11), [0.96, 0.76, 0.24])),
    ]), mat());
    g.add(mCase, glowRing(0xffc83a));
    return g;
  }
  if (kind === 'health') {
    const g = new THREE.Group();
    const pack = new THREE.Mesh(mergeGeometries([
      B(0.46, 0.18, 0.34, 0, 0.12, 0, [0.96, 0.96, 0.98]),
      B(0.48, 0.04, 0.36, 0, 0.05, 0, [0.85, 0.22, 0.3]),
      B(0.24, 0.035, 0.075, 0, 0.22, 0, [0.95, 0.15, 0.24]),
      B(0.075, 0.035, 0.24, 0, 0.22, 0, [0.95, 0.15, 0.24]),
      B(0.14, 0.04, 0.03, 0, 0.12, -0.18, [0.95, 0.15, 0.24]),
      B(0.04, 0.12, 0.03, 0, 0.12, -0.18, [0.95, 0.15, 0.24]),
      B(0.14, 0.04, 0.03, 0, 0.12, 0.18, [0.95, 0.15, 0.24]),
      B(0.04, 0.12, 0.03, 0, 0.12, 0.18, [0.95, 0.15, 0.24]),
      painted(new THREE.CylinderGeometry(0.065, 0.075, 0.2, 8).translate(-0.18, 0.26, -0.06), [0.35, 0.92, 0.45]),
      B(0.12, 0.035, 0.06, 0.08, 0.225, 0, [0.22, 0.24, 0.28]),
    ]), mat());
    g.add(pack, glowRing(0xff4d6d));
    return g;
  }
  if (kind === 'sticky') {
    const g = new THREE.Group();
    const n = makeSticky(); n.position.y = 0.18; n.scale.setScalar(1.22);
    g.add(n, glowRing(0x4df6ff));
    return g;
  }
  if (kind === 'chaleco') {
    const g = new THREE.Group();
    const vest = new THREE.Mesh(mergeGeometries([
      B(0.44, 0.42, 0.18, 0, 0.28, 0, [0.12, 0.62, 0.72]),
      B(0.32, 0.26, 0.05, 0, 0.31, -0.1, [0.2, 0.85, 0.92]),
      B(0.32, 0.26, 0.05, 0, 0.31, 0.1, [0.2, 0.85, 0.92]),
      B(0.15, 0.13, 0.22, -0.25, 0.44, 0, [0.1, 0.45, 0.56]),
      B(0.15, 0.13, 0.22, 0.25, 0.44, 0, [0.1, 0.45, 0.56]),
      B(0.46, 0.07, 0.22, 0, 0.12, 0, [0.16, 0.2, 0.26]),
      B(0.1, 0.09, 0.05, 0, 0.33, -0.13, [1, 0.85, 0.3]),
      B(0.1, 0.09, 0.05, 0, 0.33, 0.13, [1, 0.85, 0.3]),
    ]), mat());
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), glowMat(0x6effff));
    core.position.set(0, 0.33, 0);
    g.add(vest, core, glowRing(0x4dc8ff));
    return g;
  }
  if (kind === 'camo') {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.26, 0),
      new THREE.MeshBasicMaterial({ color: 0x7ef9ff, transparent: true, opacity: 0.42, wireframe: false, fog: false }),
    );
    shell.scale.set(0.95, 1.35, 0.95);
    shell.position.y = 0.36;
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.12, 0), glowMat(0xd4ffff));
    core.position.y = 0.36;
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.3, 0.022, 6, 20).rotateX(Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0x9fffff, transparent: true, opacity: 0.72, fog: false }),
    );
    halo.position.y = 0.36;
    g.add(shell, core, halo, glowRing(0x7ef9ff));
    return g;
  }
  if (kind === 'overshield') {
    const g = new THREE.Group();
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), glowMat(0x88ffd2));
    core.scale.set(1, 1.35, 1); core.position.y = 0.36;
    const cage = new THREE.Mesh(
      new THREE.TorusGeometry(0.28, 0.026, 6, 20).rotateX(Math.PI / 3),
      new THREE.MeshBasicMaterial({ color: 0xffd24a, transparent: true, opacity: 0.85, fog: false }),
    );
    cage.position.y = 0.36;
    const cage2 = cage.clone(); cage2.rotation.y = Math.PI / 2;
    g.add(core, cage, cage2, glowRing(0x5dffb0));
    return g;
  }
  if (kind === 'equip') {
    const g = new THREE.Group();
    const col = w === 'burbuja' ? 0x52e6ff : w === 'regenerador' ? 0x5dff9e : 0x8a7dff;
    const hex = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.28, 0.14, 6).translate(0, 0.14, 0),
      new THREE.MeshBasicMaterial({ color: col, fog: false }),
    );
    const crown = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), glowMat(0xffffff));
    crown.position.y = 0.32;
    g.add(hex, crown, glowRing(col));
    return g;
  }
  if (kind === 'weapon') { // a gun somebody dropped: the same model the truck shows, lying on the dirt
    const o = makeWeaponDisplay(w || 'rifle'), g = o.children[0];
    o.userData.shared = true; // the geometry belongs to the truck's gun: never disposed under it
    if (g) { g.scale.setScalar(1); g.rotation.set(0, 0.55, Math.PI / 2); g.position.set(0, 0.06, 0); }
    return o;
  }
  const g = new THREE.Group();
  const fg = makePinata([1, 0.45, 0.72]); fg.position.y = 0.2; fg.scale.setScalar(1.24);
  g.add(fg, glowRing(0xff9632));
  return g;
}

// ---- the night things. Original designs; each has eyes that glow (unlit) so they read in the dark.
const glowMat = (color) => new THREE.MeshBasicMaterial({ color, fog: false });
function eyes(root, color, pts, size = 0.05) {
  const m = glowMat(color), geo = new THREE.SphereGeometry(size, 6, 4), group = new THREE.Group();
  for (const p of pts) { const e = new THREE.Mesh(geo, m); e.position.set(...p); group.add(e); }
  root.add(group); return group;
}
// four-legged body helper: legs[0..1] swing one way, arms[0..1] (the other two legs) the other
function quad(R, { body, len, hgt, leg, col, col2, extra = [] }) {
  const m = mat(); const root = grounded(new THREE.Group(), 0.34, len * 0.62);
  root.add(new THREE.Mesh(mergeGeometries([...body, ...extra]), m));
  const legs = [], arms = [];
  for (const [i, sx, sz] of [[0, -1, -1], [1, 1, 1], [2, 1, -1], [3, -1, 1]]) {
    const l = limb([B(0.09, leg, 0.1, 0, -leg / 2, 0, col), B(0.12, 0.06, 0.16, 0, -leg, -0.04, col2)], sx * 0.16, hgt, sz * len * 0.38, m);
    root.add(l); (i < 2 ? legs : arms).push(l);
  }
  return { root, legs, arms, mats: [m] };
}
export function makeChupacabra(R) { // gaunt grey-green hunched thing, spines down its back, a long snout full of teeth
  const skin = [0.42, 0.48, 0.4], dark = [0.2, 0.22, 0.2], spine = [0.45, 0.08, 0.1], bone = [0.92, 0.9, 0.82];
  const body = [B(0.32, 0.36, 1.0, 0, 0.82, 0, skin), B(0.26, 0.3, 0.3, 0, 0.92, -0.5, skin), B(0.2, 0.2, 0.42, 0, 0.98, -0.78, skin), B(0.16, 0.08, 0.3, 0, 0.88, -0.86, dark)];
  for (let i = 0; i < 4; i++) body.push(B(0.34, 0.03, 0.05, 0, 0.75, -0.3 + i * 0.16, dark)); // ribs
  for (let i = 0; i < 9; i++) body.push(painted(new THREE.ConeGeometry(0.035, 0.22 + (i % 3) * 0.08, 4).translate(0, 1.08 + (i % 3) * 0.03, -0.6 + i * 0.15), spine));
  for (let i = 0; i < 6; i++) body.push(B(0.015, 0.06, 0.015, (i % 2 ? 1 : -1) * 0.07, 0.83, -0.95 - Math.floor(i / 2) * 0.04, bone)); // teeth
  body.push(B(0.05, 0.05, 0.5, 0, 0.75, 0.68, skin)); // tail
  const q = quad(R, { body, len: 1.0, hgt: 0.68, leg: 0.68, col: skin, col2: dark });
  q.eyes = eyes(q.root, 0xff2a1a, [[-0.07, 1.03, -0.9], [0.07, 1.03, -0.9]], 0.035);
  q.kind = 'quad'; return q;
}
export function makeLlorona() { // a weeping woman in a white gown, long black hair over her face, floating
  const white = [0.95, 0.95, 0.97], hair = [0.05, 0.04, 0.05], skin = [0.82, 0.84, 0.86];
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, transparent: true, opacity: 0.86, emissive: 0x334455 });
  const g = [painted(new THREE.ConeGeometry(0.62, 1.6, 9, 1, true).translate(0, 0.85, 0), white), B(0.42, 0.5, 0.3, 0, 1.55, 0, white),
    B(0.32, 0.36, 0.32, 0, 1.9, 0, skin), B(0.38, 0.6, 0.1, 0, 1.72, -0.17, hair), B(0.4, 0.75, 0.36, 0, 1.75, 0.04, hair), B(0.5, 0.06, 0.4, 0, 2.08, 0, hair),
    painted(new THREE.ConeGeometry(0.5, 1.3, 7, 1, true).translate(0, 1.55, 0.05), [0.9, 0.9, 0.95])];
  const root = new THREE.Group(); root.add(new THREE.Mesh(mergeGeometries(g), m));
  const arms = [];
  for (const s of [-1, 1]) { const a = limb([B(0.1, 0.62, 0.1, 0, -0.3, 0, white), B(0.07, 0.18, 0.05, 0, -0.68, 0, skin)], s * 0.26, 1.75, 0, m); root.add(a); arms.push(a); }
  const legs = [new THREE.Group(), new THREE.Group()];
  const ey = eyes(root, 0x9fd8ff, [[-0.06, 1.92, -0.23], [0.06, 1.92, -0.23]], 0.025);
  return { root, legs, arms, mats: [m], eyes: ey, kind: 'float' };
}
export function makeCucuy() { // the thing under the bed: huge, hunched, shaggy dark fur, a wide grin, yellow eyes
  const fur = [0.13, 0.1, 0.1], fur2 = [0.2, 0.15, 0.13], teeth = [0.95, 0.92, 0.8];
  const g = [B(1.0, 1.0, 0.7, 0, 1.6, 0.05, fur), B(0.8, 0.5, 0.6, 0, 0.95, 0, fur2), B(0.62, 0.55, 0.6, 0, 2.35, -0.12, fur), B(0.46, 0.12, 0.05, 0, 2.2, -0.43, [0.3, 0.02, 0.04])];
  for (let i = 0; i < 8; i++) g.push(B(0.04, 0.08, 0.03, -0.18 + i * 0.05, 2.22, -0.45, teeth));
  for (let i = 0; i < 14; i++) g.push(painted(new THREE.ConeGeometry(0.08, 0.3, 4).rotateX(-0.6 - (i % 3) * 0.2).translate(-0.45 + (i % 7) * 0.15, 2.0 + Math.floor(i / 7) * 0.2, 0.35), fur2));
  const b = person(() => 0.5, { shirt: fur, pants: fur2, boots: fur, skin: fur, bulk: 1.6, extra: g, sleeve: fur, hand: fur2 });
  b.root.children[0].geometry = mergeGeometries([B(0.01, 0.01, 0.01, 0, 0, 0, fur), ...g]); // no human face under it all
  for (const a of b.arms) { a.scale.set(1.3, 2.0, 1.3); a.position.y = 2.1; }
  for (const l of b.legs) l.scale.set(1.5, 1.1, 1.5);
  b.eyes = eyes(b.root, 0xffd21a, [[-0.14, 2.42, -0.43], [0.14, 2.42, -0.43]], 0.055);
  return { ...b, kind: 'cucuy' };
}
export function makeNahual(R) { // shapeshifter: a cloaked man in a coyote-skull mask / a lean grey coyote. Both built, one shown.
  const cloak = [0.18, 0.13, 0.12], bone = [0.9, 0.86, 0.75], grey = [0.45, 0.42, 0.38], dark = [0.2, 0.18, 0.16];
  const man = person(R, { shirt: cloak, pants: cloak, boots: dark, skin: bone, extra: [B(0.62, 1.2, 0.42, 0, 1.1, 0.02, cloak), painted(new THREE.ConeGeometry(0.1, 0.32, 4).rotateX(-Math.PI / 2).translate(0, 1.8, -0.32), bone),
    painted(new THREE.ConeGeometry(0.06, 0.2, 3).translate(-0.12, 2.06, 0), bone), painted(new THREE.ConeGeometry(0.06, 0.2, 3).translate(0.12, 2.06, 0), bone)] });
  const wbody = [B(0.3, 0.32, 0.95, 0, 0.78, 0, grey), B(0.26, 0.26, 0.3, 0, 0.92, -0.55, grey), B(0.14, 0.13, 0.3, 0, 0.88, -0.78, grey),
    painted(new THREE.ConeGeometry(0.05, 0.16, 3).translate(-0.08, 1.12, -0.55), grey), painted(new THREE.ConeGeometry(0.05, 0.16, 3).translate(0.08, 1.12, -0.55), grey),
    B(0.08, 0.08, 0.55, 0, 0.82, 0.68, dark), B(0.34, 0.06, 0.6, 0, 0.97, -0.05, dark)];
  const wolf = quad(R, { body: wbody, len: 0.95, hgt: 0.64, leg: 0.64, col: grey, col2: dark });
  const root = new THREE.Group(); root.add(man.root, wolf.root); wolf.root.visible = false;
  const me = eyes(man.root, 0xff8a1a, [[-0.07, 1.84, -0.2], [0.07, 1.84, -0.2]], 0.03), we = eyes(wolf.root, 0xff8a1a, [[-0.07, 0.96, -0.72], [0.07, 0.96, -0.72]], 0.03);
  return { root, man, wolf, legs: man.legs, arms: man.arms, mats: [...man.mats, ...wolf.mats], eyes: me, eyes2: we, kind: 'nahual' };
}
export function makeLechuza() { // an owl the size of a person with a pale woman's face, wide wings, hooked talons
  const brown = [0.42, 0.3, 0.2], cream = [0.9, 0.84, 0.72], face = [0.88, 0.86, 0.84], dark = [0.15, 0.1, 0.08];
  const g = [painted(new THREE.SphereGeometry(0.4, 7, 5).scale(1, 1.25, 0.9).translate(0, 0.5, 0), brown), painted(new THREE.SphereGeometry(0.3, 6, 4).scale(1, 1.1, 0.5).translate(0, 0.45, -0.28), cream),
    painted(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 10).rotateX(Math.PI / 2).translate(0, 0.86, -0.33), face), B(0.42, 0.3, 0.12, 0, 1.02, -0.18, dark),
    B(0.05, 0.08, 0.05, 0, 0.8, -0.38, [0.7, 0.5, 0.3]), B(0.04, 0.2, 0.04, -0.12, 0.05, 0, dark), B(0.04, 0.2, 0.04, 0.12, 0.05, 0, dark)];
  const m = mat(); const root = grounded(new THREE.Group(), 0.6); root.add(new THREE.Mesh(mergeGeometries(g), m));
  const arms = [];
  for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(s * 0.3, 0.7, 0); const wing = new THREE.Mesh(mergeGeometries([B(1.1, 0.06, 0.5, s * 0.55, 0, 0.05, brown), B(0.9, 0.05, 0.3, s * 0.5, -0.04, 0.3, cream)]), m); w.add(wing); root.add(w); arms.push(w); }
  const ey = eyes(root, 0xffffff, [[-0.08, 0.9, -0.37], [0.08, 0.9, -0.37]], 0.03);
  return { root, legs: [new THREE.Group(), new THREE.Group()], arms, mats: [m], eyes: ey, kind: 'fly' };
}
// ---- v3: the luchador volador and La Doña (the heavyweight, still type id gordo)
export function makeVolador(R) { // a white eagle mask with a gold beak and feathered brows, a long red cape notched like wing tips
  const gold = [1, 0.8, 0.2], white = [0.97, 0.96, 0.94], red = [0.85, 0.1, 0.18], tights = pickR(R, [[0.1, 0.25, 0.75], [0.12, 0.12, 0.14], [0.85, 0.1, 0.18]]), skin = pickR(R, SKIN);
  const extra = [
    B(0.39, 0.41, 0.39, 0, 1.8, 0, white),                                   // the mask
    painted(new THREE.ConeGeometry(0.07, 0.2, 4).rotateX(-Math.PI / 2).translate(0, 1.76, -0.28), gold), // beak
    B(0.56, 0.14, 0.34, 0, 1.02, 0, gold), B(0.22, 0.18, 0.06, 0, 1.02, -0.18, [1, 0.92, 0.45]),
    B(0.1, 0.12, 0.42, 0, 1.31, 0, skin.map((v) => v * 0.92)),
  ];
  for (let i = 0; i < 4; i++) extra.push(painted(new THREE.BoxGeometry(0.2, 0.95 - i * 0.1, 0.04).translate(0, -0.45, 0).rotateZ((i - 1.5) * 0.18).rotateX(-0.2).translate((i - 1.5) * 0.14, 1.6, 0.22), i % 2 ? red : [0.65, 0.05, 0.12])); // cape feathers
  const faceExtra = [];
  for (const s of [-1, 1]) {
    faceExtra.push(painted(new THREE.BoxGeometry(0.16, 0.06, 0.03).rotateZ(s * 0.5).translate(s * 0.09, 1.88, -0.2), gold));         // feathered brows
    faceExtra.push(painted(new THREE.BoxGeometry(0.03, 0.26, 0.2).rotateZ(s * 0.6).translate(s * 0.24, 1.98, 0.02), white));           // little wing crests
    faceExtra.push(painted(new THREE.BoxGeometry(0.03, 0.18, 0.16).rotateZ(s * 0.6).translate(s * 0.26, 1.98, 0.02), gold));
  }
  const b = person(R, { shirt: skin, pants: tights, boots: [1, 0.8, 0.2], skin, bulk: 1.2, extra, faceExtra, sleeve: skin, hand: white });
  return { ...b, kind: 'volador' };
}
export function makeGordo(R) { // La Doña: a huge, proud woman in a flowered huipil, a layered skirt, a rebozo and braids with ribbons. Fun and powerful, not a caricature. Same heavyweight scale as before. The dress covers her; nothing is drawn as bare skin below the neck.
  const skin = pickR(R, SKIN);
  const huipil = pickR(R, [[0.96, 0.55, 0.18], [0.2, 0.62, 0.58], [0.85, 0.18, 0.42], [0.95, 0.88, 0.55]]); // a bright, clearly-a-blouse colour
  const yoke = pickR(R, [[0.15, 0.42, 0.48], [0.75, 0.12, 0.28], [0.2, 0.35, 0.7]]);
  const skirtA = pickR(R, [[0.72, 0.1, 0.2], [0.12, 0.38, 0.52], [0.16, 0.42, 0.36]]);
  const skirtB = pickR(R, [[0.95, 0.62, 0.14], [0.88, 0.22, 0.48], [0.2, 0.55, 0.52]]);
  const skirtC = pickR(R, [[0.14, 0.28, 0.55], [0.78, 0.12, 0.28], [0.82, 0.72, 0.18]]);
  const rebozo = pickR(R, [[0.14, 0.4, 0.46], [0.48, 0.14, 0.4], [0.68, 0.16, 0.2]]);
  const stripe = pickR(R, [[0.95, 0.75, 0.15], [0.95, 0.9, 0.75], [0.9, 0.2, 0.35]]);
  const ribbon = pickR(R, [[0.9, 0.15, 0.35], [0.95, 0.75, 0.15], [0.15, 0.58, 0.52]]);
  const hair = pickR(R, [[0.12, 0.07, 0.04], [0.2, 0.11, 0.06], [0.08, 0.05, 0.03]]);
  const flowers = [[0.95, 0.12, 0.22], [1, 0.55, 0.08], [0.9, 0.2, 0.55], [0.15, 0.4, 0.9], [0.15, 0.65, 0.25], [1, 0.9, 0.15], [0.98, 0.98, 0.95]];
  const leaf = [0.18, 0.48, 0.18];
  const m = mat(), root = grounded(new THREE.Group(), 1.2), body = new THREE.Group(); root.add(body);
  const g = [
    // a full, powerful figure — the huipil covers every bit of the torso
    painted(new THREE.SphereGeometry(0.72, 10, 8).scale(1.15, 0.95, 0.95).translate(0, 1.12, 0), huipil),
    painted(new THREE.SphereGeometry(0.55, 9, 7).scale(1.25, 0.9, 1.0).translate(0, 1.58, 0.04), huipil),
    B(1.2, 0.7, 0.75, 0, 1.5, 0.02, huipil),
    B(0.7, 0.2, 0.62, 0, 1.86, 0, yoke), // square embroidered yoke / neckline
    // three layered, flared skirt tiers plus a light hem — a full, heavy skirt
    painted(new THREE.CylinderGeometry(1.12, 0.82, 0.46, 12).translate(0, 0.28, 0), skirtC),
    painted(new THREE.CylinderGeometry(0.96, 0.74, 0.4, 12).translate(0, 0.62, 0), skirtB),
    painted(new THREE.CylinderGeometry(0.8, 0.64, 0.38, 12).translate(0, 0.94, 0), skirtA),
    painted(new THREE.CylinderGeometry(1.15, 1.12, 0.1, 12).translate(0, 0.08, 0), [0.97, 0.95, 0.9]),
    // a proud, kind face (ordinary proportions — not a mask, not a caricature)
    B(0.48, 0.48, 0.44, 0, 2.04, -0.02, skin),
    B(0.09, 0.08, 0.03, -0.11, 2.08, -0.24, [1, 1, 1]), B(0.09, 0.08, 0.03, 0.11, 2.08, -0.24, [1, 1, 1]),
    B(0.045, 0.045, 0.02, -0.11, 2.075, -0.255, [0.12, 0.08, 0.06]), B(0.045, 0.045, 0.02, 0.11, 2.075, -0.255, [0.12, 0.08, 0.06]),
    B(0.09, 0.1, 0.08, 0, 1.98, -0.23, skin.map((v) => v * 0.9)),
    B(0.16, 0.035, 0.03, 0, 1.9, -0.23, [0.72, 0.35, 0.38]),
    // dark hair, a center part, two long braids with ribbons
    painted(new THREE.SphereGeometry(0.3, 8, 6).scale(1.2, 0.9, 1.1).translate(0, 2.24, 0.04), hair),
    B(0.02, 0.22, 0.3, 0, 2.24, -0.08, skin),
  ];
  // flower embroidery on the huipil: little blossoms and leaves, front and sides
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2, fx = Math.sin(ang) * 0.55, fz = -0.38 + Math.cos(ang) * 0.12, fy = 1.35 + (i % 4) * 0.12;
    const fc = flowers[i % flowers.length];
    g.push(B(0.12, 0.12, 0.05, fx, fy, fz, fc));
    g.push(B(0.08, 0.05, 0.04, fx + 0.09, fy - 0.05, fz, leaf));
  }
  // rebozo shawl: draped over the shoulders, striped, hanging down the back
  g.push(B(1.45, 0.18, 0.75, 0, 1.82, 0.1, rebozo));
  g.push(B(0.6, 1.25, 0.14, -0.38, 1.12, 0.48, rebozo));
  g.push(B(0.6, 0.09, 0.16, -0.38, 1.12, 0.48, stripe));
  g.push(B(0.6, 0.09, 0.16, -0.38, 0.7, 0.48, stripe));
  // braids
  for (const sd of [-1, 1]) {
    g.push(painted(new THREE.CylinderGeometry(0.08, 0.06, 1.15, 6).rotateZ(sd * 0.22).translate(sd * 0.32, 1.52, 0.32), hair));
    g.push(B(0.16, 0.11, 0.09, sd * 0.2, 2.14, 0.2, ribbon)); // ribbon at the crown
    g.push(B(0.14, 0.16, 0.09, sd * 0.48, 1.02, 0.36, ribbon)); // ribbon at the tip
  }
  body.add(new THREE.Mesh(mergeGeometries(g), m));
  const legs = [], arms = [];
  for (const sd of [-1, 1]) {
    // little shoes peeking from under the hem; legs stay for the walk cycle
    const l = limb([B(0.22, 0.28, 0.26, 0, -0.16, 0, skirtC), B(0.24, 0.1, 0.32, 0, -0.34, -0.04, [0.2, 0.12, 0.08])], sd * 0.28, 0.22, 0, m); root.add(l); legs.push(l);
    const a = limb([
      B(0.24, 0.3, 0.24, 0, -0.12, 0, huipil), // short huipil sleeve
      painted(new THREE.CylinderGeometry(0.13, 0.11, 0.42, 7).translate(0, -0.42, 0), skin),
      B(0.16, 0.16, 0.16, 0, -0.68, 0, skin),
    ], sd * 0.85, 1.72, 0, m); body.add(a); arms.push(a);
  }
  return addHealthBar({ root, body, legs, arms, mats: [m], kind: 'gordo' });
}

function addHealthBar(model) {
  const { root } = model;
  // a health bar over her head (unlit, always faces the camera)
  const bar = new THREE.Group(); bar.position.y = 2.75;
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.16), new THREE.MeshBasicMaterial({ color: 0x220810, transparent: true, opacity: 0.75, depthTest: false }));
  const fg = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 0.1).translate(0.62, 0, 0), new THREE.MeshBasicMaterial({ color: 0xff3d5a, transparent: true, depthTest: false })); fg.position.x = -0.62; // (transparent too, so it draws after the backing)
  bg.renderOrder = 6; fg.renderOrder = 7; bar.add(bg, fg); root.add(bar);
  return { ...model, bar, barFg: fg };
}
ENEMY_MAKERS.volador = makeVolador; ENEMY_MAKERS.gordo = makeGordo;

// Pigments in the Blender library are multiplied by these linear RGB dyes.
// Keep the old makers available immediately, including during a failed load.
function costume(type, R) {
  const skin = pickR(R, SKIN), white = [1, .97, .87], gold = [1, .56, .055], red = [.88, .032, .066];
  const black = [.043, .032, .066], blue = [.013, .21, .62], teal = [.009, .47, .392];
  const colors = [red, blue, teal, [.55, .041, .64], [.98, .123, .392], [1, .31, .026]];
  switch (type) {
    case 'luchador': {
      const mask = pickR(R, colors);
      const trim = pickR(R, [white, gold, teal, red]);
      return [skin, mask, trim === mask ? white : trim, pickR(R, [black, blue, mask])];
    }
    case 'volador': return [skin, white, red, pickR(R, [blue, black, red])];
    case 'mariachi': return [skin, R() < .5 ? black : white, pickR(R, [red, teal, gold])];
    case 'granjero': return [skin, pickR(R, [red, blue, gold]), red];
    case 'padre': return [skin, pickR(R, [[.33, .058, .47], black, red])];
    case 'gordo': return [skin, pickR(R, colors), pickR(R, [gold, red]), pickR(R, [blue, teal]), pickR(R, [black, red, teal])];
    default: return [];
  }
}

export function makeEnemy(type, R, cast) {
  if (!cast?.[type] || (type === 'nahual' && !cast.wolf)) return ENEMY_MAKERS[type](R);
  const kind = { chupacabra: 'quad', lechuza: 'fly', llorona: 'float' }[type] || type;
  const model = rig(cast[type], costume(type, R), kind);
  if (type === 'nahual') {
    const wolf = rig(cast.wolf, [], 'quad'), root = new THREE.Group();
    root.add(model.root, wolf.root);
    wolf.root.visible = false;
    grounded(model.root, .44);
    grounded(wolf.root, .34, .59);
    return { ...model, root, man: model, wolf, mats: [...model.mats, ...wolf.mats],
      lod(far) { model.lod(far); wolf.lod(far); } };
  }
  if (type !== 'llorona') {
    const radius = { gordo: 1.2, lechuza: .6, cucuy: .7, luchador: .54, volador: .53, chupacabra: .34 }[type] || .44;
    grounded(model.root, radius, type === 'chupacabra' ? .62 : radius);
  }
  if (type === 'volador' || type === 'luchador') model.cape = model.mesh.skeleton.bones[5];
  return type === 'gordo' ? addHealthBar(model) : model;
}

// ---- the town's harmless locals: street dogs and the elote man
const DOG_COATS = [[[0.72, 0.52, 0.3], [0.95, 0.88, 0.75]], [[0.2, 0.17, 0.15], [0.75, 0.6, 0.42]], [[0.9, 0.82, 0.62], [0.98, 0.95, 0.9]], [[0.55, 0.35, 0.2], [0.3, 0.2, 0.12]], [[0.6, 0.58, 0.55], [0.9, 0.9, 0.88]], [[0.82, 0.6, 0.3], [0.45, 0.3, 0.18]]];
export function makeDog(i = 0, cast) {
  if (cast?.dog) {
    const dog = rig(cast.dog, DOG_COATS[i % DOG_COATS.length], 'dog');
    const bones = dog.mesh.skeleton.bones;
    grounded(dog.root, 0.2, 0.44);
    return { ...dog, legs: bones.slice(1, 5), head: bones[5], tail: bones[6], phase: i * 1.7 };
  }
  // a skinny low-poly mutt: faces -Z, legs swing, tail wags, the head dips to sniff
  const [coat, patch] = DOG_COATS[i % DOG_COATS.length], m = mat(), root = grounded(new THREE.Group(), 0.2, 0.44);
  const body = [B(0.24, 0.24, 0.62, 0, 0.5, 0, coat), B(0.2, 0.06, 0.3, 0, 0.62, -0.05, patch), B(0.2, 0.2, 0.22, 0, 0.6, -0.32, coat)];
  root.add(new THREE.Mesh(mergeGeometries(body), m));
  const head = new THREE.Group(); head.position.set(0, 0.66, -0.4);
  head.add(new THREE.Mesh(mergeGeometries([B(0.2, 0.18, 0.2, 0, 0.04, -0.06, coat), B(0.12, 0.1, 0.16, 0, 0.0, -0.22, patch), B(0.05, 0.04, 0.03, 0, 0.03, -0.31, [0.08, 0.06, 0.06]),
    painted(new THREE.ConeGeometry(0.05, 0.12, 3).translate(-0.07, 0.17, -0.03), coat), painted(new THREE.ConeGeometry(0.05, 0.12, 3).translate(0.07, 0.17, -0.03), coat),
    B(0.03, 0.03, 0.02, -0.05, 0.08, -0.165, [0.05, 0.05, 0.05]), B(0.03, 0.03, 0.02, 0.05, 0.08, -0.165, [0.05, 0.05, 0.05])]), m));
  root.add(head);
  const tail = new THREE.Group(); tail.position.set(0, 0.58, 0.3); tail.add(new THREE.Mesh(painted(new THREE.BoxGeometry(0.04, 0.04, 0.26).translate(0, 0.04, 0.12).rotateX(-0.6), coat), m)); root.add(tail);
  const legs = [];
  for (const [sx, sz] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) { const l = limb([B(0.06, 0.4, 0.07, 0, -0.2, 0, coat), B(0.07, 0.04, 0.09, 0, -0.4, -0.02, patch)], sx * 0.08, 0.42, sz * 0.24, m); root.add(l); legs.push(l); }
  return { root, legs, head, tail, phase: i * 1.7 };
}
export function makeEloteCart() { // a little steel cart with a striped umbrella, a pot of steaming corn, chili, lime and mayo; the vendor beside it
  const m = mat(), root = grounded(new THREE.Group(), 0.9, 0.62);
  const steel = [0.78, 0.8, 0.82], dark = [0.2, 0.2, 0.22], corn = [1, 0.85, 0.25], husk = [0.62, 0.78, 0.35];
  const g = [B(1.3, 0.7, 0.7, 0, 0.75, 0, steel), B(1.36, 0.06, 0.76, 0, 1.12, 0, [0.6, 0.62, 0.65]), B(1.3, 0.25, 0.04, 0, 0.6, -0.36, [0.95, 0.3, 0.5]),
    painted(new THREE.CylinderGeometry(0.06, 0.06, 2.1, 5).translate(0.55, 1.6, 0.25), [0.85, 0.85, 0.85]),
    painted(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 10).rotateZ(Math.PI / 2).translate(-0.6, 0.22, 0.32), dark), painted(new THREE.CylinderGeometry(0.22, 0.22, 0.05, 10).rotateZ(Math.PI / 2).translate(0.6, 0.22, 0.32), dark),
    B(0.06, 0.06, 0.7, -0.75, 0.95, 0.55, [0.85, 0.85, 0.85]),                                            // handle
    painted(new THREE.CylinderGeometry(0.26, 0.24, 0.32, 10).translate(-0.3, 1.3, 0), steel),           // the pot
    B(0.12, 0.18, 0.12, 0.25, 1.24, -0.12, [0.85, 0.12, 0.1]), B(0.12, 0.14, 0.12, 0.42, 1.22, -0.12, [0.96, 0.95, 0.9]), // chili, mayo
    painted(new THREE.SphereGeometry(0.06, 5, 4).translate(0.3, 1.2, 0.15), [0.45, 0.8, 0.25]), painted(new THREE.SphereGeometry(0.06, 5, 4).translate(0.42, 1.2, 0.18), [0.45, 0.8, 0.25])];
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; g.push(painted(new THREE.CylinderGeometry(0.045, 0.05, 0.34, 6).rotateZ(0.3 * Math.cos(a)).rotateX(0.3 * Math.sin(a)).translate(-0.3 + Math.cos(a) * 0.1, 1.55, Math.sin(a) * 0.1), corn)); }
  for (let i = 0; i < 4; i++) g.push(painted(new THREE.CylinderGeometry(0.04, 0.045, 0.3, 6).rotateZ(Math.PI / 2).translate(0.05, 1.19, 0.12 - i * 0.09), i % 2 ? corn : husk)); // a few on the grill
  root.add(new THREE.Mesh(mergeGeometries(g), m));
  const umb = new THREE.Group(); umb.position.set(0.55, 2.65, 0.25);
  const panels = []; for (let i = 0; i < 8; i++) panels.push(painted(new THREE.ConeGeometry(1.15, 0.45, 2, 1, true, (i / 8) * Math.PI * 2, Math.PI / 4), i % 2 ? [1, 1, 1] : [0.95, 0.2, 0.25]));
  for (let i = 0; i < 16; i++) {
    const a = (i + .5) * Math.PI / 8;
    const scallop = new THREE.CircleGeometry(.224, 7, Math.PI, Math.PI).translate(0, -.222, 1.124).rotateY(a);
    panels.push(painted(scallop, (i & 2) ? [1, .96, .78] : [.93, .07, .13]));
  }
  umb.add(new THREE.Mesh(mergeGeometries(panels), new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide }))); // eight panels, one mesh
  root.add(umb);
  // the vendor: white apron, straw hat, a big mustache. Arms move (fanning the grill, holding up an elote).
  const v = person(() => 0.3, { shirt: [0.92, 0.3, 0.3], pants: [0.25, 0.3, 0.45], boots: [0.25, 0.18, 0.12], skin: SKIN[2],
    extra: [B(0.46, 0.6, 0.04, 0, 1.05, -0.17, [0.98, 0.98, 0.98]), painted(new THREE.CylinderGeometry(0.42, 0.44, 0.05, 12).translate(0, 2.0, 0), [0.95, 0.82, 0.45]),
      painted(new THREE.CylinderGeometry(0.18, 0.2, 0.2, 10).translate(0, 2.1, 0), [0.95, 0.82, 0.45]), B(0.22, 0.06, 0.04, 0, 1.72, -0.2, [0.12, 0.08, 0.06])],
    armExtra: [[painted(new THREE.CylinderGeometry(0.04, 0.045, 0.28, 6).translate(0, -0.62, -0.05), corn)], [B(0.22, 0.02, 0.16, 0, -0.6, -0.08, [0.6, 0.45, 0.25])]] });
  v.root.position.set(-0.2, 0, 0.75); v.root.rotation.y = Math.PI; root.add(v.root);
  return { root, vendor: v, umb };
}
// a little speech bubble (sprite) for shouts: the elote man's calls, the volador's ¡ÁGUILA!
export function makeBubble(text, { color = '#2a1420', bg = '#fff8f0', w = 2.4 } = {}) {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160; const x = cv.getContext('2d');
  x.fillStyle = bg; x.strokeStyle = color; x.lineWidth = 8;
  x.beginPath(); x.roundRect ? x.roundRect(8, 8, 496, 112, 40) : x.rect(8, 8, 496, 112); x.fill(); x.stroke();
  x.beginPath(); x.moveTo(230, 116); x.lineTo(256, 152); x.lineTo(282, 116); x.closePath(); x.fill(); x.beginPath(); x.moveTo(230, 120); x.lineTo(256, 152); x.lineTo(282, 120); x.stroke();
  x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle'; let fs = 64; x.font = `bold ${fs}px VT323, "Arial Black", sans-serif`;
  while (x.measureText(text).width > 460 && fs > 30) { fs -= 4; x.font = `bold ${fs}px VT323, "Arial Black", sans-serif`; }
  x.fillText(text, 256, 66);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); sp.scale.set(w, w * 160 / 512, 1); sp.renderOrder = 8;
  return sp;
}
// where a leap will land: a pulsing ring on the ground
export function makeLandRing(color = 0xff3040) {
  const g = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide }));
  const fill = new THREE.Mesh(new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }));
  g.add(ring, fill); g.userData = { ring, fill }; return g;
}
ENEMY_MAKERS.chupacabra = makeChupacabra; ENEMY_MAKERS.llorona = makeLlorona; ENEMY_MAKERS.cucuy = makeCucuy; ENEMY_MAKERS.nahual = makeNahual; ENEMY_MAKERS.lechuza = makeLechuza;

// ---- the supply truck: a white pickup cab with a maroon bed, a black roof rack, a mattress up top, a washer
// leaning off the dropped tailgate, chairs and boxes, all tied down with yellow rope. Faces -Z.
// Add the baked seats, grille, axles and wheel hubs to the existing chassis
// without adding draws or changing any of the vehicle's attachment points.
export function fitTrim(vehicle, shape) {
  const body = vehicle.root.children[0];
  const trim = shape.near.toNonIndexed();
  const c = trim.attributes.color;
  const paint = new THREE.Float32BufferAttribute(new Float32Array(c.count * 3), 3);
  for (let i = 0; i < c.count; ++i) paint.setXYZ(i, c.getX(i), c.getY(i), c.getZ(i));
  trim.setAttribute('color', paint);
  const original = body.geometry;
  if (original.attributes.wheel && !trim.attributes.wheel) {
    // The original delivery GLB predates wheel IDs. Only the four hub
    // assemblies sit outside the axle ends at this height.
    const pos = trim.attributes.position, ids = new Uint8Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i);
      if (Math.abs(x) > 1.03 && Math.hypot(pos.getY(i) - .42, z - (z < 0 ? -1.85 : 1.6)) < .3)
        ids[i] = 1 + Number(x > 0) + 2 * Number(z > 0);
    }
    trim.setAttribute('wheel', new THREE.BufferAttribute(ids, 1));
  }
  body.geometry = mergeGeometries([original, trim]);
  original.dispose();
}

function tagWheels(parts) {
  for (const part of parts) {
    const ids = new Uint8Array(part.attributes.position.count).fill(part.userData.wheel || 0);
    part.setAttribute('wheel', new THREE.BufferAttribute(ids, 1));
  }
}

// Tread blocks rotate on the same wheel IDs in the shadow and colour passes.
function tyreLugs(g,x,z,radius,width,color) {
  for (let i=0;i<18;i++) {
    const a=i*Math.PI/9;
    const tread=painted(new THREE.BoxGeometry(width,.048,.098)
      .rotateY(i%2 ? .13 : -.13).rotateX(a)
      .translate(x,radius+Math.cos(a)*radius,z+Math.sin(a)*radius),color);
    tread.userData.wheel = 1 + Number(x>0) + 2*Number(z>0);
    g.push(tread);
  }
}

export function makeTruck(detailed = false, ultra = false) {
  const white = [0.94, 0.94, 0.92], maroon = [0.62, 0.1, 0.16], black = [0.08, 0.08, 0.09], glass = [0.18, 0.24, 0.3], chrome = [0.75, 0.76, 0.8], tire = [0.1, 0.1, 0.1], rope = [1, 0.85, 0.15];
  const g = [
    B(1.9, 0.55, 1.4, 0, 0.95, -2.0, white), B(1.92, 0.25, 0.1, 0, 0.75, -2.72, chrome), B(1.4, 0.2, 0.06, 0, 1.0, -2.71, black), // hood, bumper, grille
    B(0.22, 0.14, 0.06, -0.72, 1.05, -2.72, [1, 1, 0.8]), B(0.22, 0.14, 0.06, 0.72, 1.05, -2.72, [1, 1, 0.8]),
    B(1.9, 1.35, 1.25, 0, 1.35, -0.75, white), B(1.92, 0.5, 1.0, 0, 1.75, -0.72, glass), B(1.7, 0.5, 0.06, 0, 1.75, -1.4, glass), // cab, windows, windshield
    B(1.94, 0.12, 0.06, 0, 1.15, -1.2, maroon), // a red stripe at the door
    B(1.9, 0.7, 2.7, 0, 0.95, 1.25, maroon), B(1.6, 0.06, 2.6, 0, 1.0, 1.25, [0.25, 0.08, 0.1]), B(1.92, 0.08, 2.72, 0, 1.32, 1.25, [0.5, 0.08, 0.12]), // bed
    B(1.9, 0.08, 0.7, 0, 0.62, 2.95, maroon), // the tailgate, dropped open
    B(1.94, 0.12, 4.6, 0, 0.55, 0.15, black), // chassis
  ];
  for (const x of [-.9, .9]) for (const z of [-1.85, 1.6]) {
    if (ultra) wheelKit(g,painted,x,z,.42,.32);
    if (detailed) tyreLugs(g,x,z,.42,.31,black);
    for (const [r, width, sides, color] of [[.42, .32, 10, tire], [.2, .34, 8, chrome]]) {
      const part = painted(new THREE.CylinderGeometry(r, r, width, sides).rotateZ(Math.PI / 2).translate(x, .42, z), color);
      part.userData.wheel = 1 + Number(x > 0) + 2 * Number(z > 0);
      g.push(part);
    }
  }
  // roof rack: posts up from the bed rails and a frame over the cab
  for (const [x, z] of [[-0.92, -0.2], [0.92, -0.2], [-0.92, 2.5], [0.92, 2.5], [-0.92, 1.1], [0.92, 1.1]]) g.push(B(0.07, 1.25, 0.07, x, 1.95, z, black));
  for (const z of [-0.2, 1.1, 2.5]) g.push(B(1.92, 0.07, 0.07, 0, 2.55, z, black));
  for (const x of [-0.92, 0.92]) g.push(B(0.07, 0.07, 3.6, x, 2.55, 0.85, black));
  g.push(B(1.92, 0.06, 0.06, 0, 1.6, 2.5, black));
  // cargo: mattress on the rack, a striped one leaning, a washer off the back, chairs, boxes, a little tv
  g.push(B(1.85, 0.25, 2.2, 0, 2.72, 0.7, [0.95, 0.95, 0.98]), B(1.87, 0.08, 2.22, 0, 2.62, 0.7, [0.2, 0.3, 0.75]));
  g.push(painted(new THREE.BoxGeometry(1.5, 1.1, 0.2).rotateX(-0.5).translate(0.1, 2.0, 2.3), [0.8, 0.82, 0.9]));
  for (let i = 0; i < 5; i++) g.push(painted(new THREE.BoxGeometry(1.52, 0.08, 0.21).rotateX(-0.5).translate(0.1, 1.6 + i * 0.2, 2.3 - i * 0.1), i % 2 ? [0.95, 0.6, 0.65] : [0.75, 0.82, 0.95]));
  g.push(painted(new THREE.BoxGeometry(0.75, 0.95, 0.72).rotateX(0.35).translate(0.45, 1.2, 3.05), [0.92, 0.92, 0.85]), painted(new THREE.CylinderGeometry(0.2, 0.2, 0.04, 10).rotateX(Math.PI / 2 + 0.35).translate(0.45, 1.25, 3.42), [0.4, 0.45, 0.5]));
  g.push(B(0.5, 0.08, 0.5, -0.45, 1.6, 0.6, [0.9, 0.2, 0.45]), B(0.5, 0.6, 0.08, -0.45, 1.9, 0.85, [0.9, 0.2, 0.45]), B(0.05, 0.5, 0.05, -0.65, 1.35, 0.4, black), B(0.05, 0.5, 0.05, -0.25, 1.35, 0.4, black));
  g.push(B(0.6, 0.5, 0.5, 0.4, 1.6, 0.3, [0.7, 0.55, 0.35]), B(0.5, 0.4, 0.45, 0.45, 2.05, 0.35, [0.65, 0.5, 0.3]), B(0.45, 0.35, 0.35, -0.5, 1.55, 1.6, [0.25, 0.25, 0.28]));
  // yellow rope criss-crossing the load
  for (const [ax, ay, az, bx, by, bz] of [[-0.95, 1.35, 0, 0.95, 2.85, 1.6], [0.95, 1.35, 0, -0.95, 2.85, 1.6], [-0.95, 1.35, 2.4, 0.9, 1.7, 3.2], [-0.95, 2.6, -0.2, 0.95, 2.6, 2.5]]) {
    const len = Math.hypot(bx - ax, by - ay, bz - az), geo = new THREE.BoxGeometry(0.035, 0.035, len);
    const o = new THREE.Object3D(); o.position.set((ax + bx) / 2, (ay + by) / 2, (az + bz) / 2); o.lookAt(bx, by, bz); o.updateMatrix(); geo.applyMatrix4(o.matrix); g.push(painted(geo, rope));
  }
  tagWheels(g);
  const root = grounded(new THREE.Group(), 1.3, 3.0); root.add(new THREE.Mesh(mergeGeometries(g), mat()));
  const show = new THREE.Group(); show.position.set(0, 3.6, 0.7); root.add(show); // the gun on offer spins up here
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.05, 6, 24), new THREE.MeshBasicMaterial({ color: 0xffc23a, transparent: true, opacity: 0.8, fog: false })); ring.rotation.x = Math.PI / 2; ring.position.y = -0.3; show.add(ring);
  return { root, show, ride: suspension(root.children[0], .9, .42, -1.85, 1.6) };
}

// ---- EL TORO: an open 4x4 with bull horns on the grille, a roll cage and a gun on a post in the back. Faces -Z.
export function makeJeep(detailed = false, ultra = false) {
  const body = [.045, .36, .38], body2 = [.018, .26, .31], black = [.026, .022, .034], horn = [0.95, 0.9, 0.78], red = [0.85, 0.15, 0.2];
  const g = [B(1.9, 0.55, 3.8, 0, 0.85, 0, body), B(1.8, 0.4, 1.2, 0, 1.25, -1.2, body2), B(1.6, 0.25, 0.08, 0, 1.0, -1.92, black), B(1.94, 0.1, 3.84, 0, 1.13, 0, red),
    B(0.25, 0.4, 0.4, -0.4, 1.2, 0.0, black), B(0.5, 0.08, 0.4, -0.4, 1.0, 0.0, black), B(0.25, 0.4, 0.4, 0.4, 1.2, 0.0, black), B(0.5, 0.08, 0.4, 0.4, 1.0, 0.0, black), // seats
    B(0.32, 0.035, 0.035, 0.4, 1.32, -0.62, [0.75, 0.76, 0.8])]; // shotgun seat grab handle
  for (const s of [-1, 1]) { const h = new THREE.ConeGeometry(0.08, 0.7, 5); h.rotateZ(s * -1.2); h.translate(s * 0.45, 1.25, -2.0); g.push(painted(h, horn)); }
  for (const [x, z] of [[-1, -1.25], [1, -1.25], [-1, 1.25], [1, 1.25]]) {
    if (ultra) wheelKit(g,painted,x,z,.5,.38);
    if (detailed) tyreLugs(g,x,z,.5,.38,[.059,.052,.055]);
    const tyre = painted(new THREE.CylinderGeometry(.5, .5, .38, 10).rotateZ(Math.PI/2).translate(x, .5, z), black);
    tyre.userData.wheel = 1 + Number(x > 0) + 2 * Number(z > 0);
    g.push(tyre);
  }
  if (detailed) {
    const alloy = [.28,.25,.21];
    for (let i=-5;i<=5;i++) g.push(B(.035,.213,.047,i*.125,1,-1.976,alloy));
    for (const side of [-1,1]) {
      g.push(B(.08,.17,1.32,side*.97,.73,0,black),
        B(.13,.061,1.38,side*1.01,.66,0,alloy),
        B(.23,.13,.074,side*.69,1.1,-1.98,[1,.78,.36]));
      for (let i=-2;i<=2;i++) g.push(B(.015,.037,.037,side*1.02,.73,i*.24,alloy));
    }
  }
  for (const [x, z] of [[-0.9, -0.5], [0.9, -0.5], [-0.9, 0.5], [0.9, 0.5]]) g.push(B(0.07, 1.1, 0.07, x, 1.65, z, black));
  g.push(B(1.9, 0.07, 0.07, 0, 2.2, -0.5, black), B(1.9, 0.07, 0.07, 0, 2.2, 0.5, black), B(0.07, 0.07, 1.0, -0.9, 2.2, 0, black), B(0.07, 0.07, 1.0, 0.9, 2.2, 0, black));
  // Floor plate, telescoping pedestal and traverse bearing. The cluster
  // clears the roll cage when parked straight ahead.
  const iron=[.095,.112,.123], steel=[.31,.33,.32], olive=[.21,.244,.123], brass=[.83,.48,.119];
  const pivot=2.44;
  for(const [y,r,h,c] of [[1.2,.35,.12,iron],[1.32,.226,.18,olive],[1.71,.143,.75,iron],
      [1.64,.158,.064,brass],[2.08,.185,.19,steel],[2.195,.256,.083,black],[2.25,.25,.055,olive]])
    g.push(painted(new THREE.CylinderGeometry(r,r,h,16).translate(0,y,1.15),c));
  for(let i=0;i<8;i++) g.push(painted(new THREE.CylinderGeometry(.026,.026,.041,6)
    .translate(.29*Math.cos(i*Math.PI/4),1.267,1.15+.29*Math.sin(i*Math.PI/4)),steel));
  tagWheels(g);
  const root = grounded(new THREE.Group(), 1.35, 2.4); root.add(new THREE.Mesh(mergeGeometries(g), mat()));
  const turret = new THREE.Group(); turret.position.set(0,pivot,1.15); root.add(turret);
  const tj=[
    B(.338,.334,.75,0,0,0,iron), B(.36,.082,.61,0,.17,-.015,olive),
    B(.308,.208,.158,0,-.015,.397,black), B(.43,.063,.067,0,-.015,.491,steel),
    B(.101,.045,.31,0,.224,.018,iron), B(.06,.025,.017,0,.253,.165,[.19,.91,.83]),
    B(.216,.29,.32,-.341,.01,.115,olive), B(.241,.049,.348,-.341,.15,.115,black),
    B(.087,.194,.37,.196,-.034,-.068,body2),
  ];
  for(const side of [-1,1]){
    // Two angled armour cheeks with a clear centre sight line.
    const plate=(w,h,d,x,y,z,c)=>tj.push(painted(new THREE.BoxGeometry(w,h,d)
      .translate(side*x,y,z).rotateY(-side*.27).translate(side*.174,0,-.352),c));
    plate(.291,.42,.05,.145,.042,0,olive);
    plate(.026,.438,.066,.277,.042,0,brass);
    plate(.27,.037,.06,.141,-.154,0,iron);
    for(const x of [.038,.231]) for(const y of [-.084,.191]) plate(.023,.023,.078,x,y,0,steel);
    tj.push(B(.056,.208,.065,side*.195,-.046,.494,black),
      B(.064,.04,.069,side*.195,.041,.494,red),
      B(.049,.104,.085,side*.052,.25,-.12,iron));
    for(let j=0;j<5;j++) tj.push(B(.029,.022,.051,side*.177,.094,-.103+j*.093,steel));
  }
  for(let i=0;i<9;i++){
    const x=-.423+i*.039,y=.2+.044*Math.sin(i*Math.PI/8);
    for(const [r,h,z,c] of [[.016,.124,.053,brass],[.019,.024,.048,iron],[.01,.05,-.03,steel]])
      tj.push(painted(new THREE.CylinderGeometry(r,r,h,8).rotateX(Math.PI/2).translate(x,y,z),c));
  }
  const rotor=new THREE.Mesh(rotaryBarrels(painted),mat());
  rotor.position.set(0,.02,-.36);
  turret.add(new THREE.Mesh(mergeGeometries(tj),mat()),rotor);
  turret.userData.muzzle = new THREE.Vector3(0,.02,-1.36);
  return { root, turret, rotor, ride: suspension(root.children[0]) };
}

// ---- grenades and projectiles
export function makeSticky() { // la pegajosa: a glowing blue spiky ball
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), new THREE.MeshBasicMaterial({ color: 0x3fd8ff })));
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 0), new THREE.MeshBasicMaterial({ color: 0x9ff4ff, wireframe: true, transparent: true, opacity: 0.7 })));
  return g;
}
export function makeRocket() {
  const g = new THREE.Group();
  const body = [
    painted(new THREE.CylinderGeometry(0.06, 0.06, 0.54, 8).rotateX(Math.PI / 2), [0.38, 0.42, 0.24]),
    painted(new THREE.ConeGeometry(0.064, 0.18, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.36), [1, 0.62, 0.1]),
    painted(new THREE.BoxGeometry(0.18, 0.015, 0.12).translate(0, 0, 0.22), [0.24, 0.26, 0.28]),
    painted(new THREE.BoxGeometry(0.015, 0.18, 0.12).translate(0, 0, 0.22), [0.24, 0.26, 0.28]),
  ];
  g.add(new THREE.Mesh(mergeGeometries(body), mat()));
  const plumeOuter = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.48, 7).rotateX(Math.PI / 2).translate(0, 0, 0.51), new THREE.MeshBasicMaterial({ color: 0xff6a18, transparent: true, opacity: 0.85 }));
  const plumeCore = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 6).rotateX(Math.PI / 2).translate(0, 0, 0.42), new THREE.MeshBasicMaterial({ color: 0xfff0a0 }));
  g.add(plumeOuter, plumeCore);
  return g;
}
export function makeNeedle() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.38, 5).rotateX(-Math.PI / 2).translate(0, 0, -0.14), new THREE.MeshBasicMaterial({ color: 0xff4fc0 })));
  g.add(new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.12, 5).rotateX(Math.PI / 2).translate(0, 0, 0.11), new THREE.MeshBasicMaterial({ color: 0xa2289a })));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.26, 5).rotateX(Math.PI / 2).translate(0, 0, -0.04), new THREE.MeshBasicMaterial({ color: 0xffd4f6 })));
  return g;
}
export function makePlasmaOrb(color = 0x7dff5a, radius = 0.24) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), new THREE.MeshBasicMaterial({ color })));
  g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(radius * 1.45, 0), new THREE.MeshBasicMaterial({ color: 0xe6ffe0, wireframe: true, transparent: true, opacity: 0.7 })));
  return g;
}
export function makeGrenadeRound(color = 0xff7b24) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.26, 8).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color })));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe6a0 })));
  return g;
}
export function makeBoltProj(color = 0xff9a3c) {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 5).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color })));
  g.add(new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.14, 5).rotateX(-Math.PI / 2).translate(0, 0, -0.22), new THREE.MeshBasicMaterial({ color: 0xffffff })));
  return g;
}
export function makeBleedRing() { // over a downed friend: a ring that empties as the bleed-out clock runs
  const g = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 32), new THREE.MeshBasicMaterial({ color: 0x220810, transparent: true, opacity: 0.6, depthTest: false, side: THREE.DoubleSide }));
  const fg = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 32, 1, 0, Math.PI * 2), new THREE.MeshBasicMaterial({ color: 0xff3d5a, depthTest: false, side: THREE.DoubleSide }));
  bg.renderOrder = 6; fg.renderOrder = 7; g.add(bg, fg);
  const cross = new THREE.Mesh(mergeGeometries([new THREE.PlaneGeometry(0.1, 0.36), new THREE.PlaneGeometry(0.36, 0.1)]), new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false, side: THREE.DoubleSide })); cross.renderOrder = 7; g.add(cross);
  g.userData.fg = fg; g.userData.k = 1;
  return g;
}
export function setBleed(ring, k) {
  k = Math.max(0, Math.min(1, k)); if (Math.abs(ring.userData.k - k) < 0.01) return; ring.userData.k = k;
  const fg = ring.userData.fg; fg.geometry.dispose(); fg.geometry = new THREE.RingGeometry(0.34, 0.42, 32, 1, Math.PI / 2, Math.max(0.001, Math.PI * 2 * k));
  fg.material.color.setRGB(1, 0.24 + 0.6 * k, 0.35 * k);
}

// ---- La Michoacana chili peppers and their powers (all original art)
export { makeChile } from './chilePickup.js';

// A festive carnival mallet: round candy-striped head, a little chile on top, a gold star on the face.
// An original shape — not a rectangular mascot mallet from any other game.
export function makeFiestaMallet() {
  const wood = [0.45, 0.28, 0.12], woodD = [0.32, 0.18, 0.08];
  const stripeA = [0.95, 0.15, 0.2], stripeB = [1, 0.85, 0.15], star = [1, 0.82, 0.2], chile = [0.15, 0.7, 0.25];
  const g = [
    B(0.09, 1.15, 0.09, 0, 0.5, 0, wood),
    B(0.12, 0.08, 0.12, 0, 0.04, 0, woodD),
    painted(new THREE.CylinderGeometry(0.32, 0.32, 0.42, 10).translate(0, 1.18, 0), stripeA),
    painted(new THREE.TorusGeometry(0.33, 0.05, 6, 12).translate(0, 1.18, 0), stripeB),
    painted(new THREE.TorusGeometry(0.22, 0.045, 6, 12).translate(0, 1.18, 0), stripeB),
    painted(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 10).translate(0, 1.38, 0), stripeB),
    painted(new THREE.CylinderGeometry(0.34, 0.34, 0.06, 10).translate(0, 0.98, 0), stripeB),
    painted(new THREE.ConeGeometry(0.08, 0.22, 6).translate(0, 1.52, 0), chile),
    painted(new THREE.CylinderGeometry(0.02, 0.025, 0.08, 5).translate(0, 1.66, 0), [0.2, 0.4, 0.12]),
    B(0.16, 0.16, 0.05, 0, 1.18, -0.34, star),
    B(0.06, 0.26, 0.05, 0, 1.18, -0.34, star),
    B(0.26, 0.06, 0.05, 0, 1.18, -0.34, star),
  ];
  const root = new THREE.Group();
  root.add(new THREE.Mesh(mergeGeometries(g), mat()));
  return root;
}

// The profile runs along a curved centreline in the YZ plane. Each ring
// describes height, depth, half-width and radius in the plane of the profile.
export function makeWaterHorse() {
  const sea=[.025,.39,.82], surf=[.19,.84,1], foam=[.81,1,1], deep=[.008,.09,.32];
  const water=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.81,depthWrite:false});
  function loft(profile,colour,side=0) {
    const pos=[], rgb=[], index=[], n=12;
    profile.forEach(([y,z,w,r],i)=>{
      const a=profile[Math.max(0,i-1)], b=profile[Math.min(i+1,profile.length-1)];
      const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
      for (let j=0;j<n;j++) {
        const theta=j*2*Math.PI/n, x=Math.cos(theta), v=Math.sin(theta);
        const up=-Math.sin(angle)*v;
        pos.push(side+x*w,y+r*up,z+r*Math.cos(angle)*v);
        const light=.69+.31*up, rim=Math.pow(Math.abs(v),6)*.55;
        for (const c of colour) rgb.push(c*light+rim);
        if (i) {
          const p=i*n+j,q=i*n+(j+1)%n;
          index.push(p-n,p,q,q,q-n,p-n);
        }
      }
    });
    const g=new THREE.BufferGeometry();
    g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));
    g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
    g.setIndex(index);
    return g;
  }
  const root=new THREE.Group();
  const mesh=(parent,...parts)=>{
    const m=new THREE.Mesh(mergeGeometries(parts),water);
    parent.add(m);
    return m;
  };
  const body=mesh(root,
    loft([[1.19,.97,0,0],[1.21,.83,.28,.3],[1.2,.58,.35,.39],[1.19,.19,.29,.32],
      [1.16,-.17,.33,.4],[1.2,-.55,.37,.43],[1.28,-.77,.25,.32],[1.4,-.9,0,0]],sea),
    loft([[1.22,-.46,.28,.28],[1.48,-.64,.31,.36],[1.75,-.79,.22,.27],
      [1.98,-.96,.16,.19],[2.02,-1.09,.09,.1]],sea),
    loft([[2,-.84,0,0],[1.94,-1.02,.2,.23],[1.89,-1.19,.18,.2],
      [1.76,-1.38,.12,.116],[1.69,-1.5,.139,.119],[1.65,-1.59,0,0]],surf),
    ...[-1,1].flatMap(s=>[
      loft([[2,-1,.069,.09],[2.15,-.99,.052,.06],[2.32,-1.05,0,0]],surf,s*.105),
      loft([[1.93,-1.27,0,0],[1.96,-1.236,.04,.042],[1.995,-1.2,0,0]],deep,s*.159),
      loft([[1.726,-1.49,0,0],[1.73,-1.52,.025,.033],[1.72,-1.55,0,0]],deep,s*.12),
    ]));
  const mane=mesh(root,...Array.from({length:8},(_,i)=>{
    const y=2.08-i*.077,z=-.96+i*.056;
    return loft([[y,z,.095,.08],[y+.074,z+.19,.074,.09],[y+.04,z+.4,.049,.058],
      [y+.09*Math.cos(i),z+.67+.095*Math.sin(i*4),0,0]],i%2 ? surf : foam,.05*Math.sin(i*2));
  }));
  const tail=mesh(root,...[-1,0,1].map(s=>loft([[0,0,.081,.11],[.09,.26,.115,.149],
    [.025,.53,.096,.12],[-.17,.81,.064,.088],[-.14+s*.15,1.26-.17*s,0,0]],s ? surf : foam,s*.07)));
  tail.position.set(0,1.39,.75);
  const legs=[];
  for (const rear of [false,true]) for (const side of [-1,1]) {
    const thigh=mesh(root,loft([[.27,0,0,0],[0,0,.153,.212],[-.26,0,.114,.13],
      [-.47,0,.068,.074],[-.59,0,.081,.085],[-.66,0,0,0]],sea));
    thigh.position.set(side*.21,1.15,rear ? .59 : -.54);
    const shin=mesh(thigh,loft([[.06,0,0,0],[0,0,.07,.075],[-.32,0,.043,.05],
      [-.46,.018,.057,.062],[-.5,0,0,0]],surf),
      loft([[-.41,.01,0,0],[-.47,.01,.067,.075],[-.56,-.03,.078,.105],[-.575,-.03,0,0]],foam));
    shin.position.y=-.58;
    legs.push({thigh,shin,rear,side});
  }
  root.userData.gallop=(phase,alpha)=>{
    water.opacity=alpha;
    body.rotation.x=.045*Math.sin(phase);
    mane.rotation.y=.135*Math.sin(phase*1.5);
    tail.rotation.x=.23*Math.cos(phase);
    tail.rotation.y=.28*Math.sin(phase*.5);
    for (const {thigh,shin,rear,side} of legs) {
      const beat=phase+side*.49+(rear ? Math.PI : 0);
      thigh.rotation.x=.81*Math.sin(beat)+(rear ? .18 : -.11);
      shin.rotation.x=(rear ? .92 : -1.31)*Math.max(0,Math.cos(beat))+(rear ? .16 : -.12);
    }
  };
  return root;
}

// Oak tepache barrel lying sideways along X so rotating around X rolls it down the stairs along Z.
// One wrap for the whole cask, with opposite stamps for the two stairheads.
function oakWrap() {
  const cv=document.createElement('canvas');
  cv.width=512; cv.height=1280;
  const ctx=cv.getContext('2d'), random=rng(1962);
  const oak=['#965226','#b36b32','#a75d2b','#c47d41','#ac602d'];
  for(let i=0;i<20;i++) {
    const y=i*64;
    ctx.fillStyle=oak[Math.floor(random()*oak.length)];
    ctx.fillRect(0,y,512,64);
    for(let j=0;j<110;j++) {
      const start=random()*512, h=y+random()*60+2;
      ctx.strokeStyle=random()<.5 ? 'rgba(46,18,4,.26)' : 'rgba(255,203,113,.22)';
      ctx.lineWidth=.4+random()*1.7;
      ctx.beginPath();
      ctx.moveTo(start-186,h);
      ctx.bezierCurveTo(start-46,h+random()*8,start+20,h-7*random(),start+137,h);
      ctx.stroke();
    }
  }
  for (const flip of [false,true]) {
    ctx.save();
    ctx.translate(256,flip ? 427 : 853);
    if (flip) ctx.rotate(Math.PI);
    ctx.fillStyle='#492015'; ctx.fillRect(-139,-47,278,94);
    ctx.strokeStyle='#edb95d'; ctx.lineWidth=4; ctx.strokeRect(-133,-41,266,82);
    ctx.textAlign='center'; ctx.font='900 55px Georgia, serif'; ctx.fillStyle='#ffe49a';
    ctx.fillText('TEPACHE',0,18,245);
    ctx.restore();
  }
  for(let i=0;i<20;i++) {
    ctx.fillStyle='#462511'; ctx.fillRect(0,i*64,512,3);
    ctx.fillStyle='rgba(255,211,147,.58)'; ctx.fillRect(0,i*64+3,512,1);
  }
  for(let i=0;i<5200;i++) {
    ctx.fillStyle=i%2 ? 'rgba(55,16,4,.28)' : 'rgba(255,205,136,.27)';
    ctx.fillRect(random()*512,random()*1280,random()*8,random()*1.9);
  }
  const map=new THREE.CanvasTexture(cv);
  map.wrapT=THREE.RepeatWrapping;
  map.colorSpace=THREE.SRGBColorSpace;
  map.anisotropy=4;
  return map;
}

export function makeBarrel(source) {
  if (source) {
    const copy=grounded(source.clone(),.55);
    copy.visible=true;
    copy.rotation.set(0,0,0);
    copy.userData.shared=true;
    return copy;
  }
  const root=grounded(new THREE.Group(),.55);
  const radius=x=>.411-.234*x*x;
  const oak=new THREE.CylinderGeometry(1,1,1,60,16,true).rotateZ(Math.PI/2);
  const {position,uv}=oak.attributes;
  for (let i=0;i<position.count;i++) {
    const x=position.getX(i), r=radius(x)-((i%61)%3===0 ? .005 : 0);
    position.setXYZ(i,x,r*position.getY(i),r*position.getZ(i));
    uv.setXY(i,x+.5,uv.getX(i)+.25);
  }
  oak.computeVertexNormals();
  const map=oakWrap();
  root.add(new THREE.Mesh(oak,new THREE.MeshPhongMaterial({map,bumpMap:map,bumpScale:.009,shininess:12,specular:0x241909})));
  const parts=[], iron=[.075,.081,.087], edge=[.27,.258,.22], brass=[.62,.324,.08];
  for(const side of [-1,1]) {
    const disc=new THREE.CylinderGeometry(.358,.358,.042,40).rotateZ(Math.PI/2);
    parts.push(painted(disc.translate(side*.479,0,0),[.32,.118,.037]));
    for(let i=-2;i<=2;i++) {
      const y=i*.121, width=2*Math.sqrt(.32**2-y*y);
      parts.push(B(.006,.007,width,side*.501,y,0,[.09,.033,.013]));
    }
    for (const d of [.314,.468]) {
      const x=d*side,r=radius(x)+.012,w=d<.4 ? .071 : .058;
      parts.push(painted(new THREE.CylinderGeometry(r,r,w,40).rotateZ(Math.PI/2).translate(x,0,0),iron));
      for (const k of [-1,1]) {
        const lip=new THREE.TorusGeometry(r,.006,5,40).rotateY(Math.PI/2);
        parts.push(painted(lip.translate(x+k*w/2,0,0),edge));
      }
      for (let j=0;j<12;j++) {
        const a=j*Math.PI/6;
        parts.push(painted(new THREE.SphereGeometry(.013,7,5).translate(x,r*Math.cos(a),r*Math.sin(a)),brass));
      }
    }
  }
  // The pineapple stopper turns with the barrel.
  parts.push(painted(new THREE.CylinderGeometry(.088,.092,.054,16).translate(0,.424,0),brass));
  for(let j=0;j<7;j++) {
    const leaf=new THREE.ConeGeometry(.033,.146,5).translate(0,.066,0).rotateZ(j ? .72 : 0);
    parts.push(painted(leaf.rotateY(j*Math.PI/3).translate(0,.445,0),[.11,.32+.045*j,.038]));
  }
  root.add(new THREE.Mesh(mergeGeometries(parts),new THREE.MeshPhongMaterial({
    vertexColors:true,specular:0x5b5144,shininess:38,
  })));
  return root;
}

// Thick molten Salsa Valentina puddle painted across a doorway or staircase step.
export function makeSalsaPuddle(radius = 1.75) {
  const mk = (r, color, opacity, y) => {
    const m = new THREE.Mesh(new THREE.CircleGeometry(r, 18).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
    m.position.y = y;
    m.renderOrder = 2;
    return m;
  };
  const root = new THREE.Group();
  const base = mk(radius, 0xb8160c, 0.84, 0.04);
  const core = mk(radius * 0.68, 0xee3b12, 0.9, 0.05);
  const rim = new THREE.Mesh(new THREE.RingGeometry(radius * 0.86, radius, 18).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xff6a1a, transparent: true, opacity: 0.72, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 }));
  rim.position.y = 0.045; rim.renderOrder = 2;
  root.add(base, core, rim);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3, d = radius * (0.28 + (i % 3) * 0.18);
    const seed = mk(0.08, 0xffd24a, 0.9, 0.055);
    seed.position.x = Math.cos(a) * d; seed.position.z = Math.sin(a) * d;
    root.add(seed);
  }
  root.userData.mats = root.children.map((c) => ({ mat: c.material, op: c.material.opacity }));
  return root;
}

// A chunk of what used to be somebody: three blocks at odd angles, with the colour baked into the vertices.
// Cheap enough to throw eight of them at a time when an enemy comes apart.
export function makeGib(color = [0.8, 0.3, 0.2], size = 0.22, seed = 0) {
  const lit = color.map((v) => Math.min(1, v * 1.3 + 0.04)), dark = color.map((v) => v * 0.55);
  const a = seed * 1.9, b = seed * 2.7;
  const g = [
    painted(new THREE.BoxGeometry(size, size * 0.72, size * 0.86).rotateY(a).rotateX(b), color),
    painted(new THREE.BoxGeometry(size * 0.64, size * 0.5, size * 0.68).rotateZ(a * 1.4).translate(size * 0.38, size * 0.24, -size * 0.18), lit),
    painted(new THREE.BoxGeometry(size * 0.52, size * 0.42, size * 0.44).rotateY(-b * 1.2).translate(-size * 0.34, -size * 0.2, size * 0.3), dark),
  ];
  return new THREE.Mesh(mergeGeometries(g), mat());
}

// Deployed one-shot tactical field (Carpa Escudo / Regenerador / Chispa EMP).
export function makeEquipField(kind, radius = 3.4) {
  const root = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.3, 0.16, 6).translate(0, 0.08, 0),
    new THREE.MeshBasicMaterial({ color: kind === 'burbuja' ? 0x52e6ff : kind === 'regenerador' ? 0x4dff9e : 0x7b7dff }),
  );
  root.add(base);
  if (kind === 'burbuja') {
    const dome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(radius, 1),
      new THREE.MeshBasicMaterial({ color: 0x52e6ff, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
    );
    const wire = new THREE.Mesh(
      new THREE.IcosahedronGeometry(radius, 1),
      new THREE.MeshBasicMaterial({ color: 0x9ef4ff, wireframe: true, transparent: true, opacity: 0.45, depthWrite: false }),
    );
    dome.position.y = 0.6; wire.position.y = 0.6;
    root.add(dome, wire);
    root.userData.dome = dome;
  } else {
    const col = kind === 'regenerador' ? 0x4dff9e : 0x7892ff;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius - 0.18, radius, 28).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.58, side: THREE.DoubleSide, depthWrite: false }),
    );
    ring.position.y = 0.06;
    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshBasicMaterial({ color: col, fog: false }),
    );
    core.position.y = 0.42;
    root.add(ring, core);
    root.userData.core = core; root.userData.ring = ring;
  }
  return root;
}
