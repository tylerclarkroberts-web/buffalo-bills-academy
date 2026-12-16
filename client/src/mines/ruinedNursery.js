import * as T from 'three';
import { rng } from '../../../server/engine/maze.js';

// A hollow version of Shaft 7's speckled ovoid. Each strip runs from
// the foot to a different fracture point. Continue across the lip and
// back down inside so even a shell lying on its side reads as empty.
function shell(teeth, distant = false) {
  const position = [], uv = [], color = [], index = [];
  const n = teeth.length;
  function ring(f, radius, shade) {
    const start = position.length / 3;
    for (let i = 0; i <= n; i++) {
      const a = i / n * 2 * Math.PI;
      const b = -Math.PI / 2 + f * (teeth[i % n] + Math.PI / 2);
      const r = radius * Math.cos(b);
      position.push(r * Math.sin(a), radius * Math.sin(b), r * Math.cos(a));
      uv.push(i / n, f);
      color.push(shade, shade, shade);
      if (i && start) {
        const p = start + i, q = p - n - 1;
        index.push(q - 1, q, p, q - 1, p, p - 1);
      }
    }
  }
  ring(0, 1, .18);
  if (!distant) ring(.29, 1, .52);
  ring(.55, 1, .87);
  if (!distant) ring(.79, 1, 1);
  ring(1, 1, 1);
  ring(1, .916, 1.12);
  if (!distant) ring(.96, .91, .12);
  ring(.64, .91, .036);
  ring(0, .91, .008);
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

function speckles(texture, random) {
  const map = texture(128, 96, (ctx, w, h) => {
    ctx.fillStyle = '#f4e8c8'; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 74; i++) {
      ctx.fillStyle = ['#6a4a2a', '#8ba456', '#c39462'][i % 3];
      const x = Math.floor(random() * w), y = Math.floor(random() * h);
      const r = 2 + Math.floor(random() * 6);
      ctx.fillRect(x, y, r, r + 1);
      if (r > 3) ctx.fillRect(x - 1, y + 1, r + 2, r - 1);
    }
    // Split seams run down the green and ochre spots from the broken edge.
    ctx.strokeStyle = '#3a261d'; ctx.lineJoin = 'bevel';
    for (const x of [6, 31, 49, 88, 108]) {
      const h = 24 + 38 * random();
      ctx.lineWidth = 1.9;
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x - 5, h * .27);
      ctx.lineTo(x + 2, h * .49); ctx.lineTo(x - 6, h * .72); ctx.stroke();
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x - 6, h * .72); ctx.lineTo(x - 4, h);
      ctx.moveTo(x + 2, h * .49); ctx.lineTo(x + 9, h * .6); ctx.lineTo(x + 11, h * .83); ctx.stroke();
    }
  });
  map.magFilter = T.NearestFilter;
  return map;
}

export function ruinedNursery(group, { piece, bar, block, lit, board, texture }) {
  const random = rng(71394);
  const broken = shell([.08,.67,.28,.85,.5,.76,.24,.58,.11,.86,.45,.93,.29,.52,-.19,.46]);
  const half = shell([-.37,.23,-.12,.52,.22,.48,-.14,.32,.14,.47,-.2,.23]);
  const back = shell([-.27,.8,.02,.49,.16,.72,-.18,.37,.07,.61], true);
  const eggshell = new T.MeshPhongMaterial({ map: speckles(texture, random), vertexColors: true,
    shininess: 8, specular: 0x231b13 });
  const twine = new T.TorusGeometry(.84, .24, 4, 10).rotateX(-Math.PI / 2);
  const metal = new T.MeshPhongMaterial({ shininess: 18 });
  const iron = 0x29303b, oxide = 0x9d4929, brass = 0xca8244;
  function clutch(d, x, y, r, side, fallen, rear = false) {
    const tilt = fallen ? 1.37 + random() * .28 : .26 + random() * .54;
    const yaw = -side * (.48 + random() * 1.19);
    const roll = (random() - .5) * .87;
    const radius = r * (.88 + random() * .2);
    const h = radius * (1.27 + random() * .19);
    const rise = Math.hypot(radius * Math.sin(tilt), h * Math.cos(tilt));
    if (!fallen && !rear) piece(metal, 0x775125, d, x, y + .035, r, .18, r, 0, 0, 0, twine);
    const front = fallen || random() < .27 ? half : broken;
    piece(eggshell, rear ? 0x948e83 : 0xfff8eb, d, x, y + rise - .02, radius, h, radius, roll, tilt, yaw,
      rear ? back : front);
  }

  // Banks of failed clutches, stepping away into the dark on either
  // side. Everything lives outside the cart's axle and the gangway.
  for (const s of [-1, 1]) {
    for (let bay = 0; bay < 3; bay++) {
      const d = 96.3 + bay * 4.55;
      block(0x454751, d, s * 3.7, -.18, 3.4, .42, 4.53);
      for (let tier = 0; tier < 3; tier++) {
        const x = s * (2.52 + tier * 1.11);
        const y = 1.24 + tier * .36;
        for (const end of [-1, 1]) {
          bar(iron, d + end * 2.11, x, y / 2, .148, y, .15);
          bar(oxide, d + end * 2.11, x, y - .38, .97, .09, .11);
        }
        bar(iron, d, x, y - .11, .96, .22, 4.41);
        bar(tier ? oxide : brass, d, x - s * .477, y - .064, .043, .148, 4.37);
        bar(0x39241b, d, x, y, .93, .046, 4.39);
        for (let slot = 0; slot < 6; slot++) {
          const at = d - 1.83 + slot * .726 + random() * .08;
          const near = !tier && (s < 0 || d > 100);
          clutch(at, x + random() * .17 - .085, y + .03, .3, s, random() < .19, tier > 0);
          if (near) {
            for (let i = 0; i < 4; i++) {
              const drift = (random() - .5) * .56;
              bar(i ? 0xc4a880 : 0xefe6ce, at + drift, x - s * (.31 + random() * .11),
                y + .035, .041 + random() * .051, .018, .035 + random() * .064,
                random() * .31, .18, random() * 3);
            }
          }
        }
      }
    }
    for (const d of [95, 99.2, 104.1, 108]) {
      bar(iron, d, s * 5.16, -2.5, .32, 11, .35);
      bar(brass, d, s * 5.16, 2.48, .42, .21, .42);
      bar(iron, d, s * 3.53, -1.25, .21, 4.53, .19, -s * .8);
    }
  }

  // Somebody carried one nest as far as the clock.
  bar(iron, 111.6, 1.62, .65, .64, .12, .69);
  bar(oxide, 111.6, 1.62, .34, .4, .56, .46);
  clutch(111.59, 1.57, .72, .23, 1, false);

  // Cut copper feed with a dry black bore and a closed red handwheel.
  const pipe = new T.CylinderGeometry(1, 1, 1, 10).rotateX(Math.PI / 2);
  const tube = (color, d, length, r) => piece(metal, color, d, -3.14, 2.21, r, r, length, 0, 0, 0, pipe);
  tube(oxide, 97, 5.9, .126);
  tube(oxide, 104.2, 6.78, .126);
  for (const d of [95, 97.4, 99.88, 100.85, 103.4, 106.6]) tube(brass, d, .11, .185);
  tube(0x11121a, 100.788, .018, .108);
  piece(metal, 0xb32318, 99.3, -2.98, 2.21, .32, .14, .32, Math.PI / 2, 0, 0, twine);
  for (let turn = 0; turn < 3; turn++) bar(0xc82f22, 99.3, -2.97, 2.21, .073, .57, .049, 0, turn * Math.PI / 3);
  bar(brass, 99.3, -3.075, 2.21, .4, .084, .084);
  for (const d of [95, 97.4, 102.4, 106.6]) bar(iron, d, -3.14, 1.66, .105, 1.23, .122);

  const plate = texture(512, 176, (ctx, w, h) => {
    ctx.fillStyle = '#233339'; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#e6b86d'; ctx.lineWidth = 6; ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#f4e6bf'; ctx.textAlign = 'center'; ctx.font = 'bold 65px monospace';
    ctx.fillText('BUG NURSERY', w / 2, 74, 466);
    ctx.fillStyle = '#ff9761'; ctx.font = 'bold 38px monospace';
    ctx.fillText('HEAT LINE DRAINED', w / 2, 123, 476);
    ctx.fillStyle = '#e7bf71'; ctx.font = 'bold 25px monospace';
    ctx.fillText('JUL 1994   /   SHAFT 13', w / 2, 157);
    for (let i = 0; i < 3400; i++) {
      ctx.fillStyle = i % 4 ? '#3e210b39' : '#cb935c40';
      ctx.fillRect(random() * w, random() * h, 1 + random() * 4, 1 + random() * 8);
    }
  });
  board(plate, 101.1, -3.24, 2.86, 2.5, .86, 1.12, group);
  for (const d of [100.38, 101.83]) bar(iron, d, -3.37 + (d - 101.1) * .48, 2.51, .081, 1.5, .09);
  bar(iron, 101.1, -3.24, 3.39, 2.66, .11, .49, 0, 0, 1.12);
  lit(0xffcd82, 101.1, -3.12, 3.323, 2.41, .04, .15, 0, 0, 1.12);
}
