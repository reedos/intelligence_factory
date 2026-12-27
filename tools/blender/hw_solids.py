"""Solids for the parts kits, in numpy: bevelled plates with holes, boxes, turned parts, tubes, ribbons, screws, with their own normals, and
the checks that go with them. Taken from tools/blender/rubin-tray-kit.py (12/26/2026), which keeps its own copy, for gb-tray-kit.py.
Use: import hw_solids as hw; hw.CFG['hd'] = True for the detailed build; hw.at(group, part) before each part. Groups are free words here, so
several trays can be drawn in one run. Units are tray units of 10 cm, y up; mesh() writes metres, Z up, for the glTF exporter."""
import math
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt

pi, sin, cos = math.pi, math.sin, math.cos
CFG = {'hd': False, 'shift': None}                 # shift: moves what is drawn (a front along its tray) after it is worked out
pick = lambda web, hd: hd if CFG['hd'] else web
GASK, FITB, SCB, SCS = 'Tray gasket black', 'Tray fitting black', 'Tray screw black', 'Tray screw steel'
STORE, PARTS, SOLIDS, FAIL = {}, {}, [], []      # (group, material) -> triangle corners and normals; parts; solids for the checks; what is wrong
CTX = {'group': '', 'part': ''}


def at(group, part):
    CTX.update(group=group, part=part)


def corner_normals(V, F, sharp=50.0, weight=None):
    """A normal per triangle corner: the area-weighted mean of the faces round its vertex that turn less than `sharp`
    from its own, so a broad face stays flat and its bevel rolls between the two faces it joins (weight: a face's extra say)"""
    n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]])
    area = np.linalg.norm(n, axis=1)
    pull = area if weight is None else area * weight
    u = n / np.maximum(area, 1e-20)[:, None]
    _, inv = np.unique(np.round(V / 1e-6).astype(np.int64), axis=0, return_inverse=True)
    c = inv.ravel()[F].ravel()                                    # welded vertex of each corner
    f = np.repeat(np.arange(len(F)), 3)
    order = np.argsort(c, kind='stable')
    cs = c[order]
    start = np.flatnonzero(np.r_[True, cs[1:] != cs[:-1]])
    count = np.diff(np.r_[start, len(cs)])
    k = np.repeat(count, count)                                   # for each corner, the corners it shares its vertex with
    a = np.repeat(np.arange(len(cs)), k)
    b = np.arange(len(a)) - np.repeat(np.r_[0, np.cumsum(k)[:-1]], k) + np.repeat(np.repeat(start, count), k)
    fa, fb = f[order[a]], f[order[b]]
    w = np.where((u[fa] * u[fb]).sum(1) > cos(math.radians(sharp)), pull[fb], 0.0)
    out = np.zeros((len(cs), 3))
    np.add.at(out, order[a], u[fb] * w[:, None])
    return (out / np.maximum(np.linalg.norm(out, axis=1), 1e-20)[:, None]).reshape(-1, 3, 3)


def check(V, F):
    _, inv = np.unique(np.round(V / 1e-6).astype(np.int64), axis=0, return_inverse=True)
    t = inv.ravel()[F]
    t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
    e = np.concatenate([t[:, [0, 1]], t[:, [1, 2]], t[:, [2, 0]]])
    a, b = e.min(1) * (1 << 32) + e.max(1), np.where(e[:, 0] < e[:, 1], 1, -1)
    q, i = np.unique(a, return_inverse=True)
    return not np.bincount(i, weights=b).any()


def solid(V, F, mat, closed=True, weight=None):
    """Keep a solid: wound outward by its volume, tested closed, drawn with its own normals."""
    V, F = np.asarray(V, float), np.asarray(F, int)
    if closed:
        vol = np.einsum('ij,ij->i', V[F[:, 0]], np.cross(V[F[:, 1]], V[F[:, 2]])).sum()
        if vol < 0:
            F = F[:, ::-1]
        if not check(V, F):
            FAIL.append(f'open solid: {CTX["group"]} / {CTX["part"]} / {mat}')
    keep = np.linalg.norm(np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]), axis=1) > 1e-12
    F = F[keep]
    put(V[F], corner_normals(V, F, weight=None if weight is None else weight[keep]), mat)


def put(P, N, mat):
    if CFG['shift']:
        P = P + np.array(CFG['shift'])
    SOLIDS.append((CTX['group'], CTX['part'], mat, P))
    s = STORE.setdefault((CTX['group'], mat), [[], []])
    s[0].append(P); s[1].append(N)
    lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
    p = PARTS.setdefault((CTX['group'], CTX['part']), {'group': CTX['group'], 'lo': lo, 'hi': hi, 'triangles': 0, 'materials': set()})
    p['lo'], p['hi'] = np.minimum(p['lo'], lo), np.maximum(p['hi'], hi)
    p['triangles'] += len(P); p['materials'].add(mat)


def ccw(L):
    L = np.asarray(L, float)
    x, y = L[:, 0], L[:, 1]
    return L if (x * np.roll(y, -1) - np.roll(x, -1) * y).sum() > 0 else L[::-1]


def inset(L, d):
    """move a loop to its left by d (into the material: outlines run counterclockwise, holes clockwise)"""
    if not d:
        return L
    a, b = L - np.roll(L, 1, 0), np.roll(L, -1, 0) - L
    a, b = (q / np.maximum(np.linalg.norm(q, axis=1), 1e-12)[:, None] for q in (a, b))
    na, nb = np.c_[-a[:, 1], a[:, 0]], np.c_[-b[:, 1], b[:, 0]]
    m = na + nb
    m /= np.maximum((m * na).sum(1), .35)[:, None]
    return L + m * d


def cap(P, sizes):
    """triangles over an outline and its holes (a constrained Delaunay fill, so no vertex of a rim is left out)"""
    edges, k = [], 0
    for s in sizes:
        edges += [(k + q, k + (q + 1) % s) for q in range(s)]; k += s
    v, _, f, orig, _, _ = delaunay_2d_cdt([Vector(q) for q in P], edges, [], 0, 1e-7)
    if len(v) != len(P):
        FAIL.append(f'crossed outline: {CTX["group"]} / {CTX["part"]}')
        return np.zeros((0, 3), int)
    back = np.array([q[0] for q in orig])
    T = back[np.array(f, int)]
    c, a, b = P[T].mean(1) + (0, 1.7e-8), P, P[[e[1] for e in edges]]
    hit = ((a[None, :, 1] > c[:, None, 1]) != (b[None, :, 1] > c[:, None, 1])) & (c[:, None, 0] < (b[None, :, 0] - a[None, :, 0]) * (c[:, None, 1] - a[None, :, 1]) / np.where(b[None, :, 1] == a[None, :, 1], 1, b[None, :, 1] - a[None, :, 1]) + a[None, :, 0])
    T = T[hit.sum(1) % 2 == 1]
    q = P[T]
    area = (q[:, 1, 0] - q[:, 0, 0]) * (q[:, 2, 1] - q[:, 0, 1]) - (q[:, 1, 1] - q[:, 0, 1]) * (q[:, 2, 0] - q[:, 0, 0])
    return np.where((area > 0)[:, None], T, T[:, ::-1])


def tidy(L):
    """a loop without points that lie on one another"""
    L = np.asarray(L, float)
    return L[np.linalg.norm(L - np.roll(L, 1, 0), axis=1) > 3e-4]


def plate(outline, holes, w0, w1, mat, axis='y', b=.008, both=True, n=None):
    """A flat piece with holes: outline in the plane across `axis`, from w0 to w1, its edges bevelled by b (n steps)."""
    n = n or pick(2, 3)
    b = min(b, abs(w1 - w0) * .45)
    loops = [ccw(tidy(outline))] + [ccw(tidy(h))[::-1] for h in holes]
    steps = [(b * (1 - sin(k / n * pi / 2)), b * (1 - cos(k / n * pi / 2))) for k in range(n + 1)] if b > 0 else [(0, 0)]
    rings = [(d, w0 + h) for d, h in (steps if both else [(0, 0)])] + [(d, w1 - h) for d, h in reversed(steps)]
    V, F, say = [], [], []                                         # say: caps shade flat, walls next, bevels follow both
    sizes = [len(l) for l in loops]
    total = sum(sizes)
    for d, w in rings:
        for l in loops:
            V.append(np.c_[inset(l, d), np.full(len(l), w)])
    V = np.concatenate(V)
    for r in range(len(rings) - 1):
        o = r * total
        for s in sizes:
            i = np.arange(s); j = (i + 1) % s
            a, bb, c, dd = o + i, o + j, o + total + j, o + total + i
            F.append(np.c_[a, bb, c]); F.append(np.c_[a, c, dd]); say.append(np.full(2 * s, 1e3 if rings[r][0] == rings[r + 1][0] else 1.))
            o += s
    for r, flip in ((0, True), (len(rings) - 1, False)):
        o = r * total
        tri = cap(V[o:o + total, :2], sizes)
        F.append(o + (tri[:, ::-1] if flip else tri)); say.append(np.full(len(tri), 1e7))
    F = np.concatenate(F)
    U = {'y': V[:, [0, 2, 1]], 'z': V, 'x': V[:, [2, 1, 0]]}[axis]     # y: (x, z) across; z: (x, y) across; x: (z, y) across
    solid(U, F, mat, weight=np.concatenate(say))


def rect(x0, x1, y0, y1, r=0.0, n=None):
    """a rectangle with rounded corners, counterclockwise"""
    x0, x1, y0, y1 = min(x0, x1), max(x0, x1), min(y0, y1), max(y0, y1)
    r = min(r, (x1 - x0) / 2 - 1e-5, (y1 - y0) / 2 - 1e-5)
    if r <= 0:
        return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    n = n or pick(3, 6)
    out = []
    for cx, cy, a in ((x1 - r, y0 + r, -90), (x1 - r, y1 - r, 0), (x0 + r, y1 - r, 90), (x0 + r, y0 + r, 180)):
        for k in range(n + 1):
            t = math.radians(a + 90 * k / n)
            out.append((cx + r * cos(t), cy + r * sin(t)))
    return out


def spline(P, n=None):
    """a smooth curve through points (Catmull-Rom, evenly paced)"""
    n = n or pick(5, 12)
    P = np.array(P, float)
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for i in range(1, len(Q) - 2):
        a, b, c, d = Q[i - 1:i + 3]
        t0, t1, t2, t3 = np.cumsum([0] + [np.linalg.norm(v) ** .5 for v in (b - a, c - b, d - c)])
        for t in np.linspace(t1, t2, n, endpoint=False):
            A1, A2, A3 = ((v * (y - t) + w * (t - x)) / (y - x) for v, w, x, y in ((a, b, t0, t1), (b, c, t1, t2), (c, d, t2, t3)))
            B1, B2 = (A1 * (t2 - t) + A2 * (t - t0)) / (t2 - t0), (A2 * (t3 - t) + A3 * (t - t1)) / (t3 - t1)
            out.append(tuple((B1 * (t2 - t) + B2 * (t - t1)) / (t2 - t1)))
    return out + [tuple(P[-1])]


def disc(x, y, r, n=None):
    n = n or pick(10, 28)
    return [(x + r * cos(2 * pi * k / n), y + r * sin(2 * pi * k / n)) for k in range(n)]


def round_poly(P, r, n=None):
    """round the corners of a polygon: r one number or one a corner"""
    n = n or pick(4, 7)
    P = [np.array(p, float) for p in P]
    out = []
    for i, p in enumerate(P):
        q = r[i] if isinstance(r, (list, tuple)) else r
        a, b = P[i - 1] - p, P[(i + 1) % len(P)] - p
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        a, b = a / la, b / lb
        ang = math.acos(max(-1, min(1, float(a @ b))))
        if q <= 0 or ang > pi - .02:
            out.append(tuple(p)); continue
        t = min(q / math.tan(ang / 2), la * .49, lb * .49)
        q = t * math.tan(ang / 2)
        c = p + (a + b) / np.linalg.norm(a + b) * q / sin(ang / 2)
        s, e = p + a * t - c, p + b * t - c
        t0 = math.atan2(s[1], s[0]); dt = (math.atan2(e[1], e[0]) - t0 + pi) % (2 * pi) - pi
        out += [tuple(c + q * np.array([cos(t0 + dt * k / n), sin(t0 + dt * k / n)])) for k in range(n + 1)]
    return out


def box(x0, x1, y0, y1, z0, z1, mat, r=.0, b=.006, both=True, holes=()):
    b = min(b, abs(y1 - y0) * .45)
    plate(rect(x0, x1, z0, z1, max(r, b + .0015) if r > 0 else 0), list(holes), min(y0, y1), max(y0, y1), mat, 'y', b, both)


def cbox(x, y, z, w, h, d, mat, r=.0, b=.004, both=False):
    box(x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2, mat, r, b, both)


def bare(x, y, z, w, h, d, mat):
    """a plain box, for parts of a millimetre or two"""
    s = np.array([(a, b_, c) for a in (-1, 1) for b_ in (-1, 1) for c in (-1, 1)]) * .5 * (w, h, d) + (x, y, z)
    solid(s, [(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)], mat)


def lathe(profile, mat, c, axis='y', n=None):
    """turned part: profile [(radius, height)] from one end to the other along `axis`, round c; radius 0 closes an end"""
    n = n or pick(20, 40)
    prof = list(profile)
    if prof[0][0] > 0:
        prof = [(0, prof[0][1])] + prof
    if prof[-1][0] > 0:
        prof = prof + [(0, prof[-1][1])]
    V, F, idx = [], [], []
    for r, h in prof:
        if r <= 0:
            idx.append([len(V)] * n); V.append((0, 0, h))
        else:
            idx.append(list(range(len(V), len(V) + n)))
            V += [(r * cos(2 * pi * k / n), r * sin(2 * pi * k / n), h) for k in range(n)]
    for a, b in zip(idx, idx[1:]):
        for k in range(n):
            j = (k + 1) % n
            if a[k] != a[j]:
                F.append((a[k], a[j], b[k]))
            if b[k] != b[j]:
                F.append((a[j], b[j], b[k]))
    V = np.array(V, float)
    U = {'y': V[:, [0, 2, 1]], 'z': V, 'x': V[:, [2, 0, 1]]}[axis] + np.array(c, float)
    solid(U, F, mat)


def hexa(x, y, a, z0, z1, c, mat):
    """a hexagon nut along z, `a` across its half flats, its corners turned to a cone at both ends (c deep)"""
    m, out = pick(5, 9), []
    for k in range(6):                                                                            # each side in m steps, so the turned corner is a curve
        p, q = (np.array([cos(pi / 3 * (k + j)), sin(pi / 3 * (k + j))]) * a / cos(pi / 6) for j in (0, 1))
        out += [p + (q - p) * j / m for j in range(m)]
    P = np.array(out); R = np.linalg.norm(P, axis=1); n = len(P); lim = a * 1.005
    cut = np.maximum(0, R - lim) / (a / cos(pi / 6) - lim) * c                                    # how far down each side the cone reaches
    U = P * np.minimum(1, lim / R)[:, None]
    V = np.concatenate([np.c_[U, np.full(n, z0)], np.c_[P, z0 + np.maximum(cut, .0008)], np.c_[P, z1 - np.maximum(cut, .0008)], np.c_[U, np.full(n, z1)], [[0, 0, z0], [0, 0, z1]]]) + (x, y, 0)
    F = []
    for r in range(3):
        for k in range(n):
            j = (k + 1) % n
            F += [(r * n + k, r * n + j, (r + 1) * n + j), (r * n + k, (r + 1) * n + j, (r + 1) * n + k)]
    for k in range(n):
        j = (k + 1) % n
        F += [(4 * n, j, k), (4 * n + 1, 3 * n + k, 3 * n + j)]
    solid(V, F, mat)


def smooth(path, r, n=None):
    """a polyline in space with its corners rounded to r"""
    n = n or pick(6, 12)
    P = [np.array(p, float) for p in path]
    out = [P[0]]
    for i in range(1, len(P) - 1):
        a, b = P[i - 1] - P[i], P[i + 1] - P[i]
        la, lb = np.linalg.norm(a), np.linalg.norm(b)
        a, b = a / la, b / lb
        ang = math.acos(max(-1, min(1, float(a @ b))))
        if ang > pi - .02:
            continue
        t = min(r / math.tan(ang / 2), la * .49, lb * .49)
        q = t * math.tan(ang / 2)
        c = P[i] + (a + b) / np.linalg.norm(a + b) * q / sin(ang / 2)
        s, e = P[i] + a * t - c, P[i] + b * t - c
        w = math.acos(max(-1, min(1, float(s @ e) / (q * q))))
        for k in range(n + 1):
            f = k / n
            out.append(c + (sin((1 - f) * w) * s + sin(f * w) * e) / sin(w) if w > 1e-3 else c + s)
    out.append(P[-1])
    return np.array(out)


def tube(path, r, mat, bend=.15, n=None, m=None):
    """a hose or pipe along a rounded path"""
    n = n or pick(14, 28)
    P = smooth(path, bend, m)
    T = np.gradient(P, axis=0)
    T[0], T[-1] = P[1] - P[0], P[-1] - P[-2]
    T /= np.linalg.norm(T, axis=1)[:, None]
    up = np.array([0, 1, 0.]) if abs(T[0][1]) < .9 else np.array([1, 0, 0.])
    V = []
    for p, t in zip(P, T):
        s = np.cross(t, up); s /= np.linalg.norm(s); up = np.cross(s, t)
        V += [p + r * (cos(2 * pi * k / n) * s + sin(2 * pi * k / n) * up) for k in range(n)]
    F = []
    for i in range(len(P) - 1):
        for k in range(n):
            j = (k + 1) % n
            a, b, c, d = i * n + k, i * n + j, (i + 1) * n + j, (i + 1) * n + k
            F += [(a, b, c), (a, c, d)]
    V += [P[0], P[-1]]
    e = len(V) - 2
    for k in range(n):
        j = (k + 1) % n
        F += [(e, j, k), (e + 1, (len(P) - 1) * n + k, (len(P) - 1) * n + j)]
    solid(V, F, mat)


def ribbon(path, w, y0, y1, mat, bend=.25, b=.014):
    """a flat hose in plan: path [(x, z)], width w, from y0 to y1"""
    P = smooth([(x, z, 0) for x, z in path], bend)[:, :2]
    T = np.gradient(P, axis=0)
    T /= np.linalg.norm(T, axis=1)[:, None]
    N = np.c_[-T[:, 1], T[:, 0]] * w / 2
    plate(np.concatenate([P + N, (P - N)[::-1]]), [], y0, y1, mat, 'y', b, n=pick(1, 4))


def strap(path, w, t, mat, bend=.25, b=.012, m=None):
    """a flat hose in space: path [(x, y, z)] down its middle, width and thickness numbers or functions of z, rounded edges"""
    P = smooth(path, bend, m or pick(6, 14))
    d = np.diff(P, axis=0); d /= np.linalg.norm(d, axis=1)[:, None]
    T = np.vstack([d[:1], d[:-1] + d[1:], d[-1:]]); T /= np.linalg.norm(T, axis=1)[:, None]
    f = lambda q, z: q(z) if callable(q) else q
    k = pick(1, 3)
    V = []
    for p, q in zip(P, T):
        s = np.cross(q, (0, 1, 0)); s /= np.linalg.norm(s); u = np.cross(s, q)
        hw, ht = f(w, p[2]) / 2, f(t, p[2]) / 2
        r = min(b, ht * .9)
        for cx, cy, a in ((hw - r, -ht + r, -90), (hw - r, ht - r, 0), (-hw + r, ht - r, 90), (-hw + r, -ht + r, 180)):
            for j in range(k + 1):
                g = math.radians(a + 90 * j / k)
                V.append(p + s * (cx + r * cos(g)) + u * (cy + r * sin(g)))
    n = 4 * (k + 1); F = []
    for i in range(len(P) - 1):
        for j in range(n):
            a, c = i * n + j, i * n + (j + 1) % n
            F += [(a, c, c + n), (a, c + n, a + n)]
    e = (len(P) - 1) * n
    for j in range(1, n - 1):
        F += [(0, j + 1, j), (e, e + j, e + j + 1)]
    solid(V, F, mat)


def screw(x, y, z, r=.03, h=.018, mat=SCB, axis='y', s=1):
    """a socket-head screw standing on y (or on z, axis='z'): a hexagon socket in hd, a plain recess on the web"""
    d = h * .44
    f = lambda q: q if s > 0 else -q
    if CFG['hd']:
        c = (x, z) if axis == 'y' else (x, y) if axis == 'z' else (z, y)
        w = {'y': y, 'z': z, 'x': x}[axis]
        hexa = [(c[0] + r * .52 * cos(pi / 3 * k), c[1] + r * .52 * sin(pi / 3 * k)) for k in range(6)]
        plate(disc(*c, r, 24), [hexa], w, w + f(h), mat, axis, r * .14, n=2) if s > 0 else plate(disc(*c, r, 24), [hexa], w - h, w, mat, axis, r * .14, n=2)
        plate(disc(*c, r * .6, 12), [], *sorted((w + f(h * .1), w + f(h - d))), GASK, axis, 0)
    else:
        lathe([(r, 0), (r, f(h * .8)), (r * .84, f(h)), (r * .5, f(h)), (r * .5, f(h * .56))], mat, (x, y, z), axis, 10)


def standoff(x, z, y0, y1, r=.038):
    """a black post with a screw down its middle (the GPU plates' fasteners)"""
    lathe([(r, y0), (r, y1 - .008), (r - .008, y1), (r * .55, y1), (r * .55, y1 - .012)], FITB, (x, 0, z), 'y', pick(12, 32))


def hole(x, y, z, r, mat=GASK, axis='y', h=.0015):
    """a drilled hole, seen as a dark disc a hair above its face"""
    c, w = {'y': ((x, z), y), 'z': ((x, y), z), 'x': ((z, y), x)}[axis]
    plate(disc(*c, r, pick(8, 20)), [], *sorted((w - (.004 if h > 0 else -.004), w + h)), mat, axis, 0)


def mesh(name, P, N, mat, picture=None):
    """triangle corners to a Blender mesh in metres, Z up, welded, with the normals worked out above"""
    P, N = P.reshape(-1, 3), N.reshape(-1, 3)
    B = np.c_[P[:, 0], -P[:, 2], P[:, 1]] * .1
    key = np.round(B / 1e-7).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    inv = inv.ravel()
    me = bpy.data.meshes.new(name)
    n = len(inv) // 3
    me.vertices.add(len(first)); me.vertices.foreach_set('co', B[first].astype(np.float32).ravel())
    me.loops.add(len(inv)); me.loops.foreach_set('vertex_index', inv.astype(np.int32))
    me.polygons.add(n); me.polygons.foreach_set('loop_start', np.arange(0, n * 3, 3, dtype=np.int32))
    me.polygons.foreach_set('use_smooth', np.ones(n, bool))
    if picture is not None:                                                                               # its own, for a painted picture: (u, v) a corner
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', (picture * (1, -1) + (0, 1)).astype(np.float32).ravel())
    elif CFG['hd']:                                                                                         # box-projected coordinates in decimetres, as the other kits carry
        a = np.abs(N).argmax(1)
        uv = np.where((a == 0)[:, None], P[:, [2, 1]], np.where((a == 1)[:, None], P[:, [0, 2]], P[:, [0, 1]]))
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.astype(np.float32).ravel())
    me.update(calc_edges=True)
    me.normals_split_custom_set(np.c_[N[:, 0], -N[:, 2], N[:, 1]].astype(np.float32).tolist())
    me.materials.append(mat)
    return me


def shared_faces(want, least=1e-4):
    """pairs of solids of different materials that show the same plane the same way over more than `least` square units (1 mm2):
    they would flicker in the browser and in Unreal"""
    P = np.concatenate([q[3] for q in SOLIDS if want(q[0])]); own = np.concatenate([np.full(len(q[3]), k) for k, q in enumerate(SOLIDS) if want(q[0])])
    n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); A = np.linalg.norm(n, axis=1) / 2
    keep = A > 2e-5
    P, own, n = P[keep], own[keep], n[keep] / (2 * A[keep])[:, None]
    d = (n * P[:, 0]).sum(1)
    mats = {m: k for k, m in enumerate(sorted({q[2] for q in SOLIDS}))}
    mat = np.array([mats[SOLIDS[o][2]] for o in own])
    out = {}
    for shift in (0, .5):                                                                         # two gridings, so no pair falls on a cell's edge
        key = np.c_[np.round(n * 200), np.floor(d / 3e-4 + shift)].astype(np.int64)
        _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
        order = np.argsort(inv, kind='stable'); cuts = np.flatnonzero(np.diff(inv[order])) + 1
        for ix in np.split(order, cuts):
            if len(ix) < 2 or len(set(mat[ix])) < 2:
                continue
            u = np.cross(n[ix[0]], (0, 1, 0) if abs(n[ix[0]][1]) < .9 else (1, 0, 0)); u /= np.linalg.norm(u); w = np.cross(n[ix[0]], u)
            Q = np.stack([P[ix] @ u, P[ix] @ w], -1); lo, hi = Q.min(1), Q.max(1)
            for a in range(len(ix)):
                hit = np.flatnonzero((mat[ix] > mat[ix[a]]) & (lo < hi[a] - 1e-4).all(1) & (hi > lo[a] + 1e-4).all(1))
                for b in hit:
                    ar = clipped(Q[a], Q[b])
                    if ar > 1e-7:
                        k = (own[ix[a]], own[ix[b]], tuple(np.round(n[ix[0]], 1) + 0.))
                        out.setdefault(k, {})[(ix[a], ix[b])] = ar
    bad = [(sum(v.values()), k) for k, v in out.items()]
    return sorted((q for q in bad if q[0] > least), reverse=True)


def clipped(A, B):
    """area two triangles share"""
    if np.cross(B[1] - B[0], B[2] - B[0]) < 0:
        B = B[::-1]
    r = [tuple(p) for p in A]
    for k in range(3):
        a, b = B[k], B[(k + 1) % 3]; o = []
        s = [(b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) for p in r]
        for m in range(len(r)):
            c, e, x, y = r[m], r[(m + 1) % len(r)], s[m], s[(m + 1) % len(r)]
            if x >= 0:
                o.append(c)
            if (x >= 0) != (y >= 0):
                t = x / (x - y); o.append((c[0] + t * (e[0] - c[0]), c[1] + t * (e[1] - c[1])))
        r = o
        if len(r) < 3:
            return 0.
    return abs(sum(r[k][0] * r[(k + 1) % len(r)][1] - r[(k + 1) % len(r)][0] * r[k][1] for k in range(len(r)))) / 2


def floating(sets, gap=.0025):
    """solids that touch nothing (0.25 mm allowed): seated all together, and the lifted cooling and covers on their own"""
    bad = []
    for word, groups in sets:
        L = [k for k, q in enumerate(SOLIDS) if q[0] in groups]
        if not L:
            continue
        T = np.concatenate([SOLIDS[k][3] for k in L]); own = np.concatenate([np.full(len(SOLIDS[k][3]), k) for k in L])
        V = [tuple(v) for v in T.reshape(-1, 3)]
        tree = BVHTree.FromPolygons(V, np.arange(len(V)).reshape(-1, 3).tolist(), all_triangles=True)
        up = {k: k for k in L}
        def top(k):
            while up[k] != k:
                up[k] = up[up[k]]; k = up[k]
            return k
        for a, b in tree.overlap(tree):
            x, y = top(own[a]), top(own[b])
            if x != y:
                up[x] = y
        def groups_():
            G = {}
            for k in L:
                G.setdefault(top(k), []).append(k)
            return sorted(G.values(), key=len, reverse=True)
        for g in groups_()[1:]:                                                                    # parts that only rest on each other
            for k in g:
                for p in np.unique(SOLIDS[k][3].reshape(-1, 3), axis=0):
                    for _, _, f, _ in tree.find_nearest_range(Vector(p), gap):
                        x, y = top(k), top(own[f])
                        if x != y:
                            up[x] = y
        bad += [(word, SOLIDS[g[0]], len(g)) for g in groups_()[1:]]
    return bad


def lift_overlaps(moves, stays, lift, step=.012, seated=lambda a, b: 0.):
    """what a lifting layer runs into on its way straight up: every solid of `moves` against every solid of `stays`, from its seat to `lift` in
    steps of `step`. seated(a, b): how far up a pair may still be inside one another (a hose's nozzle in its coupling), else none at all"""
    def tree(groups, dy=0.):
        L = [k for k, q in enumerate(SOLIDS) if q[0] in groups]
        T = np.concatenate([SOLIDS[k][3] for k in L]); own = np.concatenate([np.full(len(SOLIDS[k][3]), k) for k in L])
        V = T.reshape(-1, 3) + (0, dy, 0)
        return BVHTree.FromPolygons(V.tolist(), np.arange(len(V)).reshape(-1, 3).tolist(), all_triangles=True), own
    fixed, of = tree(stays)
    bad = {}
    for dy in np.arange(0., lift + step / 2, step):
        up, om = tree(moves, dy)
        for a, b in {(int(om[a]), int(of[b])) for a, b in up.overlap(fixed)}:
            if dy > seated(SOLIDS[a], SOLIDS[b]) - 1e-9:
                q = bad.setdefault((a, b), [dy, dy]); q[1] = dy
    return [(SOLIDS[a], SOLIDS[b], *q) for (a, b), q in sorted(bad.items())]
