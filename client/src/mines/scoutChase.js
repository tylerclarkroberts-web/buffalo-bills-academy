// Returning to the repaired crosscut. Everything here lives on the pit scene,
// including the stolen tool. No shift, inventory or encounter events are sent.
import * as T from 'three';
import { buildHeeshee, poseHeeshee } from './heesheeMesh.js';
import { buildMineHands } from './hands.js';
import { Facets, disposeTree } from '../valley/facets.js';

const { PI, sin, cos, max, abs } = Math;
const { clamp, smoothstep, lerp } = T.MathUtils;
const V = T.Vector3;
const hitAt = 1.84;
const pulse = (t, from, to) => sin(PI * smoothstep(t, from, to));

function minePick() {
  // Only the physical prop from Shaft 7 is needed, not the HUD renderer.
  const { pickaxe, blade, blit, target } = buildMineHands();
  pickaxe.removeFromParent();
  disposeTree(blit);
  target.dispose();
  blade.material.emissive.setHex(0x38465c);
  // A miner's strip of red tape makes it easy to follow through the handoffs.
  const tape = new Facets();
  for (let i = 0; i < 5; i++) {
    const y = .38 + .024 * i;
    tape.rod([0,y,0],[0,y+.023,0],.042,.042,i % 2 ? 0xffdf7f : 0xd22e22,10);
  }
  pickaxe.add(new T.Mesh(tape.geometry(), new T.MeshLambertMaterial({ vertexColors: true })));
  return pickaxe;
}

// Three little brass stars around the Mazode's feathers after the pratfall.
function stars() {
  const f = new Facets();
  for (let i = 0; i < 10; i++) {
    const point = j => {
      const a = j * PI / 5, r = j % 2 ? .044 : .098;
      return new V(r * sin(a),r * cos(a),0);
    };
    f.tri(new V(0,0,.028), point(i), point(i+1), i%2 ? 0xffbd51 : 0xffe7a3);
  }
  const mesh = new T.Mesh(f.geometry(), new T.MeshBasicMaterial({vertexColors:true, side:T.DoubleSide}));
  return [mesh, mesh.clone(), mesh.clone()];
}

export function makeScoutChase(scene) {
  const group = new T.Group(), thief = buildHeeshee(), pick = minePick(), dazed = stars();
  group.add(thief.group, pick, ...dazed);
  scene.add(group);
  thief.group.visible = true;
  thief.group.scale.setScalar(.77);
  group.traverse(o => {
    if (o.isMesh && !o.material.isMeshBasicMaterial) o.castShadow = o.receiveShadow = true;
    if (o.isPointLight) o.intensity *= .52;
  });
  const aim = new V(), grip = new V(), handoff = new V(), anchor = new V();
  const lost = new V(-.32,.066,-1.89);
  const release = new V(), crown = new V();

  // Keep the prop on the *actual* fingers, including the bob of the torso.
  // The Mazode runs backwards so it can watch the miner watching the pick.
  function mazode(inrush, retreat, chase, t, taunt, still) {
    const flee = smoothstep(chase,.36,hitAt);
    const fall = smoothstep(chase,hitAt,2.38);
    const skid = smoothstep(chase,hitAt,2.51);
    const leap = pulse(chase,hitAt,2.43);
    const run = max(pulse(inrush,0,1), pulse(retreat,0,1), pulse(flee,0,1));
    const pace = sin(t * 13) * run;
    const bounce = .105 * pulse(chase,2.39,2.62);
    const tip = .109 * taunt * sin(t * 5.1);
    poseHeeshee(thief,t*1000,{reduce:still, fan:.74+.24*taunt, snap:leap});
    thief.group.position.set(
      .33 + .42*(1-inrush) + .013*retreat + .17*sin(flee*PI) + .36*skid,
      .015 + .055*abs(pace) + .246*fall + .365*leap + bounce,
      -3.04 + 3.54*inrush - 1.61*retreat - 1.25*flee - .28*skid
    );
    thief.group.rotation.set(-1.51*fall-.07*leap, -.17*(1-inrush)+.12*retreat-.13*flee, -.13*leap-.06*pace, 'YXZ');
    thief.torso.rotation.x = .29 + .24*run - .13*taunt + .16*leap;
    thief.head.rotation.x = -.21 - .14*run + tip - .28*fall;
    thief.head.rotation.z = .08*pace - .24*taunt + .19*leap;
    thief.leftLeg.rotation.x = .62*pace + .72*leap + .12*fall;
    thief.rightLeg.rotation.x = -.62*pace - .53*leap - .13*fall;
    thief.leftArm.rotation.x = lerp(.23+.47*pace,-1.27,inrush) + .47*retreat - tip + .74*fall;
    thief.leftArm.rotation.z = -.04 - .36*retreat - .21*leap;
    thief.rightArm.rotation.x = -.68*pace - .53*taunt + tip - 2.25*leap;
    thief.rightArm.rotation.z = .19 + .23*run + .17*taunt - tip + .46*fall;
    thief.leftHand.localToWorld(grip.set(0,-.062,.055));
  }

  // Compute the release even on skipped frames and low motion stills.
  mazode(1,1,hitAt,0,0,true);
  release.copy(grip);

  function draw(camera, hero, hand, miner, {phase, time, elapsed, stomps=0, dt, still}) {
    group.visible = true;
    const snatch = phase === 'snatch', taunt = phase === 'thief', fetch = phase === 'fetch';
    const e = still ? ({ snatch:.83, thief:0, pursuit:2.38, fetch:2.1 })[phase] : elapsed;
    const t = still ? 0 : time;
    const rush = snatch ? smoothstep(e,0,.77) : 1;
    const retreat = snatch ? smoothstep(e,.91,2.27) : 1;
    const chase = fetch ? 3.2 : phase === 'pursuit' ? e : 0;
    const run = smoothstep(chase,.23,hitAt);
    const turn = smoothstep(chase,1.89,2.69);
    const dash = smoothstep(chase,.11,.41) * (1-smoothstep(chase,1.75,2.04));
    const spring = pulse(chase,1.48,2.08);
    const crouch = pulse(chase,2.34,3.16);
    const carry = smoothstep(chase,2.76,3.2);
    const home = fetch ? smoothstep(e,0,1.21) : 0;
    const take = fetch ? smoothstep(e,1.27,1.52) : 0;
    const chirp = fetch ? pulse(e,1.43,1.64) + pulse(e,1.72,1.92) : 0;
    const waiting = taunt && stomps > 0 ? 1 : 0;
    const excited = dash + pulse(home,0,1);
    const bob = .014 * sin(t*3.1) + excited * .033 * sin(t*15)**2;
    const follow = snatch ? smoothstep(e,.89,1.74) : 1;
    const start = snatch && follow < 1;
    const posture = hero?.standing || .42;

    miner.mesh.visible = start;
    const grab = snatch ? smoothstep(e,.71,.82) : 1;
    if (start) {
      const recoil = pulse(e,.78,1.29);
      miner.mesh.position.set(-.47-1.85*follow,0,1.78+.13*recoil+1.23*follow);
      miner.mesh.rotation.set(0,PI-.29,.1*recoil);
      miner.pose(t,dt,0,{},still);
      miner.land(.67*recoil,.16,.13);
      miner.mesh.localToWorld(handoff.set(-.41,.84,.22));
    }
    const boast = snatch ? smoothstep(e,1.79,2.3) : 1-smoothstep(chase,0,.37);
    mazode(rush,retreat,chase,t,boast,still);
    if (grab < 1) grip.lerp(handoff,1-grab);
    // Gravity carries the dropped tool clear of both runners. A short bounce
    // on the boards comes before the scout gets a claw around the grip.
    const drop = clamp((chase-hitAt)/.44,0,1);
    const bounce = pulse(chase,2.28,2.5);
    if (drop > 0) {
      grip.lerpVectors(release,lost,drop);
      grip.y += 1.61*drop*(1-drop) + .094*bounce;
    }

    const x = .71 - .52*run - .92*sin(run*PI) - .72*turn + .31*home;
    const y = posture + bob + .29*spring - .106*crouch + .109*chirp + .035*waiting;
    const z = 1.84 - 1.06*retreat - 2.89*run + .36*turn + 2.22*home;
    const reach = smoothstep(chase,2.43,2.78)*(1-take);
    const tilt = .19*sin(t*3.53)*boast;
    const tool = -.32 + .52*grab + .20*retreat + tilt - .22*run;
    if (carry > 0) {
      grip.lerp(aim.set(x+.465,y-.053,z+.166),carry);
      grip.x += .23*sin(PI*carry); // swing around the shell before lifting the head of the tool
    }
    anchor.copy(grip);
    anchor.y += .038;
    anchor.z -= .072;
    hand.mesh.visible = fetch && e >= .66;
    if (hand.mesh.visible) {
      const extend = smoothstep(e,.66,1.33);
      hand.mesh.scale.setScalar(.67);
      hand.mesh.position.set(x+.54+max(1.1,1.28*camera.aspect)*(1-extend)+.33*take,posture-.01-.18*take,z+.24);
      hand.mesh.rotation.set(.16,-.46,-.15);
      hand.close(.12+.78*take);
      hand.mesh.localToWorld(handoff.set(-.115,-.047,.014));
      grip.lerp(handoff,take);
    }
    pick.position.copy(grip);
    pick.rotation.set(1.57*(drop-carry),-.095,tool*(1-drop)-.17*drop+.06*bounce-.18*carry-.12*take,'YXZ');

    if (hero) {
      hero.group.visible = true;
      hero.pose(t,dt,{
        x,y,z, yaw: -.68-.26*retreat-1.86*smoothstep(chase,.01,.42)+3.04*turn+.22*home,
        pitch:.15*dash-.19*spring+.21*crouch-.058*chirp, roll:.069*sin(t*3)+.17*waiting+.18*spring-.19*chirp,
        gazeUp:.12+.19*waiting-.23*crouch+.14*home, hang:0, reach, anchor,
        flinch:.17*spring, slip:0, plead:.16+.34*home, tap:chirp,
        scramble:.15*retreat + 1.24*excited, reduced:still,
      });
    }

    // The return shot must keep both the blade and the claw in frame.
    const portrait = camera.aspect < .8;
    camera.fov = portrait ? 57 : 43;
    camera.updateProjectionMatrix();
    function shot(cx,cy,cz,yaw,tilt,height,width) {
      const d = max(height,width/camera.aspect)/(2*Math.tan(PI*camera.fov/360));
      aim.set(cx,cy,cz);
      camera.position.set(sin(yaw)*cos(tilt),sin(tilt),cos(yaw)*cos(tilt)).multiplyScalar(d).add(aim);
      camera.lookAt(aim);
    }
    // The miner staggers out as we follow the pick. Ease up from deck
    // height during the recovery so the return starts on the same frame.
    if (start) {
      shot(lerp(.067,.18,follow),lerp(.75,.324,follow),lerp(1.14,.65-.75*retreat,follow),
        lerp(.345,.05,follow),lerp(.115,.035,follow),lerp(3.17,3.13,follow),lerp(2.68,2.81,follow));
    } else {
      const floor = smoothstep(chase,hitAt,2.52), rise = smoothstep(chase,2.69,3.2);
      shot(lerp(.18-.18*run,.055,rise),lerp(.324-.105*floor,posture-.132+.28*(1-home),rise),
        lerp(.65-.75*retreat-1.91*run,z,rise),lerp(.05-.19*run,.075,rise),
        lerp(.035+.155*run+.21*floor,.119,rise),lerp(3.13+.14*dash-1.05*floor,2.38-.49*home,rise),
        lerp(2.81+.18*dash-.36*floor,2.49,rise));
      camera.rotateZ(.044*pulse(chase,hitAt,2.16));
    }
    thief.head.getWorldPosition(crown);
    dazed.forEach((star,i) => {
      star.visible = chase > 2.33;
      if (!star.visible) return;
      const a = t*3.7+i*PI*2/3;
      star.position.set(crown.x+.28*cos(a),crown.y+.36+.07*sin(2*a),crown.z+.25*sin(a));
      star.quaternion.copy(camera.quaternion);
      star.rotateZ(a);
    });
    hero?.faceCamera?.(camera);
    if (taunt && hero) return aim.copy(hero.eyePoint);
  }
  draw.group = group;
  return draw;
}
