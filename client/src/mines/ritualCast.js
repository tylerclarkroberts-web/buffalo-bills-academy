import * as T from 'three';
import { buildVisitor } from './visitorMesh.js';
import { buildHeeshee, poseHeeshee } from './heesheeMesh.js';
import { batchJoints } from './batchJoints.js';
import { marks } from './pyramidRoute.js';

const { sin, cos, PI } = Math;
const { smoothstep } = T.MathUtils;
const turn = 2 * PI;

// Dress the mine visitor in his ceremonial mantle. Preserve his face, neck
// proportions and extraordinarily long fingers, even for the close shots.
function dressVisitor({ Follower, SleeveLeft, SleeveRight }) {
  const { group, head, hands, mats } = buildVisitor();
  const old = new Set();
  group.traverse(node => { if (node.isMesh) old.add(node.geometry); });
  Follower.add(head);
  head.scale.setScalar(1.38);
  head.position.z = .134;
  const sleeves = [SleeveLeft, SleeveRight];
  hands.forEach((hand, i) => {
    sleeves[i].add(hand);
    hand.position.set(i ? .457 : -.457, -.186, .376);
    hand.scale.setScalar(1.33);
  });
  // The coat is hidden by the mantle. The remaining facial shapes and
  // fingers can be batched by paint within each moving joint.
  for (const mat of mats) mat.transparent = false;
  for (const joint of [head, ...hands]) {
    batchJoints(joint);
    joint.traverse(node => old.delete(node.geometry));
  }
  for (const geo of old) geo.dispose();
  mats[1].dispose();
  const mouth = new T.Mesh(new T.BoxGeometry(.056,.032,.008), mats[2]);
  mouth.position.set(0,-.073,.134);
  head.add(mouth);
  return { head, hands, mouth, sleeves };
}

export function wardBeast(root) {
  const beast = buildHeeshee();
  // The shaft supplies its own orange and blue lighting. Remove the two
  // personal tunnel lights so they don't wash out the other actors.
  const fills = [];
  beast.group.traverse(node => { if (node.isLight) fills.push(node); });
  for (const l of fills) l.removeFromParent();
  beast.group.position.y = .08;
  beast.group.scale.setScalar(1.04);
  beast.group.visible = true;
  root.add(beast.group);

  return beast;
}

export function ritualCast(root, joints) {
  const { Follower } = joints;
  const visitor = dressVisitor(joints);
  const beast = wardBeast(root);
  // Keep the light inside his reach. The feather tips are his eyes and
  // need to read against the brazier even when he turns away from its flame.
  const brow = new T.PointLight(0xffda83, .43, 1.05, 1.6);
  root.add(brow);
  beast.mats[7].emissiveIntensity = 2.8;
  beast.mats[0].emissive.set(0x272238);
  beast.mats[1].emissive.set(0x2c2534);
  const actors = ['Osama','Jafar','Heeshee'].map((name, i) => {
    const other = i === 2;
    const body = other ? beast.group : joints[name];
    const id = name.toLowerCase();
    const [x,z] = marks[id];
    const side = i - 1;
    const start = new T.Vector3(), end = new T.Vector3();
    const anchor = new T.Vector3(0, 1.353, .354);
    if (other) anchor.set(0, .575, .362);
    return {
      id, body, head: joints[name+'Head'], arm: joints[name+'Arm'],
      base: new T.Vector3(x, body.position.y, z), turn: side ? -side*.36 : -.26,
      source: visitor.hands[side < 0 ? 0 : 1], anchor, target: other ? beast.torso : body,
      side, start, end, talk: 0, look: 0,
    };
  });

  let last = 0, speaking = 0, bow = 0;
  return (time, { phase, speaker, speech = 1, cue, reduced, closeUp, e, release, gaze, watch }) => {
    const ease = reduced ? 1 : 1 - Math.exp(-9 * Math.max(0, time - last));
    last = time;
    const talk = id => speaker === id && !reduced ? speech : 0;
    const breath = sin(time * 1.9);
    const pulse = sin(time * 8.6) * .67 + cos(time * 12.7) * .33;
    // "When he lifts his hand, we move." The weight arrives a beat after
    // the gesture. Haul all three workers up on their strings, then drop.
    const up = cue === 'bound' ? e - 2.61 : -1;
    const tug = shift => reduced ? 0 : smoothstep(up-shift,0,.24) * (1-smoothstep(up-shift,.59,.95));
    const jerk = tug(.12);
    const shift = smoothstep(release, .18, 1.41);
    const turnBack = smoothstep(release, 2.87, 4.81);
    const climb = smoothstep(release, .46, 1.77);
    const reach = smoothstep(release, 1.14, 1.97)*(1-smoothstep(release, 2.31, 2.84));
    const stepAside = smoothstep(release, 2.68, 5.26);
    const retreat = smoothstep(release, 2.33, 3.4);
    speaking += (talk('follower') - speaking) * ease;
    bow += (Number(phase === 'ledge' || phase === 'fall') - bow) * ease;
    // The visitor walks up the stairs, puts one hand to the clock, then
    // backs off the runner. His head turns before the rest of him does.
    Follower.visible = !closeUp;
    const facing = PI*smoothstep(release, .09, 1.38)*(1-turnBack);
    const step = sin((climb+stepAside)*PI*6);
    Follower.position.set(.647*climb - 1.952*stepAside,
      .54 + .584*climb - .356*retreat - .466*stepAside + .018*step + .041*breath*(1-reach-stepAside),
      -2.96 - .995*climb + .541*retreat + .571*stepAside);
    const sight = watch ? Math.atan2(watch.x-Follower.position.x,watch.z-Follower.position.z) : 0;
    const pitch = watch ? Math.atan2(Follower.position.y+2.08-watch.y,watch.z-Follower.position.z) : 0;
    Follower.rotation.set(0,facing+.55*sight*turnBack,step*.021);
    visitor.head.rotation.set(.071 + .083*speaking*pulse + bow*.138 + (pitch-.071)*turnBack,
      sin(time*.78)*.066*(1-turnBack) - .88*sin(PI*turnBack) + .45*sight*turnBack, -.076+.049*breath);
    visitor.mouth.scale.y = .1 + speaking*(.53+.4*pulse);
    visitor.sleeves.forEach((arm, i) => {
      const sign = i ? 1 : -1;
      const press = i ? reach : 0;
      const rise = tug(0)*(i ? 1 : .47) + .25*speaking;
      arm.rotation.z = sign * (.068*breath*(1-press) + .76*rise + 1.007*press - .92*stepAside);
      arm.rotation.x = (-.139 + .047*sin(time*1.6+i))*(1-press);
      visitor.hands[i].rotation.set(-.49+.094*breath*(1-press)-.98*press, -.26*sign*(1-press), sign*(.1-.399*rise-.46*press));
    });

    for (const [i, a] of actors.entries()) {
      const { body, head, arm, side, base } = a;
      a.talk += (talk(a.id)-a.talk) * ease;
      const sway = sin(time*2.24 + i*1.87);
      const nod = .08*bow + .31*shift + .087*a.talk*pulse + sway*.031;
      const raise = .174*jerk + .045*a.talk + .011*sway;
      // The miner can come around either side of the rim. The shoulders
      // turn with the gaze, keeping the thread anchored to the same socket.
      if (gaze) {
        const angle = Math.atan2(gaze.x-base.x, Math.max(.1, gaze.z-base.z));
        a.look += (T.MathUtils.clamp(angle,-1.32,1.32)-a.turn-a.look) * ease;
      } else {
        // Match the oblique dialogue shots. The threads pull Jafar
        // straight again when the Follower takes his weight.
        a.look = 0;
        if (a.id === speaker && i === 1) a.look = -.36*(1-jerk);
        if (a.id === speaker && i === 2) a.look = -.17;
      }
      body.visible = !closeUp;
      if (body === beast.group) {
        poseHeeshee(beast, time*1000, { fan: .66 + .2*sway, snap: a.talk*(.15+.14*pulse), reduce: reduced });
        beast.torso.rotation.x += .11*nod - .18*jerk;
        beast.head.rotation.x += (gaze ? -.345 : -.466) + nod + .19*jerk;
        beast.head.rotation.y += .34*a.look;
        beast.leftArm.rotation.x -= jerk*.76;
        beast.rightArm.rotation.x -= jerk*.66;
      } else {
        head.rotation.set(.054+nod-.321*jerk, .09*sway + .038*side + .34*a.look, side*(.03+.047*breath+.187*jerk));
        arm.rotation.x = -.163-.078*sway-.423*a.talk-.634*jerk;
        arm.rotation.z = side * (-.08 + .261*jerk - .066*a.talk*pulse);
      }
      body.rotation.set(-.089*jerk, a.turn + .66*a.look + .16*side*shift, side*.084*jerk);
      body.position.set(base.x+(side ? side*.525 : .21)*shift,base.y+raise,base.z+.113*a.talk);
      if (Follower.visible) {
        a.source.localToWorld(a.start.set(0,-.211,.035));
        a.target.localToWorld(a.end.copy(a.anchor));
      }
    }
    // Leave the light in the render list when actors hide for close-ups.
    // Changing the light count would recompile shaders at the cut.
    brow.intensity = closeUp ? 0 : .43;
    beast.head.localToWorld(brow.position.set(0,.11,.46));
    return actors;
  };
}

// Glass filaments, moving grains, seal runes and their fragments share one
// dynamic batch. Every endpoint follows the actual posed fingertip or clasp.
export function ritualMagic(root) {
  const crystal = new T.InstancedMesh(
    new T.OctahedronGeometry(1),
    new T.MeshBasicMaterial({ transparent: true, opacity: .95, blending: T.AdditiveBlending,
      depthWrite: false, toneMapped: false }),
    512,
  );
  crystal.instanceMatrix.setUsage(T.DynamicDrawUsage);
  crystal.frustumCulled = false;
  crystal.renderOrder = 2;
  root.add(crystal);
  const lamp = new T.PointLight(0x4deeff, 1.5, 4);
  root.add(lamp);

  const from = new T.Vector3(), to = new T.Vector3(), delta = new T.Vector3();
  const axis = new T.Vector3(0,1,0);
  const shard = new T.Object3D(), color = new T.Color();
  const jade = 0x14eed7, snow = 0xbafff2, violet = 0x8167ff, gold = 0xffb657;
  function paint(tint, energy) {
    shard.updateMatrix();
    crystal.setMatrixAt(crystal.count, shard.matrix);
    crystal.setColorAt(crystal.count++, color.setHex(tint).multiplyScalar(energy));
  }
  function spark(x,y,z,r,h,tint,energy=1,angle=0) {
    shard.scale.set(r,h,r);
    shard.rotation.set(0,0,angle);
    shard.position.set(x,y,z);
    paint(tint,energy);
  }
  function thread(r,tint,energy) {
    delta.subVectors(to,from);
    shard.scale.set(r,delta.length()*.74,r);
    shard.quaternion.setFromUnitVectors(axis,delta.normalize());
    shard.position.lerpVectors(from,to,.5);
    paint(tint,energy);
  }
  function tether(t, actor, index) {
    const { start, end, talk, side } = actor;
    const beat = .8 + .13*sin(t*5+index) + .25*talk;
    const outer = index !== 1;
    const sag = outer ? .99 : -.178;
    function sample(out, u) {
      const wave = sin(PI*u);
      out.lerpVectors(start,end,u);
      out.y += (sag + .041*sin(t*6 + u*8))*wave;
      out.x += side * (outer ? .28 + 1.71*u*u : -.264) * wave;
      // Arc high above the near pair, in front of their shoulders.
      out.z += (outer ? .795 : .846)*wave;
    }
    from.copy(start);
    for (let k=1; k<=24; k++) {
      sample(to,k/24);
      thread(.014, jade, .81*beat);
      thread(.042, violet, .196*beat);
      from.copy(to);
    }
    for (let k=0; k<9; k++) {
      const u = (k/9+t*.39)%1;
      sample(to, u);
      spark(to.x,to.y+.022*sin(t*4+k),to.z,.018,.034,jade,beat);
    }
    spark(end.x,end.y,end.z,.069,.089,snow,beat);
    spark(end.x,end.y,end.z,.113,.129,jade,.21*beat);
    spark(start.x,start.y,start.z,.055,.093,jade,.51*beat,t);
  }

  return (t, actors, { closeUp, release, reduced, wind, gap }) => {
    crystal.count = 0;
    crystal.visible = !closeUp;
    lamp.intensity = closeUp ? 0 : (1.4 + .19*sin(t*4.3))*(1-wind);
    lamp.position.set(0,2.3+wind*.413,-1.686-wind*2.25);
    if (closeUp) return;
    if (release < .85) actors.forEach((actor,i) => tether(t,actor,i));

    // One pulse under his hand. As the bolts retract, the marks go dark.
    const dark = smoothstep(release,2.31,2.62);
    if (dark < 1) {
      const rho = 1.102 + .044*sin(t*2);
      const angle = .067*t + wind*.67;
      const bright = (.54 + .56*wind)*(1-dark);
      for (let i=0; i<13; i++) {
        const a = angle + turn*i/13;
        const x = rho*sin(a), y = 3 + rho*cos(a);
        spark(x,y,-4.634,.045,.104,jade,bright,-a);
        spark(x,y,-4.634,.029,.061,snow,bright,-a);
        for (const s of [-1,1]) {
          const b = a + s*.101;
          spark(rho*sin(b),3+rho*cos(b),-4.634,.012,.137,jade,bright,PI/2-b);
        }
      }
    }
    // Grit shaken loose by the sliding leaves catches the furnace light.
    if (gap > 0 && !reduced) {
      for (let i=0; i<82; i++) {
        const f = (release - 3.6 - i*.029)*1.29;
        if (f<=0 || f>=1) continue;
        spark(sin(9.8*i)*1.11,4.21-2.85*f*f,-4.91+f*.42,
          .008,.018,i%4 ? snow : gold,.49*sin(f*PI));
      }
    }
    crystal.visible = crystal.count>0;
    crystal.instanceMatrix.needsUpdate = true;
    if (crystal.instanceColor) crystal.instanceColor.needsUpdate = true;
  };
}
