import * as T from 'three';
import { makePyramidWalk } from './pyramidWalk.js';
import { marks, passage } from './pyramidRoute.js';
import { loadModels } from '../valley/models.js';
import { disposeTree } from '../valley/facets.js';
import { makePressScene } from './pressScene.js';
import { loadRitualStage, loadPressStage } from './ritualStage.js';
import { ritualBug, workBoot, gauntlet } from './ritualActors.js';
import { ritualFire, IMPACT, MOLTEN } from './ritualFire.js';

const { sin, cos, min, max, PI } = Math;
const { lerp, smoothstep, clamp } = T.MathUtils;
const held = ['choose','remember','farewell'];
const hanging = ['ledge','stomp','saving','fall','rescue'];

function lighting(scene) {
  function light(l, x, y, z) {
    l.position.set(x, y, z);
    scene.add(l);
    return l;
  }
  const key = light(new T.DirectionalLight(0xffdea8,1.95), -2.1,5,4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024,1024);
  Object.assign(key.shadow.camera, {left:-4.6,right:4.6,top:5,bottom:-4,near:.1,far:14});
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -.0003;
  key.shadow.normalBias = .013;
  const rim = light(new T.DirectionalLight(0x87bfff,1.66), 3,3,-5);
  const fill = light(new T.HemisphereLight(0xffeddf,0xff5a36,.71),0,1,0);
  const fire = light(new T.PointLight(0xff591d,7,8), 0,-1.5,1.93);
  const lamps = [-3,3].map(x => light(new T.PointLight(0xff7a28,10,5.5),x,1.47,-.62));
  const dial = light(new T.PointLight(0xffb363,3,6),0,3,-3.54);
  return {
    tick(t, open, impact, strength=1) {
      key.intensity = 1.95*strength;
      fill.intensity = .71*strength;
      const flicker = sin(t*10.7)*.42 + cos(t*16.4)*.58;
      rim.intensity = (1.66 + .57*open)*strength;
      fire.intensity = 7+flicker+max(0,1-Math.abs(impact)*1.72)*19;
      lamps[0].intensity = 9+flicker*1.63;
      lamps[1].intensity = 8.5+sin(t*13.13)*1.41;
      dial.intensity = 3+open*2;
    },
    dispose() { key.shadow.dispose(); }
  };
}

// Pose around the head, so a long snout or a different gait never moves the
// whole shot. Time values match the sound cues in the ceremony.
function perform(hero, hand, boot, phase, e, t, dt, stomps, reduced, savedMe) {
  const cast = phase === 'throw', save = phase === 'rescue', fall = phase === 'fall';
  const grab = save ? smoothstep(e,0,.77) : 0;
  const lift = save ? smoothstep(e,.77,2.13) : 0;
  const release = cast ? smoothstep(e,.21,.56) : 0;
  const wind = cast ? smoothstep(e,0,.21)*(1-release) : 0;
  const fly = cast ? clamp((e-.56)/1.23,0,1) : 0;
  const drop = fall ? clamp((e-.12)/(IMPACT-.12),0,1) : 0;
  const catchRim = cast ? smoothstep(e,1.46,1.79) : 0;
  const hang = cast ? smoothstep(e,1.12,1.76) : hanging.includes(phase) ? 1-lift : 0;
  const releaseGrip = fall ? smoothstep(e,0,.24) : save ? smoothstep(e,.75,1.09) : 0;
  const reach = cast ? catchRim : hang*(1-releaseGrip);
  const strike = phase === 'stomp';
  const final = stomps >= 3;
  const press = strike ? smoothstep(e,.31,.38)*(final ? 1 : 1-smoothstep(e,.55,.81))
    : phase === 'saving' || fall ? 1 : 0;
  const slip = (stomps-(strike ? 1-smoothstep(e,.36,.55) : 0))/3;
  const jolt = strike ? smoothstep(e,.33,.38)*(1-smoothstep(e,.4,.84))
    : cast ? catchRim*(1-smoothstep(e,1.79,2.23)) : 0;
  const breathe = .016*sin(t*2.41);
  const hurt = .17*slip + .077*jolt;
  const ledgeX = -.156+.037*sin(t*2.1), ledgeY = -.304-hurt+breathe;
  const ledgeZ = .617 + .046*cos(t*2.1);

  const stepIn = cast ? smoothstep(e,1.85,2.38) : save ? 1-smoothstep(e,0,.51) : 1;
  boot.visible = phase === 'ledge' || strike || phase === 'saving' || fall || ((cast || save) && stepIn>0);
  if (boot.visible) {
    const raise = strike ? smoothstep(e,0,.267)*(1-smoothstep(e,.267,.38)) : 0;
    boot.position.set(.40+.11*raise,.044+.71*raise+.015*press+.13*sin(stepIn*PI),-.65+.37*press-.062*raise-1.65*(1-stepIn));
    boot.rotation.set(.038+.15*raise-.041*press, -.164, .02*raise);
  }
  hand.mesh.visible = held.includes(phase) || (cast && e < 1.16) || save;
  const withdraw = cast ? smoothstep(e,.56,1.16) : 0;
  const palmY = .64 + breathe - .153*wind + .49*release;
  const palmZ = -.78 - .38*wind + .56*release;
  const under = ledgeY-hero.height+.028;
  hand.mesh.position.set(
    save ? lerp(ledgeX+1.74*(1-grab),0,lift) : 4.12*withdraw,
    save ? lerp(under+.31*(1-grab),palmY,lift)+.41*sin(lift*PI) : palmY-.19*withdraw,
    save ? lerp(ledgeZ,palmZ,lift**2) : palmZ+1.16*withdraw,
  );
  hand.mesh.scale.setScalar(hero.upright ? 1 : 1.26);
  hand.mesh.rotation.y = -.43-.63*withdraw-(save ? .49*(1-lift) : 0);
  hand.mesh.rotation.z = -.053 - .17*withdraw;
  hand.close(save ? grab*(1-.57*lift) : .43*(1-release)+.33*wind);

  let x = 0, y = palmY+hero.height, z = palmZ+.18;
  if (cast) {
    x = lerp(0,ledgeX,fly) - .24*sin(fly*PI);
    y = lerp(y,ledgeY,fly) + 4.8*fly*(1-fly);
    z = lerp(z,ledgeZ,fly) + .33*sin(fly*PI);
  } else if (hanging.includes(phase)) {
    x = lerp(ledgeX,0,lift) - .18*sin(drop*PI);
    y = lerp(ledgeY,y,lift) + .41*sin(lift*PI) - (ledgeY-MOLTEN)*(drop**2);
    z = lerp(ledgeZ,z,lift**2) + (2.25-ledgeZ)*drop;
  }
  const turn = cast ? sin(fly*PI) : 0;
  const plead = phase === 'choose' ? .21 : phase === 'remember' ? .21+.39*smoothstep(e,0,1.85) : phase === 'farewell' ? .21+.79*smoothstep(e,.1,1.24) : 1;
  const knock = !reduced && savedMe && phase === 'ledge' && stomps < 2
    ? max(0,sin(PI*smoothstep(e,0,.12)),sin(PI*smoothstep(e,.23,.38))) : 0;
  hero.group.visible = !fall || e < IMPACT;
  hero.pose(t,dt,{
    x, y, z,
    yaw: -.26*(1-hang)+.135*hang-.39*turn+drop*2.6,
    pitch: -.16*wind+.28*turn-drop*2.2,
    roll: -.08*hang+.19*jolt-.41*turn-drop*1.27,
    gazeUp: .1+.234*plead+.69*hang, faceMiner: hang*(1-drop), hang, reach, slip,
    flinch: max(jolt,press*.62), plead, reduced, knock, tears: !held.includes(phase),
    scramble: .21*hang + .76*turn + .79*jolt + drop*.74,
  });
  return jolt;
}

// Eye offsets from each actor’s mark, followed by the angle of the close-up.
const miners = {
  osama:[.10,1.94,.28,.36],
  jafar:[-.13,1.89,.25,-.62], heeshee:[-.19,1.99,.58,-.46],
  follower:[0,2.67,0,0],
};

function cameraRig(camera) {
  const aim = new T.Vector3();
  // Frame a minimum world width as well as height for portrait screens.
  function shot(x,y,z, angle, rise, height, width, offset=.11) {
    const d = max(height,width/camera.aspect) / (2*Math.tan(camera.fov * PI/360));
    aim.set(x,y,z);
    camera.position.set(sin(angle)*cos(rise),sin(rise),cos(angle)*cos(rise)).multiplyScalar(d).add(aim);
    camera.lookAt(aim);
    camera.rotateX(-offset);
  }
  function ledge(t,jolt) {
    shot(.012,-.24,.42,-2.77+.018*sin(.71*t),1.038,1.84,1.54,.061);
    camera.rotateZ(.016*jolt);
  }
  return (phase, e, t, speaker, hero, jolt, cue) => {
    const drift = sin(.54*t);
    if (phase === 'open' || phase === 'unlock') {
      // Dolly past the workers as they part. Stay on the visitor once
      // he has moved out of the way, with the tracks still in view.
      const lock = smoothstep(e,0,1.92), retreat = smoothstep(e,2.54,4.21), push = smoothstep(e,4.6,7);
      shot(.21*lock-.52*retreat,2.66+.35*lock-.31*retreat,-3.91-.81*lock+.51*retreat,
        -.102-.91*lock+1.08*retreat,.142+.171*lock-.28*retreat,4.56-2.79*lock+2.67*retreat-1.49*push,
        5.16-2.46*lock+2.31*retreat-1.29*push,.054);
    } else if (phase === 'arrival') {
      const move = smoothstep(e,0,5);
      shot(0,2.21-.38*move,-2.41,-.26*(1-move),.29-.26*move,9.85-3.56*move,10.49-3.39*move,.058);
    } else if (cue === 'bound' && (e >= 2.37 || !t)) {
      shot(0,1.86,-2.41,0,.04,5.3,7.1,.056);
    } else if (phase === 'demand' && speaker) {
      const [dx,y,dz,angle] = miners[speaker];
      const [mx,mz] = marks[speaker];
      const x = mx + dx, z = mz + dz;
      const close = smoothstep(e,0,3);
      // Push past the workers as he names the price.
      if (speaker === 'follower') shot(x,y-.09,z,0,-.04,2.13-.37*close,2.28-.38*close,.075);
      else shot(x,y-.14,z,angle+.023*drift,.04,2.1-.18*close,1.63,.09);
    } else if (!hero || phase === 'demand') {
      shot(0,1.8,-1.64,.061*drift,.064,5.63,6.28);
    } else {
      const { x,y,z } = hero.headPoint;
      if (held.includes(phase)) {
        const close = phase === 'farewell' ? smoothstep(e,0,1.93) : phase === 'remember' ? .6*smoothstep(e,0,1.85) : 0;
        const eye = clamp(hero.gap*8.25,.74,1.22);
        shot(x,lerp(y-.056,hero.eyePoint.y,close),lerp(z+.107,hero.eyePoint.z,close),-.32+.33*close+.069*drift,
          .235+.108*close,lerp(1.89,eye,close),lerp(1.55,eye*1.2,close),.089);
      } else if (phase === 'throw') {
        const move = smoothstep(e,0,1.29), end = smoothstep(e,1.43,2.39);
        shot(lerp(x,.018,end),lerp(y,-.21,end),lerp(z,.39,end),lerp(-.91+.22*move,-2.77+.018*sin(.71*t),end),
          lerp(.018+.29*move,1.038,end),lerp(3.1,1.84,end),lerp(2.65,1.54,end),lerp(.04,.061,end));
      } else if (phase === 'fall') {
        const tilt = smoothstep(e,0,2.25), draw = smoothstep(e,.72,2.99);
        shot(x,y,z,-2.77+.46*tilt,1.038+.41*tilt,1.84+draw*3.6,1.54+draw*2.13,.061);
      } else if (phase === 'rescue') {
        const up = smoothstep(e,.77,2.13);
        shot(lerp(.018,x,up),lerp(-.21,y-.113,up)+.42*sin(up*PI),lerp(.39,z+.107,up),
          -2.77+2.45*up,1.038-.8*up,1.85+.04*up+.31*sin(up*PI),1.67,.074+.036*up);
      } else ledge(t,jolt);
    }
  };
}

// Draw the scout in its own camera pass. It stays perched on the glove
// when the miner turns, ducks under a lintel or stands right against a wall.
function gloveView() {
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(43,1,.05,12);
  const hand = gauntlet();
  const lamp = new T.DirectionalLight(0xffd69a,2.1);
  lamp.position.set(1,3,2);
  scene.add(lamp,new T.HemisphereLight(0xffeddb,0xd26632,1.41),hand.mesh);
  let step=0;
  return {
    draw(renderer,hero,aspect,route,t,dt,still) {
      if (hero.group.parent!==scene) scene.add(hero.group);
      cam.aspect=aspect;
      cam.updateProjectionMatrix();
      cam.position.z=max(4.8,3.28/aspect);
      const half = cam.position.z*Math.tan(43*PI/360);
      step += route.walked*3.2;
      const bob=still ? 0 : .019*sin(t*2.2) + (route.moving ? .045*sin(step) : 0);
      // Keep the guide's eyes clear of the left stick on a landscape phone.
      const inset = renderer.domElement.clientHeight <= 480 && aspect > 1.2
        ? half*aspect*.61 : min(1.12,half*aspect*.51);
      const x = -half*aspect + inset;
      const y=-half+.31+bob+(aspect<.84 ? .36 : 0);
      hand.mesh.scale.setScalar(.8);
      hand.mesh.position.set(x,y,0);
      hand.mesh.rotation.set(.105,-2.24,-.09);
      hand.close(.34);
      hero.group.visible=true;
      hero.pose(t,dt,{x:x+.04,y:y+hero.height+.13,z:.022,yaw:.64,pitch:-.29,roll:-.07,
        gazeUp:.11,hang:0,reach:0,slip:0,flinch:0,plead:.19,scramble:0,reduced:still});
      renderer.autoClear=false;
      renderer.clearDepth();
      renderer.render(scene,cam);
      renderer.autoClear=true;
    },
    dispose() { disposeTree(scene); },
  };
}

// React owns the ceremony clock and the only animation loop. Leaving during a
// GLB download or switching specimens releases the now-unused meshes.
export function makeRitualScene(canvas,{ still=false, onReady, onError }={}) {
  const renderer = new T.WebGLRenderer({canvas,antialias:true,alpha:false});
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const scene = new T.Scene();
  scene.background = new T.Color(0x160f1e);
  scene.fog = new T.FogExp2(0x31172b,.046);
  const camera = new T.PerspectiveCamera(39,1,.025,62);
  const direct = cameraRig(camera);
  const target = new T.Vector3();
  const hand = gauntlet();
  const boot = workBoot();
  scene.add(hand.mesh, boot);
  // The tiny blue stone from the fourth shift fits in the crease of the glove.
  const keepsake = new T.Mesh(new T.IcosahedronGeometry(.086,0),
    new T.MeshStandardMaterial({ color:0x4fafff, emissive:0x123862, flatShading:true, roughness:.34 }));
  keepsake.position.set(.075,.158,.32);
  keepsake.scale.set(1,.72,1.1);
  hand.mesh.add(keepsake);
  const furnace = new T.Group();
  scene.add(furnace);
  const lights = lighting(furnace);
  const fire = ritualFire(furnace);
  let stage, models, hall, walk, glove, lastTime=0, hero, currentId;
  let stillFrame, hit;
  let done = false;
  const lost = () => { if (!done) onError?.(new Error('The furnace went dark.')); };
  canvas.addEventListener('webglcontextlost',lost);

  const assets = Promise.all([loadRitualStage(),loadModels(),loadPressStage()]);
  assets.then(([loaded,library,pressStage]) => {
    if (done) {
      disposeTree(pressStage.root);
      return loaded?.dispose();
    }
    hall = makePressScene(pressStage,library.miner);
    stage = loaded;
    models = library;
    furnace.add(stage.root);
    onReady?.();
  }).catch(err => { if (!done) onError?.(err); });

  function draw({phase,trapTime,cue,input,elapsed=0,time=0,bug,stomps=0,speaker,speech,savedMe}) {
    if (done || !models) return;
    if (phase === 'review') phase = 'choose';
    if (phase === 'confirm') phase = 'ledge';
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = min(1.6,window.devicePixelRatio||1,1680/max(w,h));
    const walking=phase==='explore'||phase==='corridor'||phase==='chamber'||phase==='return', trap=phase==='trap';
    const id = bug && (walking || trap ? 'travel:' : 'model:') + (bug.id ?? bug.species);
    if (still && !walking) {
      // Keep the screen and the projected target between stills. The UI's
      // animation loop continues to advance the sound and decision timers.
      const key = [phase,id,stomps,speaker,cue,trapTime,w,h,dpr].join('/');
      if (key === stillFrame) return hit;
      stillFrame = key;
    }
    if (canvas.width !== Math.round(w*dpr) || canvas.height !== Math.round(h*dpr)) {
      renderer.setSize(Math.round(w*dpr),Math.round(h*dpr),false);
    }
    camera.aspect = w/h;
    camera.fov = 39;
    scene.fog.density = phase === 'arrival' ? .046*clamp(camera.aspect,.45,1) : .046;
    camera.updateProjectionMatrix();

    const t = still ? 0 : time;
    const frameDelta=clamp(time-lastTime,0,.1);
    const dt=still ? 0 : frameDelta;
    lastTime=time;
    // Fixed shots for reduced motion. All choices and server waits remain.
    const e = still ? ({
      arrival:5, demand:2, remember:2, farewell:2, throw:2.4, stomp:.4,
      fall:3.5, rescue:2.8, unlock:2.3, open:7,
    }[phase] || 0) : phase === 'open' ? 7 : elapsed;
    if (currentId !== id) {
      hero?.dispose();
      hero = !bug ? null : ritualBug(scene, bug, models.bugs, walking || trap ? .78 : 1);
      currentId = id;
    }
    if (walking) {
      stillFrame = null; // Stepping back and resuming the same line needs a fresh still.
      walk ??= makePyramidWalk(scene,hall.press);
      const route=walk.draw(camera,{phase,time:t,dt:frameDelta,still,input});
      const alone=phase==='return';
      scene.fog.density=.046-.023*max(smoothstep(route.z,10,20),smoothstep(-cos(route.yaw),.8,1));
      hand.mesh.visible=boot.visible=false;
      furnace.visible=route.z<passage+5;
      if (furnace.visible) {
        stage.tick(t,{phase:alone?'open':phase,reduced:still,elapsed:e,gaze:camera.position,watch:alone?camera.position:null});
        const open=alone?1:0;
        lights.tick(t,open,-10,1-smoothstep(route.z,passage-4,passage+4));
        fire(t,-10,open,camera);
      }
      renderer.render(scene,camera);
      if (hero) {
        glove ??= gloveView();
        glove.draw(renderer,hero,camera.aspect,route,t,dt,still);
      }
      return {route};
    }
    walk?.hide();
    furnace.visible=true;
    if (trap) {
      hall.draw(camera.aspect,hero,trapTime,dt,still);
      renderer.render(hall.scene,hall.camera);
      return;
    }
    if (hall && phase === 'arrival') { hall.dispose(); hall = null; }
    const active = hero && (held.includes(phase) || hanging.includes(phase) || phase==='throw');
    if (hero) hero.group.visible = !!active;
    hand.mesh.visible = boot.visible = false;
    keepsake.visible = phase === 'remember';
    const jolt = active ? perform(hero,hand,boot,phase,e,t,dt,stomps,still,savedMe) : 0;
    direct(phase,e,t,speaker,active ? hero : null,still ? 0 : jolt,cue);
    const opening = phase === 'unlock' || phase === 'open';
    stage.tick(t,{speaker,speech,cue,phase,reduced:still,elapsed:e,closeUp:!!active,watch:opening ? camera.position : null});
    const open = opening ? smoothstep(e,3.6,6) : 0;
    const impact = phase === 'fall' ? e-IMPACT : -10;
    lights.tick(t,open,impact);
    fire(t,impact,open,camera);
    renderer.render(scene,camera);
    hit = undefined;
    if (phase === 'ledge' && active) {
      target.set(.316,.084,.026*stomps/3).project(camera);
      hit = { claw:{ x:.5+.5*target.x, y:.5-.5*target.y } };
    }
    return hit;
  }

  function dispose() {
    if (done) return;
    done = true;
    canvas.removeEventListener('webglcontextlost',lost);
    walk?.dispose();
    glove?.dispose();
    stage?.dispose();
    hall?.dispose();
    lights?.dispose();
    disposeTree(scene);
    renderer.dispose();
  }
  return {draw,dispose};
}
