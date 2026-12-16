"""Original bug figurines: hoppers, runners and fliers.

    blender --background --factory-startup --python-exit-code 1 --python scripts/colonia-bugs-flyers.py -- --preview .scratch/flyers/sheet.png

Writes client/src/colonia/assets/bugs-flyers.glb. Every model is named bug_<kind> (kind with - replaced by _), and the
game picks it up by that name (client/src/colonia/units3d.js). See colonia_bugkit.py for the parts and conventions.
Species with their own model: bug_bocydium (treehopper with four stalked globes) and bug_phrictus (lanternfly with a
forked snout).
Kinds: treehopper, lanternfly, leafhopper, stick, cicada, roach, cricket, antlion, tree-lobster, dragonfly, louse, flea,
song-cricket, titan-hopper, walking-leaf, six-wing.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from colonia_bugkit import Bug, coat, finish  # noqa: E402
from colonia_kit import Vector, reset_scene  # noqa: E402

FOOT = 0.012  # z of every foot tip, so the legs define the ground plane


def legp(b, root, knee, foot, r=0.03, role="dark", tip=0.45, sides=3):
    """Mirrored pair of chunky jointed legs through three points on the +X side."""
    b.pair(lambda: b.m.tube([root, knee, foot], [r, r * 0.85, r * tip], role, sides=sides))


def studp(b, c, r, role="pale", normal=(0, 0, 1)):
    """Mirrored studs at c on the +X side."""
    b.pair(lambda: b.spot(c, r, role, normal))


def on_tri(b, p0, p1, p2, u, v, r=0.04, role="pale"):
    """Mirrored stud at p0 + u*(p1-p0) + v*(p2-p0), standing on the up-facing side of triangle p0,p1,p2."""
    p0, p1, p2 = Vector(p0), Vector(p1), Vector(p2)
    c = p0 + (p1 - p0) * u + (p2 - p0) * v
    n = (p1 - p0).cross(p2 - p0)
    if n.z < 0:
        n = -n
    b.pair(lambda: b.spot(c, r, role, n))


def treehopper():
    """Thorn treehopper (Umbonia): a squat hopper whose pronotum climbs into a tall two-tone thorn."""
    b = Bug("bug_treehopper")
    b.blob(-0.16, 0.46, 0.155, 0.31, 0.11, "mid", n=8, flat=0.5, peak=0.35, steps=2)   # body under the wings
    b.wings([(0.02, -0.06, 0.36), (0.14, -0.08, 0.30), (0.24, 0.12, 0.20), (0.07, 0.50, 0.12), (0.025, 0.42, 0.22)], "light")
    b.blob(-0.30, -0.06, 0.19, 0.37, 0.11, "mid", peak=0.45, steps=2)                   # pronotum
    b.horn((0, -0.10, 0.32), (0, 0.05, 0.77), 0.095, "mid", bend=(0, 0.03, 0.06), sides=3, tip_scale=0.45)
    b.spike((0, 0.034, 0.71), (0, 0.12, 0.95), 0.046, "pale", sides=3)                  # thorn tip
    b.blob(-0.46, -0.27, 0.14, 0.30, 0.13, "mid", peak=0.42, steps=1, n=6)              # head
    b.eyes((0.115, -0.37, 0.28), (0.06, 0.065, 0.06), segs=6, rings=2)
    b.antennae((0.06, -0.45, 0.25), [(0.14, -0.61, 0.33)], r=0.02)
    b.legs([(0.11, -0.29, 0.16), (0.13, -0.11, 0.15), (0.13, 0.08, 0.14)], reach=0.16, lift=0.02, r=0.034, angles=(-40, 0, 40))
    b.m.anchor("head", (0, -0.37, 0.31))
    return b.m


def bocydium():
    """Bocydium treehopper: the mobile, four stalked balls sprouting from a tall saddle-shaped pronotum."""
    b = Bug("bug_bocydium")
    b.blob(-0.16, 0.44, 0.15, 0.30, 0.11, "mid", n=8, flat=0.5, peak=0.35, steps=1)
    b.wings([(0.02, -0.07, 0.35), (0.15, -0.09, 0.29), (0.22, 0.14, 0.19), (0.03, 0.46, 0.14)], "light")
    b.blob(-0.30, -0.08, 0.16, 0.37, 0.12, "mid", peak=0.42, steps=1)                   # saddle-shaped pronotum

    def globes():
        b.m.tube([(0.055, -0.17, 0.35), (0.15, -0.16, 0.635)], [0.042, 0.028], "dark", sides=3)
        b.m.ball((0.15, -0.16, 0.67), (0.085, 0.085, 0.085), "pale", segs=5, rings=3)
        b.m.tube([(0.075, -0.22, 0.32), (0.33, -0.24, 0.405)], [0.04, 0.026], "dark", sides=3)
        b.m.ball((0.335, -0.24, 0.43), (0.078, 0.078, 0.078), "pale", segs=5, rings=3)
    b.pair(globes)

    b.ball((0, -0.37, 0.265), (0.115, 0.10, 0.095), "mid", segs=6, rings=3)             # head
    b.eyes((0.105, -0.38, 0.285), (0.055, 0.06, 0.055), segs=6, rings=2)
    b.antennae((0.055, -0.44, 0.24), [(0.13, -0.60, 0.32)], r=0.02)
    b.legs([(0.10, -0.29, 0.16), (0.12, -0.10, 0.15), (0.12, 0.08, 0.14)], reach=0.16, lift=0.02, r=0.034, angles=(-40, 0, 40))
    b.m.anchor("head", (0, -0.37, 0.36))
    return b.m


def _lanternfly(name, snout):
    """Shared lanternfly body: compact green/brown hopper with bright tent wings; snout(b) adds the rostrum."""
    b = Bug(name)
    b.blob(-0.14, 0.38, 0.135, 0.35, 0.12, "mid", peak=0.35, steps=2)
    b.blob(-0.34, -0.11, 0.115, 0.345, 0.14, "mid", peak=0.42, steps=1)                 # head
    snout(b)
    b.eyes((0.09, -0.23, 0.34), (0.055, 0.06, 0.058), segs=6, rings=2)
    b.wings([(0.10, 0.20, 0.20), (0.219, 0.232, 0.162), (0.214, 0.568, 0.109), (0.08, 0.60, 0.14)], "pale")  # hind wings
    fore = [(0.02, -0.10, 0.40), (0.188, -0.038, 0.294), (0.30, 0.16, 0.203), (0.132, 0.489, 0.188), (0.02, 0.52, 0.24)]
    b.wings(fore, "light")
    on_tri(b, fore[0], fore[1], fore[2], 0.45, 0.25, 0.05, "mid")
    on_tri(b, fore[0], fore[2], fore[4], 0.42, 0.25, 0.05, "mid")
    b.legs([(0.10, -0.14, 0.16), (0.11, 0.0, 0.15), (0.11, 0.13, 0.15)], reach=0.18, lift=0.0, r=0.03, angles=(-40, 0, 40))
    b.m.anchor("head", (0, -0.23, 0.35))
    return b.m


def lanternfly():
    """Pyrops lanternfly: a long upcurved snout and bright wings held tent-like over the back."""
    def snout(b):
        b.horn((0, -0.26, 0.29), (0, -0.84, 0.86), 0.07, "pale", bend=(0, -0.08, 0.12), sides=4, tip_scale=0.22)
    return _lanternfly("bug_lanternfly", snout)


def phrictus():
    """Phrictus lanternfly: the snout runs out into a wide fork of two prongs."""
    def snout(b):
        b.horn((0, -0.26, 0.29), (0, -0.56, 0.56), 0.07, "pale", bend=(0, -0.03, 0.10), sides=4, tip_scale=0.7)
        b.pair(lambda: b.m.tube([(0.02, -0.54, 0.54), (0.13, -0.60, 0.56), (0.25, -0.68, 0.57)], [0.045, 0.036, 0.016], "pale", sides=3))
    return _lanternfly("bug_phrictus", snout)


def leafhopper():
    """Graphocephala leafhopper: slim wedge with big eyes, striped back and wings folded roof-like."""
    b = Bug("bug_leafhopper")
    b.body([(-0.34, 0.125, 0.34, 0.14), (-0.16, 0.16, 0.39, 0.12), (0.06, 0.155, 0.36, 0.12), (0.30, 0.12, 0.28, 0.12), (0.52, 0.045, 0.18, 0.13)],
           coat(back=["mid", "light", "pale", "light"], flank="mid", under="dark"), n=8, flat=0.55)
    b.blob(-0.52, -0.33, 0.15, 0.34, 0.14, "pale", peak=0.45, steps=1)                  # wedge head
    b.eyes((0.125, -0.42, 0.32), (0.06, 0.065, 0.065), segs=6, rings=3)
    b.antennae((0.06, -0.50, 0.30), [(0.14, -0.63, 0.40)], r=0.018)
    b.legs([(0.11, -0.25, 0.15), (0.135, -0.07, 0.14)], reach=0.16, lift=0.02, r=0.03, angles=(-38, 2))
    legp(b, (0.125, 0.18, 0.13), (0.23, 0.28, 0.23), (0.33, 0.46, FOOT), r=0.036)
    b.m.anchor("head", (0, -0.43, 0.35))
    return b.m


def stick():
    """Thorny stick insect (Heteropteryx): a thin twig of a body, long sprawling legs and thorns along its back."""
    b = Bug("bug_stick")
    b.body([(-0.34, 0.07, 0.29, 0.21), (-0.14, 0.08, 0.31, 0.20), (0.08, 0.075, 0.30, 0.20), (0.30, 0.07, 0.28, 0.20), (0.50, 0.05, 0.26, 0.20)],
           ["mid", "light", "mid", "light"], n=6)
    b.ball((0, -0.40, 0.26), (0.065, 0.08, 0.06), "mid", segs=6, rings=3)               # head
    b.eyes((0.055, -0.41, 0.28), (0.036, 0.04, 0.04))
    b.antennae((0.045, -0.43, 0.29), [(0.12, -0.58, 0.40), (0.20, -0.70, 0.48)], r=0.018)
    for y, z, h in ((-0.22, 0.29, 0.13), (-0.04, 0.30, 0.15), (0.14, 0.29, 0.14), (0.32, 0.28, 0.12)):
        b.spike((0, y, z), (0, y + 0.07, z + h), 0.034, "pale", sides=3)
    b.spikes([(0.06, -0.20, 0.26), (0.065, -0.02, 0.26)], (0.09, 0.05, 0.07), 0.028, "pale", sides=3)
    b.legs([(0.06, -0.22, 0.25), (0.065, -0.02, 0.25), (0.065, 0.20, 0.25)], reach=0.38, lift=0.08, r=0.03, angles=(-62, 5, 58))
    b.m.anchor("head", (0, -0.40, 0.33))
    return b.m


def cicada():
    """Cicada (Brevisana): stout body, wide head with big eyes and clear tent wings over the abdomen."""
    b = Bug("bug_cicada")
    b.body([(-0.20, 0.17, 0.40, 0.12), (0.02, 0.19, 0.42, 0.11), (0.24, 0.16, 0.35, 0.11), (0.46, 0.09, 0.25, 0.13)],
           ["mid", "light", "mid"], n=8, flat=0.6)
    b.blob(-0.44, -0.20, 0.22, 0.36, 0.10, "mid", peak=0.45, steps=2)                   # wide head
    b.eyes((0.185, -0.36, 0.33), (0.075, 0.07, 0.07), segs=6, rings=3)
    studp(b, (0.07, -0.45, 0.28), 0.04, "pale", (0, -0.9, 0.44))                        # brow marks
    fore = [(0.02, -0.06, 0.43), (0.16, -0.10, 0.37), (0.32, 0.14, 0.20), (0.11, 0.66, 0.09), (0.025, 0.52, 0.23)]
    b.wings(fore, "light", thick=0.014)
    on_tri(b, fore[0], fore[2], fore[4], 0.34, 0.33, 0.05, "pale")
    b.legs([(0.14, -0.24, 0.15), (0.15, -0.05, 0.14), (0.14, 0.16, 0.13)], reach=0.18, lift=0.01, r=0.038, angles=(-35, 0, 35))
    b.m.anchor("head", (0, -0.34, 0.38))
    return b.m


def roach():
    """Hissing cockroach: wingless mahogany dome, long whips and spiny legs."""
    b = Bug("bug_roach")
    b.body([(-0.26, 0.16, 0.34, 0.10), (-0.12, 0.22, 0.43, 0.09), (0.10, 0.235, 0.45, 0.09), (0.32, 0.20, 0.38, 0.10), (0.52, 0.10, 0.26, 0.12)],
           coat(back=["mid", "light", "mid", "light"], flank=["mid", "light", "mid", "light"], under="dark"), n=8, flat=0.5)
    b.blob(-0.36, -0.14, 0.205, 0.39, 0.10, "mid", peak=0.45, steps=1)                  # pronotum shield
    b.blob(-0.48, -0.31, 0.12, 0.27, 0.11, "mid", peak=0.45, steps=1, n=6)              # tucked head
    b.eyes((0.10, -0.42, 0.25), (0.05, 0.055, 0.05), segs=6, rings=2)
    b.antennae((0.08, -0.43, 0.26), [(0.25, -0.62, 0.40), (0.48, -0.66, 0.45), (0.64, -0.54, 0.38)], r=0.022)
    b.legs([(0.17, -0.16, 0.16), (0.205, 0.04, 0.15), (0.18, 0.24, 0.15)], reach=0.22, lift=0.04, r=0.042, angles=(-40, 0, 40))
    for root, foot in (((0.17, -0.16, 0.16), (0.339, -0.301, 0.017)), ((0.205, 0.04, 0.15), (0.425, 0.04, 0.017)), ((0.18, 0.24, 0.15), (0.349, 0.381, 0.017))):
        r0, f0 = Vector(root), Vector(foot)
        p = r0 + (f0 - r0) * 0.72 + Vector((0, 0, 0.045))
        b.spikes([p], (0.06, 0.035, 0.045), 0.026, "light", sides=3)
    b.m.anchor("head", (0, -0.39, 0.28))
    return b.m


def cricket():
    """Mole cricket (Gryllotalpa): a velvety barrel of a body pushed along by two big toothed shovel forelegs."""
    b = Bug("bug_cricket")
    b.body([(-0.24, 0.13, 0.33, 0.12), (-0.06, 0.155, 0.36, 0.11), (0.18, 0.15, 0.33, 0.11), (0.42, 0.11, 0.26, 0.12), (0.54, 0.05, 0.20, 0.13)],
           coat(back=["mid", "light", "mid", "mid"], flank="mid", under="dark"), n=8, flat=0.55)
    b.blob(-0.42, -0.22, 0.13, 0.30, 0.12, "mid", peak=0.42, steps=1, n=6)              # head
    b.blob(-0.34, -0.04, 0.17, 0.38, 0.11, "mid", peak=0.42, steps=1)                   # pronotum
    b.eyes((0.10, -0.34, 0.26), (0.04, 0.045, 0.045))
    b.antennae((0.06, -0.40, 0.26), [(0.12, -0.53, 0.31)], r=0.018)
    b.wings([(0.015, -0.08, 0.37), (0.11, -0.10, 0.32), (0.19, 0.10, 0.22), (0.08, 0.46, 0.13), (0.02, 0.38, 0.24)], "light")

    def shovel():
        b.m.tube([(0.11, -0.22, 0.21), (0.27, -0.30, 0.25)], [0.06, 0.052], "dark", sides=4)
        b.m.plate([(0.21, -0.31, 0.23), (0.37, -0.29, 0.23), (0.46, -0.44, 0.11), (0.34, -0.62, 0.07), (0.20, -0.50, 0.11)], 0.04, "light")
        b.m.cone((0.355, -0.585, 0.085), (0.34, -0.75, 0.02), 0.045, "pale", sides=3)
        b.m.cone((0.235, -0.525, 0.095), (0.18, -0.67, 0.02), 0.04, "pale", sides=3)
    b.pair(shovel)

    b.legs([(0.13, -0.06, 0.15)], reach=0.19, lift=0.04, r=0.035, angles=(8,))
    b.legs([(0.14, 0.16, 0.15)], reach=0.24, lift=0.05, r=0.04, angles=(42,))
    b.spikes([(0.04, 0.53, 0.16)], (0.05, 0.10, 0.02), 0.025, "dark", sides=3)          # tail cerci
    b.m.anchor("head", (0, -0.33, 0.32))
    return b.m


def antlion():
    """Antlion larva (Myrmeleon): a fat bristly grub with enormous arched sickle jaws."""
    b = Bug("bug_antlion")
    b.body([(-0.14, 0.17, 0.34, 0.08), (0.04, 0.22, 0.39, 0.07), (0.24, 0.215, 0.36, 0.075), (0.46, 0.13, 0.25, 0.10)],
           coat(back=["mid", "light", "mid"], flank=["mid", "light", "mid"], under="dark"), n=8, flat=0.55)
    b.blob(-0.38, -0.10, 0.18, 0.32, 0.09, "light", peak=0.45, steps=1, flat=0.45)     # broad flat head
    b.eyes((0.125, -0.29, 0.285), (0.045, 0.05, 0.05), segs=6, rings=2)
    b.pair(lambda: b.m.tube([(0.10, -0.32, 0.21), (0.29, -0.46, 0.31), (0.27, -0.68, 0.27), (0.08, -0.86, 0.15)],
                            [0.072, 0.058, 0.038, 0.008], "dark", sides=3))              # sickle jaws
    b.spikes([(0.17, -0.05, 0.25), (0.215, 0.08, 0.27), (0.21, 0.24, 0.26), (0.12, 0.40, 0.20)], (0.10, 0.04, 0.07), 0.026, "pale", sides=3)
    b.legs([(0.16, -0.06, 0.12), (0.19, 0.06, 0.12), (0.18, 0.20, 0.12)], reach=0.15, lift=0.02, r=0.032, angles=(-40, 0, 40))
    b.m.anchor("head", (0, -0.26, 0.33))
    return b.m


def tree_lobster():
    """Lord Howe Island stick insect (Dryococelus): stout, heavy-bodied and wingless, on thick legs."""
    b = Bug("bug_tree_lobster")
    b.body([(-0.32, 0.10, 0.33, 0.15), (-0.10, 0.13, 0.38, 0.13), (0.12, 0.14, 0.38, 0.13), (0.34, 0.125, 0.34, 0.13), (0.54, 0.06, 0.26, 0.16)],
           coat(back=["mid", "light", "mid", "light"], flank=["mid", "light", "mid", "light"], under="dark"), n=8, flat=0.5)
    b.blob(-0.26, -0.02, 0.145, 0.39, 0.13, "light", peak=0.45, steps=1)                # stout pronotum
    b.blob(-0.46, -0.26, 0.10, 0.32, 0.15, "mid", peak=0.45, steps=1)                   # head
    b.eyes((0.085, -0.38, 0.28), (0.05, 0.055, 0.055), segs=6, rings=2)
    b.antennae((0.05, -0.45, 0.31), [(0.12, -0.62, 0.42), (0.20, -0.74, 0.48)], r=0.022, role="pale")
    studp(b, (0.125, 0.08, 0.31), 0.04, "pale", (1, 0, 0.35))
    studp(b, (0.12, 0.30, 0.28), 0.036, "pale", (1, 0, 0.3))
    b.legs([(0.10, -0.22, 0.22), (0.115, 0.0, 0.22), (0.11, 0.22, 0.21)], reach=0.24, lift=0.06, r=0.05, role="light", angles=(-50, 0, 45))
    b.m.anchor("head", (0, -0.37, 0.33))
    return b.m


def dragonfly():
    """Giant dragonfly (Meganeura): huge eyes, four long wings held flat and a banded needle abdomen."""
    b = Bug("bug_dragonfly")
    b.ball((0, -0.40, 0.33), (0.085, 0.075, 0.08), "mid", segs=6, rings=3)                                     # head
    b.eyes((0.085, -0.41, 0.34), (0.075, 0.08, 0.075), segs=6, rings=3)
    b.blob(-0.37, -0.10, 0.115, 0.41, 0.19, "mid", peak=0.4)                                                  # thorax
    b.body([(-0.12, 0.05, 0.37, 0.27), (0.10, 0.045, 0.355, 0.27), (0.32, 0.04, 0.34, 0.265), (0.54, 0.03, 0.325, 0.265)],
           ["mid", "light", "mid"], n=6)                                                                       # abdomen
    b.wings([(0.06, -0.30, 0.40), (0.30, -0.40, 0.43), (0.56, -0.34, 0.42), (0.58, -0.24, 0.41), (0.30, -0.20, 0.40), (0.06, -0.22, 0.395)], "light")
    b.wings([(0.06, -0.17, 0.39), (0.28, -0.15, 0.41), (0.52, -0.02, 0.40), (0.50, 0.10, 0.39), (0.26, 0.02, 0.385), (0.06, -0.09, 0.385)], "light")
    b.legs([(0.07, -0.30, 0.20), (0.08, -0.22, 0.19), (0.08, -0.14, 0.19)], reach=0.13, lift=0.0, r=0.02, angles=(-35, 0, 35))
    b.m.anchor("head", (0, -0.40, 0.41))
    return b.m


def louse():
    """Chewing louse (Menacanthus): a flat golden body under a broad head, gripping with hooked legs."""
    b = Bug("bug_louse")
    b.body([(-0.16, 0.18, 0.19, 0.08), (0.02, 0.22, 0.25, 0.07), (0.20, 0.21, 0.24, 0.07), (0.38, 0.12, 0.18, 0.09)],
           coat(back=["mid", "pale", "mid"], flank=["mid", "pale", "mid"], under="dark"), n=8, flat=0.4)
    b.blob(-0.42, -0.14, 0.225, 0.26, 0.07, "light", peak=0.48, steps=2, flat=0.4)     # broad head
    b.eyes((0.165, -0.34, 0.19), (0.045, 0.05, 0.045), segs=6, rings=2)
    b.antennae((0.09, -0.42, 0.21), [(0.14, -0.53, 0.28), (0.16, -0.62, 0.25)], r=0.022)
    b.legs([(0.16, -0.14, 0.12), (0.18, 0.04, 0.11), (0.17, 0.22, 0.11)], reach=0.15, lift=0.05, r=0.04, angles=(-45, 0, 45))
    for fx, fy in ((0.266, -0.246), (0.33, 0.04), (0.276, 0.326)):
        b.pair(lambda fx=fx, fy=fy: b.m.cone((fx + 0.01, fy + 0.01, 0.03), (fx - 0.055, fy + 0.035, 0.02), 0.026, "dark", sides=3))
    b.m.anchor("head", (0, -0.30, 0.28))
    return b.m


def flea():
    """Giant flea (Pseudopulex): squeezed from side to side, bristling with spines, on huge jumping hind legs."""
    b = Bug("bug_flea")
    b.body([(-0.20, 0.065, 0.44, 0.16), (0.0, 0.085, 0.49, 0.12), (0.22, 0.085, 0.45, 0.14), (0.42, 0.055, 0.35, 0.20)],
           coat(back=["mid", "light", "mid"], flank=["mid", "light", "mid"], under="dark"), n=8, flat=0.6)
    b.blob(-0.44, -0.16, 0.085, 0.42, 0.20, "mid", peak=0.45, steps=1)                  # sloped head
    b.eyes((0.075, -0.33, 0.35), (0.04, 0.045, 0.045))
    b.antennae((0.05, -0.38, 0.39), [(0.11, -0.47, 0.45)], r=0.018)
    b.spikes([(0.072, -0.06, 0.38), (0.082, 0.10, 0.38), (0.078, 0.26, 0.34)], (0.045, 0.10, 0.05), 0.026, "pale", sides=3)
    for y, z in ((-0.12, 0.43), (0.0, 0.48), (0.14, 0.46)):
        b.spike((0, y, z), (0, y + 0.07, z + 0.075), 0.03, "pale", sides=3)

    def jump():
        b.m.tube([(0.07, 0.20, 0.30), (0.13, 0.34, 0.62)], [0.06, 0.045], "dark", sides=4)
        b.m.tube([(0.13, 0.34, 0.62), (0.15, 0.50, 0.38), (0.17, 0.64, FOOT)], [0.038, 0.03, 0.012], "dark", sides=3)
    b.pair(jump)

    b.legs([(0.075, -0.20, 0.21), (0.08, 0.02, 0.20)], reach=0.14, lift=0.02, r=0.028, angles=(-40, 0))
    b.m.anchor("head", (0, -0.34, 0.43))
    return b.m


def song_cricket():
    """Jurassic cricket (Archaboilus): thread antennae, folded wings over the back and big jumping hind legs."""
    b = Bug("bug_song_cricket")
    b.body([(-0.24, 0.12, 0.34, 0.13), (-0.02, 0.14, 0.375, 0.12), (0.22, 0.13, 0.34, 0.12), (0.48, 0.08, 0.26, 0.14)],
           coat(back=["mid", "light", "mid"], flank="mid", under="dark"), n=8, flat=0.55)
    b.blob(-0.42, -0.22, 0.125, 0.35, 0.14, "mid", peak=0.45, steps=1)                  # head
    b.eyes((0.105, -0.32, 0.34), (0.06, 0.06, 0.06), segs=6, rings=2)
    b.antennae((0.045, -0.38, 0.35), [(0.15, -0.58, 0.46), (0.30, -0.72, 0.52)], r=0.02)
    fore = [(0.02, -0.09, 0.40), (0.16, -0.11, 0.33), (0.27, 0.13, 0.22), (0.10, 0.62, 0.11), (0.02, 0.49, 0.25)]
    b.wings(fore, "light")
    on_tri(b, fore[0], fore[1], fore[2], 0.45, 0.25, 0.045, "pale")

    def hind():
        b.m.tube([(0.09, 0.12, 0.27), (0.16, 0.27, 0.46), (0.20, 0.39, 0.59)], [0.048, 0.072, 0.042], "dark", sides=4)
        b.m.tube([(0.20, 0.39, 0.59), (0.27, 0.54, 0.31), (0.33, 0.70, FOOT)], [0.04, 0.032, 0.014], "dark", sides=3)
    b.pair(hind)

    b.legs([(0.085, -0.18, 0.18), (0.095, 0.0, 0.18)], reach=0.15, lift=0.02, r=0.028, angles=(-40, 0))
    b.m.anchor("head", (0, -0.32, 0.36))
    return b.m


def titan_hopper():
    """Titanhopper (Gigatitan): bulky body, broad gold tent wings and massive hind legs."""
    b = Bug("bug_titan_hopper")
    b.blob(-0.18, 0.40, 0.19, 0.40, 0.12, "mid", peak=0.38, steps=1)                    # barrel body
    b.blob(-0.26, -0.02, 0.21, 0.43, 0.11, "mid", peak=0.45, steps=1)                   # pronotum
    b.blob(-0.46, -0.20, 0.165, 0.37, 0.12, "mid", peak=0.45, steps=1)                  # big head
    b.eyes((0.145, -0.34, 0.34), (0.07, 0.07, 0.07), segs=6, rings=3)
    b.antennae((0.075, -0.41, 0.35), [(0.17, -0.62, 0.50)], r=0.024)
    fore = [(0.02, -0.06, 0.43), (0.20, -0.10, 0.35), (0.40, 0.14, 0.16), (0.17, 0.62, 0.09), (0.025, 0.47, 0.22)]
    b.wings(fore, "light", thick=0.014)
    on_tri(b, fore[0], fore[2], fore[4], 0.34, 0.33, 0.055, "pale")
    def hind():
        b.m.tube([(0.16, 0.12, 0.24), (0.31, 0.36, 0.47)], [0.055, 0.09], "dark", sides=4)
        b.m.tube([(0.31, 0.36, 0.47), (0.37, 0.50, 0.27), (0.43, 0.64, FOOT)], [0.045, 0.036, 0.014], "dark", sides=3)
    b.pair(hind)
    b.legs([(0.14, -0.22, 0.17), (0.16, -0.02, 0.17)], reach=0.20, lift=0.04, r=0.042, angles=(-38, 5))
    b.m.anchor("head", (0, -0.34, 0.38))
    return b.m


def walking_leaf():
    """Walking leaf (Eophyllium): a flat leaf with a pale midrib and veins, carried on lobed leaf-like legs."""
    b = Bug("bug_walking_leaf")
    b.body([(-0.28, 0.07, 0.15, 0.07), (-0.12, 0.19, 0.20, 0.06), (0.08, 0.27, 0.215, 0.06), (0.32, 0.22, 0.19, 0.06), (0.60, 0.015, 0.11, 0.07)],
           coat(back="mid", flank="mid", under="dark"), n=8, flat=0.35)
    b.ball((0, -0.32, 0.15), (0.07, 0.085, 0.065), "mid", segs=6, rings=3)              # head
    b.eyes((0.055, -0.34, 0.175), (0.035, 0.04, 0.04))
    b.antennae((0.035, -0.37, 0.185), [(0.15, -0.66, 0.30)], r=0.02)
    b.m.tube([(0, -0.17, 0.198), (0, 0.06, 0.212), (0, 0.32, 0.19), (0, 0.56, 0.125)], [0.026, 0.032, 0.026, 0.012], "light", sides=3)  # midrib
    for pts in ([(0.012, -0.115, 0.203), (0.135, 0.055, 0.20), (0.012, -0.05, 0.207)],
                [(0.012, 0.015, 0.21), (0.155, 0.19, 0.188), (0.012, 0.085, 0.2155)],
                [(0.012, 0.16, 0.208), (0.145, 0.33, 0.176), (0.012, 0.22, 0.202)]):
        b.wings(pts, "light", thick=0.018)

    def leaf_leg(root, deg, reach, w, lift=0.07, r=0.036):
        a = math.radians(deg)
        dx, dy = math.cos(a), math.sin(a)
        px, py = -dy, dx
        rx, ry, rz = root
        knee = (rx + dx * reach * 0.5, ry + dy * reach * 0.5, rz + lift)
        foot = (rx + dx * reach, ry + dy * reach, FOOT)
        b.m.tube([root, knee, foot], [r, r * 0.85, r * 0.45], "dark", sides=3)
        mx, my, mz = (rx + knee[0]) / 2, (ry + knee[1]) / 2, (rz + knee[2]) / 2
        A = (rx + dx * 0.02 + px * 0.025, ry + dy * 0.02 + py * 0.025, rz + 0.008)
        B = (mx + px * w, my + py * w, mz - 0.022)
        C = (knee[0] + dx * 0.03 + px * 0.02, knee[1] + dy * 0.03 + py * 0.02, knee[2] - 0.008)
        D = (mx - px * w * 0.45, my - py * w * 0.45, mz - 0.012)
        b.m.plate([A, B, C, D], 0.018, "light")
    b.pair(lambda: leaf_leg((0.15, -0.14, 0.12), -48, 0.30, 0.085))
    b.pair(lambda: leaf_leg((0.19, 0.04, 0.12), 4, 0.30, 0.09))
    b.pair(lambda: leaf_leg((0.17, 0.26, 0.12), 40, 0.34, 0.095, lift=0.09, r=0.04))
    b.m.anchor("head", (0, -0.32, 0.22))
    return b.m


def six_wing():
    """Mazothairos: three pairs of long wings, big eyes and a long banded tail."""
    b = Bug("bug_six_wing")
    b.ball((0, -0.36, 0.33), (0.085, 0.08, 0.085), "mid", segs=6, rings=3)              # head
    b.eyes((0.085, -0.37, 0.34), (0.07, 0.075, 0.075), segs=6, rings=3)
    b.blob(-0.30, 0.00, 0.12, 0.41, 0.18, "mid", peak=0.4, steps=1)                     # thorax
    b.body([(-0.02, 0.075, 0.37, 0.23), (0.16, 0.065, 0.34, 0.23), (0.38, 0.05, 0.30, 0.235), (0.58, 0.03, 0.27, 0.24)],
           ["mid", "pale", "mid"], n=6)                                                 # abdomen
    b.wings([(0.05, -0.30, 0.42), (0.30, -0.46, 0.44), (0.58, -0.40, 0.43), (0.60, -0.27, 0.42), (0.06, -0.21, 0.41)], "light")
    b.wings([(0.06, -0.14, 0.41), (0.30, -0.12, 0.43), (0.56, -0.04, 0.42), (0.52, 0.10, 0.41), (0.06, -0.05, 0.40)], "light")
    b.wings([(0.05, 0.02, 0.40), (0.28, 0.10, 0.41), (0.50, 0.26, 0.40), (0.42, 0.38, 0.385), (0.05, 0.16, 0.39)], "pale")
    b.legs([(0.075, -0.26, 0.20), (0.085, -0.19, 0.19), (0.085, -0.12, 0.19)], reach=0.14, lift=0.0, r=0.022, angles=(-35, 0, 35))
    b.m.anchor("head", (0, -0.36, 0.42))
    return b.m


def build():
    models = [
        treehopper(),
        bocydium(),
        lanternfly(),
        phrictus(),
        leafhopper(),
        stick(),
        cicada(),
        roach(),
        cricket(),
        antlion(),
        tree_lobster(),
        dragonfly(),
        louse(),
        flea(),
        song_cricket(),
        titan_hopper(),
        walking_leaf(),
        six_wing(),
    ]
    return models


if __name__ == "__main__":
    reset_scene()
    finish(build(), "bugs-flyers.glb")
