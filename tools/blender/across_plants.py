"""The power plants of the US map (Scale across), 12/27/2026: close-up findings L0.4 and L0.12.

One generator for both builds, called by build-across-assets.py:

  web   every plant is a few thousand triangles and carries its light baked into one shared picture
        (public/textures/across/plants.webp): cladding ribs, windows, contact shadows and the pools under the yard
        lamps, rendered here by Cycles. The page draws it unlit, so a plant costs less than the plain boxes did and
        every plant on the map is lit the same way, with no light in the level.
  hd    the same plants with ribs, louvers, handrails and lattice as geometry, on named materials, for Unreal.

Frame: map units (1 = 1 km of map, sizes exaggerated on purpose), x right, y up, z toward the front; line gantries,
stack mouths and tower mouths stand exactly where the first symbols had them, because the map's lines and plumes are
anchored there (across.js). Representative of common US types; not any one plant.
References studied (never shipped): closeup_1225/ref_map/SOURCES.md.
"""
import math, random
import numpy as np

TAU = math.tau


def _sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def _dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def _cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def _len(a): return math.sqrt(_dot(a, a))
def _unit(a): l = _len(a) or 1; return (a[0] / l, a[1] / l, a[2] / l)


class Part:
    """faces with a chart each: a chart is a rectangle of the shared picture, in map units until it is packed"""

    def __init__(self):
        self.v = []; self.f = []          # face: (vertex ids, chart, [(u, v)...] in chart units, material, smooth)
        self.charts = []                  # [w, h, density]

    def chart(self, w, h, k=1.0):
        self.charts.append([max(w, .02), max(h, .02), k]); return len(self.charts) - 1

    def poly(self, pts, mat, k=1.0, smooth=False):
        """a flat polygon, counter-clockwise seen from outside"""
        n = _unit(_cross(_sub(pts[1], pts[0]), _sub(pts[2], pts[0])))
        u = _unit(_cross((0, 1, 0), n)) if abs(n[1]) < .98 else (1, 0, 0)
        w = _cross(n, u)
        q = [(_dot(p, u), _dot(p, w)) for p in pts]
        u0, v0 = min(a for a, b in q), min(b for a, b in q)
        c = self.chart(max(a for a, b in q) - u0, max(b for a, b in q) - v0, k)
        i = len(self.v); self.v += [tuple(p) for p in pts]
        self.f.append((tuple(range(i, i + len(pts))), c, [(a - u0, b - v0) for a, b in q], mat, smooth))

    def box(self, mat, c, d, skip='b', dens=1.0, ry=0, **over):
        """box by its center. skip: faces never seen (t b f k r l); over: another material for a face, as t='roof'"""
        x, y, z = d[0] / 2, d[1] / 2, d[2] / 2
        cs, sn = math.cos(ry), math.sin(ry)
        P = lambda a, b, e: (c[0] + a * x * cs + e * z * sn, c[1] + b * y, c[2] - a * x * sn + e * z * cs)
        F = {'t': [(-1, 1, 1), (1, 1, 1), (1, 1, -1), (-1, 1, -1)], 'b': [(-1, -1, -1), (1, -1, -1), (1, -1, 1), (-1, -1, 1)],
             'f': [(-1, -1, 1), (1, -1, 1), (1, 1, 1), (-1, 1, 1)], 'k': [(1, -1, -1), (-1, -1, -1), (-1, 1, -1), (1, 1, -1)],
             'r': [(1, -1, 1), (1, -1, -1), (1, 1, -1), (1, 1, 1)], 'l': [(-1, -1, -1), (-1, -1, 1), (-1, 1, 1), (-1, 1, -1)]}
        for s, pts in F.items():
            if s not in skip: self.poly([P(*p) for p in pts], over.get(s, mat), dens)

    def lathe(self, mat, at, prof, seg=16, k=1.0, cap=None, bottom=None, inward=False, smooth=True, axis='y', arc=(0, TAU)):
        """a turned part: prof lists (height, radius); cap and bottom name a material for a disc at the ends"""
        def P(y, r, a):
            c, s = r * math.cos(a), r * math.sin(a)
            return {'y': (at[0] + c, at[1] + y, at[2] - s), 'x': (at[0] + y, at[1] + c, at[2] + s), 'z': (at[0] + c, at[1] + s, at[2] + y)}[axis]
        n = len(prof); L = [0]
        for (y0, r0), (y1, r1) in zip(prof, prof[1:]): L.append(L[-1] + math.hypot(y1 - y0, r1 - r0))
        W = (arc[1] - arc[0]) * max(r for y, r in prof); c = self.chart(W, L[-1], k); i0 = len(self.v)
        for y, r in prof: self.v += [P(y, r, arc[0] + (arc[1] - arc[0]) * j / seg) for j in range(seg + 1)]
        for a in range(n - 1):
            for j in range(seg):
                q = [i0 + a * (seg + 1) + j, i0 + a * (seg + 1) + j + 1, i0 + (a + 1) * (seg + 1) + j + 1, i0 + (a + 1) * (seg + 1) + j]
                uv = [(W * j / seg, L[a]), (W * (j + 1) / seg, L[a]), (W * (j + 1) / seg, L[a + 1]), (W * j / seg, L[a + 1])]
                if inward: q.reverse(); uv.reverse()
                self.f.append((tuple(q), c, uv, mat, smooth))
        for m, (y, r), flip in [(cap, prof[-1], False), (bottom, prof[0], True)]:
            if not m: continue
            ring = [P(y, r, arc[0] + (arc[1] - arc[0]) * j / seg) for j in range(seg)]
            self.poly(ring[::-1] if flip else ring, m, k)

    def tube(self, mat, a, b, r, seg=5, k=.6, caps=False):
        """a round bar between two points; its sides share one narrow chart"""
        d = _unit(_sub(b, a)); s = _unit(_cross(d, (0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0))); t = _cross(d, s)
        L = _len(_sub(b, a)); W = TAU * r; c = self.chart(W, L, k); i0 = len(self.v)
        for p in (a, b):
            self.v += [tuple(p[m] + r * (math.cos(TAU * j / seg) * s[m] + math.sin(TAU * j / seg) * t[m]) for m in range(3)) for j in range(seg)]
        for j in range(seg):
            n = (j + 1) % seg
            self.f.append(((i0 + j, i0 + n, i0 + seg + n, i0 + seg + j), c, [(W * j / seg, 0), (W * (j + 1) / seg, 0), (W * (j + 1) / seg, L), (W * j / seg, L)], mat, True))
        if caps: self.poly([self.v[i0 + seg + j] for j in range(seg)], mat, k)

    def path(self, mat, pts, r, seg=6, k=.6):
        for a, b in zip(pts, pts[1:]): self.tube(mat, a, b, r, seg, k)


class Site:
    """an asset: parts drawn once or several times. A copy uses the first one's charts, so it costs no picture; only
    the first is baked (its copies stand beside it while it is)"""

    def __init__(self, name): self.name = name; self.items = []; self.lamps = []; self.glows = []; self.shade = []

    def add(self, build, places=((0, 0, 0, 0),)):
        p = Part(); build(p); self.items.append((p, [tuple(q) + (0,) * (4 - len(q)) for q in places]))

    def lamp(self, x, y, z, w=1.0, kind='yard'): self.lamps.append((x, y, z, w, kind))


# ------------------------------------------------------------------------------------------------ shared pieces
def gable(p, wall, roof, cx, cz, w, d, h, rise, along='x', over=.18, th=.16, band=None, k=1.0, y0=0):
    """a pitched-roof hall. band: (height of its foot, its height), a lit strip of windows on the long walls"""
    R = (lambda a, y, b: (cx + a, y, cz + b)) if along == 'x' else (lambda a, y, b: (cx + b, y, cz - a))
    L, D = (w, d) if along == 'x' else (d, w); a, b = L / 2, D / 2
    for s in (1, -1):
        lv = [y0, h] if not band else [y0, band[0], band[0] + band[1], h]
        for i in range(len(lv) - 1):
            m = 'glass lit' if band and i == 1 else ('clad base' if band and i == 0 and wall == 'clad' else wall)
            p.poly([R(-s * a, lv[i], s * b), R(s * a, lv[i], s * b), R(s * a, lv[i + 1], s * b), R(-s * a, lv[i + 1], s * b)], m, k)
        p.poly([R(s * a, y0, s * b), R(s * a, y0, -s * b), R(s * a, h, -s * b), R(s * a, h + rise, 0), R(s * a, h, s * b)], wall, k)
        o = over; e = rise * o / b
        p.poly([R(-s * (a + o), h - e, s * (b + o)), R(s * (a + o), h - e, s * (b + o)), R(s * (a + o), h + rise + .02, 0), R(-s * (a + o), h + rise + .02, 0)], roof, k)
        p.poly([R(-s * (a + o), h - e - th, s * (b + o)), R(s * (a + o), h - e - th, s * (b + o)), R(s * (a + o), h - e, s * (b + o)), R(-s * (a + o), h - e, s * (b + o))], 'trim', .7)
        for t in (1, -1):
            q = [R(s * (a + o), h - e - th, t * (b + o)), R(s * (a + o), h + rise + .02 - th, 0), R(s * (a + o), h + rise + .02, 0), R(s * (a + o), h - e, t * (b + o))]
            p.poly(q if t * s > 0 else q[::-1], 'trim', .5)


def flat_hall(p, wall, c, d, band=None, roof='roof', k=1.0, parapet=.25, ribs=0, HD=False):
    """a flat-roofed building with a parapet; band: (foot, height) of a lit window strip round it"""
    x, z = c; w, h, dp = d
    lv = [(0, h)] if not band else [(0, band[0]), (band[0], band[0] + band[1]), (band[0] + band[1], h)]
    for i, (y0, y1) in enumerate(lv):
        m = 'glass lit' if band and i == 1 else ('clad base' if band and i == 0 and wall == 'clad' else wall)
        p.box(m, (x, (y0 + y1) / 2, z), (w, y1 - y0, dp), 'tb', k)
    p.box(roof, (x, h - parapet, z), (w - .3, .02, dp - .3), 'bfkrl', k)
    for sx, sz, dx, dz in [(1, 0, .15, dp), (-1, 0, .15, dp), (0, 1, w, .15), (0, -1, w, .15)]:
        p.box('trim', (x + sx * (w / 2 - .06), h - parapet / 2 + .02, z + sz * (dp / 2 - .06)), (dx + .06, parapet + .1, dz + .06), 'b', .6)


def person_door(p, x, z, face, y=0, w=.62, h=1.05):
    dx, dz = {'f': (0, 1), 'k': (0, -1), 'r': (1, 0), 'l': (-1, 0)}[face]; sz = (w, h, .1) if dz else (.1, h, w)
    p.box('door', (x, y + h / 2, z), sz, 'bk' if dz > 0 else 'b', 1.2)


def roll_door(p, x, z, face, w=2.6, h=3.2):
    sz = (w, h, .12) if face in 'fk' else (.12, h, w)
    p.box('roller', (x, h / 2, z), sz, 'b', 1.2)


def wall_lamp(p, s, x, y, z, w=.5, face='f'):
    s.glows.append(((x, y, z), (.42, .12, .14) if face in 'fk' else (.14, .12, .42))); s.lamp(x, y, z, w, 'wall-' + face)


def gsu(p, HD):
    """generator step-up transformer in its bund: tank, radiator banks, conservator, three bushings (centre 0, 0)"""
    p.box('concrete', (0, .15, 0), (4.1, .3, 3.5), 'b')
    p.box('tank grey', (.1, 1.75, 0), (2.1, 2.5, 1.7), 'b')
    for sz in (-1, 1):
        n = 6 if HD else 1
        for i in range(n):
            p.box('radiator', (.1 + ((i - (n - 1) / 2) * .34 if HD else 0), 1.6, sz * 1.22), (.12 if HD else 2.0, 2.0, .55), 'b')
    p.lathe('tank grey', (.1 - .9, 3.45, -.45), [(0, .34), (1.8, .34)], 10, axis='x', cap='tank grey', bottom='tank grey')
    for dz in (-.62, 0, .62):
        p.lathe('ceramic', (.55, 3.0, dz), [(0, .17), (.2, .1), (1.3, .07)], 6, .8, cap='ceramic')


def lattice(p, a, b, w0, w1, HD):
    """a lattice mast or beam from a to b: four legs and a zigzag on each face, square at both ends"""
    up = abs(b[1] - a[1]) > abs(b[0] - a[0]) + abs(b[2] - a[2]); L = _len(_sub(b, a)); n = max(2, round(L / (.7 if HD else 1.15)))
    s, t = ((1, 0, 0), (0, 0, 1)) if up else ((0, 1, 0), (1, 0, 0) if abs(b[2] - a[2]) > abs(b[0] - a[0]) else (0, 0, 1))
    P = lambda i, x, y: tuple(a[m] + (b[m] - a[m]) * i / n + (w0 + (w1 - w0) * i / n) / 2 * (x * s[m] + y * t[m]) for m in range(3))
    for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)): p.tube('galv', P(0, x, y), P(n, x, y), .045, 3)
    for i in range(n):
        q = 1 if i % 2 else -1
        for e in (-1, 1): p.tube('galv', P(i, e, -q), P(i + 1, e, q), .03, 3); p.tube('galv', P(i, -q, e), P(i + 1, q, e), .03, 3)


def gantry_col(p, x, z, h, HD, w=.42): lattice(p, (x, 0, z), (x, h, z), w * 1.35, w * .8, HD)


def line_gantry(p, x, z0, z1, h, HD, strings=3, down=.7):
    """the portal the high-voltage line lands on: two lattice columns, a beam, insulator strings"""
    for z in (z0, z1):
        gantry_col(p, x, z, h, HD); p.box('concrete', (x, .12, z), (.8, .24, .8), 'b', .6)
        p.tube('galv', (x, h, z), (x, h + 1.1, z), .05, 4)
    lattice(p, (x, h, z0), (x, h, z1), .36, .36, HD)
    for i in range(strings):
        z = z0 + (z1 - z0) * (i + .5) / strings
        p.tube('ceramic', (x, h - .18, z), (x, h - .18 - down, z), .07, 5)


def fence(site, x0, x1, z0, z1, gate=None, HD=False, step=2.0):
    """a chain-link fence: posts and a top rail; gate: (side, from, to) left open"""
    runs = []
    for side, a, b, fix in [('f', x0, x1, z1), ('k', x0, x1, z0), ('l', z0, z1, x0), ('r', z0, z1, x1)]:
        cut = [(a, b)] if not gate or gate[0] != side else [(a, gate[1]), (gate[2], b)]
        runs += [(side, u, v, fix) for u, v in cut]
    posts = []
    for side, a, b, fix in runs:
        n = max(1, round((b - a) / step))
        posts += [((a + (b - a) * i / n, 0, fix) if side in 'fk' else (fix, 0, a + (b - a) * i / n)) for i in range(n + 1)]
    seen = sorted({(round(x, 2), 0, round(z, 2)) for x, y, z in posts})
    site.add(lambda p: p.box('galv', (0, .5, 0), (.07, 1.0, .07), 'bt', .5), seen)
    for side, a, b, fix in runs:
        for y in (.98,) + ((.5, .06) if HD else ()):
            site.add(lambda p, side=side, a=a, b=b, fix=fix, y=y: p.tube('galv', (a, y, fix) if side in 'fk' else (fix, y, a), (b, y, fix) if side in 'fk' else (fix, y, b), .03, 3, .4))


def poles(site, spots, h=4.4, w=1.0):
    """yard lamps on steel poles: the pool under each is in the baked picture, the lamp head is the only bright mesh"""
    def pole(p):
        p.tube('galv', (0, 0, 0), (0, h, 0), .07, 4, .4); p.box('galv', (0, h + .02, 0), (.62, .1, .34), '', .6)
    site.add(pole, [(x, 0, z) for x, z in spots])
    for x, z in spots: site.glows.append(((x, h - .06, z), (.46, .07, .24))); site.lamp(x, h - .2, z, w)


def cars(site, spots):
    def car(p):
        p.box('car', (0, .17, 0), (.42, .22, .95), 'b', 1.2); p.box('car glass', (0, .34, -.03), (.38, .16, .5), 'b', 1.2, t='car')
    site.add(car, [(x, 0, z, a) for x, z, a in spots])


def ladder(p, x, z, y0, y1, r, a, HD):
    """a caged ladder up a stack of radius r at angle a"""
    c, s = math.cos(a), math.sin(a)
    for t in (-.16, .16):
        p.tube('galv', (x + (r + .14) * c - t * s, y0, z + (r + .14) * s + t * c), (x + (r + .14) * c - t * s, y1, z + (r + .14) * s + t * c), .03, 3)
    if HD:
        for i in range(int((y1 - y0) / .32)):
            y = y0 + .3 + i * .32
            p.tube('galv', (x + (r + .14) * c + .16 * s, y, z + (r + .14) * s - .16 * c), (x + (r + .14) * c - .16 * s, y, z + (r + .14) * s + .16 * c), .02, 3)
    else:
        q = [(x + (r + .13) * c - t * s, y, z + (r + .13) * s + t * c) for y, t in [(y0, .16), (y0, -.16), (y1, -.16), (y1, .16)]]
        p.poly(q, 'rungs', 1.4)


def ring_platform(p, x, z, y, r, HD, w=.62, seg=20):
    """a gallery round a stack: deck, kick edge, handrail"""
    p.lathe('grate', (x, y, z), [(0, r), (0, r + w)], seg, .8, inward=True, smooth=False)
    p.lathe('galv', (x, y, z), [(-.1, r + w), (.06, r + w)], seg, .6)
    p.lathe('galv', (x, y, z), [(.52, r + w), (.6, r + w)], seg, .5)
    if HD:
        for j in range(seg): a = TAU * j / seg; p.tube('galv', (x + (r + w) * math.cos(a), y, z + (r + w) * math.sin(a)), (x + (r + w) * math.cos(a), y + .6, z + (r + w) * math.sin(a)), .02, 3)


def rails(p, pts, y, HD, h=.55):
    """handrail along a run of points at deck height y"""
    for a, b in zip(pts, pts[1:]):
        p.tube('galv', (a[0], y + h, a[1]), (b[0], y + h, b[1]), .025, 3)
        if HD: p.tube('galv', (a[0], y + h / 2, a[1]), (b[0], y + h / 2, b[1]), .018, 3)
        n = max(1, round(math.hypot(b[0] - a[0], b[1] - a[1]) / (1.0 if HD else 2.2)))
        for i in range(n + 1): p.tube('galv', (a[0] + (b[0] - a[0]) * i / n, y, a[1] + (b[1] - a[1]) * i / n), (a[0] + (b[0] - a[0]) * i / n, y + h, a[1] + (b[1] - a[1]) * i / n), .022, 3)


def tank(p, r, h, HD, mat='white', seg=20):
    p.lathe(mat, (0, 0, 0), [(0, r), (h, r)], seg)
    p.lathe(mat, (0, 0, 0), [(h, r), (h + r * .18, .12)], seg, cap='galv')
    p.lathe('galv', (0, 0, 0), [(h - .06, r + .05), (h + .05, r + .05)], seg, .5)
    ladder(p, 0, 0, 0, h + .2, r, .9, HD)


# ------------------------------------------------------------------------------------------------ gas: 2x1 combined cycle
def gas(HD):
    s = Site('GAS_PLANT')

    def hall(p):
        gable(p, 'clad', 'roof', 0, 3, 20, 7, 7.7, .8, 'x', band=(5.5, 1.0))
        p.box('trim', (0, 8.85, 3), (15, .55, .9), 'b', .8, f='louver', k='louver')          # ridge ventilator
        for x in (-7.5, -2.5, 2.5, 7.5): p.box('casing', (x, 8.15, 5.0), (1.0, .6, .9), 'b', .8, t='fan')
        roll_door(p, 8.0, 6.55, 'f'); roll_door(p, 10.05, 3.2, 'r', 2.8, 3.6); roll_door(p, -8.4, 6.55, 'f', 2.0, 2.6)
        for x in (-.8, 1.6): person_door(p, x, 6.55, 'f')
        person_door(p, -10.05, 1.2, 'l')
        for x in (-9.94, -3.3, 3.3, 9.94): p.box('trim', (x, 3.8, 6.56), (.12, 7.6, .12), 'bk', .6)      # downpipes
        if HD:
            for i in range(67):
                for z in (-.52, 6.52): p.box('clad', (-9.9 + i * .3, 6.95, z), (.1, 1.0, .06), 'b')
                for z in (-.52, 6.52): p.box('clad base', (-9.9 + i * .3, 2.75, z), (.1, 5.4, .06), 'b')
    s.add(hall)
    for x, y, z, f, w in [(8, 3.6, 6.8, 'f', .8), (10.3, 4.0, 3.2, 'r', .8), (-8.4, 3.0, 6.8, 'f', .7), (-.8, 1.4, 6.75, 'f', .4), (1.6, 1.4, 6.75, 'f', .4), (-10.3, 1.6, 1.2, 'l', .5)]: wall_lamp(None, s, x, y, z, w, f)

    def inlet(p):                                                              # filter house on legs, and its duct into the hall
        p.box('casing', (0, 5.0, 9.1), (5.2, 3.3, 2.0), '', 1, f='hoods', b='shade')
        p.box('casing', (0, 6.75, 9.1), (5.5, .2, 2.3), '', .7)
        p.poly([(-1.5, 3.7, 8.1), (-1.5, 6.3, 8.1), (-1.2, 5.0, 6.5), (-1.2, 2.6, 6.5)], 'casing'); p.poly([(1.5, 3.7, 8.1), (1.2, 2.6, 6.5), (1.2, 5.0, 6.5), (1.5, 6.3, 8.1)], 'casing')
        p.poly([(-1.5, 6.3, 8.1), (1.5, 6.3, 8.1), (1.2, 5.0, 6.5), (-1.2, 5.0, 6.5)], 'casing')
        for x in (-2.4, 0, 2.4):
            for z in (8.3, 9.9): p.box('galv', (x, 1.7, z), (.18, 3.4, .18), 'bt', .6)
        p.tube('galv', (-2.4, 0, 9.9), (0, 3.3, 9.9), .06, 4); p.tube('galv', (2.4, 0, 9.9), (0, 3.3, 9.9), .06, 4)
        p.box('grate', (0, 3.3, 10.35), (5.4, .06, .7), '', .8); rails(p, [(-2.7, 10.7), (2.7, 10.7)], 3.33, HD)
        if HD:
            for i in range(9): p.box('casing', (0, 3.7 + i * .33, 10.2), (5.0, .05, .3), '')
    s.add(inlet, [(-5, 0, 0), (5, 0, 0)])
    for x in (-5, 5): s.glows.append(((x, 3.2, 10.0), (1.4, .06, .14))); s.lamp(x, 3.0, 9.6, .8, 'down')

    def hrsg(p):                                                               # duct, heat-recovery boiler, drums, stack
        a, b = (1.2, 1.5, 3.1), (1.6, 3.1, 3.6)
        A = [(-a[0], a[2] - a[1], -.5), (a[0], a[2] - a[1], -.5), (a[0], a[2] + a[1], -.5), (-a[0], a[2] + a[1], -.5)]
        B = [(-b[0], b[2] - b[1], -3.3), (b[0], b[2] - b[1], -3.3), (b[0], b[2] + b[1], -3.3), (-b[0], b[2] + b[1], -3.3)]
        p.poly([A[3], A[2], B[2], B[3]], 'casing'); p.poly([A[2], A[1], B[1], B[2]], 'casing'); p.poly([A[0], A[3], B[3], B[0]], 'casing')
        p.box('casing', (0, 3.6, -7.5), (3.3, 6.6, 8.4), 'b')
        for z in [-3.35 - i * 1.18 for i in range(8)]:                          # buckstays
            for sx in (-1, 1): p.box('steel', (sx * 1.72, 3.6, z), (.16, 6.7, .16), 'b' + ('l' if sx > 0 else 'r'), .8)
        for y in (1.6, 3.4, 5.2):
            for sx in (-1, 1): p.box('steel', (sx * 1.7, y, -7.5), (.12, .16, 8.4), 'b' + ('l' if sx > 0 else 'r'), .8)
        for z, r in ((-5.0, .5), (-7.4, .42), (-9.6, .36)):                     # three steam drums, high to low pressure
            p.lathe('silver', (-1.5, 7.75, z), [(0, r * .5), (.14, r), (2.86, r), (3.0, r * .5)], 12, axis='x', cap='silver', bottom='silver')
            for x in (-1.0, 1.0): p.box('steel', (x, 7.1, z), (.2, .5, .5), 'b', .6)
            p.tube('silver', (.6, 7.75 + r, z), (.6, 9.0, z), .1, 6)
        p.box('grate', (0, 6.95, -7.5), (4.3, .08, 8.9), 'b', .8); rails(p, [(-2.15, -3.05), (-2.15, -11.9), (2.15, -11.9), (2.15, -3.05), (-2.15, -3.05)], 6.98, HD)
        p.path('silver', [(.6, 9.0, -9.6), (.6, 9.0, -5.0), (.6, 9.0, -1.4), (.6, 7.9, -1.0)], .13)
        for sx in (-1, 1):                                                      # breeching into the stack
            p.poly([(sx * 1.6, .6, -11.7), (sx * 1.6, 5.6, -11.7), (sx * .8, 5.0, -13.2), (sx * .8, 1.2, -13.2)][::-sx], 'casing')
        p.poly([(-1.6, 5.6, -11.7), (1.6, 5.6, -11.7), (.8, 5.0, -13.2), (-.8, 5.0, -13.2)], 'casing')
        # the stack: painted steel, darkened mouth, two galleries, a caged ladder
        seg = 28 if HD else 20
        p.lathe('concrete', (0, 0, -13.6), [(0, 1.75), (.35, 1.75)], seg, .8, cap='concrete')
        p.lathe('stack', (0, 0, -13.6), [(.35, 1.3), (6, 1.25), (12, 1.2), (16.3, 1.16)], seg)
        p.lathe('stack band', (0, 0, -13.6), [(16.3, 1.18), (18, 1.18)], seg); p.lathe('dark', (0, 0, -13.6), [(17.0, 1.04), (18, 1.04)], seg, .7, inward=True)
        p.lathe('stack band', (0, 0, -13.6), [(18, 1.18), (18, 1.04)], seg, .8, smooth=False); p.lathe('dark', (0, 0, -13.6), [(17.0, 1.04), (17.0, .02)], seg, .6, smooth=False)
        for y in (4.5, 8.5): p.lathe('steel', (0, 0, -13.6), [(y, 1.3), (y + .16, 1.3)], seg, .6)
        ring_platform(p, 0, -13.6, 12.4, 1.2, HD); ring_platform(p, 0, -13.6, 15.9, 1.17, HD, .5)
        ladder(p, 0, -13.6, .4, 16.4, 1.26, -2.2, HD)
        p.box('white', (.95, 13.0, -12.55), (.7, 1.1, .6), '', .9)              # emissions monitor shelter on the gallery
        # stair tower beside the boiler
        for z in (-9.3, -7.5):
            for x in (2.45, 3.5): p.box('galv', (x, 3.6, z), (.1, 7.2, .1), 'b', .5)
        for i in range(4):
            y0 = i * 1.74; z0, z1 = (-9.2, -7.6) if i % 2 else (-7.6, -9.2)
            p.poly([(2.5, y0, z0), (3.45, y0, z0), (3.45, y0 + 1.74, z1), (2.5, y0 + 1.74, z1)][::(-1 if z1 > z0 else 1)], 'grate', .8)
            p.poly([(2.5, y0 - .06, z0), (3.45, y0 - .06, z0), (3.45, y0 + 1.68, z1), (2.5, y0 + 1.68, z1)][::(1 if z1 > z0 else -1)], 'grate', .5)
    s.add(hrsg, [(-5, 0, 0), (5, 0, 0)])

    def rack(p):                                                                # pipe rack between the boilers and across to the cooling tower
        for z in (-3.4, -6.2, -9.0, -11.8):
            for x in (-.9, .9): p.box('steel', (x, 2.0, z), (.16, 4.0, .16), 'b', .6)
            for y in (2.6, 3.9): p.box('steel', (0, y, z), (2.2, .14, .14), '', .6)
        for x, r, m, y in ((-.7, .2, 'silver', 4.18), (-.2, .15, 'silver', 4.13), (.25, .12, 'pipe blue', 4.1), (.65, .2, 'silver', 4.18), (-.55, .16, 'pipe red', 2.84), (.1, .22, 'silver', 2.9), (.6, .12, 'silver', 2.8)):
            p.tube(m, (x, y, -.5), (x, y, -12.4), r, 7, .8)
        p.path('pipe blue', [(-10.0, 1.0, 1.6), (-12.2, 1.0, 1.6), (-12.2, 1.0, -3.6), (-13.6, 1.0, -3.6)], .42, 8, .8)
        p.path('pipe blue', [(-10.0, 1.0, .4), (-11.0, 1.0, .4), (-11.0, 1.0, -5.0), (-13.6, 1.0, -5.0)], .42, 8, .8)
    s.add(rack)

    def cell(p):                                                                # one cell of the mechanical-draft cooling tower
        p.box('clad base', (0, 2.3, 0), (4.2, 3.0, 2.9), 'bfk', 1, t='deck'); p.box('louver', (0, .6, 0), (4.1, .5, 2.9), 'btfk', 1)
        p.lathe('white', (0, 3.8, 0), [(0, 1.25), (.6, 1.05), (1.2, 1.12)], 16, .9); p.lathe('fan', (0, 3.8, 0), [(.7, 1.02), (.7, .05)], 16, 1, smooth=False)
        p.lathe('white', (0, 3.8, 0), [(.55, 1.0), (1.2, 1.09)], 16, .5, inward=True)
    zs = [-10.9 + i * 2.9 for i in range(5)]
    s.add(cell, [(-16, 0, z) for z in zs])
    s.add(lambda p: (p.box('concrete', (-16, .18, -5.1), (5.0, .36, 15.2), 'b'), p.box('clad base', (-16, 2.3, .75), (4.2, 3.0, .12), 'bk'), p.box('clad base', (-16, 2.3, -12.4), (4.2, 3.0, .12), 'bf'),
                     rails(p, [(-13.95, .75), (-13.95, -12.4)], 3.8, HD), rails(p, [(-18.05, .75), (-18.05, -12.4)], 3.8, HD)))

    s.add(lambda p: gsu(p, HD), [(13, 0, 1), (13, 0, 5)])
    s.add(lambda p: (p.box('concrete', (13, 2.1, 3), (4.0, 4.2, .3), 'b'), line_gantry(p, 16, .4, 5.6, 7, HD),
                     p.tube('silver', (10.0, 4.6, 1), (12.6, 4.6, 1), .16, 6), p.tube('silver', (10.0, 4.6, 5), (12.6, 4.6, 5), .16, 6)))
    s.add(lambda p: tank(p, 2.3, 3.4, HD), [(-14.6, 0, 8.6)])
    s.add(lambda p: tank(p, 1.5, 2.6, HD, 'tank buff', 16), [(-10.4, 0, 10.3), (-18.7, 0, 5.2)])

    def office(p):
        flat_hall(p, 'panel', (13.2, -7), (5.4, 3.4, 7.4), (1.5, .8), HD=HD); person_door(p, 10.45, -5, 'l')
        for x, z in ((12.2, -8.8), (14.2, -5.4)): p.box('casing', (x, 3.6, z), (1.2, .7, 1.2), 'b', .9, t='fan')
        flat_hall(p, 'clad', (9.6, -14.4), (3.6, 2.8, 4.4), None, HD=HD); roll_door(p, 9.6, -12.15, 'f', 2, 2.1)     # warehouse
    s.add(office); wall_lamp(None, s, 10.2, 1.5, -5, .5, 'l'); wall_lamp(None, s, 9.6, 2.5, -11.95, .6, 'f')
    s.add(lambda p: (p.box('white', (0, .55, 0), (1.1, 1.0, 2.6), 'b'), p.box('galv', (0, 1.1, .4), (.6, .12, 1.2), 'b', .7)), [(6.8, 0, 9.4), (8.6, 0, 9.4), (-9.4, 0, -9.0)])
    cars(s, [(11 + i * .75, -1.9, 0) for i in range(8) if i not in (3, 6)])
    fence(s, -20, 18.6, -17.6, 13.2, ('f', 9.0, 12.4), HD)
    poles(s, [(-19, 12.2), (-1.0, 12.4), (8.2, 12.4), (17.6, 12.2), (17.6, -3.0), (17.6, -12), (0, -15.6), (-9.0, -15.4), (-19.2, -14.6), (-10.4, -4.6)])
    s.beacons = [((x, 18.12, -13.6), .2) for x in (-5, 5)]
    s.pad = dict(rect=(-20.6, 19.2, -18.2, 13.8), r=3.0, soft=4.2,
                 roads=[([(10.7, 19.5), (10.7, 11.4)], 2.0), ([(-18.4, 11.4), (16.9, 11.4)], 1.7), ([(16.9, 11.4), (16.9, -16.2)], 1.5), ([(16.9, -16.4), (-12.4, -16.4)], 1.5), ([(-12.0, 11.4), (-12.0, -16.4)], 1.3), ([(8.2, -1.0), (16.9, -1.0)], 2.6)],
                 slabs=[(-10.6, 10.8, -1.2, 7.6), (-8, 8, 7.4, 10.8), (-8.4, 8.6, -15.6, -.6), (10.8, 16.8, -1, 7), (10, 16.4, -11.4, -2.8)],
                 stains=[(13, 1, 1.6), (13, 5, 1.6), (6.8, 9.4, 1.2), (-14.6, 8.6, 2.8)], bays=[(10.6 + i * .75, -1.35, -2.45) for i in range(9)])
    return s


# ------------------------------------------------------------------------------------------------ coal
def coal(HD):
    s = Site('COAL_PLANT')

    def boiler(p):
        lv = [(0, 4.4, 'clad base'), (4.4, 5.2, 'glass lit'), (5.2, 12.2, 'clad'), (12.2, 12.9, 'glass lit'), (12.9, 20.3, 'clad')]
        for a, b, m in lv: p.box(m, (-2, (a + b) / 2, -3), (9, b - a, 9), 'tb')
        p.box('roof', (-2, 20.1, -3), (8.8, .02, 8.8), 'bfkrl')
        for sx, sz, dx, dz in [(1, 0, .2, 9.1), (-1, 0, .2, 9.1), (0, 1, 9.1, .2), (0, -1, 9.1, .2)]: p.box('trim', (-2 + sx * 4.5, 20.3, -3 + sz * 4.5), (dx, .5, dz), 'b', .7)
        for x, z, w in ((-4.2, -5, 2), (.2, -5, 2), (-2, -1, 2.6)): p.box('casing', (x, 20.7, z), (w, 1.1, 1.8), 'b', .9, f='louver', k='louver', t='fan')
        for y in (8.6, 16.2):                                                    # vent louver runs and outside galleries
            p.box('louver', (-2, y, 1.53), (7.4, .8, .1), 'bk'); p.box('louver', (2.53, y, -3), (.1, .8, 7.4), 'bl'); p.box('louver', (-6.53, y, -3), (.1, .8, 7.4), 'br')
        for y in (12.1, 5.0):
            p.box('grate', (2.95, y, -3), (.8, .08, 9), 'b', .8); rails(p, [(3.33, 1.4), (3.33, -7.4)], y, HD)
        # coal bunker bay up the back, where the conveyor lands
        p.box('clad base', (-.4, 9.0, -8.2), (3.6, 18.0, 1.6), 'bf'); p.box('clad', (-.4, 17.4, -8.7), (4.4, 2.6, 2.8), 'f', 1, b='shade', t='roof')
        roll_door(p, -5.4, 1.55, 'f', 1.6, 2.8); person_door(p, 2.55, -5.5, 'r')
        if HD:
            for i in range(30):
                for z in (1.52, -7.52): p.box('clad', (-6.35 + i * .3, 12.7, z), (.1, 15, .06), 'b')
                for x in (2.52, -6.52): p.box('clad', (x, 12.7, -7.35 + i * .3), (.06, 15, .1), 'b')
    s.add(boiler); wall_lamp(None, s, 2.85, 1.7, -5.5, .5, 'r')
    s.glows += [((3.1, y - .1, z), (.12, .06, .3)) for y in (12.1, 5.0) for z in (-6, 0)]; [s.lamp(3.1, y - .2, z, .35, 'down') for y in (12.1, 5.0) for z in (-6, 0)]

    def hall(p):
        gable(p, 'clad', 'roof', 1, 5.2, 18, 7, 7.6, .7, 'x', band=(4.9, 1.0))
        p.box('trim', (1, 8.7, 5.2), (13.5, .5, .9), 'b', .8, f='louver', k='louver')
        roll_door(p, 7.6, 8.75, 'f'); roll_door(p, -6.2, 8.75, 'f', 2, 2.6); person_door(p, .8, 8.75, 'f'); roll_door(p, 10.05, 6.6, 'r', 2.4, 3.2)
        for x in (-7.94, -2, 4, 9.94): p.box('trim', (x, 3.7, 8.76), (.12, 7.4, .12), 'bk', .6)
        flat_hall(p, 'panel', (-10.8, 5.4), (4.6, 3.2, 6), (1.4, .8), HD=HD); person_door(p, -10.8, 8.45, 'f')           # control and office block
        p.box('casing', (-11, 3.4, 4.2), (1.3, .7, 1.3), 'b', .9, t='fan')
    s.add(hall)
    for x, y, z, f, w in [(7.6, 3.6, 9.0, 'f', .8), (-6.2, 3.0, 9.0, 'f', .7), (.8, 1.4, 8.95, 'f', .4), (10.3, 3.6, 6.6, 'r', .7), (-10.8, 1.5, 8.7, 'f', .5)]: wall_lamp(None, s, x, y, z, w, f)

    def precip(p):                                                               # precipitator: casing on legs over a row of ash hoppers
        p.box('casing', (0, 6.0, 0), (4.6, 4.0, 3.4), '', 1, b='shade'); p.box('grate', (0, 8.05, 0), (4.8, .08, 3.6), 'b', .8)
        for x in (-1.5, 0, 1.5):
            p.box('steel', (x, 8.45, 0), (.7, .7, 2.6), 'b', .8)
            for z in (-.85, .85):
                q = [(x - .72, 4.0, z + .8), (x + .72, 4.0, z + .8), (x + .72, 4.0, z - .8), (x - .72, 4.0, z - .8)]; t = (x, 2.3, z)
                for i in range(4): p.poly([q[i], (t[0], t[1], t[2]), q[(i + 1) % 4]], 'casing', .8)
        for x in (-2.2, 0, 2.2):
            for z in (-1.6, 1.6): p.box('steel', (x, 2, z), (.2, 4, .2), 'bt', .6)
        for x in (-2.35, -.8, .8, 2.35):
            for sz in (-1, 1): p.box('steel', (x, 6, sz * 1.74), (.16, 4.0, .1), 'b', .7)
        rails(p, [(-2.4, -1.8), (2.4, -1.8), (2.4, 1.8), (-2.4, 1.8), (-2.4, -1.8)], 8.1, HD)
    s.add(precip, [(-11, 0, -1.4), (-11, 0, -5.4)])

    def flue(p):
        p.path('casing', [(-6.4, 11.4, -3.4), (-8.9, 9.6, -3.4)], .9, 8, .9)                          # boiler outlet to the precipitators
        p.box('casing', (-8.7, 7.6, -3.4), (1.3, 3.6, 7.2), '', .9)
        p.box('casing', (-14.0, 6.6, -3.4), (1.5, 2.2, 7.4), '', .9); p.path('casing', [(-14.0, 6.6, -7), (-14.0, 6.6, -10.4)], .95, 8, .9)
        for z in (-1, -6.0): p.box('steel', (-14, 2.8, z), (.24, 5.5, .24), 'b', .6)
        # scrubber: absorber vessel, its outlet back to the chimney
        p.lathe('casing', (-7.6, 0, -12.6), [(0, 2.0), (6.5, 2.0), (7.6, 1.2), (9.6, 1.2)], 20, cap='casing')
        for y in (2.2, 4.4, 6.4): p.lathe('steel', (-7.6, 0, -12.6), [(y, 2.06), (y + .16, 2.06)], 20, .6)
        p.path('casing', [(-7.6, 9.1, -12.6), (-12.6, 9.1, -12.1)], .85, 8, .9); ring_platform(p, -7.6, -12.6, 6.7, 1.9, HD, .7)
        ladder(p, -7.6, -12.6, 0, 7.0, 2.03, .8, HD)
        # the chimney: tapered concrete, painted bands, three galleries
        seg = 32 if HD else 24; r = lambda y: 2.1 - .8 * y / 34
        p.lathe('concrete', (-14, 0, -12), [(0, 2.7), (.4, 2.7)], seg, .8, cap='concrete')
        p.lathe('tower', (-14, 0, -12), [(.4, r(.4)), (8, r(8)), (16, r(16)), (22, r(22))], seg, .8)
        for i in range(5): p.lathe('chim red' if i % 2 == 0 else 'chim white', (-14, 0, -12), [(22 + i * 2.2, r(22 + i * 2.2)), (24.2 + i * 2.2, r(24.2 + i * 2.2))], seg, .8)
        p.lathe('stack band', (-14, 0, -12), [(33, 1.36), (34, 1.36)], seg, .8); p.lathe('stack band', (-14, 0, -12), [(34, 1.36), (34, 1.1)], seg, .8, smooth=False)
        p.lathe('dark', (-14, 0, -12), [(32.6, 1.1), (34, 1.1)], seg, .5, inward=True); p.lathe('dark', (-14, 0, -12), [(32.6, 1.1), (32.6, .02)], seg, .5, smooth=False)
        for y in (15, 24, 32.2): ring_platform(p, -14, -12, y, r(y), HD, .55)
        ladder(p, -14, -12, .4, 32.4, 1.72, 2.3, HD)
    s.add(flue)

    def pile(p):                                                                 # the coal yard: a long pile with a rounded ridge
        n, m = (28, 10) if HD else (18, 7); X0, X1, Z0, Z1 = -9.5, 8.5, -24.2, -16.6; rnd = random.Random(8); jit = {}
        def H(i, j):
            u, w = i / n, j / m; e = max(0, min(1, min(u, 1 - u) * 5.2)); q = max(0, 1 - abs(w * 2 - 1) ** 1.35)
            return 3.4 * min(1, e) ** .8 * q * (1 + .09 * math.sin(u * 17) + .06 * jit.setdefault((i, j), rnd.uniform(-1, 1)))
        c = p.chart(X1 - X0, Z1 - Z0, .9); i0 = len(p.v)
        for j in range(m + 1):
            for i in range(n + 1): p.v.append((X0 + (X1 - X0) * i / n, H(i, j), Z0 + (Z1 - Z0) * j / m))
        for j in range(m):
            for i in range(n):
                q = [(i, j + 1), (i + 1, j + 1), (i + 1, j), (i, j)]
                p.f.append((tuple(i0 + b * (n + 1) + a for a, b in q), c, [((X1 - X0) * a / n, (Z1 - Z0) * (1 - b / m)) for a, b in q], 'coal', True))
        # stacker boom over the pile
        for sx in (-1, 1): p.tube('steel', (-3 + sx * .7, 0, -15.6), (-3, 5.4, -15.6), .12, 5)
        p.box('steel', (-3, 5.4, -18.0), (.7, .5, 7.4), '', .8); p.tube('steel', (-3, 7.0, -15.6), (-3, 5.7, -21), .06, 4); p.tube('steel', (-3, 5.4, -15.6), (-3, 7.0, -15.6), .09, 4)
    s.add(pile)

    def conveyor(p):                                                             # reclaim house, inclined gallery on trestles, transfer tower
        def gallery(a, b, w=1.15, h=1.15):
            d = _unit((b[0] - a[0], 0, b[2] - a[2])); n = (d[2] * w / 2, 0, -d[0] * w / 2)
            Q = lambda q, sx, up: (q[0] + sx * n[0], q[1] + up * h, q[2] + sx * n[2])
            p.poly([Q(a, -1, 1), Q(a, 1, 1), Q(b, 1, 1), Q(b, -1, 1)][::-1], 'roof'); p.poly([Q(a, 1, 0), Q(a, -1, 0), Q(b, -1, 0), Q(b, 1, 0)][::-1], 'shade', .6)
            for sx in (1, -1):
                for lo, hi, m in ((0, .45, 'clad base'), (.45, .68, 'glass lit'), (.68, 1, 'clad')):
                    p.poly([Q(a, sx, lo), Q(b, sx, lo), Q(b, sx, hi), Q(a, sx, hi)][::-sx], m)
        gallery((9.4, 1.0, -15.4), (8.6, 7.6, -10.2)); gallery((8.4, 7.2, -10.0), (.6, 17.0, -9.0))
        p.box('clad', (8.6, 4.6, -10.0), (2.4, 9.2, 2.6), 'b', 1, t='roof'); p.box('clad base', (9.4, 1.5, -15.9), (2.2, 3.0, 2.2), 'b', 1, t='roof')
        for x, y in ((6.2, 9.7), (3.6, 12.9)):
            z = -9.7 + (8.4 - x) * .12
            for sx in (-.5, .5): p.tube('steel', (x + sx * 1.5, 0, z + sx), (x + sx * .5, y, z + sx * .9), .11, 5)
            p.tube('steel', (x - .7, y * .5, z), (x + .7, y * .5, z), .07, 4); p.tube('steel', (x - .7, 0, z), (x + .5, y * .5, z), .05, 4)
    s.add(conveyor)

    def silo(p):
        p.lathe('concrete', (0, 0, 0), [(0, 1.45), (10.4, 1.45)], 20); p.lathe('concrete', (0, 0, 0), [(10.4, 1.45), (10.9, .5)], 20, cap='galv')
        p.lathe('trim', (0, 0, 0), [(10.2, 1.5), (10.45, 1.5)], 20, .5); ladder(p, 0, 0, 0, 10.6, 1.47, -.6, HD)
    s.add(silo, [(12.9, 0, -5.4), (12.9, 0, -8.7), (12.9, 0, -12.0)])
    s.add(lambda p: (p.box('clad', (12.9, 11.9, -8.7), (2.0, 1.5, 8.6), '', 1, t='roof', b='shade'), rails(p, [(14.3, -4.4), (14.3, -13)], 10.6, HD), p.tube('casing', (9.6, 9.0, -10), (12.9, 11.6, -10), .35, 6)))
    s.add(lambda p: gsu(p, HD), [(13, 0, 1), (13, 0, 5)])
    s.add(lambda p: (p.box('concrete', (13, 2.1, 3), (4.0, 4.2, .3), 'b'), line_gantry(p, 16, .4, 5.6, 7, HD)))
    s.add(lambda p: tank(p, 1.7, 3.0, HD), [(-17.2, 0, 1.6), (-17.2, 0, 6.0)])
    cars(s, [(-13.6 + i * .75, 10.6, 0) for i in range(7) if i != 4])
    fence(s, -20, 18.6, -25.6, 12.8, ('f', 2.6, 6.0), HD)
    poles(s, [(-19, 11.8), (-6, 11.8), (7.4, 11.8), (17.6, 11.8), (17.6, -2.4), (17.6, -14), (17.6, -24.4), (4, -15.0), (-11, -16.2), (10.6, -21), (-3, -25.0), (-19, -9), (-19, -24.4), (-17.6, -2.2), (5.6, -6.4)])
    s.beacons = [((-14 + 1.5 * math.cos(a), y, -12 + 1.5 * math.sin(a)), .2) for y in (34.1, 24.7) for a in (.6, 2.7, 4.8)]
    s.pad = dict(rect=(-20.6, 19.2, -26.2, 13.4), r=3.0, soft=4.2,
                 roads=[([(4.3, 19.5), (4.3, 10.9)], 2.0), ([(-18.4, 10.7), (16.9, 10.7)], 1.7), ([(16.9, 10.7), (16.9, -24.6)], 1.5), ([(-18.6, 10.7), (-18.6, -14.6)], 1.4), ([(-18.6, -14.9), (16.9, -14.9)], 1.4), ([(5.6, 1.2), (5.6, -14.9)], 1.3)],
                 slabs=[(-8.6, 10.6, 1, 9.2), (-7, 3.6, -9.6, 2), (-15, -8, -8, 1), (10.8, 16.8, -1, 7), (11, 15, -14, -3.6), (-16.4, -11.6, -14.4, -9.6), (-13.4, -8.2, 2.2, 8.8)],
                 stains=[(13, 1, 1.6), (13, 5, 1.6)], coal=(-10.6, 9.6, -25.2, -15.6), bays=[(-14 + i * .75, 10.0, 11.2) for i in range(8)])
    return s


# ------------------------------------------------------------------------------------------------ nuclear: two pressurized-water units
def nuclear(HD):
    s = Site('NUCLEAR_PLANT')
    H, lip, waist = 34, 34 * .072, 34 * .78

    # one hyperbola, as the real shells are: narrowest 78% of the way up and 7% wider at the mouth (Watts Bar, Paradise)
    def tr(y): return 9.6 * math.sqrt(1 + ((waist - y) / 20.05) ** 2)
    mouth = tr(H - .5)
    n, seg = (30, 72) if HD else (14, 44)

    def tower(p):
        P = [(lip + (H - .5 - lip) * i / n, tr(lip + (H - .5 - lip) * i / n)) for i in range(n + 1)]
        p.lathe('tower', (0, 0, 0), P, seg, .62)
        t = [(H - .5, mouth - .1), (H - .5, mouth + .35), (H, mouth + .35), (H, mouth - .55)]                    # a stiffening ring at the mouth, and the shell's thickness
        p.lathe('concrete', (0, 0, 0), t, seg, .7, smooth=False)
        p.lathe('tower in', (0, 0, 0), [(y, r - .55) for y, r in P[n // 3:]] + [(H, mouth - .55)], seg, .34, inward=True)
        p.lathe('dark', (0, 0, 0), [(P[n // 3][0], P[n // 3][1] - .55), (P[n // 3][0], .02)], seg, .2, smooth=False)
        p.lathe('shade', (0, 0, 0), [(0, tr(lip) - 1.5), (lip + .6, tr(lip) - 1.7)], 32, .4)                               # the fill behind the open inlet
        p.lathe('concrete', (0, 0, 0), [(lip - .3, tr(lip) + .28), (lip + .1, tr(lip) + .28)], seg, .6); p.lathe('concrete', (0, 0, 0), [(lip + .1, tr(lip) + .28), (lip + .1, tr(lip) - .1)], seg, .5, smooth=False)
        p.lathe('concrete', (0, 0, 0), [(0, 16.4), (.5, 16.4), (.5, 15.6)], seg, .6, smooth=False); p.lathe('basin', (0, 0, 0), [(.25, 15.6), (.25, 13.2)], seg, .4, smooth=False)
    s.add(tower, [(-17, 0, 0), (17, 0, 0)])
    m = 36 if HD else 24

    def vee(p):                                                                  # one V of the inlet columns; the ring is made of copies
        a = TAU / m; r0, r1 = 15.7, tr(lip) + .02
        for e in (-.5, .5): p.tube('concrete', (r0, .4, 0), (r1 * math.cos(a * e), lip - .1, r1 * math.sin(a * e)), .2, 5, .6)
    s.add(vee, [(x, 0, 0, TAU * j / m) for x in (-17, 17) for j in range(m)])
    # floodlights low round each tower
    for x in (-17, 17):
        for a in ([TAU * j / 10 for j in range(14)]):
            if 33 > x + 18.4 * math.cos(a) > -37: s.lamp(x + 18.3 * math.cos(a), .7, 18.3 * math.sin(a), 1.15, f'up{x}')
    s.add(lambda p: p.box('galv', (0, .3, 0), (.4, .6, .4), 'b', .5), [(x + 18.3 * math.cos(TAU * j / 14), 0, 18.3 * math.sin(TAU * j / 14)) for x in (-17, 17) for j in range(14)])

    def reactor(p):                                                              # containment: cylinder, ring beam, shallow dome
        g = 40 if HD else 28
        p.lathe('contain', (0, 0, 0), [(0, 6.7), (13.6, 6.7)], g, .9); p.lathe('concrete', (0, 0, 0), [(13.6, 6.7), (13.6, 7.0), (14.5, 7.0), (14.5, 6.6)], g, .8, smooth=False)
        p.lathe('white', (0, 0, 0), [(14.5 + 4.2 * math.sin(i * math.pi / 14), 6.6 * math.cos(i * math.pi / 14)) for i in range(7)] + [(18.7, .05)], g, .8)
        p.tube('galv', (0, 18.6, 0), (0, 20.2, 0), .07, 4)
        for a in (.7, 2.5, 4.4): p.box('concrete', (6.75 * math.cos(a), 6.8, -6.75 * math.sin(a)), (.5, 13.6, 1.3), 'b', .7, a)
        ladder(p, 0, 0, 0, 14.6, 6.72, -.4, HD)
    s.add(reactor, [(42, 0, -2), (42, 0, -19, math.pi)])                       # the second is turned about: its open side faces out

    def island(p):
        flat_hall(p, 'contain', (42.4, -10.5), (11, 9.2, 6.2), None, HD=HD); flat_hall(p, 'contain', (34.2, -10.5), (6, 6, 14), (3.6, .6), HD=HD)      # auxiliary and fuel buildings
        flat_hall(p, 'contain', (50.4, -10.5), (4.6, 5.2, 12), (2.9, .6), HD=HD)
        for x, z in ((40, -11.4), (43.2, -9.6), (45.6, -11.6)): p.box('casing', (x, 9.4, z), (1.5, 1.0, 1.5), 'b', .9, t='fan')
        p.lathe('concrete', (46.6, 9, -8.4), [(0, .45), (5.0, .4)], 12, .8, cap='dark')                                                      # plant vent
        gable(p, 'clad', 'roof', 40.5, 12, 11, 17, 7.6, .7, 'z', band=(4.9, 1.0))                                                       # turbine hall
        p.box('trim', (40.5, 8.7, 12), (.9, .5, 13), 'b', .8, r='louver', l='louver')
        roll_door(p, 46.05, 17.2, 'r', 2.6, 3.4); roll_door(p, 40.5, 20.55, 'f', 3, 3.6); person_door(p, 37, 20.55, 'f'); person_door(p, 34.95, 9, 'l')
        flat_hall(p, 'panel', (31.2, 15.6), (6, 3.6, 7), (1.6, .8), HD=HD); person_door(p, 31.2, 19.15, 'f')
        p.box('casing', (31, 3.8, 14.6), (1.5, .8, 1.5), 'b', .9, t='fan')
        for z in (5.6, 6.8): p.path('silver', [(42 + (z - 6.2), 6.4, 3.6 - 8 * 0), (42 + (z - 6.2), 6.4, 4.6)], .3, 8)
        p.path('pipe blue', [(33.4, .5, 6), (33.4, .5, 2.6), (30.4, .5, 2.6)], .42, 8, .7)
    s.add(island)
    for x, y, z, f, w in [(46.3, 3.8, 17.2, 'r', .8), (40.5, 4.0, 20.8, 'f', .9), (37, 1.5, 20.75, 'f', .4), (34.7, 1.5, 9, 'l', .5), (31.2, 1.5, 19.35, 'f', .5)]: wall_lamp(None, s, x, y, z, w, f)
    s.add(lambda p: tank(p, 2.0, 3.6, HD), [(31.6, 0, -21.4), (36.6, 0, -24.0)])
    s.add(lambda p: gsu(p, HD), [(50.6, 0, 9), (50.6, 0, 15)])
    s.add(lambda p: (p.box('concrete', (50.6, 2.1, 12), (4.0, 4.2, .3), 'b'), line_gantry(p, 55, 9.2, 14.8, 6.5, HD)))
    cars(s, [(27.4 + i * .8, 22.6, 0) for i in range(9) if i not in (2, 6)])
    fence(s, 24.6, 58.4, -28, 24.4, ('f', 47, 50.4), HD, 2.6)
    poles(s, [(27, 21.4), (36.6, 23.2), (46, 23.2), (57.2, 23.2), (57.2, 4), (57.2, -8), (57.2, -20), (46, -26.8), (30, -26.4), (28.6, -4.6), (47.6, 4.4), (35.2, 3.6)], 4.8, 1.25)
    poles(s, [(0, 20), (-16, 21), (-32, 14), (0, -20), (-16, -21), (-32, -14), (18, 21), (18, -21)], 4.8, 1.0)
    s.beacons = [((x + (mouth + .1) * math.cos(a), H + .15, (mouth + .1) * math.sin(a)), .22) for x in (-17, 17) for a in (0, 2.1, 4.2)]
    s.pad = dict(rect=(-37, 59.4, -29, 25.4), r=7.0, soft=5.0, k=.45,
                 roads=[([(48.7, 31), (48.7, 21.8)], 2.2), ([(-34.6, 21.8), (56.4, 21.8)], 1.8), ([(56.4, 21.8), (56.4, -25.4)], 1.6), ([(-34.6, 21.8), (-34.6, -22)], 1.6), ([(-34.6, -22), (24.6, -22), (24.6, -25.4), (56.4, -25.4)], 1.6), ([(26.6, 21.8), (26.6, -24)], 1.6)],
                 slabs=[(34, 48.4, 2, 21), (30.4, 53, -26.6, 5), (48.6, 56.4, 6.6, 17.4), (27.8, 34.4, 11.6, 19.6)], rounds=[(-17, 0, 17.6), (17, 0, 17.6)],
                 stains=[(50.6, 9, 1.8), (50.6, 15, 1.8)], bays=[(27 + i * .8, 22.4, 23.5) for i in range(10)])
    return s


# ------------------------------------------------------------------------------------------------ a utility substation
def substation(HD):
    s = Site('GRID_SUBSTATION')
    for x in (-9.5, 9.5): s.add(lambda p, x=x: line_gantry(p, x, -3.4, 3.4, 7, HD, 3, .9))
    s.add(lambda p: (gantry_col(p, 0, -3.4, 6.4, HD), gantry_col(p, 0, 3.4, 6.4, HD), lattice(p, (0, 6.4, -3.4), (0, 6.4, 3.4), .36, .36, HD), [p.tube('ceramic', (0, 6.2, z), (0, 5.3, z), .07, 5) for z in (-2.2, 0, 2.2)]))

    def post(p): p.box('concrete', (0, .1, 0), (.5, .2, .5), 'b', .5); p.tube('galv', (0, 0, 0), (0, 3.4, 0), .09, 4); p.lathe('ceramic', (0, 3.4, 0), [(0, .15), (.5, .1), (1.0, .13), (1.5, .09)], 6, .8)
    s.add(post, [(x, 0, z) for x in (-7.2, -2.4, 2.2, 7.0) for z in (-2.2, 0, 2.2)])
    s.add(lambda p: [p.tube('silver', (-9.4, 4.98, z), (9.4, 4.98, z), .1, 6, .8) for z in (-2.2, 0, 2.2)])

    def breaker(p):                                                              # dead-tank breaker: a tank on a stand, two bushings leaning out
        p.box('concrete', (0, .1, 0), (1.9, .2, 1.1), 'b', .6)
        for x in (-.55, .55): p.box('galv', (x, .6, 0), (.12, .9, .7), 'bt', .6)
        p.lathe('tank grey', (-.85, 1.35, 0), [(0, .3), (.1, .4), (1.6, .4), (1.7, .3)], 10, axis='x', cap='tank grey', bottom='tank grey')
        for sx in (-1, 1): p.tube('ceramic', (sx * .45, 1.7, 0), (sx * .85, 3.5, 0), .13, 6, .8); p.tube('silver', (sx * .85, 3.5, 0), (sx * 1.0, 4.9, 0), .04, 3)
        p.box('tank grey', (0, 1.0, .62), (.6, .9, .3), 'b', .8)
    s.add(breaker, [(x, 0, z) for x in (-4.8, 4.7) for z in (-2.2, 0, 2.2)])

    def switch(p):                                                               # disconnect switch on a frame
        for z in (-.8, .8): p.tube('galv', (0, 0, z), (0, 2.6, z), .08, 4)
        p.box('galv', (0, 2.6, 0), (.2, .14, 5.6), 'b', .6)
        for z in (-2.2, 0, 2.2):
            for x in (-.0,): p.tube('ceramic', (x, 2.6, z), (x, 3.8, z), .11, 5, .8)
            p.tube('silver', (-.7, 3.85, z), (.7, 3.85, z), .05, 4)
    s.add(switch, [(-7.9, 0, 0), (-1.2, 0, 0), (1.2, 0, 0), (7.9, 0, 0)])

    def xfmr(p):
        p.box('concrete', (0, .15, 0), (5.4, .3, 4.0), 'b'); p.box('tank grey', (0, 1.75, 0), (3.6, 2.6, 1.7), 'b')
        for sz in (-1, 1):
            k = 8 if HD else 1
            for i in range(k): p.box('radiator', ((i - (k - 1) / 2) * .4, 1.65, sz * 1.25), (.12 if HD else 3.2, 2.2, .6), 'b')
        p.lathe('tank grey', (-1.5, 3.6, -.5), [(0, .36), (2.6, .36)], 10, axis='x', cap='tank grey', bottom='tank grey')
        for x in (-1.1, 0, 1.1): p.lathe('ceramic', (x, 3.05, .35), [(0, .2), (.3, .12), (1.8, .08)], 6, .8, cap='ceramic')
    s.add(xfmr, [(1.6, 0, -5.9), (-5.0, 0, -5.9)])
    s.add(lambda p: (flat_hall(p, 'panel', (-6.6, 6.0), (6.4, 2.7, 2.6), (1.35, .45), HD=HD), person_door(p, -4.4, 4.68, 'k'), p.box('casing', (-8.0, 2.8, 6), (.9, .5, .9), 'b', .9, t='fan'),
                     [p.box('tank grey', (3 + i * 1.15, .8, 6.0), (.9, 1.4, .9), 'b', .9) for i in range(5)]))
    wall_lamp(None, s, -4.4, 1.5, 4.5, .5, 'k')
    fence(s, -11, 11, -8.6, 8, ('f', -1.4, 1.6), HD, 1.8)
    poles(s, [(-10.3, -7.8), (10.3, -7.8), (10.3, 7.2), (-10.3, 7.2), (-1.7, -7.6)], 4.4, .85)
    poles(s, [(-6.1, -1.1), (-6.1, 3.8), (3.0, 1.1), (6.1, 3.8), (6.1, -3.9)], 4.4, .6)          # in the bay, between the phases
    s.beacons = []
    s.pad = dict(rect=(-11.6, 11.6, -9.2, 8.6), r=1.2, soft=3.2, crushed=True, k=1.25,
                 roads=[([(0.1, 13), (0.1, 5.6)], 1.7), ([(0.1, 4.3), (10, 4.3)], 1.2)], slabs=[], stains=[(1.6, -5.9, 1.8), (-5, -5.9, 1.8)])
    return s


# ------------------------------------------------------------------------------------------------ solar and wind ground
SOLAR = dict(rowW=2.6, rowL=32, pitch=6.5, tilt=28, axis=1.35)
# the array as the map sets it down (src/scenes/across-plants.js solarLayout): 2 x 2 blocks of 8 rows at .62 scale
ARRAY = dict(scale=.62, blocks=(2, 2), per=8, road=5)


def solar_layout():
    """(row places, skid places, half width, half length) in map units"""
    k, (bx, bz), n, road = ARRAY['scale'], ARRAY['blocks'], ARRAY['per'], ARRAY['road']; pitch, L = SOLAR['pitch'] * k, SOLAR['rowL'] * k
    W, D = bx * n * pitch + (bx - 1) * road, bz * L + (bz - 1) * road; rows, skids = [], []
    for i in range(bx):
        for j in range(bz):
            x0, zc = -W / 2 + i * (n * pitch + road), -D / 2 + j * (L + road) + L / 2
            rows += [(x0 + (m + .5) * pitch, zc) for m in range(n)]; skids.append((x0 + n * pitch / 2, zc - L / 2 - road / 2))
    return rows, skids, W / 2, D / 2


def solar_row(HD):
    """one tracker row; the ground under it, with every row's shadow, is the array's own (solar_pad)"""
    s = Site('SOLAR_ROW'); S = SOLAR; t = math.radians(S['tilt']); W, L, A = S['rowW'], S['rowL'], S['axis']
    R = lambda x, y, z: (x * math.cos(t) - y * math.sin(t), A + x * math.sin(t) + y * math.cos(t), z)

    def row(p):
        n = 4                                                                    # tables of modules with a gap at each bearing
        for i in range(n):
            z0, z1 = -L / 2 + L * i / n + (.08 if i else 0), -L / 2 + L * (i + 1) / n - (.08 if i < n - 1 else 0)
            p.poly([R(-W / 2, .12, z1), R(W / 2, .12, z1), R(W / 2, .12, z0), R(-W / 2, .12, z0)], 'pv')
            p.poly([R(-W / 2, .05, z0), R(W / 2, .05, z0), R(W / 2, .05, z1), R(-W / 2, .05, z1)], 'shade', .3)
        for sx in (-1, 1):
            q = [R(sx * W / 2, .05, -L / 2), R(sx * W / 2, .12, -L / 2), R(sx * W / 2, .12, L / 2), R(sx * W / 2, .05, L / 2)]
            p.poly(q if sx > 0 else q[::-1], 'silver', .5)
        p.tube('steel', (0, A, -L / 2), (0, A, L / 2), .08, 4)
        for i in range(9 if HD else 5): z = -L / 2 + L * i / (8 if HD else 4); p.box('steel', (0, A / 2, z), (.12, A, .12), 'bt', .5)
    s.add(row); s.beacons = []; s.pad = None
    return s


def solar_skid(HD):
    """one block's power station: two inverters and a transformer on a slab, and a work light"""
    s = Site('SOLAR_SKID')

    def skid(p):
        p.box('concrete', (0, .12, 0), (5.6, .24, 2.9), 'b')
        for x in (-1.75, -.3):
            p.box('white', (x, 1.0, 0), (1.2, 1.5, 1.7), 'b', 1.2, f='louver', k='louver'); p.box('trim', (x, 1.79, 0), (1.3, .08, 1.8), 'b', .9)
        p.box('tank grey', (1.55, .95, 0), (1.2, 1.4, 1.2), 'b', 1.2)
        for z in (-.82, .82): p.box('radiator', (1.55, .9, z), (1.1, 1.1, .32), 'b', 1.2)
        p.tube('galv', (.45, 0, 1.2), (.45, 2.5, 1.2), .05, 4)
    s.add(skid); s.glows.append(((.45, 2.5, 1.3), (.3, .07, .22))); s.lamp(.45, 2.42, 1.35, .3)
    s.beacons = []; s.pad = None
    return s


def solar_pad(HD):
    """the array's ground, in map units: dry graded earth, gravel roads, the rows' shadows and the four work lights"""
    s = Site('SOLAR_PAD'); rows, skids, W, D = solar_layout(); k = ARRAY['scale']; m = 3.6
    s.shade = [('SOLAR_ROW', [(x, z, k) for x, z in rows]), ('SOLAR_SKID', [(x, z, k) for x, z in skids])]
    for x, z in skids: s.lamp(x + .45 * k, 2.42 * k, z + 1.35 * k, .3)
    s.beacons = []
    e = 2.4; s.pad = dict(rect=(-W - m, W + m, -D - m, D + m), r=2.4, soft=4.0, k=.5, earth=True,
                          roads=[([(-W - e, -D - 2.5), (W + e, -D - 2.5)], 2.3), ([(-W - e, D + 2.2), (W + e, D + 2.2)], 1.9), ([(-W - e, -D - 2.5), (-W - e, D + 2.2)], 1.9), ([(W + e, -D - 2.5), (W + e, D + 2.2)], 1.9),
                                 ([(0, -D - 2.5), (0, D + 2.2)], 2.6), ([(-W - e, 0), (W + e, 0)], 2.6), ([(W * .5, -D - 2.5), (W * .5, -D - 12)], 2.0)],
                          slabs=[(x - 2.3, x + 2.3, z - 1.3, z + 1.3) for x, z in skids], stains=[])
    return s


def wind_pad(HD):
    """crane pad and access track at a turbine's foot: moonlit gravel, with one small lamp at the tower door"""
    s = Site('WIND_PAD')
    s.add(lambda p: (p.lathe('concrete', (0, 0, 0), [(0, 1.5), (.16, 1.4), (.22, .3)], 16, 1.2)))
    s.lamp(.5, 1.4, .9, .05)
    s.beacons = []; s.pad = dict(rect=(-3.4, 3.4, -3.0, 3.6), r=2.2, soft=2.6, rings=2, roads=[([(1.2, 8), (1.2, 1.0)], 1.0)], slabs=[], stains=[])
    return s


ASSETS = [gas, coal, nuclear, substation, solar_row, solar_skid, solar_pad, wind_pad]


# ------------------------------------------------------------------------------------------------ the pads
def pad_outline(pad, seg=56, wobble=1.0, seed=3):
    """points round a rounded rectangle, and outward normals"""
    x0, x1, z0, z1 = pad['rect']; r = pad['r']; pts = []
    per = []
    for cx, cz, a0 in ((x1 - r, z1 - r, 0), (x0 + r, z1 - r, 90), (x0 + r, z0 + r, 180), (x1 - r, z0 + r, 270)):
        for i in range(7): a = math.radians(a0 + 15 * i); per.append(((cx + r * math.cos(a), cz + r * math.sin(a)), (math.cos(a), math.sin(a))))
    # resample evenly
    L = [0]
    for (p, n), (q, m) in zip(per, per[1:] + per[:1]): L.append(L[-1] + math.hypot(q[0] - p[0], q[1] - p[1]))
    for k in range(seg):
        d = L[-1] * k / seg; i = max(j for j in range(len(per)) if L[j] <= d); u = (d - L[i]) / max(1e-6, L[i + 1] - L[i]); (p, n), (q, m) = per[i], per[(i + 1) % len(per)]
        pts.append(((p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u), _unit((n[0] + (m[0] - n[0]) * u, n[1] + (m[1] - n[1]) * u, 0))[:2]))
    return pts


def pad_mesh(pad, seed=3):
    """verts, faces, uv in map units, fade 1 to 0: the graded ground thins out over its last kilometres, unevenly"""
    rnd = random.Random(seed); seg = 40 if pad.get('rings') else 56; out = pad_outline(pad, seg); soft = pad['soft']
    ph = [rnd.uniform(0, TAU) for _ in range(3)]
    wob = [1 + .28 * math.sin(5 * TAU * k / seg + ph[0]) + .2 * math.sin(9 * TAU * k / seg + ph[1]) + .12 * math.sin(14 * TAU * k / seg + ph[2]) for k in range(seg)]
    rings = [(0, 1), (.3, .82), (.62, .38), (1, 0)]
    v, fade = [], []
    for t, a in rings:
        for k, ((x, z), (nx, nz)) in enumerate(out): e = soft * t * wob[k]; v.append((x + nx * e, .02, z + nz * e)); fade.append(a)
    f = [tuple(range(seg))[::-1]]
    for r in range(len(rings) - 1):
        for k in range(seg): n = (k + 1) % seg; f.append((r * seg + n, (r + 1) * seg + n, (r + 1) * seg + k, r * seg + k))
    return v, f, fade


def pad_plan(pad, px=24, seed=5):
    """the pad's own colour as a picture: gravel, slabs, asphalt with worn edges, stains, tyre tracks (linear RGB)"""
    x0, x1, z0, z1 = pad['rect']; m = pad['soft'] * 1.7; x0 -= m; x1 += m; z0 -= m; z1 += m
    W, H = int((x1 - x0) * px), int((z1 - z0) * px); rng = np.random.default_rng(seed)
    X, Z = np.meshgrid(x0 + (np.arange(W) + .5) / px, z0 + (np.arange(H) + .5) / px)

    def noise(s, o=4):
        n = np.zeros((H, W)); a = 1; t = 0
        for i in range(o):
            c = max(.12, s / 2 ** i); gw, gh = int((x1 - x0) / c) + 3, int((z1 - z0) / c) + 3; g = rng.random((gh, gw))
            u, w = (X - x0) / c, (Z - z0) / c; iu, iw = u.astype(int), w.astype(int); fu, fw = u - iu, w - iw; fu = fu * fu * (3 - 2 * fu); fw = fw * fw * (3 - 2 * fw)
            n += a * ((g[iw, iu] * (1 - fu) + g[iw, iu + 1] * fu) * (1 - fw) + (g[iw + 1, iu] * (1 - fu) + g[iw + 1, iu + 1] * fu) * fw); t += a; a *= .55
        return n / t

    def rect(a, b, c, d, r=0): qx = np.maximum(a - X, X - b); qz = np.maximum(c - Z, Z - d); return np.maximum(qx, qz)
    def line(p, q, w):
        dx, dz = q[0] - p[0], q[1] - p[1]; u = np.clip(((X - p[0]) * dx + (Z - p[1]) * dz) / (dx * dx + dz * dz), 0, 1)
        return np.hypot(X - p[0] - u * dx, Z - p[1] - u * dz) - w / 2
    cov = lambda d, s=.06: np.clip(.5 - d / (2 * s), 0, 1)[..., None]
    c3 = lambda *c: np.array(c)
    n1, n2, n3 = noise(5), noise(1.2), noise(.35, 2)
    grav = c3(.27, .255, .235) if not pad.get('crushed') else c3(.30, .295, .285)
    img = grav * (.72 + .5 * n1[..., None]) * (.86 + .28 * n3[..., None])
    a, b, c, d = pad['rect']; r = pad['r']
    out = np.hypot(np.maximum(np.maximum(a + r - X, X - b + r), 0), np.maximum(np.maximum(c + r - Z, Z - d + r), 0)) - r
    dirt = c3(.115, .098, .062) * (.6 + .8 * n1[..., None]) * (.85 + .3 * n3[..., None])
    img = img * (1 - cov(-(out - .1 + 1.6 * (n1 - .5)), .9)) + dirt * cov(-(out - .1 + 1.6 * (n1 - .5)), .9)
    if pad.get('earth'):                                                         # dry grass and graded earth, mown in lanes along the rows
        k = cov(rect(a + 1, b - 1, c + 1, d - 1) + 1.2 * (n1 - .5), .8)
        img = img * (1 - k) + (c3(.29, .255, .19) * (.62 + .76 * n1[..., None]) * (.8 + .4 * n3[..., None]) + c3(-.03, .012, -.012) * np.clip(2 * n2 - .8, 0, 1)[..., None]) * k
    if 'coal' in pad: k = cov(rect(*pad['coal']) + 1.6 * (n1 - .5), 1.0); img = img * (1 - k * .82) + c3(.02, .02, .02) * k * .82
    for x, z, rr in pad.get('rounds', []): k = cov(np.hypot(X - x, Z - z) - rr); img = img * (1 - k) + c3(.33, .325, .31) * (.8 + .3 * n2[..., None]) * k
    for q in pad['slabs']:
        k = cov(rect(*q)); j = np.minimum(np.abs(((X - q[0]) / 2.2 + .5) % 1 - .5), np.abs(((Z - q[2]) / 2.2 + .5) % 1 - .5)) * 2.2
        img = img * (1 - k) + c3(.36, .355, .34) * (.78 + .34 * n2[..., None]) * (1 - .3 * cov(j - .03, .03)) * k
    for pts, w in pad['roads']:
        d = np.min([line(p, q, w) for p, q in zip(pts, pts[1:])], 0); k = cov(d); e = cov(np.abs(d + .06) - .05, .03)
        if pad.get('earth'):                                                     # gravel, worn pale in two wheel tracks
            u = np.min([line(p, q, 0) for p, q in zip(pts, pts[1:])], 0); rut = cov(np.abs(u - .42) - .16, .12)
            img = img * (1 - k) + c3(.33, .315, .285) * (.62 + .5 * n2[..., None]) * (.75 + .5 * n3[..., None]) * (1 + .28 * rut) * k; continue
        img = img * (1 - k) + c3(.105, .105, .108) * (.8 + .4 * n2[..., None]) * k
        img = img * (1 - .55 * e) + c3(.42, .4, .34) * .55 * e
        if w > 1.55 and not pad.get('crushed'):
            u = np.min([line(p, q, 0) for p, q in zip(pts, pts[1:])], 0); dash = ((X + Z) % 1.6 < .9)[..., None] * cov(u - .035, .03); img = img * (1 - .5 * dash) + c3(.5, .42, .16) * .5 * dash
    for x, za, zb in pad.get('bays', []): k = cov(rect(x - .03, x + .03, za, zb), .03); img = img * (1 - .6 * k) + c3(.55, .55, .52) * .6 * k
    for x, z, rr in pad['stains']: k = cov(np.hypot(X - x, Z - z) - rr * (.7 + .8 * n2), .5); img = img * (1 - .4 * k)
    return np.clip(img, 0, 1).astype(np.float32), (x0, x1, z0, z1)


# ------------------------------------------------------------------------------------------------ packing
def pack(rects, W, H, gap=2):
    """skyline packing of [(w, h)] in pixels; None when they do not fit, else [(x, y, turned)]"""
    order = sorted(range(len(rects)), key=lambda i: -max(rects[i])); sky = [[0, 0, W]]; out = [None] * len(rects)
    for i in order:
        w0, h0 = rects[i]; best = None
        for turned in (False, True):
            w, h = (h0, w0) if turned else (w0, h0); w += gap; h += gap
            for k, (x, y, sw) in enumerate(sky):
                if x + w > W: break
                top, left, j = 0, w, k
                while left > 0: top = max(top, sky[j][1]); left -= sky[j][2]; j += 1
                if top + h <= H and (best is None or (top + h, x) < best[0]): best = ((top + h, x), k, x, top, w, h, turned)
        if best is None: return None
        _, k, x, y, w, h, turned = best; out[i] = (x + gap // 2, y + gap // 2, turned)
        new = [[x, y + h, w]]; end = x + w; j = k
        while j < len(sky) and sky[j][0] + sky[j][2] <= end: j += 1
        if j < len(sky) and sky[j][0] < end: sky[j] = [end, sky[j][1], sky[j][0] + sky[j][2] - end]
        sky[k:j] = new
        m = 0
        while m + 1 < len(sky):
            if sky[m][1] == sky[m + 1][1]: sky[m][2] += sky[m + 1][2]; sky.pop(m + 1)
            else: m += 1
    return out
