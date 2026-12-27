# Shapes shared by the CPO level's hardware scripts (12/27/2026). Run by build-cpo.py in its own globals, before any part
# is drawn. Scene coordinates: centimetres, x toward the front panel, y up, z toward the viewer (world() turns them).
#
#   lean(...)       a plain block without the faces nobody sees, for the hundreds of small parts (capacitors, fins, pads);
#   chamfered(...)  a block with a small chamfer round its top (12 + 6 triangles), for chips, inductors and latches;
#                   both are gathered per group and material and written as one mesh by flush().
#   turned(...)     a body of revolution from a (radius, height) profile, for can capacitors, bosses, standoffs, screws.
#   panel(...)      one solid plate from flat cells in any plane (openings are missing cells): bevels and shades as one part.
#   grid(...)       the cells for panel(): a rectangle cut at given lines, less the openings.

_lean = {}


def _bin(role, mat):
    return _lean.setdefault((role, mat.name), (mat, [], []))


def _put(role, mat, pts, faces):
    _, V, F = _bin(role, mat); base = len(V)
    V.extend(world(p) for p in pts); F.extend([tuple(base + i for i in f) for f in faces])


def lean(p, d, mat, role, skip='b', angle=0):
    """A block centred on p, d in size. `skip`: faces left out, of b(ottom) t(op) l(-x) r(+x) k(-z, back) f(+z, front)."""
    c, s = math.cos(angle), math.sin(angle); pts = []
    for z in (-1, 1):
        for y in (-1, 1):
            for x in (-1, 1):
                u, v = x * d[0] / 2, z * d[2] / 2
                pts.append((p[0] + u * c - v * s, p[1] + y * d[1] / 2, p[2] + u * s + v * c))
    faces = {'l': (0, 4, 6, 2), 'r': (1, 3, 7, 5), 'b': (0, 1, 5, 4), 't': (2, 6, 7, 3), 'k': (0, 2, 3, 1), 'f': (4, 5, 7, 6)}
    _put(role, mat, pts, [f for k, f in faces.items() if k not in skip])


def chamfered(p, d, mat, role, c=.02, angle=0):
    """A block standing on its (unseen) bottom, its top edge chamfered by c."""
    co, si = math.cos(angle), math.sin(angle); y0, y1 = p[1] - d[1] / 2, p[1] + d[1] / 2; pts = []
    for y, i in ((y0, 0), (y1 - c, 0), (y1, c)):
        hx, hz = d[0] / 2 - i, d[2] / 2 - i
        for x, z in ((-hx, -hz), (hx, -hz), (hx, hz), (-hx, hz)):
            pts.append((p[0] + x * co - z * si, y, p[2] + x * si + z * co))
    faces = [(r * 4 + (k + 1) % 4, r * 4 + k, r * 4 + 4 + k, r * 4 + 4 + (k + 1) % 4) for r in (0, 1) for k in range(4)]
    _put(role, mat, pts, faces + [(11, 10, 9, 8)])


def flush():
    for (role, name), (mat, V, F) in _lean.items():
        mesh = bpy.data.meshes.new('Small parts ' + name); mesh.from_pydata(V, [], F); mesh.update()
        o = bpy.data.objects.new('Small parts ' + name, mesh); S.collection.objects.link(o); o.parent = groups[role]; mesh.materials.append(mat)
    _lean.clear()


def _solid(name, verts, faces, mat, role, sharp=35, drop=0):
    bm = bmesh.new(); vs = [bm.verts.new(v) for v in verts]
    for f in faces: bm.faces.new([vs[i] for i in f])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if drop: bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm, geom=bm.faces[-drop:], context='FACES_ONLY')
    mesh = bpy.data.meshes.new(name); bm.to_mesh(mesh); bm.free()
    for f in mesh.polygons: f.use_smooth = True
    mesh.set_sharp_from_angle(angle=math.radians(sharp))
    o = bpy.data.objects.new(name, mesh); S.collection.objects.link(o); o.parent = groups[role]; mesh.materials.append(mat)
    return o


def turned(name, x, z, profile, mat, role, n=16, ring=False):
    """profile: (radius, y) from the foot up; its last ring is closed with a flat cap, its foot left open (it stands on
    something). `ring`: a hollow band instead, no cap: the last ring joins the first."""
    if HD and n > 6: n *= 2
    verts, faces = [], []
    for r, y in profile:
        verts += [world((x + r * math.cos(math.tau * k / n), y, z + r * math.sin(math.tau * k / n))) for k in range(n)]
    for i in range(len(profile) - 1):
        for k in range(n): faces.append((i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k))
    if ring:
        m = (len(profile) - 1) * n
        return _solid(name, verts, faces + [(m + k, m + (k + 1) % n, (k + 1) % n, k) for k in range(n)], mat, role)
    # (the foot is closed while the normals are worked out, then taken off)
    return _solid(name, verts, faces + [tuple(range((len(profile) - 1) * n, len(profile) * n)), tuple(range(n))], mat, role, drop=1)


def grid(us, vs, open_at):
    """The cells of a rectangle cut at the lines us, vs, less those whose middle open_at(u, v) is true."""
    us, vs = sorted(set(round(u, 5) for u in us)), sorted(set(round(v, 5) for v in vs))
    return [[(a, c), (a, d), (b, d), (b, c)] for a, b in zip(us, us[1:]) for c, d in zip(vs, vs[1:]) if not open_at((a + b) / 2, (c + d) / 2)]


FLAT = lambda u, v, t: (u, t, v)                               # a plate lying on the board: (x, z) at height t
FACE = lambda u, v, t: (t, v, u)                               # one facing the front panel's side: (z, y) at x = t
SIDE = lambda u, v, t: (u, v, t)                               # one standing along x: (x, y) at z = t


def panel(name, cells, t0, t1, mat, role, at=FLAT, bevel=.012, round_=0, sharp=35):
    """One solid from flat cells that share their edges, from t0 to t1. Coplanar cells merge. `round_`: the radius of every
    corner of its outline and openings; `bevel`: a small chamfer on its two faces' edges."""
    bm = bmesh.new(); seen = {}
    def vert(u, v):
        k = (round(u, 5), round(v, 5))
        if k not in seen: seen[k] = bm.verts.new(world(at(u, v, t1)))
        return seen[k]
    for c in cells: bm.faces.new([vert(*q) for q in c])
    bmesh.ops.dissolve_limit(bm, angle_limit=.01, verts=bm.verts[:], edges=bm.edges[:])
    axis = Vector(world(at(0, 0, 1))) - Vector(world(at(0, 0, 0)))
    if round_:
        corners = [v for v in bm.verts if v.is_boundary and len(v.link_edges) == 2 and abs(v.link_edges[0].calc_length()) > 1e-9
                   and abs((v.link_edges[0].other_vert(v).co - v.co).normalized().dot((v.link_edges[1].other_vert(v).co - v.co).normalized())) < .9]
        if corners: bmesh.ops.bevel(bm, geom=corners, offset=round_ * CM, segments=10 if HD else 4, profile=.5, affect='VERTICES', clamp_overlap=True)
    out = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    bmesh.ops.translate(bm, verts=[e for e in out['geom'] if isinstance(e, bmesh.types.BMVert)], vec=axis * (t0 - t1))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name); bm.to_mesh(mesh); bm.free()
    for f in mesh.polygons: f.use_smooth = True
    mesh.set_sharp_from_angle(angle=math.radians(sharp))
    o = bpy.data.objects.new(name, mesh); S.collection.objects.link(o); o.parent = groups[role]; mesh.materials.append(mat)
    if bevel:
        m = o.modifiers.new('Edge', 'BEVEL'); m.width = bevel * CM; m.segments = 3 if HD else 1; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(50); m.harden_normals = False
        m = o.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL'); m.keep_sharp = True
    return o


def drill(o, holes, r, y0, y1, bevel, n=24):
    """Round openings through a plate that panel(bevel=0) made: holes [(x, z)], cut from y0 to y1; then the plate's edges, the
    openings' rims with them, get their small chamfer."""
    if HD: n *= 2
    bm = bmesh.new()
    for x, z in holes:
        lo, hi = ([bm.verts.new(world((x + r * math.cos(math.tau * k / n), y, z + r * math.sin(math.tau * k / n)))) for k in range(n)] for y in (y0, y1))
        bm.faces.new(lo); bm.faces.new(hi[::-1])
        for k in range(n): bm.faces.new((lo[k], hi[k], hi[(k + 1) % n], lo[(k + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new('Drill'); bm.to_mesh(mesh); bm.free()
    cut = bpy.data.objects.new('Drill', mesh); S.collection.objects.link(cut)
    before = o.data; mod = o.modifiers.new('Holes', 'BOOLEAN'); mod.operation = 'DIFFERENCE'; mod.object = cut; mod.solver = 'EXACT'
    o.data = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.remove(mod)
    bpy.data.objects.remove(cut); bpy.data.meshes.remove(mesh); bpy.data.meshes.remove(before)
    assert len(o.data.polygons) > n * len(holes), 'the holes were not cut'
    for f in o.data.polygons: f.use_smooth = True
    o.data.set_sharp_from_angle(angle=math.radians(35))
    m = o.modifiers.new('Edge', 'BEVEL'); m.width = bevel * CM; m.segments = 3 if HD else 1; m.limit_method = 'ANGLE'; m.angle_limit = math.radians(50); m.harden_normals = False
    m = o.modifiers.new('Weighted normals', 'WEIGHTED_NORMAL'); m.keep_sharp = True
    return o


def sunk_screw(x, z, top, r, role, head, socket, depth=.066, floor=.05, n=20):
    """What stands in a round opening of radius r in a plate whose top is at `top`: a dark counterbore whose wall runs on down
    from the plate, and in it a screw head `floor` below the plate's top, clear of the wall all round, with a hexagon socket."""
    turned('Sunk screw bore', x, z, [(r * 1.25, top - depth), (r * 1.25, top - .054)], socket, role, 12)          # its floor, let into the plate just over its underside, round the head
    turned('Sunk screw head', x, z, [(r * .80, top - depth), (r * .80, top - floor - .010), (r * .70, top - floor), (r * .44, top - floor), (r * .40, top - floor - .02)], head, role, n)
    turned('Sunk screw socket', x, z, [(r * .42, top - depth), (r * .42, top - floor - .016)], socket, role, 6)


def quad_outline(x0, x1, z0, z1): return [[(x0, z0), (x0, z1), (x1, z1), (x1, z0)]]
