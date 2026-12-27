"""Where the map's towns are lit, coarsely, so a wind farm is not set down on one (close-up review L0.12, 12/27/2026).

A square is marked where the ground's own picture of the town lights (public/textures/across/ground-emit.webp, VIIRS) shows a
lit town in it or within 1.5 km of it. src/scenes/across-plants.js reads it (inTown).

  python -I tools/across-towns.py      writes src/scenes/across-towns.json
"""
import base64, json, site, sys
sys.path.append(site.getusersitepackages())
from pathlib import Path
import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CELL, LIT, REACH = 5, .5, 1.5                        # km; share of full light (square root of its energy); km
X0, X1, Z0, Z1 = -760, 1100, -700, 950                # the ground a farm round any of the campuses can stand on
E = np.asarray(Image.open(ROOT / 'public/textures/across/ground-emit.webp').convert('RGB'))[..., 0] / 255
x0, x1, z0, z1 = json.loads((ROOT / 'src/scenes/across-ground.json').read_text())['inner']; H, W = E.shape
j, i = np.nonzero(E > LIT); x, z = x0 + (i + .5) / W * (x1 - x0), z0 + (j + .5) / H * (z1 - z0)
w, h = (X1 - X0) // CELL, (Z1 - Z0) // CELL; m = np.zeros((h, w), bool)
for a in (-REACH, 0, REACH):
    for b in (-REACH, 0, REACH):
        u, v = np.floor((x + a - X0) / CELL).astype(int), np.floor((z + b - Z0) / CELL).astype(int); k = (u >= 0) & (u < w) & (v >= 0) & (v < h); m[v[k], u[k]] = True
(ROOT / 'src/scenes/across-towns.json').write_text(json.dumps({'x0': X0, 'z0': Z0, 'cell': CELL, 'w': w, 'h': h, 'bits': base64.b64encode(np.packbits(m).tobytes()).decode()}) + '\n')
print(f'{w} x {h}, {m.mean():.0%} lit')
