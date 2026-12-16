// The unmarked crosscut. A separate scene keeps the sealed wall between this
// passage and the pyramid, even when a portrait lens backs up into the tunnel.
import * as T from 'three';
import { Facets, randomStream, disposeTree } from '../valley/facets.js';
import { makeMiner } from '../valley/figures.js';
import { gauntlet } from './ritualActors.js';
import { makeScoutChase } from './scoutChase.js';
import { shaft7RockTexture } from './scene.js';

const chasePhases = ['snatch','thief','pursuit','fetch'];
export const pitPhases = ['approach','block','check','trust','collapse','reach','pull','safe',...chasePhases];
const { PI, sin, cos, max, min } = Math;
const { smoothstep, lerp, clamp } = T.MathUtils;
const V = T.Vector3;
const iron = 0x384258, edge = 0x849097, brass = 0xeab563, timber = 0x754136;
const wood = [0x865444,0xa36f4d,0xb97e52,0x9a6247,0x905636,0x724436];
const slate = [0x3b3546,0x4b475a,0x595464,0x423d50,0x383543,0x635763];

function paint(parent, f, cast=true) {
  const mesh = new T.Mesh(f.geometry(),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
  mesh.castShadow = cast;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function board(f, z, random) {
  const c = wood[Math.floor(random()*wood.length)];
  f.box(0,-.091,z,3.25,.18,.381,c);
  // Split grain, the occasional knot and square forged spikes on either rail.
  for (let i=0; i<11; i++) {
    const x = (random()-.5)*2.72, d = z+(random()-.5)*.31;
    f.tri(new V(x-.33,.001,d),new V(x+.24,.001,d+.009),new V(x-.04,.001,d+.023),c,random()>.15?.61:1.32);
  }
  for (const s of [-1,1]) {
    f.box(1.27*s,.006,z,.064,.019,.068,iron);
    f.box(1.27*s,.017,z,.036,.006,.036,edge);
  }
}

// Continue the working shaft's tiled rock and acid seams through the crosscut.
// Flat, boxy walls and square drips match the walk down. The deck is still a
// set of individual sleepers so the rescue can tear out a span.
function crosscut(scene, rand) {
  const wall = new T.MeshLambertMaterial({map:shaft7RockTexture(rand), side:T.DoubleSide});
  wall.emissiveMap=wall.map;
  wall.emissive.set(0x92b376);
  function plane(x,y,z,w,h,ry=0,rx=0) {
    const g = new T.PlaneGeometry(w,h);
    const uv=g.attributes.uv;
    for (let i=0;i<uv.count;i++) uv.setXY(i,uv.getX(i)*w/2.2,uv.getY(i)*h/2.6);
    const m = new T.Mesh(g,wall);
    m.position.set(x,y,z);
    m.rotation.set(rx,ry,0);
    scene.add(m);
  }
  for (const s of [-1,1]) plane(s*2.09,-2.95,1.1,13.2,13,-s*PI/2);
  plane(0,1.42,-4.997,4.2,4.26);
  plane(0,3.52,1.1,4.2,13.2,0,PI/2);
  plane(0,-4.63,-1.09,4.2,9.2);
  // A few drops from the ceiling catch the headlamp as they fall.
  const drips = new T.InstancedMesh(new T.BoxGeometry(.033,.074,.033),
    new T.MeshBasicMaterial({color:0xafff43}), 22);
  const points = Array.from({length:drips.count},(_,i)=>[(i%2?-1:1)*(1.42+.55*rand()),rand()*8-4,rand()*3]);
  const matrix = new T.Matrix4();
  drips.frustumCulled=false;
  scene.add(drips);
  return t => {
    points.forEach(([x,z,offset],i)=>{
      const age=(t+offset)%2.9;
      drips.setMatrixAt(i,matrix.makeTranslation(x,3.49-4.9*age*age,z));
    });
    drips.instanceMatrix.needsUpdate=true;
  };
}

function deckTexture(rand) {
  const cv=document.createElement('canvas');
  cv.width=cv.height=64;
  const g=cv.getContext('2d');
  g.fillStyle='#c7c7c7';
  g.fillRect(0,0,64,64);
  for (let i=0;i<560;i++) {
    const shade=70+Math.floor(185*rand());
    g.fillStyle='rgb('+shade+','+shade+','+shade+')';
    g.fillRect(Math.floor(rand()*64),Math.floor(rand()*64),1+Math.floor(6*rand()),1);
  }
  const grain=new T.CanvasTexture(cv);
  grain.magFilter=grain.minFilter=T.NearestFilter;
  grain.wrapS=grain.wrapT=T.RepeatWrapping;
  grain.generateMipmaps=false;
  grain.colorSpace=T.SRGBColorSpace;
  return mesh => {
    const {position:p,normal:n}=mesh.geometry.attributes;
    const uv=new T.BufferAttribute(new Float32Array(p.count*2),2);
    for (let i=0;i<p.count;i++) {
      const x=Math.abs(n.getX(i))>.7?p.getZ(i):p.getX(i);
      const y=Math.abs(n.getY(i))>.7?p.getZ(i):p.getY(i);
      uv.setXY(i,x*.51,y*.61);
    }
    mesh.geometry.setAttribute('uv',uv);
    mesh.material.map=grain;
    mesh.material.color.set(0xb2ac8b);
    return mesh;
  };
}

function excavate(scene, shaft7) {
  const rand = randomStream(131994);
  const pick = a => a[Math.floor(rand()*a.length)];
  const rock = new Facets(), deck = new Facets(), rear = new Facets(), braces = new Facets();
  const surface = shaft7 ? deckTexture(rand) : mesh => mesh;
  const drops = shaft7 && crosscut(scene,rand);
  if (!shaft7) for (let row=0;row<7;row++) for (let k=-4;k<=4;k++) {
    const x = (k+.5*(row%2))*.94;
    rock.box(x,.25+row*.51,-5.22,.921,.491,.3+rand()*.1,pick(slate));
  }
  if (!shaft7) for (let i=0;i<16;i++) {
    const z = -5.65+i*.78;
    for (const s of [-1,1]) {
      for (let j=-4;j<4;j++) {
        rock.oval((3.44+rand()*.32)*s,j*1.54-.38,z,.96+rand()*.21,1.44,.99,pick(slate),6,4,.17);
      }
    }
    rock.oval(0,4.56,z,4.8,.91,1.21,pick(slate),6,3,.12);
  }
  if (!shaft7) for (let j=0;j<8;j++) for (let i=-2;i<=2;i++) {
    rock.oval(i*1.26,-1.6-j*1.33,-1.53,.96,1.44,1.27,pick(slate),6,4,.2);
  }
  // A bulkhead with crossed timbers and the last surveyor's brass plate.
  braces.box(0,1.38,-4.87,2.62,2.74,.16,iron);
  for (let i=-4;i<=4;i++) braces.box(i*.281,1.32,-4.76,.262,2.46,.11,0x52556a);
  braces.box(0,2.8,-4.76,2.94,.19,.33,timber);
  for (const s of [-1,1]) {
    braces.box(1.38*s,1.3,-4.76,.21,2.83,.33,timber);
    braces.box(0,1.27,-4.58+.075*s,3.19,.24,.116,pick(wood),.762*s);
    for (const j of [-1,1]) braces.box(1.03*s,1.27+1.02*j,-4.431,.071,.072,.08,edge);
  }
  braces.box(0,1.27,-4.35,.925,.682,.141,brass);
  braces.box(0,1.27,-4.268,.838,.606,.023,0x291921);
  if (shaft7) {
    // Green survey paint and black diagonal hazard bars mark the working shaft.
    for (const side of [-1,1]) braces.box(-.183+side*.082,1.27,-4.25,.052,.365,.022,0xbeff77,-side*.457);
    for (const y of [.24,2.41]) {
      braces.box(0,y,-4.39,2.66,.162,.095,iron);
      for (let i=-7; i<=7;i++) braces.box(.169*i,y,-4.33,.084,.176,.024,0xedce44,-.481);
    }
  } else for (const s of [-1,1]) braces.box(-.251,1.27,-4.25,.046,.354,.022,brass,s*.47);
  for (const i of shaft7 ? [0,1] : [-1,0,1]) {
    braces.box(.112+.149*i,1.27,-4.249,.054,.312,.018,shaft7 ? 0xbeff77 : brass);
    for (const s of [-1,1]) braces.box(.112+.149*i,1.27+s*.158,-4.249,.124,.057,.018,shaft7 ? 0xbeff77 : brass);
  }
  // The front six sleepers can separate from the supports independently.
  for (let i=-13;i<15;i++) if (i<0 || i>=6) board(i>=6 ? rear : deck,i*.4+.2,rand);
  for (const s of [-1,1]) {
    deck.box(1.27*s,-.34,.16,.25,.34,11.9,timber);
    for (let j=-2;j<=2;j++) {
      const z = j*2.35-.64;
      braces.box(s*1.91,.768,z,.277,5.22,.297,timber);
      braces.box(s*1.79,.87,z+.131,.03,4.3,.026,0xba7d4a);
      braces.box(s*1.51,2.95,z,1.47,.241,.24,pick(wood),.784*s);
      braces.box(s*1.512,-.947,z,1.887,.23,.26,timber,-.79*s);
      for (const y of [-.33,.25,2.62,3.29]) {
        braces.box(s*1.91,y,z,.31,.136,.33,iron);
        braces.box(s*1.91,y,z+.171,.064,.072,.039,brass);
      }
      if (s===1) braces.box(0,3.39,z,4.233,.291,.301,0x986042);
    }
    for (let i=-2;i<=2;i++) {
      const z = i*2;
      deck.box(1.5*s,.378,z,.123,.91,.141,0x885037);
      deck.box(1.5*s,.831,z,.153,.092,.166,iron);
      deck.rod([1.5*s,.733,z],[1.5*s,.656,z+1],.028,.028,0xb48050,7);
      deck.rod([1.5*s,.656,z+1],[1.5*s,.733,z+2],.028,.028,0xba8352,7);
    }
    for (let j=0;j<9;j++) {
      braces.box(1.978*s,-2.11-j*1.51,.54,.18,.182,4.36,iron);
      braces.box(1.97*s,-2.27-j*1.51,.118,.22,1.71,.236,timber);
    }
    // Abandoned cable bundles, ferrules and a pair of signal wires.
    for (const y of [2.37,2.58]) for (let j=0;j<24;j++) {
      const point = i => [s*1.71,y-.12*sin(i*PI/4)**2,-5.34+i*.44];
      braces.rod(point(j),point(j+1),.031,.031,y>2.5?iron:0xa66539);
    }
  }
  for (let i=0;i<29;i++) {
    const x = rand()*3.13-1.56;
    const a = new V(x,-.039,0), b = new V(x+.137,-.163,.013);
    deck.tri(a,b,new V(x+.064,-.06-rand()*.208,rand()*.31),pick(wood),1.19);
  }
  if (!shaft7) paint(scene,rock,false);
  const supports = paint(scene,braces);
  if (shaft7) supports.material.color.set(0xb9b388);
  surface(paint(scene,deck));
  const behind=surface(paint(scene,rear));
  const broken = [];
  for (let i=0;i<6;i++) {
    const slab = new Facets();
    board(slab,0,rand);
    for (let j=0;j<8;j++) slab.rod([rand()-.5,-.15,.02],[rand()-.5,-.3,.13],.021,.002,brass);
    broken.push(surface(paint(scene,slab)));
  }
  return (e,t) => {
    if (drops) drops(t);
    behind.visible=e<1.39;
    broken.forEach((part,i) => {
      const f = max(0,e-.28-Math.abs(i-2)*.056);
      const s = i%2===1 ? 1 : -1;
      part.visible = e<1.39;
      part.position.set(s*f*.28,-(5+i*.77)*f*f,.2+.4*i+.34*f*s);
      part.rotation.set(s*f*(1.11+i*.69),.33*f*s,s*(2.67-i*.3)*f);
    });
  };
}

function illumination(scene, shaft7) {
  const light = (l,x,y,z) => {
    l.position.set(x,y,z);
    scene.add(l);
    return l;
  };
  scene.add(shaft7 ? new T.AmbientLight(0x3a5a2a,.55) : new T.HemisphereLight(0xb8c9ff,0x7f5e63,.91));
  const key = light(new T.DirectionalLight(shaft7 ? 0xd9ffc2 : 0xffdfb4,shaft7 ? .94 : 1.84),-1.5,3,2.51);
  key.castShadow = true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-3,right:3,bottom:-3,top:3,near:.1,far:9});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.normalBias=.012;
  key.shadow.bias=-.0004;
  light(new T.PointLight(shaft7 ? 0x91ff39 : 0x72e9ff,shaft7 ? 6.2 : 8,5),.52,1.41,-3.27);
  const lamp = light(new T.PointLight(shaft7 ? 0xd9ffc2 : 0xffbe6f,3,shaft7 ? 7 : 4,shaft7 ? 1.6 : 2),0,1.5,1);
  const below = light(new T.PointLight(shaft7 ? 0x80ff39 : 0x51bcff,2,4),-.72,-1.36,1.09);
  if (shaft7) {
    light(new T.PointLight(0xb7e594,5.1,7,1.6),0,1.84,3.08);
    return {lamp,below,key};
  }
  const lenses = new Facets(), cage = new Facets();
  const tex=document.createElement('canvas');
  tex.width=tex.height=96;
  const ctx=tex.getContext('2d');
  const gradient=ctx.createRadialGradient(48,48,0,48,48,48);
  gradient.addColorStop(0,'rgba(255,226,161,.84)');
  gradient.addColorStop(.33,'rgba(255,164,70,.23)');
  gradient.addColorStop(1,'rgba(252,123,63,0)');
  ctx.fillStyle=gradient;
  ctx.fillRect(0,0,96,96);
  const aura=new T.SpriteMaterial({map:new T.CanvasTexture(tex),transparent:true,
    depthWrite:false,blending:T.AdditiveBlending});
  aura.map.colorSpace=T.SRGBColorSpace;
  for (const [x,y,z] of [[-1.4,1.59,-.53],[1.43,1.63,-2.88],[1.43,.676,-.49]]) {
    cage.rod([x,y+.28,z],[Math.sign(x)*1.91,y+.33,z-.11],.033,.034,iron);
    for (const s of [-1,1]) cage.rod([x,y+s*.173,z],[x,y+s*.229,z],.172,.118,brass,10);
    for (let i=0;i<6;i++) {
      const p = x+.143*cos(i*PI/3), q = z+.143*sin(i*PI/3);
      cage.rod([p,y-.17,q],[p,y+.17,q],.013,.013,iron);
    }
    lenses.oval(x,y,z,.13,.28,.13,0xffebaa,10);
    const glow=new T.Sprite(aura);
    glow.position.set(x,y,z+.142);
    glow.scale.set(1.74,1.74,1);
    scene.add(glow);
    light(new T.PointLight(0xffab48,5.7,3.9),x,y,z+.18);
  }
  paint(scene,cage,false);
  scene.add(new T.Mesh(lenses.geometry(),new T.MeshBasicMaterial({vertexColors:true})));
  return {lamp,below,key};
}

// The tag is printed locally and travels with the brass eyelet on the line.
function dogTag() {
  const canvas = document.createElement('canvas');
  canvas.width=512;
  canvas.height=176;
  const map = new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const mesh = new T.Mesh(new T.PlaneGeometry(.605,.218),new T.MeshBasicMaterial({
    map,side:T.DoubleSide,transparent:true,alphaTest:.2,
  }));
  let last;
  return {
    mesh,
    print(name) {
      if (last===name) return;
      last=name;
      const c=canvas.getContext('2d');
      c.clearRect(0,0,512,176);
      c.beginPath();
      c.roundRect(2,2,508,172,25);
      c.fillStyle='#d49143';
      c.fill();
      c.lineWidth=6;
      c.strokeStyle='#ffe19d';
      c.stroke();
      c.fillStyle='#0c0a06';
      c.textAlign='center';
      c.font='900 134px monospace';
      c.fillText(name,256,127,423);
      for (const x of [26,486]) {
        c.beginPath();
        c.arc(x,88,12,0,PI*2);
        c.fill();
      }
      map.needsUpdate=true;
    },
  };
}

function returnLine(scene) {
  const reel = new T.Group();
  const knot = new T.Group();
  scene.add(reel,knot);
  const rope = new Facets();
  const strand = i => [.017*cos(i*.47),i/64,.017*sin(i*.47)];
  for (let i=0;i<64;i++) {
    rope.rod(strand(i),strand(i+1),.019,.019,0xffd185,6);
    const [a,b,c]=strand(i), [x,y,z]=strand(i+1);
    rope.rod([-a,b,-c],[-x,y,-z],.019,.019,0xc47b33,6);
  }
  paint(reel,rope);
  const loop = new Facets();
  for (let i=0;i<24;i++) {
    const p = n => [.113*sin(n*PI/12),.131*cos(n*PI/12)-.14,0];
    loop.rod(p(i),p(i+1),.022,.022,brass,7);
  }
  for (let j=0;j<4;j++) loop.rod([0,-.022+j*.03,0],[0,.006+j*.03,0],.056,.056,j===1 ? brass : 0xa64332,9);
  paint(knot,loop);
  const tag = dogTag();
  knot.add(tag.mesh);
  tag.mesh.position.set(0,.206,.057);
  const axis = new V(0,1,0), dir = new V();
  return (top,bottom,name,t) => {
    knot.visible = reel.visible = !!top;
    if (!top) return;
    tag.print(name);
    knot.position.copy(bottom);
    knot.rotation.z=.11*sin(t*2.34);
    reel.position.copy(bottom);
    dir.subVectors(top,bottom);
    reel.scale.y=dir.length();
    reel.quaternion.setFromUnitVectors(axis,dir.normalize());
  };
}

function atmosphere(scene, shaft7) {
  const rand = randomStream(8247);
  const geometry = new T.BufferGeometry();
  const pos = new T.Float32BufferAttribute(new Float32Array(990),3);
  geometry.setAttribute('position',pos);
  const dust = new T.Points(geometry,new T.PointsMaterial({
    color:shaft7 ? 0xcdff70 : 0xffdd9c,size:.028,transparent:true,blending:T.AdditiveBlending,opacity:shaft7 ? .36 : .63,depthWrite:false,
  }));
  dust.frustumCulled=false;
  scene.add(dust);
  const start = Array.from({length:pos.count},()=>new V(4*rand()-2,rand()*3.89-1,6*rand()-4));
  return (t,crack) => {
    for (const [i,p] of start.entries()) {
      if (i<135) pos.setXYZ(i,p.x+.139*sin(t*.71+i),p.y+.23*sin(t*.5+i),p.z);
      else pos.setXYZ(i,p.x*.62,crack ? (.51+p.y)*crack-4*crack*crack:-9,.84+.33*p.z+1.14*crack);
    }
    geometry.setDrawRange(0,shaft7 && !crack ? 39 : pos.count);
    pos.needsUpdate=true;
  };
}

function affection(scene) {
  const shape = new T.Shape();
  shape.moveTo(0,-.11);
  shape.bezierCurveTo(-.21,.034,-.06,.155,0,.051);
  shape.bezierCurveTo(.06,.155,.21,.034,0,-.11);
  const heart=new T.Mesh(new T.ExtrudeGeometry(shape,{depth:.019,bevelSize:.006,bevelThickness:.006,bevelSegments:1}),
    new T.MeshBasicMaterial({color:0xfc596f}));
  const hearts=[heart,heart.clone(),heart.clone()];
  scene.add(...hearts);
  return (safe,e,center,camera,still) => {
    const narrow = safe ? 1-smoothstep(camera.aspect,.6,1) : 0;
    hearts.forEach((h,i)=>{
      const a = still ? .27+.111*i : (e-.93-i*.39)%3.58;
      h.visible = safe && a>0 && a<1.74 && (!still || i<2);
      if (!h.visible) return;
      h.position.copy(center);
      // The guide is left of centre beside the miner’s glove.
      h.position.x += (i===1 ? -1+.32*narrow : 1)*(.36+.07*sin(2.3*a+i));
      h.position.y += .091+.54*a;
      h.position.z += .119;
      h.scale.setScalar((.73+.16*i)*smoothstep(a,0,.26)*(1-smoothstep(a,1.14,1.74)));
      h.quaternion.copy(camera.quaternion);
      h.rotateZ(.23*sin(4*a+i));
    });
  };
}

// The cursed men are pulled in unison, boots skidding over the boards.
// The scout hits the brass socket on the middle coat. The other two feel it.
function standGuard(crew, hero, camera, lamp, t, e, still) {
  crew.root.visible = e < 2.97;
  const advance = smoothstep(e,.07,1.51);
  const impact = smoothstep(e,1.53,1.81);
  const retreat = smoothstep(e,1.68,2.97);
  const kick = sin(PI*impact);
  const leap = clamp((e-1.06)/.98,0,1);
  const jump = 4*leap*(1-leap);
  const chase = smoothstep(e,.68,1.54);
  const back = smoothstep(e,1.58,2.24);
  const landing = sin(PI*smoothstep(e,2,2.37));
  const settle = smoothstep(e,2.44,3.54);
  const y = hero.standing + jump*(1.32-hero.standing) - .082*landing;
  const z = 1.29 - 1.27*chase + .57*back;
  hero.group.visible = true;
  hero.pose(t,0,{
    x:.52*(1-chase) - .07*back, y, z, yaw:-.41, pitch:-.18*jump, roll:.19*jump + .02*sin(t*27)*settle,
    gazeUp:.27, hang:0, reach:0, flinch:kick*.13, slip:0, plead:.16+.23*settle,
    scramble:advance-back, reduced:still,
  });
  for (const [i,{ body, head, arm, end }] of crew.actors.entries()) {
    const s = i-1, side = Math.abs(s);
    const pulled = smoothstep(e,.05+.14*side,1.46+.07*side);
    const jerk = sin(PI*smoothstep(e,1.54+.09*side,2.16+.06*side));
    const rise = pulled - retreat;
    const pace = sin(PI*pulled)*sin(pulled*PI*5+s);
    body.position.set(s*(1.09+.12*jerk)+.031*pace,.024+.11*jerk+.04*Math.abs(pace),-3.77+3.23*pulled-.38*side-.64*impact-3.07*retreat);
    body.rotation.set(.086*rise-.39*jerk,-.31*s,.09*jerk*(s||1)+.03*pace);
    head.rotation.x=.12*rise-.21*jerk;
    arm.rotation.x=-.19-.61*rise-.41*jerk;
    arm.rotation.z=s*.22*rise;
    body.localToWorld(i===2 ? end.set(0,1.29,.48) : end.set(0,1.353,.354));
  }
  if (crew.root.visible) crew.threads(t,crew.actors,{threadsOnly:true, release:0, wind:0, gap:0, reduced:still});
  const distance=max(3.32,3.5/camera.aspect)/(2*Math.tan(PI*camera.fov/360));
  const d=lerp(distance, max(1.89,1.52/camera.aspect)/(2*Math.tan(PI*camera.fov/360)),settle);
  lamp.position.set(-.52,1.63,1.68);
  lamp.intensity=5+5*kick;
  camera.position.set(.43*(1-settle)*smoothstep(camera.aspect,.48,1.16),1.67-.79*settle,d-.2+.82*settle-.35*advance+.35*back);
  camera.lookAt(-.052,lerp(.96,hero.standing-.14,settle),-.18+.75*settle);
  if (!still) camera.rotateZ(-.024*kick);
  camera.updateMatrixWorld();
  hero.faceCamera(camera);
}

export function makePitScene(minerModel, { shaft7=false, crew }={}) {
  const scene=new T.Scene();
  scene.background=new T.Color(shaft7 ? 0x020402 : 0x070916);
  scene.fog=shaft7 ? new T.Fog(0x020402,3.75,13.8) : new T.FogExp2(0x11182e,.127);
  if (crew) scene.add(crew.root);
  const breakFloor=excavate(scene,shaft7);
  const {lamp,below,key}=illumination(scene,shaft7);
  const line=returnLine(scene), dust=atmosphere(scene, shaft7), hearts=affection(scene);
  const miner=makeMiner('shaft13',minerModel,{jacket:0x345266});
  miner.mesh.castShadow=miner.mesh.receiveShadow=true;
  const left=gauntlet();
  left.mesh.scale.set(-.8,.8,.8);
  scene.add(miner.mesh,left.mesh);
  if (shaft7) {
    // Cover the stitched number on the valley miner's pack. This patch is
    // attached to the same moving bone and faces back down the tunnel.
    const patch=new Facets();
    patch.box(0,0,0,.169,.138,.014,brass);
    patch.box(0,0,-.009,.152,.121,.008,0x173525);
    for (const s of [-1,1]) {
      patch.box(.03+.015*s,0,-.017,.015,.085,.008,0xe5ffaa,-s*.39);
      patch.box(-.034+.015*s,0,-.017,.015,.085,.008,0xe5ffaa);
    }
    paint(miner.pack,patch,false).position.set(0,-.236,-.248);
  }
  const aim=new V(),anchor=new V(),ring=new V(),hit=new V();
  let chase;

  function draw(camera,hero,hand,{phase,time:t,elapsed:e,stomps,bug,dt,still}) {
    if (shaft7) {
      camera.fov=lerp(70,54,smoothstep(camera.aspect,.48,1.18));
      camera.updateProjectionMatrix();
    }
    if (phase==='block' || phase==='check') {
      breakFloor(0,t);
      line(null);
      miner.mesh.visible=left.mesh.visible=hand.mesh.visible=false;
      hearts(false);
      dust(t,0);
      standGuard(crew,hero,camera,lamp,t,phase==='block' ? e : 3.55,still);
      if (phase==='check') return hit.copy(hero.eyePoint);
      return;
    }
    if (crew) crew.root.visible=false;
    if (chasePhases.includes(phase) && hero) {
      chase ??= makeScoutChase(scene);
      breakFloor(0,t);
      line(null);
      left.mesh.visible=false;
      hearts(false);
      dust(t,0);
      lamp.position.set(-.45,1.45,1.18);
      lamp.intensity=4;
      below.intensity=1.3;
      const point=chase(camera,hero,hand,miner,{phase,time:t,elapsed:e,stomps,bug,dt,still});
      if (point) return hit.copy(point);
      return;
    }
    if (chase) chase.group.visible=false;
    const approach=phase==='approach', collapse=phase==='collapse', pull=phase==='pull';
    const trust=phase==='trust', safe=phase==='safe'||trust, reach=phase==='reach';
    const up=collapse && e>=1.39;
    const walk=approach ? 1-smoothstep(e,0,2.69) : 0;
    const crack=approach || trust ? 0 : collapse ? e : 3;
    const tumble=collapse ? smoothstep(e,.28,1.38) : 0;
    const effort=pull ? sin(PI*smoothstep(e,.27,1.26)) : 0;
    const grip=pull ? smoothstep(e,.06,.27)*(1-smoothstep(e,1.12,1.35)) : 0;
    const level=clamp((pull ? stomps-1+smoothstep(e,.32,1.18) : safe ? 3 : reach ? stomps : 0)/3,0,1);
    const nuzzle=safe ? smoothstep(e,.35,.97)*(1-smoothstep(e,1.53,2.46)) : 0;
    const tap=trust ? smoothstep(e,.51,1.09) : safe && !still
      ? 1-smoothstep(min(Math.abs(e-1.45),Math.abs(e-1.72)),.015,.126) : 0;
    const lowered=reach && stomps===0 ? smoothstep(e,0,.7) : reach || pull ? 1 : 0;
    const firstPerson=up || reach || pull;
    const bind=up ? smoothstep(e,1.39,1.9) : reach || pull ? 1 : 0;
    const sway=.035*sin(t*2.54);
    const stance=hero?.standing || .44;
    // The creature stays just ahead of the lantern. Only the boards under the
    // miner give way. The cut switches to their eyes when the left hand catches.
    const scramble=collapse ? smoothstep(e,.05,.62) : approach ? 0 : 1;
    const onDeck=!safe && !firstPerson;
    const x=onDeck ? .42-.59*scramble : safe ? -.097+.116*nuzzle : -.18;
    const y=stance+.014*sin(t*2.31) + (onDeck ? .35*sin(PI*scramble) : safe ? -.092*nuzzle : -.061*effort);
    const z=onDeck ? .91+1.29*walk-.84*scramble : trust ? .59+.148*nuzzle : safe ? -.43+.148*nuzzle : .09-.112*effort;
    anchor.set(.257+.02*sin(t*2.94),.136-.143*lowered+.23*effort,.305-.054*effort);
    if (hero) {
      hero.group.visible=true;
      hero.pose(t,dt,{
        x,y,z, yaw: onDeck ? -.68+.76*scramble : safe ? .46 : .27,
        roll: -.067+.063*sin(t*2.3)+.202*nuzzle+.049*tap,
        pitch: .03+.12*bind-.21*effort,
        gazeUp: safe ? .11-.33*nuzzle : onDeck ? .2-.34*scramble : -.42+.41*level,
        hang:0,reach:bind,anchor,flinch:0,slip:0,plead:safe ? .34 : .27,tap,
        scramble: .87*sin(PI*walk)+.72*sin(PI*scramble)+.23*effort,reduced:still,
      });
    }
    breakFloor(crack,t);
    dust(t,max(0,crack-.28));
    miner.mesh.visible=onDeck;
    if (onDeck) {
      miner.mesh.position.set(-.46+.174*tumble,-2.08*tumble*tumble,.99+1.32*walk-.131*tumble);
      miner.mesh.rotation.set(-.12*tumble,PI-.45+.47*tumble,-.23*tumble);
      if (!collapse || e<.28) {
        miner.pose(t,dt,1.31*sin(walk*PI),{},still);
        miner.land(collapse ? smoothstep(e,0,.28) : 0,.13,0);
      } else miner.fall(e,tumble,.49*tumble,0,smoothstep(e,1,1.35));
      miner.lampPosition(lamp.position);
    } else lamp.position.set(-.53,-.397+level*1.38,1.14);
    lamp.intensity=onDeck ? 4 : 2.87+effort;
    below.intensity=2.31+.27*sin(t*3.1)+1.33*effort;

    left.mesh.visible=firstPerson;
    hand.mesh.visible=firstPerson || safe;
    if (firstPerson) {
      left.mesh.position.set(-.72,.058,.099);
      left.mesh.rotation.set(.24,.61,.91);
      left.close(.97);
      const extra=stomps===0 ? 1-lowered : 0;
      ring.set(.25+sway,-.521+.256*level+.425*extra+.147*effort,.59-.059*effort);
      line(lowered>.2 ? anchor : null,ring,bug?.name || 'Barn',t);
      hand.mesh.scale.setScalar(.83);
      hand.mesh.position.set(.719-.283*grip,-.888+.26*level+.139*effort+.094*grip,.81-.192*grip);
      hand.mesh.rotation.set(-.19,-.73,-.81);
      hand.close(.16+.84*grip);
    } else {
      line(null);
      if (safe) {
        const rub=smoothstep(e,0,.66);
        hand.mesh.scale.setScalar(.82);
        hand.mesh.position.set(.39+.81*(1-rub)-.067*nuzzle,
          y-(hero?.upright ? .292 : .219)+.021*nuzzle+.015*sin(t*4.8)-.014*tap,z+.195);
        hand.mesh.rotation.set(.16,-.49,-.047-.045*nuzzle);
        hand.close(.117+.192*nuzzle);
      }
    }

    // Keep the rescue in the upper portion of the frame. Narrow viewports back
    // up only far enough to show both hands, preserving the bug's expression.
    function shot(cx,cy,cz,yaw,tilt,height,width) {
      const d=max(height,width/camera.aspect)/(2*Math.tan(PI*camera.fov/360));
      aim.set(cx,cy,cz);
      camera.position.set(sin(yaw)*cos(tilt),sin(tilt),cos(yaw)*cos(tilt)).multiplyScalar(d).add(aim);
      camera.lookAt(aim);
    }
    if (onDeck && collapse && e>.31) {
      // Cut under the beams. A wider field of view keeps the whole broken
      // span in frame without taking the lens through the rock ceiling.
      camera.fov = camera.aspect<.75 ? 74 : 59;
      camera.updateProjectionMatrix();
      aim.set(-.147,.249-.851*tumble,.73);
      camera.position.set(.53,2.66-.543*tumble,1.99-.313*tumble);
      camera.lookAt(aim);
      camera.rotateZ(.119*tumble);
    } else if (onDeck) {
      shot(.035,.435,1.28*walk+.82,.085,.132,3.46,2.33);
    } else if (firstPerson) {
      const shock=up ? 1-smoothstep(e,1.39,1.93) : 0;
      shot(0,-.379+.121*level,.234,-.056+.044*effort,-.301+.56*level,
        2.987-.37*level+.22*shock,1.87);
      camera.rotateZ(.117*shock+.032*effort);
    } else {
      const close = trust ? smoothstep(e,0,1.03) : 1;
      shot(.06-.112*(1-close),stance-.101-.039*(1-close),z+.092,-.157*close,.19,
        lerp(1.89,1.47-.114*nuzzle,close),lerp(1.52,1.26,close));
    }
    hero?.faceCamera?.(camera);
    hearts(safe && !!hero,e,hero?.eyePoint,camera,still);
    if (reach) return hit.set(ring.x,ring.y-.138,ring.z);
  }
  return {scene,draw,dispose() { key.shadow.dispose(); disposeTree(scene); }};
}
