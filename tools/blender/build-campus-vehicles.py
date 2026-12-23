"""Campus vehicles for a low camera: three generic cars (a saloon, a small SUV, a pickup) at two levels of detail, and
a tractor with a box trailer. Representative shapes only: no make, no badge, no word, no livery.

Run:  blender -b --factory-startup -P tools/blender/build-campus-vehicles.py
then: node tools/compress-models.mjs public/models/campus-vehicles.glb

Viewer axes: x forward, y up, z to the side, metres. Cars face +x. The truck's cab faces -x, as the catalog's truck
does (the viewer turns both the same way). Only the +z half of each vehicle is stored: the viewer mirrors it
(src/scenes/campus-blender-vehicles.js), which halves the download. One mesh per finish; the viewer reads a finish by
its material's name.

How a car body is made. It is one skin: a row of cross-sections from tail to nose. Every section runs through the same
seven bands, from the centre line of the roof down and round to the centre line of the floor:
  0 top (bonnet, windscreen, roof, rear glass, boot lid)   1 roof rail or wing edge   2 side glass
  3 shoulder   4 body side   5 sill turn-under (the wheel arch's lip over a wheel)   6 floor (the wheel tunnel over a wheel)
The side glass has no height where there is no cabin, so the band closes up along the bonnet. Windows, pillars and
cladding are cells of that skin given another finish, so they meet with no gap at any distance. Lamps, shut lines and
handles are small patches laid a millimetre or two over the skin (level 0), which only the near camera sees.
"""
import bpy, bmesh, math, json, pathlib, sys
from types import SimpleNamespace as NS

HERE = pathlib.Path(__file__).resolve().parent; ROOT = HERE.parent.parent
for o in list(bpy.data.objects): bpy.data.objects.remove(o, do_unlink=True)
for m in list(bpy.data.meshes): bpy.data.meshes.remove(m)
for m in list(bpy.data.materials): bpy.data.materials.remove(m)
S = bpy.context.scene; S.unit_settings.system = 'METRIC'

# ---------- finishes (the viewer keys its own table by these names: campus-vehicles.js FINISH) ----------
FINISH = {
    'paint':  ('Vehicle body paint', (.48, .55, .58), .48, .42, 0),       # the catalog car's pearl; the viewer tints it per car
    'glass':  ('Vehicle glass', (.03, .045, .06), .9, .08, 0),
    'trim':   ('Vehicle black trim', (.02, .022, .025), 0, .55, 0),
    'tyre':   ('Vehicle tyre', (.012, .013, .015), 0, .85, 0),
    'alloy':  ('Vehicle alloy wheel', (.55, .57, .6), .9, .3, 0),
    'dark':   ('Vehicle underbody', (.008, .009, .01), 0, .9, 0),
    'head':   ('Vehicle headlamp lens', (.62, .65, .7), .9, .1, 0),
    'tail':   ('Vehicle tail lamp lens', (.35, .02, .02), .2, .2, 0),
    'amber':  ('Vehicle amber marker', (.6, .3, .03), .1, .3, 0),
    'plate':  ('Vehicle blank plate', (.6, .6, .58), 0, .5, 0),
    'bright': ('Vehicle bright trim', (.6, .62, .65), .9, .2, 0),
    'cab':    ('Vehicle cab paint', (.8, .82, .83), .25, .28, 0),         # the catalog tractor's pearl white
    'panel':  ('Vehicle trailer panel', (.72, .77, .76), .3, .39, 0),     # the catalog trailer's white
    'steel':  ('Vehicle galvanized steel', (.42, .45, .47), .8, .42, 0),
}
MAT = {}
def material(key):
    if key not in MAT:
        name, c, metal, rough, emission = FINISH[key]
        m = bpy.data.materials.new(name); m.use_nodes = True; m.diffuse_color = (*c, 1)
        p = m.node_tree.nodes.get('Principled BSDF')
        p.inputs['Base Color'].default_value = (*c, 1); p.inputs['Metallic'].default_value = metal; p.inputs['Roughness'].default_value = rough
        MAT[key] = m
    return MAT[key]

# ---------- small maths ----------
def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def add(a, b): return (a[0] + b[0], a[1] + b[1], a[2] + b[2])
def mul(a, k): return (a[0] * k, a[1] * k, a[2] * k)
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
def norm(a):
    l = math.sqrt(dot(a, a)) or 1
    return (a[0] / l, a[1] / l, a[2] / l)
def newell(pts):
    n = [0, 0, 0]
    for i, p in enumerate(pts):
        q = pts[(i + 1) % len(pts)]
        n[0] += (p[1] - q[1]) * (p[2] + q[2]); n[1] += (p[2] - q[2]) * (p[0] + q[0]); n[2] += (p[0] - q[0]) * (p[1] + q[1])
    return tuple(n)
def lerp(a, b, t): return a + (b - a) * t
def smooth(a, b, x):
    t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t)
def bez(p0, c, p1, t): return tuple(p0[k] * (1 - t) ** 2 + 2 * c[k] * t * (1 - t) + p1[k] * t * t for k in range(len(p0)))

class Line:
    """y(x) along a polyline whose corners may be rounded. Keys are (x, y) or (x, y, r): r is how far along x each
    side of the corner the rounding reaches (0 keeps the corner sharp)."""
    def __init__(self, keys):
        pts = [(k[0], k[1]) for k in keys]; rs = [(k[2] if len(k) > 2 else 0) for k in keys]
        self.pieces = []; cur = pts[0]
        for i in range(1, len(pts) - 1):
            a, p, b, r = pts[i - 1], pts[i], pts[i + 1], rs[i]
            if r <= 0: self.pieces.append(('L', cur, p)); cur = p; continue
            da = min(r, (p[0] - a[0]) * .5); db = min(r, (b[0] - p[0]) * .5)
            p0 = (p[0] - da, p[1] - (p[1] - a[1]) * da / (p[0] - a[0])); p2 = (p[0] + db, p[1] + (b[1] - p[1]) * db / (b[0] - p[0]))
            self.pieces.append(('L', cur, p0)); self.pieces.append(('Q', p0, p, p2)); cur = p2
        self.pieces.append(('L', cur, pts[-1]))
        self.x0, self.x1 = pts[0][0], pts[-1][0]
    def __call__(self, x):
        x = max(self.x0, min(self.x1, x))
        for piece in self.pieces:
            a, b = piece[1], piece[-1]
            if x > b[0] + 1e-9: continue
            if piece[0] == 'L' or b[0] - a[0] < 1e-9:
                return a[1] if b[0] - a[0] < 1e-9 else lerp(a[1], b[1], (x - a[0]) / (b[0] - a[0]))
            _, p0, c, p2 = piece
            qa = p0[0] - 2 * c[0] + p2[0]; qb = 2 * (c[0] - p0[0]); qc = p0[0] - x
            t = -qc / qb if abs(qa) < 1e-9 else (-qb + math.sqrt(max(0, qb * qb - 4 * qa * qc))) / (2 * qa)
            return bez(p0, c, p2, max(0, min(1, t)))[1]
        return self.pieces[-1][-1][1]
    def breaks(self, n):
        """x of every corner, and n points inside every rounding: the sections a skin needs to follow the line"""
        out = []
        for piece in self.pieces:
            out.append(piece[1][0])
            if piece[0] == 'Q': out.extend(lerp(piece[1][0], piece[3][0], (k + 1) / (n + 1)) for k in range(n))
        out.append(self.x1); return out

def tipdrop(d, a, p=2.0):
    """1 at the tip (d = 0) easing to 0 at distance a: a quarter of a superellipse, upright at the tip"""
    if d >= a: return 0.0
    if d <= 0: return 1.0
    return 1 - (1 - (1 - d / a) ** p) ** (1 / p)

# ---------- an assembly: faces per finish, in viewer coordinates ----------
class Asm:
    def __init__(self, name): self.name = name; self.parts = {}; self.grids = 0
    def part(self, key): return self.parts.setdefault(key, ([], []))
    def poly(self, key, pts, hint=None):
        """one flat face; hint: a direction its front must face"""
        n = newell(pts)
        if dot(n, n) < 1e-16: return
        if hint is not None and dot(n, hint) < 0: pts = list(reversed(pts))
        V, F = self.part(key); k = len(V); V.extend(pts); F.append(tuple(range(k, k + len(pts))))
    def grid(self, P, finish, flip=False):
        """P[i][j]: a sheet of points. finish(i, j): the finish of cell (i, j), or None for no face. Fronts face
        (P[i][j+1]-P[i][j]) x (P[i+1][j]-P[i][j])."""
        self.grids += 1; index = {}
        for i in range(len(P) - 1):
            for j in range(len(P[0]) - 1):
                key = finish(i, j) if callable(finish) else finish
                if not key: continue
                V, F = self.part(key); face = []
                corners = ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)) if flip else ((i, j), (i, j + 1), (i + 1, j + 1), (i + 1, j))
                for a, b in corners:
                    k = (self.grids, key, a, b)
                    if k not in index: index[k] = len(V); V.append(P[a][b])
                    if all(max(abs(V[index[k]][c] - V[u][c]) for c in range(3)) > 2e-5 for u in face): face.append(index[k])
                if len(face) >= 3 and dot(*(newell([V[u] for u in face]),) * 2) > 1e-14: F.append(tuple(face))
    def lathe(self, key, profile, centre, n, axis='z'):
        """turn (radius, offset along the axle) round an axle through centre. Walk the profile so the outside is on the left:
        out along the inner face, across the tread toward +axis, back in along the outer face."""
        cx, cy, cz = centre; P = []
        for k in range(n + 1):
            a = 2 * math.pi * (k % n) / n; row = []
            for r, d in profile: row.append((cx + r * math.cos(a), cy + r * math.sin(a), cz + d))
            P.append(row)
        self.grid(P, key, flip=True)
    def box(self, key, lo, hi, skip=''):
        """axis-aligned box; skip: letters of faces to leave out, from x X y Y z Z (small letter = low side)"""
        x0, y0, z0 = lo; x1, y1, z1 = hi
        faces = {'x': ([(x0, y0, z0), (x0, y0, z1), (x0, y1, z1), (x0, y1, z0)], (-1, 0, 0)), 'X': ([(x1, y0, z0), (x1, y0, z1), (x1, y1, z1), (x1, y1, z0)], (1, 0, 0)),
                 'y': ([(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)], (0, -1, 0)), 'Y': ([(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)], (0, 1, 0)),
                 'z': ([(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)], (0, 0, -1)), 'Z': ([(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)], (0, 0, 1))}
        for f, (pts, hint) in faces.items():
            if f not in skip: self.poly(key, pts, hint)
    def bar(self, key, a, b, w, h, skip=''):
        """a box of section w (across) by h (up) from point a to point b; its ends are left open unless they show"""
        d = norm(sub(b, a)); up = (0, 1, 0) if abs(d[1]) < .95 else (1, 0, 0)
        side = norm(cross(d, up)); up = norm(cross(side, d))
        ring = lambda p: [add(add(p, mul(side, sx * w / 2)), mul(up, sy * h / 2)) for sx, sy in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        A, B = ring(a), ring(b)
        for k in range(4):
            q = [A[k], A[(k + 1) % 4], B[(k + 1) % 4], B[k]]; mid = mul(add(add(q[0], q[1]), add(q[2], q[3])), .25)
            self.poly(key, q, sub(mid, mul(add(a, b), .5)))
        if 'a' not in skip: self.poly(key, A, mul(d, -1))
        if 'b' not in skip: self.poly(key, B, d)
    def blob(self, key, centre, radii, nu=10, nv=6, half=None):
        """an ellipsoid; half='z+' keeps the half that looks toward +z"""
        P = []
        for i in range(nu + 1):
            a = 2 * math.pi * (i % nu) / nu; row = []
            for j in range(nv + 1):
                b = math.pi * j / nv
                row.append((centre[0] + radii[0] * math.sin(b) * math.cos(a), centre[1] + radii[1] * math.cos(b), centre[2] + radii[2] * math.sin(b) * math.sin(a)))
            P.append(row)
        self.grid(P, key, flip=True)
    def build(self, root):
        holder = bpy.data.objects.new(self.name, None); S.collection.objects.link(holder); holder.parent = root
        tris = 0
        for key, (V, F) in self.parts.items():
            if not F: continue
            me = bpy.data.meshes.new(f'{self.name} {FINISH[key][0]}')
            # viewer x, y up, z  ->  Blender x, -z, z up; to half a millimetre, which the compressor packs far smaller
            me.from_pydata([(round(p[0] * 2048) / 2048, -round(p[2] * 2048) / 2048, round(p[1] * 2048) / 2048) for p in V], [], F); me.update()
            bm = bmesh.new(); bm.from_mesh(me)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
            bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-6)
            bmesh.ops.triangulate(bm, faces=bm.faces)
            bm.to_mesh(me); bm.free()
            me.materials.append(material(key))
            me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(40)); me.update()
            ob = bpy.data.objects.new(me.name, me); S.collection.objects.link(ob); ob.parent = holder
            tris += len(me.polygons)
        return tris

# ---------- wheels ----------
def car_wheel(A, c, R, w, rr, lod, spokes=5):
    """a road wheel on the +z side: its outer face looks toward +z. R tyre radius, w tyre width, rr rim radius."""
    h = w / 2
    if lod:
        A.lathe('tyre', [(0, -h), (R - .03, -h), (R, -h + .03), (R, h - .03), (R - .03, h), (rr, h - .01)], c, 12)
        A.lathe('alloy', [(rr, h - .01), (rr - .025, h - .035), (rr * .45, h - .05), (0, h - .04)], c, 12)
        return
    n = 24
    A.lathe('tyre', [(0, -h), (R - .04, -h), (R - .012, -h + .02), (R, -h + .045), (R, h - .045), (R - .012, h - .02), (R - .04, h), (rr + .02, h - .002), (rr, h - .014)], c, n)
    A.lathe('alloy', [(rr, h - .014), (rr - .012, h - .008), (rr - .022, h - .02), (rr - .03, h - .10)], c, n)
    A.lathe('dark', [(rr - .03, h - .10), (0, h - .10)], c, n)
    A.lathe('alloy', [(.062, h - .10), (.062, h - .058), (.048, h - .042), (0, h - .042)], c, 12)
    for k in range(spokes):
        a = 2 * math.pi * (k + .25) / spokes; ca, sa = math.cos(a), math.sin(a)
        at = lambda r, s, d: (c[0] + r * ca - s * sa, c[1] + r * sa + s * ca, c[2] + d)
        r0, r1, w0, w1, d0, d1, t = .05, rr - .024, .03, .045, h - .05, h - .024, .034
        A.poly('alloy', [at(r0, -w0, d0), at(r1, -w1, d1), at(r1, w1, d1), at(r0, w0, d0)], (0, 0, 1))
        for s in (-1, 1):
            A.poly('alloy', [at(r0, s * w0, d0), at(r1, s * w1, d1), at(r1, s * w1, d1 - t), at(r0, s * w0, d0 - t)], (-s * sa, s * ca, 0))

# ---------- a car ----------
class Car:
    def __init__(self, sp, lod):
        self.sp = sp; self.lod = lod; self.cache = {}
        self.top = Line(sp.top); self.belt = Line(sp.belt); self.rocker = Line(sp.rocker)
        self.nose, self.tail = sp.top[-1][0], sp.top[0][0]
    def arch(self, x):
        sp = self.sp; best = None
        for xw in (sp.xf, sp.xr):
            d = abs(x - xw)
            if d <= sp.Ra + 1e-6: best = sp.R + math.sqrt(max(0, sp.Ra ** 2 - d * d))
        return best
    def width(self, x):
        sp = self.sp
        return sp.W - (sp.W - sp.wn) * tipdrop(self.nose - x, sp.an, 2.4) - (sp.W - sp.wt) * tipdrop(x - self.tail, sp.at, 2.4)
    def frame(self, x):
        k = round(x * 1e5)
        if k in self.cache: return self.cache[k]
        sp = self.sp; rr = sp.rail
        yt = self.top(x) - sp.dn * tipdrop(self.nose - x, sp.dan) - sp.dt * tipdrop(x - self.tail, sp.dat)
        yb = min(self.belt(x), yt - rr - .004)
        c = min(yt - yb - rr, sp.crown); hg = yt - c - rr - yb          # hg: the side glass's height here (0 with no cabin)
        g = smooth(0, .08, hg); ws = self.width(x); inset = lerp(.03, sp.inset, g)
        P3 = (yb, ws - inset); P2 = (yb + hg, P3[1] - sp.tumble * hg); wt = P2[1] - .8 * rr
        bot = self.rocker(x); arch = self.arch(x); inarch = arch is not None and arch > bot
        if inarch: bot = arch
        P4 = (yb - .055, ws)
        P5 = (min(bot + .022, P4[0] - .01), ws - .004) if inarch else (min(bot + .10, P4[0] - .02), ws - .012)
        P6 = (bot, ws - .035) if inarch else (bot, ws - .10)
        bed = sp.bed and sp.bed[0] <= x <= sp.bed[1]
        f = NS(yt=yt, yb=yb, c=c, hg=hg, ws=ws, wt=wt, P1=(yt - c, wt), P2=P2, P3=P3, P4=P4, P5=P5, P6=P6, inarch=inarch, bed=bed, rr=rr)
        self.cache[k] = f; return f
    def sec(self, x, v):
        """the skin: section x, ring position v (band number plus how far through the band)"""
        f = self.frame(x); b = min(int(v), 6); t = v - b; sp = self.sp
        if b == 0:
            if f.bed:
                tb, tw, floor = sp.bed[2], .02, sp.bed[3]
                if t <= tb: y, z = floor, f.wt * t
                elif t < tb + tw: y, z = lerp(floor, f.yt, (t - tb) / tw), f.wt * (tb + (t - tb) * .2)
                else: y, z = f.yt, f.wt * lerp(tb + tw * .2, 1, (t - tb - tw) / (1 - tb - tw))
            else: y, z = f.yt - f.c * t * t, f.wt * t
        elif b == 1: y, z = bez(f.P1, (f.P1[0], f.P2[1]), f.P2, t)
        elif b == 2: y, z = lerp(f.P2[0], f.P3[0], t), lerp(f.P2[1], f.P3[1], t)
        elif b == 3: y, z = bez(f.P3, (f.P3[0] - .004, f.P4[1] - .004), f.P4, t)
        elif b == 4: y, z = lerp(f.P4[0], f.P5[0], t), lerp(f.P4[1], f.P5[1], t) + sp.bulge * math.sin(math.pi * t)
        elif b == 5: y, z = bez(f.P5, (f.P6[0] + .01, f.P5[1]), f.P6, t)
        else: y, z = f.P6[0], f.P6[1] * (1 - t)
        return (x, y, z)
    def normal(self, x, v):
        e = 2e-3; x0 = max(self.tail, x - e); x1 = min(self.nose, x + e); v0 = max(0, v - .02); v1 = min(7, v + .02)
        return norm(cross(sub(self.sec(x, v1), self.sec(x, v0)), sub(self.sec(x1, v), self.sec(x0, v))))
    def patch(self, A, key, x0, x1, v0, v1, nx, nv, off):
        """a piece of the skin lifted off it by `off`: a lamp, a shut line, a handle"""
        P = []
        for i in range(nx + 1):
            x = lerp(x0, x1, i / nx); row = []
            for j in range(nv + 1):
                v = lerp(v0, v1, j / nv); row.append(add(self.sec(x, v), mul(self.normal(x, v), off)))
            P.append(row)
        A.grid(P, key)
    def finish(self, x, v):
        sp = self.sp
        if v >= 6: return 'dark'
        if v >= 5: return 'trim' if sp.cladding or self.frame(x).inarch else 'paint'
        if self.lod and 3 <= v < 4.2:                       # level 1: the corner lamps are cells of the skin
            if x > self.nose - sp.headlamp[0]: return 'head'
            if x < self.tail + sp.taillamp[0]: return 'tail'
        if v >= 4: return 'trim' if sp.cladding and v > 4.72 else 'paint'
        cabin = sp.xC < x < sp.xA
        if v >= 3: return 'trim' if cabin and v < 3.4 and not self.lod else 'paint'
        if v >= 2:
            if not cabin: return 'paint'
            return 'trim' if any(abs(x - p) < sp.pillar for p in sp.pillars) else 'glass'
        if v >= 1: return 'paint'
        if sp.bed and sp.bed[0] < x < sp.bed[1] and v < sp.bed[2] + .02: return 'trim'
        if sp.xfh < x < sp.xcowl or sp.xdeck < x < sp.xrh: return 'glass' if v < .92 else 'paint'
        if sp.xcowl <= x < sp.xcowl + .05 and v < .92: return 'trim'
        return 'paint'
    def stations(self):
        sp = self.sp; lod = self.lod; xs = set()
        tips = [0, .004, .012, .026, .046, .072, .105, .15, .21, .29, .39, .5, .62] if not lod else [0, .025, .1, .3]
        for d in tips:
            if d <= max(sp.an, sp.dan) + .08: xs.add(self.nose - d)
            if d <= max(sp.at, sp.dat) + .08: xs.add(self.tail + d)
        if lod: xs.update(k[0] for k in sp.top)
        else:
            for line in (self.top, self.belt, self.rocker): xs.update(line.breaks(3))
        xs.update((self.nose - sp.headlamp[0], self.tail + sp.taillamp[0]))
        n = 5 if lod else 16
        for xw in (sp.xf, sp.xr):
            xs.update(xw + sp.Ra * math.cos(math.pi * k / n) for k in range(n + 1)); xs.update((xw - sp.Ra - .004, xw + sp.Ra + .004))
        xs.update((sp.xA, sp.xC, sp.xfh, sp.xcowl, sp.xcowl + .05, sp.xrh, sp.xdeck))
        for p in sp.pillars: xs.update((p - sp.pillar, p + sp.pillar))
        if sp.bed: xs.update((sp.bed[0], sp.bed[1]))
        xs = sorted(x for x in xs if self.tail - 1e-9 <= x <= self.nose + 1e-9); out = [xs[0]]
        for x in xs[1:]:
            if x - out[-1] < (.02 if lod else .003): continue
            gap = x - out[-1]; step = 1.2 if lod else .22
            if gap > step:
                k = math.ceil(gap / step); x0 = out[-1]; out.extend(x0 + gap * (q + 1) / k for q in range(k - 1))
            out.append(x)
        out[-1] = self.nose
        return out
    def ring(self):
        sp = self.sp
        if self.lod: v = [0, .5, .92, 1, 2, 3, 4, 4.2, 5, 6, 7]
        else: v = [0, .2, .4, .6, .78, .92, 1, 1.33, 1.67, 2, 2.5, 3, 3.4, 4, 4.24, 4.48, 4.72, 5, 5.5, 6, 7]
        if sp.cladding and self.lod: v.append(4.72)
        if sp.bed: v = [t for t in v if not (sp.bed[2] - .12 < t < 1)] + [sp.bed[2], sp.bed[2] + .02]
        return sorted(set(v))
    def body(self, A):
        xs = self.stations(); vs = self.ring()
        P = [[self.sec(x, v) for v in vs] for x in xs]
        A.grid(P, lambda i, j: self.finish((xs[i] + xs[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2))
        A.poly('paint', [self.sec(self.nose, v) for v in vs], (1, 0, 0))
        A.poly('paint', [self.sec(self.tail, v) for v in vs], (-1, 0, 0))
        return xs, vs

def build_car(name, sp, lod):
    A = Asm(name); C = Car(sp, lod); C.body(A)
    nose, tail = C.nose, C.tail; fn, ft = C.frame(nose), C.frame(tail)
    for xw in (sp.xf, sp.xr):
        car_wheel(A, (xw, sp.R, C.width(xw) - .018 - sp.tw / 2), sp.R, sp.tw, sp.rim, lod, sp.spokes)
    off = .012 if lod else .003
    # ---- lamps: a strip round each corner on the skin, and a bar across the flat of the nose and the tail
    capn = (fn.P6[0], fn.P1[0], fn.P1[1]); capt = (ft.P6[0], ft.P1[0], ft.P1[1])       # bottom, top, half width of the flat
    hl, tl = sp.headlamp, sp.taillamp
    if not lod:                                             # a dark housing a little larger than each lens, under it
        C.patch(A, 'trim', nose - hl[0] - .012, nose - .04, hl[1] - .06, hl[2] + .03, 8, 3, .0015)
        C.patch(A, 'head', nose - hl[0], nose - .05, hl[1], hl[2], 8, 3, off)
        C.patch(A, 'trim', tail + .04, tail + tl[0] + .012, tl[1] - .06, tl[2] + .03, 8, 3, .0015)
        C.patch(A, 'tail', tail + .05, tail + tl[0], tl[1], tl[2], 8, 3, off)
    d = .012 if lod else .006
    if sp.kind == 'pickup':
        A.box('head', (nose - .002, capn[1] - .20, capn[2] - .20), (nose + d, capn[1] - .05, capn[2] - .015), 'x')
        A.box('tail', (tail - d, capt[1] - .34, capt[2] - .13), (tail + .002, capt[1] - .05, capt[2] - .012), 'X')
    else:
        A.box('head', (nose - .002, capn[1] - .115, .2), (nose + d, capn[1] - .025, capn[2] - .01), 'x')
        if not lod:                                         # two lamp units behind the lens: a dark bezel, a bright reflector
            for f in (.27, .73):
                zc = lerp(.2, capn[2] - .01, f)
                A.box('trim', (nose + d - .001, capn[1] - .103, zc - .055), (nose + d + .003, capn[1] - .037, zc + .055), 'x')
                A.box('bright', (nose + d + .002, capn[1] - .09, zc - .034), (nose + d + .006, capn[1] - .05, zc + .034), 'x')
        A.box('tail', (tail - d, capt[1] - .13, 0 if sp.kind == 'saloon' else .34), (tail + .002, capt[1] - .05, capt[2] - .01), 'Xz' if sp.kind == 'saloon' else 'X')
    if lod:
        # the nose's dark intake and the mirror, as plain as they can be
        A.box('trim', (nose - .002, capn[0] + .04, 0), (nose + .01, capn[1] - (.24 if sp.kind == 'pickup' else .11), capn[2] - (.22 if sp.kind == 'pickup' else .1)), 'xz')
        ym = C.frame(sp.xA - .05).yb
        A.box('paint', (sp.xA - .16, ym + .02, C.width(sp.xA) - .03), (sp.xA - .02, ym + .13, C.width(sp.xA) + .13), 'z')
        return A
    # ---- the nose: intake, a blank plate
    if sp.kind == 'pickup':
        A.box('trim', (nose - .002, capn[0] + .16, 0), (nose + .008, capn[1] - .04, capn[2] - .22), 'xz')            # grille
        for k in range(4): A.box('bright', (nose + .006, capn[0] + .2 + k * .075, 0), (nose + .014, capn[0] + .225 + k * .075, capn[2] - .24), 'xz')
        A.box('trim', (nose - .01, capn[0] - .04, 0), (nose + .05, capn[0] + .12, capn[2] + .04), 'z')              # bumper
        A.box('plate', (nose + .05, capn[0] + .0, 0), (nose + .056, capn[0] + .10, .15), 'xz')
    else:
        A.box('trim', (nose - .002, capn[1] - .115, 0), (nose + .005, capn[1] - .025, .2), 'xz')                     # the dark band between the lamps
        A.box('trim', (nose - .002, capn[0] + .035, 0), (nose + .006, capn[0] + .17, capn[2] - .12), 'xz')           # lower intake
        for k in range(3): A.box('dark', (nose + .005, capn[0] + .06 + k * .04, 0), (nose + .009, capn[0] + .072 + k * .04, capn[2] - .14), 'xz')
    # ---- the tail: a blank plate in its recess, a dark valance
    if sp.kind == 'pickup':
        A.box('trim', (tail - .1, capt[0] - .1, 0), (tail + .01, capt[0] + .045, capt[2] + .03), 'z')                 # step bumper
        A.box('plate', (tail - .106, capt[0] - .07, 0), (tail - .1, capt[0] + .03, .15), 'Xz')
        A.box('dark', (tail - .004, capt[0] + .08, capt[2] - .16), (tail + .002, capt[1] - .03, capt[2] - .152), 'X')  # tailgate shut line
        A.box('dark', (tail - .004, capt[0] + .08, 0), (tail + .002, capt[0] + .088, capt[2] - .152), 'Xz')
        A.box('trim', (tail - .012, capt[1] - .16, 0), (tail + .002, capt[1] - .11, .09), 'Xz')                        # handle
    else:
        A.box('plate', (tail - .006, capt[0] + .16, 0), (tail + .002, capt[0] + .27, .26), 'Xz')
        A.box('trim', (tail - .006, capt[0] + .02, 0), (tail + .002, capt[0] + .11, capt[2] - .1), 'Xz')
    # ---- shut lines (level 0): the doors, the bonnet and the boot lid
    for xd in sp.doors: C.patch(A, 'dark', xd - .004, xd + .004, 3.44, 5.7, 1, 10, .0018)
    C.patch(A, 'dark', sp.xcowl + .04, nose - .2, 1.44, 1.56, 10, 1, .0018)
    if sp.kind == 'saloon': C.patch(A, 'dark', tail + .13, sp.xdeck - .03, 1.44, 1.56, 6, 1, .0018)
    for xd in sp.doors[1:]:                                                  # a handle on each door, just behind its leading shut line
        C.patch(A, 'trim', xd + .07, xd + .25, 4.05, 4.13, 3, 1, .011)
    # ---- mirror: a pod on a short arm at the foot of the windscreen pillar
    xm = sp.xA - .09; fm = C.frame(xm); zm = fm.ws
    A.blob('paint', (xm, fm.yb + .085, zm + .1), (.075, .062, .1), 10, 6)
    A.box('glass', (xm - .078, fm.yb + .04, zm + .03), (xm - .07, fm.yb + .13, zm + .17), 'X')
    A.bar('trim', (xm, fm.yb + .05, zm - .06), (xm, fm.yb + .06, zm + .05), .06, .035, 'ab')
    if sp.kind == 'suv':
        A.bar('trim', (sp.xrh + .25, C.frame(sp.xrh + .25).yt - .012, .56), (sp.xfh - .2, C.frame(sp.xfh - .2).yt - .012, .56), .035, .03)   # roof rail
        for xk in (sp.xrh + .3, -.7, sp.xfh - .25): A.box('trim', (xk - .04, C.frame(xk).yt - .05, .545), (xk + .04, C.frame(xk).yt - .02, .575))
    return A

SALOON = NS(kind='saloon', W=.92, wn=.62, an=.6, wt=.68, at=.5, dn=.12, dan=.11, dt=.13, dat=.10,
    top=[(-2.33, .985), (-1.62, 1.04, .10), (-.78, 1.395, .22), (-.15, 1.445, .5), (.40, 1.40, .20), (1.20, .985, .08), (1.80, .92, .3), (2.33, .80)],
    belt=[(-2.33, .93), (-1.6, .99, .2), (-.6, .975, .2), (.5, .955, .2), (1.2, .93, .2), (1.85, .84, .2), (2.33, .74)],
    rocker=[(-2.33, .38), (-2.19, .24, .08), (-1.85, .17, .1), (1.9, .17, .1), (2.20, .21, .06), (2.33, .30)],
    xf=1.42, xr=-1.33, R=.335, tw=.225, rim=.225, Ra=.395, spokes=5, rail=.05, crown=.03, tumble=.5, inset=.07, bulge=.012,
    xA=1.12, xC=-1.02, xcowl=1.20, xfh=.40, xrh=-.78, xdeck=-1.62, pillars=[.02], pillar=.045, doors=[1.03, .02, -.98],
    headlamp=(.36, 3.0, 4.15), taillamp=(.32, 3.0, 4.2), cladding=False, bed=None)
SUV = NS(kind='suv', W=.93, wn=.64, an=.55, wt=.74, at=.35, dn=.13, dan=.12, dt=.10, dat=.06,
    top=[(-2.25, .95), (-2.14, 1.10, .04), (-1.74, 1.60, .08), (-.6, 1.66, .6), (.30, 1.615, .2), (1.14, 1.085, .08), (1.7, 1.03, .3), (2.25, .90)],
    belt=[(-2.25, .98), (-1.9, 1.08, .15), (-.6, 1.07, .2), (1.14, 1.03, .2), (1.8, .95, .2), (2.25, .84)],
    rocker=[(-2.25, .42), (-2.12, .30, .06), (-1.8, .21, .1), (1.85, .21, .1), (2.12, .26, .06), (2.25, .36)],
    xf=1.38, xr=-1.30, R=.36, tw=.235, rim=.235, Ra=.43, spokes=5, rail=.05, crown=.03, tumble=.42, inset=.07, bulge=.012,
    xA=1.06, xC=-1.62, xcowl=1.14, xfh=.30, xrh=-1.74, xdeck=-2.14, pillars=[-.05, -.98], pillar=.045, doors=[.97, -.05, -.95],
    headlamp=(.34, 3.0, 4.12), taillamp=(.26, 3.0, 4.3), cladding=True, bed=None)
PICKUP = NS(kind='pickup', W=.96, wn=.80, an=.28, wt=.91, at=.06, dn=.10, dan=.10, dt=.03, dat=.03,
    top=[(-2.60, 1.22), (-.305, 1.22), (-.30, 1.32), (-.285, 1.70), (-.27, 1.80), (.45, 1.82, .5), (1.05, 1.765, .2), (1.78, 1.24, .08), (2.3, 1.19, .3), (2.75, 1.08)],
    belt=[(-2.6, 1.17), (-.3, 1.17), (.2, 1.20, .2), (1.78, 1.17, .2), (2.3, 1.10, .2), (2.75, 1.0)],
    rocker=[(-2.60, .52), (-2.45, .40, .05), (-2.2, .32, .1), (2.25, .30, .1), (2.6, .36, .06), (2.75, .46)],
    xf=1.80, xr=-1.55, R=.39, tw=.255, rim=.24, Ra=.47, spokes=6, rail=.05, crown=.03, tumble=.36, inset=.06, bulge=.008,
    xA=1.70, xC=-.12, xcowl=1.78, xfh=1.05, xrh=-.285, xdeck=-.30, pillars=[.74], pillar=.05, doors=[1.6, .74, -.14],
    headlamp=(.2, 3.0, 4.2), taillamp=(.05, 3.0, 4.3), cladding=True, bed=(-2.53, -.31, .88, .74))


# ---------- the tractor and its box trailer ----------
# The cab keeps the catalog truck's outline (the same stations: a low rounded nose, a raked wraparound windscreen, a
# roof fairing at trailer height), so the near truck and the far one are the same shape. What is new is what a low
# camera looks for: a door window and shut lines, steps, mirrors, lamps, mudguards over every axle, wheels with rims
# and hubs, a trailer with posts, a rear frame, door seams, lock rods and hinges, landing gear, and underrun bars at
# the sides and the rear. No livery and no words.
class Cab:
    K = [(-9.42, .55, 1.0, .98, .2), (-9.36, .42, 1.25, 1.12, .3), (-9.24, .38, 1.5, 1.2, .4), (-9.05, .38, 1.78, 1.24, .5), (-8.8, .62, 2.08, 1.26, .6),
         (-8.55, 1.05, 2.36, 1.27, .66), (-8.1, 1.05, 2.8, 1.275, .7), (-7.6, 1.05, 3.22, 1.275, .72), (-7.05, 1.05, 3.58, 1.27, .72),
         (-6.45, 1.05, 3.84, 1.265, .7), (-5.8, 1.05, 3.96, 1.26, .62), (-5.1, 1.05, 3.98, 1.26, .55), (-4.72, 1.05, 3.98, 1.26, .5)]
    SILL = 2.1; RB = .12
    def __init__(self): self.tail, self.nose = self.K[0][0], self.K[-1][0]      # "tail" and "nose" here are just the skin's two ends
    def station(self, x):
        K = self.K
        for a, b in zip(K, K[1:]):
            if a[0] <= x <= b[0]:
                t = (x - a[0]) / (b[0] - a[0]); t = t * t * (3 - 2 * t) * .35 + t * .65
                y0, y1, hw, rt = (a[i] + (b[i] - a[i]) * t for i in range(1, 5))
                return y0, y1, hw, min(rt, (y1 - y0) / 2 - .13, hw - .13)
        y0, y1, hw, rt = K[-1][1:] if x > K[-1][0] else K[0][1:]
        return y0, y1, hw, min(rt, (y1 - y0) / 2 - .13, hw - .13)
    def sec(self, x, v):
        """bands: 0 roof, 1 roof corner, 2 side above the window sill, 3 side below it, 4 bottom corner, 5 floor"""
        y0, y1, hw, rt = self.station(x); rb = self.RB; b = min(int(v), 5); t = v - b
        ys = min(y1 - rt, max(self.SILL, y0 + rb))
        if b == 0: y, z = y1, (hw - rt) * t
        elif b == 1: a = math.pi / 2 * (1 - t); y, z = y1 - rt + rt * math.sin(a), hw - rt + rt * math.cos(a)
        elif b == 2: y, z = lerp(y1 - rt, ys, t), hw
        elif b == 3: y, z = lerp(ys, y0 + rb, t), hw
        elif b == 4: a = -math.pi / 2 * t; y, z = y0 + rb + rb * math.sin(a), hw - rb + rb * math.cos(a)
        else: y, z = y0, (hw - rb) * (1 - t)
        return (x, y, z)
    def normal(self, x, v):
        e = 4e-3; x0 = max(self.tail, x - e); x1 = min(self.nose, x + e); v0 = max(0, v - .02); v1 = min(6, v + .02)
        return norm(cross(sub(self.sec(x, v1), self.sec(x, v0)), sub(self.sec(x1, v), self.sec(x0, v))))
    def finish(self, x, v):
        if v >= 5: return 'dark'
        if -8.45 < x < -7.05 and v < 2: return 'glass'                       # the windscreen wraps round into the side
        if -6.98 < x < -6.2 and 1.55 < v < 3: return 'glass'                 # the door window
        return 'cab'
    def body(self, A):
        xs = set(); x = self.K[0][0]
        while x < self.K[-1][0] - 1e-6: xs.add(round(x, 4)); x += .04 if x < -8.9 else .14
        xs.update((self.K[-1][0], -8.45, -7.05, -6.98, -6.2))
        xs = sorted(xs); xs = [x for i, x in enumerate(xs) if i == 0 or x - xs[i - 1] > .012 or x in (-8.45, -7.05, -6.98, -6.2)]
        vs = [0, .25, .5, .75, 1, 1.18, 1.36, 1.55, 1.7, 1.85, 2, 2.5, 3, 3.33, 3.67, 4, 4.5, 5, 6]
        P = [[self.sec(x, v) for v in vs] for x in xs]
        A.grid(P, lambda i, j: self.finish((xs[i] + xs[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2))
        A.poly('cab', [self.sec(xs[0], v) for v in vs], (-1, 0, 0))
        A.poly('cab', [self.sec(xs[-1], v) for v in vs], (1, 0, 0))

def skin_patch(A, Sk, key, x0, x1, v0, v1, nx, nv, off):
    P = []
    for i in range(nx + 1):
        x = lerp(x0, x1, i / nx)
        P.append([add(Sk.sec(x, lerp(v0, v1, j / nv)), mul(Sk.normal(x, lerp(v0, v1, j / nv)), off)) for j in range(nv + 1)])
    A.grid(P, key)

def truck_wheel(A, c, R, w, kind):
    """kind: 'steer' (the hub stands out), 'drive' (the outer wheel of a pair: a deep dish), 'inner' (the tyre alone)"""
    h = w / 2; n = 20; rr = .29
    if kind == 'inner':
        A.lathe('tyre', [(0, -h), (R - .04, -h), (R, -h + .04), (R, h - .04), (R - .04, h), (rr, h)], c, n); return
    A.lathe('tyre', [(0, -h), (R - .05, -h), (R - .012, -h + .025), (R, -h + .05), (R, h - .05), (R - .012, h - .025), (R - .05, h), (rr + .02, h - .004), (rr, h - .02)], c, n)
    if kind == 'steer':
        A.lathe('steel', [(rr, h - .02), (rr - .015, h - .012), (rr - .03, h - .03), (.2, h - .075), (.125, h - .055), (.115, h + .03), (.07, h + .05), (0, h + .055)], c, n)
    else:
        A.lathe('steel', [(rr, h - .02), (rr - .015, h - .012), (rr - .03, h - .03), (rr - .045, h - .15), (.15, h - .16), (.13, h - .05), (.09, h - .03), (0, h - .025)], c, n)
    for k in range(10):                                                       # wheel nuts
        a = 2 * math.pi * k / 10; r = .165 if kind == 'steer' else .19; d = h - .06 if kind == 'steer' else h - .155
        p = (c[0] + r * math.cos(a), c[1] + r * math.sin(a), c[2] + d)
        A.box('steel', (p[0] - .014, p[1] - .014, p[2]), (p[0] + .014, p[1] + .014, p[2] + .028), 'z')

def mudguard(A, x, R, z0, z1, a0=15, a1=165, n=10):
    """a curved guard over a tyre, from angle a0 to a1 (degrees, 0 toward +x)"""
    top = [[(x + R * math.cos(math.radians(lerp(a0, a1, k / n))), .5 + R * math.sin(math.radians(lerp(a0, a1, k / n))), z) for z in (z0, z1)] for k in range(n + 1)]
    under = [[(p[0] * 1 + (x - p[0]) * .04, .5 + (p[1] - .5) * .96, p[2]) for p in row] for row in top]
    A.grid(top, 'trim', flip=True); A.grid(under, 'dark')
    A.grid([[row[1] for row in top], [row[1] for row in under]], 'trim')       # the outer edge

def build_truck(name):
    A = Asm(name); C = Cab(); C.body(A)
    # ---- cab: lamps, shut lines, a handle, steps, mirror, skirt
    skin_patch(A, C, 'trim', -9.285, -9.195, 0, .97, 3, 8, .004)               # the dark band the light bar sits in
    skin_patch(A, C, 'head', -9.262, -9.218, 0, .93, 2, 8, .008)               # full-width light bar
    skin_patch(A, C, 'trim', -9.37, -9.27, 1.05, 2.0, 3, 5, .004)
    skin_patch(A, C, 'head', -9.355, -9.285, 1.15, 1.9, 3, 5, .008)            # headlamp at the nose's corner
    A.box('amber', (-9.33, .62, 1.13), (-9.27, .7, 1.2), 'z')                  # turn lamp
    A.box('trim', (-9.44, .43, 0), (-9.3, .56, 1.0), 'Xz')                     # bumper lip
    for xd in (-7.02, -6.16): skin_patch(A, C, 'dark', xd - .005, xd + .005, 2.0, 3.98, 1, 6, .002)
    skin_patch(A, C, 'dark', -7.02, -6.16, 3.975, 3.995, 4, 1, .002)
    skin_patch(A, C, 'trim', -6.36, -6.2, 3.08, 3.13, 2, 1, .014)              # door handle
    for y in (.48, .78): A.box('trim', (-6.95, y, 1.02), (-6.25, y + .05, 1.27))    # steps
    A.box('cab', (-7.4, .55, 1.2), (-5.5, 1.06, 1.245), 'z')                   # side skirt
    for k in range(5): A.box('amber', (-6.3 - .02, 3.86 + k * 0, k * .26 if k else 0), (-6.3 + .05, 3.9, k * .26 + .08 if k else .04), 'z' if not k else '')   # roof marker lamps
    A.bar('trim', (-7.75, 2.55, 1.2), (-7.9, 2.62, 1.52), .05, .05, 'a')       # mirror arm
    A.box('trim', (-7.99, 2.3, 1.46), (-7.9, 2.9, 1.66))                       # mirror head
    A.box('glass', (-7.89, 2.33, 1.48), (-7.885, 2.87, 1.64), 'x')
    mudguard(A, -8.0, .6, .82, 1.26, 20, 160)                                  # over the steer wheel
    # ---- chassis behind the cab: frame, fifth wheel, the drive axles' guards and flaps
    A.box('trim', (-8.2, .8, 0), (-3.0, 1.1, .5), 'z')
    A.box('trim', (-4.5, 1.1, 0), (-3.4, 1.22, .5), 'z')
    for x in (-4.95, -3.65): mudguard(A, x, .58, .6, 1.27)
    A.box('trim', (-3.05, .22, .62), (-3.02, .9, 1.25))                        # mud flap
    A.box('tail', (-3.02, 1.0, .3), (-3.0, 1.08, .48), 'x')                    # the tractor's own tail lamp
    truck_wheel(A, (-8.0, .5, 1.0), .5, .3, 'steer')
    for x in (-4.95, -3.65, 4.9, 6.1):
        truck_wheel(A, (x, .5, 1.1), .5, .28, 'drive'); truck_wheel(A, (x, .5, .78), .5, .28, 'inner')
        A.bar('trim', (x, .5, 0), (x, .5, .64), .16, .16, 'ab')                # axle
    # ---- trailer: 12 m box, x -4.6 to 7.4, floor at 1.225, roof at 3.975, 2.55 m wide
    x0, x1, y0, y1, hw = -4.6, 7.4, 1.225, 3.975, 1.275
    A.poly('panel', [(x0 + .1, y0, hw), (x1, y0, hw), (x1, y1, hw), (x0 + .1, y1, hw)], (0, 0, 1))          # side
    A.poly('panel', [(x0 + .1, y1, 0), (x1, y1, 0), (x1, y1, hw), (x0 + .1, y1, hw)], (0, 1, 0))            # roof
    A.poly('dark', [(x0, y0, 0), (x1, y0, 0), (x1, y0, hw), (x0, y0, hw)], (0, -1, 0))                       # floor, from below
    n = 6                                                                                                    # rounded front corner
    arc = [(x0 + .1 - .1 * math.sin(math.pi / 2 * k / n), hw - .1 + .1 * math.cos(math.pi / 2 * k / n)) for k in range(n + 1)]
    A.grid([[(x, y, z) for x, z in arc] for y in (y0, y1)], 'panel')
    A.poly('panel', [(x0, y0, 0), (x0, y0, hw - .1), (x0, y1, hw - .1), (x0, y1, 0)], (-1, 0, 0))            # front wall
    A.poly('panel', [(x0, y1, 0)] + [(x, y1, z) for x, z in reversed(arc)] + [(x0 + .1, y1, 0)], (0, 1, 0))
    for k in range(19): A.box('steel', (x0 + .6 + k * .6 - .016, y0 + .14, hw), (x0 + .6 + k * .6 + .016, y1 - .1, hw + .005), 'z')   # side posts
    A.box('steel', (x0 + .1, y0 - .02, hw - .02), (x1, y0 + .14, hw + .012), 'z')                           # bottom rail
    A.box('steel', (x0 + .1, y1 - .1, hw - .02), (x1, y1 + .012, hw + .012), 'z')                            # top rail
    for k in (0, 1): A.box('steel', (x0 - .005, y0 + .1, .35 + k * .5), (x0, y1 - .1, .41 + k * .5), 'X')    # front wall posts
    for k in range(3): A.box('amber', (x0 + 1.2 + k * 4.6, y0 + .03, hw + .012), (x0 + 1.32 + k * 4.6, y0 + .09, hw + .02), 'z')      # side markers
    # the rear frame, the doors, their rods and hinges
    A.box('steel', (x1, y0 - .1, 0), (x1 + .03, y0 + .14, hw + .012), 'z')                                   # sill
    A.box('steel', (x1, y1 - .12, 0), (x1 + .03, y1 + .012, hw + .012), 'z')                                 # header
    A.box('steel', (x1, y0 + .14, hw - .09), (x1 + .03, y1 - .12, hw + .012))                                # corner post
    A.poly('panel', [(x1 + .012, y0 + .14, 0), (x1 + .012, y0 + .14, hw - .09), (x1 + .012, y1 - .12, hw - .09), (x1 + .012, y1 - .12, 0)], (1, 0, 0))   # door leaf
    A.box('dark', (x1 + .012, y0 + .14, 0), (x1 + .016, y1 - .12, .006), 'xz')                               # the seam between the two doors
    for z in (.28, .86):
        A.bar('steel', (x1 + .04, y0 + .06, z), (x1 + .04, y1 - .04, z), .035, .035)                         # lock rod
        for y in (y0 + .1, y1 - .08): A.box('steel', (x1 + .012, y - .04, z - .05), (x1 + .06, y + .04, z + .05), 'x')    # keepers
        A.box('steel', (x1 + .04, y0 + .72, z - .3 if z > .5 else z), (x1 + .062, y0 + .77, z if z > .5 else z + .3), 'x') # handles
    for y in (y0 + .4, (y0 + y1) / 2, y1 - .4): A.box('steel', (x1 + .012, y - .06, hw - .2), (x1 + .04, y + .06, hw - .06), 'x')   # hinges
    A.box('tail', (x1 + .03, y0 - .07, .8), (x1 + .042, y0 + .05, 1.2), 'x')                                 # tail lamps in the sill
    A.box('amber', (x1 + .03, y0 - .07, .62), (x1 + .042, y0 + .05, .78), 'x')
    for k in range(2): A.box('tail', (x1 + .03, y1 - .09, k * .16 if k else 0), (x1 + .04, y1 - .04, .1 + k * .16 if k else .05), 'xz' if not k else 'x')   # header markers
    A.box('plate', (x1 + .03, y0 - .08, 0), (x1 + .036, y0 + .04, .16), 'xz')
    # underrun: the bar at the rear on its struts, two rails along each side on hangers
    A.box('steel', (x1 - .16, .5, 0), (x1 - .04, .62, 1.2), 'z')
    for z in (.55,): A.box('steel', (x1 - .14, .62, z - .05), (x1 - .06, y0, z + .05), 'yY')
    A.bar('steel', (x1 - .1, .62, .6), (x1 - .7, y0, .6), .06, .06, 'ab')
    for y in (.52, .86): A.box('steel', (-1.9, y, 1.2), (3.95, y + .1, 1.24))
    for x in (-1.8, 0.1, 2.0, 3.85): A.box('steel', (x - .03, .5, 1.15), (x + .03, y0, 1.2), 'Y')
    # landing gear, bogie frame, mud flaps
    A.box('steel', (-2.68, .32, .84), (-2.52, y0, .98), 'Y'); A.box('steel', (-2.78, .26, .76), (-2.42, .32, 1.06))
    A.bar('steel', (-2.6, .95, .9), (-2.6, y0, .4), .05, .05, 'ab'); A.bar('steel', (-2.6, .7, 0), (-2.6, .7, .86), .06, .06, 'ab')
    A.box('trim', (4.2, .78, .25), (6.8, y0, .5)); A.box('trim', (4.2, 1.0, 0), (6.8, y0, .25), 'zY')
    A.box('trim', (6.76, .22, .6), (6.79, 1.0, 1.26))
    A.box('trim', (4.25, .95, .58), (6.75, 1.0, 1.26), 'y')                                                   # the flat guard over the bogie
    return A

root = bpy.data.objects.new('IFX_CAMPUS_VEHICLES', None); S.collection.objects.link(root)
only = [a for a in sys.argv[sys.argv.index('--') + 1:]] if '--' in sys.argv else []
report = {}
for name, sp in (('CAR_A', SALOON), ('CAR_B', SUV), ('CAR_C', PICKUP)):
    for lod in (0, 1):
        report[f'{name}_L{lod}'] = build_car(f'{name}_L{lod}', sp, lod).build(root)
report['TRUCK_L0'] = build_truck('TRUCK_L0').build(root)
root['ifx'] = json.dumps({'version': 1, 'units': 'm', 'representative': True, 'half': '+z', 'assets': list(report)})
print('VEHICLE_TRIANGLES (stored half)', json.dumps(report))
bpy.ops.wm.save_as_mainfile(filepath=str(HERE / 'campus-vehicles.blend'), compress=True)
path = ROOT / 'public/models/campus-vehicles.glb'
bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_yup=True, export_apply=False, export_extras=True, export_animations=False,
                          export_texcoords=False, export_vertex_color='NONE')
print('VEHICLES_BYTES', path.stat().st_size)
