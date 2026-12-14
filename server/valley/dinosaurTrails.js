// One dry crossing per region. Follow the bends in either direction.
// These are natural corridors between trees and rock faces, with no road mesh.
export const dinosaurTrails = [
  [[-188, 212], [-172, 174], [-154, 132], [-134, 96]], // Boot Marsh
  [[52, 142], [84, 110], [116, 78], [152, 50], [188, 22]], // Amberwood
  [[-234, -158], [-190, -166], [-178, -168], [-150, -178], [-126, -194]], // The Dead Sea
  [[20, -248], [60, -270], [100, -292], [132, -300], [170, -302]], // Red Gorge
  [[-530, 140], [-506, 108], [-480, 72], [-462, 48]], // Fern Hollow
  [[518, 520], [522, 492], [520, 448], [510, 404], [512, 360]], // Glasswood
  [[-460, -364], [-464, -408], [-476, -452], [-488, -496]], // Salt Flats
  [[546, -352], [556, -368], [580, -406], [606, -442], [632, -478]], // Cinder Ridge
].map((trail, area) => ({ area, points: trail.map(([x, z]) => ({ x, z })) }));

// Spinosaurus can paddle straight through the deep section of these routes.
// Cinder Ridge has no such crossing. Paths deliberately avoid the camp and
// skirt the trunks, boulders and lava on the way to the shore.
export const riverTrails = [
  [[-235, 306], [-161, 283], [-125, 272]],
  [[116, 319], [173, 313], [265, 304]],
  [[-156, -108], [-74, -162], [-41, -184]],
  [[323, -208], [332, -116], [338, -62]],
  [[-639, 107], [-607, 110], [-480, 123]],
  [[532, 212], [593, 252], [669, 302]],
  [[-170, -486], [-127, -567], [-92, -632]],
].map((trail) => trail.map(([x, z]) => ({ x, z })));
