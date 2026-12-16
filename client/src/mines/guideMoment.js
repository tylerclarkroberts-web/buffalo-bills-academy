// Brief, local choreography. All coordinates below are metres relative to
// the miner’s current corridor, looking down -Z. The chase follows live tunnels.
import * as T from 'three';
import { fendOff, liftBeam } from './guideIncidents.js';
import { TILE } from './stalker.js';
import { buildTamperer } from './tampererMesh.js';
import { buildHeeshee, poseHeeshee } from './heesheeMesh.js';
import { gauntlet } from './ritualActors.js';
import { Facets, disposeTree } from '../valley/facets.js';

const V = T.Vector3;
const { sin, cos, PI, max, min, abs } = Math;
const { clamp, lerp, smoothstep: ease } = T.MathUtils;
const pulse = (t,a,b) => sin(PI*ease(t,a,b));
const up = new V(0,1,0);

function prop(parent, facets, lit=false) {
  const Material = lit ? T.MeshBasicMaterial : T.MeshLambertMaterial;
  const mesh = new T.Mesh(facets.geometry(),new Material({vertexColors:true, side:T.DoubleSide}));
  parent.add(mesh);
  return mesh;
}

// Snap the staging axis to an actual open neighbour. Prefer the corridor
// the miner is facing, then the longer sightline. Stay in the current tile.
function corridor(mine, root) {
  const {grid} = mine.maze;
  const x = Math.round(mine.pos.x/TILE), z = Math.round(mine.pos.y/TILE);
  let best = -Infinity, length = 0, yaw = 0;
  for (const [dx,dz] of [[0,-1],[-1,0],[0,1],[1,0]]) {
    let n = 0;
    while (n<3 && grid[z+(n+1)*dz]?.[x+(n+1)*dx] === 0) n++;
    const angle = Math.atan2(-dx,-dz);
    const score = (n ? 4 : 0) + cos(angle - mine.yaw) + .36*n;
    if (score > best) { best=score; length=n; yaw=angle; }
  }
  root.position.set(x*TILE,0,z*TILE);
  root.rotation.y = yaw;
  const p = root.worldToLocal(new V(mine.pos.x,0,mine.pos.y));
  root.translateX(clamp(p.x,-.108,.108));
  root.translateZ(clamp(p.z,-.39,.29));
  root.updateMatrixWorld();
  return min(4.32,(length+.5)*TILE + clamp(p.z,-.39,.29) - .18);
}

function savePose(node) {
  const {parent,visible,renderOrder} = node;
  const position=node.position.clone(), rotation=node.rotation.clone(), scale=node.scale.clone();
  return () => {
    if (node.parent !== parent) {
      if (parent) parent.add(node);
      else node.removeFromParent();
    }
    node.visible=visible;
    node.renderOrder=renderOrder;
    node.position.copy(position);
    node.rotation.copy(rotation);
    node.scale.copy(scale);
    node.updateMatrixWorld();
  };
}

// Three little pixel hearts and a spray of flecks from the guide's shell.
function effects(root) {
  const f = new Facets();
  const rows = ['.rr.rr.','rwwrrrr','rwrrrrr','.rrrrr.','..rrr..','...r...'];
  rows.forEach((row,y)=>[...row].forEach((c,x)=>{
    if (c!=='.') f.box((x-3)*.014,(2-y)*.014,0,.014,.014,.015,c==='r'?0xff5272:0xffedd9);
  }));
  const first=prop(root,f,true);
  const hearts=[first,first.clone(),first.clone()];
  root.add(hearts[1],hearts[2]);
  const flecks = new T.InstancedMesh(new T.OctahedronGeometry(1),new T.MeshBasicMaterial(),14);
  const mote = new T.Object3D();
  flecks.frustumCulled=false;
  for (let i=0;i<14;i++) flecks.setColorAt(i,new T.Color([0xffcf55,0xfcffce,0x9dff88][i%3]));
  root.add(flecks);
  return {
    reset() {
      for (const h of hearts) h.visible=false;
      flecks.visible=false;
    },
    hearts(at,t,still) {
      for (const [i,h] of hearts.entries()) {
        const a=still ? .55 : ease(t,.26+i*.19,1.04+i*.24);
        h.visible=a>.01;
        h.position.set(at.x+(i-1)*.129,at.y+.168+.15*a+(i===1 ? .067 : 0),at.z+.012);
        h.rotation.z=(1-i)*.23;
        h.scale.setScalar(a*(1+.34*sin(a*PI)));
      }
    },
    // The stolen pick skids along the ground. Short-lived flecks follow
    // the actual tunnel bends, even when the thief has just rounded one.
    skid(route,trail,turn) {
      if (turn<.02) return;
      const tip=trail.distance+trail.lead-.66;
      for (let i=0;i<14;i++) {
        const n=Math.floor(tip/.38)-i, age=tip-n*.38;
        const {x,z}=route.at(n*.38);
        const hop=.19*abs(sin(age*2.3))*(1-i/14);
        mote.position.set(x+.17*sin(31*n),.043+hop,z+.16*cos(11*n));
        root.worldToLocal(mote.position);
        mote.rotation.z=sin(n*42);
        mote.scale.set(.034,.064,.036).multiplyScalar(turn*(1-i/18));
        mote.updateMatrix();
        flecks.setMatrixAt(i,mote.matrix);
      }
      flecks.instanceMatrix.needsUpdate=true;
      flecks.visible=true;
    },
    sparks(at,t) {
      if (t<0 || t>.38) return;
      const a=t/.38;
      for(let i=0;i<14;i++) {
        const ang=i*2*PI/14, d=.11+(.29+.12*(i%3))*a;
        mote.position.copy(at).add(new V(sin(ang)*d,cos(ang)*d-.17*a*a,.11+.07*(i%4)));
        mote.rotation.z=-ang;
        mote.scale.set(.018,.073,.018).multiplyScalar(1-a);
        mote.updateMatrix();
        flecks.setMatrixAt(i,mote.matrix);
      }
      flecks.instanceMatrix.needsUpdate=true;
      flecks.visible=true;
    },
  };
}

function beast(root) {
  const m=buildHeeshee();
  // Keep the live tunnel's lamp count and avoid compiling new light variants.
  m.group.traverse(o=>{ if(o.isLight) o.visible=false; });
  m.mats[0].emissive.setHex(0x2d201b);
  m.mats[1].emissive.setHex(0x372623);
  m.group.visible=true;
  root.add(m.group);
  return m;
}

function standGuard({root,far,still,shot,guide,hand,fx}) {
  const enemies = [buildTamperer(1),buildTamperer(2)];
  for (const m of enemies) {
    m.group.traverse(o=>{ if(o.isLight) o.visible=false; });
    root.add(m.group);
  }
  const h=beast(root);
  function draw(phase,e) {
    const trust=phase==='trust', t=phase==='block'?e:3.55;
    const close=ease(t,2.73,3.55), rush=ease(t,0,.91);
    const breath=still?0:sin(e*3)*.022;
    const leap=ease(t,1.04,1.55), across=ease(t,1.55,1.91);
    const center=ease(t,1.91,2.37), last=pulse(t,2.37,2.99);
    const recoil=ease(t,2.67,3.3), push=trust ? ease(e,0,.66) : 0;
    const impact=still?0:pulse(t,1.55,1.83)-pulse(t,1.91,2.18)+pulse(t,2.68,2.99);
    shot(.03*impact,1.35-.29*close,.24, 0,1.078-.107*close,-1.21, 65-13*close, .98-.32*close,.041*impact);

    enemies.forEach((m,i)=>{
      const s=i ? 1 : -1, start=i ? 1.91 : 1.55;
      const attack=ease(t,.06+i*.19,.89+i*.15), away=ease(t,start,start+.8);
      const hit=pulse(t,start,start+.32);
      m.group.visible=away<1;
      const run=still?0:sin(t*14+i)*(.8-attack*.79+away);
      m.group.position.set(s*(.52-.063*hit),.066*abs(run)+.22*hit,-lerp(min(far,3.06),1.61,attack)+.128*i-(far-1.72)*away);
      m.group.scale.setScalar((.75+.098*attack)*(1-.72*away));
      m.setTurn(ease(t,start+.12,start+.47),s*(-.22*hit+.04*run));
    });
    poseHeeshee(h,t*1000,{reduce:still,moving:true,fan:.97,lunge:last});
    h.group.visible=recoil<1;
    h.group.scale.setScalar(1-.69*recoil);
    h.group.position.set(0,.17*sin(PI*recoil),-lerp(far,2.49,rush)+.53*last-(far-2.49)*recoil);
    h.group.rotation.set(-.41*recoil,PI*recoil,.21*sin(PI*recoil));
    h.head.rotation.x-=.37;

    const x=-.28+.224*rush-.312*leap+.75*across-.382*center-.06*close;
    const y=.63+.32*rush+.426*leap+.187*sin(PI*across)-.213*center+.26*last-.132*close+breath;
    const z=-1-.21*leap-.027*across-.17*center-.11*last+.418*close;
    const cuddle=trust ? pulse(e,.34,1.47) : 0;
    const at=guide(x+.043*cuddle,y-.069*cuddle,z,.99+.24*close,.22*last-.21*impact-.18*cuddle);
    if (!still) for(const stamp of [1.55,1.91,2.68]) fx.sparks(at,t-stamp);
    if (trust) {
      hand(.178+.59*(1-push),.794+.033*push,-.897,-.39,.08+.46*cuddle,.51);
      fx.hearts(at,e,still);
    }
    if (phase==='check') return at;
  }
  return {draw,dispose() {
    for (const m of enemies) { m.group.removeFromParent(); m.dispose(); }
  }};
}

// A hooked front leg folds around the haft as the guide hauls it back.
// Both sections follow the moving grip between the fall and the handoff.
function carryLeg(root) {
  const f=new Facets(), claw=new Facets();
  f.box(.5,0,0,1.09,.057,.041,0x271623);
  f.box(.5,.004,.023,1,.032,.014,0xce913f);
  const upper=prop(root,f,true), lower=upper.clone();
  root.add(lower);
  for (const s of [-1,1]) {
    claw.box(.006,s*.034,.054,.127,.041,.057,0x432631);
    claw.box(.013,s*.034,.082,.105,.021,.021,0xe99f45);
    claw.box(.067,s*.023,.05,.022,.03,.059,0xffda88);
  }
  const grip=prop(root,claw,true), right=new V(1,0,0);
  function link(part,a,b) {
    const line=b.clone().sub(a);
    part.position.copy(a);
    part.scale.x=line.length();
    part.quaternion.setFromUnitVectors(right,line.normalize());
  }
  return (body,handle,reach) => {
    upper.visible=lower.visible=grip.visible=reach>.05;
    if (!grip.visible) return;
    const joint=body.clone().add(new V(.073,-.064,-.05));
    const end=joint.clone().lerp(handle,reach);
    const elbow=joint.clone().lerp(end,.54);
    elbow.y+=.104*reach;
    link(upper,joint,elbow);
    link(lower,elbow,end);
    grip.position.copy(end);
    grip.scale.setScalar(reach);
  };
}

// The real grip detaches from the hands overlay, Chimera details included.
// Solve its release position from the joint pose, even if a frame is skipped.
function chase({mine,root,far,still,shot,guide,hand,fx,route}) {
  const pick=mine.hands?.pickaxe;
  const restore=pick && savePose(pick);
  if (pick) root.add(pick);
  const h=beast(root);
  const steel=mine.hands?.steel?.emissive, original=steel?.clone();
  const hold=carryLeg(root);
  const hit=1.84;
  let room=ease(far,2.91,4.25), range=min(3.58,far);
  function thief(t,attack,back,run,fall,trail,turn) {
    const effort=trail ? turn : pulse(back,0,1)+pulse(run,0,1);
    const gait=still?0:sin(t*14)*effort;
    const knock=sin(PI*fall);
    poseHeeshee(h,t*1000,{reduce:still,fan:1,snap:knock});
    h.group.position.set(-.11-.14*back+.19*run+.34*fall,.055*abs(gait)+.43*knock,
      -lerp(far,1.971,attack)-(range-1.971)*back-(far-range)*run);
    h.group.rotation.set(-.98*fall,-.19*run,.05*gait-.66*fall);
    if (trail) {
      const { player, thief } = trail;
      const local=root.worldToLocal(new V(thief.x,h.group.position.y,thief.z));
      h.group.position.copy(local);
      h.group.position.x-=.25*(1-turn);
      h.group.rotation.y=thief.yaw-player.yaw+PI*turn;
    }
    h.group.scale.setScalar(1-.74*fall);
    h.group.visible=fall<1;
    h.torso.rotation.x=.29;
    h.head.rotation.set(-.34+.06*gait,-.11*run,.095*gait);
    h.leftLeg.rotation.x=-.69*gait;
    h.rightLeg.rotation.x=.69*gait;
    h.leftArm.rotation.set(.49*gait-.5*attack,-.24,.22+.78*knock);
    h.rightArm.rotation.set(-1.186*attack-(.16+.18*room)*back-.07*gait+.44*fall,0,.03);
    if (trail) h.rightArm.rotation.x=lerp(h.rightArm.rotation.x,.27+.047*gait,turn);
    return root.worldToLocal(h.rightHand.localToWorld(new V(0,-.055,.052)));
  }
  let release;
  return {
    draw(phase,e,stomps,trail) {
      const snatch=phase==='snatch', give=phase==='fetch';
      if (!release && (phase==='pursuit' || give)) {
        far=route?.finalFar ?? far;
        room=ease(far,2.91,4.25);
        range=min(3.58,far);
        release=thief(0,1,1,1,0);
      }
      if (trail) {
        const {progress,distance}=trail;
        const stride=distance*3.97;
        const swing=still ? 0 : sin(stride);
        const running=ease(progress,0,.08)*(1-ease(progress,.9,1));
        const turn=ease(progress,0,.13)*(1-ease(progress,.81,1));
        const held=thief(stride/14,1,1,0,0,trail,turn);
        if (!still) fx.skid(route,trail,turn);
        steel?.setRGB(.72*turn,.39*turn,.12*turn);
        if (pick) {
          pick.position.copy(held);
          pick.scale.setScalar(.86);
          pick.rotation.set(-.09-2.91*turn,h.group.rotation.y-.46,-.15-.19*swing,'YXZ');
        }
        shot(.028*swing,1.26+(.18+.048*abs(swing))*running,.21-.21*running,
          0,1.07,-2.05,64+10*running,1.019,.019*swing);
        const edge=.47*min(1,mine.camera.aspect*1.27);
        guide(-.231-edge*running,1.099-.32*running+.043*swing,-1.034,1.09,.147-.13*swing);
        hand(.43+.048*swing,.77+.098*swing-.71*(1-running),-.72-.12*swing,-.42,.89,.42);
        return;
      }
      const attack=snatch?ease(e,0,.78):1, back=snatch?ease(e,.91,2.24):1;
      const t=give?3.2:phase==='pursuit'?e:0, home=give?ease(e,0,1.33):0;
      const run=ease(t,.27,hit), fall=ease(t,hit,2.53);
      const flight=pulse(t,.33,1.84), dive=ease(t,hit,2.61), snag=ease(t,2.53,2.93);
      const caught=snatch ? ease(e,.57,.78) : 1, drop=ease(t,hit,2.29);
      const raise=attack-back;
      const jolt=still ? 0 : snatch ? pulse(e,.78,1.12) : pulse(t,hit,2.18);
      const releaseY=.136+.104*pulse(t,2.28,2.57);
      const distance=-min(2.23,far-1.05);
      const carry=ease(t,2.89,3.2)*.22+.78*home;
      const take=give ? ease(e,1.16,1.42) : 0;
      const elapsed=snatch ? e : 2.3+t;
      const held=thief(elapsed,attack,back,run,fall);
      const handle=new V(.326,.609,-.813).lerp(held,caught);
      if (t>=hit) {
        handle.copy(release).lerp(new V(.18,releaseY,distance),drop);
        handle.y+=sin(drop*PI)*.38;
        handle.lerp(new V(.205+.095*take,.798-.018*take,-.954+.087*take),carry);
      }
      const dip=ease(t,1.9,2.52);
      const follow=ease(t,.61,1.74)*lerp(room,1,dip);
      const lift=1-home, narrow=1-ease(mine.camera.aspect,.57,.96);
      shot(.028*raise+.05*home,1.26-.36*follow*lift-.36*dip*lift,.21-.54*follow*lift,
        0,1.12-.051*back-.806*dip+.68*home,-1.83+.69*home,64-16*dip+7*raise,1.019-.112*home,-.045*jolt);
      if (pick) {
        pick.position.copy(handle);
        pick.scale.setScalar(.86);
        pick.rotation.set(-.094+1.658*(drop-carry),-.46+.45*drop-.51*carry-.132*narrow,
          .22-.37*caught+.54*raise+.388*drop-.41*carry+(.227*narrow-.01)*take,'YXZ');
      }

      const waiting=still?0:.027*sin(e*3);
      const bob=.086*pulse(t,2.44,2.8)+.105*pulse(t,2.92,3.2);
      const aim=release ?? held;
      const x=lerp(lerp(-.231,aim.x,run),-.146,dive);
      const y=lerp(lerp(1.099+waiting,aim.y,run),.343+bob,dive)+.372*flight+.637*carry;
      const z=lerp(lerp(-1.034,aim.z+.139,run),distance+.063,dive)+(abs(distance)-1.057)*carry;
      const at=guide(x,y,z,1.09+.16*carry,.147*back-.49*flight+.29*snag-.461*carry);
      hold(at,handle,snag*(1-take));
      if (!still && release) fx.sparks(release,t-hit);
      if (give) {
        const extend=ease(e,.55,1.31);
        hand(.287+.78*(1-extend)+.062*take,.837-.009*take,-.92+.073*take,-.25,.18+.67*take,.46);
        fx.hearts(at,e-.87,still);
      }
      if (phase==='thief') return at;
    },
    dispose() { restore?.(); steel?.copy(original); route?.rejoin(); },
  };
}

// A few lengths of cribbing give the injured guide a dry landing over
// the live pool. The acid is still visible between the boards.
function footing(root) {
  const deck=new Facets();
  for (let i=0;i<11;i++) {
    const z=.386-.211*i;
    const w=1.62+.083*sin(i*1.38);
    deck.box(0,.009,z,w,.07,.195,i%2 ? 0x59331f : 0x603a27);
    deck.box(.05*sin(i),.045,z-.083,w-.2,.003,.015,0x754932);
    for (const side of [-1,1]) {
      deck.box(side*.66,.046,z,.042,.009,.043,0x2c2423);
      deck.box(.29*side,.045,z+.067*sin(i*side),.36,.003,.011,0x382016);
    }
  }
  prop(root,deck);
}

// The mining floor already has holes cut into it for deposits. Draw the
// pit on a separate floor so a late mining response can update the real
// geometry underneath without touching the opening or losing the new pool.
function openFloor(mine,root) {
  const floor=mine.floor.clone(false);
  const width=mine.maze.size*TILE, height=width;
  const a=floor.worldToLocal(root.localToWorld(new V(-.791,0,-1.032)));
  const b=floor.worldToLocal(root.localToWorld(new V(.791,0,.531)));
  const x1=min(a.x,b.x), x2=max(a.x,b.x), y1=min(a.y,b.y), y2=max(a.y,b.y);
  const g=new T.BufferGeometry(), pos=[], uv=[];
  function patch(l,r,d,u) {
    for (const [x,y] of [[l,d],[r,d],[r,u],[l,d],[r,u],[l,u]]) {
      pos.push(x,y,0);
      uv.push(.5+x/width,.5+y/height);
    }
  }
  patch(-width/2,x1,-height/2,height/2);
  patch(x2,width/2,-height/2,height/2);
  patch(x1,x2,-height/2,y1);
  patch(x1,x2,y2,height/2);
  g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  g.computeVertexNormals();
  floor.geometry=g;
  const visible=mine.floor.visible;
  mine.floor.visible=false;
  mine.scene.add(floor);
  return () => { mine.floor.visible=visible; floor.removeFromParent(); g.dispose(); };
}

function breakThrough(root) {
  const frame=new Facets(), broken=[];
  const timber=0x72462e, rust=0x563324, rim=0xd89942;
  frame.box(0,-4.41,-.25,1.74,.25,1.81,0x050709);
  // Dark cribbing and staggered shale extend down through the real floor.
  for (const s of [-1,1]) {
    for (let j=0;j<12;j++) {
      const stone=[0x2b2a24,0x414134,0x35352b][j%3], y=-.19-j*.368;
      frame.box(.876*s,y,-.23,.193,.374,1.89,stone);
      frame.box(0,y,-.25+.88*s,1.861,.37,.203,stone);
      if (j%3===0) {
        frame.box(.767*s,y,-.23,.114,.109,1.56,rust);
        frame.box(0,y,-.25+.75*s,1.455,.117,.146,timber);
      }
    }
    frame.box(s*.823,.016,-.242,.143,.097,1.918,timber);
    frame.box(s*.818,.069,-.242,.063,.016,1.796,0x393637);
    frame.box(.615*s,-2.04,-.941,.106,4.216,.13,rust);
    for (const z of [-1.09,.596]) frame.box(0,.015,z,1.78,.118,.154,timber);
    for (let i=0;i<7;i++) {
      const z=.418-i*.222;
      const f=new Facets();
      const w=.723+sin(i*53)*.114*s;
      f.box(-s*w*.5,0,0,w,.069,.215,i%2?0xa56939:timber);
      f.box(-s*w*.48,.035,.064,w*.87,.006,.013,0x583524);
      f.box(-s*w*.126,.035,0,.054,.016,.043,0x333330);
      for (let k=-2;k<=2;k++) {
        const len=.077+.043*sin(k*13+i*41);
        f.box(-s*(w+.5*len),0,k*.04,len,.064,.039,k%2 ? rim : timber);
      }
      const plank=prop(root,f);
      plank.position.set(.764*s,.019,z);
      broken.push({plank,s,i});
    }
  }
  prop(root,frame);
  return t => {
    for (const {plank,s,i} of broken) {
      const f=ease(t,.183+i*.036,.632+i*.041);
      plank.rotation.z=s*(f*(1.41+.195*sin(i*3))+.064*sin(PI*f));
      plank.rotation.x=.118*f*sin(i*3);
      if (i===1 || i===4) plank.position.y=.019-4.17*ease(t,.611,.94+i*.1);
    }
  };
}

function rescue({mine,root,still,shot,guide,hand,fx}) {
  const restore=openFloor(mine,root);
  const snap=breakThrough(root);
  const cord=new T.Mesh(new T.CylinderGeometry(.024,.024,1,8),new T.MeshLambertMaterial({color:0xffae47}));
  const ring=new T.Mesh(new T.TorusGeometry(.119,.026,7,24),new T.MeshLambertMaterial({
    color:0xf9c66d,emissive:0xb05e23,emissiveIntensity:.69,
  }));
  const f=new Facets();
  f.box(0,.127,0,.102,.134,.076,0x452922);
  for (let i=0;i<3;i++) f.box(0,.083+i*.04,.003,.111,.017,.084,0xfdd290);
  prop(ring,f);
  root.add(ring,cord);
  function draw(phase,e,count) {
    const collapse=phase==='collapse', reach=phase==='reach', pull=phase==='pull', safe=phase==='safe';
    const t=collapse?e:2.1, fall=ease(t,.28,1.43);
    const jolt=still ? 0 : pulse(t,.17,.52)-pulse(t,1.37,1.99);
    const brace=pull?pulse(e,.23,1.22):0;
    const grip=pull?ease(e,.05,.3)*(1-ease(e,1.17,1.35)):0;
    const progress=pull ? count-1+ease(e,.32,1.17) : safe ? 3 : reach ? count : 0;
    const upOver=ease(progress,2.03,3);
    const high=progress*.312+upOver*.741;
    const lower=reach && !count ? ease(e,0,.66) : collapse ? 0 : 1;
    const rub=safe ? pulse(e,.12,1.31) : 0;
    const tap=safe && !still ? pulse(e,1.318,1.59)+pulse(e,1.602,1.841) : 0;
    snap(t);
    const tilt=ease(t,.56,1.42);
    const eye=1.35-2.388*fall+high;
    shot(.028*jolt,eye,.318-.083*tilt-.267*upOver,0,
      -.13-.78*pulse(t,.28,1.18)+.11*tilt+.394*upOver,-.535-.492*tilt,
      71-13*upOver,.938-.255*upOver,.104*jolt-.019*brace);

    const x=-.109-.143*brace+.052*rub;
    const at=guide(x,.361+.214*(1-fall)+.046*brace+.023*rub-.019*tap,
      -1.147+.086*fall-.136*brace+.118*upOver+.124*tap,1.09+.135*upOver,.19*brace-.22*rub-.074*tap);
    const sway=still?0:.031*sin(2*e);
    ring.visible=cord.visible=lower>.02 && upOver<.86;
    ring.position.set(.123+sway-.066*grip,.192-.685*lower+.111*progress+.094*brace,-.914+.348*lower-.218*upOver);
    if (ring.visible) {
      const start=new V(x+.039,at.y-.125,at.z+.074);
      const end=ring.position.clone().add(new V(0,.158,0));
      cord.position.lerpVectors(start,end,.5);
      cord.scale.y=start.distanceTo(end);
      cord.quaternion.setFromUnitVectors(up,end.sub(start).normalize());
      ring.rotation.z=sway*2;
    }
    if (fall>.55 && upOver<.92) {
      hand(.383-.195*grip,-.789+.139*progress+.198*grip+.059*brace+.573*upOver,
        -.439-.109*grip,-.73,.165+.79*grip,.381);
    }
    if (safe) {
      hand(.153+.477*(1-ease(e,0,.51)),.164+.033*rub,-.881,-.4,.13+.22*rub,.464);
      fx.hearts(at,e,still);
    }
    if (reach) return ring.position;
  }
  return { draw,dispose:restore };
}

export function guideMoment(mine, still, route) {
  const {scene,camera,bugMesh:bug,lamp}=mine;
  const root=new T.Group();
  root.name='mine-guide-moment';
  scene.add(root);
  const far=route?.firstFar ?? corridor(mine,root);
  function follow({x,z,yaw}) {
    root.position.set(x,0,z);
    root.rotation.y=yaw;
    root.updateMatrixWorld();
    reverse.copy(root.quaternion).invert();
  }
  const restore=[savePose(camera),savePose(bug.group),savePose(bug.mesh)];
  const fov=camera.fov, aspect=camera.aspect, intensity=lamp.intensity;
  const glow=bug.glow?.intensity;
  const hidden=[];
  // Keep the real guide art, gear and personal light. Only borrow its pose.
  for (const child of bug.group.children) if (child!==bug.glow && child!==bug.mesh) restore.push(savePose(child));
  root.add(bug.group);
  mine.setGuideShown(true);
  bug.mesh.renderOrder=8;
  bug.mesh.rotation.z=0;
  const glove=gauntlet();
  root.add(glove.mesh);
  const fx=effects(root);
  const shadow=new T.Mesh(new T.CircleGeometry(1,20),new T.MeshBasicMaterial({
    color:0x090711,transparent:true,opacity:.69,depthWrite:false,
  }));
  shadow.rotation.x=-PI/2;
  root.add(shadow);
  const aim=new V();
  const reverse=root.quaternion.clone().invert();
  function shot(x,y,z,tx,ty,tz,angle,width,roll) {
    camera.fov=min(104,max(angle,2*Math.atan(.62*width/camera.aspect)*180/PI));
    camera.updateProjectionMatrix();
    camera.position.set(x,y,z).applyMatrix4(root.matrixWorld);
    camera.lookAt(aim.set(tx,ty,tz).applyMatrix4(root.matrixWorld));
    if (!still) camera.rotateZ(roll);
    camera.updateMatrixWorld();
  }
  function guide(x,y,z,size,lean) {
    const g=bug.group, scale=bug.lifesize ? size*.334 : size;
    g.position.set(x,y,z);
    g.quaternion.copy(reverse).multiply(camera.quaternion);
    g.rotateZ(lean);
    g.scale.setScalar(scale);
    g.translateY(-bug.mesh.position.y * scale);
    if (bug.glow) bug.glow.intensity=still ? .42 : .49+.29*abs(lean);
    shadow.visible=!pit || z < -1.076;
    shadow.position.set(x,boards ? .052 : .011,z);
    shadow.scale.set(.28,.152,1);
    shadow.material.opacity=clamp(.73-y*.31,.09,.68);
    return new V(x,y,z);
  }
  function hand(x,y,z,yaw,close,scale) {
    glove.mesh.visible=true;
    glove.mesh.position.set(x,y,z);
    glove.mesh.rotation.set(.12,yaw,-.128-.57*close);
    glove.mesh.scale.setScalar(scale);
    glove.close(close);
  }

  let event,pit=false,boards=false;
  function draw(phase,elapsed,stomps=0,trail) {
    if (route && (!event || trail)) follow(route.player);
    if (!event) {
      pit=['collapse','reach','pull','safe'].includes(phase);
      const build = pit ? rescue
        : ['ambush','hurt','bandage'].includes(phase) ? fendOff
        : ['cavein','pinned','lever','loose'].includes(phase) ? liftBeam
        : ['block','check','trust'].includes(phase) ? standGuard : chase;
      // The NPC simulation is paused. Avoid drawing a duplicate assailant
      // and keep ground decals from floating above the opening.
      const extras=[mine.heesheeMesh?.group,mine.tampererMesh?.group];
      boards=(build===fendOff || build===liftBeam) && mine.distanceToPool()<2.3;
      if (boards) footing(root);
      if (pit) for (const {group} of mine.deposits.values()) extras.push(group);
      if (pit) extras.push(mine.poolMesh,...(mine.crystals||[]),...(mine.puddleGlints||[]));
      for (const node of extras) {
        if (!node?.visible) continue;
        const p=root.worldToLocal(node.position.clone());
        if (pit && node.isMesh && (abs(p.x)>1.8 || abs(p.z+.24)>1.86)) continue;
        hidden.push(node);
        node.visible=false;
      }
      event=build({mine,root,far,still,shot,guide,hand,fx,route});
    }
    fx.reset();
    glove.mesh.visible=false;
    lamp.intensity=min(intensity,5.4);
    const local=event.draw(phase,elapsed,stomps,trail);
    if (local) return local.clone().applyMatrix4(root.matrixWorld);
  }

  function dispose() {
    event?.dispose();
    for (const reset of restore) reset();
    if (bug.glow) bug.glow.intensity=glow;
    for (const node of hidden) node.visible=true;
    lamp.intensity=intensity;
    camera.fov=aspect===camera.aspect ? fov : mine.baseFov;
    camera.updateProjectionMatrix();
    disposeTree(root);
  }
  return {draw,dispose};
}
