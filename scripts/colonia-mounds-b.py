"""Original mound pieces for Colonia, group B: carapace, aquatic, atelier and monolith keeps and wings.

    blender --background --factory-startup --python-exit-code 1 --python scripts/colonia-mounds-b.py -- --preview .scratch/mounds-b/sheet.png

Writes client/src/colonia/assets/mounds-b.glb and mounds-b.json (9 models). Blender space: +Z up, front faces -Y.
buildCityGroup (client/src/colonia/meshes3d.js) stamps these keeps and wings on the back-left mound plinth.
"""

from __future__ import annotations

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from mathutils import Matrix, Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402
from colonia_kit import ASSETS, TAU, Model, export_glb, only_names, preview_path, render_sheet, reset_scene, rot_matrix  # noqa: E402

PALETTES = {
    "carapace": {"base": "#475569", "wall": "#64748b", "alt": "#94a3b8", "roof": "#5d6673",
                 "trim": "#1e293b", "glow": "#fef08a", "door": "#0f172a"},
    "aquatic": {"base": "#3f4e4f", "wall": "#8d5f35", "alt": "#d6d3d1", "roof": "#1f9aa8",
                "trim": "#155e75", "glow": "#67e8f9", "door": "#164e63"},
    "atelier": {"base": "#9d86a8", "wall": "#f1f5f9", "alt": "#ffe4f2", "roof": "#d6457f",
                "trim": "#831843", "glow": "#fde047", "door": "#3b0764"},
    "monolith": {"base": "#2d7a47", "wall": "#f1f5f9", "alt": "#389457", "roof": "#101010",
                 "trim": "#1e293b", "glow": "#fef08a", "door": "#0f172a"},
}

KEEPS = {"mound_carapace_keep", "mound_aquatic_keep", "mound_atelier_keep", "mound_monolith_keep"}


# --------------------------------------------------------------------------- helpers
def roles(style, *names):
    """Declare a subset of the style palette in palette order, so colour slices stay stable."""
    pal = PALETTES[style]
    unknown = set(names) - set(pal)
    if unknown:
        raise KeyError(f"unknown roles for {style}: {sorted(unknown)}")
    return {name: pal[name] for name in pal if name in names}


def circle(n, rx, ry=None, z=0.0, phase=0.0, cx=0.0, cy=0.0):
    """n points around an (optionally elliptical) ring, counter-clockwise seen from above."""
    ry = rx if ry is None else ry
    return [(cx + rx * math.cos(phase + TAU * j / n), cy + ry * math.sin(phase + TAU * j / n), z) for j in range(n)]


def frame4(c, rot=(0, 0, 0)):
    return Matrix.Translation(c) @ rot_matrix(rot)


def lbox(m, parent, c, s, role, rot=None):
    """Box placed in a parent 4x4 frame (local centre c, full size s)."""
    mark = m.mark()
    m.box(c, s, role, rot)
    m.xf(parent, mark)
    return mark


def strut(m, p0, p1, w, role, cap_w=None, cap_len=0.0):
    """Square beam from p0 to p1, optionally finished with a wider flat cap above p1."""
    p0, p1 = Vector(p0), Vector(p1)
    d = p1 - p0
    length = d.length
    mat = Matrix.Translation((p0 + p1) / 2) @ d.normalized().to_track_quat("Z", "Y").to_matrix().to_4x4()
    lbox(m, mat, (0, 0, 0), (w, w, length), role)
    if cap_w:
        lbox(m, mat, (0, 0, length / 2 + cap_len / 2), (cap_w, cap_w, cap_len), role)


# --------------------------------------------------------------------------- carapace
def carapace_keep():
    """Beetle-shell keep: plated wall drum under a broad domed carapace, seam ridge, horn over the gate."""
    m = Model("mound_carapace_keep", roles("carapace", "base", "wall", "alt", "roof", "trim", "glow", "door"))
    m.cyl((0, 0, 0.0), (0, 0, 0.12), 0.62, "base", sides=6)                     # footing
    m.cyl((0, 0, 0.10), (0, 0, 0.32), 0.56, "alt", sides=6)                     # lower plate skirt
    m.cyl((0, 0, 0.26), (0, 0, 0.70), 0.50, "wall", sides=6)                    # wall drum
    dome = [circle(8, r, z=z) for r, z in ((0.62, 0.66), (0.59, 0.94), (0.43, 1.20), (0.18, 1.36))]
    m.loft(dome, lambda band, j: "alt" if band == 0 else "roof")                # carapace shell (light rim, roof dome)
    m.tube([(0, -0.615, 0.78), (0, -0.55, 1.02), (0, -0.37, 1.24), (0, 0.0, 1.365),
            (0, 0.37, 1.24), (0, 0.55, 1.02), (0, 0.615, 0.78)], 0.07, "trim", sides=4)  # seam ridge
    m.tube([(0, -0.43, 0.63), (0, -0.58, 0.85), (0, -0.63, 1.06), (0, -0.59, 1.27)],
           [0.115, 0.095, 0.062, 0.022], "alt", sides=5)                        # horn over the gate
    m.box((0, -0.455, 0.40), (0.20, 0.09, 0.42), "door")                        # gate
    for s in (1, -1):
        a = math.radians(30 * s)
        m.box((0.443 * math.cos(a), 0.443 * math.sin(a), 0.46), (0.16, 0.05, 0.16), "glow", rot=(0, 0, 30 * s))
    m.anchor("summit", (0, 0, 1.36))
    m.anchor("gate", (0, -0.50, 0.40))
    return m


def carapace_tower():
    """Domed turret with a spiked rim and one glowing window."""
    m = Model("mound_carapace_tower", roles("carapace", "base", "wall", "alt", "roof", "trim", "glow", "door"))
    m.cyl((0, 0, 0.0), (0, 0, 0.12), 0.52, "base", sides=6)
    m.loft([circle(6, 0.40, z=0.10), circle(6, 0.40, z=0.36), circle(6, 0.34, z=0.72)], ["alt", "wall"])
    m.cyl((0, 0, 0.70), (0, 0, 0.80), 0.50, "trim", sides=6)                    # rim disc
    for j in range(6):
        a = TAU * j / 6
        m.cone((0.44 * math.cos(a), 0.44 * math.sin(a), 0.78),
               (0.63 * math.cos(a), 0.63 * math.sin(a), 1.04), 0.085, "trim", sides=4)   # spikes
    m.loft([circle(6, r, z=z) for r, z in ((0.48, 0.78), (0.42, 1.04), (0.18, 1.30))], "roof")
    m.box((0, -0.30, 0.54), (0.15, 0.06, 0.17), "glow")                         # window
    m.box((0, -0.355, 0.24), (0.16, 0.07, 0.24), "door")                        # door
    m.anchor("summit", (0, 0, 1.30))
    m.anchor("gate", (0, -0.39, 0.24))
    return m


# --------------------------------------------------------------------------- aquatic
def aquatic_keep():
    """Stilt house with a scallop-shell roof, a ladder, a round window and a side door."""
    m = Model("mound_aquatic_keep", roles("aquatic", "base", "wall", "alt", "roof", "trim", "glow", "door"))
    for sx in (-0.32, 0.32):
        for sy in (-0.30, 0.30):
            m.box((sx, sy, 0.17), (0.09, 0.09, 0.36), "base")                   # stilts
    m.box((0, 0, 0.37), (0.84, 0.80, 0.07), "wall")                             # deck
    m.box((0, 0.02, 0.63), (0.56, 0.50, 0.48), "wall")                          # house
    m.box((0.285, 0.02, 0.62), (0.05, 0.18, 0.36), "door")                      # door on the +X side
    m.cyl((0, -0.20, 0.64), (0, -0.25, 0.64), 0.185, "trim", sides=6, phase=math.radians(30))   # porthole ring
    m.cyl((0, -0.22, 0.64), (0, -0.28, 0.64), 0.13, "glow", sides=6, phase=math.radians(30))    # round window
    # scallop-shell roof: ribbed fan dome, apex pulled back over the hinge, pale gores between the ribs
    aspect = 0.54 / 0.64
    shell = [circle(10, rx, rx * aspect, z=z, cy=cy) for rx, cy, z in ((0.64, 0.0, 0.82), (0.57, 0.05, 1.02),
                                                                      (0.36, 0.10, 1.20), (0.105, 0.14, 1.32))]
    m.loft(shell, lambda band, j: "roof" if j % 2 == 0 else "alt")
    m.box((0, 0.50, 0.86), (0.36, 0.16, 0.14), "trim", rot=(25, 0, 0))          # shell hinge
    # ladder leaning on the front edge of the deck (front-right)
    for x in (0.15, 0.27):
        m.box((x, -0.457, 0.22), (0.045, 0.05, 0.46), "trim", rot=(-16, 0, 0))
    for z in (0.12, 0.28):
        y = -0.457 + (z - 0.22) * math.tan(math.radians(16)) - 0.03
        m.box((0.21, y, z), (0.15, 0.04, 0.045), "trim")
    m.anchor("summit", (0, 0, 1.32))
    m.anchor("gate", (0.31, 0.02, 0.62))
    return m


def aquatic_dock():
    """Little jetty: plank deck on pilings, reed hut at the left end, lantern posts at the right end."""
    m = Model("mound_aquatic_dock", roles("aquatic", "base", "wall", "alt", "roof", "trim", "glow", "door"))
    m.box((-0.01, 0.0, 0.24), (0.78, 0.30, 0.06), "wall")                       # deck
    m.box((-0.01, -0.135, 0.235), (0.72, 0.055, 0.075), "trim")                 # front beam
    for x in (-0.33, -0.03, 0.27):
        m.box((x, 0.0, 0.105), (0.08, 0.08, 0.26), "base")                      # pilings
    m.box((0.365, -0.09, 0.23), (0.085, 0.085, 0.46), "trim")                   # mooring post
    m.box((0.375, 0.10, 0.26), (0.085, 0.085, 0.52), "trim")                    # taller post
    m.box((0.375, 0.10, 0.57), (0.085, 0.085, 0.10), "glow")                    # lantern on top
    m.box((0.07, 0.02, 0.35), (0.15, 0.16, 0.16), "alt", rot=(0, 0, 14))        # cargo crate
    m.cyl((-0.24, 0.02, 0.25), (-0.24, 0.02, 0.68), 0.18, "alt", sides=6)       # reed hut body
    m.cone((-0.24, 0.02, 0.64), (-0.20, 0.06, 1.10), 0.30, "roof", sides=8)     # thatched cone roof
    m.box((-0.24, -0.155, 0.45), (0.11, 0.05, 0.24), "door")                    # hut door
    m.anchor("summit", (-0.20, 0.06, 1.10))
    m.anchor("mooring", (0.375, 0.10, 0.52))
    return m


def aquatic_pod():
    """Floating diving bell / seed pod: striped bulb, round porthole and a ring of floats. Floats in use."""
    m = Model("mound_aquatic_pod", roles("aquatic", "wall", "alt", "roof", "trim", "glow"))
    m.ground = False
    m.ball((0, 0, 0.58), (0.42, 0.42, 0.47), lambda p: "wall" if p.z > 0.5 else "roof", segs=8, rings=4)
    m.cyl((0, 0, 0.42), (0, 0, 0.56), 0.43, "trim", sides=8)                    # bell belt
    m.cyl((0, -0.36, 0.58), (0, -0.47, 0.58), 0.205, "trim", sides=6, phase=math.radians(30))   # porthole ring
    m.cyl((0, -0.42, 0.58), (0, -0.50, 0.58), 0.145, "glow", sides=6, phase=math.radians(30))   # round window
    for j in range(6):
        a = TAU * j / 6 + math.radians(30)
        m.ball((0.60 * math.cos(a), 0.60 * math.sin(a), 0.33), (0.115, 0.115, 0.135), "alt", segs=4, rings=2)
    m.anchor("summit", (0, 0, 1.05))
    return m


# --------------------------------------------------------------------------- atelier
def atelier_keep():
    """Cubist studio: asymmetric stacked boxes, a tilted roof plane, a bright door and an inward-leaning chimney."""
    m = Model("mound_atelier_keep", roles("atelier", "base", "wall", "alt", "roof", "trim", "glow", "door"))
    m.box((0.0, 0.0, 0.06), (0.92, 0.80, 0.12), "base")                         # plinth
    main = frame4((-0.08, 0.04, 0.42), (0, 0, -6))
    m.box((-0.08, 0.04, 0.42), (0.54, 0.50, 0.60), "wall", rot=(0, 0, -6))      # main studio box
    lbox(m, main, (-0.10, -0.275, -0.07), (0.18, 0.05, 0.38), "glow")           # bright door
    lbox(m, main, (-0.10, -0.295, 0.15), (0.24, 0.06, 0.05), "trim")            # door lintel
    lbox(m, main, (0.12, -0.275, 0.10), (0.14, 0.05, 0.18), "door")             # dark studio window
    m.box((0.32, 0.03, 0.37), (0.28, 0.42, 0.50), "alt", rot=(0, 0, 12))        # low side box
    upper = frame4((0.06, -0.02, 0.88), (0, 5, 14))
    m.box((0.06, -0.02, 0.88), (0.42, 0.40, 0.34), "wall", rot=(0, 5, 14))      # upper offset box
    lbox(m, upper, (0.0, -0.215, -0.01), (0.16, 0.05, 0.15), "glow")            # studio window
    m.box((0.06, -0.02, 1.19), (0.72, 0.60, 0.09), "roof", rot=(7, -13, 10))    # tilted roof plane
    # chimney leaning the wrong way (inward over the roof), its flat cap lands on the vertical axis
    p0 = Vector((-0.25, 0.16, 0.92))
    z_top, cap_len = 1.44, 0.07
    lo, hi = m.bounds()
    cap_x, cap_y = (lo.x + hi.x) / 2, (lo.y + hi.y) / 2
    d = (Vector((cap_x, cap_y, z_top)) - p0).normalized()
    mark = m.mark()
    strut(m, p0, Vector((cap_x, cap_y, z_top)) - d * cap_len, 0.13, "trim")
    m.box((cap_x, cap_y, z_top - cap_len / 2), (0.20, 0.20, cap_len), "trim")   # flat cap, level on the axis
    for _ in range(8):  # nudge the chimney until its cap sits on the bounding-box axis
        lo, hi = m.bounds()
        cx, cy = (lo.x + hi.x) / 2, (lo.y + hi.y) / 2
        if abs(cx - cap_x) < 1e-4 and abs(cy - cap_y) < 1e-4:
            break
        m.move((cx - cap_x, cy - cap_y, 0.0), mark)
        cap_x, cap_y = cx, cy
    m.anchor("summit", (0.0, 0.0, z_top))
    m.anchor("gate", (-0.21, -0.24, 0.37))
    return m


def atelier_tower():
    """Crooked painted tower of offset cubes with an easel (picture frame and bright canvas) on top."""
    m = Model("mound_atelier_tower", roles("atelier", "base", "wall", "alt", "roof", "trim", "glow"))
    m.box((0.0, 0.0, 0.15), (0.50, 0.50, 0.30), "base", rot=(0, 0, 6))
    c2 = frame4((-0.08, 0.04, 0.47), (0, 4, -9))
    m.box((-0.08, 0.04, 0.47), (0.40, 0.40, 0.32), "wall", rot=(0, 4, -9))
    lbox(m, c2, (0.0, -0.215, -0.01), (0.11, 0.05, 0.13), "glow")               # little window
    m.box((0.07, -0.03, 0.76), (0.34, 0.34, 0.27), "alt", rot=(0, -5, 12))
    m.box((-0.03, 0.02, 1.03), (0.38, 0.36, 0.28), "roof", rot=(0, 6, -13))     # top cube (roof slice)
    easel = frame4((-0.02, 0.01, 1.335), (-9, 0, 20))
    lbox(m, easel, (0.0, 0.0, 0.0), (0.27, 0.045, 0.33), "trim")                # picture frame
    lbox(m, easel, (0.0, -0.036, 0.0), (0.19, 0.03, 0.23), "glow")              # bright canvas
    strut(m, easel @ Vector((0.0, 0.035, 0.10)), easel @ Vector((0.0, 0.215, -0.17)), 0.04, "trim")   # rear leg
    m.anchor("summit", (-0.02, 0.01, 1.50))
    return m


# --------------------------------------------------------------------------- monolith
def monolith_keep():
    """Pro Shop clubhouse: crisp white flat-roofed block, striped putting-green awning and a wide glowing window."""
    m = Model("mound_monolith_keep", roles("monolith", "base", "wall", "alt", "roof", "trim", "glow", "door"))
    m.box((0.0, -0.02, 0.07), (0.84, 0.76, 0.14), "base")                       # putting-green plinth
    m.box((-0.04, 0.05, 0.62), (0.56, 0.46, 0.96), "wall")                      # main white block
    m.box((0.28, 0.04, 0.45), (0.22, 0.42, 0.62), "wall")                       # low side block
    m.box((0.0, 0.04, 1.16), (0.70, 0.56, 0.12), "roof")                        # crisp flat roof slab
    m.box((-0.04, -0.19, 0.74), (0.44, 0.06, 0.24), "glow")                     # wide window
    for x in (-0.115, 0.035):
        m.box((x, -0.19, 0.74), (0.035, 0.075, 0.24), "trim")                   # mullions
    m.box((-0.04, -0.195, 0.58), (0.50, 0.10, 0.055), "trim")                   # sill
    for i, x in enumerate((-0.3175, -0.1325, 0.0525, 0.2375)):
        m.box((x, -0.3035, 0.9745), (0.185, 0.28, 0.05), "alt" if i % 2 == 0 else "wall", rot=(-28, 0, 0))  # striped awning
    for x in (-0.3175, 0.2375):
        m.box((x, -0.375, 0.52), (0.05, 0.05, 0.76), "wall")                    # porch posts
    m.box((0.28, -0.18, 0.38), (0.13, 0.06, 0.40), "door")                      # pro shop door
    m.anchor("summit", (0.0, 0.04, 1.22))
    m.anchor("gate", (0.28, -0.21, 0.38))
    return m


def monolith_tower():
    """Tall slim monolith (roof slice) with a tee collar and a white golf ball on top."""
    m = Model("mound_monolith_tower", roles("monolith", "base", "wall", "alt", "roof", "trim"))
    m.box((0.0, 0.0, 0.05), (0.42, 0.36, 0.10), "base")
    m.box((0.0, 0.0, 0.14), (0.38, 0.32, 0.08), "alt")
    m.box((0.0, 0.0, 0.82), (0.36, 0.30, 1.28), "roof")                         # z 0.18 .. 1.46
    m.cyl((0.0, 0.0, 1.44), (0.0, 0.0, 1.50), 0.105, "trim", sides=6)           # tee collar
    m.ball((0.0, 0.0, 1.57), (0.14, 0.14, 0.14), "wall", segs=8, rings=4)       # golf ball
    m.anchor("summit", (0.0, 0.0, 1.71))
    return m


# --------------------------------------------------------------------------- audit
def top_view(m, n=72):
    """Role shares of what is visible looking straight down (topmost surface per grid cell)."""
    tris, tri_role = [], []
    for idx, role in zip(m.faces, m.frole):
        for k in range(1, len(idx) - 1):
            tris.append((idx[0], idx[k], idx[k + 1]))
            tri_role.append(role)
    bvh = BVHTree.FromPolygons([tuple(v) for v in m.verts], tris, all_triangles=True)
    lo, hi = m.bounds()
    counts = {}
    for i in range(n):
        x = lo.x + (i + 0.5) / n * (hi.x - lo.x)
        for j in range(n):
            y = lo.y + (j + 0.5) / n * (hi.y - lo.y)
            hit = bvh.ray_cast(Vector((x, y, hi.z + 1.0)), Vector((0, 0, -1)))
            if hit[0] is not None:
                counts[tri_role[hit[2]]] = counts.get(tri_role[hit[2]], 0) + 1
    total = sum(counts.values())
    return {k: v / total for k, v in sorted(counts.items(), key=lambda kv: -kv[1])}, bvh


def audit(m):
    """Check the rules from the brief that can be measured, and print a one-line report."""
    keep = m.name in KEEPS
    lo, hi = m.bounds()
    ext = hi - lo
    big = max(ext)
    cx, cy = (lo.x + hi.x) / 2, (lo.y + hi.y) / 2
    r_xy = max(math.hypot(v.x - cx, v.y - cy) for v in m.verts) / big
    shares, bvh = top_view(m)
    hit = bvh.ray_cast(Vector((cx, cy, hi.z + 1.0)), Vector((0, 0, -1)))
    top_gap = 1.0 if hit[0] is None else (hi.z - hit[0].z) / big
    cap = 260 if keep else 170
    problems = []
    if not 3 <= len(m.roles) <= 7:
        problems.append(f"declares {len(m.roles)} roles (need 3..7)")
    unused = set(m.roles) - set(m.frole)
    if unused:
        problems.append(f"unused roles {sorted(unused)}")
    if m.tris() > cap:
        problems.append(f"{m.tris()} tris > {cap}")
    if m.baked_verts() > 256:
        problems.append(f"{m.baked_verts()} baked verts > 256")
    if r_xy > 0.5 + 1e-6:
        problems.append(f"footprint radius {r_xy:.3f} > 0.5 (max extent)")
    if shares.get("roof", 0.0) < 0.25:
        problems.append(f"roof only {shares.get('roof', 0.0):.2f} of top view")
    if keep and top_gap > 0.02:
        problems.append(f"roof at the vertical axis is {top_gap:.3f} below the summit")
    top_share = " ".join(f"{k}:{v:.2f}" for k, v in shares.items())
    print(f"  audit {m.name:<22} tris={m.tris():>3} verts={m.baked_verts():>3} size=({ext.x / big:.2f},{ext.y / big:.2f},{ext.z / big:.2f}) "
          f"r_axis={r_xy:.3f} top_gap={top_gap:.3f} top=[{top_share}]"
          + ("  PROBLEMS: " + "; ".join(problems) if problems else "  OK"))
    if problems:
        raise ValueError(f"{m.name}: " + "; ".join(problems))


def build():
    models = [
        carapace_keep(), carapace_tower(),
        aquatic_keep(), aquatic_dock(), aquatic_pod(),
        atelier_keep(), atelier_tower(),
        monolith_keep(), monolith_tower(),
    ]
    for m in models:
        audit(m)
    return models


if __name__ == "__main__":
    reset_scene()
    models = build()
    export_glb(ASSETS / "mounds-b.glb", models)
    out = preview_path()
    if out:
        keep = only_names()  # --only a,b,c narrows the preview, never the export
        shown = [m for m in models if not keep or m.name in keep]
        full = len(shown) == len(models)
        render_sheet(out, shown, cols=3, cell=525 if full else 480)
        render_sheet(out.with_name(out.stem + "-back.png"), shown, cols=3, cell=420 if full else 400, yaw=215.0)
        if full:
            render_sheet(out.with_name(out.stem + "-small.png"), shown, cols=3, cell=170, labels=False)
