"""Original Shaft 13 chitin. Rebuild from the repository root with Blender 4.5:
blender --background --factory-startup --python-exit-code 1 --python scripts/valley-heads.py

Parts are in +Y up, +Z forward bind space. COLOR_0 RGB holds ink, shell
and highlight weights. Zero alpha selects a literal linear color instead.
"""

from itertools import combinations
from math import atan2, cos, sin, sqrt, tau
from pathlib import Path

import bpy
from mathutils import Vector

OUT = Path(__file__).resolve().parents[1] / "client/src/valley/assets/heads.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
chitin = bpy.data.materials.new("Chitin")
chitin.diffuse_color = (1, 1, 1, 1)
chitin.roughness = .4
up = Vector((0, 1, 0))
ink = (.81, .05, 0)
shadow = (.44, .28, .015)
base = (.12, .72, .045)
brow = (.09, .64, .24)
rim = (.06, .38, .5)


def tint(color, light):
    return tuple(light*v for v in color[:3]) + color[3:]


class Part:
    def __init__(self, name):
        self.name = name
        self.points, self.paint, self.faces = [], [], []

    def vertex(self, p, color):
        x, y, z = p
        self.points.append((x, -z, y))
        self.paint.append(color if len(color) == 4 else (*color, 1))
        return len(self.points) - 1

    def bridge(self, a, b):
        for j in range(len(a)):
            self.faces.append((a[j-1], a[j], b[j], b[j-1]))

    def loft(self, rings):
        self.faces.append(rings[0][::-1])
        for a, b in zip(rings, rings[1:]):
            self.bridge(a, b)
        self.faces.append(rings[-1])

    def sweep(self, sections, n=7, keel=0):
        # A darker underside and one raised, lighter ridge along the back.
        axis = [Vector(p) for p, *_ in sections]
        rings = []
        for i, (p, rx, ry, color) in enumerate(sections):
            tangent = (axis[min(i+1, len(axis)-1)] - axis[max(i-1, 0)]).normalized()
            x = up.cross(tangent).normalized()
            y = tangent.cross(x)
            ring = []
            for j in range(n):
                a = (j/n + .25)*tau
                u, v = cos(a), sin(a)
                k = keel if j == 0 else 0
                c = tint(color, .8 + .2*v)
                if k:
                    c = tuple(.74*a + .26*b for a, b in zip(c, rim))
                ring.append(self.vertex(axis[i] + x*(u*rx) + y*((v+k)*ry), c))
            rings.append(ring)
        self.loft(rings)

    def boss(self, point, normal, size, color, n=6):
        # A socket, dark inset and polished bead, all seated in the shell.
        p, axis = Vector(point), Vector(normal).normalized()
        x = axis.cross(Vector((1, 0, 0))).normalized()
        y = axis.cross(x)
        rings = []
        for r, d, c in [(1, -.86, shadow), (.92, .12, ink), (.52, .48, color)]:
            rings.append([self.vertex(p + size*(d*axis + r*(x*cos(tau*j/n) + y*sin(tau*j/n))), c)
                          for j in range(n)])
        self.loft(rings)

    def build(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.points, [], self.faces)
        mesh.update()
        assert not mesh.validate(), self.name
        mesh.materials.append(chitin)
        pigment = mesh.color_attributes.new("Pigment", "FLOAT_COLOR", "POINT")
        for v, color in zip(pigment.data, self.paint):
            v.color = color
        for f in mesh.polygons:
            f.use_smooth = True
        obj = bpy.data.objects.new(self.name, mesh)
        bpy.context.collection.objects.link(obj)
        print(self.name, len(mesh.loop_triangles), "triangles")


def head(hunter):
    shell = Part("Predator" if hunter else "Head")
    # Vary the outline along the skull. Pinch the upper sides into eye
    # sockets, leaving a wide cheek below each joint and a narrow forehead.
    rings = []
    for z, rx, ry, height, color in [
        (-1, .18, .18, 0, ink), (-.86, .61, .59, .02, shadow),
        (-.58, .86, .81, .02, base), (-.45, .91, .86, .02, brow),
        (-.41, .9, .84, .02, shadow), (-.33, .95, .9, .01, base),
        (-.11, 1, .965, 0, base), (.15, .97, .935, -.02, base),
        (.44, .83, .82, -.05, base), (.67, .64, .62, -.07, shadow),
        (.83, .43, .43, -.105, ink), (.9, .18, .21, -.15, ink),
    ]:
        row = []
        for j in range(20):
            x, y = cos(tau*j/20), sin(tau*j/20)
            cut = max(0, z) * max(0, y+.28)
            width = rx * (1 - cut*.62 - (max(0, z)*.23 if hunter else 0))
            lift = .18*x*x if hunter else 0
            c = tint(color, .8 + .2*y)
            if j in (4, 6) or hunter and j in (2, 8):
                c = tint(c, .73)
            row.append(shell.vertex((width*x, height+y*ry+lift, z), c))
        rings.append(row)
    shell.loft(rings)

    # Clypeus and overlapping lip above the jaw roots.
    shell.sweep([((0, -.36, .56), .48, .27, shadow), ((0, -.4, .78), .41, .234, base),
                 ((0, -.46, .88), .33, .17, shadow), ((0, -.46, .95), .28, .13, ink)], 12, .1)
    # The central plate is a low, wide shield on grazers, a blade on hunters.
    rings = []
    for z, w, h, y0, color in [(.54, .475, .45, .11, shadow), (.76, .448, .445, .076, base),
                                (.891, .402, .357, .052, brow), (.966, .36, .281, -.024, base)]:
        row = []
        for j in range(12):
            x, y = cos(tau*j/12), sin(tau*j/12)
            half_width = w*(.71+.56*y if hunter else 1-.24*y)
            depth = z - .098*x*x + .034*(1-abs(x))
            row.append(shell.vertex((half_width*x, y0+h*y, depth), tint(color, .9+.1*y)))
        rings.append(row)
    shell.loft(rings)
    # Fan this non-planar cap to the keel to keep the grooves symmetric.
    shell.faces.pop()
    center = shell.vertex((0, -.024, 1.032), brow)
    for j, v in enumerate(rings[-1]):
        shell.faces.append((rings[-1][j-1], v, center))
    for s in (-1, 1):
        # Swept supraocular shields and a thin paired ridge over the frons.
        high = .145 if hunter else 0
        # Orbit backs the movable compound eye, including during blinks.
        shell.sweep([((s*.503, .187, .239), .352, .413, shadow),
                     ((s*.599, .239, .44), .377, .417, base),
                     ((s*.684, .252, .565), .333, .361, brow if not hunter else rim),
                     ((s*.742, .257, .64), .272, .281, ink)], 10)
        shell.sweep([
            ((s*.43, .57, -.46), .11, .095, shadow),
            ((s*.57, .674, -.23), .19, .122, base),
            ((s*(.64+high), .68+high, .08), .217, .13, brow),
            ((s*(.62+high*.75), .644+high*.82, .34), .21, .12, brow),
            ((s*.51, .583, .53), .176, .093, rim if hunter else base),
            ((s*.32, .454-high, .738), .104, .084, rim),
            ((s*.243, .322-high, .85), .04, .04, shadow),
        ], 8, .2)
        shell.sweep([
            ((s*.18, .68, -.61), .032, .066, shadow),
            ((s*.18, .861, -.35), .068, .058, brow),
            ((s*.12, .925, -.11), .057, .072, rim),
            ((s*.093, .873, .23), .049, .07, brow),
            ((s*.11, .692, .485), .048, .095, base),
            ((s*.15, .471, .717), .045, .069, base),
            ((s*.14, .285, .89), .026, .06, rim),
        ], 6)
        shell.sweep([
            ((s*.68, -.39, -.34), .12, .14, ink),
            ((s*.737, -.406, .03), .209, .232, shadow),
            ((s*.634, -.443, .375), .208, .239, base),
            ((s*.477, -.462, .63), .175, .18, brow),
            ((s*.339, -.422, .77), .081, .083, shadow),
        ], 7, .14)
        for x, y, z in [(.37, .842, -.32), (.32, .901, -.08), (.299, .857, .144)]:
            shell.boss((s*x, y, z), (s*x, y, z), .066, rim)
        for i in range(2):
            shell.boss((s*(.81-.094*i), -.461, .42+.145*i), (s*.8, -.41, .42), .062, brow, 5)

    # Standard unit radii let the game fit both shapes to one set of pivots.
    bounds = [(min(axis), max(axis)) for axis in zip(*shell.points)]
    shell.points = [tuple((2*v-a-b)/(b-a) for v, (a, b) in zip(p, bounds)) for p in shell.points]
    shell.build()


def eye():
    # Dual of a subdivided icosahedron. Convex cells share a dark rim,
    # with a blue reflection over a nearly black central pseudopupil.
    lens = Part("Eye")
    phi = (1 + sqrt(5))/2
    vertices = []
    for s in (-1, 1):
        for t in (-phi, phi):
            vertices.extend(Vector(p).normalized() for p in [(0, s, t), (t, 0, s), (s, t, 0)])
    vertices.extend([(a+b).normalized() for a, b in combinations(vertices, 2) if a.dot(b) > .44])
    rims = [[] for _ in vertices]
    for i, j, k in combinations(range(len(vertices)), 3):
        a, b, c = vertices[i], vertices[j], vertices[k]
        if min(a.dot(b), b.dot(c), c.dot(a)) < .8:
            continue
        v = (a+b+c).normalized()*.952
        index = lens.vertex(v, (.002, .005, .012, 0))
        for q in (i, j, k):
            rims[q].append((index, v))
    for axis, points in zip(vertices, rims):
        assert len(points) in (5, 6)
        x = Vector((0, 0, 1)) if abs(axis.y) > .94 else up.cross(axis).normalized()
        y = axis.cross(x)
        points.sort(key=lambda q: atan2(q[1].dot(y), q[1].dot(x)))
        light = (.06 + max(0, axis.dot(Vector((-.49, .74, .46))))**4) * (1-.9*max(0, axis.z)**8)
        center = lens.vertex(axis, (.008+.11*light, .016+.26*light, .029+.38*light, 0))
        for j, (a, _) in enumerate(points):
            lens.faces.append((points[j-1][0], a, center))
    # Pin lights. Sink the back edge into the eye to keep contact
    # through a blink or a hard turn.
    for x, y, size, tinting in [(-.31, .39, .18, (.96, .99, 1, 0)), (-.08, .57, .07, (.4, .86, 1, 0)),
                                 (.44, -.35, .069, (.12, .48, .59, 0))]:
        z = sqrt(1 - x*x - y*y)
        lens.sweep([((x, y, z-size*.68), size*.48, size*.35, tinting),
                    ((x, y, z-size*.21), size, size*.8, tinting),
                    ((x, y, z+size*.13), size*.5, size*.31, tinting)], 7)
    lens.build()


def pincer():
    claw = Part("Pincer")
    claw.sweep([((0, 0, -1), .31, .34, shadow), ((0, 0, -.81), .64, .65, base),
                ((0, 0, -.7), .73, .77, brow), ((0, 0, -.62), .72, .74, shadow),
                ((0, 0, -.38), .92, .87, base), ((0, -.05, -.09), 1.054, .95, base),
                ((-.04, 0, .22), .94, .865, base), ((-.11, 0, .47), .83, .716, brow),
                ((-.19, 0, .73), .52, .51, shadow), ((-.2, 0, .85), .33, .28, ink)], 10, .11)
    # Fixed digit and hinged finger, curved into the forward contact point.
    for s in (-1, 1):
        pivot = .1*s
        claw.sweep([
            ((s*.45, pivot, .12), .332, .51, shadow),
            ((s*.547, pivot, .58), .359, .574, base),
            ((s*.608, pivot, .93), .273, .44, brow),
            ((s*.62-.017, pivot, 1.31), .211, .352, rim),
            ((s*.573-.067, pivot, 1.64), .17, .28, brow),
            ((s*.442-.124, pivot, 1.986), .13, .18, shadow),
            ((s*.202-.208, pivot, 2.224), .079, .114, ink),
            ((s*.041-.25, pivot, 2.351), .012, .02, rim),
        ], 7, .13)
        for j, size in enumerate((.274, .153, .205, .131)):
            z = 1 + j*.244 + s*.064
            x = s*(.475 - .06*j*j/9) - .025*j
            claw.sweep([((x, pivot, z), size*.47, size*.75, shadow),
                        ((x-s*size, pivot, z-.08), .012, .015, rim)], 4)
        for i in range(2):
            claw.boss((.598*s, .733, -.231+i*.304), (.53*s, .8, 0), .123, rim, 5)
    claw.build()


def jaw():
    hook = Part("Jaw")
    hook.sweep([
        ((0, 0, 0), .147, .168, shadow),
        ((.106, .009, .064), .175, .193, brow),
        ((.182, .012, .132), .172, .17, shadow),
        ((.274, .011, .246), .178, .181, base),
        ((.35, .018, .386), .156, .149, base),
        ((.38, .026, .56), .134, .131, brow),
        ((.362, .033, .687), .109, .112, base),
        ((.283, .035, .814), .09, .092, base),
        ((.173, .03, .911), .061, .069, shadow),
        ((.039, .014, .98), .037, .046, ink),
        ((-.1, 0, 1), .005, .007, rim),
    ], 12, .22)
    for x, z, size in [(.213, .314, .184), (.303, .491, .244), (.308, .625, .168),
                        (.251, .773, .181), (.14, .896, .113)]:
        hook.sweep([((x, 0, z), .08, .087, shadow),
                    ((x-.42*size, -.019, z-.018), .066, .058, base),
                    ((x-size, -.027, z-.061), .009, .012, rim)], 8, .16)
    for p in [(.202, .192, .218), (.302, .201, .357), (.346, .179, .495), (.351, .163, .633)]:
        hook.boss(p, (-.33, 1, 0), .037, rim, 5)
    hook.build()


head(False)
head(True)
eye()
pincer()
jaw()
OUT.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_vertex_color="ACTIVE",
                          export_yup=True, export_animations=False, export_texcoords=False)
print(OUT.name, OUT.stat().st_size, "bytes")
