"""Original props and flora models for Colonia: trees, small props, resource pieces, a buoy and a snare.

    blender --background --factory-startup --python-exit-code 1 --python scripts/colonia-props.py -- --preview .scratch/props/sheet.png

Writes client/src/colonia/assets/props.glb and props.json. --only a,b,c narrows the preview only.
The game recolours trees per climate (trunk / leaf / leaf2), the buoy by team (team / trim / dark) and the
snare by post / web / bundle; the remaining roles are used at their default colours.
"""

import math
import sys
from pathlib import Path

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from colonia_kit import ASSETS, TAU, Model, export_glb, only_names, preview_path, render_sheet, reset_scene, script_args  # noqa: E402

TREE = {"trunk": "#6a4321", "leaf": "#169c2d", "leaf2": "#26ba39"}
WOOD = {"bark": "#6a4321", "wood": "#d6a670"}
CRYSTAL = {"crystal": "#e879f9", "crystal2": "#6cecff"}
APHID = {"eye": "#101418", "dark": "#78350f", "mid": "#ff9f1c", "light": "#fff6a1", "pale": "#fde68a"}
BERRY = {"berry": "#3b0764", "leaf": "#22a84a"}
FISH = {"body": "#38bdf8", "fin": "#fb923c"}
CROISSANT = {"crust": "#d97706", "crust2": "#f59e0b"}
BUOY = {"team": "#dc2626", "trim": "#f8fafc", "dark": "#334155"}
SNARE = {"post": "#475569", "web": "#7dd3fc", "bundle": "#38bdf8"}


def vring(n, r, z, phase=0.0):
    """n points around a circle of radius r at height z, counter-clockwise seen from above."""
    return [(math.cos(phase + TAU * j / n) * r, math.sin(phase + TAU * j / n) * r, z) for j in range(n)]


def leaf_plate(m, origin, ang_deg, length, width, droop, role="leaf", thick=0.022):
    """Planar leaf quad rooted at origin, pointing along ang_deg in XY, widest half way and drooping to the tip."""
    a = math.radians(ang_deg)
    ca, sa = math.cos(a), math.sin(a)

    def P(u, v):
        return (origin[0] + u * ca - v * sa, origin[1] + u * sa + v * ca, origin[2] - droop * u / length)

    pts = [P(0.0, 0.0), P(0.45 * length, -width / 2), P(length, 0.0), P(0.45 * length, width / 2)]
    m.plate(pts, thick, role)


# ---------------------------------------------------------------- trees


def tree_pine():
    """Conifer: short trunk under three offset, slightly irregular cone tiers; the top tier is the lighter leaf2."""
    m = Model("tree_pine", TREE)
    m.cyl((0, 0, 0), (0.01, 0.0, 0.26), 0.045, "trunk", r1=0.03, sides=5)
    m.cone((0.0, 0.0, 0.13), (0.035, 0.02, 0.52), 0.21, "leaf", sides=7, phase=0.2)
    m.cone((-0.015, 0.01, 0.35), (-0.03, 0.0, 0.77), 0.165, "leaf", sides=7, phase=0.8)
    m.cone((0.01, -0.01, 0.58), (0.02, 0.01, 1.0), 0.12, "leaf2", sides=6, phase=0.1)
    m.anchor("top", (0.02, 0.01, 1.0))
    return m


def tree_oak():
    """Broadleaf: trunk forking into two branches under three faceted clumps; the top clump is leaf2."""
    m = Model("tree_oak", TREE)
    m.cyl((0, 0, 0), (0.0, 0.0, 0.30), 0.088, "trunk", r1=0.058, sides=5)
    m.cone((-0.01, 0.0, 0.23), (-0.17, 0.01, 0.52), 0.055, "trunk", sides=3)
    m.cone((0.01, 0.01, 0.22), (0.17, 0.02, 0.49), 0.052, "trunk", sides=3)
    m.ball((-0.17, 0.02, 0.56), (0.17, 0.16, 0.16), "leaf", segs=5, rings=3, rot=(0, 0, 36))
    m.ball((0.175, 0.03, 0.53), (0.165, 0.155, 0.145), "leaf", segs=5, rings=3)
    m.ball((0.0, 0.0, 0.80), (0.215, 0.20, 0.20), "leaf2", segs=6, rings=3)
    m.anchor("top", (0.0, 0.0, 1.0))
    return m


def tree_cone():
    """Slim cypress: short trunk under a tight stack of five narrowing cones; the upper tiers are leaf2."""
    m = Model("tree_cone", TREE)
    m.cyl((0, 0, 0), (0, 0, 0.15), 0.042, "trunk", r1=0.034, sides=4)
    tiers = [(0.08, 0.21, 0.36, "leaf", 6), (0.20, 0.195, 0.54, "leaf", 5), (0.34, 0.165, 0.72, "leaf", 5),
             (0.48, 0.135, 0.88, "leaf2", 5), (0.64, 0.102, 1.0, "leaf2", 5)]
    for i, (z0, r, z1, role, sides) in enumerate(tiers):
        off = 0.012 if i % 2 else -0.012
        m.cone((0.0, 0.0, z0), (off, 0.0, z1), r, role, sides=sides, phase=0.3 * i)
    m.anchor("top", (-0.012, 0.0, 1.0))
    return m


def tree_palm():
    """Palm: gently curved four-sided trunk and six drooping fronds, alternating leaf and leaf2."""
    m = Model("tree_palm", TREE)
    crown = Vector((0.02, 0.0, 0.94))
    m.tube([(0.0, 0.0, 0.0), (-0.05, 0.0, 0.24), (-0.015, 0.0, 0.48), (0.045, 0.0, 0.72), crown],
           [0.066, 0.056, 0.047, 0.04, 0.034], "trunk", sides=4)
    fronds = [(0, 0.47, 0.33), (60, 0.45, 0.28), (120, 0.46, 0.31), (180, 0.47, 0.34), (240, 0.45, 0.28), (300, 0.46, 0.31)]
    for i, (deg, length, droop) in enumerate(fronds):
        a = math.radians(deg)
        ca, sa = math.cos(a), math.sin(a)
        w = 0.088

        def P(u, v):
            return (crown.x + u * ca - v * sa, crown.y + u * sa + v * ca, crown.z + 0.045 - droop * u / length)

        pts = [P(0.0, 0.0), P(0.45 * length, -w), P(length, 0.0), P(0.45 * length, w)]
        m.plate(pts, 0.02, "leaf" if i % 2 == 0 else "leaf2")
    m.anchor("top", (crown.x, 0.0, crown.z + 0.045))
    return m


# ---------------------------------------------------------------- small props


def prop_stump():
    """Cut stump: flared five-sided trunk, pale cut top and one axe notch on the camera-facing side."""
    m = Model("prop_stump", WOOD)
    rings = [vring(5, 0.42, 0.0, 0.2), vring(5, 0.30, 0.16, 0.2), vring(5, 0.265, 0.54, 0.25)]
    m.loft(rings, "bark")
    m.cone((0.0, 0.0, 0.50), (0.012, 0.0, 0.60), 0.228, "wood", sides=5, phase=0.45)
    n = Vector((0.7071, -0.7071, 0.0))
    m.cone(Vector((0.105, -0.105, 0.41)), Vector((0.105, -0.105, 0.41)) + n * 0.15 + Vector((0.0, 0.0, -0.01)),
           0.09, "wood", sides=4, phase=math.pi / 4)
    return m


def prop_log():
    """Fallen log lying along Y: six-sided bark trunk, pale cut ends and one branch stub on top."""
    m = Model("prop_log", WOOD)
    m.cyl((0, -0.50, 0.135), (0, 0.50, 0.128), 0.135, "bark", r1=0.128, sides=6, phase=math.pi / 6)
    m.cone((0, -0.498, 0.135), (0, -0.55, 0.135), 0.134, "wood", sides=6, phase=math.pi / 6)
    m.cone((0, 0.498, 0.128), (0, 0.552, 0.128), 0.127, "wood", sides=6, phase=math.pi / 6)
    m.cone((0.07, 0.08, 0.20), (0.26, 0.17, 0.37), 0.062, "bark", sides=5)
    return m


# ---------------------------------------------------------------- resource pieces


def prop_crystal():
    """Quartz cluster: a low cyan matrix rock carrying four leaning six-sided shards of different heights."""
    m = Model("prop_crystal", CRYSTAL)
    m.cone((0, 0, 0), (0.01, 0.0, 0.22), 0.30, "crystal2", sides=6, phase=0.3)
    shards = [
        ((-0.02, 0.0, 0.0), (-0.09, 0.04, 1.0), 0.135, "crystal"),
        ((-0.12, -0.03, 0.0), (-0.37, -0.08, 0.72), 0.105, "crystal"),
        ((0.11, 0.0, 0.0), (0.35, -0.07, 0.66), 0.10, "crystal"),
        ((0.02, 0.10, 0.0), (0.08, 0.33, 0.45), 0.08, "crystal2"),
    ]
    for base, tip, r, role in shards:
        m.cone(base, tip, r, role, sides=6, phase=0.2)
    m.anchor("top", (-0.09, 0.04, 1.0))
    return m


def prop_aphid():
    """Plump aphid facing -Y: two-tone faceted body, small dark head with black eyes, four thin legs, two cornicles."""
    m = Model("prop_aphid", APHID)
    body = Vector((0.0, 0.06, 0.44))
    head = Vector((0.0, -0.40, 0.43))
    m.ball(body, (0.33, 0.44, 0.35), lambda p: "pale" if p.z > 0.55 else ("light" if p.z < -0.55 else "mid"),
           segs=6, rings=4)
    m.ball(head, (0.17, 0.17, 0.165), "dark", segs=5, rings=3)
    for sx in (1, -1):
        d = Vector((0.52 * sx, -0.80, 0.30))
        m.cone(head + d * 0.13, head + d * 0.245, 0.062, "eye", sides=4, phase=math.pi / 4)
        m.tube([(0.25 * sx, -0.10, 0.36), (0.45 * sx, -0.22, 0.03)], [0.036, 0.024], "dark", sides=3)
        m.tube([(0.27 * sx, 0.20, 0.36), (0.44 * sx, 0.36, 0.03)], [0.036, 0.024], "dark", sides=3)
        m.cone((0.10 * sx, 0.42, 0.55), (0.20 * sx, 0.70, 0.86), 0.05, "dark", sides=4)
    m.anchor("head", (0.0, -0.57, 0.43))
    return m


def prop_berry():
    """Blackberry: nine faceted dark drupelets in a plump cluster with two green leaves on top."""
    m = Model("prop_berry", BERRY)
    drupelets = []
    for j in range(3):
        a = math.radians(90 + 120 * j)
        drupelets.append((math.cos(a) * 0.125, math.sin(a) * 0.125, 0.115, 0.118))
    for j in range(4):
        a = math.radians(45 + 90 * j)
        drupelets.append((math.cos(a) * 0.15, math.sin(a) * 0.15, 0.24, 0.122))
    drupelets += [(0.085, 0.045, 0.36, 0.115), (-0.085, -0.03, 0.365, 0.118)]
    for x, y, z, rr in drupelets:
        m.ball((x, y, z), (rr, rr, rr), "berry", segs=5, rings=2)
    leaf_plate(m, (0.0, 0.0, 0.50), 10.0, 0.36, 0.20, 0.08)
    leaf_plate(m, (-0.01, 0.0, 0.505), 168.0, 0.30, 0.17, 0.07)
    m.anchor("top", (0.0, 0.0, 0.52))
    return m


def prop_fish():
    """Fish standing upright (dorsal up), length along X, head toward +X: faceted body with orange fin plates."""
    m = Model("prop_fish", FISH)
    m.ball((0.0, 0.0, 0.34), (0.40, 0.155, 0.215), "body", segs=7, rings=4)
    y = -0.02
    m.plate([(-0.58, y, 0.08), (-0.33, y, 0.24), (-0.33, y, 0.46), (-0.60, y, 0.62)], 0.04, "fin")      # tail
    m.plate([(-0.16, y, 0.47), (0.14, y, 0.50), (-0.05, y, 0.72)], 0.035, "fin")                        # dorsal
    m.plate([(-0.24, y, 0.19), (-0.12, y, 0.0), (0.04, y, 0.15)], 0.035, "fin")                         # ventral
    m.plate([(0.17, -0.125, 0.36), (-0.03, -0.125, 0.33), (0.02, -0.10, 0.14)], 0.04, "fin")            # pectoral
    m.anchor("mouth", (0.40, 0.0, 0.34))
    return m


def prop_croissant():
    """Croissant lying flat, horns along Y: a six-sided swept crescent with alternating lighter and darker rolls."""
    m = Model("prop_croissant", CROISSANT)
    spine = [(-0.24, -0.50, 0.04), (-0.02, -0.34, 0.10), (0.22, -0.16, 0.145), (0.30, 0.0, 0.165),
             (0.22, 0.16, 0.145), (-0.02, 0.34, 0.10), (-0.24, 0.50, 0.04)]
    radii = [0.03, 0.088, 0.13, 0.155, 0.13, 0.088, 0.03]
    bands = ["crust2", "crust", "crust2", "crust2", "crust", "crust2"]
    m.tube(spine, radii, lambda band, j: bands[band], sides=6)
    return m


# ---------------------------------------------------------------- buildings


def bldg_buoy():
    """Navigation buoy: red float drum, white/red/white tower, dark lantern deck and a white lamp on top."""
    m = Model("bldg_buoy", BUOY)
    m.cyl((0, 0, 0), (0, 0, 0.22), 0.245, "team", r1=0.215, sides=8, phase=math.pi / 8)
    bands = ["trim", "team", "trim", "dark"]
    rings = [vring(6, r, z, phase=-math.pi / 12) for z, r in
             [(0.20, 0.16), (0.38, 0.145), (0.52, 0.13), (0.68, 0.115), (0.86, 0.098)]]
    m.loft(rings, lambda band, j: bands[band])
    m.ball((0, 0, 0.915), (0.075, 0.075, 0.085), "trim", segs=4, rings=2)
    m.anchor("lamp", (0.0, 0.0, 1.0))
    m.extent("radius", 0.245)
    return m


def bldg_snare():
    """Spider snare: two end posts, a star-cut web plate in the XZ plane facing front and a silk bundle at the hub."""
    m = Model("bldg_snare", SNARE)
    for sx in (-1, 1):
        m.cyl((0.44 * sx, 0.0, 0.0), (0.435 * sx, 0.0, 0.60), 0.062, "post", r1=0.045, sides=6, phase=math.pi / 6)
    hub = Vector((0.0, 0.0, 0.32))
    pts = []
    for i in range(16):
        a = TAU * i / 16
        k = 1.0 if i % 2 == 0 else 0.76
        pts.append((math.cos(a) * 0.40 * k, -0.015, hub.z + math.sin(a) * 0.25 * k))
    m.plate(pts, 0.03, "web")
    m.ball((0.0, -0.012, 0.32), (0.135, 0.115, 0.142), "bundle", segs=7, rings=4)
    m.anchor("hub", tuple(hub))
    return m


def build():
    return [
        tree_pine(), tree_oak(), tree_cone(), tree_palm(),
        prop_stump(), prop_log(),
        prop_crystal(), prop_aphid(), prop_berry(), prop_fish(), prop_croissant(),
        bldg_buoy(), bldg_snare(),
    ]


if __name__ == "__main__":
    reset_scene()
    models = build()
    export_glb(ASSETS / "props.glb", models)
    out = preview_path()
    if out:
        args = script_args()
        cols = int(args[args.index("--cols") + 1]) if "--cols" in args else 5
        cell = int(args[args.index("--cell") + 1]) if "--cell" in args else 310
        keep = only_names()
        render_sheet(out, [m for m in models if not keep or m.name in keep], cols=cols, cell=cell)
