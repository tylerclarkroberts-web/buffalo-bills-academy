// All close-ups use the same joints, markings and evolution gear as live partners.
import * as T from 'three';
import { BY_ID } from '../../../server/engine/creatures.js';
import { makeBug } from '../valley/figures.js';
import { disposeTree, Facets } from '../valley/facets.js';

const { sin, cos, max } = Math;
const V = T.Vector3;
const { clamp, lerp } = T.MathUtils;
const leather = 0x7f4331, welt = 0xe8ae54, rubber = 0x272029, seam = 0x381f21;

function prop(f) {
  const mesh = new T.Mesh(f.geometry(), new T.MeshPhongMaterial({
    vertexColors: true, side: T.DoubleSide, shininess: 24, specular: 0x39302d,
  }));
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

// The heel pivots above the lip. Leave the toes and the claw in view on impact.
export function workBoot(striding = false) {
  const f = new Facets();
  const cuff = [0, .39, -.21];
  if (striding) {
    // In first person the lens looks along the leg. Bend at the knee
    // and carry the trouser leg out of frame below the camera.
    const knee = [.06, 1.12, -1.38];
    f.rod(cuff, knee, .228, .316, 0x273648, 10);
    f.oval(...knee, .321, .32, .36, 0x34495c, 12, 7);
    f.rod(knee, [.17, 1.31, -4.3], .32, .49, 0x243142, 10);
    f.rod([.05, .92, -1.06], [.06, .99, -1.15], .311, .315, 0x46576a, 10);
  } else f.rod(cuff, [.22, 1.95, -1.06], .22, .34, 0x273648, 10);
  f.rod([.02, .62, -.335], [.03, .75, -.41], .277, .269, 0x566377, 10);
  f.rod([.03, .65, -.354], [.03, .69, -.377], .281, .28, welt, 10);
  f.rod([0, .18, -.14], [.025, .61, -.32], .24, .26, leather, 12);
  f.rod([.022, .50, -.28], [.03, .60, -.32], .267, .282, seam, 12);
  f.oval(0, .246, -.018, .25, .197, .48, leather, 16, 8, -.065);
  f.oval(0, .219, .231, .254, .144, .25, 0x414754, 14, 6, -.03);
  f.oval(0, .136, .005, .274, .059, .505, welt, 16, 5);
  f.oval(0, .092, .005, .284, .063, .516, rubber, 16, 5);
  for (let i = -3; i <= 3; i++) {
    const z = i * .133;
    f.box(0, .046, z, i % 3 === 0 && i ? .31 : .451, .091, .093, rubber);
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const y = .368 + .044 * i, z = .154 - .053 * i;
      f.oval(.128 * s, y, z, .036, .03, .034, 0xbb752a);
      f.rod([.128 * s, y, z], [-.128 * s, y + .054, z - .033], .016, .016, 0xffd080);
    }
    for (const z of [.15,.24,.33]) f.oval(.245 * s, .206, z, .02, .02, .02, 0xc9bab1);
  }
  return prop(f);
}

// Palm faces up. The wrist and four individually curled finger joints carry the
// partner's weight on the cast and wrap back around its belly on the way out.
export function gauntlet() {
  const f = new Facets();
  const wrist = f.joint(0, 0, 0);
  f.rod([.26, -.1, 0], [4.35, -.87, -1.27], .173, .51, 0x344257, 10);
  f.rod([.46, -.14, -.043], [.555, -.16, -.07], .227, .224, welt, 12);
  f.rod([.246, -.1, 0], [.412, -.13, -.04], .223, .237, seam, 12);
  f.oval(.078, -.096, 0, .325, .124, .265, leather, 14, 7);
  f.oval(.051, -.043, .003, .27, .056, .226, 0xb5794d, 12, 5);
  const fingers = [];
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * .123;
    const x = -.382 + Math.abs(i - 1.7) * .043;
    fingers.push(f.joint(-.094, -.1, z, wrist));
    f.rod([-.08, -.103, z], [x, -.077, z], .077, .063, leather, 8);
    f.rod([x + .045, -.081, z], [x + .02, -.08, z], .069, .067, seam, 8);
    f.oval(x, -.045, z, .074, .101, .064, 0xb06c41);
  }
  const thumb = f.joint(.19, -.092, .158, wrist);
  f.rod([.218, -.089, .152], [.13, .024, .333], .126, .086, leather, 9);
  f.rod([.13, .024, .333], [-.026, .095, .328], .084, .071, 0xb5794d, 8);
  f.oval(-.026, .095, .328, .077, .067, .074, leather);
  const mesh = f.rig();
  mesh.castShadow = mesh.receiveShadow = true;
  return {
    mesh,
    close(t) {
      thumb.rotation.x = .32 - .45 * t;
      fingers.forEach((finger, i) => { finger.rotation.z = -.074 - (.49 + .1 * i) * t; });
    }
  };
}

// A glistening cornea bound directly to each eye pivot. Two reflected lights,
// a lower crescent of furnace light and a water line move with the camera.
function glassEyes(head, eyes) {
  // The three shell-dwelling species have no articulated eye stalks.
  if (!eyes.length) eyes = [-1,1].map(s => {
    const eye = new T.Group();
    eye.position.set(s*.138,.056,.185);
    head.add(eye);
    return eye;
  });
  const sphere = new T.SphereGeometry(1, 24, 16);
  const water = new T.MeshPhongMaterial({
    color: 0x9adeff, specular:0xffffff, emissive:0x3788a0, shininess:45,
    transparent:true, opacity:.8, depthWrite:false,
  });
  const gaze = new T.Vector2();
  const material = new T.ShaderMaterial({
    uniforms: { gaze: { value: gaze }, closed: { value: 0 } },
    vertexShader: `
      varying vec3 n;
      void main() {
        n = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 n;
      uniform vec2 gaze;
      uniform float closed;
      void main() {
        vec3 v = normalize(n);
        vec2 p = v.xy - gaze;
        float r = length(p);
        float line = .5 + .5*sin(atan(p.y,p.x)*56.);
        vec3 iris = vec3(.033,.166,.163) * (.45 + line*.2 + max(0., -p.y));
        vec3 col = mix(vec3(.002,.003,.009),iris, smoothstep(.55,.618,r) * (1. - smoothstep(.74,.93,r)));
        col += vec3(.21,.39,.64) * pow(max(v.y,0.),2.) * .56;
        col += vec3(1.,.23,.054) * pow(max(-v.y,0.),3.) * .53;
        col += vec3(.48,.73,.83) * pow(1. - max(0.,v.z),3.) * .58;
        col += vec3(.48,.89,1.) * (1. - smoothstep(.008,.044, abs(v.y+.69+v.x*v.x*.15))) * .58;
        col += vec3(2.8,2.65,2.3) * (1. - smoothstep(.139,.155,length(v.xy-vec2(-.29,.4))));
        col += vec3(1.4,1.8,2.) * (1. - smoothstep(.057,.076,length(v.xy-vec2(.24,.24))));
        gl_FragColor = vec4(mix(col,vec3(.025,.013,.022),closed),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const details = eyes.slice(0,2).map(eye => {
    const orb = new T.Mesh(sphere, material);
    const r = clamp(Math.abs(eye.position.x) * .83, .097, .19);
    orb.position.z = .49 * r;
    const drop = new T.Mesh(sphere, water);
    eye.add(orb,drop);
    return { orb, eye, r, drop };
  });
  return (t, plead, flinch, eyePoint, tears) => {
    eyePoint.set(0,0,0);
    gaze.set(.061 * sin(t * 1.76), .031 + .13 * plead);
    for (const {orb,eye,r,drop} of details) {
      const size = r * (.87 + .17 * plead);
      if (!eye.isBone) eye.scale.y = 1;
      eye.scale.y *= 1-.931*flinch;
      material.uniforms.closed.value = 1-T.MathUtils.smoothstep(eye.scale.y,.21,.69);
      eyePoint.add(eye.position);
      // Moisture pools at the lower lid, then spills when the bug looks up.
      const phase = (t + (eye.position.x > 0 ? 2.67 : .17)) % 4.58;
      const fall = clamp((phase-2.03)*2.65,0,1);
      const d = size*.218*max(0,(plead-.29)/.71)*T.MathUtils.smoothstep(phase,0,2.03)*(1-fall*fall);
      drop.visible = !!tears && d>.001 && eye.scale.y>.55;
      drop.position.set(-.081*size,-size*(.81+fall*fall*4.77),1.274*size);
      drop.scale.set(d,d*(.85+fall*2.17),d);
      orb.scale.set(size, size * (1.03 + .08 * plead), size * .978);
    }
    head.localToWorld(eyePoint.divideScalar(details.length));
  };
}

function claw(main, light, ink) {
  const f = new Facets();
  f.oval(0, .061, .025, .127, .058, .148, main, 10, 6);
  for (const i of [-1, 0, 1]) {
    const x = i * .082;
    f.rod([i * .056, .083, .054], [x, .112, -.063], .054, .046, light, 8);
    f.rod([x, .112, -.063], [x, .009, -.155 + .031 * Math.abs(i)], .042, .009, ink, 8);
    f.oval(x, .112, -.063, .043, .04, .046, light);
  }
  return prop(f);
}

// An articulated tarsus follows the rim while the body swings underneath.
// The second joint bows outwards as the shoulder approaches the lip.
function reachingLeg(parent, bug, head, legs, arms) {
  const pal = bug.style?.bugskin?.pal || BY_ID[bug.species]?.look?.pal || [];
  const [ink = 0x403039, , main = 0x82645d, light = 0xfcbd69] = pal;
  const hand = claw(main, light, ink);
  const limb = new Facets();
  limb.rod([0, 0, 0], [0, 0, 1], .059, .036, main, 9);
  limb.oval(0, 0, 0, .064, .068, .18, light);
  const a = prop(limb), b = a.clone();
  parent.add(hand, a, b);
  const fore = arms?.find(l => l.s < 0) ||
    legs?.filter(l => l.s < 0).sort((u,v) => v.upper.position.z - u.upper.position.z)[0];
  const shoulder = fore?.upper || fore?.shoulder;
  const arm = new V(), wrist = new V(), joint = new V();
  function connect(mesh, v, w) {
    mesh.position.copy(v);
    mesh.lookAt(w);
    mesh.scale.z = v.distanceTo(w);
  }
  return (reach, slip, flinch, anchor, tap, knock) => {
    a.visible = b.visible = hand.visible = reach > .001;
    if (shoulder) {
      shoulder.scale.setScalar(max(.001, 1 - reach));
      if (tap) {
        shoulder.rotation.z += .34*tap;
        shoulder.rotation.x -= .441*tap;
      }
    }
    if (!hand.visible) return;
    if (shoulder) shoulder.getWorldPosition(arm);
    else head.localToWorld(arm.set(.24, -.21, -.06));
    if (anchor) wrist.copy(anchor);
    else wrist.set(.316, .044, .124 + .026 * slip);
    wrist.y += knock*.088;
    wrist.lerpVectors(arm, wrist, reach);
    joint.lerpVectors(arm, wrist, .52);
    joint.x += reach * (.21 - .087 * slip);
    if (anchor) joint.y -= .15*reach;
    joint.z += reach * (.091 + .042 * flinch);
    connect(a, arm, joint);
    connect(b, joint, wrist);
    hand.position.set(wrist.x, .006+knock*.088, wrist.z - .117);
    hand.rotation.x = knock*.32;
    if (reach < 1 || anchor) hand.position.y = wrist.y - .039;
    if (anchor) {
      // Curl over the brass cuff on the camera side of the wrist.
      hand.position.set(wrist.x+.046,wrist.y-.084,wrist.z+.012);
      hand.rotation.x -= .41;
    }
    hand.scale.set(reach, reach * (1 - flinch * .56), reach);
    hand.rotation.y = anchor ? Math.PI : -.18 + slip * .096;
  };
}

export function ritualBug(scene, data, models, size = 1) {
  const group = new T.Group();
  const style = { ...data.style, variety: data.variety || data.style?.variety };
  const bug = makeBug({ ...data, style, altitude: 0 }, false, models);
  const { mesh, portraitRig: {head, eyes, legs, arms} } = bug;
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  scene.add(group);
  const { max: high, min: low } = mesh.geometry.boundingBox;
  const scale = size * clamp(.847 / max(high.y - low.y, (high.x - low.x) * .56, .7), .29, .92);
  mesh.scale.setScalar(scale);
  const height = head.userData.pivot.y * scale * (arms ? .95 : .67);
  const gap = Math.abs(eyes[0]?.position.x || .16) * scale;
  const gaze = glassEyes(head, eyes);
  const grip = reachingLeg(group, data, head, legs, arms);
  const tmp = new V();
  const headPoint = new V(), eyePoint = new V();
  const lean = arms ? -.12 : -1.35;
  const state = { hp: 1, altitude: 0 };
  return {
    group, height, gap, headPoint, eyePoint, upright: !!arms, standing: head.userData.pivot.y * scale,
    pose(t, dt, { x, y, z, yaw, pitch, roll, gazeUp, hang, reach, flinch, slip, plead, scramble, reduced, anchor, tap, knock=0, tears=false, faceMiner=0 }) {
      bug.pose(t, dt, scramble, state, reduced, 0);
      mesh.rotation.set(pitch + lean * hang, yaw - 2.92*faceMiner, roll, 'YXZ');
      head.rotation.set(-gazeUp - lean * hang + flinch * .28, (anchor ? -.17 : -.64) * yaw + .045 * sin(1.6 * t), .074 * cos(1.7 * t));
      // Direct the shot around the eyes, whatever the partner's proportions.
      mesh.position.set(0, 0, 0);
      head.getWorldPosition(tmp);
      mesh.position.set(x - tmp.x, y - tmp.y, z - tmp.z);
      head.getWorldPosition(headPoint);
      gaze(t, plead, flinch, eyePoint, tears);
      grip(reach, slip, flinch, anchor, tap, knock);
    },
    dispose() { disposeTree(group); }
  };
}
