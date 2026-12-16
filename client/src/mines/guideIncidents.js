// The third and fourth shifts take turns putting the miner in reach of
// their guide. Only borrow the live guide's pose. HP and tools stay put.
import * as T from 'three';
import { BY_ID } from '../../../server/engine/creatures.js';
import { drawBug } from '../barn/sprite.js';
import { Facets } from '../valley/facets.js';
import { ambushDuration, interceptAt, strikes } from './guideTiming.js';

const { smoothstep: ease, lerp } = T.MathUtils;
const arc = x => Math.sin(Math.PI * x);

export function fendOff({ root, far, still, shot, guide, hand, fx }) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 192;
  drawBug(canvas.getContext('2d'), BY_ID.mantispa, { w: 192, h: 192, still: true });
  const map = new T.CanvasTexture(canvas);
  map.magFilter = T.NearestFilter;
  map.colorSpace = T.SRGBColorSpace;
  const wild = new T.Mesh(new T.PlaneGeometry(1.14,1.14),
    new T.MeshBasicMaterial({ map, transparent:true, alphaTest:.14, color:0xc1b38a }));
  root.add(wild);
  const strip = new Facets();
  strip.box(0,0,0,.235,.083,.018,0xe5d7a4);
  strip.box(0,0,.012,.075,.086,.013,0xffefcf);
  strip.box(0,0,.021,.017,.061,.013,0xbb3928);
  strip.box(0,0,.022,.054,.017,.013,0xbb3928);
  const patch = new T.Mesh(strip.geometry(),new T.MeshBasicMaterial({vertexColors:true}));
  patch.scale.setScalar(.58);
  root.add(patch);
  function draw(phase,e) {
    const t = phase === 'ambush' ? e : ambushDuration;
    const [first, second, third] = strikes;
    const jump = ease(t,interceptAt-.77,interceptAt);
    const down = ease(t,interceptAt,interceptAt+.95);
    const near = ease(t,interceptAt+1,ambushDuration);
    const tend = phase === 'bandage' ? ease(e,0,1.08) : 0;
    const relax = phase === 'bandage' ? ease(e,1.08,2.8) : 0;

    // The miner gets the glove up twice. On the third blow the arm
    // buckles. Leave an empty beat on the floor with the guide in view.
    const kneel = .19*ease(t,first,first+.54)+.24*ease(t,second,second+.66)+.57*ease(t,third,third+1.25);
    let rush = 0, jolt = 0, flinch = 0, guard = 0;
    for (const [i,hit] of strikes.entries()) {
      rush += ease(t,hit-.81,hit) - ease(t,hit+.07,hit+.93);
      const impact = arc(ease(t,hit,hit+.57));
      jolt += (i===1?-1:1)*impact;
      flinch += impact;
      guard += (1-.29*i)*(ease(t,hit-.57,hit) - ease(t,hit+.05,hit+.61));
    }
    const eye = 1.35-.69*kneel+.10*near;
    const sway = still ? 0 : jolt;
    shot(.053*sway,eye-.037*sway,.32-.16*near+.086*flinch,
      -.12*(kneel-jump),1.03-.45*kneel-.12*near,-1.14,63-18*near,1.03-.38*near,.088*sway);
    if (t < third+1) {
      hand(.39-.28*guard,eye-.56+.49*guard-.23*kneel,-.47+.13*flinch,-.36,.36+.52*guard,.64);
    }

    // It circles for one more pass. This time the guide cuts it off.
    const windUp = ease(t,third+.8,interceptAt-.83);
    const pounce = ease(t,interceptAt-.96,interceptAt);
    const retreat = ease(t,interceptAt,interceptAt+1.48);
    const side = 1-2*ease(t,first,first+.89)+2*ease(t,second,second+.92);
    const range = lerp(far,Math.min(far,2.44),ease(t,0,first));
    const bob = still ? 0 : .052*Math.sin(t*5)*(1-rush);
    wild.visible = retreat < 1;
    wild.position.set(side*(.43-.37*rush-.35*pounce)+.73*retreat,
      eye-.06+.24*windUp-.18*pounce+.48*arc(retreat)+bob,
      -lerp(range,.53,rush)+(range-1.42)*pounce-(far-1.42)*retreat);
    wild.scale.setScalar(1+.17*rush+.27*windUp-1.17*retreat);
    wild.rotation.z = side*(-.32+.4*rush)+.55*pounce-3.04*retreat;

    const fear = (.035+.22*kneel)*(1-jump);
    const tremble = still ? 0 : (.11*fear+.019*down)*(1-relax)*Math.sin(29*e);
    const stand = arc(ease(t,interceptAt+1.26,interceptAt+2.46));
    const x = -.32+.15*(kneel-jump)+.40*jump-.25*down+.044*near-.083*flinch+tremble;
    const y = .69-.365*kneel+.47*jump-.395*down+.104*arc(jump)+.092*stand+.087*relax-.069*flinch;
    const z = -1.13+.35*(kneel-jump)+.27*down;
    const lean = -.22*(kneel-jump)-.45*jump-.29*down+.34*stand+.71*relax+2*tremble;
    const at = guide(x,y,z,1+.21*near,lean);
    if (!still) fx.sparks(at,t-interceptAt);
    patch.visible = phase === 'bandage';
    if (patch.visible) {
      patch.position.set(x+.146+.72*(1-tend),y-.097,-.72);
      patch.rotation.z = .45-.77*relax;
      hand(patch.position.x+.144-.216*relax, y-.136-.093*relax,-.716-.105*relax,-.38,.36-.24*relax,.46);
      fx.hearts(at,e-1.83,still);
    }
    if (phase === 'hurt') return at;
  }
  return { draw, dispose() {} };
}

export function liftBeam({ root, still, shot, guide, hand, fx }) {
  // Pivot at the left end. The miner braces the timber in two lifts, then
  // holds it while the guide scrambles toward the lamp.
  const f = new Facets();
  f.box(.9,0,0,1.8,.18,.19,0x72442c);
  f.box(.88,.048,.095,1.74,.028,.01,0xa46a36);
  f.box(.64,-.036,.099,.81,.022,.012,0x382120);
  for (const x of [.14,1.41]) {
    f.box(x,0,0,.144,.202,.211,0x333332);
    f.box(x,0,.109,.061,.061,.023,0x918673);
  }
  const beam = new T.Mesh(f.geometry(),new T.MeshLambertMaterial({ vertexColors:true }));
  root.add(beam);
  const chips = Array.from({ length:14 }, (_,i) => {
    const chip = new T.Mesh(new T.DodecahedronGeometry(.026+(i%4)*.019),
      new T.MeshLambertMaterial({color:i%2 ? 0x73644c : 0x555546,flatShading:true}));
    root.add(chip);
    return chip;
  });
  function draw(phase,e,count) {
    const t = phase === 'cavein' ? e : 2.72;
    const drop = ease(t,.44,1.14), impact = arc(ease(t,1.14,1.43)), near = ease(t,1.2,2.71);
    const lift = phase === 'lever' ? (count-1+ease(e,.12,.81))/2 : count/2;
    const free = phase === 'loose' ? ease(e,.09,1.32) : 0;
    const tilt = -.22*(1-drop)+.114+.55*lift-.032*impact;
    const pivot = .163+2.56*(1-drop)+.138*impact;
    shot(0,1.17-.42*near,.38,0,1.04-.52*near,-1.13,64-13*near,1.03-.21*near,.04*impact);
    beam.position.set(-.87,pivot,-1.02);
    beam.rotation.z = tilt;
    for (let i=0;i<chips.length;i++) {
      const r = ease(t,.34+i*.044,1.28+i*.05);
      chips[i].position.set((i%2 ? 1 : -1)*(.21+.64*r)*(1-.06*(i%5)),.048+2.66*(1-r*r),-1.5+(i%4)*.22);
      chips[i].rotation.z = r*(i+1);
    }
    const tremble = still ? 0 : .018*Math.sin(e*22)*near*(1-free);
    const at = guide(-.11+.06*drop-.13*free,.61-.314*drop+.05*lift+.145*free+.212*arc(free)+tremble,
      -1.38+.91*free,1.04-.175*free,-.25*drop+.36*free+tremble);
    if (!still) fx.sparks(at,t-1.14);
    const grip = new T.Vector3(-.87+1.23*Math.cos(tilt),pivot+1.23*Math.sin(tilt),-.92);
    if (near) hand(grip.x+.08+.74*(1-near),grip.y-.09,grip.z,-.39,.27+.21*lift,.48);
    if (phase === 'loose') fx.hearts(at,e-.92,still);
    if (phase === 'pinned') return grip;
  }
  return { draw, dispose() {} };
}
