"""The Scale across ground: a night view from orbit over real land, baked for the browser (12/12/2026, Reed: the site's
map should resemble the Unreal build's).

Reads the Unreal build's ground textures (if_unreal_59 SourceArt/geo/build, written by its Tools/geo/build_ground.py from
public data: NASA Blue Marble and VIIRS night lights, USGS 3DEP and others through AWS Terrain Tiles, Natural Earth,
HIFLD transmission lines) and writes four pictures to public/textures/across/, each at a desktop and a phone size:

  ground-col    sRGB, lossy    the land and sea at night: Blue Marble colour, moonlit relief from the north-west,
                               the coast's glow; LIFT times brighter than drawn, so the dark tones keep their steps
  ground-emit   linear, exact  R town and city lights (square root of their energy), G power lines of 220 kV and up
                               (345 kV and up at full strength, 220 to 287 kV at a third), B state and national borders
  far-col       sRGB, lossy    the same night picture out to the horizon, without relief

Both grounds are in the site's own map frame (src/scenes/across.js world(): Albers km from albers(-92, 37), x east,
z south), row 0 the north edge. The extents go to src/scenes/across-ground.json, which across-ground.js reads.

  python -I tools/across-ground.py [src=<geo build folder>] [out=<folder>]
"""
import json, math, sys, time
import site
sys.path.append(site.getusersitepackages())
from pathlib import Path
import numpy as np
import cv2
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
args = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
SRC = Path(args.get('src', 'C:/Users/reedo/projects/if_unreal_59/SourceArt/geo/build'))
OUT = Path(args.get('out', Path(__file__).resolve().parent.parent / 'public' / 'textures' / 'across'))
OUT.mkdir(parents=True, exist_ok=True)
t0 = time.time()


def say(*a):
    print(f'[{time.time() - t0:6.1f}s]', *a, flush=True)


build = json.loads((SRC / 'build.json').read_text())
INNER, FAR, RECT = build['inner'], build['far'], build['rect']
SIZES = {'': 4096, '-s': 2048}                  # desktop, phone: width in pixels
LIFT = 4.0                                       # stored brightness over drawn brightness
EXPOSURE = 0.21                                  # moonlit flat ground: this share of its daylight colour
LAND_SAT = 0.75                                  # the Unreal material's LandSat
MOON = (0.78, 0.85, 1.0)                         # its CineMoon colour, low from the north-west
MOON_ALT = 22.0
SKY = 0.30                                       # sky light, as a share of the flat ground's moonlight
RELIEF = 1.0                                     # slope strength on the heights (already exaggerated x12)
WATER = (0.0025, 0.0040, 0.0120)                 # the night sea as drawn
COAST = (0.35, 0.55, 1.0); COAST_GAIN = 0.016    # coast glow, as drawn
FEATHER_KM = 220.0                               # the inner ground's edge blends into the far ground over this


def lin(a):
    a = a.astype(np.float32) / 255
    return np.where(a <= 0.04045, a / 12.92, ((a + 0.055) / 1.055) ** 2.4).astype(np.float32)


def srgb8(a):
    a = np.clip(a, 0, 1)
    return (np.where(a <= 0.0031308, a * 12.92, 1.055 * a ** (1 / 2.4) - 0.055) * 255 + 0.5).astype(np.uint8)


def read(name):
    return np.asarray(Image.open(SRC / f'{name}.png'))


def night(land8, water, shade=None):
    """the drawn night colour of a daylight picture: desaturated, moonlit, the sea its own colour"""
    c = lin(land8)
    l = (c * np.array([0.2126, 0.7152, 0.0722], np.float32)).sum(2, keepdims=True)
    c = l + (c - l) * LAND_SAT
    c *= np.array(MOON, np.float32) * EXPOSURE
    if shade is not None:
        c *= shade[..., None]
    w = water[..., None]
    return c * (1 - w) + np.array(WATER, np.float32) * w


def hillshade(h, km_x, km_z):
    """moonlight on the relief over moonlight on flat ground, plus the sky: 1 on the plains"""
    gx = cv2.Sobel(h, cv2.CV_32F, 1, 0, ksize=3) / (8 * km_x) * RELIEF
    gz = cv2.Sobel(h, cv2.CV_32F, 0, 1, ksize=3) / (8 * km_z) * RELIEF
    alt = math.radians(MOON_ALT)
    L = np.array([-math.cos(alt) * math.sqrt(0.5), math.sin(alt), -math.cos(alt) * math.sqrt(0.5)], np.float32)
    inv = 1 / np.sqrt(gx * gx + gz * gz + 1)
    d = np.clip((-gx * L[0] + L[1] - gz * L[2]) * inv, 0, None) / L[1]
    return ((d + SKY) / (1 + SKY)).astype(np.float32)


def save(img8, name, lossless, quality=90):
    for tag, w in SIZES.items():
        hgt = round(w * img8.shape[0] / img8.shape[1])
        im = cv2.resize(img8, (w, hgt), interpolation=cv2.INTER_AREA) if img8.shape[1] != w else img8
        p = OUT / f'{name}{tag}.webp'
        Image.fromarray(im).save(p, 'WEBP', lossless=lossless, quality=100 if lossless else quality, method=6, exact=True)
        say(f'  {p.name}: {w} x {hgt}, {p.stat().st_size / 1024:.0f} KB')


# ---------------- the far ground (first: the inner ground's edge blends into it) ----------------
say('far ground')
far_mask = read('T_AcrossFar_Mask')
far = night(read('T_AcrossFar_Land'), far_mask[..., 0].astype(np.float32) / 255)
far_lit = (read('T_AcrossFar_Emit')[..., 0].astype(np.float32) / 255) ** 2 * 4.0
far_drawn = far + far_lit[..., None] * np.array([1.0, 0.62, 0.30], np.float32) * 0.5      # its towns: no bloom out there
FH, FW = far.shape[:2]
far_img = srgb8(far_drawn * LIFT)
for tag, w in {'': 2048, '-s': 1024}.items():
    hgt = round(w * FH / FW)
    p = OUT / f'far-col{tag}.webp'
    Image.fromarray(cv2.resize(far_img, (w, hgt), interpolation=cv2.INTER_AREA)).save(p, 'WEBP', quality=88, method=6)
    say(f'  {p.name}: {w} x {hgt}, {p.stat().st_size / 1024:.0f} KB')

# ---------------- the inner ground ----------------
say('inner colour')
mask = read('T_Across_Mask')                                          # R water, G borders, B coast, A shaded states
H, W = mask.shape[:2]
km_x, km_z = (INNER[1] - INNER[0]) / W, (INNER[3] - INNER[2]) / H
h = np.load(SRC / 'heights.npz')['h']
if h.shape != (H, W):
    h = cv2.resize(h, (W, H), interpolation=cv2.INTER_LINEAR)
shade = hillshade(h, km_x, km_z); del h
water = mask[..., 0].astype(np.float32) / 255
col = night(read('T_Across_Land'), water, shade); del shade
col += (mask[..., 2].astype(np.float32) / 255)[..., None] * np.array(COAST, np.float32) * COAST_GAIN
# the edge: toward the far ground's own picture of the same place, so the relief fades out instead of stopping
xs = INNER[0] + (np.arange(W, dtype=np.float32) + 0.5) * km_x
zs = INNER[2] + (np.arange(H, dtype=np.float32) + 0.5) * km_z
mx = ((xs - FAR[0]) / (FAR[1] - FAR[0]) * FW - 0.5).astype(np.float32)
mz = ((zs - FAR[2]) / (FAR[3] - FAR[2]) * FH - 0.5).astype(np.float32)
far_here = cv2.remap(far, np.tile(mx, (H, 1)), np.tile(mz[:, None], (1, W)), cv2.INTER_LINEAR)
edge = np.minimum(np.minimum(xs - INNER[0], INNER[1] - xs)[None, :], np.minimum(zs - INNER[2], INNER[3] - zs)[:, None])
k = np.clip(edge / FEATHER_KM, 0, 1); k = (k * k * (3 - 2 * k))[..., None]
col = far_here * (1 - k) + col * k; del far_here
col8 = srgb8(col * LIFT); del col
save(col8, 'ground-col', lossless=False, quality=90); del col8

say('lights, lines and borders')
emit = read('T_Across_Emit')                                          # R lights, G 345 kV and up, B 220-287 kV
HE, WE = emit.shape[:2]
out_w = SIZES['']; out_h = round(out_w * H / W)
chan = []
energy = (emit[..., 0].astype(np.float32) / 255) ** 2                 # the material's LightsGamma 2, before averaging
kk = np.clip(edge / FEATHER_KM, 0, 1)
energy *= cv2.resize(kk, (WE, HE), interpolation=cv2.INTER_LINEAR)    # the far ground carries its own towns
lines = np.maximum(emit[..., 1].astype(np.float32), emit[..., 2].astype(np.float32) / 3) / 255
del emit
for tag, w in SIZES.items():
    hgt = round(w * H / W)
    e = np.sqrt(cv2.resize(energy, (w, hgt), interpolation=cv2.INTER_AREA))
    # a line one pixel wide in the source averages to a quarter or an eighth here; scaled back so it still reads as
    # a line (the Unreal ground draws them from a 16K texture)
    ln = np.clip(cv2.resize(lines, (w, hgt), interpolation=cv2.INTER_AREA) * (WE / w) * 0.5, 0, 1)
    bd = np.clip(cv2.resize(mask[..., 1], (w, hgt), interpolation=cv2.INTER_AREA).astype(np.float32) / 255 * (W / w) * 0.75, 0, 1)
    bd *= cv2.resize(kk, (w, hgt), interpolation=cv2.INTER_AREA)
    img = (np.dstack([e, ln, bd]) * 255 + 0.5).astype(np.uint8)
    p = OUT / f'ground-emit{tag}.webp'
    Image.fromarray(img).save(p, 'WEBP', lossless=True, quality=100, method=6, exact=True)
    say(f'  {p.name}: {w} x {hgt}, {p.stat().st_size / 1024:.0f} KB')

(Path(__file__).resolve().parent.parent / 'src' / 'scenes' / 'across-ground.json').write_text(json.dumps({
    'inner': INNER, 'far': FAR, 'rect': RECT, 'lift': LIFT,
    'sources': 'NASA Blue Marble Next Generation and VIIRS night lights 2016 (GIBS); elevation from AWS Terrain Tiles '
               '(USGS 3DEP, SRTM, GMTED2010, ETOPO1); Natural Earth 1:10m; HIFLD Electric Power Transmission Lines',
    'built': time.strftime('%m/%d/%Y'),
}, indent=1) + chr(10))
say('done')
