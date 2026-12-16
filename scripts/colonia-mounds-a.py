"""Original mound models for Colonia, group mounds A.

Anthill, timber and grotto city pieces plus the shared market workshop (mound_shop), pavilion (mound_embassy)
and bug-idol monument (mound_park).

    blender --background --factory-startup --python-exit-code 1 --python scripts/colonia-mounds-a.py -- --preview .scratch/mounds-a/sheet.png

Writes client/src/colonia/assets/mounds-a.glb and mounds-a.json. Every model stands on z = 0, faces -Y and is
authored with its height as its largest extent, every vertex within 0.5 (0.42 for the park) of the vertical axis
through its bounding-box centre, so the city's front-right garrison court stays clear (buildCityGroup in
client/src/colonia/meshes3d.js). Keeps have their highest point within 0.12 of the axis for the flag pole.
With --preview the main sheet is written, plus <preview>-small.png and <preview>-back.png unless --only narrows it.
"""

import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from colonia_kit import ASSETS, TAU, Model, Vector, export_glb, frame, only_names, preview_path, render_sheet, reset_scene, script_args  # noqa: E402

# Roles in slice order. Only the roles a model actually uses are declared on it.
ANTHILL = {"base": "#7a4f2d", "wall": "#9c6b3d", "alt": "#b9834e", "roof": "#c8371f", "trim": "#451a03", "glow": "#fde68a", "door": "#2a1206"}
TIMBER = {"base": "#4d341f", "wall": "#6b4728", "alt": "#855a34", "roof": "#19993c", "trim": "#3c7a35", "glow": "#d9f99d", "door": "#2a1a0e"}
GROTTO = {"stone": "#4b5e85", "crystal": "#38bdf8", "crystal2": "#f59e0b", "cap": "#38bdf8", "stem": "#cbd5e1", "glow": "#fef08a"}
SHOP = {"wall": "#c78942", "alt": "#e8d9b0", "trim": "#451a03", "door": "#2a1206", "glow": "#fde68a", "gold": "#f8c630"}
EMBASSY = {"wall": "#f8fafc", "alt": "#e2e8f0", "trim": "#64748b", "door": "#334155", "gold": "#f8c630"}
PARK = {"stone": "#94a3b8", "gold": "#f8c630"}

TRI_CAPS = {
    "mound_anthill_keep": 260, "mound_anthill_brood": 160, "mound_anthill_cocoon": 160,
    "mound_timber_keep": 260, "mound_timber_hive": 160, "mound_timber_spire": 160,
    "mound_grotto_keep": 260, "mound_grotto_shroom": 160, "mound_grotto_spire": 160,
    "mound_shop": 140, "mound_embassy": 140, "mound_park": 120,
}


# ---------------------------------------------------------------- helpers
def subset(palette, *names):
    return {name: palette[name] for name in names}


def front_phase(sides):
    """Phase that centres side j = 0 on the front (-Y)."""
    return -math.pi / 2 - math.pi / sides


def spokes(sides, r, z, rng=None, rj=0.0, zj=0.0, phase=0.0, ox=0.0, oy=0.0, sx=1.0, sy=1.0, centre=True):
    """One ring of a loft: sides points CCW round (ox, oy) at height z, radii jittered by rj, heights by zj."""
    pts = []
    for j in range(sides):
        a = TAU * j / sides + phase
        k = 1 + (rng.uniform(-rj, rj) if rng and rj else 0.0)
        zz = z + (rng.uniform(-zj, zj) if rng and zj else 0.0)
        pts.append(Vector((ox + math.cos(a) * r * k * sx, oy + math.sin(a) * r * k * sy, zz)))
    if centre:
        cx = sum(p.x for p in pts) / sides
        cy = sum(p.y for p in pts) / sides
        for p in pts:
            p.x -= cx
            p.y -= cy
    return pts


def disc(m, p, normal, r, role, sides=6, back=0.06, front=0.04, r1=None, phase=0.0):
    """Round window, door or hole: a short closed cylinder poking out along normal from point p."""
    n = Vector(normal).normalized()
    p = Vector(p)
    m.cyl(p - n * back, p + n * front, r, role, r1=r1, sides=sides, phase=phase)


def stud(m, p, normal, r, h, role, sides=4, phase=0.0, sink=0.3):
    """Small pointed stud (diamond window, glow spot, lantern) sitting on a surface at p."""
    n = Vector(normal).normalized()
    p = Vector(p)
    m.cone(p - n * r * sink, p + n * h, r, role, sides=sides, phase=phase)


def arch(m, cx, y, z0, w, h, peak, thick, role, tilt=0.0):
    """Round-topped doorway on the front plane: 5-point arch plate, thickened away from the viewer."""
    mk = m.mark()
    pts = [(cx - w, y, z0), (cx + w, y, z0), (cx + w, y, z0 + h), (cx, y, z0 + h + peak), (cx - w, y, z0 + h)]
    m.plate(pts, thick, role)
    if tilt:
        m.rotate("X", tilt, pivot=(cx, y, z0), mark=mk)


def facet_stud(m, rings, b, j, r, h, role, sink=0.8):
    """Stud planted on the centre of face (band b, side j) of a loft."""
    n = len(rings[b])
    a0, a1, c0, c1 = rings[b][j], rings[b][(j + 1) % n], rings[b + 1][j], rings[b + 1][(j + 1) % n]
    c = (a0 + a1 + c0 + c1) / 4
    nrm = (a1 - a0).cross(c0 - a0).normalized()
    stud(m, c, nrm, r, h, role, sides=4, phase=0.0, sink=sink)


def column(m, base, tip, r, shaft, tip_role, profile, sides=6, phase=0.0, tip_k=0.34):
    """One faceted crystal: a closed prism following profile [(t, radius factor)...] from base towards tip,
    capped by a pointed cone of tip_role."""
    base, tip = Vector(base), Vector(tip)
    axis = tip - base
    x, y = frame(axis, phase)
    rings = []
    for t, k in profile:
        c = base + axis * t
        rings.append([c + (x * math.cos(TAU * j / sides) + y * math.sin(TAU * j / sides)) * (r * k) for j in range(sides)])
    m.loft(rings, shaft)
    c0 = base + axis * (1.0 - tip_k - 0.06)
    m.cone(c0, tip, r * 0.64, tip_role, sides=sides, phase=phase)


def crystal_profile(n, tip_k):
    if n == 4:
        return [(0.0, 0.86), (0.28, 1.14), (0.64, 1.0), (1.0 - tip_k, 0.72)]
    return [(0.0, 0.90), (0.36, 1.15), (1.0 - tip_k, 0.72)]


# ---------------------------------------------------------------- anthill
def anthill_keep():
    """Tall lumpy mud tower: stacked irregular rings narrowing to a crater rim, arched entrance, foot pebbles."""
    rng = random.Random(1101)
    m = Model("mound_anthill_keep", ANTHILL)
    n, ph = 8, front_phase(8)
    prof = [
        (0.62, 0.00, 0.05, 0.0), (0.60, 0.18, 0.065, 0.03), (0.54, 0.43, 0.075, 0.035),
        (0.475, 0.70, 0.07, 0.035), (0.36, 0.96, 0.065, 0.03), (0.27, 1.18, 0.05, 0.025),
        (0.165, 1.36, 0.03, 0.015), (0.145, 1.46, 0.02, 0.006), (0.065, 1.365, 0.0, 0.0),
    ]
    bands = ["base", "wall", "wall", "alt", "alt", "roof", "roof", "trim"]
    rings = []
    for i, (r, z, rj, zj) in enumerate(prof):
        twist = 0.0 if i >= 6 else rng.uniform(-0.05, 0.05)
        rings.append(spokes(n, r, z, rng, rj, zj, ph + twist))
    m.loft(rings, lambda b, j: bands[b])
    # arched entrance low on the front, following the outward lean of the mud
    arch(m, 0.0, -0.605, 0.055, 0.21, 0.23, 0.145, 0.24, "trim", tilt=-9)
    arch(m, 0.0, -0.64, 0.055, 0.15, 0.18, 0.11, 0.10, "door", tilt=-9)
    # two glowing slit windows over the door
    for sx in (-1, 1):
        stud(m, (sx * 0.135, -0.45, 0.67), (0, -0.95, 0.31), 0.065, 0.06, "glow", sides=4, phase=0.0, sink=0.3)
    # pebble lumps around the foot
    for ang, dist, rr, role in ((205, 0.56, (0.115, 0.10, 0.095), "base"),
                                (335, 0.57, (0.10, 0.115, 0.085), "alt"),
                                (72, 0.56, (0.10, 0.10, 0.08), "base")):
        a = math.radians(ang)
        m.rock((math.cos(a) * dist, math.sin(a) * dist, rr[2] * 0.45), rr, role, rng, segs=4, rings=2, rough=0.16, floor=0.0)
    return m


def anthill_brood():
    """Squat mud dome under a cracked, patched roof with a round door and two glowing round windows."""
    rng = random.Random(1202)
    m = Model("mound_anthill_brood", ANTHILL)
    n, ph = 8, front_phase(8)
    prof = [
        (0.46, 0.00, 0.03, 0.0), (0.455, 0.24, 0.03, 0.02), (0.425, 0.56, 0.025, 0.018),
        (0.485, 0.625, 0.02, 0.012), (0.385, 0.87, 0.025, 0.018), (0.20, 1.045, 0.015, 0.01),
    ]
    rings = []
    for i, (r, z, rj, zj) in enumerate(prof):
        twist = 0.0 if i >= 3 else rng.uniform(-0.04, 0.04)
        rings.append(spokes(n, r, z, rng, rj, zj, ph + twist))

    def role(b, j):
        if b == 2:
            return "trim"  # shadowed underside of the roof lip
        if b in (3, 4) and j == 2:
            return "trim"  # dark crack running up the right side of the roof
        if b == 0:
            return "base"
        if b == 1:
            return "wall"
        return "roof"

    m.loft(rings, role)
    # round doorway on the front wall
    disc(m, (0.0, -0.415, 0.30), (0, -1, 0), 0.135, "door", sides=6, back=0.10, front=0.045)
    # two glowing round windows on the facets either side of the door
    for sx, ang in ((1, -45.0), (-1, 225.0)):
        a = math.radians(ang)
        rw = 0.414
        disc(m, (math.cos(a) * rw, math.sin(a) * rw, 0.30), (math.cos(a), math.sin(a), 0.10), 0.08, "glow",
             sides=5, back=0.08, front=0.035, phase=math.radians(234))
    # patched plate on the front-right roof facet
    A, B = rings[3][1], rings[3][2]
    C, D = rings[4][1], rings[4][2]
    c = (A + B + C + D) / 4
    nrm = (B - A).cross(C - A).normalized()
    if nrm.z < 0:
        nrm = -nrm
    m.plate([c + (P - c) * 0.66 + nrm * 0.022 for P in (A, B, D, C)], 0.05, "alt")
    return m


def anthill_cocoon():
    """Three pale silk cocoons half buried in a low mud lump, with a couple of dark clods at the foot."""
    rng = random.Random(1303)
    m = Model("mound_anthill_cocoon", subset(ANTHILL, "base", "wall", "alt", "trim"))
    n, ph = 7, front_phase(7)
    prof = [(0.36, 0.00, 0.035, 0.0), (0.345, 0.13, 0.035, 0.02), (0.275, 0.27, 0.04, 0.02), (0.15, 0.37, 0.03, 0.012)]
    rings = [spokes(n, r, z, rng, rj, zj, ph, sx=1.0, sy=0.88) for r, z, rj, zj in prof]
    bands = ["base", "wall", "wall"]
    m.loft(rings, lambda b, j: bands[b])
    for c, rad, rot in (
        ((-0.12, -0.06, 0.54), (0.125, 0.125, 0.28), (10, -28, 6)),
        ((0.12, -0.08, 0.55), (0.12, 0.12, 0.28), (8, 26, -8)),
        ((0.0, 0.13, 0.56), (0.115, 0.115, 0.27), (-28, 4, 0)),
    ):
        m.ball(c, rad, "alt", segs=6, rings=3, rot=rot)
    for c, rad in (((-0.26, -0.14, 0.03), (0.075, 0.065, 0.06)), ((0.27, 0.08, 0.03), (0.07, 0.075, 0.055))):
        m.rock(c, rad, "trim", rng, segs=4, rings=2, rough=0.15, floor=0.0)
    return m


# ---------------------------------------------------------------- timber
def timber_keep():
    """Mushroom cottage: stout stem walls, broad green cap with glowing gills underneath, crooked chimney,
    round door and round glowing window."""
    rng = random.Random(2101)
    m = Model("mound_timber_keep", TIMBER)
    sn, sph = 7, front_phase(7)
    stem = [(0.42, 0.0, 0.03, 0.0), (0.365, 0.14, 0.03, 0.02), (0.33, 0.76, 0.03, 0.0)]
    m.loft([spokes(sn, r, z, rng, rj, zj, sph) for r, z, rj, zj in stem],
           lambda b, j: "base" if b == 0 else "wall")
    cn, cph = 8, front_phase(8)
    cap = [
        (0.27, 0.68, 0.02, 0.0), (0.655, 0.635, 0.022, 0.012), (0.705, 0.745, 0.018, 0.012),
        (0.65, 0.95, 0.025, 0.018), (0.515, 1.17, 0.025, 0.018), (0.325, 1.36, 0.02, 0.012), (0.125, 1.50, 0.012, 0.0),
    ]
    crings = []
    for i, (r, z, rj, zj) in enumerate(cap):
        twist = 0.0 if i == 6 else rng.uniform(-0.05, 0.05)
        crings.append(spokes(cn, r, z, rng, rj, zj, cph + twist))
    m.loft(crings, lambda b, j: "glow" if b in (0, 1) else "roof")
    # round door with a dark frame
    disc(m, (0.0, -0.305, 0.29), (0, -1, 0), 0.20, "trim", sides=6, back=0.07, front=0.035)
    disc(m, (0.0, -0.305, 0.29), (0, -1, 0), 0.145, "door", sides=6, back=0.07, front=0.058)
    # round glowing window beside the door
    disc(m, (0.245, -0.222, 0.48), (0.72, -0.69, 0.0), 0.10, "glow", sides=5, back=0.12, front=0.035, phase=math.radians(234))
    # slightly crooked chimney poking out of the cap's right shoulder
    m.tube([(0.42, 0.10, 0.96), (0.50, 0.115, 1.10), (0.515, 0.12, 1.25), (0.575, 0.125, 1.34), (0.615, 0.13, 1.40)],
           [0.115, 0.095, 0.085, 0.088, 0.075], "alt", sides=5)
    return m


def timber_hive():
    """Woven skep hive on a stump, with a landing board and a dark entrance."""
    rng = random.Random(2202)
    m = Model("mound_timber_hive", subset(TIMBER, "base", "wall", "alt", "trim", "door"))
    sn, sph = 7, front_phase(7)
    stump = [(0.40, 0.0, 0.03, 0.0), (0.375, 0.13, 0.025, 0.015), (0.355, 0.30, 0.02, 0.0)]
    m.loft([spokes(sn, r, z, rng, rj, zj, sph) for r, z, rj, zj in stump],
           lambda b, j: "base" if b == 0 else "wall")
    kn, kph = 6, front_phase(6)
    skep = [
        (0.36, 0.29, 0.02, 0.0), (0.46, 0.39, 0.022, 0.015), (0.415, 0.45, 0.02, 0.012),
        (0.455, 0.61, 0.022, 0.015), (0.40, 0.67, 0.02, 0.012), (0.36, 0.84, 0.02, 0.015),
        (0.26, 0.96, 0.018, 0.012), (0.11, 1.10, 0.0, 0.0),
    ]
    krings = []
    for i, (r, z, rj, zj) in enumerate(skep):
        # a little twist between the coils reads as weaving; the base and crown stay aligned
        twist = rng.uniform(-0.035, 0.035) if i in (1, 2, 3, 4) else 0.0
        krings.append(spokes(kn, r, z, rng, rj, zj, kph + twist))
    m.loft(krings, "alt")
    m.box((0.0, -0.40, 0.315), (0.26, 0.22, 0.055), "trim")
    disc(m, (0.0, -0.397, 0.405), (0, -1, 0.1), 0.085, "door", sides=5, back=0.09, front=0.035, phase=math.radians(234))
    return m


def timber_spire():
    """Paper wasp nest: stacked tiered paper cones with a pointed top, hanging from a crooked twig rooted in the ground."""
    m = Model("mound_timber_spire", subset(TIMBER, "base", "wall", "alt", "door"))
    m.tube([(-0.44, 0.05, 0.075), (-0.40, 0.05, 0.42), (-0.24, 0.04, 0.84), (0.04, 0.02, 1.10), (0.27, 0.02, 1.03)],
           [0.075, 0.062, 0.052, 0.046, 0.036], "base", sides=5)
    ox = 0.08
    n, ph = 6, front_phase(6)
    prof = [(0.13, 0.22), (0.33, 0.30), (0.20, 0.47), (0.31, 0.51), (0.17, 0.68), (0.25, 0.74), (0.125, 0.90), (0.05, 1.05)]
    rings = [spokes(n, r, z, None, 0.0, 0.0, ph, ox=ox) for r, z in prof]
    bands = ["wall", "wall", "alt", "wall", "alt", "wall", "alt"]
    m.loft(rings, lambda b, j: bands[b])
    # dark entrance hole on the lower front tier
    p = Vector((ox, -0.2295, 0.385))
    disc(m, p, (0, -0.794, 0.607), 0.075, "door", sides=5, back=0.06, front=0.028, phase=math.radians(234))
    return m


# ---------------------------------------------------------------- grotto
def grotto_keep():
    """Cluster of four crystal columns on a stone base, the tallest at the centre, each with a glowing tip."""
    rng = random.Random(3101)
    m = Model("mound_grotto_keep", subset(GROTTO, "stone", "crystal", "crystal2", "glow"))
    m.rock((0, 0, 0.11), (0.60, 0.56, 0.22), "stone", rng, segs=7, rings=3, rough=0.12, floor=0.0)
    column(m, (0.0, 0.0, 0.05), (0.03, -0.02, 1.62), 0.24, "crystal", "glow", crystal_profile(4, 0.34), tip_k=0.34, phase=0.2)
    column(m, (-0.30, 0.08, 0.06), (-0.46, 0.12, 1.15), 0.135, "crystal2", "glow", crystal_profile(3, 0.30), tip_k=0.30, phase=0.5)
    column(m, (0.30, -0.18, 0.06), (0.44, -0.27, 0.99), 0.13, "crystal", "glow", crystal_profile(3, 0.30), tip_k=0.30, phase=0.0)
    column(m, (0.06, 0.30, 0.06), (0.10, 0.46, 0.88), 0.115, "crystal2", "glow", crystal_profile(3, 0.30), tip_k=0.30, phase=0.3)
    # two small outlying shards
    m.cone((0.22, 0.20, 0.10), (0.34, 0.30, 0.62), 0.075, "crystal", sides=5)
    m.cone((-0.20, -0.22, 0.10), (-0.32, -0.34, 0.56), 0.075, "crystal2", sides=5)
    return m


def grotto_shroom():
    """Tall glowing mushroom/tree: slim stem, domed cap about 0.55 wide, glowing gills and spots."""
    rng = random.Random(3202)
    m = Model("mound_grotto_shroom", subset(GROTTO, "cap", "stem", "glow"))
    sn, sph = 6, front_phase(6)
    stem = [(0.15, 0.0, 0.05, 0.0), (0.085, 0.10, 0.03, 0.0), (0.068, 0.40, 0.03, 0.0), (0.08, 0.67, 0.02, 0.0)]
    m.loft([spokes(sn, r, z, rng, rj, zj, sph) for r, z, rj, zj in stem], "stem")
    cn, cph = 7, front_phase(7)
    cap = [
        (0.075, 0.685, 0.0, 0.0), (0.245, 0.655, 0.015, 0.008), (0.272, 0.715, 0.012, 0.006),
        (0.245, 0.85, 0.012, 0.008), (0.155, 0.955, 0.01, 0.006), (0.055, 1.00, 0.0, 0.0),
    ]
    crings = [spokes(cn, r, z, rng, rj, zj, cph) for r, z, rj, zj in cap]
    m.loft(crings, lambda b, j: "glow" if b == 0 else "cap")
    for b, j in ((2, 0), (2, 2), (3, 1), (3, 6)):
        facet_stud(m, crings, b, j, 0.05, 0.04, "glow")
    return m


def grotto_spire():
    """Smaller, sharper cluster of crystal shards leaning outward from a low stone base."""
    rng = random.Random(3303)
    m = Model("mound_grotto_spire", subset(GROTTO, "stone", "crystal", "crystal2", "glow"))
    m.rock((0, 0, 0.09), (0.46, 0.42, 0.19), "stone", rng, segs=6, rings=3, rough=0.10, floor=0.0)
    column(m, (0.0, 0.0, 0.05), (0.02, 0.01, 1.14), 0.115, "crystal", "glow", crystal_profile(3, 0.34), tip_k=0.34, phase=0.1)
    for base, tip, r, role, sides in (
        ((0.20, -0.12, 0.08), (0.44, -0.24, 0.68), 0.10, "crystal", 5),
        ((0.18, 0.14, 0.08), (0.38, 0.30, 0.63), 0.095, "crystal2", 5),
        ((0.0, 0.22, 0.08), (0.02, 0.44, 0.74), 0.10, "crystal", 5),
        ((-0.20, 0.10, 0.08), (-0.42, 0.22, 0.61), 0.095, "crystal", 5),
        ((-0.18, -0.14, 0.08), (-0.36, -0.28, 0.52), 0.09, "crystal2", 5),
        ((0.02, -0.24, 0.08), (0.04, -0.43, 0.48), 0.085, "crystal", 5),
    ):
        m.cone(base, tip, r, role, sides=sides)
    m.cone((-0.07, 0.03, 0.16), (-0.15, 0.05, 0.80), 0.07, "crystal2", sides=4)
    m.cone((0.08, 0.06, 0.16), (0.19, 0.12, 0.86), 0.065, "crystal", sides=4)
    m.rock((0.30, -0.14, 0.04), (0.10, 0.09, 0.08), "stone", rng, segs=4, rings=2, rough=0.15, floor=0.0)
    m.rock((-0.28, 0.16, 0.04), (0.09, 0.10, 0.07), "stone", rng, segs=4, rings=2, rough=0.15, floor=0.0)
    return m


# ---------------------------------------------------------------- shared
def shop():
    """Market workshop: squat body, fat chimney, open front with counter, gold roof."""
    m = Model("mound_shop", SHOP)
    m.box((0, 0, 0.33), (0.72, 0.64, 0.66), "wall")
    m.hip((0, 0, 0.66), (0.82, 0.74), 0.30, "gold", ridge=0.50, along="x")
    m.cyl((-0.19, 0.15, 0.78), (-0.19, 0.15, 1.15), 0.16, "wall", r1=0.135, sides=6)
    m.cyl((-0.19, 0.15, 1.15), (-0.19, 0.15, 1.22), 0.185, "trim", r1=0.17, sides=6)
    m.box((0, -0.325, 0.31), (0.48, 0.03, 0.34), "door")
    m.box((0, -0.39, 0.13), (0.58, 0.16, 0.11), "alt")
    m.box((0, -0.345, 0.51), (0.66, 0.13, 0.07), "trim")
    m.box((0, -0.338, 0.415), (0.44, 0.03, 0.07), "glow")
    for sx in (-1, 1):
        stud(m, (sx * 0.30, -0.32, 0.36), (0, -1, 0), 0.05, 0.05, "glow", sides=4, phase=0.0, sink=0.3)
    return m


def embassy():
    """Small white pavilion: stepped base, round body, gold dome roof and a stub of a flagpole."""
    m = Model("mound_embassy", EMBASSY)
    ph = front_phase(6)
    m.cyl((0, 0, 0.0), (0, 0, 0.07), 0.42, "trim", sides=6, phase=ph)
    m.cyl((0, 0, 0.07), (0, 0, 0.13), 0.35, "alt", sides=6, phase=ph)
    m.cyl((0, 0, 0.13), (0, 0, 0.56), 0.29, "wall", sides=6, phase=ph)
    roof = [(0.27, 0.55), (0.45, 0.60), (0.34, 0.78), (0.12, 0.90)]
    m.loft([spokes(6, r, z, None, 0.0, 0.0, ph) for r, z in roof], "gold")
    disc(m, (0.0, -0.25, 0.27), (0, -1, 0), 0.115, "door", sides=5, back=0.10, front=0.035, phase=math.radians(234))
    m.cyl((0, 0, 0.86), (0, 0, 1.09), 0.026, "trim", sides=4)
    m.cone((0, 0, 1.07), (0, 0, 1.17), 0.048, "gold", sides=4)
    return m


def park():
    """Monument: plump golden bug idol (dome over a ball, with antennae) on a slim stone pedestal."""
    m = Model("mound_park", PARK)
    m.box((0, 0, 0.045), (0.42, 0.42, 0.09), "stone")
    m.box((0, 0, 0.25), (0.22, 0.22, 0.34), "stone")
    m.box((0, 0, 0.445), (0.34, 0.34, 0.07), "stone")
    m.ball((0, 0.01, 0.69), (0.215, 0.235, 0.205), "gold", segs=7, rings=3)
    m.ball((0, -0.03, 0.865), (0.175, 0.185, 0.15), "gold", segs=7, rings=3)
    for s in (-1, 1):
        m.cone((s * 0.085, -s * 0.085, 0.985), (s * 0.17, -s * 0.17, 1.13), 0.034, "gold", sides=4)
    return m


def build():
    models = [
        anthill_keep(), anthill_brood(), anthill_cocoon(),
        timber_keep(), timber_hive(), timber_spire(),
        grotto_keep(), grotto_shroom(), grotto_spire(),
        shop(), embassy(), park(),
    ]
    for m in models:
        check(m)
    return models


# ---------------------------------------------------------------- checks and marks
def rgb(value):
    value = value.lstrip("#")
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def check(m):
    """Enforce the group's budgets and placement rules; raise on any violation."""
    lo, hi = m.bounds()
    cx, cy = (lo.x + hi.x) / 2, (lo.y + hi.y) / 2
    span = max(hi.x - lo.x, hi.y - lo.y, hi.z - lo.z)
    radial = max(math.hypot(v.x - cx, v.y - cy) for v in m.verts) / span
    radial_cap = 0.42 if m.name == "mound_park" else 0.5
    top = [v for v in m.verts if v.z >= hi.z - 0.02 * span]
    apex = max(math.hypot(v.x - cx, v.y - cy) for v in top) / span
    used = set(m.frole)
    problems = []
    if m.tris() > TRI_CAPS[m.name]:
        problems.append(f"{m.tris()} tris > {TRI_CAPS[m.name]}")
    if m.baked_verts() > 256:
        problems.append(f"{m.baked_verts()} baked verts > 256")
    if not 2 <= len(m.roles) <= 7:
        problems.append(f"{len(m.roles)} roles")
    missing = [r for r in m.roles if r not in used]
    if missing:
        problems.append(f"unused roles {missing}")
    if radial > radial_cap:
        problems.append(f"radial {radial:.3f} > {radial_cap}")
    if m.name.endswith("_keep") and apex > 0.12:
        problems.append(f"apex {apex:.3f} > 0.12 off axis")
    if lo.z < -1e-6:
        problems.append(f"dips below ground ({lo.z:.3f})")
    names = list(m.roles)
    for i in range(len(names)):
        for j in range(i + 1, len(names)):
            a, b = rgb(m.roles[names[i]]), rgb(m.roles[names[j]])
            if all(abs(a[k] - b[k]) <= 2 for k in range(3)):
                problems.append(f"roles {names[i]}/{names[j]} too close in colour")
    if span <= 0 or hi.z - lo.z != span:
        problems.append("height is not the largest extent")
    m.anchor("summit", (cx, cy, hi.z))
    m.extent("radius", radial)
    status = "ok" if not problems else "FAIL: " + "; ".join(problems)
    print(f"  check {m.name:<22} radial={radial:.3f} apex={apex:.3f} roles={len(m.roles)} {status}")
    if problems:
        raise ValueError(f"{m.name}: " + "; ".join(problems))


if __name__ == "__main__":
    reset_scene()
    models = build()
    export_glb(ASSETS / "mounds-a.glb", models)
    out = preview_path()
    if out:
        keep = only_names()
        shown = [m for m in models if not keep or m.name in keep]
        args = script_args()
        cols = int(args[args.index("--cols") + 1]) if "--cols" in args else min(4, len(shown))
        cell = int(args[args.index("--cell") + 1]) if "--cell" in args else 400
        render_sheet(out, shown, cols=cols, cell=cell)
        if not keep and "--cols" not in args:
            render_sheet(out.with_name(out.stem + "-small.png"), models, cols=6, cell=260)
            render_sheet(out.with_name(out.stem + "-back.png"), models, cols=4, cell=380, yaw=225.0, pitch=28.0)
