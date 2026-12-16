import { ruinedNursery } from './ruinedNursery.js';
import { timeMachine, tram } from '../valley/timeMachine.js';
import * as T from 'three';
import { buildMineHands, stepMineHands, drawMineHands, resizeMineHands } from './hands.js';
import { rng } from '../../../server/engine/maze.js';
import { watchViewport, bufferSize } from './viewport.js';
import { track, CHAMBER, PLATFORM, clip, doorOpening } from './earlyShift.js';

const TAU = Math.PI * 2;
const iron = 0x5e6269, rust = 0x985139, brass = 0xd08945, black = 0x252733;
const amber = 0xffc566, ice = 0x72fff3, red = 0xff522f;

function texture(w, h, paint) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}

// Pitted concrete and worn paint, with tide lines where the water got in.
function patina(random) {
  return texture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#e1dfd6'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = random() < .5 ? '#17110b2a' : '#fff9dc70';
      ctx.fillRect(random() * w, random() * h, random() * 3, random() * 4);
    }
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = '#44322122';
      ctx.fillRect(random() * w, 0, 1 + random() * 7, random() * h * .42);
    }
    const damp = ctx.createLinearGradient(0, 0, 0, h);
    damp.addColorStop(0, '#36241655'); damp.addColorStop(.23, '#55302100');
    damp.addColorStop(.66, '#00515d00'); damp.addColorStop(1, '#052d35aa');
    ctx.fillStyle = damp; ctx.fillRect(0, 0, w, h);
  });
}

// Match the chunky grain and mineral streaks in Shaft 7. Break the bands
// into strata and give the leaking pitch its own colour deeper in the cut.
function shale(random, seep) {
  const map = texture(64, 96, (g, w, h) => {
    g.fillStyle = '#33352c'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 1820; i++) {
      const grey = 25 + Math.floor(random() * 63);
      g.fillStyle = 'rgb(' + grey + ',' + (grey + 5) + ',' + (grey - 7) + ')';
      g.fillRect(Math.floor(random() * w), Math.floor(random() * h), 1 + Math.floor(random() * 4), 1 + Math.floor(random() * 2));
    }
    for (let y = 2; y < h; y += 6 + Math.floor(random() * 8)) {
      const step = Math.floor(random() * w);
      g.fillStyle = '#0d100db3';
      g.fillRect(0, y, step, 1); g.fillRect(step, y + 1, w - step, 1);
      g.fillRect(step, y + 2, 1, 1 + random() * 6);
    }
    if (!seep) return;
    for (let i = 0; i < 4; i++) {
      const x = Math.floor(random() * w), length = 12 + Math.floor(random() * 64);
      g.fillStyle = seep + '44'; g.fillRect(x - 1, 0, 3, length);
      g.fillStyle = seep + 'aa';
      for (let y = 0; y < length; y++) g.fillRect(x + (random() < .08 ? 1 : 0), y, 1, 1);
      g.fillStyle = seep; g.fillRect(x - 1, length, 3, 2);
    }
  });
  map.magFilter = T.NearestFilter;
  return new T.MeshPhongMaterial({ map, shininess: 12, specular: 0x182118 });
}

function buildShaft(scene) {
  const random = rng(199413);
  const concrete = new T.MeshPhongMaterial({ map: patina(random), shininess: 18, specular: 0x323331 });
  const dry = shale(random), green = shale(random, '#80ff41'), pitch = shale(random, '#fc6039');
  const paint = new T.MeshPhongMaterial({ shininess: 35, specular: 0x353941 });
  const glow = new T.MeshBasicMaterial();
  const cube = new T.BoxGeometry(), stone = new T.DodecahedronGeometry(1, 0);
  const object = new T.Object3D(), batches = new Map();
  // Instance the structural pieces. Local z points back up the track.
  function piece(material, color, d, x, y, w, h, l, roll = 0, pitch = 0, yaw = 0, geo = cube) {
    const pos = track(d);
    object.position.set(pos.x + x * Math.cos(pos.yaw), pos.y + y, pos.z - x * Math.sin(pos.yaw));
    object.rotation.set(pitch, pos.yaw + yaw, roll, 'YXZ');
    object.scale.set(w, h, l); object.updateMatrix();
    const key = geo.id + '/' + material.id;
    if (!batches.has(key)) batches.set(key, { geo, material, items: [] });
    batches.get(key).items.push([object.matrix.clone(), color]);
  }
  const bar = (...args) => piece(paint, ...args);
  const block = (...args) => piece(concrete, ...args);
  const lit = (...args) => piece(glow, ...args);
  const mist = texture(128, 128, (ctx) => {
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, '#fff'); grad.addColorStop(.18, '#ffffff77'); grad.addColorStop(.52, '#ffffff18'); grad.addColorStop(1, '#ffffff00');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, 128, 128);
  });
  function halo(d, x, y, color, size, opacity) {
    const fog = new T.Sprite(new T.SpriteMaterial({ map: mist, color, opacity, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
    const p = track(d);
    fog.position.set(p.x + x * Math.cos(p.yaw), p.y + y, p.z - x * Math.sin(p.yaw) + .08);
    fog.scale.setScalar(size); scene.add(fog);
    return fog;
  }
  function board(map, d, x, y, w, h, yaw, parent = scene) {
    const panel = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }));
    const p = track(d);
    panel.position.set(p.x + x * Math.cos(p.yaw), p.y + y, p.z - x * Math.sin(p.yaw));
    panel.rotation.y = p.yaw + yaw; parent.add(panel);
    if (yaw === 0 && d < CHAMBER) {
      for (const s of [-1, 1]) {
        bar(iron, d + .03, x + s * w * .39, (y + 4.2) / 2, .038, 4.2 - y, .038);
        bar(brass, d - .02, x + s * w * .39, y + h * .39, .056, .055, .045);
      }
    }
  }
  function sign(d, x, y, width, text, color = '#f1b457', yaw = 0) {
    const map = texture(512, 128, (c, w, h) => {
      c.fillStyle = '#24282a'; c.fillRect(0, 0, w, h);
      c.strokeStyle = color; c.lineWidth = 5; c.strokeRect(6, 6, w - 12, h - 12);
      c.textAlign = 'center'; c.fillStyle = color; c.font = 'bold 66px monospace';
      c.fillText(text, w / 2, 86, w - 42);
      for (let i = 0; i < 1200; i++) {
        c.fillStyle = '#41250f44'; c.fillRect(random() * w, random() * h, 2, random() * 12);
      }
    });
    board(map, d, x, y, width, width / 4, yaw);
  }
  function notice() {
    const poster = texture(192, 224, (ctx,w,h) => {
      ctx.fillStyle = '#ead6a1'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#66452b'; ctx.lineWidth = 3; ctx.strokeRect(6, 6, w-12, h-12);
      ctx.textAlign = 'center'; ctx.fillStyle = '#802412'; ctx.font = 'bold 34px monospace';
      ctx.fillText('MISSING',96,44);
      ctx.fillStyle = '#392c27'; ctx.font = 'bold 18px monospace'; ctx.fillText('COUNTY INSPECTOR',96,184);
      ctx.fillText('BADGE  013',96,207);
      ctx.beginPath(); ctx.arc(96,100,30,0,TAU); ctx.fill();
      ctx.fillRect(49,129,94,26);
      ctx.fillStyle = '#ad6626'; ctx.beginPath(); ctx.arc(96,90,38,Math.PI,TAU); ctx.fill();
      ctx.fillRect(48,86,96,9);
      ctx.fillStyle = '#ffdf78'; ctx.fillRect(89,67,14,16);
    });
    board(poster, 79.2, .7, 2.63, 1.12, 1.31, 0);
  }
  const drips = [];
  function leak(d, s, color) {
    const x = s * 1.83;
    // Short broken segments follow the grade, seeping through the stones.
    for (let j = -2; j <= 2; j++) {
      const at = d + j * .25;
      const width = .55 + random() * .24 - Math.abs(j) * .12;
      lit(color, at, x, .044, width, .015, .29, 0, -.08);
      bar(0x343830, at, x + s * (.25 + random() * .26), .095, .43, .17, .18, 0, -.08, .7 * random(), stone);
      lit(color === red ? 0xff9556 : 0xbdff6b, at, x - s * random() * .11, .054, .14, .006, .13, 0, -.08);
    }
    halo(d, x, .12, color, 1.9, .38);
    // A sweating pipe from the roof bends towards a broken coupling.
    bar(iron, d, s * 2.08, 3.66, .72, .17, .21);
    bar(rust, d, x, 3.47, .19, .47, .2);
    bar(iron, d, x, 3.22, .25, .11, .25);
    lit(color, d, x, 3.15, .094, .068, .094);
    const pos = track(d);
    drips.push({ x: pos.x + x * Math.cos(pos.yaw), z: pos.z - x * Math.sin(pos.yaw), y: pos.y, color });
  }
  // The same yellow warning triangle as the main workings, nailed onto beams.
  function danger(d, s) {
    const x = 2.18 * s;
    bar(black, d - .245, x, 1.91, .71, .71, .05);
    const yellow = 0xe6f523;
    for (const side of [-1, 1]) lit(yellow, d - .277, x + side * .137, 1.96, .055, .57, .022, side * .52);
    lit(yellow, d - .277, x, 1.72, .59, .055, .022);
    lit(yellow, d - .277, x, 1.993, .045, .16, .022);
    lit(yellow, d - .277, x, 1.846, .045, .045, .022);
  }
  const lamps = [];
  for (let i = -1; i < CHAMBER / 2; i++) {
    const d = i * 2 + 1;
    // Old blasted rock gives way to smooth concrete as we reach the machine.
    const old = d < 56, shaleTint = d < 30 ? 0xd5ead0 : 0xffb594;
    if (old) {
      piece(dry, 0xb4b7a2, d, 0, -.21, 6.25, .42, 2.45, 0, -.08);
      piece(dry, shaleTint, d, 0, 4.48, 6.1, .54, 2.45, 0, -.08);
    } else {
      block(0x838888, d, 0, -.21, 6.25, .42, 2.45, 0, -.08);
      block(0x625951, d, 0, 4.48, 6.1, .54, 2.45, 0, -.08);
    }
    for (const side of [-1, 1]) {
      if (old) {
        piece(i % 3 === 1 ? dry : d < 30 ? green : pitch, shaleTint, d, side * 3, 2.08, .62, 4.52, 2.66);
        for (const y of [.25, 1.34, 3.61]) {
          const r = .38 + random() * (y === 1.34 ? .23 : .59);
          piece(dry, i % 2 ? shaleTint : 0xc6c8af, d, side * 2.77, y, r, r * .92, r * 1.6, random() * .32, .16, random() * .14, stone);
        }
      } else {
        block(i % 3 ? 0x8c8581 : 0x747273, d, side * 3, 2.08, .52, 4.52, 2.66);
      }
      if (!old || side < 0) {
        bar(0x5b3529, d, side * 2.55, 1.08, .16, .16, 2.59, 0, -.08);
        bar(rust, d, side * 2.55, 1.42, .14, .23, 2.59, 0, -.08);
      }
      bar(brass, d, side * 2.57, 3, .18, .16, 2.59, 0, -.08);
      bar(iron, d, side * 1.14, .13, .115, .13, 2.35, 0, -.08);
      for (let j = 0; j < 5; j++) {
        const r = .055 + random() * .16;
        block(0x676161, d + random(), side * (1.6 + random()), .06, r, r * .7, r, random(), 0, random(), stone);
      }
    }
    for (let j = 0; j < 3; j++) {
      block(0x584535, d + j * .665 - .63, 0, .032, 2.82, .12, .23, 0, -.08, random() * .035);
    }
    if (i % 2) continue;
    for (const s of [-1, 1]) {
      block(old ? 0x674733 : 0x725141, d, s * 2.45, 1.94, old ? .45 : .32, 3.94, .36);
      if (old && ((d === 5 || d === 37) ? s < 0 : (d === 17 || d === 29 || d === 53) && s > 0)) danger(d, s);
      bar(iron, d, s * 2.45, .48, .38, .72, .42);
      bar(iron, d, s * 2.45, 3.18, .38, .31, .43);
      block(0x936341, d, s * 1.98, 3.24, .25, 1.46, .29, s * .82);
      for (let j = 0; j < 4; j++) bar(j % 2 ? black : brass, d - .23, s * 2.45, .26 + .14 * j, .32, .13, .03);
      bar(black, d, s * .67, 3.9, .1, .13, 4.7, 0, -.08);
    }
    block(0x79543e, d, 0, 3.95, 5.3, .44, .48);
    if (i % 4) continue;
    const color = d >= 64 ? ice : d >= 32 && d < 49 ? red : d < 14 ? 0xb9ff9b : amber;
    const p = track(d);
    bar(black, d, 0, 3.61, 1.38, .22, .42);
    lit(color, d, 0, 3.46, 1.18, .11, .33);
    lamps.push({ d, color, p, halo: halo(d, 0, 3.32, color, 4.6, .6) });
  }
  for (const [d, s] of [[3.2, -1], [9.9, 1], [14, -1], [18.5, 1], [26.8, -1], [31.1, 1], [39.4, -1], [46.5, 1], [54.6, -1]]) {
    leak(d, s, d > 30 ? red : 0x78ea36);
  }
  const drops = new T.InstancedMesh(cube, glow, drips.length);
  drips.forEach(({ color }, i) => drops.setColorAt(i, new T.Color(color)));
  drops.frustumCulled = false;
  scene.add(drops);
  function drip(t) {
    drips.forEach(({ x, y, z }, i) => {
      const fall = ((t * .42 + i * .39) % 1) * 2.8;
      const height = Math.max(0, 1 - fall * fall);
      const splash = fall > 1 ? Math.max(0, 1 - (fall - 1) * 5) : 0;
      const radius = fall <= 1 ? .036 : .14 * splash;
      object.position.set(x, y + .07 + height * 3.05, z);
      object.rotation.set(0, 0, 0);
      object.scale.set(radius, fall <= 1 ? .07 + .17 * fall : .028, radius);
      object.updateMatrix();
      drops.setMatrixAt(i, object.matrix);
    });
    drops.instanceMatrix.needsUpdate = true;
  }
  drip(0);
  // The crew left everything except their lunches.
  for (const [d, s] of [[7, 1], [21, -1], [36, 1], [51, 1], [57, -1], [74, -1]]) {
    block(0x775440, d, s * 2.13, .54, 1.15, .92, 1.24);
    for (const offset of [-.44, .44]) {
      bar(iron, d, s * 2.13 + offset, .52, .075, 1, 1.32);
      for (const y of [.18, .88]) bar(brass, d + offset, s * 2.13, y, 1.27, .085, .19);
    }
    if (d === 7 || d === 51) {
      for (let i = 0; i < 7; i++) {
        const x = s * 2.05 + random() * .23;
        bar(0xdbcaa0, d, x, 1.02 + i * .012, .55, .01, .7, 0, 0, random() * .6);
      }
      for (let j = 0; j < 6; j++) bar(black, d + .14 - j * .062, s * 2.1, 1.104, .32, .006, .016);
      bar(red, d - .21, s * 2.13, 1.107, .14, .014, .07);
    } else {
      bar(rust, d, s * 1.72, 1.35, .58, .65, .7);
      lit(red, d - .36, s * 1.72, 1.45, .28, .045, .02);
    }
  }
  sign(4.4, -.62, 2.85, 2.5, '13  /  COUNTY');
  sign(13.2, 1.86, 2.14, 1.64, 'PYRAMID', '#d8fa7c', -.77);
  sign(20.65, -1.77, 2.3, 1.44, 'JUL  1994', '#f9e5bc', .72);
  notice();
  sign(32.2, 0, 2.92, 2.96, 'SHAFT 13', '#ff886a');
  sign(49.5, 1.8, 2.4, 1.86, 'DOZER ACCESS', '#f4cc90', -.72);
  sign(75.8, 0, 2.88, 2.74, '03 AUG 1994', '#a2ffed');
  for (const d of [33, 66]) {
    const side = d === 33 ? -1 : 1;
    for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) {
      block(random() > .6 ? 0x9b4b32 : 0x70382e, d - 1.67 + j * .76 + (i % 2) * .37, side * 2.28, .2 + .34 * i, .34, .322, .745);
    }
  }
  // A trail of punched-out timecard chads leads through the seal.
  for (let i = 0; i < 32; i++)
    bar(0xddbc86, 60 + random()*6, random()*2-1, .113, .09, .01, .13, 0, -.08, random()*3);

  // The bore ends at a narrow steel gangway over a collapsed lower working.
  // No floor at the horizon. The lift's power lines disappear into the roof.
  const lift = PLATFORM + 5;
  for (let i = 0; i < 100; i++) {
    const a = i * TAU / 100;
    const radius = 24 + random() * 5;
    if (Math.cos(a) < 0 && Math.abs(Math.sin(a) * radius) < 8) continue; // leave the bore open
    block(i % 3 ? 0x405565 : 0x3f4956, 108 + Math.cos(a) * radius, Math.sin(a) * radius, -6 + random() * 18, 5, 19 + random() * 10, 6, .17 * random(), 0, a, stone);
    if (i % 6 === 0) lit(amber, 108 + Math.cos(a) * 18, Math.sin(a) * 18, random() * 15, .36, .11, .28);
  }
  for (let d = CHAMBER; d < lift; d += 2) {
    block(iron, d + 1, 0, -.21, 4.18, .58, 2);
    for (const s of [-1, 1]) {
      bar(black, d + 1, s * 1.75, -2.68, .32, 5.5, .34, s * .44);
      // The left railing is gone where the dozer entered the nursery.
      if (s > 0 ? d < 110 || d >= 114 : d < 94 || d >= 110) {
        bar(brass, d, s * 1.91, .61, .11, 1.28, .11);
        lit(d % 4 === 0 ? amber : ice, d, s * 1.91, 1.27, .1, .11, .1);
        if (s > 0 ? d < 108 || d >= 114 : d < 92 || d >= 110) {
          bar(rust, d + 1, s * 1.91, .64, .09, .07, 2);
          bar(brass, d + 1, s * 1.91, 1.18, .1, .09, 2);
        }
      }
      bar(iron, d + 1, s * 1.14, .12, .115, .14, 2);
      lit(ice, d + 1, s * 1.72, .09, .035, .013, 1.94);
    }
    for (let i = 0; i < 6; i++) bar(black, d + i * .32, 0, .09, 3.2, .015, .035);
  }
  for (const s of [-1, 1]) {
    for (const depth of [90, 100, 117, 125]) {
      const x = s * (depth === 117 ? 9 : 14);
      bar(iron, depth, x, 4, .77, 48, .77);
      for (let j = -3; j <= 5; j++) {
        const y = j * 4;
        bar(rust, depth, x, y, .16, 5.62, .28, s * (j % 2 ? .78 : -.78));
        bar(black, depth, x, y + 2, 4, .21, .45);
        lit(red, depth - .42, x, y, .26, .09, .1);
      }
    }
    for (let i = 0; i < 6; i++) {
      const points = [new T.Vector3(s * 2, 9.3 + i * 1.1, -lift), new T.Vector3(s * 7, 5.3 + i, -lift + 4), new T.Vector3(s * 14, 14 + i * 1.5, -100)];
      const cable = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points), 16, i % 3 ? .06 : .13, 5, false), new T.MeshPhongMaterial({ color: i === 0 ? brass : black }));
      scene.add(cable);
    }
  }
  block(iron, lift, 0, -.5, 5.85, 1.18, 6.35);
  const machine = timeMachine(scene);
  machine.root.position.set(0, .1, -lift);
  sign(lift - .83, 0, 8.94, 4.1, 'FIRST ACID  /  13', '#9effeb');

  // The outside of the mechanism is a hundred-foot clock face. Its teeth
  // line up with the elevator guides. Two live rings kick into gear on punch.
  const hoops = [];
  for (const [radius, tube, color] of [[10.8, .38, brass], [10.2, .055, ice], [9.5, .45, iron], [8.82, .094, amber], [7.64, .07, ice], [6.25, .34, rust]]) {
    const bright = color === ice || color === amber;
    const hoop = new T.Mesh(new T.TorusGeometry(radius, tube, 6, 80), bright ? new T.MeshBasicMaterial({ color }) : new T.MeshPhongMaterial({ color, emissive: 0x291e15 }));
    hoop.position.set(0, 3, -lift - 1.6);
    scene.add(hoop);
    if (bright) hoops.push(hoop);
  }
  for (let i = 0; i < 60; i++) {
    const a = i * TAU / 60, x = Math.sin(a), y = Math.cos(a), major = i % 5 === 0;
    bar(major ? brass : iron, lift + 1.6, x * 10.8, y * 10.8 + 3, major ? 1.3 : .68, major ? 3.1 : 1.14, 1.16, -a);
    lit(major ? amber : ice, lift + .97, x * 9.34, y * 9.34 + 3, major ? .33 : .095, major ? 2.12 : .66, .1, -a);
    if (major) {
      bar(iron, lift + 1.8, x * 7.6, y * 7.6 + 3, .42, 4.3, .56, -a);
      halo(lift + .74, x * 9.2, y * 9.2 + 3, amber, 3.7, .6);
    }
  }
  const recess = new T.Mesh(new T.CircleGeometry(9, 48), new T.MeshBasicMaterial({ color: 0x123536 }));
  recess.position.set(0, 3, -lift - 2.15); scene.add(recess);
  halo(lift + 1.3, 0, 2.68, ice, 23, .44);

  // Put the punch clock beside the track, outside the passenger envelope.
  const x = 1.98;
  bar(rust, lift - 2.71, x, 1.22, .94, 2.34, .56);
  bar(brass, lift - 3, x, 1.68, .81, 1.05, .06);
  bar(black, lift - 3.04, x, 1.69, .72, .97, .02);
  sign(lift - 3.056, x, 1.37, .68, 'PUNCH IN', '#ffe195');
  bar(black, lift - 2.76, x, 2.46, .82, .16, .45);
  // A little field sketch tucked under the clip. Blue sky and green
  // water are all you get of the other side until you cross.
  const sketch = texture(256, 180, (c, w, h) => {
    c.fillStyle = '#fff0cb'; c.fillRect(0, 0, w, h);
    const sky = c.createLinearGradient(0, 8, 0, 112);
    sky.addColorStop(0, '#1463d7'); sky.addColorStop(1, '#87eeff');
    c.fillStyle = sky; c.fillRect(8, 8, 240, 123);
    c.fillStyle = '#fff6ce'; c.beginPath(); c.arc(181, 50, 21, 0, TAU); c.fill();
    for (const [x, y] of [[51, 53], [89, 40], [231, 27]]) {
      c.fillStyle = '#f8f4f4'; c.fillRect(x - 17, y, 34, 6); c.fillRect(x - 9, y - 5, 14, 6);
    }
    for (let i = 8; i < 248; i++) {
      const y = 97 - 6 * Math.sin(i * .089) - .003 * (i - 138) ** 2 - random() * 8;
      c.fillStyle = '#135452'; c.fillRect(i, y, 1, 131 - y);
      c.fillStyle = '#beff32'; c.fillRect(i, 114 + 4 * Math.cos(i * .05), 1, 17 - 4 * Math.cos(i * .05));
    }
    c.font = 'bold 30px monospace'; c.fillStyle = '#402b22'; c.textAlign = 'center';
    c.fillText('FIRST ACID', w / 2, 164);
  });
  board(sketch, lift - 3.02, x, 2.88, .91, .64, -.26);
  bar(brass, lift - 2.95, x, 2.55, .26, .094, .22);
  bar(brass, lift - 2.95, x + .6, 1.46, .39, .08, .08);
  bar(red, lift - 2.95, x + .79, 1.46, .15, .22, .21);
  const dial = new T.Mesh(new T.CircleGeometry(.283, 32), new T.MeshBasicMaterial({ color: 0xffdf9c }));
  dial.position.set(x, 1.84, -lift + 3.06); scene.add(dial);
  const hand = new T.Mesh(new T.BoxGeometry(.02, .21, .01).translate(0, .105, 0), new T.MeshBasicMaterial({ color: 0x722020 }));
  hand.position.set(x, 1.84, -lift + 3.08); scene.add(hand);

  function assemble(parent) {
    for (const { geo, material, items } of batches.values()) {
      const mesh = new T.InstancedMesh(geo, material, items.length);
      items.forEach(([matrix, color], index) => { mesh.setMatrixAt(index, matrix); mesh.setColorAt(index, new T.Color(color)); });
      parent.add(mesh);
    }
    batches.clear();
  }
  assemble(scene);
  // Keep the entire nursery out of the draw list until the final bend.
  const nursery = new T.Group();
  scene.add(nursery);
  ruinedNursery(nursery, { piece, bar, block, lit, board, texture });
  assemble(nursery);
  return { lamps, hoops, hand, drip, machine, nursery };
}

export function makeDescent(canvas, still, shared) {
  const renderer = shared || new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
  const scene = new T.Scene(), hands = !shared && buildMineHands();
  const ride = shared && tram(scene);
  const camera = new T.PerspectiveCamera(68, 1, .06, 78);
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.fov = camera.aspect < 1 ? 84 : 68;
    camera.updateProjectionMatrix();
    if (shared) return;
    resizeMineHands(hands, camera.aspect);
    if (camera.aspect < 1) hands.grip.scale.multiplyScalar(.84);
    renderer.setSize(...bufferSize(w, h, Math.min(devicePixelRatio, 1.5, 1500 / Math.max(w, h))), false);
  };
  resize();
  const unwatch = shared ? null : watchViewport(canvas, resize);
  const shaftAir = new T.Color(0x070e06), chamberAir = new T.Color(0x081b25);
  const shaftLight = new T.Color(0xd9ffc2), chamberLight = new T.Color(0xffecd2);
  scene.background = shaftAir.clone();
  scene.fog = new T.FogExp2(0x081b25, .04);
  const ambient = new T.HemisphereLight(0xa4d6ff, 0x764335, 1.08);
  scene.add(ambient);
  const lamp = (color, power, radius) => {
    const light = new T.PointLight(color, power, radius, 1.7);
    scene.add(light); return light;
  };
  const { lamps, hoops, hand, drip, machine, nursery } = buildShaft(scene);
  const head = lamp(0xd9ffc2, 16, 11);
  const work = [lamp(amber, 20, 11), lamp(amber, 20, 11)];
  lamp(ice, 260, 27).position.set(-5, 5, -109);
  lamp(amber, 190, 26).position.set(5, 10, -110);
  lamp(amber, 10, 6).position.set(.55, 2.3, -110.6);

  let lastStride = 0, lastTime = null, motion = 0, lastRideD = 0, cartTilt = 0, cartBank = 0;
  return {
    draw(distance, yaw, pitch, t, film, stride = 0, cart) {
      const dt = lastTime == null ? 0 : clip(t - lastTime, 0, .12);
      const step = Math.max(0, stride - lastStride);
      lastTime = t; lastStride = stride;
      motion += (Math.min(1.4, step / Math.max(dt, .001) * .38) - motion) * (1 - Math.exp(-dt * 12));
      const d = ride ? distance : distance + (115 - distance) * film ** 3;
      const p = track(d);
      const reveal = clip((d - 71) / 13, 0, 1);
      nursery.visible = d >= CHAMBER - 10;
      const tunnel = clip((d - 44) / 31, 0, 1);
      scene.fog.density = .087 - tunnel * .026 - reveal * .034;
      scene.fog.color.copy(shaftAir).lerp(chamberAir, tunnel);
      scene.background.copy(scene.fog.color);
      ambient.intensity = .42 + tunnel * .66;
      const sway = still ? 0 : Math.sin(stride * Math.PI) * motion * (1 - film);
      const bob = still ? 0 : -Math.cos(stride * TAU) * .034 * motion * (1 - film);
      camera.position.set(p.x + .044 * sway, p.y + 1.62 + bob + .06 * reveal, p.z);
      const autoPitch = -.102 + reveal * .22 - clip((d - 100) / 10, 0, 1) * .06;
      camera.rotation.set(autoPitch + pitch * (1 - film), p.yaw + yaw * (1 - film), .006 * sway, 'YXZ');
      machine.update(still ? 0 : t, doorOpening(film), film);
      if (ride) {
        const speed = cart?.speed ?? (dt > 0 ? (d - lastRideD) / dt : 0);
        const accel = cart?.accel ?? 0;
        lastRideD = d;
        const speedNorm = clip(Math.abs(speed) / 32, 0, 1);
        resize();
        if (!still && camera.aspect) {
          camera.fov = (camera.aspect < 1 ? 84 : 68) + speedNorm ** 1.6 * 6;
          camera.updateProjectionMatrix();
        }
        ride.cart.position.set(p.x, p.y + .1, p.z);
        ride.cart.rotation.set(-.085 * (1 - reveal), p.yaw, 0, 'YXZ');
        const rattle = cart ? clip(Math.abs(speed) / 11, 0, 1.15) : Math.min(1, t * 2);
        ride.roll(d, still ? 0 : rattle);
        if (!still) {
          const blend = 1 - Math.exp(-dt * 10);
          cartTilt += (clip(accel * .0017, -.052, .032) - cartTilt) * blend;
          const targetBank = d < CHAMBER ? clip(Math.cos(d * Math.PI / 20) * (speed / 32) ** 2 * .045, -.045, .045) : 0;
          cartBank += (targetBank - cartBank) * blend;
          ride.body.rotation.x += cartTilt;
          ride.body.rotation.z += cartBank;
        }
        camera.position.y = p.y + 2.18;
        const ahead = track(d + 3.6);
        camera.lookAt(ahead.x, ahead.y + 2.07 + reveal * .48, ahead.z);
        if (!still) camera.rotation.z += cartBank * .45;
      } else {
        // Look down the dozer tracks, then up to the sketch on the clock.
        const { smoothstep } = T.MathUtils;
        const glance = smoothstep(d, 91.5, 98.5) * (1 - smoothstep(d, 100.5, 106.5));
        const clock = camera.aspect < 1 ? .56 : .38;
        camera.rotation.y += (.99 * glance - clock * smoothstep(distance, 103, PLATFORM)) * (1-film);
        camera.rotation.x -= .395 * glance * (1-film);
      }
      head.position.copy(camera.position);
      head.color.copy(shaftLight).lerp(chamberLight, tunnel);
      head.intensity = 16 - tunnel * 7 - reveal * 4;
      if (!still && d < 61) drip(t);
      for (let i = 0; i < work.length; i++) {
        const light = work[i];
        // Reuse the two tunnel lights after the last lamp passes.
        if (d > CHAMBER + 2) {
          light.position.set(i ? 2.79 : -2.86, 3.21, i ? -104.8 : -101);
          light.color.setHex(i ? 0x70deef : 0xffbe73);
          light.intensity = T.MathUtils.smoothstep(d, 82, 90) * (i ? 7 : 19);
          continue;
        }
        const at = lamps[Math.max(0, Math.floor((d - 1) / 8) + i)];
        if (!at) { light.intensity = 0; continue; }
        light.position.set(at.p.x, at.p.y + 3.1, at.p.z);
        light.color.setHex(at.color);
        const low = !still && at.d % 3 && Math.sin(t * 2.6 + at.d) > .97;
        light.intensity = (low ? 4 : 19 + tunnel * 19) * (1 - clip((Math.abs(d - at.d) - 6) / 2, 0, 1));
        at.halo.material.opacity = low ? .12 : .58;
      }
      hand.rotation.z = still ? .2 : -t * .105 - film * film * TAU;
      if (!still) hoops.forEach((hoop, i) => { hoop.rotation.y = Math.sin(t * .41 + i) * .105 + film * (i + 1) * 2.1; });
      renderer.render(scene, camera);
      if (!ride && d < 80) {
        // Keep the familiar shift silhouette. Stow the tool before the clock reveal.
        stepMineHands(hands, dt, { distance: step * Math.PI / 4.5, reduce: still });
        hands.group.position.y = (camera.aspect < 1 ? -.12 : -.15) - .56 * clip((d - 73) / 7, 0, 1);
        drawMineHands(hands, renderer);
      }
    },
    dispose() {
      unwatch?.();
      const resources = new Set();
      for (const root of (hands ? [scene, hands.scene, hands.blit] : [scene])) root.traverse((obj) => {
        if (obj.isInstancedMesh) resources.add(obj);
        if (obj.geometry) resources.add(obj.geometry);
        if (obj.material) resources.add(obj.material);
        if (obj.material?.map && root !== hands?.blit) resources.add(obj.material.map);
      });
      resources.forEach((res) => res.dispose());
      if (hands) hands.target.dispose();
      if (!shared) renderer.dispose();
    },
  };
}
