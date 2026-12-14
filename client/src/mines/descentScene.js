import * as T from 'three';
import { buildMineHands, stepMineHands, drawMineHands, resizeMineHands } from './hands.js';
import { rng } from '../../../server/engine/maze.js';
import { watchViewport, bufferSize } from './viewport.js';
import { track, CHAMBER, PLATFORM, clip } from './earlyShift.js';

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
  function board(map, d, x, y, w, h, yaw) {
    const panel = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map }));
    const p = track(d);
    panel.position.set(p.x + x * Math.cos(p.yaw), p.y + y, p.z - x * Math.sin(p.yaw));
    panel.rotation.y = p.yaw + yaw; scene.add(panel);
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
  function missingBoot() {
    // A county notice with a correction from the night crew.
    const poster = texture(192, 224, (ctx, w, h) => {
      ctx.fillStyle = '#ead6a1'; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#66452b'; ctx.lineWidth = 3; ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.textAlign = 'center'; ctx.fillStyle = '#802412'; ctx.font = 'bold 33px monospace';
      ctx.fillText('MISSING', 96, 46);
      ctx.fillStyle = '#4a2d1a'; ctx.font = 'bold 21px monospace'; ctx.fillText('ONE LEFT BOOT', 96, 205);
      ctx.fillRect(52, 63, 56, 76); ctx.fillRect(47, 60, 64, 12);
      ctx.fillRect(61, 110, 75, 30); ctx.fillRect(119, 115, 31, 24);
      ctx.fillStyle = '#231e15'; ctx.fillRect(49, 137, 105, 9); ctx.fillRect(49, 145, 31, 5);
      ctx.fillStyle = '#a26732'; ctx.fillRect(58, 73, 30, 58); ctx.fillRect(81, 116, 51, 15);
      ctx.fillStyle = '#ecd796'; for (let y = 78; y < 111; y += 10) ctx.fillRect(87, y, 22, 4);
      ctx.strokeStyle = '#802412'; ctx.lineWidth = 4;
      for (let j = 0; j < 6; j++) {
        const x = 65 + j * 14, offset = (j - 2.5) * 7;
        ctx.beginPath(); ctx.moveTo(x, 147); ctx.lineTo(x + offset, 155); ctx.lineTo(x + offset * 1.4, j % 2 ? 172 : 177); ctx.stroke();
      }
      ctx.fillStyle = '#4e2d1226';
      for (let i = 0; i < 1000; i++) ctx.fillRect(random() * w, random() * h, 2, 3);
    });
    board(poster, 24.7, .65, 2.73, 1.11, 1.3, 0);

  }
  // Wet pockets along the old workings. The trickles are scenery, so there
  // is no mine prompt, pay, or shift timer attached to them.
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
      bar(iron, d, side * .63, .13, .115, .13, 2.35, 0, -.08);
      for (let j = 0; j < 5; j++) {
        const r = .055 + random() * .16;
        block(0x676161, d + random(), side * (1.6 + random()), .06, r, r * .7, r, random(), 0, random(), stone);
      }
    }
    for (let j = 0; j < 3; j++) {
      block(0x584535, d + j * .665 - .63, 0, .032, 1.85, .12, .23, 0, -.08, random() * .035);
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
    block(0x775440, d, s * 1.69, .54, 1.15, .92, 1.24);
    for (const offset of [-.44, .44]) {
      bar(iron, d, s * 1.69 + offset, .52, .075, 1, 1.32);
      for (const y of [.18, .88]) bar(brass, d + offset, s * 1.69, y, 1.27, .085, .19);
    }
    if (d === 7 || d === 51) {
      for (let i = 0; i < 7; i++) {
        const x = s * 1.6 + random() * .23;
        bar(0xdbcaa0, d, x, 1.02 + i * .012, .55, .01, .7, 0, 0, random() * .6);
      }
      for (let j = 0; j < 6; j++) bar(black, d + .14 - j * .062, s * 1.67, 1.104, .32, .006, .016);
      bar(red, d - .21, s * 1.71, 1.107, .14, .014, .07);
    } else {
      bar(rust, d, s * 1.72, 1.35, .58, .65, .7);
      lit(red, d - .36, s * 1.72, 1.45, .28, .045, .02);
    }
  }
  sign(4.4, -.62, 2.85, 2.5, '13  /  COUNTY');
  sign(13.2, 1.86, 2.14, 1.64, 'SUMP  7', '#d8fa7c', -.77);
  sign(20.65, -1.77, 2.3, 1.44, 'JUL  1994', '#f9e5bc', .72);
  missingBoot();
  sign(32.2, 0, 2.92, 2.96, '8–12   CLOSED', '#ff886a');
  sign(49.5, 1.8, 2.4, 1.86, 'SIDE CUT 13', '#f4cc90', -.72);
  sign(76.8, 0, 2.88, 2.74, 'EMPLOYEES ONLY', '#a2ffed');
  for (const d of [33, 66]) {
    const side = d === 33 ? -1 : 1;
    for (let i = 0; i < 10; i++) for (let j = 0; j < 5; j++) {
      block(random() > .6 ? 0x9b4b32 : 0x70382e, d - 1.67 + j * .76 + (i % 2) * .37, side * 2.28, .2 + .34 * i, .34, .322, .745);
    }
  }
  for (let i = 0; i < 11; i++) {
    const end = i > 6;
    const x = (end ? (i - 6) * .45 : 0) + (i % 2 ? .16 : -.16);
    const d = Math.min(65.7, 61 + i * .66);
    bar(0x141517, d, x, .106, .16, .013, .265, 0, -.07, end ? -1.22 : .1);
    bar(0x181818, d - (end ? .05 : .2), x - (end ? .17 : 0), .106, .135, .014, .1);
    if (end) {
      for (const s of [-1, 1]) for (const j of [-1, 0, 1]) {
        bar(0x111315, d + s * .19, x + j * .12, .107, .047, .015, .065, 0, -.07, j * .32);
      }
    }
  }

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
      bar(brass, d, s * 1.91, .61, .11, 1.28, .11);
      bar(rust, d + 1, s * 1.91, .64, .09, .07, 2);
      bar(brass, d + 1, s * 1.91, 1.18, .1, .09, 2);
      bar(iron, d + 1, s * .63, .12, .115, .14, 2);
      lit(d % 4 === 0 ? amber : ice, d, s * 1.91, 1.27, .1, .11, .1);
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
    bar(black, lift, s * 2, 5, .6, 52, .88);
    for (let i = 0; i < 5; i++) {
      const x = s * (2.64 + .28 * i);
      bar(i % 2 ? brass : rust, lift + .4, x, 9, .13, 26, .25);
      bar(iron, lift + 1, s * 6, 12 + i * 3, 13, .34, .5);
      lit(ice, lift + .2, x, 3.8 + i * .88, .095, 3 + i * .65, .14);
    }
    bar(iron, lift - 1.7, s * 1.58, 2.45, .41, 4.9, .64);
    for (const h of [.45, 2.9, 4.4]) bar(brass, lift - 1.7, s * 1.58, h, .55, .24, .75);
    for (let j = 0; j < 9; j++) {
      const x = s * (1.3 - j * .132);
      bar(j % 2 ? black : iron, lift - 1.76, x, 1.88, .071, 3.56, .06);
      if (j % 2 === 0) bar(brass, lift - 1.82, x, 1.94, .034, 3.56, .07);
    }
    lit(ice, lift - 1.76, s * 1.34, 1.95, .09, 3.52, .11);
    halo(lift - 2, s * 1.36, 2.12, ice, 4, .55);
    for (let i = 0; i < 6; i++) {
      const points = [new T.Vector3(s * 2, 9.3 + i * 1.1, -lift), new T.Vector3(s * 7, 5.3 + i, -lift + 4), new T.Vector3(s * 14, 14 + i * 1.5, -100)];
      const cable = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(points), 16, i % 3 ? .06 : .13, 5, false), new T.MeshPhongMaterial({ color: i === 0 ? brass : black }));
      scene.add(cable);
    }
  }
  block(iron, lift, 0, -.5, 5.85, 1.18, 6.35);
  block(iron, lift, 0, 4.4, 4.02, 1.25, 4.4);
  bar(black, lift - 1.58, 0, 1.9, 3.05, 3.9, .18);
  for (let j = 0; j < 13; j++) {
    bar(j % 2 ? black : brass, lift - 2.39, .26 * (j - 6), 3.88, .197, .26, .12, .36);
  }
  sign(lift - 2.27, 0, 4.47, 3.05, '13    EARLY SHIFT', '#9effeb');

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
      bar(iron, lift + 1.8, x * 6, y * 6 + 3, .42, 6.3, .56, -a);
      halo(lift + .74, x * 9.2, y * 9.2 + 3, amber, 3.7, .6);
    }
  }
  const recess = new T.Mesh(new T.CircleGeometry(9, 48), new T.MeshBasicMaterial({ color: 0x123536 }));
  recess.position.set(0, 3, -lift - 2.15); scene.add(recess);
  halo(lift + 1.3, 0, 2.68, ice, 23, .44);

  // Punch clock in front of the cage, with the inspector's card still in it.
  bar(rust, lift - 2.71, 0, 1.22, .94, 2.34, .56);
  bar(brass, lift - 3, 0, 1.68, .81, 1.05, .06);
  bar(black, lift - 3.04, 0, 1.69, .72, .97, .02);
  sign(lift - 3.056, 0, 1.37, .68, 'PUNCH IN', '#ffe195');
  bar(black, lift - 2.76, 0, 2.46, .82, .16, .45);
  bar(0xffe5a6, lift - 2.78, 0, 2.67, .5, .32, .03);
  for (let j = 0; j < 4; j++) bar(black, lift - 2.81, 0, 2.61 + j * .05, .36, .017, .014);
  bar(brass, lift - 2.95, .6, 1.46, .39, .08, .08);
  bar(red, lift - 2.95, .79, 1.46, .15, .22, .21);
  const dial = new T.Mesh(new T.CircleGeometry(.283, 32), new T.MeshBasicMaterial({ color: 0xffdf9c }));
  dial.position.set(0, 1.84, -lift + 3.06); scene.add(dial);
  for (let i = 0; i < 12; i++) {
    const a = TAU * i / 12;
    bar(black, lift - 3.068, .244 * Math.sin(a), 1.84 + .244 * Math.cos(a), .014, .04, .012, -a);
  }
  const hand = new T.Mesh(new T.BoxGeometry(.02, .21, .01).translate(0, .105, 0), new T.MeshBasicMaterial({ color: 0x722020 }));
  hand.position.set(0, 1.84, -lift + 3.08); scene.add(hand);
  bar(black, lift - 3.09, -.05, 1.89, .018, .16, .01, .74);

  for (const { geo, material, items } of batches.values()) {
    const mesh = new T.InstancedMesh(geo, material, items.length);
    items.forEach(([matrix, color], index) => { mesh.setMatrixAt(index, matrix); mesh.setColorAt(index, new T.Color(color)); });
    scene.add(mesh);
  }
  return { lamps, hoops, hand, drip };
}

export function makeDescent(canvas, still) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
  const scene = new T.Scene(), hands = buildMineHands();
  const camera = new T.PerspectiveCamera(68, 1, .06, 78);
  const resize = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.fov = camera.aspect < 1 ? 84 : 68;
    camera.updateProjectionMatrix();
    resizeMineHands(hands, camera.aspect);
    if (camera.aspect < 1) hands.grip.scale.multiplyScalar(.84);
    renderer.setSize(...bufferSize(w, h, Math.min(devicePixelRatio, 1.5, 1500 / Math.max(w, h))), false);
  };
  resize();
  const unwatch = watchViewport(canvas, resize);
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
  const { lamps, hoops, hand, drip } = buildShaft(scene);
  const head = lamp(0xd9ffc2, 16, 11);
  const work = [lamp(amber, 20, 11), lamp(amber, 20, 11)];
  lamp(ice, 260, 27).position.set(-5, 5, -109);
  lamp(amber, 190, 26).position.set(5, 10, -110);
  lamp(amber, 10, 6).position.set(.55, 2.3, -110.6);

  let lastStride = 0, lastTime = null, motion = 0;
  return {
    draw(distance, yaw, pitch, t, film, stride = 0) {
      const dt = lastTime == null ? 0 : clip(t - lastTime, 0, .12);
      const step = Math.max(0, stride - lastStride);
      lastTime = t; lastStride = stride;
      motion += (Math.min(1.4, step / Math.max(dt, .001) * .38) - motion) * (1 - Math.exp(-dt * 12));
      const d = distance + (111.36 - distance) * Math.min(1, film * 1.8);
      const p = track(d);
      const reveal = clip((d - 71) / 13, 0, 1);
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
      head.position.copy(camera.position);
      head.color.copy(shaftLight).lerp(chamberLight, tunnel);
      head.intensity = 16 - tunnel * 7 - reveal * 4;
      if (!still && d < 61) drip(t);
      for (let i = 0; i < work.length; i++) {
        const light = work[i];
        const at = lamps[Math.max(0, Math.floor((d - 1) / 8) + i)];
        if (!at) { light.intensity = 0; continue; }
        light.position.set(at.p.x, at.p.y + 3.1, at.p.z);
        light.color.setHex(at.color);
        const low = !still && at.d % 3 && Math.sin(t * 2.6 + at.d) > .97;
        light.intensity = (low ? 4 : 19 + tunnel * 19) * (1 - clip((Math.abs(d - at.d) - 6) / 2, 0, 1));
        at.halo.material.opacity = low ? .12 : .58;
      }
      hand.rotation.z = still ? .2 : t * .7 + film * film * 91;
      if (!still) hoops.forEach((hoop, i) => { hoop.rotation.y = Math.sin(t * .41 + i) * .105 + film * (i + 1) * 2.1; });
      renderer.render(scene, camera);
      if (d < 80) {
        // Keep the familiar shift silhouette. Stow the tool before the clock reveal.
        stepMineHands(hands, dt, { distance: step * Math.PI / 4.5, reduce: still });
        hands.group.position.y = (camera.aspect < 1 ? -.12 : -.15) - .56 * clip((d - 73) / 7, 0, 1);
        drawMineHands(hands, renderer);
      }
    },
    dispose() {
      unwatch();
      const resources = new Set();
      for (const root of [scene, hands.scene, hands.blit]) root.traverse((obj) => {
        if (obj.isInstancedMesh) resources.add(obj);
        if (obj.geometry) resources.add(obj.geometry);
        if (obj.material) resources.add(obj.material);
        if (obj.material?.map && root !== hands.blit) resources.add(obj.material.map);
      });
      resources.forEach((res) => res.dispose());
      hands.target.dispose();
      renderer.dispose();
    },
  };
}
