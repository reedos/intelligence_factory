"""The solids the tray kits are built from, shared by the kit scripts (12/26/2026: dgx-h100-kit.py; the same kernel as in
rubin-tray-kit.py, which keeps its own copy): closed, bevelled pieces in numpy with their own normals, the checks every kit has to
pass (no open solid, no two materials in one plane, nothing floating) and the files both builds read.
Frame: tray units of 10 cm, x right seen from the front, y up, z toward the front; the GLBs are in metres, +Y up.
Use: import kit_solids as K; K.setup(hd, groups, looks, emissive, dark, skip) before any solid is made."""
import json, math, pathlib
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.geometry import delaunay_2d_cdt

pi, sin, cos = math.pi, math.sin, math.cos
FAIL = []
HD = False
LIGHT = False                    # the whole kit for a view from farther off: corners in two steps, holes as plain discs
PLAIN = lambda part: False       # parts drawn plain, for a view from farther off: square edges, half the steps round
GROUPS, LOOKS, EMISSIVE, ALPHA, SKIP = {}, {}, {}, {}, set()
GASK = SCB = ''
pick = lambda web, hd: hd if HD else web


def setup(hd, groups, looks, emissive=None, alpha=None, dark='', screw_mat='', skip=(), plain=None):
    """hd: the fine version; dark: the material of sockets and drilled holes; alpha: materials that are see-through; skip: groups the checks leave out; plain: says of a part's name whether it is drawn plain"""
    global HD, GASK, SCB, PLAIN, LIGHT
    LIGHT, PLAIN = plain is not None, plain or PLAIN
    HD, GASK, SCB = hd, dark, screw_mat
    GROUPS.update(groups); LOOKS.update(looks); EMISSIVE.update(emissive or {}); ALPHA.update(alpha or {}); SKIP.update(skip)


# ------------------------------------------------------------------------------------------------ solids, all in numpy
STORE = {}            # (group, material) -> [positions, normals] of triangle corners
PARTS = {}            # part name -> {group, lo, hi, triangles, materials}
CTX = {'group': '', 'part': ''}
SOLIDS = []           # (group, part, material, triangle corners): for the shared-face and floating-part checks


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
    SOLIDS.append((CTX['group'], CTX['part'], mat, P))
    s = STORE.setdefault((CTX['group'], mat), [[], []])
    s[0].append(P); s[1].append(N)
    lo, hi = P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)
    p = PARTS.setdefault(CTX['part'], {'group': CTX['group'], 'lo': lo, 'hi': hi, 'triangles': 0, 'materials': set()})
    if p['group'] != CTX['group']:
        FAIL.append(f'part {CTX["part"]} in two groups')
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
    c, a, b = P[T].mean(1), P, P[[e[1] for e in edges]]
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
    n = 1 if LIGHT else n or pick(2, 3)
    b = 0 if PLAIN(CTX['part']) else min(b, abs(w1 - w0) * .45)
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
    n = (1 if r < .012 else 2) if LIGHT and PLAIN(CTX['part']) else n or pick(3, 6)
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
    plate(rect(x0, x1, z0, z1, r), list(holes), min(y0, y1), max(y0, y1), mat, 'y', b, both)


def cbox(x, y, z, w, h, d, mat, r=.0, b=.004, both=False):
    box(x - w / 2, x + w / 2, y - h / 2, y + h / 2, z - d / 2, z + d / 2, mat, r, b, both)


def bare(x, y, z, w, h, d, mat):
    """a plain box, for parts of a millimetre or two"""
    s = np.array([(a, b_, c) for a in (-1, 1) for b_ in (-1, 1) for c in (-1, 1)]) * .5 * (w, h, d) + (x, y, z)
    solid(s, [(0, 1, 3), (0, 3, 2), (4, 6, 7), (4, 7, 5), (0, 4, 5), (0, 5, 1), (2, 3, 7), (2, 7, 6), (0, 2, 6), (0, 6, 4), (1, 5, 7), (1, 7, 3)], mat)


def lathe(profile, mat, c, axis='y', n=None, full=False):
    """turned part: profile [(radius, height)] from one end to the other along `axis`, round c; radius 0 closes an end (full: every step round on a plain part too)"""
    n = n or pick(20, 40)
    n = max(6, n // 2) if PLAIN(CTX['part']) and not full else n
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
    """a hose or pipe along a rounded path (bend=0: the path is smooth already, taken as it is)"""
    n = n or pick(14, 28)
    P = smooth(path, bend, m) if bend else np.array(path, float)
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
    P = smooth(path, bend, m or pick(6, 14)) if bend else np.array(path, float)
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


def screw(x, y, z, r=.03, h=.018, mat=None, axis='y', s=1):
    """a socket-head screw standing on y (or on z, axis='z'): a hexagon socket in hd, a plain recess on the web"""
    mat = mat or SCB
    d = h * .44
    f = lambda q: q if s > 0 else -q
    if HD:
        c = (x, z) if axis == 'y' else (x, y) if axis == 'z' else (z, y)
        w = {'y': y, 'z': z, 'x': x}[axis]
        hexa = [(c[0] + r * .52 * cos(pi / 3 * k), c[1] + r * .52 * sin(pi / 3 * k)) for k in range(6)]
        plate(disc(*c, r, 24), [hexa], w, w + f(h), mat, axis, r * .14, n=2) if s > 0 else plate(disc(*c, r, 24), [hexa], w - h, w, mat, axis, r * .14, n=2)
        plate(disc(*c, r * .6, 12), [], *sorted((w + f(h * .1), w + f(h - d))), GASK, axis, 0)
    else:
        lathe([(r, 0), (r, f(h * .8)), (r * .84, f(h)), (r * .5, f(h)), (r * .5, f(h * .56))], mat, (x, y, z), axis, 16 if LIGHT else 10, LIGHT)


def hole(x, y, z, r, mat=None, axis='y', h=.0015):
    """a drilled hole, seen as a dark disc a hair above its face"""
    mat = mat or GASK
    c, w = {'y': ((x, z), y), 'z': ((x, y), z), 'x': ((z, y), x)}[axis]
    if LIGHT:                                                                                      # only the face that shows
        D = np.c_[np.array(disc(*c, r, 12)), np.full(12, w + h)]
        F = [(0, k, k + 1) if h > 0 else (0, k + 1, k) for k in range(1, 11)]
        return solid(D if axis == 'z' else D[:, [0, 2, 1]] if axis == 'y' else D[:, [2, 1, 0]], F if axis == 'z' else [f[::-1] for f in F], mat, closed=False)
    plate(disc(*c, r, pick(8, 20)), [], *sorted((w - (.004 if h > 0 else -.004), w + h)), mat, axis, 0)


def material(name):
    c, metal, rough, *_ = LOOKS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*c, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if name in EMISSIVE:
        b.inputs['Emission Color'].default_value = (*EMISSIVE[name][0], 1); b.inputs['Emission Strength'].default_value = EMISSIVE[name][1]
    if name in ALPHA:
        b.inputs['Alpha'].default_value = ALPHA[name]; m.surface_render_method = 'BLENDED'
    m.use_backface_culling = name not in ALPHA
    return m


def mesh(name, P, N, mat):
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
    if HD:                                                                                         # box-projected coordinates in decimetres, as the other kits carry
        a = np.abs(N).argmax(1)
        uv = np.where((a == 0)[:, None], P[:, [2, 1]], np.where((a == 1)[:, None], P[:, [0, 2]], P[:, [0, 1]]))
        me.uv_layers.new(name='UVMap').data.foreach_set('uv', uv.astype(np.float32).ravel())
    me.update(calc_edges=True)
    me.normals_split_custom_set(np.c_[N[:, 0], -N[:, 2], N[:, 1]].astype(np.float32).tolist())
    me.materials.append(mat)
    return me


def shared_faces(least=1e-4):
    """pairs of solids of different materials that show the same plane the same way over more than `least` square units (1 mm2):
    they would flicker in the browser and in Unreal"""
    P = np.concatenate([q[3] for q in SOLIDS if q[0] not in SKIP]); own = np.concatenate([np.full(len(q[3]), k) for k, q in enumerate(SOLIDS) if q[0] not in SKIP])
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
    """solids that touch nothing (0.25 mm allowed), for each (word, groups) of `sets`: all seated together, and what moves on its own"""
    bad = []
    for word, groups in sets:
        L = [k for k, q in enumerate(SOLIDS) if q[0] in groups]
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


def write(kit, accel, out, root_extra, move_layer=None, detail=None):
    """the files: one GLB with a node a group for the web, one GLB a group for hd, and kit-<detail>.json"""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mats, info, files = {}, {}, []
    for g, spec in GROUPS.items():
        node = bpy.data.objects.new(spec['node'], None); bpy.context.collection.objects.link(node)
        node['ifxLayer'] = (move_layer or {}).get(g, g)
        info[g] = {**spec, 'meshes': {}, 'triangles': 0, 'objs': [node]}
        for (gg, m), (P, N) in sorted(STORE.items()):
            if gg != g:
                continue
            if m not in mats:
                mats[m] = material(m)
            P, N = np.concatenate(P), np.concatenate(N)
            name = f'Blender {spec["word"]} kit {m}'
            o = bpy.data.objects.new(name, mesh(name, P, N, mats[m])); o.parent = node; o['kit'] = True; o['ifxLayer'] = node['ifxLayer']
            bpy.context.collection.objects.link(o)
            info[g]['meshes'][m] = len(P); info[g]['triangles'] += len(P); info[g]['objs'].append(o)
    if not HD:
        root = bpy.data.objects.new('IFX_BLENDER_COMPUTE', None); bpy.context.collection.objects.link(root)
        root['ifxCompute'] = json.dumps({'scene': 'tray', 'accel': accel, 'units': 'm', 'fullStaticHardware': True, **root_extra})
    opts = dict(export_format='GLB', export_apply=False, export_yup=True, export_extras=True, export_normals=True, export_texcoords=HD, export_animations=False, export_cameras=False, export_lights=False)
    web = [g for g in GROUPS if not GROUPS[g].get('hd_only')]
    for g in (GROUPS if HD else ['all']):
        path = out / (f'{kit}-{g}-hd.glb' if HD else f'{kit}-{detail or "web"}.glb')
        for o in bpy.data.objects:
            o.select_set((o.get('ifxLayer') is None or any(o in info[q]['objs'] for q in web)) if g == 'all' else o in info[g]['objs'][1:])
        if HD:                                                                                     # the kits' form: mesh objects at the root, each named as its material
            for o in info[g]['objs'][1:]:
                o.parent = None; o.name = '#'
            for o in info[g]['objs'][1:]:
                o.name = o.data.materials[0].name; o.data.name = o.name
        bpy.ops.export_scene.gltf(filepath=str(path), use_selection=True, **opts)
        if HD:
            for o in info[g]['objs'][1:]:
                o.name = f'{g} {o.name}'
        files.append({'file': path.name, 'group': g, 'bytes': path.stat().st_size, 'triangles': sum(info[q]['triangles'] for q in web) if g == 'all' else info[g]['triangles']})
    r = lambda v: [round(float(q) / 10, 5) for q in v]
    doc = {'kit': kit, 'detail': detail or ('hd' if HD else 'web'), 'accel': accel, 'frame': 'metres, +Y up, the tray level\'s own frame: place at the tray root', 'files': files,
           'triangles': sum(i['triangles'] for i in info.values()),
           'groups': {g: {k: v for k, v in i.items() if k != 'objs'} for g, i in info.items()},
           'looks': {k: {'base_color_linear': list(c), 'metallic': m, 'roughness': q, 'finish': f, 'what': w, **({'alpha': ALPHA[k]} if k in ALPHA else {})} for k, (c, m, q, f, w) in LOOKS.items() if any(k == mm for _, mm in STORE)},
           'parts': [{'name': k, 'group': p['group'], 'triangles': p['triangles'], 'materials': sorted(p['materials']), 'bounds_m': {'lo': r(p['lo']), 'hi': r(p['hi'])}} for k, p in PARTS.items()],
           'failures': FAIL}
    (out / f'kit-{doc["detail"]}.json').write_text(json.dumps(doc, indent=1) + '\n', encoding='utf-8')
    return doc


def finish(kit, tag, accel, out, root_extra, sets, move_layer=None, gap=.0025, detail=None):
    """run the checks, write the files, say how it went"""
    where = lambda P: ' '.join(f'{c}[{a:.3f},{b:.3f}]' for c, a, b in zip('xyz', P.reshape(-1, 3).min(0), P.reshape(-1, 3).max(0)))
    for area, (a, b, n) in shared_faces():
        FAIL.append(f'shared face {area * 100 * 100:.1f} mm2 facing {n}: {SOLIDS[a][0]} / {SOLIDS[a][1]} / {SOLIDS[a][2]} {where(SOLIDS[a][3])} and {SOLIDS[b][1]} / {SOLIDS[b][2]} {where(SOLIDS[b][3])}')
    for word, q, n in floating(sets, gap):
        FAIL.append(f'floating when {word} ({n} solids): {q[0]} / {q[1]} / {q[2]} {where(q[3])}')
    doc = write(kit, accel, out, root_extra, move_layer, detail)
    for f in FAIL:
        print(tag + '_FAIL', f)
    print(tag, doc['detail'], doc['triangles'], 'triangles', {g: i['triangles'] for g, i in doc['groups'].items()}, [(f['file'], round(f['bytes'] / 1e6, 2)) for f in doc['files']])
    if FAIL:
        raise SystemExit(1)
    print(tag + '_DONE')
