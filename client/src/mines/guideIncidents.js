// The third and fourth shifts take turns putting the miner in reach of
// their guide. Only borrow the live guide's pose. HP and tools stay put.
import * as T from 'three';
import { BY_ID } from '../../../server/engine/creatures.js';
import { drawBug } from '../barn/sprite.js';
import { Facets } from '../valley/facets.js';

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
    const t = phase === 'ambush' ? e : 3.1;
    const rush = ease(t,.26,1.12), retreat = ease(t,1.12,2.22);
    const jump = ease(t,.6,1.12), down = ease(t,1.12,1.82);
    const near = ease(t,1.74,3.1);
    const nurse = phase === 'bandage' ? ease(e,0,.77) : 0;
    const relax = phase === 'bandage' ? ease(e,.77,1.79) : 0;
    const tremble = still ? 0 : .016*Math.sin(e*28)*down*(1-relax);
    const hit = still ? 0 : arc(ease(t,1.12,1.36));
    shot(.04*hit,1.33-.57*near,.32-.16*near,0,1.02-.56*near,-1.14,63-18*near,1.03-.38*near,.06*hit);
    wild.visible = retreat < 1;
    wild.position.set(.47-.38*rush+.7*retreat,1.27-.21*rush+.36*arc(retreat),-lerp(far,1.61,rush)-retreat);
    wild.scale.setScalar(.85+.41*rush-retreat);
    wild.rotation.z = -.17+.42*rush-2.72*retreat;
    const x = -.43+.52*jump-.27*down+.1*near+tremble;
    const y = .59+.47*jump-.69*down+.11*arc(down)+.15*relax;
    const at = guide(x,y,-1.13+.27*down,1+.21*near,.48*jump-1.19*down+.72*relax+tremble);
    if (!still) fx.sparks(at,t-1.12);
    patch.visible = phase === 'bandage';
    if (patch.visible) {
      patch.position.set(x+.146+.72*(1-nurse),y-.097,-.72);
      patch.rotation.z = .45-.77*relax;
      hand(patch.position.x+.144+.072*relax, y-.136-.044*relax,-.716,-.38,.36-.24*relax,.46);
      fx.hearts(at,e-.85,still);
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
