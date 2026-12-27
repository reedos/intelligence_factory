"""The picture on the cards inside the three copper cable plugs (level 9), painted from the plugs' own layout (12/26/2026).

Before this the cards wore a generic routed board whose bundles ran under the chips and across the real lanes. This one is
drawn from tools/blender/kits/copper/layout.json, which src/scenes/side-geometry.js gives: every lane, via, contact and part
is a keep-out, so nothing in the picture crosses one. The lanes, vias, contacts and parts themselves are real geometry (they
are not painted here); the picture carries what lies round them: a ground pour with its clearances, stitching vias along
every pair, the mask's opening over the contacts, and a printed outline round each part. No words. Representative, not a
product's artwork.

  public/textures/pcb/copper-col.webp   colour
  public/textures/pcb/copper-surf.webp  R height, G roughness, B metalness

One atlas for both builds: three card tops side by side (DAC, ACC, AEC; each 2.0 x 6.0 cm), the host's contacts at the top.
The card's own coordinates in copper-hardware.glb and kits/copper/copper-cable-card-hd.glb read it.

Usage: python tools/copper-card-art.py [out_dir] [png]   (needs Pillow and numpy; `png` also writes copper-*.png for Unreal)"""
import json, math, pathlib, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / 'public/textures/pcb'
L = json.loads((ROOT / 'tools/blender/kits/copper/layout.json').read_text(encoding='utf-8'))
SIZE, OVER = 2048, 2
N = SIZE * OVER; CARD = L['card']; F, R = CARD['front'], CARD['rear']; PX = N / (F - R)      # pixels a cm
rng = np.random.default_rng(9)
sheet = lambda v=0: Image.new('L', (N, N), v)
pour, gap, opening, silk, via, hole, edge = sheet(), sheet(), sheet(), sheet(), sheet(), sheet(), sheet()
D = {k: ImageDraw.Draw(v) for k, v in dict(pour=pour, gap=gap, opening=opening, silk=silk, via=via, hole=hole, edge=edge).items()}


def paint_card(i, h):
    X = lambda x: (i * 2 + 1 + x) * PX                                # the layout's places are the scene's: `own` puts them on this card
    Y = lambda z: (F - z) * PX
    clip = lambda x: min(max(x, -.9995), .9995)
    boxed = lambda d, x0, x1, z0, z1, v=255, r=0.: d.rounded_rectangle([X(clip(min(x0, x1))), Y(max(z0, z1)), X(clip(max(x0, x1))), Y(min(z0, z1))], r * PX, fill=v)
    dot = lambda d, x, z, r, v=255: d.ellipse([X(x) - r * PX, Y(z) - r * PX, X(x) + r * PX, Y(z) + r * PX], fill=v)

    def line(d, pts, w, v=255):
        P = [(X(x), Y(z)) for x, z in pts]; d.line(P, fill=v, width=round(w * PX), joint='curve')
        for x, z in pts:
            dot(d, x, z, w / 2, v)
    boxed(D['pour'], -1, 1, F, R)
    keep = []                                                         # (x0, x1, z0, z1): no stitching via inside
    lanes = [r['points'] for q in h['lanes'] for r in q['runs'] if r['face'] == 'top']
    for pts in lanes:                                                 # the pour stands back from every trace; the mask is raised over its edge
        line(D['gap'], pts, L['traceW'] + .032); line(D['edge'], pts, L['traceW'] + .011)
    if h['supply']:
        line(D['gap'], h['supply'], L['supplyW'] + .034); line(D['edge'], h['supply'], L['supplyW'] + .011)
    vias = [v for q in h['lanes'] for v in q['vias']]
    for x, z in vias:
        dot(D['gap'], x, z, .021 + .022)
    chip = h['chip']
    if chip:                                                          # the chip's own field of lands and escapes: no pour, no vias
        x, z, w, d = chip['x'], L['chipZ'], chip['w'], chip['d']
        boxed(D['gap'], x - w / 2 - .05, x + w / 2 + .05, z - d / 2 - .06, z + d / 2 + .06, r=.02); keep.append((x - w / 2 - .09, x + w / 2 + .09, z - d / 2 - .1, z + d / 2 + .1))
        printed(D['silk'], x, z, w / 2 + .034, d / 2 + .034, X, Y, dot, corner=.12)
    for p in h['parts']:
        x, z, w, d = p['x'], p['z'], p['w'], p['d']; e = .014 if p['part'] in ('cap', 'resistor') else .024
        for s in (-1, 1):                                             # its lands
            boxed(D['gap'], x - w * .6 - .012, x + w * .6 + .012, z + s * d / 2 - .036, z + s * d / 2 + .036, r=.006)
        keep.append((x - w / 2 - .06, x + w / 2 + .06, z - d / 2 - .07, z + d / 2 + .07))
        if p['part'] == 'inductor':                                   # they stand in a row: a bar down each side only
            for s in (-1, 1):
                D['silk'].line([(X(x + s * (w / 2 + e)), Y(z - d * .32)), (X(x + s * (w / 2 + e)), Y(z + d * .32))], fill=255, width=round(.0075 * PX))
        elif p['part'] in ('memory', 'oscillator'):
            printed(D['silk'], x, z, w / 2 + e, d / 2 + e, X, Y, dot, corner=.05)
        else:                                                         # two short bars beside a two-ended part
            for s in (-1, 1):
                D['silk'].line([(X(x + s * (w / 2 + .014)), Y(z - .02)), (X(x + s * (w / 2 + .014)), Y(z + .02))], fill=255, width=round(.006 * PX))
    top = [p for p in L['pads'] if p['face'] == 'top']
    front = F - L['padSpan']['s'][1] - .028
    boxed(D['opening'], -1, 1, F, front)                              # the mask stops short of the contacts
    keep.append((-1, 1, front - .03, F))
    for p in top:                                                     # ground contacts are tied down just behind the row
        if p['signal'] == 'GND':
            keep.append((p['x'] - .02, p['x'] + .02, front, F))
    rear = R + .2                                                     # the lands of the pairs, their drains and the ground bar
    keep.append((-1, 1, R, rear + .03))
    # stitching vias: a row down each side of every pair, and an open grid where the pour is wide
    T = np.array([[p, q] for pts in lanes + ([h['supply']] if h['supply'] else []) for p, q in zip(pts[:-1], pts[1:])], float)
    half = np.array([L['traceW'] / 2] * sum(len(p) - 1 for p in lanes) + [L['supplyW'] / 2] * (len(h['supply']) - 1 if h['supply'] else 0))

    def clear(x, z, r):
        if abs(x) > (CARD['neck'] / 2 if z > CARD['neckAt'][1] - .15 else CARD['body'] / 2) - r - .03:
            return False
        if any(a - r < x < b + r and min(c, d) - r < z < max(c, d) + r for a, b, c, d in keep):
            return False
        p, q = T[:, 0], T[:, 1]; v = q - p; t = np.clip(((np.array([x, z]) - p) * v).sum(1) / (v * v).sum(1), 0, 1)
        if (np.linalg.norm(p + v * t[:, None] - (x, z), axis=1) - half < r + .034).any():
            return False
        return all(math.hypot(x - a, z - b) > r + .055 for a, b in vias)
    done = []
    apart = lambda x, z, d: all((x - a) ** 2 + (z - b) ** 2 > d * d for a, b in done)
    r = .0125
    for q in h['lanes']:
        for run in q['runs'][:1]:
            if run['face'] != 'top':
                continue
        x0 = q['x']
        for s in (-1, 1):
            for z in np.arange(R + .28, F - .4, .125):
                # beside the pair where it is at this depth
                here = [np.interp(z, *zip(*sorted((b, a) for a, b in run['points']))) for run in q['runs'] if run['face'] == 'top' and min(p[1] for p in run['points']) <= z <= max(p[1] for p in run['points'])]
                if not here:
                    continue
                x = (max(here) if s > 0 else min(here)) + s * .060
                if clear(x, z, r) and apart(x, z, .058):
                    done.append((x, z))
    for z in np.arange(R + .3, F - .4, .2):
        for k, x in enumerate(np.arange(-.9, .91, .15)):
            zz = z + (.1 if k % 2 else 0)
            if clear(x, zz, r) and apart(x, zz, .115):
                done.append((x, zz))
    for x, z in done:
        dot(D['via'], x, z, r + .007); dot(D['hole'], x, z, .0062)
    print(h['kind'], len(lanes), 'top traces', len(done), 'stitching vias')


def printed(d, x, z, a, b, X, Y, dot, corner):
    """four corner marks round a part and a dot at its first pin"""
    w = round(.0075 * PX)
    for s in (-1, 1):
        for t in (-1, 1):
            d.line([(X(x + s * a), Y(z + t * (b - corner))), (X(x + s * a), Y(z + t * b)), (X(x + s * (a - corner)), Y(z + t * b))], fill=255, width=w, joint='curve')
    dot(d, x - a - .022, z + b - .02, .009)


def own(h):
    m = lambda pts: [(x - h['x'], z) for x, z in pts]
    return {**h, 'lanes': [{**q, 'x': q['x'] - h['x'], 'vias': m(q['vias']), 'runs': [{**r, 'points': m(r['points'])} for r in q['runs']]} for q in h['lanes']], 'supply': h['supply'] and m(h['supply']),
            'chip': h['chip'] and {**h['chip'], 'x': h['chip']['x'] - h['x']}, 'parts': [{**p, 'x': p['x'] - h['x']} for p in h['parts']]}


for i, h in enumerate(L['heads']):
    paint_card(i, own(h))
A = lambda im: np.asarray(im, np.float32) / 255
blur = lambda im, r: A(im.filter(ImageFilter.GaussianBlur(r * OVER)))
poured = np.clip(blur(pour, 1.2) - blur(gap, 1.2), 0, 1); opened = blur(opening, .6); v, o = blur(via, .8), blur(hole, .6)
line_ = blur(silk, .5); lip = np.clip(blur(edge, 1.1), 0, 1)
# fine disorder: the glass weave under the mask and its slow change of thickness
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
weave = (np.sin(xx * 2 * np.pi / (.05 * PX)) * np.sin(yy * 2 * np.pi / (.05 * PX)))
slow = np.asarray(Image.fromarray((rng.random((12, 12)) * 255).astype(np.uint8)).resize((N, N), 3), np.float32) / 255 - .5
grain = np.asarray(Image.fromarray((rng.random((N // 4, N // 4)) * 255).astype(np.uint8)).resize((N, N), 2), np.float32) / 255 - .5
mix = lambda a, b, t: a + (b - a) * t[..., None]
rgb = lambda *q: np.array(q, np.float32) / 255
C = np.broadcast_to(rgb(13, 55, 41), (N, N, 3)).copy()                # mask over bare laminate: a shade darker than over copper, not a trench
C *= (1 + .05 * weave)[..., None]
C = mix(C, np.broadcast_to(rgb(15, 66, 48), C.shape), poured)         # mask over copper
C = mix(C, np.broadcast_to(rgb(22, 82, 58), C.shape), v * .75)        # vias under the mask: a raised ring and a dimple
C = mix(C, np.broadcast_to(rgb(7, 34, 26), C.shape), o * .85)
C = mix(C, np.broadcast_to(rgb(40, 82, 50), C.shape), lip * .75)      # the mask runs up over each trace's edges and lets its copper show through
C = mix(C, np.broadcast_to(rgb(178, 184, 180), C.shape), line_ * .8)
C = mix(C, np.broadcast_to(rgb(27, 40, 28), C.shape), opened)         # bare laminate between the contacts: dull dark green, so the gold stands out
C *= (1 + .10 * slow + .05 * grain)[..., None]
height = .42 + .20 * poured + .06 * v - .16 * o + .05 * line_ + .03 * lip; height = height * (1 - opened) + .30 * opened + .008 * grain
rough = .40 + .05 * (1 - poured) + .18 * line_; rough = rough * (1 - opened) + .72 * opened + .05 * slow + .06 * grain
S = np.stack([height, rough, np.zeros_like(height)], -1)
OUT.mkdir(parents=True, exist_ok=True)
for name, img, q in (('copper-col', C, 86), ('copper-surf', S, 82)):
    im = Image.fromarray((np.clip(img, 0, 1) * 255 + .5).astype(np.uint8)).resize((SIZE, SIZE), Image.LANCZOS)
    im.save(OUT / f'{name}.webp', quality=q, method=6)
    if 'png' in sys.argv:
        im.save(OUT / f'{name}.png')
    print(name, (OUT / f'{name}.webp').stat().st_size, 'bytes')
