"""Build articulated chitin for Shaft 13. Run in Blender 4.5 or its bpy wheel.

Game coordinates look down +Z. Each vertex paints the relative contribution
of the specimen's three pigments (shadow, shell, markings) in linear light.
"""
from math import cos, sin, tau, pi
from pathlib import Path
import bpy

OUT = Path(__file__).resolve().parents[1] / 'client/src/valley/assets/shells.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)


class Shell:
    def __init__(self):
        self.vertices, self.faces, self.color = [], [], []

    def loft(self, rings, steps, sculpt):
        start = len(self.vertices)
        for row, ring in enumerate(rings):
            for j in range(steps):
                x, y, z, pigment = sculpt(*ring, j * tau / steps)
                self.vertices.append((x, -z, y))
                self.color.append((*pigment, 1))
                if row:
                    here = start + row * steps + j
                    nxt = start + row * steps + (j + 1) % steps
                    self.faces.append((here - steps, nxt - steps, nxt, here))
        self.faces.append(tuple(reversed(range(start, start + steps))))
        end = len(self.vertices)
        self.faces.append(tuple(range(end - steps, end)))

    def save(self, name):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        paint = mesh.color_attributes.new('Tint', 'FLOAT_COLOR', 'POINT')
        for datum, color in zip(paint.data, self.color):
            datum.color = color
        for poly in mesh.polygons:
            poly.use_smooth = len(poly.vertices) == 4
        bpy.context.collection.objects.link(bpy.data.objects.new(name, mesh))


def dome(z, r, rim, t):
    x, y = cos(t), sin(t)
    top = max(y, 0)
    keel = abs(cos(3*t)) ** 8 * top
    # A fluted gorget wraps around the higher, forward edge of the thorax.
    arch = r * (1 + .055 * keel)
    stripe = top * max(0, 1 - 7 * abs(abs(x) - .68))
    return (x * arch, y * arch + .06 * r, z - .14*(1-z*z)*top,
            (.27 - .15*y, (.66 + .34*y) * (1 - rim*.52), rim*.64 + stripe*.32 + keel*.12))


thorax = Shell()
thorax.loft([(-1,.15,0),(-.88,.58,0),(-.75,.74,.8),(-.61,.86,0),
             (-.35,.98,0),(.05,1,0),(.4,.91,0),(.6,.83,.1),(.68,.75,.65),
             (.72,.68,0),(.81,.69,.25),(.95,.46,0),(1,.16,0)], 32, dome)
thorax.save('Thorax')


def segment(z, r, lip, t):
    x, y = cos(t), sin(t)
    spot = max(0, 1 - 9*abs(abs(x)-.83)) * max(0, y)
    chevron = (1 - abs(x))**2 * max(0, y)
    return (x*r, y*r, z - (.108 * chevron + .035*y)*r,
            (.18-.13*y + .39 * (1-lip), (.53 + .19*y)*lip,
             (.26 * lip**3 + spot*lip + .23*chevron*lip)))


def striped(f):
    def stripe(*args):
        x, y, z, (a, b, c) = f(*args)
        k = max(0, 1 - 6*abs(abs(cos(args[-1])) - .5)) * max(0, sin(args[-1]))
        return x, y, z, (a, b*(1-.89*k), min(1,c+.88*k))
    return stripe


belly = Shell()
bands = []
for i in range(7):
    for k, height, paint in [(0, .89, .32),(.25, 1, 1),(.74, .99, .79)]:
        u = (i + k) / 7
        bands.append((2*u-1, (.06+.94*sin(pi*u)**.56)*height*(.84+.28*u), paint))
bands.append((1,.12,.37))
belly.loft(bands, 24, segment)
belly.save('Abdomen')
belly = Shell()
belly.loft(bands, 24, striped(segment))
belly.save('Banded')


def case(z, radius, rim, t):
    # The inner edge lies almost flush with the mirrored cover. Six raised
    # costae meet at the tip. Small pits sit in the intervening furrows.
    x, y = cos(t), sin(t)
    line = max(0, cos(24*t)) * max(0, y)
    pit = max(0, -cos(24*t)) * max(0, y) * max(0, cos(11*pi*z))
    shine = .21*line + .32*rim + max(0, x)**13*.55
    width = radius if x > 0 else radius**.34
    return (width*x, radius*y*(1 + .04*line - .026*pit), z,
            (.14-.09*y+.26*pit, (.7+.29*y-.41*pit)*(1-.5*rim), shine))


for name, sculpt in [('Elytron', case), ('Striped', striped(case))]:
    cover = Shell()
    cover.loft([(2*u-1, (.04+.96*sin(pi*u)**.49)*(.86+.28*u), abs(2*u-1)**8)
                for u in [i / 32 for i in range(33)]], 48, sculpt)
    cover.save(name)


def plate(z, radius, lip, t):
    x, y = cos(t), sin(t)
    edge = abs(x)**8
    return (radius*x*(1+.16*edge), radius*(y-.21*edge),
            z - edge*radius*.66, (.25-.18*y, .53+.3*y+.15*lip, .51*edge+.29*lip))


band = Shell()
band.loft([(-1,.42,0),(-.86,.9,1),(-.66,1,.13),(-.26,.99,0),
           (.35,.95,0),(.78,.78,.45),(1,.48,0)], 16, plate)
band.save('Carapace')


def shaft(z, r, band, t):
    return (r*cos(t), r*sin(t)*(1.1 if sin(t) > 0 else .89), z,
            (.31, .52+.25*sin(t), band*.6+.09*max(0, sin(t))))


for name, profile in [
    ('Femur', [(0,.41,0),(.07,.75,.35),(.29,1,0),(.62,.82,0),(.83,.52,0),
               (.88,.61,1),(.96,.58,.2),(1,.29,0)]),
    ('Tibia', [(0,.53,0),(.09,1,.25),(.22,.71,0),(.64,.49,0),(.8,.62,.85),
               (.9,.55,0),(1,.36,0)])]:
    limb = Shell()
    limb.loft(profile, 7, shaft)
    limb.save(name)


def barb(z, r, t):
    return (r*cos(t), r*sin(t) + 1.17*sin(pi*z)*z, z,
            (.11+.28*z, .47-.34*z, .17+.81*z))


tip = Shell()
tip.loft([(0,.64), (.15,.72), (.33,.6), (.51,.45), (.66,.35),
          (.82,.26), (.92,.16), (1,.02)], 12, barb)
tip.save('Barb')


def snout(z, r, y, t):
    rim = max(0, sin(t)) * cos(2*t)**6
    return (r*cos(t), y+r*sin(t)*.83, z, (.17, .6+sin(t)*.22, .18*rim))


nose = Shell()
nose.loft([(0,1,0),(.16,.98,.6),(.3,.9,.88),(.47,.77,1),(.66,.71,.88),
           (.8,.72,.42),(.9,.62,-.22),(.98,.62,-1.24),(1,.56,-2.01)], 20, snout)
nose.save('Rostrum')


bpy.ops.export_scene.gltf(filepath=str(OUT), export_format='GLB', export_vertex_color='ACTIVE',
                          export_yup=True, export_animations=False, export_texcoords=False)
