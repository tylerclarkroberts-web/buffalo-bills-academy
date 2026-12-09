#!/usr/bin/env python3
"""Turn Joe Herkimer's painted poses (JPGs on a flat green screen) into game sprites. PRIVATE ART: the inputs, the
outputs and the screenshots show a real person's face and must never go in git (the output folder is a private
overlay; see .gitignore and docs/throwdown-private-art.md).

  python3 scripts/make-joe-sprites.py [IN_DIR] [OUT_DIR]
    IN_DIR   joe-idle.jpg joe-punch.jpg joe-jump.jpg joe-hurt.jpg      (default /workspace/bug-brawl/joe-art)
    OUT_DIR  idle.png punch.png jump.png hurt.png portrait.png          (default IN_DIR/processed)

Each pose: key the green out with a soft matte (greenness = G - max(R, B) against the border colour), pull the green
back out of the edge pixels (unmix the background, then clamp G), eat one pixel off the edge, add a thin dark ink
outline like the bugs have, trim, scale every pose by the same factor (so he stays the same size), and pad so the
bottom row is the lowest boot (the foot baseline) and the horizontal centre is where he stands. The game then needs
only PX_PER_UNIT (335 px = 1 world unit) to place them.
"""
import sys, os
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

IN = sys.argv[1] if len(sys.argv) > 1 else '/workspace/bug-brawl/joe-art'
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(IN, 'processed')
SCALE = 0.5          # the same for every pose
OUTLINE = 2          # px of ink at the final size
INK = np.array([18, 10, 16], np.float32)
os.makedirs(OUT, exist_ok=True)

def smooth(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

def key(path):
    im = np.asarray(Image.open(path).convert('RGB')).astype(np.float32)
    h, w, _ = im.shape
    border = np.concatenate([im[:12].reshape(-1, 3), im[-12:].reshape(-1, 3), im[:, :12].reshape(-1, 3), im[:, -12:].reshape(-1, 3)])
    bg = np.median(border, axis=0)
    r, g, b = im[..., 0], im[..., 1], im[..., 2]
    green = g - np.maximum(r, b)                      # how much greener than any other channel
    gbg = max(30.0, bg[1] - max(bg[0], bg[2]))
    a = 1 - smooth(np.maximum(green / gbg, 0), 0.30, 0.62)
    a = np.clip(a, 0, 1)
    # only the green that touches the frame (or the gaps between limbs, which are green too) is background: drop
    # tiny opaque specks that survive the key
    solid = a > 0.5
    lab, n = ndi.label(solid)
    if n:
        sizes = ndi.sum(solid, lab, range(1, n + 1))
        keep = np.zeros(n + 1, bool); keep[1:] = sizes >= 0.01 * solid.sum()
        a = np.where(keep[lab], a, 0)
    # fill pinholes in the figure
    holes = ndi.binary_fill_holes(a > 0.5) & ~(a > 0.5)
    holes &= ~(green > 0.5 * gbg)                      # real green gaps stay see-through
    a = np.where(holes, 1.0, a)
    # unmix the screen from partly covered pixels, then clamp what green is left
    af = np.maximum(a, 0.04)[..., None]
    c = np.where(a[..., None] < 0.98, (im - (1 - af) * bg) / af, im)
    c = np.clip(c, 0, 255)
    cap = np.maximum(c[..., 0], c[..., 2])
    edge = a < 0.999
    gn = np.where(edge | (c[..., 1] > cap + 6), np.minimum(c[..., 1], cap + 2), c[..., 1])
    # darken skin-tone fringes a hair where the screen bled into them
    c[..., 1] = gn
    # one pixel off the edge, so no halo of screen colour survives
    a = np.clip(ndi.grey_erosion(a, size=(3, 3)), 0, 1)
    return c, a

def finish(c, a):
    rgba = np.dstack([c, a * 255]).astype(np.float32)
    img = Image.fromarray(np.clip(rgba, 0, 255).astype(np.uint8), 'RGBA')
    img = img.resize((max(1, round(img.width * SCALE)), max(1, round(img.height * SCALE))), Image.LANCZOS)
    arr = np.asarray(img).astype(np.float32)
    al = arr[..., 3] / 255
    # ink outline: dilate the matte and put the ink under the figure
    d = ndi.grey_dilation(al, footprint=np.ones((2 * OUTLINE + 1, 2 * OUTLINE + 1)) * (np.hypot(*np.mgrid[-OUTLINE:OUTLINE + 1, -OUTLINE:OUTLINE + 1]) <= OUTLINE + 0.3))
    d = np.clip(d, 0, 1)
    out_a = np.maximum(al, d)
    cov = np.where(out_a > 0, al / np.maximum(out_a, 1e-4), 0)[..., None]
    rgb = arr[..., :3] * cov + INK * (1 - cov)
    res = np.dstack([rgb, out_a * 255])
    ys, xs = np.where(out_a > 0.08)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    return res[y0:y1, x0:x1], out_a[y0:y1, x0:x1]

def anchor_x(a, feet):
    h = a.shape[0]
    rows = a[int(h * 0.80):] if feet else a
    col = rows.sum(axis=0)
    return float((col * np.arange(len(col))).sum() / max(col.sum(), 1e-6))

POSES = {'idle': True, 'punch': True, 'jump': False, 'hurt': False}   # True: stand on the feet's centroid
done = {}
for name, feet in POSES.items():
    c, a = key(os.path.join(IN, f'joe-{name}.jpg'))
    res, al = finish(c, a)
    ax = anchor_x(al, feet)
    h, w = al.shape
    half = int(np.ceil(max(ax, w - ax)))
    canvas = np.zeros((h, half * 2, 4), np.float32)
    x_off = int(round(half - ax))
    canvas[:, x_off:x_off + w] = res
    Image.fromarray(canvas.astype(np.uint8), 'RGBA').save(os.path.join(OUT, f'{name}.png'), optimize=True)
    done[name] = (canvas.shape[1], canvas.shape[0])
    if name == 'idle':
        idle_canvas, idle_off = canvas, x_off

# portrait: head and shoulders from the idle pose, square, transparent corners
ys, xs = np.where(idle_canvas[..., 3] > 20)
top = ys.min(); left = xs.min(); right = xs.max()
span = int((right - left) * 0.42)
cx = int(np.median(xs[ys < top + 60]))            # the head
x0 = max(0, cx - span // 2); y0 = max(0, top - 6)
crop = idle_canvas[y0:y0 + span, x0:x0 + span]
pad = np.zeros((span, span, 4), np.float32); pad[:crop.shape[0], :crop.shape[1]] = crop
Image.fromarray(pad.astype(np.uint8), 'RGBA').resize((256, 256), Image.LANCZOS).save(os.path.join(OUT, 'portrait.png'), optimize=True)
for k, v in done.items(): print(k, v)
print('portrait 256x256 ->', OUT)
