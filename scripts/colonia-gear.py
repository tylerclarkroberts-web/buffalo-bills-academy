"""Original gear and boats for Colonia: the kit a bug carries into its role and the hulls it sails in.

    blender --background --factory-startup --python-exit-code 1 --python scripts/colonia-gear.py -- --preview .scratch/gear.png

Writes client/src/colonia/assets/gear.glb and gear.json. Every model floats or is carried, so it has no ground
plane in its occlusion bake (Model.ground = False). The game recolours slices by role name: metal, wood, team
(the owner's colour), trim, dark, glow (see addRoleKit in client/src/colonia/units3d.js).

Orientation (Blender axes; the game sees -Y as its +Z, toward the camera):
    upright          sword, halberd, shield (face -Y), mortar, staff, lantern, banner
    lying along Y    spear (tip at -Y), pickaxe (head at -Y), cannon (muzzle at -Y)
    hull along Y     boats, bow at -Y
"""

from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from colonia_kit import ASSETS, Model, Vector, export_glb, only_names, preview_path, render_sheet, reset_scene  # noqa: E402

ROLES = {"metal": "#cbd5e1", "wood": "#8b5a2b", "team": "#c8371f", "trim": "#f8c630", "dark": "#334155", "glow": "#fef08a"}


def gear(name, *roles):
    m = Model(name, {r: ROLES[r] for r in roles})
    m.ground = False
    return m


def sword():
    m = gear("gear_sword", "metal", "wood", "trim")
    w, t = 0.055, 0.015
    ring = lambda z, k=1.0: [(-w * k, 0, z), (0, -t * k, z), (w * k, 0, z), (0, t * k, z)]
    m.loft([ring(0.25), ring(0.84), ring(1.0, 0.12)], "metal")
    m.box((0, 0, 0.235), (0.30, 0.06, 0.045), "trim")
    m.cyl((0, 0, 0.05), (0, 0, 0.22), 0.022, "wood", sides=5)
    m.ball((0, 0, 0.04), (0.036, 0.036, 0.036), "trim", segs=6, rings=3)
    return m


def spear():
    m = gear("gear_spear", "wood", "metal", "trim", "team")
    m.cyl((0, 0.5, 0), (0, -0.27, 0), 0.016, "wood", sides=5)
    dia = lambda y, w, t: [(w, y, 0), (0, y, t), (-w, y, 0), (0, y, -t)]
    m.loft([dia(-0.25, 0.018, 0.018), dia(-0.33, 0.05, 0.012), dia(-0.5, 0.006, 0.004)], "metal")
    m.cyl((0, -0.2, 0), (0, -0.26, 0), 0.026, "trim", sides=5)
    m.box((0, -0.15, -0.03), (0.012, 0.09, 0.06), "team")
    return m


def halberd():
    m = gear("gear_halberd", "wood", "metal", "team", "trim")
    m.cyl((0, 0, 0), (0, 0, 0.80), 0.017, "wood", sides=5)
    m.cone((0, 0, 0.80), (0, 0, 1.0), 0.024, "metal", sides=4)
    m.plate([(0.02, -0.01, 0.60), (0.13, -0.01, 0.50), (0.19, -0.01, 0.60), (0.19, -0.01, 0.72),
             (0.13, -0.01, 0.82), (0.02, -0.01, 0.72)], 0.02, "metal")
    m.plate([(-0.02, -0.01, 0.62), (-0.02, -0.01, 0.71), (-0.11, -0.01, 0.66)], 0.02, "metal")
    m.box((0, 0, 0.66), (0.05, 0.05, 0.16), "trim")
    m.box((0.05, 0, 0.53), (0.08, 0.014, 0.06), "team")
    return m


def shield():
    m = gear("gear_shield", "team", "trim", "metal")
    outline = [(0.30, 0.95), (-0.30, 0.95), (-0.30, 0.45), (-0.16, 0.14), (0, 0.0), (0.16, 0.14), (0.30, 0.45)]
    m.plate([(x * 1.08, -0.01, 0.48 + (z - 0.48) * 1.07) for x, z in outline], 0.04, "trim")
    m.plate([(x, -0.04, z) for x, z in outline], 0.03, "team")
    m.plate([(-0.29, -0.045, 0.60), (0.29, -0.045, 0.60), (0.29, -0.045, 0.72), (-0.29, -0.045, 0.72)], 0.01, "trim")
    m.cone((0, -0.04, 0.42), (0, -0.11, 0.42), 0.075, "metal", sides=6)
    return m


def mortar():
    m = gear("gear_mortar", "metal", "dark", "wood", "team")
    m.cyl((0, 0, 0), (0, 0, 0.06), 0.30, "dark", sides=6)
    a, b = Vector((0, 0.03, 0.05)), Vector((0, -0.10, 0.86))
    axis = (b - a).normalized()
    m.cyl(a, b, 0.13, "metal", r1=0.105, sides=8)
    m.cyl(b - axis * 0.07, b + axis * 0.012, 0.125, "dark", sides=8)
    m.cyl(a + (b - a) * 0.45, a + (b - a) * 0.62, 0.132, "team", sides=8)
    m.cyl(b + axis * 0.012, b + axis * 0.016, 0.07, "dark", sides=6)
    for sx in (-1, 1):
        m.tube([(sx * 0.07, -0.045, 0.56), (sx * 0.17, -0.17, 0.06)], 0.018, "wood", sides=3)
    return m


def pickaxe():
    m = gear("gear_pickaxe", "wood", "metal", "dark")
    m.cyl((0, 0.5, 0), (0, -0.38, 0), 0.02, "wood", sides=5)
    m.tube([(-0.37, -0.45, -0.05), (-0.2, -0.39, -0.01), (0, -0.37, 0), (0.2, -0.39, -0.01), (0.37, -0.45, -0.05)],
           [0.006, 0.028, 0.038, 0.028, 0.006], "metal", sides=4)
    m.box((0, -0.37, 0), (0.075, 0.075, 0.075), "dark")
    return m


def staff():
    m = gear("gear_staff", "wood", "glow", "trim")
    m.tube([(0, 0, 0), (0.012, 0, 0.4), (0, 0, 0.74)], [0.022, 0.019, 0.021], "wood", sides=5)
    m.tube([(0, 0, 0.72), (0.035, 0, 0.86), (0.11, 0, 0.95), (0.175, 0, 0.88), (0.15, 0, 0.79), (0.09, 0, 0.77)],
           [0.021, 0.021, 0.019, 0.017, 0.014, 0.008], "wood", sides=4)
    m.ball((0.085, 0, 0.855), (0.045, 0.045, 0.045), "glow", segs=6, rings=3)
    m.cyl((0, 0, 0.68), (0, 0, 0.73), 0.03, "trim", sides=5)
    return m


def lantern():
    m = gear("gear_lantern", "metal", "glow", "dark")
    m.cyl((0, 0, 0), (0, 0, 0.10), 0.14, "dark", sides=6)
    m.cyl((0, 0, 0.10), (0, 0, 0.48), 0.105, "glow", r1=0.125, sides=6)
    m.cone((0, 0, 0.48), (0, 0, 0.66), 0.165, "metal", sides=6)
    m.cyl((0, 0, 0.66), (0, 0, 0.72), 0.032, "dark", sides=5)
    m.tube([(-0.125, 0, 0.5), (-0.115, 0, 0.8), (0, 0, 0.93), (0.115, 0, 0.8), (0.125, 0, 0.5)], 0.012, "metal", sides=3)
    return m


def banner():
    m = gear("gear_banner", "wood", "team", "trim", "dark")
    m.cyl((-0.14, 0, 0), (-0.14, 0, 0.94), 0.014, "wood", sides=5)
    m.cone((-0.14, 0, 0.94), (-0.14, 0, 1.0), 0.024, "trim", sides=4)
    m.cyl((-0.14, 0, 0.92), (0.17, 0, 0.92), 0.012, "wood", sides=4)
    m.plate([(-0.12, -0.006, 0.26), (0.16, -0.006, 0.26), (0.16, -0.006, 0.91), (-0.12, -0.006, 0.91)], 0.012, "team")
    m.plate([(-0.12, -0.012, 0.40), (0.16, -0.012, 0.40), (0.16, -0.012, 0.50), (-0.12, -0.012, 0.50)], 0.008, "trim")
    m.cyl((-0.14, 0, 0), (-0.14, 0, 0.04), 0.05, "dark", sides=6)
    return m


def cannon():
    m = gear("gear_cannon", "metal", "wood", "dark")
    m.cyl((0, 0.36, 0.30), (0, -0.44, 0.30), 0.13, "metal", r1=0.09, sides=8)
    m.cyl((0, -0.40, 0.30), (0, -0.50, 0.30), 0.115, "dark", sides=8)
    m.ball((0, 0.38, 0.30), (0.11, 0.11, 0.11), "metal", segs=6, rings=3)
    m.box((0, 0.04, 0.15), (0.24, 0.62, 0.13), "wood")
    for sx in (-1, 1):
        for sy in (-0.17, 0.25):
            m.cyl((sx * 0.12, sy, 0.12), (sx * 0.19, sy, 0.12), 0.12, "dark", sides=6)
    return m


def hull(m, stations, role):
    """Loft a flat-bottomed hull along -Y. stations: (y, half_width, height) from stern to bow."""
    rings = [[(-w, y, h), (-w * 0.78, y, 0), (w * 0.78, y, 0), (w, y, h)] for y, w, h in stations]
    m.loft(rings, role)


def half_at(stations, y):
    for (y0, w0, _), (y1, w1, _) in zip(stations, stations[1:]):
        if y1 <= y <= y0:
            return w0 + (w1 - w0) * (y - y0) / (y1 - y0)
    raise ValueError(f"y={y} is outside the hull")


def raft():
    m = gear("boat_raft", "wood", "team", "trim")
    st = [(0.5, 0.25, 0.15), (0.15, 0.33, 0.15), (-0.22, 0.27, 0.16), (-0.5, 0.05, 0.21)]
    hull(m, st, "wood")
    for sx in (-1, 1):
        m.tube([(sx * w, y, h + 0.01) for y, w, h in st], 0.022, "team", sides=3)
    m.box((0, 0.12, 0.12), (0.58, 0.09, 0.03), "trim")
    m.box((0, -0.2, 0.12), (0.46, 0.07, 0.03), "trim")
    m.cyl((0.13, 0.42, 0.17), (0.1, -0.32, 0.18), 0.014, "trim", sides=4)
    return m


def warship():
    m = gear("boat_warship", "wood", "team", "dark", "trim")
    st = [(0.5, 0.2, 0.27), (0.3, 0.33, 0.18), (0.0, 0.36, 0.17), (-0.28, 0.28, 0.2), (-0.5, 0.04, 0.33)]
    hull(m, st, "wood")
    m.box((0, -0.5, 0.36), (0.05, 0.07, 0.12), "dark")
    m.box((0, 0.47, 0.29), (0.1, 0.06, 0.08), "dark")
    for sx in (-1, 1):
        for y, z in ((-0.2, 0.2), (0.02, 0.185), (0.24, 0.2)):
            w = half_at(st, y)
            m.cyl((sx * (w - 0.01), y, z), (sx * (w + 0.025), y, z), 0.075, "team", sides=6)
    m.box((0, 0.02, 0.13), (0.62, 0.08, 0.03), "trim")
    return m


def build():
    return [sword(), spear(), halberd(), shield(), mortar(), pickaxe(), staff(), lantern(), banner(), cannon(),
            raft(), warship()]


if __name__ == "__main__":
    reset_scene()
    models = build()
    export_glb(ASSETS / "gear.glb", models)
    out = preview_path()
    if out:
        keep = only_names()  # --only a,b,c narrows the preview, never the export
        render_sheet(out, [m for m in models if not keep or m.name in keep], cols=4, cell=320)
