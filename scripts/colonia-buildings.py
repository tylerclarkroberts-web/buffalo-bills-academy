"""Original building models for Colonia: eleven structures, from market stall to granary.

    blender --background --factory-startup --python-exit-code 1 --python scripts/colonia-buildings.py -- --preview .scratch/buildings/sheet.png

Writes client/src/colonia/assets/buildings.glb and buildings.json. Each model is the structure only that the game
stamps on its own base slab (or water, for the dock). Front faces -Y, which the game sees as +Z toward the camera.
Buildings with a radius limit are round-ish dioramas whose plan fits the limit circle; the others are wider than
tall, with width (x) as their largest extent. Colours are roles: the game recolours wall / alt / roof / trim per
building, and bldg_garden speaks the mushroom vocabulary (base / cap / cap2 / stem / glow).
"""

from __future__ import annotations

import math
import random
import sys
from pathlib import Path

from mathutils import Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from colonia_kit import ASSETS, TAU, Model, export_glb, only_names, preview_path, render_sheet, reset_scene, script_args  # noqa: E402

# Fractions of the largest extent (the bake normalizes that extent to 1), from the brief.
LIMITS = {
    "bldg_market": {"tris": 260, "height": 0.84, "radius": 0.50},
    "bldg_bazaar": {"tris": 260, "height": 0.76, "width": 1.0, "depth": 0.90},
    "bldg_garden": {"tris": 320, "height": 0.75, "radius": 0.50},
    "bldg_compost": {"tris": 260, "height": 0.70, "radius": 0.50},
    "bldg_works": {"tris": 260, "height": 0.81, "width": 1.0, "depth": 0.90},
    "bldg_kiln": {"tris": 260, "height": 1.05, "radius": 0.55},
    "bldg_mine": {"tris": 260, "height": 1.15, "radius": 0.50},
    "bldg_port": {"tris": 260, "width": 0.80, "port": True},
    "bldg_hostel": {"tris": 260, "height": 0.96, "width": 1.0, "depth": 0.90},
    "bldg_larder": {"tris": 260, "height": 0.97, "width": 1.0, "depth": 0.90},
    "bldg_granary": {"tris": 260, "height": 1.05, "radius": 0.55},
}


# ---------------------------------------------------------------- helpers
def ngon(n, rx, ry, z, phase=0.0, rng=None, jitter=0.0):
    """Counter-clockwise ring of n points on an ellipse (radii rx, ry) at height z, optionally jittered."""
    pts = []
    for j in range(n):
        a = TAU * j / n + phase
        k = 1.0 + (rng.uniform(-jitter, jitter) if rng is not None and jitter else 0.0)
        pts.append((math.cos(a) * rx * k, math.sin(a) * ry * k, z))
    return pts


def arch(width, base, shoulder, apex):
    """A pointed-arch outline in the XZ plane, counter-clockwise seen from the front (-Y)."""
    w = width / 2
    return [(-w, base), (w, base), (w, shoulder), (0.0, apex), (-w, shoulder)]


def plate_xz(m, pts_xz, y, thick, role):
    """A front-facing arch/slab plate: outlined in XZ, its front face at y, thickened toward +Y."""
    m.plate([(x, y, z) for x, z in pts_xz], thick, role)


def on_ellipsoid(c, r, d):
    """Point and outward normal on the ellipsoid centred on c with radii r, in direction d."""
    d = Vector(d).normalized()
    p = Vector(c) + Vector((r[0] * d.x, r[1] * d.y, r[2] * d.z))
    n = Vector((d.x / r[0], d.y / r[1], d.z / r[2])).normalized()
    return p, n


# ---------------------------------------------------------------- 1. market stall
def market():
    m = Model("bldg_market", {"wall": "#d97706", "alt": "#fef3c7", "roof": "#c8371f",
                               "trim": "#78350f", "gold": "#fbbf24", "glow": "#fef08a"})
    # Striped octagonal canopy: a hanging valance skirt and a pitched roof, one stripe per side.
    prof = ngon(8, 0.50, 0.50, 0.0)
    rings = [[(x * k, y * k, z) for x, y, _ in prof] for z, k in ((0.50, 1.0), (0.60, 1.0), (0.84, 0.20))]
    m.loft(rings, lambda band, j: "roof" if j % 2 == 0 else "alt")
    # Four posts under the canopy diagonals.
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box((sx * 0.29, sy * 0.29, 0.32), (0.06, 0.06, 0.64), "trim")
    # Back wall and the counter with its top.
    m.box((0, 0.30, 0.26), (0.56, 0.05, 0.52), "wall")
    m.box((0, -0.30, 0.13), (0.52, 0.18, 0.26), "wall")
    m.box((0, -0.31, 0.275), (0.56, 0.19, 0.05), "trim")
    # Goods on the counter: a crate, a heap of fruit, a smaller box.
    m.box((-0.15, -0.31, 0.335), (0.11, 0.12, 0.07), "gold")
    m.ball((0.0, -0.31, 0.352), (0.075, 0.075, 0.06), "gold", segs=6, rings=3)
    m.box((0.15, -0.32, 0.33), (0.10, 0.10, 0.06), "gold")
    # Lantern on a cord under the canopy, hung beside the back-right post where the game camera sees it.
    m.ball((0.36, 0.21, 0.34), (0.06, 0.06, 0.075), "glow", segs=6, rings=3)
    m.box((0.36, 0.21, 0.46), (0.016, 0.016, 0.10), "trim")
    m.anchor("counter", (0.0, -0.31, 0.30))
    m.anchor("lantern", (0.36, 0.21, 0.34))
    return m


# ---------------------------------------------------------------- 2. grand bazaar
def bazaar():
    m = Model("bldg_bazaar", {"wall": "#fbbf24", "alt": "#fde68a", "roof": "#c8371f", "trim": "#92400e",
                              "door": "#451a03", "glow": "#fef08a", "gold": "#facc15"})
    # Hall body under the tent.
    m.box((0, 0, 0.21), (0.74, 0.46, 0.42), "wall")
    # Tented awning: 12-sided oval valance band and roof slope rising to the lantern tower.
    prof = ngon(12, 0.50, 0.44, 0.0)
    rings = [[(x * k, y * k, z) for x, y, _ in prof] for z, k in ((0.44, 1.0), (0.50, 1.0), (0.58, 0.34))]
    m.loft(rings, lambda band, j: "roof" if j % 2 == 0 else "alt")
    # Lantern tower: drum, glowing lantern room, red cone roof, gold finial.
    m.cyl((0, 0, 0.52), (0, 0, 0.60), 0.155, "wall", sides=8)
    m.cyl((0, 0, 0.60), (0, 0, 0.675), 0.175, "glow", sides=8)
    m.cone((0, 0, 0.672), (0, 0, 0.726), 0.18, "roof", sides=8)
    m.ball((0, 0, 0.722), (0.031, 0.031, 0.034), "gold", segs=4, rings=2)
    # Arched doorways: a tall central arch with a trim frame, two smaller arches beside it.
    plate_xz(m, arch(0.26, 0.0, 0.215, 0.315), -0.255, 0.06, "trim")
    plate_xz(m, arch(0.20, 0.015, 0.20, 0.285), -0.27, 0.05, "door")
    for sx in (-1, 1):
        pts = [(sx * 0.26 + x, z) for x, z in arch(0.13, 0.015, 0.145, 0.21)]
        plate_xz(m, pts, -0.26, 0.05, "door")
    # Hanging lanterns under the awning's hanging points.
    for x, y in ((0.0, -0.395), (0.25, -0.375), (-0.25, -0.375), (0.40, 0.20)):
        m.ball((x, y, 0.375), (0.04, 0.04, 0.065), "glow", segs=4, rings=2)
    m.anchor("door", (0.0, -0.27, 0.0))
    m.anchor("finial", (0.0, 0.0, 0.756))
    return m


# ---------------------------------------------------------------- 3. fungus garden
def garden():
    m = Model("bldg_garden", {"base": "#3b2a19", "cap": "#9b5de5", "cap2": "#f15bb5",
                              "stem": "#f4ecd8", "glow": "#fee440"})
    rng = random.Random(7)
    # Low lumpy soil mound.
    rings = [ngon(8, 0.50, 0.50, 0.0),
             ngon(8, 0.43, 0.43, 0.07, rng=rng, jitter=0.06),
             ngon(8, 0.25, 0.25, 0.13, rng=rng, jitter=0.08)]
    m.loft(rings, "base")
    # Tall cream mushroom with glowing spots (the landmark of the bed).
    m.cyl((0.02, 0.10, 0.08), (0.02, 0.10, 0.52), 0.06, "stem", r1=0.045, sides=5)
    cap_c, cap_r = (0.02, 0.10, 0.535), (0.145, 0.145, 0.172)
    m.ball(cap_c, cap_r, "stem", segs=6, rings=4)
    for d in ((0.25, -0.85, 0.45), (0.72, -0.38, 0.58), (-0.55, -0.62, 0.55), (0.05, 0.15, 0.98), (-0.35, 0.25, 0.9)):
        p, n = on_ellipsoid(cap_c, cap_r, d)
        m.cone(p - n * 0.012, p + n * 0.035, 0.036, "glow", sides=4, phase=math.pi / 4)
    # Purple A (back-left, broad) and purple B (back-right, smaller).
    m.cyl((-0.21, 0.07, 0.07), (-0.21, 0.07, 0.34), 0.062, "stem", r1=0.048, sides=5)
    m.ball((-0.21, 0.07, 0.355), (0.185, 0.185, 0.125), "cap", segs=8, rings=3)
    m.cyl((0.21, 0.16, 0.06), (0.21, 0.16, 0.23), 0.055, "stem", r1=0.042, sides=5)
    m.ball((0.21, 0.16, 0.245), (0.15, 0.15, 0.10), "cap", segs=6, rings=3)
    # Pink one at the front-right.
    m.cyl((0.18, -0.18, 0.055), (0.18, -0.18, 0.215), 0.05, "stem", r1=0.04, sides=5)
    m.ball((0.18, -0.18, 0.23), (0.14, 0.14, 0.095), "cap2", segs=6, rings=3)
    # Two buttons at the front-left and right skirt of the mound.
    for x, y, z0, z1, cr in ((-0.24, -0.20, 0.05, 0.125, 0.09), (0.37, 0.0, 0.08, 0.15, 0.085)):
        m.cyl((x, y, z0), (x, y, z1), 0.038, "stem", r1=0.03, sides=5)
        m.ball((x, y, z1 + 0.01), (cr, cr, cr * 0.68), "stem", segs=4, rings=3)
    m.anchor("glowcap", (0.02, 0.10, 0.71))
    m.anchor("soil", (0.0, 0.0, 0.10))
    return m


# ---------------------------------------------------------------- 4. compost heap
def compost():
    m = Model("bldg_compost", {"base": "#6c4c29", "wall": "#4f772d", "alt": "#94a3b8", "trim": "#854d0e",
                               "cap": "#d97706", "stem": "#f4ecd8"})
    rng = random.Random(11)
    # Faceted mound of rotting leaves with darker brown patches.
    rings = [ngon(8, 0.50, 0.50, 0.0),
             ngon(8, 0.455, 0.455, 0.16, rng=rng, jitter=0.05),
             ngon(8, 0.335, 0.335, 0.37, rng=rng, jitter=0.06),
             ngon(8, 0.13, 0.13, 0.51, rng=rng, jitter=0.08)]

    def heap_role(band, j):
        if band == 0:
            return "base" if j in (0, 1, 4) else "wall"
        if band == 1:
            return "base" if j in (2, 5, 7) else "wall"
        return "base" if j in (1, 4) else "wall"

    m.loft(rings, heap_role)
    # Steam drifting off the top.
    m.ball((0.0, 0.02, 0.565), (0.085, 0.08, 0.062), "alt", segs=5, rings=3)
    m.ball((-0.065, 0.0, 0.628), (0.055, 0.055, 0.048), "alt", segs=5, rings=3)
    m.ball((0.055, -0.025, 0.605), (0.05, 0.05, 0.042), "alt", segs=4, rings=2)
    # Pitchfork stuck in at an angle, handle sticking up to the right.
    axis = Vector((0.26, -0.09, 0.26)).normalized()
    surf = Vector((0.21, 0.02, 0.455))                     # where the fork enters the heap
    handle_top = surf + axis * 0.31
    m.cyl(surf - axis * 0.05, handle_top, 0.026, "trim", sides=5)
    side = axis.cross(Vector((0, 0, 1))).normalized()
    head = surf + axis * 0.06
    m.cyl(head - side * 0.105, head + side * 0.105, 0.027, "alt", sides=4)
    for off in (-0.085, 0.0, 0.085):
        b = head + side * off + axis * 0.01
        m.cone(b, b - axis * 0.15, 0.021, "alt", sides=4)
    # Three little mushrooms on the left-front skirt.
    for x, y, z0, z1, cr in ((-0.31, -0.25, 0.19, 0.335, 0.085), (-0.40, -0.11, 0.15, 0.275, 0.075),
                             (-0.235, -0.345, 0.16, 0.285, 0.068)):
        m.cyl((x, y, z0), (x, y, z1), 0.036, "stem", r1=0.028, sides=4)
        m.ball((x, y, z1 + 0.01), (cr, cr, cr * 0.68), "cap", segs=5, rings=3)
    m.anchor("steam", (0.0, 0.0, 0.62))
    m.anchor("handle", tuple(handle_top))
    return m


# ---------------------------------------------------------------- 5. sap works
def works():
    m = Model("bldg_works", {"wall": "#d98a2b", "alt": "#cbd5e1", "roof": "#ffca3a", "trim": "#78350f",
                             "glow": "#ff922b", "door": "#451a03"})
    # Boiler house with a pitched roof.
    m.box((-0.19, 0.02, 0.21), (0.56, 0.52, 0.42), "alt")
    m.gable((-0.19, 0.02, 0.42), (0.62, 0.58), 0.17, "roof", along="x")
    # Fat copper boiler with a banded waist and a domed lid.
    m.cyl((0.27, 0.05, 0.0), (0.27, 0.05, 0.55), 0.21, "wall", sides=8)
    m.cyl((0.27, 0.05, 0.31), (0.27, 0.05, 0.355), 0.225, "trim", sides=8)
    m.ball((0.27, 0.05, 0.55), (0.21, 0.21, 0.095), "wall", segs=8, rings=3)
    # Tall thin chimney.
    m.cyl((0.31, 0.08, 0.62), (0.31, 0.08, 0.795), 0.055, "alt", r1=0.07, sides=6)
    # Firebox annex with its small roof, dark frame and glowing furnace door.
    m.box((-0.21, -0.29, 0.14), (0.30, 0.16, 0.28), "alt")
    m.gable((-0.21, -0.29, 0.28), (0.36, 0.22), 0.07, "roof", along="x")
    m.box((-0.21, -0.365, 0.145), (0.22, 0.04, 0.21), "door")
    m.box((-0.21, -0.385, 0.145), (0.14, 0.035, 0.14), "glow")
    # Pipe from the boiler to a barrel.
    m.tube([(0.36, -0.10, 0.37), (0.40, -0.22, 0.36), (0.395, -0.31, 0.26)], 0.035, "trim", sides=4)
    m.cyl((0.385, -0.33, 0.0), (0.385, -0.33, 0.22), 0.105, "trim", sides=6)
    m.anchor("chimney", (0.31, 0.08, 0.795))
    m.anchor("furnace", (-0.21, -0.4025, 0.145))
    m.anchor("barrel", (0.385, -0.33, 0.22))
    return m


# ---------------------------------------------------------------- 6. beehive kiln
def kiln():
    m = Model("bldg_kiln", {"wall": "#b45309", "alt": "#d97706", "trim": "#44403c", "glow": "#ff922b",
                            "door": "#1c1917", "base": "#57534e"})
    # Stone hearth plinth.
    m.cyl((0, 0, 0.0), (0, 0, 0.06), 0.46, "base", sides=8)
    # Brick dome in alternating courses; phase pi/8 puts a flat facet toward the front.
    prof = [(0.36, 0.06), (0.385, 0.18), (0.36, 0.36), (0.28, 0.54), (0.15, 0.68)]
    rings = [ngon(8, r, r, z, phase=math.pi / 8) for r, z in prof]
    m.loft(rings, lambda band, j: "wall" if band % 2 == 0 else "alt")
    # Short chimney with a rim.
    m.cyl((0, 0, 0.66), (0, 0, 0.90), 0.105, "trim", r1=0.085, sides=6)
    m.cyl((0, 0, 0.89), (0, 0, 0.95), 0.13, "trim", sides=6)
    # Glowing arched mouth in a dark frame, proud of the dome's front facet.
    plate_xz(m, arch(0.29, 0.065, 0.25, 0.345), -0.40, 0.08, "door")
    plate_xz(m, arch(0.18, 0.075, 0.235, 0.30), -0.415, 0.05, "glow")
    # Stack of three pots beside it on the right.
    for (x, y, z0, z1, r0, r1) in ((0.315, -0.255, 0.055, 0.19, 0.07, 0.095),
                                   (0.33, -0.24, 0.17, 0.30, 0.055, 0.075),
                                   (0.305, -0.26, 0.28, 0.385, 0.042, 0.06)):
        m.cyl((x, y, z0), (x, y, z1), r0, "alt", r1=r1, sides=6)
    m.anchor("mouth", (0.0, -0.415, 0.18))
    m.anchor("chimney", (0.0, 0.0, 0.95))
    return m


# ---------------------------------------------------------------- 7. mine headframe
def mine():
    m = Model("bldg_mine", {"wall": "#92400e", "alt": "#94a3b8", "trim": "#451a03", "door": "#0f172a",
                            "base": "#6b4728", "glow": "#fef08a"})
    # Earth pad with the dark shaft opening; the front-right corner stays clear for the game's crystal.
    m.cyl((0, 0, 0.0), (0, 0, 0.035), 0.48, "base", sides=8)
    m.cyl((-0.10, 0.10, 0.03), (-0.10, 0.10, 0.055), 0.235, "door", sides=6)
    # Timber A-frame: four leaning legs, two mid braces, one cap beam.
    cx, cy = -0.10, 0.10
    z0 = 0.045  # feet start inside the pad so the tilted square base caps stay above z=0
    bases = [(cx + sx * 0.26, cy + sy * 0.22, z0) for sx in (-1, 1) for sy in (-1, 1)]
    tops = [(cx + sx * 0.075, cy + sy * 0.075, 0.85) for sx in (-1, 1) for sy in (-1, 1)]
    for b, t in zip(bases, tops):
        m.cyl(b, t, 0.045, "wall", sides=4)

    def leg(sx, sy, z):
        b = Vector((cx + sx * 0.26, cy + sy * 0.22, z0))
        t = Vector((cx + sx * 0.075, cy + sy * 0.075, 0.85))
        return b.lerp(t, (z - z0) / (0.85 - z0))

    m.cyl(leg(-1, -1, 0.42) + Vector((0, 0.0, 0)), leg(1, -1, 0.42), 0.035, "trim", sides=4)
    m.cyl(leg(1, -1, 0.42), leg(1, 1, 0.42), 0.035, "trim", sides=4)
    m.cyl((cx - 0.12, cy, 0.875), (cx + 0.12, cy, 0.875), 0.038, "wall", sides=4)
    # Winding wheel on the front of the cap beam, with a dark hub.
    m.cyl((cx, cy - 0.095, 0.94), (cx, cy - 0.02, 0.94), 0.17, "alt", sides=8)
    m.cyl((cx, cy - 0.13, 0.94), (cx, cy - 0.02, 0.94), 0.045, "trim", sides=6)
    # Lantern on a little arm.
    m.cyl((cx, cy - 0.02, 0.86), (cx, cy - 0.25, 0.80), 0.022, "trim", sides=4)
    m.ball((cx, cy - 0.25, 0.735), (0.045, 0.045, 0.065), "glow", segs=4, rings=2)
    # Ore cart parked at the front-left: body, two visible wheels, a lump of ore.
    m.box((-0.22, -0.17, 0.155), (0.21, 0.19, 0.11), "alt")
    for wx in (-0.29, -0.15):
        m.cyl((wx, -0.31, 0.09), (wx, -0.27, 0.09), 0.055, "trim", sides=5)
    m.box((-0.22, -0.17, 0.225), (0.15, 0.13, 0.05), "wall")
    m.anchor("shaft", (-0.10, 0.10, 0.05))
    m.anchor("wheel", (cx, cy - 0.095, 0.94))
    m.anchor("lantern", (cx, cy - 0.25, 0.735))
    m.anchor("crystal", (0.306, -0.278, 0.0))
    return m


# ---------------------------------------------------------------- 8. dock (timber jetty)
def port():
    m = Model("bldg_port", {"wall": "#8d5f35", "base": "#475569", "alt": "#d6a670", "trim": "#5c3a1d"})
    deck_top = 0.094
    # Plank deck: four planks running front to back, the middle left clear for the raft.
    for x in (-0.225, -0.075, 0.075, 0.225):
        m.box((x, 0.04, deck_top - 0.02), (0.138, 0.84, 0.04), "alt")
    # Cross bearers under the planks.
    for y in (-0.32, 0.40):
        m.box((0, y, 0.035), (0.66, 0.07, 0.05), "wall")
    # Short stilts and four corner mooring posts rising to 45% of the model height.
    for sx in (-1, 1):
        for sy, y in ((-1, -0.34), (1, 0.42)):
            m.box((sx * 0.27, y, 0.03), (0.07, 0.07, 0.06), "base")
        for y in (-0.36, 0.44):
            m.box((sx * 0.33, y, 0.22), (0.085, 0.085, 0.44), "wall")
    # Short gangplank sloping down toward the front.
    m.box((0.0, -0.437, 0.062), (0.24, 0.132, 0.032), "alt", rot=(18, 0, 0))
    # Rope coils on the back of the deck.
    m.cyl((-0.20, 0.385, deck_top), (-0.20, 0.385, deck_top + 0.036), 0.07, "trim", sides=6)
    m.cyl((0.21, 0.36, deck_top), (0.21, 0.36, deck_top + 0.03), 0.05, "trim", sides=6)
    m.anchor("deck", (0.0, 0.04, deck_top))
    m.anchor("gangplank", (0.0, -0.50, 0.05))
    return m


# ---------------------------------------------------------------- 9. louse hostel
def hostel():
    m = Model("bldg_hostel", {"wall": "#e8d9b0", "alt": "#f5efe0", "roof": "#92400e", "trim": "#5c3a1d",
                              "glow": "#fef08a", "door": "#451a03", "gold": "#facc15"})
    # Footing, long bunkhouse body and a thick hip-shaped thatch roof with a ridge roll.
    m.box((0, 0, 0.035), (0.90, 0.48, 0.07), "trim")
    m.box((0, 0, 0.255), (0.88, 0.44, 0.45), "wall")
    m.hip((0, 0, 0.46), (1.00, 0.66), 0.27, "roof", ridge=0.70, along="x")
    m.cyl((-0.37, 0, 0.725), (0.37, 0, 0.725), 0.05, "roof", sides=6)
    # Crooked chimney on the left roof slope.
    m.box((-0.27, 0.10, 0.60), (0.12, 0.12, 0.26), "alt", rot=(0, 7, 0))
    m.box((-0.25, 0.10, 0.795), (0.105, 0.105, 0.20), "alt", rot=(0, -13, 0))
    m.box((-0.285, 0.10, 0.915), (0.16, 0.16, 0.045), "alt", rot=(0, -6, 0))
    # Row of small glowing windows on the front, two more on the right side.
    for x in (-0.33, -0.21, -0.09, 0.03):
        m.box((x, -0.225, 0.285), (0.085, 0.04, 0.10), "glow")
    for y in (-0.08, 0.07):
        m.box((0.445, y, 0.285), (0.04, 0.085, 0.10), "glow")
    # Door, step and the hanging sign by the corner.
    m.box((0.27, -0.232, 0.125), (0.15, 0.05, 0.25), "door")
    m.box((0.27, -0.28, 0.02), (0.20, 0.10, 0.04), "trim")
    m.box((0.415, -0.295, 0.385), (0.035, 0.17, 0.035), "trim")
    m.box((0.415, -0.348, 0.315), (0.12, 0.03, 0.11), "gold")
    m.anchor("door", (0.27, -0.257, 0.0))
    m.anchor("sign", (0.415, -0.348, 0.315))
    m.anchor("chimney", (-0.285, 0.10, 0.94))
    return m


# ---------------------------------------------------------------- 10. larder
def larder():
    m = Model("bldg_larder", {"wall": "#9ca3af", "alt": "#d6d3d1", "roof": "#475569", "trim": "#5c3a1d",
                              "door": "#78350f", "glow": "#bae6fd", "gold": "#d97706"})
    # Stone plinth, stout body and lighter corner quoins.
    m.box((0, 0, 0.05), (0.90, 0.64, 0.10), "alt")
    m.box((0, 0, 0.38), (0.84, 0.56, 0.60), "wall")
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box((sx * 0.415, sy * 0.275, 0.38), (0.09, 0.09, 0.60), "alt")
    # Cold slate roof with a ridge.
    m.hip((0, 0, 0.68), (1.00, 0.74), 0.25, "roof", ridge=0.62, along="x")
    m.box((0, 0, 0.935), (0.66, 0.07, 0.035), "roof")
    # Heavy plank door: three planks, an iron strap, a stone lintel.
    for x in (-0.23, -0.14, -0.05):
        m.box((x, -0.30, 0.22), (0.082, 0.045, 0.34), "door")
    m.box((-0.14, -0.328, 0.325), (0.27, 0.02, 0.045), "trim")
    m.box((-0.14, -0.30, 0.4225), (0.34, 0.06, 0.065), "alt")
    # Small high window above the door.
    m.box((-0.14, -0.292, 0.515), (0.10, 0.035, 0.09), "glow")
    # Hook rail on the right with two hanging hams.
    m.box((0.215, -0.30, 0.44), (0.34, 0.045, 0.045), "trim")
    m.ball((0.135, -0.325, 0.325), (0.06, 0.055, 0.095), "gold", segs=6, rings=3)
    m.ball((0.30, -0.325, 0.335), (0.052, 0.05, 0.085), "gold", segs=6, rings=3)
    m.anchor("door", (-0.14, -0.3225, 0.0))
    m.anchor("rail", (0.215, -0.3225, 0.44))
    m.anchor("window", (-0.14, -0.31, 0.515))
    return m


# ---------------------------------------------------------------- 11. granary
def granary():
    m = Model("bldg_granary", {"wall": "#b45309", "alt": "#d97706", "roof": "#eab308", "trim": "#5c3a1d",
                               "door": "#451a03", "base": "#78350f"})
    # Short stilts under the silo.
    for sx in (-1, 1):
        for sy in (-1, 1):
            m.box((sx * 0.22, sy * 0.22, 0.08), (0.075, 0.075, 0.16), "base")
    # Round silo with a dark hoop.
    m.cyl((0, 0, 0.12), (0, 0, 0.60), 0.33, "wall", sides=8)
    m.cyl((0, 0, 0.29), (0, 0, 0.335), 0.345, "trim", sides=8)
    # Conical roof: a darker thatch shoulder under the golden top, with a small finial.
    rings = [ngon(8, 0.46, 0.46, 0.60), ngon(8, 0.31, 0.31, 0.77), ngon(8, 0.045, 0.045, 0.935)]
    m.loft(rings, lambda band, j: "alt" if band == 0 else "roof")
    m.ball((0, 0, 0.955), (0.055, 0.055, 0.06), "trim", segs=4, rings=2)
    # Arched hatch door on the front-right facet and the little ladder that reaches it.
    az = math.radians(67.5)  # rotates a front-facing (-Y) plate onto the facet that faces front-right
    mark = m.mark()
    plate_xz(m, arch(0.22, 0.18, 0.37, 0.47), -0.315, 0.06, "door")
    m.rotate("Z", math.degrees(az), mark=mark)
    u = Vector((math.sin(az), -math.cos(az), 0.0))          # from the axis out toward the hatch
    side = Vector((math.cos(az), math.sin(az), 0.0))        # across the ladder
    foot, top = 0.505, 0.33
    z0, z1 = 0.014, 0.46
    for s in (-0.05, 0.05):
        f = u * foot + side * s
        t = u * top + side * s
        m.cyl((f.x, f.y, z0), (t.x, t.y, z1), 0.021, "trim", sides=4)
    for k in (0.26, 0.52, 0.78):
        a = (u * foot + side * -0.05).lerp(u * top + side * -0.05, k)
        b = (u * foot + side * 0.05).lerp(u * top + side * 0.05, k)
        z = z0 + (z1 - z0) * k
        m.cyl((a.x, a.y, z), (b.x, b.y, z), 0.017, "trim", sides=4)
    m.anchor("door", (u.x * 0.315, u.y * 0.315, 0.18))
    m.anchor("apex", (0.0, 0.0, 1.015))
    return m


def build():
    return [market(), bazaar(), garden(), compost(), works(), kiln(), mine(), port(), hostel(), larder(), granary()]


def audit(m, spec):
    """Check one model against the brief's limits in normalized units, and print its measurements."""
    lo, hi = m.bounds()
    sx, sy, sz = hi - lo
    big = max(sx, sy, sz)
    cx, cy = (lo.x + hi.x) / 2, (lo.y + hi.y) / 2
    radius = max(math.hypot(v.x - cx, v.y - cy) for v in m.verts) / big
    nx, ny, nz = sx / big, sy / big, sz / big
    tris, verts = m.tris(), m.baked_verts()
    errs = []
    if tris > spec["tris"]:
        errs.append(f"{tris} tris > {spec['tris']}")
    if verts > 256:
        errs.append(f"{verts} baked verts > 256")
    if set(m.roles) != set(m.frole):
        errs.append(f"unused roles {sorted(set(m.roles) - set(m.frole))}")
    if not 4 <= len(m.roles) <= 8:
        errs.append(f"{len(m.roles)} roles, want 4 to 8")
    if abs(lo.z) > 1e-6:
        errs.append(f"lowest vertex at z={lo.z:.4f}, want 0")
    for key, val in (("height", nz), ("width", nx), ("depth", ny), ("radius", radius)):
        if key in spec and val > spec[key] + 1e-9:
            errs.append(f"{key} {val:.3f} > {spec[key]}")
    note = ""
    if spec.get("port"):
        deck = (m.marks["deck"][2] - lo.z) / big
        post = (hi.z - lo.z) / big
        if ny < 0.999:
            errs.append(f"depth {ny:.3f} is not the largest extent")
        if deck > 0.12 + 1e-9:
            errs.append(f"deck top {deck:.3f} is more than 12% of the largest extent")
        if not 0.42 <= post <= 0.48:
            errs.append(f"mooring posts reach {post:.3f} of the largest extent, want about 0.45")
        note = f" deck_top={deck * 100:.1f}% post={post * 100:.0f}%"
    print(f"  audit {m.name:<13} {tris:>3} tris {verts:>3} verts  size=({nx:.3f}, {ny:.3f}, {nz:.3f})"
          f"  radius={radius:.3f}{note}")
    return errs


def finish(models, filename, cols=4, cell=400):
    """Write the models to client/src/colonia/assets/<filename> and, with --preview <png>, a contact sheet."""
    bad = [f"{m.name}: " + "; ".join(e) for m in models if (e := audit(m, LIMITS[m.name]))]
    if bad:
        raise ValueError("limits exceeded:\n  " + "\n  ".join(bad))
    path = export_glb(ASSETS / filename, models)
    out = preview_path()
    if out:
        args = script_args()
        if "--cell" in args:
            cell = int(args[args.index("--cell") + 1])
        if "--cols" in args:
            cols = int(args[args.index("--cols") + 1])
        keep = only_names()  # --only a,b,c narrows the preview only, never the export
        render_sheet(out, [m for m in models if not keep or m.name in keep], cols=cols, cell=cell)
    return path


if __name__ == "__main__":
    reset_scene()
    finish(build(), "buildings.glb", cols=4, cell=400)
