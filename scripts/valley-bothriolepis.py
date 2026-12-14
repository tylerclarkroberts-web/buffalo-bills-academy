"""Original Red Gorge Bothriolepis, modeled in metres for the valley renderer.

Run with Blender 4.5 from the repository root:
blender --background --factory-startup --python-exit-code 1 --python scripts/valley-bothriolepis.py

The seven pivots are part of the animation contract. Model in game coordinates
(+Y dorsal, +Z nose), then convert into Blender's Z-up space before export.
"""

from math import cos, sin, tau
from pathlib import Path

import bpy

OUT = Path(__file__).resolve().parents[1] / "client/src/valley/assets/bothriolepis.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
shell = bpy.data.materials.new("Lagoon")
shell.roughness = 0.65
shell.diffuse_color = (1, 1, 1, 1)
shell.use_backface_culling = True

ink, night, blue, teal, jade = "0b1c29", "102e41", "10546a", "168083", "3fbfa7"
ivory, lemon, honey, ochre, sienna = "fff2bf", "ffd773", "eaa144", "c86b32", "7a3d2c"


def z_up(position, origin):
    x, y, z = (a - b for a, b in zip(position, origin))
    return x, -z, y


class Part:
    def __init__(self, name, pivot=(0, 0, 0), parent=None):
        self.name, self.pivot, self.parent = name, pivot, parent
        self.points, self.faces, self.colors = [], [], []

    def row(self, points):
        start = len(self.points)
        self.points.extend(z_up(point, self.pivot) for point in points)
        return list(range(start, len(self.points)))

    def face(self, indices, color):
        self.faces.append(indices)
        self.colors.append(color)

    def loft(self, rings, colors):
        """Closed sections from nose to tail, counterclockwise viewed head on."""
        last = None
        for i, ring in enumerate(rings):
            row = self.row(ring)
            if last is None:
                self.face(row, colors[0][0])
            else:
                for j in range(len(row)):
                    k = (j + 1) % len(row)
                    band = colors[i - 1]
                    self.face([last[j], row[j], row[k], last[k]], band[j % len(band)])
            last = row
        self.face(last[::-1], colors[-1][0])

    def bead(self, x, y, z, a, b, c, color, sides=7):
        # Flattened domes for bone studs, eyes and light catches.
        rings = [[(x + a * r * cos(tau*j/sides), y + b * r * sin(tau*j/sides), z + c * h)
                  for j in range(sides)] for h, r in [(0.87, 0.48), (0, 1), (-0.87, 0.48)]]
        self.loft(rings, [[color], [color]])

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.update()
        assert not mesh.validate(), self.name
        mesh.materials.append(shell)
        pigment = mesh.color_attributes.new("Pigment", "BYTE_COLOR", "CORNER")
        for face, color in zip(mesh.polygons, self.colors):
            value = tuple(v / 255 for v in bytes.fromhex(color)) + (1,)
            for index in face.loop_indices:
                pigment.data[index].color_srgb = value
        self.obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(self.obj)
        if self.parent:
            self.obj.parent = self.parent.obj
        self.obj.location = z_up(self.pivot, self.parent.pivot if self.parent else (0, 0, 0))
        return len(mesh.loop_triangles)


def plates(part, sections, bands):
    # The wide boxy shield has a domed roof and a flat, low belly.
    profile = [(1, 0), (.8, .59), (.36, .93), (0, 1), (-.36, .93), (-.8, .59), (-1, 0),
               (-.97, -.63), (-.72, -.93), (0, -1), (.72, -.93), (.97, -.63)]
    rings = [[(x*w, y*h + cy, z + tip*(1 - abs(x))) for x, y in profile]
             for z, cy, w, h, tip in sections]
    part.loft(rings, [band + band[::-1] + [blue, teal, ivory, ivory, teal, blue] for band in bands])


armor = Part("Armor")
# Separate head shield, nuchal joint and overlapping thoracic plates.
plates(armor, [
    (.385, -.046, .057, .016, .015), (.360, -.037, .094, .043, .014),
    (.315, -.021, .122, .071, .01), (.277, -.009, .126, .081, -.011),
    (.245, -.006, .118, .081, -.013), (.225, -.01, .106, .074, -.005),
], [[lemon, honey, lemon], [ochre, honey, honey], [sienna, ochre, honey],
    [honey, sienna, ochre], [ink, night, night]])
plates(armor, [
    (.252, -.005, .115, .078, -.016), (.233, .001, .142, .087, -.02),
    (.192, .006, .153, .094, -.034), (.137, .009, .149, .103, .014),
    (.105, .01, .14, .102, .011), (.099, .009, .138, .099, .01),
    (.025, .007, .112, .091, -.033), (-.036, .001, .091, .08, -.037),
    (-.049, 0, .09, .078, -.033), (-.061, -.001, .08, .074, -.032),
], [[teal, lemon, honey], [night, honey, teal], [blue, teal, blue],
    [jade, blue, teal], [night, night, night], [blue, teal, blue],
    [teal, blue, night], [honey, lemon, honey], [night, blue, night]])
# Low-set feeding slit. Both eyes sit on top of the cranial shield.
armor.bead(0, -.062, .377, .065, .011, .022, night)
armor.bead(0, -.071, .365, .06, .009, .027, lemon)
for side in (-1, 1):
    x = side * .037
    armor.bead(x, .057, .288, .039, .032, .043, sienna, 10)
    armor.bead(x, .07, .29, .034, .026, .039, night, 10)
    armor.bead(x, .081, .296, .025, .021, .027, lemon, 10)
    armor.bead(x, .089, .301, .016, .018, .018, ink, 9)
    armor.bead(x - .005, .105, .306, .005, .005, .006, ivory)
    # Pale sensory-line ornament, diminishing towards the tail.
    for x, y, z, r in [(.091, .073, .175, .015), (.106, .065, .145, .011),
                       (.102, .062, .121, .008), (.058, .087, .07, .013),
                       (.047, .080, .022, .010), (.036, .072, -.014, .008)]:
        armor.bead(side*x, y, z, r, .016, r*1.28, lemon if r > .01 else jade, 6)
    armor.bead(.139*side, -.023, .183, .037, .046, .05, night, 9)
    for j in range(3):
        armor.bead(side*(.138 - .007*j), .024, .147 - .023*j,
                   .012, .014 - .002*j, .006, jade, 5)
parts = [armor]

# Each armored arm has a broad shoulder and a narrow articulated distal blade.
for side, suffix in [(-1, "L"), (1, "R")]:
    arm = Part("Pectoral" + suffix, (.14 * side, -.02, .186), armor)
    tip = Part("Tip" + suffix, (.273 * side, -.05, .019), arm)

    def blade(part, rows, shades):
        rings = [[(side*x + w*dx, y + h*dy, z) for dx, dy in
                  [(1, 0), (.45, .86), (-.24, 1), (-1, 0), (0, -1)]]
                 for x, y, z, w, h in rows]
        part.loft(rings, [[edge, spine, edge, blue, teal] for edge, spine in shades])

    blade(arm, [
        (.145, -.019, .21, .016, .013), (.177, -.02, .178, .039, .035),
        (.223, -.025, .132, .045, .027), (.255, -.037, .073, .031, .019),
        (.273, -.05, .021, .024, .017), (.274, -.05, .008, .015, .011),
    ], [(honey, lemon), (ochre, honey), (teal, jade), (honey, lemon), (blue, night)])
    blade(tip, [
        (.271, -.05, .031, .017, .013), (.276, -.05, .009, .023, .015),
        (.303, -.058, -.086, .021, .012), (.315, -.062, -.127, .017, .009),
        (.336, -.065, -.193, .002, .002),
    ], [(night, ink), (blue, jade), (ochre, honey), (honey, lemon)])
    parts.extend([arm, tip])

tail = Part("Tail", (0, 0, -.062), armor)
fluke = Part("Fluke", (0, -.005, -.32), tail)
parts.extend([tail, fluke])


def trunk(part, rows, colors):
    rings = [[(w*cos(tau*j/8), cy + h*sin(tau*j/8), z) for j in range(8)]
             for z, cy, w, h in rows]
    part.loft(rings, [[mid, dark, dark, mid, teal, jade, jade, teal] for mid, dark in colors])


def sail(part, root, outline):
    # A thin fan with an ochre margin. The alternating rays
    # catch light independently when the caudal paddle sweeps sideways.
    for sign in (-1, 1):
        x = .002 * sign
        y, z = root
        origin = part.row([(x*5, y, z)])[0]
        edge = part.row([(x, a, b) for a, b in outline])
        rib = part.row([(x*3, .8*a + .2*y, .8*b + .2*z) for a, b in outline])
        for i in range(len(edge) - 1):
            triangle = [origin, rib[i], rib[i+1]]
            lip = [rib[i], edge[i], edge[i+1], rib[i+1]]
            part.face(triangle[::sign], ochre if i % 2 else honey)
            part.face(lip[::sign], lemon if i % 2 else ivory)


trunk(tail, [
    (-.025, 0, .064, .061), (-.104, 0, .063, .065), (-.131, 0, .055, .061),
    (-.145, 0, .052, .059), (-.19, -.002, .042, .052), (-.228, -.004, .035, .047),
    (-.252, -.005, .03, .044), (-.271, -.005, .029, .041), (-.339, -.004, .022, .034),
], [(blue, night), (teal, blue), (jade, teal), (blue, night),
    (teal, blue), (jade, teal), (blue, night), (teal, blue)])
sail(tail, (.021, -.135), [(.056, -.089), (.099, -.121), (.12, -.159), (.114, -.18),
                            (.085, -.194), (.061, -.21), (.034, -.235)])
trunk(fluke, [
    (-.302, -.005, .023, .033), (-.368, -.004, .018, .03), (-.42, .007, .015, .027),
    (-.494, .035, .01, .02), (-.561, .074, .006, .011), (-.6, .099, .002, .003),
], [(teal, blue), (jade, teal), (blue, night), (teal, blue), (honey, ochre)])
sail(fluke, (.008, -.343), [(.023, -.313), (.069, -.344), (.081, -.372),
                              (.068, -.394), (.036, -.42), (.021, -.442)])
sail(fluke, (.01, -.438), [(.075, -.56), (.02, -.57), (-.013, -.557), (-.056, -.521),
                             (-.076, -.483), (-.065, -.451), (-.032, -.422), (-.014, -.39)])

triangles = sum(part.finish() for part in parts)
assert triangles <= 4000, triangles
OUT.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_vertex_color="ACTIVE",
                          export_yup=True, export_animations=False, export_texcoords=False)
print(OUT.name, triangles, "triangles,", OUT.stat().st_size, "bytes")
