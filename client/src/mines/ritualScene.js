import * as T from 'three';
import { shiftScout } from './shiftScout.js';
import { loadMiner, loadModels } from '../valley/models.js';
import { disposeTree } from '../valley/facets.js';
import { makePressScene } from './pressScene.js';
import { loadRitualStage, loadPressStage } from './ritualStage.js';
import { makePitScene, pitPhases } from './pitScene.js';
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
  scene.add(new T.HemisphereLight(0xffeddf,0xff5a36,.71));
  const fire = light(new T.PointLight(0xff591d,7,8), 0,-1.5,1.93);
  const lamps = [-3,3].map(x => light(new T.PointLight(0xff7a28,10,5.5),x,1.47,-.62));
  const dial = light(new T.PointLight(0xffb363,3,6),0,3,-3.54);
  return {
    tick(t, open, impact) {
      const flicker = sin(t*10.7)*.42 + cos(t*16.4)*.58;
      rim.intensity = 1.66 + .57*open;
      fire.intensity = 7+flicker+max(0,1-Math.abs(impact)*1.72)*19;
      lamps[0].intensity = 9+flicker*1.63;
      lamps[1].intensity = 8.5+sin(t*13.13)*1.41;
      dial.intensity = 3+open*10;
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
    gazeUp: .1+.234*plead+.13*hang, hang, reach, slip,
    flinch: max(jolt,press*.62), plead, reduced, knock, tears: !held.includes(phase),
    scramble: .21*hang + .76*turn + .79*jolt + drop*.74,
  });
  return jolt;
}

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
    shot(.018,-.21,.39,-.26+.034*sin(.71*t),.458,2.05,1.64,.037);
    camera.rotateZ(.016*jolt);
  }
  return (phase, e, t, speaker, hero, jolt) => {
    const drift = sin(.54*t);
    if (phase === 'open') {
      const rise = smoothstep(e,0,4);
      shot(0,2.89,-4.73,0,.23-.19*rise,4.79-1.77*rise,4.48-1.61*rise,.067);
    } else if (phase === 'arrival') {
      const move = smoothstep(e,0,5);
      shot(0,2.21-.38*move,-2.41,-.26*(1-move),.29-.26*move,9.85-3.56*move,10.49-4.11*move,.058);
    } else if (phase === 'demand' && speaker) {
      const side = speaker === 'auditor' ? -1 : 1;
      shot(side*1.86,1.79,-1.47,-side*.43+.057*drift,.036,2.71-.22*smoothstep(e,0,3),2.51,.115);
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
        shot(lerp(x,.018,end),lerp(y,-.21,end),lerp(z,.39,end),lerp(-.91+.22*move,-.26+.034*sin(.71*t),end),
          lerp(.018+.29*move,.458,end),lerp(3.1,2.05,end),lerp(2.65,1.64,end),lerp(.04,.037,end));
      } else if (phase === 'fall') {
        const tilt = smoothstep(e,0,2.25), draw = smoothstep(e,.72,2.99);
        shot(x,y,z,-.26+.41*tilt,.46+.83*tilt,1.9+draw*3.6,1.81+draw*2.13,.057);
      } else if (phase === 'rescue') {
        const up = smoothstep(e,.77,2.13);
        shot(lerp(.018,x,up),lerp(-.21,y-.113,up)+.42*sin(up*PI),lerp(.39,z+.107,up),
          -.26-.06*up,.458-.223*up,1.85+.04*up+.31*sin(up*PI),1.67,.074+.036*up);
      } else ledge(t,jolt);
    }
  };
}

// React owns the ceremony clock and the only animation loop. Leaving during a
// GLB download or switching specimens releases the now-unused meshes.
export function makeRitualScene(canvas,{ still=false, shaft7=false, onReady, onError }={}) {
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
  const boot = shaft7 ? null : workBoot();
  if (boot) scene.add(hand.mesh, boot);
  const lights = shaft7 ? null : lighting(scene);
  const stagePaint = new Set();
  const fire = shaft7 ? null : ritualFire(scene);
  let stage, models, pit, hall, lastTime=0, hero, currentId;
  let stillFrame, hit;
  let done = false;
  const lost = () => { if (!done) onError?.(new Error('The furnace went dark.')); };
  canvas.addEventListener('webglcontextlost',lost);

  // The return walk needs only a miner and the live guide sprite. A missing
  // pyramid or an unloaded 3D bestiary must never block an ordinary payout.
  const assets = shaft7 ? loadMiner().then(miner => [null,{miner}]) : Promise.all([loadRitualStage(),loadModels(),loadPressStage()]);
  assets.then(([loaded,library,pressStage]) => {
    if (done) {
      if (pressStage) disposeTree(pressStage.root);
      return loaded?.dispose();
    }
    if (pressStage) hall = makePressScene(pressStage);
    stage = loaded;
    models = library;
    if (stage) {
      scene.add(stage.root);
      stage.root.traverse(o => { if (o.isMesh) stagePaint.add(o.material); });
    }
    onReady?.();
  }).catch(err => { if (!done) onError?.(err); });

  function draw({phase,press,elapsed=0,time=0,bug,stomps=0,speaker,savedMe}) {
    if (done || !models) return;
    if (phase === 'review') phase = 'choose';
    if (phase === 'confirm') phase = 'ledge';
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = min(1.6,window.devicePixelRatio||1,1680/max(w,h));
    const passage = pitPhases.includes(phase);
    const id = bug && (passage ? 'sprite:' : 'model:') + (bug.id ?? bug.species);
    if (still) {
      // Keep the screen and the projected target between stills. The UI's
      // animation loop continues to advance the sound and decision timers.
      const key = [phase,id,stomps,speaker,press?.row,press?.lane,w,h,dpr].join('/');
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
    const dt = clamp(t-lastTime,0,.1);
    lastTime = t;
    // Fixed shots for reduced motion. All choices and server waits remain.
    const e = still ? ({
      approach:3, collapse:2.1, reach:1, pull:1.3, safe:2.5,
      snatch:2.3, thief:1, pursuit:3.2, fetch:2.2,
      hall:.86, knock:1.25, stamp:1.15, crossing:.91, unseal:1.84,
      arrival:5, demand:2, remember:2, farewell:2, throw:2.4, stomp:.4,
      fall:3.5, rescue:2.8, open:4,
    }[phase] || 0) : elapsed;
    if (currentId !== id) {
      hero?.dispose();
      hero = !bug ? null : passage ? shiftScout(scene, bug) : ritualBug(scene, bug, models.bugs, press ? .78 : 1);
      currentId = id;
    }
    if (passage) {
      pit ??= makePitScene(models.miner,{shaft7});
      if (hand.mesh.parent !== pit.scene) pit.scene.add(hand.mesh);
      if (hero && hero.group.parent !== pit.scene) pit.scene.add(hero.group);
      const interaction = pit.draw(camera, hero, hand, {phase,elapsed:e,time:t,dt,stomps,bug,still});
      renderer.render(pit.scene,camera);
      hit = undefined;
      if (interaction) {
        interaction.project(camera);
        hit = { claw:{x:.5+.5*interaction.x,y:.5-.5*interaction.y} };
      }
      return hit;
    }
    if (pit) {
      scene.add(hand.mesh);
      if (hero) scene.add(hero.group);
      pit.dispose();
      pit = null;
    }
    if (press) {
      const stones = hall.draw(camera,hero,press,e,t,dt,still);
      renderer.render(hall.scene,camera);
      hit = { stones };
      return hit;
    }
    if (hall && phase === 'arrival') { hall.dispose(); hall = null; }
    const active = hero && (held.includes(phase) || hanging.includes(phase) || phase==='throw');
    if (hero) hero.group.visible = !!active;
    hand.mesh.visible = boot.visible = false;
    const jolt = active ? perform(hero,hand,boot,phase,e,t,dt,stomps,still,savedMe) : 0;
    // Dim the officials during the close-ups so the partner reads first.
    for (const material of stagePaint) material.color.setScalar(active ? .38 : 1);
    stage.tick(t,{speaker,phase,reduced:still});
    direct(phase,e,t,speaker,active ? hero : null,still ? 0 : jolt);
    const open = phase === 'open' ? smoothstep(e,.33,2.93) : 0;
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
    stage?.dispose();
    hall?.dispose();
    pit?.dispose();
    lights?.dispose();
    disposeTree(scene);
    renderer.dispose();
  }
  return {draw,dispose};
}
