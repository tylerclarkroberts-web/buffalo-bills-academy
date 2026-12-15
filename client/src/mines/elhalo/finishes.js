// Painted parade costumes. All ornaments are folded into the parent mesh
// before the view poses, wall displays and other players use it.
import * as T from 'three';

const coal = [.027,.038,.064], slate = [.105,.173,.221], brass = [.95,.542,.104];
const blue = [.024,.093,.31], ruby = [.68,.026,.053], pearl = [.88,.855,.686];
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

  // El Sol's long turquoise pinstripe continues beneath the Blender mask.
  for (const side of [-1,1]) {
    tile(g.rifle, coal, side*.061,.004,-.105,.012,.016,.384);
    tile(g.rifle, jade, side*.067,.006,-.105,.006,.01,.362);
    for (let i=0; i<5; i++) gem(g.rifle, brass, side*.072,.033,-.26+i*.048,.007,.011,.015);
  }
  // The porcelain sidearm has a cobalt-and-gold Talavera border.
  for (const s of [-1,1]) {
    tile(g.pistol, blue, s*.041,.013,.013,.005,.03,.313);
    for (let i=0; i<8; i++) gem(g.pistol, i%2 ? pearl : brass, s*.044,.013,-.117+i*.036,.004,.011,.014);
  }

  // Beetle backs. Overlapping convex plates with bright seams, gold settings
  // and a split crown flanking the moving crystals.
  for (const needles of [false,true]) {
    const parts = needles ? g.agujas : g.chispas;
    const height = needles ? .048 : .068;
    const accent = needles ? rose : mint;
    for (let i=0; i<5; i++) {
      const z = -.12+i*.054, scale = 1-.075*(i-2)**2;
      for (const s of [-1,1]) {
        const x = s*(needles ? .055 : .036)*scale, y = height*scale;
        const plate = new T.IcosahedronGeometry(1,1).scale(.036,.025,.047).rotateZ(-s*.72);
        add(parts, plate, i%2 ? plum : (needles ? violet : jade), x,y,z);
        gem(parts, accent, x+s*.014,y+.019,z,.011,.009,.034);
        gem(parts, brass, x+s*.025,y,z+.016,.009,.011,.023);
      }
    }
    border(parts,0,.011,-.163,.057,.054,.038,plum);
    band(parts,coal,0,.012,.119,.062,.053,.035);
    band(parts,brass,0,.012,.137,.052,.044,.009);
    gem(parts,accent,0,.014,.145,.041,.035,.029);
    if (!needles) {
      tile(parts,coal,0,.078,-.021,.028,.015,.21);
      for (let i=0; i<5; i++) gem(parts, mint,0,.089,-.101+i*.041,.012,.012,.022);
    }
  }

  // Racing enamel, a tiny gold border and chevrons that follow the paint.
  for (const [parts, x, y, front, color, trim] of [
    [g.rafaga,.049,.038,-.299,ruby,pearl],
    [g.escopeta,.059,.023,-.153,slate,mint],
    [g.laser,.066,.04,-.353,ruby,brass],
    [g.francotirador,.046,.002,-.241,jade,brass],
  ]) {
    for (const s of [-1,1]) {
      tile(parts,coal,s*x,y,front+.16,.014,.069,.339);
      tile(parts,color,s*(x+.008),y,front+.16,.009,.054,.322);
      tile(parts,brass,s*(x+.014),y-.021,front+.16,.004,.005,.32);
      for (let i=0; i<5; i++) tile(parts,trim,s*(x+.015),y+.004,front+.027+i*.034,.005,.039,.013,0,-.47);
      gem(parts,trim,s*(x+.014),y+.005,front+.264,.007,.018,.034);
    }
  }
  for (const [parts,y,z,r,c] of [[g.rafaga,.098,.07,.032,ruby],[g.francotirador,.073,.25,.05,jade]]) {
    border(parts,0,y,z,r,r,.069,c);
    band(parts,coal,0,y,z+.038,r*.85,r*.85,.014);
    band(parts,jade,0,y,z+.046,r*.68,r*.68,.006);
    gem(parts,mint,-r*.19,y+r*.2,z+.051,r*.23,r*.17,.004);
  }
  tile(g.escopeta,coal,0,.017,.012,.116,.075,.327);
  tile(g.escopeta,slate,0,.052,.127,.109,.024,.096);
  for (let i=0; i<3; i++) {
    border(g.escopeta,0,.015,-.124+i*.081,.067,.062,.046,jade);
    border(g.escopetita,0,.002,-.186+i*.12,.057,.034,.039,blue);
    tile(g.laser,coal,0,.09,-.36+i*.114,.081,.014,.094);
    tile(g.laser,ruby,0,.098,-.36+i*.114,.053,.005,.078);
    tile(g.laser,brass,0,.101,-.36+i*.114,.015,.003,.078);
  }
  for (const s of [-1,1]) {
    const x = .03+s*.098;
    // Two rows of gold teardrops along the painted wood.
    for (let i=0; i<6; i++) gem(g.escopetita,brass,s*.039,-.005,-.133+i*.029,.007,.012,.014);
    for (const z of [-.43,-.225,.051]) border(g.cohetes,x,.03,z,.092,.092,.056,slate);
    tile(g.cohetes,coal,x,.112,-.111,.054,.01,.248);
    for (let i=0; i<6; i++) tile(g.cohetes,i<4 ? mint : brass,x,.119,-.205+i*.036,.032,.006,.016);
    tile(g.torreta,jade,s*.078,.142,.021,.071,.025,.34);
    for (let i=0; i<4; i++) tile(g.torreta,brass,s*.078,.157,.031+i*.04,.058,.006,.017,s*.31);
  }
  for (let i=0; i<4; i++) border(g.martillo,0,-.05,-.41+i*.1,.036,.036,.031,plum);
  for (const s of [-1,1]) gem(g.machete,mint,s*.031,.024,-.09,.013,.02,.064);
}
