// Painted parade costumes. All ornaments are folded into the parent mesh
// before the view poses, wall displays and other players use it.
import * as T from 'three';

const coal = [.027,.038,.064], brass = [.95,.542,.104];
const plum = [.125,.027,.247], jade = [.016,.294,.305], mint = [.016,.91,.97];
const rose = [.98,.071,.505], violet = [.48,.09,.926];

export function inlay(g, painted) {
  const add = (parts, geo, c, x,y,z) => parts.push(painted(geo.translate(x,y,z), c));
  const tile = (parts, c, x,y,z, w,h,d, angle=0, tilt=0) =>
    add(parts, new T.BoxGeometry(w,h,d).rotateY(angle).rotateX(tilt), c, x,y,z);
  const gem = (parts, c, x,y,z, w,h,d) =>
    add(parts, new T.OctahedronGeometry(1).scale(w,h,d), c, x,y,z);
  // Elliptical enamel bands, with a bevel catching the rim light.
  const band = (parts, c, x,y,z, w,h,d) => {
    const ring = new T.CylinderGeometry(.92,1,d,10).rotateX(Math.PI/2).scale(w,h,1);
    add(parts, ring, c, x,y,z);
  };
  const border = (parts, x,y,z, w,h,d,c) => {
    band(parts, c, x,y,z, w,h,d);
    for (const s of [-1,1]) band(parts, brass, x,y,z+s*d*.42, w*1.045,h*1.045,.006);
  };

  // Overlapping beetle scales flanking the moving crystals.
  {
    const parts = g.agujas, height = .048, accent = rose;
    for (let i=0; i<5; i++) {
      const z = -.12+i*.054, scale = 1-.075*(i-2)**2;
      for (const s of [-1,1]) {
        const x = s*.055*scale, y = height*scale;
        const plate = new T.IcosahedronGeometry(1,1).scale(.036,.025,.047).rotateZ(-s*.72);
        add(parts, plate, i%2 ? plum : violet, x,y,z);
        gem(parts, accent, x+s*.014,y+.019,z,.011,.009,.034);
        gem(parts, brass, x+s*.025,y,z+.016,.009,.011,.023);
      }
    }
    border(parts,0,.011,-.163,.057,.054,.038,plum);
    band(parts,coal,0,.012,.119,.062,.053,.035);
    band(parts,brass,0,.012,.137,.052,.044,.009);
    gem(parts,accent,0,.014,.145,.041,.035,.029);
  }

  for (const s of [-1,1]) {
    tile(g.torreta,jade,s*.078,.142,.021,.071,.025,.34);
    for (let i=0; i<4; i++) tile(g.torreta,brass,s*.078,.157,.031+i*.04,.058,.006,.017,s*.31);
  }
  for (let i=0; i<4; i++) border(g.martillo,0,-.05,-.41+i*.1,.036,.036,.031,plum);
  for (const s of [-1,1]) gem(g.machete,mint,s*.031,.024,-.09,.013,.02,.064);
}
