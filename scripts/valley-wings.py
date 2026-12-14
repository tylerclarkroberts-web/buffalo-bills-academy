"""Original Shaft 13 flight surfaces. Rebuild with Blender 4.5 from the repo root:
blender --background --factory-startup --python-exit-code 1 --python scripts/valley-wings.py

Right sides, normalized from hinge (x=0) to tip (x=1). The rig scales span,
camber (+Y) and chord (+Z) independently. In COLOR_0, RGB are linear weights
for ink, shell and highlight. Alpha zero reserves a fixed pigment.
"""

from math import cos, pi, sin, tau
from pathlib import Path

import bpy

OUT = Path(__file__).resolve().parents[1] / "client/src/valley/assets/wings.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
material = bpy.data.materials.new("Wing pigment")


def pigment(rgb):
    def linear(byte):
        v = byte / 255
        return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    return (*map(linear, bytes.fromhex(rgb)), 0.)


def dye(mid, light=0., shade=.99995):
    # Leave room for RGB rounding to three unsigned shorts during export.
    return (max(0, 1 - mid - light) * shade, mid * shade, light * shade, 1.)


def blend(a, b, t):
    return tuple(x + (y - x) * t for x, y in zip(a, b))


class Surface:
    def __init__(self, name):
        self.name = name
        self.vertices, self.colors, self.faces = [], [], []

    def point(self, xyz, color):
        x, y, z = xyz
        self.vertices.append((x, -z, y))
        self.colors.append(color)
        return len(self.vertices) - 1

    def join(self, a, b, loop=False):
        for i in range(0 if loop else 1, len(a)):
            self.faces.append((a[i-1], a[i], b[i], b[i-1]))

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        # Preserve the hinge and normalize the two axes independently.
        width = max(abs(z) for x, z, y in self.vertices)
        span = max(x for x, z, y in self.vertices)
        points = [(x/span, z/width, y) for x, z, y in self.vertices]
        mesh.from_pydata(points, [], self.faces)
        mesh.update()
        assert not mesh.validate(), self.name
        mesh.materials.append(material)
        for face in mesh.polygons:
            face.use_smooth = True
        colors = mesh.color_attributes.new("Pigment", "FLOAT_COLOR", "POINT")
        for attr, col in zip(colors.data, self.colors):
            attr.color = col
        bpy.context.collection.objects.link(bpy.data.objects.new(self.name, mesh))
        print(self.name, len(mesh.loop_triangles), "triangles")


# The ridges and cross-veins share edges with the wing membrane. This keeps
# both sides patterned when a wing turns edge-on and prevents depth fighting.
def fly_wing(folded):
    wing = Surface("Fan" if folded else "Wing")
    if folded:
        # Hindwing, with a fan of alternating mountain and valley folds.
        ribs = [-.98, -.81, -.59, -.36, -.09, .18, .42, .63, .82, .985]
    else:
        ribs = [-.98, -.78, -.48, -.15, .17, .41, .63, .85, .985]

    def coordinate(u, v):
        taper = max(0., sin(pi * u))
        if folded:
            sweep = .18 * taper * u * (1 - v * v)
            span = u - u * .21 * (1 - v) ** 2 * .25
            z = .13 * sin(tau*u) + v * (.024 + .95 * sin(pi*u/2) ** .66) - sweep - .085*u**3
            y = (.22 + .24 * sin(pi * u)) * (1 - v * v) - .14 * u
        else:
            span = u
            z = .145 * sin(tau * (u - .33)) * taper + v * (.04 + .87 * taper ** .49)
            y = .45 * taper + (.17 - .27 * u) * v - .17 * v ** 2
        return span, y, z

    def rib(j, u):
        v = ribs[j]
        twist = sin(u * 4 + j * .86)
        v += (.036 if folded else .076) * (1 - abs(v)) * twist
        x, y, z = coordinate(u, v)
        if folded:
            y += (.22 if j % 2 else -.21) * u ** .68
            # Widen the hinge to a sweeping, scalloped distal edge.
            x -= .013 * (1 - j % 2) * u ** 4
        else:
            y += .048 * twist
        breadth = (.024 + .95 * sin(pi*u/2) ** .66) if folded else (.04 + .87*sin(pi*u) ** .49)
        radius = (.024 + .026 * (1 - u)) * breadth
        if folded:
            radius *= .77
        strand = dye(.16 + .16*u, .08 * u, .86)
        membrane = dye(.74 - .29*u, .15 + .36*u, .94)
        if j == len(ribs)-1:
            strand = dye(.04, .01)
        if not folded and j in (6, 7) and .73 <= u <= .89:
            # Amber pterostigma on the leading edge of the flight wing.
            membrane = pigment("ce712c" if j == 7 else "f1aa40")
            strand = dye(.025)
        side = (.032 if folded else .048) * breadth
        return [wing.point((x, y, z-radius), membrane),
                wing.point((x, y+side, z), strand),
                wing.point((x, y, z+radius), membrane)]

    def panel(a, b, j, i):
        # Each oblique cross-vein branches into the neighbouring longer ribs.
        # Offsetting successive junctions breaks up the diamond lattice.
        if i < 4 or i > 17 or (i + j) % 3 == 0 or folded and (i + j) % 2:
            wing.join(a, b)
            return
        start = .47 + .28 * sin(i * 2.49 + j * 2.91)
        end = .51 + .23 * cos(i * 3.11 + j * 1.73)
        prev = a
        for offset in (-.073, 0., .073):
            row = []
            for src, dst, t in zip(a, b, (start, end)):
                x, z, y = blend(wing.vertices[src], wing.vertices[dst], t + offset)
                if offset:
                    color = wing.colors[src if t + offset < .5 else dst]
                else:
                    y += .019
                    color = dye(.16, .037)
                row.append(wing.point((x, y, -z), color))
            wing.join(prev, row)
            prev = row
        wing.join(prev, b)

    stations = [0., .03, .08, .14, .20, .27, .34, .41, .47, .53, .59,
                .65, .71, .75, .79, .84, .88, .92, .96, .985, 1.]
    for i, u in enumerate(stations):
        curr = [rib(j, u) for j in range(len(ribs))]
        if i:
            for j, (a, b) in enumerate(zip(prev, curr)):
                wing.join(a, b)
                if j:
                    panel([prev[j-1][-1], a[0]], [curr[j-1][-1], b[0]], j, i)
        prev = curr
    wing.finish()


def moth():
    wing = Surface("Moth")
    # A scalloped hind margin, sweeping apex and unbroken leading margin.
    rim = [(0., 0.), (.12, -.49), (.23, -.79), (.38, -.93), (.51, -.98),
           (.65, -.92), (.76, -.75), (.85, -.47), (.93, -.14), (.98, .19),
           (.995, .49), (.94, .71), (.82, .85), (.57, .97), (.32, .82), (.12, .46)]
    outline = []
    for j, a in enumerate(rim):
        for i in range(4):
            x, z = blend(a, rim[(j+1) % len(rim)], i/4)
            if 1 <= j <= 8:
                x += .021 * sin(i*pi/4) * (j/9)
                z -= .041 * sin(i*pi/4) * (1 - j/10)
            outline.append((x, z))
    center = (.63, .033)
    dark, blue, pearl = map(pigment, ["171a2d", "46abd1", "ffe3a1"])
    # Concentric pigmented rings, lit crescent and raised copper halo.
    hub = wing.point((center[0], .66, center[1]), dark)
    for j, (radius, color) in enumerate([
        (.39, dark), (.48, blue), (.57, dark), (.73, dark),
        (.77, pigment("e2832a")), (.94, pearl), (1., dark)
    ]):
        row = []
        for i, (x, z) in enumerate(outline):
            dx, dz = (x-center[0]), (z-center[1]) * .42
            d = (dx*dx + dz*dz) ** .5
            gleam = j in (0, 1) and .58 < dx/d < .87 and dz > 0
            tint = pearl if gleam else dark if j == 1 and dz > 0 else color
            row.append(wing.point((center[0]+.148*radius*dx/d, .66-.18*radius*radius,
                                   center[1]+.35*radius*dz/d), tint))
        if j == 0:
            for i in range(len(row)):
                wing.faces.append((hub, row[i], row[i-1]))
        else:
            wing.join(prev, row, True)
        prev = row
    # Rippling field of scales, with black chevrons and pale marginal spots.
    base = [wing.vertices[p] for p in prev]
    for j, t in enumerate([.042, .19, .48, .66, .76, .9, 1.]):
        row = []
        for i, (x, z) in enumerate(outline):
            u = i % 4
            stripe = t + (.06 if j in (3, 4) and not u else 0)
            xx, zz, _ = base[i]
            a, b = blend((xx, -zz), (x, z), stripe)
            y = .48*(1-t) + t * (.15 + .22*sin(3*a) - .15*b + .075*cos(i*pi/2))
            field = dye(.32, .05) if not u else dye(.86, .105)
            freckles = pearl if u == 2 and 5 < i < 44 else dye(.19, .02, .98)
            color = [dye(.43), field, field, dye(.35, .61), dye(.08), freckles, dye(.045)][j]
            row.append(wing.point((a, y, b), color))
        wing.join(prev, row, True)
        prev = row
    wing.finish()


def fin():
    lobe = Surface("Fin")
    # A cambered paddle with three longitudinal ribs and a scalloped lip.
    for i, x in enumerate([0., .09, .21, .34, .46, .58, .69, .79, .87, .94, .98, 1.]):
        row = []
        wave = sin(x * pi)
        for j, v in enumerate([-1, -.88, -.67, -.48, -.27, -.09, .13, .35, .56, .82, 1]):
            z = v * (.18*(1-x) + .79*wave**.64 + .034) + .15*wave
            ridge = j in (2, 5, 8)
            y = (.6 if ridge else .39)*wave - .24*v*v - .52*x*x + .21*v
            tint = dye(.27, .71) if ridge else dye(.3, .03) if j in (0, 10) else dye(.73, .12)
            row.append(lobe.point((x, y, z), tint))
        if i:
            lobe.join(prev, row)
        prev = row
    lobe.finish()


def leaf():
    fern = Surface("Leaf")
    # A dried leaflet folded over the midrib, with alternating torn edges.
    for i in range(19):
        row = []
        x = i/18
        span = (.036 + sin(pi*x) ** .78) * (1.15 - .33*x)
        for j, v in enumerate([-1, -.42, -.08, 0., .08, .42, 1]):
            curl = .72*sin(1.34*pi*x) + .25*x
            edge = .71 if (v < 0) == (i % 2 == 0) else .95
            z = v * span * (edge if abs(v) == 1 else 1)
            y = curl + .14*v*cos(9*x) - .38*abs(v) + (.13 if j == 3 else 0)
            vein = j == 3 or (j in (1, 5) and edge > .8)
            color = dye(.37, .56) if vein else dye(.46) if j in (0, 6) else dye(.81)
            row.append(fern.point((x + .038*abs(v)*sin(pi*x), y, z), color))
        if i:
            fern.join(prev, row)
        prev = row
    fern.finish()


fly_wing(False)
fly_wing(True)
moth()
fin()
leaf()
OUT.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_vertex_color="ACTIVE",
                          export_yup=True, export_animations=False, export_texcoords=False)
print(OUT.name, OUT.stat().st_size, "bytes")
