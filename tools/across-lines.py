"""The Scale across map's lines as vectors (12/25/2026, close-up review L0.9: drawn from a 4096-pixel picture of a
6,144 km map, state borders and transmission lines showed as staircases).

Reads the same public sources the ground pictures were baked from (tools/across-ground.py): HIFLD transmission lines of
220 kV and up, Natural Earth 1:10m country borders, coast and large lakes, us-atlas state borders. Projects them into
the site's map frame, drops what the picture dropped, smooths each line and writes one small file. The sources are
polylines: the borders' rivers are a corner every few km, and a transmission line follows the section roads in right-angle
steps, so close in they drew as zigzags and stairs. SMOOTH says how far a line may move from its source and over what
length its bends are rounded; the points then follow the curve closely round the campuses and loosely far from them.

The transmission file lists circuits, not a network: two circuits on one set of towers are two lines, and a line that
calls at a substation runs out to it and back over itself. Rounded one by one they split into slivers at every junction
and drew a thorn at every call. network() draws each corridor once, ends every branch on the line it leaves, and carries
the straightest way through each junction as one line. Survey corners of the state borders stay square (corners()).

  public/textures/across/lines.bin
    'IFL1', uint32 number of polylines, uint32 number of points
    per polyline: uint16 points, uint8 kind (0 power line, 1 border, 2 coast, 3 river; +16 and +32: a river
    whose first or last point is its source, where it thins out), uint8 strength (0-255)
    padded to 4 bytes, then the points: int16 x, z over the inner ground's extent (-32767 to 32767)

  python -I tools/across-lines.py [geo=<if_unreal_59 SourceArt/geo/raw>] [out=<file>]
"""
import json, struct, sys, site
sys.path.append(site.getusersitepackages())
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
args = dict(a.split('=', 1) for a in sys.argv[1:] if '=' in a)
RAW = Path(args.get('geo', 'C:/Users/reedo/projects/if_unreal_59/SourceArt/geo/raw'))
OUT = Path(args.get('out', ROOT / 'public' / 'textures' / 'across' / 'lines.bin'))
META = json.loads((ROOT / 'src' / 'scenes' / 'across-ground.json').read_text())
X0, X1, Z0, Z1 = META['inner']
FEATHER_KM = 220.0                                # the far ground takes over at the inner ground's edge
# by kind: km between samples; km a line may leave its source by; km of line it is drawn tight over; km its bends are rounded over
SMOOTH = {0: (1.0, 3.5, 14.0, 3.0), 1: (0.5, 2.0, 5.0, 2.0), 2: (0.7, 1.5, 3.0, 1.2), 3: (0.6, 0.5, 1.5, 0.8)}
# km the drawn points may leave the smoothed line by, near a campus and far from all of them, and where the one gives way to the other
TOL, REACH = {0: (0.06, 1.0), 1: (0.06, 0.8), 2: (0.3, 1.4), 3: (0.12, 0.8)}, (220.0, 560.0)
# src/model/sites.ts PLACES and DEFAULT_PLACE: where a camera comes close (the plants stand round the home campus)
CAMPUSES = [(-99.75, 32.45), (-90.06, 35.05), (-84.46, 33.45), (-87.88, 42.71), (-91.75, 32.47), (-86.51, 41.7), (-82.76, 40.07), (-84.4, 39.3)]
SHARED = 0.8                                      # km: two lines this close are on one corridor
CROSS, STUB = 2.5, 2.5                            # km: a shorter meeting is a crossing; a shorter dead end is not drawn
REACHES = 2.0                                     # km: an end this close to another line meets it
THROUGH = 55                                      # degrees a line may turn and still pass through a junction as one line
LAKE_KM2 = 700                                    # smaller lakes keep their picture and get no shore line


def albers(lon, lat):
    """src/model/sites.ts albers(): the lower 48's equal-area projection, km"""
    r = np.pi / 180
    n = (np.sin(29.5 * r) + np.sin(45.5 * r)) / 2
    c = np.cos(29.5 * r) ** 2 + 2 * n * np.sin(29.5 * r)
    rho = lambda la: 6371 * np.sqrt(c - 2 * n * np.sin(la * r)) / n
    th = n * (lon + 96) * r
    return rho(lat) * np.sin(th), rho(37.5) - rho(lat) * np.cos(th)


def world(ll):
    a = np.asarray(ll, float)[:, :2]
    x, y = albers(a[:, 0], a[:, 1]); ox, oy = albers(np.array(-92.0), np.array(37.0))
    return np.stack([x - ox, -(y - oy)], 1)


def tolerance(p, kind):
    """how loosely the points may follow the line at each of p: closely within REACH of a campus"""
    d = np.min([np.hypot(*(p - c).T) for c in world(CAMPUSES)], axis=0)
    near_, far_ = TOL[kind]
    return near_ + (far_ - near_) * np.clip((d - REACH[0]) / (REACH[1] - REACH[0]), 0, 1)


def simplify(p, tol):
    keep = np.zeros(len(p), bool); keep[[0, -1]] = True; todo = [(0, len(p) - 1)]
    while todo:
        a, b = todo.pop()
        if b - a < 2:
            continue
        d = p[b] - p[a]; q = p[a + 1:b] - p[a]; L = d @ d
        t = np.clip(q @ d / L, 0, 1) if L else np.zeros(len(q))
        e = np.hypot(*(q - t[:, None] * d).T) / tol[a + 1:b]; i = int(e.argmax())
        if e[i] > 1:
            keep[a + 1 + i] = True; todo += [(a, a + 1 + i), (a + 1 + i, b)]
    return p[keep]


def resample(p, step):
    s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    n = max(2, int(round(s[-1] / step)) + 1)
    t = np.linspace(0, s[-1], n)
    return np.stack([np.interp(t, s, p[:, 0]), np.interp(t, s, p[:, 1])], 1)


def corners(p):
    """the vertices where a surveyed straight border turns: a sharp turn off a straight run of 40 km or more"""
    def straight(run, far):
        """does the line leave run[0] within 0.6 km of a straight line for `far` km, or for all it has (5 km at least)"""
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(run, axis=0).T))]
        n = min(int(np.searchsorted(s, far)), len(run) - 1); q = run[:n + 1] - run[0]; L = np.hypot(*q[-1])
        return s[n] >= min(far, 40 if far >= 40 else 5) and L > 0 and np.abs(q[:, 0] * q[-1, 1] - q[:, 1] * q[-1, 0]).max() / L < 0.6
    out = []
    for i in range(1, len(p) - 1):
        a, b = p[i] - p[i - 1], p[i + 1] - p[i]; m = np.hypot(*a) * np.hypot(*b)
        if m and np.degrees(np.arccos(np.clip(a @ b / m, -1, 1))) > 40:
            back, on = p[i::-1], p[i:]
            if (straight(back, 40) and straight(on, 5)) or (straight(on, 40) and straight(back, 5)):
                out.append(i)
    return out


def smooth(p, kind):
    """drawn tight inside a tube round its source, as a string in a pipe, then its bends rounded; the ends stay, and a
    border's survey corners"""
    at = [0, *corners(p), len(p) - 1] if kind == 1 else []
    if len(at) > 2:
        runs = [smooth_run(p[a:b + 1], kind) for a, b in zip(at, at[1:])]
        return np.concatenate([runs[0], *[r[1:] for r in runs[1:]]])
    return smooth_run(p, kind)


def smooth_run(p, kind):
    step, tube, tight, rounded = SMOOTH[kind]
    ring = np.hypot(*(p[0] - p[-1])) < 0.05 and len(p) > 8
    q = resample(p, step)
    if len(q) < 4:
        return q
    if ring:
        q = q[:-1]

    def relax(x):
        y = x.copy()
        if ring:
            return (np.roll(x, 1, 0) + 2 * x + np.roll(x, -1, 0)) / 4
        y[1:-1] = (x[:-2] + 2 * x[1:-1] + x[2:]) / 4
        return y
    x = q.copy()
    for _ in range(int(round(2 * (tight / step) ** 2))):
        x = relax(x); d = x - q; L = np.hypot(*d.T); over = L > tube
        x[over] = q[over] + d[over] * (tube / L[over])[:, None]
    for _ in range(int(round(2 * (rounded / step) ** 2))):
        x = relax(x)
    return np.r_[x, x[:1]] if ring else x


def inside(p):
    """split where a line leaves the inner ground (less half its feather)"""
    m = FEATHER_KM / 2
    ok = (p[:, 0] > X0 + m) & (p[:, 0] < X1 - m) & (p[:, 1] > Z0 + m) & (p[:, 1] < Z1 - m)
    out, run = [], []
    for q, k in zip(p, ok):
        if k:
            run.append(q)
        elif run:
            out.append(run); run = []
    out.append(run)
    return [np.array(r) for r in out if len(r) > 1]


def parts(g, kinds):
    if not g:
        return []
    t, c = g['type'], g['coordinates']
    return {'LineString': lambda: [c], 'MultiLineString': lambda: c, 'Polygon': lambda: c,
            'MultiPolygon': lambda: [r for p in c for r in p]}[t]() if t in kinds else []


LINE, POLY = ('LineString', 'MultiLineString'), ('Polygon', 'MultiPolygon')
ne = lambda n: json.loads((RAW / 'naturalearth' / f'{n}.geojson').read_text(encoding='utf-8'))['features']
near = lambda ll: min(q[0] for q in ll) >= -180 and max(q[0] for q in ll) <= -40
got = []                                          # (kind, strength, points)


def add(kind, strength, ll):
    for p in inside(world(ll)):
        if np.hypot(*np.diff(p, axis=0).T).sum() > 1:
            got.append((kind, strength, p))


def joined(lines):
    """pieces of one line end to end: where just two of a kind meet, the bend between them is rounded like any other"""
    key = lambda k, s, q: (k, s, *np.round(q / 0.3).astype(int))
    ends, pieces = {}, dict(enumerate(lines))
    for i, (k, s, p) in pieces.items():
        for e in (0, -1):
            ends.setdefault(key(k, s, p[e]), []).append(i)
    for at, who in ends.items():
        if len(who) != 2:
            continue
        a, b = who
        if a == b or a not in pieces or b not in pieces:
            continue
        (k, s, p), (_, _, q) = pieces[a], pieces[b]
        if key(k, s, p[-1]) != at: p = p[::-1]
        if key(k, s, q[0]) != at: q = q[::-1]
        if key(k, s, p[-1]) != at or key(k, s, q[0]) != at:
            continue
        pieces[a] = (k, s, np.r_[p, q[1:]]); del pieces[b]
        other = ends[key(k, s, q[-1])]
        other[other.index(b)] = a
    return list(pieces.values())


def split_returns(p):
    """cut a line where it turns back over itself: at the substation it runs out to and returns from"""
    n = len(p); r = 6                                                       # samples of 0.25 km
    if n < 2 * r + 2:
        return [p]
    i = np.arange(1, n - 1); a, b = p[i] - p[np.maximum(i - r, 0)], p[np.minimum(i + r, n - 1)] - p[i]
    c = (a * b).sum(1) / np.maximum(np.hypot(*a.T) * np.hypot(*b.T), 1e-9)
    cut, k = [0], 0
    while k < len(c):
        if c[k] < -0.8:
            e = k
            while e + 1 < len(c) and c[e + 1] < -0.8: e += 1
            cut.append(int(k + c[k:e + 1].argmin()) + 1); k = e
        k += 1
    cut.append(n - 1)
    return [p[a:b + 1] for a, b in zip(cut, cut[1:]) if b - a > 1]


def network(lines):
    """the power lines as one network: each corridor once at its highest voltage, every branch ending on the line it leaves"""
    length = lambda p: float(np.hypot(*np.diff(p, axis=0).T).sum())
    cells = {}                                                               # what is drawn so far, every 0.25 km
    def drawn(q):
        cx, cz = int(q[0] // SHARED), int(q[1] // SHARED); best, hit = SHARED, None
        for i in (cx - 1, cx, cx + 1):
            for j in (cz - 1, cz, cz + 1):
                for r in cells.get((i, j), ()):
                    d = ((r[0] - q[0]) ** 2 + (r[1] - q[1]) ** 2) ** .5
                    if d < best: best, hit = d, r
        return hit
    key = lambda q: tuple(np.round(np.asarray(q) / 0.05).astype(int))
    stops = np.array([p[e] for *_, p in lines for e in (0, -1)])             # the substations and taps: every end in the source
    edges, ends, sides = [], [], set()                                       # sides: where a branch ends on a line's side
    todo = [(k, s, r) for k, s, p in lines for r in split_returns(resample(p, 0.25))]
    for k, s, p in sorted(todo, key=lambda l: (-l[1], -length(l[2]))):
        hit = [drawn(q) for q in p]; on = [h is not None for h in hit]
        runs = []                                                            # [covered, first, last]
        for i, c in enumerate(on):
            if runs and runs[-1][0] == c: runs[-1][2] = i
            else: runs.append([c, i, i])
        # a crossing away from any substation is not a shared corridor, nor is a wobble off one line and back onto it a branch
        for want in (True, False):
            for m, run in enumerate(runs):
                if run[0] != want or not 0 < m < len(runs) - 1 or (run[2] - run[1] + 1) * 0.25 >= CROSS + 2 * SHARED * want:
                    continue
                if (want and stops[np.abs(stops - p[(run[1] + run[2]) // 2]).max(1) < 1].size == 0) or not want and hit[run[1] - 1][2] == hit[run[2] + 1][2]: run[0] = not want
            merged = []
            for run in runs:
                if merged and merged[-1][0] == run[0]: merged[-1][2] = run[2]
                else: merged.append(run)
            runs = merged
        start = len(edges)
        for c, a, b in runs:
            if c:
                continue
            q = p[a:b + 1]
            def meet(i):                                                     # the end of a drawn line if one is close, else its side
                if hit[i] is None: return None
                h = hit[i][:2]; e = min(ends, key=lambda e: (e[0] - h[0]) ** 2 + (e[1] - h[1]) ** 2, default=None)
                if e is not None and (e[0] - h[0]) ** 2 + (e[1] - h[1]) ** 2 < 1.5: return e
                sides.add(key(h)); return h
            first, last = meet(a - 1) if a else None, meet(b + 1) if b < len(p) - 1 else None
            if first is not None: q = np.r_[[first], q]
            if last is not None: q = np.r_[q, [last]]
            if length(q) < STUB and (first is None or last is None):
                continue
            edges.append((k, s, q)); ends += [tuple(q[0]), tuple(q[-1])]
        for n, e in enumerate(edges[start:], start):
            for q in resample(e[2], 0.25):
                cells.setdefault((int(q[0] // SHARED), int(q[1] // SHARED)), []).append((*q, n))
    # an end just short of another line, where the span between them was too short to keep, reaches it
    for i, (k, s, p) in enumerate(edges):
        for e in (0, -1):
            q = p[e]; cx, cz = int(q[0] // SHARED), int(q[1] // SHARED); n = int(REACHES // SHARED) + 1
            by = [(np.hypot(r[0] - q[0], r[1] - q[1]), r[:2]) for a in range(cx - n, cx + n + 1) for b in range(cz - n, cz + n + 1)
                  for r in cells.get((a, b), ()) if r[2] != i]
            d, r = min(by, default=(9, None))
            if 0.05 < d < REACHES:
                near_end = min(ends, key=lambda t: (t[0] - r[0]) ** 2 + (t[1] - r[1]) ** 2)
                if np.hypot(near_end[0] - r[0], near_end[1] - r[1]) < 0.3: r = near_end
                else: sides.add(key(r))
                p = np.r_[[r], p] if e == 0 else np.r_[p, [r]]
        edges[i] = (k, s, p)
    # through each junction, the straightest pair of one voltage is one line
    def away(p, e):
        q = p if e == 0 else p[::-1]; s = np.r_[0, np.cumsum(np.hypot(*np.diff(q, axis=0).T))]
        d = q[min(int(np.searchsorted(s, 6)), len(q) - 1)] - q[0]; return d / max(np.hypot(*d), 1e-9)
    pieces = dict(enumerate(edges)); at = {}
    for i, (k, s, p) in pieces.items():
        for e in (0, -1): at.setdefault(key(p[e]), []).append((i, e))
    owner = {i: i for i in pieces}
    def root(i):
        while owner[i] != i: i = owner[i]
        return i
    for node, who in at.items():
        if node in sides:
            continue
        who = [(root(i), e) for i, e in who]
        live = []
        for i in {i for i, _ in who}:
            for e in (0, -1):
                if key(pieces[i][2][e]) == node: live.append((i, e))
        options = []
        for m, (i, e) in enumerate(live):
            for j, f in live[m + 1:]:
                if i != j and pieces[i][1] == pieces[j][1]:
                    turn = 180 - np.degrees(np.arccos(np.clip(away(pieces[i][2], e) @ away(pieces[j][2], f), -1, 1)))
                    if turn < (150 if len(live) == 2 else THROUGH): options.append((turn, i, e, j, f))
        # the others end on it there, so that rounding cannot pull two lines through one substation apart
        for _, i, e, j, f in sorted(options, key=lambda o: o[0])[:1]:
            (k, s, p), (_, _, q) = pieces[i], pieces[j]
            pieces[i] = (k, s, np.r_[p if e == -1 else p[::-1], (q if f == 0 else q[::-1])[1:]]); del pieces[j]; owner[j] = i
    return list(pieces.values())


class Near:
    """nearest of a set of points, a block at a time"""
    def __init__(self, pts): self.p = np.asarray(pts, np.float32)

    def query(self, q):
        one = np.ndim(q) == 1; q = np.atleast_2d(np.asarray(q, np.float32)); d, j = np.empty(len(q)), np.empty(len(q), int)
        for a in range(0, len(q), 256):
            e = (q[a:a + 256, None, 0] - self.p[None, :, 0]) ** 2 + (q[a:a + 256, None, 1] - self.p[None, :, 1]) ** 2
            j[a:a + 256] = e.argmin(1); d[a:a + 256] = np.sqrt(e.min(1))
        return (d[0], j[0]) if one else (d, j)

    def within(self, q, r): return np.flatnonzero(np.hypot(*(self.p - q).T) < r)


def follow(lines, out):
    """where a state border runs down a river, it is drawn on the river's own line (12/27/2026: from two sources, they
    wandered side by side, up to a whole bend apart). A border's points take the river's from the first to the last place
    the two meet; whatever borders ended at the old place end at the new one"""
    near_, reach = 9.0, 1.0                                                  # km a border may stand off its river; km that counts as meeting it
    rivers = [i for i, l in enumerate(lines) if l[0] == 3]
    if not rivers:
        return out
    pts = np.concatenate([out[i] for i in rivers]); who = np.concatenate([np.full(len(out[i]), i) for i in rivers]); at = np.concatenate([np.arange(len(out[i])) for i in rivers])
    tree = Near(pts); trees = {i: Near(out[i]) for i in rivers}; length = lambda p: float(np.hypot(*np.diff(p, axis=0).T).sum())
    moved, total, done = {}, 0, 0
    for n, (k, _, p0) in enumerate(lines):
        if k != 1:
            continue
        p = out[n]; d, j = tree.query(p); river = np.where(d < near_, who[j], -1); new, last, i = [], 0, 0; step = SMOOTH[1][0]
        while i < len(p):
            r = river[i]; e = i
            if r < 0:
                i += 1; continue
            gap = 0; m = i; far = trees[r].query(p[i:i + 4000])[0]                                                 # a run beside one river, over gaps of up to 12 km
            while m < len(p) and gap * step < 12:
                if m - i < len(far) and far[m - i] < near_: e, gap = m, 0
                else: gap += 1
                m += 1
            dr, jr = trees[r].query(p[i:e + 1]); total += (e - i) * step; meets = np.flatnonzero(dr < reach)
            if len(meets) and (meets[-1] - meets[0]) * step > 10:
                a, b = i + int(meets[0]), i + int(meets[-1]); u, v = int(jr[meets[0]]), int(jr[meets[-1]])
                own = out[r][u:v + 1] if v >= u else out[r][v:u + 1][::-1]
                if len(own) > 2 and .4 < length(own) / length(p[a:b + 1]) < 2.2 and Near(p[a:b + 1]).query(own)[0].max() < near_ + 6:
                    if a * step < 6: moved[tuple(np.round(p[0], 1))] = own[0]; a = 0
                    if (len(p) - 1 - b) * step < 6: moved[tuple(np.round(p[-1], 1))] = own[-1]; b = len(p) - 1
                    new += [p[last:a], own]; last = b + 1; done += (b - a) * step; i = b + 1; continue
            i = e + 1
        if new: out[n] = np.concatenate([*new, p[last:]])
    for n, (k, _, p0) in enumerate(lines):
        if k == 1:
            for e in (0, -1):
                to = moved.get(tuple(np.round(p0[e], 1)))
                if to is not None and np.hypot(*(out[n][e] - to)) > .05: out[n] = np.r_[[to], out[n]] if e == 0 else np.r_[out[n], [to]]
    print(f'borders beside a river: {total:.0f} km, {done:.0f} km now on its line'); return out


def sources(got):
    """the ends of a river that touch no other river and no shore: it thins out toward them"""
    out, wet = [], [p for k, _, p in got if k in (2, 3)]
    dense = [resample(p, .5) for p in wet]; ids = np.concatenate([np.full(len(p), i) for i, p in enumerate(dense)]); tree = Near(np.concatenate(dense)); n = -1
    for k, s, p in got:
        n += k in (2, 3)
        if k == 3:
            for e, bit in ((0, 16), (-1, 32)):
                if all(ids[j] == n for j in tree.within(p[e], 3.0)): k |= bit
        out.append((k, s, p))
    return out


def shaped(lines):
    """smoothed, and every line that ended on another's side still ends on it"""
    def nearest(q, p):
        d = np.diff(p, axis=0); L = np.maximum((d * d).sum(1), 1e-9)
        t = np.clip(((q - p[:-1]) * d).sum(1) / L, 0, 1); f = p[:-1] + t[:, None] * d
        e = np.hypot(*(f - q).T); i = int(e.argmin()); return e[i], f[i]
    out = [smooth(p, k) for k, _, p in lines]; tied = set()
    boxes = np.array([[*p.min(0) - 1, *p.max(0) + 1] for *_, p in lines])
    for i, (k, _, p) in list(enumerate(lines)) * 3:                          # a line moved to its trunk may itself carry a branch
        for e in (0, -1):
            q = p[e]
            best = (0.7, None)
            for j in np.flatnonzero((boxes[:, 0] < q[0]) & (boxes[:, 1] < q[1]) & (boxes[:, 2] > q[0]) & (boxes[:, 3] > q[1])):
                o = lines[j][2]
                if j == i or lines[j][0] != k or min(np.hypot(*(o[0] - q)), np.hypot(*(o[-1] - q))) < 0.5:
                    continue
                d = nearest(q, o)[0]
                if d < best[0]: best = (d, j)
            if best[1] is not None:
                j = best[1]; tied.add((i, e, j))
                move = nearest(out[i][e], out[j])[1] - out[i][e]
                w = np.clip(1 - np.arange(len(out[i])) * SMOOTH[k][0] / min(12, 0.8 * SMOOTH[k][0] * (len(out[i]) - 1)), 0, 1)
                out[i] = out[i] + (w if e == 0 else w[::-1])[:, None] * move
    out = follow(lines, out)
    out = [simplify(x, tolerance(x, k)) for (k, *_), x in zip(lines, out)]
    for i, e, j in tied:                                                     # and on the line as it is drawn
        out[i][e] = nearest(out[i][e], out[j])[1]
    return [(k, s, x) for (k, s, _), x in zip(lines, out)]


# power lines. Circuits that share one set of towers are listed once each: the second is dropped
seen = set()
for f in sorted((RAW / 'hifld_lines').glob('page_*.geojson')):
    for ft in json.loads(f.read_text(encoding='utf-8'))['features']:
        pr = ft.get('properties') or {}
        kv = float(pr.get('VOLTAGE') or 0)
        if kv < 220 or str(pr.get('STATUS', '')).upper().startswith(('NOT', 'PROPOSED', 'UNDER')):
            continue
        for ll in parts(ft.get('geometry'), LINE):
            w = world(ll); k = tuple(sorted(tuple(np.round(w[i] / 1.5).astype(int)) for i in (0, len(w) // 2, -1)))
            if k in seen:
                continue
            seen.add(k); add(0, 255 if kv >= 500 else 215 if kv >= 345 else 100, ll)
# state borders: the arcs two states share, from the topology the page draws its states from
topo = json.loads((ROOT / 'node_modules' / 'us-atlas' / 'states-10m.json').read_text())
sc, tr = np.array(topo['transform']['scale']), np.array(topo['transform']['translate'])
arcs = [np.cumsum(np.array(a), 0) * sc + tr for a in topo['arcs']]
use = {}
for g in topo['objects']['states']['geometries']:
    if g['id'] in ('02', '15', '60', '66', '69', '72', '78'):
        continue
    for poly in ([g['arcs']] if g['type'] == 'Polygon' else g['arcs']):
        for ring in poly:
            for i in ring:
                use[i if i >= 0 else ~i] = use.get(i if i >= 0 else ~i, 0) + 1
for i, n in use.items():
    if n > 1:
        add(1, 255, arcs[i])
for f in ne('ne_10m_admin_0_boundary_lines_land'):
    for ll in parts(f['geometry'], LINE):
        if near(ll):
            add(1, 230, ll)
# the coast and the large lakes' shores
for name, floor in (('ne_10m_land', 60), ('ne_10m_lakes', LAKE_KM2)):
    for f in ne(name):
        for ll in parts(f['geometry'], POLY):
            if not near(ll):
                continue
            w = world(ll); a = abs(np.dot(w[:-1, 0], w[1:, 1]) - np.dot(w[1:, 0], w[:-1, 1])) / 2
            if a >= floor:
                add(2, 255, ll)

# the rivers the ground picture holds at 1.5 km a pixel (Natural Earth, the same files), so they read as rivers close in
# (close-up review L0.5, 12/27/2026). Only within 700 km of a campus: they are drawn close in and nowhere else.
home = world(CAMPUSES)
for name in ('ne_10m_rivers_lake_centerlines', 'ne_10m_rivers_north_america'):
    for f in ne(name):
        pr = f['properties']; rank = pr.get('scalerank') or 9; g = f['geometry']
        if rank > (9 if 'america' in name else 8) or not g or pr.get('featurecla') == 'Lake Centerline':
            continue
        for ll in parts(g, LINE):
            if near(ll):
                w = world(ll)
                if min(np.hypot(*(w - c).T).min() for c in home) < 700:
                    add(3, {0: 255, 1: 255, 2: 240, 3: 220, 4: 200, 5: 180, 6: 150}.get(int(rank), 110), ll)

got = shaped(network([g for g in got if g[0] == 0]) + joined([g for g in got if g[0]]))
got.sort(key=lambda g: g[0])
got = sources(got)
n = sum(len(p) for *_, p in got)
buf = b'IFL1' + struct.pack('<II', len(got), n) + b''.join(struct.pack('<HBB', len(p), k, s) for k, s, p in got)
q = np.concatenate([p for *_, p in got])
q = np.stack([(q[:, 0] - X0) / (X1 - X0), (q[:, 1] - Z0) / (Z1 - Z0)], 1) * 2 - 1
buf += np.round(q * 32767).astype('<i2').tobytes()
OUT.write_bytes(buf)
for k, name in enumerate(('power lines', 'borders', 'coast', 'rivers')):
    g = [p for kk, _, p in got if kk & 15 == k]
    print(f'{name}: {len(g)} lines, {sum(len(p) - 1 for p in g)} segments')
print(f'{OUT.name}: {len(buf) / 1024:.0f} KB')
