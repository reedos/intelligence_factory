"""Where the CPO level's board carries its parts (12/27/2026): one list for the Blender model (cpo-board-parts.py) and for
the board's picture (tools/cpo-board-art.py), so every pad and outline in the picture lies under its own part.

Generic and representative, after the look of NVIDIA's photo of the open switch (its developer blog, 2025): rows of small
power stages on a raised card with gold power pads, inductors, silver can capacitors in clusters, long rows of ceramic
capacitors, a few chips, standoffs and connectors on a near-black board. It is not that board's layout.

Centimetres: x toward the front panel, z toward the viewer. A part: (kind, x, z, w along x, d along z, height, group).
`group`: 'board' both packages; 'ring' the NVIDIA-style front board only (past the Broadcom-style front panel)."""
import random

X0, X1, Z = -11.5, 15.2, 6.8                 # the picture's extent: x from X0 to X1, z from -Z to Z
MAIN = 6.8                                   # the board under the package: a square, half this wide
WING = dict(x0=X0, z0=-4.75, z1=6.8)         # its part to the left, short of the enlarged engine that floats at the back
CARD = dict(x0=-11.15, x1=-7.35, z0=-.95, z1=2.75, h=.15)   # the raised power card
FRAME = 5.35                                 # the package's frame: nothing of the board's shows inside it
LOW = .28                                    # the tallest part under the fibers and the laser modules' deck

parts = []
rnd = random.Random(20261227)


def add(kind, x, z, w, d, h, group='board'): parts.append((kind, round(x, 4), round(z, 4), round(w, 4), round(d, 4), round(h, 4), group))


def caps(x, z, n, along='x', pitch=.155, size=(.09, .19, .09), group='board', rows=1, gap=.3):
    """Rows of ceramic capacitors side by side, along x or z, centred on (x, z)."""
    for r in range(rows):
        for k in range(n):
            o, q = (k - (n - 1) / 2) * pitch, (r - (rows - 1) / 2) * gap
            if along == 'x': add('mlcc', x + o, z + q, size[0], size[1], size[2], group)
            else: add('mlcc', x + q, z + o, size[1], size[0], size[2], group)


def can(x, z): add('can', x, z, .66, .66, .86)


# ---- the wing: the raised power card, the bulk capacitors, the banks of ceramic capacitors ----
C = CARD
for i in range(4):
    for j in range(4):
        x, z = -9.72 + i * .66, -.32 + j * .77
        add('stage', x, z, .46, .46, .09)
        for s in (-1, 1): add('mlcc', x + s * .09, z + .335, .1, .05, .05)
for i in range(5): add('inductor', -9.95 + i * .5, 2.55, .4, .3, .2) if i != 2 else None
for x, z in ((-7.52, -.78), (-10.95, -.76), (-10.95, 2.55), (-7.53, 2.55)): add('brass', x, z, .26, .26, .1)
# over it (toward the back): a chip, three double banks of capacitors, two connectors
add('bga', -10.35, -3.35, 1.25, 1.25, .13)
caps(-10.35, -2.42, 7, size=(.07, .13, .07), pitch=.13)
caps(-9.45, -3.35, 7, 'z', size=(.07, .13, .07), pitch=.13)
for k, z in enumerate((-1.38, -1.94, -2.5)):
    for x in (-8.72, -7.52): caps(x + (k % 2) * .05, z, 7)
for x, z in ((-8.7, -3.2), (-7.95, -3.2), (-8.7, -4.02), (-7.95, -4.02)): can(x, z)
add('white', -7.25, -3.2, .3, .55, .34); add('white', -7.25, -4.0, .3, .55, .34)
add('standoff', -11.05, -4.3, .44, .44, .3); add('standoff', -9.4, -4.3, .36, .36, .24)
# under it (toward the viewer): the bulk capacitors, a slot connector, capacitor groups, a chip
for x, z in ((-9.75, 3.55), (-9.0, 3.55), (-8.25, 3.55), (-7.5, 3.55), (-9.38, 4.32), (-8.62, 4.32), (-7.86, 4.32),
             (-7.86, 5.5), (-7.86, 6.28), (-8.62, 6.28)): can(x, z)
add('slot', -10.85, 4.5, .55, 2.2, .3)
add('standoff', -11.05, 6.35, .44, .44, .3); add('standoff', -7.2, 5.05, .36, .36, .24)
add('qfn', -9.75, 5.35, .62, .62, .09); add('inductor', -8.75, 5.5, .52, .52, .26)
caps(-9.75, 4.88, 6, size=(.07, .13, .07), pitch=.12)
for x in (-10.0, -9.75, -9.5): add('gold', x, 5.95, .17, .3, .16)
for x in (-10.0, -9.75, -9.5): add('gold', x, 6.32, .17, .3, .16)
caps(-10.7, 3.05, 6, pitch=.14, size=(.08, .15, .08))
caps(-10.4, 6.1, 5, 'z', pitch=.14, size=(.08, .15, .08))

# ---- round the package: low parts only, in groups; the fibers pass over them ----
def group_vrm(x, z, flip=1, g='board'):
    add('qfn', x, z, .4, .4, .08, g); add('inductor', x + flip * .52, z, .46, .46, .22, g)
    caps(x - flip * .36, z, 4, 'z', pitch=.115, size=(.06, .12, .06), group=g)
    for s in (-1, 1): add('chipr', x + .02, z + s * .3, .2, .06, .04, g)


def group_tan(x, z, g='board'):
    for i in range(3):
        for j in range(2): add('gold', x + (i - 1) * .2, z + (j - .5) * .36, .16, .3, .15, g)


def group_soic(x, z, g='board'):
    add('soic', x, z, .5, .38, .1, g); caps(x, z + .36, 3, pitch=.12, size=(.06, .1, .05), group=g); caps(x + .42, z, 2, 'z', pitch=.14, size=(.06, .1, .05), group=g)


for s in (-1, 1):
    zz = s * 5.95
    for k, x in enumerate((-5.5, -3.55, -1.35, .55, 2.5, 5.05)):
        if k % 3 == 0: group_vrm(x, zz)
        elif k % 3 == 1: caps(x, zz, 8, pitch=.15, rows=2, gap=.3)
        else: group_soic(x, zz)
    for x in (-4.5, -2.45, -.4, 1.5, 3.85): group_tan(x, zz) if (round(x * 2) % 2) else caps(x, zz, 5, 'z', pitch=.14, rows=2, gap=.26)
    for x in (-6.35, 6.35): add('standoff', x, s * 6.35, .44, .44, .26)
    for k, z in enumerate((1.1, 2.9, 4.6)):
        for sx in (-1, 1):
            x = sx * 6.05
            if k == 0: caps(x, s * z, 7, 'z', pitch=.15, rows=2, gap=.3)
            elif k == 1: group_vrm(x - .1, s * z, 1 if s > 0 else -1)
            else: group_soic(x, s * z)
group_tan(-6.05, 0); group_tan(6.05, 0)
# ---- on toward the front panel, under the laser modules: low and few ----
for s in (-1, 1):
    for k, x in enumerate((9.1, 10.55)):
        group_soic(x, s * (5.95 - .1 * k)); caps(x + .05, s * 4.6, 7, pitch=.15, size=(.08, .16, .08))
        group_tan(x, s * 2.75)
        caps(x, s * 1.45, 6, pitch=.14, size=(.06, .12, .06), rows=2, gap=.22)
    for x in (12.75, 13.65): group_soic(x, s * 6.0, 'ring'); caps(x, s * 3.4, 4, 'z', pitch=.15, group='ring')



def _over(a, b): return abs(a[1] - b[1]) < (a[3] + b[3]) / 2 + .01 and abs(a[2] - b[2]) < (a[4] + b[4]) / 2 + .01


SMALL = ('mlcc', 'gold', 'chipr')              # where a group would run into a bigger part, its small part is left out
parts = [p for i, p in enumerate(parts) if not (p[0] in SMALL and any(q is not p and q[0] not in SMALL and _over(p, q) for q in parts))]
for p in parts:                               # nothing tall under a fiber or the deck, nothing under the package's frame
    kind, x, z, w, d, h, g = p
    if x > -7.05: assert h <= LOW, p
    assert max(abs(x) - w / 2, abs(z) - d / 2) >= FRAME or x > FRAME, p
    assert X0 < x - w / 2 and x + w / 2 < X1 and abs(z) + d / 2 < Z, p
on_card = lambda x, z: CARD['x0'] < x < CARD['x1'] and CARD['z0'] < z < CARD['z1']


def overlaps():
    hit = []
    for i, a in enumerate(parts):
        for b in parts[i + 1:]:
            if abs(a[1] - b[1]) < (a[3] + b[3]) / 2 - .004 and abs(a[2] - b[2]) < (a[4] + b[4]) / 2 - .004: hit.append((a, b))
    return hit


if __name__ == '__main__':
    from collections import Counter
    print(len(parts), Counter(p[0] for p in parts)); [print('OVERLAP', *h) for h in overlaps()]
