"""Rebuild the Shaft 13 close-ups with Blender 4.5 from the repository root.
blender --background --factory-startup --python-exit-code 1 --python scripts/valley-dinosaur-heads.py

Profiles are drawn in local millimetres, +Y up, +Z forward. Both pieces use
the SAME origin, so the game's existing jaw joint can articulate a whole
bite, including teeth, gums and tongue. Export in makeDinosaur bind space.
"""
from math import cos, sin, tau, sqrt, pi
from pathlib import Path
from random import Random

import bpy
import bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree

OUT = Path(__file__).resolve().parents[1] / 'client/src/valley/assets/dinosaur-heads.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
mat = bpy.data.materials.new('Hide')
mat.diffuse_color = (1, 1, 1, 1)
mat.roughness = .68
mat.use_backface_culling = True
sides = (-1, 1)
shadow, bone, ivory = '1e1723', 'c59664', 'fff1c6'
palate, throat, gum = '802c3e', '35162a', 'c56561'
beak, edge = '3a302b', '9c7c58'


def rgb(c):
    if isinstance(c, str):
        return Vector([((v / 255 + .055) / 1.055) ** 2.4 for v in bytes.fromhex(c)])
    return c


def blend(a, b, t):
    return rgb(a).lerp(rgb(b), max(0, min(1, t)))


class Bone:
    def __init__(self, name, bind):
        self.name = name
        self.bind = bind
        self.points, self.faces, self.paint = [], [], []

    def skin(self, rings):
        """Join closed cross sections, with a linear RGB dye at each vertex."""
        y0, z0, scale = self.bind
        previous = None
        for ring in rings:
            row = []
            for (x, y, z), color in ring:
                row.append(len(self.points))
                self.points.append((x*scale / 1000, -z0-z*scale / 1000, y0+y*scale / 1000))
                self.paint.append(rgb(color))
            if previous is None:
                self.faces.append(row[::-1])
            else:
                assert len(row) == len(previous)
                for i in range(len(row)):
                    self.faces.append((previous[i-1], previous[i], row[i], row[i-1]))
            previous = row
        self.faces.append(previous)

    def sweep(self, path, n=10, flatten=1):
        """Transport an elliptical section around a bony curve or fold."""
        p = [Vector(c[:3]) for c in path]
        u = None
        rings = []
        for i, (x, y, z, r, dye) in enumerate(path):
            d = (p[min(i+1, len(p)-1)] - p[max(i-1, 0)]).normalized()
            if u is None:
                u = Vector((1, 0, 0) if abs(d.x) < .9 else (0, 0, 1))
            v = d.cross(u).normalized()
            u = v.cross(d)
            ring = []
            for j in range(n):
                a = tau*j/n
                ridge = 1 + .05*cos(5*a)
                ring.append((p[i]+r*(u*cos(a)+v*sin(a)*flatten), rgb(dye)*ridge))
            rings.append(ring)
        self.skin(rings)

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces)
        assert not mesh.validate(), self.name
        # Sculpted profiles include mirrored features and concave sections.
        bm = bmesh.new()
        bm.from_mesh(mesh)
        assert all(e.is_manifold for e in bm.edges), self.name
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        for face in mesh.polygons:
            face.use_smooth = True
        mesh.materials.append(mat)
        bpy.context.collection.objects.link(bpy.data.objects.new(self.name, mesh))
        self.mesh = mesh


def bake(parts):
    """Short-range contact shade, so lids and tooth sockets read without shadows."""
    points, faces = [], []
    for part in parts:
        part.finish()
        faces.extend([[i+len(points) for i in f] for f in part.faces])
        points.extend(part.points)
    tree = BVHTree.FromPolygons(points, faces)
    rays = []
    for i in range(40):
        z = (i+.5)/20 - 1
        r = sqrt(1-z*z)
        rays.append(Vector((r*cos(2.4*i), r*sin(2.4*i), z)))
    for part in parts:
        dye = part.mesh.color_attributes.new('Hide', 'FLOAT_COLOR', 'POINT')
        for v, color in zip(part.mesh.vertices, part.paint):
            n = v.normal
            start = v.co + .001*n
            shade = 0
            for ray in rays:
                incidence = n.dot(ray)
                if incidence > .08:
                    depth = tree.ray_cast(start, ray, .085)[3]
                    if depth is not None:
                        shade += incidence*(1-depth/.085)
            light = (.96 + .04*n.z)*(1-min(.53, shade*.069))
            dye.data[v.index].color = (*(color*light), 1)


# An asymmetric section: flat palate and rolled lip below, vaulted skull
# above. Invert this section to shape the chin beneath a level gum line.
contour = [(0, .042), (.4, .035), (.62, .014), (.74, 0), (.84, .004),
           (.92, .025), (.975, .077), (.99, .15), (1, .26), (1, .39),
           (.99, .52), (.965, .64), (.91, .75), (.83, .845), (.71, .92),
           (.55, .97), (.38, .995), (.2, 1), (0, 1)]


def profile(part, sections, colors, bill=None, compact=False):
    """Stations along the muzzle: z, half-width, gum height, crown (or chin)."""
    back, flank, belly, band = colors
    lower = sections[0][3] < sections[0][2]
    # Turn the skin over the tip of the snout and under the lip. The
    # final cap is tiny so an end-on view never shows a flat cut surface.
    tip, w, base, crown = sections[-1]
    middle = (base+crown)*.5
    sections = sections + [(tip+.19*w, w*.18, middle+.34*(base-middle), middle+.34*(crown-middle))]
    rings = []
    curve = contour[::2] if compact else contour
    for i, current in enumerate(sections):
        stations = [current]
        if i+1 < len(sections):
            a, b, c, d = [sections[max(0, min(k, len(sections)-1))] for k in range(i-1, i+3)]
            stations.append([(9*(v+w)-u-x)/16 for u, v, w, x in zip(a, b, c, d)])
        for z, width, base, crown in stations:
            row = []
            for j, (w, h) in enumerate(curve):
                if compact:
                    j *= 2
                dye = blend(flank, belly if lower else back, h*1.65-.26)
                mark = cos(z*.016 + 4*h + .25*sin(h*13))
                if not lower:
                    dye = blend(dye, band, (mark-.25)*min(1, h*1.7)*.84)
                if j <= 4:
                    inner = blend(throat, gum if lower else palate, w+.0003*z)
                    dye = blend(dye, inner, (tip-z)/45)
                elif j == 5:
                    dye = blend(dye, belly, min(.35, max(0, (tip-z)/75)))
                if bill and z > bill and (j >= 4 or z >= tip):
                    dye = blend(dye, blend(beak, edge, .6 if j == 5 else .12*h), (z-bill)/70)
                ripple = sin(.043*z+7*h)*cos(z*.079-27*h)
                x = width*w*(1 + .012*ripple)
                y = base+(crown-base)*h
                row.append(((x, y, z), dye*(1+.123*ripple)))
            rings.append(row + [((-x, y, z), c) for (x, y, z), c in row[-2:0:-1]])
    part.skin(rings)


class Patch:
    """A relief worked from outside to inside on a sloping plane of the face."""
    def __init__(self, part, center, normal):
        self.part = part
        self.c = Vector(center)
        self.n = Vector(normal).normalized()
        self.fwd = self.n.cross(Vector((0, 1, 0))).normalized()
        if self.fwd.z < 0:
            self.fwd.negate()
        self.up = self.fwd.cross(self.n).normalized()
        if self.up.y < 0:
            self.up.negate()

    def point(self, z, y, depth):
        return self.c+self.fwd*z+self.up*y+self.n*depth

    def relief(self, layers, n=12, tilt=0, offset=(0, 0), iris=False):
        rings = []
        for width, height, depth, dye in layers:
            row = []
            for j in range(n):
                a = tau*j/n
                z, y = cos(a)*width, sin(a)*height
                p = self.point(z+offset[0], y+tilt*z+offset[1], depth)
                light = 1-.27*sin(a)+.23*cos(13*a) if iris else 1+.065*sin(a)
                row.append((p, rgb(dye)*light))
            rings.append(row)
        self.part.skin(rings)


def eyes(skull, center, angle, colors, size=1, rex=False):
    back, flank, light, band = colors
    x, y, z = center
    tilt = -.255 if rex else -.07
    for s in sides:
        patch = Patch(skull, (s*x, y, z), (s, .05, angle))
        def relief(layers, offset=(0, 0), n=20, iris=False):
            patch.relief([(a*size, b*size, d*size, c) for a, b, d, c in layers],
                         n, tilt, [v*size for v in offset], iris)
        # Upper and lower lids fold over a dark socket. The iris sits a
        # little forward of centre with a radial amber fibre pattern.
        relief([(216, 172, -96, flank), (209, 154, -6, back), (181, 132, 31, flank),
                (166, 116, 51, blend(flank, light, .36)), (148, 99, 44, shadow),
                (127, 86, 35, shadow), (86, 70, 58, shadow), (17, 13, 64, shadow)])
        relief([(98, 90, 30, shadow), (88, 82, 53, '191321'), (79, 76, 65, '7b3223'),
                (70, 69, 77, 'ff842d' if rex else 'e8942f'), (49, 57, 83, 'ffd764'),
                (32 if rex else 46, 52, 87, '150f19'), (24 if rex else 41, 48, 89, '090917'),
                (8, 9, 93, '141523')], (19, 0), 28, True)
        relief([(21, 17, 85, 'b3dfea'), (17, 14, 95, 'fffdef'),
                (8, 6, 98, 'ffffff')], (46, 35), 10)
        relief([(8, 6, 84, '8db8d7'), (5, 4, 94, ivory)], (-12, -25), 8)
        brow = [(-324, 14, -147, 19), (-259, 48, -69, 56), (-178, 110, -21, 78), (-71, 152, 7, 88),
                (50, 137, 10, 76), (163, 76, 8, 54), (232, 16, -62, 13)]
        skull.sweep([(*patch.point(a*size, (b+tilt*a)*size, d*size),
                      r*size, blend(back, flank, .15+j*.12)) for j, (a, b, d, r) in enumerate(brow)], 12)
        for k in range(6):
            a = .15*pi + .14*pi*k
            p = patch.point(174*cos(a)*size, (138*sin(a)+tilt*174*cos(a))*size, 65*size)
            scute(skull, p, patch.n, 35*size, 22*size, blend(flank, light, .26))


def nostrils(skull, center, normal, colors, size=1):
    x, y, z = center
    back, flank, light, _ = colors
    for s in sides:
        patch = Patch(skull, (x*s, y, z), (normal[0]*s, *normal[1:]))
        layers = [(148, 94, -72, back), (139, 90, -7, flank),
                  (119, 79, 29, blend(flank, light, .25)), (91, 57, 44, back),
                  (82, 49, 41, shadow), (63, 33, 32, '100e18'), (21, 8, 31, '090712')]
        patch.relief([(a*size, b*size, c*size, d) for a, b, c, d in layers], 16, -.25)


def scute(part, center, normal, a, b, dye):
    Patch(part, center, normal).relief([(a, b, -b*1.49, rgb(dye)*.61),
                                        (a, b, 0, dye), (.54*a, .57*b, b*.47, rgb(dye)*1.27)], 6, .13)


def sample(sections, z):
    k = next(j for j in range(1, len(sections)) if sections[j][0] >= z)
    a, b = sections[k-1:k+1]
    width, base, crown = [u+(v-u)*(z-a[0])/(b[0]-a[0]) for u, v in zip(a[1:], b[1:])]
    return width, base, crown, (a[1]-b[1])/(b[0]-a[0])


def scales(part, sections, colors, start, end, count, seed):
    """Scatter irregular rows of overlapping scales along the actual cheek."""
    back, flank, belly, _ = colors
    rand = Random(seed)
    for i in range(count):
        z = start + (end-start)*(i+rand.uniform(-.1, .1))/count
        x, y0, y1, slope = sample(sections, z)
        for j in range(3):
            h = .15+j*.113 + rand.uniform(-.035, .035)
            r = rand.uniform(.48, .93)*(end-start)/count/2
            dye = blend(flank, belly if (j == 0 and i%4 == 0) else back, rand.uniform(.11, .56))
            for s in sides:
                scute(part, (s*x*(.991 if j == 0 else 1.008), y0+(y1-y0)*h, z+j*11),
                      (s, 0, slope), r, .71*r, dye)


def tyrannosaurus(skull, jaw, colors=('482f30', '9f5337', 'e4ac6f', '211f2b')):
    back, flank, belly, band = colors
    upper = [(-400, 181, -190, 260), (-300, 422, -344, 495), (-95, 532, -392, 579),
             (105, 595, -342, 616), (280, 621, -298, 645), (406, 593, -221, 636),
             (540, 549, -132, 595), (679, 497, -105, 552), (838, 451, -106, 511),
             (995, 416, -136, 485), (1172, 401, -170, 479), (1331, 407, -175, 500),
             (1464, 408, -149, 507), (1597, 381, -142, 467), (1699, 318, -171, 390),
             (1762, 233, -187, 295), (1802, 140, -174, 180), (1819, 53, -142, 71)]
    lower = [(-78, 170, -130, -311), (60, 341, -110, -427), (210, 467, -81, -477),
             (364, 483, -44, -526), (545, 444, -55, -524), (735, 364, -85, -447),
             (935, 318, -120, -389), (1138, 286, -163, -384), (1310, 280, -158, -410),
             (1461, 291, -142, -454), (1587, 273, -128, -441), (1672, 194, -131, -389),
             (1715, 104, -163, -308), (1722, 34, -188, -250)]
    profile(skull, upper, colors)
    profile(jaw, lower, colors)
    eyes(skull, (531, 290, 559), .46, colors, .97, True)
    nostrils(skull, (364, 207, 1610), (1, .21, .58), colors)
    scales(skull, upper, colors, 133, 337, 3, 43)
    scales(skull, upper, colors, 746, 1640, 14, 162)
    scales(jaw, lower, colors, 580, 1605, 13, 56)
    for s in sides:
        # Pronounced cheek arch, temple hornlets and paired nasal keels.
        skull.sweep([(s*417, -242, 14, 62, flank), (s*519, -169, 128, 91, back),
                     (s*543, -132, 224, 126, back),
                     (s*570, -22, 337, 107, back), (s*531, 24, 494, 87, flank),
                     (s*499, 48, 645, 62, flank), (s*439, 113, 815, 19, back)])
        skull.sweep([(s*354, 473, 48, 97, back), (s*427, 551, 241, 120, back),
                     (s*442, 607, 373, 82, flank), (s*450, 669, 424, 52, 'ad633b'),
                     (s*462, 721, 406, 9, bone)])
        skull.sweep([(s*399, 475, 378, 121, band), (s*362, 542, 521, 130, back),
                     (s*303, 509, 680, 98, back), (s*255, 470, 891, 63, flank),
                     (s*216, 451, 1062, 58, back), (s*164, 474, 1252, 46, back),
                     (s*119, 466, 1512, 24, back)], 12)
        for i in range(9):
            z = 728+89*i
            x = 282-20*i
            y = 495+35*cos(i*.68)
            scute(skull, (x*s, y, z), (.4*s, 1, .2), 49, 44, blend(back, flank, .48+.42*sin(i)))
        # Two interlocking arcs of recurved teeth. The last small incisors
        # sweep around the end of the snout instead of stopping at the sides.
        for part, arc, up in [
            (skull, [(417, -109, 613), (396, -105, 712), (369, -107, 813),
                     (354, -119, 918), (343, -146, 1036), (334, -165, 1159),
                     (338, -175, 1284), (341, -161, 1400), (335, -147, 1514),
                     (307, -142, 1614), (247, -168, 1681), (169, -178, 1727),
                     (99, -179, 1750), (32, -181, 1761)], -1),
            (jaw, [(342, -75, 596), (307, -84, 700), (288, -95, 805),
                   (266, -114, 910), (242, -142, 1015), (228, -161, 1120),
                   (222, -163, 1226), (222, -153, 1332), (231, -140, 1434),
                   (227, -129, 1538), (183, -130, 1620), (123, -132, 1651),
                   (66, -140, 1676), (19, -146, 1681)], 1)
        ]:
            part.sweep([(s*x, y-up*14, z, 37 if i < 11 else 25, gum)
                        for i, (x, y, z) in enumerate(arc)], 8)
            for i, (x, y, z) in enumerate(arc):
                f = (.76 if up == 1 else 1) * (1 if i <= 8 else .93-.063*(i-8))
                length = f*(139 + 46*sin(.27*i) + 41*sin(1.7*i)**2)
                radius = f*(45+9*sin(.4*i))
                part.sweep([(s*x, y-39*up, z, radius*.83, '8c5038'),
                            (s*x, y+6*up, z, radius, bone),
                            (s*x*.996, y+length*up*.24, z+7, radius*.94, 'f6d9a0'),
                            (s*x*.97, y+length*up*.59, z+2, radius*.71, ivory),
                            (s*x*.93, y+length*up*.88, z-17*f, radius*.32, ivory),
                            (s*x*.90, y+length*up, z-32*f, 3, 'fff9df')], 8)
        # Faint scales along the temporal fan and on the nose bridge.
        for i in range(6):
            z = -128+78*i
            x = 520+42*i-4.3*i*i
            for j in range(2):
                scute(skull, (s*(x-j*19), 179+72*j+20*sin(i*1.3), z-21*j), (s, .15, -.18),
                      41-j*9, 32-j*9, blend(back, flank, .4+.28*cos(i)))
            z = 844+110*i
            x = 419-26*i+3.9*i*i
            scute(skull, (s*x, 294+28*sin(i), z), (s, .27, .05),
                  53, 34, blend(back, flank, .65))
    # Fluted roof, soft tongue with central groove and recessed throat.
    for j in range(7):
        z = 759+j*124
        y = -104 - 56*sin(j*.32)**2
        skull.sweep([(-244, y+19, z, 7, throat), (-133, y+2, z+46, 18, palate),
                     (0, y-2, z+77, 22, gum), (133, y+2, z+46, 18, palate),
                     (244, y+19, z, 7, throat)], 8)
    tongue = []
    for z, w, y, depth in [(260, 139, -83, 58), (425, 302, -81, 142),
                           (613, 286, -89, 144), (805, 253, -116, 114),
                           (1018, 194, -141, 106), (1250, 170, -159, 96),
                           (1391, 172, -155, 84), (1502, 160, -145, 72),
                           (1555, 118, -134, 57), (1576, 55, -123, 32)]:
        row = []
        for i in range(24):
            a = i*tau/24
            h = sin(a) - .29*max(0, sin(a))**54
            row.append(((w*cos(a), y+depth*h, z), blend(throat, 'dd7770', z*.00054+h*.37-.15)))
        tongue.append(row)
    jaw.skin(tongue)


def triceratops(skull, jaw):
    colors = ('286460', '53907d', 'e0ba71', '24464a')
    back, flank, light, band = colors
    upper = [(-330, 230, -224, 211), (-169, 511, -343, 478), (38, 685, -405, 593),
             (280, 691, -390, 575), (456, 636, -257, 479), (620, 563, -221, 415),
             (784, 456, -235, 347), (936, 383, -304, 251), (1146, 342, -399, 121),
             (1298, 325, -496, 11), (1419, 317, -548, -38), (1562, 288, -572, -130),
             (1717, 211, -648, -237), (1800, 129, -732, -399), (1821, 44, -805, -682)]
    lower = [(-151, 248, -162, -393), (49, 495, -127, -491), (264, 537, -113, -563),
             (438, 510, -154, -592), (654, 443, -207, -595), (827, 369, -260, -623),
             (1117, 267, -376, -677), (1371, 252, -499, -744), (1502, 244, -546, -793),
             (1632, 188, -560, -727), (1725, 66, -546, -646)]
    profile(skull, upper, colors, 1380)
    profile(jaw, lower, colors, 1290)
    eyes(skull, (585, 143, 502), .48, colors, 1.03)
    nostrils(skull, (317, -213, 1286), (1, .27, .13), colors, .94)
    scales(skull, upper, colors, 698, 1223, 8, 21)
    scales(jaw, lower, colors, 219, 1097, 12, 11)

    # A single continuous double-lobed frill, scalloped with a high rolled
    # edge. Paint two nested false eyes into the fan itself.
    rings = []
    for r, depth, dye in [(.16, -205, band), (.52, -178, back), (.87, -166, band),
                          (.98, -101, back), (1, -26, back), (.982, 26, flank),
                          (.932, 57, light), (.88, 62, band)] + [
                              (.85-.035*i, 41-50*(i/20), 'b44e37') for i in range(23)]:
        row = []
        for j in range(96):
            a = j*tau/96
            x = 1390*sin(a)
            y = 1030*cos(a)
            f = r*(1 - max(0, cos(a))**24*.19 + .024*cos(18*a))
            x, y = x*f, y*f
            z = -51-y*.36 + depth + abs(x)*.125
            c = dye
            if dye == 'b44e37':
                d = sqrt(((abs(x)-693)/418)**2 + ((y-349)/403)**2)
                c = blend(dye, 'ec9138', .2+.19*cos(18*a))
                for threshold, color in [(1, 'e9a440'), (.81, band), (.65, shadow), (.39, light), (.26, ivory)]:
                    c = blend(c, color, 10*(threshold-d))
                z += 73*max(0, 1-d)
            row.append(((x, y+524, z), c))
        rings.append(row)
    skull.skin(rings)
    for s in sides:
        for i in range(7):
            a = .24+i*.327
            x, y = 1310*sin(a)*s, 980*cos(a)*(1-max(0, cos(a))**24*.19)
            z = -108-y*.36 + abs(x)*.125
            skull.sweep([(x*.923, 524+.92*y, z+28, 124, back),
                         (x*.987, 524+.986*y, z, 131, bone),
                         (x*1.072, 524+1.08*y, z-47, 76, 'ebcf93'),
                         (x*1.124, 524+1.17*y, z-117, 12, ivory)])
        # Thick ridged horn bases taper into swept ivory points.
        brow = [(s*329, 256, 370, 225, back), (s*379, 433, 594, 234, flank),
                (s*393, 493, 690, 224, back)]
        for i in range(6):
            x, y, z = s*(400+18*i), 513+41*i, 722+61*i
            brow.extend([(x, y, z, 203-i*8, '997148'), (x+s*8, y+20, z+23, 211-i*8, bone)])
        brow.extend([(s*545, 806, 1210, 138, 'dfb576'), (s*602, 936, 1501, 98, 'f5d795'),
                     (s*631, 1011, 1779, 55, ivory), (s*625, 1102, 2027, 7, 'fff8da')])
        skull.sweep(brow, 14)
        skull.sweep([(s*522, -102, 481, 181, back), (s*670, -146, 411, 169, flank),
                     (s*767, -207, 368, 124, bone), (s*876, -289, 298, 70, 'efce91'),
                     (s*981, -379, 178, 6, ivory)])
    skull.sweep([(0, -192, 1322, 166, back), (0, -47, 1403, 189, flank),
                 (0, 33, 1466, 147, bone), (0, 167, 1580, 98, 'edcb84'),
                 (0, 259, 1670, 53, ivory), (0, 362, 1718, 6, ivory)], 14)


def brachiosaurus(skull, jaw, colors=('154b5c', '488f8b', 'f3ce81', 'e8a347')):
    back, flank, light, band = colors
    upper = [(-361, 163, -213, 131), (-245, 328, -302, 306), (-39, 437, -342, 462),
             (117, 479, -298, 541), (297, 464, -212, 594), (471, 430, -144, 648),
             (619, 394, -111, 724), (749, 353, -113, 741), (871, 326, -161, 645),
             (963, 323, -192, 440), (1104, 365, -204, 257), (1248, 339, -227, 203),
             (1321, 228, -233, 134), (1350, 97, -203, 8)]
    lower = [(-90, 202, -186, -332), (113, 374, -156, -437), (370, 389, -106, -490),
             (625, 317, -106, -451), (867, 251, -158, -379), (1031, 265, -191, -384),
             (1196, 291, -222, -448), (1277, 221, -241, -416), (1319, 76, -250, -359)]
    profile(skull, upper, colors)
    profile(jaw, lower, colors)
    eyes(skull, (442, 176, 421), .24, colors, .96)
    nostrils(skull, (328, 182, 1042), (1, .26, .11), colors, .84)
    scales(skull, upper, colors, 604, 1219, 9, 35)
    scales(jaw, lower, colors, 284, 1159, 11, 56)
    for s in sides:
        # Gold-rimmed nasal arch of the high, vaulted face.
        skull.sweep([(s*233, 417, 175, 69, back), (s*225, 531, 347, 86, back),
                     (s*201, 658, 556, 73, band), (s*179, 705, 718, 67, light),
                     (s*151, 682, 825, 56, band), (s*133, 453, 921, 24, back)], 12)
        for i in range(6):
            scute(skull, (s*(377-14*i), 279+i*44, 648+i*27), (s, .4, .13),
                  40, 33, blend(flank, light, .86-i*.095))
        for i in range(6):
            z = 918+i*55
            skull.sweep([(s*252, -107, z, 22, bone), (s*245, -207, z, 25, ivory),
                         (s*235, -266, z, 16, 'fae1b0')], 7)


def parasaurolophus(skull, jaw):
    colors = ('8a3625', 'ce7837', 'f3d990', '572438')
    back, flank, light, band = colors
    upper = [(-372, 125, -122, 145), (-213, 274, -239, 399), (35, 353, -297, 539),
             (224, 386, -257, 612), (411, 363, -188, 593), (625, 313, -153, 514),
             (796, 275, -158, 378), (953, 243, -211, 262), (1156, 225, -283, 138),
             (1316, 294, -334, 35), (1446, 382, -371, -119), (1588, 414, -402, -217),
             (1711, 381, -424, -246), (1810, 276, -442, -283), (1854, 96, -446, -345)]
    lower = [(-102, 147, -121, -246), (68, 285, -123, -376), (287, 317, -120, -420),
             (507, 281, -137, -410), (807, 213, -171, -422), (1050, 166, -229, -461),
             (1264, 199, -301, -531), (1432, 289, -352, -596), (1580, 359, -398, -612),
             (1731, 309, -417, -579), (1812, 108, -446, -538)]
    profile(skull, upper, colors, 1343)
    profile(jaw, lower, colors, 1306)
    eyes(skull, (349, 196, 439), .26, colors, .91)
    nostrils(skull, (223, -66, 1135), (1, .17, .14), colors, .77)
    scales(skull, upper, colors, 676, 1257, 8, 18)
    scales(jaw, lower, colors, 294, 1197, 12, 25)
    # Continuous recurved trumpet crest. Countershade the underside and
    # carry the facial stripe all the way to the rounded flame-coloured tip.
    crest = [(-1628, 722, 33, 38), (-1604, 743, 87, 107), (-1511, 782, 121, 162),
             (-1330, 811, 139, 186), (-1066, 854, 155, 212), (-795, 865, 189, 219),
             (-527, 833, 203, 224), (-246, 734, 226, 254), (-12, 613, 253, 292),
             (175, 498, 279, 268), (358, 406, 259, 222), (527, 303, 205, 153)]
    rings = []
    for z, y, w, h in crest:
        row = []
        for i in range(24):
            a = i*tau/24
            t = sin(a)
            c = blend(band, 'da491f', (t+.45)*1.5)
            if t > .67:
                c = blend('ef8526', light, (t-.67)*4)
            c = blend(c, 'ffab29', (-z-1320)/280)
            row.append(((w*cos(a), y+h*t, z), c))
        rings.append(row)
    skull.skin(rings)
    for s in sides:
        skull.sweep([(s*w*.966, y+.18*h, z, 22 if z < -1400 else 36,
                      blend(light, flank, (z+1400)/1750)) for z, y, w, h in crest[1:]], 9)


def brontosaurus(skull, jaw):
    colors = ('244157', '548593', 'e3c990', '183244')
    back, flank, light, band = colors
    # Squared browsing muzzle, broad under the nose. Keep the forehead
    # sloping to distinguish this giant from the high-domed Brachiosaurus.
    upper = [(-420, 219, -207, 141), (-303, 396, -349, 369), (-119, 489, -372, 506),
             (104, 505, -330, 578), (324, 493, -203, 594), (528, 443, -136, 567),
             (701, 393, -133, 516), (846, 361, -147, 402), (972, 342, -202, 255),
             (1131, 359, -291, 128), (1269, 402, -372, 32), (1412, 385, -441, -46),
             (1490, 313, -459, -102), (1532, 196, -443, -166), (1551, 69, -398, -231)]
    lower = [(-82, 212, -187, -327), (119, 408, -162, -488), (331, 430, -116, -525),
             (552, 364, -131, -447), (783, 284, -140, -392), (967, 260, -203, -431),
             (1137, 280, -314, -502), (1308, 339, -391, -595), (1400, 325, -444, -655),
             (1474, 222, -464, -637), (1504, 101, -486, -608)]
    profile(skull, upper, colors)
    profile(jaw, lower, colors)
    eyes(skull, (461, 207, 450), .28, colors, .95)
    nostrils(skull, (347, 18, 1087), (1, .34, -.07), colors, 1.03)
    scales(skull, upper, colors, 693, 1432, 9, 82)
    scales(jaw, lower, colors, 312, 1347, 11, 69)
    for s in sides:
        # Pale broken bands around the cheek and a line of broad scutes
        # running over the crown to meet the stripes on the nape.
        skull.sweep([(s*441, 23, -79, 21, back), (s*491, -65, 109, 37, light),
                     (s*485, -66, 276, 40, light), (s*461, -24, 424, 22, flank),
                     (s*420, 18, 556, 11, back)], 8)
        skull.sweep([(s*342, 394, -97, 42, band), (s*364, 497, 129, 76, back),
                     (s*336, 523, 346, 68, flank), (s*295, 496, 551, 41, light),
                     (s*233, 438, 732, 21, back)])
        for i in range(7):
            a = .56*i
            x, y, z = 414-13*i, 354+41*sin(a*1.23), 606+58*i
            scute(skull, (s*x, y-45*i, z), (s, .43, .17), 42, 30,
                  blend(light, flank, .35+.25*sin(a)))
        for i in range(6):
            z = 1150+54*i
            skull.sweep([(s*287, -255-22*i, z, 22, bone), (s*289, -315-20*i, z, 25, ivory),
                         (s*267, -363-18*i, z, 15, 'f0d9aa')], 6)
    for i in range(5):
        scute(skull, (0, 583-9*i, 235+103*i), (.05, 1, .1), 68, 87,
              blend(back, light, .13+.08*i))


def teeth(part, arc, up, hooked=False):
    """Interlocking conical and recurved teeth with a shared gum ridge."""
    for s in sides:
        part.sweep([(s*x, y-up*11, z, 21, gum) for x, y, z, length in arc], 6)
        for x, y, z, length in arc:
            r = min(36, length*.21+5)
            curve = .24 if hooked else .05
            part.sweep([(s*x, y-16*up, z, r, '945745'),
                        (s*x, y+13*up, z, r*.97, bone),
                        (s*x*.98, y+up*.58*length, z+6, r*.66, ivory),
                        (s*x*.91, y+up*length, z-curve*length, 2, 'fffaec')],
                       6 if hooked else 8)


def velociraptor(skull, jaw, colors=('203947', '487886', 'e6b265', '2b2226')):
    back, flank, light, band = colors
    # A narrow, upturned bill with an abrupt step behind the eyes. The
    # pack shares the same shape and uses fewer sections than giants.
    upper = [(-392, 167, -99, 161), (-234, 349, -264, 346), (17, 448, -301, 496),
             (222, 445, -252, 533), (403, 405, -164, 502), (552, 319, -117, 411),
             (729, 265, -131, 293), (908, 225, -151, 226), (1123, 196, -160, 171),
             (1304, 199, -148, 149), (1510, 192, -99, 159), (1626, 141, -65, 114),
             (1665, 61, -40, 71)]
    lower = [(-84, 207, -83, -268), (118, 373, -78, -398), (321, 340, -67, -398),
             (551, 254, -97, -314), (773, 185, -134, -321), (988, 164, -161, -329),
             (1172, 145, -147, -303), (1352, 136, -124, -267), (1514, 149, -88, -225),
             (1583, 110, -77, -179), (1615, 64, -56, -143)]
    profile(skull, upper, colors, compact=True)
    profile(jaw, lower, colors, compact=True)
    eyes(skull, (391, 189, 418), .61, colors, 1.14, True)
    nostrils(skull, (183, 56, 1337), (1, .25, .05), colors, .77)
    teeth(skull, [(191, -128, 729, 97), (172, -143, 825, 124), (166, -152, 931, 115),
                  (148, -157, 1038, 106), (146, -158, 1144, 128), (149, -152, 1259, 118),
                  (147, -137, 1361, 136), (140, -106, 1469, 115), (121, -90, 1559, 107),
                  (71, -71, 1617, 87), (24, -68, 1626, 75)], -1, True)
    teeth(jaw, [(145, -133, 770, 72), (130, -143, 872, 76), (119, -153, 978, 88),
                (108, -151, 1083, 75), (109, -146, 1194, 85), (105, -135, 1306, 78),
                (107, -112, 1418, 86), (104, -88, 1525, 76), (49, -80, 1564, 62)], 1, True)
    jaw.sweep([(0, -132, 309, 119, throat), (0, -124, 560, 157, palate),
               (0, -154, 882, 120, 'c3665a'), (0, -154, 1174, 85, gum),
               (0, -120, 1401, 39, 'dd7770')], 9, .48)

    # Individual tapered hackles sweep back from the eyes and overlap the
    # throat plumage. Painted tips make the face readable against dark ferns.
    rust = 'b64528'
    # Flattened vanes, a raised shaft and the wing's pale bar.
    def quill(root, tip, side, crest):
        across = Vector((1, 0, 0) if crest else (0, 1, 0))
        normal = Vector((0, 1, 0) if crest else (side, 0, 0))
        rings = []
        for t, width, dye in [(0, 55, back), (.29, 105, flank), (.51, 96, back), (.69, 81, rust),
                              (.755, 72, light), (.835, 55, band), (1, 5, rust)]:
            center = Vector(root).lerp(Vector(tip), t) + normal*(52*sin(t*pi))
            row = []
            for h, d in [(0, -.29), (-1, 0), (-.14, .27), (0, .42), (.14, .27), (1, 0)]:
                p = center + width*(h*across + d*normal)
                p.z -= 48*abs(h)*sin(pi*t)
                row.append((p, blend(dye, light, .26 if d > .3 else 0)))
            rings.append(row)
        skull.skin(rings)

    for s in sides:
        for i in range(6):
            q = i/5
            x, y, z = s*(345+62*sin(q*pi)), 320-491*q, 305-148*q
            quill((x*.82, y, z), (s*(542+32*sin(i)), y+123-297*q, z-765+153*q), s, False)
        for i in range(4):
            x = s*(51+80*i)
            y = 448-41*i
            z = 413-23*i
            quill((x, y-27, z), (x*1.62, y+232, z-945+i*65), s, True)
        skull.sweep([(s*188, 376, 496, 76, band), (s*251, 321, 642, 67, rust),
                     (s*193, 216, 780, 57, light), (s*170, 142, 923, 27, rust),
                     (s*148, 120, 1034, 11, back)], 8)
        for i in range(7):
            scute(skull, (s*(238-12*i), -52-8*i, 834+78*i), (s, .05, .11),
                  46, 32, blend(light, flank, .36+.27*sin(i)))


def spinosaurus(skull, jaw):
    colors = ('283d35', '608263', 'e0c180', '162931')
    back, flank, light, band = colors
    # A swollen rosette at the end of a low, crocodile-like muzzle. The
    # outward curve releases the long lower canines when the jaw closes.
    upper = [(-420, 162, -182, 236), (-311, 341, -297, 399), (-121, 452, -336, 495),
             (54, 489, -298, 530), (262, 478, -249, 541), (436, 429, -153, 501),
             (594, 374, -128, 441), (764, 326, -131, 399), (941, 291, -152, 331),
             (1094, 259, -167, 284), (1311, 228, -159, 233), (1524, 211, -126, 194),
             (1725, 199, -99, 169), (1889, 193, -86, 153), (2018, 235, -141, 164),
             (2164, 292, -206, 191), (2261, 265, -228, 166), (2336, 186, -199, 111),
             (2373, 66, -131, 53)]
    lower = [(-111, 167, -115, -283), (89, 357, -82, -427), (254, 394, -77, -459),
             (431, 351, -91, -441), (609, 282, -119, -379), (809, 229, -143, -321),
             (1068, 198, -169, -328), (1328, 176, -164, -337), (1562, 166, -109, -309),
             (1744, 172, -72, -262), (1899, 195, -93, -281), (2058, 218, -151, -347),
             (2180, 207, -203, -372), (2267, 175, -241, -356), (2311, 76, -214, -314)]
    profile(skull, upper, colors)
    profile(jaw, lower, colors)
    eyes(skull, (433, 216, 414), .37, colors, .94, True)
    nostrils(skull, (235, 131, 1164), (1, .38, .18), colors, .83)
    scales(skull, upper, colors, 655, 1095, 6, 43)
    scales(skull, upper, colors, 1304, 2236, 12, 23)
    scales(jaw, lower, colors, 527, 2151, 16, 21)
    teeth(skull, [(268, -126, 620, 131), (235, -130, 744, 129), (222, -144, 866, 115),
                  (199, -155, 976, 97), (186, -165, 1087, 89), (177, -166, 1197, 101),
                  (168, -161, 1306, 123), (162, -145, 1410, 97), (157, -129, 1519, 106),
                  (148, -114, 1636, 84), (174, -148, 2034, 156), (217, -188, 2138, 227),
                  (202, -217, 2228, 175), (140, -209, 2307, 146), (89, -192, 2340, 114),
                  (29, -183, 2349, 92)], -1)
    teeth(jaw, [(191, -127, 689, 91), (168, -142, 806, 98), (156, -155, 922, 81),
                (151, -166, 1035, 91), (138, -166, 1146, 83), (133, -165, 1254, 67),
                (133, -154, 1361, 83), (126, -134, 1464, 71), (122, -109, 1576, 107),
                (141, -81, 1691, 151), (178, -78, 1808, 179), (176, -98, 1921, 133),
                (163, -142, 2015, 109), (137, -181, 2091, 92), (126, -205, 2176, 91),
                (97, -229, 2263, 84), (36, -226, 2291, 71)], 1)

    # Flame-coloured median crest, with a translucent-looking pale rim and
    # dark radial fluting that continues the pattern of the dorsal sail.
    crest = [(113, 109, 421, 551), (284, 126, 463, 625), (407, 104, 445, 664),
             (503, 95, 384, 707), (632, 74, 369, 748), (741, 68, 333, 689),
             (840, 71, 319, 588), (986, 84, 231, 454), (1162, 61, 216, 347),
             (1379, 53, 156, 259), (1598, 31, 146, 192)]
    rings = []
    for i, (z, w, base, crown) in enumerate(crest):
        row = []
        for j in range(20):
            a = tau*j/20
            h = .5+.5*sin(a)
            color = blend(back, 'ef6227', h*1.7-.3)
            color = blend(color, 'ffe19e', h*9-7.9)
            color = blend(color, band, .43*(i%2)*max(0, 1-(h-.66)**2*15))
            row.append(((w*cos(a), base+h*(crown-base), z), color))
        rings.append(row)
    skull.skin(rings)
    for s in sides:
        skull.sweep([(s*328, 329, -168, 38, back), (s*357, 383, -7, 76, band),
                     (s*350, 481, 134, 81, back), (s*347, 502, 329, 58, flank),
                     (s*301, 427, 499, 43, 'cf602b'), (s*205, 347, 754, 29, light)], 10)
        skull.sweep([(s*382, -158, 32, 43, band), (s*448, -132, 137, 65, flank),
                     (s*461, -69, 295, 56, back), (s*421, -26, 452, 51, band),
                     (s*342, 81, 697, 31, 'd28237'), (s*296, 108, 836, 9, light)], 9)
        for i in range(10):
            z = 1380+89*i
            w, base, crown, _ = sample(upper, z)
            scute(skull, (s*.45*w, crown-.031*(crown-base), z), (.27*s, 1, .1),
                  56, 38, blend(back, flank, .53+.35*sin(i)))
    jaw.sweep([(0, -137, 260, 117, throat), (0, -109, 432, 223, palate),
               (0, -138, 715, 181, 'a44b50'), (0, -175, 1039, 124, gum),
               (0, -155, 1353, 103, 'b45360'), (0, -96, 1587, 101, gum),
               (0, -89, 1772, 90, 'c75d60'), (0, -137, 1914, 45, gum)], 16, .38)
    for i in range(9):
        z = 711+155*i
        x = 191-12*i
        y = sample(upper, z+28)[1]+3
        skull.sweep([(-x, y+11, z, 8, throat), (0, y-2, z+66, 18, gum),
                     (x, y+11, z, 8, throat)], 7)


def stegosaurus(skull, jaw):
    brachiosaurus(skull, jaw, ('344544', '63815b', 'f5c877', 'a53b28'))
    # A small horn-coloured beak projecting beyond the cheek teeth.
    skull.sweep([(0, 61, 1190, 266, '443329'), (0, 8, 1304, 248, 'bc9058'),
                 (0, -140, 1450, 69, 'efc886')], 12, .61)


def ankylosaurus(skull, jaw):
    brachiosaurus(skull, jaw, ('433044', '875846', 'dba863', '302934'))
    for side in sides:
        for h in (-149, 310):
            skull.sweep([(side*335, h, 101, 152, '523738'), (side*505, h, -35, 145, 'bc8054'),
                         (side*694, h+42, -249, 12, ivory)], 9)


def pachycephalosaurus(skull, jaw):
    brachiosaurus(skull, jaw, ('48324f', '965040', 'e1aa56', '292137'))


def dilophosaurus(skull, jaw):
    velociraptor(skull, jaw, ('183939', '45815c', 'ccec62', '153044'))
    for side in sides:
        skull.sweep([(side*201, 367, 508, 74, '7c2d18'), (side*231, 666, 601, 86, 'f37832'),
                     (side*231, 527, 976, 68, 'f2a34b'), (side*177, 312, 1220, 15, 'c93421')], 10)


def allosaurus(skull, jaw):
    tyrannosaurus(skull, jaw, ('342e3c', '995638', 'f6c56a', '1c2032'))
    for side in sides:
        skull.sweep([(side*385, 432, 661, 150, '703429'), (side*430, 636, 507, 125, 'c44127'),
                     (side*490, 831, 332, 17, 'f7ad61')], 11)


for sculpt, bind in [(stegosaurus, (1.056, 2.53, 0.58)),
                     (ankylosaurus, (1.372, 2.176, 0.78)),
                     (pachycephalosaurus, (2.263, 2.094, 0.65)),
                     (dilophosaurus, (2.38, 2.272, 0.61)),
                     (allosaurus, (3.2, 2.493, 0.8)),
                     (tyrannosaurus, (4, 3.04, 1)), (triceratops, (1.96, 2.53, 1)),
                     (parasaurolophus, (3.3, 2.56, .79)), (brachiosaurus, (10.32, 5.02, .88)),
                     (brontosaurus, (15.25, 8.25, 1.16)), (velociraptor, (1.46, 1.05, .36)),
                     (spinosaurus, (3.25, 3.68, 1))]:
    parts = [Bone(f'{sculpt.__name__}_{joint}', bind) for joint in ('Skull', 'Mandible')]
    sculpt(*parts)
    bake(parts)
    for part in parts:
        print(part.name, len(part.mesh.vertices), 'vertices,', len(part.mesh.loop_triangles), 'triangles')

bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_vertex_color='ACTIVE',
                          export_yup=True, export_animations=False, export_texcoords=False)
print(OUT.name, OUT.stat().st_size, 'bytes')
