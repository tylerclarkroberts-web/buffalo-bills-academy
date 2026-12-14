"""Original Shaft 13 visitor. Regenerate with Blender 4.5 from the repository root:
blender --background --factory-startup --python-exit-code 1 --python scripts/valley-faun.py

All joint centers, dimensions and toe contact points are in game metres (+Y up,
+Z forward). The hierarchy is posed at runtime by client/src/valley/faun.js.
"""

from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parents[1] / "client/src/valley/assets/faun.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
cloth = bpy.data.materials.new("Lost property")
cloth.diffuse_color = (1, 1, 1, 1)
cloth.roughness = .76
cloth.use_backface_culling = True
parts = []
skin, shade, blush, lip = "e6a275", "bb6b49", "df8361", "974431"
curl, chestnut, bark, ink = "783e22", "542e20", "342128", "221d25"
fur, tan, ivory, snow = "925536", "be7845", "ffe5af", "fff7e5"
red, wine, light, gold = "dc322e", "852231", "fa5340", "ffbc48"
jade, peacock, pine = "258778", "19666a", "123f49"


def z_up(point, pivot):
    x, y, z = Vector(point) - Vector(pivot)
    return x, -z, y


class Joint:
    def __init__(self, name, pivot, parent=None):
        self.name, self.pivot, self.parent = name, pivot, parent
        self.points, self.faces, self.paint = [], [], []
        parts.append(self)

    def face(self, indices, color, smooth=False):
        self.faces.append(indices)
        self.paint.append((color, smooth))

    def loft(self, rings, color, smooth=True):
        last = None
        for ring in rings:
            start = len(self.points)
            self.points.extend(z_up(p, self.pivot) for p in ring)
            row = list(range(start, len(self.points)))
            if last is None:
                self.face(row, color, smooth)
            else:
                for j in range(len(row)):
                    self.face([last[j-1], row[j-1], row[j], last[j]], color, smooth)
            last = row
        self.face(last[::-1], color, smooth)

    def oval(self, center, radii, color, n=8, steps=5):
        x, y, z = center
        a, b, c = radii
        levels = [1.48 * (2*i/steps - 1) for i in range(steps + 1)]
        self.loft([[(x+a*cos(t)*cos(tau*j/n), y+b*sin(t), z+c*cos(t)*sin(tau*j/n))
                    for j in range(n)] for t in levels], color)

    def box(self, center, size, color):
        x, y, z = center
        a, b, c = (v / 2 for v in size)
        self.loft([[(x+a*u, h, z+c*v) for u, v in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]
                   for h in (y-b, y+b)], color, False)

    def stem(self, a, b, r, tip, color, n=7):
        a, b = Vector(a), Vector(b)
        direction = (b - a).normalized()
        x = direction.cross(Vector((0, 1, 0) if abs(direction.y) < .92 else (0, 0, 1))).normalized()
        z = x.cross(direction)
        ring = [x*cos(tau*i/n) + z*sin(tau*i/n) for i in range(n)]
        self.loft([[a+r*p for p in ring], [b+tip*p for p in ring]], color, False)

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.update()
        assert not mesh.validate(), self.name
        mesh.materials.append(cloth)
        pigment = mesh.color_attributes.new("Pigment", "BYTE_COLOR", "CORNER")
        for face, (color, smooth) in zip(mesh.polygons, self.paint):
            face.use_smooth = smooth
            value = tuple(c / 255 for c in bytes.fromhex(color)) + (1,)
            for index in face.loop_indices:
                pigment.data[index].color_srgb = value
        self.obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(self.obj)
        if self.parent:
            self.obj.parent = self.parent.obj
        self.obj.location = z_up(self.pivot, self.parent.pivot if self.parent else (0, 0, 0))
        return len(mesh.loop_triangles)


# Digitigrade hindquarters. Each cloven foot pivots from the hock.
hips = Joint("Haunches", (0, .947, 0))
hips.oval((0, .952, 0), (.262, .171, .211), fur, 12)
tail = Joint("Tuft", (0, .994, -.173), hips)
tail.stem(tail.pivot, (0, 1.073, -.364), .052, .081, chestnut)
tail.stem((0, 1.073, -.364), (0, 1.137, -.419), .083, .005, ivory)
for s, name in [(-1, "Left"), (1, "Right")]:
    x = .134*s
    thigh = Joint(name+"Thigh", (x, .947, 0), hips)
    shin = Joint(name+"Shin", (x, .54, .13), thigh)
    foot = Joint(name+"Foot", (x, .21, -.08), shin)
    thigh.stem(thigh.pivot, shin.pivot, .134, .078, fur, 10)
    thigh.oval((x, .77, .03), (.141, .198, .153), fur)
    for j in range(6):
        a = j * 1.38
        thigh.stem((x+.10*cos(a), .87-.043*j, .06+.105*sin(a)),
                   (x+.154*cos(a), .65-.048*j, .104+.107*sin(a)),
                   .062, .005, [chestnut, tan, curl][j % 3], 5)
    shin.oval(shin.pivot, (.084, .092, .091), curl)
    shin.stem(shin.pivot, foot.pivot, .079, .051, chestnut)
    foot.oval(foot.pivot, (.058, .068, .066), chestnut, 7, 4)
    foot.stem(foot.pivot, (x, .077, .053), .049, .059, fur)
    foot.stem((x, .123, .017), (x, .068, .054), .061, .073, tan)
    for toe in (-1, 1):
        foot.loft([[(x+toe*shift+.039*scale*cos(tau*j/8), h, z+.113*scale*sin(tau*j/8))
                    for j in range(8)] for h, z, shift, scale in
                   [(0, .072, .045, .99), (.027, .072, .046, 1), (.093, .052, .038, .76)]], ink, False)

chest = Joint("Chest", (0, 1, 0), hips)
chest.loft([[(w*cos(tau*j/14), y, d*sin(tau*j/14)) for j in range(14)] for y, w, d in
            [(1, .18, .127), (1.14, .174, .136), (1.36, .262, .165),
             (1.443, .247, .129), (1.488, .124, .103), (1.59, .088, .09)]], skin)
# Belt with a brass buckle, and a book parcel on a leather shoulder sling.
chest.stem((0, 1.042, 0), (0, 1.111, 0), .214, .199, chestnut, 16)
chest.box((0, 1.077, .205), (.096, .077, .018), gold)
chest.box((0, 1.077, .218), (.062, .045, .013), bark)
chest.stem((-.198, 1.45, .083), (.013, 1.296, .16), .039, .036, chestnut)
chest.stem((.013, 1.296, .16), (.18, 1.098, .047), .036, .032, chestnut)
chest.oval((.016, 1.3, .191), (.04, .04, .011), gold, 8, 3)
for j, (x, y, w, h) in enumerate([(0, 1.164, .452, .225), (-.037, 1.348, .328, .143)]):
    chest.box((x, y, -.28), (w, h, .251), tan if j == 0 else "ddaa67")
    chest.box((x, y, -.28), (.023, h+.01, .261), ivory)
    chest.box((x, y, -.28), (w+.009, .023, .262), ivory)
    chest.box((x+.081, y+.028, -.409), (.067, .043, .011), snow)
    chest.box((x+.083, y+.031, -.417), (.039, .012, .008), wine)
for s in [-1, 1]:
    chest.oval((.246*s, 1.422, .004), (.092, .086, .091), skin)
chest.oval((0, 1.521, 0), (.203, .104, .18), wine, 13)
chest.oval((0, 1.543, .016), (.211, .071, .189), red, 13)
chest.oval((-.131, 1.48, .144), (.079, .073, .078), light)
scarf = Joint("Muffler", (-.131, 1.47, .144), chest)
for x, y, color in [(-.122, .979, red), (-.057, 1.148, wine)]:
    scarf.box((x, (1.48+y)/2, .201), (.092, 1.48-y, .038), color)
    scarf.box((x, y+.039, .201), (.093, .017, .041), gold)
    for i in range(4):
        scarf.box((x-.036+i*.024, y-.024, .201), (.014, .062, .024), color)

# A free arm for hailing the miners, and a hand that keeps a tight grip
# on a very inappropriate umbrella. The crook sits below the closed fist.
arm = Joint("Arm", (-.246, 1.422, .004), chest)
forearm = Joint("Forearm", (-.344, 1.146, .04), arm)
arm.stem(arm.pivot, forearm.pivot, .079, .053, skin, 9)
forearm.oval(forearm.pivot, (.06, .059, .058), skin)
forearm.stem(forearm.pivot, (-.373, .905, .126), .06, .042, skin, 9)
forearm.oval((-.38, .855, .14), (.061, .083, .034), skin)
for i in range(4):
    x = -.423 + .028*i
    forearm.stem((x, .828, .14), (x-.015+.01*i, .746+.014*abs(i-2), .173), .017, .011, skin, 6)
forearm.stem((-.342, .888, .153), (-.292, .807, .183), .026, .014, skin)
chest.stem((.246, 1.42, 0), (.35, 1.163, -.003), .082, .059, skin, 9)
chest.oval((.35, 1.163, -.003), (.067, .067, .067), skin)
palm = (.414, 1.259, .238)
chest.stem((.35, 1.163, -.003), palm, .065, .043, skin, 9)
chest.oval(palm, (.067, .079, .056), skin)
for j in range(4):
    chest.oval((.42, 1.214+j*.029, .279), (.046, .019, .026), skin, 6, 3)
chest.oval((.378, 1.289, .268), (.027, .048, .034), blush, 6)
shadepole = Joint("Parasol", palm, chest)
shadepole.stem((.414, 1.132, .238), (.414, 2.493, .238), .016, .012, chestnut, 8)
for i in range(8):
    def hook(j):
        return .479-.065*cos(tau*j/16), 1.136-.065*sin(tau*j/16), .238
    shadepole.stem(hook(i), hook(i+1), .016, .016, gold)
shadepole.oval(hook(8), (.018, .021, .018), gold, 6, 3)
shadepole.stem((.414, 2.419, .238), (.414, 2.523, .238), .035, .006, gold)
shadepole.stem((.414, 1.952, .238), (.414, 2.027, .238), .023, .029, gold)
# Scalloped panels with stitched welts, little brass ferrules and snow.
for n in range(8):
    def panel(t, r):
        a = tau*(n+t)/8
        height = 2.421 - .126*r - .185*r*r + .057*r**3*sin(t*tau/2)
        return (.414+.654*r*cos(a), height, .238+.654*r*sin(a))
    for j in range(4):
        for k in range(4):
            first, last = k/4, (k+1)/4
            v, u = max(.018, j/4), (j+1)/4
            points = [panel(first, v), panel(last, v), panel(last, u), panel(first, u)]
            index = len(shadepole.points)
            shadepole.points.extend(z_up(p, palm) for p in points)
            face = list(range(index, index+4))
            shadepole.face(face, jade if n%2 else peacock, True)
            shadepole.points.extend(z_up(p, palm) for p in points[::-1])
            shadepole.face(list(range(index+4, index+8)), pine)
        shadepole.stem(panel(0, j/4), panel(0, (j+1)/4), .009, .009, pine, 5)
        shadepole.stem(panel(j/4, 1), panel((j+1)/4, 1), .011, .011, gold, 5)
    shadepole.oval(panel(0, 1), (.021, .026, .021), gold, 6, 3)
    shadepole.oval(panel(.46, .29), (.142, .046, .112), snow, 8, 4)
    if n%2:
        shadepole.oval(panel(.58, .52), (.092, .041, .083), snow, 7, 4)

# The eyebrows are deliberately uneven. He has just spotted a familiar face.
head = Joint("Head", (0, 1.583, .009), chest)
head.oval((0, 1.733, .036), (.198, .218, .18), skin, 16, 10)
eyes = Joint("Eyes", (0, 1.736, .215), head)
for s in [-1, 1]:
    x = s*.074
    head.oval((.103*s, 1.692, .176), (.061, .034, .021), blush)
    eyes.oval((x, 1.736, .203), (.049, .042, .019), snow, 12)
    eyes.oval((x*.96, 1.733, .22), (.027, .034, .01), chestnut, 10)
    eyes.oval((x*.94, 1.737, .225), (.021, .028, .009), ink)
    eyes.oval((x*.94-.009, 1.75, .233), (.008, .009, .004), snow, 6, 3)
    brow = 1.788+.008*s
    head.stem((.032*s, brow, .209), (x, brow+.018, .202), .013, .016, bark)
    head.stem((x, brow+.018, .202), (.13*s, brow, .171), .016, .007, bark)
    # Pointed ears with a rosy inset.
    head.stem((.132*s, 1.728, .027), (.35*s, 1.819, .036), .081, .004, skin, 9)
    head.stem((.167*s, 1.738, .075), (.312*s, 1.803, .051), .033, .002, blush)
    head.oval((.155*s, 1.722, .016), (.053, .085, .074), chestnut)
    # Swept horns, ridged at the roots.
    knots = [(.123, 1.882, -.003, .069), (.161, 1.986, .011, .051),
             (.203, 2.058, -.039, .036), (.212, 2.107, -.134, .004)]
    for i in range(3):
        a, b = knots[i:i+2]
        start, end = (Vector((v[0]*s, v[1], v[2])) for v in [a, b])
        head.stem(start, end, a[3], b[3], [tan, "e3b268", ivory][i], 10)
        if i < 2:
            for t in [.18, .61]:
                r = a[3]+t*(b[3]-a[3])+.004
                head.stem(start+(end-start)*t, start+(end-start)*(t+.098), r, r, fur, 10)
    head.stem((0, 1.656, .223), (.067*s, 1.647, .208), .024, .015, chestnut)
    head.stem((.067*s, 1.647, .208), (.088*s, 1.665, .197), .016, .004, chestnut)
    head.stem((0, 1.616, .193), (.046*s, 1.63+.005*s, .188), .009, .005, lip)
head.oval((0, 1.693, .224), (.041, .047, .04), blush, 10)
head.stem((0, 1.601, .155), (.009, 1.506, .215), .058, .006, chestnut, 9)
head.oval((0, 1.792, -.047), (.219, .202, .184), chestnut, 12, 7)
for j in range(20):
    a = j*tau/20
    p = (.173*cos(a), 1.807+.084*sin(a)+.019*cos(a*7), .176*sin(a)-.004)
    head.oval(p, (.069, .072, .064), [curl, chestnut, bark, chestnut][j%4], 7, 4)
for j in range(11):
    a = j*tau/11
    head.oval((.115*cos(a), 1.907+.016*cos(4*a), .099*sin(a)), (.077, .07, .082), [curl, chestnut][j%2], 7, 4)

triangles = sum(part.finish() for part in parts)
OUT.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_vertex_color="ACTIVE",
                          export_yup=True, export_animations=False, export_texcoords=False)
print(OUT.name, triangles, "triangles,", OUT.stat().st_size, "bytes")
