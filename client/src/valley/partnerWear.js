// Worn items use the same slots as the Barn. Everything is painted on
// existing bones so an outfit never changes the number of draw calls.
export function partnerWear(f, style, { head, root, hy, hw, hh, hd, y, d, eyeX, eyeZ }) {
  const hat =
    style.bughat?.shape || ([style.gear, style.defense].some((item) => item?.shape === 'helmet') ? 'helmet' : null);
  const acc = style.bugacc?.shape;
  if (!hat && !acc) return false;
  f.bind(head);
  const z = head.userData.pivot.z,
    top = hy + hh * 0.81,
    width = Math.min(hw, 0.26);
  const band = (v, a, b, h, c) => f.rod([0, top + v, z], [0, top + v + h, z], width * a, width * b, c, 12);
  const black = 0x1c1a1c,
    red = 0xc02a2a,
    gold = 0xf8d040;
  if (hat === 'party') {
    band(-0.03, 0.61, 0, 0.328, 0xff5fa0);
    for (const u of [0.25, 0.65]) band(-0.03 + u * 0.328, 0.64 * (1 - u), 0.64 * (1 - u - 0.09), 0.029, 0xffe060);
    f.oval(0, top + 0.3, z, 0.038, 0.038, 0.038, 0xffffff, 7, 4);
  } else if (hat === 'crown') {
    band(-0.047, 0.84, 0.91, 0.093, gold);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4,
        x = width * Math.sin(a),
        v = width * Math.cos(a);
      f.rod([x * 0.76, top + 0.028, z + v * 0.76], [x, top + 0.184, z + v], 0.061, 0, gold, 5);
      f.oval(x * 0.87, top, z + v * 0.87, 0.027, 0.028, 0.028, i % 2 ? 0x3080ff : 0xd03040, 5, 3);
    }
  } else if (hat === 'helmet') {
    f.oval(0, top - 0.05, z, hw * 1.08, 0.14, hd * 1.15, 0x986536, 10, 6);
    band(-0.054, 1.23, 1.1, 0.03, 0xc89a5a);
  } else if (hat) {
    const cowboy = hat === 'cowboy',
      c = cowboy ? 0xc8a26a : black;
    band(-0.038, 1.1, 1.12, 0.033, c);
    band(-0.016, 0.78, cowboy ? 0.54 : 0.81, cowboy ? 0.138 : 0.205, c);
    band(-0.012, 0.811, 0.781, 0.049, cowboy ? 0x6a4a2a : red);
  }
  if (acc === 'shades') {
    for (const s of [-1, 1]) f.oval(s * eyeX, hy, eyeZ, 0.129, 0.092, 0.027, black, 8, 4);
    f.box(0, hy + 0.042, eyeZ, eyeX * 2 + 0.24, 0.038, 0.046, black);
    for (const s of [-1, 1]) f.rod([s * (eyeX + 0.084), hy + 0.04, eyeZ], [s * hw, hy + 0.006, z], 0.014, 0.01, black);
  } else if (acc === 'monocle' || acc === 'dapper') {
    f.oval(-eyeX, hy, eyeZ, 0.114, 0.114, 0.028, 0xe0b040, 10, 5);
    f.oval(-eyeX, hy, eyeZ + 0.015, 0.095, 0.095, 0.021, 0xcfefff, 10, 4);
    f.rod([0.09 - eyeX, hy - 0.015, eyeZ], [0.068 - eyeX, hy - 0.195, eyeZ], 0.012, 0.009, gold);
    if (acc === 'dapper')
      for (const s of [-1, 1]) f.rod([0, hy - 0.103, z + hd], [s * 0.179, hy - 0.065, z + hd], 0.049, 0.007, 0xf0e6d0);
  } else if (acc === 'bow') {
    const at = [hw * 0.63, top - 0.034, z + hd * 0.52];
    for (const s of [-1, 1]) f.rod(at, [at[0] + s * 0.109, at[1] + s * 0.032, at[2]], 0.023, 0.074, 0xff4f90, 6);
    f.oval(...at, 0.04, 0.04, 0.043, 0xffd0e0, 6, 4);
  } else if (acc === 'bandana' || acc === 'scarf') {
    const scarf = acc === 'scarf',
      color = scarf ? 0x21a7a0 : red;
    f.oval(0, hy - hh * 0.84, z, hw * 0.98, 0.072, hd, color, 10, 5);
    f.rod(
      [0, hy - hh * 0.84, z + hd * 0.6],
      [scarf ? hw : 0.013, hy - hh - 0.179, z + hd],
      scarf ? 0.063 : 0.114,
      scarf ? 0.061 : 0,
      color,
      6
    );
  } else if (acc === 'cape') {
    f.bind(root);
    const collar = hy - hh * 0.69;
    f.oval(0, collar, 0, hw, 0.057, hd, red, 10, 4);
    for (const s of [-1, 1]) {
      const seam = [s * hw * 0.61, collar, -hd * 0.38],
        mantle = [s * 0.186, y + 0.068, -d - 0.073];
      f.rod(seam, mantle, 0.082, 0.157, red, 7);
      f.oval(s * 0.146, y - 0.035, -d - 0.097, 0.235, 0.378, 0.048, red, 9, 6, 0.01);
    }
    f.bind(head);
  }
  return !!hat;
}
