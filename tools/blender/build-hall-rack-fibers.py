"""The fibers dressed on the data hall's rack fronts, for the web (src/scenes/hall-rack-fibers.js).

What it makes, per set of racks (`nvl`: GB200 and GB300, four leads a compute tray; `rubin`: Vera Rubin, eight):
  public/models/hall-racks[-rubin].glb   four variants of one rack's dressing, each one mesh with its colors on the
                                         vertices: a pale connector and boot at every scale-out cage the rack level
                                         draws, a yellow single-mode strand that droops from it to the cabinet's
                                         nearer edge and rises there in a flat ribbon, the black cable manager that
                                         holds the ribbon (body and fingers), the patch strip each ribbon ends in
                                         (a steel plate and a row of green APC shells) beside the rack's label, and
                                         the blue management cord of every compute and switch tray, from its jack
                                         to the harness at the right-hand edge and up it to the management switches
                                         and `<SET>_far`, the few flat faces a far rack carries behind its image:
                                         the sides of each manager and its ribbon, and the harness as one blue block
  public/models/hall-racks[-rubin].png   the same four variants seen square from the aisle, side by side, for the
                                         racks too far away to be worth their triangles (without the harness's
                                         rise, which `<SET>_far` stands there as a block)

Nothing here is typed in: ports, rows and the places the hall already stands things on a rack's front come from
tools/blender/references/hall-rack-fibers.json, which tools/blender/export-hall-rack-fibers.mjs writes from the rack
level's own records. The method is the Unreal build's (Tools/blender_hd/aisle_fiber.py): each loop is a cubic drawn
from random sag, reach, turn and lift, tried again until it clears what stands on the front; four seeds make four
variants; a rack takes one its predecessor did not (the same rule and seed, written to the file as `ifxOrder`).
Reduced for the web: three or four sides a strand, nine or thirteen points a loop (the plan's `lead.loop`), one segment
for a straight rise, no end caps.

Run (Blender 5.2, CPU):
  node tools/blender/export-hall-rack-fibers.mjs
  blender -b --factory-startup -P tools/blender/build-hall-rack-fibers.py [-- --out DIR] [--no-cards] [--set nvl|rubin]
  node tools/compress-models.mjs public/models/hall-racks.glb public/models/hall-racks-rubin.glb
and bump FILE_VERSION in src/scenes/hall-rack-fibers.js.
"""
import bpy, json, math, pathlib, random, sys
import numpy as np

HERE = pathlib.Path(__file__).resolve().parent; ROOT = HERE.parent.parent
argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
arg = lambda name, default=None: argv[argv.index(name) + 1] if name in argv else default
OUT = pathlib.Path(arg('--out', ROOT / 'public/models')); CARDS = '--no-cards' not in argv; ONLY = arg('--set')
REF = json.loads((HERE / 'references/hall-rack-fibers.json').read_text())
FRONT, DRESS = REF['front'], REF['dress']
LEAD, RIBBON, FRAME, CARD, RISER, RELIEF, BREAK = DRESS['lead'], DRESS['ribbon'], DRESS['frame'], DRESS['card'], FRONT['riser'], FRONT['relief'], FRONT['breakout']
STRIP, CEILING, CORD = DRESS['strip'], DRESS['ceiling'], DRESS['cord']
SEEDS = dict(zip(REF['variants'], (11, 23, 37, 59)))          # the Unreal generator's seeds
FILES = {'nvl': 'hall-racks', 'rubin': 'hall-racks-rubin'}
LOOPS = LEAD['loop']                                           # how each set's loops are drawn
TILE = (192, 624)                                             # one variant's share of the image, pixels

# ---- colors, linear (glTF vertex colors are linear) ----
lin = lambda c: c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4
rgb = lambda h: tuple(lin(((h >> s) & 255) / 255) for s in (16, 8, 0))
JACKET, SHELL, STEEL, BLUE = rgb(REF['jacket']), rgb(REF['shell']), rgb(REF['steel']), rgb(REF['cord'])
BOOT, BLACK = (.62, .62, .59), (.022, .022, .024)
VIEWS = [(math.cos(math.radians(a)), math.sin(math.radians(a))) for a in (0, 35, -35)]
smooth = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, (v - a) / (b - a))))
def shade(p):
    """How much light a strand has at p: least at the back of the ribbon, where the other strands stand in front of it,
    all of it at the ribbon's front and on a loop; and a little less toward the floor, away from the lamps."""
    back = .50 + .50 * smooth(FRAME['body'] - .001, FRAME['bar'][0] - .003, p[2]) if abs(p[0]) > FRAME['x0'] - .004 else 1
    return back * (.84 + .16 * smooth(.35, 1.55, p[1]))

# ---- small vector helpers on tuples ----
add = lambda a, b: (a[0] + b[0], a[1] + b[1], a[2] + b[2])
sub = lambda a, b: (a[0] - b[0], a[1] - b[1], a[2] - b[2])
mul = lambda a, k: (a[0] * k, a[1] * k, a[2] * k)
dot = lambda a, b: a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
cross = lambda a, b: (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def unit(a):
    n = math.sqrt(dot(a, a)); return mul(a, 1 / n) if n > 1e-12 else (0, 1, 0)
def seg_dist(p, a, b):
    ab = sub(b, a); t = max(0, min(1, dot(sub(p, a), ab) / max(1e-12, dot(ab, ab)))); d = sub(p, add(a, mul(ab, t))); return math.sqrt(dot(d, d))
bez = lambda a, b, c, d, t: tuple(a[k] * (1 - t) ** 3 + 3 * b[k] * (1 - t) ** 2 * t + 3 * c[k] * (1 - t) * t * t + d[k] * t ** 3 for k in range(3))


def sharpest(line, cosine=False):
    """The sharpest turn along a line of points, in degrees (or its cosine)."""
    ds = [unit(sub(b, a)) for a, b in zip(line, line[1:])]; c = max(-1, min(1, min(dot(a, b) for a, b in zip(ds, ds[1:]))))
    return c if cosine else math.degrees(math.acos(c))


def covers(dense, s0, b1):
    """How many of a loop's points lie over its own boot as the aisle sees it, square on and from either side: a boot
    behind its own strand reads as a strand cut off in the air."""
    n = 0
    for c, s in VIEWS:
        flat = lambda p: (p[0] * c - p[2] * s, p[1], 0)
        a, b = flat(s0), flat(add(s0, mul(sub(b1, s0), .8)))
        n += sum(seg_dist(flat(p), a, b) < LEAD['strandR'] + LEAD['bootR'] * .5 for p in dense[3:])
    return n


def drawn(dense, before, after, count):
    """Which of a loop's points are drawn: its ends, then again and again a point into the sharpest turn that is left,
    so a loop's few segments go where it bends and none of its turns shows as a kink."""
    keep = [0, len(dense) - 1]
    while len(keep) < count:
        line = [before, *(dense[k] for k in keep), after]; ds = [unit(sub(b, a)) for a, b in zip(line, line[1:])]
        best = None
        for i, (a, b) in enumerate(zip(keep, keep[1:])):                      # segment i + 1 of the line, with a turn at either end
            if b - a < 2: continue
            turn = 2 - dot(ds[i], ds[i + 1]) - dot(ds[i + 1], ds[i + 2])
            if best is None or turn > best[0]: best = (turn, a, b)
        if best is None: break
        keep = sorted(keep + [(best[1] + best[2]) // 2])
    return keep


class Mesh:
    """One variant: positions in the rack's frame (x right as seen from the aisle, y up, z toward the aisle)."""
    def __init__(self): self.v, self.n, self.c, self.f = [], [], [], []

    def tube(self, pts, radii, cols, roll=0.0, sides=3, light=None):
        """A strand along pts. radii: one a point. cols: one a segment; where it changes the ring is doubled, so the
        color changes at the ring and not along a segment. The frame is carried from ring to ring."""
        tan = [unit(sub(pts[min(i + 1, len(pts) - 1)], pts[max(i - 1, 0)])) for i in range(len(pts))]
        n = unit(cross(tan[0], (0, 1, 0)) if abs(tan[0][1]) < .95 else cross(tan[0], (1, 0, 0)))
        rings = []
        for i, p in enumerate(pts):
            n = unit(sub(n, mul(tan[i], dot(n, tan[i])))); b = cross(tan[i], n)
            ring = [add(mul(n, math.cos(roll + k * math.tau / sides)), mul(b, math.sin(roll + k * math.tau / sides))) for k in range(sides)]
            use = [cols[i - 1]] if i else []
            if i < len(pts) - 1 and (not use or cols[i] != use[0]): use.append(cols[i])
            ids = []
            for col in use:
                ids.append(len(self.v))
                for d in ring: self.v.append(add(p, mul(d, radii[i]))); self.n.append(d); self.c.append(mul(col, light(p)) if light else col)
            rings.append(ids)
        for i in range(len(pts) - 1):
            a, b = rings[i][-1], rings[i + 1][0]
            for k in range(sides): self.f.append((a + k, a + (k + 1) % sides, b + (k + 1) % sides, b + k))

    def box(self, lo, hi, col):
        x0, y0, z0 = lo; x1, y1, z1 = hi
        for nrm, quad in (((1, 0, 0), ((x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1))), ((-1, 0, 0), ((x0, y0, z1), (x0, y1, z1), (x0, y1, z0), (x0, y0, z0))),
                          ((0, 1, 0), ((x0, y1, z0), (x0, y1, z1), (x1, y1, z1), (x1, y1, z0))), ((0, -1, 0), ((x0, y0, z1), (x0, y0, z0), (x1, y0, z0), (x1, y0, z1))),
                          ((0, 0, 1), ((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1))), ((0, 0, -1), ((x1, y0, z0), (x0, y0, z0), (x0, y1, z0), (x1, y1, z0)))):
            i = len(self.v)
            for p in quad: self.v.append(p); self.n.append(nrm); self.c.append(col)
            self.f.append((i, i + 1, i + 2, i + 3))

    def quad(self, pts, nrm, col):
        i = len(self.v)
        for p in pts: self.v.append(p); self.n.append(nrm); self.c.append(col)
        self.f.append((i, i + 1, i + 2, i + 3))

    def triangles(self): return sum(len(f) - 2 for f in self.f)


def frame(M, finger_y):
    """The black cable manager at each edge and the patch strip each ribbon ends in."""
    x0, x1 = FRAME['x0'], FRAME['x1']; P, G = STRIP['plate'], STRIP['shells']
    for s in (-1, 1):
        lo, hi = sorted((s * x0, s * x1))
        M.box((lo, FRAME['y0'], FRONT['cabinet'] + .001), (hi, FRAME['y1'], FRAME['body']), BLACK)                     # body
        a0, a1 = sorted((s * FRAME['fin']['x'], s * x1)); b0, b1 = sorted((s * x0, s * (FRAME['fin']['x'] + .0004)))
        M.box((a0, FRAME['y0'], FRAME['body'] - .0004), (a1, FRAME['y1'], FRAME['fin']['z']), BLACK)                    # fin
        for y in finger_y:
            M.box((b0, y - FRAME['finger'] / 2, FRAME['bar'][0]), (b1, y + FRAME['finger'] / 2, FRAME['bar'][1]), BLACK)                # finger
            w0, w1 = sorted((s * (x0 - FRAME['wrap']['d']), s * (x0 - .0002)))
            M.box((w0, y - FRAME['wrap']['h'] / 2, FRAME['body'] - .004), (w1, y + FRAME['wrap']['h'] / 2, FRAME['bar'][1] - .0006), BLACK)   # its wrap down the ribbon's inner side
        M.box((lo, P['y0'], P['z0']), (hi, P['y1'], P['z1']), STEEL)                                                   # the strip's plate
        g0, g1 = sorted((s * G['x0'], s * G['x1']))
        M.box((g0, STRIP['y'] - G['h'] / 2, G['z0']), (g1, STRIP['y'] + G['h'] / 2, G['z1']), SHELL)                    # its row of shells


def cords(M, plan, rng, strand, rise=True):
    """One management cord a tray. Returns what a fiber loop may meet: each cord's stub, rise and run, as capsules.
    rise=False leaves out each cord's rise up the harness (the far racks' image: `far` stands a block there)."""
    H = CORD['harness']; half = plan['U'] / 2; y_of = {r['i']: r['y'] for r in plan['rows']}; met = []
    jacks = sorted(plan['jacks'], key=lambda j: -j['row'])                     # the top tray first: the innermost column, at its back
    assert len(jacks) <= H['columns'] * H['deep']
    for k, j in enumerate(jacks):
        hx, hz = H['x'] + (k // H['deep']) * H['xPitch'], H['z'] + (k % H['deep']) * H['zPitch']
        band = y_of[j['row']] + half - CORD['band']; tone = rng.uniform(.72, 1.1)
        # out of the jack, then a soft droop to the tray's top edge at `flat`, level from there over the pull to the harness
        x0, x1 = j['x'] + .004, CORD['flat']; y0, sag, bow = j['y'], rng.uniform(*CORD['sag'][j['kind']]), rng.uniform(*CORD['bow'])
        hang = [(x0 + (x1 - x0) * t, y0 + (band - y0) * t - sag * 4 * t * (1 - t), CORD['bootZ'] + .002 + (hz - CORD['bootZ'] - .002) * t + bow * 4 * t * (1 - t)) for t in (.10, .30, .50, .70, .88)]
        pts = [(j['x'], j['y'], LEAD['start']), (j['x'], j['y'], CORD['bootZ'])] + hang + [(x1, band, hz), (hx, band, hz),
               (hx, plan['harnessTop'] - .004, hz), (hx - .012, plan['harnessTop'] + .004, FRONT['cabinet'] + .004)]
        n = len(pts) if rise else len(pts) - 2
        M.tube(pts[:n], ([CORD['bootR'], CORD['bootR']] + [CORD['r']] * 9)[:n], [tuple(c * tone for c in BLUE)] * (n - 1), roll=rng.uniform(0, math.tau), light=lambda p: .74 + .26 * smooth(.35, 1.55, p[1]))
        met += [(pts[i], pts[i + 1], CORD['r'] + strand + .0009) for i in range(len(pts) - 3)]
    return met


def finger_rows(plan):
    """The heights of the managers' fingers: from under the lowest compute tray, `pitch` apart, to below the patch strip."""
    ys = []; y = min(r['y'] for r in plan['rows'] if r['kind'] == 'compute') - plan['U'] / 2
    while y < STRIP['plate']['y0'] - .07: ys.append(round(y, 6)); y += FRAME['pitch']
    return ys


def far(plan, sag):
    """What a far rack carries behind its image, which has no depth: the two sides of each cable manager (black to the
    body's front; on the inner side the ribbon's yellow from there to the image's plane, dark at its back), the fin that
    stands past the ribbon on the outer side, and the management harness as one block (its front and its inner side; it
    thins toward the lowest tray, as the cords join it one by one). And what breaks up the yellow from along the aisle:
    the managers' fingers (two faces each), and one band a tray and edge where its loops hang."""
    M = Mesh(); zc = CARD['z'] - .0005; z0 = FRONT['cabinet'] + .001; H = CORD['harness']; half = plan['U'] / 2
    yb = min(r['y'] for r in plan['rows'] if r['kind'] == 'compute') - half
    for s in (-1, 1):
        fin = FRAME['fin']; xf0, xf1 = sorted((s * fin['x'], s * FRAME['x1']))
        for x, nx, ya, yt, za, zb, col in ((s * FRAME['x0'], -s, FRAME['y0'], FRAME['y1'], z0, FRAME['body'], BLACK), (s * FRAME['x0'], -s, yb, RIBBON['top'], FRAME['body'], zc, JACKET),
                                           (s * FRAME['x1'], s, FRAME['y0'], FRAME['y1'], z0, fin['z'], BLACK), (s * fin['x'], -s, FRAME['y0'], FRAME['y1'], FRAME['body'], fin['z'], BLACK)):
            M.quad([(x, ya, za), (x, yt, za), (x, yt, zb), (x, ya, zb)] if nx > 0 else [(x, ya, zb), (x, yt, zb), (x, yt, za), (x, ya, za)], (nx, 0, 0), col)
            if col is JACKET:
                for i in range(-4, 0): M.c[i] = mul(JACKET, 1.12 * shade((x, *M.v[i][1:])))
        M.quad([(xf0, FRAME['y0'], fin['z']), (xf1, FRAME['y0'], fin['z']), (xf1, FRAME['y1'], fin['z']), (xf0, FRAME['y1'], fin['z'])], (0, 0, 1), BLACK)
        xi = s * (FRAME['x0'] - FRAME['wrap']['d']); fa, fb = sorted((xi, s * FRAME['x1'])); z1 = FRAME['bar'][1]
        for y in finger_rows(plan):
            a, b = y - FRAME['finger'] / 2, y + FRAME['finger'] / 2; zs = (FRAME['body'], z1) if -s > 0 else (z1, FRAME['body'])
            M.quad([(xi, a, zs[0]), (xi, b, zs[0]), (xi, b, zs[1]), (xi, a, zs[1])], (-s, 0, 0), BLACK)
            M.quad([(fa, a, z1), (fb, a, z1), (fb, b, z1), (fa, b, z1)], (0, 0, 1), BLACK)
        # the loops of each tray at this edge as one band, as wide as two of them, hanging the way they do
        rng = random.Random(71 + s); nz = unit((-s * .5, 0, .87))
        for r in (r for r in plan['rows'] if r['kind'] == 'compute'):
            here = sorted({(abs(p['x']), p['y']) for p in plan['ports'] if p['row'] == r['i'] and p['x'] * s > 0}); u0, y0 = here[-1]
            deep = rng.uniform(*sag) * rng.uniform(.8, 1.25); tone = rng.uniform(.62, .92); ue = FRAME['x0'] + rng.uniform(.004, .03); z0b = LEAD['bootZ'] + .02
            line = [(u0, y0, z0b), (u0 + (ue - u0) * .30, y0 - deep * .80, z0b + .036), (u0 + (ue - u0) * .74, y0 - deep, FRAME['bar'][1] - .010), (ue, y0 - deep * .40, CARD['z'] + .004)]
            for (a, b) in zip(line, line[1:]):
                a, b = (s * a[0], a[1], a[2]), (s * b[0], b[1], b[2]); o = mul(unit(cross(nz, unit(sub(b, a)))), LOOPS[plan['set']]['r'] * 1.5)
                q = [sub(a, o), sub(b, o), add(b, o), add(a, o)]
                if dot(cross(sub(q[1], q[0]), sub(q[2], q[0])), nz) < 0: q.reverse()
                M.quad(q, nz, mul(JACKET, tone))
    y_of = {r['i']: r['y'] for r in plan['rows']}
    bands = sorted(y_of[j['row']] + half - CORD['band'] for j in plan['jacks'])      # where each cord joins, bottom up
    r = CORD['r']; xi, xo = H['x'] - r, H['x'] + (H['columns'] - 1) * H['xPitch'] + r; zb, zf = H['z'] - r, H['z'] + (H['deep'] - 1) * H['zPitch'] + r
    yl, ym, yt = bands[0], bands[min(H['deep'], len(bands)) - 1], plan['harnessTop'] - .004
    M.quad([(xo - 2 * r, yl, zf), (xo, yl, zf), (xo, yt, zf), (xi, yt, zf)], (0, 0, 1), BLUE)                    # front: one column wide at its foot
    M.quad([(xi, yl, zf), (xi, ym, zf), (xi, ym, zb), (xi, yl, zf - 2 * r)], (-1, 0, 0), BLUE)                   # inner side: one cord deep at its foot
    M.quad([(xi, ym, zf), (xi, yt, zf), (xi, yt, zb), (xi, ym, zb)], (-1, 0, 0), BLUE)
    assert max(p[2] for p in M.v) < FRAME['bar'][1] + 1e-6 and min(p[2] for p in M.v) > FRONT['cabinet']
    return M


def loom():
    """The strands behind a rack's riser, from its patch termination into the duct's outlet. Origin: on the riser (x, z)."""
    L = DRESS['loom']; M = Mesh(); rng = random.Random(97); n = L['strands']; ya, ym, yb = L['y']
    for k in range(n):
        back = k % 2 == 0; t = 2 * k / (n - 1) - 1; z = L['z'][0 if back else 1] + rng.uniform(-.001, .001)
        if not back and abs(t) < .45: t = math.copysign(.45 + rng.uniform(0, .2), t)                      # the riser itself stands in the middle of the front row
        tone = rng.uniform(.78, 1.12); col = mul(JACKET, tone)
        pts = [(t * L['half'][0], ya, z * .6), (t * L['half'][1] + rng.uniform(-.001, .001), ym, z), (t * L['half'][2], yb, z)]
        M.tube(pts, [L['r']] * 3, [col, col], roll=rng.uniform(0, math.tau), light=lambda p: 1 - .72 * smooth(ym - .02, yb - .02, p[1]))
    return M


def variant(name, plan, seed, image=False):
    rng = random.Random(seed); M = Mesh()
    rows = plan['rows']; half = plan['U'] / 2
    compute = [r for r in rows if r['kind'] == 'compute']; tray = {r['i']: t for t, r in enumerate(compute)}
    pulled = [r['y'] for r in rows if r['kind'] in ('ps', 'compute')]
    finger_y = finger_rows(plan)
    frame(M, finger_y)
    LOOP = LOOPS[name]; R = LOOP['r']
    met = cords(M, plan, rng, R, rise=not image); HN = CORD['harness']
    harness = (HN['x'] - CORD['r'], HN['z'] + (HN['deep'] - 1) * HN['zPitch'] + CORD['r'], plan['harnessTop'] + .01)   # its inner edge, its front, its top
    RB, RR, m = LEAD['bootR'], LEAD['strandR'], R + .0012          # RR: the strand's own radius, which a loop thins to as it meets the ribbon
    thin = lambda k: R + (RR - R) * max(0, (k - 22) / 10)           # a loop's radius at point k of its 33
    # the two groups of compute trays (the switch trays part them), and each tray's place in its own group
    groups = [[]]
    for a, r in enumerate(compute):
        if a and r['y'] - compute[a - 1]['y'] > plan['U'] * 1.5: groups.append([])
        groups[-1].append(a)
    assert len(groups) == 2, 'the ribbon has one sheet a group of compute trays'
    sheet = {t: (g, k, len(ts)) for g, ts in enumerate(groups) for k, t in enumerate(ts)}
    def column(t, j):
        g, k, n = sheet[t]; step = (RIBBON['x1'] - RIBBON['x0']) / (n - .5)
        return RIBBON['x0'] + step * (k + .5 * (j // 2)), RIBBON['z'] + (2 * g + j % 2 + (k % 2) * .5) * RIBBON['zPitch']
    # what a strand keeps clear of besides the manager, in edge-ward coordinates (u = x toward the strand's own edge);
    # the riser and the breakout stand at one edge only, but one set of strands serves racks facing either way
    y_r = RISER['y']
    caps = [((RISER['plugX'], y_r, FRONT['cabinet']), (RISER['plugX'], y_r, RISER['out']), .013),            # the riser's connector and first leg
            ((RISER['plugX'], y_r, RISER['out']), (RISER['railX'], y_r, RISER['out']), RISER['r'] + m + .001),
            ((RISER['railX'], y_r, RISER['out']), (RISER['railX'], RISER['top'], RISER['topZ']), RISER['r'] + m + .001)]
    if name == 'nvl':
        caps += [((BREAK['plugX'], BREAK['y'], FRONT['cabinet']), (BREAK['plugX'], BREAK['y'], BREAK['z']), .008),
                 ((BREAK['plugX'], BREAK['y'], BREAK['z']), (BREAK['x'], BREAK['y'], BREAK['z']), BREAK['r'] + m),
                 ((BREAK['x'], BREAK['y'], BREAK['z']), (BREAK['x'], RISER['top'], BREAK['z']), BREAK['r'] + m)]
    def blocked(u, y, z, limit, boots, r=m, side=1):
        if z > LEAD['reach'] or u > limit or y < CARD['y0'] + .012: return True
        if side > 0 and harness[0] - r < u < FRAME['x0'] and z < harness[1] + r and y < harness[2]: return True      # the management harness
        if RELIEF['pullX'][0] - r < u < RELIEF['pullX'][1] + r and z < RELIEF['pullZ'] + r and any(abs(y - py) < RELIEF['pullHalf'] + r for py in pulled): return True
        if u > FRAME['x0'] - r:                                                  # at the manager: in front of its body, behind its bars
            if z < FRAME['body'] + r: return True
            if u < FRAME['x0'] + r and any(abs(y - fy) < FRAME['wrap']['h'] / 2 + r for fy in finger_y): return True       # a finger's wrap
            if z > FRAME['bar'][0] - r and any(abs(y - fy) < FRAME['finger'] / 2 + r for fy in finger_y): return True
        p = (u, y, z)
        if any(seg_dist(p, a, b) < rr for a, b, rr in caps): return True
        return any(seg_dist(p, a, b) < rr for a, b, rr in boots)
    leads = {}
    for port in plan['ports']: leads.setdefault((port['row'], 1 if port['x'] > 0 else -1), []).append(port)
    bundle = {-1: rng.uniform(.90, 1.04), 1: rng.uniform(.90, 1.04)}                # one bundle a shade off the next
    stats = {'leads': 0, 'tries': 0, 'worst': 0, 'unclear': 0, 'bend': 0, 'covered': 0}
    for s in (-1, 1):
        # every connector on this side, and the boots as they are placed: a loop passes none of them
        boots = [((abs(q['x']), q['y'], LEAD['start']), (abs(q['x']), q['y'], LEAD['bootZ']), RB + R + .0008) for k, v in leads.items() if k[1] == s for q in v]
        boots += [((s * a[0], a[1], a[2]), (s * b[0], b[1], b[2]), rr) for a, b, rr in met]                    # the management cords, in this side's edge-ward frame
        for row in sorted(k[0] for k in leads if k[1] == s):
            t = tray[row]; ports = sorted(leads[(row, s)], key=lambda q: (-abs(q['x']), q['y']))          # nearest the edge first: it takes the back of the column
            for j, q in enumerate(ports):
                u0, y0 = abs(q['x']), q['y']
                cu, cz = column(t, j)
                s0 = (u0, y0, LEAD['bootZ'])
                near = [b for b in boots if abs(b[0][1] - y0) < .12 and (b[0][0], b[0][1]) != (u0, y0) and b[0] != s0]
                best = None
                for attempt in range(LEAD['tries']):
                    wide = 1 + min(attempt, LEAD['patience']) / 80                                       # a port hemmed in gets steeper and odder loops as tries run out
                    sag = rng.uniform(*LOOP['sag']) * (rng.uniform(1.25, 1.6) if rng.random() < LEAD['long'] and attempt < 60 else rng.uniform(.8, 1.2)); reach = rng.uniform(.018, .046) * rng.uniform(.85, 1.2)
                    turn = rng.uniform(.08, .40) * rng.uniform(.7, 1.3); lift = rng.uniform(.014, .05 * min(wide, 1.7))
                    d = unit((turn, -rng.uniform(*LEAD['fall']) * wide, 1))      # never upward: the loop would fold over its own boot and hide it
                    b1 = add(s0, mul(d, LEAD['bootLength'])); e = (cu, y0 + lift, cz)
                    p1 = add(add(b1, mul(d, reach * 1.15)), (0, -sag * .12, 0)); p2 = add(e, (-rng.uniform(0, .012), -sag * rng.uniform(1.12, 1.45), rng.uniform(0, .004)))   # it leaves its boot straight on, then falls
                    dense = [bez(b1, p1, p2, e, k / 32) for k in range(33)]
                    bad = sum(blocked(*p, cu + .0015, near, r=thin(k) + .0012, side=s) for k, p in enumerate(dense) if 0 < k < 32) + 4 * sum(blocked(*add(s0, mul(d, LEAD['bootLength'] * k / 4)), cu, near, RB + .001, s) for k in (2, 3, 4))
                    bad += 8 * sum(p[2] < LEAD['bootZ'] + .004 for p in dense)   # a loop does not turn back into the face
                    bad += covers(dense, s0, b1) + 2 * (sharpest([s0, *(dense[k] for k in LEAD['probe'])]) > LEAD['bend'])   # nor over its boot, nor sharply out of it
                    if best is None or bad < best[0]: best = (bad, d, b1, dense, e)
                    if not bad: break
                bad, d, b1, dense, e = best
                stats['leads'] += 1; stats['tries'] += attempt + 1; stats['worst'] = max(stats['worst'], attempt + 1); stats['unclear'] += bad > 0
                boots.append((s0, b1, RB + R + .0008))
                keep = drawn(dense, s0, (e[0], RIBBON['top'], e[2]), LOOP['points'])
                line = [s0, *(dense[k] for k in keep), (e[0], RIBBON['top'], e[2])]
                stats['bend'] = max(stats['bend'], round(math.degrees(math.acos(sharpest(line, True))), 1)); stats['covered'] += covers(dense, s0, b1) > 0
                tone = rng.uniform(.80, 1.14) * bundle[s]; warm = rng.uniform(.95, 1.03); yellow = (JACKET[0] * tone, JACKET[1] * tone * warm, JACKET[2] * tone); wear = rng.uniform(.92, 1.06); pale = tuple(c * wear for c in BOOT)
                pts = [(u0, y0, LEAD['start']), s0] + [dense[k] for k in keep] + [(e[0], RIBBON['top'], e[2])]
                radii = [RB, RB, LEAD['bootTipR']] + [thin(k) for k in keep[1:]] + [RR]
                cols = [BLACK, pale] + [yellow] * (len(keep) - 1) + [yellow]
                M.tube([(s * p[0], p[1], p[2]) for p in pts], radii, cols, roll=rng.uniform(0, math.tau), sides=LOOP['sides'], light=shade)
    over = max(p[1] - (CEILING['y'] - CEILING['slope'] * (p[2] - CEILING['z0'])) for p in M.v)
    assert over <= 0, f'{name}: {over * 1000:.1f} mm over the line the parallelism bands are seen across'
    return M, stats


def order(n):
    """Which variant each rack takes, in hall.js rackMx order: the Unreal build's rule (ue_if_aisle.py)."""
    vr, last, out = random.Random(12), '', []
    for _ in range(n): last = vr.choice([v for v in REF['variants'] if v != last]); out.append(last)
    return ''.join(out)


bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene
mat = bpy.data.materials.new('Optical fiber jacket'); mat.use_nodes = True
bsdf = mat.node_tree.nodes['Principled BSDF']; bsdf.inputs['Roughness'].default_value = .5; bsdf.inputs['Metallic'].default_value = .1
at = mat.node_tree.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'Col'; mat.node_tree.links.new(at.outputs[0], bsdf.inputs['Base Color'])
# the image is the strands' own colors and nothing else (an emitter of its vertex color): the hall's lights shade the card
flat = bpy.data.materials.new('Card render, color only'); flat.use_nodes = True; flat.node_tree.nodes.clear()
fe = flat.node_tree.nodes.new('ShaderNodeEmission'); fo = flat.node_tree.nodes.new('ShaderNodeOutputMaterial')
fa = flat.node_tree.nodes.new('ShaderNodeVertexColor'); fa.layer_name = 'Col'
flat.node_tree.links.new(fa.outputs[0], fe.inputs['Color']); flat.node_tree.links.new(fe.outputs[0], fo.inputs['Surface'])
ORDER = order(REF['racks'])
assert ORDER[:8] == 'dbdcdbac', ORDER[:8]                       # the Unreal build's first eight racks (row A, group 1)
report = {'order': {v: ORDER.count(v) for v in REF['variants']}, 'sets': {}}
OUT.mkdir(parents=True, exist_ok=True)

def place(M, label, material):
    """One mesh as an object in the scene, its colors on the vertices."""
    me = bpy.data.meshes.new(label)
    # glTF's Y-up export turns Blender (x, y, z) into the viewer's (x, z, -y): write the rack's (x, y, z) as (x, -z, y)
    me.from_pydata([(p[0], -p[2], p[1]) for p in M.v], [], M.f); me.update()
    me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.normals_split_custom_set_from_vertices([(n[0], -n[2], n[1]) for n in M.n])
    a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.array([(*c, 1) for c in M.c], np.float32).ravel())
    me.color_attributes.active_color = a; me.color_attributes.render_color_index = 0; me.materials.append(material)
    o = bpy.data.objects.new(me.name, me); S.collection.objects.link(o); return o


for name, plan in REF['sets'].items():
    if ONLY and name != ONLY: continue
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    objects, rep = [], {}
    for v, seed in SEEDS.items():
        M, stats = variant(name, plan, seed)
        o = place(M, f'{name.upper()}_{v}', mat)
        o['ifxSet'] = name; o['ifxVariant'] = v; o['ifxTriangles'] = M.triangles(); o['ifxLeads'] = stats['leads']; o['ifxOrder'] = ORDER
        objects.append(o); rep[v] = {'triangles': M.triangles(), 'vertices': len(M.v), **stats}
    K = far(plan, LOOPS[name]['sag']); sides = place(K, f'{name.upper()}_far', mat); sides['ifxSet'] = name; sides['ifxTriangles'] = K.triangles()
    O = loom(); up = place(O, f'{name.upper()}_loom', mat); up['ifxTriangles'] = O.triangles(); rep['loom'] = {'triangles': O.triangles()}
    rep['far'] = {'triangles': K.triangles(), 'vertices': len(K.v)}
    report['sets'][name] = rep
    for o in bpy.data.objects: o.select_set(o in objects or o in (sides, up))
    bpy.ops.export_scene.gltf(filepath=str(OUT / f'{FILES[name]}.glb'), use_selection=True, export_format='GLB', export_yup=True, export_apply=False,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_extras=True, export_animations=False)
    if not CARDS: continue
    # ---- the far racks' image: the four variants side by side, seen square from the aisle, lit evenly from all round.
    # The same strands (the same seeds draw the same loops) without the harness's rise, which `far` stands as a block ----
    w, h = CARD['x1'] - CARD['x0'], CARD['y1'] - CARD['y0']
    for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
    objects = [place(variant(name, plan, seed, image=True)[0], f'{name.upper()}_{v}_image', flat) for v, seed in SEEDS.items()]
    for i, o in enumerate(objects): o.location = (i * w - CARD['x0'], 0, 0)       # variant i fills x from i w to (i + 1) w
    cam = bpy.data.objects.new('Card camera', bpy.data.cameras.new('Card camera')); S.collection.objects.link(cam); S.camera = cam
    cam.data.type = 'ORTHO'; cam.data.ortho_scale = 4 * w; cam.location = (2 * w, -3, (CARD['y0'] + CARD['y1']) / 2); cam.rotation_euler = (math.pi / 2, 0, 0)
    cam.data.clip_start, cam.data.clip_end = .1, 10
    S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.cycles.samples = 32; S.cycles.use_denoising = False; S.cycles.max_bounces = 0
    S.render.film_transparent = True; S.render.resolution_x, S.render.resolution_y, S.render.resolution_percentage = 4 * TILE[0], TILE[1], 100
    assert abs(4 * w / h - 4 * TILE[0] / TILE[1]) < .01, 'the tile does not have the card rectangle\'s shape'
    S.view_settings.view_transform = 'Standard'; S.view_settings.look = 'None'
    S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'; S.render.image_settings.color_depth = '8'; S.render.image_settings.compression = 100
    target = OUT / f'{FILES[name]}.png'; S.render.filepath = str(target); bpy.ops.render.render(write_still=True)
    # The picture is uploaded with its color multiplied by its alpha and divided back in the shader (hall-rack-fibers.js),
    # so nothing needs painting round the strands. Fewer distinct values, so the PNG packs: 6 bits a color, 5 for the alpha.
    img = bpy.data.images.load(str(target)); px = np.empty(img.size[0] * img.size[1] * 4, np.float32); img.pixels.foreach_get(px); px = px.reshape(img.size[1], img.size[0], 4)
    alpha = np.round(px[..., 3] * 31) / 31; px[..., :3] = np.round(px[..., :3] * 63) / 63 * (alpha > 0)[..., None]; px[..., 3] = alpha
    img.pixels.foreach_set(px.ravel()); img.filepath_raw = str(target); img.file_format = 'PNG'; img.save()
    rep['card'] = {'file': target.name, 'size': [int(img.size[0]), int(img.size[1])], 'covered': round(float((alpha > .5).mean()), 4)}
    bpy.data.images.remove(img); bpy.data.objects.remove(cam, do_unlink=True)
print('HALL_RACK_FIBERS ' + json.dumps(report))
