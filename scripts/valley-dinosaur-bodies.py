"""Build the close LOD skins for Shaft 13. From the repository root run
blender --background --factory-startup --python-exit-code 1 --python scripts/valley-dinosaur-bodies.py

Work in the game's +Y up, +Z forward bind pose in metres. One part per limb
pivot. The torso has a continuous skin and carries its fractional vertebra
index / 20 in COLOR_0.a, including the plates attached to it.
"""
import json
from math import atan2, cos, exp, sin, sqrt, tau
from pathlib import Path
import re

import bpy
from mathutils import Vector as V
from mathutils.bvhtree import BVHTree

VALLEY = Path(__file__).resolve().parents[1] / "client/src/valley"
OUT = VALLEY / "assets/dinosaur-bodies.glb"
bpy.ops.wm.read_factory_settings(use_empty=True)
MAT = bpy.data.materials.new("Hide")
MAT.diffuse_color = (1, 1, 1, 1)
MAT.roughness = .76
MAT.use_backface_culling = True
X = V((1, 0, 0))


def measurements():
    # Keep the bind pose and palette in one place. The rig definition is
    # a plain object literal with hex colours, unquoted keys and trailing commas.
    code = (VALLEY / "dinosaurModels.js").read_text(encoding="utf8")
    literal = code.split("const forms = ", 1)[1].split(";", 1)[0]
    literal = re.sub(r"0x[\da-fA-F]+", lambda m: str(int(m[0], 16)), literal)
    literal = re.sub(r"(\w+):", r'"\1":', literal)
    return json.loads(re.sub(r",\s*([\]}])", r"\1", literal))


def pigment(hex_code):
    return V([((c / 255 + .055) / 1.055)**2.4 for c in hex_code.to_bytes(3, "big")])


def smooth(low, high, x):
    t = max(0, min(1, (x - low)/(high - low)))
    return t*t*(3 - 2*t)


def bump(x):
    return exp(-x*x)


def spline(rows, t):
    i = int(t)
    a, b, c, d = [rows[max(0, min(len(rows)-1, i+j))] for j in (-1, 0, 1, 2)]
    f = t - i
    return [b + .5*f*(c-a + f*(2*a-5*b+4*c-d + f*(3*(b-c)+d-a)))
            for a, b, c, d in zip(a, b, c, d)]


class Part:
    def __init__(self, name):
        self.mesh = bpy.data.meshes.new(name)
        self.mesh.materials.append(MAT)
        bpy.context.collection.objects.link(bpy.data.objects.new(name, self.mesh))
        self.verts, self.faces, self.dyes = [], [], []

    def cap(self, row):
        centre = len(self.verts)
        for values in (self.verts, self.dyes):
            values.append(tuple(sum(axis)/len(row) for axis in zip(*(values[i] for i in row))))
        for j in range(len(row)):
            self.faces.append([centre, row[j-1], row[j]])

    def loft(self, rings):
        previous = None
        for ring in rings:
            row = []
            for (x, y, z), colour, weight in ring:
                row.append(len(self.verts))
                self.verts.append((x, -z, y))
                self.dyes.append((*colour, weight))
            if previous is None:
                self.cap(row)
            else:
                for j in range(len(row)):
                    self.faces.append([previous[j-1], row[j-1], row[j], previous[j]])
            previous = row
        self.cap(row[::-1])

    def pipe(self, path, sides, lateral=X):
        """Tapered sections for tendons, claws and raised plates."""
        rings = []
        for i, (centre, radius, depth, dye, weight) in enumerate(path):
            axis = path[min(len(path)-1, i+1)][0] - path[max(0, i-1)][0]
            up = axis.cross(lateral).normalized()
            across = up.cross(axis).normalized()
            rings.append([(centre + across*(radius*sin(a)) + up*(depth*cos(a)),
                           dye*(.94 + .06*cos(a)), weight)
                          for a in (tau*j/sides for j in range(sides))])
        self.loft(rings)


class Animal:
    def __init__(self, name, form):
        self.name = name
        self.parts = []
        self.rex = name == "tyrannosaurus"
        self.giant = name == "brachiosaurus"
        self.duck = name == "parasaurolophus"
        self.horns = name == "triceratops"
        self.back, self.flank, self.cream, self.stripe = map(pigment, form["color"])
        self.horn = pigment(0x372530 if self.rex else 0x423434)
        self.edge = pigment(0xb79167 if self.rex else 0xb8a17a)
        self.brass = pigment(0xde802e if self.horns else 0xd5a04c)
        self.body = form["body"]
        self.end = len(self.body) - 1
        self.angles = []
        for i in range(self.end+1):
            a, b = self.body[max(0, i-1)], self.body[min(i+1, self.end)]
            self.angles.append([atan2(b[1]-a[1], b[0]-a[0])])
        self.torso()
        for side in (-1, 1):
            prefix = "Left" if side > 0 else "Right"
            for fore, leg in enumerate(form["legs"]):
                self.leg(prefix + ("Fore" if fore else "Hind"), side, leg, fore)
            if self.rex:
                self.arm(prefix + "Arm", side)
        shade(self.parts, form["legs"][0][-1] * .65)

    def part(self, label):
        part = Part(self.name + "_" + label)
        self.parts.append(part)
        return part

    def hide(self, t, a):
        z, y, width, depth = spline(self.body, t)
        pitch, = spline(self.angles, t)
        h, s = cos(a), sin(a)
        # Rounded rib cage, paired dorsal muscles, narrow vertebral ridge and
        # fine transverse creases around the throat and abdominal wall.
        groove = bump((abs(s)-.27)/.145) * max(0, h)
        keel = bump(s/.13) * max(0, h)
        ripple = sin(t*21.1 + h*2.7 + sin(a*5.3)) * smooth(.2, -.7, h)
        grain = cos(75.34*t + 11*sin(13*a) + 7*cos(19*a))
        relief = 1 + .033*groove + (.09 if self.duck else .044)*keel + .012*ripple + .006*grain
        width *= relief * (1 + .064*bump((h+.32)/.32))
        depth *= relief
        up = V((0, cos(pitch), -sin(pitch)))
        point = V((width*s, y, z)) + up*(depth*h)
        normal = (up*(width*h) + X*(depth*s)).normalized()
        # Countershading and a different broken camouflage pattern per animal.
        wave = .056*sin(4*t+1.8*a) + .027*grain
        v = h + wave
        dye = self.flank.lerp(self.back, smooth(.03, .94, v))
        dye = dye.lerp(self.cream, .80*smooth(-.22, -.93, v))
        phase = t*tau + .57*sin(t*2.1) + .19*grain
        if self.giant:
            # Giraffe-like amber islands on the flanks and neck.
            spot = cos(phase + 2.2*h) + cos(10*h + .7*sin(phase))
            dye = dye.lerp(self.brass, smooth(.46, 1.36, spot)*smooth(-.6, -.05, v)*.85)
            dye = dye.lerp(self.cream, .46*smooth(1.30, 1.94, spot)*smooth(-.35, .3, v))
        elif self.horns:
            bar = cos(phase - 2*h + .5*sin(7*h))
            dye = dye.lerp(self.stripe, smooth(-.27, .53, bar)*smooth(-.36, .5, v))
            dye = dye.lerp(self.brass, .77*bump((v-.47-.26*cos(phase))/.082))
        elif self.duck:
            bar = cos(phase*.81 + 2.1*h)
            dye = dye.lerp(self.stripe, smooth(-.41, .37, bar)*smooth(-.22, .51, v))
            dye = dye.lerp(self.cream, .68*bump((v+.05-.09*sin(t*3.2))/.089))
        else:
            bar = cos(phase*.86 + 3*h + .49*sin(h*8))
            dye = dye.lerp(self.stripe, smooth(-.08, .48, bar)*smooth(-.37, .46, v)*.9)
            dye = dye.lerp(self.brass, .31*bump((bar+.38)/.24)*smooth(-.26, .48, v))
        dye *= 1 + .1*grain + .09*ripple + .14*groove + .08*sin(11*a + phase)
        return point, normal, dye

    def torso(self):
        part = self.part("Body")
        rings = []
        steps = self.end*8
        for i in range(steps+1):
            row = []
            t = i/8
            for j in range(56):
                p, _, dye = self.hide(t, tau*j/56)
                row.append((p, dye, t/20))
            rings.append(row)
        # Round the tail tip and continue the hide into the skull socket.
        for i, offset, scale in [(0, -.042, .26), (-1, .16, .69)]:
            z, y, *_ = self.body[i]
            centre = V((0, y, z))
            ring = [(centre + (p-centre)*scale + V((0, 0, offset)), c, w)
                    for p, c, w in rings[i]]
            if i:
                rings.append(ring)
            else:
                rings.insert(0, ring)
        part.loft(rings)

        # Embedded keratin scutes. Each follows the same vertebra as its base.
        for i in range(4, steps-5, 2):
            t = i/8
            width = spline(self.body, t)[2]
            p, n, dye = self.hide(t, 0)
            size = min(width*.23, (self.hide(t+.25, 0)[0]-p).length*.65)
            height = size*(1.47 if self.giant else .86 if self.duck else .57)*(.96+.14*sin(i*1.9))
            point = n*height
            tint = dye.lerp(self.brass, .38 if self.duck or self.giant else .16)
            part.pipe([(p - n*size*.43, .58*size, .88*size, dye*.66, t/20),
                       (p, .71*size, size, dye, t/20),
                       (p + point*.64, .31*size, .68*size, tint, t/20),
                       (p + point, .084*size, .18*size, tint*1.24, t/20)], 8)
            if width < .26:
                continue
            for side in (-1, 1):
                # Two staggered rows of pebble scales below the spine.
                for row in range(2):
                    u = t + .13*row
                    a = side*(.56 + .44*row + .08*sin(i*.7 + row))
                    p, n, dye = self.hide(u, a)
                    r = min(size*.84, width*.082)*(.83 + .22*sin(i*1.3+row))
                    if self.horns:
                        r *= 1.35
                    tint = dye.lerp(self.cream, .44 if (i//2+row)%3 == 0 else .097)
                    part.pipe([(p - n*r*.55, .84*r, 1.32*r, dye*.68, u/20),
                               (p + n*r*.068, .78*r, 1.14*r, tint, u/20),
                               (p + n*r*.35, .39*r, .64*r, tint*1.1, u/20)], 6)

    def leg(self, name, side, leg, fore):
        width, hy, hz, ky, kz, ay, az, r = leg
        x = side*width

        def segment(bone, profile):
            rings = []
            thigh = bone == "Hip"
            for j in range((len(profile)-1)*2+1):
                t = j/2
                y, z, w, d = spline(profile, t)
                row = []
                for k in range(24):
                    a = tau*k/24
                    lateral, front = sin(a), cos(a)
                    outer = side*lateral
                    fleck = sin(17.31*j + sin(11*a)*24.2)
                    if thigh:
                        # Deltoid/quadriceps contours and the hollow behind the patella.
                        muscle = bump((front-.34+.18*sin(t))/.24) * max(0, outer)
                        radius = 1 + .11*muscle + .04*cos(a*4+t*.58)
                        bar = cos(3.6*t + 3*front + .5*fleck)
                        dye = self.flank.lerp(self.back, .76*smooth(5.7, .8, t))
                        dye = dye.lerp(self.stripe, .53*smooth(.01, .64, bar)*smooth(6, 2, t))
                    else:
                        tendon = bump((front-.69)/.21)
                        radius = 1 + .07*tendon + .032*cos(a*5+t*.19)
                        dye = self.flank.lerp(self.back, smooth(.6, 8.4, t))
                        dye *= (.97 + .10*cos(t*5 + .46*front)) * (1+.22*tendon)
                    radius += .012*fleck
                    dye = dye.lerp(self.cream, .14*smooth(-.1, -.96, outer))
                    dye *= .92 + .10*fleck + .09*outer
                    row.append(((x + lateral*r*w*radius, y, z + front*r*d*radius), dye, 1))
                rings.append(row)
            part = self.part(name+bone)
            part.loft(rings)

            def scale(i, j, size, stretch, warmth):
                # Orient raised scales to the local skin, with their roots
                # buried just below it so joints can rotate without showing gaps.
                j = (side*j) % 24
                p, tint, _ = rings[i][j]
                p = V(p)
                across = V(rings[i][(j+1)%24][0]) - V(rings[i][j-1][0])
                down = V(rings[i+1][j][0]) - V(rings[i-1][j][0])
                n = down.cross(across).normalized()
                size *= r
                gloss = tint.lerp(self.cream, warmth)
                part.pipe([(p - n*size*.48, .91*size, stretch*size, tint*.57, 1),
                           (p + n*size*.028, size, stretch*size, gloss*.91, 1),
                           (p + n*size*.206, .58*size, .61*stretch*size, gloss, 1)],
                          7, across)

            if thigh:
                for i, j in [(4, 6), (5, 4), (5, 8), (6, 6), (7, 5), (7, 7),
                             (8, 4), (8, 6), (9, 5), (10, 4), (11, 5)]:
                    scale(i, j, .103+.026*sin(i+2*j), .87, .055+.072*cos(i-j)**2)
            else:
                for i in range(8, 15):
                    scale(i, 0, .19+.03*sin(i), .52, .041+.019*cos(i))
                for i in [9, 11, 12, 14]:
                    scale(i, 4, .095, .85, .064)

        # Horizontal cross-sections retain volume at the swinging joints. Give
        # the predator and duckbill a heavier thigh and a pronounced backward hock.
        bulk = 1.24 if self.rex or (self.duck and not fore) else 1.07
        segment("Hip", [
            (hy+.76*r, hz, .14, .19),
            (hy+.58*r, hz, .61, .77),
            (hy+.21*r, hz, .90, 1.06*bulk),
            (hy*.75+ky*.25, hz*.86+kz*.14, 1.02, 1.20*bulk),
            (hy*.49+ky*.51, hz*.62+kz*.38, .98, 1.13*bulk),
            (hy*.22+ky*.78, hz*.31+kz*.69, .76, .94),
            (ky, kz, .63, .72),
            (ky-.32*r, kz, .54, .57),
            (ky-.55*r, kz, .18, .21),
        ])
        hock = kz*.44 + az*.56 - r*(.89 if self.rex else .18 if fore else .48)
        segment("Knee", [
            (ky+.48*r, kz, .19, .23),
            (ky+.25*r, kz, .53, .56),
            (ky, kz, .61, .68),
            (ky*.8+ay*.2, kz*.69+hock*.31, .65, .79),
            (ky*.61+ay*.39, kz*.29+hock*.71, .59, .67),
            (ky*.44+ay*.56, hock, .49, .57),
            (ky*.31+ay*.69, hock*.84+az*.16, .42, .48),
            (ky*.12+ay*.88, hock*.34+az*.66, .417, .42),
            (ay, az, .48, .49),
            (ay*.48, az, .31, .35),
        ])
        foot = self.part(name+"Foot")
        pad = []
        for h, w, d, z in [(1.67,.17,.24,0), (1.36,.50,.57,.01), (.93,.62,.70,.08),
                            (.43,.71,.78,.12), (.12,.69,.75,.12), (0,.55,.63,.12)]:
            pad.append([((x+r*w*sin(a), ay*h, az+r*(z+d*cos(a))),
                         self.back.lerp(self.horn, smooth(.89, 0, h)*.74)*(.91+.09*cos(8*a)), 1)
                        for a in (tau*j/24 for j in range(24))])
        foot.loft(pad)

        # Spread the three weight-bearing toes. Long knuckles and downward
        # curving talons on the predator, short broad nails on the grazers.
        for digit in (-1, 0, 1):
            length = r*((1.59 if self.rex else 1.09) - .16*abs(digit))
            spread = digit*r*(.72 if self.rex else .59)
            toe = []
            for t, y, w, d in [(.07,.65,.22,.51), (.3,.65,.29,.67), (.47,.56,.255,.57),
                               (.53,.55,.23,.51), (.63,.58,.255,.59), (.74,.54,.22,.48),
                               (.79,.55,.18,.42)]:
                tint = self.back.lerp(self.flank, .29+.21*cos(28*t))
                toe.append([((x + spread*(.27+t) + w*r*sin(a), max(0, (y+d*cos(a))*ay),
                              az+t*length), tint*(.79+.21*cos(a)), 1)
                            for a in (tau*j/12 for j in range(12))])
            foot.loft(toe)
            nail = []
            for t, y, w, d, shine in [(.70,.51,.19,.39,.05), (.8,.57,.21,.47,.28),
                                      (.91,.43,.16,.39,.47), (1,.16,.02,.091,.74)]:
                if not self.rex:
                    w, y, d = max(w, .138), max(.36, y), max(.29, d)
                nail.append([((x + spread*(.27+t) + w*r*sin(a), (y+d*cos(a))*ay, az+t*length),
                              self.horn.lerp(self.edge, shine*(.58+.31*cos(a)+.08*sin(5*a))), 1)
                             for a in (tau*j/12 for j in range(12))])
            foot.loft(nail)
        if self.rex:
            foot.pipe([(V((x-side*dx, y, az+dz)), w, w, colour, 1)
                       for dx, y, dz, w, colour in [(.17,.58,-.21,.11,self.back),
                                                   (.26,.47,-.32,.075,self.horn),
                                                   (.31,.33,-.36,.01,self.edge)]], 10)

    def arm(self, name, side):
        arm = self.part(name)
        arm.pipe([(V((x*side, y, z)), w, w*1.12, self.flank.lerp(self.back, tone), 1)
                  for x, y, z, w, tone in [(.45,3.08,1.66,.09,.7), (.53,2.94,1.65,.235,.41),
                                           (.67,2.67,1.52,.192,.14), (.76,2.505,1.465,.139,.25),
                                           (.805,2.365,1.505,.125,.49), (.82,2.31,1.655,.12,.41),
                                           (.8,2.32,1.79,.085,.32), (.79,2.31,1.90,.107,.44),
                                           (.775,2.29,1.96,.081,.61)]], 16)
        for i in (-1, 1):
            arm.pipe([(V((side*(.775+i*dx), y, z)), w, w, tint, 1)
                      for dx, y, z, w, tint in [(.047,2.31,1.91,.059,self.back),
                                                (.075,2.28,2,.057,self.flank),
                                                (.093,2.25,2.038,.054,self.horn),
                                                (.111,2.19,2.099,.038,self.horn.lerp(self.edge,.29)),
                                                (.117,2.09,2.13,.005,self.edge)]], 10)


def shade(parts, reach):
    # Bake only local occlusion. Wide cast shadows belong to the moving rig.
    verts, faces = [], []
    for part in parts:
        mesh = part.mesh
        mesh.from_pydata(part.verts, [], part.faces)
        mesh.update()
        mesh.shade_smooth()
        offset = len(verts)
        verts.extend(part.verts)
        faces.extend([[index+offset for index in face] for face in part.faces])
    tree = BVHTree.FromPolygons(verts, faces)
    rays = []
    for i in range(32):
        z = (i+.5)/16 - 1
        r = sqrt(1-z*z)
        rays.append(V((r*cos(i*2.4), r*sin(i*2.4), z)))
    for part in parts:
        mesh = part.mesh
        paint = mesh.color_attributes.new("Skin", "FLOAT_COLOR", "POINT")
        for v, (r, g, b, w) in zip(mesh.vertices, part.dyes):
            n = v.normal
            start = v.co + n*.002
            shade = 0
            for ray in rays:
                incidence = ray.dot(n)
                if incidence > .1:
                    d = tree.ray_cast(start, ray, reach)[3]
                    if d is not None:
                        shade += incidence*(1-d/reach)
            gain = (1-min(.59, .094*shade))*(.94 + .06*n.z)
            paint.data[v.index].color = (r*gain, g*gain, b*gain, w)


for species, form in measurements().items():
    animal = Animal(species, form)
    print(species, sum(len(p.verts) for p in animal.parts), "vertices")

bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_vertex_color="ACTIVE",
                          export_yup=True, export_animations=False, export_texcoords=False)
print(OUT.name, OUT.stat().st_size, "bytes")
