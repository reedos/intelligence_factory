"""The pictures on the opened NVLink switch trays' green boards (level 3), GB200 and GB300 (12/27/2026, second close-up review: "boards flat
green with almost no traces"). Vera Rubin's opened switch tray has only two small green cards and keeps them plain.

Drawn from the parts' own places in the kit's model (kits/gb-tray/gb-tray-switch-<chip>-web.glb): bundles of traces under the solder mask that
turn at 45 degrees, rows of vias, copper pours, screw rings, and round every part that stands on a board its pads and a pale outline. No letters,
no numbers, no marks of any maker. Representative, not a product's artwork. The Unreal build paints the same boards in the same way
(its Tools/blender_hd/gb_switch_board.py); here the traces are fewer and wider, for a picture a fifth the size.

  public/textures/pcb/switch-<chip>-col.webp   colour
  public/textures/pcb/switch-<chip>-surf.webp  R height, G roughness, B metalness (half the size)

The picture covers the whole tray, x -2.2..2.2 and z -3.85..3.85 in tray units of 10 cm; the kit's boards carry its coordinates
(gb-tray-kit.py picture_uv), v up as board-atlas.js loads it.
Usage: python tools/switch-board-art.py [out_dir]   (needs Pillow and numpy; after gb-tray-kit.py web)"""
import json, pathlib, struct, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = pathlib.Path(__file__).resolve().parents[1]
OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / 'public/textures/pcb')
W, H, X0, X1, Z0, Z1 = 1024, 2048, -2.2, 2.2, -3.85, 3.85
S = 3                                                                        # drawn at three times the size, then brought down
KX, KZ = W * S / (X1 - X0), H * S / (Z1 - Z0)
GREEN = 'Tray board green'
MASK, POUR, TRACE, PAD, PRINT = (24, 62, 34), (30, 74, 40), (52, 112, 60), (168, 164, 150), (158, 166, 154)


def solids(path):
    """every mesh's connected solids: {material: [(low corner, high corner)]} in tray units; and the boards' (low, high, shift of their picture)"""
    raw = path.read_bytes(); n = struct.unpack_from('<I', raw, 12)[0]
    doc, buf = json.loads(raw[20:20 + n]), raw[20 + n + 8:]

    def read(i):
        a = doc['accessors'][i]; v = doc['bufferViews'][a['bufferView']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        t = {5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]
        return np.frombuffer(buf, t, a['count'] * k, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, k)
    out, boards = {}, []
    for mesh in doc['meshes']:
        for p in mesh['primitives']:
            P, I = read(p['attributes']['POSITION']) * 10., read(p['indices']).reshape(-1, 3).astype(int)
            _, w = np.unique(np.round(P, 4), axis=0, return_inverse=True); w = w.ravel(); up = np.arange(w.max() + 1)
            while True:                                                       # each point takes the lowest number of the triangles it is in, until none changes
                low = up[w[I]].min(1); new = up.copy(); np.minimum.at(new, w[I].ravel(), np.repeat(low, 3))
                new = new[new]
                if (new == up).all():
                    break
                up = new
            lab, name = up[w], doc['materials'][p['material']]['name']
            for q in np.unique(lab[I[:, 0]]):
                m = lab == q; lo, hi = P[m].min(0), P[m].max(0)
                out.setdefault(name, []).append((lo, hi))
                if name == GREEN:
                    uv = read(p['attributes']['TEXCOORD_0'])[m][0]; at = P[m][0]
                    boards.append((lo, hi, np.array([X0 + uv[0] * (X1 - X0) - at[0], Z0 + uv[1] * (Z1 - Z0) - at[2]])))
    return out, boards


def paint(chip, seed):
    parts, boards = solids(ROOT / f'tools/blender/kits/gb-tray/gb-tray-switch-{chip}-web.glb')
    boards.sort(key=lambda b: -np.prod((b[1] - b[0])[[0, 2]])); on = [[] for _ in boards]
    for name, L in parts.items():
        for lo, hi in (L if name != GREEN else ()):
            c = (lo + hi)[[0, 2]] / 2
            for k in range(len(boards))[::-1]:
                a, b, _ = boards[k]
                if -.03 < lo[1] - b[1] < .03 and hi[1] > b[1] + .004 and (c > a[[0, 2]]).all() and (c < b[[0, 2]]).all() and .02 < (hi - lo)[[0, 2]].max() < 1.3:
                    on[k].append((lo[[0, 2]], hi[[0, 2]])); break
    rng = np.random.default_rng(seed)
    col, met, hgt = Image.new('RGB', (W * S, H * S), MASK), Image.new('L', (W * S, H * S), 0), Image.new('L', (W * S, H * S), 90)
    c, m, h = ImageDraw.Draw(col), ImageDraw.Draw(met), ImageDraw.Draw(hgt)
    px = lambda p: ((p[0] - X0) * KX, (p[1] - Z0) * KZ)

    def rect(lo, hi, fill=None, line=None, w=1, metal=None, height=None):
        q = [*px(lo), *px(hi)]
        c.rectangle(q, fill=fill, outline=line, width=w)
        if metal is not None: m.rectangle(q, fill=metal)
        if height is not None: h.rectangle(q, fill=height)

    def dot(p, r, fill, metal=0, hole=None):
        for q, f, g in ((r, fill, metal), (hole, (14, 19, 15), 0)):
            if q:
                e = [*px(p - q), *px(p + q)]; c.ellipse(e, fill=f); m.ellipse(e, fill=g)
    for (lo, hi, shift), mine in zip(boards, on):
        a, b = lo[[0, 2]] + shift, hi[[0, 2]] + shift; size = b - a; mine = [(p + shift, q + shift) for p, q in mine]
        for _ in range(int(np.clip(size.prod() * 9, 2, 60))):                       # copper pours
            p, d = a + rng.random(2) * size, rng.uniform(.08, .5, 2); p, q = np.maximum(p, a + .02), np.minimum(p + d, b - .02)
            if (q > p).all(): rect(p, q, fill=POUR, height=100)
        ends = [(p + q) / 2 for p, q in mine if (q - p).max() > .05] or [a + size * .5]
        for _ in range(int(np.clip(size.prod() * 11, 5, 90))):                      # bundles: from a part, one leg, a 45 degree turn, the other leg
            p = ends[rng.integers(len(ends))] + rng.uniform(-.08, .08, 2)
            q = ends[rng.integers(len(ends))] if rng.random() < .55 else a + rng.random(2) * size
            k, pitch, first, d = int(rng.integers(4, 11)), rng.uniform(.0155, .021), rng.random() < .5, q - p
            s, bend = np.sign(d) + (d == 0), min(abs(d)) * .55
            for i in range(k):
                o = (i - k / 2) * pitch
                L = ([p + [0, o * s[0]], [q[0] - s[0] * bend - o * s[1] * .41, p[1] + o * s[0]], [q[0] - o * s[1], p[1] + s[1] * bend + o * s[0] * .41], q - [o * s[1], 0]] if first else
                     [p - [o * s[1], 0], [p[0] - o * s[1], q[1] - s[1] * bend + o * s[0] * .41], [p[0] + s[0] * bend - o * s[1] * .41, q[1] + o * s[0]], q + [0, o * s[0]]])
                L = [np.clip(v, a + .025, b - .025) for v in L]
                c.line([px(v) for v in L], fill=TRACE, width=5, joint='curve'); h.line([px(v) for v in L], fill=118, width=5, joint='curve')
                for v in (L[0], L[-1]): dot(v, .0075, (78, 128, 76), 0, .003)
        for _ in range(int(size.prod() * 32)):                                      # vias, in short rows
            p, k, turn = a + .04 + rng.random(2) * (size - .08), int(rng.integers(2, 9)), np.eye(2)[rng.integers(2)]
            for i in range(k):
                v = p + turn * i * .024
                if (v < b - .03).all(): dot(v, .0075, (80, 128, 76), 0, .003)
        for p, q in mine:
            d = q - p; g = .012 if d.max() < .12 else .02
            rect(p - g - .014, q + g + .014, fill=MASK, height=90)
            for ax in ((0, 1) if min(d) > .11 else (0 if d[0] < d[1] else 1,)):       # pads on the two long sides; on all four from a chip's size
                o = 1 - ax; k = max(1, int(d[o] / .032))
                for i in range(k):
                    for e in (p[ax] - g * .55, q[ax] + g * .55):
                        v, half = np.zeros(2), np.zeros(2); v[ax], v[o] = e, p[o] + d[o] * (i + .5) / k; half[ax], half[o] = g * .55, min(.0095, d[o] / k * .32)
                        rect(v - half, v + half, fill=PAD, metal=200, height=120)
            rect(p - g - .012, q + g + .012, line=PRINT, w=3)
        for x in (a[0] + .07, b[0] - .07):                                          # screw rings at the corners
            for z in (a[1] + .07, b[1] - .07):
                if min(size) > .4: dot(np.array([x, z]), .044, PAD, 210, .02)
        rect(a, b, line=(36, 66, 34), w=6)
    small = lambda i, k=1: i.resize((W // k, H // k), Image.Resampling.LANCZOS)
    n = np.asarray(Image.fromarray((rng.random((H // 32, W // 32)) * 255).astype('u1')).resize((W, H), Image.Resampling.BICUBIC), 'f4') / 255 - .5
    col = Image.fromarray(np.clip(np.asarray(small(col), 'f4') * (1 + .10 * n[..., None]), 0, 255).astype('u1'))
    met, hgt = small(met, 2), small(hgt, 2)
    rough = np.where(np.asarray(met) > 90, 96, 128 + 14 * n[::2, ::2]).astype('u1')
    for kind, image, q in (('col', col, 62), ('surf', Image.merge('RGB', (hgt, Image.fromarray(rough), met)), 55)):
        path = OUT / f'switch-{chip}-{kind}.webp'
        image.transpose(Image.Transpose.FLIP_TOP_BOTTOM).save(path, quality=q, method=6)   # v up
        print(path.name, image.size, path.stat().st_size)


for chip, seed in (('gb200', 11), ('gb300', 12), ('rubin', 13)):
    paint(chip, seed)
