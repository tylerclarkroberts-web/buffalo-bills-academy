"""Original bug figurines: Palaeozoic arthropods.

    blender --background --factory-startup --python-exit-code 1 --python scripts/colonia-bugs-palaeo.py -- --preview .scratch/palaeo/sheet.png

Writes client/src/colonia/assets/bugs-palaeo.glb. Every model is named bug_<kind> (kind with - replaced by _), and the
game picks it up by that name (client/src/colonia/units3d.js). See colonia_bugkit.py for the parts and conventions.
Kinds: millipede, trilobite, eurypterid, scorpion, lobopod, radiodont, opabiniid, paddle-crab, fork-back, lace-crab, scale-slug, sieve-giant, tin-clam, coal-centipede, buried-mouth.
"""

import math
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from colonia_bugkit import Bug, coat, finish  # noqa: E402
from colonia_kit import TAU, Vector, frame, only_names, reset_scene  # noqa: E402


# ---------------------------------------------------------------- local helpers
def bands(b, y0, y1, count, w, top, belly, role_of, n=6, flat=0.6, taper=(1.0, 1.0), arch=0.0, steps=1):
    """Bug.chain with a role per segment: role_of(i) returns the role (or coat callable) for segment i, so the back
    can alternate colours from segment to segment. Returns [(y_centre, half_width, top, belly), ...]."""
    hh = (top - belly) / (1 + flat)
    zc = belly + hh * flat
    step = (y1 - y0) / count
    out = []
    for i in range(count):
        t = (i + 0.5) / count
        s = taper[0] + (taper[1] - taper[0]) * t
        dz = arch * math.sin(math.pi * t)
        ya, yb = y0 + (i - 0.12) * step, y0 + (i + 1.12) * step
        ww, tt, bb = w * s, zc + hh * s + dz, zc - hh * flat * s + dz
        role = role_of(i)
        if steps == 1:
            b.body([(ya, ww * 0.92, zc + (tt - zc) * 0.92, zc - (zc - bb) * 0.92), (yb, ww, tt, bb)], role, n, flat)
        else:
            ym = (ya + yb) / 2
            b.body([(ya, ww * 0.86, zc + (tt - zc) * 0.86, zc - (zc - bb) * 0.86), (ym, ww, tt, bb),
                    (yb, ww * 0.86, zc + (tt - zc) * 0.86, zc - (zc - bb) * 0.86)], role, n, flat)
        out.append((y0 + (i + 0.5) * step, ww, tt, bb))
    return out


def lean_legs(b, roots, reach=0.2, lift=0.05, r=0.03, role="dark", angles=(-50, 0, 50)):
    """Bug.legs with the foot ring collapsed to a point (7 vertices, 10 triangles per leg instead of 9 and 14), so
    bugs with six or more leg pairs stay inside the 256-baked-vertex budget."""
    if len(roots) != len(angles):
        raise ValueError(f"{b.m.name}: lean_legs() needs one angle per root")
    m = b.m

    def build():
        for (x, y, z), deg in zip(roots, angles):
            a = math.radians(deg)
            dx, dy = math.cos(a), math.sin(a)
            root = Vector((x, y, z))
            knee = Vector((x + dx * reach * 0.5, y + dy * reach * 0.5, z + lift))
            foot = Vector((x + dx * reach, y + dy * reach, r * 0.4))
            v0, f0 = m.mark()
            fx, fy = frame(knee - root)

            def ring(c, rad):
                return [c + (fx * math.cos(TAU * j / 3) + fy * math.sin(TAU * j / 3)) * rad for j in range(3)]

            ra, rb = m.vs(ring(root, r)), m.vs(ring(knee, r * 0.85))
            tip = m.v(foot)
            for j in range(3):
                k = (j + 1) % 3
                m.f((ra[j], ra[k], rb[k], rb[j]), role)
                m.f((rb[j], rb[k], tip), role)
            m.f(ra[::-1], role)
            m._closed(v0, f0)

    b.pair(build)


def flap_row(b, w, specs, role, thick=0.022):
    """Mirrored row of swept-back triangular plates along the body sides.
    specs: [(y, z, reach, sweep, drop), ...] - root at the flank, tip reach out and sweep back, dropping by drop."""
    def build():
        for y, z, reach, sweep, drop in specs:
            pts = [(w * 0.85, y - 0.08, z), (w + reach, y + sweep * 0.3, z), (w + reach * 0.75, y + sweep, z - drop)]
            b.m.plate(pts, thick, role)
    b.pair(build)


def fan(b, y, z, blades, role, thick=0.02):
    """Tail fan: an upright centre blade plus a mirrored pair of swept-back side blades."""
    tu, tl, su, sl = blades
    b.m.plate([(0, y, z + 0.07), (0, y + tu, z + 0.04), (0, y + tl, z - 0.09)], thick, role)
    b.pair(lambda: b.m.plate([(0.05, y, z), (0.06 + su, y + su * 0.9, z + 0.03),
                              (0.05 + sl, y + sl, z - 0.04), (0.04, y + sl * 0.6, z - 0.06)], thick, role))


# ---------------------------------------------------------------- reference bugs
def trilobite():
    """Trilobite: a wide head shield with eyes, a raised middle lobe and a ribbed thorax."""
    b = Bug("bug_trilobite")
    b.blob(-0.50, -0.18, 0.31, 0.20, 0.02, "mid", peak=0.35, p=2.6, steps=2)                    # cephalon
    b.blob(-0.44, 0.42, 0.085, 0.26, 0.05, "light", n=6, peak=0.4, steps=2)                     # axial lobe
    segs = b.chain(-0.20, 0.30, 5, 0.29, 0.17, 0.02, "mid", n=6, taper=(1.0, 0.74))             # thorax
    b.blob(0.27, 0.52, 0.20, 0.14, 0.02, "mid", peak=0.3, steps=2)                              # pygidium
    b.eyes((0.15, -0.33, 0.165), (0.035, 0.06, 0.03))
    b.antennae((0.10, -0.47, 0.06), [(0.20, -0.60, 0.08), (0.31, -0.66, 0.05)], 0.014)
    b.spikes([(0.27, -0.25, 0.05)], (0.04, 0.17, 0.0), 0.035, "pale")                          # genal spines
    b.spikes([(ww - 0.02, yc, (tt + bb) / 2) for yc, ww, tt, bb in segs], (0.07, 0.10, -0.01), 0.03, "pale")
    b.m.anchor("head", (0, -0.34, 0.20))
    return b.m


def scorpion():
    """Giant scorpion: pincers out front, eight legs and a segmented tail arched over its back."""
    b = Bug("bug_scorpion")
    b.blob(-0.34, -0.04, 0.17, 0.19, 0.05, "mid", peak=0.45, steps=2)                          # prosoma
    b.chain(-0.06, 0.26, 4, 0.20, 0.19, 0.04, "mid", n=6, taper=(1.0, 0.85))                   # mesosoma
    b.limb([(0, 0.24, 0.12), (0, 0.40, 0.15), (0, 0.52, 0.25), (0, 0.52, 0.39), (0, 0.42, 0.50)],
           [0.075, 0.07, 0.062, 0.055, 0.05], "mid", sides=4)                                  # tail
    b.ball((0, 0.40, 0.52), (0.065, 0.07, 0.06), "light", segs=4, rings=2)                      # telson
    b.spike((0, 0.38, 0.52), (0, 0.27, 0.46), 0.035, "pale")                                   # stinger

    def claw():
        b.limb([(0.12, -0.27, 0.10), (0.25, -0.34, 0.12), (0.29, -0.46, 0.12)], [0.04, 0.04, 0.05], "mid")
        b.ball((0.29, -0.50, 0.12), (0.07, 0.085, 0.06), "light", segs=5, rings=3)
        b.spike((0.33, -0.55, 0.12), (0.31, -0.68, 0.11), 0.035, "dark")
        b.spike((0.25, -0.55, 0.12), (0.23, -0.66, 0.11), 0.028, "dark")

    b.pair(claw)
    b.legs([(0.13, -0.24, 0.08), (0.15, -0.16, 0.08), (0.16, -0.09, 0.08), (0.15, -0.03, 0.08)],
           reach=0.2, lift=0.06, r=0.026, angles=(-55, -20, 15, 50))
    b.eyes((0.05, -0.27, 0.185), 0.028)
    b.m.anchor("head", (0, -0.20, 0.19))
    return b.m


# ---------------------------------------------------------------- new bugs
def millipede():
    """Arthropleura: a wide flat armoured millipede with alternating orange bands and many short legs."""
    b = Bug("bug_millipede")
    segs = bands(b, -0.34, 0.50, 7, 0.30, 0.21, 0.03, lambda i: "pale" if i % 2 else "light",
                 n=6, flat=0.5, taper=(1.0, 0.88))
    b.blob(-0.58, -0.28, 0.23, 0.20, 0.03, "mid", n=6, flat=0.55, peak=0.5, steps=1)            # head
    b.eyes((0.10, -0.47, 0.165), (0.038, 0.05, 0.038))
    b.antennae((0.07, -0.53, 0.10), [(0.16, -0.64, 0.13), (0.23, -0.68, 0.09)], 0.026)
    lean_legs(b, [(ww * 0.82, yc, 0.085) for yc, ww, tt, bb in segs[:6]], reach=0.19, lift=0.05, r=0.034,
              angles=(-42, -26, -10, 8, 26, 42))
    b.m.anchor("head", (0, -0.43, 0.205))
    return b.m


def eurypterid():
    """Jaekelopterus: a sea scorpion with a broad head shield, huge palps, oar paddles and a spike tail."""
    b = Bug("bug_eurypterid")
    b.blob(-0.56, -0.12, 0.29, 0.26, 0.03, coat(back="mid", flank="light", under="light", n=6), n=6, flat=0.5,
           peak=0.45, steps=2)                                                                  # prosoma
    bands(b, -0.14, 0.40, 5, 0.24, 0.24, 0.03, lambda i: "light" if i % 2 else "mid",
          n=6, flat=0.55, taper=(1.0, 0.55))
    b.wing([(0, 0.36, 0.26), (0, 0.52, 0.34), (0, 0.78, 0.37), (0, 0.50, 0.17)], "pale", 0.035)  # telson spike
    b.wings([(0.17, -0.16, 0.08), (0.43, -0.12, 0.06), (0.50, 0.16, 0.04), (0.22, 0.02, 0.07)],
            "pale", 0.032)                                                                      # oar paddles
    b.eyes((0.16, -0.36, 0.225), (0.055, 0.075, 0.04), segs=5, rings=2)

    def claw():
        b.m.tube([(0.13, -0.42, 0.10), (0.26, -0.52, 0.11), (0.31, -0.67, 0.115)], [0.055, 0.06, 0.07], "mid", sides=3)
        b.m.ball((0.32, -0.74, 0.115), (0.10, 0.125, 0.085), "light", segs=5, rings=2)
        b.spike((0.39, -0.81, 0.12), (0.36, -1.02, 0.10), 0.05, "pale")
        b.spike((0.26, -0.81, 0.11), (0.285, -0.97, 0.10), 0.04, "pale")

    b.pair(claw)
    lean_legs(b, [(0.19, -0.31, 0.075), (0.21, -0.20, 0.075), (0.21, -0.08, 0.075)], reach=0.27, lift=0.09,
              r=0.036, angles=(-48, -12, 18))
    b.m.anchor("head", (0, -0.34, 0.27))
    return b.m


def lobopod():
    """Hallucigenia: a worm-like body on wobbly tentacles with a row of long rigid spines along its back."""
    b = Bug("bug_lobopod")
    segs = bands(b, -0.20, 0.42, 6, 0.14, 0.29, 0.11, lambda i: "light" if i % 2 else "mid",
                 n=5, flat=0.85, taper=(1.0, 0.82), arch=0.02)
    b.spikes([(0.035, yc, tt - 0.05) for yc, ww, tt, bb in segs], (0.105, 0.05, 0.28), 0.05, "pale", sides=4)
    lean_legs(b, [(0.075, segs[i][0], 0.13) for i in (0, 1, 3, 4)], reach=0.17, lift=0.03, r=0.036,
              angles=(-36, -12, 12, 36))
    b.blob(-0.64, -0.16, 0.13, 0.25, 0.08, coat(back="light", flank="mid", under="mid", n=6), n=6, flat=0.7,
           peak=0.35, steps=1)                                                                  # long head
    b.eyes((0.062, -0.42, 0.228), (0.038, 0.048, 0.038))
    b.antennae((0.05, -0.55, 0.16), [(0.13, -0.68, 0.20), (0.18, -0.76, 0.15)], 0.024)
    b.m.anchor("head", (0, -0.46, 0.26))
    return b.m


def radiodont():
    """Anomalocaris: curled frontal appendages, stalked eyes, a segmented body with swimming flaps and a tail fan."""
    b = Bug("bug_radiodont")
    b.body([(-0.18, 0.24, 0.27, 0.05), (-0.04, 0.25, 0.28, 0.05), (0.10, 0.22, 0.26, 0.05),
            (0.22, 0.18, 0.24, 0.05), (0.34, 0.14, 0.21, 0.06), (0.46, 0.09, 0.17, 0.07)],
           coat(back=["mid", "light", "mid", "light", "mid"], flank="mid", under="dark", n=6), n=6, flat=0.55)
    b.blob(-0.60, -0.14, 0.26, 0.28, 0.05, coat(back="mid", flank="light", under="light", n=6), n=6, flat=0.5,
           steps=1)                                                                             # head
    flap_row(b, 0.24, [(-0.10, 0.15, 0.22, 0.20, 0.09), (0.00, 0.16, 0.24, 0.20, 0.09),
                       (0.10, 0.15, 0.22, 0.20, 0.09), (0.20, 0.14, 0.19, 0.20, 0.09),
                       (0.30, 0.13, 0.15, 0.20, 0.08)], "light", 0.022)
    fan(b, 0.44, 0.15, (0.16, 0.24, 0.14, 0.22), "pale", 0.022)

    def parts():
        b.m.tube([(0.13, -0.44, 0.21), (0.22, -0.48, 0.35)], [0.042, 0.036], "dark", sides=3)  # eye stalk
        b.m.ball((0.235, -0.49, 0.385), (0.075, 0.075, 0.07), "eye", segs=6, rings=3)
        b.m.tube([(0.08, -0.58, 0.13), (0.14, -0.73, 0.12), (0.10, -0.84, 0.06), (0.03, -0.88, 0.04)],
                 [0.055, 0.05, 0.04, 0.022], "pale", sides=4)                                   # curled appendage

    b.pair(parts)
    b.m.anchor("head", (0, -0.37, 0.285))
    return b.m


def opabiniid():
    """Opabinia: five eyes on top, a long flexible proboscis with a claw, a soft body with flaps and a small fan."""
    b = Bug("bug_opabiniid")
    b.body([(-0.20, 0.19, 0.24, 0.06), (-0.06, 0.20, 0.25, 0.06), (0.08, 0.17, 0.23, 0.06),
            (0.20, 0.13, 0.20, 0.07), (0.32, 0.09, 0.17, 0.08), (0.42, 0.06, 0.15, 0.09)],
           coat(back=["mid", "light", "mid", "light", "mid"], flank="mid", under="dark", n=6), n=6, flat=0.6)
    b.blob(-0.52, -0.18, 0.20, 0.28, 0.06, coat(back="light", flank="mid", under="mid", n=6), n=6, flat=0.5,
           peak=0.55, steps=2)                                                                  # head
    flap_row(b, 0.15, [(-0.10, 0.15, 0.15, 0.14, 0.07), (0.02, 0.15, 0.15, 0.14, 0.07),
                       (0.14, 0.14, 0.14, 0.14, 0.07), (0.26, 0.13, 0.12, 0.13, 0.06),
                       (0.36, 0.12, 0.09, 0.12, 0.05)], "light", 0.02)
    fan(b, 0.41, 0.13, (0.12, 0.19, 0.10, 0.17), "pale", 0.02)
    # proboscis: long, bends down and curls up at the claw
    b.m.tube([(0, -0.46, 0.11), (0, -0.62, 0.10), (0, -0.76, 0.05), (0, -0.88, 0.07), (0, -0.95, 0.13)],
             [0.05, 0.045, 0.04, 0.034, 0.028], "light", sides=3)
    b.spike((0, -0.94, 0.14), (0, -1.06, 0.21), 0.034, "pale")
    b.spike((0, -0.94, 0.12), (0, -1.05, 0.06), 0.034, "pale")
    # five eyes: a small centre one, an inner pair, and an outer pair raised on amber stalks
    b.ball((0, -0.46, 0.27), (0.055, 0.06, 0.055), "eye", segs=4, rings=2)
    b.eyes((0.09, -0.35, 0.305), (0.058, 0.065, 0.058))

    def outer():
        b.m.tube([(0.14, -0.32, 0.21), (0.21, -0.37, 0.34)], [0.036, 0.03], "pale", sides=3)
        b.m.ball((0.225, -0.385, 0.37), (0.062, 0.068, 0.062), "eye", segs=4, rings=2)

    b.pair(outer)
    b.m.anchor("head", (0, -0.34, 0.31))
    return b.m


def paddle_crab():
    """Callichimaera: a long-bodied crab with two enormous eyes, small claws and flattened paddle legs."""
    b = Bug("bug_paddle_crab")
    b.blob(-0.34, 0.44, 0.27, 0.32, 0.06, coat(back="mid", flank="light", under="dark", n=8), n=8, flat=0.5,
           peak=0.42, steps=2)                                                                  # long carapace
    b.antennae((0.04, -0.33, 0.09), [(0.09, -0.45, 0.08), (0.06, -0.53, 0.05)], 0.02)
    b.wings([(0.22, 0.12, 0.09), (0.42, 0.14, 0.07), (0.46, 0.38, 0.04), (0.26, 0.32, 0.06)], "pale", 0.024)
    b.wings([(0.20, 0.28, 0.09), (0.37, 0.31, 0.07), (0.40, 0.54, 0.04), (0.23, 0.45, 0.06)], "pale", 0.024)

    def stalk_eye():
        b.m.tube([(0.10, -0.26, 0.23), (0.14, -0.34, 0.33), (0.15, -0.38, 0.39)], [0.045, 0.04, 0.045], "dark", sides=3)
        b.m.ball((0.15, -0.42, 0.43), (0.085, 0.085, 0.085), "eye", segs=6, rings=2)

    b.pair(stalk_eye)

    def claw():
        b.m.tube([(0.10, -0.30, 0.09), (0.20, -0.42, 0.09), (0.22, -0.50, 0.09)], [0.035, 0.04, 0.045], "dark", sides=3)
        b.m.ball((0.22, -0.55, 0.09), (0.06, 0.07, 0.045), "light", segs=4, rings=2)
        b.spike((0.25, -0.59, 0.09), (0.24, -0.69, 0.085), 0.028, "dark")
        b.spike((0.19, -0.59, 0.09), (0.18, -0.68, 0.085), 0.024, "dark")

    b.pair(claw)
    lean_legs(b, [(0.20, -0.14, 0.09), (0.22, 0.02, 0.09)], reach=0.22, lift=0.07, r=0.032, angles=(-35, 5))
    b.m.anchor("head", (0, -0.16, 0.33))
    return b.m


def fork_back():
    """Euphoberia: a round-backed millipede carrying a row of tall forked orange spines."""
    b = Bug("bug_fork_back")
    segs = bands(b, -0.32, 0.42, 6, 0.17, 0.21, 0.02, lambda i: "light" if i % 2 else "mid",
                 n=5, flat=0.6, taper=(1.0, 0.82))
    for yc, ww, tt, bb in segs:                                                              # forked spines
        b.spike((0.0, yc, tt - 0.04), (0.0, yc - 0.15, tt + 0.18), 0.048, "pale")
        b.spike((0.0, yc, tt - 0.04), (0.0, yc + 0.16, tt + 0.18), 0.048, "pale")
    b.blob(-0.54, -0.26, 0.17, 0.21, 0.03, coat(back="light", flank="mid", under="mid", n=6), n=6, flat=0.6,
           steps=1)                                                                             # head
    b.eyes((0.075, -0.44, 0.16), (0.034, 0.045, 0.034))
    b.antennae((0.07, -0.49, 0.11), [(0.15, -0.61, 0.14), (0.21, -0.67, 0.10)], 0.026)
    lean_legs(b, [(ww * 0.84, yc, 0.07) for yc, ww, tt, bb in segs[:5]], reach=0.18, lift=0.05, r=0.032,
              angles=(-42, -22, -2, 18, 38))
    b.m.anchor("head", (0, -0.41, 0.215))
    return b.m


def lace_crab():
    """Marrella: a broad head shield trailing long peach spines, sweeping antennae and a row of legs."""
    b = Bug("bug_lace_crab")
    bands(b, -0.22, 0.42, 5, 0.13, 0.20, 0.05, lambda i: "light" if i % 2 else "mid",
          n=5, flat=0.6, taper=(1.0, 0.62))
    b.blob(-0.64, -0.18, 0.30, 0.22, 0.04, coat(back="mid", flank="light", under="light", n=6), n=6, flat=0.45,
           peak=0.55, steps=2)                                                                  # head shield
    b.spikes([(0.08, -0.28, 0.17), (0.20, -0.31, 0.13)], (0.05, 0.86, 0.12), 0.058, "pale", sides=3)  # long spines
    b.antennae((0.07, -0.54, 0.08), [(0.20, -0.68, 0.10), (0.36, -0.74, 0.09), (0.47, -0.70, 0.06)], 0.03)
    lean_legs(b, [(0.11, y, 0.07) for y in (-0.12, 0.00, 0.12, 0.24, 0.34)], reach=0.19, lift=0.06, r=0.03,
              angles=(-45, -24, -3, 16, 36))
    b.eyes((0.12, -0.46, 0.195), (0.038, 0.055, 0.038))
    b.m.anchor("head", (0, -0.36, 0.23))
    return b.m


def scale_slug():
    """Wiwaxia: a low slug-like body sheathed in rows of pale scales with tall yellow dorsal spines."""
    b = Bug("bug_scale_slug")
    surf = b.blob(-0.40, 0.50, 0.25, 0.24, 0.0, coat(back="mid", flank="dark", under="dark", n=8), n=8, flat=0.45,
                  peak=0.45, steps=2)
    for y in (-0.28, -0.16, -0.04, 0.08, 0.20, 0.32):
        b.on(surf, 0.085, y, 0.068, "light")
    for y in (-0.22, -0.09, 0.04, 0.17, 0.30):
        b.on(surf, 0.175, y, 0.062, "light")
    b.on(surf, 0.07, 0.41, 0.06, "pale")
    b.on(surf, 0.13, -0.31, 0.055, "pale")

    def spines():
        for y in (-0.16, 0.02, 0.20, 0.36):
            p = surf(0.06, y)
            b.spike((0.06, y, p.z - 0.06), (0.13, y + 0.04, p.z + 0.32), 0.052, "pale", sides=4)

    b.pair(spines)
    b.eyes((0.095, -0.32, 0.205), (0.035, 0.04, 0.035))
    b.antennae((0.055, -0.31, 0.20), [(0.06, -0.39, 0.31), (0.07, -0.43, 0.39)], 0.03, role="dark")
    b.m.anchor("head", (0, -0.30, 0.25))
    return b.m


def sieve_giant():
    """Aegirocassis: a giant filter feeder with a comb-basket of orange teeth and tall flanking flaps."""
    b = Bug("bug_sieve_giant")
    bands(b, -0.20, 0.46, 5, 0.26, 0.30, 0.05, lambda i: "light" if i % 2 else "mid",
          n=6, flat=0.55, taper=(1.0, 0.5))
    b.blob(-0.58, -0.16, 0.24, 0.28, 0.05, coat(back="mid", flank="light", under="light", n=6), n=6, flat=0.5,
           steps=1)                                                                             # head
    flap_row(b, 0.26, [(-0.12, 0.20, 0.22, 0.24, 0.13), (0.02, 0.21, 0.23, 0.24, 0.13),
                       (0.16, 0.20, 0.20, 0.24, 0.13), (0.30, 0.18, 0.16, 0.22, 0.12),
                       (0.42, 0.17, 0.11, 0.20, 0.10)], "light", 0.024)
    fan(b, 0.45, 0.19, (0.12, 0.20, 0.11, 0.18), "pale", 0.022)
    b.eyes((0.15, -0.42, 0.245), (0.045, 0.06, 0.045), segs=4, rings=2)

    def sieve():
        b.m.tube([(0.11, -0.54, 0.16), (0.17, -0.70, 0.17), (0.12, -0.84, 0.12), (0.04, -0.90, 0.08)],
                 [0.055, 0.055, 0.045, 0.035], "pale", sides=3)
        b.spike((0.14, -0.70, 0.13), (0.0, -0.74, 0.05), 0.04, "pale")
        b.spike((0.10, -0.81, 0.09), (0.0, -0.86, 0.03), 0.04, "pale")
        b.spike((0.06, -0.88, 0.07), (0.0, -0.95, 0.02), 0.036, "pale")

    b.pair(sieve)
    b.m.anchor("head", (0, -0.36, 0.29))
    return b.m


def tin_clam():
    """Tokummia: a two-valved clam-like shell on many legs, with big mint antennae and eyes poking out front."""
    b = Bug("bug_tin_clam")

    def valve_role(p):
        if p.x < -0.25:
            return "dark"
        return "light" if p.z > 0.3 else "mid"

    mk = b.m.mark()
    b.m.ball((0.115, 0.04, 0.29), (0.135, 0.42, 0.24), valve_role, segs=8, rings=4)             # +X valve
    b.m.mirror(mk)
    b.blob(-0.60, -0.28, 0.15, 0.22, 0.05, coat(back="mid", flank="dark", under="dark", n=6), n=6, flat=0.6,
           steps=1)                                                                             # head
    b.eyes((0.105, -0.48, 0.20), (0.04, 0.05, 0.04))
    b.antennae((0.07, -0.55, 0.11), [(0.20, -0.69, 0.12), (0.34, -0.73, 0.08), (0.45, -0.66, 0.06)], 0.035,
               role="pale")
    b.spike((0, 0.38, 0.29), (0, 0.64, 0.27), 0.06, "pale", sides=3)
    lean_legs(b, [(0.09, y, 0.07) for y in (-0.22, -0.10, 0.02, 0.14, 0.26)], reach=0.28, lift=0.03, r=0.036,
              angles=(-38, -19, 0, 19, 38))
    b.m.anchor("head", (0, -0.14, 0.51))
    return b.m


def coal_centipede():
    """Mazoscolopendra: a flat red centipede with long antennae, many legs and hooked yellow venom claws."""
    b = Bug("bug_coal_centipede")
    segs = bands(b, -0.28, 0.44, 6, 0.20, 0.17, 0.02, lambda i: "light" if i % 2 else "mid",
                 n=5, flat=0.5, taper=(1.0, 0.8))
    b.blob(-0.54, -0.24, 0.19, 0.19, 0.03, coat(back="light", flank="mid", under="mid", n=6), n=6, flat=0.55,
           steps=1)                                                                             # head

    def fangs():
        b.m.tube([(0.13, -0.38, 0.085), (0.20, -0.52, 0.075), (0.12, -0.64, 0.055), (0.02, -0.62, 0.045)],
                 [0.055, 0.055, 0.042, 0.016], "pale", sides=3)                                 # venom claw

    b.pair(fangs)
    b.eyes((0.095, -0.44, 0.15), (0.036, 0.046, 0.036))
    b.antennae((0.07, -0.49, 0.10), [(0.16, -0.64, 0.13), (0.30, -0.72, 0.09)], 0.032)
    lean_legs(b, [(ww * 0.86, yc, 0.07) for yc, ww, tt, bb in segs], reach=0.22, lift=0.06, r=0.032,
              angles=(-45, -27, -9, 9, 27, 45))
    b.m.anchor("head", (0, -0.39, 0.205))
    return b.m


def buried_mouth():
    """Pambdelurion: a lobopodian with an oversized head, a huge coral funnel mouth, flaps and stubby legs."""
    b = Bug("bug_buried_mouth")
    b.blob(-0.62, -0.22, 0.30, 0.34, 0.06, coat(back="light", flank="mid", under="mid", n=8), n=8, flat=0.5,
           peak=0.45, steps=2)                                                                  # big head
    b.m.cyl((0, -0.55, 0.155), (0, -0.80, 0.12), 0.13, "pale", r1=0.22, sides=8)                # funnel mouth
    b.ball((0, -0.815, 0.12), (0.155, 0.05, 0.155), "dark", segs=5, rings=2)                    # dark throat
    bands(b, -0.22, 0.42, 5, 0.23, 0.26, 0.04, lambda i: "light" if i % 2 else "mid",
          n=6, flat=0.55, taper=(1.0, 0.5))
    flap_row(b, 0.23, [(-0.14, 0.15, 0.18, 0.22, 0.12), (0.00, 0.16, 0.19, 0.22, 0.12),
                       (0.14, 0.15, 0.17, 0.22, 0.12), (0.28, 0.14, 0.13, 0.20, 0.10)], "light", 0.022)
    b.eyes((0.15, -0.44, 0.305), (0.04, 0.055, 0.04))
    lean_legs(b, [(0.14, y, 0.08) for y in (-0.10, 0.06, 0.22)], reach=0.14, lift=0.03, r=0.042, angles=(-30, 0, 30))
    b.m.anchor("head", (0, -0.36, 0.345))
    return b.m


def build():
    models = [
        millipede(),
        trilobite(),
        eurypterid(),
        scorpion(),
        lobopod(),
        radiodont(),
        opabiniid(),
        paddle_crab(),
        fork_back(),
        lace_crab(),
        scale_slug(),
        sieve_giant(),
        tin_clam(),
        coal_centipede(),
        buried_mouth(),
    ]
    return models


if __name__ == "__main__":
    reset_scene()
    finish(build(), "bugs-palaeo.glb")
