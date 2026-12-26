"""The Scale across map's lines as vectors (12/25/2026, close-up review L0.9: drawn from a 4096-pixel picture of a
6,144 km map, state borders and transmission lines showed as staircases).

Reads the same public sources the ground pictures were baked from (tools/across-ground.py): HIFLD transmission lines of
220 kV and up, Natural Earth 1:10m country borders, coast and large lakes, us-atlas state borders. Projects them into
the site's map frame, drops what the picture dropped, smooths each line and writes one small file. The sources are
polylines: the borders' rivers are a corner every few km, and a transmission line follows the section roads in right-angle
steps, so close in they drew as zigzags and stairs. SMOOTH says how far a line may move from its source and over what
length its bends are rounded; the points then follow the curve closely round the campuses and loosely far from them.

  public/textures/across/lines.bin
    'IFL1', uint32 number of polylines, uint32 number of points
    per polyline: uint16 points, uint8 kind (0 power line, 1 border, 2 coast), uint8 strength (0-255)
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
SMOOTH = {0: (1.0, 3.5, 14.0, 3.0), 1: (0.5, 2.0, 5.0, 2.0), 2: (0.7, 1.5, 3.0, 1.2)}
# km the drawn points may leave the smoothed line by, near a campus and far from all of them, and where the one gives way to the other
TOL, REACH = {0: (0.06, 1.0), 1: (0.06, 0.8), 2: (0.3, 1.4)}, (220.0, 560.0)
# src/model/sites.ts PLACES and DEFAULT_PLACE: where a camera comes close (the plants stand round the home campus)
CAMPUSES = [(-99.75, 32.45), (-90.06, 35.05), (-84.46, 33.45), (-87.88, 42.71), (-91.75, 32.47), (-86.51, 41.7), (-82.76, 40.07), (-84.4, 39.3)]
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


def smooth(p, kind):
    """drawn tight inside a tube round its source, as a string in a pipe, then its bends rounded; the ends stay"""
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


def shaped(lines):
    """smoothed, and every line that ended on another's side still ends on it"""
    def nearest(q, p):
        d = np.diff(p, axis=0); L = np.maximum((d * d).sum(1), 1e-9)
        t = np.clip(((q - p[:-1]) * d).sum(1) / L, 0, 1); f = p[:-1] + t[:, None] * d
        e = np.hypot(*(f - q).T); i = int(e.argmin()); return e[i], f[i]
    out = [smooth(p, k) for k, _, p in lines]
    boxes = np.array([[*p.min(0) - 1, *p.max(0) + 1] for *_, p in lines])
    for i, (k, _, p) in enumerate(lines):
        for e in (0, -1):
            q = p[e]
            for j in np.flatnonzero((boxes[:, 0] < q[0]) & (boxes[:, 1] < q[1]) & (boxes[:, 2] > q[0]) & (boxes[:, 3] > q[1])):
                o = lines[j][2]
                if j == i or lines[j][0] != k or min(np.hypot(*(o[0] - q)), np.hypot(*(o[-1] - q))) < 0.5 or nearest(q, o)[0] > 0.7:
                    continue
                move = nearest(out[i][e], out[j])[1] - out[i][e]
                w = np.clip(1 - np.arange(len(out[i])) * SMOOTH[k][0] / 12, 0, 1)
                out[i] = out[i] + (w if e == 0 else w[::-1])[:, None] * move
                break
    return [(k, s, simplify(x, tolerance(x, k))) for (k, s, _), x in zip(lines, out)]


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

got = shaped(joined(got))
got.sort(key=lambda g: g[0])
n = sum(len(p) for *_, p in got)
buf = b'IFL1' + struct.pack('<II', len(got), n) + b''.join(struct.pack('<HBB', len(p), k, s) for k, s, p in got)
q = np.concatenate([p for *_, p in got])
q = np.stack([(q[:, 0] - X0) / (X1 - X0), (q[:, 1] - Z0) / (Z1 - Z0)], 1) * 2 - 1
buf += np.round(q * 32767).astype('<i2').tobytes()
OUT.write_bytes(buf)
for k, name in enumerate(('power lines', 'borders', 'coast')):
    g = [p for kk, _, p in got if kk == k]
    print(f'{name}: {len(g)} lines, {sum(len(p) - 1 for p in g)} segments')
print(f'{OUT.name}: {len(buf) / 1024:.0f} KB')
