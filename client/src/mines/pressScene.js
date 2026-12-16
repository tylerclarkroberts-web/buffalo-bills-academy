// The Time Press. The same camera projects the brass seals for touch and
// renders the bridge, so the pressure plates stay tappable after rotation.
import * as T from 'three';
import { Facets, disposeTree } from '../valley/facets.js';
import { gauntlet, workBoot } from './ritualActors.js';
import { pressFire } from './ritualFire.js';

const { sin, cos, max, min, abs, PI } = Math;
const { smoothstep, lerp } = T.MathUtils;
const X = i => (i-1)*1.65;
const Z = row => -row*1.8;

// Engraved dies are drawn once per hall. The echo lights are separate pieces
// of the model, so a knock never uploads a texture or repaints the floor.
function die(lane) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 384;
  const c = canvas.getContext('2d');
  c.translate(192,192);
  const gold = '#ffd880', dark = '#352121', pale = '#fff5bd';
  function oval(x,y,a,b,color,angle=0) {
    c.fillStyle=color;
    c.beginPath();
    c.ellipse(x,y,a,b,angle,0,PI*2);
    c.fill();
  }
  function ring(radius,stroke,width) {
    c.beginPath();
    c.arc(0,0,radius,0,PI*2);
    c.lineWidth=width;
    c.strokeStyle=stroke;
    c.stroke();
  }
  const base = ['#823718','#0d595c','#343261'][lane] || '#5d1819';
  c.fillStyle = dark;
  c.fillRect(-192,-192,384,384);
  c.fillStyle = base;
  c.fillRect(-185,-185,370,370);
  c.strokeStyle='#cd8c49';
  c.lineWidth=5;
  c.strokeRect(-174,-174,348,348);
  for (let i=0;i<4;i++) {
    c.rotate(PI/2);
    c.fillStyle=gold;
    c.fillRect(-178,-178,47,7);
    c.fillRect(-178,-178,7,47);
    oval(-145,-145,9,9,gold);
  }
  c.translate(0,19);
  ring(133,'#120d1e',23);
  c.setLineDash([5,11]);
  ring(133,'#d98a41',12);
  c.setLineDash([]);
  ring(118,gold,5);
  if (lane===0) {
    for (let j=0;j<12;j++) {
      c.rotate(PI/6);
      c.fillStyle=gold;
      c.beginPath();
      c.moveTo(-14,-62); c.lineTo(0,-109); c.lineTo(14,-62); c.fill();
    }
    oval(0,0,53,53,pale);
    ring(43,'#cc6d1f',5);
  } else if (lane===1) {
    oval(0,12,42,54,dark);
    for (const side of [-1,1]) {
      for (let i=0;i<3;i++) {
        oval(side*(81-16*i),-15+26*i,10,36,gold,side*(.43+.25*i));
      }
      oval(side*19,17,16,44,pale,side*.09);
      oval(side*41,-52,6,25,gold,side*.33);
    }
    oval(0,-34,37,19,gold);
    for (const side of [-1,1]) oval(14*side,-35,5,6,dark);
    oval(0,-71,20,20,pale);
    oval(0,83,11,10,gold);
  } else if (lane===2) {
    oval(0,0,90,90,pale);
    oval(33,-28,81,81,base);
    for (const [x,y] of [[33,-32],[52,7],[-9,-43]]) {
      oval(x,y,5,17,gold);
      oval(x,y,14,5,gold);
    }
  } else {
    c.rotate(-.29);
    c.fillStyle='#b12f25';
    c.fillRect(-155,-61,310,122);
    c.lineWidth=7;
    c.strokeStyle=pale;
    c.strokeRect(-155,-61,310,122);
    c.font='900 104px Georgia, serif';
    c.textAlign='center';
    c.fillStyle=pale;
    c.fillText('VOID',0,35);
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function makeFloor(scene) {
  const f = new Facets();
  f.box(0,-1.56,0,1.19,2.54,1.2,0x322a39);
  f.box(0,-.45,0,1.43,.18,1.46,0xab6532);
  f.box(0,-.26,0,1.54,.27,1.56,0x42374a);
  f.box(0,-.106,0,1.5,.05,1.52,0xffcf68);
  f.box(0,-.04,0,1.53,.08,1.55,0x7f522a);
  for (const side of [-1,1]) {
    f.box(.62*side,-.269,.781,.19,.28,.033,0xb57934);
    f.box(.62*side,-.27,.81,.078,.085,.05,0xefd07e,PI/4);
  }
  const body = new T.Mesh(f.geometry(),new T.MeshStandardMaterial({vertexColors:true,roughness:.58}));
  body.receiveShadow = body.castShadow = true;
  const plate = new T.PlaneGeometry(1.46,1.49);
  const lens = new T.CylinderGeometry(.079,.087,.025,10);
  const off = new T.MeshBasicMaterial({color:0x28161a});
  const on = new T.MeshBasicMaterial({color:0xfffac2,toneMapped:false});
  const maps = [0,1,2,3].map(die);
  const tiles = Array.from({length:9},(_,i) => {
    const lane=i%3, row=Math.floor(i/3);
    const base = body.clone();
    base.position.set(X(lane),0,Z(row));
    const seal = new T.Mesh(plate,new T.MeshBasicMaterial({ map:maps[lane] }));
    seal.rotation.x=-PI/2;
    seal.position.y=.006;
    base.add(seal);
    const pips = [-1,0,1].map(j=>{
      const pip = new T.Mesh(lens,off);
      pip.position.set(j*.211,.018,-.585);
      base.add(pip);
      return pip;
    });
    scene.add(base);
    return {base, seal, lane, row, pips};
  });
  return {
    dispose() { for (const map of maps) map.dispose(); },
    tick(p,e,still,impact,advance) {
      const { phase, row, lane } = p;
      for (const tile of tiles) {
        const active = tile.row===row, selected = active && lane===tile.lane;
        const failed = active && (p.voided.includes(tile.lane) || (selected && phase==='stamp' && impact>=0));
        const passed = p.trail[tile.row]===tile.lane || (selected && advance>.46);
        const knocking = selected && phase==='knock';
        const beat = (e-.2)/.36;
        const count = knocking ? min(p.echoes,max(0,Math.floor(beat)+1)) : active ? p.heard[tile.lane] : 0;
        const pulse = knocking && !still && beat>0 && beat<p.echoes ? (1-beat%1)**2 : 0;
        const glow = selected ? 1.48+pulse*.54 : active ? .84 : .17;
        tile.seal.material.map = maps[failed ? 3 : tile.lane];
        if (passed) tile.seal.material.color.setRGB(.37,1.38,.87);
        else tile.seal.material.color.setScalar(failed ? .91 : glow);
        tile.pips.forEach((pip,i)=>{ pip.material = !failed && (passed ? i<2 : i<count) ? on : off; });
        tile.base.position.y = failed ? -.32 : passed ? -.063 : active ? -.073*pulse : -.16;
      }
    }
  };
}

function grit(scene) {
  const points = new T.BufferGeometry();
  const pos = new T.Float32BufferAttribute(new Float32Array(156*3),3);
  points.setAttribute('position',pos);
  const cloud = new T.Points(points,new T.PointsMaterial({
    color:0xffb352, size:.037, transparent:true, opacity:.87, blending:T.AdditiveBlending, depthWrite:false,
  }));
  cloud.frustumCulled=false;
  scene.add(cloud);
  return (t,impact,x,z) => {
    for (let i=0; i<pos.count; i++) {
      const u=(i*.61803)%1, a=i*2.4;
      if (i<78) {
        const life = (u+t*(.09+i*.001))%1;
        pos.setXYZ(i,3.08*sin(a)+.15*cos(life*13),6*life-1,-2+cos(i*1.15)*4.3);
      } else if (impact>=0 && impact<1.35) {
        const r = .77+impact*(1.3+u*1.6);
        pos.setXYZ(i,x+r*sin(a),.03+impact*(2.8+3.8*u-6*impact),z+r*cos(a));
      } else pos.setXYZ(i,0,-8,0);
    }
    pos.needsUpdate = true;
  };
}

function targets(camera,z) {
  const project = (x,y,z) => new T.Vector3(x,y,z).project(camera);
  const pct = n => (n*50).toFixed(3)+'%';
  return [0,1,2].map(i => {
    const x = X(i);
    const c=project(x,0,z), far=project(x,0,z-.73), near=project(x,0,z+.73);
    return { left:pct(1+c.x), top:pct(1-(far.y+near.y)/2),
      width:pct(project(x+.76,0,z).x-project(x-.76,0,z).x), height:pct(far.y-near.y) };
  });
}

export function makePressScene({root,joints:{Press,Door}}) {
  const scene = new T.Scene();
  scene.background = new T.Color(0x1d101d);
  scene.fog = new T.FogExp2(0x341623,.058);
  const hand = gauntlet(), boot = workBoot(true);
  boot.scale.setScalar(.86);
  scene.add(root,hand.mesh,boot);
  const key = new T.DirectionalLight(0xffe1ac,2.27);
  key.position.set(-3,7,3);
  key.castShadow = true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera,{left:-6,right:6,top:6,bottom:-7,near:.1,far:18});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -.00035;
  key.shadow.normalBias = .016;
  const ember = new T.PointLight(0xff5518,12,7);
  const rim = new T.DirectionalLight(0x6ef7ff,1.6);
  rim.position.set(1,4,-6);
  const signal = new T.PointLight(0xffbb44,2,2.8);
  scene.add(key,rim,signal,ember,new T.HemisphereLight(0xffe8ee,0xff6d43,.81));
  const bowls = [.9,-1.8,-4.5].flatMap(z=>[[-2.99,.92,z],[2.99,.92,z]]);
  const fire = pressFire(scene,bowls);
  const floor = makeFloor(scene), dust = grit(scene);
  const anchor = new T.Vector3();
  let projection, aspect, lastRow;

  function draw(camera,hero,p,e,t,dt,still) {
    const {phase, row, lane} = p;
    const hall = phase==='hall', stamp = phase==='stamp', crossing = phase==='crossing';
    const enter = hall ? 1-smoothstep(e,0,2.85) : 0;
    const swing = crossing ? smoothstep(e,.15,1.6) : 0;
    const ahead = swing * (row===2 ? .72 : 1);
    const lift = phase==='unseal' ? smoothstep(e,.14,1.87) : 0;
    const through = phase==='unseal' ? smoothstep(e,.77,2.65) : 0;
    const z = Z(row), x = hall ? 0 : X(lane ?? 1);
    const track = z-1.8*(phase==='unseal' ? .72 : ahead);
    const impact = stamp ? e-.83 : -10;
    const shock = still || impact<0 ? 0 : Math.exp(-7*impact);
    const yank = stamp ? smoothstep(e,.42,.68)*(1-smoothstep(e,1.25,2.19)) : 0;
    const press = smoothstep(impact,-.37,0)*(1-smoothstep(impact,.71,1.41));
    Press.visible = press>.002;
    Press.position.set(x,5.2*(1-press*press)-(stamp ? .29 : 0),z);
    Door.position.y=4.4*lift;
    floor.tick(p,e,still,impact,swing);
    dust(t,impact,x,z);
    ember.position.set(0,-.99,z-.62);
    ember.intensity=26+sin(t*5)*2.1;
    signal.position.set(x,.72,z+.1);
    signal.intensity=2.17+shock*14+(phase==='knock' ? 1.6 : 0);

    // The miner tests the next step with a toe. A wrong choice is interrupted
    // by the guide grabbing the glove before the die hits the floor.
    const toe = stamp ? smoothstep(e,0,.43)*(1-smoothstep(e,.43,.69)) : crossing ? smoothstep(e,.05,.73) : 0;
    // Plant the sole on the chosen brass plate, pass over it, then lift
    // the heel and carry the leg through the bottom of the frame.
    const pass = crossing ? smoothstep(e,.96,1.57) : 0;
    const stride = sin(toe*PI);
    const lean = still ? 0 : x*.23*sin(PI*swing);
    boot.visible = (stamp || crossing) && toe>0 && pass<1;
    boot.rotation.set(.2*(1-toe)-.36*pass,PI-.32*x*stride,.08*stride);
    boot.position.set(lerp(.39,x,toe),.005+.34*stride+.21*yank+.19*pass-.062*smoothstep(swing,.46,.54),
      z+lerp(3.76,.14,toe)+2.5*pass*pass);
    if (hero.group.parent!==scene) scene.add(hero.group);
    const greeting = hall ? smoothstep(e,1.25,1.54)*(1-smoothstep(e,2.18,2.76)) : 0;
    const tap = greeting * max(0,sin(PI*smoothstep(e,1.5,1.63)),sin(PI*smoothstep(e,1.76,1.89)));
    const grip = max(yank,greeting);
    const bob = .019*sin(t*2.7)+.104*sin(PI*swing);
    const hx=-1.22-.32*max(0,-x)*sin(PI*toe)+.34*greeting-.15*yank, hy=.18+bob+.54*grip, hz=track+1.73+.18*yank;
    hand.mesh.visible = through<.86;
    hand.mesh.position.set(hx,hy,hz);
    hand.mesh.rotation.set(.023,-2.39,-.062-.24*yank);
    hand.close(.36+.45*yank);
    hero.group.visible = hand.mesh.visible;
    anchor.set(hx-.33,hy+.071,hz+.27);
    hero.pose(t,dt,{
      x:hx+.09,y:hy+hero.height+.05-.073*yank,z:hz+.12,
      yaw:.37-.17*greeting,pitch:-.48-.17*grip,roll:-.14*yank,
      gazeUp:.33+.14*grip,hang:0,reach:grip,anchor,knock:tap,slip:0,
      flinch:shock*.75,plead:.18+.31*grip,scramble:.64*yank+.19*sin(PI*swing),reduced:still,
    });

    // Same field width on narrow phones. Pitch up as the last gate rises.
    const short = smoothstep(camera.aspect,1.2,2);
    const angle = .833-.44*enter-.63*lift;
    const distance = 5.13+1.14*enter-2.28*through;
    const height = max(3.63-.32*short,6.12/camera.aspect);
    camera.fov = lerp(2*Math.atan(height/(2*5.13))*180/PI,51,through);
    camera.updateProjectionMatrix();
    const offset = track+.32+.14*short-1.54*through;
    const y = -.091+.74*enter+1.37*lift;
    camera.position.set(.72*enter+lean+shock*.1*cos(e*51),y+distance*sin(angle)+.18*yank+(still?0:.16*sin(PI*swing)),offset+distance*cos(angle));
    camera.lookAt(lean*1.4,y+shock*.09*sin(e*37),offset);
    camera.rotateZ(.042*shock+.039*yank);
    camera.updateMatrixWorld();
    fire(t,camera,lift);
    // The camera rests for input. Re-project only on a new row or resize.
    if (phase!=='bait' && phase!=='listen' && phase!=='checked') return null;
    if (aspect!==camera.aspect || lastRow!==row) {
      aspect = camera.aspect;
      lastRow = row;
      projection = targets(camera,z);
    }
    return projection;
  }

  return { scene, draw, dispose() { floor.dispose(); key.shadow.dispose(); disposeTree(scene); } };
}
