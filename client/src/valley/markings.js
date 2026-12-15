import { Color } from 'three';

export function paintBrow(f, head, specimen, headY, nose, face, height = face, depth = face) {
  const mark = specimen?.mark;
  if (mark === 'Ivory freckles' || mark === 'Copper brow' || mark === 'Old scar') {
    f.bind(head);
    const line = mark === 'Old scar';
    for (const side of [-1, 1]) {
      if (line && side === -1) continue;
      for (let i = -1; i <= 1; i++) {
        const dx = line ? 0.36 + i * 0.16 : 0.38 + i * 0.2;
        const dy = line ? 0.24 + i * 0.29 : 0.64 - i * 0.09;
        f.oval(
          side * dx * face,
          headY + dy * height,
          nose + depth * Math.sqrt(1 - dx * dx - dy * dy),
          face * 0.12,
          face * (line ? 0.22 : 0.12),
          face * 0.14,
          line ? 0x753e2e : mark === 'Copper brow' ? 0xf99348 : 0xfff1c7,
          6,
          3
        );
      }
    }
  }
}

// Paint once in bind space. Every stripe stays on the same set of vertices
// while the wings flex, and the detailed and simple rigs use the same seed.
const patterns = {
  'Tiger bars': [0x301321, 0xffae3d],
  'Porcelain spots': [0x103943, 0xfff5d4],
  'Jade stripes': [0x033e36, 0x64ffbd],
  'Split shell': [0x1e213d, 0xf58d53],
  'Ember rings': [0x300f0e, 0xff682e],
  'Moon veins': [0x202954, 0xa1fff5],
};
export function paintSpecimen(mesh, specimen) {
  const mark = specimen?.mark;
  if (!Object.hasOwn(patterns, mark)) return;
  const [dark, bright] = patterns[mark].map((hex) => new Color(hex));
  const phase = (parseInt(specimen.code || '1', 36) % 65521) / 10428;
  const { position, color } = mesh.geometry.attributes;
  const ink = new Color();
  const { sin, cos, abs, hypot } = Math;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i),
      y = position.getY(i),
      z = position.getZ(i);
    const u = abs(x),
      bend = sin(z * 3.1 + phase) * 0.13;
    let mask,
      edge = 0.23;
    switch (mark) {
      case 'Tiger bars':
        mask = cos(10 * z - 4.1 * u + 1.5 * y + phase);
        break;
      case 'Porcelain spots':
        mask = 1 - hypot(sin(u * 5 + phase), sin(z * 6 + y * 1.8));
        edge = 0.38;
        break;
      case 'Jade stripes':
        mask = sin(13 * (u + bend) + y * 1.7);
        break;
      case 'Split shell':
        mask = x + bend;
        edge = 0.04;
        break;
      case 'Ember rings':
        mask = sin(14 * hypot(u - 0.32, z + 0.29 - bend) + phase);
        break;
      case 'Moon veins':
        mask = 0.8 - abs(sin(u * 8 + z * 5 + sin(z * 4 + y * 5) + phase));
        break;
    }
    ink.fromBufferAttribute(color, i);
    const amount = mark === 'Split shell' ? 0.73 : mark === 'Moon veins' ? 0.82 : 0.53;
    if (mask > edge) ink.lerp(bright, amount);
    else if (mask > -edge || mark === 'Split shell' || mark === 'Moon veins') ink.lerp(dark, amount);
    color.setXYZ(i, ink.r, ink.g, ink.b);
  }
}
