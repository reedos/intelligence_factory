"""The picture on the CPO level's board (level 7), painted from the board's own layout (12/27/2026).

Until then the board wore a generic green one that knew nothing of the parts on it. This one is near-black, as the board in
NVIDIA's photo of the open switch is, and is drawn from tools/blender/cpo_board_layout.py, which places the parts of the
Blender model too: every pad and printed outline lies under its own part, and every trace and via keeps clear of them. No
words, no marks of any maker. Representative, not a product's artwork.

  public/textures/pcb/cpo-col.webp   colour
  public/textures/pcb/cpo-surf.webp  R height, G roughness, B metalness (half the size)

The picture covers x X0..X1 (left to right), z -Z..Z (top to bottom) of the layout.
Usage: python tools/cpo-board-art.py [out_dir] [width=4096] [png]   (needs Pillow and numpy; `png` writes PNGs for Unreal)"""
import pathlib, random, sys
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'tools/blender'))
import cpo_board_layout as B

args = [a for a in sys.argv[1:]]
WIDE = next((int(a.split('=')[1]) for a in args if a.startswith('width=')), 4096)
PNG = 'png' in args
OUT = pathlib.Path(next((a for a in args if a != 'png' and '=' not in a), ROOT / 'public/textures/pcb'))
OVER = 2; W, H = WIDE * OVER, WIDE * OVER // 2
SX, SZ = W / (B.X1 - B.X0), H / (2 * B.Z); S = (SX + SZ) / 2
X = lambda x: (x - B.X0) * SX
Y = lambda z: (z + B.Z) * SZ
sheet = lambda v=0: Image.new('L', (W, H), v)
L = {k: sheet() for k in ('pour', 'gap', 'trace', 'silk', 'tin', 'gold', 'ring', 'hole', 'open')}
D = {k: ImageDraw.Draw(v) for k, v in L.items()}
rnd = random.Random(7)

# ---- what is taken: a coarse map of the board ----
R = 40                                                            # cells a centimetre
occ = np.zeros((int(2 * B.Z * R) + 2, int((B.X1 - B.X0) * R) + 2), bool)


def cells(x0, x1, z0, z1): return (slice(max(0, int((z0 + B.Z) * R)), max(0, int((z1 + B.Z) * R) + 1)), slice(max(0, int((x0 - B.X0) * R)), max(0, int((x1 - B.X0) * R) + 1)))


def take(x0, x1, z0, z1): occ[cells(x0, x1, z0, z1)] = True
def free(x0, x1, z0, z1): return B.X0 + .12 < x0 and x1 < B.X1 and -B.Z + .12 < z0 and z1 < B.Z - .12 and not occ[cells(x0, x1, z0, z1)].any()


def rect(k, x0, x1, z0, z1, v=255, r=0.):
    D[k].rounded_rectangle([X(min(x0, x1)), Y(min(z0, z1)), X(max(x0, x1)), Y(max(z0, z1))], r * S, fill=v)


def dot(k, x, z, r, v=255): D[k].ellipse([X(x) - r * S, Y(z) - r * S, X(x) + r * S, Y(z) + r * S], fill=v)
def line(k, pts, w, v=255): D[k].line([(X(x), Y(z)) for x, z in pts], fill=v, width=max(1, round(w * S)), joint='curve')


def via(x, z, r=.017): dot('gap', x, z, r + .016); dot('ring', x, z, r); dot('hole', x, z, r * .5)


def printed(x0, x1, z0, z1, w=.010, corner=0):
    if corner:                                                    # only the corners' brackets
        for sx, x in ((1, x0), (-1, x1)):
            for sz, z in ((1, z0), (-1, z1)): line('silk', [(x + sx * corner, z), (x, z), (x, z + sz * corner)], w)
    else: line('silk', [(x0, z0), (x1, z0), (x1, z1), (x0, z1), (x0, z0)], w)


take(-B.FRAME + .1, B.FRAME - .1, -B.FRAME + .1, B.FRAME - .1)        # under the package's frame: never seen
occ[cells(B.X0, -B.MAIN, -B.Z, B.WING['z0'])] = True
c = B.CARD
rect('pour', B.X0 + .1, B.X1, -B.Z + .1, B.Z - .1)
rect('gap', c['x0'] - .06, c['x1'] + .06, c['z0'] - .06, c['z1'] + .06); rect('pour', c['x0'] + .05, c['x1'] - .05, c['z0'] + .05, c['z1'] - .05)
# the parts' pads and outlines
for kind, x, z, w, d, h, g in B.parts:
    x0, x1, z0, z1 = x - w / 2, x + w / 2, z - d / 2, z + d / 2
    m = .03 if kind in ('mlcc', 'chipr', 'gold') else .07
    take(x0 - m, x1 + m, z0 - m, z1 + m)
    rect('gap', x0 - m * .8, x1 + m * .8, z0 - m * .8, z1 + m * .8, r=.02)
    if kind in ('mlcc', 'chipr', 'gold'):
        along = w > d and kind != 'gold'; l, q = (w, d) if along else (d, w)
        for s in (-1, 1):
            a, b, e, f = s * l * .30, s * (l / 2 + .025), -q / 2 - .008, q / 2 + .008
            rect('tin', x + a, x + b, z + e, z + f) if along else rect('tin', x + e, x + f, z + a, z + b)
    elif kind == 'stage':
        for s in (-1, 1):
            for k in range(6): rect('tin', x + (k - 2.5) * .07 - .02, x + (k - 2.5) * .07 + .02, z + s * (d / 2 + .02) - .025, z + s * (d / 2 + .02) + .025)
            for k in range(4): rect('gold', x + s * (w / 2 + .035) - .018, x + s * (w / 2 + .035) + .018, z + (k - 1.5) * .1 - .03, z + (k - 1.5) * .1 + .03)
        printed(x0 - .055, x1 + .055, z0 - .05, z1 + .05, .008, .07)
    elif kind in ('qfn', 'bga'):
        n = 8 if kind == 'qfn' else 20
        for s in (-1, 1):
            for k in range(n):
                t = (k - (n - 1) / 2) * (w * .86 / (n - 1))
                rect('tin', x + t - .012, x + t + .012, z + s * (d / 2 + .02) - .025, z + s * (d / 2 + .02) + .025); rect('tin', x + s * (w / 2 + .02) - .025, x + s * (w / 2 + .02) + .025, z + t - .012, z + t + .012)
        printed(x0 - .07, x1 + .07, z0 - .07, z1 + .07, .009, .12); dot('silk', x0 - .12, z0 - .02, .02)
    elif kind == 'soic':
        for s in (-1, 1):
            for k in range(4): rect('tin', x + (k - 1.5) * w * .24 - .022, x + (k - 1.5) * w * .24 + .022, z + s * d * .40, z + s * d * .54)
    elif kind == 'inductor':
        for s in (-1, 1): rect('tin', x + s * w * .36, x + s * w * .54, z0 + .03, z1 - .03)
        printed(x0 - .05, x1 + .05, z0 - .04, z1 + .04, .008, .09)
    elif kind == 'can':
        printed(x0 - .045, x1 + .045, z0 - .045, z1 + .045, .01)
        for s in (-1, 1): rect('tin', x - .07, x + .07, z + s * d * .5, z + s * d * .64)
        line('silk', [(x - .05, z0 - .11), (x + .05, z0 - .11)], .01); line('silk', [(x, z0 - .16), (x, z0 - .06)], .01)
    elif kind in ('standoff', 'brass'):
        dot('gap', x, z, w / 2 + .1); dot('gold' if kind == 'brass' else 'tin', x, z, w / 2 + .045)
        for k in range(10): a = k * np.pi / 5; dot('hole', x + (w / 2 + .022) * np.cos(a), z + (w / 2 + .022) * np.sin(a), .009)
    elif kind in ('white', 'slot'): printed(x0 - .06, x1 + .06, z0 - .06, z1 + .06, .01)
# the power card's gold pads, down its outer side, and its rim
for k in range(22):
    for j, x in enumerate((-10.93, -10.80, -10.62, -10.49, -10.31)):
        z = c['z0'] + .42 + k * .128
        if z < c['z1'] - .35 and (k + j) % 7: rect('gold', x - .04, x + .04, z - .042, z + .042, r=.012)
take(c['x0'] - .1, -10.2, c['z0'], c['z1'])
printed(c['x0'] + .03, c['x1'] - .03, c['z0'] + .03, c['z1'] - .03, .008)
for z in (c['z0'] - .03, c['z1'] + .03): take(c['x0'], c['x1'], z - .04, z + .04)
for x in (c['x0'] - .03, c['x1'] + .03): take(x - .04, x + .04, c['z0'], c['z1'])
# ---- the traces: bundles that run straight, jog at 45 degrees and run on, each end in a stagger of vias ----
P = .034
runs = 0
for attempt in range(60000):
    n = rnd.choice((3, 4, 6, 8, 10, 14, 18)) if attempt < 30000 else rnd.choice((1, 2, 3, 4, 5))
    along = rnd.random() < .6; way = rnd.choice((-1, 1)); turn = rnd.choice((-1, 0, 1)); half = (n - 1) * P / 2 + .03
    f = 1 if attempt < 15000 else .5 if attempt < 30000 else .28      # long runs first, then what still fits between them
    l0, lj, l1 = rnd.uniform(.35, 2.6) * f, rnd.uniform(.2, 1.1) * f, rnd.uniform(.35, 2.6) * f
    x, z = rnd.uniform(B.X0 + .2, B.X1 - .2), rnd.uniform(-B.Z + .2, B.Z - .2)
    pts = [(0, 0), (l0, 0), (l0 + lj, turn * lj), (l0 + lj + l1, turn * lj)]
    put = lambda u, v: (x + way * u, z + v) if along else (x + v, z + way * u)
    ok = True
    for (u0, v0), (u1, v1) in zip(pts, pts[1:]):                   # the corridor must be free all the way
        m = max(1, int(max(abs(u1 - u0), abs(v1 - v0)) / .05))
        for k in range(m + 1):
            u, v = u0 + (u1 - u0) * k / m, v0 + (v1 - v0) * k / m
            a, b = put(u - .03, v - half), put(u + .03, v + half)
            if not free(min(a[0], b[0]), max(a[0], b[0]), min(a[1], b[1]), max(a[1], b[1])): ok = False; break
        if not ok: break
    if not ok: continue
    runs += 1
    for k in range(n):
        q = (k - (n - 1) / 2) * P; mit = q * np.tan(np.pi / 8) * turn
        st0, st1 = (k % 3) * .055, ((k + 1) % 3) * .055
        run = [(st0, q), (l0 - mit, q), (l0 + lj - mit, turn * lj + q), (l0 + lj + l1 - st1, turn * lj + q)]
        line('gap', [put(*p) for p in run], .030); line('trace', [put(*p) for p in run], .013)
        for e in (run[0], run[-1]): via(*put(*e), .014)
    for (u0, v0), (u1, v1) in zip(pts, pts[1:]):
        m = max(1, int(max(abs(u1 - u0), abs(v1 - v0)) / .02))
        for k in range(m + 1):
            a, b = put(u0 + (u1 - u0) * k / m - .02, v0 + (v1 - v0) * k / m - half - .02), put(u0 + (u1 - u0) * k / m + .02, v0 + (v1 - v0) * k / m + half + .02)
            take(min(a[0], b[0]), max(a[0], b[0]), min(a[1], b[1]), max(a[1], b[1]))
# ---- empty footprints and test points, where there is room ----
for _ in range(900):
    x, z = rnd.uniform(B.X0 + .3, B.X1 - .3), rnd.uniform(-B.Z + .25, B.Z - .25)
    if rnd.random() < .55:
        if free(x - .07, x + .07, z - .07, z + .07): dot('gap', x, z, .055); dot('tin', x, z, .032); take(x - .06, x + .06, z - .06, z + .06)
    else:
        a = rnd.random() < .5; n = rnd.randint(2, 6); p = .115; hx, hz = (n * p / 2, .085) if a else (.085, n * p / 2)
        if free(x - hx - .03, x + hx + .03, z - hz - .03, z + hz + .03):
            for k in range(n):
                t = (k - (n - 1) / 2) * p
                for s in (-1, 1): rect('tin', *((x + t - .03, x + t + .03, z + s * .055 - .024, z + s * .055 + .024) if a else (x + s * .055 - .024, x + s * .055 + .024, z + t - .03, z + t + .03)))
            rect('gap', x - hx - .02, x + hx + .02, z - hz - .02, z + hz + .02); take(x - hx - .03, x + hx + .03, z - hz - .03, z + hz + .03)
# ---- stitching vias over what pour is left ----
stitch = 0
for i in range(int((B.X1 - B.X0) / .17)):
    for j in range(int(2 * B.Z / .17)):
        x, z = B.X0 + .2 + i * .17 + rnd.uniform(-.02, .02), -B.Z + .2 + j * .17 + rnd.uniform(-.02, .02)
        if rnd.random() < .7 and free(x - .035, x + .035, z - .035, z + .035): via(x, z, .013); stitch += 1
print(len(B.parts), 'parts,', runs, 'bundles,', stitch, 'stitching vias')

# ---- to pictures ----
small = {k: np.asarray(v.resize((W // OVER, H // OVER), Image.LANCZOS), np.float32) / 255 for k, v in L.items()}
h, w = small['pour'].shape
pour = np.clip(small['pour'] - small['gap'], 0, 1); tr, silk = small['trace'], small['silk']
tin, gold, ring, hole = small['tin'], small['gold'], small['ring'], small['hole']
rng = np.random.default_rng(3)
cloud = np.asarray(Image.fromarray(rng.integers(0, 255, (h // 96 + 2, w // 96 + 2), np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255 - .5
col = np.empty((h, w, 3), np.float32); col[:] = (13.5, 15.5, 17)
mix = lambda a, rgb: col.__setitem__(slice(None), col * (1 - a[..., None]) + np.array(rgb, np.float32) * a[..., None])
mix(pour, (19.5, 22.5, 24)); mix(tr, (37, 43, 45)); mix(np.clip(ring - tin - gold, 0, 1), (62, 60, 52)); mix(silk * .9, (138, 143, 146))
mix(tin, (150, 147, 138)); mix(gold, (164, 128, 62)); mix(hole, (6, 6, 7))
col *= 1 + cloud[..., None] * .16
edge = np.zeros((h, w), np.float32); e = max(2, round(.012 * w / (B.X1 - B.X0))); edge[-e * 4:, :e * 4] = 1
col = col * (1 - edge[..., None]) + np.array((11, 12, 12), np.float32) * edge[..., None]      # the corner the board's sides sample
height = np.clip(20 + pour * 46 + tr * 60, 0, 120); height = np.maximum(height, tin * 132); height = np.maximum(height, gold * 132); height = np.maximum(height, ring * 110); height = np.maximum(height, silk * 128); height *= 1 - hole * .8
rough = 104 + cloud * 14 - pour * 6; rough = rough * (1 - silk) + 168 * silk; pad = np.clip(tin + gold + ring * .5, 0, 1); rough = rough * (1 - pad) + 96 * pad
metal = np.clip(8 + 225 * np.clip(tin + gold, 0, 1) + 90 * ring, 0, 240)
OUT.mkdir(parents=True, exist_ok=True)
colour = Image.fromarray(np.clip(col, 0, 255).astype(np.uint8)); surf = Image.fromarray(np.clip(np.stack([height, rough, metal], -1), 0, 255).astype(np.uint8))
if PNG: colour.save(OUT / 'cpo-col.png'); surf.save(OUT / 'cpo-surf.png')
else:
    colour.save(OUT / 'cpo-col.webp', quality=74, method=6)
    surf.resize((w // 2, h // 2), Image.LANCZOS).save(OUT / 'cpo-surf.webp', quality=72, method=6)
for f in sorted(OUT.glob('cpo-*.' + ('png' if PNG else 'webp'))): print(f.name, f.stat().st_size, Image.open(f).size)
