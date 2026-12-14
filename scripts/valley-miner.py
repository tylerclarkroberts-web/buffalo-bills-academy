"""Original Shaft 13 field miner. Rebuild in Blender 4.5 from the repository root:
blender --background --factory-startup --python-exit-code 1 --python scripts/valley-miner.py

Model in millimetres, +Y up, +Z forward. Each J node is one rigid part of
makeMiner's skeleton, already in bind space. Alpha in COLOR_0 selects a dye:
1 = pigment, 1/2 = jacket, 1/4 = skin. RGB includes baked contact shading.
"""

from math import cos, sin, tau, sqrt, copysign
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

OUT = Path(__file__).resolve().parents[1] / "client/src/valley/assets/miner.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
mat = bpy.data.materials.new("Fieldwork")
mat.diffuse_color = (1, 1, 1, 1)
mat.roughness = .69
mat.use_backface_culling = True

coal, rubber, steel, silver = "20212a", "31313a", "596677", "a2b4b5"
honey, gold, lemon, gleam = "c46a19", "f5a822", "ffd252", "fff5c9"
hide, bark, tan, saddle, welt = "442923", "623729", "b96936", "965230", "ecaa58"
navy, denim, washed = "223143", "3b5261", "5e7580"
wine, scarf, vermilion = "832d21", "c64021", "f16f32"
olive, sage, khaki = "445f46", "748959", "acb874"
hair, curl = "382123", "603327"
jacket, seam, skin, cheek = (.96, .96, .96, .5), (.58, .58, .58, .5), (1, 1, 1, .25), (1, .70, .6, .25)


def power(x, p):
    return copysign(abs(x)**p, x)


def pigment(value):
    if isinstance(value, str):
        return tuple(((c / 255 + .055) / 1.055)**2.4 for c in bytes.fromhex(value)) + (1,)
    return value


class Piece:
    def __init__(self, index):
        self.name = f"J{index}"
        self.points, self.faces, self.colors, self.smooth = [], [], [], []

    def loft(self, rings, color, smooth=True):
        rows = []
        for ring in rings:
            row = list(range(len(self.points), len(self.points) + len(ring)))
            rows.append(row)
            self.points.extend((x / 1000, -z / 1000, y / 1000) for x, y, z in ring)
            self.colors.extend([pigment(color)] * len(ring))

        self.faces.append(rows[0])
        self.smooth.append(False)
        for a, b in zip(rows, rows[1:]):
            for j in range(len(a)):
                self.faces.append([a[j-1], b[j-1], b[j], a[j]])
                self.smooth.append(smooth)
        self.faces.append(rows[-1][::-1])
        self.smooth.append(False)

    def profile(self, levels, color, n=12, p=1, smooth=True):
        # Sections are height, centre X and Z, half-width, half-depth.
        unit = [(power(cos(tau*j/n), p), power(sin(tau*j/n), p)) for j in range(n)]
        self.loft([[(x+a*u, y, z+c*v) for u, v in unit] for y, x, z, a, c in levels], color, smooth)

    def oval(self, center, radii, color, n=9, rows=5):
        x, y, z = center
        a, b, c = radii
        levels = [1.48 * (2*i/rows - 1) for i in range(rows + 1)]
        self.profile([(y+b*sin(t), x, z, a*cos(t), c*cos(t)) for t in levels], color, n)

    def block(self, center, size, color, r=0):
        # Chamfered ends with a flat broad face for leather and metalwork.
        x, y, z = center
        a, b, c = (q/2 for q in size)
        r = min(r, a*.85, b*.85, c*.85)
        if not r:
            outline = [(-a, -c), (a, -c), (a, c), (-a, c)]
            self.loft([[(x+u, h, z+v) for u, v in outline] for h in (y-b, y+b)], color, False)
            return
        def ring(h, s):
            w, d = a-s, c-s
            k = r-.75*s
            return [(x+u, h, z+v) for u, v in [
                (-w+k, -d), (w-k, -d), (w, -d+k), (w, d-k),
                (w-k, d), (-w+k, d), (-w, d-k), (-w, -d+k)]]
        self.loft([ring(y-b, r*.8), ring(y-b+r, 0), ring(y+b-r, 0), ring(y+b, r*.8)], color, False)

    def pipe(self, path, radius, color, n=6, smooth=True):
        # Parallel transport prevents the seams from twisting around bends.
        path = list(map(Vector, path))
        frame = None
        rings = []
        for i, point in enumerate(path):
            d = (path[min(len(path)-1, i+1)] - path[max(0, i-1)]).normalized()
            if frame is None:
                frame = Vector((1, 0, 0) if abs(d.x) < .88 else (0, 0, 1))
            v = frame.cross(d).normalized()
            frame = d.cross(v)
            r = radius[i] if isinstance(radius, list) else radius
            rings.append([point + r*(frame*cos(tau*j/n)+v*sin(tau*j/n)) for j in range(n)])
        self.loft(rings, color, smooth)

    def rod(self, a, b, radius, color, n=7):
        self.pipe([a, b], radius, color, n)

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.update()
        assert not mesh.validate(), self.name
        mesh.materials.append(mat)
        for face, smooth in zip(mesh.polygons, self.smooth):
            face.use_smooth = smooth
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        self.mesh = mesh


parts = [Piece(i) for i in range(14)]
pelvis, chest, pack, head = parts[:4]
sides = (-1, 1)

# Denim seat, weatherproof jacket, rolled neckerchief and leather harness.
pelvis.profile([(766, 0, -5, 141, 99), (810, 0, -7, 202, 141),
                (875, 0, -3, 218, 155), (950, 0, 0, 204, 140)], navy, 16, .8)
chest.profile([(864, 0, 0, 198, 160), (919, 0, 0, 217, 173), (961, 0, 2, 221, 178),
               (981, 0, -2, 206, 160), (1008, 0, 0, 232, 187), (1050, 0, -5, 212, 169),
               (1132, 0, 0, 221, 173), (1243, 0, 4, 258, 203), (1313, 0, 0, 259, 190),
               (1370, 0, -3, 218, 151), (1416, 0, 0, 102, 103)], jacket, 20, .79)
chest.profile([(900, 0, 0, 225, 177), (909, 0, 0, 232, 184),
               (965, 0, 0, 230, 184), (970, 0, 0, 217, 173)], hide, 18, .8)
chest.block((0, 934, 187), (92, 62, 26), welt, 7)
chest.block((0, 934, 198), (70, 42, 13), bark)
chest.block((21, 934, 208), (51, 9, 9), gold)
chest.pipe([(0, 972, 153), (0, 1010, 185), (0, 1052, 165), (0, 1130, 170),
            (0, 1242, 205), (0, 1315, 189), (0, 1380, 123)], 10, seam)
for y, z in [(1010, 185), (1110, 173), (1220, 199), (1312, 189)]:
    chest.rod((0, y, z), (0, y, z+15), 11, welt)
for s in sides:
    chest.block((s*94, 942, 179), (34, 83, 19), saddle)
    chest.block((s*210, 902, 80), (82, 131, 125), bark, 14)
    chest.block((s*210, 925, 144), (76, 56, 14), saddle, 6)
    chest.rod((s*211, 911, 145), (s*211, 911, 158), 10, welt)
    strap = [(178, 968, 114), (174, 1010, 137), (161, 1057, 134), (155, 1118, 140),
             (155, 1245, 176), (164, 1328, 143), (181, 1378, 60), (190, 1382, -77),
             (184, 1317, -173), (188, 1120, -193)]
    corners = [(0, 1)]*5 + [(.55, .84), (1, 0), (1, 0), (.7, -.7), (0, -1)]

    def webbing(u, v):
        return [(s*x+u, y+ny*v, z+nz*(v-.43*u*s)) for (x, y, z), (ny, nz) in zip(strap, corners)]

    chest.loft(list(zip(webbing(-33, -13), webbing(33, -13),
                        webbing(33, 13), webbing(-33, 13))), bark)
    for dx in [-28, 28]:
        chest.pipe(webbing(dx, 14), 4, tan, 4)
    chest.block((s*157, 1230, 195), (86, 54, 32), welt, 7)
    chest.block((s*157, 1230, 211), (64, 32, 12), hide)
    chest.block((s*157, 1228, 218), (64, 9, 8), honey)
    for j in range(3):
        chest.rod((s*159, 1148+18*j, 144+j*5), (s*159, 1148+18*j, 169+j*5), 5, gold, 6)
    chest.block((s*92, 1141, 167), (86, 99, 29), seam, 9)
    chest.block((s*92, 1178, 181), (89, 42, 21), jacket, 7)
    chest.rod((s*92, 1174, 184), (s*92, 1174, 198), 8, silver)

chest.profile([(1332, 0, 32, 120, 151), (1351, 0, 14, 198, 193),
               (1393, 0, 18, 215, 196), (1446, 0, 0, 167, 157)], wine, 16)
chest.profile([(1361, 0, 18, 210, 193), (1390, 0, 16, 218, 204),
               (1423, 0, 14, 206, 182), (1454, 0, 0, 146, 143)], scarf, 16)
chest.pipe([(-161, 1397, 111), (-85, 1370, 199), (0, 1348, 209), (102, 1377, 176),
            (165, 1391, 121)], [14, 25, 31, 23, 11], scarf, 8)
chest.oval((-136, 1369, 174), (44, 46, 41), vermilion, 8, 4)
chest.pipe([(-137, 1368, 178), (-135, 1336, 194), (-108, 1287, 222), (-121, 1250, 236)],
           [20, 36, 25, 4], scarf, 5)

# Waxed canvas, brass buckles, external flask and field notebook. The back
# faces the player most of the time, so the stitching here is real geometry.
pack.profile([(855, 0, -259, 169, 58), (873, 0, -270, 210, 91),
              (927, 0, -279, 224, 115), (986, 0, -278, 218, 109),
              (1096, 0, -282, 229, 119), (1182, 0, -269, 231, 109),
              (1260, 0, -273, 203, 92), (1307, 0, -258, 160, 76)], saddle, 20, .52)
pack.profile([(859, 0, -269, 186, 77), (881, 0, -281, 224, 108),
              (920, 0, -279, 227, 119)], hide, 16, .51)
pack.block((0, 1028, -388), (363, 183, 107), tan, 31)
pack.block((0, 1075, -422), (356, 79, 64), saddle, 14)
pack.block((0, 1135, -400), (432, 157, 72), bark, 23)
pack.block((0, 1149, -409), (425, 133, 78), tan, 24)
for s in sides:
    for x in [37, 68, 99]:
        pack.block((s*x, 960, -444), (17, 5, 6), welt)
    pack.pipe([(0, 1102, -447), (98*s, 1102, -448), (174*s, 1102, -443),
               (201*s, 1119, -429), (210*s, 1177, -423)], 5, welt, 5)
    pack.block((s*137, 1083, -452), (46, 258, 20), hide, 7)
    pack.block((s*137, 1147, -462), (31, 172, 8), saddle)
    pack.block((s*137, 1070, -466), (71, 74, 23), honey, 8)
    pack.block((s*137, 1074, -472), (70, 72, 24), welt, 8)
    pack.block((s*137, 1074, -484), (48, 49, 7), hide)
    pack.block((s*137, 1074, -490), (46, 11, 8), gold)
    for j in range(2):
        pack.rod((s*137, 985+j*24, -459), (s*137, 985+j*24, -468), 6, honey, 6)
    pack.block((s*141, 911, -388), (55, 77, 33), bark, 10)
    for y in [1106, 1141]:
        pack.rod((s*180, y, -439), (s*180, y, -452), 7, gold)
    pack.block((s*239, 996, -295), (90, 191, 121), hide, 23)
    pack.block((s*237, 1073, -312), (96, 53, 122), saddle, 11)
    pack.rod((s*235, 1066, -371), (s*235, 1066, -384), 11, welt)
pack.block((243, 1115, -298), (79, 144, 98), olive, 6)
pack.block((243, 1183, -294), (74, 22, 84), gleam, 4)
pack.block((245, 1199, -298), (81, 9, 99), olive)
pack.block((244, 1149, -349), (80, 27, 10), wine)
pack.rod((-242, 1029, -303), (-242, 1158, -303), 51, steel, 12)
pack.rod((-242, 1146, -303), (-242, 1184, -303), [52, 28], silver, 12)
pack.rod((-242, 1181, -303), (-242, 1211, -303), 34, coal, 10)
pack.rod((-242, 1121, -303), (-242, 1132, -303), 53, silver, 12)

# Broad gold numerals on a red, shield-shaped sewn patch. X is reversed
# for legibility from the trailing camera.
pack.block((0, 1084, -452), (175, 144, 24), hide, 10)
pack.block((0, 1084, -464), (166, 136, 16), welt, 7)
pack.block((0, 1084, -473), (151, 120, 10), wine, 4)
pack.block((32, 1084, -483), (18, 88, 8), gleam)
pack.block((49, 1117, -483), (16, 15, 8), gleam)
pack.block((34, 1048, -483), (49, 16, 8), gleam)
for y in [1048, 1084, 1120]:
    pack.block((-28, y, -483), (52, 16, 8), gleam)
pack.block((-48, 1084, -483), (16, 74, 8), gleam)

# A bound roll, showing the spiral of its layers at both ends.
pack.pipe([(-302, 1320, -321), (-279, 1323, -321), (-168, 1313, -317), (0, 1319, -320),
           (168, 1313, -317), (279, 1323, -321), (302, 1320, -321)],
          [95, 111, 95, 109, 95, 111, 95], sage, 18)
for s in sides:
    pack.rod((s*299, 1320, -321), (s*305, 1320, -321), 91, olive, 16)
    spiral = []
    for j in range(28):
        a, r = tau*j/12, 8+j*2.93
        spiral.append((s*308, 1320+r*sin(a), -321+r*cos(a)))
    pack.pipe(spiral, 9, khaki, 5)
    pack.rod((s*146, 1314, -318), (s*190, 1314, -318), 106, hide, 16)
    pack.rod((s*153, 1314, -318), (s*183, 1314, -318), 107, bark, 16)
    pack.pipe([(s*137, 1210, -451), (s*163, 1260, -418), (s*168, 1316, -411)], 21, bark, 7)
    pack.block((s*168, 1330, -425), (52, 43, 12), welt, 4)
    pack.block((s*168, 1330, -432), (30, 21, 8), hide)
    for j in [231, 264]:
        pack.rod((s*j, 1320, -321), (s*(j+9), 1320, -321), 112, khaki, 14)
pack.pipe([(-298, 1365, -404), (-256, 1367, -418), (-166, 1353, -400),
           (0, 1364, -415), (167, 1353, -400), (251, 1367, -418), (298, 1365, -404)], 6, olive, 5)

# Taper the cheeks and jaw below the brow. Leave space for the scarf to
# follow the shoulders independently as the head keeps level on a run.
head.profile([(1408, 0, 73, 73, 89), (1420, 0, 66, 131, 131),
              (1452, 0, 47, 175, 167), (1490, 0, 37, 198, 188),
              (1551, 0, 23, 220, 211), (1612, 0, 18, 226, 212),
              (1675, 0, 10, 220, 214), (1749, 0, 3, 191, 179)], skin, 24, .9)
head.profile([(1450, 0, -108, 86, 63), (1486, 0, -109, 174, 88),
              (1564, 0, -101, 216, 135), (1656, 0, -60, 252, 185),
              (1736, 0, -15, 248, 231), (1820, 0, 9, 163, 167)], hair, 22)
for s in sides:
    head.oval((s*219, 1554, -9), (45, 62, 42), skin, 10)
    head.oval((s*229, 1552, 19), (25, 37, 18), cheek, 8, 4)
    head.pipe([(s*226, 1714, 38), (s*219, 1643, 69), (s*210, 1564, 83)], [61, 43, 18], hair, 8)
    # Bright catchlights framed with a dark upper lid.
    head.oval((s*91, 1583, 213), (31, 42, 18), hair, 10)
    head.oval((s*92, 1588, 223), (21, 32, 11), coal, 8)
    head.oval((s*89-6, 1602, 235), (8, 10, 5), gleam, 7, 4)
    head.pipe([(s*52, 1640, 225), (s*93, 1656, 212), (s*125, 1651, 193),
               (s*151, 1645, 168)], [10, 18, 14, 4], hair, 7)
    head.pipe([(s*103, 1512, 215), (s*137, 1527, 198), (s*161, 1542, 174)],
              [3, 8, 3], cheek, 6)
    for x, y, z in [(114, 1543, 215), (135, 1552, 203), (129, 1533, 207)]:
        head.oval((s*x, y, z), (4, 4, 4), saddle, 5, 3)
head.profile([(1524, 0, 231, 12, 9), (1531, 0, 246, 28, 19),
              (1557, 0, 241, 27, 27), (1603, 0, 227, 12, 10)], cheek, 10)
head.pipe([(-58, 1490, 219), (-31, 1482, 226), (7, 1481, 228),
           (43, 1486, 224), (68, 1498, 218)], [3, 5, 6, 5, 3], hide)
for i in range(10):
    a = tau*(i+.5)/20
    head.pipe([(228*cos(a), 1665, -211*sin(a)-18),
               (211*cos(a), 1574, -213*sin(a)-27),
               (164*cos(a), 1461+22*cos(9*a), -165*sin(a)-31)],
              [46, 46, 10], curl if i % 3 == 0 else hair, 7)

# Riveted hard hat, raised ribs, scuffed wraparound brim and a caged lamp.
head.profile([(1701, 0, -4, 274, 273), (1794, 0, -8, 272, 277),
              (1873, 0, -12, 238, 256), (1923, 0, -16, 183, 212),
              (1951, 0, -16, 104, 147), (1963, 0, -20, 35, 84)], gold, 28)
head.profile([(1717, 0, -6, 277, 285), (1727, 0, -6, 281, 289),
              (1782, 0, -6, 278, 286), (1793, 0, -6, 272, 280)], coal, 26)
head.profile([(1736, 0, -6, 283, 291), (1757, 0, -6, 281, 290)], steel, 26)
for s in (-1, 0, 1):
    head.pipe([(s*119, 1784, -219), (s*123, 1847, -216), (s*123, 1915, -146),
               (s*105, 1943-17*abs(s), -41), (s*110, 1939-20*abs(s), 90),
               (s*123, 1900, 159), (s*132, 1780, 214)], 27 if s else 39, gold, 10)
# The visor sweeps out further at the front than at the nape.
def brim(r, y):
    result = []
    for i in range(32):
        a = tau*i/32
        v = sin(a)
        result.append((r*311*cos(a), y-20*max(v, 0)**3-6*v,
                       r*(305+67*max(v, 0)**2)*v))
    return result

head.loft([brim(.87, 1688), brim(1, 1688), brim(1.007, 1699)], honey)
head.loft([brim(1.007, 1699), brim(1, 1713), brim(.89, 1726)], gold)
head.block((0, 1759, -291), (149, 61, 21), hide, 9)
head.block((0, 1759, -304), (113, 30, 11), lemon)
for s in sides:
    head.rod((s*259, 1751, -42), (s*290, 1751, -42), 26, steel, 10)
    head.rod((s*287, 1751, -42), (s*294, 1751, -42), 13, silver)
    head.pipe([(s*253, 1837, 50), (s*239, 1841, 100), (s*224, 1844, 122)], [4, 7, 2], honey)
    head.pipe([(s*101, 1852, -257), (s*88, 1862, -253), (s*63, 1869, -259)], [2, 6, 2], lemon)
head.pipe([(0, 1812, 218), (0, 1812, 263), (0, 1812, 314), (0, 1812, 332)],
          [78, 93, 93, 82], rubber, 18)
for z, size, color in [(279, 97, steel), (305, 97, steel), (324, 93, silver), (335, 80, hide)]:
    head.rod((0, 1812, z), (0, 1812, z+9), size, color, 18)
head.oval((0, 1812, 343), (75, 75, 29), lemon, 18, 6)
head.oval((0, 1812, 354), (61, 61, 25), gleam, 16, 6)
head.oval((-13, 1833, 374), (23, 23, 9), "ffffff", 9)

for s, i in [(-1, 4), (1, 9)]:
    hip, knee, boot, arm, glove = parts[i:i+5]
    x = s*129
    hip.profile([(422, x, 11, 69, 75), (462, x, 18, 96, 100), (549, x, 11, 102, 108),
                 (572, x, 17, 112, 122), (599, x, 12, 109, 107), (704, x, -4, 117, 124),
                 (806, x, -9, 125, 138), (859, x, 2, 114, 123), (895, x, 0, 74, 67)], denim, 12)
    hip.block((222*s, 674, -6), (63, 159, 139), navy, 19)
    hip.block((232*s, 725, -5), (59, 61, 143), washed, 14)
    hip.rod((259*s, 715, -8), (268*s, 715, -8), 10, silver, 6)
    hip.pipe([(x, 568, -96), (x+s*53, 587, -90), (x+s*89, 595, -55)], [3, 8, 3], navy)
    knee.profile([(232, x, 0, 88, 82), (313, x, -7, 104, 101), (349, x, 0, 103, 117),
                  (377, x, -6, 96, 97), (440, x, 12, 103, 102), (491, x, 16, 97, 99),
                  (537, x, 13, 58, 65)], denim, 12)
    knee.profile([(402, x, 8, 102, 110), (439, x, 9, 108, 114)], navy)
    knee.block((x, 459, 101), (161, 170, 69), rubber, 27)
    knee.block((x, 460, 133), (121, 125, 39), steel, 19)
    for y in (435, 466, 497):
        knee.block((x, y, 152), (77, 9, 7), rubber)

    # Hinged work boots. The sole rides the ankle bone down to y=0.
    x = s*135
    knee.profile([(131, x, 0, 91, 94), (202, x, 0, 98, 100), (242, x, 0, 108, 109),
                  (299, x, 0, 109, 109)], hide)
    knee.profile([(261, x, -2, 116, 118), (267, x, -2, 121, 123),
                  (305, x, -2, 120, 122), (317, x, -2, 108, 112)], bark)
    knee.profile([(267, x, -2, 122, 124), (277, x, -2, 122, 124)], tan)
    knee.block((x, 295, -118), (41, 85, 15), hide)
    boot.profile([(0, x, 53, 103, 161), (13, x, 53, 112, 170), (43, x, 53, 114, 172)],
                 coal, 14, .57, False)
    boot.profile([(40, x, 54, 115, 175), (59, x, 54, 115, 175)], tan, 14, .57)
    boot.profile([(56, x, 56, 111, 169), (103, x, 53, 111, 168),
                  (137, x, 44, 103, 149), (158, x, 23, 100, 129),
                  (217, x, 0, 104, 105), (242, x, 0, 94, 96)], bark, 14, .65)
    boot.profile([(59, x, 159, 102, 65), (91, x, 161, 107, 69),
                  (131, x, 149, 96, 65), (147, x, 136, 69, 48)], hide, 12, .59)
    boot.block((x, 123, -102), (68, 108, 22), saddle, 9)
    for dx in (-35, 35):
        boot.rod((x+dx, 128, -95), (x+dx, 128, -119), 7, welt)
    for j in range(5):
        boot.block((x, 14, -42+49*j), (225, 23, 21), rubber)
    for j in range(3):
        boot.rod((x-43, 159+23*j, 149-17*j), (x+43, 167+23*j, 139-17*j), 7, welt, 6)

    # Raglan sleeves, hi-vis piping, leather gauntlets and curled fingers.
    arm.profile([(1010, s*357, -67, 74, 73), (1085, s*332, -49, 102, 98),
                 (1128, s*322, -29, 116, 114), (1183, s*303, -19, 106, 103),
                 (1222, s*293, -12, 119, 126), (1288, s*273, 0, 131, 132),
                 (1340, s*255, 0, 112, 117), (1379, s*238, 0, 68, 88),
                 (1387, s*221, 0, 43, 58)], jacket, 12)
    arm.profile([(1102, s*327, -36, 116, 120), (1152, s*316, -29, 117, 119)], honey)
    arm.profile([(1113, s*326, -34, 119, 123), (1142, s*318, -30, 120, 122)], lemon)
    arm.profile([(1017, s*357, -65, 96, 98), (1026, s*356, -64, 100, 102),
                 (1072, s*338, -53, 108, 109), (1083, s*333, -49, 105, 108)], seam)
    arm.profile([(1032, s*355, -62, 103, 106), (1045, s*350, -59, 106, 108)], navy)
    arm.pipe([(s*381, 1250, 32), (s*366, 1296, 64), (s*334, 1339, 77),
              (s*269, 1371, 57)], 6, seam)
    glove.oval((s*361, 1029, -64), (84, 85, 90), skin, 10)
    glove.pipe([(s*361, 1030, -66), (s*361, 983, -15), (s*366, 926, 54),
                (s*369, 885, 103)], [79, 85, 74, 56], skin, 12)
    glove.pipe([(s*365, 941, 39), (s*366, 897, 90), (s*366, 861, 125)], [91, 82, 73], bark, 12)
    glove.rod((s*365, 932, 50), (s*366, 922, 62), 94, tan, 12)
    glove.rod((s*365, 906, 81), (s*366, 887, 102), 87, hide, 12)
    glove.block((s*446, 903, 89), (26, 40, 42), gold, 7)
    glove.oval((s*368, 837, 145), (75, 89, 94), tan, 10)
    glove.oval((s*402, 833, 147), (52, 77, 76), saddle, 8, 4)
    for j in range(3):
        z = 122 + j*24
        glove.rod((s*445, 840, z-11), (s*450, 816, z+9), 6, tan)
    for j in range(4):
        z = 84 + j*42
        y = 767 - 11*sin(j*.94)
        glove.pipe([(s*409, 812, z), (s*402, y, z+21), (s*359, y-15, z+34),
                    (s*337, y-3, z+37)], [22, 23, 22, 17], tan, 7)
    glove.pipe([(s*347, 857, 198), (s*318, 816, 227), (s*308, 779, 207)],
               [34, 32, 25], welt, 7)


def shade(parts):
    # Short-range occlusion retains depth around folds, seams and buckles
    # when the game is running without a shadow map.
    verts, faces = [], []
    for part in parts:
        part.finish()
        offset = len(verts)
        faces.extend([[offset+i for i in f] for f in part.faces])
        verts.extend(part.points)
    tree = BVHTree.FromPolygons(verts, faces)
    rays = []
    for i in range(52):
        t = (i+.5)/26 - 1
        r = sqrt(1-t*t)
        rays.append(Vector((r*cos(2.4*i), r*sin(2.4*i), t)))
    for part in parts:
        mesh = part.mesh
        dye = mesh.color_attributes.new("Dye", "FLOAT_COLOR", "POINT")
        for v, (r, g, b, slot) in zip(mesh.vertices, part.colors):
            n = v.normal
            occlusion = 0
            point = v.co + n*.002
            for ray in rays:
                incidence = n.dot(ray)
                if incidence > .1:
                    depth = tree.ray_cast(point, ray, .105)[3]
                    if depth is not None:
                        occlusion += incidence * (1 - depth/.105)
            value = (1 - min(.53, occlusion*.049)) * (.92 + .08*n.z)
            dye.data[v.index].color = (r*value, g*value, b*value, slot)


shade(parts)
OUT.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_vertex_color="ACTIVE",
                          export_yup=True, export_animations=False, export_texcoords=False)
print(OUT.name, sum(len(p.mesh.loop_triangles) for p in parts), "triangles,", OUT.stat().st_size, "bytes")
